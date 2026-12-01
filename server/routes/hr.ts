import { Router, Response } from 'express';
import { authenticate, AuthenticatedRequest, requireRole, logAudit, enforceDocketScope, resolveScopedDocketId, isDocketIsolatedUser } from '../auth';
import { HrService } from '../services/HrService';
import { getDb } from '../db';

export const hrRouter = Router();

// =========================================================================
// EXECUTIVE METRICS & DASHBOARD
// =========================================================================

hrRouter.get('/hr/metrics', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    if (isDocketIsolatedUser(req.user) && req.user?.docket_id) {
      const db = getDb();
      const docketId = req.user.docket_id;
      const totalStaff = (db.prepare('SELECT COUNT(*) as c FROM staff_records WHERE is_archived = 0 AND docket_id = ?').get(docketId) as any)?.c || 0;
      const activeStaff = (db.prepare("SELECT COUNT(*) as c FROM staff_records WHERE is_archived = 0 AND docket_id = ? AND employment_status = 'active'").get(docketId) as any)?.c || 0;
      const staffOnLeave = (db.prepare("SELECT COUNT(*) as c FROM staff_records WHERE is_archived = 0 AND docket_id = ? AND employment_status = 'on_leave'").get(docketId) as any)?.c || 0;
      const estRow = db.prepare('SELECT COALESCE(SUM(approved_establishment), 0) as approved, COALESCE(SUM(filled_positions), 0) as filled FROM staff_establishment WHERE docket_id = ?').get(docketId) as any;
      const approvedEst = estRow?.approved || 0;
      const filledPos = estRow?.filled || 0;
      return res.json({
        docketScoped: true,
        docketId,
        totalStaff,
        activeStaff,
        staffOnLeave,
        approvedEstablishment: approvedEst,
        filledPositions: filledPos,
        vacantPositions: Math.max(0, approvedEst - filledPos),
        establishmentAbsorptionRate: approvedEst > 0 ? Math.round((filledPos / approvedEst) * 100) : 0,
      });
    }
    const metrics = HrService.getHrExecutiveMetrics();
    res.json(metrics);
  } catch (error: any) {
    console.error('Error fetching HR metrics:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch HR executive metrics' });
  }
});

// =========================================================================
// STAFF DIRECTORY ENDPOINTS
// =========================================================================

hrRouter.get('/hr/staff', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const {
      docket_id,
      department_id,
      sub_county,
      employment_type,
      employment_status,
      search,
      include_archived,
      limit,
      offset
    } = req.query;

    const scope = resolveScopedDocketId(req, res, docket_id as string, 'HR_STAFF_LIST');
    if (!scope.ok) return;

    const result = HrService.getStaffList({
      docket_id: scope.docketId,
      department_id: department_id as string,
      sub_county: sub_county as string,
      employment_type: employment_type as string,
      employment_status: employment_status as string,
      search: search as string,
      include_archived: include_archived === 'true',
      limit: limit ? parseInt(limit as string, 10) : undefined,
      offset: offset ? parseInt(offset as string, 10) : undefined,
    });

    res.json(result);
  } catch (error: any) {
    console.error('Error fetching staff list:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch staff records' });
  }
});

// Bulk Staff Operations (declared before :id parameter route)
hrRouter.get('/hr/staff/roster-template', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const roster = HrService.getOfficialCountyRoster();
    res.json(roster);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch roster template' });
  }
});

hrRouter.post(
  '/hr/staff/bulk',
  authenticate,
  requireRole('governor', 'deputy_governor', 'cecm', 'chief_officer', 'hr_director', 'hr_officer', 'sys_admin'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const user = req.user!;
      const workers = Array.isArray(req.body) ? req.body : req.body.workers;
      if (!Array.isArray(workers)) {
        return res.status(400).json({ error: 'Expected an array of staff worker records' });
      }
      const result = HrService.bulkRegisterStaff(workers, user);
      logAudit({
        userId: user.id,
        userName: user.full_name,
        userRole: user.role,
        action: 'bulk_register_staff',
        resourceType: 'staff_records',
        resourceId: 'bulk',
        details: { registered: result.registered, updated: result.updated, skipped: result.skipped, total: result.total }
      });
      res.status(200).json(result);
    } catch (error: any) {
      console.error('Error bulk registering staff:', error);
      res.status(400).json({ error: error.message || 'Failed to bulk register staff' });
    }
  }
);

