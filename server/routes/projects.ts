import { Router } from 'express';
import crypto from 'node:crypto';
import { db } from '../db';
import {
  authenticate,
  AuthenticatedRequest,
  logAudit,
  enforceDocketScope,
  resolveScopedDocketId,
  isDocketIsolatedUser,
  isProjectAssignedUser,
  getAssignedProjectIdsForUser,
  enforceProjectAssignmentScope,
} from '../auth';
import { checkDocketNotSuspended } from './dockets';
import { CountyEventService } from '../services/CountyEventService';
import {
  ProjectTrackingService,
  VALID_EMC_SUBCOUNTIES,
  PROJECT_DOC_TYPES,
  computePlannedProgressPct,
} from '../services/ProjectTrackingService';
import { FieldGpsService, evaluateSiteGeofence } from '../services/FieldGpsService';

export const projectsRouter = Router();

const SUPERVISOR_ROLES = ['governor', 'deputy_governor', 'cecm', 'chief_officer', 'sys_admin'];
const FIELD_VERIFIER_ROLES = [...SUPERVISOR_ROLES, 'engineer'];

// =========================================================================
// 1. DOCKET-SPECIFIC CONFIGURABLE PROJECT CATEGORIES
// =========================================================================

projectsRouter.get('/projects/categories', authenticate, (req: AuthenticatedRequest, res) => {
  try {
    const requestedDocketId = req.query.docketId as string | undefined;
    const includeInactive = req.query.includeInactive === 'true';

    const scope = resolveScopedDocketId(req, res, requestedDocketId, 'PROJECT_CATEGORIES');
    if (!scope.ok) return;

    const categories = ProjectTrackingService.getCategories({
      docketId: scope.docketId || requestedDocketId,
      includeInactive,
    });
    res.json(categories);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to load project categories.' });
  }
});

projectsRouter.post('/projects/categories', authenticate, (req: AuthenticatedRequest, res) => {
  try {
    if (!req.user || !['sys_admin', 'governor', 'deputy_governor', 'cecm', 'chief_officer', 'docket_admin'].includes(req.user.role)) {
      return res.status(403).json({ error: 'Access Denied: Insufficient authority to configure project categories.' });
    }

    const { docketId, categoryName, projectTypes, description, displayOrder } = req.body;
    const effectiveDocketId = isDocketIsolatedUser(req.user) && req.user.docket_id ? req.user.docket_id : docketId;

    if (!effectiveDocketId || !categoryName?.trim()) {
      return res.status(400).json({ error: 'docketId and categoryName are required.' });
    }
    if (!enforceDocketScope(req, res, effectiveDocketId, 'PROJECT_CATEGORY_CREATE')) return;

    const created = ProjectTrackingService.createCategory(
      {
        docketId: effectiveDocketId,
        categoryName,
        projectTypes,
        description,
        displayOrder,
      },
      req.user
    );

    logAudit({
      userId: req.user.id,
      userName: req.user.full_name,
      userRole: req.user.role,
      action: 'PROJECT_CATEGORY_CREATED',
      resourceType: 'PROJECT_CATEGORY',
      resourceId: (created as any).id,
      ipAddress: req.ip,
      details: { docketId: effectiveDocketId, categoryName },
    });

    res.status(201).json(created);
  } catch (err: any) {
    const status = err.message?.includes('UNIQUE') ? 409 : 400;
    res.status(status).json({ error: err.message || 'Failed to create project category.' });
  }
});

projectsRouter.patch('/projects/categories/:categoryId', authenticate, (req: AuthenticatedRequest, res) => {
  try {
    if (!req.user || !['sys_admin', 'governor', 'deputy_governor', 'cecm', 'chief_officer', 'docket_admin'].includes(req.user.role)) {
      return res.status(403).json({ error: 'Access Denied: Insufficient authority to update project categories.' });
    }

    const existing = db.prepare('SELECT * FROM project_categories_config WHERE id = ?').get(req.params.categoryId) as any;
    if (!existing) return res.status(404).json({ error: 'Project category not found.' });
    if (!enforceDocketScope(req, res, existing.docket_id, 'PROJECT_CATEGORY_UPDATE', req.params.categoryId)) return;

    const updated = ProjectTrackingService.updateCategory(req.params.categoryId, req.body);
    logAudit({
      userId: req.user.id,
      userName: req.user.full_name,
      userRole: req.user.role,
      action: 'PROJECT_CATEGORY_UPDATED',
      resourceType: 'PROJECT_CATEGORY',
      resourceId: req.params.categoryId,
      ipAddress: req.ip,
      details: req.body,
    });
    res.json(updated);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to update project category.' });
  }
});

// =========================================================================
// 2. ANALYTICS, CONTRACTORS, FINANCIALS, DOCUMENTS & FEED AGGREGATIONS
// =========================================================================

projectsRouter.get('/projects/dashboard/analytics', authenticate, (req: AuthenticatedRequest, res) => {
  try {
    const { docketId, status, subCounty, ward, category, financialYear, search } = req.query as Record<string, string>;
    const scope = resolveScopedDocketId(req, res, docketId, 'PROJECT_ANALYTICS');
    if (!scope.ok) return;

    const analytics = ProjectTrackingService.getDashboardAnalytics(
      {
        docketId: scope.docketId,
        status,
        subCounty,
        ward,
        category,
        financialYear,
        search,
      },
      req.user!
    );
    res.json(analytics);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to compute project dashboard analytics.' });
  }
});

projectsRouter.get('/projects/contractors/summary', authenticate, (req: AuthenticatedRequest, res) => {
  try {
    const { docketId, subCounty, search } = req.query as Record<string, string>;
    const scope = resolveScopedDocketId(req, res, docketId, 'PROJECT_CONTRACTORS');
    if (!scope.ok) return;

    const summary = ProjectTrackingService.getContractorsSummary(
      { docketId: scope.docketId, subCounty, search },
      req.user!
    );
    res.json(summary);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to load contractor summary.' });
  }
});

