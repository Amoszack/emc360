import React, { useState, useMemo } from 'react';
import type { Project, Docket } from '../../types';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import {
  PieChart as PieChartIcon,
  BarChart3,
  Briefcase,
  Coins,
  Compass,
  CheckCircle2,
  TrendingUp,
  RotateCcw,
  Layers,
  PlusCircle,
  Grid3X3,
} from 'lucide-react';
import { WARDS_BY_SUBCOUNTY } from './projectConstants';
import {
  ChartCard,
  CircularProgressGauge,
  DOCKET_PALETTE,
  EmcTooltip,
  ExecutiveKpiCard,
  STATUS_COLORS,
  formatKshCompact,
} from '../charts';

interface ProjectAnalyticsDashboardProps {
  projects: Project[];
  dockets: Docket[];
  selectedDocket: string;
  selectedSubCounty: string;
  selectedStatus: string;
  onSelectDocket: (docketId: string) => void;
  onSelectSubCounty: (subCounty: string) => void;
  onSelectStatus: (status: string) => void;
  onResetFilters: () => void;
  onRegisterProject?: () => void;
}

const SUB_COUNTIES = ['Keiyo North', 'Keiyo South', 'Marakwet East', 'Marakwet West'];

const SUB_COUNTY_COLORS: Record<string, string> = {
  'Keiyo North': '#14532D',
  'Keiyo South': '#D4A72C',
  'Marakwet East': '#059669',
  'Marakwet West': '#0284C7',
};

