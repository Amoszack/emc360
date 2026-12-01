import crypto from 'node:crypto';
import { getDb } from '../db';
import type { UserSession } from '../auth';

export interface RevenueRecordItem {
  id: string;
  revenue_ref: string;
  financial_year: string;
  period_month: string;
  revenue_stream: string;
  category: 'own_source_revenue' | 'national_transfer' | 'conditional_grant';
  target_amount: number;
  collected_amount: number;
  variance_amount: number;
  sub_county: string | null;
  collection_point: string | null;
  bank_slip_ref: string | null;
  status: 'pending' | 'collected' | 'reconciled' | 'banked';
  recorded_by: string | null;
  created_at: string;
  collection_date?: string | null;
  centre_id?: string | null;
  payment_channel?: string | null;
  mpesa_or_receipt_ref?: string | null;
  arrears_amount?: number;
  reconciled_by?: string | null;
  reconciled_at?: string | null;
  reconciliation_notes?: string | null;
}

export interface FinanceCommandCenterPayload {
  kpis: {
    totalApprovedBudget: number;
    totalExpenditure: number;
    remainingBudget: number;
    absorptionRate: number;
    totalRevenueTarget: number;
    totalRevenueCollected: number;
    revenueCollectionRate: number;
    totalPayrollExpected: number;
    totalPayrollDisbursed: number;
    payrollDiscrepancy: number;
    totalStaffEstablishment: number;
    totalFilledPositions: number;
    totalVacantPositions: number;
    verifiedStaffCount: number;
    activeGhostExceptionsCount: number;
    fundsAtRiskAmount: number;
  };
  budgetAnalysis: {
    approved: number;
    expenditure: number;
    commitments: number;
    remaining: number;
    absorptionRate: number;
    byClassification: Array<{ name: string; approved: number; expenditure: number; balance: number }>;
  };
  revenuePerformance: {
    totalTarget: number;
    totalCollected: number;
    collectionRate: number;
    streams: Array<{
      stream: string;
      category: string;
      target: number;
      collected: number;
      variance: number;
      rate: number;
    }>;
  };
  expenditureAnalysis: {
    byCategory: Array<{ category: string; amount: number; percentage: number }>;
    byDocket: Array<{ docketName: string; docketAbbr: string; approved: number; expenditure: number; rate: number }>;
    byEconomicClass: Array<{ name: string; amount: number }>;
  };
  payrollExpenditure: {
    byMonth: Array<{ month: string; gross: number; net: number; deductions: number; headcount: number }>;
    byDepartment: Array<{ departmentName: string; docketName: string; amount: number; headcount: number }>;
    byEmploymentCategory: Array<{ category: string; amount: number; headcount: number }>;
    bySalaryGrade: Array<{ grade: string; amount: number; headcount: number }>;
  };
  salaryDistribution: {
    byDepartment: Array<{ name: string; value: number }>;
    byEmploymentType: Array<{ name: string; value: number }>;
  };
  budgetAllocation: Array<{
    docketName: string;
    docketAbbr: string;
    recurrent: number;
    development: number;
    total: number;
  }>;
  monthlyTrends: Array<{
    month: string;
    revenue: number;
    expenditure: number;
    payroll: number;
  }>;
  budgetAbsorption: Array<{
    docketName: string;
    docketAbbr: string;
    approved: number;
    expenditure: number;
    rate: number;
  }>;
  payrollReconciliation: {
    expectedTotal: number;
    verifiedTotal: number;
    discrepancyTotal: number;
    matchingCount: number;
    unmatchedCount: number;
    pendingCount: number;
    failedCount: number;
    periods: Array<{
      period: string;
      periodLabel: string;
      expectedGross: number;
      actualDisbursed: number;
      discrepancy: number;
      status: string;
      headcount: number;
    }>;
  };
  employeeEstablishment: {
    approvedPositions: number;
    filledPositions: number;
    vacantPositions: number;
    awaitingVerification: number;
    verifiedPositions: number;
    byDocket: Array<{ docketName: string; approved: number; filled: number; vacant: number }>;
  };
  payrollExceptionsSummary: {
    totalOpen: number;
    byRisk: { critical: number; high: number; medium: number; low: number };
    byAnomalyType: Array<{ type: string; count: number; affectedAmount: number }>;
    affectedAmount: number;
  };
  projectFinance: {
    totalProjects: number;
    totalApprovedBudget: number;
    totalExpenditure: number;
    totalCommitments: number;
    avgProgress: number;
    projects: Array<{
      id: string;
      code: string;
      title: string;
      docketName: string;
      budget: number;
      expenditure: number;
      progress: number;
      status: string;
    }>;
  };
  hasData: boolean;
}

