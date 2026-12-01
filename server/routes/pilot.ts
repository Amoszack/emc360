import { Router, Response } from 'express';
import { authenticate, AuthenticatedRequest, requireRole, logAudit } from '../auth';
import { PilotService } from '../services/PilotService';

export const pilotRouter = Router();

// 1. Get Pilot Overview Settings & Checklist
pilotRouter.get('/pilot/settings', authenticate, requireRole('sys_admin', 'governor', 'deputy_governor', 'auditor'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const settings = PilotService.getPilotSettings();
    res.json(settings);
  } catch (err: any) {
    console.error('Error fetching pilot settings:', err);
    res.status(500).json({ error: 'Failed to retrieve pilot configuration.' });
  }
});

// 2. Update Pilot Configuration (Super Admin & Executive only)
pilotRouter.put(
  '/pilot/settings',
  authenticate,
  requireRole('sys_admin', 'governor', 'deputy_governor'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const updated = PilotService.updatePilotSettings(req.body);
      logAudit({
        userId: req.user!.id,
        userName: req.user!.full_name,
        userRole: req.user!.role,
        action: 'PILOT_CONFIG_UPDATE',
        resourceType: 'pilot_settings',
        resourceId: updated.id,
        ipAddress: req.ip,
        details: { message: 'Updated pilot status and parameters' }
      });
      res.json(updated);
    } catch (err: any) {
      console.error('Error updating pilot settings:', err);
      res.status(500).json({ error: 'Failed to update pilot configuration.' });
    }
  }
);

// 3. Update Checklist Item Status
pilotRouter.patch(
  '/pilot/checklist/:itemId',
  authenticate,
  requireRole('sys_admin', 'governor', 'deputy_governor', 'auditor'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { status, notes } = req.body;
      const updated = PilotService.updateChecklistItem(req.params.itemId, status, notes);
      logAudit({
        userId: req.user!.id,
        userName: req.user!.full_name,
        userRole: req.user!.role,
        action: 'PILOT_CHECKLIST_VERIFY',
        resourceType: 'checklist_item',
        resourceId: req.params.itemId,
        ipAddress: req.ip,
        details: { status }
      });
      res.json(updated);
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to update checklist item.' });
    }
  }
);

// 4. List UAT Test Cases
pilotRouter.get('/pilot/uat/cases', authenticate, requireRole('sys_admin', 'governor', 'deputy_governor', 'auditor'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const category = req.query.category as string | undefined;
    const status = req.query.status as string | undefined;
    const cases = PilotService.listTestCases(category, status);
    res.json(cases);
  } catch (err: any) {
    console.error('Error listing UAT test cases:', err);
    res.status(500).json({ error: 'Failed to retrieve UAT test cases.' });
  }
});

// 5. Create New UAT Test Case
pilotRouter.post(
  '/pilot/uat/cases',
  authenticate,
  requireRole('sys_admin', 'governor', 'auditor', 'project_manager'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const created = PilotService.createTestCase(req.body);
      logAudit({
        userId: req.user!.id,
        userName: req.user!.full_name,
        userRole: req.user!.role,
        action: 'UAT_CASE_CREATE',
        resourceType: 'uat_test_case',
        resourceId: created.id,
        ipAddress: req.ip,
        details: { code: created.test_case_code }
      });
      res.json(created);
    } catch (err: any) {
      console.error('Error creating UAT test case:', err);
      res.status(500).json({ error: 'Failed to create UAT test case.' });
    }
  }
);

// 6. Record UAT Execution Result (Tester record)
pilotRouter.post(
  '/pilot/uat/cases/:id/execute',
  authenticate,
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { status, actual_result, comments, evidence_ref } = req.body;
      const updated = PilotService.recordTestResult(req.params.id, {
        status,
        actual_result,
        tester_name: req.user!.full_name,
        comments,
        evidence_ref
      });
      logAudit({
        userId: req.user!.id,
        userName: req.user!.full_name,
        userRole: req.user!.role,
        action: 'UAT_EXECUTION_RECORD',
        resourceType: 'uat_test_case',
        resourceId: req.params.id,
        ipAddress: req.ip,
        details: { code: updated.test_case_code, status }
      });
      res.json(updated);
    } catch (err: any) {
      console.error('Error executing test case:', err);
      res.status(500).json({ error: 'Failed to record test case result.' });
    }
  }
);

// 7. List Defect Registry
pilotRouter.get('/pilot/defects', authenticate, requireRole('sys_admin', 'governor', 'deputy_governor', 'auditor'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const status = req.query.status as string | undefined;
    const severity = req.query.severity as string | undefined;
    const defects = PilotService.listDefects(status, severity);
    res.json(defects);
  } catch (err: any) {
    console.error('Error listing defects:', err);
    res.status(500).json({ error: 'Failed to retrieve defects.' });
  }
});