projectsRouter.get('/projects/financials/summary', authenticate, (req: AuthenticatedRequest, res) => {
  try {
    if (isProjectAssignedUser(req.user)) {
      return res.status(403).json({
        error: 'Access Denied: Field Officers and Engineers do not access department-wide financial ledgers.',
      });
    }

    const { docketId, subCounty, ward, category, financialYear } = req.query as Record<string, string>;
    const scope = resolveScopedDocketId(req, res, docketId, 'PROJECT_FINANCIALS');
    if (!scope.ok) return;

    const projects = ProjectTrackingService.getScopedProjectList(
      { docketId: scope.docketId, subCounty, ward, category, financialYear },
      req.user!
    );

    const rows = projects.map(p => {
      const fin = ProjectTrackingService.getProjectFinancialSummary(p.id);
      return {
        projectId: p.id,
        projectCode: p.project_code,
        title: p.title,
        docketId: p.docket_id,
        docketName: p.docket_name,
        docketAbbreviation: p.docket_abbreviation,
        subCounty: p.sub_county,
        ward: p.ward,
        financialYear: p.financial_year,
        projectCategory: p.project_category,
        status: p.status,
        verifiedProgressPercentage: Number(p.verified_progress_percentage ?? p.progress_percentage) || 0,
        approvedBudget: fin?.approvedBudget || 0,
        contractSum: fin?.contractSum || 0,
        budgetClassification: fin?.budgetClassification || 'development',
        fundingSource: fin?.fundingSource || 'County Development Vote',
        actualExpenditure: fin?.actualExpenditure || 0,
        certifiedPayments: fin?.certifiedPayments || 0,
        activeCommitments: fin?.activeCommitments || 0,
        remainingBalance: fin?.remainingBalance || 0,
        utilizationPct: fin?.utilizationPct || 0,
        expenditureVoucherCount: fin?.expenditures?.length || 0,
      };
    });

    const totals = rows.reduce(
      (acc, r) => {
        acc.totalApprovedBudget += r.approvedBudget;
        acc.totalContractSum += r.contractSum;
        acc.totalActualExpenditure += r.actualExpenditure;
        acc.totalCertifiedPayments += r.certifiedPayments;
        acc.totalCommitments += r.activeCommitments;
        acc.totalRemainingBalance += r.remainingBalance;
        return acc;
      },
      {
        totalApprovedBudget: 0,
        totalContractSum: 0,
        totalActualExpenditure: 0,
        totalCertifiedPayments: 0,
        totalCommitments: 0,
        totalRemainingBalance: 0,
      }
    );

    res.json({
      totals: {
        ...totals,
        overallUtilizationPct:
          totals.totalApprovedBudget > 0
            ? Math.round((totals.totalActualExpenditure / totals.totalApprovedBudget) * 100)
            : 0,
      },
      projects: rows,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to load project financial tracking summary.' });
  }
});

projectsRouter.get('/projects/documents/index', authenticate, (req: AuthenticatedRequest, res) => {
  try {
    const { docketId, projectId, docType } = req.query as Record<string, string>;
    const scope = resolveScopedDocketId(req, res, docketId, 'PROJECT_DOCUMENTS_INDEX');
    if (!scope.ok) return;

    const conds = ['1=1'];
    const params: any[] = [];

    if (scope.docketId) {
      conds.push('pd.docket_id = ?');
      params.push(scope.docketId);
    }
    if (isProjectAssignedUser(req.user)) {
      const assignedIds = getAssignedProjectIdsForUser(req.user!.id);
      if (assignedIds.length === 0) return res.json([]);
      conds.push(`pd.project_id IN (${assignedIds.map(() => '?').join(', ')})`);
      params.push(...assignedIds);
    }
    if (projectId && projectId !== 'all') {
      conds.push('pd.project_id = ?');
      params.push(projectId);
    }
    if (docType && docType !== 'all') {
      conds.push('pd.doc_type = ?');
      params.push(docType);
    }

    const docs = db
      .prepare(
        `SELECT pd.*, p.project_code, p.title as project_title, p.sub_county, p.ward,
                d.name as docket_name, d.abbreviation as docket_abbreviation
         FROM project_documents pd
         JOIN projects p ON pd.project_id = p.id
         LEFT JOIN dockets d ON pd.docket_id = d.id
         WHERE ${conds.join(' AND ')}
         ORDER BY pd.created_at DESC`
      )
      .all(...params);
    res.json(docs);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to load project documents index.' });
  }
});

projectsRouter.get('/projects/photos/index', authenticate, (req: AuthenticatedRequest, res) => {
  try {
    const { docketId, projectId, verificationStatus } = req.query as Record<string, string>;
    const scope = resolveScopedDocketId(req, res, docketId, 'PROJECT_PHOTOS_INDEX');
    if (!scope.ok) return;

    const conds = ['1=1'];
    const params: any[] = [];
    if (scope.docketId) {
      conds.push('p.docket_id = ?');
      params.push(scope.docketId);
    }
    if (isProjectAssignedUser(req.user)) {
      const assignedIds = getAssignedProjectIdsForUser(req.user!.id);
      if (assignedIds.length === 0) return res.json([]);
      conds.push(`pp.project_id IN (${assignedIds.map(() => '?').join(', ')})`);
      params.push(...assignedIds);
    }
    if (projectId && projectId !== 'all') {
      conds.push('pp.project_id = ?');
      params.push(projectId);
    }
    if (verificationStatus && verificationStatus !== 'all') {
      conds.push("COALESCE(pp.verification_status, 'submitted') = ?");
      params.push(verificationStatus);
    }

    const photos = db
      .prepare(
        `SELECT pp.*, p.project_code, p.title as project_title, p.sub_county, p.ward, p.docket_id,
                d.name as docket_name, d.abbreviation as docket_abbreviation
         FROM project_photos pp
         JOIN projects p ON pp.project_id = p.id
         LEFT JOIN dockets d ON p.docket_id = d.id
         WHERE ${conds.join(' AND ')}
         ORDER BY pp.captured_at DESC, pp.created_at DESC
         LIMIT 200`
      )
      .all(...params);
    res.json(photos);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to load project photos index.' });
  }
});

projectsRouter.get('/projects/progress-updates/feed', authenticate, (req: AuthenticatedRequest, res) => {
  try {
    const { docketId, projectId, verificationStatus } = req.query as Record<string, string>;
    const scope = resolveScopedDocketId(req, res, docketId, 'PROJECT_PROGRESS_FEED');
    if (!scope.ok) return;

    const conds = ['1=1'];
    const params: any[] = [];
    if (scope.docketId) {
      conds.push('ppu.docket_id = ?');
      params.push(scope.docketId);
    }
    if (isProjectAssignedUser(req.user)) {
      const assignedIds = getAssignedProjectIdsForUser(req.user!.id);
      if (assignedIds.length === 0) return res.json([]);
      conds.push(`ppu.project_id IN (${assignedIds.map(() => '?').join(', ')})`);
      params.push(...assignedIds);
    }
    if (projectId && projectId !== 'all') {
      conds.push('ppu.project_id = ?');
      params.push(projectId);
    }
    if (verificationStatus && verificationStatus !== 'all') {
      conds.push("COALESCE(ppu.verification_status, 'submitted') = ?");
      params.push(verificationStatus);
    }

    const rows = db
      .prepare(
        `SELECT ppu.*, p.project_code, p.title as project_title, p.sub_county, p.ward,
                p.project_category, p.status as current_project_status,
                p.verified_progress_percentage,
                d.name as docket_name, d.abbreviation as docket_abbreviation
         FROM project_progress_updates ppu
         JOIN projects p ON ppu.project_id = p.id
         LEFT JOIN dockets d ON ppu.docket_id = d.id
         WHERE ${conds.join(' AND ')}
         ORDER BY ppu.created_at DESC
         LIMIT 200`
      )
      .all(...params);
    res.json(rows);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to load field progress updates feed.' });
  }
});

// =========================================================================
// 3. UNIFIED PROJECT LIST & PUBLIC TRANSPARENCY PORTAL
// =========================================================================

projectsRouter.get('/projects', authenticate, (req: AuthenticatedRequest, res) => {
  try {
    const { docketId, status, subCounty, ward, category, projectType, developmentProgramme, financialYear, search } =
      req.query as Record<string, string>;

    const scope = resolveScopedDocketId(req, res, docketId, 'PROJECT_LIST');
    if (!scope.ok) return;

    const rows = ProjectTrackingService.getScopedProjectList(
      {
        docketId: scope.docketId,
        status,
        subCounty,
        ward,
        category,
        projectType,
        developmentProgramme,
        financialYear,
        search,
      },
      req.user!
    );
    res.json(rows);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to list projects.' });
  }
});

projectsRouter.get('/projects/public', (req, res) => {
  try {
    const {
      docketId,
      status,
      subCounty,
      search,
      sortBy = 'newest',
      sortOrder = 'desc',
      page = '1',
      limit = '12',
    } = req.query as Record<string, string>;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 12));
    const offset = (pageNum - 1) * limitNum;

    const conditions: string[] = ["p.status != 'cancelled'", 'COALESCE(p.is_confidential, 0) = 0'];
    const params: any[] = [];

    if (docketId && docketId !== 'all') {
      conditions.push('p.docket_id = ?');
      params.push(docketId);
    }
    if (status && status !== 'all') {
      conditions.push('p.status = ?');
      params.push(status);
    }
    if (subCounty && subCounty !== 'all') {
      conditions.push('p.sub_county = ?');
      params.push(subCounty);
    }
    if (search && search.trim()) {
      conditions.push('(p.title LIKE ? OR p.description LIKE ? OR p.project_code LIKE ? OR p.ward LIKE ?)');
      const q = `%${search.trim()}%`;
      params.push(q, q, q, q);
    }

    let orderClause = 'p.created_at DESC';
    if (sortBy === 'progress') {
      orderClause = `p.progress_percentage ${sortOrder === 'asc' ? 'ASC' : 'DESC'}`;
    } else if (sortBy === 'name') {
      orderClause = `p.title ${sortOrder === 'desc' ? 'DESC' : 'ASC'}`;
    } else if (sortBy === 'budget') {
      orderClause = `p.budget_allocated ${sortOrder === 'asc' ? 'ASC' : 'DESC'}`;
    }

    const whereClause = conditions.join(' AND ');
    const countRow = db.prepare(`SELECT COUNT(*) as total FROM projects p WHERE ${whereClause}`).get(...params) as { total: number };
    const total = countRow?.total || 0;

    const projects = db
      .prepare(
        `SELECT p.id, p.project_code, p.title, p.description, p.docket_id, p.department_id,
                p.project_category, p.project_type, p.development_programme, p.village_locality,
                p.sub_county, p.ward, p.financial_year, p.budget_allocated, p.expenditure_to_date,
                p.status, p.progress_percentage, p.verified_progress_percentage,
                p.contractor_name, p.start_date, p.expected_end_date,
                p.actual_end_date, p.created_at, p.updated_at, p.verification_status,
                p.latitude, p.longitude, p.elevation_asl,
                d.name as docket_name, d.abbreviation as docket_abbreviation,
                (SELECT photo_url FROM project_photos pp WHERE pp.project_id = p.id AND pp.approval_status = 'approved' ORDER BY pp.created_at DESC LIMIT 1) as primary_photo_url,
                (SELECT COUNT(*) FROM project_photos pp WHERE pp.project_id = p.id) as photo_count
         FROM projects p
         LEFT JOIN dockets d ON p.docket_id = d.id
         WHERE ${whereClause}
         ORDER BY ${orderClause}
         LIMIT ? OFFSET ?`
      )
      .all(...params, limitNum, offset) as any[];

    const dockets = db.prepare('SELECT id, name, abbreviation FROM dockets ORDER BY name ASC').all() as any[];
    const subCounties = ['Keiyo North', 'Keiyo South', 'Marakwet East', 'Marakwet West', 'County HQ - Iten'];

    res.json({
      projects,
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum) || 1,
      dockets,
      subCounties,
    });
  } catch (err: any) {
    console.error('Error fetching public projects:', err);
    res.status(500).json({ error: 'Failed to retrieve public development projects.' });
  }
});

projectsRouter.get('/projects/public/:id', (req, res) => {
  try {
    const project = db
      .prepare(
        `SELECT p.id, p.project_code, p.title, p.description, p.docket_id, p.department_id,
                p.project_category, p.project_type, p.development_programme, p.village_locality,
                p.sub_county, p.ward, p.financial_year, p.budget_allocated, p.expenditure_to_date,
                p.status, p.progress_percentage, p.verified_progress_percentage,
                p.contractor_name, p.start_date, p.expected_end_date,
                p.actual_end_date, p.created_at, p.updated_at, p.verification_status,
                p.latitude, p.longitude, p.elevation_asl,
                d.name as docket_name, d.abbreviation as docket_abbreviation
         FROM projects p
         LEFT JOIN dockets d ON p.docket_id = d.id
         WHERE p.id = ? AND p.status != 'cancelled' AND COALESCE(p.is_confidential, 0) = 0`
      )
      .get(req.params.id) as any;

    if (!project) {
      return res.status(404).json({ error: 'Project record not found or not publicly accessible.' });
    }

    const photos = db
      .prepare("SELECT * FROM project_photos WHERE project_id = ? AND approval_status = 'approved' ORDER BY created_at DESC")
      .all(req.params.id);
    const milestones = db
      .prepare('SELECT * FROM project_milestones WHERE project_id = ? ORDER BY due_date ASC')
      .all(req.params.id);

    res.json({
      ...project,
      photos,
      milestones,
    });
  } catch (err: any) {
    console.error('Error fetching public project detail:', err);
    res.status(500).json({ error: 'Failed to retrieve project details.' });
  }
});

// =========================================================================
// 4. SINGLE PROJECT MONITORING WORKSPACE DETAIL
// =========================================================================

