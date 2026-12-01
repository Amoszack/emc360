import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  LabelList,
} from 'recharts';
import { TrendingUp } from 'lucide-react';
import type { MultiGranularityTrendsPayload, TrendGranularity } from '../../types';
import { ChartCard } from './ChartCard';
import { EmcTooltip } from './EmcTooltip';
import { formatKshCompact } from './chartUtils';

interface MultiGranularityTrendChartProps {
  trends?: MultiGranularityTrendsPayload;
  granularity: TrendGranularity;
  onGranularityChange: (granularity: TrendGranularity) => void;
  periodTag?: string;
}

const SERIES_CONFIG = [
  { key: 'expenditureM', label: 'Expenditure (KES M)', color: '#D4A72C', unit: 'KES M' },
  { key: 'avgProgress', label: 'Avg Physical Progress (%)', color: '#14532D', unit: '%' },
  { key: 'absorptionRate', label: 'Budget Absorption (%)', color: '#059669', unit: '%' },
] as const;

export const MultiGranularityTrendChart: React.FC<MultiGranularityTrendChartProps> = ({
  trends,
  granularity,
  onGranularityChange,
  periodTag,
}) => {
  const [chartType, setChartType] = useState<'area' | 'line'>('area');
  const [showDataLabels, setShowDataLabels] = useState(false);
  const [visibleSeries, setVisibleSeries] = useState<Record<string, boolean>>({
    expenditureM: true,
    avgProgress: true,
    absorptionRate: true,
  });

  const activeData = useMemo(() => {
    const raw =
      granularity === 'daily'
        ? trends?.daily || []
        : granularity === 'quarterly'
        ? trends?.quarterly || []
        : granularity === 'annual'
        ? trends?.annual || []
        : trends?.monthly || [];

    return raw.map(pt => ({
      ...pt,
      fullName: pt.label,
      expenditureM: Number(((pt.expenditureRecorded || 0) / 1_000_000).toFixed(2)),
    }));
  }, [trends, granularity]);

  const toggleSeries = (key: string) => {
    setVisibleSeries(prev => {
      const next = { ...prev, [key]: !prev[key] };
      if (!next.expenditureM && !next.avgProgress && !next.absorptionRate) return prev;
      return next;
    });
  };

  const prev = trends?.previousPeriodComparison;

  return (
    <ChartCard
      title="Multi-Period Delivery & Expenditure Trajectory"
      subtitle="Switch between Daily, Monthly, Quarterly, and Annual aggregations with interactive Area/Line modes and prior-period comparison."
      icon={<TrendingUp className="w-4 h-4 text-[#D4A72C]" />}
      periodTag={periodTag}
      exportFilename={`county-trends-${granularity}`}
      csvRows={activeData}
      rightControls={
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Granularity Selector */}
          <div className="flex items-center gap-0.5 p-0.5 bg-[#F3F5F4] rounded-lg border border-[#DCE3DE]">
            {(
              [
                { id: 'daily', label: 'Daily' },
                { id: 'monthly', label: 'Monthly' },
                { id: 'quarterly', label: 'Quarterly' },
                { id: 'annual', label: 'Annual' },
              ] as const
            ).map(g => (
              <button
                key={g.id}
                type="button"
                onClick={() => onGranularityChange(g.id)}
                className={`px-2 py-1 text-[10px] font-semibold rounded-md transition-colors cursor-pointer ${
                  granularity === g.id
                    ? 'bg-[#14532D] text-white'
                    : 'text-[#52665A] hover:text-[#14532D]'
                }`}
              >
                {g.label}
              </button>
            ))}
          </div>

          {/* Area vs Line toggle */}
          <div className="flex items-center gap-0.5 p-0.5 bg-[#F3F5F4] rounded-lg border border-[#DCE3DE]">
            {(['area', 'line'] as const).map(mode => (
              <button
                key={mode}
                type="button"
                onClick={() => setChartType(mode)}
                className={`px-2 py-1 text-[10px] font-semibold capitalize rounded-md transition-colors cursor-pointer ${
                  chartType === mode
                    ? 'bg-white text-[#14532D] shadow-2xs'
                    : 'text-[#52665A] hover:text-[#14532D]'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowDataLabels(v => !v)}
            className={`px-2 py-1 text-[10px] font-semibold rounded-md border transition-colors cursor-pointer ${
              showDataLabels
                ? 'bg-[#14532D] text-white border-[#14532D]'
                : 'bg-white text-[#52665A] border-[#DCE3DE] hover:border-[#14532D]'
            }`}
          >
            Labels
          </button>
        </div>
      }
      footer={
        <>
          <div className="flex flex-wrap items-center gap-1.5">
            {SERIES_CONFIG.map(s => {
              const active = visibleSeries[s.key];
              return (
                <button
                  key={s.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleSeries(s.key)}
                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border text-[11px] font-medium cursor-pointer transition-colors ${
                    active
                      ? 'bg-white border-[#DCE3DE] text-[#24332B]'
                      : 'bg-slate-50 border-slate-200 text-slate-400 line-through opacity-65'
                  }`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: s.color, opacity: active ? 1 : 0.35 }}
                  />
                  <span>{s.label}</span>
                </button>
              );
            })}
          </div>
          {prev && (
            <span className="font-mono text-[10px] text-[#52665A] tabular-nums">
              {prev.hasPreviousBaseline
                ? `${prev.periodLabel} vs ${prev.previousLabel}: ${prev.projectsDelta >= 0 ? '+' : ''}${prev.projectsDelta} projects · Spend ${formatKshCompact(prev.expenditureCurrent)}`
                : `Baseline window: ${prev.periodLabel}`}
            </span>
          )}
        </>
      }
    >
      {activeData.length === 0 ? (
        <div className="py-12 text-center text-xs text-[#52665A] bg-[#F3F5F4]/60 rounded-lg border border-dashed border-[#DCE3DE]">
          No time-series records captured yet for the {granularity} window.
        </div>
      ) : (
        <div className="w-full h-[280px] sm:h-[310px] min-w-0">
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            {chartType === 'area' ? (
              <AreaChart data={activeData} margin={{ top: 14, right: 4, left: 0, bottom: 8 }}>
                <defs>
                  <linearGradient id="emcGradExp" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#D4A72C" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#D4A72C" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="emcGradProg" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#14532D" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#14532D" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="emcGradAbs" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#059669" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#059669" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8E4" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 10, fill: '#52665A', fontWeight: 600 }}
                  axisLine={{ stroke: '#DCE3DE' }}
                  tickLine={false}
                />
                <YAxis
                  yAxisId="pct"
                  width={36}
                  domain={[0, 100]}
                  tick={{ fontSize: 10, fill: '#52665A' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={v => `${v}%`}
                />
                <YAxis
                  yAxisId="kes"
                  width={38}
                  orientation="right"
                  tick={{ fontSize: 10, fill: '#9A6B16' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={v => `${v}M`}
                />
                <Tooltip
                  content={
                    <EmcTooltip
                      formatter={(val, name) =>
                        name.includes('KES') ? `KES ${Number(val).toFixed(2)}M` : `${val}%`
                      }
                      subtitleBuilder={(row) =>
                        `${row.progressUpdatesCount ?? 0} field updates · ${row.operationalEventsCount ?? 0} ops events`
                      }
                    />
                  }
                />
                {visibleSeries.avgProgress && (
                  <Area
                    yAxisId="pct"
                    type="monotone"
                    dataKey="avgProgress"
                    name="Avg Physical Progress (%)"
                    stroke="#14532D"
                    strokeWidth={2.2}
                    fill="url(#emcGradProg)"
                  >
                    {showDataLabels && <LabelList dataKey="avgProgress" position="top" fontSize={10} fill="#14532D" formatter={(v: any) => (Number(v) > 0 ? `${v}%` : '')} />}
                  </Area>
                )}
                {visibleSeries.absorptionRate && (
                  <Area
                    yAxisId="pct"
                    type="monotone"
                    dataKey="absorptionRate"
                    name="Budget Absorption (%)"
                    stroke="#059669"
                    strokeWidth={2.2}
                    fill="url(#emcGradAbs)"
                  />
                )}
                {visibleSeries.expenditureM && (
                  <Area
                    yAxisId="kes"
                    type="monotone"
                    dataKey="expenditureM"
                    name="Expenditure (KES M)"
                    stroke="#D4A72C"
                    strokeWidth={2.4}
                    fill="url(#emcGradExp)"
                  />
                )}
              </AreaChart>
            ) : (
              <LineChart data={activeData} margin={{ top: 14, right: 4, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8E4" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 10, fill: '#52665A', fontWeight: 600 }}
                  axisLine={{ stroke: '#DCE3DE' }}
                  tickLine={false}
                />
                <YAxis
                  yAxisId="pct"
                  width={36}
                  domain={[0, 100]}
                  tick={{ fontSize: 10, fill: '#52665A' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={v => `${v}%`}
                />
                <YAxis
                  yAxisId="kes"
                  width={38}
                  orientation="right"
                  tick={{ fontSize: 10, fill: '#9A6B16' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={v => `${v}M`}
                />
                <Tooltip
                  content={
                    <EmcTooltip
                      formatter={(val, name) =>
                        name.includes('KES') ? `KES ${Number(val).toFixed(2)}M` : `${val}%`
                      }
                      subtitleBuilder={(row) =>
                        `${row.progressUpdatesCount ?? 0} field updates · ${row.operationalEventsCount ?? 0} ops events`
                      }
                    />
                  }
                />
                {visibleSeries.avgProgress && (
                  <Line
                    yAxisId="pct"
                    type="monotone"
                    dataKey="avgProgress"
                    name="Avg Physical Progress (%)"
                    stroke="#14532D"
                    strokeWidth={2.5}
                    dot={{ r: 3.5 }}
                    activeDot={{ r: 5.5 }}
                  >
                    {showDataLabels && <LabelList dataKey="avgProgress" position="top" fontSize={10} fill="#14532D" formatter={(v: any) => (Number(v) > 0 ? `${v}%` : '')} />}
                  </Line>
                )}
                {visibleSeries.absorptionRate && (
                  <Line
                    yAxisId="pct"
                    type="monotone"
                    dataKey="absorptionRate"
                    name="Budget Absorption (%)"
                    stroke="#059669"
                    strokeWidth={2.5}
                    dot={{ r: 3.5 }}
                    activeDot={{ r: 5.5 }}
                  />
                )}
                {visibleSeries.expenditureM && (
                  <Line
                    yAxisId="kes"
                    type="monotone"
                    dataKey="expenditureM"
                    name="Expenditure (KES M)"
                    stroke="#D4A72C"
                    strokeWidth={2.5}
                    dot={{ r: 3.5 }}
                    activeDot={{ r: 5.5 }}
                  />
                )}
              </LineChart>
            )}
          </ResponsiveContainer>
        </div>
      )}
    </ChartCard>
  );
};
