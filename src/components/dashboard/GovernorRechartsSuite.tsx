import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Legend,
} from 'recharts';
import type { ExecutiveCommandIntelligence, TrendGranularity } from '../../types';
import { PieChart as PieChartIcon, BarChart3 } from 'lucide-react';
import { DepartmentalBudgetLineChart } from './DepartmentalBudgetLineChart';
import {
  ChartCard,
  CircularProgressGauge,
  DOCKET_PALETTE,
  EmcTooltip,
  MultiGranularityTrendChart,
  PerformanceHeatmap,
  STATUS_COLORS,
  StatusStackedBarChart,
  formatKshCompact,
} from '../charts';

interface GovernorRechartsSuiteProps {
  data: ExecutiveCommandIntelligence;
  onSelectDocket?: (docketId: string) => void;
  onSelectStatus?: (status: string) => void;
  onSelectCell?: (filters: { docketId?: string; subCounty?: string; ward?: string }) => void;
  dateRangeLabel?: string;
  granularity?: TrendGranularity;
  onGranularityChange?: (granularity: TrendGranularity) => void;
}

type PieMode = 'allocation' | 'utilization' | 'status';
type BarMode = 'budget' | 'completion';

export const GovernorRechartsSuite: React.FC<GovernorRechartsSuiteProps> = ({
  data,
  onSelectDocket,
  onSelectStatus,
  onSelectCell,
  dateRangeLabel,
  granularity: externalGranularity,
  onGranularityChange,
}) => {
  const [pieMode, setPieMode] = useState<PieMode>('allocation');
  const [barMode, setBarMode] = useState<BarMode>('budget');
  const [localGranularity, setLocalGranularity] = useState<TrendGranularity>('monthly');
  const [activePieIndex, setActivePieIndex] = useState<number | null>(null);
  const [hiddenPieKeys, setHiddenPieKeys] = useState<string[]>([]);
  const [hiddenBarDockets, setHiddenBarDockets] = useState<string[]>([]);
  const [visibleBarSeries, setVisibleBarSeries] = useState({
    budget: true,
    expenditure: true,
    completion: true,
    progress: true,
    absorption: true,
  });

  const activeGranularity = externalGranularity || localGranularity;
  const handleGranularityChange = (g: TrendGranularity) => {
    setLocalGranularity(g);
    onGranularityChange?.(g);
  };

  const togglePieKey = (key: string) => {
    setHiddenPieKeys(prev =>
      prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]
    );
    setActivePieIndex(null);
  };

  const toggleBarDocket = (docketId: string) => {
    setHiddenBarDockets(prev =>
      prev.includes(docketId) ? prev.filter(id => id !== docketId) : [...prev, docketId]
    );
  };

  const toggleBarSeries = (key: keyof typeof visibleBarSeries) => {
    setVisibleBarSeries(prev => {
      const next = { ...prev, [key]: !prev[key] };
      if (barMode === 'budget' && !next.budget && !next.expenditure) return prev;
      if (barMode === 'completion' && !next.completion && !next.progress && !next.absorption) return prev;
      return next;
    });
  };

  // 1. Transform Docket Comparison Rows
  const docketRows = useMemo(() => {
    return (data.docketComparisons || []).map((d, idx) => {
      const completionRate =
        d.projectCount > 0 ? Math.round((d.completedProjects / d.projectCount) * 100) : 0;
      return {
        docketId: d.docketId,
        abbr: d.abbreviation,
        fullName: d.docketName,
        budgetAllocated: d.budgetAllocated || 0,
        expenditureRecorded: d.expenditureRecorded || 0,
        budgetMillions: Number(((d.budgetAllocated || 0) / 1_000_000).toFixed(2)),
        expenditureMillions: Number(((d.expenditureRecorded || 0) / 1_000_000).toFixed(2)),
        absorptionRate: d.absorptionRate || 0,
        projectCount: d.projectCount || 0,
        completedProjects: d.completedProjects || 0,
        delayedProjects: d.delayedProjects || 0,
        completionRate,
        avgProgress: d.avgProjectProgress || 0,
        kpiAchievementPct: d.kpiAchievementPct || 0,
        color: DOCKET_PALETTE[idx % DOCKET_PALETTE.length],
      };
    });
  }, [data.docketComparisons]);

  const visibleBarRows = useMemo(() => {
    return docketRows.filter(d => !hiddenBarDockets.includes(d.docketId));
  }, [docketRows, hiddenBarDockets]);

  // 2. Pie Chart Dataset
  const pieDataset = useMemo(() => {
    if (pieMode === 'status') {
      const rows = (data.statusBreakdown || []).filter(s => s.count > 0);
      const visibleRows = rows.filter(s => !hiddenPieKeys.includes(s.status));
      const allTotal = rows.reduce((sum, s) => sum + s.count, 0);
      const visibleTotal = visibleRows.reduce((sum, s) => sum + s.count, 0);
      return {
        allItems: rows.map(s => ({
          id: s.status,
          name: s.status.replace(/_/g, ' '),
          fullName: `Status: ${s.status.replace(/_/g, ' ')}`,
          value: s.count,
          pct: allTotal > 0 ? Math.round((s.count / allTotal) * 100) : 0,
          color: STATUS_COLORS[s.status] || '#64748B',
          kind: 'status' as const,
        })),
        items: visibleRows.map(s => ({
          id: s.status,
          name: s.status.replace(/_/g, ' '),
          fullName: `Status: ${s.status.replace(/_/g, ' ')}`,
          value: s.count,
          pct: visibleTotal > 0 ? Math.round((s.count / visibleTotal) * 100) : 0,
          color: STATUS_COLORS[s.status] || '#64748B',
          kind: 'status' as const,
        })),
        centerTitle: String(visibleTotal),
        centerSubtitle: 'Visible Projects',
        isCurrency: false,
      };
    }

    if (pieMode === 'utilization') {
      const spentRows = docketRows.filter(d => d.expenditureRecorded > 0);
      const totalExpAll = spentRows.reduce((s, d) => s + d.expenditureRecorded, 0);
      if (totalExpAll > 0) {
        const visibleSpent = spentRows.filter(d => !hiddenPieKeys.includes(d.docketId));
        const visibleExp = visibleSpent.reduce((s, d) => s + d.expenditureRecorded, 0);
        const visibleBudget = visibleSpent.reduce((s, d) => s + d.budgetAllocated, 0);
        return {
          allItems: spentRows.map(d => ({
            id: d.docketId,
            name: d.abbr,
            fullName: d.fullName,
            value: d.expenditureRecorded,
            pct: Math.round((d.expenditureRecorded / totalExpAll) * 100),
            projectCount: d.projectCount,
            completedProjects: d.completedProjects,
            color: d.color,
            kind: 'docket' as const,
          })),
          items: visibleSpent.map(d => ({
            id: d.docketId,
            name: d.abbr,
            fullName: d.fullName,
            value: d.expenditureRecorded,
            pct: visibleExp > 0 ? Math.round((d.expenditureRecorded / visibleExp) * 100) : 0,
            projectCount: d.projectCount,
            completedProjects: d.completedProjects,
            color: d.color,
            kind: 'docket' as const,
          })),
          centerTitle: visibleBudget > 0 ? `${Math.round((visibleExp / visibleBudget) * 100)}%` : '0%',
          centerSubtitle: 'Absorbed',
          isCurrency: true,
        };
      }

      const totalBudget = data.overview.approvedBudget || 0;
      const postedExp = data.overview.postedExpenditure || 0;
      const remaining = Math.max(0, totalBudget - postedExp);
      if (totalBudget > 0) {
        const summaryAll = [
          {
            id: 'utilized',
            name: 'Utilized',
            fullName: 'Posted Expenditure',
            value: postedExp,
            pct: Math.round((postedExp / totalBudget) * 100),
            color: '#14532D',
            kind: 'summary' as const,
          },
          {
            id: 'remaining',
            name: 'Available Balance',
            fullName: 'Unutilized Approved Budget',
            value: remaining,
            pct: Math.round((remaining / totalBudget) * 100),
            color: '#D4A72C',
            kind: 'summary' as const,
          },
        ].filter(item => item.value > 0);
        const summaryVisible = summaryAll.filter(item => !hiddenPieKeys.includes(item.id));
        const visTotal = summaryVisible.reduce((s, x) => s + x.value, 0);
        return {
          allItems: summaryAll,
          items: summaryVisible.map(item => ({
            ...item,
            pct: visTotal > 0 ? Math.round((item.value / visTotal) * 100) : 0,
          })),
          centerTitle: `${data.overview.absorptionRate}%`,
          centerSubtitle: 'Utilized',
          isCurrency: true,
        };
      }
    }

    const funded = docketRows.filter(d => d.budgetAllocated > 0);
    const totalAllocAll = funded.reduce((s, d) => s + d.budgetAllocated, 0);
    const visibleFunded = funded.filter(d => !hiddenPieKeys.includes(d.docketId));
    const visibleAlloc = visibleFunded.reduce((s, d) => s + d.budgetAllocated, 0);
    return {
      allItems: funded.map(d => ({
        id: d.docketId,
        name: d.abbr,
        fullName: d.fullName,
        value: d.budgetAllocated,
        pct: totalAllocAll > 0 ? Math.round((d.budgetAllocated / totalAllocAll) * 100) : 0,
        projectCount: d.projectCount,
        completedProjects: d.completedProjects,
        color: d.color,
        kind: 'docket' as const,
      })),
      items: visibleFunded.map(d => ({
        id: d.docketId,
        name: d.abbr,
        fullName: d.fullName,
        value: d.budgetAllocated,
        pct: visibleAlloc > 0 ? Math.round((d.budgetAllocated / visibleAlloc) * 100) : 0,
        projectCount: d.projectCount,
        completedProjects: d.completedProjects,
        color: d.color,
        kind: 'docket' as const,
      })),
      centerTitle: formatKshCompact(visibleAlloc),
      centerSubtitle: 'Visible Budget',
      isCurrency: true,
    };
  }, [pieMode, docketRows, data.statusBreakdown, data.overview, hiddenPieKeys]);

  // 3. Circular Gauge Metrics (strictly from real DB state)
  const ov = data.overview;
  const scheduleIntegrityPct =
    ov.totalProjects > 0
      ? Math.max(0, Math.round(((ov.totalProjects - ov.delayedProjects) / ov.totalProjects) * 100))
      : 100;
  const slaCompliancePct = data.operationalIntelligence?.countyServiceDeliveryTotals?.slaCompliancePct ?? 100;
  const operationalFacPct =
    (data.operationalIntelligence?.totalFacilities || 0) > 0
      ? Math.round(
          ((data.operationalIntelligence?.operationalFacilities || 0) /
            (data.operationalIntelligence?.totalFacilities || 1)) *
            100
        )
      : 0;

  return (
    <section aria-label="Interactive Executive Recharts Visualizations" className="space-y-6 min-w-0">
      {/* Circular Progress Gauges Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 min-w-0">
        <CircularProgressGauge
          value={ov.absorptionRate}
          label="Fiscal Budget Absorption"
          sublabel={`${formatKshCompact(ov.postedExpenditure)} of ${formatKshCompact(ov.approvedBudget)}`}
          statusLabel={ov.absorptionRate >= 65 ? 'On Target' : ov.approvedBudget > 0 ? 'Tracking Spend' : 'No Allocations'}
          tone={ov.absorptionRate >= 50 ? 'gold' : 'forest'}
        />
        <CircularProgressGauge
          value={ov.avgPhysicalProgress}
          label="Verified Physical Progress"
          sublabel={`${ov.completedProjects} completed · ${ov.ongoingProjects} ongoing`}
          statusLabel={ov.avgPhysicalProgress >= 60 ? 'Healthy Execution' : 'In Delivery'}
          tone="emerald"
        />
        <CircularProgressGauge
          value={scheduleIntegrityPct}
          label="Schedule Integrity"
          sublabel={`${ov.delayedProjects} delayed of ${ov.totalProjects} projects`}
          statusLabel={ov.delayedProjects === 0 ? 'On Schedule' : 'Delays Flagged'}
          tone={ov.delayedProjects > 0 ? 'risk' : 'forest'}
        />
        <CircularProgressGauge
          value={data.operationalIntelligence ? operationalFacPct : slaCompliancePct}
          label={data.operationalIntelligence ? 'County Facility Readiness' : 'Citizen SLA Compliance'}
          sublabel={
            data.operationalIntelligence
              ? `${data.operationalIntelligence.operationalFacilities}/${data.operationalIntelligence.totalFacilities} facilities operational · ${slaCompliancePct}% SLA`
              : `${ov.citizenOpenRequests} active citizen cases`
          }
          statusLabel={slaCompliancePct >= 85 ? 'SLA Compliant' : 'Needs Review'}
          tone={slaCompliancePct >= 85 ? 'emerald' : 'gold'}
        />
      </div>

      {/* Top Row: Pie Chart + Grouped Bar Chart */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 min-w-0">
        {/* CHART 1: Interactive Pie / Donut Chart */}
        <ChartCard
          className="xl:col-span-5"
          title="Budget Share & Portfolio Mix"
          subtitle="Interactive allocation, utilization, and lifecycle status breakdown."
          icon={<PieChartIcon className="w-4 h-4 text-[#D4A72C]" />}
          periodTag={dateRangeLabel}
          exportFilename={`emc-portfolio-mix-${pieMode}`}
          csvRows={pieDataset.allItems.map(i => ({ name: i.fullName, value: i.value, sharePct: i.pct }))}
          rightControls={
            <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F3F5F4] rounded-lg border border-[#DCE3DE]">
              {(
                [
                  { id: 'allocation', label: 'Allocation' },
                  { id: 'utilization', label: 'Utilization' },
                  { id: 'status', label: 'Status' },
                ] as const
              ).map(tab => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setPieMode(tab.id);
                    setActivePieIndex(null);
                    setHiddenPieKeys([]);
                  }}
                  className={`px-2 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    pieMode === tab.id
                      ? 'bg-[#14532D] text-white shadow-2xs'
                      : 'text-[#52665A] hover:text-[#14532D]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          }
        >
          {pieDataset.allItems.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-12 text-center text-xs text-[#52665A]">
              <p className="font-semibold text-[#24332B]">No records available for this view</p>
              <p className="mt-1 max-w-xs">
                Adjust the docket or financial-year filters above to inspect budget and project breakdown.
              </p>
            </div>
          ) : (
            <div className="flex flex-col items-center min-w-0 flex-1">
              <div className="relative w-full h-[300px] sm:h-[320px] min-w-0">
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <PieChart>
                    <Pie
                      data={pieDataset.items}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="46%"
                      innerRadius="48%"
                      outerRadius="76%"
                      paddingAngle={pieDataset.items.length > 1 ? 2 : 0}
                      onMouseEnter={(_, index) => setActivePieIndex(index)}
                      onMouseLeave={() => setActivePieIndex(null)}
                      onClick={(entry: any) => {
                        if (entry?.kind === 'docket' && entry?.id) {
                          onSelectDocket?.(entry.id);
                        } else if (entry?.kind === 'status' && entry?.id) {
                          onSelectStatus?.(entry.id);
                        }
                      }}
                      className="cursor-pointer focus:outline-hidden"
                    >
                      {pieDataset.items.map((item, idx) => (
                        <Cell
                          key={item.id}
                          fill={item.color}
                          stroke={activePieIndex === idx ? '#071E10' : '#FFFFFF'}
                          strokeWidth={activePieIndex === idx ? 2.5 : 1.5}
                          fillOpacity={activePieIndex === null || activePieIndex === idx ? 1 : 0.72}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      content={
                        <EmcTooltip
                          formatter={(val, _name, item) =>
                            pieDataset.isCurrency
                              ? `${formatKshCompact(val)} (${item.pct ?? 0}%)`
                              : `${val} projects (${item.pct ?? 0}%)`
                          }
                        />
                      }
                    />
                    <Legend
                      verticalAlign="bottom"
                      wrapperStyle={{ width: '100%', left: 0 }}
                      content={() => (
                        <div className="w-full pt-2 border-t border-slate-100 space-y-1.5">
                          <div className="flex items-center justify-between gap-2 text-[10px] text-[#52665A]">
                            <span>Click legend items to toggle visibility</span>
                            {hiddenPieKeys.length > 0 && (
                              <button
                                type="button"
                                onClick={() => setHiddenPieKeys([])}
                                className="font-semibold text-[#14532D] hover:underline cursor-pointer"
                              >
                                Show all
                              </button>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 max-h-24 overflow-y-auto">
                            {pieDataset.allItems.map(item => {
                              const isHidden = hiddenPieKeys.includes(item.id);
                              const activeIdx = pieDataset.items.findIndex(v => v.id === item.id);
                              return (
                                <button
                                  key={item.id}
                                  type="button"
                                  aria-pressed={!isHidden}
                                  title={`${item.fullName} — click to ${isHidden ? 'show' : 'hide'}`}
                                  onMouseEnter={() => {
                                    if (!isHidden && activeIdx >= 0) setActivePieIndex(activeIdx);
                                  }}
                                  onMouseLeave={() => setActivePieIndex(null)}
                                  onClick={() => togglePieKey(item.id)}
                                  className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md border text-[11px] transition-colors cursor-pointer max-w-full ${
                                    isHidden
                                      ? 'bg-slate-50 border-slate-200 text-slate-400 line-through opacity-65'
                                      : activeIdx >= 0 && activePieIndex === activeIdx
                                      ? 'bg-emerald-50 border-[#14532D] text-[#14532D] font-semibold'
                                      : 'bg-white border-[#DCE3DE] text-[#24332B] hover:border-[#14532D]'
                                  }`}
                                >
                                  <span
                                    className="w-2.5 h-2.5 rounded-xs shrink-0"
                                    style={{ backgroundColor: item.color, opacity: isHidden ? 0.35 : 1 }}
                                  />
                                  <span className="capitalize font-medium truncate">{item.name}</span>
                                  <span className="font-mono text-[10px] text-[#52665A] tabular-nums shrink-0">
                                    {pieDataset.isCurrency ? formatKshCompact(item.value) : item.value}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    />
                  </PieChart>
                </ResponsiveContainer>

                {pieDataset.items.length === 0 ? (
                  <div className="absolute inset-x-4 top-16 flex flex-col items-center justify-center text-center pointer-events-none">
                    <span className="text-xs font-semibold text-[#52665A]">All slices hidden</span>
                    <span className="text-[11px] text-slate-400">Select an item in the legend below</span>
                  </div>
                ) : (
                  <div className="absolute inset-x-0 top-[46%] -translate-y-1/2 flex flex-col items-center justify-center pointer-events-none px-4 text-center">
                    <span className="text-sm sm:text-base font-bold text-[#14532D] tabular-nums leading-tight">
                      {pieDataset.centerTitle}
                    </span>
                    <span className="text-[10px] font-mono uppercase tracking-wider text-[#52665A] mt-0.5">
                      {pieDataset.centerSubtitle}
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}
        </ChartCard>

        {/* CHART 2: Interactive Departmental Bar Chart */}
        <ChartCard
          className="xl:col-span-7"
          title="Departmental Budget & Completion Comparison"
          subtitle="Compare approved budgets, utilization, completion rates, and progress across dockets. Click a bar to inspect."
          icon={<BarChart3 className="w-4 h-4 text-[#D4A72C]" />}
          periodTag={dateRangeLabel}
          exportFilename={`emc-docket-comparison-${barMode}`}
          csvRows={visibleBarRows}
          rightControls={
            <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F3F5F4] rounded-lg border border-[#DCE3DE]">
              <button
                type="button"
                onClick={() => setBarMode('budget')}
                className={`px-2 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  barMode === 'budget'
                    ? 'bg-[#14532D] text-white shadow-2xs'
                    : 'text-[#52665A] hover:text-[#14532D]'
                }`}
              >
                Budget vs. Spend
              </button>
              <button
                type="button"
                onClick={() => setBarMode('completion')}
                className={`px-2 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  barMode === 'completion'
                    ? 'bg-[#14532D] text-white shadow-2xs'
                    : 'text-[#52665A] hover:text-[#14532D]'
                }`}
              >
                Completion &amp; Progress (%)
              </button>
            </div>
          }
        >
          <div className="w-full h-[340px] sm:h-[360px] min-w-0">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart
                data={visibleBarRows}
                margin={{ top: 10, right: 8, left: 0, bottom: 8 }}
                onClick={(state: any) => {
                  const docketId = state?.activePayload?.[0]?.payload?.docketId;
                  if (docketId) onSelectDocket?.(docketId);
                }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8E4" vertical={false} />
                <XAxis
                  dataKey="abbr"
                  tick={{ fontSize: 10, fill: '#52665A', fontWeight: 600 }}
                  axisLine={{ stroke: '#DCE3DE' }}
                  tickLine={false}
                  interval={0}
                  angle={-22}
                  textAnchor="end"
                  height={42}
                />
                <YAxis
                  width={42}
                  tick={{ fontSize: 10, fill: '#52665A' }}
                  axisLine={false}
                  tickLine={false}
                  domain={barMode === 'completion' ? [0, 100] : [0, 'auto']}
                  tickFormatter={val => (barMode === 'completion' ? `${val}%` : `${val}M`)}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(20, 83, 45, 0.06)' }}
                  content={
                    <EmcTooltip
                      formatter={(val) =>
                        barMode === 'completion'
                          ? `${val}%`
                          : `KES ${Number(val).toFixed(2)}M`
                      }
                    />
                  }
                />
                <Legend
                  verticalAlign="bottom"
                  wrapperStyle={{ width: '100%', left: 0 }}
                  content={() => (
                    <div className="w-full pt-2.5 border-t border-slate-100 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {(barMode === 'budget'
                            ? ([
                                { key: 'budget', label: 'Approved Budget (KES M)', color: '#14532D' },
                                { key: 'expenditure', label: 'Recorded Expenditure (KES M)', color: '#D4A72C' },
                              ] as const)
                            : ([
                                { key: 'completion', label: 'Completion Rate (%)', color: '#059669' },
                                { key: 'progress', label: 'Physical Progress (%)', color: '#14532D' },
                                { key: 'absorption', label: 'Budget Absorption (%)', color: '#D4A72C' },
                              ] as const)
                          ).map(series => {
                            const active = visibleBarSeries[series.key];
                            return (
                              <button
                                key={series.key}
                                type="button"
                                aria-pressed={active}
                                onClick={() => toggleBarSeries(series.key)}
                                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border text-[11px] font-medium transition-colors cursor-pointer ${
                                  active
                                    ? 'bg-white border-[#DCE3DE] text-[#24332B]'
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
                        {hiddenBarDockets.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setHiddenBarDockets([])}
                            className="text-[11px] font-semibold text-[#14532D] hover:underline cursor-pointer shrink-0"
                          >
                            Show all dockets ({docketRows.length})
                          </button>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1 max-h-20 overflow-y-auto">
                        {docketRows.map(d => {
                          const isHidden = hiddenBarDockets.includes(d.docketId);
                          return (
                            <button
                              key={d.docketId}
                              type="button"
                              aria-pressed={!isHidden}
                              title={`${d.fullName} — click to ${isHidden ? 'show' : 'hide'}`}
                              onClick={() => toggleBarDocket(d.docketId)}
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-mono font-semibold transition-colors cursor-pointer ${
                                isHidden
                                  ? 'bg-slate-50 border-slate-200 text-slate-400 line-through opacity-60'
                                  : 'bg-[#F3F5F4]/60 border-[#DCE3DE] text-[#24332B] hover:border-[#14532D]'
                              }`}
                            >
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: d.color, opacity: isHidden ? 0.35 : 1 }}
                              />
                              <span>{d.abbr}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                />
                {barMode === 'budget' ? (
                  <>
                    {visibleBarSeries.budget && (
                      <Bar
                        dataKey="budgetMillions"
                        name="Approved Budget"
                        fill="#14532D"
                        radius={[4, 4, 0, 0]}
                        maxBarSize={26}
                        className="cursor-pointer"
                      />
                    )}
                    {visibleBarSeries.expenditure && (
                      <Bar
                        dataKey="expenditureMillions"
                        name="Recorded Expenditure"
                        fill="#D4A72C"
                        radius={[4, 4, 0, 0]}
                        maxBarSize={26}
                        className="cursor-pointer"
                      />
                    )}
                  </>
                ) : (
                  <>
                    {visibleBarSeries.completion && (
                      <Bar
                        dataKey="completionRate"
                        name="Completion Rate"
                        fill="#059669"
                        radius={[4, 4, 0, 0]}
                        maxBarSize={20}
                        className="cursor-pointer"
                      />
                    )}
                    {visibleBarSeries.progress && (
                      <Bar
                        dataKey="avgProgress"
                        name="Physical Progress"
                        fill="#14532D"
                        radius={[4, 4, 0, 0]}
                        maxBarSize={20}
                        className="cursor-pointer"
                      />
                    )}
                    {visibleBarSeries.absorption && (
                      <Bar
                        dataKey="absorptionRate"
                        name="Budget Absorption"
                        fill="#D4A72C"
                        radius={[4, 4, 0, 0]}
                        maxBarSize={20}
                        className="cursor-pointer"
                      />
                    )}
                  </>
                )}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>
      </div>

      {/* Stacked Status Breakdown + Multi-Granularity Trajectory */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 min-w-0">
        <div className="xl:col-span-5 min-w-0">
          <StatusStackedBarChart
            rows={data.docketStatusStack || []}
            periodTag={dateRangeLabel}
            onSelectDocket={onSelectDocket}
            onSelectStatus={onSelectStatus}
          />
        </div>
        <div className="xl:col-span-7 min-w-0">
          <MultiGranularityTrendChart
            trends={data.multiGranularityTrends}
            granularity={activeGranularity}
            onGranularityChange={handleGranularityChange}
            periodTag={dateRangeLabel}
          />
        </div>
      </div>

      {/* 6-Month Departmental Budget Utilization & Seasonal Spending Patterns Line Chart */}
      <DepartmentalBudgetLineChart
        data={data.departmentalBudgetUtilization6M}
        onSelectDocket={onSelectDocket}
        dateRangeLabel={dateRangeLabel}
      />

      {/* Territorial & Departmental Performance Heatmap */}
      <PerformanceHeatmap
        heatmaps={data.performanceHeatmaps}
        periodTag={dateRangeLabel}
        onSelectCell={onSelectCell}
      />
    </section>
  );
};
