import { Router } from 'express';
import crypto from 'node:crypto';
import { db } from '../db';
import { authenticate, AuthenticatedRequest, requireRole, logAudit, enforceDocketScope, resolveScopedDocketId, isDocketIsolatedUser } from '../auth';
import { DocketProvisioningService } from '../services/DocketProvisioningService';
import { CountyEventService } from '../services/CountyEventService';

export const docketsRouter = Router();

// Helper to check if a docket is suspended
export function checkDocketNotSuspended(docketId: string): { ok: boolean; error?: string } {
  const docket = db.prepare('SELECT name, status FROM dockets WHERE id = ?').get(docketId) as any;
  if (!docket) return { ok: false, error: 'Docket not found.' };
  if (docket.status === 'suspended') {
    return {
      ok: false,
      error: `Operation Denied: Docket '${docket.name}' is currently suspended. New operational submissions are restricted by County Executive policy.`,
    };
  }
  return { ok: true };
}

// 1. List all Module Templates
docketsRouter.get('/module-templates', (req, res) => {
  const templates = db.prepare('SELECT * FROM module_templates ORDER BY display_order ASC').all() as any[];
  res.json(templates.map(t => ({
    ...t,
    default_config: JSON.parse(t.default_config || '{}'),
    supported_features: JSON.parse(t.supported_features || '[]'),
  })));
});

// 2. List all Dockets with rich metrics, search, and filter
docketsRouter.get('/dockets', authenticate, (req: AuthenticatedRequest, res) => {
  const { search, status } = req.query as { search?: string; status?: string };
  const conditions: string[] = ['1=1'];
  const params: any[] = [];

  // Scoping: CECMs and docket-isolated users are strictly restricted to their own assigned docket
  const scoped = resolveScopedDocketId(req, res, undefined, 'DOCKET_LIST');
  if (!scoped.ok) return;
  if (scoped.docketId) {
    conditions.push('d.id = ?');
    params.push(scoped.docketId);
  }

  if (status && status !== 'all') {
    conditions.push('d.status = ?');
    params.push(status);
  }

  if (search && search.trim()) {
    conditions.push('(d.name LIKE ? OR d.abbreviation LIKE ? OR d.description LIKE ?)');
    const term = `%${search.trim()}%`;
    params.push(term, term, term);
  }

  const query = `
    SELECT d.*,
           cecm.full_name as cecm_name, cecm.email as cecm_email,
           co.full_name as chief_officer_name, co.email as chief_officer_email,
           admin.full_name as docket_admin_name,
           w.id as workspace_id, w.status as workspace_status, w.provisioned_version
    FROM dockets d
    LEFT JOIN users cecm ON d.cecm_user_id = cecm.id
    LEFT JOIN users co ON d.chief_officer_user_id = co.id
    LEFT JOIN users admin ON d.docket_admin_user_id = admin.id
    LEFT JOIN docket_workspaces w ON d.id = w.docket_id
    WHERE ${conditions.join(' AND ')}
    ORDER BY d.name ASC
  `;

  const dockets = db.prepare(query).all(...params) as any[];

  const enriched = dockets.map(d => {
    const stats = db.prepare(`
      SELECT COUNT(*) as project_count,
             COALESCE(SUM(budget_allocated), 0) as total_budget,
             COALESCE(SUM(expenditure_to_date), 0) as total_expenditure
      FROM projects
      WHERE docket_id = ?
    `).get(d.id) as any;

    const formsCount = (db.prepare('SELECT COUNT(*) as count FROM custom_forms WHERE docket_id = ?').get(d.id) as any)?.count || 0;
    const assetsCount = (db.prepare('SELECT COUNT(*) as count FROM service_infrastructure_assets WHERE docket_id = ?').get(d.id) as any)?.count || 0;

    return {
      ...d,
      departments: JSON.parse(d.departments || '[]'),
      operational_modules: JSON.parse(d.operational_modules || '[]'),
      project_categories: JSON.parse(d.project_categories || '[]'),
      performance_indicators: JSON.parse(d.performance_indicators || '[]'),
      reporting_requirements: JSON.parse(d.reporting_requirements || '{}'),
      approval_workflow: JSON.parse(d.approval_workflow || '{}'),
      notification_rules: JSON.parse(d.notification_rules || '[]'),
      projectCount: stats?.project_count || 0,
      totalBudget: stats?.total_budget || 0,
      totalExpenditure: stats?.total_expenditure || 0,
      formsCount,
      assetsCount,
    };
  });

  res.json(enriched);
});

