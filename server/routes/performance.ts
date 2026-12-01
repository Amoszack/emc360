import { Router, Response } from 'express';
import { authenticate, AuthenticatedRequest, requireRole } from '../auth';
import { PerformanceService } from '../services/PerformanceService';

export const performanceRouter = Router();

performanceRouter.get('/performance/kpis', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { docketId, subCounty, status, financialYear } = req.query as Record<string, string>;
    res.json(PerformanceService.listKpis(req.user!, { docketId, subCounty, status, financialYear }));
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to list KPIs' });
  }
});

performanceRouter.post(
  '/performance/kpis',
  authenticate,
  requireRole('governor', 'deputy_governor', 'cecm', 'chief_officer', 'docket_admin', 'sys_admin'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const kpi = PerformanceService.createKpi(req.body, req.user!);
      res.status(201).json(kpi);
    } catch (err: any) {
      res.status(400).json({ error: err.message || 'Failed to create KPI' });
    }
  }
);

performanceRouter.patch(
  '/performance/kpis/:id',
  authenticate,
  requireRole('governor', 'deputy_governor', 'cecm', 'chief_officer', 'docket_admin', 'dept_officer', 'sub_county_officer', 'sys_admin'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      if (req.body.actual_value === undefined) {
        return res.status(400).json({ error: 'actual_value is required.' });
      }
      const updated = PerformanceService.updateKpiProgress(req.params.id, req.body, req.user!);
      res.json(updated);
    } catch (err: any) {
      const status = err.message?.includes('denied') ? 403 : 400;
      res.status(status).json({ error: err.message });
    }
  }
);

performanceRouter.get('/performance/scorecards', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    res.json(PerformanceService.getScorecards(req.user!));
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to compute performance scorecards' });
  }
});

performanceRouter.get('/performance/reports', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    res.json(PerformanceService.listPeriodicReports(req.user!));
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to list periodic reports' });
  }
});

performanceRouter.post(
  '/performance/reports/generate',
  authenticate,
  requireRole('governor', 'deputy_governor', 'cecm', 'chief_officer', 'sys_admin'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { reporting_period, docket_id } = req.body;
      if (!reporting_period) {
        return res.status(400).json({ error: 'reporting_period is required.' });
      }
      const report = PerformanceService.generatePeriodicReport({ reporting_period, docket_id }, req.user!);
      res.status(201).json(report);
    } catch (err: any) {
      res.status(400).json({ error: err.message || 'Failed to generate periodic performance report' });
    }
  }
);

performanceRouter.get('/performance/cidp', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { docketId, financialYear } = req.query as Record<string, string>;
    res.json(PerformanceService.listCidpPriorities(req.user!, { docketId, financialYear }));
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to load CIDP priorities' });
  }
});

performanceRouter.post(
  '/performance/cidp',
  authenticate,
  requireRole('governor', 'deputy_governor', 'cecm', 'chief_officer', 'docket_admin', 'sys_admin'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const created = PerformanceService.createCidpPriority(req.body, req.user!);
      res.status(201).json(created);
    } catch (err: any) {
      res.status(400).json({ error: err.message || 'Failed to create CIDP priority' });
    }
  }
);

performanceRouter.patch(
  '/performance/cidp/:id',
  authenticate,
  requireRole('governor', 'deputy_governor', 'cecm', 'chief_officer', 'docket_admin', 'sys_admin'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const updated = PerformanceService.updateCidpPriority(req.params.id, req.body, req.user!);
      res.json(updated);
    } catch (err: any) {
      const status = err.message?.includes('denied') ? 403 : 400;
      res.status(status).json({ error: err.message || 'Failed to update CIDP priority' });
    }
  }
);

performanceRouter.get('/performance/workplans', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { docketId, cidpPriorityId, financialYear } = req.query as Record<string, string>;
    res.json(PerformanceService.listAnnualWorkPlans(req.user!, { docketId, cidpPriorityId, financialYear }));
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to load annual work plans' });
  }
});

performanceRouter.post(
  '/performance/workplans',
  authenticate,
  requireRole('governor', 'deputy_governor', 'cecm', 'chief_officer', 'docket_admin', 'dept_officer', 'sys_admin'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const created = PerformanceService.createAnnualWorkPlan(req.body, req.user!);
      res.status(201).json(created);
    } catch (err: any) {
      res.status(400).json({ error: err.message || 'Failed to create annual work plan' });
    }
  }
);

performanceRouter.patch(
  '/performance/workplans/:id',
  authenticate,
  requireRole('governor', 'deputy_governor', 'cecm', 'chief_officer', 'docket_admin', 'dept_officer', 'project_manager', 'sys_admin'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const updated = PerformanceService.updateAnnualWorkPlan(req.params.id, req.body, req.user!);
      res.json(updated);
    } catch (err: any) {
      const status = err.message?.includes('denied') ? 403 : 400;
      res.status(status).json({ error: err.message || 'Failed to update annual work plan' });
    }
  }
);