export class FinanceAnalyticsService {
  /**
   * Compute comprehensive finance and payroll analytics dashboard
   */
  public static getCommandCenterData(filters: {
    financialYear?: string;
    docketId?: string;
    periodMonth?: string;
  }): FinanceCommandCenterPayload {
    const db = getDb();
    const fy = filters.financialYear || '2024/2025';
    const docketId = filters.docketId && filters.docketId !== 'all' ? filters.docketId : null;

    // 1. Budget Allocations Query
    const allocConditions = ['b.financial_year = ?'];
    const allocParams: any[] = [fy];
    if (docketId) {
      allocConditions.push('b.docket_id = ?');
      allocParams.push(docketId);
    }
    const allocations = db.prepare(`
      SELECT b.*, d.name as docket_name, d.abbreviation as docket_abbr
      FROM budget_allocations b
      LEFT JOIN dockets d ON b.docket_id = d.id
      WHERE ${allocConditions.join(' AND ')}
    `).all(...allocParams) as any[];

    const totalApprovedBudget = allocations.reduce((sum, a) => sum + (a.current_amount || a.original_amount || 0), 0);

    // 2. Expenditures Query
    const expConditions = ['e.financial_year = ?', "e.status IN ('posted', 'approved')"];
    const expParams: any[] = [fy];
    if (docketId) {
      expConditions.push('e.docket_id = ?');
      expParams.push(docketId);
    }
    const expenditures = db.prepare(`
      SELECT e.*, d.name as docket_name, d.abbreviation as docket_abbr
      FROM expenditures e
      LEFT JOIN dockets d ON e.docket_id = d.id
      WHERE ${expConditions.join(' AND ')}
    `).all(...expParams) as any[];

    const totalExpenditure = expenditures.reduce((sum, e) => sum + (e.amount || 0), 0);
    const remainingBudget = Math.max(0, totalApprovedBudget - totalExpenditure);
    const absorptionRate = totalApprovedBudget > 0 ? Math.round((totalExpenditure / totalApprovedBudget) * 100) : 0;

    // 3. Commitments Query
    const commConditions = ['financial_year = ?', "status = 'committed'"];
    const commParams: any[] = [fy];
    if (docketId) {
      commConditions.push('docket_id = ?');
      commParams.push(docketId);
    }
    const commitments = db.prepare(`
      SELECT * FROM commitments WHERE ${commConditions.join(' AND ')}
    `).all(...commParams) as any[];
    const totalCommitments = commitments.reduce((sum, c) => sum + (c.amount || 0), 0);

    // 4. Revenues Query
    const revConditions = ['financial_year = ?'];
    const revParams: any[] = [fy];
    const revenues = db.prepare(`
      SELECT * FROM revenue_records WHERE ${revConditions.join(' AND ')}
    `).all(...revParams) as any[];

    const totalRevenueTarget = revenues.reduce((sum, r) => sum + (r.target_amount || 0), 0);
    const totalRevenueCollected = revenues.reduce((sum, r) => sum + (r.collected_amount || 0), 0);
    const revenueCollectionRate = totalRevenueTarget > 0 ? Math.round((totalRevenueCollected / totalRevenueTarget) * 100) : 0;

    // 5. Payroll Periods and Payments Query
    const payrollPeriods = db.prepare(`
      SELECT * FROM payroll_periods WHERE financial_year = ? ORDER BY period_month ASC
    `).all(fy) as any[];

    const payConditions: string[] = ['1=1'];
    const payParams: any[] = [];
    if (docketId) {
      payConditions.push('p.docket_id = ?');
      payParams.push(docketId);
    }
    const payments = db.prepare(`
      SELECT p.*, s.job_group, s.employment_type, s.job_title, s.basic_salary, s.gross_salary, s.net_salary as hr_net_salary
      FROM employee_payment_records p
      LEFT JOIN staff_records s ON (p.staff_id = s.id OR p.staff_number = s.staff_number)
      WHERE ${payConditions.join(' AND ')}
    `).all(...payParams) as any[];

    const totalPayrollExpected = payrollPeriods.reduce((sum, p) => sum + (p.total_gross_pay || 0), 0);
    const totalPayrollDisbursed = payments.reduce((sum, p) => sum + (p.net_amount || 0), 0);
    const payrollDiscrepancy = Math.abs(totalPayrollExpected - totalPayrollDisbursed);

    // 6. Staff Establishment & Headcount Query
    const staffConditions = ['is_archived = 0'];
    const staffParams: any[] = [];
    if (docketId) {
      staffConditions.push('docket_id = ?');
      staffParams.push(docketId);
    }
    const staffList = db.prepare(`
      SELECT * FROM staff_records WHERE ${staffConditions.join(' AND ')}
    `).all(...staffParams) as any[];

    const estConditions: string[] = ['1=1'];
    const estParams: any[] = [];
    if (docketId) {
      estConditions.push('e.docket_id = ?');
      estParams.push(docketId);
    }
    const establishment = db.prepare(`
      SELECT e.*, d.name as docket_name
      FROM staff_establishment e
      LEFT JOIN dockets d ON e.docket_id = d.id
      WHERE ${estConditions.join(' AND ')}
    `).all(...estParams) as any[];

    const totalApprovedPositions = establishment.reduce((sum, e) => sum + (e.approved_establishment || 1), 0);
    const totalFilledPositions = staffList.length;
    const totalVacantPositions = Math.max(0, totalApprovedPositions - totalFilledPositions);
    const verifiedStaffCount = staffList.filter(s => s.verification_status === 'verified').length;
    const awaitingVerificationCount = Math.max(0, totalFilledPositions - verifiedStaffCount);

    // 7. Ghost Worker / Payroll Exceptions Query
    const excConditions = ["investigation_status NOT IN ('resolved', 'verified')"];
    const excParams: any[] = [];
    if (docketId) {
      excConditions.push('docket_id = ?');
      excParams.push(docketId);
    }
    const exceptions = db.prepare(`
      SELECT * FROM payroll_integrity_exceptions WHERE ${excConditions.join(' AND ')}
    `).all(...excParams) as any[];

    const fundsAtRiskAmount = exceptions.reduce((sum, e) => sum + (e.affected_amount || 0), 0);

    // 8. Projects Query
    const projConditions = ['p.financial_year = ?'];
    const proParams: any[] = [fy];
    if (docketId) {
      projConditions.push('p.docket_id = ?');
      proParams.push(docketId);
    }
    const projects = db.prepare(`
      SELECT p.*, d.name as docket_name
      FROM projects p
      LEFT JOIN dockets d ON p.docket_id = d.id
      WHERE ${projConditions.join(' AND ')}
      LIMIT 20
    `).all(...proParams) as any[];

    const projTotalBudget = projects.reduce((sum, p) => sum + (p.budget_allocated || 0), 0);
    const projTotalExp = projects.reduce((sum, p) => sum + (p.expenditure_to_date || 0), 0);
    const projAvgProgress = projects.length > 0
      ? Math.round(projects.reduce((sum, p) => sum + (p.progress_percentage || 0), 0) / projects.length)
      : 0;

    // ==========================================
    // AGGREGATIONS FOR CHARTS
    // ==========================================

    // By Classification (Recurrent vs Development)
    const recurrentApproved = allocations.filter(a => a.classification === 'recurrent').reduce((s, a) => s + (a.current_amount || a.original_amount), 0);
    const developmentApproved = allocations.filter(a => a.classification === 'development').reduce((s, a) => s + (a.current_amount || a.original_amount), 0);
    const recurrentExp = expenditures.filter(e => e.category === 'Recurrent' || e.category === 'Personnel').reduce((s, e) => s + e.amount, 0);
    const developmentExp = expenditures.filter(e => e.category === 'Development' || e.category === 'Capital').reduce((s, e) => s + e.amount, 0);

    // By Expenditure Category
    const catMap: Record<string, number> = {};
    for (const e of expenditures) {
      const c = e.category || 'General Operations';
      catMap[c] = (catMap[c] || 0) + (e.amount || 0);
    }
    const expByCategory = Object.entries(catMap).map(([category, amount]) => ({
      category,
      amount,
      percentage: totalExpenditure > 0 ? Math.round((amount / totalExpenditure) * 100) : 0,
    })).sort((a, b) => b.amount - a.amount);

    // By Economic Classification
    const econMap: Record<string, number> = {};
    for (const a of allocations) {
      const econ = a.economic_classification || 'Capital Development';
      econMap[econ] = (econMap[econ] || 0) + (a.current_amount || a.original_amount || 0);
    }
    const byEconomicClass = Object.entries(econMap).map(([name, amount]) => ({ name, amount }));

    // Budget Allocation by Docket
    const docketAllocMap: Record<string, { docketName: string; docketAbbr: string; recurrent: number; development: number; total: number; expenditure: number }> = {};
    for (const a of allocations) {
      const dName = a.docket_name || 'County Department';
      const dAbbr = a.docket_abbr || 'EMC';
      if (!docketAllocMap[dName]) {
        docketAllocMap[dName] = { docketName: dName, docketAbbr: dAbbr, recurrent: 0, development: 0, total: 0, expenditure: 0 };
      }
      const amt = a.current_amount || a.original_amount || 0;
      if (a.classification === 'recurrent') {
        docketAllocMap[dName].recurrent += amt;
      } else {
        docketAllocMap[dName].development += amt;
      }
      docketAllocMap[dName].total += amt;
    }

    for (const e of expenditures) {
      const dName = e.docket_name || 'County Department';
      if (docketAllocMap[dName]) {
        docketAllocMap[dName].expenditure += (e.amount || 0);
      }
    }

    const budgetAllocation = Object.values(docketAllocMap).map(d => ({
      docketName: d.docketName,
      docketAbbr: d.docketAbbr,
      recurrent: d.recurrent,
      development: d.development,
      total: d.total,
    })).sort((a, b) => b.total - a.total);

    const budgetAbsorption = Object.values(docketAllocMap).map(d => ({
      docketName: d.docketName,
      docketAbbr: d.docketAbbr,
      approved: d.total,
      expenditure: d.expenditure,
      rate: d.total > 0 ? Math.round((d.expenditure / d.total) * 100) : 0,
    })).sort((a, b) => b.rate - a.rate);

    // Revenue Streams
    const revenueStreams = revenues.map(r => ({
      stream: r.revenue_stream,
      category: r.category,
      target: r.target_amount,
      collected: r.collected_amount,
      variance: r.variance_amount,
      rate: r.target_amount > 0 ? Math.round((r.collected_amount / r.target_amount) * 100) : 0,
    })).sort((a, b) => b.collected - a.collected);

    // Payroll by Month
    const payrollByMonthMap: Record<string, { month: string; gross: number; net: number; deductions: number; headcount: number }> = {};
    for (const p of payments) {
      const m = p.payroll_period || '2024-07';
      if (!payrollByMonthMap[m]) {
        payrollByMonthMap[m] = { month: m, gross: 0, net: 0, deductions: 0, headcount: 0 };
      }
      payrollByMonthMap[m].net += (p.net_amount || 0);
      payrollByMonthMap[m].gross += (p.gross_salary || p.net_amount || 0);
      payrollByMonthMap[m].deductions += Math.max(0, (p.gross_salary || 0) - (p.net_amount || 0));
      payrollByMonthMap[m].headcount++;
    }
    const payrollByMonth = Object.values(payrollByMonthMap).sort((a, b) => a.month.localeCompare(b.month));

    // Payroll by Department
    const payrollByDeptMap: Record<string, { departmentName: string; docketName: string; amount: number; headcount: number }> = {};
    for (const p of payments) {
      const d = p.docket_name || 'County Public Service';
      if (!payrollByDeptMap[d]) {
        payrollByDeptMap[d] = { departmentName: d, docketName: d, amount: 0, headcount: 0 };
      }
      payrollByDeptMap[d].amount += (p.net_amount || 0);
      payrollByDeptMap[d].headcount++;
    }
    const payrollByDepartment = Object.values(payrollByDeptMap).sort((a, b) => b.amount - a.amount);

    // Payroll by Employment Category
    const payrollByCatMap: Record<string, { category: string; amount: number; headcount: number }> = {};
    for (const p of payments) {
      const cat = p.employment_type || 'Permanent & Pensionable';
      if (!payrollByCatMap[cat]) {
        payrollByCatMap[cat] = { category: cat, amount: 0, headcount: 0 };
      }
      payrollByCatMap[cat].amount += (p.net_amount || 0);
      payrollByCatMap[cat].headcount++;
    }
    const payrollByEmploymentCategory = Object.values(payrollByCatMap).sort((a, b) => b.amount - a.amount);

    // Payroll by Salary Grade
    const gradeMap: Record<string, { grade: string; amount: number; headcount: number }> = {};
    for (const p of payments) {
      const g = p.job_group || 'General Scale';
      if (!gradeMap[g]) {
        gradeMap[g] = { grade: g, amount: 0, headcount: 0 };
      }
      gradeMap[g].amount += (p.net_amount || 0);
      gradeMap[g].headcount++;
    }
    const payrollBySalaryGrade = Object.values(gradeMap).sort((a, b) => a.grade.localeCompare(b.grade));

    // Monthly Financial Trends (Revenue vs Expenditure vs Payroll)
    const months = ['2024-07', '2024-08', '2024-09', '2024-10', '2024-11', '2024-12', '2025-01', '2025-02', '2025-03', '2025-04', '2025-05', '2025-06'];
    const monthlyTrends = months.map(m => {
      const rev = revenues.filter(r => r.period_month === m).reduce((s, r) => s + (r.collected_amount || 0), 0);
      const exp = expenditures.filter(e => e.transaction_date && e.transaction_date.startsWith(m)).reduce((s, e) => s + (e.amount || 0), 0);
      const pay = payments.filter(p => p.payroll_period === m).reduce((s, p) => s + (p.net_amount || 0), 0);
      return { month: m, revenue: rev, expenditure: exp, payroll: pay };
    });

    // Payroll Reconciliation Details
    const matchingCount = payments.filter(p => p.payment_status === 'processed' && p.verification_status === 'verified').length;
    const unmatchedCount = payments.filter(p => !p.staff_id).length;
    const pendingCount = payments.filter(p => p.payment_status === 'pending').length;
    const failedCount = payments.filter(p => p.payment_status === 'failed' || p.payment_status === 'requires_verification').length;

    const reconPeriods = payrollPeriods.map(pr => {
      const pPayments = payments.filter(p => p.payroll_period === pr.period_month);
      const disbursed = pPayments.reduce((s, p) => s + (p.net_amount || 0), 0);
      return {
        period: pr.period_month,
        periodLabel: pr.period_label,
        expectedGross: pr.total_gross_pay,
        actualDisbursed: disbursed,
        discrepancy: Math.abs(pr.total_gross_pay - disbursed),
        status: pr.status || 'reconciled',
        headcount: pPayments.length || pr.active_headcount,
      };
    });

    // Employee Establishment by Docket
    const estByDocketMap: Record<string, { docketName: string; approved: number; filled: number; vacant: number }> = {};
    for (const e of establishment) {
      const d = e.docket_name || 'County Portfolio';
      if (!estByDocketMap[d]) {
        estByDocketMap[d] = { docketName: d, approved: 0, filled: 0, vacant: 0 };
      }
      estByDocketMap[d].approved += (e.approved_establishment || 1);
      estByDocketMap[d].filled += (e.filled_positions || 0);
      estByDocketMap[d].vacant += Math.max(0, (e.approved_establishment || 1) - (e.filled_positions || 0));
    }
    const establishmentByDocket = Object.values(estByDocketMap);

    // Payroll Exceptions Breakdown
    const criticalExceptions = exceptions.filter(e => e.risk_level === 'critical').length;
    const highExceptions = exceptions.filter(e => e.risk_level === 'high').length;
    const mediumExceptions = exceptions.filter(e => e.risk_level === 'medium').length;
    const lowExceptions = exceptions.filter(e => e.risk_level === 'low').length;

    const anomalyTypeMap: Record<string, { type: string; count: number; affectedAmount: number }> = {};
    for (const ex of exceptions) {
      const t = ex.anomaly_type;
      if (!anomalyTypeMap[t]) {
        anomalyTypeMap[t] = { type: t, count: 0, affectedAmount: 0 };
      }
      anomalyTypeMap[t].count++;
      anomalyTypeMap[t].affectedAmount += (ex.affected_amount || 0);
    }
    const byAnomalyType = Object.values(anomalyTypeMap).sort((a, b) => b.count - a.count);

    const hasData = (allocations.length > 0) || (expenditures.length > 0) || (revenues.length > 0) || (payments.length > 0) || (staffList.length > 0);

    return {
      kpis: {
        totalApprovedBudget,
        totalExpenditure,
        remainingBudget,
        absorptionRate,
        totalRevenueTarget,
        totalRevenueCollected,
        revenueCollectionRate,
        totalPayrollExpected,
        totalPayrollDisbursed,
        payrollDiscrepancy,
        totalStaffEstablishment: totalApprovedPositions,
        totalFilledPositions,
        totalVacantPositions,
        verifiedStaffCount,
        activeGhostExceptionsCount: exceptions.length,
        fundsAtRiskAmount,
      },
      budgetAnalysis: {
        approved: totalApprovedBudget,
        expenditure: totalExpenditure,
        commitments: totalCommitments,
        remaining: remainingBudget,
        absorptionRate,
        byClassification: [
          { name: 'Development Budget', approved: developmentApproved, expenditure: developmentExp, balance: Math.max(0, developmentApproved - developmentExp) },
          { name: 'Recurrent Budget', approved: recurrentApproved, expenditure: recurrentExp, balance: Math.max(0, recurrentApproved - recurrentExp) },
        ],
      },
      revenuePerformance: {
        totalTarget: totalRevenueTarget,
        totalCollected: totalRevenueCollected,
        collectionRate: revenueCollectionRate,
        streams: revenueStreams,
      },
      expenditureAnalysis: {
        byCategory: expByCategory,
        byDocket: budgetAbsorption,
        byEconomicClass,
      },
      payrollExpenditure: {
        byMonth: payrollByMonth,
        byDepartment: payrollByDepartment,
        byEmploymentCategory: payrollByEmploymentCategory,
        bySalaryGrade: payrollBySalaryGrade,
      },
      salaryDistribution: {
        byDepartment: payrollByDepartment.map(d => ({ name: d.departmentName, value: d.amount })),
        byEmploymentType: payrollByEmploymentCategory.map(c => ({ name: c.category, value: c.amount })),
      },
      budgetAllocation,
      monthlyTrends,
      budgetAbsorption,
      payrollReconciliation: {
        expectedTotal: totalPayrollExpected,
        verifiedTotal: totalPayrollDisbursed,
        discrepancyTotal: payrollDiscrepancy,
        matchingCount,
        unmatchedCount,
        pendingCount,
        failedCount,
        periods: reconPeriods,
      },
      employeeEstablishment: {
        approvedPositions: totalApprovedPositions,
        filledPositions: totalFilledPositions,
        vacantPositions: totalVacantPositions,
        awaitingVerification: awaitingVerificationCount,
        verifiedPositions: verifiedStaffCount,
        byDocket: establishmentByDocket,
      },
      payrollExceptionsSummary: {
        totalOpen: exceptions.length,
        byRisk: {
          critical: criticalExceptions,
          high: highExceptions,
          medium: mediumExceptions,
          low: lowExceptions,
        },
        byAnomalyType,
        affectedAmount: fundsAtRiskAmount,
      },
      projectFinance: {
        totalProjects: projects.length,
        totalApprovedBudget: projTotalBudget,
        totalExpenditure: projTotalExp,
        totalCommitments: 0,
        avgProgress: projAvgProgress,
        projects: projects.map(p => ({
          id: p.id,
          code: p.project_code,
          title: p.title,
          docketName: p.docket_name || 'County Department',
          budget: p.budget_allocated || 0,
          expenditure: p.expenditure_to_date || 0,
          progress: p.progress_percentage || 0,
          status: p.status || 'planning',
        })),
      },
      hasData,
    };
  }