// 3. Get single docket details with workspace, provisioned module instances, forms, and audit history
docketsRouter.get('/dockets/:id', authenticate, (req: AuthenticatedRequest, res) => {
  if (!enforceDocketScope(req, res, req.params.id, 'DOCKET_WORKSPACE', req.params.id)) return;

  const docket = db.prepare(`
    SELECT d.*,
           cecm.full_name as cecm_name, cecm.email as cecm_email,
           co.full_name as chief_officer_name, co.email as chief_officer_email,
           admin.full_name as docket_admin_name
    FROM dockets d
    LEFT JOIN users cecm ON d.cecm_user_id = cecm.id
    LEFT JOIN users co ON d.chief_officer_user_id = co.id
    LEFT JOIN users admin ON d.docket_admin_user_id = admin.id
    WHERE d.id = ?
  `).get(req.params.id) as any;

  if (!docket) {
    return res.status(404).json({ error: 'Docket not found.' });
  }

  // Provisioned workspace
  const workspace = db.prepare('SELECT * FROM docket_workspaces WHERE docket_id = ?').get(req.params.id) as any;

  // Provisioned module instances
  const moduleInstances = db.prepare(`
    SELECT i.*, t.name as template_name, t.description as template_description, t.category as template_category, t.icon as template_icon
    FROM docket_module_instances i
    JOIN module_templates t ON i.module_template_id = t.id
    WHERE i.docket_id = ?
    ORDER BY i.display_order ASC
  `).all(req.params.id) as any[];

  // Custom forms
  const customForms = db.prepare(`
    SELECT f.*, u.full_name as creator_name
    FROM custom_forms f
    LEFT JOIN users u ON f.created_by = u.id
    WHERE f.docket_id = ?
    ORDER BY f.created_at DESC
  `).all(req.params.id) as any[];

  // Assets
  const assets = db.prepare(`
    SELECT * FROM service_infrastructure_assets WHERE docket_id = ? ORDER BY created_at DESC
  `).all(req.params.id) as any[];

  // Projects
  const projects = db.prepare(`
    SELECT * FROM projects WHERE docket_id = ? ORDER BY created_at DESC
  `).all(req.params.id);

  // Departments
  const departments = db.prepare(`
    SELECT * FROM departments WHERE docket_id = ? ORDER BY name ASC
  `).all(req.params.id);

  // Audit history
  const auditHistory = db.prepare(`
    SELECT h.*, u.full_name as changer_name, u.role as changer_role
    FROM docket_audit_history h
    LEFT JOIN users u ON h.changed_by = u.id
    WHERE h.docket_id = ?
    ORDER BY h.timestamp DESC
    LIMIT 20
  `).all(req.params.id) as any[];

  res.json({
    ...docket,
    departments: JSON.parse(docket.departments || '[]'),
    operational_modules: JSON.parse(docket.operational_modules || '[]'),
    project_categories: JSON.parse(docket.project_categories || '[]'),
    performance_indicators: JSON.parse(docket.performance_indicators || '[]'),
    reporting_requirements: JSON.parse(docket.reporting_requirements || '{}'),
    approval_workflow: JSON.parse(docket.approval_workflow || '{}'),
    notification_rules: JSON.parse(docket.notification_rules || '[]'),
    workspace: workspace ? {
      ...workspace,
      layout_config: JSON.parse(workspace.layout_config || '{}'),
      notification_rules: JSON.parse(workspace.notification_rules || '[]'),
      approval_chain: JSON.parse(workspace.approval_chain || '[]'),
    } : null,
    moduleInstances: moduleInstances.map(m => ({
      ...m,
      configuration: JSON.parse(m.configuration || '{}'),
    })),
    customForms,
    assetsCount: assets.length,
    projectList: projects,
    departmentList: departments,
    auditHistory: auditHistory.map(h => ({
      ...h,
      before_state: h.before_state ? JSON.parse(h.before_state) : null,
      after_state: h.after_state ? JSON.parse(h.after_state) : null,
    })),
  });
});

