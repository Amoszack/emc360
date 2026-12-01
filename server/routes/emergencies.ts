import { Router, Response } from 'express';
import { authenticate, AuthenticatedRequest, requireRole } from '../auth';
import { EmergencyService } from '../services/EmergencyService';

export const emergenciesRouter = Router();

emergenciesRouter.get('/emergencies/summary', authenticate, (_req: AuthenticatedRequest, res: Response) => {
  try {
    res.json(EmergencyService.getSummary());
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to compute emergency summary' });
  }
});

emergenciesRouter.get('/emergencies/incidents', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { status, severity, subCounty } = req.query as Record<string, string>;
    res.json(EmergencyService.listIncidents({ status, severity, subCounty }));
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to load emergency incidents' });
  }
});

emergenciesRouter.post('/emergencies/incidents', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const created = EmergencyService.reportIncident(req.body, req.user!);
    res.status(201).json(created);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to report emergency incident' });
  }
});

emergenciesRouter.patch(
  '/emergencies/incidents/:id',
  authenticate,
  requireRole('governor', 'deputy_governor', 'cecm', 'chief_officer', 'docket_admin', 'dept_officer', 'field_inspector', 'sub_county_officer', 'sys_admin'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const updated = EmergencyService.updateIncident(req.params.id, req.body, req.user!);
      res.json(updated);
    } catch (err: any) {
      res.status(400).json({ error: err.message || 'Failed to update emergency incident' });
    }
  }
);

emergenciesRouter.get('/emergencies/resources', authenticate, (_req: AuthenticatedRequest, res: Response) => {
  try {
    res.json(EmergencyService.listResources());
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to load emergency resources' });
  }
});

emergenciesRouter.post(
  '/emergencies/resources',
  authenticate,
  requireRole('governor', 'deputy_governor', 'cecm', 'chief_officer', 'docket_admin', 'finance_officer', 'sys_admin'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const created = EmergencyService.createResource(req.body, req.user!);
      res.status(201).json(created);
    } catch (err: any) {
      res.status(400).json({ error: err.message || 'Failed to register emergency resource' });
    }
  }
);

emergenciesRouter.get('/emergencies/dispatches', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { incidentId } = req.query as { incidentId?: string };
    res.json(EmergencyService.listDispatches(incidentId));
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to load dispatches' });
  }
});

emergenciesRouter.post(
  '/emergencies/dispatches',
  authenticate,
  requireRole('governor', 'deputy_governor', 'cecm', 'chief_officer', 'docket_admin', 'sub_county_officer', 'field_inspector', 'sys_admin'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const created = EmergencyService.dispatchResource(req.body, req.user!);
      res.status(201).json(created);
    } catch (err: any) {
      res.status(400).json({ error: err.message || 'Failed to dispatch emergency resource' });
    }
  }
);

emergenciesRouter.patch(
  '/emergencies/dispatches/:id/return',
  authenticate,
  requireRole('governor', 'deputy_governor', 'cecm', 'chief_officer', 'docket_admin', 'sub_county_officer', 'field_inspector', 'sys_admin'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const updated = EmergencyService.returnDispatch(req.params.id, Boolean(req.body.consumed), req.user!);
      res.json(updated);
    } catch (err: any) {
      res.status(400).json({ error: err.message || 'Failed to return emergency resource' });
    }
  }
);