hrRouter.post(
  '/hr/staff/onboard-roster',
  authenticate,
  requireRole('governor', 'deputy_governor', 'cecm', 'chief_officer', 'hr_director', 'hr_officer', 'sys_admin'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const user = req.user!;
      const result = HrService.onboardCountyRoster(user);
      logAudit({
        userId: user.id,
        userName: user.full_name,
        userRole: user.role,
        action: 'onboard_county_roster',
        resourceType: 'staff_records',
        resourceId: 'official-roster',
        details: { registered: result.registered, updated: result.updated, total: result.total }
      });
      res.status(200).json(result);
    } catch (error: any) {
      console.error('Error onboarding county roster:', error);
      res.status(400).json({ error: error.message || 'Failed to onboard county roster' });
    }
  }
);

hrRouter.get('/hr/staff/:id', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const staff = HrService.getStaffById(req.params.id);
    if (!staff) {
      return res.status(404).json({ error: 'Staff record not found' });
    }
    if (!enforceDocketScope(req, res, staff.docket_id, 'HR_STAFF_RECORD', req.params.id)) return;
    res.json(staff);
  } catch (error: any) {
    console.error('Error fetching staff record:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch staff record' });
  }
});

hrRouter.post(
  '/hr/staff',
  authenticate,
  requireRole('governor', 'deputy_governor', 'cecm', 'chief_officer', 'hr_director', 'hr_officer', 'sys_admin'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const user = req.user!;
      if (!enforceDocketScope(req, res, req.body?.docket_id || user.docket_id, 'HR_STAFF_CREATE')) return;
      const created = HrService.createStaffRecord(req.body, user);
      logAudit({
        userId: user.id,
        userName: user.full_name,
        userRole: user.role,
        action: 'create_staff_record',
        resourceType: 'staff_record',
        resourceId: created.id,
        details: { staff_number: created.staff_number, full_name: created.full_name, docket_id: created.docket_id }
      });
      res.status(201).json(created);
    } catch (error: any) {
      console.error('Error creating staff record:', error);
      res.status(400).json({ error: error.message || 'Failed to create staff record' });
    }
  }
);

hrRouter.put(
  '/hr/staff/:id',
  authenticate,
  requireRole('governor', 'deputy_governor', 'cecm', 'chief_officer', 'hr_director', 'hr_officer', 'sys_admin'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const user = req.user!;
      const existing = HrService.getStaffById(req.params.id);
      if (!existing) return res.status(404).json({ error: 'Staff record not found' });
      if (!enforceDocketScope(req, res, existing.docket_id, 'HR_STAFF_UPDATE', req.params.id)) return;
      const updated = HrService.updateStaffRecord(req.params.id, req.body, user);
      logAudit({
        userId: user.id,
        userName: user.full_name,
        userRole: user.role,
        action: 'update_staff_record',
        resourceType: 'staff_record',
        resourceId: updated.id,
        details: { staff_number: updated.staff_number, full_name: updated.full_name }
      });
      res.json(updated);
    } catch (error: any) {
      console.error('Error updating staff record:', error);
      res.status(400).json({ error: error.message || 'Failed to update staff record' });
    }
  }
);

hrRouter.delete(
  '/hr/staff/:id',
  authenticate,
  requireRole('governor', 'deputy_governor', 'hr_director', 'sys_admin'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const user = req.user!;
      const reason = req.body.reason || 'Archived by administrative action';
      HrService.archiveStaffRecord(req.params.id, reason, user);
      logAudit({
        userId: user.id,
        userName: user.full_name,
        userRole: user.role,
        action: 'archive_staff_record',
        resourceType: 'staff_record',
        resourceId: req.params.id,
        details: { reason }
      });
      res.json({ success: true, message: 'Staff record archived successfully' });
    } catch (error: any) {
      console.error('Error archiving staff record:', error);
      res.status(400).json({ error: error.message || 'Failed to archive staff record' });
    }
  }
);

// =========================================================================
// ESTABLISHMENT & ORG STRUCTURE
// =========================================================================

hrRouter.get('/hr/establishment', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const scope = resolveScopedDocketId(req, res, req.query.docket_id as string, 'HR_ESTABLISHMENT');
    if (!scope.ok) return;
    const records = HrService.getEstablishment(scope.docketId);
    res.json(records);
  } catch (error: any) {
    console.error('Error fetching establishment:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch establishment' });
  }
});

