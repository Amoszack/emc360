import { Router, Response } from 'express';
import { getDb } from '../db';
import { authenticate, AuthenticatedRequest, enforceDocketScope, resolveScopedDocketId } from '../auth';
import { ServiceDeliveryEngine, ServiceDeliveryError } from '../services/ServiceDeliveryEngine';

export const serviceDeliveryRouter = Router();

function sendError(res: Response, err: any) {
  if (err instanceof ServiceDeliveryError) {
    return res.status(err.statusCode).json({ error: err.message });
  }
  console.error('[ServiceDelivery Error]:', err);
  return res.status(500).json({ error: err.message || 'Service delivery operation failed.' });
}

serviceDeliveryRouter.get('/service-delivery', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { docketId, subCounty, facilityId, serviceCategory, status, priority, search } = req.query as Record<string, string>;
    const scope = resolveScopedDocketId(req, res, docketId, 'SERVICE_DELIVERY_LIST');
    if (!scope.ok) return;

    res.json(ServiceDeliveryEngine.listRecords({
      docketId: scope.docketId,
      subCounty,
      facilityId,
      serviceCategory,
      status,
      priority,
      search,
    }));
  } catch (err) {
    sendError(res, err);
  }
});

serviceDeliveryRouter.get('/service-delivery/metrics', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const scope = resolveScopedDocketId(req, res, req.query.docketId as string, 'SERVICE_DELIVERY_METRICS');
    if (!scope.ok) return;
    res.json(ServiceDeliveryEngine.getMetrics(scope.docketId));
  } catch (err) {
    sendError(res, err);
  }
});

serviceDeliveryRouter.get('/service-delivery/:id', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const row = getDb().prepare('SELECT docket_id FROM service_delivery_records WHERE id = ?').get(req.params.id) as any;
    if (!row) return res.status(404).json({ error: 'Service delivery record not found.' });
    if (!enforceDocketScope(req, res, row.docket_id, 'SERVICE_DELIVERY_RECORD', req.params.id)) return;
    res.json(ServiceDeliveryEngine.getRecordById(req.params.id));
  } catch (err) {
    sendError(res, err);
  }
});

serviceDeliveryRouter.post('/service-delivery', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const targetDocket = req.body?.docketId || req.user?.docket_id;
    if (!enforceDocketScope(req, res, targetDocket, 'SERVICE_DELIVERY_CREATE')) return;
    const created = ServiceDeliveryEngine.createRecord({ ...req.body, docketId: targetDocket }, req.user!);
    res.status(201).json(created);
  } catch (err) {
    sendError(res, err);
  }
});

serviceDeliveryRouter.post('/service-delivery/:id/transition', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const row = getDb().prepare('SELECT docket_id FROM service_delivery_records WHERE id = ?').get(req.params.id) as any;
    if (!row) return res.status(404).json({ error: 'Service delivery record not found.' });
    if (!enforceDocketScope(req, res, row.docket_id, 'SERVICE_DELIVERY_TRANSITION', req.params.id)) return;

    const updated = ServiceDeliveryEngine.transitionRecord(req.params.id, req.body, req.user!);
    res.json(updated);
  } catch (err) {
    sendError(res, err);
  }
});

serviceDeliveryRouter.post('/service-delivery/:id/escalate', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const row = getDb().prepare('SELECT docket_id FROM service_delivery_records WHERE id = ?').get(req.params.id) as any;
    if (!row) return res.status(404).json({ error: 'Service delivery record not found.' });
    if (!enforceDocketScope(req, res, row.docket_id, 'SERVICE_DELIVERY_ESCALATE', req.params.id)) return;

    const updated = ServiceDeliveryEngine.escalateRecord(req.params.id, req.body?.reason, req.user!);
    res.json(updated);
  } catch (err) {
    sendError(res, err);
  }
});

serviceDeliveryRouter.post('/service-delivery/:id/reopen', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const row = getDb().prepare('SELECT docket_id FROM service_delivery_records WHERE id = ?').get(req.params.id) as any;
    if (!row) return res.status(404).json({ error: 'Service delivery record not found.' });
    if (!enforceDocketScope(req, res, row.docket_id, 'SERVICE_DELIVERY_REOPEN', req.params.id)) return;

    const updated = ServiceDeliveryEngine.reopenRecord(req.params.id, req.body?.reason, req.user!);
    res.json(updated);
  } catch (err) {
    sendError(res, err);
  }
});
