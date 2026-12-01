import { Router } from 'express';
import { db } from '../db';
import { authenticate, AuthenticatedRequest, requireRole, isDocketIsolatedUser } from '../auth';
import {
  computeDepartmentalBudgetUtilization6Months,
  computeMultiGranularityTrends,
  computePerformanceHeatmaps,
  isValidIsoDate,
  parseTrendGranularity,
} from '../utils/budgetTrends';

export const metricsRouter = Router();

// Governor's Executive Metrics & Consolidated Oversight
// Exclusively restricted to H.E. The Governor
metricsRouter.get('/metrics/executive-summary', authenticate, requireRole('governor'), (req: AuthenticatedRequest, res) => {
  const { docketId, financialYear, status, subCounty, startDate, endDate, granularity } = req.query as {
    docketId?: string;
    financialYear?: string;
    status?: string;
    subCounty?: string;
    startDate?: string;
    endDate?: string;
    granularity?: string;
  };
  const validStart = isValidIsoDate(startDate) ? startDate.trim() : undefined;
  const validEnd = isValidIsoDate(endDate) ? endDate.trim() : undefined;
  const parsedGranularity = parseTrendGranularity(granularity);

  // Build filter clause for projects query
  const conditions: string[] = ['1=1'];
  const params: any[] = [];

  if (validStart) {
    conditions.push(`date(COALESCE(NULLIF(p.start_date, ''), p.created_at)) >= ?`);
    params.push(validStart);
  }
  if (validEnd) {
    conditions.push(`date(COALESCE(NULLIF(p.start_date, ''), p.created_at)) <= ?`);
    params.push(validEnd);
  }

  // CECM restriction: If CECM, limit to their assigned docket if set
  if (isDocketIsolatedUser(req.user) && req.user?.docket_id) {
    conditions.push('p.docket_id = ?');
    params.push(req.user.docket_id);
  } else if (docketId && docketId !== 'all') {
    conditions.push('p.docket_id = ?');
    params.push(docketId);
  }

  if (financialYear && financialYear !== 'all') {
    conditions.push('p.financial_year = ?');
    params.push(financialYear);
  }

  if (status && status !== 'all') {
    conditions.push('p.status = ?');
    params.push(status);
  }

  if (subCounty && subCounty !== 'all') {
    conditions.push('p.sub_county = ?');
    params.push(subCounty);
  }

  const whereClause = conditions.join(' AND ');

  // 1. KPI Cards Queries
  const kpiQuery = `
    SELECT
      COUNT(*) as total_projects,
      SUM(CASE WHEN status = 'ongoing' THEN 1 ELSE 0 END) as ongoing_projects,
      SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed_projects,
      SUM(CASE WHEN status = 'delayed' THEN 1 ELSE 0 END) as delayed_projects,
      SUM(CASE WHEN approval_status = 'pending_approval' THEN 1 ELSE 0 END) as awaiting_approval,
      COALESCE(SUM(budget_allocated), 0) as total_budget,
      COALESCE(SUM(expenditure_to_date), 0) as total_expenditure
    FROM projects p
    WHERE ${whereClause}
  `;
  const kpiRow = db.prepare(kpiQuery).get(...params) as any;

  // Pending Executive Decisions
  const pendingDecisionsStmt = db.prepare(`
    SELECT COUNT(*) as count FROM executive_decisions
    WHERE status = 'pending_governor'
    ${docketId && docketId !== 'all' ? 'AND docket_id = ?' : ''}
  `);
  const pendingDecisionsRow = (docketId && docketId !== 'all'
    ? pendingDecisionsStmt.get(docketId)
    : db.prepare("SELECT COUNT(*) as count FROM executive_decisions WHERE status = 'pending_governor'").get()) as any;

  // 2. Status Distribution
  const statusDistQuery = `
    SELECT status, COUNT(*) as count
    FROM projects p
    WHERE ${whereClause}
    GROUP BY status
  `;
  const statusDist = db.prepare(statusDistQuery).all(...params) as any[];

  // 3. Project counts and financial totals by docket
  const docketDistQuery = `
    SELECT d.id as docket_id, d.name, d.abbreviation,
           COUNT(p.id) as project_count,
           COALESCE(SUM(p.budget_allocated), 0) as total_budget,
           COALESCE(SUM(p.expenditure_to_date), 0) as total_expenditure
    FROM dockets d
    LEFT JOIN projects p ON d.id = p.docket_id AND ${whereClause.replace(/p\./g, 'p.')}
    GROUP BY d.id, d.name, d.abbreviation
    ORDER BY project_count DESC, d.name ASC
  `;
  const docketDist = db.prepare(docketDistQuery).all(...params) as any[];

  // 4. Projects by Financial Year
  const fyDistQuery = `
    SELECT financial_year,
           COUNT(*) as project_count,
           COALESCE(SUM(budget_allocated), 0) as budget,
           COALESCE(SUM(expenditure_to_date), 0) as expenditure
    FROM projects p
    WHERE ${whereClause}
    GROUP BY financial_year
    ORDER BY financial_year ASC
  `;
  const fyDist = db.prepare(fyDistQuery).all(...params) as any[];

  // 5. Project Distribution by Sub-County & Wards
  const subcountyDistQuery = `
    SELECT sub_county, ward, COUNT(*) as count,
           COALESCE(SUM(budget_allocated), 0) as budget
    FROM projects p
    WHERE ${whereClause}
    GROUP BY sub_county, ward
    ORDER BY sub_county ASC, count DESC
  `;
  const subcountyDist = db.prepare(subcountyDistQuery).all(...params) as any[];

  // Overdue Project Milestones
  const overdueMilestonesQuery = `
    SELECT m.id, m.title as milestone_title, m.due_date, m.status,
           p.id as project_id, p.title as project_title, p.project_code,
           d.name as docket_name, d.abbreviation as docket_abbreviation
    FROM project_milestones m
    JOIN projects p ON m.project_id = p.id
    JOIN dockets d ON p.docket_id = d.id
    WHERE m.status != 'completed' AND m.due_date < date('now')
    ${docketId && docketId !== 'all' ? 'AND p.docket_id = ?' : ''}
    ORDER BY m.due_date ASC
    LIMIT 10
  `;
  const overdueMilestones = (docketId && docketId !== 'all'
    ? db.prepare(overdueMilestonesQuery).all(docketId)
    : db.prepare(overdueMilestonesQuery).all()) as any[];

  // Phase 3 Operational Counts
  const openIssuesRow = db.prepare(`
    SELECT COUNT(*) as count FROM infrastructure_issues
    WHERE status IN ('reported', 'under_investigation', 'work_in_progress')
    ${docketId && docketId !== 'all' ? 'AND docket_id = ?' : ''}
  `).get(...(docketId && docketId !== 'all' ? [docketId] : [])) as any;

  const pendingActionsRow = db.prepare(`
    SELECT COUNT(*) as count FROM executive_actions
    WHERE status IN ('pending', 'in_progress', 'overdue')
    ${docketId && docketId !== 'all' ? 'AND docket_id = ?' : ''}
  `).get(...(docketId && docketId !== 'all' ? [docketId] : [])) as any;

  const correctiveActionsRow = db.prepare(`
    SELECT COUNT(*) as count FROM corrective_actions
    WHERE status IN ('pending', 'in_progress')
    ${docketId && docketId !== 'all' ? 'AND docket_id = ?' : ''}
  `).get(...(docketId && docketId !== 'all' ? [docketId] : [])) as any;

  const totalInspectionsRow = db.prepare(`
    SELECT COUNT(*) as count FROM inspections i
    JOIN projects p ON i.project_id = p.id
    WHERE 1=1 ${docketId && docketId !== 'all' ? 'AND p.docket_id = ?' : ''}
  `).get(...(docketId && docketId !== 'all' ? [docketId] : [])) as any;

  // 6. Detailed GIS Located Projects (for direct rendering on 2D GIS and 3D Terrain)
  const gisProjectsQuery = `
    SELECT p.id, p.project_code, p.title, p.docket_id, p.sub_county, p.ward,
           p.budget_allocated, p.expenditure_to_date, p.status, p.progress_percentage,
           p.latitude, p.longitude, p.elevation_asl, p.location_verified,
           d.name as docket_name, d.abbreviation as docket_abbreviation
    FROM projects p
    JOIN dockets d ON p.docket_id = d.id
    WHERE ${whereClause} AND p.latitude IS NOT NULL AND p.longitude IS NOT NULL
    ORDER BY p.created_at DESC
  `;
  const gisProjects = db.prepare(gisProjectsQuery).all(...params) as any[];

  // 7. Delayed Projects and Exception Indicators
  const delayedProjectsQuery = `
    SELECT p.id, p.project_code, p.title, p.docket_id, p.sub_county, p.ward,
           p.budget_allocated, p.expenditure_to_date, p.status, p.progress_percentage,
           p.expected_end_date, d.name as docket_name
    FROM projects p
    JOIN dockets d ON p.docket_id = d.id
    WHERE (p.status = 'delayed' OR p.id IN (
      SELECT project_id FROM project_milestones WHERE status != 'completed' AND due_date < date('now')
    )) ${docketId && docketId !== 'all' ? 'AND p.docket_id = ?' : ''}
    ORDER BY p.progress_percentage ASC
    LIMIT 15
  `;
  const delayedProjects = (docketId && docketId !== 'all'
    ? db.prepare(delayedProjectsQuery).all(docketId)
    : db.prepare(delayedProjectsQuery).all()) as any[];

  // 8. Monthly Trends for Time Series (Progress reports & expenditure updates)
  const monthlyTrendsQuery = `
    SELECT strftime('%Y-%m', created_at) as month,
           COUNT(*) as reports_count,
           COALESCE(AVG(progress_percentage), 0) as avg_progress,
           COALESCE(SUM(expenditure_to_date), 0) as total_expenditure
    FROM projects p
    WHERE ${whereClause}
    GROUP BY strftime('%Y-%m', created_at)
    ORDER BY month ASC
    LIMIT 12
  `;
  const timeSeriesTrends = db.prepare(monthlyTrendsQuery).all(...params) as any[];

  // 9. Departmental Performance & Absorption Rate
  const docketPerformance = docketDist.map(d => ({
    ...d,
    absorptionRate: d.total_budget > 0 ? Math.round((d.total_expenditure / d.total_budget) * 100) : 0,
    activeCount: d.project_count
  }));

  // 10. Sankey Flow Generation (Treasury -> Dockets -> Projects)
  const sankeyNodes: { id: string; name: string; category: string }[] = [
    { id: 'treasury', name: 'County Treasury (Exchequer & Equitable Share)', category: 'treasury' }
  ];
  const sankeyLinks: { source: string; target: string; value: number }[] = [];

  docketDist.forEach(d => {
    if (d.total_budget > 0 || d.project_count > 0) {
      sankeyNodes.push({ id: `docket-${d.docket_id}`, name: d.name, category: 'docket' });
      sankeyLinks.push({
        source: 'treasury',
        target: `docket-${d.docket_id}`,
        value: d.total_budget > 0 ? d.total_budget : d.project_count * 1000000
      });
    }
  });

  const effectiveDocketFilter =
    isDocketIsolatedUser(req.user) && req.user?.docket_id ? req.user.docket_id : docketId;

  const departmentalBudgetUtilization6M = computeDepartmentalBudgetUtilization6Months(db, {
    docketId: effectiveDocketFilter,
    financialYear,
    startDate: validStart,
    endDate: validEnd,
    projWhere: whereClause,
    projParams: params,
  });

  const multiGranularityTrends = computeMultiGranularityTrends(db, {
    granularity: parsedGranularity,
    docketId: effectiveDocketFilter,
    financialYear,
    startDate: validStart,
    endDate: validEnd,
    projWhere: whereClause,
    projParams: params,
  });

  const performanceHeatmaps = computePerformanceHeatmaps(db, {
    financialYear,
    status,
    startDate: validStart,
    endDate: validEnd,
  });

  res.json({
    kpis: {
      totalProjects: kpiRow.total_projects || 0,
      ongoingProjects: kpiRow.ongoing_projects || 0,
      completedProjects: kpiRow.completed_projects || 0,
      delayedProjects: kpiRow.delayed_projects || 0,
      awaitingApproval: kpiRow.awaiting_approval || 0,
      totalBudget: kpiRow.total_budget || 0,
      totalExpenditure: kpiRow.total_expenditure || 0,
      pendingDecisions: pendingDecisionsRow?.count || 0,
      openInfrastructureIssues: openIssuesRow?.count || 0,
      pendingExecutiveActions: pendingActionsRow?.count || 0,
      unresolvedCorrectiveActions: correctiveActionsRow?.count || 0,
      totalInspections: totalInspectionsRow?.count || 0,
      absorptionRate: kpiRow.total_budget > 0
        ? Math.round((kpiRow.total_expenditure / kpiRow.total_budget) * 100)
        : 0,
    },
    statusDistribution: statusDist,
    docketDistribution: docketDist,
    docketPerformance,
    financialYearDistribution: fyDist,
    subCountyDistribution: subcountyDist,
    overdueMilestones,
    delayedProjects,
    gisProjects,
    timeSeriesTrends,
    departmentalBudgetUtilization6M,
    multiGranularityTrends,
    previousPeriodComparison: multiGranularityTrends.previousPeriodComparison,
    performanceHeatmaps,
    docketStatusStack: performanceHeatmaps.docketStatusStack,
    sankeyData: { nodes: sankeyNodes, links: sankeyLinks },
    hasData: (kpiRow.total_projects || 0) > 0,
  });
});
