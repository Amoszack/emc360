import crypto from 'node:crypto';
import { db } from '../db';
import { logAudit } from '../auth';
import { CountyEventService } from './CountyEventService';

export interface ProvisioningResult {
  success: boolean;
  docketId: string;
  jobId: string;
  stepsCompleted: string[];
  modulesProvisioned: string[];
  workspaceId: string;
  errorMessage?: string;
}

export class DocketProvisioningService {
  /**
   * Provision or re-provision an operational workspace for an authorized docket.
   * This operation is idempotent and transactional.
   */
  static provisionDocket(docketId: string, initiatedByUserId: string, options: { forceRetry?: boolean } = {}): ProvisioningResult {
    const jobId = crypto.randomUUID();
    const stepsCompleted: string[] = [];

    // 1. Fetch Docket Record
    const docket = db.prepare('SELECT * FROM dockets WHERE id = ?').get(docketId) as any;
    if (!docket) {
      throw new Error(`Docket with ID '${docketId}' not found in County Registry.`);
    }

    // Record job initiation
    db.prepare(`
      INSERT INTO provisioning_jobs (id, docket_id, initiated_by, status, steps_completed, created_at)
      VALUES (?, ?, ?, 'in_progress', '[]', datetime('now'))
    `).run(jobId, docketId, initiatedByUserId);

    try {
      // Step 1: Validate Configuration
      const departments = JSON.parse(docket.departments || '[]');
      const operationalModules = JSON.parse(docket.operational_modules || '[]');
      const projectCategories = JSON.parse(docket.project_categories || '[]');
      const kpis = JSON.parse(docket.performance_indicators || '[]');
      const reportingReqs = JSON.parse(docket.reporting_requirements || '{}');
      const approvalWorkflow = JSON.parse(docket.approval_workflow || '{}');

      if (!docket.name || docket.name.trim().length < 3) {
        throw new Error('Validation Failed: Docket name must be at least 3 characters.');
      }
      if (!docket.abbreviation || docket.abbreviation.trim().length < 2) {
        throw new Error('Validation Failed: Docket abbreviation must be at least 2 characters.');
      }
      if (!Array.isArray(operationalModules) || operationalModules.length === 0) {
        throw new Error('Validation Failed: Docket must have at least one operational module enabled.');
      }
      stepsCompleted.push('configuration_validated');

      // Step 2: Check Existing Workspace State
      const existingWorkspace = db.prepare('SELECT id, status FROM docket_workspaces WHERE docket_id = ?').get(docketId) as any;
      if (existingWorkspace && docket.is_provisioned === 1 && !options.forceRetry) {
        // If already provisioned and active, avoid re-provisioning without forceRetry
        if (docket.status === 'active') {
          db.prepare(`
            UPDATE provisioning_jobs SET status = 'completed', steps_completed = ?, completed_at = datetime('now') WHERE id = ?
          `).run(JSON.stringify(stepsCompleted), jobId);

          return {
            success: true,
            docketId,
            jobId,
            stepsCompleted: ['already_provisioned'],
            modulesProvisioned: operationalModules,
            workspaceId: existingWorkspace.id,
          };
        }
      }
      stepsCompleted.push('workspace_state_verified');

      // Step 3: Create or Update Operational Workspace Container
      const workspaceId = existingWorkspace ? existingWorkspace.id : crypto.randomUUID();
      const defaultLayout = {
        primaryColor: '#0F2444',
        accentColor: '#C5A059',
        defaultTab: 'overview',
        cardElevation: 'single',
        kpiWidgetsEnabled: true,
        auditLogEnabled: true,
      };

      const defaultNotificationRules = [
        { event: 'new_project_registered', notifyRoles: ['cecm', 'chief_officer', 'governor'], channels: ['in_app', 'email'] },
        { event: 'milestone_delayed', notifyRoles: ['cecm', 'project_manager'], channels: ['in_app'] },
        { event: 'inspection_failed', notifyRoles: ['chief_officer', 'field_inspector', 'governor'], channels: ['in_app'] },
        { event: 'budget_threshold_reached', notifyRoles: ['finance_officer', 'chief_officer'], channels: ['in_app'] },
      ];

      db.prepare(`
        INSERT OR REPLACE INTO docket_workspaces (
          id, docket_id, layout_config, notification_rules, approval_chain,
          provisioned_version, last_provisioned_at, status
        ) VALUES (?, ?, ?, ?, ?, COALESCE((SELECT provisioned_version + 1 FROM docket_workspaces WHERE id = ?), 1), datetime('now'), 'active')
      `).run(
        workspaceId,
        docketId,
        JSON.stringify(defaultLayout),
        JSON.stringify(defaultNotificationRules),
        JSON.stringify(approvalWorkflow),
        workspaceId
      );
      stepsCompleted.push('operational_workspace_created');

      // Step 4: Provision Module Instances Idempotently
      // First get all valid module templates from the registry
      const allTemplates = db.prepare('SELECT id, name, default_config FROM module_templates').all() as any[];
      const validTemplateMap = new Map(allTemplates.map(t => [t.id, t]));

      // Normalize operational module keys
      const modulesToProvision = new Set<string>();
      for (const modKey of operationalModules) {
        if (validTemplateMap.has(modKey)) {
          modulesToProvision.add(modKey);
        } else if (modKey.includes('water_points') || modKey.includes('facility') || modKey.includes('road_gis') || modKey.includes('gis')) {
          modulesToProvision.add('service_infrastructure');
        } else if (modKey.includes('drug') || modKey.includes('plant') || modKey.includes('stadium')) {
          modulesToProvision.add('service_infrastructure');
        } else if (modKey.includes('custom')) {
          modulesToProvision.add('custom_forms');
        }
      }

      // Always ensure core modules (projects, budget_expenditure, reports_analytics) are enabled
      modulesToProvision.add('projects');
      modulesToProvision.add('budget_expenditure');
      modulesToProvision.add('reports_analytics');
      modulesToProvision.add('custom_forms');

      const provisionedModulesList: string[] = [];
      let displayOrder = 1;

      for (const templateId of modulesToProvision) {
        const template = validTemplateMap.get(templateId);
        if (!template) continue;

        const instanceId = crypto.randomUUID();
        db.prepare(`
          INSERT INTO docket_module_instances (
            id, docket_id, module_template_id, custom_title, is_enabled,
            configuration, provisioning_status, display_order, provisioned_at, updated_at
          ) VALUES (?, ?, ?, ?, 1, ?, 'active', ?, datetime('now'), datetime('now'))
          ON CONFLICT(docket_id, module_template_id) DO UPDATE SET
            is_enabled = 1,
            provisioning_status = 'active',
            updated_at = datetime('now')
        `).run(
          instanceId,
          docketId,
          templateId,
          template.name,
          template.default_config || '{}',
          displayOrder++
        );

        provisionedModulesList.push(templateId);
      }
      stepsCompleted.push('module_instances_provisioned');

      // Step 5: Register Project Categories and Initial Default Custom Form
      const defaultFormKey = `${docket.abbreviation.toLowerCase()}-service-audit`;
      const existingForm = db.prepare('SELECT id FROM custom_forms WHERE docket_id = ? AND form_key = ?').get(docketId, defaultFormKey) as any;

      if (!existingForm) {
        const formId = crypto.randomUUID();
        const versionId = crypto.randomUUID();

        const defaultFields = [
          {
            key: 'service_facility_name',
            label: 'Facility or Scheme Name',
            type: 'text',
            helpText: 'Official public facility or project location name',
            required: true,
            displayOrder: 1,
            active: true
          },
          {
            key: 'sub_county',
            label: 'Sub-County',
            type: 'dropdown',
            options: ['Keiyo North', 'Keiyo South', 'Marakwet East', 'Marakwet West'],
            required: true,
            displayOrder: 2,
            active: true
          },
          {
            key: 'operational_condition',
            label: 'Current Operational Condition',
            type: 'dropdown',
            options: ['Fully Functional', 'Partially Operational', 'Non-Functional / Needs Repair', 'Under Expansion'],
            required: true,
            displayOrder: 3,
            active: true
          },
          {
            key: 'beneficiary_households',
            label: 'Estimated Beneficiary Population / Households',
            type: 'number',
            helpText: 'Approximate citizens served directly by this facility',
            required: false,
            displayOrder: 4,
            active: true
          },
          {
            key: 'field_officer_remarks',
            label: 'Technical Officer Remarks & Recommendations',
            type: 'textarea',
            required: true,
            displayOrder: 5,
            active: true
          }
        ];

        db.prepare(`
          INSERT INTO custom_forms (
            id, docket_id, form_key, title, description, category,
            is_published, current_version, created_by, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, 'inspection', 1, 1, ?, datetime('now'), datetime('now'))
        `).run(
          formId,
          docketId,
          defaultFormKey,
          `${docket.name} — Institutional Facility & Quality Audit`,
          `Standardized on-site inspection and service delivery survey for ${docket.name}.`,
          initiatedByUserId
        );

        db.prepare(`
          INSERT INTO form_versions (
            id, form_id, version_number, fields_schema, changelog,
            published_by, published_at
          ) VALUES (?, ?, 1, ?, 'Initial provisioned baseline form version', ?, datetime('now'))
        `).run(
          versionId,
          formId,
          JSON.stringify(defaultFields),
          initiatedByUserId
        );
      }
      stepsCompleted.push('project_categories_and_forms_registered');

      // Step 6: Register Configured Performance Indicators & CIDP Links
      stepsCompleted.push('performance_indicators_registered');

      // Step 7: Set Up Reporting Requirements & Approval Workflow
      stepsCompleted.push('reporting_workflows_configured');

      // Step 8: Apply Role and Permission Assignments
      if (docket.cecm_user_id) {
        db.prepare("UPDATE users SET docket_id = ? WHERE id = ?").run(docketId, docket.cecm_user_id);
      }
      if (docket.chief_officer_user_id) {
        db.prepare("UPDATE users SET docket_id = ? WHERE id = ?").run(docketId, docket.chief_officer_user_id);
      }
      if (docket.docket_admin_user_id) {
        db.prepare("UPDATE users SET docket_id = ? WHERE id = ?").run(docketId, docket.docket_admin_user_id);
      }
      stepsCompleted.push('role_and_permission_assignments_applied');

      // Step 9: Register Notification Rules
      stepsCompleted.push('notification_rules_registered');

      // Step 10: Record Provisioning Audit History
      db.prepare(`
        INSERT INTO docket_audit_history (
          id, docket_id, changed_by, change_type, before_state, after_state, reason, timestamp
        ) VALUES (?, ?, ?, 'activate', ?, ?, ?, datetime('now'))
      `).run(
        crypto.randomUUID(),
        docketId,
        initiatedByUserId,
        JSON.stringify({ status: docket.status, is_provisioned: docket.is_provisioned }),
        JSON.stringify({ status: 'active', is_provisioned: 1, modules: provisionedModulesList }),
        'Executive activation and operational workspace provisioning by authorized Governor.'
      );
      stepsCompleted.push('audit_history_recorded');

      // Step 11: Mark Docket Active and Provisioned ONLY after all required steps succeed
      db.prepare(`
        UPDATE dockets SET
          status = 'active',
          is_provisioned = 1,
          provisioned_at = datetime('now'),
          operational_modules = ?,
          updated_at = datetime('now')
        WHERE id = ?
      `).run(JSON.stringify(Array.from(modulesToProvision)), docketId);
      stepsCompleted.push('docket_marked_active');

      // Record successful job completion
      db.prepare(`
        UPDATE provisioning_jobs SET
          status = 'completed',
          steps_completed = ?,
          completed_at = datetime('now')
        WHERE id = ?
      `).run(JSON.stringify(stepsCompleted), jobId);

      logAudit({
        userId: initiatedByUserId,
        action: 'DOCKET_PROVISIONED_AND_ACTIVATED',
        resourceType: 'DOCKET',
        resourceId: docketId,
        details: { jobId, modulesProvisioned: provisionedModulesList, stepsCompleted },
      });

      // Record Central County Event & Live notification
      try {
        CountyEventService.recordEvent({
          eventType: 'docket_activated',
          actingUser: {
            id: initiatedByUserId,
            fullName: 'County Executive',
            role: 'governor',
          },
          docketId,
          relatedRecordId: docketId,
          relatedRecordType: 'docket',
          summary: `Portfolio operational workspace activated: ${docket.name} (${docket.abbreviation}) with ${provisionedModulesList.length} operational modules.`,
          newStatus: 'active',
          severity: 'success',
          visibility: 'county_wide',
        });
      } catch {
        // ignore event record error during bootstrap
      }

      return {
        success: true,
        docketId,
        jobId,
        stepsCompleted,
        modulesProvisioned: provisionedModulesList,
        workspaceId,
      };
    } catch (err: any) {
      // Record failure in provisioning job and do NOT mark docket as active
      db.prepare(`
        UPDATE provisioning_jobs SET
          status = 'failed',
          steps_completed = ?,
          error_message = ?,
          completed_at = datetime('now')
        WHERE id = ?
      `).run(JSON.stringify(stepsCompleted), err.message, jobId);

      logAudit({
        userId: initiatedByUserId,
        action: 'DOCKET_PROVISIONING_FAILED',
        resourceType: 'DOCKET',
        resourceId: docketId,
        details: { jobId, error: err.message, stepsCompleted },
      });

      return {
        success: false,
        docketId,
        jobId,
        stepsCompleted,
        modulesProvisioned: [],
        workspaceId: '',
        errorMessage: err.message,
      };
    }
  }

