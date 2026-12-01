import { Router, Response, NextFunction } from 'express';
import { authenticate, AuthenticatedRequest, enforceDocketScope } from '../auth';
import {
  HealthOperationsService,
  ForbiddenOperationError,
  ValidationOperationError,
  NotFoundOperationError,
} from '../services/HealthOperationsService';

export const healthOperationsRouter = Router();

function requireHealthScope(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (!enforceDocketScope(req, res, 'health-services', 'HEALTH_OPERATIONS')) return;
  next();
}

function handleErr(res: Response, err: any) {
  if (err instanceof ForbiddenOperationError) {
    return res.status(403).json({ error: err.message });
  }
  if (err instanceof ValidationOperationError) {
    return res.status(400).json({ error: err.message });
  }
  if (err instanceof NotFoundOperationError) {
    return res.status(404).json({ error: err.message });
  }
  console.error('[HealthOperations Error]:', err);
  return res.status(500).json({ error: err.message || 'Internal health operations error.' });
}

healthOperationsRouter.get('/health-ops/analytics', authenticate, requireHealthScope, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { subCounty, reportingPeriod } = req.query as Record<string, string>;
    res.json(HealthOperationsService.getAnalytics({ subCounty, reportingPeriod }));
  } catch (err) {
    handleErr(res, err);
  }
});

healthOperationsRouter.get('/health-ops/facilities', authenticate, requireHealthScope, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { subCounty, ward, level, category, status, search } = req.query as Record<string, string>;
    res.json(HealthOperationsService.listFacilities({ subCounty, ward, level, category, status, search }));
  } catch (err) {
    handleErr(res, err);
  }
});

healthOperationsRouter.get('/health-ops/facilities/distribution', authenticate, requireHealthScope, (_req: AuthenticatedRequest, res: Response) => {
  try {
    res.json(HealthOperationsService.getFacilityDistribution());
  } catch (err) {
    handleErr(res, err);
  }
});

healthOperationsRouter.get('/health-ops/facilities/:id', authenticate, requireHealthScope, (req: AuthenticatedRequest, res: Response) => {
  try {
    const fac = HealthOperationsService.getFacilityById(req.params.id);
    if (!fac) return res.status(404).json({ error: 'Health facility not found.' });
    res.json(fac);
  } catch (err) {
    handleErr(res, err);
  }
});

healthOperationsRouter.post('/health-ops/facilities', authenticate, requireHealthScope, (req: AuthenticatedRequest, res: Response) => {
  try {
    const created = HealthOperationsService.createFacility(req.body, req.user!);
    res.status(201).json(created);
  } catch (err) {
    handleErr(res, err);
  }
});

healthOperationsRouter.put('/health-ops/facilities/:id', authenticate, requireHealthScope, (req: AuthenticatedRequest, res: Response) => {
  try {
    const updated = HealthOperationsService.updateFacility(req.params.id, req.body, req.user!);
    res.json(updated);
  } catch (err) {
    handleErr(res, err);
  }
});

healthOperationsRouter.get('/health-ops/inventory', authenticate, requireHealthScope, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { facilityId, category, subCounty, alertOnly, search } = req.query as Record<string, string>;
    res.json(HealthOperationsService.listInventory({
      facilityId,
      category,
      subCounty,
      alertOnly: alertOnly === 'true',
      search,
    }));
  } catch (err) {
    handleErr(res, err);
  }
});

healthOperationsRouter.post('/health-ops/inventory', authenticate, requireHealthScope, (req: AuthenticatedRequest, res: Response) => {
  try {
    const created = HealthOperationsService.createInventoryItem(req.body, req.user!);
    res.status(201).json(created);
  } catch (err) {
    handleErr(res, err);
  }
});

healthOperationsRouter.post('/health-ops/inventory/movements', authenticate, requireHealthScope, (req: AuthenticatedRequest, res: Response) => {
  try {
    const result = HealthOperationsService.recordMovement(req.body, req.user!);
    res.status(201).json(result);
  } catch (err) {
    handleErr(res, err);
  }
});

healthOperationsRouter.post('/health-ops/inventory/transfer', authenticate, requireHealthScope, (req: AuthenticatedRequest, res: Response) => {
  try {
    const result = HealthOperationsService.transferStock(req.body, req.user!);
    res.status(201).json(result);
  } catch (err) {
    handleErr(res, err);
  }
});

healthOperationsRouter.get('/health-ops/inventory/movements', authenticate, requireHealthScope, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { inventoryId, facilityId, movementType, limit } = req.query as Record<string, string>;
    res.json(HealthOperationsService.listMovements({
      inventoryId,
      facilityId,
      movementType,
      limit: limit ? parseInt(limit, 10) : 100,
    }));
  } catch (err) {
    handleErr(res, err);
  }
});

healthOperationsRouter.get('/health-ops/inventory/reconciliation', authenticate, requireHealthScope, (_req: AuthenticatedRequest, res: Response) => {
  try {
    res.json(HealthOperationsService.getReconciliationReport());
  } catch (err) {
    handleErr(res, err);
  }
});

healthOperationsRouter.get('/health-ops/service-delivery', authenticate, requireHealthScope, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { facilityId, subCounty, reportingPeriod } = req.query as Record<string, string>;
    res.json(HealthOperationsService.listServiceDeliveryStats({ facilityId, subCounty, reportingPeriod }));
  } catch (err) {
    handleErr(res, err);
  }
});

healthOperationsRouter.post('/health-ops/service-delivery', authenticate, requireHealthScope, (req: AuthenticatedRequest, res: Response) => {
  try {
    const created = HealthOperationsService.submitServiceDeliveryStats(req.body, req.user!);
    res.status(201).json(created);
  } catch (err) {
    handleErr(res, err);
  }
});

healthOperationsRouter.get('/health-ops/inspections', authenticate, requireHealthScope, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { facilityId, correctiveStatus } = req.query as Record<string, string>;
    res.json(HealthOperationsService.listInspections({ facilityId, correctiveStatus }));
  } catch (err) {
    handleErr(res, err);
  }
});

healthOperationsRouter.post('/health-ops/inspections', authenticate, requireHealthScope, (req: AuthenticatedRequest, res: Response) => {
  try {
    const created = HealthOperationsService.createInspection(req.body, req.user!);
    res.status(201).json(created);
  } catch (err) {
    handleErr(res, err);
  }
});

healthOperationsRouter.patch('/health-ops/inspections/:id', authenticate, requireHealthScope, (req: AuthenticatedRequest, res: Response) => {
  try {
    const updated = HealthOperationsService.updateInspection(req.params.id, req.body, req.user!);
    res.json(updated);
  } catch (err) {
    handleErr(res, err);
  }
});