hrRouter.post(
  '/hr/establishment',
  authenticate,
  requireRole('governor', 'deputy_governor', 'cecm', 'chief_officer', 'hr_director', 'sys_admin'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const user = req.user!;
      if (!enforceDocketScope(req, res, req.body?.docket_id || user.docket_id, 'HR_ESTABLISHMENT')) return;
      const record = HrService.createEstablishmentPosition(req.body, user);
      logAudit({
        userId: user.id,
        userName: user.full_name,
        userRole: user.role,
        action: 'create_establishment_position',
        resourceType: 'staff_establishment',
        resourceId: record.id,
        details: { position_title: record.position_title, docket_id: record.docket_id }
      });
      res.status(201).json(record);
    } catch (error: any) {
      console.error('Error creating establishment position:', error);
      res.status(400).json({ error: error.message || 'Failed to create establishment position' });
    }
  }
);

hrRouter.get('/hr/org-units', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    let units = HrService.getOrganizationalUnits() as any[];
    if (isDocketIsolatedUser(req.user) && req.user?.docket_id) {
      units = units.filter(u => !u.docket_id || u.docket_id === req.user!.docket_id);
    }
    res.json(units);
  } catch (error: any) {
    console.error('Error fetching organizational units:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch organizational units' });
  }
});

// =========================================================================
// RECRUITMENT & CPSB PIPELINE
// =========================================================================

hrRouter.get('/hr/requisitions', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const scope = resolveScopedDocketId(req, res, req.query.docket_id as string, 'HR_REQUISITIONS');
    if (!scope.ok) return;
    const reqs = HrService.getRecruitmentRequisitions(scope.docketId);
    res.json(reqs);
  } catch (error: any) {
    console.error('Error fetching requisitions:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch recruitment requisitions' });
  }
});

hrRouter.post(
  '/hr/requisitions',
  authenticate,
  requireRole('governor', 'deputy_governor', 'cecm', 'chief_officer', 'hr_director', 'hr_officer', 'sys_admin'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const user = req.user!;
      const created = HrService.createRecruitmentRequisition(req.body, user);
      logAudit({
        userId: user.id,
        userName: user.full_name,
        userRole: user.role,
        action: 'create_recruitment_requisition',
        resourceType: 'recruitment_requisition',
        resourceId: created.id,
        details: { requisition_number: created.requisition_number, position_title: created.position_title }
      });
      res.status(201).json(created);
    } catch (error: any) {
      console.error('Error creating requisition:', error);
      res.status(400).json({ error: error.message || 'Failed to create recruitment requisition' });
    }
  }
);

hrRouter.patch(
  '/hr/requisitions/:id/status',
  authenticate,
  requireRole('governor', 'deputy_governor', 'cecm', 'chief_officer', 'hr_director', 'sys_admin'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const user = req.user!;
      const reqRow = getDb().prepare('SELECT docket_id FROM recruitment_requisitions WHERE id = ?').get(req.params.id) as any;
      if (!reqRow) return res.status(404).json({ error: 'Recruitment requisition not found' });
      if (!enforceDocketScope(req, res, reqRow.docket_id, 'HR_REQUISITION', req.params.id)) return;
      const { status, cpsb_reference } = req.body;
      const updated = HrService.updateRecruitmentStatus(req.params.id, status, cpsb_reference, user);
      logAudit({
        userId: user.id,
        userName: user.full_name,
        userRole: user.role,
        action: 'update_recruitment_status',
        resourceType: 'recruitment_requisition',
        resourceId: updated.id,
        details: { status, cpsb_reference }
      });
      res.json(updated);
    } catch (error: any) {
      console.error('Error updating requisition status:', error);
      res.status(400).json({ error: error.message || 'Failed to update requisition status' });
    }
  }
);

hrRouter.get('/hr/requisitions/:id/candidates', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const candidates = HrService.getCandidatesByRequisition(req.params.id);
    res.json(candidates);
  } catch (error: any) {
    console.error('Error fetching candidates:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch candidates' });
  }
});

// =========================================================================
// LEAVE & ATTENDANCE MANAGEMENT
// =========================================================================