export const ProjectAnalyticsDashboard: React.FC<ProjectAnalyticsDashboardProps> = ({
  projects,
  dockets,
  selectedDocket,
  selectedSubCounty,
  selectedStatus,
  onSelectDocket,
  onSelectSubCounty,
  onSelectStatus,
  onResetFilters,
  onRegisterProject,
}) => {
  const [pieMode, setPieMode] = useState<'subcounty' | 'docket' | 'status'>('subcounty');
  const [hoveredPieIdx, setHoveredPieIdx] = useState<number | null>(null);
  const [hiddenPieKeys, setHiddenPieKeys] = useState<string[]>([]);
  const [visibleSubSeries, setVisibleSubSeries] = useState({ count: true, budgetM: true });
  const [visibleStackStatuses, setVisibleStackStatuses] = useState({
    completed: true,
    ongoing: true,
    planning: true,
    delayed: true,
  });

  const togglePieKey = (key: string) => {
    setHiddenPieKeys(prev => (prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]));
    setHoveredPieIdx(null);
  };

  // 1. Aggregated KPI Metrics strictly from live `projects` prop
  const stats = useMemo(() => {
    const totalProjects = projects.length;
    const totalBudget = projects.reduce((acc, p) => acc + (Number(p.budget_allocated) || 0), 0);
    const totalExpenditure = projects.reduce((acc, p) => acc + (Number(p.expenditure_to_date) || 0), 0);
    const completedCount = projects.filter(p => ['completed', 'handed_over'].includes(p.status)).length;
    const ongoingCount = projects.filter(p => ['ongoing', 'under_inspection'].includes(p.status)).length;
    const delayedCount = projects.filter(p => ['delayed', 'requires_intervention', 'suspended'].includes(p.status)).length;
    const planningCount = projects.filter(p => ['planning', 'submitted_for_review', 'approved', 'procurement'].includes(p.status)).length;
    const geoVerifiedCount = projects.filter(p => typeof p.latitude === 'number' && typeof p.longitude === 'number').length;

    const avgProgress =
      totalProjects > 0
        ? Math.round(
            projects.reduce((acc, p) => acc + (Number(p.verified_progress_percentage ?? p.progress_percentage) || 0), 0) /
              totalProjects
          )
        : 0;
    const completionRate = totalProjects > 0 ? Math.round((completedCount / totalProjects) * 100) : 0;
    const scheduleIntegrity =
      totalProjects > 0 ? Math.max(0, Math.round(((totalProjects - delayedCount) / totalProjects) * 100)) : 100;
    const absorptionRate = totalBudget > 0 ? Math.round((totalExpenditure / totalBudget) * 100) : 0;

    return {
      totalProjects,
      totalBudget,
      totalExpenditure,
      completedCount,
      ongoingCount,
      delayedCount,
      planningCount,
      geoVerifiedCount,
      avgProgress,
      completionRate,
      scheduleIntegrity,
      absorptionRate,
    };
  }, [projects]);

  // 2. Sub-County Distribution
  const subCountyData = useMemo(() => {
    const counts: Record<string, { count: number; budget: number; progressSum: number; completed: number; delayed: number }> = {
      'Keiyo North': { count: 0, budget: 0, progressSum: 0, completed: 0, delayed: 0 },
      'Keiyo South': { count: 0, budget: 0, progressSum: 0, completed: 0, delayed: 0 },
      'Marakwet East': { count: 0, budget: 0, progressSum: 0, completed: 0, delayed: 0 },
      'Marakwet West': { count: 0, budget: 0, progressSum: 0, completed: 0, delayed: 0 },
    };

    projects.forEach(p => {
      const sc = counts[p.sub_county];
      if (sc) {
        sc.count += 1;
        sc.budget += Number(p.budget_allocated) || 0;
        sc.progressSum += Number(p.progress_percentage) || 0;
        if (['completed', 'handed_over'].includes(p.status)) sc.completed += 1;
        if (['delayed', 'requires_intervention', 'suspended'].includes(p.status)) sc.delayed += 1;
      }
    });

    return SUB_COUNTIES.map(name => {
      const item = counts[name];
      return {
        name,
        shortName: name.replace('Keiyo ', 'K. ').replace('Marakwet ', 'M. '),
        count: item.count,
        budget: item.budget,
        budgetM: Number((item.budget / 1_000_000).toFixed(2)),
        avgProgress: item.count > 0 ? Math.round(item.progressSum / item.count) : 0,
        completed: item.completed,
        delayed: item.delayed,
        color: SUB_COUNTY_COLORS[name] || '#14532D',
      };
    });
  }, [projects]);

  // 3. Docket Portfolio & Status Stack
  const docketData = useMemo(() => {
    const docketMap = new Map<
      string,
      {
        id: string;
        abbr: string;
        name: string;
        count: number;
        budget: number;
        completed: number;
        ongoing: number;
        planning: number;
        delayed: number;
        progressSum: number;
      }
    >();

    dockets.forEach(d => {
      docketMap.set(d.id, {
        id: d.id,
        abbr: d.abbreviation || d.name.slice(0, 6),
        name: d.name,
        count: 0,
        budget: 0,
        completed: 0,
        ongoing: 0,
        planning: 0,
        delayed: 0,
        progressSum: 0,
      });
    });

    projects.forEach(p => {
      const d = docketMap.get(p.docket_id);
      if (!d) return;
      d.count += 1;
      d.budget += Number(p.budget_allocated) || 0;
      d.progressSum += Number(p.progress_percentage) || 0;
      if (['completed', 'handed_over'].includes(p.status)) d.completed += 1;
      else if (['ongoing', 'under_inspection'].includes(p.status)) d.ongoing += 1;
      else if (['delayed', 'requires_intervention', 'suspended'].includes(p.status)) d.delayed += 1;
      else d.planning += 1;
    });

    return Array.from(docketMap.values()).map((d, idx) => ({
      ...d,
      avgProgress: d.count > 0 ? Math.round(d.progressSum / d.count) : 0,
      color: DOCKET_PALETTE[idx % DOCKET_PALETTE.length],
    }));
  }, [projects, dockets]);

  // 4. Pie Dataset
  const pieDataset = useMemo(() => {
    let raw: Array<{ id: string; label: string; value: number; budget: number; color: string }> = [];

    if (pieMode === 'subcounty') {
      raw = subCountyData.map(sc => ({
        id: sc.name,
        label: sc.name,
        value: sc.count,
        budget: sc.budget,
        color: sc.color,
      }));
    } else if (pieMode === 'docket') {
      raw = docketData
        .filter(d => d.count > 0)
        .map(d => ({
          id: d.id,
          label: d.abbr,
          value: d.count,
          budget: d.budget,
          color: d.color,
        }));
    } else {
      raw = [
        { id: 'ongoing', label: 'Ongoing', value: stats.ongoingCount, budget: 0, color: STATUS_COLORS.ongoing },
        { id: 'completed', label: 'Completed', value: stats.completedCount, budget: 0, color: STATUS_COLORS.completed },
        { id: 'planning', label: 'Planning / Proc.', value: stats.planningCount, budget: 0, color: STATUS_COLORS.planning },
        { id: 'delayed', label: 'Delayed / Alert', value: stats.delayedCount, budget: 0, color: STATUS_COLORS.delayed },
      ];
    }

    const nonZero = raw.filter(item => item.value > 0);
    const visible = nonZero.filter(item => !hiddenPieKeys.includes(item.id));
    const visibleTotal = visible.reduce((s, x) => s + x.value, 0);

    return {
      allItems: nonZero,
      items: visible.map(item => ({
        ...item,
        pct: visibleTotal > 0 ? Math.round((item.value / visibleTotal) * 100) : 0,
      })),
      visibleTotal,
    };
  }, [pieMode, subCountyData, docketData, stats, hiddenPieKeys]);

  // 5. 20-Ward Breakdown from live projects
  const wardGrid = useMemo(() => {
    const bySubCounty: Record<string, Array<{ ward: string; count: number; budget: number; delayed: number; avgProgress: number }>> = {};

    SUB_COUNTIES.forEach(sc => {
      const wards = WARDS_BY_SUBCOUNTY[sc] || [];
      bySubCounty[sc] = wards.map(ward => {
        const list = projects.filter(p => p.sub_county === sc && (p.ward || '').toLowerCase() === ward.toLowerCase());
        const budget = list.reduce((s, p) => s + (Number(p.budget_allocated) || 0), 0);
        const delayed = list.filter(p => ['delayed', 'requires_intervention', 'suspended'].includes(p.status)).length;
        const avgProgress =
          list.length > 0
            ? Math.round(list.reduce((s, p) => s + (Number(p.progress_percentage) || 0), 0) / list.length)
            : 0;
        return { ward, count: list.length, budget, delayed, avgProgress };
      });
    });

    return bySubCounty;
  }, [projects]);

  const hasActiveFilters = selectedDocket !== 'all' || selectedSubCounty !== 'all' || selectedStatus !== 'all';

  return (
    <div className="space-y-5 min-w-0">
      {/* 1. Executive Analytics Ribbon */}
      <div className="bg-[#071E10] rounded-2xl p-5 sm:p-6 text-white border border-[#14532D] shadow-sm min-w-0">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-white/10">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#D4A72C]/15 border border-[#D4A72C]/40 flex items-center justify-center shrink-0">
              <BarChart3 className="w-5 h-5 text-[#D4A72C]" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono font-bold uppercase tracking-wider text-[#D4A72C]">
                <span>County 028 Execution Matrix</span>
                <span className="text-white/30">·</span>
                <span className="text-emerald-200">{stats.geoVerifiedCount} GIS Geotagged</span>
              </div>
              <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight mt-0.5">
                Executive Capital Works &amp; Allocation Analytics
              </h2>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={onResetFilters}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-semibold text-[#D4A72C] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Filters</span>
              </button>
            )}
            {onRegisterProject && (
              <button
                type="button"
                onClick={onRegisterProject}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-[#071E10] bg-[#D4A72C] hover:bg-amber-400 rounded-lg transition-colors cursor-pointer"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>Register Project</span>
              </button>
            )}
          </div>
        </div>

        {/* 4 Primary Executive KPI Tiles */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 pt-5">
          <ExecutiveKpiCard
            title="Registered Projects"
            value={stats.totalProjects}
            subtitle="Across 4 Sub-Counties & 20 Wards"
            icon={<Briefcase className="w-4 h-4" />}
            statusLabel={`${stats.completedCount} done · ${stats.ongoingCount} ongoing`}
            statusTone={stats.delayedCount > 0 ? 'warning' : 'success'}
            progressPct={stats.completionRate}
            targetLabel="Completion Rate"
          />
          <ExecutiveKpiCard
            title="Total Portfolio Value"
            value={formatKshCompact(stats.totalBudget)}
            subtitle={`Spent: ${formatKshCompact(stats.totalExpenditure)}`}
            icon={<Coins className="w-4 h-4 text-[#D4A72C]" />}
            statusLabel={`${stats.absorptionRate}% absorbed`}
            statusTone={stats.absorptionRate >= 50 ? 'success' : 'info'}
            progressPct={stats.absorptionRate}
            targetLabel="Budget Absorption"
          />
          <ExecutiveKpiCard
            title="Verified Execution"
            value={`${stats.avgProgress}%`}
            subtitle={`${stats.planningCount} in Planning & Procurement`}
            icon={<TrendingUp className="w-4 h-4 text-emerald-700" />}
            statusLabel={stats.avgProgress >= 60 ? 'Healthy Progress' : 'Active Delivery'}
            statusTone="success"
            progressPct={stats.avgProgress}
            targetLabel="Physical Progress Avg"
          />
          <ExecutiveKpiCard
            title="Delayed / Watchlist"
            value={stats.delayedCount}
            subtitle={`${stats.geoVerifiedCount} GPS-verified project coordinates`}
            icon={<CheckCircle2 className="w-4 h-4" />}
            statusLabel={stats.delayedCount > 0 ? 'Intervention Alert' : 'On Schedule'}
            statusTone={stats.delayedCount > 0 ? 'danger' : 'success'}
            progressPct={stats.scheduleIntegrity}
            targetLabel="Schedule Integrity"
            onClick={() => onSelectStatus(selectedStatus === 'delayed' ? 'all' : 'delayed')}
          />
        </div>
      </div>

      {/* Circular Gauges Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 min-w-0">
        <CircularProgressGauge
          value={stats.avgProgress}
          label="Verified Physical Progress"
          sublabel={`Weighted mean across ${stats.totalProjects} projects`}
          statusLabel={stats.avgProgress >= 60 ? 'On Track' : 'In Progress'}
          tone="emerald"
        />
        <CircularProgressGauge
          value={stats.absorptionRate}
          label="Capital Budget Absorption"
          sublabel={`${formatKshCompact(stats.totalExpenditure)} of ${formatKshCompact(stats.totalBudget)}`}
          statusLabel={stats.absorptionRate >= 50 ? 'Executing Spend' : 'Early Cycle'}
          tone="gold"
        />
        <CircularProgressGauge
          value={stats.scheduleIntegrity}
          label="Schedule Integrity"
          sublabel={`${stats.delayedCount} delayed · ${stats.completedCount} completed`}
          statusLabel={stats.delayedCount > 0 ? 'Delays Flagged' : 'Schedule Healthy'}
          tone={stats.delayedCount > 0 ? 'risk' : 'forest'}
        />
      </div>

      {/* 2. Recharts Sub-County Comparison & Interactive Donut */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 min-w-0">
        <ChartCard
          className="xl:col-span-7"
          title="Projects & Budget Allocation by Sub-County"
          subtitle="Click any bar to isolate projects in that Sub-County. Toggle series below."
          icon={<Compass className="w-4 h-4 text-[#14532D]" />}
          exportFilename="emc-projects-subcounty"
          csvRows={subCountyData.map(s => ({
            subCounty: s.name,
            projects: s.count,
            budgetKES: s.budget,
            avgProgressPct: s.avgProgress,
            completed: s.completed,
            delayed: s.delayed,
          }))}
        >
          <div className="w-full h-[310px] min-w-0">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart
                data={subCountyData}
                margin={{ top: 10, right: 14, left: -8, bottom: 8 }}
                onClick={(st: any) => {
                  const name = st?.activePayload?.[0]?.payload?.name;
                  if (name) onSelectSubCounty(selectedSubCounty === name ? 'all' : name);
                }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8E4" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#52665A', fontWeight: 600 }} axisLine={{ stroke: '#DCE3DE' }} tickLine={false} />
                <YAxis yAxisId="left" allowDecimals={false} tick={{ fontSize: 11, fill: '#52665A' }} axisLine={false} tickLine={false} />
                <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11, fill: '#52665A' }} axisLine={false} tickLine={false} tickFormatter={v => `${v}M`} />
                <Tooltip
                  content={
                    <EmcTooltip
                      formatter={(val, name) =>
                        String(name).includes('Budget') ? `KES ${Number(val).toFixed(2)}M` : `${val} projects`
                      }
                    />
                  }
                />
                <Legend
                  verticalAlign="bottom"
                  wrapperStyle={{ width: '100%', left: 0 }}
                  content={() => (
                    <div className="flex flex-wrap items-center justify-center gap-2 pt-2 border-t border-slate-100">
                      {(
                        [
                          { key: 'count', label: 'Project Count', color: '#14532D' },
                          { key: 'budgetM', label: 'Budget (KES M)', color: '#D4A72C' },
                        ] as const
                      ).map(item => {
                        const active = visibleSubSeries[item.key];
                        return (
                          <button
                            key={item.key}
                            type="button"
                            aria-pressed={active}
                            onClick={() =>
                              setVisibleSubSeries(prev => {
                                const next = { ...prev, [item.key]: !prev[item.key] };
                                return !next.count && !next.budgetM ? prev : next;
                              })
                            }
                            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border text-[11px] font-medium cursor-pointer ${
                              active ? 'bg-white border-[#DCE3DE] text-[#24332B]' : 'bg-slate-50 border-slate-200 text-slate-400 line-through opacity-65'
                            }`}
                          >
                            <span className="w-2.5 h-2.5 rounded-xs" style={{ backgroundColor: item.color }} />
                            <span>{item.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                />
                {visibleSubSeries.count && (
                  <Bar yAxisId="left" dataKey="count" name="Project Count" fill="#14532D" radius={[4, 4, 0, 0]} maxBarSize={30} className="cursor-pointer" />
                )}
                {visibleSubSeries.budgetM && (
                  <Bar yAxisId="right" dataKey="budgetM" name="Budget (KES M)" fill="#D4A72C" radius={[4, 4, 0, 0]} maxBarSize={30} className="cursor-pointer" />
                )}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard
          className="xl:col-span-5"
          title="Portfolio Share Distribution"
          subtitle="Click a slice to filter projects or toggle legend items."
          icon={<PieChartIcon className="w-4 h-4 text-[#D4A72C]" />}
          exportFilename={`emc-projects-share-${pieMode}`}
          csvRows={pieDataset.allItems.map(i => ({ category: i.label, projects: i.value, budgetKES: i.budget }))}
          rightControls={
            <div className="flex items-center gap-1 bg-[#F3F5F4] p-1 rounded-lg border border-[#DCE3DE]">
              {(
                [
                  { id: 'subcounty', label: 'Sub-County' },
                  { id: 'docket', label: 'Docket' },
                  { id: 'status', label: 'Status' },
                ] as const
              ).map(m => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setPieMode(m.id);
                    setHiddenPieKeys([]);
                    setHoveredPieIdx(null);
                  }}
                  className={`px-2 py-0.5 text-[11px] font-semibold rounded-md cursor-pointer ${
                    pieMode === m.id ? 'bg-[#14532D] text-white' : 'text-[#52665A] hover:text-[#14532D]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          }
        >
          {pieDataset.allItems.length === 0 ? (
            <div className="flex-1 flex items-center justify-center py-12 text-xs text-[#52665A]">
              No matching projects in current filter.
            </div>
          ) : (
            <div className="relative w-full h-[310px] min-w-0">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <PieChart>
                  <Pie
                    data={pieDataset.items}
                    dataKey="value"
                    nameKey="label"
                    cx="50%"
                    cy="44%"
                    innerRadius="48%"
                    outerRadius="76%"
                    paddingAngle={pieDataset.items.length > 1 ? 2 : 0}
                    onMouseEnter={(_, idx) => setHoveredPieIdx(idx)}
                    onMouseLeave={() => setHoveredPieIdx(null)}
                    onClick={(entry: any) => {
                      if (!entry?.id) return;
                      if (pieMode === 'subcounty') onSelectSubCounty(selectedSubCounty === entry.id ? 'all' : entry.id);
                      if (pieMode === 'docket') onSelectDocket(selectedDocket === entry.id ? 'all' : entry.id);
                      if (pieMode === 'status') onSelectStatus(selectedStatus === entry.id ? 'all' : entry.id);
                    }}
                    className="cursor-pointer"
                  >
                    {pieDataset.items.map((item, idx) => (
                      <Cell
                        key={item.id}
                        fill={item.color}
                        stroke={hoveredPieIdx === idx ? '#071E10' : '#FFFFFF'}
                        strokeWidth={hoveredPieIdx === idx ? 2.5 : 1.5}
                      />
                    ))}
                  </Pie>
                  <Tooltip content={<EmcTooltip formatter={(v, _n, p) => `${v} projects (${p.pct ?? 0}%)`} />} />
                  <Legend
                    verticalAlign="bottom"
                    wrapperStyle={{ width: '100%', left: 0 }}
                    content={() => (
                      <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-center gap-1.5 max-h-20 overflow-y-auto">
                        {pieDataset.allItems.map(item => {
                          const isHidden = hiddenPieKeys.includes(item.id);
                          return (
                            <button
                              key={item.id}
                              type="button"
                              aria-pressed={!isHidden}
                              onClick={() => togglePieKey(item.id)}
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-medium cursor-pointer ${
                                isHidden ? 'bg-slate-50 border-slate-200 text-slate-400 line-through opacity-65' : 'bg-white border-[#DCE3DE] text-[#24332B]'
                              }`}
                            >
                              <span className="w-2 h-2 rounded-xs shrink-0" style={{ backgroundColor: item.color }} />
                              <span className="truncate max-w-[110px]">{item.label}</span>
                              <span className="font-mono text-[#52665A]">({item.value})</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="absolute inset-x-0 top-[44%] -translate-y-1/2 flex flex-col items-center justify-center pointer-events-none">
                <span className="text-xl font-bold text-[#14532D] tabular-nums">{pieDataset.visibleTotal}</span>
                <span className="text-[10px] font-mono uppercase text-[#52665A]">Projects</span>
              </div>
            </div>
          )}
        </ChartCard>
      </div>

      {/* 3. Stacked Status Distribution across all 10 County Dockets */}
      <ChartCard
        title="Docket Portfolio Breakdown by Lifecycle Status"
        subtitle="Stacked project counts across ministerial dockets. Click any docket bar to filter the register below."
        icon={<Layers className="w-4 h-4 text-[#14532D]" />}
        exportFilename="emc-projects-docket-stack"
        csvRows={docketData.map(d => ({
          docket: d.name,
          abbr: d.abbr,
          completed: d.completed,
          ongoing: d.ongoing,
          planning: d.planning,
          delayed: d.delayed,
          total: d.count,
          budgetKES: d.budget,
        }))}
      >
        <div className="w-full h-[300px] min-w-0">
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <BarChart
              data={docketData}
              margin={{ top: 10, right: 14, left: -12, bottom: 8 }}
              onClick={(st: any) => {
                const id = st?.activePayload?.[0]?.payload?.id;
                if (id) onSelectDocket(selectedDocket === id ? 'all' : id);
              }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8E4" vertical={false} />
              <XAxis dataKey="abbr" tick={{ fontSize: 11, fill: '#52665A', fontWeight: 600 }} axisLine={{ stroke: '#DCE3DE' }} tickLine={false} interval={0} angle={-18} textAnchor="end" height={44} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#52665A' }} axisLine={false} tickLine={false} />
              <Tooltip content={<EmcTooltip formatter={(v) => `${v} projects`} />} />
              <Legend
                verticalAlign="bottom"
                wrapperStyle={{ width: '100%', left: 0 }}
                content={() => (
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-2 border-t border-slate-100">
                    {(
                      [
                        { key: 'completed', label: 'Completed', color: '#059669' },
                        { key: 'ongoing', label: 'Ongoing', color: '#14532D' },
                        { key: 'planning', label: 'Planning / Procurement', color: '#D4A72C' },
                        { key: 'delayed', label: 'Delayed / Alert', color: '#DC2626' },
                      ] as const
                    ).map(item => {
                      const active = visibleStackStatuses[item.key];
                      return (
                        <button
                          key={item.key}
                          type="button"
                          aria-pressed={active}
                          onClick={() =>
                            setVisibleStackStatuses(prev => {
                              const next = { ...prev, [item.key]: !prev[item.key] };
                              return !next.completed && !next.ongoing && !next.planning && !next.delayed ? prev : next;
                            })
                          }
                          className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border text-[11px] font-medium cursor-pointer ${
                            active ? 'bg-white border-[#DCE3DE] text-[#24332B]' : 'bg-slate-50 border-slate-200 text-slate-400 line-through opacity-65'
                          }`}
                        >
                          <span className="w-2.5 h-2.5 rounded-xs" style={{ backgroundColor: item.color }} />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              />
              {visibleStackStatuses.completed && <Bar dataKey="completed" name="Completed" stackId="a" fill="#059669" maxBarSize={32} className="cursor-pointer" />}
              {visibleStackStatuses.ongoing && <Bar dataKey="ongoing" name="Ongoing" stackId="a" fill="#14532D" maxBarSize={32} className="cursor-pointer" />}
              {visibleStackStatuses.planning && <Bar dataKey="planning" name="Planning / Procurement" stackId="a" fill="#D4A72C" maxBarSize={32} className="cursor-pointer" />}
              {visibleStackStatuses.delayed && <Bar dataKey="delayed" name="Delayed / Alert" stackId="a" fill="#DC2626" radius={[4, 4, 0, 0]} maxBarSize={32} className="cursor-pointer" />}
            </BarChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>

      {/* 4. 20-Ward Territorial Project Intensity Matrix */}
      <ChartCard
        title="20-Ward Project & Capital Heatmap"
        subtitle="Project concentration and average progress across all 20 official wards of Elgeyo-Marakwet."
        icon={<Grid3X3 className="w-4 h-4 text-[#D4A72C]" />}
        exportFilename="emc-ward-project-matrix"
        csvRows={SUB_COUNTIES.flatMap(sc =>
          (wardGrid[sc] || []).map(w => ({
            subCounty: sc,
            ward: w.ward,
            projects: w.count,
            budgetKES: w.budget,
            avgProgressPct: w.avgProgress,
            delayed: w.delayed,
          }))
        )}
      >
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 min-w-0">
          {SUB_COUNTIES.map(sc => {
            const wards = wardGrid[sc] || [];
            const isSelected = selectedSubCounty === sc;
            return (
              <div
                key={sc}
                className={`rounded-xl border p-3.5 min-w-0 ${
                  isSelected ? 'border-[#14532D] bg-emerald-50/40' : 'border-[#DCE3DE] bg-[#F3F5F4]/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-[#DCE3DE]">
                  <button
                    type="button"
                    onClick={() => onSelectSubCounty(isSelected ? 'all' : sc)}
                    className="text-xs font-bold text-[#14532D] hover:underline cursor-pointer"
                  >
                    {sc}
                  </button>
                  <span className="text-[10px] font-mono text-[#52665A]">{wards.length} Wards</span>
                </div>
                <div className="space-y-1.5">
                  {wards.map(w => (
                    <div
                      key={w.ward}
                      className={`flex items-center justify-between gap-2 px-2 py-1 rounded text-[11px] border ${
                        w.delayed > 0
                          ? 'bg-amber-50 border-amber-200 text-amber-900'
                          : w.count > 0
                          ? 'bg-emerald-50 border-emerald-200 text-[#14532D]'
                          : 'bg-white border-slate-200 text-[#52665A]'
                      }`}
                    >
                      <span className="font-medium truncate">{w.ward}</span>
                      <span className="font-mono font-semibold tabular-nums shrink-0">
                        {w.count} · {w.avgProgress}%
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </ChartCard>
    </div>
  );
};
