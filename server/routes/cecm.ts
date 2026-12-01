import { Router } from 'express';
import crypto from 'node:crypto';
import { db } from '../db';
import {
  authenticate,
  type AuthenticatedRequest,
  resolveScopedDocketId,
  isProjectAssignedUser,
  getAssignedProjectIdsForUser,
  logAudit,
} from '../auth';

export const cecmRouter = Router();

const SUBCOUNTIES = ['Keiyo North', 'Keiyo South', 'Marakwet East', 'Marakwet West'] as const;

const CECM_NAV_MAP: Record<string, string[]> = {
  'cecm-dashboard': ['core', 'projects', 'dashboards', 'analytics'],
  projects: ['projects'],
  gis: ['gis', 'projects'],
  'cecm-staff': ['core', 'staff', 'projects', 'hr'],
  'cecm-facilities': ['facilities', 'assets', 'health_ops', 'sector_registers', 'resources'],
  'cecm-service-delivery': ['service_delivery', 'citizen_services', 'workflows'],
  'cecm-budget': ['finance', 'budgets', 'procurement'],
  'cecm-analytics': ['performance', 'analytics', 'kpis', 'reports'],
  'cecm-reports': ['reports', 'performance', 'analytics'],
  notifications: ['core', 'notifications'],
  'cecm-users': ['core', 'users', 'staff'],
  'cecm-settings': ['core', 'settings'],
};

