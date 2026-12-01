import { Router, Response } from 'express';
import { authenticate, AuthenticatedRequest, enforceDocketScope } from '../auth';
import { DocketOperationsService, getCatalogForDocket } from '../services/DocketOperationsService';

export const docketOperationsRouter = Router();

docketOperationsRouter.get('/dockets/:docketId/operations/catalog', authenticate, (req: AuthenticatedRequest, res: Response) => {
  const { docketId } = req.params;
  if (!enforceDocketScope(req, res, docketId, 'DOCKET_OPERATIONS_CATALOG', docketId)) return;
  DocketOperationsService.init();
  res.json(getCatalogForDocket(docketId));
});

docketOperationsRouter.get('/dockets/:docketId/operations/performance', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { docketId } = req.params;
    if (!enforceDocketScope(req, res, docketId, 'DOCKET_PERFORMANCE_INTELLIGENCE', docketId)) return;
    const { financialYear, reportingPeriod, subCounty, facilityId, serviceCategory, status } = req.query as Record<string, string>;
    res.json(DocketOperationsService.getDocketPerformanceIntelligence(docketId, {
      financialYear,
      reportingPeriod,
      subCounty,
      facilityId,
      serviceCategory,
      status,
    }));
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to compute docket performance intelligence.' });
  }
});

docketOperationsRouter.get('/dockets/:docketId/facilities', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { docketId } = req.params;
    if (!enforceDocketScope(req, res, docketId, 'DOCKET_FACILITIES', docketId)) return;
    const { subCounty, status, search } = req.query as Record<string, string>;
    res.json(DocketOperationsService.listFacilities(docketId, { subCounty, status, search }));
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to list docket facilities.' });
  }
});

docketOperationsRouter.post('/dockets/:docketId/facilities', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { docketId } = req.params;
    if (!enforceDocketScope(req, res, docketId, 'DOCKET_FACILITIES', docketId)) return;
    const created = DocketOperationsService.createFacility(docketId, req.body, req.user!);
    res.status(201).json(created);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to create facility.' });
  }
});

docketOperationsRouter.patch('/dockets/:docketId/facilities/:id', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { docketId, id } = req.params;
    if (!enforceDocketScope(req, res, docketId, 'DOCKET_FACILITY', id)) return;
    const updated = DocketOperationsService.updateFacility(docketId, id, req.body, req.user!);
    if (!updated) return res.status(404).json({ error: 'Facility not found.' });
    res.json(updated);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to update facility.' });
  }
});

docketOperationsRouter.get('/dockets/:docketId/resources', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { docketId } = req.params;
    if (!enforceDocketScope(req, res, docketId, 'DOCKET_RESOURCES', docketId)) return;
    const { category, search } = req.query as Record<string, string>;
    res.json(DocketOperationsService.listResources(docketId, { category, search }));
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to list docket resources.' });
  }
});

docketOperationsRouter.post('/dockets/:docketId/resources', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { docketId } = req.params;
    if (!enforceDocketScope(req, res, docketId, 'DOCKET_RESOURCES', docketId)) return;
    const created = DocketOperationsService.createResource(docketId, req.body, req.user!);
    res.status(201).json(created);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to create resource.' });
  }
});

docketOperationsRouter.post('/dockets/:docketId/resources/:resourceId/movements', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { docketId, resourceId } = req.params;
    if (!enforceDocketScope(req, res, docketId, 'DOCKET_RESOURCE_MOVEMENT', resourceId)) return;
    const result = DocketOperationsService.recordResourceMovement(docketId, resourceId, req.body, req.user!);
    res.status(201).json(result);
  } catch (err: any) {
    const code = err.statusCode || 400;
    res.status(code).json({ error: err.message || 'Failed to record resource movement.' });
  }
});

docketOperationsRouter.get('/dockets/:docketId/registers/:registerKey', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { docketId, registerKey } = req.params;
    if (!enforceDocketScope(req, res, docketId, 'DOCKET_REGISTER', registerKey)) return;
    const { subCounty, status, search } = req.query as Record<string, string>;
    const isExecutiveViewer = ['governor', 'deputy_governor', 'auditor', 'finance_officer'].includes(req.user!.role);
    res.json(DocketOperationsService.listRegisterEntries(docketId, registerKey, {
      subCounty,
      status,
      search,
      maskPrivacy: isExecutiveViewer,
    }));
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to list register entries.' });
  }
});

docketOperationsRouter.post('/dockets/:docketId/registers/:registerKey', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { docketId, registerKey } = req.params;
    if (!enforceDocketScope(req, res, docketId, 'DOCKET_REGISTER', registerKey)) return;
    const created = DocketOperationsService.createRegisterEntry(docketId, registerKey, req.body, req.user!);
    res.status(201).json(created);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to create register entry.' });
  }
});

docketOperationsRouter.patch('/dockets/:docketId/registers/:registerKey/:id', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { docketId, registerKey, id } = req.params;
    if (!enforceDocketScope(req, res, docketId, 'DOCKET_REGISTER', id)) return;
    const updated = DocketOperationsService.updateRegisterEntry(docketId, registerKey, id, req.body, req.user!);
    if (!updated) return res.status(404).json({ error: 'Register entry not found.' });
    res.json(updated);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to update register entry.' });
  }
});

docketOperationsRouter.get('/dockets/:docketId/operational-inspections', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { docketId } = req.params;
    if (!enforceDocketScope(req, res, docketId, 'DOCKET_OPERATIONAL_INSPECTION', docketId)) return;
    const { correctiveStatus } = req.query as Record<string, string>;
    res.json(DocketOperationsService.listOperationalInspections(docketId, { correctiveStatus }));
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to list operational inspections.' });
  }
});

docketOperationsRouter.post('/dockets/:docketId/operational-inspections', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { docketId } = req.params;
    if (!enforceDocketScope(req, res, docketId, 'DOCKET_OPERATIONAL_INSPECTION', docketId)) return;
    const created = DocketOperationsService.createOperationalInspection(docketId, req.body, req.user!);
    res.status(201).json(created);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to create operational inspection.' });
  }
});

docketOperationsRouter.patch('/dockets/:docketId/operational-inspections/:id', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { docketId, id } = req.params;
    if (!enforceDocketScope(req, res, docketId, 'DOCKET_OPERATIONAL_INSPECTION', id)) return;
    const updated = DocketOperationsService.updateOperationalInspection(docketId, id, req.body, req.user!);
    if (!updated) return res.status(404).json({ error: 'Inspection record not found.' });
    res.json(updated);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to update operational inspection.' });
  }
});