hrRouter.get('/hr/leaves', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { staff_id, docket_id, status } = req.query;
    const scope = resolveScopedDocketId(req, res, docket_id as string, 'HR_LEAVES');
    if (!scope.ok) return;
    const leaves = HrService.getLeaveApplications({
      staff_id: staff_id as string,
      docket_id: scope.docketId,
      status: status as string,
    });
    res.json(leaves);
  } catch (error: any) {
    console.error('Error fetching leaves:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch leave records' });
  }
});

hrRouter.post('/hr/leaves', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = req.user!;
    const created = HrService.submitLeaveApplication(req.body, user);
    logAudit({
      userId: user.id,
      userName: user.full_name,
      userRole: user.role,
      action: 'submit_leave_application',
      resourceType: 'leave_application',
      resourceId: created.id,
      details: { application_number: created.application_number, staff_name: created.staff_name }
    });
    res.status(201).json(created);
  } catch (error: any) {
    console.error('Error submitting leave:', error);
    res.status(400).json({ error: error.message || 'Failed to submit leave application' });
  }
});

hrRouter.patch(
  '/hr/leaves/:id/process',
  authenticate,
  requireRole('governor', 'deputy_governor', 'cecm', 'chief_officer', 'hr_director', 'hr_officer', 'sys_admin'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const user = req.user!;
      const db = getDb();
      const leaveRow = db.prepare('SELECT docket_id FROM leave_applications WHERE id = ?').get(req.params.id) as any;
      if (leaveRow && !enforceDocketScope(req, res, leaveRow.docket_id, 'HR_LEAVE', req.params.id)) return;
      const { action, remarks } = req.body;
      const updated = HrService.processLeaveApplication(req.params.id, action, remarks || '', user);
      logAudit({
        userId: user.id,
        userName: user.full_name,
        userRole: user.role,
        action: 'process_leave_application',
        resourceType: 'leave_application',
        resourceId: updated.id,
        details: { action, remarks }
      });
      res.json(updated);
    } catch (error: any) {
      console.error('Error processing leave application:', error);
      res.status(400).json({ error: error.message || 'Failed to process leave application' });
    }
  }
);

hrRouter.get('/hr/attendance', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { date, docket_id } = req.query;
    const scope = resolveScopedDocketId(req, res, docket_id as string, 'HR_ATTENDANCE');
    if (!scope.ok) return;
    const records = HrService.getAttendanceLogs({
      date: date as string,
      docket_id: scope.docketId,
    });
    res.json(records);
  } catch (error: any) {
    console.error('Error fetching attendance:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch attendance logs' });
  }
});

hrRouter.post(
  '/hr/attendance',
  authenticate,
  requireRole('governor', 'deputy_governor', 'cecm', 'chief_officer', 'hr_director', 'hr_officer', 'docket_admin', 'sys_admin'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const user = req.user!;
      if (req.body?.docket_id && !enforceDocketScope(req, res, req.body.docket_id, 'HR_ATTENDANCE')) return;
      const logged = HrService.logAttendanceRecord(req.body, user);
      res.status(201).json(logged);
    } catch (error: any) {
      console.error('Error logging attendance:', error);
      res.status(400).json({ error: error.message || 'Failed to log attendance' });
    }
  }
);

// =========================================================================
// PERFORMANCE APPRAISALS
// =========================================================================

hrRouter.get('/hr/appraisals', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { staff_id, docket_id, cycle_year } = req.query;
    const scope = resolveScopedDocketId(req, res, docket_id as string, 'HR_APPRAISALS');
    if (!scope.ok) return;
    const appraisals = HrService.getAppraisals({
      staff_id: staff_id as string,
      docket_id: scope.docketId,
      cycle_year: cycle_year as string,
    });
    res.json(appraisals);
  } catch (error: any) {
    console.error('Error fetching appraisals:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch appraisals' });
  }
});

hrRouter.post('/hr/appraisals', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = req.user!;
    const created = HrService.submitAppraisal(req.body, user);
    logAudit({
      userId: user.id,
      userName: user.full_name,
      userRole: user.role,
      action: 'submit_performance_appraisal',
      resourceType: 'performance_appraisal',
      resourceId: created.id,
      details: { appraisal_number: created.appraisal_number, staff_name: created.staff_name }
    });
    res.status(201).json(created);
  } catch (error: any) {
    console.error('Error submitting appraisal:', error);
    res.status(400).json({ error: error.message || 'Failed to submit appraisal' });
  }
});