projectsRouter.get('/projects/:id', authenticate, (req: AuthenticatedRequest, res) => {
  const project = db
    .prepare(
      `SELECT p.*, d.name as docket_name, d.abbreviation as docket_abbreviation,
              u.full_name as creator_name, app.full_name as approver_name,
              pm.full_name as project_manager_name,
              fo.full_name as assigned_field_officer_name,
              eng.full_name as assigned_engineer_name
       FROM projects p
       LEFT JOIN dockets d ON p.docket_id = d.id
       LEFT JOIN users u ON p.created_by = u.id
       LEFT JOIN users app ON p.approved_by = app.id
       LEFT JOIN users pm ON p.project_manager_id = pm.id
       LEFT JOIN users fo ON p.assigned_field_officer_id = fo.id
       LEFT JOIN users eng ON p.assigned_engineer_id = eng.id
       WHERE p.id = ?`
    )
    .get(req.params.id) as any;

  if (!project) {
    return res.status(404).json({ error: 'Project record not found.' });
  }

  if (!enforceProjectAssignmentScope(req, res, req.params.id, 'PROJECT', req.params.id)) {
    return;
  }

  const milestones = db
    .prepare('SELECT * FROM project_milestones WHERE project_id = ? ORDER BY due_date ASC')
    .all(req.params.id);

  const inspections = db
    .prepare(
      `SELECT i.*, u.full_name as inspector_name
       FROM inspections i
       LEFT JOIN users u ON i.inspector_user_id = u.id
       WHERE i.project_id = ?
       ORDER BY i.inspection_date DESC`
    )
    .all(req.params.id);

  let photos: any[] = [];
  try {
    photos = db
      .prepare('SELECT * FROM project_photos WHERE project_id = ? ORDER BY captured_at DESC, created_at DESC')
      .all(req.params.id);
  } catch {}

  let progressUpdates: any[] = [];
  try {
    progressUpdates = db
      .prepare('SELECT * FROM project_progress_updates WHERE project_id = ? ORDER BY created_at DESC')
      .all(req.params.id);
  } catch {}

  let documents: any[] = [];
  try {
    documents = db
      .prepare('SELECT * FROM project_documents WHERE project_id = ? ORDER BY created_at DESC')
      .all(req.params.id);
  } catch {}

  let statusHistory: any[] = [];
  try {
    statusHistory = db
      .prepare('SELECT * FROM project_status_history WHERE project_id = ? ORDER BY created_at DESC')
      .all(req.params.id);
  } catch {}

  const financialSummary = isProjectAssignedUser(req.user)
    ? null
    : ProjectTrackingService.getProjectFinancialSummary(req.params.id);
  const plannedProgressPct = computePlannedProgressPct(project.start_date, project.expected_end_date);
  const chronologicalTimeline = ProjectTrackingService.getProjectTimeline(req.params.id);

  res.json({
    ...project,
    plannedProgressPct,
    milestones,
    inspections,
    photos,
    progressUpdates,
    documents,
    statusHistory,
    financialSummary,
    chronologicalTimeline,
  });
});

// =========================================================================
// 5. PROJECT REGISTRATION (WITH AUTO GIS SYNC & INITIAL HISTORY)
// =========================================================================

projectsRouter.post('/projects', authenticate, (req: AuthenticatedRequest, res) => {
  if (isProjectAssignedUser(req.user)) {
    return res.status(403).json({
      error: 'Access Denied: Field Officers and Engineers cannot register new capital projects; submit field inspection or progress updates on your assigned projects.',
    });
  }

  const {
    title,
    description,
    docketId,
    departmentId,
    projectCategory,
    projectType,
    developmentProgramme,
    subCounty,
    ward,
    villageLocality,
    financialYear,
    budgetAllocated,
    budgetClassification,
    contractorName,
    contractorPin,
    contractorContact,
    implementingAgency,
    procurementRef,
    fundingSource,
    contractSum,
    startDate,
    expectedEndDate,
    latitude,
    longitude,
    milestones,
    projectManagerId,
    assignedFieldOfficerId,
    assignedEngineerId,
    isConfidential,
    challenges,
    correctiveActions,
    initialDocuments,
  } = req.body;

  if (!title || !docketId || !subCounty || !ward || !financialYear) {
    return res.status(400).json({ error: 'Project title, docket, sub-county, ward, and financial year are required.' });
  }

  if (!VALID_EMC_SUBCOUNTIES.includes(subCounty)) {
    return res.status(400).json({
      error: `Invalid sub-county "${subCounty}". Operational jurisdiction is strictly restricted to Elgeyo-Marakwet County (Keiyo North, Keiyo South, Marakwet East, Marakwet West).`,
    });
  }

  if (!enforceDocketScope(req, res, docketId, 'PROJECT_CREATE')) {
    return;
  }

  const docketCheck = checkDocketNotSuspended(docketId);
  if (!docketCheck.ok) return res.status(403).json({ error: docketCheck.error });

  const docket = db.prepare('SELECT abbreviation FROM dockets WHERE id = ?').get(docketId) as any;
  const abbr = docket?.abbreviation || 'PRJ';
  const count = (db.prepare('SELECT COUNT(*) as count FROM projects WHERE docket_id = ?').get(docketId) as any).count + 1;
  const uniqueSuffix = String(count).padStart(3, '0');
  const code = `EMC/${abbr}/${financialYear.replace('/', '-')}/${uniqueSuffix}`;

  const projectId = crypto.randomUUID();
  const latNum = latitude !== undefined && latitude !== null && latitude !== '' ? Number(latitude) : null;
  const lngNum = longitude !== undefined && longitude !== null && longitude !== '' ? Number(longitude) : null;
  const hasCoords = latNum !== null && lngNum !== null && !Number.isNaN(latNum) && !Number.isNaN(lngNum);

  if (hasCoords && (latNum! < 0.15 || latNum! > 1.45 || lngNum! < 35.15 || lngNum! > 35.95)) {
    return res.status(400).json({
      error: `GPS coordinates [${latNum}, ${lngNum}] fall outside Elgeyo-Marakwet County bounds (0.15°N–1.45°N, 35.15°E–35.95°E).`,
    });
  }

  const geojsonStr = hasCoords ? JSON.stringify({ type: 'Point', coordinates: [lngNum, latNum] }) : null;

  db.prepare(
    `INSERT INTO projects (
       id, project_code, title, description, docket_id, department_id,
       project_category, project_type, development_programme, village_locality,
       sub_county, ward, financial_year, budget_allocated, budget_classification,
       contractor_name, contractor_pin, contractor_contact, implementing_agency,
       procurement_ref, funding_source, contract_sum, start_date, expected_end_date,
       latitude, longitude, geojson_geometry, location_verified, verification_status,
       location_source_type, location_captured_at, location_captured_by_id, location_captured_by_name,
       project_manager_id, assigned_field_officer_id, assigned_engineer_id,
       is_confidential, challenges, corrective_actions, created_by, status,
       approval_status, verified_progress_percentage
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'planning', 'pending_approval', 0)`
  ).run(
    projectId,
    code,
    title.trim(),
    description || null,
    docketId,
    departmentId || null,
    projectCategory || null,
    projectType || null,
    developmentProgramme || null,
    villageLocality || null,
    subCounty,
    ward,
    financialYear,
    Number(budgetAllocated) || 0,
    budgetClassification === 'recurrent' ? 'recurrent' : 'development',
    contractorName || null,
    contractorPin || null,
    contractorContact || null,
    implementingAgency || null,
    procurementRef || null,
    fundingSource || 'County Development Vote',
    Number(contractSum) || Number(budgetAllocated) || 0,
    startDate || null,
    expectedEndDate || null,
    hasCoords ? latNum : null,
    hasCoords ? lngNum : null,
    geojsonStr,
    0,
    hasCoords ? 'manual_entry' : 'unverified',
    hasCoords ? 'manual_entry' : 'registry_import',
    hasCoords ? new Date().toISOString() : null,
    hasCoords ? (req.user?.id ?? 'system') : null,
    hasCoords ? (req.user?.full_name ?? null) : null,
    projectManagerId || null,
    assignedFieldOfficerId || null,
    assignedEngineerId || null,
    isConfidential ? 1 : 0,
    challenges || null,
    correctiveActions || null,
    req.user?.id ?? 'system'
  );

  if (assignedFieldOfficerId) {
    db.prepare(
      `INSERT OR REPLACE INTO project_assignments (id, project_id, user_id, assignment_role, assigned_by)
       VALUES (?, ?, ?, 'field_officer', ?)`
    ).run(crypto.randomUUID(), projectId, assignedFieldOfficerId, req.user?.id ?? 'system');
  }
  if (assignedEngineerId) {
    db.prepare(
      `INSERT OR REPLACE INTO project_assignments (id, project_id, user_id, assignment_role, assigned_by)
       VALUES (?, ?, ?, 'engineer', ?)`
    ).run(crypto.randomUUID(), projectId, assignedEngineerId, req.user?.id ?? 'system');
  }

  if (Array.isArray(milestones) && milestones.length > 0) {
    const insertMilestone = db.prepare(
      `INSERT INTO project_milestones (id, project_id, title, due_date, status, weight_percentage)
       VALUES (?, ?, ?, ?, 'pending', ?)`
    );
    milestones.forEach((m: any) => {
      if (m.title && m.dueDate) {
        insertMilestone.run(
          crypto.randomUUID(),
          projectId,
          m.title,
          m.dueDate,
          Number(m.weight || m.weightPercentage) || 20
        );
      }
    });
  }

  if (Array.isArray(initialDocuments) && initialDocuments.length > 0) {
    const insertDoc = db.prepare(
      `INSERT INTO project_documents (
         id, project_id, docket_id, doc_type, title, file_name, file_url_or_data,
         mime_type, uploaded_by_id, uploaded_by_name, uploaded_by_role, verification_status
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'verified')`
    );
    for (const doc of initialDocuments) {
      if (doc.title && doc.fileUrlOrData) {
        insertDoc.run(
          `pdoc-${crypto.randomUUID().slice(0, 8)}`,
          projectId,
          docketId,
          PROJECT_DOC_TYPES.includes(doc.docType) ? doc.docType : 'proposal',
          doc.title,
          doc.fileName || doc.title,
          doc.fileUrlOrData,
          doc.mimeType || 'application/pdf',
          req.user?.id || 'system',
          req.user?.full_name || 'County Officer',
          req.user?.role || 'officer'
        );
      }
    }
  }

  ProjectTrackingService.recordStatusHistory({
    projectId,
    docketId,
    fromStatus: 'none',
    toStatus: 'planning',
    actionType: 'project_registered',
    reasonNotes: `Project registered in ${subCounty}, ${ward} Ward${villageLocality ? ` (${villageLocality})` : ''}.`,
    user: {
      id: req.user?.id || 'system',
      full_name: req.user?.full_name || 'County Officer',
      role: req.user?.role || 'officer',
    },
  });

  if (hasCoords) {
    const createdProj = db.prepare('SELECT * FROM projects WHERE id = ?').get(projectId);
    ProjectTrackingService.syncProjectToSpatialFeatures(createdProj, req.user);
  }

  CountyEventService.recordEvent({
    eventType: 'project_submitted_for_approval',
    actingUser: {
      id: req.user?.id ?? 'system',
      fullName: req.user?.full_name ?? 'County Officer',
      role: req.user?.role ?? 'officer',
    },
    docketId,
    relatedRecordId: projectId,
    relatedRecordType: 'project',
    summary: `Project registered: "${title}" (${code}) in ${subCounty}, ${ward} Ward.`,
    details: { code, title, budgetAllocated, subCounty, ward, financialYear, projectCategory },
    newStatus: 'planning',
    severity: 'info',
    visibility: 'county_wide',
  });

  logAudit({
    userId: req.user?.id,
    userName: req.user?.full_name,
    userRole: req.user?.role,
    action: 'PROJECT_CREATED',
    resourceType: 'PROJECT',
    resourceId: projectId,
    ipAddress: req.ip,
    details: { code, title, docketId, subCounty, ward, financialYear, projectCategory, hasCoords },
  });

  res.status(201).json({
    message: 'Project registered successfully and synchronized with County Project Ledger.',
    id: projectId,
    projectCode: code,
  });
});

