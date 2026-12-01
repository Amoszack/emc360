import { Router, Response } from 'express';
import { authenticate, AuthenticatedRequest, requireRole } from '../auth';
import { InteroperabilityService } from '../services/InteroperabilityService';

export const interoperabilityRouter = Router();

interoperabilityRouter.get(
  '/interoperability/connectors',
  authenticate,
  requireRole('governor', 'deputy_governor', 'cecm', 'chief_officer', 'finance_officer', 'auditor', 'sys_admin'),
  (_req: AuthenticatedRequest, res: Response) => {
    try {
      res.json(InteroperabilityService.listConnectors());
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to load interoperability connectors' });
    }
  }
);

interoperabilityRouter.get(
  '/interoperability/logs',
  authenticate,
  requireRole('governor', 'deputy_governor', 'cecm', 'chief_officer', 'finance_officer', 'auditor', 'sys_admin'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { connectorId } = req.query as { connectorId?: string };
      res.json(InteroperabilityService.listSyncLogs(connectorId));
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to load synchronization logs' });
    }
  }
);

interoperabilityRouter.patch(
  '/interoperability/connectors/:id',
  authenticate,
  requireRole('sys_admin'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const updated = InteroperabilityService.updateConnector(req.params.id, req.body, req.user!);
      res.json(updated);
    } catch (err: any) {
      res.status(400).json({ error: err.message || 'Failed to update connector configuration' });
    }
  }
);

interoperabilityRouter.post(
  '/interoperability/connectors/:id/validate-payload',
  authenticate,
  requireRole('sys_admin', 'finance_officer', 'chief_officer', 'auditor'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const result = InteroperabilityService.validatePayloadSchema(req.params.id, req.user!);
      res.json(result);
    } catch (err: any) {
      res.status(400).json({ error: err.message || 'Failed to validate interoperability payload' });
    }
  }
);
