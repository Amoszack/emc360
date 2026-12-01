import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { Layers } from 'lucide-react';
import type { DocketStatusStackRow } from '../../types';
import { ChartCard } from './ChartCard';
import { EmcTooltip } from './EmcTooltip';

interface StatusStackedBarChartProps {
  rows: DocketStatusStackRow[];
  title?: string;
  subtitle?: string;
  periodTag?: string;
  onSelectDocket?: (docketId: string) => void;
  onSelectStatus?: (status: string) => void;
}

const STACK_SERIES = [
  { key: 'completed', label: 'Completed / Handed Over', color: '#059669', filterStatus: 'completed' },
  { key: 'ongoing', label: 'Ongoing Works', color: '#14532D', filterStatus: 'ongoing' },
  { key: 'planningProcurement', label: 'Planning / Procurement', color: '#D4A72C', filterStatus: 'planning' },
  { key: 'delayedIntervention', label: 'Delayed / Intervention', color: '#DC2626', filterStatus: 'delayed' },
] as const;

export const StatusStackedBarChart: React.FC<StatusStackedBarChartProps> = ({
  rows,
  title = 'Project Execution Status Stack by Docket',
  subtitle = 'Stacked distribution of Completed, Ongoing, Planning/Procurement, and Delayed projects across all 10 dockets.',
  periodTag,
  onSelectDocket,
  onSelectStatus,
}) => {
  const [hiddenSeries, setHiddenSeries] = useState<string[]>([]);

  const toggleSeries = (key: string) => {
    setHiddenSeries(prev => {
      const isHidden = prev.includes(key);
      if (isHidden) return prev.filter(k => k !== key);
      if (prev.length >= STACK_SERIES.length - 1) return prev;
      return [...prev, key];
    });
  };

  const chartRows = useMemo(() => {
    return (rows || []).map(r => ({
      ...r,
      abbr: r.abbreviation,
      fullName: r.docketName,
    }));
  }, [rows]);

  const totalStackedProjects = useMemo(
    () => chartRows.reduce((s, r) => s + r.total, 0),
    [chartRows]
  );

  return (
    <ChartCard
      title={title}
      subtitle={subtitle}
      icon={<Layers className="w-4 h-4 text-[#D4A72C]" />}
      periodTag={periodTag}
      exportFilename="docket-status-stack"
      csvRows={chartRows}
      footer={
        <>
          <span>Click any series legend to toggle visibility · Click a bar column to inspect docket</span>
          <span className="font-mono font-semibold text-[#14532D] tabular-nums">
            {totalStackedProjects} total projects tracked
          </span>
        </>
      }
    >
      {chartRows.length === 0 || totalStackedProjects === 0 ? (
        <div className="py-12 text-center text-xs text-[#52665A] bg-[#F3F5F4]/60 rounded-lg border border-dashed border-[#DCE3DE]">
          No projects recorded in the selected scope to display stacked status breakdown.
        </div>
      ) : (
        <div className="w-full h-[320px] sm:h-[340px] min-w-0">
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <BarChart
              data={chartRows}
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
                width={34}
                allowDecimals={false}
                tick={{ fontSize: 10, fill: '#52665A' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: 'rgba(20, 83, 45, 0.06)' }}
                content={
                  <EmcTooltip
                    formatter={(val) => `${val} project${val === 1 ? '' : 's'}`}
                  />
                }
              />
              <Legend
                verticalAlign="bottom"
                wrapperStyle={{ width: '100%', left: 0 }}
                content={() => (
                  <div className="w-full pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {STACK_SERIES.map(s => {
                        const isHidden = hiddenSeries.includes(s.key);
                        return (
                          <button
                            key={s.key}
                            type="button"
                            aria-pressed={!isHidden}
                            onClick={() => toggleSeries(s.key)}
                            className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md border text-[11px] font-medium transition-colors cursor-pointer ${
                              isHidden
                                ? 'bg-slate-50 border-slate-200 text-slate-400 line-through opacity-65'
                                : 'bg-white border-[#DCE3DE] text-[#24332B] hover:border-[#14532D]'
                            }`}
                          >
                            <span
                              className="w-2.5 h-2.5 rounded-xs shrink-0"
                              style={{ backgroundColor: s.color, opacity: isHidden ? 0.35 : 1 }}
                            />
                            <span>{s.label}</span>
                          </button>
                        );
                      })}
                    </div>
                    {hiddenSeries.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setHiddenSeries([])}
                        className="text-[11px] font-semibold text-[#14532D] hover:underline cursor-pointer"
                      >
                        Show all
                      </button>
                    )}
                  </div>
                )}
              />
              {STACK_SERIES.map(s =>
                !hiddenSeries.includes(s.key) ? (
                  <Bar
                    key={s.key}
                    dataKey={s.key}
                    name={s.label}
                    stackId="statusStack"
                    fill={s.color}
                    maxBarSize={34}
                    className="cursor-pointer"
                    onClick={() => onSelectStatus?.(s.filterStatus)}
                  />
                ) : null
              )}
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </ChartCard>
  );
};
