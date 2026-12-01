import React, { useMemo, useState } from 'react';
import { Grid } from 'lucide-react';
import type { PerformanceHeatmapsPayload } from '../../types';
import { ChartCard } from './ChartCard';
import { formatKshCompact } from './chartUtils';

interface PerformanceHeatmapProps {
  heatmaps?: PerformanceHeatmapsPayload;
  defaultMatrix?: 'department' | 'ward';
  periodTag?: string;
  onSelectCell?: (filters: { docketId?: string; subCounty?: string; ward?: string }) => void;
}

type HeatMetric = 'projects' | 'budget' | 'progress' | 'facilities' | 'delayed';

export const PerformanceHeatmap: React.FC<PerformanceHeatmapProps> = ({
  heatmaps,
  defaultMatrix = 'department',
  periodTag,
  onSelectCell,
}) => {
  const [matrixMode, setMatrixMode] = useState<'department' | 'ward'>(defaultMatrix);
  const [metric, setMetric] = useState<HeatMetric>('projects');
  const [hoveredDetail, setHoveredDetail] = useState<string | null>(null);

  const subCounties = heatmaps?.subCounties || [
    'Keiyo North',
    'Keiyo South',
    'Marakwet East',
    'Marakwet West',
  ];

  const deptRows = heatmaps?.departmentSubCounty || [];
  const wardRows = heatmaps?.subCountyWard || [];

  const maxMetricVal = useMemo(() => {
    let maxVal = 1;
    if (matrixMode === 'department') {
      for (const r of deptRows) {
        for (const c of r.cells) {
          const v =
            metric === 'budget'
              ? c.budgetAllocated
              : metric === 'progress'
              ? c.avgProgress
              : metric === 'facilities'
              ? c.facilitiesCount
              : metric === 'delayed'
              ? c.delayedCount
              : c.projectCount;
          if (v > maxVal) maxVal = v;
        }
      }
    } else {
      for (const w of wardRows) {
        const v =
          metric === 'budget'
            ? w.budgetAllocated
            : metric === 'progress'
            ? w.avgProgress
            : metric === 'facilities'
            ? w.facilitiesCount
            : metric === 'delayed'
            ? w.delayedCount
            : w.projectCount;
        if (v > maxVal) maxVal = v;
      }
    }
    return maxVal;
  }, [matrixMode, metric, deptRows, wardRows]);

  const getCellStyle = (val: number, isRiskMetric: boolean) => {
    if (val <= 0) {
      return 'bg-[#F3F5F4]/80 text-[#52665A] border-[#DCE3DE]';
    }
    const ratio = val / maxMetricVal;
    if (isRiskMetric) {
      if (ratio >= 0.66) return 'bg-rose-700 text-white border-rose-800';
      if (ratio >= 0.33) return 'bg-amber-500 text-[#1F1502] border-amber-600';
      return 'bg-amber-100 text-amber-900 border-amber-300';
    }
    if (ratio >= 0.75) return 'bg-[#14532D] text-white border-[#071E10]';
    if (ratio >= 0.5) return 'bg-[#059669] text-white border-emerald-700';
    if (ratio >= 0.25) return 'bg-emerald-100 text-[#14532D] border-emerald-300';
    return 'bg-[#FBF5E2] text-[#7A5410] border-[#D4A72C]/50';
  };

  const formatCellValue = (raw: {
    projectCount: number;
    budgetAllocated: number;
    avgProgress: number;
    facilitiesCount: number;
    delayedCount: number;
  }) => {
    if (metric === 'budget') return raw.budgetAllocated > 0 ? formatKshCompact(raw.budgetAllocated) : '—';
    if (metric === 'progress') return raw.projectCount > 0 ? `${raw.avgProgress}%` : '—';
    if (metric === 'facilities') return raw.facilitiesCount > 0 ? `${raw.facilitiesCount}` : '0';
    if (metric === 'delayed') return raw.delayedCount > 0 ? `${raw.delayedCount}` : '0';
    return raw.projectCount > 0 ? `${raw.projectCount}` : '0';
  };

  const csvRows = useMemo(() => {
    if (matrixMode === 'ward') {
      return wardRows;
    }
    return deptRows.flatMap(r =>
      r.cells.map(c => ({
        docket: r.docketName,
        subCounty: c.subCounty,
        projectCount: c.projectCount,
        completedCount: c.completedCount,
        delayedCount: c.delayedCount,
        avgProgressPct: c.avgProgress,
        budgetAllocated: c.budgetAllocated,
        facilitiesCount: c.facilitiesCount,
      }))
    );
  }, [matrixMode, deptRows, wardRows]);

  const groupedWards = useMemo(() => {
    return subCounties.map(sc => ({
      subCounty: sc,
      wards: wardRows.filter(w => w.subCounty === sc),
    }));
  }, [subCounties, wardRows]);

  return (
    <ChartCard
      title="Territorial & Departmental Performance Heatmap"
      subtitle="Cross-sectional performance matrix comparing all 10 dockets and 20 county wards across the 4 sub-counties. Click any cell to drill down."
      icon={<Grid className="w-4 h-4 text-[#D4A72C]" />}
      periodTag={periodTag}
      exportFilename={`emc-heatmap-${matrixMode}-${metric}`}
      csvRows={csvRows}
      rightControls={
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex items-center gap-0.5 p-0.5 bg-[#F3F5F4] rounded-lg border border-[#DCE3DE]">
            <button
              type="button"
              onClick={() => setMatrixMode('department')}
              className={`px-2 py-1 text-[10px] font-semibold rounded-md cursor-pointer transition-colors ${
                matrixMode === 'department'
                  ? 'bg-[#14532D] text-white'
                  : 'text-[#52665A] hover:text-[#14532D]'
              }`}
            >
              Docket × Sub-County
            </button>
            <button
              type="button"
              onClick={() => setMatrixMode('ward')}
              className={`px-2 py-1 text-[10px] font-semibold rounded-md cursor-pointer transition-colors ${
                matrixMode === 'ward'
                  ? 'bg-[#14532D] text-white'
                  : 'text-[#52665A] hover:text-[#14532D]'
              }`}
            >
              20 Wards Matrix
            </button>
          </div>

          <select
            value={metric}
            onChange={e => setMetric(e.target.value as HeatMetric)}
            aria-label="Heatmap metric"
            className="bg-white border border-[#DCE3DE] rounded-lg px-2 py-1 text-[11px] font-semibold text-[#24332B] cursor-pointer focus:outline-hidden focus:border-[#14532D]"
          >
            <option value="projects">Metric: Projects</option>
            <option value="budget">Metric: Budget (KES)</option>
            <option value="progress">Metric: Avg Progress %</option>
            <option value="facilities">Metric: Facilities</option>
            <option value="delayed">Metric: Delayed Flagged</option>
          </select>
        </div>
      }
      footer={
        <>
          <div className="flex flex-wrap items-center gap-2 text-[10px]">
            <span className="font-semibold text-[#24332B]">Intensity Scale:</span>
            <span className="inline-flex items-center gap-1">
              <span className="w-3 h-3 rounded-xs bg-[#F3F5F4] border border-[#DCE3DE]" /> 0 / None
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-3 h-3 rounded-xs bg-[#FBF5E2] border border-[#D4A72C]/50" /> Low
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-3 h-3 rounded-xs bg-emerald-100 border border-emerald-300" /> Moderate
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-3 h-3 rounded-xs bg-[#059669]" /> High
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-3 h-3 rounded-xs bg-[#14532D]" /> Peak
            </span>
          </div>
          {hoveredDetail && (
            <span className="font-mono text-[11px] font-semibold text-[#14532D] tabular-nums">
              {hoveredDetail}
            </span>
          )}
        </>
      }
    >
      {matrixMode === 'department' ? (
        <div className="overflow-x-auto min-w-0">
          <table className="w-full min-w-[540px] border-separate border-spacing-1 text-xs">
            <thead>
              <tr>
                <th className="text-left py-1.5 px-2 text-[10px] font-mono uppercase text-[#52665A] w-[36%]">
                  County Docket
                </th>
                {subCounties.map(sc => (
                  <th
                    key={sc}
                    className="text-center py-1.5 px-2 text-[10px] font-mono uppercase text-[#52665A]"
                  >
                    {sc}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {deptRows.map(row => (
                <tr key={row.docketId}>
                  <td className="py-1.5 px-2 bg-[#F3F5F4]/60 rounded-md border border-[#DCE3DE]/70">
                    <div className="font-semibold text-[#24332B] truncate max-w-[220px]" title={row.docketName}>
                      {row.abbreviation} · <span className="font-normal text-[#52665A]">{row.docketName}</span>
                    </div>
                  </td>
                  {row.cells.map(cell => {
                    const numericVal =
                      metric === 'budget'
                        ? cell.budgetAllocated
                        : metric === 'progress'
                        ? cell.avgProgress
                        : metric === 'facilities'
                        ? cell.facilitiesCount
                        : metric === 'delayed'
                        ? cell.delayedCount
                        : cell.projectCount;
                    const style = getCellStyle(numericVal, metric === 'delayed');
                    return (
                      <td key={cell.subCounty} className="p-0">
                        <button
                          type="button"
                          onMouseEnter={() =>
                            setHoveredDetail(
                              `${row.abbreviation} · ${cell.subCounty}: ${cell.projectCount} projects (${cell.avgProgress}% avg progress), ${cell.facilitiesCount} facilities, ${formatKshCompact(cell.budgetAllocated)}`
                            )
                          }
                          onMouseLeave={() => setHoveredDetail(null)}
                          onClick={() =>
                            onSelectCell?.({ docketId: row.docketId, subCounty: cell.subCounty })
                          }
                          className={`w-full py-2 px-1.5 rounded-md border text-center font-mono text-[11px] font-bold transition-transform hover:scale-[1.02] cursor-pointer ${style}`}
                        >
                          {formatCellValue(cell)}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5 min-w-0">
          {groupedWards.map(group => (
            <div
              key={group.subCounty}
              className="bg-[#F3F5F4]/50 border border-[#DCE3DE] rounded-xl p-3 space-y-2 min-w-0"
            >
              <div className="flex items-center justify-between border-b border-[#DCE3DE] pb-1.5">
                <h4 className="text-xs font-bold text-[#14532D]">{group.subCounty}</h4>
                <span className="text-[10px] font-mono text-[#52665A] tabular-nums">
                  {group.wards.length} Wards
                </span>
              </div>
              <div className="grid grid-cols-1 gap-1.5">
                {group.wards.map(w => {
                  const numericVal =
                    metric === 'budget'
                      ? w.budgetAllocated
                      : metric === 'progress'
                      ? w.avgProgress
                      : metric === 'facilities'
                      ? w.facilitiesCount
                      : metric === 'delayed'
                      ? w.delayedCount
                      : w.projectCount;
                  const style = getCellStyle(numericVal, metric === 'delayed');
                  return (
                    <button
                      key={`${w.subCounty}-${w.ward}`}
                      type="button"
                      onMouseEnter={() =>
                        setHoveredDetail(
                          `${w.ward} (${w.subCounty}): ${w.projectCount} projects · ${w.facilitiesCount} facilities · ${w.spatialFeaturesCount} GIS points · ${formatKshCompact(w.budgetAllocated)}`
                        )
                      }
                      onMouseLeave={() => setHoveredDetail(null)}
                      onClick={() =>
                        onSelectCell?.({ subCounty: w.subCounty, ward: w.ward })
                      }
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border text-left transition-colors cursor-pointer ${style}`}
                    >
                      <span className="text-[11px] font-semibold truncate">{w.ward}</span>
                      <span className="text-[11px] font-mono font-bold tabular-nums shrink-0">
                        {formatCellValue(w)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </ChartCard>
  );
};
