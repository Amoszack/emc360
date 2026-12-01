import { Router, Response } from 'express';
import { getDb } from '../db';
import { authenticate, AuthenticatedRequest, requireRole } from '../auth';
import { HealthOperationsService } from '../services/HealthOperationsService';
import { DocketOperationsService, getCatalogForDocket } from '../services/DocketOperationsService';
import { ServiceDeliveryEngine } from '../services/ServiceDeliveryEngine';
import {
  computeDepartmentalBudgetUtilization6Months,
  computeMultiGranularityTrends,
  computePerformanceHeatmaps,
  isValidIsoDate,
  parseTrendGranularity,
} from '../utils/budgetTrends';

export const executiveRouter = Router();

/**
 * Executive Command Centre — Accessible strictly to Governor and Deputy Governor.
 * Aggregates real-time cross-docket performance intelligence solely from persistent DB records.
 */
executiveRouter.get(
  '/executive/command-intelligence',
  authenticate,
  requireRole('governor', 'deputy_governor'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const db = getDb();
      const { docketId, subCounty, ward, category, status, financialYear, startDate, endDate, granularity } = req.query as Record<string, string>;
      const validStart = isValidIsoDate(startDate) ? startDate.trim() : undefined;
      const validEnd = isValidIsoDate(endDate) ? endDate.trim() : undefined;
      const parsedGranularity = parseTrendGranularity(granularity);

      const projDateConds: string[] = [];
      const projDateParams: any[] = [];
      if (validStart) {
        projDateConds.push(`date(COALESCE(NULLIF(p.start_date, ''), p.created_at)) >= ?`);
        projDateParams.push(validStart);
      }
      if (validEnd) {
        projDateConds.push(`date(COALESCE(NULLIF(p.start_date, ''), p.created_at)) <= ?`);
        projDateParams.push(validEnd);
      }

      const projConds: string[] = ['1=1', ...projDateConds];
      const projParams: any[] = [...projDateParams];
      if (docketId && docketId !== 'all') {
        projConds.push('p.docket_id = ?');
        projParams.push(docketId);
      }
      if (subCounty && subCounty !== 'all') {
        projConds.push('p.sub_county = ?');
        projParams.push(subCounty);
      }
      if (ward && ward !== 'all') {
        projConds.push('p.ward = ?');
        projParams.push(ward);
      }
      if (category && category !== 'all') {
        projConds.push('p.project_category = ?');
        projParams.push(category);
      }
      if (status && status !== 'all') {
        projConds.push('p.status = ?');
        projParams.push(status);
      }
      if (financialYear && financialYear !== 'all') {
        projConds.push('p.financial_year = ?');
        projParams.push(financialYear);
      }
      const projWhere = projConds.join(' AND ');

      // 1. Cross-docket project & financial summary
      const projectStats = db.prepare(`
        SELECT COUNT(*) as total,
               SUM(CASE WHEN status = 'ongoing' THEN 1 ELSE 0 END) as ongoing,
               SUM(CASE WHEN status IN ('completed', 'handed_over') THEN 1 ELSE 0 END) as completed,
               SUM(CASE WHEN status = 'delayed' THEN 1 ELSE 0 END) as delayed,
               SUM(CASE WHEN status = 'requires_intervention' THEN 1 ELSE 0 END) as requires_intervention,
               SUM(CASE WHEN approval_status = 'pending_approval' THEN 1 ELSE 0 END) as pending_approval,
               COALESCE(AVG(COALESCE(verified_progress_percentage, progress_percentage)), 0) as avg_physical_progress,
               COALESCE(AVG(financial_progress_percentage), 0) as avg_financial_progress,
               COALESCE(SUM(budget_allocated), 0) as project_budget,
               COALESCE(SUM(expenditure_to_date), 0) as project_expenditure
        FROM projects p WHERE ${projWhere}
      `).get(...projParams) as any;

      // 2. Treasury Budget Allocations & Expenditures (finance tables)
      let financeStats = { approvedBudget: 0, postedExpenditure: 0, activeCommitments: 0, revenueCollected: 0, revenueTarget: 0 };
      try {
        const allocRow = db.prepare(`SELECT COALESCE(SUM(current_amount), 0) as total FROM budget_allocations WHERE status IN ('approved', 'revised')`).get() as any;
        const expRow = db.prepare(`SELECT COALESCE(SUM(amount), 0) as total FROM expenditures WHERE status IN ('approved', 'posted')`).get() as any;
        const commRow = db.prepare(`SELECT COALESCE(SUM(commitment_amount - liquidated_amount), 0) as total FROM commitments WHERE status IN ('active', 'partially_liquidated')`).get() as any;
        const revRow = db.prepare(`SELECT COALESCE(SUM(collected_amount), 0) as collected, COALESCE(SUM(target_amount), 0) as target FROM revenue_records`).get() as any;
        financeStats = {
          approvedBudget: allocRow?.total || 0,
          postedExpenditure: expRow?.total || 0,
          activeCommitments: commRow?.total || 0,
          revenueCollected: revRow?.collected || 0,
          revenueTarget: revRow?.target || 0,
        };
      } catch {}

      // 3. All 10 Dockets Scorecard Comparison
      const dockets = db.prepare(`SELECT id, name, abbreviation, status FROM dockets ORDER BY name ASC`).all() as any[];
      const docketComparisons = dockets.map(d => {
        const docketProjConds = [`p.docket_id = ?`, ...projDateConds];
        const docketProjParams: any[] = [d.id, ...projDateParams];
        if (financialYear && financialYear !== 'all') {
          docketProjConds.push('p.financial_year = ?');
          docketProjParams.push(financialYear);
        }
        if (subCounty && subCounty !== 'all') {
          docketProjConds.push('p.sub_county = ?');
          docketProjParams.push(subCounty);
        }
        if (status && status !== 'all') {
          docketProjConds.push('p.status = ?');
          docketProjParams.push(status);
        }

        const pRow = db.prepare(`
          SELECT COUNT(*) as projectCount,
                 SUM(CASE WHEN status IN ('completed', 'handed_over') THEN 1 ELSE 0 END) as completedCount,
                 SUM(CASE WHEN status = 'delayed' THEN 1 ELSE 0 END) as delayedCount,
                 COALESCE(AVG(progress_percentage), 0) as avgProgress,
                 COALESCE(SUM(budget_allocated), 0) as projectBudget,
                 COALESCE(SUM(expenditure_to_date), 0) as projectExpenditure
          FROM projects p WHERE ${docketProjConds.join(' AND ')}
        `).get(...docketProjParams) as any;

        let voteBudget = 0;
        let voteExp = 0;
        try {
          const bConds = [`docket_id = ?`, `status IN ('approved', 'revised')`];
          const bParams: any[] = [d.id];
          if (financialYear && financialYear !== 'all') {
            bConds.push('financial_year = ?');
            bParams.push(financialYear);
          }
          const eConds = [`docket_id = ?`, `status IN ('approved', 'posted')`];
          const eParams: any[] = [d.id];
          if (financialYear && financialYear !== 'all') {
            eConds.push('financial_year = ?');
            eParams.push(financialYear);
          }
          if (validStart) {
            eConds.push(`date(COALESCE(NULLIF(transaction_date, ''), created_at)) >= ?`);
            eParams.push(validStart);
          }
          if (validEnd) {
            eConds.push(`date(COALESCE(NULLIF(transaction_date, ''), created_at)) <= ?`);
            eParams.push(validEnd);
          }
          const bRow = db.prepare(`SELECT COALESCE(SUM(current_amount), 0) as b FROM budget_allocations WHERE ${bConds.join(' AND ')}`).get(...bParams) as any;
          const eRow = db.prepare(`SELECT COALESCE(SUM(amount), 0) as e FROM expenditures WHERE ${eConds.join(' AND ')}`).get(...eParams) as any;
          voteBudget = bRow?.b || 0;
          voteExp = eRow?.e || 0;
        } catch {}

        let staffCount = 0;
        try {
          staffCount = (db.prepare(`SELECT COUNT(*) as c FROM staff_records WHERE docket_id = ? AND is_archived = 0`).get(d.id) as any)?.c || 0;
        } catch {}

        let kpiAvg = 0;
        let kpiCount = 0;
        try {
          const kpis = db.prepare(`SELECT actual_value, target_value FROM docket_kpis WHERE docket_id = ?`).all(d.id) as any[];
          kpiCount = kpis.length;
          if (kpis.length > 0) {
            kpiAvg = Math.round(kpis.reduce((s, k) => s + (k.target_value > 0 ? Math.min(100, (k.actual_value / k.target_value) * 100) : 0), 0) / kpis.length);
          }
        } catch {}

        let openCitizenCases = 0;
        try {
          openCitizenCases = (db.prepare(`SELECT COUNT(*) as c FROM citizen_service_requests WHERE docket_id = ? AND status NOT IN ('resolved', 'closed')`).get(d.id) as any)?.c || 0;
        } catch {}

        const effectiveBudget = voteBudget > 0 ? voteBudget : (pRow?.projectBudget || 0);
        const effectiveExp = voteExp > 0 ? voteExp : (pRow?.projectExpenditure || 0);
        const absorptionRate = effectiveBudget > 0 ? Math.round((effectiveExp / effectiveBudget) * 100) : 0;

        return {
          docketId: d.id,
          docketName: d.name,
          abbreviation: d.abbreviation,
          status: d.status,
          projectCount: pRow?.projectCount || 0,
          completedProjects: pRow?.completedCount || 0,
          delayedProjects: pRow?.delayedCount || 0,
          avgProjectProgress: Math.round(pRow?.avgProgress || 0),
          budgetAllocated: effectiveBudget,
          expenditureRecorded: effectiveExp,
          absorptionRate,
          staffCount,
          kpiCount,
          kpiAchievementPct: kpiAvg,
          openCitizenCases,
        };
      });

      // 4. Workforce, Payroll Integrity, GIS, Citizen & Workflow Counts
      let staffCount = 0;
      let openPayrollExceptions = 0;
      try {
        staffCount = (db.prepare(`SELECT COUNT(*) as c FROM staff_records WHERE is_archived = 0`).get() as any)?.c || 0;
        openPayrollExceptions = (db.prepare(`SELECT COUNT(*) as c FROM payroll_integrity_exceptions WHERE investigation_status NOT IN ('resolved', 'verified')`).get() as any)?.c || 0;
      } catch {}

      let citizenOpen = 0;
      let citizenOverdue = 0;
      let complaintsActive = 0;
      try {
        citizenOpen = (db.prepare(`SELECT COUNT(*) as c FROM citizen_service_requests WHERE status NOT IN ('resolved', 'closed')`).get() as any)?.c || 0;
        citizenOverdue = (db.prepare(`SELECT COUNT(*) as c FROM citizen_service_requests WHERE status NOT IN ('resolved', 'closed') AND target_resolution_date < date('now')`).get() as any)?.c || 0;
        complaintsActive = (db.prepare(`SELECT COUNT(*) as c FROM citizen_complaints WHERE investigation_status NOT IN ('resolved', 'closed')`).get() as any)?.c || 0;
      } catch {}

      let spatialAssets = 0;
      try {
        spatialAssets = (db.prepare(`SELECT COUNT(*) as c FROM spatial_features`).get() as any)?.c || 0;
      } catch {}

      let pendingDocs = 0;
      let overdueKpis = 0;
      try {
        pendingDocs = (db.prepare(`SELECT COUNT(*) as c FROM electronic_documents WHERE approval_stage NOT IN ('approved', 'rejected', 'archived')`).get() as any)?.c || 0;
        overdueKpis = (db.prepare(`SELECT COUNT(*) as c FROM docket_kpis WHERE status = 'overdue'`).get() as any)?.c || 0;
      } catch {}

      const pendingDecisions = (db.prepare(`SELECT COUNT(*) as c FROM executive_decisions WHERE status IN ('pending_governor', 'under_review')`).get() as any)?.c || 0;

      // 5. Real Critical Alerts built purely from live database records
      const criticalAlerts: Array<{ id: string; severity: 'critical' | 'high' | 'medium'; category: string; title: string; detail: string; targetView: string }> = [];

      const delayedRows = db.prepare(`SELECT id, project_code, title, sub_county, status, COALESCE(verified_progress_percentage, progress_percentage) as prog FROM projects WHERE status IN ('delayed', 'requires_intervention') ORDER BY CASE WHEN status = 'requires_intervention' THEN 0 ELSE 1 END LIMIT 6`).all() as any[];
      for (const dp of delayedRows) {
        criticalAlerts.push({
          id: `alert-proj-${dp.id}`,
          severity: dp.status === 'requires_intervention' ? 'critical' : 'high',
          category: dp.status === 'requires_intervention' ? 'Intervention Required' : 'Project Delay',
          title: `${dp.project_code}: ${dp.title}`,
          detail: `Flagged ${dp.status.replace(/_/g, ' ')} in ${dp.sub_county} at ${dp.prog}% verified completion.`,
          targetView: 'projects',
        });
      }

      const overdueMiles = db.prepare(`
        SELECT m.id, m.title, m.due_date, p.project_code, p.title as project_title
        FROM project_milestones m JOIN projects p ON m.project_id = p.id
        WHERE m.status != 'completed' AND m.due_date < date('now')
        ORDER BY m.due_date ASC LIMIT 5
      `).all() as any[];
      for (const om of overdueMiles) {
        criticalAlerts.push({
          id: `alert-ms-${om.id}`,
          severity: 'high',
          category: 'Overdue Milestone',
          title: `${om.project_code} — ${om.title}`,
          detail: `Target due date ${om.due_date} elapsed on "${om.project_title}".`,
          targetView: 'projects',
        });
      }

      if (openPayrollExceptions > 0) {
        criticalAlerts.push({
          id: 'alert-payroll-exceptions',
          severity: 'critical',
          category: 'Payroll Integrity',
          title: `${openPayrollExceptions} Open Payroll Integrity Exception(s)`,
          detail: `Unresolved payroll or duplicate identity anomalies require Finance/HR clearance.`,
          targetView: 'finance',
        });
      }

      if (citizenOverdue > 0) {
        criticalAlerts.push({
          id: 'alert-citizen-sla',
          severity: 'high',
          category: 'Citizen SLA Breach',
          title: `${citizenOverdue} Overdue Citizen Service Request(s)`,
          detail: `Service cases have exceeded their statutory turnaround deadline.`,
          targetView: 'citizen',
        });
      }

      if (overdueKpis > 0) {
        criticalAlerts.push({
          id: 'alert-kpi-overdue',
          severity: 'medium',
          category: 'KPI Target Overdue',
          title: `${overdueKpis} Overdue Performance KPI(s)`,
          detail: `Docket KPIs have passed their target due date below 100% attainment.`,
          targetView: 'performance',
        });
      }

      // 6. Consolidated Operational & Service Delivery Intelligence (strictly non-PII)
      let operationalIntelligence: any = {};
      try {
        HealthOperationsService.init();
        DocketOperationsService.init();
        ServiceDeliveryEngine.init();

        const healthAnalytics = HealthOperationsService.getAnalytics();
        const sdCountyTotals = ServiceDeliveryEngine.getMetrics();
        const facilitiesByDocket = docketComparisons.map(d => {
          const perf = DocketOperationsService.getDocketPerformanceIntelligence(d.docketId);
          return {
            docketId: d.docketId,
            docketName: d.docketName,
            abbreviation: d.abbreviation,
            facilitiesTotal: perf.facilitiesTotal,
            facilitiesOperational: perf.facilitiesOperational,
            serviceDeliveryTotal: perf.serviceDeliveryTotal,
            serviceDeliveryResolved: perf.serviceDeliveryResolved,
            serviceDeliveryOverdue: perf.serviceDeliveryOverdue,
            serviceDeliveryEscalated: perf.serviceDeliveryEscalated,
            slaCompliancePct: perf.slaCompliancePct,
            avgComplianceScore: perf.avgComplianceScore,
            openCorrectiveActions: perf.openCorrectiveActions,
            lowStockResources: perf.lowStockResources,
          };
        });

        operationalIntelligence = {
          totalFacilities: facilitiesByDocket.reduce((s, d) => s + d.facilitiesTotal, 0),
          operationalFacilities: facilitiesByDocket.reduce((s, d) => s + d.facilitiesOperational, 0),
          overdueCorrectiveActions: facilitiesByDocket.reduce((s, d) => s + d.openCorrectiveActions, 0),
          lowStockResourcesTotal: facilitiesByDocket.reduce((s, d) => s + d.lowStockResources, 0),
          healthFacilityDistribution: healthAnalytics.distribution.bySubCounty,
          medicineAvailabilitySummary: {
            avgEssentialDrugStockPct: healthAnalytics.avgEssentialDrugStockPct,
            inventorySkus: healthAnalytics.inventorySkus,
            totalStockUnits: healthAnalytics.totalStockUnits,
            lowStockAlerts: healthAnalytics.lowStockAlerts,
            expiryAlerts: healthAnalytics.expiryAlerts,
            totalInventoryValueKes: healthAnalytics.totalInventoryValueKes,
          },
          countyServiceDeliveryTotals: sdCountyTotals,
          serviceDeliveryByDocket: facilitiesByDocket,
        };
      } catch (opErr) {
        console.warn('Operational intelligence aggregation warning:', opErr);
      }

      // 6. Status Breakdown, Financial-Year Trajectory & Monthly Trends from DB
      const statusBreakdown = db.prepare(`
        SELECT p.status, COUNT(*) as count
        FROM projects p
        WHERE ${projWhere}
        GROUP BY p.status
        ORDER BY count DESC
      `).all(...projParams) as Array<{ status: string; count: number }>;

      let financialYearTrends: Array<{
        financialYear: string;
        projectCount: number;
        completedProjects: number;
        completionRate: number;
        avgProgress: number;
        budgetAllocated: number;
        expenditureRecorded: number;
        absorptionRate: number;
      }> = [];
      try {
        const fyRows = db.prepare(`SELECT name FROM financial_years ORDER BY start_date ASC`).all() as Array<{ name: string }>;
        const fyNames = Array.from(new Set([
          ...fyRows.map(r => r.name),
          ...((db.prepare(`SELECT DISTINCT financial_year FROM projects WHERE financial_year IS NOT NULL`).all() as Array<{ financial_year: string }>).map(r => r.financial_year)),
        ])).filter(Boolean).sort();

        financialYearTrends = fyNames.map(fy => {
          const pStats = db.prepare(`
            SELECT COUNT(*) as projectCount,
                   SUM(CASE WHEN status IN ('completed', 'handed_over') THEN 1 ELSE 0 END) as completedProjects,
                   COALESCE(AVG(COALESCE(verified_progress_percentage, progress_percentage)), 0) as avgProgress,
                   COALESCE(SUM(budget_allocated), 0) as projectBudget,
                   COALESCE(SUM(expenditure_to_date), 0) as projectExpenditure
            FROM projects p
            WHERE ${projWhere} AND p.financial_year = ?
          `).get(...projParams, fy) as any;

          let fyVoteBudget = 0;
          let fyVoteExp = 0;
          try {
            const bRow = db.prepare(`
              SELECT COALESCE(SUM(current_amount), 0) as b
              FROM budget_allocations
              WHERE financial_year = ? AND status IN ('approved', 'revised')
              ${docketId && docketId !== 'all' ? 'AND docket_id = ?' : ''}
            `).get(...(docketId && docketId !== 'all' ? [fy, docketId] : [fy])) as any;
            const eRow = db.prepare(`
              SELECT COALESCE(SUM(amount), 0) as e
              FROM expenditures
              WHERE financial_year = ? AND status IN ('approved', 'posted')
              ${docketId && docketId !== 'all' ? 'AND docket_id = ?' : ''}
            `).get(...(docketId && docketId !== 'all' ? [fy, docketId] : [fy])) as any;
            fyVoteBudget = bRow?.b || 0;
            fyVoteExp = eRow?.e || 0;
          } catch {}

          const projectCount = pStats?.projectCount || 0;
          const completedProjects = pStats?.completedProjects || 0;
          const budgetAllocated = fyVoteBudget > 0 ? fyVoteBudget : (pStats?.projectBudget || 0);
          const expenditureRecorded = fyVoteExp > 0 ? fyVoteExp : (pStats?.projectExpenditure || 0);
          return {
            financialYear: fy,
            projectCount,
            completedProjects,
            completionRate: projectCount > 0 ? Math.round((completedProjects / projectCount) * 100) : 0,
            avgProgress: Math.round(pStats?.avgProgress || 0),
            budgetAllocated,
            expenditureRecorded,
            absorptionRate: budgetAllocated > 0 ? Math.round((expenditureRecorded / budgetAllocated) * 100) : 0,
          };
        });
      } catch {}

      let monthlyTrends: Array<{
        month: string;
        projectCount: number;
        completedProjects: number;
        completionRate: number;
        avgProgress: number;
        budgetAllocated: number;
        expenditureRecorded: number;
        absorptionRate: number;
      }> = [];
      try {
        const projMonths = db.prepare(`
          SELECT strftime('%Y-%m', p.created_at) as month,
                 COUNT(*) as projectCount,
                 SUM(CASE WHEN p.status IN ('completed', 'handed_over') THEN 1 ELSE 0 END) as completedProjects,
                 COALESCE(AVG(COALESCE(p.verified_progress_percentage, p.progress_percentage)), 0) as avgProgress,
                 COALESCE(SUM(p.budget_allocated), 0) as budgetAllocated,
                 COALESCE(SUM(p.expenditure_to_date), 0) as expenditureRecorded
          FROM projects p
          WHERE ${projWhere} AND p.created_at IS NOT NULL
          GROUP BY strftime('%Y-%m', p.created_at)
          ORDER BY month ASC
          LIMIT 12
        `).all(...projParams) as any[];

        monthlyTrends = projMonths.map(m => {
          const cnt = m.projectCount || 0;
          const comp = m.completedProjects || 0;
          const bud = m.budgetAllocated || 0;
          const exp = m.expenditureRecorded || 0;
          return {
            month: m.month,
            projectCount: cnt,
            completedProjects: comp,
            completionRate: cnt > 0 ? Math.round((comp / cnt) * 100) : 0,
            avgProgress: Math.round(m.avgProgress || 0),
            budgetAllocated: bud,
            expenditureRecorded: exp,
            absorptionRate: bud > 0 ? Math.round((exp / bud) * 100) : 0,
          };
        });
      } catch {}

      const departmentalBudgetUtilization6M = computeDepartmentalBudgetUtilization6Months(db, {
        docketId,
        financialYear,
        startDate: validStart,
        endDate: validEnd,
        projWhere,
        projParams,
      });

      const multiGranularityTrends = computeMultiGranularityTrends(db, {
        granularity: parsedGranularity,
        docketId,
        financialYear,
        startDate: validStart,
        endDate: validEnd,
        projWhere,
        projParams,
      });

      const performanceHeatmaps = computePerformanceHeatmaps(db, {
        financialYear,
        status,
        category,
        startDate: validStart,
        endDate: validEnd,
      });

      res.json({
        generatedAt: new Date().toISOString(),
        actor: { name: req.user!.full_name, role: req.user!.role, designation: req.user!.designation },
        overview: {
          totalProjects: projectStats?.total || 0,
          ongoingProjects: projectStats?.ongoing || 0,
          completedProjects: projectStats?.completed || 0,
          delayedProjects: projectStats?.delayed || 0,
          requiresInterventionProjects: projectStats?.requires_intervention || 0,
          pendingProjectApprovals: projectStats?.pending_approval || 0,
          avgPhysicalProgress: Math.round(projectStats?.avg_physical_progress || 0),
          avgFinancialProgress: Math.round(projectStats?.avg_financial_progress || 0),
          approvedBudget: financeStats.approvedBudget > 0 ? financeStats.approvedBudget : (projectStats?.project_budget || 0),
          postedExpenditure: financeStats.postedExpenditure > 0 ? financeStats.postedExpenditure : (projectStats?.project_expenditure || 0),
          activeCommitments: financeStats.activeCommitments,
          revenueCollected: financeStats.revenueCollected,
          revenueTarget: financeStats.revenueTarget,
          absorptionRate:
            (financeStats.approvedBudget || projectStats?.project_budget) > 0
              ? Math.round(((financeStats.postedExpenditure || projectStats?.project_expenditure) / (financeStats.approvedBudget || projectStats?.project_budget)) * 100)
              : 0,
          activeStaffCount: staffCount,
          openPayrollExceptions,
          citizenOpenRequests: citizenOpen,
          citizenOverdueRequests: citizenOverdue,
          activeComplaints: complaintsActive,
          mappedSpatialFeatures: spatialAssets,
          pendingExecutiveDecisions: pendingDecisions,
          pendingWorkflowDocuments: pendingDocs,
          overdueKpis,
        },
        docketComparisons,
        statusBreakdown,
        financialYearTrends,
        monthlyTrends,
        departmentalBudgetUtilization6M,
        multiGranularityTrends,
        previousPeriodComparison: multiGranularityTrends.previousPeriodComparison,
        performanceHeatmaps,
        docketStatusStack: performanceHeatmaps.docketStatusStack,
        criticalAlerts,
        operationalIntelligence,
      });
    } catch (err: any) {
      console.error('Executive command intelligence error:', err);
      res.status(500).json({ error: err.message || 'Failed to compute executive command intelligence' });
    }
  }
);