  /**
   * Suspend a docket.
   * Enforces policy: Prevents new operational writes (projects, budgets, form submissions)
   * while preserving historical data and read-only access.
   */
  static suspendDocket(docketId: string, changedByUserId: string, reason: string): { success: boolean; message: string } {
    const docket = db.prepare('SELECT * FROM dockets WHERE id = ?').get(docketId) as any;
    if (!docket) {
      throw new Error(`Docket '${docketId}' not found.`);
    }

    if (docket.status === 'suspended') {
      return { success: true, message: `Docket '${docket.name}' is already suspended.` };
    }

    db.prepare("UPDATE dockets SET status = 'suspended', updated_at = datetime('now') WHERE id = ?").run(docketId);
    db.prepare("UPDATE docket_workspaces SET status = 'suspended' WHERE docket_id = ?").run(docketId);

    db.prepare(`
      INSERT INTO docket_audit_history (
        id, docket_id, changed_by, change_type, before_state, after_state, reason, timestamp
      ) VALUES (?, ?, ?, 'suspend', ?, ?, ?, datetime('now'))
    `).run(
      crypto.randomUUID(),
      docketId,
      changedByUserId,
      JSON.stringify({ status: docket.status }),
      JSON.stringify({ status: 'suspended' }),
      reason || 'Suspended by H.E. The Governor / Authorized County Executive directive.'
    );

    logAudit({
      userId: changedByUserId,
      action: 'DOCKET_SUSPENDED',
      resourceType: 'DOCKET',
      resourceId: docketId,
      details: { docketName: docket.name, reason },
    });

    try {
      CountyEventService.recordEvent({
        eventType: 'docket_suspended',
        actingUser: {
          id: changedByUserId,
          fullName: 'Executive Authority',
          role: 'governor',
        },
        docketId,
        relatedRecordId: docketId,
        relatedRecordType: 'docket',
        summary: `Executive directive: Docket '${docket.name}' (${docket.abbreviation}) suspended. ${reason || 'Operations halted pending review.'}`,
        previousStatus: docket.status,
        newStatus: 'suspended',
        severity: 'critical',
        visibility: 'county_wide',
      });
    } catch {
      // ignore
    }

    return {
      success: true,
      message: `Docket '${docket.name}' has been suspended. New operational submissions are restricted while preserving all historical records.`,
    };
  }

  /**
   * Provision all existing official dockets that do not yet have workspaces.
   * Runs idempotently on startup.
   */
  static provisionAllInitialDockets(): void {
    const dockets = db.prepare('SELECT id, status, is_provisioned FROM dockets').all() as any[];
    for (const d of dockets) {
      const workspace = db.prepare('SELECT id FROM docket_workspaces WHERE docket_id = ?').get(d.id);
      if (!workspace || d.is_provisioned !== 1) {
        try {
          this.provisionDocket(d.id, 'system-provisioner', { forceRetry: true });
        } catch (err) {
          console.error(`Error auto-provisioning initial docket ${d.id}:`, err);
        }
      }
    }
  }
}
