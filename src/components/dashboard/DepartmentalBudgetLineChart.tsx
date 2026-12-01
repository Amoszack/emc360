import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import type { DepartmentalBudgetUtilization6Months } from '../../types';
import { TrendingUp, Calendar } from 'lucide-react';
import { ChartCard, DOCKET_PALETTE, formatKshCompact } from '../charts';

interface DepartmentalBudgetLineChartProps {
  data?: DepartmentalBudgetUtilization6Months | null;
  onSelectDocket?: (docketId: string) => void;
  compact?: boolean;
  dateRangeLabel?: string;
}

type UtilizationMetricMode = 'monthlyPct' | 'cumulativePct' | 'spendM';

interface SeasonalTooltipProps {
  active?: boolean;
  payload?: Array<{
    name?: string;
    value?: number | string;
    color?: string;
    dataKey?: string;
    payload?: Record<string, any>;
  }>;
  label?: string;
  mode: UtilizationMetricMode;
}

const SeasonalTooltip: React.FC<SeasonalTooltipProps> = ({ active, payload, label, mode }) => {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload || {};

  const sortedEntries = [...payload].sort((a, b) => Number(b.value ?? 0) - Number(a.value ?? 0));

  return (
    <div className="bg-[#071E10] text-white border border-[#D4A72C]/50 rounded-lg px-3 py-2.5 shadow-lg text-xs max-w-[280px]">
      <div className="flex items-center justify-between gap-3 mb-1.5 pb-1 border-b border-white/10">
        <span className="font-semibold text-[#D4A72C]">{label}</span>
        <span className="font-mono text-[10px] text-emerald-200/80 tabular-nums">
          Total: {formatKshCompact(row.totalMonthlySpend || 0)}
        </span>
      </div>
      <div className="space-y-1 max-h-48 overflow-y-auto tabular-nums">
        {sortedEntries.map((entry, idx) => {
          const val = Number(entry.value ?? 0);
          const key = String(entry.dataKey || '');
          const formatted =
            mode === 'spendM' ? `KES ${val.toFixed(2)}M` : `${val.toFixed(1)}%`;
          const extraSpend =
            key !== 'countyAvg' && mode !== 'spendM'
              ? formatKshCompact(Number(row[`${key}_spend`] || 0))
              : null;

          return (
            <div key={`${key}-${idx}`} className="flex items-center justify-between gap-2.5">
              <span className="flex items-center gap-1.5 text-emerald-100/90 truncate">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: entry.color || '#D4A72C' }}
                />
                <span className="truncate">{entry.name}</span>
              </span>
              <span className="font-mono font-semibold text-white shrink-0">
                {formatted}
                {extraSpend && Number(row[`${key}_spend`] || 0) > 0 ? (
                  <span className="text-[10px] text-emerald-200/75 ml-1">({extraSpend})</span>
                ) : null}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const DepartmentalBudgetLineChart: React.FC<DepartmentalBudgetLineChartProps> = ({
  data,
  onSelectDocket,
  compact = false,
  dateRangeLabel,
}) => {
  const [mode, setMode] = useState<UtilizationMetricMode>('monthlyPct');
  const [hiddenDockets, setHiddenDockets] = useState<string[]>([]);
  const [showCountyAvg, setShowCountyAvg] = useState(true);
  const [hoveredDocketId, setHoveredDocketId] = useState<string | null>(null);

  const dockets = data?.dockets || [];
  const months = data?.months || [];

  const toggleDocket = (docketId: string) => {
    setHiddenDockets(prev =>
      prev.includes(docketId) ? prev.filter(id => id !== docketId) : [...prev, docketId]
    );
  };

  const fundedDocketIds = useMemo(
    () => dockets.filter(d => d.budgetAllocated > 0 || d.total6MonthSpend > 0).map(d => d.docketId),
    [dockets]
  );

  const filterToFundedOnly = () => {
    if (fundedDocketIds.length === 0) return;
    setHiddenDockets(dockets.filter(d => !fundedDocketIds.includes(d.docketId)).map(d => d.docketId));
  };

  const chartRows = useMemo(() => {
    return months.map(m => {
      const row: Record<string, any> = {
        month: m.month,
        label: m.label,
        totalMonthlySpend: m.totalMonthlySpend,
        totalCumulativeSpend: m.totalCumulativeSpend,
        countyAvg:
          mode === 'monthlyPct'
            ? m.countyMonthlyUtilizationPct
            : mode === 'cumulativePct'
            ? m.countyCumulativeUtilizationPct
            : Number((m.totalMonthlySpend / 1_000_000).toFixed(2)),
      };

      for (const d of dockets) {
        const deptMetrics = m.departments[d.docketId];
        if (!deptMetrics) {
          row[d.docketId] = 0;
          row[`${d.docketId}_spend`] = 0;
          continue;
        }
        row[d.docketId] =
          mode === 'monthlyPct'
            ? deptMetrics.monthlyUtilizationPct
            : mode === 'cumulativePct'
            ? deptMetrics.cumulativeUtilizationPct
            : Number((deptMetrics.monthlySpend / 1_000_000).toFixed(2));
        row[`${d.docketId}_spend`] = deptMetrics.monthlySpend;
      }

      return row;
    });
  }, [months, dockets, mode]);

  if (!data || months.length === 0) {
    return (
      <div className="bg-white border border-[#DCE3DE] rounded-xl p-5 shadow-xs text-center py-10 text-xs text-[#52665A]">
        No 6-month departmental budget utilization history is available for the active filter.
      </div>
    );
  }

  const firstLabel = months[0]?.label || '';
  const lastLabel = months[months.length - 1]?.label || '';
  const visibleDockets = dockets.filter(d => !hiddenDockets.includes(d.docketId));

  const windowSummaryLabel =
    firstLabel && lastLabel
      ? firstLabel === lastLabel
        ? firstLabel
        : `${firstLabel} – ${lastLabel}`
      : '—';
  const periodTitle =
    dateRangeLabel && dateRangeLabel !== 'Last 6 Months'
      ? `Departmental Budget Utilization Trends (${dateRangeLabel})`
      : '6-Month Departmental Budget Utilization Trends';

  return (
    <ChartCard
      title={periodTitle}
      subtitle="Track monthly and cumulative departmental absorption across the selected reporting period to identify seasonal spending patterns."
      icon={<TrendingUp className="w-4 h-4 text-[#D4A72C]" />}
      periodTag={dateRangeLabel}
      exportFilename="departmental-budget-utilization-trends"
      csvRows={chartRows}
      rightControls={
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F3F5F4] rounded-lg border border-[#DCE3DE]">
          {(
            [
              { id: 'monthlyPct', label: 'Monthly Burn (%)' },
              { id: 'cumulativePct', label: 'Cumulative (%)' },
              { id: 'spendM', label: 'Monthly Spend (KES M)' },
            ] as const
          ).map(tab => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMode(tab.id)}
              className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                mode === tab.id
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
      {/* Seasonal Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs tabular-nums">
        <div className="px-3 py-2 rounded-lg bg-[#F3F5F4]/60 border border-[#DCE3DE] flex items-center justify-between gap-2 min-w-0">
          <span className="text-[#52665A] flex items-center gap-1.5 truncate">
            <Calendar className="w-3.5 h-3.5 text-[#14532D] shrink-0" />
            <span>Reporting Window</span>
          </span>
          <span className="font-mono font-semibold text-[#14532D] shrink-0">
            {windowSummaryLabel}
          </span>
        </div>

        <div className="px-3 py-2 rounded-lg bg-[#F3F5F4]/60 border border-[#DCE3DE] flex items-center justify-between gap-2 min-w-0">
          <span className="text-[#52665A] truncate">Period Disbursement</span>
          <span className="font-mono font-semibold text-[#14532D] shrink-0">
            {formatKshCompact(data.total6MonthSpend)}
          </span>
        </div>

        <div className="px-3 py-2 rounded-lg bg-[#F3F5F4]/60 border border-[#DCE3DE] flex items-center justify-between gap-2 min-w-0">
          <span className="text-[#52665A] truncate">Peak Spending Month</span>
          <span className="font-mono font-semibold text-[#14532D] shrink-0">
            {data.peakMonth
              ? `${data.peakMonth.label} (${data.peakMonth.utilizationPct}%)`
              : 'No vouchers posted'}
          </span>
        </div>
      </div>

      {!data.hasPostedSpending && (
        <div className="mt-2.5 px-3 py-2 rounded-lg bg-amber-50/70 border border-amber-200/80 text-[11px] text-amber-900">
          No approved expenditure vouchers or project spend entries have been posted in the selected period yet. Lines automatically update as departmental expenditures are recorded.
        </div>
      )}

      {/* Multi-Department Line Chart */}
      <div className={`mt-3 w-full ${compact ? 'h-[330px] sm:h-[360px]' : 'h-[350px] sm:h-[380px]'} min-w-0`}>
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <LineChart
            data={chartRows}
            margin={{ top: 12, right: 10, left: 0, bottom: 8 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8E4" vertical={false} />
            <XAxis
              dataKey="label"
              tick={{ fontSize: 10, fill: '#52665A', fontWeight: 600 }}
              axisLine={{ stroke: '#DCE3DE' }}
              tickLine={false}
            />
            <YAxis
              width={42}
              tick={{ fontSize: 10, fill: '#52665A' }}
              axisLine={false}
              tickLine={false}
              domain={mode === 'spendM' ? [0, 'auto'] : [0, 'auto']}
              tickFormatter={v => (mode === 'spendM' ? `${v}M` : `${v}%`)}
            />
            <Tooltip content={<SeasonalTooltip mode={mode} />} />
            <Legend
              verticalAlign="bottom"
              wrapperStyle={{ width: '100%', left: 0 }}
              content={() => (
                <div className="w-full pt-2.5 border-t border-slate-100 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#52665A]">
                    <span>Toggle departments directly to isolate seasonal spending curves</span>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        aria-pressed={showCountyAvg}
                        onClick={() => setShowCountyAvg(prev => !prev)}
                        className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border text-[10px] font-semibold cursor-pointer transition-colors ${
                          showCountyAvg
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-slate-50 text-slate-400 border-slate-200 line-through'
                        }`}
                      >
                        <span>{mode === 'spendM' ? 'County Total (M)' : 'County Avg (%)'}</span>
                      </button>
                      {fundedDocketIds.length > 0 && fundedDocketIds.length < dockets.length && (
                        <button
                          type="button"
                          onClick={filterToFundedOnly}
                          className="font-semibold text-[#14532D] hover:underline cursor-pointer"
                        >
                          Funded only ({fundedDocketIds.length})
                        </button>
                      )}
                      {hiddenDockets.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setHiddenDockets([])}
                          className="font-semibold text-[#14532D] hover:underline cursor-pointer"
                        >
                          Show all ({dockets.length})
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1 max-h-20 overflow-y-auto">
                    {dockets.map((d, idx) => {
                      const isHidden = hiddenDockets.includes(d.docketId);
                      const color = DOCKET_PALETTE[idx % DOCKET_PALETTE.length];
                      return (
                        <button
                          key={d.docketId}
                          type="button"
                          aria-pressed={!isHidden}
                          title={`${d.docketName} (Budget: ${formatKshCompact(d.budgetAllocated)}) — click to ${isHidden ? 'show' : 'hide'}`}
                          onMouseEnter={() => {
                            if (!isHidden) setHoveredDocketId(d.docketId);
                          }}
                          onMouseLeave={() => setHoveredDocketId(null)}
                          onClick={() => toggleDocket(d.docketId)}
                          onDoubleClick={() => onSelectDocket?.(d.docketId)}
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-mono font-semibold transition-colors cursor-pointer ${
                            isHidden
                              ? 'bg-slate-50 border-slate-200 text-slate-400 line-through opacity-60'
                              : hoveredDocketId === d.docketId
                              ? 'bg-emerald-50 border-[#14532D] text-[#14532D]'
                              : 'bg-white border-[#DCE3DE] text-[#24332B] hover:border-[#14532D]'
                          }`}
                        >
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: color, opacity: isHidden ? 0.3 : 1 }}
                          />
                          <span>{d.abbreviation}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            />

            {visibleDockets.map((d) => {
              const origIdx = dockets.findIndex(item => item.docketId === d.docketId);
              const color = DOCKET_PALETTE[(origIdx >= 0 ? origIdx : 0) % DOCKET_PALETTE.length];
              const isDimmed = hoveredDocketId !== null && hoveredDocketId !== d.docketId;
              return (
                <Line
                  key={d.docketId}
                  type="monotone"
                  dataKey={d.docketId}
                  name={d.abbreviation}
                  stroke={color}
                  strokeWidth={hoveredDocketId === d.docketId ? 3 : 2}
                  strokeOpacity={isDimmed ? 0.25 : 1}
                  dot={{ r: 3.5, fill: color, strokeWidth: 1.5, stroke: '#FFFFFF' }}
                  activeDot={{ r: 5.5 }}
                />
              );
            })}

            {showCountyAvg && (
              <Line
                type="monotone"
                dataKey="countyAvg"
                name={mode === 'spendM' ? 'County Total' : 'County Average'}
                stroke="#0F172A"
                strokeWidth={2.2}
                strokeDasharray="5 4"
                dot={{ r: 3, fill: '#0F172A' }}
                activeDot={{ r: 5 }}
              />
            )}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
};
