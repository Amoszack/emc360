import crypto from 'node:crypto';
import { getDb } from '../db';
import { logAudit, isDocketIsolatedUser, type UserSession } from '../auth';

export interface DocketKpiRecord {
  id: string;
  kpi_code: string;
  docket_id: string;
  docket_name?: string;
  docket_abbreviation?: string;
  sub_county: string;
  financial_year: string;
  indicator_name: string;
  unit: string;
  baseline_value: number;
  target_value: number;
  actual_value: number;
  achievement_pct: number;
  due_date: string;
  frequency: 'Monthly' | 'Quarterly' | 'Bi-Annual' | 'Annual';
  status: 'on_track' | 'at_risk' | 'overdue' | 'achieved' | 'not_started';
  owner_name: string;
  notes: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export class PerformanceService {
  public static initPerformanceDatabase(): void {
    const db = getDb();
    db.exec(`
      CREATE TABLE IF NOT EXISTS docket_kpis (
        id TEXT PRIMARY KEY,
        kpi_code TEXT UNIQUE NOT NULL,
        docket_id TEXT NOT NULL,
        sub_county TEXT NOT NULL DEFAULT 'Countywide',
        financial_year TEXT NOT NULL DEFAULT '2025/2026',
        indicator_name TEXT NOT NULL,
        unit TEXT NOT NULL DEFAULT '%',
        baseline_value REAL NOT NULL DEFAULT 0,
        target_value REAL NOT NULL DEFAULT 100,
        actual_value REAL NOT NULL DEFAULT 0,
        due_date TEXT NOT NULL,
        frequency TEXT NOT NULL DEFAULT 'Quarterly',
        status TEXT NOT NULL DEFAULT 'not_started',
        owner_name TEXT NOT NULL DEFAULT 'Docket Accounting Officer',
        notes TEXT,
        created_by TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (docket_id) REFERENCES dockets(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_kpi_docket ON docket_kpis(docket_id);
      CREATE INDEX IF NOT EXISTS idx_kpi_subcounty ON docket_kpis(sub_county);
      CREATE INDEX IF NOT EXISTS idx_kpi_status ON docket_kpis(status);

      CREATE TABLE IF NOT EXISTS kpi_periodic_reports (
        id TEXT PRIMARY KEY,
        report_code TEXT UNIQUE NOT NULL,
        title TEXT NOT NULL,
        reporting_period TEXT NOT NULL,
        docket_id TEXT,
        total_kpis INTEGER NOT NULL DEFAULT 0,
        achieved_count INTEGER NOT NULL DEFAULT 0,
        on_track_count INTEGER NOT NULL DEFAULT 0,
        overdue_count INTEGER NOT NULL DEFAULT 0,
        average_achievement_pct REAL NOT NULL DEFAULT 0,
        summary_json TEXT NOT NULL DEFAULT '{}',
        generated_by_id TEXT NOT NULL,
        generated_by_name TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS cidp_priorities (
        id TEXT PRIMARY KEY,
        priority_code TEXT UNIQUE NOT NULL,
        cidp_cycle TEXT NOT NULL DEFAULT 'CIDP 2023-2027',
        strategic_pillar TEXT NOT NULL,
        programme_name TEXT NOT NULL,
        docket_id TEXT NOT NULL,
        linked_budget_allocation_id TEXT,
        target_outcome TEXT NOT NULL,
        baseline_pct REAL NOT NULL DEFAULT 0,
        target_pct REAL NOT NULL DEFAULT 100,
        current_progress_pct REAL NOT NULL DEFAULT 0,
        financial_year TEXT NOT NULL DEFAULT '2025/2026',
        status TEXT NOT NULL DEFAULT 'active', -- active, on_track, at_risk, completed
        created_by TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (docket_id) REFERENCES dockets(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_cidp_docket ON cidp_priorities(docket_id);

      CREATE TABLE IF NOT EXISTS annual_work_plans (
        id TEXT PRIMARY KEY,
        awp_code TEXT UNIQUE NOT NULL,
        cidp_priority_id TEXT,
        docket_id TEXT NOT NULL,
        project_id TEXT,
        kpi_id TEXT,
        financial_year TEXT NOT NULL DEFAULT '2025/2026',
        activity_title TEXT NOT NULL,
        quarter TEXT NOT NULL DEFAULT 'Q1', -- Q1, Q2, Q3, Q4, Annual
        allocated_budget REAL NOT NULL DEFAULT 0,
        planned_output TEXT NOT NULL,
        actual_output TEXT,
        completion_pct REAL NOT NULL DEFAULT 0,
        responsible_officer TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'planned', -- planned, in_progress, delayed, completed
        created_by TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (cidp_priority_id) REFERENCES cidp_priorities(id) ON DELETE SET NULL,
        FOREIGN KEY (docket_id) REFERENCES dockets(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_awp_docket ON annual_work_plans(docket_id);
      CREATE INDEX IF NOT EXISTS idx_awp_cidp ON annual_work_plans(cidp_priority_id);
    `);
  }

  private static computeStatus(actual: number, target: number, dueDate: string): DocketKpiRecord['status'] {
    const pct = target > 0 ? (actual / target) * 100 : 0;
    if (pct >= 100) return 'achieved';
    const now = new Date();
    const due = new Date(dueDate);
    if (!isNaN(due.getTime()) && due < now && pct < 100) return 'overdue';
    if (actual === 0) return 'not_started';
    if (pct >= 65) return 'on_track';
    return 'at_risk';
  }

  public static listKpis(user: UserSession, filters?: { docketId?: string; subCounty?: string; status?: string; financialYear?: string }): DocketKpiRecord[] {
    const db = getDb();
    let sql = `
      SELECT k.*, d.name as docket_name, d.abbreviation as docket_abbreviation
      FROM docket_kpis k
      LEFT JOIN dockets d ON k.docket_id = d.id
      WHERE 1=1
    `;
    const params: any[] = [];

    if (isDocketIsolatedUser(user) && user.docket_id) {
      sql += ` AND k.docket_id = ?`;
      params.push(user.docket_id);
    } else if (filters?.docketId && filters.docketId !== 'all') {
      sql += ` AND k.docket_id = ?`;
      params.push(filters.docketId);
    }

    if (filters?.subCounty && filters.subCounty !== 'all') {
      sql += ` AND k.sub_county = ?`;
      params.push(filters.subCounty);
    }
    if (filters?.financialYear && filters.financialYear !== 'all') {
      sql += ` AND k.financial_year = ?`;
      params.push(filters.financialYear);
    }
    if (filters?.status && filters.status !== 'all') {
      sql += ` AND k.status = ?`;
      params.push(filters.status);
    }

    sql += ` ORDER BY k.due_date ASC, k.created_at DESC`;
    const rows = db.prepare(sql).all(...params) as any[];
    return rows.map(r => ({
      ...r,
      achievement_pct: r.target_value > 0 ? Math.min(100, Math.round((r.actual_value / r.target_value) * 100)) : 0,
    }));
  }

  public static createKpi(data: any, user: UserSession): DocketKpiRecord {
    const db = getDb();
    const docketId = isDocketIsolatedUser(user) && user.docket_id ? user.docket_id : data.docket_id;
    if (!docketId || !data.indicator_name || !data.due_date) {
      throw new Error('docket_id, indicator_name, and due_date are required.');
    }

    const docket = db.prepare('SELECT abbreviation FROM dockets WHERE id = ?').get(docketId) as any;
    const abbr = docket?.abbreviation || 'KPI';
    const code = `EMC/KPI/${abbr}/${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const id = crypto.randomUUID();
    const baseline = Number(data.baseline_value) || 0;
    const target = Number(data.target_value) || 100;
    const actual = Number(data.actual_value) || 0;
    const status = PerformanceService.computeStatus(actual, target, data.due_date);

    db.prepare(`
      INSERT INTO docket_kpis (
        id, kpi_code, docket_id, sub_county, financial_year, indicator_name, unit,
        baseline_value, target_value, actual_value, due_date, frequency, status,
        owner_name, notes, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      code,
      docketId,
      data.sub_county || 'Countywide',
      data.financial_year || '2025/2026',
      data.indicator_name.trim(),
      data.unit || '%',
      baseline,
      target,
      actual,
      data.due_date,
      data.frequency || 'Quarterly',
      status,
      data.owner_name || user.full_name,
      data.notes || null,
      user.id
    );

    logAudit({
      userId: user.id,
      userName: user.full_name,
      userRole: user.role,
      action: 'KPI_CREATED',
      resourceType: 'DOCKET_KPI',
      resourceId: id,
      details: { code, docketId, indicator_name: data.indicator_name, target, actual },
    });

    const row = db.prepare('SELECT k.*, d.name as docket_name, d.abbreviation as docket_abbreviation FROM docket_kpis k LEFT JOIN dockets d ON k.docket_id = d.id WHERE k.id = ?').get(id) as any;
    return {
      ...row,
      achievement_pct: row.target_value > 0 ? Math.min(100, Math.round((row.actual_value / row.target_value) * 100)) : 0,
    };
  }

  public static updateKpiProgress(id: string, data: { actual_value: number; notes?: string }, user: UserSession): DocketKpiRecord {
    const db = getDb();
    const existing = db.prepare('SELECT * FROM docket_kpis WHERE id = ?').get(id) as any;
    if (!existing) throw new Error('KPI record not found.');

    if (isDocketIsolatedUser(user) && user.docket_id && existing.docket_id !== user.docket_id) {
      throw new Error('Access denied: CECMs may only update KPIs within their assigned docket.');
    }

    const actual = Number(data.actual_value);
    const status = PerformanceService.computeStatus(actual, existing.target_value, existing.due_date);

    db.prepare(`
      UPDATE docket_kpis
      SET actual_value = ?, status = ?, notes = COALESCE(?, notes), updated_at = datetime('now')
      WHERE id = ?
    `).run(actual, status, data.notes || null, id);

    logAudit({
      userId: user.id,
      userName: user.full_name,
      userRole: user.role,
      action: 'KPI_PROGRESS_UPDATED',
      resourceType: 'DOCKET_KPI',
      resourceId: id,
      details: { code: existing.kpi_code, previousActual: existing.actual_value, newActual: actual, status },
    });

    const row = db.prepare('SELECT k.*, d.name as docket_name, d.abbreviation as docket_abbreviation FROM docket_kpis k LEFT JOIN dockets d ON k.docket_id = d.id WHERE k.id = ?').get(id) as any;
    return {
      ...row,
      achievement_pct: row.target_value > 0 ? Math.min(100, Math.round((row.actual_value / row.target_value) * 100)) : 0,
    };
  }

  public static getScorecards(user: UserSession) {
    const db = getDb();
    const kpis = PerformanceService.listKpis(user);
    const dockets = db.prepare('SELECT id, name, abbreviation FROM dockets ORDER BY name ASC').all() as any[];

    const docketScorecards = dockets
      .filter(d => !(isDocketIsolatedUser(user) && user.docket_id) || d.id === user.docket_id)
      .map(d => {
        const list = kpis.filter(k => k.docket_id === d.id);
        const avgPct = list.length > 0 ? Math.round(list.reduce((s, k) => s + k.achievement_pct, 0) / list.length) : 0;
        const projStats = db.prepare(`
          SELECT COUNT(*) as projectCount, COALESCE(AVG(progress_percentage), 0) as avgProjectProgress
          FROM projects WHERE docket_id = ?
        `).get(d.id) as any;
        return {
          docketId: d.id,
          docketName: d.name,
          abbreviation: d.abbreviation,
          kpiCount: list.length,
          achievedCount: list.filter(k => k.status === 'achieved').length,
          overdueCount: list.filter(k => k.status === 'overdue').length,
          avgAchievementPct: avgPct,
          projectCount: projStats?.projectCount || 0,
          avgProjectProgress: Math.round(projStats?.avgProjectProgress || 0),
        };
      });

    const subCounties = ['Keiyo North', 'Keiyo South', 'Marakwet East', 'Marakwet West', 'Countywide'];
    const subCountyScorecards = subCounties.map(sc => {
      const list = kpis.filter(k => k.sub_county === sc);
      const avgPct = list.length > 0 ? Math.round(list.reduce((s, k) => s + k.achievement_pct, 0) / list.length) : 0;
      const projStats = sc === 'Countywide'
        ? { count: 0 }
        : (db.prepare(`SELECT COUNT(*) as count FROM projects WHERE sub_county = ?`).get(sc) as any);
      return {
        subCounty: sc,
        kpiCount: list.length,
        achievedCount: list.filter(k => k.status === 'achieved').length,
        overdueCount: list.filter(k => k.status === 'overdue').length,
        avgAchievementPct: avgPct,
        projectsCount: projStats?.count || 0,
      };
    });

    const overdueAlerts = kpis.filter(k => k.status === 'overdue' || k.status === 'at_risk');

    return {
      summary: {
        totalKpis: kpis.length,
        achievedCount: kpis.filter(k => k.status === 'achieved').length,
        onTrackCount: kpis.filter(k => k.status === 'on_track').length,
        atRiskCount: kpis.filter(k => k.status === 'at_risk').length,
        overdueCount: kpis.filter(k => k.status === 'overdue').length,
        overallAchievementPct: kpis.length > 0 ? Math.round(kpis.reduce((s, k) => s + k.achievement_pct, 0) / kpis.length) : 0,
      },
      docketScorecards,
      subCountyScorecards,
      overdueAlerts,
    };
  }

  public static generatePeriodicReport(data: { reporting_period: string; docket_id?: string }, user: UserSession) {
    const db = getDb();
    const kpis = PerformanceService.listKpis(user, { docketId: data.docket_id });
    const scorecards = PerformanceService.getScorecards(user);
    const id = crypto.randomUUID();
    const code = `EMC/PERF-RPT/${new Date().getFullYear()}/${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const docketRow = data.docket_id && data.docket_id !== 'all'
      ? (db.prepare('SELECT name FROM dockets WHERE id = ?').get(data.docket_id) as any)
      : null;
    const title = `${docketRow ? docketRow.name : 'Countywide'} Performance Scorecard Report — ${data.reporting_period}`;

    const totalKpis = kpis.length;
    const achieved = kpis.filter(k => k.status === 'achieved').length;
    const onTrack = kpis.filter(k => k.status === 'on_track').length;
    const overdue = kpis.filter(k => k.status === 'overdue').length;
    const avgPct = totalKpis > 0 ? Math.round(kpis.reduce((s, k) => s + k.achievement_pct, 0) / totalKpis) : 0;

    db.prepare(`
      INSERT INTO kpi_periodic_reports (
        id, report_code, title, reporting_period, docket_id,
        total_kpis, achieved_count, on_track_count, overdue_count,
        average_achievement_pct, summary_json, generated_by_id, generated_by_name
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      code,
      title,
      data.reporting_period,
      data.docket_id && data.docket_id !== 'all' ? data.docket_id : null,
      totalKpis,
      achieved,
      onTrack,
      overdue,
      avgPct,
      JSON.stringify({ docketScorecards: scorecards.docketScorecards, subCountyScorecards: scorecards.subCountyScorecards }),
      user.id,
      user.full_name
    );

    return db.prepare('SELECT * FROM kpi_periodic_reports WHERE id = ?').get(id);
  }

  public static listPeriodicReports(user: UserSession) {
    const db = getDb();
    if (isDocketIsolatedUser(user) && user.docket_id) {
      return db.prepare('SELECT * FROM kpi_periodic_reports WHERE docket_id = ? OR docket_id IS NULL ORDER BY created_at DESC').all(user.docket_id);
    }
    return db.prepare('SELECT * FROM kpi_periodic_reports ORDER BY created_at DESC').all();
  }

  // =========================================================================
  // CIDP 2023-2027 & ANNUAL WORK PLAN (ADP) STRATEGIC MONITORING
  // =========================================================================

  public static listCidpPriorities(user: UserSession, filters?: { docketId?: string; financialYear?: string }) {
    const db = getDb();
    let sql = `
      SELECT cp.*, d.name as docket_name, d.abbreviation as docket_abbreviation,
             ba.vote_head_code, ba.vote_head_name, ba.current_amount as linked_budget_amount,
             (SELECT COUNT(*) FROM annual_work_plans awp WHERE awp.cidp_priority_id = cp.id) as workplans_count,
             (SELECT COALESCE(SUM(awp.allocated_budget), 0) FROM annual_work_plans awp WHERE awp.cidp_priority_id = cp.id) as workplans_budget_sum
      FROM cidp_priorities cp
      LEFT JOIN dockets d ON cp.docket_id = d.id
      LEFT JOIN budget_allocations ba ON cp.linked_budget_allocation_id = ba.id
      WHERE 1=1
    `;
    const params: any[] = [];
    if (isDocketIsolatedUser(user) && user.docket_id) {
      sql += ' AND cp.docket_id = ?';
      params.push(user.docket_id);
    } else if (filters?.docketId && filters.docketId !== 'all') {
      sql += ' AND cp.docket_id = ?';
      params.push(filters.docketId);
    }
    if (filters?.financialYear && filters.financialYear !== 'all') {
      sql += ' AND cp.financial_year = ?';
      params.push(filters.financialYear);
    }
    sql += ' ORDER BY cp.created_at DESC';
    return db.prepare(sql).all(...params);
  }

  public static createCidpPriority(data: any, user: UserSession) {
    const db = getDb();
    const docketId = isDocketIsolatedUser(user) && user.docket_id ? user.docket_id : data.docket_id;
    if (!docketId || !data.strategic_pillar || !data.programme_name || !data.target_outcome) {
      throw new Error('Docket, strategic pillar, programme name, and target outcome are required.');
    }
    const docket = db.prepare('SELECT abbreviation FROM dockets WHERE id = ?').get(docketId) as any;
    const abbr = docket?.abbreviation || 'GEN';
    const id = `cidp-${crypto.randomUUID().slice(0, 8)}`;
    const code = `EMC/CIDP/${abbr}/${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

    db.prepare(`
      INSERT INTO cidp_priorities (
        id, priority_code, cidp_cycle, strategic_pillar, programme_name, docket_id,
        linked_budget_allocation_id, target_outcome, baseline_pct, target_pct,
        current_progress_pct, financial_year, status, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      code,
      data.cidp_cycle || 'CIDP 2023-2027',
      data.strategic_pillar.trim(),
      data.programme_name.trim(),
      docketId,
      data.linked_budget_allocation_id || null,
      data.target_outcome.trim(),
      Number(data.baseline_pct) || 0,
      Number(data.target_pct) || 100,
      Number(data.current_progress_pct) || 0,
      data.financial_year || '2025/2026',
      data.status || 'active',
      user.id
    );

    logAudit({
      userId: user.id,
      userName: user.full_name,
      userRole: user.role,
      action: 'CIDP_PRIORITY_CREATED',
      resourceType: 'CIDP_PRIORITY',
      resourceId: id,
      details: { code, docketId, programme: data.programme_name },
    });

    return db.prepare('SELECT cp.*, d.name as docket_name FROM cidp_priorities cp LEFT JOIN dockets d ON cp.docket_id = d.id WHERE cp.id = ?').get(id);
  }

  public static updateCidpPriority(id: string, data: { current_progress_pct?: number; status?: string }, user: UserSession) {
    const db = getDb();
    const existing = db.prepare('SELECT * FROM cidp_priorities WHERE id = ?').get(id) as any;
    if (!existing) throw new Error('CIDP priority not found.');
    if (isDocketIsolatedUser(user) && user.docket_id && existing.docket_id !== user.docket_id) {
      throw new Error('Access denied: CECMs may only update CIDP priorities in their assigned docket.');
    }
    const pct = data.current_progress_pct !== undefined ? Math.min(100, Math.max(0, Number(data.current_progress_pct))) : existing.current_progress_pct;
    const status = data.status || (pct >= 100 ? 'completed' : pct >= 50 ? 'on_track' : existing.status);
    db.prepare(`UPDATE cidp_priorities SET current_progress_pct = ?, status = ?, updated_at = datetime('now') WHERE id = ?`).run(pct, status, id);
    return db.prepare('SELECT cp.*, d.name as docket_name FROM cidp_priorities cp LEFT JOIN dockets d ON cp.docket_id = d.id WHERE cp.id = ?').get(id);
  }

  public static listAnnualWorkPlans(user: UserSession, filters?: { docketId?: string; cidpPriorityId?: string; financialYear?: string }) {
    const db = getDb();
    let sql = `
      SELECT awp.*, d.name as docket_name, d.abbreviation as docket_abbreviation,
             cp.programme_name as cidp_programme_name, cp.strategic_pillar,
             p.title as project_title, p.project_code,
             k.indicator_name as kpi_indicator_name
      FROM annual_work_plans awp
      LEFT JOIN dockets d ON awp.docket_id = d.id
      LEFT JOIN cidp_priorities cp ON awp.cidp_priority_id = cp.id
      LEFT JOIN projects p ON awp.project_id = p.id
      LEFT JOIN docket_kpis k ON awp.kpi_id = k.id
      WHERE 1=1
    `;
    const params: any[] = [];
    if (isDocketIsolatedUser(user) && user.docket_id) {
      sql += ' AND awp.docket_id = ?';
      params.push(user.docket_id);
    } else if (filters?.docketId && filters.docketId !== 'all') {
      sql += ' AND awp.docket_id = ?';
      params.push(filters.docketId);
    }
    if (filters?.cidpPriorityId && filters.cidpPriorityId !== 'all') {
      sql += ' AND awp.cidp_priority_id = ?';
      params.push(filters.cidpPriorityId);
    }
    if (filters?.financialYear && filters.financialYear !== 'all') {
      sql += ' AND awp.financial_year = ?';
      params.push(filters.financialYear);
    }
    sql += ' ORDER BY awp.created_at DESC';
    return db.prepare(sql).all(...params);
  }

  public static createAnnualWorkPlan(data: any, user: UserSession) {
    const db = getDb();
    const docketId = isDocketIsolatedUser(user) && user.docket_id ? user.docket_id : data.docket_id;
    if (!docketId || !data.activity_title || !data.planned_output) {
      throw new Error('Docket, activity title, and planned output are required.');
    }
    const docket = db.prepare('SELECT abbreviation FROM dockets WHERE id = ?').get(docketId) as any;
    const abbr = docket?.abbreviation || 'AWP';
    const id = `awp-${crypto.randomUUID().slice(0, 8)}`;
    const code = `EMC/AWP/${abbr}/${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

    db.prepare(`
      INSERT INTO annual_work_plans (
        id, awp_code, cidp_priority_id, docket_id, project_id, kpi_id,
        financial_year, activity_title, quarter, allocated_budget,
        planned_output, actual_output, completion_pct, responsible_officer, status, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      code,
      data.cidp_priority_id || null,
      docketId,
      data.project_id || null,
      data.kpi_id || null,
      data.financial_year || '2025/2026',
      data.activity_title.trim(),
      data.quarter || 'Q1',
      Number(data.allocated_budget) || 0,
      data.planned_output.trim(),
      data.actual_output || null,
      Number(data.completion_pct) || 0,
      data.responsible_officer || user.full_name,
      data.status || 'planned',
      user.id
    );

    logAudit({
      userId: user.id,
      userName: user.full_name,
      userRole: user.role,
      action: 'ANNUAL_WORK_PLAN_CREATED',
      resourceType: 'ANNUAL_WORK_PLAN',
      resourceId: id,
      details: { code, docketId, activity: data.activity_title },
    });

    return db.prepare('SELECT * FROM annual_work_plans WHERE id = ?').get(id);
  }

  public static updateAnnualWorkPlan(id: string, data: { completion_pct?: number; actual_output?: string; status?: string }, user: UserSession) {
    const db = getDb();
    const existing = db.prepare('SELECT * FROM annual_work_plans WHERE id = ?').get(id) as any;
    if (!existing) throw new Error('Annual Work Plan record not found.');
    if (isDocketIsolatedUser(user) && user.docket_id && existing.docket_id !== user.docket_id) {
      throw new Error('Access denied: CECMs may only update work plans in their assigned docket.');
    }

    const pct = data.completion_pct !== undefined ? Math.min(100, Math.max(0, Number(data.completion_pct))) : existing.completion_pct;
    const status = data.status || (pct >= 100 ? 'completed' : pct > 0 ? 'in_progress' : existing.status);

    db.prepare(`
      UPDATE annual_work_plans
      SET completion_pct = ?,
          actual_output = COALESCE(?, actual_output),
          status = ?,
          updated_at = datetime('now')
      WHERE id = ?
    `).run(pct, data.actual_output || null, status, id);

    // Recompute linked CIDP priority average progress if linked
    if (existing.cidp_priority_id) {
      const avgRow = db.prepare('SELECT AVG(completion_pct) as avg_pct FROM annual_work_plans WHERE cidp_priority_id = ?').get(existing.cidp_priority_id) as any;
      if (avgRow && avgRow.avg_pct !== null) {
        const cPct = Math.round(avgRow.avg_pct);
        db.prepare(`UPDATE cidp_priorities SET current_progress_pct = ?, updated_at = datetime('now') WHERE id = ?`).run(cPct, existing.cidp_priority_id);
      }
    }

    return db.prepare('SELECT * FROM annual_work_plans WHERE id = ?').get(id);
  }
}
