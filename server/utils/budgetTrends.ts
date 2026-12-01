import type { DatabaseSync } from 'node:sqlite';

export interface Department6MonthSeriesMeta {
  docketId: string;
  abbreviation: string;
  docketName: string;
  budgetAllocated: number;
  total6MonthSpend: number;
  latestCumulativePct: number;
}

export interface DepartmentMonthlyPointMetrics {
  abbreviation: string;
  docketName: string;
  budgetAllocated: number;
  monthlySpend: number;
  cumulativeSpend: number;
  monthlyUtilizationPct: number;
  cumulativeUtilizationPct: number;
}

export interface DepartmentalBudgetUtilization6MonthPoint {
  month: string; // YYYY-MM
  label: string; // e.g. "Jun '26"
  totalMonthlySpend: number;
  totalCumulativeSpend: number;
  totalBudget: number;
  countyMonthlyUtilizationPct: number;
  countyCumulativeUtilizationPct: number;
  departments: Record<string, DepartmentMonthlyPointMetrics>;
}

export interface DepartmentalBudgetUtilization6MonthsResult {
  months: DepartmentalBudgetUtilization6MonthPoint[];
  dockets: Department6MonthSeriesMeta[];
  hasPostedSpending: boolean;
  total6MonthSpend: number;
  startDate?: string;
  endDate?: string;
  peakMonth: {
    month: string;
    label: string;
    spend: number;
    utilizationPct: number;
  } | null;
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidIsoDate(val?: string | null): val is string {
  return Boolean(val && ISO_DATE_RE.test(val.trim()));
}

export function buildTrailing6Months(referenceDate = new Date()): Array<{ month: string; label: string }> {
  const result: Array<{ month: string; label: string }> = [];
  const baseYear = referenceDate.getFullYear();
  const baseMonthIndex = referenceDate.getMonth();

  for (let offset = 5; offset >= 0; offset--) {
    const d = new Date(baseYear, baseMonthIndex - offset, 1);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const month = `${yyyy}-${mm}`;
    const label = `${MONTH_NAMES[d.getMonth()]} '${String(yyyy).slice(2)}`;
    result.push({ month, label });
  }
  return result;
}

export function buildMonthBucketsForRange(
  startDate?: string | null,
  endDate?: string | null
): Array<{ month: string; label: string }> {
  if (!isValidIsoDate(startDate) && !isValidIsoDate(endDate)) {
    return buildTrailing6Months();
  }

  const now = new Date();
  const fallbackStart = new Date(now.getFullYear(), now.getMonth() - 5, 1);
  const startParts = isValidIsoDate(startDate)
    ? startDate.split('-').map(Number)
    : [fallbackStart.getFullYear(), fallbackStart.getMonth() + 1, 1];
  const endParts = isValidIsoDate(endDate)
    ? endDate.split('-').map(Number)
    : [now.getFullYear(), now.getMonth() + 1, 1];

  let curYear = startParts[0];
  let curMonth = startParts[1] - 1; // 0..11
  const endYear = endParts[0];
  const endMonth = endParts[1] - 1;

  if (curYear > endYear || (curYear === endYear && curMonth > endMonth)) {
    return buildTrailing6Months();
  }

  const buckets: Array<{ month: string; label: string }> = [];
  let guard = 0;
  while ((curYear < endYear || (curYear === endYear && curMonth <= endMonth)) && guard < 24) {
    const mm = String(curMonth + 1).padStart(2, '0');
    buckets.push({
      month: `${curYear}-${mm}`,
      label: `${MONTH_NAMES[curMonth]} '${String(curYear).slice(2)}`,
    });
    curMonth++;
    if (curMonth >= 12) {
      curMonth = 0;
      curYear++;
    }
    guard++;
  }

  return buckets.length > 0 ? buckets : buildTrailing6Months();
}

export function computeDepartmentalBudgetUtilization6Months(
  db: DatabaseSync,
  options: {
    docketId?: string;
    financialYear?: string;
    startDate?: string;
    endDate?: string;
    projWhere?: string;
    projParams?: any[];
  } = {}
): DepartmentalBudgetUtilization6MonthsResult {
  const {
    docketId,
    financialYear,
    startDate,
    endDate,
    projWhere = '1=1',
    projParams = [],
  } = options;

  const validStart = isValidIsoDate(startDate) ? startDate.trim() : undefined;
  const validEnd = isValidIsoDate(endDate) ? endDate.trim() : undefined;
  const monthBuckets = buildMonthBucketsForRange(validStart, validEnd);
  const firstMonth = monthBuckets[0].month;

  const docketFilterSql = docketId && docketId !== 'all' ? 'WHERE id = ?' : '';
  const dockets = (
    docketId && docketId !== 'all'
      ? db.prepare(`SELECT id, name, abbreviation FROM dockets ${docketFilterSql} ORDER BY name ASC`).all(docketId)
      : db.prepare(`SELECT id, name, abbreviation FROM dockets ORDER BY name ASC`).all()
  ) as Array<{ id: string; name: string; abbreviation: string }>;

  const fyParam = financialYear && financialYear !== 'all' ? financialYear : null;

  // Preload vote budgets per docket
  const voteBudgetByDocket = new Map<string, number>();
  const expByDocketMonth = new Map<string, Map<string, number>>();
  const priorExpByDocket = new Map<string, number>();

  try {
    const allocRows = db
      .prepare(
        `SELECT docket_id, COALESCE(SUM(current_amount), 0) as total
         FROM budget_allocations
         WHERE status IN ('approved', 'revised')
         ${fyParam ? 'AND financial_year = ?' : ''}
         GROUP BY docket_id`
      )
      .all(...(fyParam ? [fyParam] : [])) as Array<{ docket_id: string; total: number }>;

    for (const r of allocRows) {
      voteBudgetByDocket.set(r.docket_id, Number(r.total || 0));
    }
  } catch {}

  try {
    const expConds: string[] = [`status IN ('approved', 'posted')`];
    const expParams: any[] = [];
    if (fyParam) {
      expConds.push('financial_year = ?');
      expParams.push(fyParam);
    }
    if (validStart) {
      expConds.push(`date(COALESCE(NULLIF(transaction_date, ''), created_at)) >= ?`);
      expParams.push(validStart);
    }
    if (validEnd) {
      expConds.push(`date(COALESCE(NULLIF(transaction_date, ''), created_at)) <= ?`);
      expParams.push(validEnd);
    }

    const expRows = db
      .prepare(
        `SELECT docket_id,
                strftime('%Y-%m', COALESCE(NULLIF(transaction_date, ''), created_at)) as ym,
                COALESCE(SUM(amount), 0) as total
         FROM expenditures
         WHERE ${expConds.join(' AND ')}
         GROUP BY docket_id, ym`
      )
      .all(...expParams) as Array<{ docket_id: string; ym: string; total: number }>;

    for (const r of expRows) {
      if (!r.ym) continue;
      if (r.ym < firstMonth) {
        priorExpByDocket.set(r.docket_id, (priorExpByDocket.get(r.docket_id) || 0) + Number(r.total || 0));
      } else {
        if (!expByDocketMonth.has(r.docket_id)) expByDocketMonth.set(r.docket_id, new Map());
        const mMap = expByDocketMonth.get(r.docket_id)!;
        mMap.set(r.ym, (mMap.get(r.ym) || 0) + Number(r.total || 0));
      }
    }
  } catch {}

  // Project-level budget & fallback expenditure (if a docket has project expenditures without finance vouchers)
  const projBudgetByDocket = new Map<string, number>();
  const projExpByDocketMonth = new Map<string, Map<string, number>>();
  const priorProjExpByDocket = new Map<string, number>();

  try {
    const projRows = db
      .prepare(
        `SELECT p.docket_id,
                COALESCE(SUM(p.budget_allocated), 0) as budgetTotal
         FROM projects p
         WHERE ${projWhere}
         GROUP BY p.docket_id`
      )
      .all(...projParams) as Array<{ docket_id: string; budgetTotal: number }>;

    for (const r of projRows) {
      projBudgetByDocket.set(r.docket_id, Number(r.budgetTotal || 0));
    }

    const projSpendRows = db
      .prepare(
        `SELECT p.docket_id,
                strftime('%Y-%m', COALESCE(NULLIF(p.updated_at, ''), p.created_at)) as ym,
                COALESCE(SUM(p.expenditure_to_date), 0) as spendTotal
         FROM projects p
         WHERE ${projWhere} AND p.expenditure_to_date > 0
         GROUP BY p.docket_id, ym`
      )
      .all(...projParams) as Array<{ docket_id: string; ym: string; spendTotal: number }>;

    for (const r of projSpendRows) {
      if (!r.ym) continue;
      if (r.ym < firstMonth) {
        priorProjExpByDocket.set(r.docket_id, (priorProjExpByDocket.get(r.docket_id) || 0) + Number(r.spendTotal || 0));
      } else {
        if (!projExpByDocketMonth.has(r.docket_id)) projExpByDocketMonth.set(r.docket_id, new Map());
        const mMap = projExpByDocketMonth.get(r.docket_id)!;
        mMap.set(r.ym, (mMap.get(r.ym) || 0) + Number(r.spendTotal || 0));
      }
    }
  } catch {}

  const docketMetaMap = new Map<
    string,
    {
      docketId: string;
      abbreviation: string;
      docketName: string;
      budgetAllocated: number;
      useVoteExp: boolean;
      runningSpend: number;
      total6MonthSpend: number;
    }
  >();

  let totalCountyBudget = 0;

  for (const d of dockets) {
    const voteBudget = voteBudgetByDocket.get(d.id) || 0;
    const projBudget = projBudgetByDocket.get(d.id) || 0;
    const budgetAllocated = voteBudget > 0 ? voteBudget : projBudget;
    totalCountyBudget += budgetAllocated;

    const hasVoteExp = expByDocketMonth.has(d.id) || (priorExpByDocket.get(d.id) || 0) > 0;
    const initialPrior = hasVoteExp ? (priorExpByDocket.get(d.id) || 0) : (priorProjExpByDocket.get(d.id) || 0);

    docketMetaMap.set(d.id, {
      docketId: d.id,
      abbreviation: d.abbreviation || d.name.slice(0, 6),
      docketName: d.name,
      budgetAllocated,
      useVoteExp: hasVoteExp,
      runningSpend: initialPrior,
      total6MonthSpend: 0,
    });
  }

  let total6MonthSpendAll = 0;
  let peakMonth: DepartmentalBudgetUtilization6MonthsResult['peakMonth'] = null;

  const months: DepartmentalBudgetUtilization6MonthPoint[] = monthBuckets.map(({ month, label }) => {
    let totalMonthlySpend = 0;
    let totalCumulativeSpend = 0;
    const departments: Record<string, DepartmentMonthlyPointMetrics> = {};

    for (const d of dockets) {
      const meta = docketMetaMap.get(d.id)!;
      const sourceMap = meta.useVoteExp ? expByDocketMonth.get(d.id) : projExpByDocketMonth.get(d.id);
      const monthlySpend = sourceMap?.get(month) || 0;
      meta.runningSpend += monthlySpend;
      meta.total6MonthSpend += monthlySpend;

      totalMonthlySpend += monthlySpend;
      totalCumulativeSpend += meta.runningSpend;

      const monthlyUtilizationPct =
        meta.budgetAllocated > 0 ? Number(((monthlySpend / meta.budgetAllocated) * 100).toFixed(1)) : 0;
      const cumulativeUtilizationPct =
        meta.budgetAllocated > 0 ? Number(((meta.runningSpend / meta.budgetAllocated) * 100).toFixed(1)) : 0;

      departments[d.id] = {
        abbreviation: meta.abbreviation,
        docketName: meta.docketName,
        budgetAllocated: meta.budgetAllocated,
        monthlySpend,
        cumulativeSpend: meta.runningSpend,
        monthlyUtilizationPct,
        cumulativeUtilizationPct,
      };
    }

    total6MonthSpendAll += totalMonthlySpend;

    const countyMonthlyUtilizationPct =
      totalCountyBudget > 0 ? Number(((totalMonthlySpend / totalCountyBudget) * 100).toFixed(1)) : 0;
    const countyCumulativeUtilizationPct =
      totalCountyBudget > 0 ? Number(((totalCumulativeSpend / totalCountyBudget) * 100).toFixed(1)) : 0;

    if (totalMonthlySpend > 0 && (!peakMonth || totalMonthlySpend > peakMonth.spend)) {
      peakMonth = {
        month,
        label,
        spend: totalMonthlySpend,
        utilizationPct: countyMonthlyUtilizationPct,
      };
    }

    return {
      month,
      label,
      totalMonthlySpend,
      totalCumulativeSpend,
      totalBudget: totalCountyBudget,
      countyMonthlyUtilizationPct,
      countyCumulativeUtilizationPct,
      departments,
    };
  });

  const docketList: Department6MonthSeriesMeta[] = dockets.map(d => {
    const meta = docketMetaMap.get(d.id)!;
    const lastMonthPoint = months[months.length - 1]?.departments[d.id];
    return {
      docketId: meta.docketId,
      abbreviation: meta.abbreviation,
      docketName: meta.docketName,
      budgetAllocated: meta.budgetAllocated,
      total6MonthSpend: meta.total6MonthSpend,
      latestCumulativePct: lastMonthPoint?.cumulativeUtilizationPct || 0,
    };
  });

  return {
    months,
    dockets: docketList,
    hasPostedSpending: total6MonthSpendAll > 0 || months.some(m => m.totalCumulativeSpend > 0),
    total6MonthSpend: total6MonthSpendAll,
    startDate: validStart,
    endDate: validEnd,
    peakMonth,
  };
}

export type TrendGranularity = 'daily' | 'monthly' | 'quarterly' | 'annual';

export function parseTrendGranularity(raw?: string | null): TrendGranularity {
  if (raw === 'daily' || raw === 'monthly' || raw === 'quarterly' || raw === 'annual') {
    return raw;
  }
  return 'monthly';
}

export interface GranularityTrendPoint {
  key: string;
  label: string;
  projectCount: number;
  completedProjects: number;
  completionRate: number;
  avgProgress: number;
  budgetAllocated: number;
  expenditureRecorded: number;
  absorptionRate: number;
  progressUpdatesCount: number;
  operationalEventsCount: number;
}

export interface PreviousPeriodComparison {
  periodLabel: string;
  previousLabel: string;
  hasPreviousBaseline: boolean;
  projectsCurrent: number;
  projectsPrevious: number;
  projectsDelta: number;
  projectsDeltaPct: number | null;
  completedCurrent: number;
  completedPrevious: number;
  completedDelta: number;
  expenditureCurrent: number;
  expenditurePrevious: number;
  expenditureDelta: number;
  expenditureDeltaPct: number | null;
  avgProgressCurrent: number;
  avgProgressPrevious: number;
  avgProgressDelta: number;
}

export interface MultiGranularityTrendsResult {
  granularity: TrendGranularity;
  daily: GranularityTrendPoint[];
  monthly: GranularityTrendPoint[];
  quarterly: GranularityTrendPoint[];
  annual: GranularityTrendPoint[];
  previousPeriodComparison: PreviousPeriodComparison;
}

const OFFICIAL_SUB_COUNTIES = ['Keiyo North', 'Keiyo South', 'Marakwet East', 'Marakwet West'] as const;

const OFFICIAL_WARDS_BY_SUBCOUNTY: Record<string, string[]> = {
  'Keiyo North': ['Emsoo', 'Kamariny', 'Kapchemutwa', 'Tambach'],
  'Keiyo South': ['Chepkorio', 'Kabiemit', 'Kaptarakwa', 'Metkei', 'Soy North', 'Soy South'],
  'Marakwet East': ['Embobut / Embolot', 'Endo', 'Kapyego', 'Sambirir'],
  'Marakwet West': ['Arror', 'Cherang\'any / Chebororwa', 'Kapsowar', 'Lelan', 'Moiben / Kuserwo', 'Sengwer'],
};

function buildRecentDays(daysCount = 14, endDateStr?: string): Array<{ key: string; label: string }> {
  const end = isValidIsoDate(endDateStr) ? new Date(`${endDateStr}T00:00:00`) : new Date();
  const list: Array<{ key: string; label: string }> = [];
  for (let i = daysCount - 1; i >= 0; i--) {
    const d = new Date(end);
    d.setDate(end.getDate() - i);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    list.push({
      key: `${yyyy}-${mm}-${dd}`,
      label: `${MONTH_NAMES[d.getMonth()]} ${dd}`,
    });
  }
  return list;
}

function buildRecentQuarters(refDate = new Date()): Array<{ key: string; label: string }> {
  const curQ = Math.floor(refDate.getMonth() / 3) + 1;
  const curY = refDate.getFullYear();
  const list: Array<{ key: string; label: string }> = [];
  for (let i = 5; i >= 0; i--) {
    let q = curQ - i;
    let y = curY;
    while (q <= 0) {
      q += 4;
      y -= 1;
    }
    const key = `${y}-Q${q}`;
    list.push({ key, label: `Q${q} '${String(y).slice(2)}` });
  }
  return list;
}

function toQuarterKey(isoDate?: string | null): string | null {
  if (!isoDate || isoDate.length < 7) return null;
  const y = Number(isoDate.slice(0, 4));
  const m = Number(isoDate.slice(5, 7));
  if (!Number.isFinite(y) || !Number.isFinite(m) || m < 1 || m > 12) return null;
  const q = Math.floor((m - 1) / 3) + 1;
  return `${y}-Q${q}`;
}

export function computeMultiGranularityTrends(
  db: DatabaseSync,
  options: {
    granularity?: TrendGranularity;
    docketId?: string;
    financialYear?: string;
    startDate?: string;
    endDate?: string;
    projWhere?: string;
    projParams?: Array<string | number>;
  } = {}
): MultiGranularityTrendsResult {
  const {
    granularity = 'monthly',
    docketId,
    financialYear,
    startDate,
    endDate,
    projWhere = '1=1',
    projParams = [],
  } = options;

  const validStart = isValidIsoDate(startDate) ? startDate.trim() : undefined;
  const validEnd = isValidIsoDate(endDate) ? endDate.trim() : undefined;
  const safeDocket = docketId && docketId !== 'all' ? docketId : null;
  const safeFy = financialYear && financialYear !== 'all' ? financialYear : null;

  // Fetch filtered projects once for clean in-memory bucketing across daily/monthly/quarterly/annual
  const projRows = db.prepare(`
    SELECT p.id, p.docket_id, p.status, p.financial_year,
           COALESCE(p.verified_progress_percentage, p.progress_percentage, 0) as progress,
           COALESCE(p.budget_allocated, 0) as budget,
           COALESCE(p.expenditure_to_date, 0) as proj_exp,
           date(COALESCE(NULLIF(p.start_date, ''), p.created_at)) as ref_date,
           date(p.created_at) as created_date
    FROM projects p
    WHERE ${projWhere}
  `).all(...projParams) as Array<{
    id: string;
    docket_id: string;
    status: string;
    financial_year: string | null;
    progress: number;
    budget: number;
    proj_exp: number;
    ref_date: string | null;
    created_date: string | null;
  }>;

  // Expenditures by date
  let expRows: Array<{ exp_date: string | null; amount: number; financial_year: string | null }> = [];
  try {
    const expConds: string[] = [`status IN ('approved', 'posted')`];
    const expParams: Array<string | number> = [];
    if (safeDocket) {
      expConds.push('docket_id = ?');
      expParams.push(safeDocket);
    }
    if (safeFy) {
      expConds.push('financial_year = ?');
      expParams.push(safeFy);
    }
    if (validStart) {
      expConds.push(`date(COALESCE(NULLIF(transaction_date, ''), created_at)) >= ?`);
      expParams.push(validStart);
    }
    if (validEnd) {
      expConds.push(`date(COALESCE(NULLIF(transaction_date, ''), created_at)) <= ?`);
      expParams.push(validEnd);
    }
    expRows = db.prepare(`
      SELECT date(COALESCE(NULLIF(transaction_date, ''), created_at)) as exp_date,
             COALESCE(amount, 0) as amount,
             financial_year
      FROM expenditures
      WHERE ${expConds.join(' AND ')}
    `).all(...expParams) as Array<{ exp_date: string | null; amount: number; financial_year: string | null }>;
  } catch {}

  // Progress updates by date
  let updateRows: Array<{ upd_date: string | null }> = [];
  try {
    const updConds: string[] = ['1=1'];
    const updParams: Array<string | number> = [];
    if (safeDocket) {
      updConds.push('docket_id = ?');
      updParams.push(safeDocket);
    }
    if (validStart) {
      updConds.push('date(created_at) >= ?');
      updParams.push(validStart);
    }
    if (validEnd) {
      updConds.push('date(created_at) <= ?');
      updParams.push(validEnd);
    }
    updateRows = db.prepare(`
      SELECT date(created_at) as upd_date FROM project_progress_updates WHERE ${updConds.join(' AND ')}
    `).all(...updParams) as Array<{ upd_date: string | null }>;
  } catch {}

  // Operational events by date
  let eventRows: Array<{ evt_date: string | null }> = [];
  try {
    const evtConds: string[] = ['1=1'];
    const evtParams: Array<string | number> = [];
    if (safeDocket) {
      evtConds.push('docket_id = ?');
      evtParams.push(safeDocket);
    }
    if (validStart) {
      evtConds.push('date(timestamp) >= ?');
      evtParams.push(validStart);
    }
    if (validEnd) {
      evtConds.push('date(timestamp) <= ?');
      evtParams.push(validEnd);
    }
    eventRows = db.prepare(`
      SELECT date(timestamp) as evt_date FROM county_events WHERE ${evtConds.join(' AND ')}
    `).all(...evtParams) as Array<{ evt_date: string | null }>;
  } catch {}

  const aggregateForBuckets = (
    buckets: Array<{ key: string; label: string }>,
    keyForDate: (d?: string | null) => string | null,
    keyForFy?: (fy?: string | null, d?: string | null) => string | null
  ): GranularityTrendPoint[] => {
    const map = new Map<string, {
      projectCount: number;
      completedProjects: number;
      progressSum: number;
      budgetAllocated: number;
      projExpSum: number;
      voucherExpSum: number;
      progressUpdatesCount: number;
      operationalEventsCount: number;
    }>();

    for (const b of buckets) {
      map.set(b.key, {
        projectCount: 0,
        completedProjects: 0,
        progressSum: 0,
        budgetAllocated: 0,
        projExpSum: 0,
        voucherExpSum: 0,
        progressUpdatesCount: 0,
        operationalEventsCount: 0,
      });
    }

    for (const p of projRows) {
      const k = keyForFy ? keyForFy(p.financial_year, p.created_date || p.ref_date) : keyForDate(p.created_date || p.ref_date);
      if (!k || !map.has(k)) continue;
      const acc = map.get(k)!;
      acc.projectCount += 1;
      if (p.status === 'completed' || p.status === 'handed_over') acc.completedProjects += 1;
      acc.progressSum += Number(p.progress || 0);
      acc.budgetAllocated += Number(p.budget || 0);
      acc.projExpSum += Number(p.proj_exp || 0);
    }

    for (const e of expRows) {
      const k = keyForFy ? keyForFy(e.financial_year, e.exp_date) : keyForDate(e.exp_date);
      if (!k || !map.has(k)) continue;
      map.get(k)!.voucherExpSum += Number(e.amount || 0);
    }

    for (const u of updateRows) {
      const k = keyForDate(u.upd_date);
      if (!k || !map.has(k)) continue;
      map.get(k)!.progressUpdatesCount += 1;
    }

    for (const ev of eventRows) {
      const k = keyForDate(ev.evt_date);
      if (!k || !map.has(k)) continue;
      map.get(k)!.operationalEventsCount += 1;
    }

    return buckets.map(b => {
      const acc = map.get(b.key)!;
      const exp = acc.voucherExpSum > 0 ? acc.voucherExpSum : acc.projExpSum;
      return {
        key: b.key,
        label: b.label,
        projectCount: acc.projectCount,
        completedProjects: acc.completedProjects,
        completionRate: acc.projectCount > 0 ? Math.round((acc.completedProjects / acc.projectCount) * 100) : 0,
        avgProgress: acc.projectCount > 0 ? Math.round(acc.progressSum / acc.projectCount) : 0,
        budgetAllocated: acc.budgetAllocated,
        expenditureRecorded: exp,
        absorptionRate: acc.budgetAllocated > 0 ? Math.round((exp / acc.budgetAllocated) * 100) : 0,
        progressUpdatesCount: acc.progressUpdatesCount,
        operationalEventsCount: acc.operationalEventsCount,
      };
    });
  };

  // Daily
  const dailyBuckets = buildRecentDays(14, validEnd);
  const daily = aggregateForBuckets(dailyBuckets, d => (d ? d.slice(0, 10) : null));

  // Monthly
  const monthBuckets = buildMonthBucketsForRange(validStart, validEnd).map(m => ({ key: m.month, label: m.label }));
  const monthly = aggregateForBuckets(monthBuckets, d => (d ? d.slice(0, 7) : null));

  // Quarterly
  const quarterBuckets = buildRecentQuarters(validEnd ? new Date(`${validEnd}T00:00:00`) : new Date());
  const quarterly = aggregateForBuckets(quarterBuckets, d => toQuarterKey(d));

  // Annual (Financial Years)
  let fyNames: string[] = [];
  try {
    const fyRows = db.prepare(`SELECT name FROM financial_years ORDER BY start_date ASC`).all() as Array<{ name: string }>;
    fyNames = Array.from(
      new Set([
        ...fyRows.map(r => r.name),
        ...projRows.map(p => p.financial_year || '').filter(Boolean),
      ])
    ).sort();
  } catch {}
  const annualBuckets = fyNames.map(fy => ({ key: fy, label: `FY ${fy}` }));
  const annual = aggregateForBuckets(
    annualBuckets,
    d => (d ? d.slice(0, 4) : null),
    (fy) => (fy && fyNames.includes(fy) ? fy : null)
  );

  // Previous Period Comparison (based on active series latest vs preceding bucket, or date range shift)
  const activeSeries =
    granularity === 'daily' ? daily : granularity === 'quarterly' ? quarterly : granularity === 'annual' ? annual : monthly;
  const curPt = activeSeries[activeSeries.length - 1];
  const prevPt = activeSeries.length >= 2 ? activeSeries[activeSeries.length - 2] : undefined;

  const projectsCurrent = curPt?.projectCount || 0;
  const projectsPrevious = prevPt?.projectCount || 0;
  const completedCurrent = curPt?.completedProjects || 0;
  const completedPrevious = prevPt?.completedProjects || 0;
  const expenditureCurrent = curPt?.expenditureRecorded || 0;
  const expenditurePrevious = prevPt?.expenditureRecorded || 0;
  const avgProgressCurrent = curPt?.avgProgress || 0;
  const avgProgressPrevious = prevPt?.avgProgress || 0;

  const hasPreviousBaseline = Boolean(
    prevPt && (prevPt.projectCount > 0 || prevPt.expenditureRecorded > 0 || prevPt.avgProgress > 0)
  );

  return {
    granularity,
    daily,
    monthly,
    quarterly,
    annual,
    previousPeriodComparison: {
      periodLabel: curPt?.label || 'Current Period',
      previousLabel: prevPt?.label || 'Prior Period',
      hasPreviousBaseline,
      projectsCurrent,
      projectsPrevious,
      projectsDelta: projectsCurrent - projectsPrevious,
      projectsDeltaPct:
        projectsPrevious > 0 ? Number((((projectsCurrent - projectsPrevious) / projectsPrevious) * 100).toFixed(1)) : null,
      completedCurrent,
      completedPrevious,
      completedDelta: completedCurrent - completedPrevious,
      expenditureCurrent,
      expenditurePrevious,
      expenditureDelta: expenditureCurrent - expenditurePrevious,
      expenditureDeltaPct:
        expenditurePrevious > 0
          ? Number((((expenditureCurrent - expenditurePrevious) / expenditurePrevious) * 100).toFixed(1))
          : null,
      avgProgressCurrent,
      avgProgressPrevious,
      avgProgressDelta: avgProgressCurrent - avgProgressPrevious,
    },
  };
}

export interface HeatmapCell {
  subCounty: string;
  projectCount: number;
  completedCount: number;
  delayedCount: number;
  avgProgress: number;
  budgetAllocated: number;
  expenditureRecorded: number;
  facilitiesCount: number;
  serviceDeliveryCount: number;
  score: number;
}

export interface DepartmentSubCountyHeatmapRow {
  docketId: string;
  docketName: string;
  abbreviation: string;
  totalProjects: number;
  totalBudget: number;
  cells: HeatmapCell[];
}

export interface WardPerformanceRow {
  subCounty: string;
  ward: string;
  projectCount: number;
  completedCount: number;
  delayedCount: number;
  avgProgress: number;
  budgetAllocated: number;
  facilitiesCount: number;
  spatialFeaturesCount: number;
}

export interface DocketStatusStackRow {
  docketId: string;
  abbreviation: string;
  docketName: string;
  completed: number;
  ongoing: number;
  planningProcurement: number;
  delayedIntervention: number;
  total: number;
}

export interface PerformanceHeatmapsResult {
  subCounties: string[];
  departmentSubCounty: DepartmentSubCountyHeatmapRow[];
  subCountyWard: WardPerformanceRow[];
  docketStatusStack: DocketStatusStackRow[];
}

export function computePerformanceHeatmaps(
  db: DatabaseSync,
  options: {
    financialYear?: string;
    status?: string;
    category?: string;
    startDate?: string;
    endDate?: string;
  } = {}
): PerformanceHeatmapsResult {
  const { financialYear, status, category, startDate, endDate } = options;
  const validStart = isValidIsoDate(startDate) ? startDate.trim() : undefined;
  const validEnd = isValidIsoDate(endDate) ? endDate.trim() : undefined;

  const conds: string[] = ['1=1'];
  const params: Array<string | number> = [];
  if (financialYear && financialYear !== 'all') {
    conds.push('p.financial_year = ?');
    params.push(financialYear);
  }
  if (status && status !== 'all') {
    conds.push('p.status = ?');
    params.push(status);
  }
  if (category && category !== 'all') {
    conds.push('p.project_category = ?');
    params.push(category);
  }
  if (validStart) {
    conds.push(`date(COALESCE(NULLIF(p.start_date, ''), p.created_at)) >= ?`);
    params.push(validStart);
  }
  if (validEnd) {
    conds.push(`date(COALESCE(NULLIF(p.start_date, ''), p.created_at)) <= ?`);
    params.push(validEnd);
  }
  const whereSql = conds.join(' AND ');

  const dockets = db.prepare(`SELECT id, name, abbreviation FROM dockets ORDER BY name ASC`).all() as Array<{
    id: string;
    name: string;
    abbreviation: string;
  }>;

  const projects = db.prepare(`
    SELECT p.docket_id, p.sub_county, p.ward, p.status,
           COALESCE(p.verified_progress_percentage, p.progress_percentage, 0) as progress,
           COALESCE(p.budget_allocated, 0) as budget_allocated,
           COALESCE(p.expenditure_to_date, 0) as expenditure_to_date
    FROM projects p
    WHERE ${whereSql}
  `).all(...params) as Array<{
    docket_id: string;
    sub_county: string;
    ward: string | null;
    status: string;
    progress: number;
    budget_allocated: number;
    expenditure_to_date: number;
  }>;

  // Facilities per docket x sub_county
  const facMap = new Map<string, number>();
  const wardFacMap = new Map<string, number>();
  try {
    const dfRows = db.prepare(`SELECT docket_id, sub_county, ward FROM docket_facilities`).all() as Array<{
      docket_id: string;
      sub_county: string;
      ward: string | null;
    }>;
    for (const r of dfRows) {
      const k = `${r.docket_id}::${r.sub_county}`;
      facMap.set(k, (facMap.get(k) || 0) + 1);
      if (r.ward) {
        const wk = `${r.sub_county}::${r.ward}`;
        wardFacMap.set(wk, (wardFacMap.get(wk) || 0) + 1);
      }
    }
    const hfRows = db.prepare(`SELECT sub_county, ward FROM health_facilities`).all() as Array<{
      sub_county: string;
      ward: string | null;
    }>;
    for (const r of hfRows) {
      const k = `health-services::${r.sub_county}`;
      facMap.set(k, (facMap.get(k) || 0) + 1);
      if (r.ward) {
        const wk = `${r.sub_county}::${r.ward}`;
        wardFacMap.set(wk, (wardFacMap.get(wk) || 0) + 1);
      }
    }
  } catch {}

  // Service delivery cases per docket x sub_county
  const sdMap = new Map<string, number>();
  try {
    const sdRows = db.prepare(`SELECT docket_id, sub_county FROM service_delivery_records`).all() as Array<{
      docket_id: string;
      sub_county: string;
    }>;
    for (const r of sdRows) {
      const k = `${r.docket_id}::${r.sub_county}`;
      sdMap.set(k, (sdMap.get(k) || 0) + 1);
    }
  } catch {}

  // Spatial features per sub_county::ward
  const wardSpatialMap = new Map<string, number>();
  try {
    const sfRows = db.prepare(`SELECT sub_county, ward FROM spatial_features WHERE sub_county IS NOT NULL AND ward IS NOT NULL`).all() as Array<{
      sub_county: string;
      ward: string;
    }>;
    for (const r of sfRows) {
      const wk = `${r.sub_county}::${r.ward}`;
      wardSpatialMap.set(wk, (wardSpatialMap.get(wk) || 0) + 1);
    }
  } catch {}

  // Build Department × Sub-County Matrix + Docket Status Stack
  const departmentSubCounty: DepartmentSubCountyHeatmapRow[] = [];
  const docketStatusStack: DocketStatusStackRow[] = [];

  for (const d of dockets) {
    const dProjects = projects.filter(p => p.docket_id === d.id);

    let completed = 0;
    let ongoing = 0;
    let planningProcurement = 0;
    let delayedIntervention = 0;
    for (const p of dProjects) {
      if (p.status === 'completed' || p.status === 'handed_over') completed++;
      else if (p.status === 'ongoing' || p.status === 'under_inspection') ongoing++;
      else if (p.status === 'delayed' || p.status === 'requires_intervention' || p.status === 'suspended') delayedIntervention++;
      else planningProcurement++;
    }

    docketStatusStack.push({
      docketId: d.id,
      abbreviation: d.abbreviation || d.name.slice(0, 6),
      docketName: d.name,
      completed,
      ongoing,
      planningProcurement,
      delayedIntervention,
      total: dProjects.length,
    });

    const cells: HeatmapCell[] = OFFICIAL_SUB_COUNTIES.map(sc => {
      const cellProjs = dProjects.filter(p => p.sub_county === sc);
      const projectCount = cellProjs.length;
      const completedCount = cellProjs.filter(p => p.status === 'completed' || p.status === 'handed_over').length;
      const delayedCount = cellProjs.filter(p => p.status === 'delayed' || p.status === 'requires_intervention').length;
      const avgProgress = projectCount > 0
        ? Math.round(cellProjs.reduce((s, p) => s + Number(p.progress || 0), 0) / projectCount)
        : 0;
      const budgetAllocated = cellProjs.reduce((s, p) => s + Number(p.budget_allocated || 0), 0);
      const expenditureRecorded = cellProjs.reduce((s, p) => s + Number(p.expenditure_to_date || 0), 0);
      const facilitiesCount = facMap.get(`${d.id}::${sc}`) || 0;
      const serviceDeliveryCount = sdMap.get(`${d.id}::${sc}`) || 0;
      // Composite activity/performance intensity score (0..100) strictly derived from DB facts
      const score = projectCount > 0
        ? Math.max(10, Math.min(100, Math.round(avgProgress * 0.7 + (completedCount / projectCount) * 30 - delayedCount * 10)))
        : Math.min(100, facilitiesCount * 15 + serviceDeliveryCount * 10);

      return {
        subCounty: sc,
        projectCount,
        completedCount,
        delayedCount,
        avgProgress,
        budgetAllocated,
        expenditureRecorded,
        facilitiesCount,
        serviceDeliveryCount,
        score,
      };
    });

    departmentSubCounty.push({
      docketId: d.id,
      docketName: d.name,
      abbreviation: d.abbreviation || d.name.slice(0, 6),
      totalProjects: dProjects.length,
      totalBudget: dProjects.reduce((s, p) => s + Number(p.budget_allocated || 0), 0),
      cells,
    });
  }

  // Build Sub-County × Ward Matrix (20 official wards + any additional DB ward names)
  const seenWards = new Set<string>();
  const wardEntries: Array<{ subCounty: string; ward: string }> = [];
  for (const sc of OFFICIAL_SUB_COUNTIES) {
    for (const w of OFFICIAL_WARDS_BY_SUBCOUNTY[sc] || []) {
      seenWards.add(`${sc}::${w}`);
      wardEntries.push({ subCounty: sc, ward: w });
    }
  }
  for (const p of projects) {
    if (p.sub_county && p.ward && !seenWards.has(`${p.sub_county}::${p.ward}`)) {
      seenWards.add(`${p.sub_county}::${p.ward}`);
      wardEntries.push({ subCounty: p.sub_county, ward: p.ward });
    }
  }

  const subCountyWard: WardPerformanceRow[] = wardEntries.map(({ subCounty, ward }) => {
    const wProjs = projects.filter(p => p.sub_county === subCounty && p.ward === ward);
    const projectCount = wProjs.length;
    const completedCount = wProjs.filter(p => p.status === 'completed' || p.status === 'handed_over').length;
    const delayedCount = wProjs.filter(p => p.status === 'delayed' || p.status === 'requires_intervention').length;
    const avgProgress = projectCount > 0
      ? Math.round(wProjs.reduce((s, p) => s + Number(p.progress || 0), 0) / projectCount)
      : 0;
    const budgetAllocated = wProjs.reduce((s, p) => s + Number(p.budget_allocated || 0), 0);
    return {
      subCounty,
      ward,
      projectCount,
      completedCount,
      delayedCount,
      avgProgress,
      budgetAllocated,
      facilitiesCount: wardFacMap.get(`${subCounty}::${ward}`) || 0,
      spatialFeaturesCount: wardSpatialMap.get(`${subCounty}::${ward}`) || 0,
    };
  });

  return {
    subCounties: [...OFFICIAL_SUB_COUNTIES],
    departmentSubCounty,
    subCountyWard,
    docketStatusStack,
  };
}