// =========================================================================
// 6. EXECUTIVE APPROVAL & 11-STAGE CONFIGURABLE LIFECYCLE TRANSITIONS
// =========================================================================

projectsRouter.post('/projects/:id/approve', authenticate, (req: AuthenticatedRequest, res) => {
  if (!req.user || (req.user.role !== 'governor' && req.user.role !== 'deputy_governor')) {
    return res.status(403).json({ error: 'Executive assent requires Governor or Deputy Governor authority.' });
  }

  const { id } = req.params;
  const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(id) as any;
  if (!project) {
    return res.status(404).json({ error: 'Project not found.' });
  }

  const prevStatus = project.status || 'planning';
  db.prepare(
    `UPDATE projects SET
       approval_status = 'approved',
       status = 'ongoing',
       approved_by = ?,
       approval_date = datetime('now'),
       updated_at = datetime('now')
     WHERE id = ?`
  ).run(req.user.id, id);

  ProjectTrackingService.recordStatusHistory({
    projectId: id,
    docketId: project.docket_id,
    fromStatus: prevStatus,
    toStatus: 'ongoing',
    actionType: 'executive_assent_approved',
    reasonNotes: 'Executive approval granted by Governor/Deputy Governor; project authorized for active implementation.',
    user: { id: req.user.id, full_name: req.user.full_name, role: req.user.role },
  });

  const updated = db.prepare('SELECT * FROM projects WHERE id = ?').get(id);
  ProjectTrackingService.syncProjectToSpatialFeatures(updated, req.user);

  CountyEventService.recordEvent({
    eventType: 'project_approved',
    actingUser: { id: req.user.id, fullName: req.user.full_name, role: req.user.role },
    docketId: project.docket_id,
    relatedRecordId: id,
    relatedRecordType: 'project',
    summary: `Executive approval granted by ${req.user.full_name} for ${project.title} (${project.project_code}). Implementation authorized.`,
    previousStatus: 'pending_approval',
    newStatus: 'approved',
    severity: 'success',
    visibility: 'county_wide',
  });

  logAudit({
    userId: req.user.id,
    userName: req.user.full_name,
    userRole: req.user.role,
    action: 'PROJECT_APPROVED_BY_EXECUTIVE',
    resourceType: 'PROJECT',
    resourceId: id,
    ipAddress: req.ip,
  });

  res.json({ message: 'Project granted executive approval.' });
});

projectsRouter.post('/projects/:id/transition', authenticate, (req: AuthenticatedRequest, res) => {
  try {
    const { id } = req.params;
    const project = db.prepare('SELECT docket_id FROM projects WHERE id = ?').get(id) as any;
    if (!project) return res.status(404).json({ error: 'Project not found.' });

    if (!enforceProjectAssignmentScope(req, res, id, 'PROJECT_TRANSITION', id)) return;

    const { toStatus, actionType, reasonNotes, handoverDate, handedOverTo, handoverCertificateNo } = req.body;
    if (!toStatus) {
      return res.status(400).json({ error: 'Target lifecycle status (toStatus) is required.' });
    }

    const updated = ProjectTrackingService.transitionLifecycle(
      id,
      { toStatus, actionType, reasonNotes, handoverDate, handedOverTo, handoverCertificateNo },
      req.user!,
      req.ip
    );

    res.json({
      message: `Project lifecycle transitioned to "${toStatus}".`,
      project: updated,
    });
  } catch (err: any) {
    const code = err.statusCode || 400;
    res.status(code).json({ error: err.message || 'Failed to transition project lifecycle.' });
  }
});

projectsRouter.post('/projects/:id/handover', authenticate, (req: AuthenticatedRequest, res) => {
  try {
    const { id } = req.params;
    if (!enforceProjectAssignmentScope(req, res, id, 'PROJECT_HANDOVER', id)) return;

    const updated = ProjectTrackingService.transitionLifecycle(
      id,
      {
        toStatus: 'handed_over',
        actionType: 'formal_handover',
        reasonNotes: req.body.notes || `Handed over to ${req.body.handedOverTo || 'User Department / Community Committee'}.`,
        handoverDate: req.body.handoverDate,
        handedOverTo: req.body.handedOverTo,
        handoverCertificateNo: req.body.handoverCertificateNo,
      },
      req.user!,
      req.ip
    );
    res.json({ message: 'Project formal handover recorded.', project: updated });
  } catch (err: any) {
    res.status(err.statusCode || 400).json({ error: err.message || 'Failed to record project handover.' });
  }
});

// =========================================================================
// 7. UPDATE METADATA & COMPLETION VERIFICATION
// =========================================================================

