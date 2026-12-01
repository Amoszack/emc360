import { Router, Response } from 'express';
import { authenticate, AuthenticatedRequest, requireRole } from '../auth';
import { DigitalWorkflowService } from '../services/DigitalWorkflowService';

export const workflowsRouter = Router();

workflowsRouter.get('/workflows/summary', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    res.json(DigitalWorkflowService.getSummary(req.user!));
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to load workflow summary' });
  }
});

workflowsRouter.get('/workflows/documents', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { docketId, stage, docType } = req.query as Record<string, string>;
    res.json(DigitalWorkflowService.listDocuments(req.user!, { docketId, stage, docType }));
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to load electronic documents' });
  }
});

workflowsRouter.post('/workflows/documents', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { title, summary } = req.body;
    if (!title || !summary) {
      return res.status(400).json({ error: 'Document title and summary are required.' });
    }
    const doc = DigitalWorkflowService.createDocument(req.body, req.user!);
    res.status(201).json(doc);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to create electronic document' });
  }
});

workflowsRouter.patch('/workflows/documents/:id/route', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { action, comments } = req.body;
    if (!action) return res.status(400).json({ error: 'action is required (advance, approve, reject, archive).' });
    const updated = DigitalWorkflowService.routeDocument(req.params.id, action, comments || '', req.user!);
    res.json(updated);
  } catch (err: any) {
    const status = err.message?.includes('denied') || err.message?.includes('authority') || err.message?.includes('Segregation') ? 403 : 400;
    res.status(status).json({ error: err.message });
  }
});

workflowsRouter.get('/workflows/correspondence', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { docketId, status } = req.query as Record<string, string>;
    res.json(DigitalWorkflowService.listCorrespondence(req.user!, { docketId, status }));
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to load digital correspondence' });
  }
});

workflowsRouter.post('/workflows/correspondence', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { subject, body_summary } = req.body;
    if (!subject || !body_summary) {
      return res.status(400).json({ error: 'Correspondence subject and body summary are required.' });
    }
    const created = DigitalWorkflowService.createCorrespondence(req.body, req.user!);
    res.status(201).json(created);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to dispatch digital correspondence' });
  }
});

workflowsRouter.patch('/workflows/correspondence/:id', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { status, response_notes, action_officer_name } = req.body;
    if (!status) return res.status(400).json({ error: 'status is required.' });
    const updated = DigitalWorkflowService.updateCorrespondence(req.params.id, { status, response_notes, action_officer_name }, req.user!);
    res.json(updated);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

workflowsRouter.get('/workflows/procurement', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { docketId, stage } = req.query as Record<string, string>;
    res.json(DigitalWorkflowService.listProcurementWorkflows(req.user!, { docketId, stage }));
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to load procurement workflows' });
  }
});

workflowsRouter.post(
  '/workflows/procurement',
  authenticate,
  requireRole('governor', 'deputy_governor', 'cecm', 'chief_officer', 'docket_admin', 'finance_officer', 'sys_admin'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { title, docket_id } = req.body;
      if (!title || (!docket_id && !req.user?.docket_id)) {
        return res.status(400).json({ error: 'Tender title and docket_id are required.' });
      }
      const created = DigitalWorkflowService.createProcurementWorkflow(req.body, req.user!);
      res.status(201).json(created);
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  }
);

workflowsRouter.patch('/workflows/procurement/:id/stage', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { stage, vendor_name, vendor_pin, awarded_amount, comments } = req.body;
    if (!stage) return res.status(400).json({ error: 'stage is required.' });
    const updated = DigitalWorkflowService.advanceProcurementWorkflow(
      req.params.id,
      { stage, vendor_name, vendor_pin, awarded_amount, comments },
      req.user!
    );
    res.json(updated);
  } catch (err: any) {
    const status = err.message?.includes('denied') || err.message?.includes('authority') ? 403 : 400;
    res.status(status).json({ error: err.message });
  }
});

workflowsRouter.get('/workflows/history', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { entityType, entityId } = req.query as Record<string, string>;
    res.json(DigitalWorkflowService.getApprovalHistory(entityType, entityId));
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to load workflow history' });
  }
});

workflowsRouter.get('/workflows/records/search', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { q, classification, docketId, archivedOnly } = req.query as Record<string, string>;
    res.json(DigitalWorkflowService.searchRecords(req.user!, {
      query: q,
      classification,
      docketId,
      archivedOnly: archivedOnly === 'true',
    }));
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to search county records' });
  }
});

workflowsRouter.patch(
  '/workflows/documents/:id/retention',
  authenticate,
  requireRole('governor', 'deputy_governor', 'cecm', 'chief_officer', 'docket_admin', 'sys_admin'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const updated = DigitalWorkflowService.updateDocumentRetention(req.params.id, req.body, req.user!);
      res.json(updated);
    } catch (err: any) {
      const status = err.message?.includes('denied') ? 403 : 400;
      res.status(status).json({ error: err.message || 'Failed to update retention schedule' });
    }
  }
);

workflowsRouter.get('/workflows/records/:entityType/:id/audit', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    res.json(DigitalWorkflowService.getRecordAuditHistory(req.params.entityType, req.params.id));
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to retrieve record audit trail' });
  }
});