hrRouter.patch(
  '/hr/appraisals/:id/supervisor-review',
  authenticate,
  requireRole('governor', 'deputy_governor', 'cecm', 'chief_officer', 'hr_director', 'hr_officer', 'sys_admin'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const user = req.user!;
      const appRow = getDb().prepare('SELECT docket_id FROM performance_appraisals WHERE id = ?').get(req.params.id) as any;
      if (!appRow) return res.status(404).json({ error: 'Appraisal record not found' });
      if (!enforceDocketScope(req, res, appRow.docket_id, 'HR_APPRAISAL', req.params.id)) return;
      const { supervisor_score, supervisor_comments, identified_training_needs } = req.body;
      const updated = HrService.reviewAppraisalBySupervisor(
        req.params.id,
        parseFloat(supervisor_score),
        supervisor_comments || '',
        identified_training_needs || '',
        user
      );
      logAudit({
        userId: user.id,
        userName: user.full_name,
        userRole: user.role,
        action: 'review_appraisal_supervisor',
        resourceType: 'performance_appraisal',
        resourceId: updated.id,
        details: { score: supervisor_score }
      });
      res.json(updated);
    } catch (error: any) {
      console.error('Error reviewing appraisal:', error);
      res.status(400).json({ error: error.message || 'Failed to review appraisal' });
    }
  }
);

hrRouter.patch(
  '/hr/appraisals/:id/finalize',
  authenticate,
  requireRole('governor', 'deputy_governor', 'cecm', 'hr_director', 'sys_admin'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const user = req.user!;
      const appRow = getDb().prepare('SELECT docket_id FROM performance_appraisals WHERE id = ?').get(req.params.id) as any;
      if (!appRow) return res.status(404).json({ error: 'Appraisal record not found' });
      if (!enforceDocketScope(req, res, appRow.docket_id, 'HR_APPRAISAL', req.params.id)) return;
      const { reviewer_cecm_comments } = req.body;
      const finalized = HrService.finalizeAppraisalByHr(req.params.id, reviewer_cecm_comments || '', user);
      logAudit({
        userId: user.id,
        userName: user.full_name,
        userRole: user.role,
        action: 'finalize_appraisal_hr',
        resourceType: 'performance_appraisal',
        resourceId: finalized.id,
        details: { grade: finalized.performance_rating_grade }
      });
      res.json(finalized);
    } catch (error: any) {
      console.error('Error finalizing appraisal:', error);
      res.status(400).json({ error: error.message || 'Failed to finalize appraisal' });
    }
  }
);

// =========================================================================
// TRAINING & PROFESSIONAL DEVELOPMENT
// =========================================================================

hrRouter.get('/hr/training', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const scope = resolveScopedDocketId(req, res, req.query.docket_id as string, 'HR_TRAINING');
    if (!scope.ok) return;
    const trainings = HrService.getTrainingProgrammes(scope.docketId);
    res.json(trainings);
  } catch (error: any) {
    console.error('Error fetching trainings:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch training programmes' });
  }
});

hrRouter.post(
  '/hr/training',
  authenticate,
  requireRole('governor', 'deputy_governor', 'cecm', 'chief_officer', 'hr_director', 'hr_officer', 'sys_admin'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const user = req.user!;
      if (req.body?.target_docket_id && !enforceDocketScope(req, res, req.body.target_docket_id, 'HR_TRAINING')) return;
      const created = HrService.createTrainingProgramme(req.body, user);
      logAudit({
        userId: user.id,
        userName: user.full_name,
        userRole: user.role,
        action: 'create_training_programme',
        resourceType: 'training_programme',
        resourceId: created.id,
        details: { title: created.title, training_code: created.training_code }
      });
      res.status(201).json(created);
    } catch (error: any) {
      console.error('Error creating training programme:', error);
      res.status(400).json({ error: error.message || 'Failed to create training programme' });
    }
  }
);

// =========================================================================
// RESTRICTED PAYROLL & RECONCILIATION (County Treasury / HR / Executive only)
// =========================================================================

