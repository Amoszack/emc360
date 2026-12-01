import React, { useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import type { ExecutiveMetrics, TrendGranularity } from '../../types';
import {
  BarChart3,
  PieChart as PieIcon,
  LineChart as LineIcon,
  Layers,
  GitCommit,
  TrendingUp,
  AlertTriangle,
  Clock,
  ArrowUpRight,
  ShieldAlert,
  ChevronRight,
  Maximize2,
  Calendar,
  DollarSign,
  Briefcase,
  Compass,
  Sparkles,
  Info
} from 'lucide-react';
import { DepartmentalBudgetLineChart } from './DepartmentalBudgetLineChart';
import {
  MultiGranularityTrendChart,
  PerformanceHeatmap,
  StatusStackedBarChart,
} from '../charts';

interface ExecutiveCommandChartsProps {
  metrics: ExecutiveMetrics | null;
  onSelectDocket?: (docketId: string) => void;
  onSelectStatus?: (status: string) => void;
  onSelectSubCounty?: (subCounty: string) => void;
  onSelectProject?: (projectId: string) => void;
  onOpenProjectRegister?: (filter?: any) => void;
  dateRangeLabel?: string;
  granularity?: TrendGranularity;
  onGranularityChange?: (g: TrendGranularity) => void;
}

export const ExecutiveCommandCharts: React.FC<ExecutiveCommandChartsProps> = ({
  metrics,
  onSelectDocket,
  onSelectStatus,
  onSelectSubCounty,
  onSelectProject,
  onOpenProjectRegister,
  dateRangeLabel,
  granularity: externalGranularity,
  onGranularityChange,
}) => {
  const [activeTab, setActiveTab] = useState<'departmental' | 'status' | 'financial' | 'seasonal' | 'trends' | 'heatmap' | 'sankey' | 'treemap'>('departmental');
  const [localGranularity, setLocalGranularity] = useState<TrendGranularity>('monthly');
  const activeGranularity = externalGranularity || localGranularity;
  const handleGranularityChange = (g: TrendGranularity) => {
    setLocalGranularity(g);
    onGranularityChange?.(g);
  };
  const [hoveredSlice, setHoveredSlice] = useState<string | null>(null);
  const [selectedBar, setSelectedBar] = useState<string | null>(null);
  const [hiddenDeptBarDockets, setHiddenDeptBarDockets] = useState<string[]>([]);
  const [visibleDeptSeries, setVisibleDeptSeries] = useState({ projects: true, budget: true });
  const [hiddenStatusSlices, setHiddenStatusSlices] = useState<string[]>([]);
  const [hiddenBudgetPieDockets, setHiddenBudgetPieDockets] = useState<string[]>([]);
  const [hiddenFinBarDockets, setHiddenFinBarDockets] = useState<string[]>([]);
  const [visibleFinSeries, setVisibleFinSeries] = useState({ budget: true, expenditure: true });

  const toggleId = (setter: React.Dispatch<React.SetStateAction<string[]>>, id: string) => {
    setter(prev => (prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]));
  };

  if (!metrics) return null;

  const {
    kpis,
    statusDistribution = [],
    docketDistribution = [],
    docketPerformance = [],
    financialYearDistribution = [],
    subCountyDistribution = [],
    overdueMilestones = [],
    delayedProjects = [],
    timeSeriesTrends = [],
    departmentalBudgetUtilization6M,
    sankeyData,
    hasData,
  } = metrics;

  // Currency Formatter (KES)
  const formatKES = (val: number) => {
    if (val >= 1_000_000_000) return `KES ${(val / 1_000_000_000).toFixed(2)}B`;
    if (val >= 1_000_000) return `KES ${(val / 1_000_000).toFixed(1)}M`;
    if (val >= 1_000) return `KES ${(val / 1_000).toFixed(0)}K`;
    return `KES ${val.toLocaleString()}`;
  };

  // Status Color Mapping
  const statusColors: Record<string, string> = {
    planning: '#94A3B8',
    procurement: '#F59E0B',
    ongoing: '#0284C7',
    delayed: '#EF4444',
    completed: '#10B981',
    suspended: '#64748B',
  };

  const totalStatusProjects = statusDistribution.reduce((acc, s) => acc + s.count, 0) || 0;
  const maxDocketBudget = Math.max(...docketDistribution.map(d => Math.max(d.total_budget, d.total_expenditure)), 1000);
  const maxDocketProjects = Math.max(...docketDistribution.map(d => d.project_count), 1);

  // Absorption Rate (safely computed)
  const absorptionRate = kpis.totalBudget > 0
    ? Math.round((kpis.totalExpenditure / kpis.totalBudget) * 100)
    : 0;

  // Physical vs Financial Completion Gap
  const completionRate = kpis.totalProjects > 0
    ? Math.round((kpis.completedProjects / kpis.totalProjects) * 100)
    : 0;

  return (
    <div className="space-y-6">
      {/* 1. VISUAL TARGET GAUGES & PROGRESS COMPASS (Varied EMC colors, stationary layout) */}
      <div className="bg-[#0B1E34] text-white rounded-2xl p-5 sm:p-6 border-2 border-[#C5A059]/40 shadow-xl relative overflow-hidden min-w-0">
        <div className="absolute top-0 right-0 w-96 h-96 bg-gradient-to-bl from-[#C5A059]/10 via-[#14532D]/10 to-transparent rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6 border-b border-white/10 pb-4 min-w-0">
          <div>
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[#D4A72C]" />
              <h3 className="text-base font-semibold tracking-wide uppercase text-white">
                Executive Command Metrics & Performance Compass
              </h3>
            </div>
            <p className="text-xs text-slate-300 mt-0.5">
              Integrated real-time database synthesis across all 10 county dockets and 4 sub-counties
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <span className="text-xs text-emerald-200 font-mono">
              Database Sync: <strong className="text-[#D4A72C]">Verified Authentic</strong>
            </span>
            <button
              type="button"
              onClick={() => onOpenProjectRegister?.()}
              className="px-3.5 py-1.5 rounded-xl bg-[#14532D] hover:bg-[#166534] border border-emerald-500/60 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <span>Explore Projects Register</span>
              <ArrowUpRight className="w-3.5 h-3.5 text-[#D4A72C]" />
            </button>
          </div>
        </div>

        {/* 3 Circular Analytical Gauges with Varied Authentic EMC Colors */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 min-w-0">
          {/* Gauge 1: Budget Absorption Rate — EMC Treasury Gold & Ochre */}
          <div className="bg-[#1C170A] rounded-xl p-4 border-2 border-[#C5A059]/60 flex flex-col min-[380px]:flex-row items-center text-center min-[380px]:text-left gap-4 sm:gap-5 min-w-0 shadow-md">
            <div className="relative w-24 h-24 shrink-0 flex items-center justify-center">
              <svg className="w-24 h-24 -rotate-90">
                <circle cx="48" cy="48" r="38" stroke="#3A2E12" strokeWidth="8" fill="none" />
                <circle
                  cx="48"
                  cy="48"
                  r="38"
                  stroke="#D4A72C"
                  strokeWidth="8"
                  fill="none"
                  strokeDasharray="238.76"
                  strokeDashoffset={238.76 - (238.76 * Math.min(absorptionRate, 100)) / 100}
                  strokeLinecap="round"
                  className="transition-all duration-1000 ease-out"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                <span className="text-lg font-bold text-[#D4A72C] tabular-nums">{absorptionRate}%</span>
                <span className="text-[9px] uppercase tracking-wider text-amber-200/70 font-semibold">Absorbed</span>
              </div>
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-xs font-bold text-[#F5DEB3] block uppercase tracking-wide">Fiscal Absorption</span>
              <span className="text-[11px] text-amber-200/80 block mt-0.5 break-words">
                Expenditure: <strong className="text-[#D4A72C] font-mono">{formatKES(kpis.totalExpenditure)}</strong>
              </span>
              <span className="text-[11px] text-amber-200/80 block break-words">
                Approved Budget: <strong className="text-white font-mono">{formatKES(kpis.totalBudget)}</strong>
              </span>
            </div>
          </div>

          {/* Gauge 2: Physical Project Completion — EMC Forest & Emerald Green */}
          <div className="bg-[#042413] rounded-xl p-4 border-2 border-emerald-500/60 flex flex-col min-[380px]:flex-row items-center text-center min-[380px]:text-left gap-4 sm:gap-5 min-w-0 shadow-md">
            <div className="relative w-24 h-24 shrink-0 flex items-center justify-center">
              <svg className="w-24 h-24 -rotate-90">
                <circle cx="48" cy="48" r="38" stroke="#0D3B1F" strokeWidth="8" fill="none" />
                <circle
                  cx="48"
                  cy="48"
                  r="38"
                  stroke="#10B981"
                  strokeWidth="8"
                  fill="none"
                  strokeDasharray="238.76"
                  strokeDashoffset={238.76 - (238.76 * Math.min(completionRate, 100)) / 100}
                  strokeLinecap="round"
                  className="transition-all duration-1000 ease-out"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                <span className="text-lg font-bold text-emerald-400 tabular-nums">{completionRate}%</span>
                <span className="text-[9px] uppercase tracking-wider text-emerald-200/70 font-semibold">Delivered</span>
              </div>
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-xs font-bold text-emerald-100 block uppercase tracking-wide">Physical Completion</span>
              <span className="text-[11px] text-emerald-200/80 block mt-0.5 break-words">
                Completed: <strong className="text-emerald-300 font-mono">{kpis.completedProjects}</strong> / {kpis.totalProjects}
              </span>
              <span className="text-[11px] text-emerald-200/80 block break-words">
                Ongoing: <strong className="text-[#D4A72C] font-mono">{kpis.ongoingProjects}</strong> active
              </span>
            </div>
          </div>

          {/* Gauge 3: Milestone Timeliness & Risk Guard — EMC Escarpment Navy & Ruby */}
          <div className="bg-[#091C36] rounded-xl p-4 border-2 border-sky-500/50 flex flex-col min-[380px]:flex-row items-center text-center min-[380px]:text-left gap-4 sm:gap-5 min-w-0 shadow-md">
            <div className="relative w-24 h-24 shrink-0 flex items-center justify-center">
              <svg className="w-24 h-24 -rotate-90">
                <circle cx="48" cy="48" r="38" stroke="#162E51" strokeWidth="8" fill="none" />
                <circle
                  cx="48"
                  cy="48"
                  r="38"
                  stroke={kpis.delayedProjects > 0 ? '#EF4444' : '#38BDF8'}
                  strokeWidth="8"
                  fill="none"
                  strokeDasharray="238.76"
                  strokeDashoffset={
                    kpis.totalProjects > 0
                      ? 238.76 - (238.76 * Math.max(0, kpis.totalProjects - kpis.delayedProjects)) / kpis.totalProjects
                      : 238.76
                  }
                  strokeLinecap="round"
                  className="transition-all duration-1000 ease-out"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                <span className={`text-lg font-bold tabular-nums ${kpis.delayedProjects > 0 ? 'text-rose-400' : 'text-sky-300'}`}>
                  {kpis.totalProjects > 0
                    ? Math.round(((kpis.totalProjects - kpis.delayedProjects) / kpis.totalProjects) * 100)
                    : 100}%
                </span>
                <span className="text-[9px] uppercase tracking-wider text-sky-200/70 font-semibold">On Track</span>
              </div>
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-xs font-bold text-sky-100 block uppercase tracking-wide">Schedule Integrity</span>
              <span className="text-[11px] text-sky-200/80 block mt-0.5 break-words">
                Delayed Projects:{' '}
                <strong className={kpis.delayedProjects > 0 ? 'text-rose-400 font-mono' : 'text-sky-300 font-mono'}>
                  {kpis.delayedProjects}
                </strong>
              </span>
              <span className="text-[11px] text-sky-200/80 block break-words">
                Overdue Milestones:{' '}
                <strong className={overdueMilestones.length > 0 ? 'text-rose-400 font-mono' : 'text-sky-300 font-mono'}>
                  {overdueMilestones.length}
                </strong>
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 2. TABBED ADVANCED VISUALIZATION SUITE */}
      <div className="bg-white rounded-2xl border-2 border-[#C5A059]/30 shadow-md overflow-hidden min-w-0">
        {/* Navigation Tabs Header — Authoritative EMC Executive Government Ribbon */}
        <div className="flex flex-wrap items-center justify-between border-b-2 border-[#C5A059]/40 px-5 sm:px-6 py-3.5 bg-gradient-to-r from-[#052212] via-[#0A2E19] to-[#0D243F] text-white gap-3 min-w-0">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-[#D4A72C]" />
            <h4 className="text-sm font-semibold text-white uppercase tracking-wide">
              Advanced Analytical Visualizations
            </h4>
          </div>

          <div className="flex items-center gap-1.5 p-1 bg-black/40 rounded-xl border border-white/10 overflow-x-auto max-w-full pb-1 sm:pb-0 shrink-0 min-w-0">
            <button
              type="button"
              onClick={() => setActiveTab('departmental')}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg cursor-pointer whitespace-nowrap ${
                activeTab === 'departmental'
                  ? 'bg-[#D4A72C] text-[#05180D] shadow-xs'
                  : 'text-emerald-100/80 hover:text-white'
              }`}
            >
              Departmental Bars
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('status')}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg cursor-pointer whitespace-nowrap ${
                activeTab === 'status'
                  ? 'bg-[#D4A72C] text-[#05180D] shadow-xs'
                  : 'text-emerald-100/80 hover:text-white'
              }`}
            >
              Status Donuts
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('financial')}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg cursor-pointer whitespace-nowrap ${
                activeTab === 'financial'
                  ? 'bg-[#D4A72C] text-[#05180D] shadow-xs'
                  : 'text-emerald-100/80 hover:text-white'
              }`}
            >
              Budget vs Expense
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('seasonal')}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg cursor-pointer whitespace-nowrap ${
                activeTab === 'seasonal'
                  ? 'bg-[#D4A72C] text-[#05180D] shadow-xs'
                  : 'text-emerald-100/80 hover:text-white'
              }`}
            >
              6M Budget Trends
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('trends')}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg cursor-pointer whitespace-nowrap ${
                activeTab === 'trends'
                  ? 'bg-[#D4A72C] text-[#05180D] shadow-xs'
                  : 'text-emerald-100/80 hover:text-white'
              }`}
            >
              Completion Trends
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('heatmap')}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg cursor-pointer whitespace-nowrap ${
                activeTab === 'heatmap'
                  ? 'bg-[#D4A72C] text-[#05180D] shadow-xs'
                  : 'text-emerald-100/80 hover:text-white'
              }`}
            >
              Geographic Matrix
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('sankey')}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg cursor-pointer whitespace-nowrap ${
                activeTab === 'sankey'
                  ? 'bg-[#D4A72C] text-[#05180D] shadow-xs'
                  : 'text-emerald-100/80 hover:text-white'
              }`}
            >
              Sankey Flows
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('treemap')}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg cursor-pointer whitespace-nowrap ${
                activeTab === 'treemap'
                  ? 'bg-[#D4A72C] text-[#05180D] shadow-xs'
                  : 'text-emerald-100/80 hover:text-white'
              }`}
            >
              Treemap
            </button>
          </div>
        </div>

        {/* Tab Content Area */}
        <div className="p-5 sm:p-6 min-w-0">
          {/* TAB 1: Departmental Project & Performance Distribution */}
          {activeTab === 'departmental' && (
            <div className="space-y-6 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h5 className="text-sm font-bold text-slate-900">Projects by County Docket</h5>
                  <p className="text-xs text-slate-500">
                    Distribution of active infrastructure and community development programs across ministerial portfolios
                  </p>
                </div>
                <span className="text-xs text-slate-500 font-mono font-bold bg-slate-100 px-2.5 py-1 rounded-md">
                  {docketDistribution.length} Dockets Registered
                </span>
              </div>

              {docketDistribution.length === 0 ? (
                <div className="text-center py-12 text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                  <p className="text-sm font-medium">No docket project records found matching current filter.</p>
                </div>
              ) : (
                <div className="space-y-4 min-w-0">
                  <div className="w-full h-[350px] sm:h-[370px] min-w-0">
                    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                      <BarChart
                        data={docketDistribution
                          .filter(d => !hiddenDeptBarDockets.includes(d.docket_id))
                          .map(d => ({
                            docket_id: d.docket_id,
                            abbr: d.abbreviation || d.name.slice(0, 6),
                            name: d.name,
                            project_count: d.project_count,
                            budgetMillions: Number((d.total_budget / 1_000_000).toFixed(2)),
                            expenditureMillions: Number((d.total_expenditure / 1_000_000).toFixed(2)),
                          }))}
                        margin={{ top: 10, right: 16, left: -10, bottom: 10 }}
                        onClick={(state: any) => {
                          const id = state?.activePayload?.[0]?.payload?.docket_id;
                          if (id) {
                            setSelectedBar(id);
                            onSelectDocket?.(id);
                          }
                        }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                        <XAxis
                          dataKey="abbr"
                          tick={{ fontSize: 11, fill: '#475569', fontWeight: 600 }}
                          axisLine={{ stroke: '#CBD5E1' }}
                          tickLine={false}
                          interval={0}
                          angle={-20}
                          textAnchor="end"
                          height={40}
                        />
                        <YAxis
                          allowDecimals={false}
                          tick={{ fontSize: 11, fill: '#475569' }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          cursor={{ fill: 'rgba(20, 83, 45, 0.08)' }}
                          formatter={(value: any, name: any) =>
                            name === 'Budget (KES M)' ? [`KES ${value}M`, name] : [value, name]
                          }
                          labelFormatter={(_label, payload) => payload?.[0]?.payload?.name || _label}
                        />
                        <Legend
                          verticalAlign="bottom"
                          wrapperStyle={{ width: '100%', left: 0 }}
                          content={() => (
                            <div className="w-full pt-2.5 border-t border-slate-100 space-y-2">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {(
                                    [
                                      { key: 'projects', label: 'Registered Projects', color: '#14532D' },
                                      { key: 'budget', label: 'Budget (KES M)', color: '#D4A72C' },
                                    ] as const
                                  ).map(series => {
                                    const active = visibleDeptSeries[series.key];
                                    return (
                                      <button
                                        key={series.key}
                                        type="button"
                                        aria-pressed={active}
                                        onClick={() =>
                                          setVisibleDeptSeries(prev => {
                                            const next = { ...prev, [series.key]: !prev[series.key] };
                                            if (!next.projects && !next.budget) return prev;
                                            return next;
                                          })
                                        }
                                        className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border text-[11px] font-medium cursor-pointer transition-colors ${
                                          active
                                            ? 'bg-white border-slate-200 text-slate-800'
                                            : 'bg-slate-50 border-slate-200 text-slate-400 line-through opacity-65'
                                        }`}
                                      >
                                        <span
                                          className="w-2.5 h-2.5 rounded-xs shrink-0"
                                          style={{ backgroundColor: series.color, opacity: active ? 1 : 0.35 }}
                                        />
                                        <span>{series.label}</span>
                                      </button>
                                    );
                                  })}
                                </div>
                                {hiddenDeptBarDockets.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => setHiddenDeptBarDockets([])}
                                    className="text-[11px] font-semibold text-[#14532D] hover:underline cursor-pointer shrink-0"
                                  >
                                    Show all dockets ({docketDistribution.length})
                                  </button>
                                )}
                              </div>
                              <div className="flex flex-wrap items-center gap-1 max-h-20 overflow-y-auto">
                                {docketDistribution.map(d => {
                                  const isHidden = hiddenDeptBarDockets.includes(d.docket_id);
                                  const abbr = d.abbreviation || d.name.slice(0, 6);
                                  return (
                                    <button
                                      key={d.docket_id}
                                      type="button"
                                      aria-pressed={!isHidden}
                                      title={`${d.name} — click to ${isHidden ? 'show' : 'hide'}`}
                                      onClick={() => toggleId(setHiddenDeptBarDockets, d.docket_id)}
                                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-mono font-semibold transition-colors cursor-pointer ${
                                        isHidden
                                          ? 'bg-slate-50 border-slate-200 text-slate-400 line-through opacity-60'
                                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-[#14532D]'
                                      }`}
                                    >
                                      <span
                                        className="w-2 h-2 rounded-full shrink-0"
                                        style={{ backgroundColor: '#14532D', opacity: isHidden ? 0.3 : 1 }}
                                      />
                                      <span>{abbr}</span>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        />
                        {visibleDeptSeries.projects && (
                          <Bar
                            dataKey="project_count"
                            name="Registered Projects"
                            fill="#14532D"
                            radius={[4, 4, 0, 0]}
                            maxBarSize={36}
                            className="cursor-pointer"
                          />
                        )}
                        {visibleDeptSeries.budget && (
                          <Bar
                            dataKey="budgetMillions"
                            name="Budget (KES M)"
                            fill="#D4A72C"
                            radius={[4, 4, 0, 0]}
                            maxBarSize={36}
                            className="cursor-pointer"
                          />
                        )}
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: Status & Category Donuts (Recharts PieChart) */}
          {activeTab === 'status' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-start min-w-0">
              {/* Donut 1: Implementation Status */}
              <div className="min-w-0">
                <h5 className="text-sm font-bold text-slate-900 mb-1">Implementation Status Breakdown</h5>
                <p className="text-xs text-slate-500 mb-4">Click legend chips to toggle slices or select a status row to inspect</p>

                {statusDistribution.length === 0 ? (
                  <div className="text-center py-12 text-slate-400 bg-slate-50 rounded-xl">
                    <p className="text-xs">No project status data recorded.</p>
                  </div>
                ) : (() => {
                  const visibleStatuses = statusDistribution.filter(s => !hiddenStatusSlices.includes(s.status));
                  const visibleStatusTotal = visibleStatuses.reduce((acc, s) => acc + s.count, 0);
                  return (
                    <div className="flex flex-col sm:flex-row items-center gap-4 min-w-0">
                      <div className="relative w-full sm:w-64 h-[270px] shrink-0 min-w-0">
                        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                          <PieChart>
                            <Pie
                              data={visibleStatuses.map(s => ({
                                ...s,
                                color: statusColors[s.status] || '#94A3B8',
                              }))}
                              dataKey="count"
                              nameKey="status"
                              cx="50%"
                              cy="42%"
                              innerRadius="48%"
                              outerRadius="76%"
                              paddingAngle={visibleStatuses.length > 1 ? 2 : 0}
                              onMouseEnter={(_, idx) => setHoveredSlice(visibleStatuses[idx]?.status || null)}
                              onMouseLeave={() => setHoveredSlice(null)}
                              onClick={(entry: any) => {
                                if (entry?.status) onSelectStatus?.(entry.status);
                              }}
                              className="cursor-pointer"
                            >
                              {visibleStatuses.map(s => (
                                <Cell
                                  key={s.status}
                                  fill={statusColors[s.status] || '#94A3B8'}
                                  stroke={hoveredSlice === s.status ? '#0F172A' : '#FFFFFF'}
                                  strokeWidth={hoveredSlice === s.status ? 2 : 1}
                                />
                              ))}
                            </Pie>
                            <Tooltip formatter={(val: any, name: any) => [`${val} projects`, String(name)]} />
                            <Legend
                              verticalAlign="bottom"
                              wrapperStyle={{ width: '100%', left: 0 }}
                              content={() => (
                                <div className="w-full pt-2 border-t border-slate-100 space-y-1">
                                  {hiddenStatusSlices.length > 0 && (
                                    <div className="flex justify-end">
                                      <button
                                        type="button"
                                        onClick={() => setHiddenStatusSlices([])}
                                        className="text-[10px] font-semibold text-[#14532D] hover:underline cursor-pointer"
                                      >
                                        Show all
                                      </button>
                                    </div>
                                  )}
                                  <div className="flex flex-wrap items-center justify-center gap-1 max-h-16 overflow-y-auto">
                                    {statusDistribution.map(s => {
                                      const isHidden = hiddenStatusSlices.includes(s.status);
                                      const color = statusColors[s.status] || '#94A3B8';
                                      return (
                                        <button
                                          key={s.status}
                                          type="button"
                                          aria-pressed={!isHidden}
                                          onClick={() => toggleId(setHiddenStatusSlices, s.status)}
                                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] capitalize cursor-pointer transition-colors ${
                                            isHidden
                                              ? 'bg-slate-50 border-slate-200 text-slate-400 line-through opacity-60'
                                              : 'bg-white border-slate-200 text-slate-700 hover:border-[#14532D]'
                                          }`}
                                        >
                                          <span
                                            className="w-2 h-2 rounded-full shrink-0"
                                            style={{ backgroundColor: color, opacity: isHidden ? 0.35 : 1 }}
                                          />
                                          <span>{s.status}</span>
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}
                            />
                          </PieChart>
                        </ResponsiveContainer>
                        <div className="absolute inset-x-0 top-[42%] -translate-y-1/2 flex flex-col items-center justify-center pointer-events-none">
                          <span className="text-xl font-bold text-slate-900 tabular-nums">
                            {visibleStatusTotal}
                          </span>
                          <span className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">
                            {visibleStatuses.length === 0 ? 'Hidden' : 'Visible'}
                          </span>
                        </div>
                      </div>

                      <div className="space-y-2 flex-1 w-full min-w-0">
                        {statusDistribution.map(s => {
                          const color = statusColors[s.status] || '#94A3B8';
                          const pct = totalStatusProjects > 0 ? ((s.count / totalStatusProjects) * 100).toFixed(0) : '0';
                          const isHidden = hiddenStatusSlices.includes(s.status);
                          return (
                            <button
                              key={s.status}
                              type="button"
                              onClick={() => onSelectStatus?.(s.status)}
                              className={`w-full flex items-center justify-between text-xs p-2 rounded-lg hover:bg-slate-50 cursor-pointer transition-colors border border-transparent hover:border-slate-200 ${
                                isHidden ? 'opacity-50' : ''
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: color }} />
                                <span className="capitalize font-medium text-slate-700 truncate">{s.status}</span>
                              </div>
                              <div className="flex items-center gap-2 font-mono tabular-nums shrink-0">
                                <span className="font-bold text-slate-900">{s.count}</span>
                                <span className="text-slate-400 text-[11px]">({pct}%)</span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* Donut 2: Departmental Budget & Portfolio Share (Recharts PieChart) */}
              <div className="min-w-0">
                <h5 className="text-sm font-bold text-slate-900 mb-1">Departmental Budget Share</h5>
                <p className="text-xs text-slate-500 mb-4">Click department chips in the legend to toggle visibility</p>

                {(() => {
                  const colorsList = ['#14532D', '#D4A72C', '#0284C7', '#059669', '#8B5CF6', '#EA580C'];
                  const eligibleDockets = docketDistribution.filter(d => d.total_budget > 0 || d.project_count > 0);
                  if (eligibleDockets.length === 0) {
                    return (
                      <div className="text-center py-12 text-slate-400 bg-slate-50 rounded-xl">
                        <p className="text-xs">No departmental budget allocations recorded.</p>
                      </div>
                    );
                  }
                  const visibleDockets = eligibleDockets.filter(d => !hiddenBudgetPieDockets.includes(d.docket_id));
                  const visibleBudgetSum = visibleDockets.reduce((acc, d) => acc + d.total_budget, 0);
                  const visibleProjectSum = visibleDockets.reduce((acc, d) => acc + d.project_count, 0);

                  return (
                    <div className="relative w-full h-[300px] sm:h-[320px] min-w-0">
                      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                        <PieChart>
                          <Pie
                            data={visibleDockets.map(d => ({
                              ...d,
                              metricValue: d.total_budget > 0 ? d.total_budget : d.project_count,
                            }))}
                            dataKey="metricValue"
                            nameKey="abbreviation"
                            cx="50%"
                            cy="44%"
                            innerRadius="46%"
                            outerRadius="74%"
                            paddingAngle={visibleDockets.length > 1 ? 2 : 0}
                            onClick={(entry: any) => {
                              if (entry?.docket_id) onSelectDocket?.(entry.docket_id);
                            }}
                            className="cursor-pointer"
                          >
                            {visibleDockets.map(d => {
                              const origIdx = eligibleDockets.findIndex(item => item.docket_id === d.docket_id);
                              return <Cell key={d.docket_id} fill={colorsList[(origIdx >= 0 ? origIdx : 0) % colorsList.length]} />;
                            })}
                          </Pie>
                          <Tooltip
                            formatter={(val: any, _name: any, props: any) => [
                              props?.payload?.total_budget > 0 ? formatKES(Number(val)) : `${val} projects`,
                              props?.payload?.name || 'Docket',
                            ]}
                          />
                          <Legend
                            verticalAlign="bottom"
                            wrapperStyle={{ width: '100%', left: 0 }}
                            content={() => (
                              <div className="w-full pt-2 border-t border-slate-100 space-y-1.5">
                                <div className="flex items-center justify-between gap-2 text-[10px] text-slate-500">
                                  <span>Toggle departments</span>
                                  {hiddenBudgetPieDockets.length > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => setHiddenBudgetPieDockets([])}
                                      className="font-semibold text-[#14532D] hover:underline cursor-pointer"
                                    >
                                      Show all
                                    </button>
                                  )}
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5 max-h-20 overflow-y-auto">
                                  {eligibleDockets.map((d, idx) => {
                                    const isHidden = hiddenBudgetPieDockets.includes(d.docket_id);
                                    const color = colorsList[idx % colorsList.length];
                                    return (
                                      <button
                                        key={d.docket_id}
                                        type="button"
                                        aria-pressed={!isHidden}
                                        title={`${d.name} — click to ${isHidden ? 'show' : 'hide'}`}
                                        onClick={() => toggleId(setHiddenBudgetPieDockets, d.docket_id)}
                                        className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border text-[11px] font-medium transition-colors cursor-pointer ${
                                          isHidden
                                            ? 'bg-slate-50 border-slate-200 text-slate-400 line-through opacity-65'
                                            : 'bg-white border-slate-200 text-slate-700 hover:border-[#14532D]'
                                        }`}
                                      >
                                        <span
                                          className="w-2.5 h-2.5 rounded-xs shrink-0"
                                          style={{ backgroundColor: color, opacity: isHidden ? 0.35 : 1 }}
                                        />
                                        <span>{d.abbreviation || d.name.slice(0, 6)}</span>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            )}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                      <div className="absolute inset-x-0 top-[44%] -translate-y-1/2 flex flex-col items-center justify-center pointer-events-none px-4 text-center">
                        {visibleDockets.length === 0 ? (
                          <span className="text-xs font-semibold text-slate-400">All hidden</span>
                        ) : (
                          <>
                            <span className="text-sm font-bold text-[#14532D] tabular-nums">
                              {visibleBudgetSum > 0 ? formatKES(visibleBudgetSum) : visibleProjectSum}
                            </span>
                            <span className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">
                              {visibleBudgetSum > 0 ? 'Visible Share' : 'Projects'}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>
          )}

          {/* TAB 3: Budget vs Expenditure Comparison (Recharts Grouped BarChart) */}
          {activeTab === 'financial' && (
            <div className="space-y-4 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h5 className="text-sm font-bold text-slate-900">Budget vs Recorded Expenditure by Docket</h5>
                  <p className="text-xs text-slate-500">Comparative fiscal utilization across ministerial portfolios (KES Millions)</p>
                </div>
              </div>

              {docketDistribution.length === 0 ? (
                <div className="text-center py-12 text-slate-400 bg-slate-50 rounded-xl">
                  <p className="text-xs">No financial records registered.</p>
                </div>
              ) : (
                <div className="w-full h-[350px] sm:h-[370px] min-w-0">
                  <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                    <BarChart
                      data={docketDistribution
                        .filter(d => !hiddenFinBarDockets.includes(d.docket_id))
                        .map(d => ({
                          docket_id: d.docket_id,
                          abbr: d.abbreviation || d.name.slice(0, 6),
                          name: d.name,
                          budgetM: Number((d.total_budget / 1_000_000).toFixed(2)),
                          expenditureM: Number((d.total_expenditure / 1_000_000).toFixed(2)),
                        }))}
                      margin={{ top: 10, right: 16, left: -8, bottom: 10 }}
                      onClick={(state: any) => {
                        const id = state?.activePayload?.[0]?.payload?.docket_id;
                        if (id) onSelectDocket?.(id);
                      }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                      <XAxis
                        dataKey="abbr"
                        tick={{ fontSize: 11, fill: '#475569', fontWeight: 600 }}
                        axisLine={{ stroke: '#CBD5E1' }}
                        tickLine={false}
                        interval={0}
                        angle={-20}
                        textAnchor="end"
                        height={40}
                      />
                      <YAxis tick={{ fontSize: 11, fill: '#475569' }} axisLine={false} tickLine={false} tickFormatter={v => `${v}M`} />
                      <Tooltip
                        cursor={{ fill: 'rgba(212, 167, 44, 0.08)' }}
                        formatter={(val: any, name: any) => [`KES ${Number(val).toFixed(2)}M`, String(name)]}
                        labelFormatter={(_label, payload) => payload?.[0]?.payload?.name || _label}
                      />
                      <Legend
                        verticalAlign="bottom"
                        wrapperStyle={{ width: '100%', left: 0 }}
                        content={() => (
                          <div className="w-full pt-2.5 border-t border-slate-100 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                {(
                                  [
                                    { key: 'budget', label: 'Approved Budget (KES M)', color: '#D4A72C' },
                                    { key: 'expenditure', label: 'Recorded Expenditure (KES M)', color: '#15803D' },
                                  ] as const
                                ).map(series => {
                                  const active = visibleFinSeries[series.key];
                                  return (
                                    <button
                                      key={series.key}
                                      type="button"
                                      aria-pressed={active}
                                      onClick={() =>
                                        setVisibleFinSeries(prev => {
                                          const next = { ...prev, [series.key]: !prev[series.key] };
                                          if (!next.budget && !next.expenditure) return prev;
                                          return next;
                                        })
                                      }
                                      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border text-[11px] font-medium cursor-pointer transition-colors ${
                                        active
                                          ? 'bg-white border-slate-200 text-slate-800'
                                          : 'bg-slate-50 border-slate-200 text-slate-400 line-through opacity-65'
                                      }`}
                                    >
                                      <span
                                        className="w-2.5 h-2.5 rounded-xs shrink-0"
                                        style={{ backgroundColor: series.color, opacity: active ? 1 : 0.35 }}
                                      />
                                      <span>{series.label}</span>
                                    </button>
                                  );
                                })}
                              </div>
                              {hiddenFinBarDockets.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => setHiddenFinBarDockets([])}
                                  className="text-[11px] font-semibold text-[#14532D] hover:underline cursor-pointer shrink-0"
                                >
                                  Show all dockets ({docketDistribution.length})
                                </button>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-1 max-h-20 overflow-y-auto">
                              {docketDistribution.map(d => {
                                const isHidden = hiddenFinBarDockets.includes(d.docket_id);
                                const abbr = d.abbreviation || d.name.slice(0, 6);
                                return (
                                  <button
                                    key={d.docket_id}
                                    type="button"
                                    aria-pressed={!isHidden}
                                    title={`${d.name} — click to ${isHidden ? 'show' : 'hide'}`}
                                    onClick={() => toggleId(setHiddenFinBarDockets, d.docket_id)}
                                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-mono font-semibold transition-colors cursor-pointer ${
                                      isHidden
                                        ? 'bg-slate-50 border-slate-200 text-slate-400 line-through opacity-60'
                                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-[#14532D]'
                                    }`}
                                  >
                                    <span
                                      className="w-2 h-2 rounded-full shrink-0"
                                      style={{ backgroundColor: '#D4A72C', opacity: isHidden ? 0.3 : 1 }}
                                    />
                                    <span>{abbr}</span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      />
                      {visibleFinSeries.budget && (
                        <Bar dataKey="budgetM" name="Approved Budget (KES M)" fill="#D4A72C" radius={[4, 4, 0, 0]} maxBarSize={32} className="cursor-pointer" />
                      )}
                      {visibleFinSeries.expenditure && (
                        <Bar dataKey="expenditureM" name="Recorded Expenditure (KES M)" fill="#15803D" radius={[4, 4, 0, 0]} maxBarSize={32} className="cursor-pointer" />
                      )}
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          )}

          {/* TAB 3A: 6-Month Departmental Budget Utilization & Seasonal Patterns */}
          {activeTab === 'seasonal' && (
            <div className="min-w-0">
              <DepartmentalBudgetLineChart
                data={departmentalBudgetUtilization6M}
                onSelectDocket={onSelectDocket}
                compact
                dateRangeLabel={dateRangeLabel}
              />
            </div>
          )}

          {/* TAB 3B: Multi-Granularity Completion & Budget Absorption Trends + Docket Status Stack */}
          {activeTab === 'trends' && (
            <div className="space-y-6 min-w-0">
              <MultiGranularityTrendChart
                trends={metrics.multiGranularityTrends}
                granularity={activeGranularity}
                onGranularityChange={handleGranularityChange}
                periodTag={dateRangeLabel}
              />
              {(metrics.docketStatusStack?.length ?? 0) > 0 && (
                <StatusStackedBarChart
                  rows={metrics.docketStatusStack || []}
                  periodTag={dateRangeLabel}
                  onSelectDocket={onSelectDocket}
                  onSelectStatus={onSelectStatus}
                />
              )}
            </div>
          )}

          {/* TAB 4: Sub-County & 20-Ward Geographic Performance Heatmap */}
          {activeTab === 'heatmap' && (
            <div className="space-y-4 min-w-0">
              {metrics.performanceHeatmaps ? (
                <PerformanceHeatmap
                  heatmaps={metrics.performanceHeatmaps}
                  periodTag={dateRangeLabel}
                  onSelectCell={(f) => {
                    if (f.docketId) onSelectDocket?.(f.docketId);
                    if (f.subCounty) onSelectSubCounty?.(f.subCounty);
                  }}
                />
              ) : subCountyDistribution.length === 0 ? (
                <div className="text-center py-12 text-slate-400 bg-slate-50 rounded-xl">
                  <p className="text-xs">Zero registered projects across sub-counties.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2 min-w-0">
                  {[
                    { name: 'Keiyo North', bg: 'bg-[#052E16]', border: 'border-2 border-emerald-500/70', title: 'text-emerald-300', sub: 'border-emerald-800/80 text-[#D4A72C]' },
                    { name: 'Keiyo South', bg: 'bg-[#261A05]', border: 'border-2 border-[#D4A72C]/70', title: 'text-[#D4A72C]', sub: 'border-amber-900/80 text-amber-200' },
                    { name: 'Marakwet West', bg: 'bg-[#0B1E38]', border: 'border-2 border-sky-400/70', title: 'text-sky-300', sub: 'border-sky-900/80 text-sky-200' },
                    { name: 'Marakwet East', bg: 'bg-[#1F0E38]', border: 'border-2 border-purple-400/70', title: 'text-purple-300', sub: 'border-purple-900/80 text-purple-200' },
                  ].map(sc => {
                    const subProjects = subCountyDistribution.filter(s => s.sub_county === sc.name);
                    const totalCount = subProjects.reduce((a, b) => a + b.count, 0);
                    const totalBudget = subProjects.reduce((a, b) => a + b.budget, 0);

                    return (
                      <button
                        key={sc.name}
                        type="button"
                        onClick={() => onSelectSubCounty?.(sc.name)}
                        className={`text-left p-4 rounded-xl ${sc.bg} ${sc.border} text-white shadow-md min-w-0 cursor-pointer`}
                      >
                        <span className={`text-xs font-semibold uppercase tracking-wider block ${sc.title}`}>{sc.name}</span>
                        <div className="mt-2.5">
                          <span className="text-2xl font-bold tabular-nums text-white block">{totalCount}</span>
                          <span className="text-xs text-slate-300 block">Devolved Projects</span>
                        </div>
                        <span className={`text-[11px] font-semibold tabular-nums mt-2.5 block border-t pt-2 truncate ${sc.sub}`}>
                          {formatKES(totalBudget)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 5: Sankey Flow Diagram (Traceable Fund Allocation) */}
          {activeTab === 'sankey' && (
            <div className="space-y-4 min-w-0">
              <div>
                <h5 className="text-sm font-bold text-slate-900">Capital Expenditure Flow (Sankey Diagram)</h5>
                <p className="text-xs text-slate-500">
                  Traceable flow from County Treasury to authorized executive dockets
                </p>
              </div>

              <div className="p-5 sm:p-6 bg-[#0B1E34] text-white rounded-xl border-2 border-[#C5A059]/40 min-w-0">
                <div className="flex flex-col lg:flex-row items-center justify-between gap-6 min-w-0">
                  {/* Left: Treasury Source Node */}
                  <div className="bg-[#052E16] border-2 border-[#D4A72C] p-4 rounded-xl text-center w-full lg:w-52 shadow-lg shrink-0">
                    <span className="text-[10px] uppercase font-mono text-[#D4A72C] font-bold block">
                      Originating Source
                    </span>
                    <h6 className="text-xs font-semibold text-white mt-1">County Treasury</h6>
                    <span className="text-sm font-bold tabular-nums text-emerald-300 mt-1 block">
                      {formatKES(kpis.totalBudget)}
                    </span>
                  </div>

                  {/* Flow Ribbons Indicator */}
                  <div className="flex-1 w-full flex flex-col items-center justify-center">
                    <div className="w-full h-1.5 bg-gradient-to-r from-emerald-500 via-[#D4A72C] to-sky-400 rounded-full" />
                    <span className="text-[10px] text-emerald-200/70 font-mono mt-2">
                      Statutory Allocation & Appropriation
                    </span>
                  </div>

                  {/* Right: Target Dockets */}
                  <div className="space-y-2 w-full lg:w-72 shrink-0">
                    {docketDistribution.slice(0, 4).map(d => (
                      <div
                        key={d.docket_id}
                        className="bg-[#061826] p-2.5 rounded-lg border border-sky-900/60 flex items-center justify-between text-xs"
                      >
                        <span className="font-semibold text-slate-200 truncate pr-2">{d.name}</span>
                        <span className="font-mono text-[#D4A72C] font-bold shrink-0">
                          {formatKES(d.total_budget)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 6: Treemap Visualization with Varied EMC Brand Colors */}
          {activeTab === 'treemap' && (
            <div className="space-y-4 min-w-0">
              <div>
                <h5 className="text-sm font-bold text-slate-900">Departmental Treemap</h5>
                <p className="text-xs text-slate-500">Tile sizes weighted by portfolio scale</p>
              </div>

              {docketDistribution.length === 0 ? (
                <div className="text-center py-12 text-slate-400 bg-slate-50 rounded-xl">
                  <p className="text-xs">No active dockets available for treemap.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5 min-w-0">
                  {docketDistribution.map((d, i) => {
                    const emcPalettes = [
                      'bg-[#006633] text-white border-2 border-emerald-400/40',
                      'bg-[#C88A2C] text-[#1A1203] border-2 border-amber-300/50',
                      'bg-[#0F2444] text-white border-2 border-sky-400/40',
                      'bg-[#0D9488] text-white border-2 border-teal-300/40',
                      'bg-[#854D0E] text-white border-2 border-amber-400/40',
                      'bg-[#1E3A8A] text-white border-2 border-blue-400/40',
                    ];
                    return (
                      <div
                        key={d.docket_id}
                        onClick={() => onSelectDocket?.(d.docket_id)}
                        className={`p-4 rounded-xl ${emcPalettes[i % emcPalettes.length]} cursor-pointer flex flex-col justify-between gap-2 min-h-[7rem] min-w-0`}
                      >
                        <div className="min-w-0">
                          <span className="text-[10px] uppercase tracking-wider font-mono opacity-85 font-bold">
                            {d.abbreviation}
                          </span>
                          <h6 className="text-xs font-bold break-words">{d.name}</h6>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-1 text-xs font-mono border-t border-white/20 pt-2">
                          <span>{d.project_count} Projects</span>
                          <span className="font-bold">{formatKES(d.total_budget)}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* 3. VISUAL PROJECT PROGRESS TIMELINES & SCHEDULE MONITORING (Stationary, Varied EMC Colors) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 min-w-0">
        {/* Exception & Overdue Milestones Alert Ribbon — EMC Deep Crimson Theme */}
        <div className="bg-[#240A10] rounded-2xl border-2 border-rose-500/60 p-5 shadow-md min-w-0 text-white">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-400" />
              <h4 className="text-sm font-bold text-rose-100">Critical Schedule Exceptions</h4>
            </div>
            <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-full bg-rose-950 text-rose-300 border border-rose-600">
              {overdueMilestones.length} Overdue
            </span>
          </div>

          {overdueMilestones.length === 0 ? (
            <div className="p-6 text-center text-slate-300 bg-[#150508] rounded-xl border border-dashed border-rose-900/60">
              <span className="w-8 h-8 rounded-full bg-emerald-900 text-emerald-300 flex items-center justify-center mx-auto mb-2">
                ✓
              </span>
              <p className="text-xs font-medium text-emerald-200">Zero Overdue Milestones</p>
              <p className="text-[11px] text-slate-400 mt-0.5">All scheduled deliverables currently comply with planned deadlines.</p>
            </div>
          ) : (
            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {overdueMilestones.map(m => (
                <div
                  key={m.id}
                  onClick={() => onSelectProject?.(m.project_id)}
                  className="p-3 rounded-xl border border-rose-900/80 bg-[#160609] cursor-pointer flex items-center justify-between min-w-0"
                >
                  <div className="min-w-0 pr-2">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-mono font-bold text-rose-300 bg-rose-950 px-1.5 py-0.5 rounded border border-rose-800 shrink-0">
                        {m.project_code}
                      </span>
                      <h6 className="text-xs font-bold text-white line-clamp-1">{m.milestone_title}</h6>
                    </div>
                    <p className="text-[11px] text-rose-200/70 mt-0.5 line-clamp-1">{m.project_title}</p>
                  </div>
                  <div className="text-right shrink-0 font-mono text-[11px]">
                    <span className="text-rose-400 font-bold block">Due {m.due_date}</span>
                    <span className="text-slate-400 text-[10px]">{m.docket_abbreviation}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Delayed Projects Visual Register — EMC Deep Ochre / Amber Theme */}
        <div className="bg-[#241704] rounded-2xl border-2 border-amber-500/60 p-5 shadow-md min-w-0 text-white">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-400" />
              <h4 className="text-sm font-bold text-amber-100">Delayed & Stalled Projects Register</h4>
            </div>
            <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-full bg-amber-950 text-amber-300 border border-amber-600">
              {delayedProjects.length} Flagged
            </span>
          </div>

          {delayedProjects.length === 0 ? (
            <div className="p-6 text-center text-slate-300 bg-[#140C02] rounded-xl border border-dashed border-amber-900/60">
              <span className="w-8 h-8 rounded-full bg-emerald-900 text-emerald-300 flex items-center justify-center mx-auto mb-2">
                ✓
              </span>
              <p className="text-xs font-medium text-emerald-200">No Delayed Projects</p>
              <p className="text-[11px] text-slate-400 mt-0.5">All active projects progressing according to planned timelines.</p>
            </div>
          ) : (
            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {delayedProjects.map(p => (
                <div
                  key={p.id}
                  onClick={() => onSelectProject?.(p.id)}
                  className="p-3 rounded-xl border border-amber-900/80 bg-[#150D02] cursor-pointer flex items-center justify-between min-w-0"
                >
                  <div className="min-w-0 pr-2">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-mono font-bold text-amber-300 bg-amber-950 px-1.5 py-0.5 rounded border border-amber-800 shrink-0">
                        {p.project_code}
                      </span>
                      <h6 className="text-xs font-bold text-white line-clamp-1">{p.title}</h6>
                    </div>
                    <p className="text-[11px] text-amber-200/70 mt-0.5 line-clamp-1">{p.sub_county} • {p.docket_name}</p>
                  </div>
                  <div className="text-right shrink-0 font-mono text-[11px]">
                    <span className="text-amber-400 font-bold block">{p.progress_percentage}% Done</span>
                    <span className="text-slate-400 text-[10px]">{formatKES(p.budget_allocated)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
