import React, { useState } from 'react';
import type { ExecutiveMetrics } from '../../types';

interface ChartsProps {
  metrics: ExecutiveMetrics | null;
  onSelectDocket?: (docketId: string) => void;
  onSelectStatus?: (status: string) => void;
}

export const Charts: React.FC<ChartsProps> = ({ metrics, onSelectDocket, onSelectStatus }) => {
  const [hoveredDocket, setHoveredDocket] = useState<string | null>(null);
  const [hoveredStatus, setHoveredStatus] = useState<string | null>(null);

  if (!metrics || !metrics.hasData) {
    return null;
  }

  const {
    statusDistribution,
    docketDistribution,
    financialYearDistribution,
    subCountyDistribution,
  } = metrics;

  // Formatting currency
  const formatKES = (val: number) => {
    if (val >= 1_000_000_000) return `KES ${(val / 1_000_000_000).toFixed(2)}B`;
    if (val >= 1_000_000) return `KES ${(val / 1_000_000).toFixed(1)}M`;
    if (val >= 1_000) return `KES ${(val / 1_000).toFixed(0)}K`;
    return `KES ${val.toLocaleString()}`;
  };

  // Status chart colors
  const statusColors: Record<string, string> = {
    planning: '#94A3B8',
    procurement: '#F59E0B',
    ongoing: '#10B981',
    delayed: '#EF4444',
    completed: '#3B82F6',
    suspended: '#64748B',
  };

  const totalStatusCount = statusDistribution.reduce((acc, s) => acc + s.count, 0) || 1;

  // Max docket count for scaling
  const maxDocketProjects = Math.max(...docketDistribution.map(d => d.project_count), 1);

  // Max budget for comparative budget chart
  const maxBudget = Math.max(
    ...financialYearDistribution.map(f => Math.max(f.budget, f.expenditure)),
    1000
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* 1. Projects by Implementation Status (Donut / Segment Breakdown) */}
      <div className="bg-white rounded-lg border border-slate-200 p-5 shadow-xs">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h4 className="text-sm font-bold text-slate-900">Projects by Implementation Status</h4>
            <p className="text-xs text-slate-500">Breakdown across all active county registries</p>
          </div>
          <span className="text-xs font-mono text-slate-400 tabular-nums">
            {totalStatusCount} Total
          </span>
        </div>

        {statusDistribution.length === 0 ? (
          <p className="text-xs text-slate-400 py-8 text-center">No projects in this dataset</p>
        ) : (
          <div className="space-y-3">
            {/* Horizontal stacked bar */}
            <div className="h-4 w-full flex rounded-full overflow-hidden bg-slate-100">
              {statusDistribution.map(s => {
                const pct = (s.count / totalStatusCount) * 100;
                return (
                  <div
                    key={s.status}
                    style={{
                      width: `${pct}%`,
                      backgroundColor: statusColors[s.status] || '#94A3B8',
                    }}
                    title={`${s.status}: ${s.count} (${pct.toFixed(1)}%)`}
                    className="transition-all hover:opacity-80 cursor-pointer"
                    onClick={() => onSelectStatus?.(s.status)}
                  />
                );
              })}
            </div>

            {/* Status Legend Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2">
              {statusDistribution.map(s => {
                const color = statusColors[s.status] || '#94A3B8';
                const pct = ((s.count / totalStatusCount) * 100).toFixed(0);
                return (
                  <button
                    key={s.status}
                    onClick={() => onSelectStatus?.(s.status)}
                    onMouseEnter={() => setHoveredStatus(s.status)}
                    onMouseLeave={() => setHoveredStatus(null)}
                    className="flex items-center justify-between p-2 rounded-md hover:bg-slate-50 text-left transition-colors text-xs"
                  >
                    <div className="flex items-center gap-1.5 truncate">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: color }} />
                      <span className="capitalize text-slate-700 truncate">{s.status}</span>
                    </div>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums ml-2">
                      {s.count} <span className="text-[10px] text-slate-400">({pct}%)</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* 2. Approved Budget vs Recorded Expenditure by Financial Year */}
      <div className="bg-white rounded-lg border border-slate-200 p-5 shadow-xs">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h4 className="text-sm font-bold text-slate-900">Budget vs Expenditure by Financial Year</h4>
            <p className="text-xs text-slate-500">Approved vote head allocation vs recorded absorption</p>
          </div>
          <div className="flex items-center gap-3 text-xs">
            <span className="flex items-center gap-1 text-slate-600">
              <span className="w-2 h-2 rounded bg-[#0F2444]" /> Budget
            </span>
            <span className="flex items-center gap-1 text-slate-600">
              <span className="w-2 h-2 rounded bg-[#C5A059]" /> Expenditure
            </span>
          </div>
        </div>

        {financialYearDistribution.length === 0 ? (
          <p className="text-xs text-slate-400 py-8 text-center">No financial year records found</p>
        ) : (
          <div className="space-y-4">
            {financialYearDistribution.map(fy => {
              const budgetPct = (fy.budget / maxBudget) * 100;
              const expPct = (fy.expenditure / maxBudget) * 100;
              const absorptionRate = fy.budget > 0 ? ((fy.expenditure / fy.budget) * 100).toFixed(1) : '0';

              return (
                <div key={fy.financial_year} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800">FY {fy.financial_year}</span>
                    <span className="text-[11px] text-slate-500 font-mono">
                      Absorption: <strong className="text-slate-900">{absorptionRate}%</strong>
                    </span>
                  </div>

                  {/* Double bar */}
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <div className="w-16 text-[10px] text-slate-400 shrink-0">Allocated</div>
                      <div className="flex-1 bg-slate-100 rounded-xs h-3 overflow-hidden">
                        <div
                          className="bg-[#0F2444] h-full rounded-xs transition-all duration-500"
                          style={{ width: `${Math.max(budgetPct, 2)}%` }}
                        />
                      </div>
                      <div className="w-28 text-right font-mono text-xs font-medium text-slate-700 tabular-nums">
                        {formatKES(fy.budget)}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="w-16 text-[10px] text-slate-400 shrink-0">Spent</div>
                      <div className="flex-1 bg-slate-100 rounded-xs h-3 overflow-hidden">
                        <div
                          className="bg-[#C5A059] h-full rounded-xs transition-all duration-500"
                          style={{ width: `${Math.max(expPct, 2)}%` }}
                        />
                      </div>
                      <div className="w-28 text-right font-mono text-xs font-medium text-[#C5A059] tabular-nums">
                        {formatKES(fy.expenditure)}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 3. Project Counts by Docket (Departmental Performance) */}
      <div className="bg-white rounded-lg border border-slate-200 p-5 shadow-xs">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h4 className="text-sm font-bold text-slate-900">Project Distribution by County Docket</h4>
            <p className="text-xs text-slate-500">Volume of registered capital investments per portfolio</p>
          </div>
          <span className="text-xs text-slate-400">10 Official Dockets</span>
        </div>

        <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
          {docketDistribution.map(d => {
            const barWidth = (d.project_count / maxDocketProjects) * 100;
            return (
              <div
                key={d.docket_id}
                onClick={() => onSelectDocket?.(d.docket_id)}
                className="group p-2 rounded-md hover:bg-slate-50 cursor-pointer transition-colors"
              >
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-medium text-slate-800 truncate pr-2 group-hover:text-[#0F2444]">
                    {d.name} <span className="text-slate-400 font-mono">({d.abbreviation})</span>
                  </span>
                  <span className="font-mono font-bold text-slate-900 tabular-nums shrink-0">
                    {d.project_count} {d.project_count === 1 ? 'project' : 'projects'}
                  </span>
                </div>
                <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#183B70] group-hover:bg-[#C5A059] rounded-full transition-all duration-300"
                    style={{ width: `${Math.max(barWidth, d.project_count > 0 ? 3 : 0)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 4. Sub-County Distribution (Keiyo North, Keiyo South, Marakwet East, Marakwet West) */}
      <div className="bg-white rounded-lg border border-slate-200 p-5 shadow-xs">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h4 className="text-sm font-bold text-slate-900">Distribution by Sub-County & Wards</h4>
            <p className="text-xs text-slate-500">Devolved territorial balance across Elgeyo-Marakwet</p>
          </div>
        </div>

        {subCountyDistribution.length === 0 ? (
          <p className="text-xs text-slate-400 py-8 text-center">No projects mapped to sub-counties yet</p>
        ) : (
          <div className="space-y-3">
            {/* Sub-counties summary cards */}
            {['Keiyo North', 'Keiyo South', 'Marakwet East', 'Marakwet West'].map(sub => {
              const subItems = subCountyDistribution.filter(s => s.sub_county === sub);
              const subCount = subItems.reduce((acc, curr) => acc + curr.count, 0);
              const subBudget = subItems.reduce((acc, curr) => acc + curr.budget, 0);

              return (
                <div key={sub} className="p-2.5 rounded-md border border-slate-100 bg-slate-50/50">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-800">
                    <span>{sub} Sub-County</span>
                    <span className="font-mono text-slate-900 tabular-nums">
                      {subCount} {subCount === 1 ? 'Project' : 'Projects'} · {formatKES(subBudget)}
                    </span>
                  </div>
                  {subItems.length > 0 && (
                    <div className="mt-1 flex flex-wrap gap-1 text-[11px] text-slate-500">
                      {subItems.map(w => (
                        <span key={w.ward} className="text-slate-600">
                          {w.ward} ({w.count})<span className="text-slate-300 ml-1">·</span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