hrRouter.get(
  '/hr/payroll',
  authenticate,
  requireRole('governor', 'deputy_governor', 'hr_director', 'finance_officer', 'auditor', 'sys_admin'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const payrolls = HrService.getPayrollPeriods();
      res.json(payrolls);
    } catch (error: any) {
      console.error('Error fetching payroll:', error);
      res.status(500).json({ error: error.message || 'Failed to fetch payroll periods' });
    }
  }
);

hrRouter.patch(
  '/hr/payroll/:id/authorize',
  authenticate,
  requireRole('governor', 'deputy_governor', 'hr_director', 'finance_officer', 'sys_admin'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const user = req.user!;
      const authorized = HrService.authorizePayrollPeriod(req.params.id, user);
      logAudit({
        userId: user.id,
        userName: user.full_name,
        userRole: user.role,
        action: 'authorize_payroll_period',
        resourceType: 'payroll_period',
        resourceId: authorized.id,
        details: { period_label: authorized.period_label }
      });
      res.json(authorized);
    } catch (error: any) {
      console.error('Error authorizing payroll:', error);
      res.status(400).json({ error: error.message || 'Failed to authorize payroll' });
    }
  }
);

// =========================================================================
// STAFF DOCUMENTS
// =========================================================================

hrRouter.get('/hr/staff/:id/documents', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const staff = HrService.getStaffById(req.params.id);
    if (!staff) return res.status(404).json({ error: 'Staff record not found' });
    if (!enforceDocketScope(req, res, staff.docket_id, 'HR_STAFF_DOCUMENTS', req.params.id)) return;
    const docs = HrService.getDocumentsByStaff(req.params.id);
    res.json(docs);
  } catch (error: any) {
    console.error('Error fetching staff documents:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch staff documents' });
  }
});

hrRouter.post(
  '/hr/staff/:id/documents',
  authenticate,
  requireRole('governor', 'deputy_governor', 'cecm', 'chief_officer', 'hr_director', 'hr_officer', 'sys_admin'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const user = req.user!;
      const staff = HrService.getStaffById(req.params.id);
      if (!staff) return res.status(404).json({ error: 'Staff record not found' });
      if (!enforceDocketScope(req, res, staff.docket_id, 'HR_STAFF_DOCUMENTS', req.params.id)) return;
      const doc = HrService.addStaffDocument({ ...req.body, staff_id: req.params.id }, user);
      logAudit({
        userId: user.id,
        userName: user.full_name,
        userRole: user.role,
        action: 'add_staff_document',
        resourceType: 'staff_document',
        resourceId: doc.id,
        details: { title: doc.document_title }
      });
      res.status(201).json(doc);
    } catch (error: any) {
      console.error('Error adding staff document:', error);
      res.status(400).json({ error: error.message || 'Failed to add staff document' });
    }
  }
);

// =========================================================================
// EMPLOYEE SELF-SERVICE & GENERAL HR REQUESTS
// =========================================================================

// Employee Self-Service Profile (Personal details & leave balances)
hrRouter.get('/hr/self-service/profile', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const profile = HrService.getSelfServiceProfile(req.user!);
    res.json(profile);
  } catch (error: any) {
    console.error('Error fetching employee self-service profile:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch self-service profile' });
  }
});

// Employee Self-Service: My Leave Applications
hrRouter.get('/hr/self-service/leave-requests', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const profile = HrService.getSelfServiceProfile(req.user!);
    res.json(profile.leaves || []);
  } catch (error: any) {
    console.error('Error fetching personal leaves:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch personal leave applications' });
  }
});

// Employee Self-Service: Submit Leave Request
hrRouter.post('/hr/self-service/leave-requests', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = req.user!;
    const profile = HrService.getSelfServiceProfile(user);
    const staffId = profile.staff?.id || user.id;

    const created = HrService.submitLeaveApplication({
      staff_id: staffId,
      leave_type: req.body.leave_type,
      start_date: req.body.start_date,
      end_date: req.body.end_date,
      reason: req.body.reason,
      handover_to_staff_id: req.body.handover_to_staff_id,
      handover_to_staff_name: req.body.handover_to_staff_name,
    }, user);

    logAudit({
      userId: user.id,
      userName: user.full_name,
      userRole: user.role,
      action: 'self_service_leave_submitted',
      resourceType: 'leave_application',
      resourceId: created.id,
      details: { application_number: created.application_number, leave_type: created.leave_type }
    });

    res.status(201).json(created);
  } catch (error: any) {
    console.error('Error submitting self-service leave:', error);
    res.status(400).json({ error: error.message || 'Failed to submit leave application' });
  }
});