/**
 * Sanitized Non-PII Cross-Docket Operational Drilldown for Governor & Deputy Governor.
 * Masks privacy_restricted beneficiary/social welfare details and returns zero individual patient records.
 */
executiveRouter.get(
  '/executive/docket-drilldown/:docketId',
  authenticate,
  requireRole('governor', 'deputy_governor'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const db = getDb();
      const { docketId } = req.params;
      const docket = db.prepare('SELECT id, name, abbreviation, description, status FROM dockets WHERE id = ?').get(docketId) as any;
      if (!docket) {
        return res.status(404).json({ error: 'Docket not found.' });
      }

      const performance = DocketOperationsService.getDocketPerformanceIntelligence(docketId);
      const catalog = getCatalogForDocket(docketId);
      const facilities = docketId === 'health-services'
        ? HealthOperationsService.listFacilities()
        : DocketOperationsService.listFacilities(docketId);

      const resourcesSummary = docketId === 'health-services'
        ? (() => {
            const inv = HealthOperationsService.listInventory();
            return {
              totalItems: inv.length,
              totalUnits: inv.reduce((s, i) => s + i.current_quantity, 0),
              lowStockCount: inv.filter(i => i.is_low_stock).length,
              expiryAlertCount: inv.filter(i => i.is_expiring_soon || i.is_expired).length,
              totalValueKes: inv.reduce((s, i) => s + i.stock_value_kes, 0),
              topAlerts: inv.filter(i => i.is_low_stock || i.is_expiring_soon || i.is_expired).slice(0, 8),
            };
          })()
        : (() => {
            const resList = DocketOperationsService.listResources(docketId);
            return {
              totalItems: resList.length,
              totalUnits: resList.reduce((s, r) => s + r.current_quantity, 0),
              lowStockCount: resList.filter(r => r.is_low_stock).length,
              expiryAlertCount: 0,
              totalValueKes: resList.reduce((s, r) => s + r.total_value_kes, 0),
              topAlerts: resList.filter(r => r.is_low_stock).slice(0, 8),
            };
          })();

      const registerSummaries = catalog.registers.map(reg => {
        const entries = DocketOperationsService.listRegisterEntries(docketId, reg.key, { maskPrivacy: true });
        return {
          registerKey: reg.key,
          title: reg.title,
          privacyRestricted: Boolean(reg.privacyRestricted),
          entryCount: entries.length,
          recentEntries: entries.slice(0, 6),
        };
      });

      const inspections = docketId === 'health-services'
        ? HealthOperationsService.listInspections()
        : DocketOperationsService.listOperationalInspections(docketId);

      const serviceDelivery = ServiceDeliveryEngine.listRecords({ docketId });
      const serviceDeliveryMetrics = ServiceDeliveryEngine.getMetrics(docketId);

      const healthAggregateStats = docketId === 'health-services'
        ? HealthOperationsService.getAnalytics()
        : null;

      res.json({
        generatedAt: new Date().toISOString(),
        privacyNotice: 'Executive oversight drilldown: individual patient, beneficiary, and confidential HR personal identifiers are redacted.',
        docket,
        performance,
        facilities,
        resourcesSummary,
        registerSummaries,
        inspections: (inspections as any[]).slice(0, 10),
        serviceDeliveryMetrics,
        serviceDelivery: serviceDelivery.slice(0, 15),
        healthAggregateStats,
      });
    } catch (err: any) {
      console.error('Executive docket drilldown error:', err);
      res.status(500).json({ error: err.message || 'Failed to compute executive docket drilldown.' });
    }
  }
);
