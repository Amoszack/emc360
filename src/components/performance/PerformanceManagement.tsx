import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import type {
  DocketKpiRecord,
  KpiScorecardsResponse,
  KpiPeriodicReport,
  Docket,
  CidpPriorityRecord,
  AnnualWorkPlanRecord,
  Project,
} from '../../types';
import {
  Award,
  Plus,
  RefreshCw,
  AlertTriangle,
  FileBarChart,
  MapPin,
  Layers,
  CheckCircle2,
  Edit3,
  X,
  AlertCircle,
  Printer,
  Target,
  CalendarRange,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import { ChartCard, CircularProgressGauge, EmcTooltip } from '../charts';

type PerfTab = 'dockets' | 'subcounties' | 'kpis' | 'cidp' | 'workplans' | 'reports';

const SUB_COUNTIES = ['Countywide', 'Keiyo North', 'Keiyo South', 'Marakwet East', 'Marakwet West'];

export const PerformanceManagement: React.FC = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<PerfTab>('dockets');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [scorecards, setScorecards] = useState<KpiScorecardsResponse | null>(null);
  const [kpis, setKpis] = useState<DocketKpiRecord[]>([]);
  const [reports, setReports] = useState<KpiPeriodicReport[]>([]);
  const [dockets, setDockets] = useState<Docket[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [cidpPriorities, setCidpPriorities] = useState<CidpPriorityRecord[]>([]);
  const [workPlans, setWorkPlans] = useState<AnnualWorkPlanRecord[]>([]);

  const [filterDocket, setFilterDocket] = useState('all');
  const [filterSubCounty, setFilterSubCounty] = useState('all');

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingKpi, setEditingKpi] = useState<DocketKpiRecord | null>(null);
  const [editActual, setEditActual] = useState('');
  const [editNotes, setEditNotes] = useState('');

  // CIDP & AWP modals
  const [showCidpModal, setShowCidpModal] = useState(false);
  const [cidpForm, setCidpForm] = useState({
    cidp_cycle: '2023-2027',
    strategic_pillar: 'Water, Environment & Climate Resilience',
    programme_name: '',
    docket_id: user?.docket_id || '',
    target_outcome: '',
    baseline_pct: '0',
    target_pct: '100',
    current_progress_pct: '0',
    financial_year: '2025/2026',
  });

  const [showAwpModal, setShowAwpModal] = useState(false);
  const [awpForm, setAwpForm] = useState({
    cidp_priority_id: '',
    docket_id: user?.docket_id || '',
    project_id: '',
    financial_year: '2025/2026',
    activity_title: '',
    quarter: 'Q3',
    allocated_budget: '0',
    planned_output: '',
    responsible_officer: user?.full_name || '',
  });
  const [editingAwp, setEditingAwp] = useState<AnnualWorkPlanRecord | null>(null);
  const [awpEditForm, setAwpEditForm] = useState({
    completion_pct: '0',
    actual_output: '',
    status: 'in_progress',
  });

  const [reportPeriod, setReportPeriod] = useState('Q3 FY 2025/2026');
  const [reportDocket, setReportDocket] = useState('all');

  const [kpiForm, setKpiForm] = useState({
    docket_id: user?.docket_id || '',
    sub_county: 'Countywide',
    financial_year: '2025/2026',
    indicator_name: '',
    unit: '%',
    baseline_value: '0',
    target_value: '100',
    actual_value: '0',
    due_date: '',
    frequency: 'Quarterly',
    owner_name: user?.full_name || '',
    notes: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [sc, kpiList, rptList, dList, pList, cidpList, awpList] = await Promise.all([
        api.getPerformanceScorecards(),
        api.getPerformanceKpis({ docketId: filterDocket, subCounty: filterSubCounty }),
        api.getPerformanceReports(),
        api.getDockets().catch(() => []),
        api.getProjects().catch(() => []),
        api.getCidpPriorities({ docketId: filterDocket }).catch(() => []),
        api.getAnnualWorkPlans({ docketId: filterDocket }).catch(() => []),
      ]);
      setScorecards(sc);
      setKpis(kpiList);
      setReports(rptList);
      setDockets(dList);
      setProjects(pList);
      setCidpPriorities(cidpList);
      setWorkPlans(awpList);
    } catch (err: any) {
      setError(err.message || 'Failed to load performance management data.');
    } finally {
      setLoading(false);
    }
  }, [filterDocket, filterSubCounty]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreateKpi = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await api.createPerformanceKpi({
        ...kpiForm,
        baseline_value: Number(kpiForm.baseline_value) || 0,
        target_value: Number(kpiForm.target_value) || 100,
        actual_value: Number(kpiForm.actual_value) || 0,
      });
      setShowCreateModal(false);
      setKpiForm({
        docket_id: user?.docket_id || '',
        sub_county: 'Countywide',
        financial_year: '2025/2026',
        indicator_name: '',
        unit: '%',
        baseline_value: '0',
        target_value: '100',
        actual_value: '0',
        due_date: '',
        frequency: 'Quarterly',
        owner_name: user?.full_name || '',
        notes: '',
      });
      setNotice('Docket KPI registered successfully.');
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to create KPI.');
    }
  };

  const handleUpdateKpi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingKpi) return;
    setError(null);
    try {
      await api.updatePerformanceKpi(editingKpi.id, {
        actual_value: Number(editActual),
        notes: editNotes || undefined,
      });
      setEditingKpi(null);
      setNotice('KPI actual attainment updated and scored.');
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to update KPI progress.');
    }
  };

  const handleGenerateReport = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await api.generatePerformanceReport({
        reporting_period: reportPeriod,
        docket_id: reportDocket !== 'all' ? reportDocket : undefined,
      });
      setNotice('Periodic KPI scorecard snapshot generated.');
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to generate periodic report.');
    }
  };

  const handleCreateCidp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await api.createCidpPriority({
        ...cidpForm,
        baseline_pct: Number(cidpForm.baseline_pct) || 0,
        target_pct: Number(cidpForm.target_pct) || 100,
        current_progress_pct: Number(cidpForm.current_progress_pct) || 0,
      });
      setShowCidpModal(false);
      setCidpForm({
        cidp_cycle: '2023-2027',
        strategic_pillar: 'Water, Environment & Climate Resilience',
        programme_name: '',
        docket_id: user?.docket_id || '',
        target_outcome: '',
        baseline_pct: '0',
        target_pct: '100',
        current_progress_pct: '0',
        financial_year: '2025/2026',
      });
      setNotice('CIDP strategic priority registered.');
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to register CIDP priority.');
    }
  };

  const handleCreateAwp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await api.createAnnualWorkPlan({
        ...awpForm,
        cidp_priority_id: awpForm.cidp_priority_id || undefined,
        project_id: awpForm.project_id || undefined,
        allocated_budget: Number(awpForm.allocated_budget) || 0,
      });
      setShowAwpModal(false);
      setAwpForm({
        cidp_priority_id: '',
        docket_id: user?.docket_id || '',
        project_id: '',
        financial_year: '2025/2026',
        activity_title: '',
        quarter: 'Q3',
        allocated_budget: '0',
        planned_output: '',
        responsible_officer: user?.full_name || '',
      });
      setNotice('Annual Work Plan activity registered and linked.');
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to register Annual Work Plan.');
    }
  };

  const handleUpdateAwp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAwp) return;
    setError(null);
    try {
      await api.updateAnnualWorkPlan(editingAwp.id, {
        completion_pct: Number(awpEditForm.completion_pct) || 0,
        actual_output: awpEditForm.actual_output || undefined,
        status: awpEditForm.status,
      });
      setEditingAwp(null);
      setNotice('Annual Work Plan progress updated and parent CIDP attainment rolled up.');
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to update Annual Work Plan.');
    }
  };

  const canModify = user?.role !== 'auditor';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-[#DCE3DE] rounded-xl p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-bold text-[#14532D] flex items-center gap-2">
            <Award className="w-5 h-5 text-[#D4A72C]" />
            <span>County Performance Management &amp; KPI Scorecards</span>
          </h1>
          <p className="text-xs text-[#52665A] mt-0.5">
            Measurable CIDP &amp; ADP performance indicators per docket and sub-county, overdue target alerts, and periodic scorecard reports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={filterDocket}
            onChange={(e) => setFilterDocket(e.target.value)}
            aria-label="Filter KPIs by docket"
            className="px-2.5 py-1.5 bg-[#F3F5F4] border border-[#DCE3DE] rounded-md text-xs text-[#24332B]"
          >
            <option value="all">All Dockets</option>
            {dockets.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>

          <select
            value={filterSubCounty}
            onChange={(e) => setFilterSubCounty(e.target.value)}
            aria-label="Filter KPIs by sub-county"
            className="px-2.5 py-1.5 bg-[#F3F5F4] border border-[#DCE3DE] rounded-md text-xs text-[#24332B]"
          >
            <option value="all">All Sub-Counties</option>
            {SUB_COUNTIES.map(sc => <option key={sc} value={sc}>{sc}</option>)}
          </select>

          <button
            onClick={loadData}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#F3F5F4] hover:bg-slate-200 border border-[#DCE3DE] rounded-md text-xs font-semibold text-[#24332B] whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          {canModify && (
            <>
              <button
                onClick={() => setShowCidpModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-50 border border-[#DCE3DE] text-[#14532D] rounded-md text-xs font-semibold whitespace-nowrap"
              >
                <Target className="w-3.5 h-3.5" />
                <span>Add CIDP Priority</span>
              </button>
              <button
                onClick={() => setShowAwpModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-50 border border-[#DCE3DE] text-[#14532D] rounded-md text-xs font-semibold whitespace-nowrap"
              >
                <CalendarRange className="w-3.5 h-3.5" />
                <span>Add AWP Activity</span>
              </button>
              <button
                onClick={() => setShowCreateModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#14532D] hover:bg-emerald-900 text-white rounded-md text-xs font-semibold whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Register KPI Target</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Banners */}
      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 px-4 py-3 rounded-lg text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2"><AlertCircle className="w-4 h-4 shrink-0" /><span>{error}</span></div>
          <button onClick={() => setError(null)}><X className="w-4 h-4" /></button>
        </div>
      )}
      {notice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 px-4 py-3 rounded-lg text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" /><span>{notice}</span></div>
          <button onClick={() => setNotice(null)}><X className="w-4 h-4" /></button>
        </div>
      )}

      {/* Summary KPI Strip */}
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

      {/* Tabs */}
      <div className="bg-white border border-[#DCE3DE] rounded-xl shadow-xs overflow-hidden">
        <div className="border-b border-[#DCE3DE] bg-[#F3F5F4] px-4 flex flex-wrap gap-1">
          {[
            { id: 'dockets', label: 'Docket Scorecards', icon: Layers },
            { id: 'subcounties', label: 'Sub-County Scorecards', icon: MapPin },
            { id: 'kpis', label: `KPI Register (${kpis.length})`, icon: Award },
            { id: 'cidp', label: `CIDP Priorities (${cidpPriorities.length})`, icon: Target },
            { id: 'workplans', label: `Annual Work Plans (${workPlans.length})`, icon: CalendarRange },
            { id: 'reports', label: 'Overdue Alerts & Periodic Reports', icon: FileBarChart },
          ].map(tab => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as PerfTab)}
                className={`inline-flex items-center gap-2 px-4 py-3 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap ${
                  active ? 'border-[#14532D] text-[#14532D] bg-white' : 'border-transparent text-[#52665A] hover:text-[#14532D]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="p-5">
          {/* TAB 1: DOCKET SCORECARDS */}
          {activeTab === 'dockets' && (
            <div className="space-y-5">
              {(scorecards?.docketScorecards?.length ?? 0) > 0 && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-w-0">
                  <div className="lg:col-span-4 bg-[#F3F5F4]/60 border border-[#DCE3DE] rounded-xl p-5 flex flex-col items-center justify-center gap-3 min-w-0">
                    <CircularProgressGauge
                      value={scorecards?.summary.overallAchievementPct ?? 0}
                      label="Overall KPI Attainment"
                      sublabel={`${scorecards?.summary.achievedCount ?? 0} of ${scorecards?.summary.totalKpis ?? 0} targets achieved`}
                      tone="forest"
                      size={130}
                    />
                    <div className="w-full grid grid-cols-2 gap-2 pt-2 border-t border-[#DCE3DE] text-center text-xs tabular-nums">
                      <div>
                        <span className="text-[10px] uppercase text-[#52665A] block">At Risk</span>
                        <span className="font-bold text-amber-700">{scorecards?.summary.atRiskCount ?? 0}</span>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase text-[#52665A] block">Overdue</span>
                        <span className={`font-bold ${(scorecards?.summary.overdueCount ?? 0) > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                          {scorecards?.summary.overdueCount ?? 0}
                        </span>
                      </div>
                    </div>
                  </div>

                  <ChartCard
                    className="lg:col-span-8"
                    title="Docket KPI Attainment vs. Capital Project Progress (%)"
                    subtitle="Ministerial performance scorecard comparison across all Elgeyo-Marakwet dockets."
                    icon={<Award className="w-4 h-4 text-[#D4A72C]" />}
                    exportFilename="emc-docket-scorecards"
                    csvRows={(scorecards?.docketScorecards || []).map(ds => ({
                      docket: ds.docketName,
                      abbr: ds.abbreviation,
                      kpiCount: ds.kpiCount,
                      achievedCount: ds.achievedCount,
                      overdueCount: ds.overdueCount,
                      avgAchievementPct: ds.avgAchievementPct,
                      avgProjectProgress: ds.avgProjectProgress,
                    }))}
                  >
                    <div className="w-full h-[260px] min-w-0">
                      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                        <BarChart
                          data={scorecards?.docketScorecards || []}
                          margin={{ top: 10, right: 12, left: -10, bottom: 8 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8E4" vertical={false} />
                          <XAxis
                            dataKey="abbreviation"
                            tick={{ fontSize: 11, fill: '#52665A', fontWeight: 600 }}
                            axisLine={{ stroke: '#DCE3DE' }}
                            tickLine={false}
                            interval={0}
                            angle={-18}
                            textAnchor="end"
                            height={42}
                          />
                          <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 11, fill: '#52665A' }} axisLine={false} tickLine={false} />
                          <Tooltip content={<EmcTooltip formatter={(v) => `${v}%`} />} />
                          <Legend wrapperStyle={{ fontSize: 11 }} />
                          <Bar dataKey="avgAchievementPct" name="KPI Attainment %" fill="#14532D" radius={[4, 4, 0, 0]} maxBarSize={24} />
                          <Bar dataKey="avgProjectProgress" name="Avg Project Progress %" fill="#D4A72C" radius={[4, 4, 0, 0]} maxBarSize={24} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </ChartCard>
                </div>
              )}

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] font-bold text-[#52665A] uppercase">
                      <th className="py-2.5 px-3">County Docket</th>
                      <th className="py-2.5 px-3 text-right">KPIs</th>
                      <th className="py-2.5 px-3 text-right">Achieved</th>
                      <th className="py-2.5 px-3 text-right">Overdue</th>
                      <th className="py-2.5 px-3">Average KPI Attainment</th>
                      <th className="py-2.5 px-3 text-right">Projects Avg</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {(scorecards?.docketScorecards || []).map(ds => (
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
                              <div
                                className="h-full bg-[#14532D]"
                                style={{ width: `${Math.min(100, ds.avgAchievementPct)}%` }}
                              />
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
          )}

          {/* TAB 2: SUB-COUNTY SCORECARDS */}
          {activeTab === 'subcounties' && (
            <div className="space-y-5">
              {(scorecards?.subCountyScorecards?.length ?? 0) > 0 && (
                <ChartCard
                  title="Sub-County KPI Attainment & Achieved Targets"
                  subtitle="Comparative indicator achievement across Keiyo North, Keiyo South, Marakwet East, Marakwet West, and Countywide programmes."
                  icon={<MapPin className="w-4 h-4 text-[#14532D]" />}
                  exportFilename="emc-subcounty-scorecards"
                  csvRows={scorecards?.subCountyScorecards || []}
                >
                  <div className="w-full h-[250px] min-w-0">
                    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                      <BarChart
                        data={scorecards?.subCountyScorecards || []}
                        margin={{ top: 10, right: 12, left: -10, bottom: 6 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8E4" vertical={false} />
                        <XAxis dataKey="subCounty" tick={{ fontSize: 11, fill: '#52665A', fontWeight: 600 }} axisLine={{ stroke: '#DCE3DE' }} tickLine={false} />
                        <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 11, fill: '#52665A' }} axisLine={false} tickLine={false} />
                        <Tooltip content={<EmcTooltip formatter={(v) => `${v}%`} />} />
                        <Bar dataKey="avgAchievementPct" name="Avg KPI Attainment %" fill="#059669" radius={[4, 4, 0, 0]} maxBarSize={36} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </ChartCard>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {(scorecards?.subCountyScorecards || []).map(sc => (
                  <div key={sc.subCounty} className="border border-[#DCE3DE] rounded-lg p-4 bg-[#F3F5F4]/50">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-[#14532D]">{sc.subCounty}</h3>
                      <span className="font-mono text-xs font-bold text-[#14532D] tabular-nums">{sc.avgAchievementPct}%</span>
                    </div>
                    <div className="mt-2 h-2 bg-slate-200 rounded-full overflow-hidden">
                      <div className="h-full bg-[#14532D]" style={{ width: `${Math.min(100, sc.avgAchievementPct)}%` }} />
                    </div>
                    <div className="mt-3 pt-2.5 border-t border-slate-200 flex items-center justify-between text-[11px] text-[#52665A] tabular-nums">
                      <span>{sc.kpiCount} KPIs ({sc.achievedCount} achieved)</span>
                      <span className={sc.overdueCount > 0 ? 'text-rose-700 font-semibold' : ''}>{sc.overdueCount} overdue</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 3: KPI REGISTER */}
          {activeTab === 'kpis' && (
            kpis.length === 0 ? (
              <div className="py-12 text-center space-y-2">
                <Award className="w-9 h-9 text-slate-300 mx-auto" />
                <p className="text-sm font-semibold text-[#14532D]">No Performance KPIs Registered</p>
                <p className="text-xs text-[#52665A] max-w-md mx-auto">
                  Register measurable docket or sub-county performance indicators with baseline, target, and due date to track executive accountability.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] font-bold text-[#52665A] uppercase">
                      <th className="py-2.5 px-3">Code</th>
                      <th className="py-2.5 px-3">Performance Indicator</th>
                      <th className="py-2.5 px-3">Docket / Sub-County</th>
                      <th className="py-2.5 px-3 text-right">Target vs Actual</th>
                      <th className="py-2.5 px-3">Status / Due</th>
                      <th className="py-2.5 px-3 text-right">Update</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {kpis.map(k => (
                      <tr key={k.id} className="hover:bg-slate-50">
                        <td className="py-3 px-3 font-mono font-semibold text-[#14532D]">{k.kpi_code}</td>
                        <td className="py-3 px-3">
                          <div className="font-semibold text-[#24332B]">{k.indicator_name}</div>
                          <div className="text-[11px] text-[#52665A]">Owner: {k.owner_name} · {k.frequency}</div>
                        </td>
                        <td className="py-3 px-3 text-[#52665A]">
                          <div>{k.docket_name || k.docket_id}</div>
                          <div className="text-[11px]">{k.sub_county}</div>
                        </td>
                        <td className="py-3 px-3 text-right font-mono">
                          <div className="font-bold text-[#14532D]">{k.achievement_pct}%</div>
                          <div className="text-[11px] text-[#52665A]">
                            {k.actual_value} / {k.target_value} {k.unit}
                          </div>
                        </td>
                        <td className="py-3 px-3 font-mono">
                          <div className={`text-[11px] uppercase font-bold ${
                            k.status === 'achieved'
                              ? 'text-emerald-700'
                              : k.status === 'overdue'
                              ? 'text-rose-700'
                              : k.status === 'at_risk'
                              ? 'text-amber-700'
                              : 'text-[#14532D]'
                          }`}>
                            {k.status.replace(/_/g, ' ')}
                          </div>
                          <div className="text-[10px] text-slate-500">Due {k.due_date}</div>
                        </td>
                        <td className="py-3 px-3 text-right">
                          {canModify && (
                            <button
                              onClick={() => {
                                setEditingKpi(k);
                                setEditActual(String(k.actual_value));
                                setEditNotes(k.notes || '');
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#F3F5F4] hover:bg-emerald-50 border border-[#DCE3DE] rounded text-[11px] font-semibold text-[#14532D] whitespace-nowrap"
                            >
                              <Edit3 className="w-3 h-3" /> Update
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          )}

          {/* TAB 4: OVERDUE ALERTS & PERIODIC REPORTS */}
          {activeTab === 'reports' && (
            <div className="space-y-6">
              {/* Overdue / At-Risk Alerts */}
              <div>
                <h3 className="text-xs font-bold text-[#14532D] uppercase tracking-wider flex items-center gap-1.5 mb-3">
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                  <span>Overdue &amp; At-Risk Performance Targets ({scorecards?.overdueAlerts.length || 0})</span>
                </h3>
                {(!scorecards || scorecards.overdueAlerts.length === 0) ? (
                  <p className="text-xs text-[#52665A] bg-[#F3F5F4] p-4 rounded-lg border border-[#DCE3DE]">
                    No overdue or at-risk KPI indicators detected.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {scorecards.overdueAlerts.map(a => (
                      <div key={a.id} className="p-3 border border-amber-200 bg-amber-50/50 rounded-lg text-xs">
                        <div className="flex items-center justify-between font-mono text-[10px] font-bold uppercase text-rose-700">
                          <span>{a.kpi_code} · {a.status}</span>
                          <span>Due {a.due_date}</span>
                        </div>
                        <p className="font-bold text-[#24332B] mt-1">{a.indicator_name}</p>
                        <p className="text-[11px] text-[#52665A] mt-0.5">
                          {a.docket_name} ({a.sub_county}) — {a.actual_value}/{a.target_value} {a.unit} ({a.achievement_pct}%)
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Generate Periodic Report */}
              <div className="pt-4 border-t border-slate-200">
                <h3 className="text-xs font-bold text-[#14532D] uppercase tracking-wider mb-3">
                  Automated Periodic Scorecard Reports
                </h3>
                {canModify && (
                  <form onSubmit={handleGenerateReport} className="flex flex-wrap items-center gap-2 mb-4 bg-[#F3F5F4] p-3 rounded-lg border border-[#DCE3DE]">
                    <input
                      required
                      value={reportPeriod}
                      onChange={e => setReportPeriod(e.target.value)}
                      placeholder="Reporting period (e.g. Q3 FY 2025/2026)"
                      className="px-3 py-1.5 bg-white border border-[#DCE3DE] rounded-md text-xs flex-1 min-w-[180px]"
                    />
                    <select
                      value={reportDocket}
                      onChange={e => setReportDocket(e.target.value)}
                      className="px-3 py-1.5 bg-white border border-[#DCE3DE] rounded-md text-xs"
                    >
                      <option value="all">Countywide Report</option>
                      {dockets.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                    </select>
                    <button
                      type="submit"
                      className="px-3.5 py-1.5 bg-[#14532D] hover:bg-emerald-900 text-white rounded-md text-xs font-semibold whitespace-nowrap"
                    >
                      Generate Scorecard Report
                    </button>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-1 px-3 py-1.5 bg-white border border-[#DCE3DE] rounded-md text-xs font-semibold text-[#14532D] whitespace-nowrap"
                    >
                      <Printer className="w-3.5 h-3.5" /> Print
                    </button>
                  </form>
                )}

                {reports.length === 0 ? (
                  <p className="text-xs text-[#52665A]">No periodic performance reports generated yet.</p>
                ) : (
                  <div className="space-y-2">
                    {reports.map(r => (
                      <div key={r.id} className="p-3.5 border border-[#DCE3DE] rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <div className="font-mono text-[10px] text-[#52665A]">{r.report_code} · {r.reporting_period}</div>
                          <div className="text-xs font-bold text-[#14532D]">{r.title}</div>
                          <div className="text-[11px] text-[#52665A]">Generated by {r.generated_by_name} on {new Date(r.created_at).toLocaleString()}</div>
                        </div>
                        <div className="flex items-center gap-4 text-xs font-mono tabular-nums">
                          <span>{r.total_kpis} KPIs</span>
                          <span className="text-emerald-700 font-bold">{r.average_achievement_pct}% avg</span>
                          <span className={r.overdue_count > 0 ? 'text-rose-700 font-bold' : 'text-slate-500'}>
                            {r.overdue_count} overdue
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 5: CIDP STRATEGIC PRIORITIES */}
          {activeTab === 'cidp' && (
            cidpPriorities.length === 0 ? (
              <div className="py-12 text-center space-y-2">
                <Target className="w-9 h-9 text-slate-300 mx-auto" />
                <p className="text-sm font-semibold text-[#14532D]">No CIDP Strategic Priorities Registered</p>
                <p className="text-xs text-[#52665A] max-w-md mx-auto">
                  Link Elgeyo-Marakwet County 5-Year CIDP strategic pillars and outcomes to Annual Work Plans and capital projects for live attainment rollup.
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                <ChartCard
                  title="CIDP Strategic Priorities: Current Progress vs. Target (%)"
                  subtitle="5-Year County Integrated Development Plan programme rollup across dockets."
                  icon={<Target className="w-4 h-4 text-[#D4A72C]" />}
                  exportFilename="emc-cidp-attainment"
                  csvRows={cidpPriorities.map(c => ({
                    code: c.priority_code,
                    programme: c.programme_name,
                    docket: c.docket_name || c.docket_id,
                    baselinePct: c.baseline_pct,
                    currentPct: c.current_progress_pct,
                    targetPct: c.target_pct,
                  }))}
                >
                  <div className="w-full h-[250px] min-w-0">
                    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                      <BarChart
                        data={cidpPriorities.slice(0, 12)}
                        margin={{ top: 10, right: 12, left: -10, bottom: 8 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8E4" vertical={false} />
                        <XAxis dataKey="priority_code" tick={{ fontSize: 10, fill: '#52665A', fontWeight: 600 }} axisLine={{ stroke: '#DCE3DE' }} tickLine={false} />
                        <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 11, fill: '#52665A' }} axisLine={false} tickLine={false} />
                        <Tooltip content={<EmcTooltip formatter={(v) => `${v}%`} />} />
                        <Legend wrapperStyle={{ fontSize: 11 }} />
                        <Bar dataKey="current_progress_pct" name="Current Progress %" fill="#14532D" radius={[4, 4, 0, 0]} maxBarSize={24} />
                        <Bar dataKey="target_pct" name="Target %" fill="#D4A72C" radius={[4, 4, 0, 0]} maxBarSize={24} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </ChartCard>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-[11px] font-bold text-[#52665A] uppercase">
                        <th className="py-2.5 px-3">Code &amp; Cycle</th>
                        <th className="py-2.5 px-3">Strategic Pillar &amp; Programme</th>
                        <th className="py-2.5 px-3">Docket / Outcome</th>
                        <th className="py-2.5 px-3">Progress Rollup</th>
                        <th className="py-2.5 px-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 tabular-nums">
                      {cidpPriorities.map(c => (
                        <tr key={c.id} className="hover:bg-slate-50">
                          <td className="py-3 px-3 font-mono">
                            <div className="font-bold text-[#14532D]">{c.priority_code}</div>
                            <div className="text-[10px] text-[#52665A]">CIDP {c.cidp_cycle} · {c.financial_year}</div>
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
                            <div className="text-[10px] font-mono text-[#52665A] mt-0.5">
                              Baseline {c.baseline_pct}% · Target {c.target_pct}%
                            </div>
                          </td>
                          <td className="py-3 px-3 font-mono text-[11px] uppercase font-bold text-[#14532D]">{c.status.replace(/_/g, ' ')}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )
          )}

          {/* TAB 6: ANNUAL WORK PLANS */}
          {activeTab === 'workplans' && (
            workPlans.length === 0 ? (
              <div className="py-12 text-center space-y-2">
                <CalendarRange className="w-9 h-9 text-slate-300 mx-auto" />
                <p className="text-sm font-semibold text-[#14532D]">No Annual Work Plan Activities Registered</p>
                <p className="text-xs text-[#52665A] max-w-md mx-auto">
                  Register quarterly departmental activities linked to CIDP programmes and projects. Updating AWP completion automatically recalculates CIDP progress.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] font-bold text-[#52665A] uppercase">
                      <th className="py-2.5 px-3">AWP Code &amp; Quarter</th>
                      <th className="py-2.5 px-3">Activity &amp; Planned Output</th>
                      <th className="py-2.5 px-3">Linked CIDP / Docket</th>
                      <th className="py-2.5 px-3 text-right">Budget / Completion</th>
                      <th className="py-2.5 px-3 text-right">Update</th>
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
                          <div className="text-[11px] text-[#52665A]">Planned: {w.planned_output}</div>
                          {w.actual_output && <div className="text-[11px] text-emerald-800">Actual: {w.actual_output}</div>}
                        </td>
                        <td className="py-3 px-3 text-[#52665A]">
                          <div className="font-medium text-[#14532D]">{w.docket_name || w.docket_id}</div>
                          <div className="text-[11px]">{w.programme_name || 'Unlinked to CIDP'}</div>
                        </td>
                        <td className="py-3 px-3 text-right font-mono">
                          <div className="font-bold text-[#14532D]">{w.completion_pct}% ({w.status.replace(/_/g, ' ')})</div>
                          <div className="text-[11px] text-[#52665A]">KES {Number(w.allocated_budget || 0).toLocaleString()}</div>
                        </td>
                        <td className="py-3 px-3 text-right">
                          {canModify && (
                            <button
                              onClick={() => {
                                setEditingAwp(w);
                                setAwpEditForm({
                                  completion_pct: String(w.completion_pct),
                                  actual_output: w.actual_output || '',
                                  status: w.status,
                                });
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#F3F5F4] hover:bg-emerald-50 border border-[#DCE3DE] rounded text-[11px] font-semibold text-[#14532D]"
                            >
                              <Edit3 className="w-3 h-3" /> Update
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          )}
        </div>
      </div>

      {/* Create KPI Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleCreateKpi} className="bg-white rounded-xl border border-[#DCE3DE] max-w-lg w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-[#14532D]">Register Measurable KPI Target</h3>
              <button type="button" onClick={() => setShowCreateModal(false)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Performance Indicator Name *</label>
                <input
                  required
                  value={kpiForm.indicator_name}
                  onChange={e => setKpiForm({ ...kpiForm, indicator_name: e.target.value })}
                  className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md"
                  placeholder="e.g. Households connected to piped gravity water"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#24332B] mb-1">Docket *</label>
                  <select
                    required
                    value={kpiForm.docket_id}
                    onChange={e => setKpiForm({ ...kpiForm, docket_id: e.target.value })}
                    className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md"
                  >
                    <option value="">Select Docket</option>
                    {dockets.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#24332B] mb-1">Sub-County</label>
                  <select
                    value={kpiForm.sub_county}
                    onChange={e => setKpiForm({ ...kpiForm, sub_county: e.target.value })}
                    className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md"
                  >
                    {SUB_COUNTIES.map(sc => <option key={sc} value={sc}>{sc}</option>)}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div>
                  <label className="block font-semibold text-[#24332B] mb-1">Unit</label>
                  <input
                    value={kpiForm.unit}
                    onChange={e => setKpiForm({ ...kpiForm, unit: e.target.value })}
                    className="w-full px-2.5 py-2 border border-[#DCE3DE] rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#24332B] mb-1">Baseline</label>
                  <input
                    type="number"
                    value={kpiForm.baseline_value}
                    onChange={e => setKpiForm({ ...kpiForm, baseline_value: e.target.value })}
                    className="w-full px-2.5 py-2 border border-[#DCE3DE] rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#24332B] mb-1">Target *</label>
                  <input
                    required
                    type="number"
                    value={kpiForm.target_value}
                    onChange={e => setKpiForm({ ...kpiForm, target_value: e.target.value })}
                    className="w-full px-2.5 py-2 border border-[#DCE3DE] rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#24332B] mb-1">Actual</label>
                  <input
                    type="number"
                    value={kpiForm.actual_value}
                    onChange={e => setKpiForm({ ...kpiForm, actual_value: e.target.value })}
                    className="w-full px-2.5 py-2 border border-[#DCE3DE] rounded-md"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#24332B] mb-1">Target Due Date *</label>
                  <input
                    required
                    type="date"
                    value={kpiForm.due_date}
                    onChange={e => setKpiForm({ ...kpiForm, due_date: e.target.value })}
                    className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#24332B] mb-1">Frequency</label>
                  <select
                    value={kpiForm.frequency}
                    onChange={e => setKpiForm({ ...kpiForm, frequency: e.target.value })}
                    className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md"
                  >
                    <option value="Monthly">Monthly</option>
                    <option value="Quarterly">Quarterly</option>
                    <option value="Bi-Annual">Bi-Annual</option>
                    <option value="Annual">Annual</option>
                  </select>
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setShowCreateModal(false)} className="px-3 py-1.5 text-xs font-semibold text-slate-600">Cancel</button>
              <button type="submit" className="px-4 py-1.5 bg-[#14532D] text-white rounded-md text-xs font-semibold">Save KPI</button>
            </div>
          </form>
        </div>
      )}

      {/* Update KPI Progress Modal */}
      {editingKpi && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleUpdateKpi} className="bg-white rounded-xl border border-[#DCE3DE] max-w-md w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-[#14532D]">Update KPI Actuals ({editingKpi.kpi_code})</h3>
              <button type="button" onClick={() => setEditingKpi(null)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <div className="space-y-3 text-xs">
              <p className="font-semibold text-[#24332B]">{editingKpi.indicator_name}</p>
              <p className="text-[#52665A]">Target: {editingKpi.target_value} {editingKpi.unit} (Due {editingKpi.due_date})</p>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Verified Actual Value ({editingKpi.unit}) *</label>
                <input
                  required
                  type="number"
                  step="any"
                  value={editActual}
                  onChange={e => setEditActual(e.target.value)}
                  className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Verification Notes</label>
                <textarea
                  rows={2}
                  value={editNotes}
                  onChange={e => setEditNotes(e.target.value)}
                  className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setEditingKpi(null)} className="px-3 py-1.5 text-xs font-semibold text-slate-600">Cancel</button>
              <button type="submit" className="px-4 py-1.5 bg-[#14532D] text-white rounded-md text-xs font-semibold">Update Attainment</button>
            </div>
          </form>
        </div>
      )}

      {/* Create CIDP Priority Modal */}
      {showCidpModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleCreateCidp} className="bg-white rounded-xl border border-[#DCE3DE] max-w-lg w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-[#14532D]">Register CIDP Strategic Priority</h3>
              <button type="button" onClick={() => setShowCidpModal(false)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Strategic Pillar *</label>
                <input required value={cidpForm.strategic_pillar} onChange={e => setCidpForm({ ...cidpForm, strategic_pillar: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md" />
              </div>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Programme Name *</label>
                <input required value={cidpForm.programme_name} onChange={e => setCidpForm({ ...cidpForm, programme_name: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md" placeholder="e.g. Gravity Piped Water Expansion Programme" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#24332B] mb-1">County Docket *</label>
                  <select required value={cidpForm.docket_id} onChange={e => setCidpForm({ ...cidpForm, docket_id: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md">
                    <option value="">Select Docket</option>
                    {dockets.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#24332B] mb-1">Financial Year</label>
                  <input value={cidpForm.financial_year} onChange={e => setCidpForm({ ...cidpForm, financial_year: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md font-mono" />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Target Outcome *</label>
                <input required value={cidpForm.target_outcome} onChange={e => setCidpForm({ ...cidpForm, target_outcome: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md" placeholder="e.g. Increase clean piped water access from 48% to 75%" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <label className="block font-semibold text-[#24332B] mb-1">Baseline (%)</label>
                  <input type="number" min="0" max="100" value={cidpForm.baseline_pct} onChange={e => setCidpForm({ ...cidpForm, baseline_pct: e.target.value })} className="w-full px-2.5 py-2 border border-[#DCE3DE] rounded-md font-mono" />
                </div>
                <div>
                  <label className="block font-semibold text-[#24332B] mb-1">Target (%)</label>
                  <input type="number" min="0" max="100" value={cidpForm.target_pct} onChange={e => setCidpForm({ ...cidpForm, target_pct: e.target.value })} className="w-full px-2.5 py-2 border border-[#DCE3DE] rounded-md font-mono" />
                </div>
                <div>
                  <label className="block font-semibold text-[#24332B] mb-1">Current (%)</label>
                  <input type="number" min="0" max="100" value={cidpForm.current_progress_pct} onChange={e => setCidpForm({ ...cidpForm, current_progress_pct: e.target.value })} className="w-full px-2.5 py-2 border border-[#DCE3DE] rounded-md font-mono" />
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setShowCidpModal(false)} className="px-3 py-1.5 text-xs font-semibold text-slate-600">Cancel</button>
              <button type="submit" className="px-4 py-1.5 bg-[#14532D] text-white rounded-md text-xs font-semibold">Save CIDP Priority</button>
            </div>
          </form>
        </div>
      )}

      {/* Create AWP Modal */}
      {showAwpModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleCreateAwp} className="bg-white rounded-xl border border-[#DCE3DE] max-w-lg w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-[#14532D]">Register Annual Work Plan Activity</h3>
              <button type="button" onClick={() => setShowAwpModal(false)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Activity Title *</label>
                <input required value={awpForm.activity_title} onChange={e => setAwpForm({ ...awpForm, activity_title: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#24332B] mb-1">Docket *</label>
                  <select required value={awpForm.docket_id} onChange={e => setAwpForm({ ...awpForm, docket_id: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md">
                    <option value="">Select Docket</option>
                    {dockets.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#24332B] mb-1">Linked CIDP Priority</label>
                  <select value={awpForm.cidp_priority_id} onChange={e => setAwpForm({ ...awpForm, cidp_priority_id: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md">
                    <option value="">Standalone Activity</option>
                    {cidpPriorities.map(c => <option key={c.id} value={c.id}>{c.priority_code}: {c.programme_name}</option>)}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <label className="block font-semibold text-[#24332B] mb-1">Quarter</label>
                  <select value={awpForm.quarter} onChange={e => setAwpForm({ ...awpForm, quarter: e.target.value })} className="w-full px-2.5 py-2 border border-[#DCE3DE] rounded-md">
                    <option value="Q1">Q1</option>
                    <option value="Q2">Q2</option>
                    <option value="Q3">Q3</option>
                    <option value="Q4">Q4</option>
                    <option value="Annual">Annual</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#24332B] mb-1">Budget (KES)</label>
                  <input type="number" min="0" value={awpForm.allocated_budget} onChange={e => setAwpForm({ ...awpForm, allocated_budget: e.target.value })} className="w-full px-2.5 py-2 border border-[#DCE3DE] rounded-md font-mono" />
                </div>
                <div>
                  <label className="block font-semibold text-[#24332B] mb-1">Linked Project</label>
                  <select value={awpForm.project_id} onChange={e => setAwpForm({ ...awpForm, project_id: e.target.value })} className="w-full px-2.5 py-2 border border-[#DCE3DE] rounded-md">
                    <option value="">None</option>
                    {projects.map(p => <option key={p.id} value={p.id}>{p.project_code}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Planned Measurable Output *</label>
                <input required value={awpForm.planned_output} onChange={e => setAwpForm({ ...awpForm, planned_output: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setShowAwpModal(false)} className="px-3 py-1.5 text-xs font-semibold text-slate-600">Cancel</button>
              <button type="submit" className="px-4 py-1.5 bg-[#14532D] text-white rounded-md text-xs font-semibold">Save Work Plan</button>
            </div>
          </form>
        </div>
      )}

      {/* Edit AWP Progress Modal */}
      {editingAwp && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleUpdateAwp} className="bg-white rounded-xl border border-[#DCE3DE] max-w-md w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-[#14532D]">Update Work Plan ({editingAwp.awp_code})</h3>
              <button type="button" onClick={() => setEditingAwp(null)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <div className="space-y-3 text-xs">
              <p className="font-semibold text-[#24332B]">{editingAwp.activity_title}</p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#24332B] mb-1">Completion (%)</label>
                  <input type="number" min="0" max="100" required value={awpEditForm.completion_pct} onChange={e => setAwpEditForm({ ...awpEditForm, completion_pct: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md font-mono" />
                </div>
                <div>
                  <label className="block font-semibold text-[#24332B] mb-1">Status</label>
                  <select value={awpEditForm.status} onChange={e => setAwpEditForm({ ...awpEditForm, status: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md">
                    <option value="planned">Planned</option>
                    <option value="in_progress">In Progress</option>
                    <option value="completed">Completed</option>
                    <option value="delayed">Delayed</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Actual Delivered Output</label>
                <textarea rows={2} value={awpEditForm.actual_output} onChange={e => setAwpEditForm({ ...awpEditForm, actual_output: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setEditingAwp(null)} className="px-3 py-1.5 text-xs font-semibold text-slate-600">Cancel</button>
              <button type="submit" className="px-4 py-1.5 bg-[#14532D] text-white rounded-md text-xs font-semibold">Save &amp; Rollup</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