// 4. Validate Docket Configuration (Preview Step)
docketsRouter.post('/dockets/validate', authenticate, (req: AuthenticatedRequest, res) => {
  const {
    name,
    abbreviation,
    description,
    departments,
    operationalModules,
    projectCategories,
    performanceIndicators,
    reportingRequirements,
    approvalWorkflow,
    notificationRules,
  } = req.body;

  const errors: string[] = [];

  if (!name || name.trim().length < 3) {
    errors.push('Docket Name is required and must be at least 3 characters.');
  }

  if (!abbreviation || abbreviation.trim().length < 2) {
    errors.push('Docket Abbreviation is required (e.g., WECC, HEALTH, RPWT).');
  }

  if (!description || description.trim().length < 10) {
    errors.push('Mandate Description is required and must be at least 10 characters.');
  }

  // Check abbreviation collision
  const existing = db.prepare('SELECT id, name FROM dockets WHERE LOWER(abbreviation) = LOWER(?)').get(abbreviation?.trim()) as any;
  if (existing && existing.id !== req.body.id) {
    errors.push(`Abbreviation '${abbreviation}' is already assigned to '${existing.name}'.`);
  }

  if (!Array.isArray(departments) || departments.length === 0) {
    errors.push('At least one executive Department must be defined.');
  }

  if (!Array.isArray(operationalModules) || operationalModules.length === 0) {
    errors.push('At least one Operational Module template must be selected.');
  }

  if (errors.length > 0) {
    return res.status(400).json({ valid: false, errors });
  }

  // Generate complete preview of simulated workspace
  const preview = {
    valid: true,
    docketId: abbreviation.toLowerCase().replace(/[^a-z0-9]/g, '-'),
    name: name.trim(),
    abbreviation: abbreviation.trim().toUpperCase(),
    description: description.trim(),
    departmentCount: departments.length,
    moduleCount: operationalModules.length,
    kpiCount: Array.isArray(performanceIndicators) ? performanceIndicators.length : 0,
    provisioningSummary: {
      generatedRegisters: ['Capital Projects Register', 'Vote Head Expenditure Ledger', 'On-Site Field Inspections', 'Statutory CIDP Reports', 'Service Assets Directory'],
      configuredRoles: ['CECM Assigned Workspace', 'Chief Officer Accounting Console', 'Docket Admin Console'],
      auditPolicy: 'Continuous County Executive Committee & Audit Trail oversight enabled',
    },
    simulatedModules: operationalModules.map((m: string) => ({
      key: m,
      title: m.replace(/_/g, ' ').toUpperCase(),
      status: 'Ready to provision upon activation',
    })),
  };

  res.json(preview);
});

// 5. Create new docket (Governor, Deputy Governor, SysAdmin)
docketsRouter.post('/dockets', authenticate, requireRole('governor', 'deputy_governor', 'sys_admin'), (req: AuthenticatedRequest, res) => {
  const {
    name,
    abbreviation,
    description,
    cecmUserId,
    chiefOfficerUserId,
    docketAdminUserId,
    departments,
    operationalModules,
    projectCategories,
    performanceIndicators,
    reportingRequirements,
    approvalWorkflow,
    notificationRules,
    status = 'draft',
  } = req.body;

  if (!name || !abbreviation || !description) {
    return res.status(400).json({ error: 'Name, abbreviation, and description are required.' });
  }

  const id = abbreviation.toLowerCase().trim().replace(/[^a-z0-9]/g, '-');

  const existing = db.prepare('SELECT id FROM dockets WHERE id = ?').get(id);
  if (existing) {
    return res.status(400).json({ error: `A docket with ID/Abbreviation '${id}' already exists in the County Registry.` });
  }

  const defaultNotifications = notificationRules || [
    { event: 'new_project_registered', notifyRoles: ['cecm', 'chief_officer', 'governor'], channels: ['in_app', 'email'] },
    { event: 'milestone_delayed', notifyRoles: ['cecm', 'project_manager'], channels: ['in_app'] },
    { event: 'inspection_failed', notifyRoles: ['chief_officer', 'field_inspector', 'governor'], channels: ['in_app'] },
  ];

  db.prepare(`
    INSERT INTO dockets (
      id, name, abbreviation, description, cecm_user_id, chief_officer_user_id,
      docket_admin_user_id, departments, operational_modules, project_categories,
      performance_indicators, reporting_requirements, approval_workflow, notification_rules,
      status, is_provisioned, created_by, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, datetime('now'), datetime('now'))
  `).run(
    id,
    name.trim(),
    abbreviation.trim().toUpperCase(),
    description.trim(),
    cecmUserId || null,
    chiefOfficerUserId || null,
    docketAdminUserId || null,
    JSON.stringify(departments || []),
    JSON.stringify(operationalModules || ['projects', 'budget_expenditure', 'inspections']),
    JSON.stringify(projectCategories || ['Infrastructure', 'Service Delivery']),
    JSON.stringify(performanceIndicators || []),
    JSON.stringify(reportingRequirements || { frequency: 'Monthly', mandate: 'County Executive' }),
    JSON.stringify(approvalWorkflow || { stages: ['Officer Drafting', 'Chief Officer Concurrence', 'CECM Endorsement', 'Governor Assent'] }),
    JSON.stringify(defaultNotifications),
    status,
    req.user?.id ?? null
  );

  // Departments table sync
  if (Array.isArray(departments)) {
    const insertDept = db.prepare('INSERT OR REPLACE INTO departments (id, docket_id, name, code) VALUES (?, ?, ?, ?)');
    departments.forEach((dept: any, idx: number) => {
      const deptName = typeof dept === 'string' ? dept : dept.name;
      const deptCode = typeof dept === 'object' && dept.code ? dept.code : `D-${idx + 1}`;
      insertDept.run(`dept-${id}-${idx + 1}`, id, deptName, deptCode);
    });
  }

  // Audit history
  db.prepare(`
    INSERT INTO docket_audit_history (id, docket_id, changed_by, change_type, after_state, reason, timestamp)
    VALUES (?, ?, ?, 'create', ?, ?, datetime('now'))
  `).run(
    crypto.randomUUID(),
    id,
    req.user?.id ?? 'system',
    JSON.stringify({ name, abbreviation, status }),
    'Docket record established in County Registry.'
  );

  logAudit({
    userId: req.user?.id,
    userName: req.user?.full_name,
    userRole: req.user?.role,
    action: 'DOCKET_CREATED',
    resourceType: 'DOCKET',
    resourceId: id,
    details: { name, abbreviation, status },
  });

  // Automatically provision operational workspace when created as active or when a CECM is assigned!
  if (status === 'active' || cecmUserId) {
    DocketProvisioningService.provisionDocket(id, req.user?.id ?? 'system');
  }

  res.status(201).json({
    message: `Docket '${name}' successfully established in Elgeyo-Marakwet County Government registry.`,
    id,
  });
});