function parseJsonSafe<T>(raw: any, fallback: T): T {
  if (raw === null || raw === undefined) return fallback;
  if (typeof raw !== 'string') return raw as T;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function resolveEffectiveDocketId(req: AuthenticatedRequest, res: any): string | null {
  const requested = typeof req.query.docketId === 'string' ? req.query.docketId : undefined;
  const scope = resolveScopedDocketId(req, res, requested, 'CECM_COMMAND_CENTRE');
  if (!scope.ok) return null;

  if (scope.docketId) {
    return scope.docketId;
  }

  // County-wide viewer (Governor / Deputy Governor / Sys Admin / Auditor) without ?docketId=
  const firstActive = db
    .prepare("SELECT id FROM dockets WHERE status = 'active' ORDER BY name ASC LIMIT 1")
    .get() as { id: string } | undefined;

  if (!firstActive) {
    const anyDocket = db.prepare('SELECT id FROM dockets ORDER BY name ASC LIMIT 1').get() as { id: string } | undefined;
    if (!anyDocket) {
      res.status(404).json({ error: 'No county dockets configured.' });
      return null;
    }
    return anyDocket.id;
  }

  return firstActive.id;
}

function getHydratedDocket(docketId: string) {
  const row = db
    .prepare(`
      SELECT d.*,
             c.full_name as cecm_name, c.email as cecm_email,
             co.full_name as chief_officer_name, co.email as chief_officer_email,
             da.full_name as docket_admin_name
      FROM dockets d
      LEFT JOIN users c ON d.cecm_user_id = c.id
      LEFT JOIN users co ON d.chief_officer_user_id = co.id
      LEFT JOIN users da ON d.docket_admin_user_id = da.id
      WHERE d.id = ?
    `)
    .get(docketId) as any;

  if (!row) return null;

  return {
    ...row,
    departments: parseJsonSafe<any[]>(row.departments, []),
    operational_modules: parseJsonSafe<string[]>(row.operational_modules, []),
    project_categories: parseJsonSafe<string[]>(row.project_categories, []),
    performance_indicators: parseJsonSafe<any[]>(row.performance_indicators, []),
    reporting_requirements: parseJsonSafe<Record<string, any>>(row.reporting_requirements, {}),
    approval_workflow: parseJsonSafe<Record<string, any>>(row.approval_workflow, {}),
  };
}

function computeEnabledNavKeys(docketModules: string[], permissions: string[], role: string): string[] {
  const alwaysEnabled = new Set(['cecm-dashboard', 'projects', 'gis', 'notifications', 'cecm-settings']);
  const keys = new Set<string>(alwaysEnabled);

  const normalizedMods = new Set(docketModules.map(m => String(m).toLowerCase()));

  if (
    normalizedMods.has('assets') ||
    normalizedMods.has('facilities') ||
    normalizedMods.has('health_ops') ||
    normalizedMods.has('sector_registers') ||
    docketModules.length === 0
  ) {
    keys.add('cecm-facilities');
  } else {
    keys.add('cecm-facilities');
  }

  keys.add('cecm-staff');
  keys.add('cecm-service-delivery');
  keys.add('cecm-budget');
  keys.add('cecm-analytics');
  keys.add('cecm-reports');

  // Department user management for CECM, Chief Officer, Docket Admin, Sys Admin
  if (
    ['cecm', 'chief_officer', 'docket_admin', 'sys_admin'].includes(role) ||
    permissions.includes('manage_department_users')
  ) {
    keys.add('cecm-users');
  }

  return Object.keys(CECM_NAV_MAP).filter(k => keys.has(k));
}

// 1. Dynamic CECM Workspace Provisioning Context
cecmRouter.get('/cecm/workspace-context', authenticate, (req: AuthenticatedRequest, res) => {
  try {
    const docketId = resolveEffectiveDocketId(req, res);
    if (!docketId) return;

    const docket = getHydratedDocket(docketId);
    if (!docket) {
      return res.status(404).json({ error: 'Assigned docket workspace not found.' });
    }

    const departments = db
      .prepare('SELECT id, docket_id, name, code, director_name, created_at FROM departments WHERE docket_id = ? ORDER BY name ASC')
      .all(docketId) as any[];

    const authorizedUsers = db
      .prepare(`
        SELECT id, national_id_or_payroll, full_name, email, role, designation,
               department_id, sub_county, ward, assigned_project_id, phone, is_active, last_login_at
        FROM users
        WHERE docket_id = ? AND is_active = 1
        ORDER BY full_name ASC
      `)
      .all(docketId) as any[];

    const workspace = db
      .prepare('SELECT id, docket_id, layout_config, notification_rules, approval_chain, provisioned_version, last_provisioned_at, status FROM docket_workspaces WHERE docket_id = ?')
      .get(docketId) as any;

    const moduleInstances = db
      .prepare(`
        SELECT dmi.*, mt.name as template_name, mt.category as template_category
        FROM docket_module_instances dmi
        LEFT JOIN module_templates mt ON dmi.module_template_id = mt.id
        WHERE dmi.docket_id = ? AND dmi.is_enabled = 1
        ORDER BY dmi.display_order ASC
      `)
      .all(docketId) as any[];

    const enabledNavKeys = computeEnabledNavKeys(
      docket.operational_modules || [],
      req.user!.permissions || [],
      req.user!.role
    );

    const reportingStructure = {
      countyExecutive: ['H.E. The Governor', 'H.E. The Deputy Governor'],
      cecm: docket.cecm_name
        ? { id: docket.cecm_user_id, name: docket.cecm_name, email: docket.cecm_email, title: `CECM — ${docket.name}` }
        : null,
      chiefOfficer: docket.chief_officer_name
        ? { id: docket.chief_officer_user_id, name: docket.chief_officer_name, email: docket.chief_officer_email, title: `Chief Officer — ${docket.name}` }
        : null,
      docketAdmin: docket.docket_admin_name
        ? { id: docket.docket_admin_user_id, name: docket.docket_admin_name, title: 'Docket Operational Administrator' }
        : null,
      directorsCount: departments.filter(d => Boolean(d.director_name)).length,
      technicalManagersCount: authorizedUsers.filter(u => ['project_manager', 'dept_officer', 'engineer'].includes(u.role)).length,
      fieldStaffCount: authorizedUsers.filter(u => ['field_officer', 'field_inspector', 'sub_county_officer', 'ward_officer'].includes(u.role)).length,
    };

    res.json({
      user: {
        id: req.user!.id,
        fullName: req.user!.full_name,
        email: req.user!.email,
        role: req.user!.role,
        designation: req.user!.designation,
        docketId: req.user!.docket_id,
        departmentId: req.user!.department_id,
      },
      docket,
      departments,
      permissions: req.user!.permissions || [],
      authorizedUsersCount: authorizedUsers.length,
      authorizedUsers,
      reportingStructure,
      operationalModules: docket.operational_modules || [],
      moduleInstances,
      workspace: workspace
        ? {
            ...workspace,
            layout_config: parseJsonSafe(workspace.layout_config, {}),
            notification_rules: parseJsonSafe(workspace.notification_rules, []),
            approval_chain: parseJsonSafe(workspace.approval_chain, []),
          }
        : null,
      enabledNavKeys,
      canSwitchDepartments: false,
      isReadOnlyTreasury: req.user!.role === 'cecm' && !req.user!.permissions.includes('manage_central_treasury'),
    });
  } catch (err: any) {
    console.error('[CECM Workspace Context Error]', err);
    res.status(500).json({ error: 'Failed to resolve CECM workspace context.' });
  }
});

// 2. CECM Command Centre Consolidated Departmental Dashboard
cecmRouter.get('/cecm/command-centre', authenticate, (req: AuthenticatedRequest, res) => {
  try {
    const docketId = resolveEffectiveDocketId(req, res);
    if (!docketId) return;

    const docket = getHydratedDocket(docketId);
    if (!docket) {
      return res.status(404).json({ error: 'Docket not found.' });
    }

    // Fetch docket projects (strictly project-assignment filtered for field officers & engineers)
    let projectsQuery = `
      SELECT p.*,
             fo.full_name as assigned_field_officer_name,
             eng.full_name as assigned_engineer_name
      FROM projects p
      LEFT JOIN users fo ON p.assigned_field_officer_id = fo.id
      LEFT JOIN users eng ON p.assigned_engineer_id = eng.id
      WHERE p.docket_id = ?
    `;
    const projectParams: any[] = [docketId];

    if (isProjectAssignedUser(req.user)) {
      const assignedIds = getAssignedProjectIdsForUser(req.user!.id);
      if (assignedIds.length === 0) {
        projectsQuery += ' AND 1=0';
      } else {
        const placeholders = assignedIds.map(() => '?').join(',');
        projectsQuery += ` AND p.id IN (${placeholders})`;
        projectParams.push(...assignedIds);
      }
    }
    projectsQuery += ' ORDER BY p.updated_at DESC, p.created_at DESC';

    const projects = db.prepare(projectsQuery).all(...projectParams) as any[];

    const total = projects.length;
    const ongoing = projects.filter(p => p.status === 'ongoing').length;
    const completed = projects.filter(p => p.status === 'completed').length;
    const delayed = projects.filter(p => p.status === 'delayed').length;
    const planning = projects.filter(p => p.status === 'planning' || p.status === 'procurement').length;
    const pendingApproval = projects.filter(p => p.approval_status === 'pending_approval').length;
    const avgPhysicalProgress =
      total > 0
        ? Math.round((projects.reduce((s, p) => s + Number(p.progress_percentage || 0), 0) / total) * 10) / 10
        : 0;
    const projectBudgetTotal = projects.reduce((s, p) => s + Number(p.budget_allocated || 0), 0);
    const projectExpenditureTotal = projects.reduce((s, p) => s + Number(p.expenditure_to_date || 0), 0);

    // Budget & Expenditure from Treasury allocations + legacy vote heads
    const allocAgg = db
      .prepare(`
        SELECT COALESCE(SUM(original_amount), 0) as original_total,
               COALESCE(SUM(current_amount), 0) as current_total,
               COALESCE(SUM(CASE WHEN classification = 'development' THEN current_amount ELSE 0 END), 0) as dev_total,
               COALESCE(SUM(CASE WHEN classification = 'recurrent' THEN current_amount ELSE 0 END), 0) as rec_total
        FROM budget_allocations
        WHERE docket_id = ? AND status != 'frozen'
      `)
      .get(docketId) as any;

    const expAgg = db
      .prepare(`
        SELECT COALESCE(SUM(e.amount), 0) as exp_total,
               COALESCE(SUM(CASE WHEN ba.classification = 'development' THEN e.amount ELSE 0 END), 0) as dev_exp,
               COALESCE(SUM(CASE WHEN ba.classification = 'recurrent' THEN e.amount ELSE 0 END), 0) as rec_exp
        FROM expenditures e
        LEFT JOIN budget_allocations ba ON e.allocation_id = ba.id
        WHERE e.docket_id = ? AND e.status IN ('approved', 'posted')
      `)
      .get(docketId) as any;

    const commAgg = db
      .prepare(`
        SELECT COALESCE(SUM(commitment_amount - liquidated_amount), 0) as net_commitments
        FROM commitments
        WHERE docket_id = ? AND status IN ('active', 'partially_liquidated')
      `)
      .get(docketId) as any;

    const legacyBudgetAgg = db
      .prepare(`
        SELECT COALESCE(SUM(total_allocation), 0) as total_alloc,
               COALESCE(SUM(development_allocation), 0) as dev_alloc,
               COALESCE(SUM(recurrent_allocation), 0) as rec_alloc,
               COALESCE(SUM(expenditure_recorded), 0) as exp_rec
        FROM budgets
        WHERE docket_id = ?
      `)
      .get(docketId) as any;

    const hasTreasuryAlloc = Number(allocAgg?.current_total || 0) > 0;
    const approvedBudget = hasTreasuryAlloc
      ? Number(allocAgg.original_total || 0)
      : Number(legacyBudgetAgg?.total_alloc || 0) || projectBudgetTotal;
    const revisedBudget = hasTreasuryAlloc
      ? Number(allocAgg.current_total || 0)
      : approvedBudget;
    const actualExpenditure = hasTreasuryAlloc
      ? Number(expAgg?.exp_total || 0)
      : Number(legacyBudgetAgg?.exp_rec || 0) || projectExpenditureTotal;
    const commitments = Math.max(0, Number(commAgg?.net_commitments || 0));
    const availableBalance = revisedBudget - actualExpenditure - commitments;
    const utilizationPct = revisedBudget > 0 ? Math.round((actualExpenditure / revisedBudget) * 1000) / 10 : 0;

    // Workforce stats
    const hrRow = db
      .prepare(`
        SELECT COUNT(*) as total_hr,
               SUM(CASE WHEN employment_status = 'active' THEN 1 ELSE 0 END) as active_hr
        FROM staff_records
        WHERE docket_id = ? AND is_archived = 0
      `)
      .get(docketId) as any;

    const userAccounts = db
      .prepare(`
        SELECT id, role, is_active, assigned_project_id
        FROM users
        WHERE docket_id = ?
      `)
      .all(docketId) as any[];

    const activeAccounts = userAccounts.filter(u => u.is_active === 1);
    const fieldOfficersCount = activeAccounts.filter(u => ['field_officer', 'field_inspector'].includes(u.role)).length;
    const engineersCount = activeAccounts.filter(u => ['engineer', 'project_manager'].includes(u.role)).length;

    // Service Delivery stats (from ServiceDeliveryEngine + citizen requests)
    const sdRow = db
      .prepare(`
        SELECT COUNT(*) as total_cases,
               SUM(CASE WHEN status IN ('resolved', 'closed') THEN 1 ELSE 0 END) as resolved_cases,
               SUM(CASE WHEN status NOT IN ('resolved', 'closed', 'cancelled', 'rejected') THEN 1 ELSE 0 END) as open_cases,
               SUM(CASE WHEN status = 'escalated' OR (sla_due_at IS NOT NULL AND sla_due_at < datetime('now') AND status NOT IN ('resolved', 'closed', 'cancelled', 'rejected')) THEN 1 ELSE 0 END) as overdue_cases,
               COALESCE(AVG(CASE WHEN resolution_time_hours IS NOT NULL THEN resolution_time_hours END), 0) as avg_hours
        FROM service_delivery_records
        WHERE docket_id = ?
      `)
      .get(docketId) as any;

    const totalCases = Number(sdRow?.total_cases || 0);
    const resolvedCases = Number(sdRow?.resolved_cases || 0);
    const openCases = Number(sdRow?.open_cases || 0);
    const overdueCases = Number(sdRow?.overdue_cases || 0);
    const slaCompliancePct = totalCases > 0 ? Math.max(0, Math.round(((totalCases - overdueCases) / totalCases) * 1000) / 10) : 100;

    // Pending actions
    const overdueMilestones = db
      .prepare(`
        SELECT pm.id, pm.title, pm.due_date, p.id as project_id, p.title as project_title, p.project_code
        FROM project_milestones pm
        JOIN projects p ON pm.project_id = p.id
        WHERE p.docket_id = ? AND pm.status != 'completed' AND pm.due_date < date('now')
        ORDER BY pm.due_date ASC
        LIMIT 8
      `)
      .all(docketId) as any[];

    const openCorrectiveActions = db
      .prepare(`
        SELECT ca.id, ca.finding, ca.due_date, ca.status, p.title as project_title
        FROM corrective_actions ca
        LEFT JOIN projects p ON ca.project_id = p.id
        WHERE ca.docket_id = ? AND ca.status != 'resolved'
        ORDER BY ca.due_date ASC
        LIMIT 8
      `)
      .all(docketId) as any[];

    const pendingReports = db
      .prepare("SELECT COUNT(*) as c FROM docket_reports WHERE docket_id = ? AND status = 'draft'")
      .get(docketId) as { c: number };

    // Recent activities
    const recentActivities = db
      .prepare(`
        SELECT id, event_type, user_name, user_role, related_record_id, related_record_type, summary, severity, created_at
        FROM activity_feed
        WHERE docket_id = ?
        ORDER BY created_at DESC
        LIMIT 12
      `)
      .all(docketId) as any[];

    // Sub-county breakdown
    const subCountyBreakdown = SUBCOUNTIES.map(sc => {
      const scProjects = projects.filter(p => p.sub_county === sc);
      return {
        subCounty: sc,
        projectCount: scProjects.length,
        completedCount: scProjects.filter(p => p.status === 'completed').length,
        delayedCount: scProjects.filter(p => p.status === 'delayed').length,
        mappedGisCount: scProjects.filter(p => p.latitude !== null && p.longitude !== null).length,
        totalBudget: scProjects.reduce((s, p) => s + Number(p.budget_allocated || 0), 0),
        totalExpenditure: scProjects.reduce((s, p) => s + Number(p.expenditure_to_date || 0), 0),
      };
    });

    // Live DB-derived alerts
    const alerts: Array<{ id: string; category: string; severity: 'critical' | 'warning' | 'info'; title: string; message: string; linkSection: string }> = [];

    if (delayed > 0) {
      alerts.push({
        id: 'alert-delayed-projects',
        category: 'delayed_projects',
        severity: 'critical',
        title: `${delayed} Delayed Departmental Project${delayed > 1 ? 's' : ''}`,
        message: 'Projects have slipped past schedule and require CECM corrective review.',
        linkSection: 'projects',
      });
    }

    if (overdueMilestones.length > 0) {
      alerts.push({
        id: 'alert-overdue-milestones',
        category: 'overdue_milestones',
        severity: 'warning',
        title: `${overdueMilestones.length} Overdue Project Milestone${overdueMilestones.length > 1 ? 's' : ''}`,
        message: `Earliest due: ${overdueMilestones[0].project_title} (${overdueMilestones[0].due_date}).`,
        linkSection: 'projects',
      });
    }

    if (utilizationPct >= 85) {
      alerts.push({
        id: 'alert-budget-threshold',
        category: 'budget_threshold',
        severity: utilizationPct >= 95 ? 'critical' : 'warning',
        title: `Budget Utilization at ${utilizationPct}%`,
        message: 'Departmental expenditure is approaching or above the 85% Treasury threshold.',
        linkSection: 'cecm-budget',
      });
    }

    if (pendingReports.c > 0) {
      alerts.push({
        id: 'alert-pending-reports',
        category: 'pending_reports',
        severity: 'warning',
        title: `${pendingReports.c} Pending Draft Report${pendingReports.c > 1 ? 's' : ''}`,
        message: 'Periodic departmental compliance report awaits endorsement.',
        linkSection: 'cecm-reports',
      });
    }

    if (overdueCases > 0) {
      alerts.push({
        id: 'alert-sla-breaches',
        category: 'service_delivery_sla',
        severity: 'critical',
        title: `${overdueCases} Service Delivery SLA Breach / Escalation${overdueCases > 1 ? 's' : ''}`,
        message: 'Active citizen or departmental service cases exceeded target turnaround.',
        linkSection: 'cecm-service-delivery',
      });
    }

    // Stale ongoing projects (> 30 days without progress update)
    const staleProjectsCount = db
      .prepare(`
        SELECT COUNT(*) as c
        FROM projects p
        WHERE p.docket_id = ?
          AND p.status = 'ongoing'
          AND COALESCE(
            (SELECT MAX(ppu.created_at) FROM project_progress_updates ppu WHERE ppu.project_id = p.id),
            p.updated_at,
            p.created_at
          ) < datetime('now', '-30 days')
      `)
      .get(docketId) as { c: number };

    if (staleProjectsCount.c > 0) {
      alerts.push({
        id: 'alert-stale-field-updates',
        category: 'missing_field_updates',
        severity: 'warning',
        title: `${staleProjectsCount.c} Ongoing Project${staleProjectsCount.c > 1 ? 's' : ''} Missing Recent Field Update`,
        message: 'No field inspection or progress submission recorded within the past 30 days.',
        linkSection: 'projects',
      });
    }

    // Upcoming deadlines within 30 days
    const upcomingDeadlines = projects.filter(p => {
      if (p.status === 'completed' || !p.expected_end_date) return false;
      const diffDays = (new Date(p.expected_end_date).getTime() - Date.now()) / (1000 * 60 * 60 * 24);
      return diffDays >= 0 && diffDays <= 30;
    });

    if (upcomingDeadlines.length > 0) {
      alerts.push({
        id: 'alert-upcoming-deadlines',
        category: 'upcoming_deadlines',
        severity: 'info',
        title: `${upcomingDeadlines.length} Project Deadline${upcomingDeadlines.length > 1 ? 's' : ''} Within 30 Days`,
        message: `Next completion due: ${upcomingDeadlines[0].title} (${upcomingDeadlines[0].expected_end_date}).`,
        linkSection: 'projects',
      });
    }

    // Health medicine shortage alerts when Health Services
    if (docketId === 'health-services') {
      try {
        const medAlerts = db
          .prepare(`
            SELECT hmi.id, hmi.item_name, hmi.reorder_threshold, hmi.expiry_date,
                   COALESCE((SELECT SUM(CASE WHEN m.movement_type IN ('receipt','adjustment_in','transfer_in') THEN m.quantity ELSE -m.quantity END)
                             FROM medical_stock_movements m WHERE m.inventory_id = hmi.id), 0) as current_qty
            FROM health_medicine_inventory hmi
            WHERE hmi.docket_id = 'health-services'
          `)
          .all() as any[];

        const lowStockCount = medAlerts.filter(m => Number(m.current_qty) <= Number(m.reorder_threshold)).length;
        if (lowStockCount > 0) {
          alerts.push({
            id: 'alert-medicine-shortages',
            category: 'medicine_shortages',
            severity: 'critical',
            title: `${lowStockCount} Essential Medicine Batch${lowStockCount > 1 ? 'es' : ''} Below Reorder Level`,
            message: 'Immediate pharmacy replenishment or inter-facility stock transfer recommended.',
            linkSection: 'cecm-facilities',
          });
        }
      } catch {
        // ignore if health tables not yet initialized
      }
    }

    // Sector resource low-stock check
    try {
      const lowResources = db
        .prepare(`
          SELECT COUNT(*) as c FROM (
            SELECT dr.id, dr.reorder_threshold,
                   COALESCE((SELECT SUM(CASE WHEN drm.movement_type IN ('receipt','adjustment_in') THEN drm.quantity ELSE -drm.quantity END)
                             FROM docket_resource_movements drm WHERE drm.resource_id = dr.id), 0) as qty
            FROM docket_resources dr
            WHERE dr.docket_id = ?
          ) t WHERE t.qty <= t.reorder_threshold
        `)
        .get(docketId) as { c: number };
      if (lowResources.c > 0) {
        alerts.push({
          id: 'alert-docket-resources',
          category: 'resource_shortage',
          severity: 'warning',
          title: `${lowResources.c} Departmental Resource Item${lowResources.c > 1 ? 's' : ''} Low on Stock`,
          message: 'Departmental inventory threshold reached in Facilities & Assets.',
          linkSection: 'cecm-facilities',
        });
      }
    } catch {}

    res.json({
      generatedAt: new Date().toISOString(),
      docket,
      projectStats: {
        total,
        ongoing,
        completed,
        delayed,
        planning,
        pendingApproval,
        avgPhysicalProgress,
        projectBudgetTotal,
        projectExpenditureTotal,
      },
      budgetStats: {
        approvedBudget,
        revisedBudget,
        actualExpenditure,
        commitments,
        availableBalance,
        utilizationPct,
        developmentBudget: hasTreasuryAlloc ? Number(allocAgg.dev_total || 0) : Number(legacyBudgetAgg?.dev_alloc || 0),
        developmentExpenditure: Number(expAgg?.dev_exp || 0),
        recurrentBudget: hasTreasuryAlloc ? Number(allocAgg.rec_total || 0) : Number(legacyBudgetAgg?.rec_alloc || 0),
        recurrentExpenditure: Number(expAgg?.rec_exp || 0),
      },
      workforceStats: {
        totalStaff: Number(hrRow?.total_hr || 0),
        activeStaff: Number(hrRow?.active_hr || 0),
        authorizedAccountsCount: activeAccounts.length,
        fieldOfficersCount,
        engineersCount,
        assignedOfficersCount: fieldOfficersCount + engineersCount,
      },
      serviceDeliveryStats: {
        totalCases,
        openCases,
        resolvedCases,
        overdueCases,
        slaCompliancePct,
        avgTurnaroundHours: Math.round(Number(sdRow?.avg_hours || 0) * 10) / 10,
      },
      pendingActions: {
        pendingApprovalsCount: pendingApproval,
        overdueMilestonesCount: overdueMilestones.length,
        openCorrectiveActionsCount: openCorrectiveActions.length,
        pendingReportsCount: pendingReports.c,
        overdueMilestones,
        openCorrectiveActions,
      },
      recentProjects: projects.slice(0, 8),
      recentActivities,
      subCountyBreakdown,
      alerts,
    });
  } catch (err: any) {
    console.error('[CECM Command Centre Error]', err);
    res.status(500).json({ error: 'Failed to load CECM Command Centre metrics.' });
  }
});

// 3. CECM Departmental Financial & Budget Overview (Read-only treasury guard indicated)
cecmRouter.get('/cecm/financial-overview', authenticate, (req: AuthenticatedRequest, res) => {
  try {
    const docketId = resolveEffectiveDocketId(req, res);
    if (!docketId) return;

    const docket = getHydratedDocket(docketId);
    if (!docket) return res.status(404).json({ error: 'Docket not found.' });

    const allocations = db
      .prepare(`
        SELECT ba.*,
               p.title as project_title,
               COALESCE((SELECT SUM(e.amount) FROM expenditures e WHERE e.allocation_id = ba.id AND e.status IN ('approved', 'posted')), 0) as expenditure_posted,
               COALESCE((SELECT SUM(c.commitment_amount - c.liquidated_amount) FROM commitments c WHERE c.allocation_id = ba.id AND c.status IN ('active', 'partially_liquidated')), 0) as commitments_total
        FROM budget_allocations ba
        LEFT JOIN projects p ON ba.project_id = p.id
        WHERE ba.docket_id = ?
        ORDER BY ba.financial_year DESC, ba.vote_head_code ASC
      `)
      .all(docketId) as any[];

    const legacyBudgets = db
      .prepare('SELECT * FROM budgets WHERE docket_id = ? ORDER BY financial_year DESC, vote_head_code ASC')
      .all(docketId) as any[];

    const expenditures = db
      .prepare(`
        SELECT e.*, ba.vote_head_code, ba.vote_head_name, p.title as project_title
        FROM expenditures e
        LEFT JOIN budget_allocations ba ON e.allocation_id = ba.id
        LEFT JOIN projects p ON e.project_id = p.id
        WHERE e.docket_id = ?
        ORDER BY e.transaction_date DESC, e.created_at DESC
        LIMIT 50
      `)
      .all(docketId) as any[];

    const procurementPlans = db
      .prepare(`
        SELECT pp.*, p.title as project_title
        FROM procurement_plans pp
        LEFT JOIN projects p ON pp.project_id = p.id
        WHERE pp.docket_id = ?
        ORDER BY pp.created_at DESC
        LIMIT 30
      `)
      .all(docketId) as any[];

    const approvedBudget =
      allocations.length > 0
        ? allocations.reduce((s, a) => s + Number(a.original_amount || 0), 0)
        : legacyBudgets.reduce((s, b) => s + Number(b.total_allocation || 0), 0);

    const revisedBudget =
      allocations.length > 0
        ? allocations.reduce((s, a) => s + Number(a.current_amount || 0), 0)
        : approvedBudget;

    const actualExpenditure =
      allocations.length > 0
        ? allocations.reduce((s, a) => s + Number(a.expenditure_posted || 0), 0)
        : legacyBudgets.reduce((s, b) => s + Number(b.expenditure_recorded || 0), 0);

    const commitments = allocations.reduce((s, a) => s + Math.max(0, Number(a.commitments_total || 0)), 0);
    const availableBalance = revisedBudget - actualExpenditure - commitments;
    const utilizationPct = revisedBudget > 0 ? Math.round((actualExpenditure / revisedBudget) * 1000) / 10 : 0;

    res.json({
      docket: { id: docket.id, name: docket.name, abbreviation: docket.abbreviation },
      isReadOnlyTreasury: req.user!.role === 'cecm' && !req.user!.permissions.includes('manage_central_treasury'),
      summary: {
        approvedBudget,
        revisedBudget,
        actualExpenditure,
        commitments,
        availableBalance,
        utilizationPct,
        developmentBudget: allocations
          .filter(a => a.classification === 'development')
          .reduce((s, a) => s + Number(a.current_amount || 0), 0),
        recurrentBudget: allocations
          .filter(a => a.classification === 'recurrent')
          .reduce((s, a) => s + Number(a.current_amount || 0), 0),
      },
      allocations: allocations.map(a => ({
        ...a,
        available_balance: Number(a.current_amount || 0) - Number(a.expenditure_posted || 0) - Number(a.commitments_total || 0),
        utilization_percentage:
          Number(a.current_amount || 0) > 0
            ? Math.round((Number(a.expenditure_posted || 0) / Number(a.current_amount || 0)) * 1000) / 10
            : 0,
      })),
      legacyBudgets,
      expenditures,
      procurementPlans,
    });
  } catch (err: any) {
    console.error('[CECM Financial Overview Error]', err);
    res.status(500).json({ error: 'Failed to load departmental financial overview.' });
  }
});

// 4. CECM Staff & Field Officers Directory
cecmRouter.get('/cecm/staff-directory', authenticate, (req: AuthenticatedRequest, res) => {
  try {
    const docketId = resolveEffectiveDocketId(req, res);
    if (!docketId) return;

    const docket = getHydratedDocket(docketId);
    if (!docket) return res.status(404).json({ error: 'Docket not found.' });

    const systemAccounts = db
      .prepare(`
        SELECT u.id, u.national_id_or_payroll, u.full_name, u.email, u.role, u.designation,
               u.phone, u.sub_county, u.ward, u.assigned_project_id, u.is_active, u.last_login_at,
               u.invitation_status, p.project_code as assigned_project_code, p.title as assigned_project_title
        FROM users u
        LEFT JOIN projects p ON u.assigned_project_id = p.id
        WHERE u.docket_id = ?
        ORDER BY u.is_active DESC, u.full_name ASC
      `)
      .all(docketId) as any[];

    const hrStaff = db
      .prepare(`
        SELECT id, staff_number, full_name, job_title, job_group, employment_type, employment_status,
               sub_county, ward, duty_station, official_email, phone_number
        FROM staff_records
        WHERE docket_id = ? AND is_archived = 0
        ORDER BY full_name ASC
      `)
      .all(docketId) as any[];

    const projectAssignments = db
      .prepare(`
        SELECT pa.id, pa.project_id, pa.user_id, pa.assignment_role, pa.created_at,
               p.project_code, p.title as project_title, p.status as project_status, p.progress_percentage,
               u.full_name as officer_name, u.role as officer_role, u.designation as officer_designation
        FROM project_assignments pa
        JOIN projects p ON pa.project_id = p.id
        JOIN users u ON pa.user_id = u.id
        WHERE p.docket_id = ?
        ORDER BY pa.created_at DESC
      `)
      .all(docketId) as any[];

    res.json({
      docket: { id: docket.id, name: docket.name, abbreviation: docket.abbreviation },
      summary: {
        totalAccounts: systemAccounts.length,
        activeAccounts: systemAccounts.filter(a => a.is_active === 1).length,
        hrPersonnelCount: hrStaff.length,
        fieldOfficersCount: systemAccounts.filter(a => ['field_officer', 'field_inspector'].includes(a.role) && a.is_active === 1).length,
        engineersCount: systemAccounts.filter(a => ['engineer', 'project_manager'].includes(a.role) && a.is_active === 1).length,
        activeAssignmentsCount: projectAssignments.length,
      },
      systemAccounts,
      hrStaff,
      projectAssignments,
    });
  } catch (err: any) {
    console.error('[CECM Staff Directory Error]', err);
    res.status(500).json({ error: 'Failed to load departmental staff directory.' });
  }
});

// 5. List CECM Generated Reports
cecmRouter.get('/cecm/reports', authenticate, (req: AuthenticatedRequest, res) => {
  try {
    const docketId = resolveEffectiveDocketId(req, res);
    if (!docketId) return;

    const rows = db
      .prepare(`
        SELECT r.*, d.name as docket_name, d.abbreviation as docket_abbreviation
        FROM cecm_generated_reports r
        JOIN dockets d ON r.docket_id = d.id
        WHERE r.docket_id = ?
        ORDER BY r.created_at DESC
        LIMIT 50
      `)
      .all(docketId) as any[];

    res.json(
      rows.map(r => {
        const parsedData = parseJsonSafe<{ columns?: string[]; rows?: any[] }>(r.data_json, { columns: [], rows: [] });
        return {
          id: r.id,
          report_code: r.report_code,
          docket_id: r.docket_id,
          docket_name: r.docket_name,
          docket_abbreviation: r.docket_abbreviation,
          report_type: r.report_type,
          title: r.title,
          reporting_period: r.reporting_period,
          financial_year: r.financial_year,
          generated_by_id: r.generated_by_id,
          generated_by_name: r.generated_by_name,
          generated_by_role: r.generated_by_role,
          created_at: r.created_at,
          summary: parseJsonSafe<Record<string, any>>(r.summary_json, {}),
          columns: parsedData.columns || [],
          rows: parsedData.rows || [],
        };
      })
    );
  } catch (err: any) {
    console.error('[CECM List Reports Error]', err);
    res.status(500).json({ error: 'Failed to retrieve generated departmental reports.' });
  }
});

// 6. Generate Real DB-Backed Departmental Report (JSON + Export payload for PDF & Excel)
cecmRouter.post('/cecm/reports/generate', authenticate, (req: AuthenticatedRequest, res) => {
  try {
    if (isProjectAssignedUser(req.user)) {
      return res.status(403).json({
        error: 'Access Denied: Field Officers and Engineers cannot generate department-wide executive reports.',
      });
    }

    const {
      docketId: requestedDocketId,
      reportType = 'project_implementation',
      reportingPeriod = new Date().toISOString().slice(0, 7),
      financialYear = '2025/2026',
    } = req.body as {
      docketId?: string;
      reportType?: string;
      reportingPeriod?: string;
      financialYear?: string;
    };

    const scope = resolveScopedDocketId(req, res, requestedDocketId, 'CECM_REPORT_GENERATE');
    if (!scope.ok) return;

    const effectiveDocketId =
      scope.docketId ||
      (db.prepare("SELECT id FROM dockets WHERE status = 'active' ORDER BY name ASC LIMIT 1").get() as { id: string } | undefined)?.id;

    if (!effectiveDocketId) {
      return res.status(400).json({ error: 'Target docket is required to generate report.' });
    }

    const docket = getHydratedDocket(effectiveDocketId);
    if (!docket) {
      return res.status(404).json({ error: 'Target docket not found.' });
    }

    const validTypes = [
      'project_implementation',
      'budget_utilization',
      'service_delivery',
      'workforce',
      'infrastructure',
      'monthly',
      'quarterly',
      'annual',
    ];
    const safeType = validTypes.includes(reportType) ? reportType : 'project_implementation';

    let title = `${docket.name} — Departmental Report`;
    let summary: Record<string, any> = {};
    let columns: string[] = [];
    let rows: Array<Record<string, any>> = [];

    if (safeType === 'project_implementation' || safeType === 'monthly' || safeType === 'quarterly' || safeType === 'annual') {
      const labelPrefix =
        safeType === 'monthly' ? 'Monthly Operational' : safeType === 'quarterly' ? 'Quarterly Performance' : safeType === 'annual' ? 'Annual CIDP & Delivery' : 'Project Implementation';
      title = `${docket.abbreviation} ${labelPrefix} Report (${reportingPeriod})`;
      const projRows = db
        .prepare(`
          SELECT project_code, title, sub_county, ward, financial_year, status,
                 progress_percentage, budget_allocated, expenditure_to_date, contractor_name
          FROM projects
          WHERE docket_id = ?
          ORDER BY created_at DESC
        `)
        .all(effectiveDocketId) as any[];

      const totalBudget = projRows.reduce((s, r) => s + Number(r.budget_allocated || 0), 0);
      const totalExp = projRows.reduce((s, r) => s + Number(r.expenditure_to_date || 0), 0);
      const avgProg = projRows.length > 0 ? Math.round((projRows.reduce((s, r) => s + Number(r.progress_percentage || 0), 0) / projRows.length) * 10) / 10 : 0;

      summary = {
        totalProjects: projRows.length,
        completedProjects: projRows.filter(r => r.status === 'completed').length,
        ongoingProjects: projRows.filter(r => r.status === 'ongoing').length,
        delayedProjects: projRows.filter(r => r.status === 'delayed').length,
        avgPhysicalProgressPct: avgProg,
        totalAllocatedKes: totalBudget,
        totalExpenditureKes: totalExp,
      };
      columns = ['Project Code', 'Project Title', 'Sub-County', 'Ward', 'Status', 'Progress %', 'Budget (KES)', 'Expenditure (KES)', 'Contractor'];
      rows = projRows.map(r => ({
        'Project Code': r.project_code,
        'Project Title': r.title,
        'Sub-County': r.sub_county,
        Ward: r.ward,
        Status: r.status,
        'Progress %': Number(r.progress_percentage || 0),
        'Budget (KES)': Number(r.budget_allocated || 0),
        'Expenditure (KES)': Number(r.expenditure_to_date || 0),
        Contractor: r.contractor_name || 'In-House',
      }));
    } else if (safeType === 'budget_utilization') {
      title = `${docket.abbreviation} Budget Utilization & Absorption Report (${financialYear})`;
      const allocRows = db
        .prepare(`
          SELECT ba.allocation_ref, ba.vote_head_code, ba.vote_head_name, ba.classification,
                 ba.financial_year, ba.original_amount, ba.current_amount,
                 COALESCE((SELECT SUM(e.amount) FROM expenditures e WHERE e.allocation_id = ba.id AND e.status IN ('approved', 'posted')), 0) as expenditure_posted
          FROM budget_allocations ba
          WHERE ba.docket_id = ?
          ORDER BY ba.vote_head_code ASC
        `)
        .all(effectiveDocketId) as any[];

      const totalApproved = allocRows.reduce((s, r) => s + Number(r.current_amount || 0), 0);
      const totalSpent = allocRows.reduce((s, r) => s + Number(r.expenditure_posted || 0), 0);
      summary = {
        voteHeadsCount: allocRows.length,
        revisedBudgetKes: totalApproved,
        actualExpenditureKes: totalSpent,
        availableBalanceKes: totalApproved - totalSpent,
        utilizationPct: totalApproved > 0 ? Math.round((totalSpent / totalApproved) * 1000) / 10 : 0,
      };
      columns = ['Allocation Ref', 'Vote Code', 'Vote Head', 'Classification', 'FY', 'Current Budget (KES)', 'Expenditure (KES)', 'Utilization %'];
      rows = allocRows.map(r => {
        const cur = Number(r.current_amount || 0);
        const exp = Number(r.expenditure_posted || 0);
        return {
          'Allocation Ref': r.allocation_ref,
          'Vote Code': r.vote_head_code,
          'Vote Head': r.vote_head_name,
          Classification: r.classification,
          FY: r.financial_year,
          'Current Budget (KES)': cur,
          'Expenditure (KES)': exp,
          'Utilization %': cur > 0 ? Math.round((exp / cur) * 1000) / 10 : 0,
        };
      });
    } else if (safeType === 'service_delivery') {
      title = `${docket.abbreviation} Service Delivery & SLA Report (${reportingPeriod})`;
      const sdRows = db
        .prepare(`
          SELECT case_code, service_category, title, sub_county, ward, priority, status, sla_hours, resolution_time_hours, registered_at
          FROM service_delivery_records
          WHERE docket_id = ?
          ORDER BY registered_at DESC
        `)
        .all(effectiveDocketId) as any[];
      summary = {
        totalCases: sdRows.length,
        resolvedCases: sdRows.filter(r => ['resolved', 'closed'].includes(r.status)).length,
        escalatedCases: sdRows.filter(r => r.status === 'escalated').length,
      };
      columns = ['Case Code', 'Category', 'Title', 'Sub-County', 'Priority', 'Status', 'SLA (Hrs)', 'Resolution (Hrs)'];
      rows = sdRows.map(r => ({
        'Case Code': r.case_code,
        Category: r.service_category,
        Title: r.title,
        'Sub-County': r.sub_county,
        Priority: r.priority,
        Status: r.status,
        'SLA (Hrs)': r.sla_hours,
        'Resolution (Hrs)': r.resolution_time_hours ?? 'Open',
      }));
    } else if (safeType === 'workforce') {
      title = `${docket.abbreviation} Staff & Field Officers Deployment Report (${reportingPeriod})`;
      const staffRows = db
        .prepare(`
          SELECT staff_number, full_name, job_title, job_group, employment_type, employment_status, sub_county, duty_station
          FROM staff_records
          WHERE docket_id = ? AND is_archived = 0
          ORDER BY full_name ASC
        `)
        .all(effectiveDocketId) as any[];
      const userAccounts = db
        .prepare("SELECT full_name, email, role, designation, sub_county, is_active FROM users WHERE docket_id = ? ORDER BY full_name ASC")
        .all(effectiveDocketId) as any[];

      summary = {
        hrStaffCount: staffRows.length,
        activeAccountsCount: userAccounts.filter(u => u.is_active === 1).length,
        fieldOfficersCount: userAccounts.filter(u => ['field_officer', 'field_inspector'].includes(u.role)).length,
        engineersCount: userAccounts.filter(u => ['engineer', 'project_manager'].includes(u.role)).length,
      };
      columns = ['Payroll / ID', 'Full Name', 'Role / Designation', 'Employment / Account', 'Sub-County', 'Duty Station / Status'];
      rows = [
        ...staffRows.map(s => ({
          'Payroll / ID': s.staff_number,
          'Full Name': s.full_name,
          'Role / Designation': `${s.job_title} (${s.job_group})`,
          'Employment / Account': s.employment_type,
          'Sub-County': s.sub_county,
          'Duty Station / Status': `${s.duty_station} · ${s.employment_status}`,
        })),
        ...userAccounts.map(u => ({
          'Payroll / ID': u.email,
          'Full Name': u.full_name,
          'Role / Designation': `${u.designation} (${u.role})`,
          'Employment / Account': 'System Account',
          'Sub-County': u.sub_county || 'County HQ',
          'Duty Station / Status': u.is_active === 1 ? 'Active' : 'Suspended',
        })),
      ];
    } else {
      // infrastructure
      title = `${docket.abbreviation} Facilities & Infrastructure Assets Report (${reportingPeriod})`;
      const facRows =
        effectiveDocketId === 'health-services'
          ? (db.prepare('SELECT facility_code as code, name, facility_level as type, sub_county, ward, operational_status, bed_capacity as metric FROM health_facilities ORDER BY name ASC').all() as any[])
          : (db.prepare('SELECT facility_code as code, name, facility_type as type, sub_county, ward, operational_status, capacity_label as metric FROM docket_facilities WHERE docket_id = ? ORDER BY name ASC').all(effectiveDocketId) as any[]);

      summary = {
        totalFacilities: facRows.length,
        operationalFacilities: facRows.filter(f => f.operational_status === 'operational').length,
      };
      columns = ['Facility Code', 'Facility Name', 'Type / Level', 'Sub-County', 'Ward', 'Operational Status', 'Capacity / Metric'];
      rows = facRows.map(f => ({
        'Facility Code': f.code,
        'Facility Name': f.name,
        'Type / Level': f.type,
        'Sub-County': f.sub_county,
        Ward: f.ward,
        'Operational Status': f.operational_status,
        'Capacity / Metric': f.metric ?? '-',
      }));
    }

    const reportId = crypto.randomUUID();
    const reportCode = `CECM-RPT-${docket.abbreviation.replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 6)}-${Date.now().toString(36).toUpperCase()}`;
    const createdAt = new Date().toISOString();

    db.prepare(`
      INSERT INTO cecm_generated_reports (
        id, report_code, docket_id, report_type, title, reporting_period, financial_year,
        summary_json, data_json, generated_by_id, generated_by_name, generated_by_role, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      reportId,
      reportCode,
      effectiveDocketId,
      safeType,
      title,
      reportingPeriod,
      financialYear,
      JSON.stringify(summary),
      JSON.stringify({ columns, rows }),
      req.user!.id,
      req.user!.full_name,
      req.user!.role,
      createdAt
    );

    // Also mirror into docket_reports for compliance audit continuity
    try {
      db.prepare(`
        INSERT INTO docket_reports (id, docket_id, report_title, reporting_period, financial_year, content, status, submitted_by, submitted_at, created_at)
        VALUES (?, ?, ?, ?, ?, ?, 'endorsed_by_cecm', ?, ?, ?)
      `).run(
        `dr-${reportId.slice(0, 8)}`,
        effectiveDocketId,
        title,
        reportingPeriod,
        financialYear,
        JSON.stringify({ reportCode, summary, rowCount: rows.length }),
        req.user!.id,
        createdAt,
        createdAt
      );
    } catch {}

    logAudit({
      userId: req.user!.id,
      userName: req.user!.full_name,
      userRole: req.user!.role,
      action: 'CECM_REPORT_GENERATED',
      resourceType: 'CECM_REPORT',
      resourceId: reportId,
      ipAddress: req.ip,
      details: { reportCode, docketId: effectiveDocketId, reportType: safeType, reportingPeriod, rowCount: rows.length },
    });

    res.status(201).json({
      id: reportId,
      report_code: reportCode,
      docket_id: effectiveDocketId,
      docket_name: docket.name,
      docket_abbreviation: docket.abbreviation,
      report_type: safeType,
      title,
      reporting_period: reportingPeriod,
      financial_year: financialYear,
      generated_by_id: req.user!.id,
      generated_by_name: req.user!.full_name,
      generated_by_role: req.user!.role,
      created_at: createdAt,
      summary,
      columns,
      rows,
    });
  } catch (err: any) {
    console.error('[CECM Report Generate Error]', err);
    res.status(500).json({ error: 'Failed to generate departmental report.' });
  }
});