// Employee Self-Service: My General HR Requests
hrRouter.get('/hr/self-service/general-requests', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const profile = HrService.getSelfServiceProfile(req.user!);
    res.json(profile.generalRequests || []);
  } catch (error: any) {
    console.error('Error fetching personal HR requests:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch personal HR requests' });
  }
});

// Employee Self-Service: Submit General HR Request
hrRouter.post('/hr/self-service/general-requests', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = req.user!;
    const created = HrService.submitGeneralHrRequest(req.body, user);

    logAudit({
      userId: user.id,
      userName: user.full_name,
      userRole: user.role,
      action: 'self_service_hr_request_submitted',
      resourceType: 'hr_request',
      resourceId: created.id,
      details: { request_number: created.request_number, request_type: created.request_type, subject: created.subject }
    });

    res.status(201).json(created);
  } catch (error: any) {
    console.error('Error submitting self-service HR request:', error);
    res.status(400).json({ error: error.message || 'Failed to submit HR service request' });
  }
});

// HR Administrative Roster for General HR Requests
hrRouter.get('/hr/general-requests', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { docket_id, status, request_type } = req.query;
    const scope = resolveScopedDocketId(req, res, docket_id as string, 'HR_GENERAL_REQUESTS');
    if (!scope.ok) return;
    const requests = HrService.getGeneralHrRequests({
      docket_id: scope.docketId,
      status: status as string,
      request_type: request_type as string,
    });
    res.json(requests);
  } catch (error: any) {
    console.error('Error fetching general HR requests:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch HR requests' });
  }
});

// Process / Approve / Reject General HR Request
hrRouter.patch(
  '/hr/general-requests/:id/process',
  authenticate,
  requireRole('governor', 'deputy_governor', 'cecm', 'chief_officer', 'hr_director', 'hr_officer', 'sys_admin'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const user = req.user!;
      const db = getDb();
      const row = db.prepare('SELECT docket_id FROM hr_general_requests WHERE id = ?').get(req.params.id) as any;
      if (row && !enforceDocketScope(req, res, row.docket_id, 'HR_GENERAL_REQUEST', req.params.id)) return;
      const { action, remarks } = req.body;
      const updated = HrService.processGeneralHrRequest(req.params.id, action, remarks, user);

      logAudit({
        userId: user.id,
        userName: user.full_name,
        userRole: user.role,
        action: 'process_general_hr_request',
        resourceType: 'hr_request',
        resourceId: updated.id,
        details: { action, remarks }
      });

      res.json(updated);
    } catch (error: any) {
      console.error('Error processing HR request:', error);
      res.status(400).json({ error: error.message || 'Failed to process HR request' });
    }
  }
);

// =========================================================================
// SERVICE HISTORY & MOBILITY ENDPOINTS
// =========================================================================

hrRouter.get('/hr/staff/:id/service-history', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = req.user!;
    const staff = HrService.getStaffById(req.params.id);
    if (!staff) return res.status(404).json({ error: 'Staff record not found' });
    if (!enforceDocketScope(req, res, staff.docket_id, 'HR_SERVICE_HISTORY', req.params.id)) return;
    const canViewConfidential = ['governor', 'deputy_governor', 'hr_director', 'hr_officer', 'sys_admin'].includes(user.role);
    const history = HrService.getStaffServiceHistory(req.params.id, canViewConfidential);
    res.json(history);
  } catch (error: any) {
    console.error('Error fetching staff service history:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch service history' });
  }
});

hrRouter.post(
  '/hr/staff/:id/service-history',
  authenticate,
  requireRole('governor', 'deputy_governor', 'hr_director', 'hr_officer', 'sys_admin'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const user = req.user!;
      const record = HrService.recordStaffServiceEvent({ ...req.body, staff_id: req.params.id }, user);
      logAudit({
        userId: user.id,
        userName: user.full_name,
        userRole: user.role,
        action: 'RECORD_STAFF_SERVICE_EVENT',
        resourceType: 'STAFF_SERVICE_HISTORY',
        resourceId: record.id,
        details: { staff_id: req.params.id, event_type: req.body.event_type, title: req.body.title },
      });
      res.status(201).json(record);
    } catch (error: any) {
      console.error('Error recording staff service event:', error);
      res.status(400).json({ error: error.message || 'Failed to record service history event' });
    }
  }
);

