import { Router, Response } from 'express';
import { authenticate, AuthenticatedRequest, logAudit, enforceDocketScope, resolveScopedDocketId } from '../auth';
import { AiIntelligenceService } from '../services/AiIntelligenceService';
import { getDb } from '../db';

export const aiRouter = Router();

// 1. AI Provider Status & Capabilities
aiRouter.get('/ai/status', (req, res) => {
  try {
    const status = AiIntelligenceService.getAiStatus();
    res.json(status);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to retrieve AI configuration status.' });
  }
});

// 2. Executive Insights
aiRouter.get('/ai/insights', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { docketId, status } = req.query;
    const scope = resolveScopedDocketId(req, res, docketId as string, 'AI_INSIGHTS');
    if (!scope.ok) return;
    const insights = AiIntelligenceService.listExecutiveInsights({
      docketId: scope.docketId,
      status: status as string,
    });
    res.json(insights);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to retrieve executive insights.' });
  }
});

aiRouter.post('/ai/insights/refresh', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const refreshed = AiIntelligenceService.refreshExecutiveIntelligence(req.user!);
    logAudit({
      userId: req.user!.id,
      userName: req.user!.full_name,
      userRole: req.user!.role,
      action: 'REFRESH_AI_INTELLIGENCE',
      resourceType: 'AI_INTELLIGENCE',
      resourceId: 'live-scan',
      details: { insightsGenerated: refreshed.insightsCount, risksGenerated: refreshed.risksCount },
    });
    res.json(refreshed);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to refresh county AI intelligence.' });
  }
});

aiRouter.patch('/ai/insights/:id/acknowledge', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const row = getDb().prepare('SELECT docket_id FROM ai_executive_insights WHERE id = ?').get(req.params.id) as any;
    if (!row) return res.status(404).json({ error: 'Insight not found.' });
    if (!enforceDocketScope(req, res, row.docket_id, 'AI_INSIGHT', req.params.id)) return;

    const success = AiIntelligenceService.acknowledgeInsight(req.params.id, req.user!);
    if (!success) return res.status(404).json({ error: 'Insight not found.' });

    logAudit({
      userId: req.user!.id,
      userName: req.user!.full_name,
      userRole: req.user!.role,
      action: 'ACKNOWLEDGE_AI_INSIGHT',
      resourceType: 'AI_INSIGHT',
      resourceId: req.params.id,
    });

    res.json({ success: true, message: 'Insight marked as acknowledged.' });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to acknowledge insight.' });
  }
});

// 3. Project Risk & Delay Alerts
aiRouter.get('/ai/risk-alerts', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { docketId, severity, reviewStatus } = req.query;
    const scope = resolveScopedDocketId(req, res, docketId as string, 'AI_RISK_ALERTS');
    if (!scope.ok) return;
    const alerts = AiIntelligenceService.listProjectRiskAlerts({
      docketId: scope.docketId,
      severity: severity as string,
      reviewStatus: reviewStatus as string,
    });
    res.json(alerts);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to list project risk alerts.' });
  }
});

aiRouter.patch('/ai/risk-alerts/:id/review', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { review_status, review_notes } = req.body;
    if (!review_status) {
      return res.status(400).json({ error: 'review_status is required.' });
    }

    const row = getDb().prepare('SELECT docket_id FROM project_risk_alerts WHERE id = ?').get(req.params.id) as any;
    if (!row) return res.status(404).json({ error: 'Risk alert record not found.' });
    if (!enforceDocketScope(req, res, row.docket_id, 'PROJECT_RISK_ALERT', req.params.id)) return;

    const success = AiIntelligenceService.updateRiskAlertReview(
      req.params.id,
      { review_status, review_notes },
      req.user!
    );
    if (!success) return res.status(404).json({ error: 'Risk alert record not found.' });

    logAudit({
      userId: req.user!.id,
      userName: req.user!.full_name,
      userRole: req.user!.role,
      action: 'REVIEW_PROJECT_RISK_ALERT',
      resourceType: 'PROJECT_RISK_ALERT',
      resourceId: req.params.id,
      details: { review_status, review_notes },
    });

    res.json({ success: true, message: 'Risk alert review updated.' });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to update risk alert.' });
  }
});

// 4. Action Items Tracking
aiRouter.get('/ai/actions', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { docketId, status, priority } = req.query;
    const scope = resolveScopedDocketId(req, res, docketId as string, 'AI_ACTIONS');
    if (!scope.ok) return;
    const actions = AiIntelligenceService.listActionItems({
      docketId: scope.docketId,
      status: status as string,
      priority: priority as string,
    });
    res.json(actions);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to list executive action items.' });
  }
});

