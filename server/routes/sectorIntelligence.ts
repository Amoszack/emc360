import { Router, Response } from 'express';
import { authenticate, AuthenticatedRequest, logAudit, enforceDocketScope } from '../auth';
import { SectorIntelligenceService } from '../services/SectorIntelligenceService';

export const sectorIntelligenceRouter = Router();

function enforceHealthAccess(req: AuthenticatedRequest, res: Response): boolean {
  if (!enforceDocketScope(req, res, 'health-services', 'HEALTH_INTELLIGENCE')) {
    return false;
  }
  if (!req.user || !SectorIntelligenceService.canAccessHealth(req.user)) {
    logAudit({
      userId: req.user?.id,
      userName: req.user?.full_name,
      userRole: req.user?.role,
      action: 'UNAUTHORIZED_CROSS_DOCKET_ACCESS_BLOCKED',
      resourceType: 'HEALTH_INTELLIGENCE',
      ipAddress: req.ip,
      details: { docketId: req.user?.docket_id, role: req.user?.role, targetDocket: 'health-services' },
    });
    res.status(403).json({ error: 'Access denied: Health intelligence is restricted to Health Services docket officers, Executive leadership, Auditor, and System Admin.' });
    return false;
  }
  return true;
}

function enforceAgricultureAccess(req: AuthenticatedRequest, res: Response): boolean {
  if (!enforceDocketScope(req, res, 'agriculture-livestock', 'AGRICULTURE_INTELLIGENCE')) {
    return false;
  }
  if (!req.user || !SectorIntelligenceService.canAccessAgriculture(req.user)) {
    logAudit({
      userId: req.user?.id,
      userName: req.user?.full_name,
      userRole: req.user?.role,
      action: 'UNAUTHORIZED_CROSS_DOCKET_ACCESS_BLOCKED',
      resourceType: 'AGRICULTURE_INTELLIGENCE',
      ipAddress: req.ip,
      details: { docketId: req.user?.docket_id, role: req.user?.role, targetDocket: 'agriculture-livestock' },
    });
    res.status(403).json({ error: 'Access denied: Agriculture intelligence is restricted to Agriculture & Livestock docket officers, Executive leadership, Auditor, and System Admin.' });
    return false;
  }
  return true;
}

// --- HEALTH ROUTES ---

sectorIntelligenceRouter.get('/sector/health/analytics', authenticate, (req: AuthenticatedRequest, res: Response) => {
  if (!enforceHealthAccess(req, res)) return;
  try {
    res.json(SectorIntelligenceService.getHealthAnalytics());
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to compute health analytics' });
  }
});

sectorIntelligenceRouter.get('/sector/health/facilities', authenticate, (req: AuthenticatedRequest, res: Response) => {
  if (!enforceHealthAccess(req, res)) return;
  try {
    const { subCounty, level } = req.query as Record<string, string>;
    res.json(SectorIntelligenceService.listHealthFacilities({ subCounty, level }));
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to list health facilities' });
  }
});

sectorIntelligenceRouter.post('/sector/health/facilities', authenticate, (req: AuthenticatedRequest, res: Response) => {
  if (!enforceHealthAccess(req, res)) return;
  try {
    const created = SectorIntelligenceService.createHealthFacility(req.body, req.user!);
    res.status(201).json(created);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to register health facility' });
  }
});

sectorIntelligenceRouter.get('/sector/health/reports', authenticate, (req: AuthenticatedRequest, res: Response) => {
  if (!enforceHealthAccess(req, res)) return;
  try {
    const { facilityId } = req.query as { facilityId?: string };
    res.json(SectorIntelligenceService.listHealthReports(facilityId));
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to load health monthly reports' });
  }
});

sectorIntelligenceRouter.post('/sector/health/facilities/:id/reports', authenticate, (req: AuthenticatedRequest, res: Response) => {
  if (!enforceHealthAccess(req, res)) return;
  try {
    const piiFields = ['patientName', 'patient_name', 'patientId', 'patient_id', 'nationalId', 'national_id', 'patientPhone', 'diagnosisDetails'];
    if (piiFields.some(k => req.body && req.body[k] !== undefined && req.body[k] !== null && req.body[k] !== '')) {
      return res.status(400).json({ error: 'Privacy policy violation: Individual patient PII is strictly prohibited in operational health service delivery reports. Submit aggregated facility statistics only.' });
    }
    const created = SectorIntelligenceService.submitHealthReport(req.params.id, req.body, req.user!);
    res.status(201).json(created);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to submit facility monthly report' });
  }
});

// --- AGRICULTURE ROUTES ---

sectorIntelligenceRouter.get('/sector/agriculture/analytics', authenticate, (req: AuthenticatedRequest, res: Response) => {
  if (!enforceAgricultureAccess(req, res)) return;
  try {
    res.json(SectorIntelligenceService.getAgricultureAnalytics());
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to compute agriculture analytics' });
  }
});

sectorIntelligenceRouter.get('/sector/agriculture/programmes', authenticate, (req: AuthenticatedRequest, res: Response) => {
  if (!enforceAgricultureAccess(req, res)) return;
  try {
    const { subCounty, valueChain } = req.query as Record<string, string>;
    res.json(SectorIntelligenceService.listAgricultureProgrammes({ subCounty, valueChain }));
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to load agriculture programmes' });
  }
});

sectorIntelligenceRouter.post('/sector/agriculture/programmes', authenticate, (req: AuthenticatedRequest, res: Response) => {
  if (!enforceAgricultureAccess(req, res)) return;
  try {
    const created = SectorIntelligenceService.createAgricultureProgramme(req.body, req.user!);
    res.status(201).json(created);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to create agriculture programme' });
  }
});

sectorIntelligenceRouter.patch('/sector/agriculture/programmes/:id', authenticate, (req: AuthenticatedRequest, res: Response) => {
  if (!enforceAgricultureAccess(req, res)) return;
  try {
    const updated = SectorIntelligenceService.updateAgricultureProgramme(req.params.id, req.body, req.user!);
    res.json(updated);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to update agriculture programme' });
  }
});

sectorIntelligenceRouter.get('/sector/agriculture/facilities', authenticate, (req: AuthenticatedRequest, res: Response) => {
  if (!enforceAgricultureAccess(req, res)) return;
  try {
    const { subCounty } = req.query as { subCounty?: string };
    res.json(SectorIntelligenceService.listAgricultureFacilities(subCounty));
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to load agriculture facilities' });
  }
});

sectorIntelligenceRouter.post('/sector/agriculture/facilities', authenticate, (req: AuthenticatedRequest, res: Response) => {
  if (!enforceAgricultureAccess(req, res)) return;
  try {
    const created = SectorIntelligenceService.createAgricultureFacility(req.body, req.user!);
    res.status(201).json(created);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to register agriculture facility' });
  }
});