  /**
   * Initialize Revenue Collection Centres & Revenue Intelligence schema upgrades
   */
  public static initRevenueDatabase(): void {
    const db = getDb();
    db.exec(`
      CREATE TABLE IF NOT EXISTS revenue_collection_centres (
        id TEXT PRIMARY KEY,
        centre_code TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL,
        sub_county TEXT NOT NULL,
        ward TEXT,
        stream_category TEXT NOT NULL DEFAULT 'Market Fees & Cess',
        collector_officer_name TEXT,
        daily_target REAL NOT NULL DEFAULT 0,
        is_active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE INDEX IF NOT EXISTS idx_rev_centre_sc ON revenue_collection_centres(sub_county);
    `);

    try {
      const cols = (db.prepare('PRAGMA table_info(revenue_records)').all() as any[]).map(c => c.name);
      const migrations: Array<[string, string]> = [
        ['collection_date', 'TEXT'],
        ['centre_id', 'TEXT'],
        ['payment_channel', "TEXT DEFAULT 'Bank_Deposit'"],
        ['mpesa_or_receipt_ref', 'TEXT'],
        ['arrears_amount', 'REAL DEFAULT 0'],
        ['reconciled_by', 'TEXT'],
        ['reconciled_at', 'TEXT'],
        ['reconciliation_notes', 'TEXT'],
      ];
      for (const [col, def] of migrations) {
        if (!cols.includes(col)) {
          db.exec(`ALTER TABLE revenue_records ADD COLUMN ${col} ${def};`);
        }
      }
    } catch {}
  }