// =========================================================================
// AUTHORITATIVE EMPLOYEE PAYMENT STATUS & RECONCILIATION
// =========================================================================

hrRouter.get(
  '/hr/payments',
  authenticate,
  requireRole('governor', 'deputy_governor', 'cecm', 'chief_officer', 'hr_director', 'hr_officer', 'finance_officer', 'auditor', 'sys_admin'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { payroll_period, payment_status, docket_id, verification_status, search } = req.query as any;

      const scope = resolveScopedDocketId(req, res, docket_id, 'HR_PAYMENTS');
      if (!scope.ok) return;

      const records = HrService.getEmployeePaymentRecords({
        payroll_period,
        payment_status,
        docket_id: scope.docketId,
        verification_status,
        search,
      });

      res.json(records);
    } catch (error: any) {
      console.error('Error fetching employee payment records:', error);
      res.status(500).json({ error: error.message || 'Failed to fetch employee payment records' });
    }
  }
);

hrRouter.post(
  '/hr/payments',
  authenticate,
  requireRole('hr_director', 'hr_officer', 'finance_officer', 'sys_admin'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const user = req.user!;
      const { staff_number, employee_name, docket_id, payroll_period, payment_status, payroll_reference, net_amount } = req.body;

      if (!staff_number || !employee_name || !docket_id || !payroll_period || !payroll_reference) {
        return res.status(400).json({ error: 'Staff number, employee name, docket, payroll period, and payroll reference are mandatory.' });
      }

      const record = HrService.recordEmployeePayment(req.body, user);
      logAudit({
        userId: user.id,
        userName: user.full_name,
        userRole: user.role,
        action: 'RECORD_EMPLOYEE_PAYMENT',
        resourceType: 'EMPLOYEE_PAYMENT',
        resourceId: record.id,
        details: { staff_number, employee_name, payroll_period, payment_status, payroll_reference, net_amount },
      });

      res.status(201).json(record);
    } catch (error: any) {
      console.error('Error recording employee payment:', error);
      res.status(400).json({ error: error.message || 'Failed to record employee payment' });
    }
  }
);

hrRouter.post(
  '/hr/payments/:id/verify',
  authenticate,
  requireRole('hr_director', 'hr_officer', 'finance_officer', 'sys_admin'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const user = req.user!;
      const { notes } = req.body;
      const record = HrService.verifyEmployeePayment(req.params.id, user, notes);
      logAudit({
        userId: user.id,
        userName: user.full_name,
        userRole: user.role,
        action: 'VERIFY_EMPLOYEE_PAYMENT',
        resourceType: 'EMPLOYEE_PAYMENT',
        resourceId: req.params.id,
        details: { verifiedBy: user.full_name, notes },
      });

      res.json(record);
    } catch (error: any) {
      console.error('Error verifying payment record:', error);
      res.status(400).json({ error: error.message || 'Failed to verify payment record' });
    }
  }
);

// =========================================================================
// DUPLICATE EMPLOYEE DETECTION & PAYROLL RECONCILIATION
// =========================================================================

hrRouter.get(
  '/hr/duplicate-detection',
  authenticate,
  requireRole('governor', 'deputy_governor', 'hr_director', 'hr_officer', 'finance_officer', 'auditor', 'sys_admin'),
  async (_req: AuthenticatedRequest, res: Response) => {
    try {
      const report = HrService.detectDuplicateEmployees();
      res.json(report);
    } catch (error: any) {
      console.error('Error running duplicate employee detection:', error);
      res.status(500).json({ error: error.message || 'Failed to run duplicate employee detection' });
    }
  }
);

hrRouter.get(
  '/hr/payroll-reconciliation',
  authenticate,
  requireRole('governor', 'deputy_governor', 'hr_director', 'hr_officer', 'finance_officer', 'auditor', 'sys_admin'),
  async (_req: AuthenticatedRequest, res: Response) => {
    try {
      const summary = HrService.getPayrollReconciliationSummary();
      res.json(summary);
    } catch (error: any) {
      console.error('Error fetching payroll reconciliation summary:', error);
      res.status(500).json({ error: error.message || 'Failed to fetch payroll reconciliation summary' });
    }
  }
);