aiRouter.post('/ai/actions', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const {
      title,
      description,
      source_insight_id,
      supporting_evidence,
      responsible_officer_name,
      responsible_docket_id,
      priority,
      due_date,
      related_project_id,
      related_project_title,
    } = req.body;

    if (!title || !description || !responsible_officer_name || !responsible_docket_id || !due_date) {
      return res.status(400).json({
        error: 'Missing required action item fields: title, description, responsible_officer_name, responsible_docket_id, and due_date are required.',
      });
    }
    if (!enforceDocketScope(req, res, responsible_docket_id, 'AI_ACTION_ITEM')) return;

    const created = AiIntelligenceService.createActionFromRecommendation(
      {
        title,
        description,
        source_insight_id,
        supporting_evidence: supporting_evidence || 'Executive analysis recommendation',
        responsible_officer_name,
        responsible_docket_id,
        priority: priority || 'medium',
        due_date,
        related_project_id,
        related_project_title,
      },
      req.user!
    );

    logAudit({
      userId: req.user!.id,
      userName: req.user!.full_name,
      userRole: req.user!.role,
      action: 'CREATE_AI_ACTION_ITEM',
      resourceType: 'AI_ACTION_ITEM',
      resourceId: created.id,
      details: { code: created.action_code, title },
    });

    res.status(201).json(created);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to propose action item.' });
  }
});

aiRouter.patch('/ai/actions/:id/status', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { status, completion_notes } = req.body;
    if (!status) return res.status(400).json({ error: 'status is required.' });

    const row = getDb().prepare('SELECT responsible_docket_id FROM ai_action_items WHERE id = ?').get(req.params.id) as any;
    if (!row) return res.status(404).json({ error: 'Action item record not found.' });
    if (!enforceDocketScope(req, res, row.responsible_docket_id, 'AI_ACTION_ITEM', req.params.id)) return;

    const success = AiIntelligenceService.updateActionStatus(
      req.params.id,
      { status, completion_notes },
      req.user!
    );
    if (!success) return res.status(404).json({ error: 'Action item record not found.' });

    logAudit({
      userId: req.user!.id,
      userName: req.user!.full_name,
      userRole: req.user!.role,
      action: 'UPDATE_AI_ACTION_STATUS',
      resourceType: 'AI_ACTION_ITEM',
      resourceId: req.params.id,
      details: { status, completion_notes },
    });

    res.json({ success: true, message: `Action item status updated to ${status}.` });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to update action status.' });
  }
});

// 5. Executive Reports Generator
aiRouter.get('/ai/reports', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { reportType, docketId } = req.query;
    const scope = resolveScopedDocketId(req, res, docketId as string, 'AI_REPORTS');
    if (!scope.ok) return;
    const reports = AiIntelligenceService.listExecutiveReports({
      reportType: reportType as string,
      docketId: scope.docketId,
    });
    res.json(reports);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to list executive reports.' });
  }
});

aiRouter.post('/ai/reports/generate', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { title, report_type, reporting_period, docket_id, project_id } = req.body;
    if (!report_type || !reporting_period) {
      return res.status(400).json({ error: 'report_type and reporting_period are required.' });
    }
    const scope = resolveScopedDocketId(req, res, docket_id, 'AI_REPORT_GENERATE');
    if (!scope.ok) return;

    const report = await AiIntelligenceService.generateExecutiveReport(
      {
        title,
        report_type,
        reporting_period,
        docket_id: scope.docketId || docket_id,
        project_id,
      },
      req.user!
    );

    logAudit({
      userId: req.user!.id,
      userName: req.user!.full_name,
      userRole: req.user!.role,
      action: 'GENERATE_EXECUTIVE_REPORT',
      resourceType: 'EXECUTIVE_REPORT',
      resourceId: report.id,
      details: { reportNumber: report.report_number, type: report_type },
    });

    res.status(201).json(report);
  } catch (err: any) {
    console.error('Error generating executive report:', err);
    res.status(500).json({ error: 'Failed to generate executive report.' });
  }
});

aiRouter.patch('/ai/reports/:id/approve', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const row = getDb().prepare('SELECT docket_id FROM executive_reports WHERE id = ?').get(req.params.id) as any;
    if (!row) return res.status(404).json({ error: 'Report not found.' });
    if (!enforceDocketScope(req, res, row.docket_id, 'EXECUTIVE_REPORT', req.params.id)) return;

    const success = AiIntelligenceService.approveReport(req.params.id, req.user!);
    if (!success) return res.status(404).json({ error: 'Report not found.' });

    logAudit({
      userId: req.user!.id,
      userName: req.user!.full_name,
      userRole: req.user!.role,
      action: 'APPROVE_EXECUTIVE_REPORT',
      resourceType: 'EXECUTIVE_REPORT',
      resourceId: req.params.id,
    });

    res.json({ success: true, message: 'Executive report formally approved by leadership.' });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to approve report.' });
  }
});

// 6. Ask EMC 360 Natural Language Assistant
aiRouter.post('/ai/ask', authenticate, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { query } = req.body;
    if (!query || typeof query !== 'string') {
      return res.status(400).json({ error: 'Query string is required.' });
    }

    const answerPayload = await AiIntelligenceService.askEmc360(query, req.user!);
    res.json(answerPayload);
  } catch (err: any) {
    console.error('Error querying Ask EMC 360:', err);
    res.status(500).json({ error: 'Failed to process inquiry with Ask EMC 360.' });
  }
});

// 7. Knowledge Base Documents
aiRouter.get('/ai/knowledge', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const docs = AiIntelligenceService.listKnowledgeDocuments(req.user!);
    res.json(docs);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to list knowledge documents.' });
  }
});