  /**
   * Fetch Revenue records
   */
  public static getRevenues(filters: {
    financialYear?: string;
    category?: string;
    stream?: string;
  }): RevenueRecordItem[] {
    const db = getDb();
    const conditions: string[] = ['1=1'];
    const params: any[] = [];

    if (filters.financialYear && filters.financialYear !== 'all') {
      conditions.push('financial_year = ?');
      params.push(filters.financialYear);
    }
    if (filters.category && filters.category !== 'all') {
      conditions.push('category = ?');
      params.push(filters.category);
    }
    if (filters.stream && filters.stream !== 'all') {
      conditions.push('revenue_stream = ?');
      params.push(filters.stream);
    }

    return db.prepare(`
      SELECT * FROM revenue_records
      WHERE ${conditions.join(' AND ')}
      ORDER BY created_at DESC
    `).all(...params) as any as RevenueRecordItem[];
  }

  /**
   * Record new revenue collection with duplicate receipt/bank slip prevention
   */
  public static recordRevenue(data: {
    financialYear: string;
    periodMonth: string;
    revenueStream: string;
    category?: 'own_source_revenue' | 'national_transfer' | 'conditional_grant';
    targetAmount?: number;
    collectedAmount: number;
    subCounty?: string;
    collectionPoint?: string;
    bankSlipRef?: string;
    status?: 'pending' | 'collected' | 'reconciled' | 'banked';
    collectionDate?: string;
    centreId?: string;
    paymentChannel?: string;
    mpesaOrReceiptRef?: string;
    arrearsAmount?: number;
  }, user: UserSession): RevenueRecordItem {
    const db = getDb();

    if (data.bankSlipRef && data.bankSlipRef.trim()) {
      const dupSlip = db.prepare('SELECT id, revenue_ref FROM revenue_records WHERE LOWER(bank_slip_ref) = LOWER(?)').get(data.bankSlipRef.trim()) as any;
      if (dupSlip) {
        throw new Error(`Duplicate bank slip reference '${data.bankSlipRef.trim()}' already recorded under ${dupSlip.revenue_ref}.`);
      }
    }
    if (data.mpesaOrReceiptRef && data.mpesaOrReceiptRef.trim()) {
      const dupReceipt = db.prepare('SELECT id, revenue_ref FROM revenue_records WHERE LOWER(mpesa_or_receipt_ref) = LOWER(?)').get(data.mpesaOrReceiptRef.trim()) as any;
      if (dupReceipt) {
        throw new Error(`Duplicate M-Pesa/POS receipt '${data.mpesaOrReceiptRef.trim()}' already recorded under ${dupReceipt.revenue_ref}.`);
      }
    }

    const id = `rev-${crypto.randomUUID().slice(0, 8)}`;
    const revenueRef = `EMC/REV/${new Date().getFullYear()}/${id.slice(4).toUpperCase()}`;
    const target = Number(data.targetAmount) || Number(data.collectedAmount);
    const collected = Number(data.collectedAmount) || 0;
    const variance = collected - target;
    const now = new Date().toISOString();
    const colDate = data.collectionDate || now.split('T')[0];

    db.prepare(`
      INSERT INTO revenue_records (
        id, revenue_ref, financial_year, period_month, revenue_stream, category,
        target_amount, collected_amount, variance_amount, sub_county,
        collection_point, bank_slip_ref, status, recorded_by, created_at, updated_at,
        collection_date, centre_id, payment_channel, mpesa_or_receipt_ref, arrears_amount
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      revenueRef,
      data.financialYear,
      data.periodMonth,
      data.revenueStream,
      data.category || 'own_source_revenue',
      target,
      collected,
      variance,
      data.subCounty || null,
      data.collectionPoint || null,
      data.bankSlipRef?.trim() || null,
      data.status || 'collected',
      user.full_name,
      now,
      now,
      colDate,
      data.centreId || null,
      data.paymentChannel || 'Bank_Deposit',
      data.mpesaOrReceiptRef?.trim() || null,
      Number(data.arrearsAmount) || Math.max(0, target - collected)
    );

    return db.prepare('SELECT * FROM revenue_records WHERE id = ?').get(id) as any as RevenueRecordItem;
  }

  public static getCollectionCentres() {
    const db = getDb();
    return db.prepare('SELECT * FROM revenue_collection_centres ORDER BY sub_county ASC, name ASC').all();
  }

  public static createCollectionCentre(data: {
    name: string;
    subCounty: string;
    ward?: string;
    streamCategory: string;
    collectorOfficerName?: string;
    dailyTarget?: number;
  }) {
    const db = getDb();
    if (!data.name || !data.subCounty || !data.streamCategory) {
      throw new Error('Centre name, sub-county, and revenue stream category are required.');
    }
    const id = `rctr-${crypto.randomUUID().slice(0, 8)}`;
    const count = (db.prepare('SELECT COUNT(*) as c FROM revenue_collection_centres').get() as any).c + 1;
    const code = `EMC/CENTRE/${String(count).padStart(3, '0')}`;
    db.prepare(`
      INSERT INTO revenue_collection_centres (
        id, centre_code, name, sub_county, ward, stream_category, collector_officer_name, daily_target
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      code,
      data.name.trim(),
      data.subCounty,
      data.ward || null,
      data.streamCategory,
      data.collectorOfficerName || null,
      Number(data.dailyTarget) || 0
    );
    return db.prepare('SELECT * FROM revenue_collection_centres WHERE id = ?').get(id);
  }

  public static reconcileRevenueRecord(id: string, status: 'reconciled' | 'banked' | 'pending', notes: string, user: UserSession) {
    const db = getDb();
    const rec = db.prepare('SELECT * FROM revenue_records WHERE id = ?').get(id);
    if (!rec) throw new Error('Revenue record not found.');
    const now = new Date().toISOString();
    db.prepare(`
      UPDATE revenue_records
      SET status = ?, reconciled_by = ?, reconciled_at = ?, reconciliation_notes = ?, updated_at = ?
      WHERE id = ?
    `).run(status, user.full_name, now, notes || null, now, id);
    return db.prepare('SELECT * FROM revenue_records WHERE id = ?').get(id);
  }

  public static getRevenueIntelligence(financialYear?: string) {
    const db = getDb();
    const fyCondition = financialYear && financialYear !== 'all' ? 'WHERE financial_year = ?' : '';
    const fyParams = financialYear && financialYear !== 'all' ? [financialYear] : [];
    const records = db.prepare(`SELECT * FROM revenue_records ${fyCondition} ORDER BY created_at DESC`).all(...fyParams) as any[];
    const centres = db.prepare('SELECT * FROM revenue_collection_centres WHERE is_active = 1').all() as any[];

    const totalTarget = records.reduce((s, r) => s + (Number(r.target_amount) || 0), 0);
    const totalCollected = records.reduce((s, r) => s + (Number(r.collected_amount) || 0), 0);
    const totalArrears = records.reduce((s, r) => s + (Number(r.arrears_amount) || 0), 0);
    const reconciledAmount = records.filter(r => r.status === 'reconciled' || r.status === 'banked').reduce((s, r) => s + (Number(r.collected_amount) || 0), 0);
    const unreconciledCount = records.filter(r => r.status === 'pending' || r.status === 'collected').length;

    const bySubCountyMap: Record<string, { subCounty: string; target: number; collected: number; arrears: number; count: number }> = {};
    const byStreamMap: Record<string, { stream: string; category: string; target: number; collected: number; arrears: number }> = {};
    const byChannelMap: Record<string, { channel: string; collected: number; count: number }> = {};
    const dailyMap: Record<string, { date: string; collected: number; count: number }> = {};

    for (const r of records) {
      const sc = r.sub_county || 'County HQ - Iten';
      if (!bySubCountyMap[sc]) bySubCountyMap[sc] = { subCounty: sc, target: 0, collected: 0, arrears: 0, count: 0 };
      bySubCountyMap[sc].target += Number(r.target_amount) || 0;
      bySubCountyMap[sc].collected += Number(r.collected_amount) || 0;
      bySubCountyMap[sc].arrears += Number(r.arrears_amount) || 0;
      bySubCountyMap[sc].count += 1;

      const st = r.revenue_stream || 'Other';
      if (!byStreamMap[st]) byStreamMap[st] = { stream: st, category: r.category, target: 0, collected: 0, arrears: 0 };
      byStreamMap[st].target += Number(r.target_amount) || 0;
      byStreamMap[st].collected += Number(r.collected_amount) || 0;
      byStreamMap[st].arrears += Number(r.arrears_amount) || 0;

      const ch = r.payment_channel || 'Bank_Deposit';
      if (!byChannelMap[ch]) byChannelMap[ch] = { channel: ch, collected: 0, count: 0 };
      byChannelMap[ch].collected += Number(r.collected_amount) || 0;
      byChannelMap[ch].count += 1;

      const d = r.collection_date || (r.created_at ? r.created_at.slice(0, 10) : 'Unknown');
      if (!dailyMap[d]) dailyMap[d] = { date: d, collected: 0, count: 0 };
      dailyMap[d].collected += Number(r.collected_amount) || 0;
      dailyMap[d].count += 1;
    }

    return {
      summary: {
        totalTarget,
        totalCollected,
        totalArrears,
        reconciledAmount,
        unreconciledCount,
        collectionRate: totalTarget > 0 ? Number(((totalCollected / totalTarget) * 100).toFixed(1)) : 0,
        activeCentresCount: centres.length,
        recordsCount: records.length,
      },
      bySubCounty: Object.values(bySubCountyMap),
      byStream: Object.values(byStreamMap),
      byChannel: Object.values(byChannelMap),
      dailyTrend: Object.values(dailyMap).sort((a, b) => a.date.localeCompare(b.date)).slice(-30),
      centres,
    };
  }

  /**
   * Authoritative salary calculation based on Kenya Public Service salary scale and statutory rates
   */
  public static calculateKenyaStatutoryDeductions(basic: number, houseAllowance = 0, commuterAllowance = 0, otherAllowances = 0) {
    const gross = basic + houseAllowance + commuterAllowance + otherAllowances;

    // 1. NSSF (Kenya NSSF Act 2013)
    // Tier 1: 6% of basic up to 7,000 = max 420
    // Tier 2: 6% of basic from 7,001 to 36,000 = max 1,740
    const nssfTier1 = Math.min(basic, 7000) * 0.06;
    const nssfTier2 = Math.max(0, Math.min(basic, 36000) - 7000) * 0.06;
    const nssf = Math.round(nssfTier1 + nssfTier2);

    // 2. SHIF (Social Health Insurance Fund) - 2.75% of gross, min 300
    const shif = Math.round(Math.max(300, gross * 0.0275));

    // 3. Affordable Housing Levy (1.5% of gross)
    const housingLevy = Math.round(gross * 0.015);

    // 4. Taxable Pay = Gross - NSSF
    const taxablePay = Math.max(0, gross - nssf);

    // 5. PAYE Tax Bands (Kenya Finance Act)
    let tax = 0;
    if (taxablePay <= 24000) {
      tax = taxablePay * 0.10;
    } else if (taxablePay <= 32333) {
      tax = (24000 * 0.10) + ((taxablePay - 24000) * 0.25);
    } else if (taxablePay <= 500000) {
      tax = (24000 * 0.10) + (8333 * 0.25) + ((taxablePay - 32333) * 0.30);
    } else if (taxablePay <= 800000) {
      tax = (24000 * 0.10) + (8333 * 0.25) + (467667 * 0.30) + ((taxablePay - 500000) * 0.325);
    } else {
      tax = (24000 * 0.10) + (8333 * 0.25) + (467667 * 0.30) + (300000 * 0.325) + ((taxablePay - 800000) * 0.35);
    }

    // Monthly Personal Relief (KES 2,400)
    const personalRelief = 2400;
    const paye = Math.round(Math.max(0, tax - personalRelief));

    const totalDeductions = paye + nssf + shif + housingLevy;
    const net = Math.max(0, gross - totalDeductions);

    return {
      gross,
      nssf,
      shif,
      housingLevy,
      paye,
      totalDeductions,
      net,
    };
  }

  /**
   * Update employee compensation details (Strictly prevents Finance Officer updating own compensation)
   */
  public static updateEmployeeCompensation(
    staffId: string,
    data: {
      basicSalary: number;
      houseAllowance?: number;
      commuterAllowance?: number;
      otherAllowances?: number;
      salaryScale?: string;
      bankName?: string;
      bankAccountMasked?: string;
      justification: string;
      authorizationRef: string;
    },
    user: UserSession
  ): any {
    const db = getDb();
    const staff = db.prepare('SELECT * FROM staff_records WHERE id = ?').get(staffId) as any;
    if (!staff) throw new Error('Employee record not found');

    // STRICT ANTI-FRAUD / SEPARATION OF DUTIES:
    // A Finance Officer cannot modify their own salary or compensation!
    if (user.national_id_or_payroll && (user.national_id_or_payroll === staff.staff_number || user.national_id_or_payroll === staff.national_id)) {
      throw new Error('Separation of Duties Violation: You cannot alter your own compensation or approve personal salary adjustments.');
    }
    if (user.email && user.email.toLowerCase() === staff.official_email.toLowerCase()) {
      throw new Error('Separation of Duties Violation: You cannot alter your own compensation or approve personal salary adjustments.');
    }

    const basic = Number(data.basicSalary) || 0;
    const house = Number(data.houseAllowance) || 0;
    const commuter = Number(data.commuterAllowance) || 0;
    const other = Number(data.otherAllowances) || 0;

    const computed = this.calculateKenyaStatutoryDeductions(basic, house, commuter, other);
    const now = new Date().toISOString();

    db.prepare(`
      UPDATE staff_records SET
        basic_salary = ?,
        house_allowance = ?,
        commuter_allowance = ?,
        other_allowances = ?,
        gross_salary = ?,
        net_salary = ?,
        statutory_deductions = ?,
        salary_scale = COALESCE(?, salary_scale),
        bank_name = COALESCE(?, bank_name),
        bank_account_masked = COALESCE(?, bank_account_masked),
        updated_at = ?
      WHERE id = ?
    `).run(
      basic,
      house,
      commuter,
      other,
      computed.gross,
      computed.net,
      computed.totalDeductions,
      data.salaryScale || null,
      data.bankName || null,
      data.bankAccountMasked || null,
      now,
      staffId
    );

    // Record auditable staff service history
    const historyId = `sh-${crypto.randomUUID().slice(0, 8)}`;
    db.prepare(`
      INSERT INTO staff_service_history (
        id, staff_id, staff_number, event_type, event_date, effective_date,
        title, description, previous_value, new_value, is_confidential,
        recorded_by, recorder_name, reference_letter_number, created_at
      ) VALUES (?, ?, ?, 'salary_adjustment', ?, ?, ?, ?, 1, ?, ?, ?, ?)
    `).run(
      historyId,
      staffId,
      staff.staff_number,
      now.split('T')[0],
      now.split('T')[0],
      'Authorized Salary & Emoluments Revision',
      `Compensation updated: Basic KES ${basic.toLocaleString()}, Gross KES ${computed.gross.toLocaleString()}, Net KES ${computed.net.toLocaleString()}. Justification: ${data.justification}`,
      JSON.stringify({ basic: staff.basic_salary, gross: staff.gross_salary, net: staff.net_salary }),
      JSON.stringify({ basic, gross: computed.gross, net: computed.net }),
      user.id,
      user.full_name,
      data.authorizationRef,
      now
    );

    return db.prepare('SELECT * FROM staff_records WHERE id = ?').get(staffId);
  }
}