// 6. Activate Docket via DocketProvisioningService (Governor, Deputy Governor, SysAdmin)
docketsRouter.post('/dockets/:id/activate', authenticate, requireRole('governor', 'deputy_governor', 'sys_admin'), (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  try {
    const result = DocketProvisioningService.provisionDocket(id, req.user?.id ?? 'system');
    if (!result.success) {
      return res.status(500).json({
        error: `Provisioning failed: ${result.errorMessage}. Docket remains inactive and can be safely retried.`,
        result,
      });
    }

    res.json({
      message: `Docket operational workspace successfully provisioned and activated.`,
      result,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 7. Suspend Docket (Governor, Deputy Governor, SysAdmin)
docketsRouter.post('/dockets/:id/suspend', authenticate, requireRole('governor', 'deputy_governor', 'sys_admin'), (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  const { reason } = req.body;

  try {
    const result = DocketProvisioningService.suspendDocket(id, req.user?.id ?? 'system', reason);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 8. Retry Provisioning (Safe, Idempotent)
docketsRouter.post('/dockets/:id/retry-provisioning', authenticate, requireRole('governor', 'deputy_governor', 'sys_admin'), (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  try {
    const result = DocketProvisioningService.provisionDocket(id, req.user?.id ?? 'system', { forceRetry: true });
    res.json({
      message: 'Provisioning re-executed successfully.',
      result,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// 9. Reconfigure Enabled Modules
docketsRouter.post('/dockets/:id/reconfigure-modules', authenticate, requireRole('governor', 'deputy_governor', 'cecm', 'sys_admin'), (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  const { operationalModules } = req.body;

  const docket = db.prepare('SELECT * FROM dockets WHERE id = ?').get(id) as any;
  if (!docket) return res.status(404).json({ error: 'Docket not found.' });

  // Guard: if docket-isolated user, ensure they are assigned to this docket
  if (isDocketIsolatedUser(req.user) && req.user?.docket_id !== id) {
    return res.status(403).json({ error: 'Access Denied: You may only reconfigure your assigned docket.' });
  }

  // Update docket table
  db.prepare("UPDATE dockets SET operational_modules = ?, updated_at = datetime('now') WHERE id = ?").run(
    JSON.stringify(operationalModules || []),
    id
  );

  // Sync module instances
  const allTemplates = db.prepare('SELECT id, name, default_config FROM module_templates').all() as any[];
  for (const t of allTemplates) {
    const isEnabled = operationalModules.includes(t.id) ? 1 : 0;
    db.prepare(`
      INSERT INTO docket_module_instances (
        id, docket_id, module_template_id, custom_title, is_enabled,
        configuration, provisioning_status, display_order, provisioned_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'active', ?, datetime('now'), datetime('now'))
      ON CONFLICT(docket_id, module_template_id) DO UPDATE SET
        is_enabled = ?,
        updated_at = datetime('now')
    `).run(
      crypto.randomUUID(),
      id,
      t.id,
      t.name,
      isEnabled,
      t.default_config || '{}',
      t.display_order || 1,
      isEnabled
    );
  }

  // Record audit history
  db.prepare(`
    INSERT INTO docket_audit_history (id, docket_id, changed_by, change_type, before_state, after_state, reason, timestamp)
    VALUES (?, ?, ?, 'module_toggle', ?, ?, ?, datetime('now'))
  `).run(
    crypto.randomUUID(),
    id,
    req.user?.id ?? 'system',
    JSON.stringify({ operational_modules: docket.operational_modules }),
    JSON.stringify({ operational_modules: operationalModules }),
    'Operational module suite reconfigured by authorized officer.'
  );

  res.json({ message: 'Operational modules updated successfully.' });
});

// 10. Update General Docket Configuration
docketsRouter.put('/dockets/:id', authenticate, requireRole('governor', 'deputy_governor', 'sys_admin'), (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  const {
    name,
    description,
    cecmUserId,
    chiefOfficerUserId,
    docketAdminUserId,
    departments,
    projectCategories,
    performanceIndicators,
    reportingRequirements,
    approvalWorkflow,
    notificationRules,
  } = req.body;

  const docket = db.prepare('SELECT * FROM dockets WHERE id = ?').get(id) as any;
  if (!docket) return res.status(404).json({ error: 'Docket not found.' });

  db.prepare(`
    UPDATE dockets SET
      name = COALESCE(?, name),
      description = COALESCE(?, description),
      cecm_user_id = ?,
      chief_officer_user_id = ?,
      docket_admin_user_id = ?,
      departments = COALESCE(?, departments),
      project_categories = COALESCE(?, project_categories),
      performance_indicators = COALESCE(?, performance_indicators),
      reporting_requirements = COALESCE(?, reporting_requirements),
      approval_workflow = COALESCE(?, approval_workflow),
      notification_rules = COALESCE(?, notification_rules),
      updated_at = datetime('now')
    WHERE id = ?
  `).run(
    name || null,
    description || null,
    cecmUserId !== undefined ? cecmUserId : docket.cecm_user_id,
    chiefOfficerUserId !== undefined ? chiefOfficerUserId : docket.chief_officer_user_id,
    docketAdminUserId !== undefined ? docketAdminUserId : docket.docket_admin_user_id,
    departments ? JSON.stringify(departments) : null,
    projectCategories ? JSON.stringify(projectCategories) : null,
    performanceIndicators ? JSON.stringify(performanceIndicators) : null,
    reportingRequirements ? JSON.stringify(reportingRequirements) : null,
    approvalWorkflow ? JSON.stringify(approvalWorkflow) : null,
    notificationRules ? JSON.stringify(notificationRules) : null,
    id
  );

  // Sync users table docket assignments & auto-provision when CECM is assigned
  if (cecmUserId) {
    db.prepare('UPDATE users SET docket_id = ? WHERE id = ?').run(id, cecmUserId);
    DocketProvisioningService.provisionDocket(id, req.user?.id ?? 'system');
  }
  if (chiefOfficerUserId) db.prepare('UPDATE users SET docket_id = ? WHERE id = ?').run(id, chiefOfficerUserId);

  // Record audit history
  db.prepare(`
    INSERT INTO docket_audit_history (id, docket_id, changed_by, change_type, before_state, after_state, reason, timestamp)
    VALUES (?, ?, ?, 'update_config', ?, ?, ?, datetime('now'))
  `).run(
    crypto.randomUUID(),
    id,
    req.user?.id ?? 'system',
    JSON.stringify({ name: docket.name, cecm: docket.cecm_user_id }),
    JSON.stringify({ name: name || docket.name, cecm: cecmUserId }),
    'Executive docket configuration updated.'
  );

  res.json({ message: 'Docket configuration updated successfully.' });
});

// 11. View Docket Configuration Audit History
docketsRouter.get('/dockets/:id/audit-history', authenticate, (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  if (!enforceDocketScope(req, res, id, 'DOCKET_AUDIT_HISTORY', id)) return;
  const history = db.prepare(`
    SELECT h.*, u.full_name as changer_name, u.role as changer_role
    FROM docket_audit_history h
    LEFT JOIN users u ON h.changed_by = u.id
    WHERE h.docket_id = ?
    ORDER BY h.timestamp DESC
  `).all(id) as any[];

  res.json(history.map(h => ({
    ...h,
    before_state: h.before_state ? JSON.parse(h.before_state) : null,
    after_state: h.after_state ? JSON.parse(h.after_state) : null,
  })));
});

// =============================================================================
// CUSTOM FORM BUILDER ENDPOINTS
// =============================================================================

// List forms for a docket
docketsRouter.get('/dockets/:id/forms', authenticate, (req: AuthenticatedRequest, res) => {
  if (!enforceDocketScope(req, res, req.params.id, 'DOCKET_FORM', req.params.id)) return;
  const forms = db.prepare(`
    SELECT f.*, u.full_name as creator_name,
           (SELECT COUNT(*) FROM form_submissions WHERE form_id = f.id) as submission_count
    FROM custom_forms f
    LEFT JOIN users u ON f.created_by = u.id
    WHERE f.docket_id = ?
    ORDER BY f.created_at DESC
  `).all(req.params.id);

  res.json(forms);
});

// Get single form with current published schema
docketsRouter.get('/forms/:formId', authenticate, (req: AuthenticatedRequest, res) => {
  const form = db.prepare('SELECT * FROM custom_forms WHERE id = ?').get(req.params.formId) as any;
  if (!form) return res.status(404).json({ error: 'Custom form not found.' });
  if (!enforceDocketScope(req, res, form.docket_id, 'CUSTOM_FORM', form.id)) return;

  const currentVersion = db.prepare(`
    SELECT * FROM form_versions WHERE form_id = ? AND version_number = ?
  `).get(form.id, form.current_version) as any;

  res.json({
    ...form,
    schema: currentVersion ? JSON.parse(currentVersion.fields_schema) : [],
    versionInfo: currentVersion,
  });
});

// Create/Draft new custom form (CECM, Chief Officer, Docket Admin, Governor)
docketsRouter.post('/dockets/:id/forms', authenticate, requireRole('governor', 'cecm', 'chief_officer', 'docket_admin', 'sys_admin'), (req: AuthenticatedRequest, res) => {
  const { id: docketId } = req.params;
  if (!enforceDocketScope(req, res, docketId, 'DOCKET_FORM', docketId)) return;
  const { title, description, category, formKey, fieldsSchema } = req.body;

  // Guard: if docket is suspended, reject
  const docketCheck = checkDocketNotSuspended(docketId);
  if (!docketCheck.ok) return res.status(403).json({ error: docketCheck.error });

  if (!title || !fieldsSchema || !Array.isArray(fieldsSchema)) {
    return res.status(400).json({ error: 'Form title and fields schema array are required.' });
  }

  const key = (formKey || title.toLowerCase().replace(/[^a-z0-9]/g, '-')).trim();
  const formId = crypto.randomUUID();
  const versionId = crypto.randomUUID();

  db.prepare(`
    INSERT INTO custom_forms (
      id, docket_id, form_key, title, description, category,
      is_published, current_version, created_by, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, 1, 1, ?, datetime('now'), datetime('now'))
  `).run(
    formId,
    docketId,
    key,
    title.trim(),
    description || null,
    category || 'general',
    req.user?.id ?? 'system'
  );

  db.prepare(`
    INSERT INTO form_versions (
      id, form_id, version_number, fields_schema, changelog,
      published_by, published_at
    ) VALUES (?, ?, 1, ?, 'Initial published version', ?, datetime('now'))
  `).run(
    versionId,
    formId,
    JSON.stringify(fieldsSchema),
    req.user?.id ?? 'system'
  );

  res.status(201).json({ message: 'Custom form created and published.', id: formId });
});

// Publish a new version of an existing form (Immutable Versioning)
docketsRouter.post('/forms/:formId/publish', authenticate, requireRole('governor', 'cecm', 'chief_officer', 'docket_admin', 'sys_admin'), (req: AuthenticatedRequest, res) => {
  const { formId } = req.params;
  const { fieldsSchema, changelog, title, description } = req.body;

  const form = db.prepare('SELECT * FROM custom_forms WHERE id = ?').get(formId) as any;
  if (!form) return res.status(404).json({ error: 'Form not found.' });
  if (!enforceDocketScope(req, res, form.docket_id, 'CUSTOM_FORM', form.id)) return;

  // Guard: check docket status
  const docketCheck = checkDocketNotSuspended(form.docket_id);
  if (!docketCheck.ok) return res.status(403).json({ error: docketCheck.error });

  const nextVersion = (form.current_version || 1) + 1;
  const versionId = crypto.randomUUID();

  db.prepare(`
    INSERT INTO form_versions (
      id, form_id, version_number, fields_schema, changelog, published_by, published_at
    ) VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
  `).run(
    versionId,
    formId,
    nextVersion,
    JSON.stringify(fieldsSchema),
    changelog || `Updated to version ${nextVersion}`,
    req.user?.id ?? 'system'
  );

  db.prepare(`
    UPDATE custom_forms SET
      current_version = ?,
      title = COALESCE(?, title),
      description = COALESCE(?, description),
      is_published = 1,
      updated_at = datetime('now')
    WHERE id = ?
  `).run(nextVersion, title || null, description || null, formId);

  res.json({ message: `Form published as version ${nextVersion}. Historical submissions preserved.`, version: nextVersion });
});

// Submit Form Response with Server-Side Validation
docketsRouter.post('/forms/:formId/submissions', authenticate, (req: AuthenticatedRequest, res) => {
  const { formId } = req.params;
  const { responses } = req.body;

  const form = db.prepare('SELECT * FROM custom_forms WHERE id = ?').get(formId) as any;
  if (!form) return res.status(404).json({ error: 'Form not found.' });
  if (!enforceDocketScope(req, res, form.docket_id, 'CUSTOM_FORM', form.id)) return;

  // Guard: check docket not suspended
  const docketCheck = checkDocketNotSuspended(form.docket_id);
  if (!docketCheck.ok) return res.status(403).json({ error: docketCheck.error });

  // Fetch current version schema
  const versionRow = db.prepare('SELECT id, fields_schema FROM form_versions WHERE form_id = ? AND version_number = ?').get(formId, form.current_version) as any;
  if (!versionRow) return res.status(500).json({ error: 'Active form schema version not found.' });

  const fields = JSON.parse(versionRow.fields_schema) as any[];
  const errors: string[] = [];

  // Strict server-side validation against schema
  for (const field of fields) {
    if (!field.active) continue;
    const value = responses?.[field.key];

    if (field.required && (value === undefined || value === null || value === '')) {
      errors.push(`Field '${field.label || field.key}' is required.`);
      continue;
    }

    if (value !== undefined && value !== null && value !== '') {
      if (field.type === 'number' || field.type === 'currency') {
        if (isNaN(Number(value))) {
          errors.push(`Field '${field.label || field.key}' must be a valid number.`);
        }
      }
      if (field.type === 'dropdown' && Array.isArray(field.options)) {
        if (!field.options.includes(value)) {
          errors.push(`Invalid option selected for '${field.label || field.key}'.`);
        }
      }
    }
  }

  if (errors.length > 0) {
    return res.status(400).json({ error: 'Server Validation Failed', details: errors });
  }

  const submissionId = crypto.randomUUID();
  db.prepare(`
    INSERT INTO form_submissions (
      id, form_id, form_version_id, docket_id, submitted_by,
      submission_data, status, submitted_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, 'submitted', datetime('now'), datetime('now'))
  `).run(
    submissionId,
    formId,
    versionRow.id,
    form.docket_id,
    req.user?.id ?? 'system',
    JSON.stringify(responses)
  );

  // Central County Event & Live notification
  try {
    CountyEventService.recordEvent({
      eventType: 'custom_form_submitted',
      actingUser: {
        id: req.user?.id ?? 'system',
        fullName: req.user?.full_name ?? 'County Officer',
        role: req.user?.role ?? 'officer',
      },
      docketId: form.docket_id,
      relatedRecordId: submissionId,
      relatedRecordType: 'custom_form',
      summary: `Survey/Form "${form.title}" response submitted by ${req.user?.full_name ?? 'Officer'}.`,
      severity: 'info',
    });
  } catch {
    // ignore
  }

  res.status(201).json({ message: 'Form submission recorded successfully.', submissionId });
});

// View submissions for a form
docketsRouter.get('/forms/:formId/submissions', authenticate, (req: AuthenticatedRequest, res) => {
  const form = db.prepare('SELECT docket_id FROM custom_forms WHERE id = ?').get(req.params.formId) as any;
  if (!form) return res.status(404).json({ error: 'Form not found.' });
  if (!enforceDocketScope(req, res, form.docket_id, 'CUSTOM_FORM_SUBMISSION', req.params.formId)) return;

  const submissions = db.prepare(`
    SELECT s.*, u.full_name as submitter_name, u.role as submitter_role, v.version_number
    FROM form_submissions s
    LEFT JOIN users u ON s.submitted_by = u.id
    LEFT JOIN form_versions v ON s.form_version_id = v.id
    WHERE s.form_id = ?
    ORDER BY s.submitted_at DESC
  `).all(req.params.formId) as any[];

  res.json(submissions.map(s => ({
    ...s,
    submission_data: JSON.parse(s.submission_data || '{}'),
  })));
});

// =============================================================================
// SERVICE & INFRASTRUCTURE ASSET REGISTER ENDPOINTS
// =============================================================================

// List assets in docket
docketsRouter.get('/dockets/:id/assets', authenticate, (req: AuthenticatedRequest, res) => {
  if (!enforceDocketScope(req, res, req.params.id, 'DOCKET_ASSET', req.params.id)) return;
  const assets = db.prepare(`
    SELECT a.*, u.full_name as creator_name
    FROM service_infrastructure_assets a
    LEFT JOIN users u ON a.created_by = u.id
    WHERE a.docket_id = ?
    ORDER BY a.created_at DESC
  `).all(req.params.id) as any[];

  res.json(assets.map(a => ({
    ...a,
    maintenance_history: JSON.parse(a.maintenance_history || '[]'),
  })));
});

// Register new infrastructure asset
docketsRouter.post('/dockets/:id/assets', authenticate, (req: AuthenticatedRequest, res) => {
  const { id: docketId } = req.params;
  if (!enforceDocketScope(req, res, docketId, 'DOCKET_ASSET', docketId)) return;
  const { name, category, description, subCounty, ward, latitude, longitude, conditionStatus, operationalStatus } = req.body;

  // Guard: check docket status
  const docketCheck = checkDocketNotSuspended(docketId);
  if (!docketCheck.ok) return res.status(403).json({ error: docketCheck.error });

  if (!name || !category || !subCounty || !ward) {
    return res.status(400).json({ error: 'Asset name, category, sub-county, and ward are required.' });
  }

  const docket = db.prepare('SELECT abbreviation FROM dockets WHERE id = ?').get(docketId) as any;
  const count = (db.prepare('SELECT COUNT(*) as count FROM service_infrastructure_assets WHERE docket_id = ?').get(docketId) as any)?.count || 0;
  const assetCode = `EMC/${docket?.abbreviation || 'AST'}/AST-${String(count + 1).padStart(3, '0')}`;

  const assetId = crypto.randomUUID();
  db.prepare(`
    INSERT INTO service_infrastructure_assets (
      id, docket_id, asset_code, name, category, description,
      sub_county, ward, latitude, longitude, condition_status, operational_status,
      created_by, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))
  `).run(
    assetId,
    docketId,
    assetCode,
    name.trim(),
    category,
    description || null,
    subCounty,
    ward,
    latitude ? Number(latitude) : null,
    longitude ? Number(longitude) : null,
    conditionStatus || 'good',
    operationalStatus || 'operational',
    req.user?.id ?? 'system'
  );

  res.status(201).json({ message: 'Asset registered in service infrastructure directory.', id: assetId, assetCode });
});

// Update asset condition / add maintenance record
docketsRouter.put('/assets/:assetId', authenticate, (req: AuthenticatedRequest, res) => {
  const { assetId } = req.params;
  const { conditionStatus, operationalStatus, maintenanceEntry } = req.body;

  const asset = db.prepare('SELECT * FROM service_infrastructure_assets WHERE id = ?').get(assetId) as any;
  if (!asset) return res.status(404).json({ error: 'Asset not found.' });
  if (!enforceDocketScope(req, res, asset.docket_id, 'DOCKET_ASSET', assetId)) return;

  const history = JSON.parse(asset.maintenance_history || '[]');
  if (maintenanceEntry) {
    history.push({
      date: new Date().toISOString(),
      officer: req.user?.full_name || 'County Officer',
      notes: maintenanceEntry,
      newCondition: conditionStatus || asset.condition_status,
    });
  }

  db.prepare(`
    UPDATE service_infrastructure_assets SET
      condition_status = COALESCE(?, condition_status),
      operational_status = COALESCE(?, operational_status),
      maintenance_history = ?,
      updated_at = datetime('now')
    WHERE id = ?
  `).run(conditionStatus || null, operationalStatus || null, JSON.stringify(history), assetId);

  res.json({ message: 'Asset status and maintenance log updated.' });
});

// =============================================================================
// DOCKET STATUTORY REPORTS ENDPOINTS
// =============================================================================

// List reports
docketsRouter.get('/dockets/:id/reports', authenticate, (req: AuthenticatedRequest, res) => {
  if (!enforceDocketScope(req, res, req.params.id, 'DOCKET_REPORT', req.params.id)) return;
  const reports = db.prepare(`
    SELECT r.*, u.full_name as submitter_name
    FROM docket_reports r
    LEFT JOIN users u ON r.submitted_by = u.id
    WHERE r.docket_id = ?
    ORDER BY r.created_at DESC
  `).all(req.params.id) as any[];

  res.json(reports);
});

// Submit periodic report
docketsRouter.post('/dockets/:id/reports', authenticate, (req: AuthenticatedRequest, res) => {
  const { id: docketId } = req.params;
  if (!enforceDocketScope(req, res, docketId, 'DOCKET_REPORT', docketId)) return;
  const { reportTitle, reportingPeriod, financialYear, content } = req.body;

  const docketCheck = checkDocketNotSuspended(docketId);
  if (!docketCheck.ok) return res.status(403).json({ error: docketCheck.error });

  if (!reportTitle || !reportingPeriod || !financialYear || !content) {
    return res.status(400).json({ error: 'Report title, reporting period, financial year, and content are required.' });
  }

  const id = crypto.randomUUID();
  db.prepare(`
    INSERT INTO docket_reports (
      id, docket_id, report_title, reporting_period, financial_year,
      content, status, submitted_by, submitted_at, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, 'submitted', ?, datetime('now'), datetime('now'), datetime('now'))
  `).run(
    id,
    docketId,
    reportTitle.trim(),
    reportingPeriod,
    financialYear,
    typeof content === 'string' ? content : JSON.stringify(content),
    req.user?.id ?? 'system'
  );

  res.status(201).json({ message: 'Periodic statutory report submitted for executive review.', id });
});
