import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../../lib/api';
import { useBrand } from '../../context/BrandContext';
import type {
  Docket,
  Project,
  KpiScorecardsResponse,
  DocketKpiRecord,
  CidpPriorityRecord,
  AnnualWorkPlanRecord,
} from '../../types';
import { OfficialLetterhead } from '../brand/OfficialLetterhead';
import {
  BarChart3,
  Download,
  Printer,
  X,
  ShieldCheck,
  Award,
  Target,
  CalendarRange,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import { ChartCard, CircularProgressGauge, DOCKET_PALETTE, EmcTooltip, formatKshCompact } from '../charts';

type ReportTab = 'statutory' | 'kpis' | 'cidp';

export const ReportsAnalytics: React.FC = () => {
  const { brand } = useBrand();
  const [activeTab, setActiveTab] = useState<ReportTab>('statutory');
  const [dockets, setDockets] = useState<Docket[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [scorecards, setScorecards] = useState<KpiScorecardsResponse | null>(null);
  const [kpis, setKpis] = useState<DocketKpiRecord[]>([]);
  const [cidpPriorities, setCidpPriorities] = useState<CidpPriorityRecord[]>([]);
  const [workPlans, setWorkPlans] = useState<AnnualWorkPlanRecord[]>([]);
  const [filterDocket, setFilterDocket] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [showPrintModal, setShowPrintModal] = useState(false);

  const loadReportsData = useCallback(async () => {
    setLoading(true);
    try {
      const [d, p, sc, kpiList, cidpList, awpList] = await Promise.all([
        api.getDockets().catch(() => []),
        api.getProjects(filterDocket !== 'all' ? { docketId: filterDocket } : {}).catch(() => []),
        api.getPerformanceScorecards().catch(() => null),
        api.getPerformanceKpis(filterDocket !== 'all' ? { docketId: filterDocket } : {}).catch(() => []),
        api.getCidpPriorities(filterDocket !== 'all' ? { docketId: filterDocket } : {}).catch(() => []),
        api.getAnnualWorkPlans(filterDocket !== 'all' ? { docketId: filterDocket } : {}).catch(() => []),
      ]);
      setDockets(d);
      setProjects(p);
      setScorecards(sc);
      setKpis(kpiList);
      setCidpPriorities(cidpList);
      setWorkPlans(awpList);
    } finally {
      setLoading(false);
    }
  }, [filterDocket]);

  useEffect(() => {
    loadReportsData();
  }, [loadReportsData]);

  const totalBudget = projects.reduce((sum, p) => sum + (p.budget_allocated || 0), 0);
  const totalExpenditure = projects.reduce((sum, p) => sum + (p.expenditure_to_date || 0), 0);
  const completedProjects = projects.filter(p => p.status === 'completed').length;
  const ongoingProjects = projects.filter(p => p.status === 'ongoing').length;

  const formatKES = (val: number) => `KES ${Number(val || 0).toLocaleString()}`;

  const handleExportCSV = () => {
    const headers = 'Project Code,Title,Docket,Sub-County,Ward,Financial Year,Budget (KES),Status,Progress\n';
    const rows = projects
      .map(
        p =>
          `"${p.project_code}","${p.title.replace(/"/g, '""')}","${p.docket_abbreviation || p.docket_name}","${p.sub_county}","${p.ward}","${p.financial_year}",${p.budget_allocated},"${p.status}",${p.progress_percentage}%`
      )
      .join('\n');

    const blob = new Blob([headers + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `EMC_360_Performance_Report_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white rounded-xl border border-[#DCE3DE] p-5 shadow-xs">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 min-w-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] font-bold text-[#D4A72C] uppercase tracking-wider">
                CIDP, KPI Scorecards &amp; Statutory Reporting
              </span>
              <span className="text-slate-300">·</span>
              <span className="text-xs text-[#52665A] font-mono">Performance Monitoring Unit</span>
              <span className="text-slate-300">·</span>
              <span className="text-xs text-[#14532D] font-semibold">{brand.countyMotto}</span>
            </div>
            <h1 className="text-xl font-bold text-[#14532D] tracking-tight mt-0.5">
              County Performance &amp; Reports
            </h1>
            <p className="text-xs text-[#52665A] mt-1 max-w-2xl leading-relaxed">
              Consolidated County Integrated Development Plan (CIDP) attainment, ministerial docket KPI scorecards, PFM Act statutory returns, and official executive letterhead briefs.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start xl:self-auto w-full xl:w-auto min-w-0">
            <select
              value={filterDocket}
              onChange={e => setFilterDocket(e.target.value)}
              aria-label="Filter reports by docket"
              className="w-full sm:w-auto max-w-full min-w-0 px-2.5 py-1.5 bg-[#F3F5F4] border border-[#DCE3DE] rounded-md text-xs text-[#24332B]"
            >
              <option value="all">All County Dockets</option>
              {dockets.map(d => (
                <option key={d.id} value={d.id}>
                  {d.abbreviation} — {d.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={loadReportsData}
              disabled={loading}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#24332B] bg-[#F3F5F4] hover:bg-[#E8ECE9] border border-[#DCE3DE] rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>

            <button
              type="button"
              onClick={() => setShowPrintModal(true)}
              className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#14532D] hover:bg-[#166534] rounded-md transition-colors shadow-xs whitespace-nowrap shrink-0"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Official Executive Brief</span>
            </button>

            <button
              type="button"
              onClick={handleExportCSV}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#24332B] bg-[#F3F5F4] hover:bg-[#E8ECE9] border border-[#DCE3DE] rounded-md transition-colors shadow-xs whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {/* Sub-Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 mt-4 pt-3">
          {[
            { id: 'statutory', label: 'Statutory Summary & Accountability', icon: BarChart3 },
            { id: 'kpis', label: `Departmental KPI Scorecards (${kpis.length})`, icon: Award },
            { id: 'cidp', label: `CIDP Priorities & Annual Work Plans (${cidpPriorities.length})`, icon: Target },
          ].map(tab => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as ReportTab)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-md text-xs font-semibold transition-colors max-w-full whitespace-normal text-left sm:whitespace-nowrap ${
                  active
                    ? 'bg-[#14532D] text-white'
                    : 'bg-[#F3F5F4] text-[#52665A] hover:text-[#14532D] hover:bg-emerald-50/70'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: STATUTORY SUMMARY & EXECUTIVE BRIEF */}
      {activeTab === 'statutory' && (() => {
        const docketSummaryRows = dockets
          .filter(d => filterDocket === 'all' || d.id === filterDocket)
          .map(d => {
            const dp = projects.filter(p => p.docket_id === d.id);
            const budget = dp.reduce((s, p) => s + (p.budget_allocated || 0), 0);
            const spent = dp.reduce((s, p) => s + (p.expenditure_to_date || 0), 0);
            return {
              id: d.id,
              abbr: d.abbreviation,
              name: d.name,
              projectCount: dp.length,
              budget,
              budgetM: Number((budget / 1_000_000).toFixed(2)),
              spentM: Number((spent / 1_000_000).toFixed(2)),
            };
          });
        const absorptionPct = totalBudget > 0 ? Math.round((totalExpenditure / totalBudget) * 100) : 0;
        const completionPct = projects.length > 0 ? Math.round((completedProjects / projects.length) * 100) : 0;

        return (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white rounded-xl border border-[#DCE3DE] p-5 shadow-xs">
              <p className="text-xs text-[#52665A] uppercase font-medium">Total Capital Portfolio</p>
              <p className="font-mono text-xl font-bold text-[#24332B] mt-1 tabular-nums">{formatKES(totalBudget)}</p>
              <p className="text-[11px] text-[#52665A] mt-1 tabular-nums">{projects.length} Total Projects Registered</p>
            </div>

            <div className="bg-white rounded-xl border border-[#DCE3DE] p-5 shadow-xs">
              <p className="text-xs text-[#52665A] uppercase font-medium">Recorded Expenditure</p>
              <p className="font-mono text-xl font-bold text-[#D4A72C] mt-1 tabular-nums">{formatKES(totalExpenditure)}</p>
              <p className="text-[11px] text-[#52665A] mt-1 tabular-nums">
                {totalBudget > 0 ? ((totalExpenditure / totalBudget) * 100).toFixed(1) : 0}% Absorption Rate
              </p>
            </div>

            <div className="bg-white rounded-xl border border-[#DCE3DE] p-5 shadow-xs">
              <p className="text-xs text-[#52665A] uppercase font-medium">Completed &amp; Handed Over</p>
              <p className="font-mono text-xl font-bold text-emerald-700 mt-1 tabular-nums">{completedProjects}</p>
              <p className="text-[11px] text-[#52665A] mt-1 tabular-nums">
                {projects.length > 0 ? ((completedProjects / projects.length) * 100).toFixed(0) : 0}% Completion Rate ({ongoingProjects} Ongoing)
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 min-w-0">
            <div className="xl:col-span-3 bg-white rounded-xl border border-[#DCE3DE] p-5 shadow-xs flex flex-col justify-around gap-4 min-w-0">
              <CircularProgressGauge
                value={absorptionPct}
                label="Capital Absorption"
                sublabel={formatKshCompact(totalExpenditure)}
                tone="gold"
                size={112}
              />
              <div className="border-t border-slate-100 pt-3">
                <CircularProgressGauge
                  value={completionPct}
                  label="Completion Rate"
                  sublabel={`${completedProjects} of ${projects.length} projects`}
                  tone="emerald"
                  size={112}
                />
              </div>
            </div>

            <ChartCard
              className="xl:col-span-4"
              title="Capital Allocation Share"
              subtitle="PFM Act portfolio distribution by docket"
              exportFilename="emc-statutory-budget-share"
              csvRows={docketSummaryRows.map(r => ({
                docket: r.name,
                abbr: r.abbr,
                projects: r.projectCount,
                budgetKES: r.budget,
              }))}
            >
              {docketSummaryRows.filter(r => r.budget > 0).length === 0 ? (
                <div className="flex-1 flex items-center justify-center py-12 text-xs text-[#52665A]">
                  No capital allocations recorded.
                </div>
              ) : (
                <div className="w-full h-[270px] min-w-0">
                  <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                    <PieChart>
                      <Pie
                        data={docketSummaryRows.filter(r => r.budget > 0)}
                        dataKey="budget"
                        nameKey="abbr"
                        cx="50%"
                        cy="46%"
                        innerRadius="46%"
                        outerRadius="74%"
                        paddingAngle={2}
                      >
                        {docketSummaryRows.filter(r => r.budget > 0).map((entry, idx) => (
                          <Cell key={entry.id} fill={DOCKET_PALETTE[idx % DOCKET_PALETTE.length]} />
                        ))}
                      </Pie>
                      <Tooltip content={<EmcTooltip formatter={(v) => formatKshCompact(v)} />} />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </ChartCard>

            <ChartCard
              className="xl:col-span-5"
              title="Docket Allocation vs. Expenditure (KES M)"
              subtitle="Statutory development budget utilization across dockets"
              exportFilename="emc-statutory-budget-vs-spent"
              csvRows={docketSummaryRows}
            >
              <div className="w-full h-[270px] min-w-0">
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <BarChart data={docketSummaryRows} margin={{ top: 10, right: 12, left: -10, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8E4" vertical={false} />
                    <XAxis dataKey="abbr" tick={{ fontSize: 10, fill: '#52665A', fontWeight: 600 }} axisLine={{ stroke: '#DCE3DE' }} tickLine={false} interval={0} angle={-20} textAnchor="end" height={42} />
                    <YAxis tick={{ fontSize: 11, fill: '#52665A' }} axisLine={false} tickLine={false} />
                    <Tooltip content={<EmcTooltip formatter={(v) => `KES ${v}M`} />} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="budgetM" name="Allocated (KES M)" fill="#14532D" radius={[4, 4, 0, 0]} maxBarSize={22} />
                    <Bar dataKey="spentM" name="Expenditure (KES M)" fill="#D4A72C" radius={[4, 4, 0, 0]} maxBarSize={22} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>
          </div>

          <div className="bg-white rounded-xl border border-[#DCE3DE] p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-[#E8ECE9]">
              <h3 className="text-sm font-bold text-[#14532D]">Docket Statutory Summary &amp; Accountability</h3>
              <span className="text-[11px] text-[#52665A] font-mono">PFM Act Statutory Returns</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F3F5F4] border-b border-[#DCE3DE] text-[#52665A] uppercase text-[10px] font-bold">
                  <tr>
                    <th className="py-2.5 px-3">Docket Portfolio</th>
                    <th className="py-2.5 px-3">Assigned CECM</th>
                    <th className="py-2.5 px-3 text-right">Projects</th>
                    <th className="py-2.5 px-3 text-right">Budget (KES)</th>
                    <th className="py-2.5 px-3 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8ECE9] tabular-nums">
                  {dockets
                    .filter(d => filterDocket === 'all' || d.id === filterDocket)
                    .map(d => {
                      const docketProjects = projects.filter(p => p.docket_id === d.id);
                      const docketBudget = docketProjects.reduce((s, p) => s + (p.budget_allocated || 0), 0);
                      return (
                        <tr key={d.id} className="hover:bg-slate-50 transition-colors">
                          <td className="py-3 px-3 font-semibold text-[#24332B]">
                            {d.abbreviation} — {d.name}
                          </td>
                          <td className="py-3 px-3 text-[#52665A]">
                            {d.cecm_name || 'Cabinet Secretary Appointee'}
                          </td>
                          <td className="py-3 px-3 text-right font-mono text-[#24332B] font-bold">
                            {docketProjects.length}
                          </td>
                          <td className="py-3 px-3 text-right font-mono text-[#14532D] font-bold">
                            {formatKES(docketBudget)}
                          </td>
                          <td className="py-3 px-3 text-center">
                            <span className="px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                              Operational
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </div>
        </>
        );
      })()}

      {/* TAB 2: DEPARTMENTAL KPI SCORECARDS & TARGETS */}
      {activeTab === 'kpis' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="bg-white border border-[#DCE3DE] rounded-xl p-4">
              <p className="text-[11px] font-bold text-[#52665A] uppercase">Registered KPIs</p>
              <p className="text-2xl font-bold text-[#14532D] mt-1 tabular-nums">{scorecards?.summary.totalKpis ?? 0}</p>
            </div>
            <div className="bg-white border border-[#DCE3DE] rounded-xl p-4">
              <p className="text-[11px] font-bold text-[#52665A] uppercase">Overall Attainment</p>
              <p className="text-2xl font-bold text-[#14532D] mt-1 tabular-nums">{scorecards?.summary.overallAchievementPct ?? 0}%</p>
            </div>
            <div className="bg-white border border-[#DCE3DE] rounded-xl p-4">
              <p className="text-[11px] font-bold text-[#52665A] uppercase">Achieved</p>
              <p className="text-2xl font-bold text-emerald-700 mt-1 tabular-nums">{scorecards?.summary.achievedCount ?? 0}</p>
            </div>
            <div className="bg-white border border-[#DCE3DE] rounded-xl p-4">
              <p className="text-[11px] font-bold text-[#52665A] uppercase">At Risk</p>
              <p className="text-2xl font-bold text-amber-700 mt-1 tabular-nums">{scorecards?.summary.atRiskCount ?? 0}</p>
            </div>
            <div className="bg-white border border-[#DCE3DE] rounded-xl p-4">
              <p className="text-[11px] font-bold text-[#52665A] uppercase">Overdue Targets</p>
              <p className={`text-2xl font-bold mt-1 tabular-nums ${(scorecards?.summary.overdueCount ?? 0) > 0 ? 'text-rose-700' : 'text-slate-600'}`}>
                {scorecards?.summary.overdueCount ?? 0}
              </p>
            </div>
          </div>

          {(scorecards?.docketScorecards?.length ?? 0) > 0 && (
            <ChartCard
              title="Docket KPI Attainment vs. Project Progress (%)"
              subtitle="Verified departmental KPI scorecards compared against physical project completion."
              icon={<Award className="w-4 h-4 text-[#D4A72C]" />}
              exportFilename="emc-reports-kpi-scorecards"
              csvRows={(scorecards?.docketScorecards || []).filter(ds => filterDocket === 'all' || ds.docketId === filterDocket)}
            >
              <div className="w-full h-[260px] min-w-0">
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <BarChart
                    data={(scorecards?.docketScorecards || []).filter(ds => filterDocket === 'all' || ds.docketId === filterDocket)}
                    margin={{ top: 10, right: 12, left: -10, bottom: 8 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8E4" vertical={false} />
                    <XAxis dataKey="abbreviation" tick={{ fontSize: 11, fill: '#52665A', fontWeight: 600 }} axisLine={{ stroke: '#DCE3DE' }} tickLine={false} interval={0} angle={-18} textAnchor="end" height={42} />
                    <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 11, fill: '#52665A' }} axisLine={false} tickLine={false} />
                    <Tooltip content={<EmcTooltip formatter={(v) => `${v}%`} />} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="avgAchievementPct" name="KPI Attainment %" fill="#14532D" radius={[4, 4, 0, 0]} maxBarSize={24} />
                    <Bar dataKey="avgProjectProgress" name="Project Progress %" fill="#D4A72C" radius={[4, 4, 0, 0]} maxBarSize={24} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>
          )}

          <div className="bg-white border border-[#DCE3DE] rounded-xl p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-[#14532D] flex items-center gap-2">
                <Award className="w-4 h-4 text-[#D4A72C]" />
                <span>Docket Performance Scorecards</span>
              </h3>
              <span className="text-[11px] font-mono text-[#52665A]">Verified Departmental KPIs</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#F3F5F4] border-b border-[#DCE3DE] text-[10px] font-bold text-[#52665A] uppercase">
                    <th className="py-2.5 px-3">County Docket</th>
                    <th className="py-2.5 px-3 text-right">KPIs</th>
                    <th className="py-2.5 px-3 text-right">Achieved</th>
                    <th className="py-2.5 px-3 text-right">Overdue</th>
                    <th className="py-2.5 px-3">Average Attainment</th>
                    <th className="py-2.5 px-3 text-right">Project Progress Avg</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {(scorecards?.docketScorecards || [])
                    .filter(ds => filterDocket === 'all' || ds.docketId === filterDocket)
                    .map(ds => (
                      <tr key={ds.docketId} className="hover:bg-slate-50">
                        <td className="py-3 px-3">
                          <div className="font-semibold text-[#14532D]">{ds.docketName}</div>
                          <div className="text-[10px] font-mono text-[#52665A]">{ds.abbreviation}</div>
                        </td>
                        <td className="py-3 px-3 text-right font-mono">{ds.kpiCount}</td>
                        <td className="py-3 px-3 text-right font-mono text-emerald-700 font-semibold">{ds.achievedCount}</td>
                        <td className={`py-3 px-3 text-right font-mono font-semibold ${ds.overdueCount > 0 ? 'text-rose-700' : 'text-slate-500'}`}>
                          {ds.overdueCount}
                        </td>
                        <td className="py-3 px-3 min-w-[180px]">
                          <div className="flex items-center gap-2">
                            <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                              <div className="h-full bg-[#14532D]" style={{ width: `${Math.min(100, ds.avgAchievementPct)}%` }} />
                            </div>
                            <span className="font-mono font-semibold text-[#14532D] w-10 text-right">{ds.avgAchievementPct}%</span>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-[#52665A]">
                          {ds.projectCount > 0 ? `${ds.avgProjectProgress}% (${ds.projectCount})` : '—'}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>

          {scorecards && scorecards.overdueAlerts.length > 0 && (
            <div className="bg-white border border-[#DCE3DE] rounded-xl p-5 shadow-xs space-y-3">
              <h3 className="text-xs font-bold text-[#14532D] uppercase tracking-wider flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                <span>Overdue &amp; At-Risk Performance Targets ({scorecards.overdueAlerts.length})</span>
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {scorecards.overdueAlerts.map(a => (
                  <div key={a.id} className="p-3 border border-amber-200 bg-amber-50/50 rounded-lg text-xs">
                    <div className="flex items-center justify-between font-mono text-[10px] font-bold uppercase text-rose-700">
                      <span>{a.kpi_code} · {a.status}</span>
                      <span>Due {a.due_date}</span>
                    </div>
                    <p className="font-bold text-[#24332B] mt-1">{a.indicator_name}</p>
                    <p className="text-[11px] text-[#52665A] mt-0.5 tabular-nums">
                      {a.docket_name} ({a.sub_county}) — {a.actual_value}/{a.target_value} {a.unit} ({a.achievement_pct}%)
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: CIDP PRIORITIES & ANNUAL WORK PLANS */}
      {activeTab === 'cidp' && (
        <div className="space-y-5">
          {cidpPriorities.length > 0 && (
            <ChartCard
              title="CIDP Strategic Programme Progress vs. Target (%)"
              subtitle="5-Year County Integrated Development Plan (2023–2027) attainment rollup."
              icon={<Target className="w-4 h-4 text-[#D4A72C]" />}
              exportFilename="emc-reports-cidp-progress"
              csvRows={cidpPriorities.map(c => ({
                code: c.priority_code,
                programme: c.programme_name,
                docket: c.docket_name || c.docket_id,
                currentPct: c.current_progress_pct,
                targetPct: c.target_pct,
              }))}
            >
              <div className="w-full h-[250px] min-w-0">
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <BarChart data={cidpPriorities.slice(0, 12)} margin={{ top: 10, right: 12, left: -10, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8E4" vertical={false} />
                    <XAxis dataKey="priority_code" tick={{ fontSize: 10, fill: '#52665A', fontWeight: 600 }} axisLine={{ stroke: '#DCE3DE' }} tickLine={false} />
                    <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 11, fill: '#52665A' }} axisLine={false} tickLine={false} />
                    <Tooltip content={<EmcTooltip formatter={(v) => `${v}%`} />} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="current_progress_pct" name="Current Attainment %" fill="#14532D" radius={[4, 4, 0, 0]} maxBarSize={24} />
                    <Bar dataKey="target_pct" name="Target %" fill="#D4A72C" radius={[4, 4, 0, 0]} maxBarSize={24} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>
          )}

          <div className="bg-white border border-[#DCE3DE] rounded-xl p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-[#14532D] flex items-center gap-2">
                <Target className="w-4 h-4 text-[#D4A72C]" />
                <span>CIDP Strategic Priorities (2023–2027)</span>
              </h3>
              <span className="text-[11px] font-mono text-[#52665A] tabular-nums">{cidpPriorities.length} programmes</span>
            </div>

            {cidpPriorities.length === 0 ? (
              <p className="text-xs text-[#52665A] py-6 text-center">No CIDP strategic priorities registered for the selected filter.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#F3F5F4] border-b border-[#DCE3DE] text-[10px] font-bold text-[#52665A] uppercase">
                      <th className="py-2.5 px-3">Code &amp; Cycle</th>
                      <th className="py-2.5 px-3">Strategic Pillar &amp; Programme</th>
                      <th className="py-2.5 px-3">Docket / Target Outcome</th>
                      <th className="py-2.5 px-3">Attainment Rollup</th>
                      <th className="py-2.5 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {cidpPriorities.map(c => (
                      <tr key={c.id} className="hover:bg-slate-50">
                        <td className="py-3 px-3 font-mono">
                          <div className="font-bold text-[#14532D]">{c.priority_code}</div>
                          <div className="text-[10px] text-[#52665A]">{c.cidp_cycle} · {c.financial_year}</div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-semibold text-[#24332B]">{c.programme_name}</div>
                          <div className="text-[11px] text-[#52665A]">{c.strategic_pillar}</div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-medium text-[#14532D]">{c.docket_name || c.docket_id}</div>
                          <div className="text-[11px] text-[#52665A]">{c.target_outcome}</div>
                        </td>
                        <td className="py-3 px-3 min-w-[160px]">
                          <div className="flex items-center gap-2">
                            <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                              <div className="h-full bg-[#14532D]" style={{ width: `${Math.min(100, c.current_progress_pct)}%` }} />
                            </div>
                            <span className="font-mono font-bold text-[#14532D]">{c.current_progress_pct}%</span>
                          </div>
                        </td>
                        <td className="py-3 px-3 font-mono text-[11px] uppercase font-bold text-[#14532D]">
                          {c.status.replace(/_/g, ' ')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="bg-white border border-[#DCE3DE] rounded-xl p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-[#14532D] flex items-center gap-2">
                <CalendarRange className="w-4 h-4 text-[#D4A72C]" />
                <span>Annual Work Plans &amp; Quarterly Deliverables</span>
              </h3>
              <span className="text-[11px] font-mono text-[#52665A] tabular-nums">{workPlans.length} activities</span>
            </div>

            {workPlans.length === 0 ? (
              <p className="text-xs text-[#52665A] py-6 text-center">No Annual Work Plan activities recorded for the selected filter.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#F3F5F4] border-b border-[#DCE3DE] text-[10px] font-bold text-[#52665A] uppercase">
                      <th className="py-2.5 px-3">AWP Code &amp; Quarter</th>
                      <th className="py-2.5 px-3">Activity &amp; Planned Output</th>
                      <th className="py-2.5 px-3">Docket &amp; CIDP Programme</th>
                      <th className="py-2.5 px-3 text-right">Budget</th>
                      <th className="py-2.5 px-3 text-right">Completion</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {workPlans.map(w => (
                      <tr key={w.id} className="hover:bg-slate-50">
                        <td className="py-3 px-3 font-mono">
                          <div className="font-bold text-[#14532D]">{w.awp_code}</div>
                          <div className="text-[10px] text-[#52665A]">{w.financial_year} · {w.quarter}</div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-semibold text-[#24332B]">{w.activity_title}</div>
                          <div className="text-[11px] text-[#52665A]">{w.planned_output}</div>
                        </td>
                        <td className="py-3 px-3 text-[#52665A]">
                          <div className="font-medium text-[#14532D]">{w.docket_name || w.docket_id}</div>
                          <div className="text-[11px]">{w.programme_name || 'Countywide Programme'}</div>
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-[#24332B]">
                          {formatKES(w.allocated_budget)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-bold text-[#14532D]">
                          {w.completion_pct}% ({w.status.replace(/_/g, ' ')})
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* OFFICIAL PRINTABLE EXECUTIVE BRIEF MODAL */}
      {showPrintModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-xl border border-[#DCE3DE] max-w-4xl w-full p-6 shadow-2xl space-y-4 my-8">
            <div className="flex items-center justify-between pb-3 border-b border-[#E8ECE9]">
              <span className="text-xs font-bold text-[#14532D] flex items-center gap-1.5 uppercase tracking-wider font-mono">
                <ShieldCheck className="w-4 h-4 text-[#D4A72C]" />
                Official Statutory County Briefing Document
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => window.print()}
                  className="px-3 py-1.5 bg-[#14532D] hover:bg-[#166534] text-white text-xs font-semibold rounded flex items-center gap-1.5 shadow-xs"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Document</span>
                </button>
                <button
                  onClick={() => setShowPrintModal(false)}
                  className="p-1.5 text-slate-400 hover:text-slate-600 rounded"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <OfficialLetterhead
              departmentTitle="OFFICE OF THE GOVERNOR & COUNTY EXECUTIVE COMMITTEE"
              documentTitle="COUNTY INTEGRATED DEVELOPMENT PLAN (CIDP) QUARTERLY IMPLEMENTATION BRIEF"
              classification="Official County Document"
              signatoryName="H.E. Wisley Rotich"
              signatoryTitle="Governor, County Government of Elgeyo-Marakwet"
            >
              <div className="space-y-3">
                <p>
                  <strong>TO:</strong> The Speaker and Members of the County Assembly of Elgeyo-Marakwet<br />
                  <strong>FROM:</strong> Office of the Governor, Iten Headquarters<br />
                  <strong>SUBJECT:</strong> Comprehensive Status Report on Flagship Capital Investments &amp; KPI Performance
                </p>

                <p>
                  In compliance with Article 183 of the Constitution of Kenya and Section 166 of the Public Finance Management Act, 2012, this quarterly performance brief presents verified milestones across all 10 ministerial dockets.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 my-4 p-3 bg-[#F3F5F4] rounded border border-[#DCE3DE] text-center">
                  <div>
                    <span className="text-[10px] text-[#52665A] uppercase block">Total Portfolio</span>
                    <strong className="text-xs text-[#24332B] font-mono tabular-nums">{formatKES(totalBudget)}</strong>
                  </div>
                  <div>
                    <span className="text-[10px] text-[#52665A] uppercase block">Absorption</span>
                    <strong className="text-xs text-[#14532D] font-mono tabular-nums">{formatKES(totalExpenditure)}</strong>
                  </div>
                  <div>
                    <span className="text-[10px] text-[#52665A] uppercase block">Completed Works</span>
                    <strong className="text-xs text-emerald-700 font-mono tabular-nums">{completedProjects} Projects</strong>
                  </div>
                </div>

                <p>
                  Average KPI attainment across registered county targets stands at{' '}
                  <strong>{scorecards?.summary.overallAchievementPct ?? 0}%</strong> across{' '}
                  <strong>{scorecards?.summary.totalKpis ?? 0}</strong> measurable indicators and{' '}
                  <strong>{cidpPriorities.length}</strong> CIDP strategic programmes.
                </p>
              </div>
            </OfficialLetterhead>
          </div>
        </div>
      )}
    </div>
  );
};