projectsRouter.patch('/projects/:id', authenticate, (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(id) as any;
  if (!project) return res.status(404).json({ error: 'Project not found.' });

  if (!enforceProjectAssignmentScope(req, res, id, 'PROJECT_UPDATE', id)) {
    return;
  }

  const {
    projectCategory,
    projectType,
    developmentProgramme,
    villageLocality,
    budgetClassification,
    contractorName,
    contractorPin,
    contractorContact,
    implementingAgency,
    procurementRef,
    fundingSource,
    expenditureToDate,
    financialProgressPercentage,
    progressPercentage,
    status,
    expectedEndDate,
    projectManagerId,
    assignedFieldOfficerId,
    assignedEngineerId,
    isConfidential,
    challenges,
    correctiveActions,
    latitude,
    longitude,
  } = req.body;

  if (isProjectAssignedUser(req.user)) {
    const triesBudget = req.body.budgetAllocated !== undefined || req.body.contractSum !== undefined;
    const triesExp = expenditureToDate !== undefined && Number(expenditureToDate) !== Number(project.expenditure_to_date || 0);
    const triesFinPct =
      financialProgressPercentage !== undefined &&
      Number(financialProgressPercentage) !== Number(project.financial_progress_percentage || 0);
    if (triesBudget || triesExp || triesFinPct) {
      logAudit({
        userId: req.user?.id,
        userName: req.user?.full_name,
        userRole: req.user?.role,
        action: 'UNAUTHORIZED_PROJECT_FINANCIAL_MUTATION_BLOCKED',
        resourceType: 'PROJECT',
        resourceId: id,
        ipAddress: req.ip,
        details: { attemptedFields: Object.keys(req.body || {}) },
      });
      return res.status(403).json({
        error: 'Access Denied: Field Officers and Engineers cannot modify project budgets or financial expenditure.',
      });
    }
  }

  const newExp = expenditureToDate !== undefined && !isProjectAssignedUser(req.user) ? Number(expenditureToDate) : project.expenditure_to_date;
  const computedFinPct =
    financialProgressPercentage !== undefined && !isProjectAssignedUser(req.user)
      ? Number(financialProgressPercentage)
      : project.budget_allocated > 0
      ? Math.min(100, Math.round((newExp / project.budget_allocated) * 100))
      : project.financial_progress_percentage || 0;

  const latNum = latitude !== undefined && latitude !== null && latitude !== '' ? Number(latitude) : null;
  const lngNum = longitude !== undefined && longitude !== null && longitude !== '' ? Number(longitude) : null;
  const hasNewCoords = latNum !== null && lngNum !== null && !Number.isNaN(latNum) && !Number.isNaN(lngNum);
  if (hasNewCoords && (latNum! < 0.15 || latNum! > 1.45 || lngNum! < 35.15 || lngNum! > 35.95)) {
    return res.status(400).json({
      error: `GPS coordinates [${latNum}, ${lngNum}] fall outside Elgeyo-Marakwet County bounds (0.15°N–1.45°N, 35.15°E–35.95°E).`,
    });
  }
  const manualCapturedAt = hasNewCoords ? new Date().toISOString() : null;

  db.prepare(
    `UPDATE projects SET
       project_category = COALESCE(?, project_category),
       project_type = COALESCE(?, project_type),
       development_programme = COALESCE(?, development_programme),
       village_locality = COALESCE(?, village_locality),
       budget_classification = COALESCE(?, budget_classification),
       contractor_name = COALESCE(?, contractor_name),
       contractor_pin = COALESCE(?, contractor_pin),
       contractor_contact = COALESCE(?, contractor_contact),
       implementing_agency = COALESCE(?, implementing_agency),
       procurement_ref = COALESCE(?, procurement_ref),
       funding_source = COALESCE(?, funding_source),
       expenditure_to_date = ?,
       financial_progress_percentage = ?,
       progress_percentage = COALESCE(?, progress_percentage),
       status = COALESCE(?, status),
       expected_end_date = COALESCE(?, expected_end_date),
       project_manager_id = COALESCE(?, project_manager_id),
       assigned_field_officer_id = COALESCE(?, assigned_field_officer_id),
       assigned_engineer_id = COALESCE(?, assigned_engineer_id),
       is_confidential = COALESCE(?, is_confidential),
       challenges = COALESCE(?, challenges),
       corrective_actions = COALESCE(?, corrective_actions),
       latitude = COALESCE(?, latitude),
       longitude = COALESCE(?, longitude),
       location_source_type = COALESCE(?, location_source_type),
       verification_status = COALESCE(?, verification_status),
       verification_source = COALESCE(?, verification_source),
       location_verified = COALESCE(?, location_verified),
       location_captured_at = COALESCE(?, location_captured_at),
       updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    projectCategory ?? null,
    projectType ?? null,
    developmentProgramme ?? null,
    villageLocality ?? null,
    budgetClassification ?? null,
    contractorName ?? null,
    contractorPin ?? null,
    contractorContact ?? null,
    implementingAgency ?? null,
    procurementRef ?? null,
    fundingSource ?? null,
    newExp,
    computedFinPct,
    progressPercentage !== undefined ? Number(progressPercentage) : null,
    status ?? null,
    expectedEndDate ?? null,
    projectManagerId ?? null,
    assignedFieldOfficerId ?? null,
    assignedEngineerId ?? null,
    isConfidential !== undefined && !isProjectAssignedUser(req.user) ? (isConfidential ? 1 : 0) : null,
    challenges ?? null,
    correctiveActions ?? null,
    hasNewCoords ? latNum : null,
    hasNewCoords ? lngNum : null,
    hasNewCoords ? 'manual_entry' : null,
    hasNewCoords ? 'manual_entry' : null,
    hasNewCoords ? 'Manual Coordinate Entry' : null,
    hasNewCoords ? 0 : null,
    manualCapturedAt,
    id
  );

  if (status && status !== project.status) {
    ProjectTrackingService.recordStatusHistory({
      projectId: id,
      docketId: project.docket_id,
      fromStatus: project.status || 'planning',
      toStatus: status,
      actionType: 'metadata_status_update',
      reasonNotes: challenges || correctiveActions || 'Updated via project metadata panel.',
      user: {
        id: req.user?.id || 'system',
        full_name: req.user?.full_name || 'County Officer',
        role: req.user?.role || 'officer',
      },
    });
  }

  if (assignedFieldOfficerId) {
    db.prepare(
      `INSERT OR REPLACE INTO project_assignments (id, project_id, user_id, assignment_role, assigned_by)
       VALUES (?, ?, ?, 'field_officer', ?)`
    ).run(crypto.randomUUID(), id, assignedFieldOfficerId, req.user?.id ?? 'system');
  }
  if (assignedEngineerId) {
    db.prepare(
      `INSERT OR REPLACE INTO project_assignments (id, project_id, user_id, assignment_role, assigned_by)
       VALUES (?, ?, ?, 'engineer', ?)`
    ).run(crypto.randomUUID(), id, assignedEngineerId, req.user?.id ?? 'system');
  }

  const updated = db.prepare('SELECT * FROM projects WHERE id = ?').get(id);
  ProjectTrackingService.syncProjectToSpatialFeatures(updated, req.user);

  logAudit({
    userId: req.user?.id,
    userName: req.user?.full_name,
    userRole: req.user?.role,
    action: 'PROJECT_RECORD_UPDATED',
    resourceType: 'PROJECT',
    resourceId: id,
    ipAddress: req.ip,
    details: { procurementRef, fundingSource, status, financialProgressPercentage: computedFinPct },
  });

  res.json(updated);
});

projectsRouter.post('/projects/:id/verify-completion', authenticate, (req: AuthenticatedRequest, res) => {
  if (!req.user || !['governor', 'deputy_governor', 'cecm', 'chief_officer', 'field_inspector', 'engineer', 'sys_admin'].includes(req.user.role)) {
    return res.status(403).json({ error: 'Completion verification requires authorized executive, engineering, or accounting officer clearance.' });
  }
  const { id } = req.params;
  const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(id) as any;
  if (!project) return res.status(404).json({ error: 'Project not found.' });

  if (!enforceProjectAssignmentScope(req, res, id, 'PROJECT_COMPLETION', id)) {
    return;
  }

  const { completionCertificateNo, actualEndDate, verificationNotes } = req.body;
  const certNo =
    completionCertificateNo?.trim() ||
    `EMC/COMP/${new Date().getFullYear()}/${project.project_code?.split('/').pop() || id.slice(0, 4).toUpperCase()}`;
  const endDate = actualEndDate || new Date().toISOString().split('T')[0];

  db.prepare(
    `UPDATE projects SET
       status = 'completed',
       progress_percentage = 100,
       verified_progress_percentage = 100,
       actual_end_date = ?,
       completion_certificate_no = ?,
       completion_verified_by = ?,
       completion_verified_at = datetime('now'),
       updated_at = datetime('now')
     WHERE id = ?`
  ).run(endDate, certNo, req.user.full_name, id);

  ProjectTrackingService.recordStatusHistory({
    projectId: id,
    docketId: project.docket_id,
    fromStatus: project.status || 'ongoing',
    toStatus: 'completed',
    actionType: 'completion_certified',
    reasonNotes: verificationNotes || `Completion Certificate ${certNo} issued.`,
    user: { id: req.user.id, full_name: req.user.full_name, role: req.user.role },
  });

  const updated = db.prepare('SELECT * FROM projects WHERE id = ?').get(id);
  ProjectTrackingService.syncProjectToSpatialFeatures(updated, req.user);

  CountyEventService.recordEvent({
    eventType: 'project_completed',
    actingUser: { id: req.user.id, fullName: req.user.full_name, role: req.user.role },
    docketId: project.docket_id,
    relatedRecordId: id,
    relatedRecordType: 'project',
    summary: `Completion verified for "${project.title}" (${project.project_code}) — Certificate ${certNo}.`,
    details: { certNo, endDate, verificationNotes },
    newStatus: 'completed',
    severity: 'success',
    visibility: 'county_wide',
  });

  logAudit({
    userId: req.user.id,
    userName: req.user.full_name,
    userRole: req.user.role,
    action: 'PROJECT_COMPLETION_VERIFIED',
    resourceType: 'PROJECT',
    resourceId: id,
    ipAddress: req.ip,
    details: { certNo, endDate, verificationNotes },
  });

  res.json({
    message: 'Project completion certified and recorded.',
    certificateNo: certNo,
    project: updated,
  });
});

// =========================================================================
// 8. MILESTONES
// =========================================================================

projectsRouter.post('/projects/:id/milestones', authenticate, (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  const { title, dueDate, weightPercentage } = req.body;

  if (!title || !dueDate) {
    return res.status(400).json({ error: 'Milestone title and due date are required.' });
  }

  const projectRow = db.prepare('SELECT docket_id FROM projects WHERE id = ?').get(id) as any;
  if (!projectRow) {
    return res.status(404).json({ error: 'Project not found.' });
  }
  if (!enforceProjectAssignmentScope(req, res, id, 'PROJECT_MILESTONE', id)) {
    return;
  }

  const milestoneId = crypto.randomUUID();
  db.prepare(
    `INSERT INTO project_milestones (id, project_id, title, due_date, weight_percentage, status)
     VALUES (?, ?, ?, ?, ?, 'pending')`
  ).run(milestoneId, id, title.trim(), dueDate, Number(weightPercentage) || 10);

  res.status(201).json({ message: 'Milestone recorded successfully.', id: milestoneId });
});

projectsRouter.put('/projects/milestones/:milestoneId', authenticate, (req: AuthenticatedRequest, res) => {
  const { milestoneId } = req.params;
  const { status, completionDate } = req.body;

  const milestone = db.prepare('SELECT * FROM project_milestones WHERE id = ?').get(milestoneId) as any;
  if (!milestone) {
    return res.status(404).json({ error: 'Milestone not found.' });
  }
  if (!enforceProjectAssignmentScope(req, res, milestone.project_id, 'PROJECT_MILESTONE', milestoneId)) {
    return;
  }

  db.prepare(
    `UPDATE project_milestones SET
       status = ?,
       completion_date = ?
     WHERE id = ?`
  ).run(status, status === 'completed' ? completionDate || new Date().toISOString() : null, milestoneId);

  const milestones = db.prepare('SELECT * FROM project_milestones WHERE project_id = ?').all(milestone.project_id) as any[];
  const completed = milestones.filter(m => m.status === 'completed');
  const totalWeight = milestones.reduce((sum, m) => sum + (m.weight_percentage || 1), 0);
  const completedWeight = completed.reduce((sum, m) => sum + (m.weight_percentage || 1), 0);
  const newProgress = Math.min(100, Math.round((completedWeight / (totalWeight || 1)) * 100));

  const isSup = Boolean(req.user && SUPERVISOR_ROLES.includes(req.user.role));
  if (isSup) {
    db.prepare(
      `UPDATE projects SET progress_percentage = ?, verified_progress_percentage = ?, updated_at = datetime('now') WHERE id = ?`
    ).run(newProgress, newProgress, milestone.project_id);
  } else {
    db.prepare("UPDATE projects SET progress_percentage = ?, updated_at = datetime('now') WHERE id = ?").run(
      newProgress,
      milestone.project_id
    );
  }

  res.json({ message: 'Milestone updated.', progress: newProgress });
});

// =========================================================================
// 9. GEOLOCATION CAPTURE & BIDIRECTIONAL SPATIAL SYNC
// =========================================================================

projectsRouter.post('/projects/:id/geolocation', authenticate, (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  const project = db
    .prepare('SELECT p.*, d.abbreviation as docket_abbr FROM projects p LEFT JOIN dockets d ON p.docket_id = d.id WHERE p.id = ?')
    .get(id) as any;
  if (!project) {
    return res.status(404).json({ error: 'Project not found.' });
  }

  if (!enforceProjectAssignmentScope(req, res, id, 'PROJECT_GEOLOCATION', id)) {
    return;
  }

  const {
    geometryType = 'Point',
    coordinates,
    elevationAsl,
    verificationStatus = 'manual_entry',
    verificationSource = 'Manual Map Pinning / Registry Entry',
    locationSourceType,
    accuracyMeters,
    capturedAt,
  } = req.body;

  if (!coordinates) {
    return res.status(400).json({ error: 'Coordinates are required for geolocation.' });
  }

  const resolvedSourceType =
    locationSourceType === 'device_gps' || verificationStatus === 'device_captured'
      ? 'device_gps'
      : 'manual_entry';
  const accNum =
    accuracyMeters !== undefined && accuracyMeters !== null && accuracyMeters !== '' && !Number.isNaN(Number(accuracyMeters))
      ? Number(accuracyMeters)
      : null;

  // Non-substitution check: cannot claim device_gps without live sensor accuracy and capture timestamp
  if (resolvedSourceType === 'device_gps' && (accNum === null || !capturedAt)) {
    return res.status(400).json({
      error: 'Device GPS location claims require sensor accuracyMeters and device capturedAt timestamp. Manual entries must use manual_entry.',
    });
  }

  let lat = 0;
  let lng = 0;
  let geojsonGeometry: any;

  if (geometryType === 'LineString') {
    if (!Array.isArray(coordinates) || coordinates.length < 2) {
      return res.status(400).json({ error: 'LineString geometry requires at least 2 coordinate points (start and end).' });
    }
    const geoJsonCoords = coordinates.map((pt: any) => [
      Array.isArray(pt) ? pt[1] : Number(pt.lng || pt.longitude),
      Array.isArray(pt) ? pt[0] : Number(pt.lat || pt.latitude),
    ]);
    geojsonGeometry = { type: 'LineString', coordinates: geoJsonCoords };
    lat = Array.isArray(coordinates[0]) ? coordinates[0][0] : Number(coordinates[0].lat || coordinates[0].latitude);
    lng = Array.isArray(coordinates[0]) ? coordinates[0][1] : Number(coordinates[0].lng || coordinates[0].longitude);
  } else if (geometryType === 'Polygon') {
    if (!Array.isArray(coordinates) || coordinates.length < 3) {
      return res.status(400).json({ error: 'Polygon geometry requires at least 3 coordinate points.' });
    }
    const closed = [...coordinates];
    const first = closed[0];
    const last = closed[closed.length - 1];
    const firstLat = Array.isArray(first) ? first[0] : Number(first.lat || first.latitude);
    const firstLng = Array.isArray(first) ? first[1] : Number(first.lng || first.longitude);
    const lastLat = Array.isArray(last) ? last[0] : Number(last.lat || last.latitude);
    const lastLng = Array.isArray(last) ? last[1] : Number(last.lng || last.longitude);
    if (firstLat !== lastLat || firstLng !== lastLng) {
      closed.push(first);
    }
    const geoJsonCoords = [
      closed.map((pt: any) => [
        Array.isArray(pt) ? pt[1] : Number(pt.lng || pt.longitude),
        Array.isArray(pt) ? pt[0] : Number(pt.lat || pt.latitude),
      ]),
    ];
    geojsonGeometry = { type: 'Polygon', coordinates: geoJsonCoords };
    lat = firstLat;
    lng = firstLng;
  } else {
    const pointLat = Array.isArray(coordinates) ? coordinates[0] : Number(coordinates.lat || coordinates.latitude);
    const pointLng = Array.isArray(coordinates) ? coordinates[1] : Number(coordinates.lng || coordinates.longitude);
    if (Number.isNaN(pointLat) || Number.isNaN(pointLng)) {
      return res.status(400).json({ error: 'Valid latitude and longitude are required.' });
    }
    lat = pointLat;
    lng = pointLng;
    geojsonGeometry = { type: 'Point', coordinates: [lng, lat] };
  }

  const now = new Date().toISOString();
  const safeVerifStatus = resolvedSourceType === 'device_gps' ? 'device_captured' : 'manual_entry';

  db.prepare(
    `UPDATE projects SET
       geometry_type = ?,
       geojson_geometry = ?,
       latitude = ?,
       longitude = ?,
       elevation_asl = ?,
       location_source_type = ?,
       location_captured_at = ?,
       location_accuracy_meters = ?,
       location_captured_by_id = ?,
       location_captured_by_name = ?,
       location_verified = ?,
       verification_status = ?,
       verification_source = ?,
       verified_by = ?,
       verified_at = ?,
       updated_at = ?
     WHERE id = ?`
  ).run(
    geometryType,
    JSON.stringify(geojsonGeometry),
    lat,
    lng,
    elevationAsl ? Number(elevationAsl) : null,
    resolvedSourceType,
    capturedAt || now,
    accNum,
    req.user?.id || null,
    req.user?.full_name || 'Field Officer',
    resolvedSourceType === 'device_gps' ? 1 : 0,
    safeVerifStatus,
    verificationSource || (resolvedSourceType === 'device_gps' ? 'Device GPS Hardware' : 'Manual Coordinate Entry'),
    req.user?.full_name || 'Field Officer',
    now,
    now,
    id
  );

  const updatedProject = db.prepare('SELECT * FROM projects WHERE id = ?').get(id);
  ProjectTrackingService.syncProjectToSpatialFeatures(updatedProject, req.user);

  logAudit({
    userId: req.user?.id,
    userName: req.user?.full_name,
    userRole: req.user?.role,
    action: 'PROJECT_GEOLOCATED',
    resourceType: 'PROJECT',
    resourceId: id,
    ipAddress: req.ip,
    details: { geometryType, latitude: lat, longitude: lng, verificationStatus },
  });

  CountyEventService.recordEvent({
    eventType: 'PROJECT_UPDATED',
    actingUser: {
      id: req.user?.id || 'officer',
      fullName: req.user?.full_name || 'Field Officer',
      role: req.user?.role || 'field_inspector',
    },
    docketId: project.docket_id,
    relatedRecordId: id,
    relatedRecordType: 'project',
    summary: `Verified project coordinates recorded for "${project.title}" (${geometryType} geometry).`,
    details: { latitude: lat, longitude: lng, geometryType, verificationStatus },
    severity: 'info',
    visibility: 'county_wide',
  });

  res.json({
    message: 'Project geometry and coordinates saved and synchronized to County GIS.',
    geometryType,
    latitude: lat,
    longitude: lng,
    geojson: geojsonGeometry,
  });
});

// =========================================================================
// 10. PROJECT PHOTOGRAPHS & SUPERVISOR VERIFICATION
// =========================================================================

projectsRouter.get('/projects/:id/photos', authenticate, (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  const project = db.prepare('SELECT docket_id FROM projects WHERE id = ?').get(id) as any;
  if (!project) return res.status(404).json({ error: 'Project not found.' });

  if (!enforceProjectAssignmentScope(req, res, id, 'PROJECT_PHOTOS', id)) {
    return;
  }

  const photos = db
    .prepare('SELECT * FROM project_photos WHERE project_id = ? ORDER BY captured_at DESC, created_at DESC')
    .all(id);

  res.json(photos);
});

projectsRouter.post('/projects/:id/photos', authenticate, (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  const project = db.prepare('SELECT docket_id, title, project_code, latitude, longitude FROM projects WHERE id = ?').get(id) as any;
  if (!project) return res.status(404).json({ error: 'Project not found.' });

  if (!enforceProjectAssignmentScope(req, res, id, 'PROJECT_PHOTOS', id)) {
    return;
  }

  const {
    photoUrl,
    caption,
    description,
    latitude,
    longitude,
    elevation,
    accuracyMeters,
    milestoneId,
    inspectionId,
    exifMetadata,
    deviceMetadata,
    photoCategory,
    originalFileName,
    originalMimeType,
    originalFileSizeBytes,
    capturedAt,
    isOfflineSubmission,
  } = req.body;

  if (!photoUrl) {
    return res.status(400).json({ error: 'Photo data or URL is required.' });
  }

  const latNum = latitude !== undefined && latitude !== null && latitude !== '' ? Number(latitude) : null;
  const lngNum = longitude !== undefined && longitude !== null && longitude !== '' ? Number(longitude) : null;
  const accNum = accuracyMeters !== undefined && accuracyMeters !== null && accuracyMeters !== '' ? Number(accuracyMeters) : null;

  const cfg = FieldGpsService.getEffectiveGeofenceConfig(id, project.docket_id);
  const geofence = evaluateSiteGeofence({
    siteLat: project.latitude ?? null,
    siteLng: project.longitude ?? null,
    radiusMeters: cfg.geofence_radius_meters,
    requiredAccuracyMeters: cfg.required_accuracy_meters,
    officerLat: latNum,
    officerLng: lngNum,
    accuracyMeters: accNum,
  });

  const isSup = Boolean(req.user && SUPERVISOR_ROLES.includes(req.user.role));
  const photoId = `photo-${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  const capturedTimestamp = capturedAt || now;
  const verificationStatus = isSup ? 'verified' : 'awaiting_verification';
  const safeCategory = ['before_project', 'during_implementation', 'after_completion', 'inspection', 'defect'].includes(photoCategory)
    ? photoCategory
    : 'during_implementation';

  const deviceMetaPayload = {
    reportedCapturedAt: capturedTimestamp,
    deviceLatitude: latNum,
    deviceLongitude: lngNum,
    deviceAccuracyMeters: accNum,
    originalFileName: originalFileName || null,
    originalMimeType: originalMimeType || null,
    originalFileSizeBytes: originalFileSizeBytes ? Number(originalFileSizeBytes) : null,
    ...(exifMetadata && typeof exifMetadata === 'object' ? exifMetadata : {}),
    ...(deviceMetadata && typeof deviceMetadata === 'object' ? deviceMetadata : {}),
  };

  const systemMetaPayload = {
    serverReceivedAt: now,
    submittedById: req.user?.id || 'officer',
    submittedByName: req.user?.full_name || 'Field Officer',
    submittedByRole: req.user?.role || 'field_inspector',
    distanceFromSiteMeters: geofence.distanceMeters,
    configuredRadiusMeters: geofence.configuredRadiusMeters,
    geofenceOutcome: geofence.geofenceOutcome,
    verificationNotice: isSup
      ? 'Supervisor-submitted photo evidence'
      : 'Uploaded photo — not independently verified until Engineer review',
  };

  db.prepare(
    `INSERT INTO project_photos (
       id, project_id, photo_url, caption, description, latitude, longitude,
       elevation, accuracy_meters, captured_at, submitted_by_id, submitter_name,
       submitter_role, milestone_id, inspection_id, approval_status,
       verification_status, exif_metadata_json, source_type, reviewed_by, reviewed_at,
       distance_from_site_meters, geofence_outcome, is_offline_submission,
       photo_category, original_file_name, original_mime_type, original_file_size_bytes,
       device_metadata_json, system_metadata_json, created_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    photoId,
    id,
    photoUrl,
    caption || 'Site Inspection Evidence',
    description || null,
    latNum,
    lngNum,
    elevation ? Number(elevation) : null,
    accNum,
    capturedTimestamp,
    req.user?.id || 'officer',
    req.user?.full_name || 'Field Officer',
    req.user?.role || 'field_inspector',
    milestoneId || null,
    inspectionId || null,
    isSup ? 'approved' : 'pending_review',
    verificationStatus,
    JSON.stringify({ ...deviceMetaPayload, ...systemMetaPayload }),
    isOfflineSubmission ? 'offline_sync' : isSup ? 'supervisor_upload' : 'uploaded_evidence',
    isSup ? (req.user?.full_name ?? null) : null,
    isSup ? now : null,
    geofence.distanceMeters,
    geofence.geofenceOutcome,
    isOfflineSubmission ? 1 : 0,
    safeCategory,
    originalFileName || null,
    originalMimeType || null,
    originalFileSizeBytes ? Number(originalFileSizeBytes) : null,
    JSON.stringify(deviceMetaPayload),
    JSON.stringify(systemMetaPayload),
    now
  );

  CountyEventService.broadcastFieldGpsEvent('inspection_verification_updated', {
    docketId: project.docket_id,
    projectId: id,
    officerUserId: req.user?.id,
    data: {
      submissionType: 'photo',
      submissionId: photoId,
      projectId: id,
      projectCode: project.project_code,
      photoCategory: safeCategory,
      verificationStatus,
      geofenceOutcome: geofence.geofenceOutcome,
      distanceMeters: geofence.distanceMeters,
      submittedAt: now,
    },
  });

  logAudit({
    userId: req.user?.id,
    userName: req.user?.full_name,
    userRole: req.user?.role,
    action: 'PROJECT_PHOTO_UPLOADED',
    resourceType: 'PROJECT_PHOTO',
    resourceId: photoId,
    ipAddress: req.ip,
    details: { projectId: id, photoCategory: safeCategory, caption, verificationStatus, geofence },
  });

  res.status(201).json({
    message: 'Project photograph and dual evidence metadata recorded successfully.',
    id: photoId,
    photoCategory: safeCategory,
    verificationStatus,
    geofence,
    deviceMetadata: deviceMetaPayload,
    systemMetadata: systemMetaPayload,
  });
});

// Authenticated, RBAC-scoped evidence metadata & file access route
projectsRouter.get('/projects/:id/photos/:photoId/evidence', authenticate, (req: AuthenticatedRequest, res) => {
  const { id, photoId } = req.params;
  if (!enforceProjectAssignmentScope(req, res, id, 'PROJECT_PHOTO_EVIDENCE', photoId)) return;

  const photo = db.prepare('SELECT * FROM project_photos WHERE id = ? AND project_id = ?').get(photoId, id) as any;
  if (!photo) return res.status(404).json({ error: 'Project photograph evidence not found.' });

  res.json(photo);
});

projectsRouter.post('/projects/:id/photos/:photoId/verify', authenticate, (req: AuthenticatedRequest, res) => {
  if (!req.user || !FIELD_VERIFIER_ROLES.includes(req.user.role)) {
    return res.status(403).json({ error: 'Access Denied: Only Engineers, CECMs, Chief Officers, or Executive Supervisors can verify site photographs.' });
  }
  const { id, photoId } = req.params;
  if (!enforceProjectAssignmentScope(req, res, id, 'PROJECT_PHOTO_VERIFY', photoId)) return;

  const photo = db.prepare('SELECT * FROM project_photos WHERE id = ? AND project_id = ?').get(photoId, id) as any;
  if (!photo) return res.status(404).json({ error: 'Project photograph not found.' });

  const { decision } = req.body;
  if (!['verified', 'rejected', 'evidence_requested'].includes(decision)) {
    return res.status(400).json({ error: 'Decision must be "verified", "rejected", or "evidence_requested".' });
  }

  const approvalStatus = decision === 'verified' ? 'approved' : decision === 'rejected' ? 'rejected' : 'pending_review';
  db.prepare(
    `UPDATE project_photos SET
       verification_status = ?,
       approval_status = ?,
       reviewed_by = ?,
       verified_by_id = ?,
       reviewed_at = datetime('now')
     WHERE id = ?`
  ).run(decision, approvalStatus, req.user.full_name, req.user.id, photoId);

  const project = db.prepare('SELECT docket_id, project_code FROM projects WHERE id = ?').get(id) as any;
  if (project) {
    CountyEventService.broadcastFieldGpsEvent('inspection_verification_updated', {
      docketId: project.docket_id,
      projectId: id,
      data: {
        submissionType: 'photo',
        submissionId: photoId,
        projectId: id,
        projectCode: project.project_code,
        decision,
        verifiedByName: req.user.full_name,
        verifiedAt: new Date().toISOString(),
      },
    });
  }

  logAudit({
    userId: req.user.id,
    userName: req.user.full_name,
    userRole: req.user.role,
    action: 'PROJECT_PHOTO_VERIFICATION',
    resourceType: 'PROJECT_PHOTO',
    resourceId: photoId,
    ipAddress: req.ip,
    details: { projectId: id, decision },
  });

  res.json({ message: `Photograph marked as ${decision}.`, verificationStatus: decision });
});

// =========================================================================
// 11. PROJECT DOCUMENTS REPOSITORY
// =========================================================================

projectsRouter.get('/projects/:id/documents', authenticate, (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  const project = db.prepare('SELECT docket_id FROM projects WHERE id = ?').get(id) as any;
  if (!project) return res.status(404).json({ error: 'Project not found.' });
  if (!enforceProjectAssignmentScope(req, res, id, 'PROJECT_DOCUMENTS', id)) return;

  const docs = db
    .prepare('SELECT * FROM project_documents WHERE project_id = ? ORDER BY created_at DESC')
    .all(id);
  res.json(docs);
});

projectsRouter.post('/projects/:id/documents', authenticate, (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  const project = db.prepare('SELECT docket_id, title FROM projects WHERE id = ?').get(id) as any;
  if (!project) return res.status(404).json({ error: 'Project not found.' });
  if (!enforceProjectAssignmentScope(req, res, id, 'PROJECT_DOCUMENT_UPLOAD', id)) return;

  const { docType = 'supporting_evidence', title, fileName, fileUrlOrData, mimeType, fileSizeBytes, notes } = req.body;
  if (!title?.trim() || !fileUrlOrData?.trim()) {
    return res.status(400).json({ error: 'Document title and file content/URL are required.' });
  }
  const trimmedUrl = fileUrlOrData.trim();
  const isSafeDocumentUri =
    trimmedUrl.startsWith('https://') ||
    trimmedUrl.startsWith('http://') ||
    trimmedUrl.startsWith('/') ||
    /^data:(image\/(png|jpeg|jpg|webp|gif)|application\/pdf);base64,/i.test(trimmedUrl);
  if (!isSafeDocumentUri) {
    return res.status(400).json({ error: 'Invalid or unsupported document URI scheme.' });
  }

  const safeDocType = PROJECT_DOC_TYPES.includes(docType) ? docType : 'supporting_evidence';
  const isSup = Boolean(req.user && SUPERVISOR_ROLES.includes(req.user.role));
  const docId = `pdoc-${crypto.randomUUID().slice(0, 8)}`;

  db.prepare(
    `INSERT INTO project_documents (
       id, project_id, docket_id, doc_type, title, file_name, file_url_or_data,
       mime_type, file_size_bytes, uploaded_by_id, uploaded_by_name, uploaded_by_role,
       verification_status, verified_by, verified_at, notes
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    docId,
    id,
    project.docket_id,
    safeDocType,
    title.trim(),
    fileName || title.trim(),
    fileUrlOrData.trim(),
    mimeType || 'application/pdf',
    Number(fileSizeBytes) || 0,
    req.user?.id || 'officer',
    req.user?.full_name || 'County Officer',
    req.user?.role || 'officer',
    isSup ? 'verified' : 'submitted',
    isSup ? (req.user?.full_name ?? null) : null,
    isSup ? new Date().toISOString() : null,
    notes || null
  );

  logAudit({
    userId: req.user?.id,
    userName: req.user?.full_name,
    userRole: req.user?.role,
    action: 'PROJECT_DOCUMENT_UPLOADED',
    resourceType: 'PROJECT_DOCUMENT',
    resourceId: docId,
    ipAddress: req.ip,
    details: { projectId: id, docType: safeDocType, title },
  });

  res.status(201).json({
    message: 'Project document uploaded and indexed.',
    id: docId,
    verificationStatus: isSup ? 'verified' : 'submitted',
  });
});

projectsRouter.post('/projects/:id/documents/:docId/verify', authenticate, (req: AuthenticatedRequest, res) => {
  if (!req.user || !SUPERVISOR_ROLES.includes(req.user.role)) {
    return res.status(403).json({ error: 'Access Denied: Supervisor clearance required to verify documents.' });
  }
  const { id, docId } = req.params;
  if (!enforceProjectAssignmentScope(req, res, id, 'PROJECT_DOCUMENT_VERIFY', docId)) return;

  const doc = db.prepare('SELECT * FROM project_documents WHERE id = ? AND project_id = ?').get(docId, id) as any;
  if (!doc) return res.status(404).json({ error: 'Project document not found.' });

  const { decision } = req.body;
  if (!['verified', 'rejected'].includes(decision)) {
    return res.status(400).json({ error: 'Decision must be "verified" or "rejected".' });
  }

  db.prepare(
    `UPDATE project_documents SET
       verification_status = ?,
       verified_by = ?,
       verified_at = datetime('now')
     WHERE id = ?`
  ).run(decision, req.user.full_name, docId);

  res.json({ message: `Document marked as ${decision}.`, verificationStatus: decision });
});

// =========================================================================
// 12. IMMUTABLE PROGRESS REPORTING & SUPERVISOR VERIFICATION
// =========================================================================

projectsRouter.post('/projects/:id/progress-reports', authenticate, (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(id) as any;
  if (!project) return res.status(404).json({ error: 'Project not found.' });

  if (!enforceProjectAssignmentScope(req, res, id, 'PROJECT_PROGRESS_REPORT', id)) {
    return;
  }

  const {
    progressPercentage,
    workCompleted,
    milestoneId,
    challenges,
    risks,
    requiredIntervention,
    recommendations,
    inspectionDate,
    evidenceUrls,
    documentIds,
    verifiedLocation,
    latitude,
    longitude,
    accuracyMeters,
    assignmentId,
    capturedAt,
    isOfflineSubmission,
    reportingPeriod,
  } = req.body;

  if (progressPercentage === undefined || !workCompleted?.trim()) {
    return res.status(400).json({ error: 'Progress percentage and work completed summary are required.' });
  }

  const newPct = Math.max(0, Math.min(100, Number(progressPercentage) || 0));
  const previousPct = Number(project.progress_percentage) || 0;
  const isSup = Boolean(req.user && SUPERVISOR_ROLES.includes(req.user.role));

  const updateId = `upd-${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  const gpsCapturedAt = capturedAt || now;
  const period = reportingPeriod || now.slice(0, 7);
  const latNum = latitude !== undefined && latitude !== null && latitude !== '' ? Number(latitude) : null;
  const lngNum = longitude !== undefined && longitude !== null && longitude !== '' ? Number(longitude) : null;
  const accNum = accuracyMeters !== undefined && accuracyMeters !== null && accuracyMeters !== '' ? Number(accuracyMeters) : null;

  const cfg = FieldGpsService.getEffectiveGeofenceConfig(id, project.docket_id);
  const geofence = evaluateSiteGeofence({
    siteLat: project.latitude ?? null,
    siteLng: project.longitude ?? null,
    radiusMeters: cfg.geofence_radius_meters,
    requiredAccuracyMeters: cfg.required_accuracy_meters,
    officerLat: latNum,
    officerLng: lngNum,
    accuracyMeters: accNum,
  });

  const verificationStatus = isSup ? 'verified' : 'awaiting_verification';

  db.prepare(
    `INSERT INTO project_progress_updates (
       id, project_id, docket_id, reported_by_id, reported_by_name, reported_by_role,
       reporting_period, previous_progress_percentage, progress_percentage, work_completed,
       milestone_id, challenges, risks, required_intervention, recommendations, inspection_date,
       evidence_urls, document_ids, verified_location, latitude, longitude,
       status_at_update, verification_status, verified_by_id, verified_by_name, verified_at,
       assignment_id, gps_accuracy_meters, gps_captured_at, distance_from_site_meters,
       configured_radius_meters, geofence_outcome, is_offline_submission, offline_captured_at, created_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    updateId,
    id,
    project.docket_id,
    req.user?.id || 'officer',
    req.user?.full_name || 'Field Officer',
    req.user?.role || 'field_officer',
    period,
    previousPct,
    newPct,
    workCompleted.trim(),
    milestoneId || null,
    challenges || null,
    risks || null,
    requiredIntervention || null,
    recommendations || null,
    inspectionDate || now.slice(0, 10),
    typeof evidenceUrls === 'string' ? evidenceUrls : JSON.stringify(evidenceUrls || []),
    typeof documentIds === 'string' ? documentIds : JSON.stringify(documentIds || []),
    verifiedLocation || `${project.sub_county}, ${project.ward}`,
    latNum,
    lngNum,
    project.status || 'ongoing',
    verificationStatus,
    isSup ? (req.user?.id ?? null) : null,
    isSup ? (req.user?.full_name ?? null) : null,
    isSup ? now : null,
    assignmentId || null,
    accNum,
    gpsCapturedAt,
    geofence.distanceMeters,
    geofence.configuredRadiusMeters,
    geofence.geofenceOutcome,
    isOfflineSubmission ? 1 : 0,
    isOfflineSubmission ? gpsCapturedAt : null,
    now
  );

  // Never overwrite verified_progress_percentage on unverified field submissions and never auto-complete project
  if (isSup) {
    db.prepare(
      `UPDATE projects SET
         progress_percentage = ?,
         verified_progress_percentage = ?,
         challenges = COALESCE(?, challenges),
         corrective_actions = COALESCE(?, corrective_actions),
         updated_at = ?
       WHERE id = ?`
    ).run(newPct, newPct, challenges || null, recommendations || requiredIntervention || null, now, id);
  } else {
    db.prepare(
      `UPDATE projects SET
         progress_percentage = ?,
         challenges = COALESCE(?, challenges),
         corrective_actions = COALESCE(?, corrective_actions),
         updated_at = ?
       WHERE id = ?`
    ).run(newPct, challenges || null, recommendations || requiredIntervention || null, now, id);
  }

  const updatedProj = db.prepare('SELECT * FROM projects WHERE id = ?').get(id);
  ProjectTrackingService.syncProjectToSpatialFeatures(updatedProj, req.user);

  CountyEventService.broadcastFieldGpsEvent('inspection_verification_updated', {
    docketId: project.docket_id,
    projectId: id,
    officerUserId: req.user?.id,
    data: {
      submissionType: 'progress',
      submissionId: updateId,
      projectId: id,
      projectCode: project.project_code,
      verificationStatus,
      geofenceOutcome: geofence.geofenceOutcome,
      distanceMeters: geofence.distanceMeters,
      submittedAt: now,
    },
  });

  logAudit({
    userId: req.user?.id,
    userName: req.user?.full_name,
    userRole: req.user?.role,
    action: 'PROJECT_PROGRESS_REPORT_SUBMITTED',
    resourceType: 'PROJECT_PROGRESS',
    resourceId: updateId,
    ipAddress: req.ip,
    details: {
      projectId: id,
      previousProgress: previousPct,
      reportedProgress: newPct,
      verificationStatus,
      geofence,
    },
  });

  res.status(201).json({
    message: isSup
      ? 'Progress update recorded and supervisor-verified.'
      : 'Field observation report recorded and queued for supervisor verification.',
    id: updateId,
    previousProgressPercentage: previousPct,
    progressPercentage: newPct,
    verificationStatus,
    geofence,
  });
});

projectsRouter.post('/projects/:id/progress-reports/:updateId/verify', authenticate, (req: AuthenticatedRequest, res) => {
  if (!req.user || !FIELD_VERIFIER_ROLES.includes(req.user.role)) {
    return res.status(403).json({
      error: 'Access Denied: Only Engineers, CECMs, Chief Officers, or Executive Supervisors may verify field progress updates.',
    });
  }

  const { id, updateId } = req.params;
  if (!enforceProjectAssignmentScope(req, res, id, 'PROJECT_PROGRESS_VERIFY', updateId)) return;

  const updateRow = db
    .prepare('SELECT * FROM project_progress_updates WHERE id = ? AND project_id = ?')
    .get(updateId, id) as any;
  if (!updateRow) return res.status(404).json({ error: 'Progress update record not found.' });

  const { decision, notes } = req.body;
  if (!['verified', 'rejected', 'evidence_requested'].includes(decision)) {
    return res.status(400).json({ error: 'Decision must be "verified", "rejected", or "evidence_requested".' });
  }

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE project_progress_updates SET
       verification_status = ?,
       verified_by_id = ?,
       verified_by_name = ?,
       verified_at = ?,
       verification_notes = ?
     WHERE id = ?`
  ).run(decision, req.user.id, req.user.full_name, now, notes || null, updateId);

  if (decision === 'verified') {
    db.prepare(
      `UPDATE projects SET
         verified_progress_percentage = ?,
         progress_percentage = ?,
         updated_at = ?
       WHERE id = ?`
    ).run(Number(updateRow.progress_percentage) || 0, Number(updateRow.progress_percentage) || 0, now, id);
  } else if (decision === 'rejected') {
    // On rejection, revert latest headline progress_percentage to last verified percentage
    const proj = db.prepare('SELECT verified_progress_percentage FROM projects WHERE id = ?').get(id) as any;
    db.prepare('UPDATE projects SET progress_percentage = ?, updated_at = ? WHERE id = ?').run(
      Number(proj?.verified_progress_percentage) || 0,
      now,
      id
    );
  }

  const updatedProject = db.prepare('SELECT * FROM projects WHERE id = ?').get(id) as any;
  ProjectTrackingService.syncProjectToSpatialFeatures(updatedProject, req.user);

  if (updatedProject) {
    CountyEventService.broadcastFieldGpsEvent('inspection_verification_updated', {
      docketId: updatedProject.docket_id,
      projectId: id,
      data: {
        submissionType: 'progress',
        submissionId: updateId,
        projectId: id,
        projectCode: updatedProject.project_code,
        decision,
        verifiedByName: req.user.full_name,
        verifiedAt: now,
      },
    });
  }

  logAudit({
    userId: req.user.id,
    userName: req.user.full_name,
    userRole: req.user.role,
    action: 'PROJECT_PROGRESS_VERIFIED',
    resourceType: 'PROJECT_PROGRESS',
    resourceId: updateId,
    ipAddress: req.ip,
    details: { projectId: id, decision, progressPercentage: updateRow.progress_percentage, notes },
  });

  res.json({
    message: `Field progress update marked as ${decision}.`,
    verificationStatus: decision,
    project: updatedProject,
  });
});