// 8. Log New Defect
pilotRouter.post('/pilot/defects', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const defect = PilotService.createDefect({
      ...req.body,
      reporter_name: req.user!.full_name,
      reporter_role: req.user!.designation
    });
    logAudit({
      userId: req.user!.id,
      userName: req.user!.full_name,
      userRole: req.user!.role,
      action: 'DEFECT_REPORTED',
      resourceType: 'defect',
      resourceId: defect.id,
      ipAddress: req.ip,
      details: { issueNumber: defect.issue_number, title: defect.title }
    });
    res.json(defect);
  } catch (err: any) {
    console.error('Error logging defect:', err);
    res.status(500).json({ error: 'Failed to log defect.' });
  }
});

// 9. Update Defect Status / Resolution
pilotRouter.patch(
  '/pilot/defects/:id',
  authenticate,
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const updated = PilotService.updateDefect(req.params.id, req.body);
      logAudit({
        userId: req.user!.id,
        userName: req.user!.full_name,
        userRole: req.user!.role,
        action: 'DEFECT_STATUS_UPDATE',
        resourceType: 'defect',
        resourceId: req.params.id,
        ipAddress: req.ip,
        details: { status: updated.status }
      });
      res.json(updated);
    } catch (err: any) {
      console.error('Error updating defect:', err);
      res.status(500).json({ error: 'Failed to update defect.' });
    }
  }
);

// 10. Training Tracks
pilotRouter.get('/pilot/training/tracks', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const tracks = PilotService.listTrainingTracks();
    res.json(tracks);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to retrieve training tracks.' });
  }
});

// 11. Training Cohorts
pilotRouter.get('/pilot/training/cohorts', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const cohorts = PilotService.listTrainingCohorts();
    res.json(cohorts);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to retrieve training cohorts.' });
  }
});

// 12. Schedule New Cohort
pilotRouter.post(
  '/pilot/training/cohorts',
  authenticate,
  requireRole('sys_admin', 'governor', 'hr_director'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const created = PilotService.createTrainingCohort(req.body);
      logAudit({
        userId: req.user!.id,
        userName: req.user!.full_name,
        userRole: req.user!.role,
        action: 'TRAINING_COHORT_SCHEDULE',
        resourceType: 'training_cohort',
        resourceId: created.id,
        ipAddress: req.ip,
        details: { cohortName: created.cohort_name }
      });
      res.json(created);
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to schedule training cohort.' });
    }
  }
);

// 13. Update Cohort Participant Attendance / Certification
pilotRouter.patch(
  '/pilot/training/cohorts/:cohortId/participants/:userId',
  authenticate,
  requireRole('sys_admin', 'governor', 'hr_director'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const updated = PilotService.updateCohortParticipant(req.params.cohortId, req.params.userId, req.body);
      res.json(updated);
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to update participant status.' });
    }
  }
);

// 14. Pilot User Feedback Submissions
pilotRouter.get('/pilot/feedback', authenticate, requireRole('sys_admin', 'governor', 'deputy_governor', 'auditor'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const feedback = PilotService.listFeedback();
    res.json(feedback);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to retrieve feedback submissions.' });
  }
});

// 15. Submit Pilot Feedback (Any authenticated user)
pilotRouter.post('/pilot/feedback', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const fb = PilotService.submitFeedback({
      ...req.body,
      user_id: req.user!.id,
      user_name: req.user!.full_name,
      role_title: req.user!.designation,
      department: req.user!.department_id || 'County Administration'
    });
    logAudit({
      userId: req.user!.id,
      userName: req.user!.full_name,
      userRole: req.user!.role,
      action: 'PILOT_FEEDBACK_SUBMIT',
      resourceType: 'user_feedback',
      resourceId: fb.id,
      ipAddress: req.ip,
      details: { feedbackNumber: fb.feedback_number }
    });
    res.json(fb);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to submit pilot feedback.' });
  }
});

// 16. Admin Review of Feedback
pilotRouter.post(
  '/pilot/feedback/:id/review',
  authenticate,
  requireRole('sys_admin', 'governor', 'deputy_governor'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const reviewed = PilotService.reviewFeedback(req.params.id, req.body.admin_response);
      res.json(reviewed);
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to review feedback.' });
    }
  }
);

// 17. Final Pilot Assessment & Readiness Report
pilotRouter.get('/pilot/assessment-report', authenticate, requireRole('sys_admin', 'governor', 'deputy_governor', 'auditor'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const report = PilotService.generatePilotAssessmentReport();
    res.json(report);
  } catch (err: any) {
    console.error('Error generating assessment report:', err);
    res.status(500).json({ error: 'Failed to generate pilot assessment report.' });
  }
});
