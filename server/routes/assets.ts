import { Router, Response } from 'express';
import { authenticate, AuthenticatedRequest, requireRole } from '../auth';
import { AssetService } from '../services/AssetService';

export const assetsRouter = Router();

assetsRouter.get('/assets/summary', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    res.json(AssetService.getAssetSummary(req.user!));
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to compute asset summary' });
  }
});

assetsRouter.get('/assets', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { docketId, assetClass, subCounty, condition, disposalStatus, dueMaintenance, search } = req.query as Record<string, string>;
    res.json(AssetService.listAssets(req.user!, {
      docketId,
      assetClass,
      subCounty,
      condition,
      disposalStatus,
      dueMaintenance: dueMaintenance === 'true',
      search,
    }));
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to load county asset register' });
  }
});

assetsRouter.post(
  '/assets',
  authenticate,
  requireRole('governor', 'deputy_governor', 'cecm', 'chief_officer', 'docket_admin', 'dept_officer', 'finance_officer', 'field_inspector', 'sys_admin'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const created = AssetService.createAsset(req.body, req.user!);
      res.status(201).json(created);
    } catch (err: any) {
      res.status(400).json({ error: err.message || 'Failed to register asset' });
    }
  }
);

assetsRouter.patch(
  '/assets/:id',
  authenticate,
  requireRole('governor', 'deputy_governor', 'cecm', 'chief_officer', 'docket_admin', 'dept_officer', 'finance_officer', 'field_inspector', 'sys_admin'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const updated = AssetService.updateAsset(req.params.id, req.body, req.user!);
      res.json(updated);
    } catch (err: any) {
      const status = err.message?.includes('denied') ? 403 : 400;
      res.status(status).json({ error: err.message || 'Failed to update asset' });
    }
  }
);

assetsRouter.post(
  '/assets/:id/maintenance',
  authenticate,
  requireRole('governor', 'deputy_governor', 'cecm', 'chief_officer', 'docket_admin', 'dept_officer', 'field_inspector', 'sys_admin'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const updated = AssetService.recordMaintenance(req.params.id, req.body, req.user!);
      res.json(updated);
    } catch (err: any) {
      const status = err.message?.includes('denied') ? 403 : 400;
      res.status(status).json({ error: err.message || 'Failed to log maintenance' });
    }
  }
);

assetsRouter.post(
  '/assets/:id/dispose',
  authenticate,
  requireRole('governor', 'deputy_governor', 'cecm', 'chief_officer', 'finance_officer', 'sys_admin'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const disposed = AssetService.disposeAsset(req.params.id, req.body, req.user!);
      res.json(disposed);
    } catch (err: any) {
      const status = err.message?.includes('denied') ? 403 : 400;
      res.status(status).json({ error: err.message || 'Failed to dispose asset' });
    }
  }
);
