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
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import type { GisIntelligenceResponse } from '../../types';
import { formatKES, formatKESFull, exportRowsToCsv } from '../projects/projectConstants';
import {
  Download,
  MapPin,
  CheckCircle2,
  Clock,
  AlertTriangle,
  TrendingUp,
  Layers,
  Building2,
  ChevronRight,
  Compass,
  Info,
} from 'lucide-react';

interface GisAnalyticsPanelProps {
  intelligence: GisIntelligenceResponse | null;
  loading?: boolean;
  onSelectWard: (subCounty: string, ward: string) => void;
  onSelectSubCounty: (subCounty: string) => void;
  onFocusMapLocation?: (lat: number, lng: number) => void;
}

const STATUS_COLORS = {
  completed: '#16A34A',
  ongoing: '#D4A72C',
  delayed: '#DC2626',
  pending: '#2563EB',
  cancelled: '#64748B',
};

const SECTOR_PALETTE = [
  '#14532D',
  '#10B981',
  '#D4A72C',
  '#0284C7',
  '#E11D48',
  '#4F46E5',
  '#0F766E',
  '#D97706',
];

export const GisAnalyticsPanel: React.FC<GisAnalyticsPanelProps> = ({
  intelligence,
  loading = false,
  onSelectWard,
  onSelectSubCounty,
  onFocusMapLocation,
}) => {
  const [hiddenCategories, setHiddenCategories] = useState<Set<string>>(new Set());
  const [wardSortMode, setWardSortMode] = useState<'projects' | 'budget' | 'completion'>('projects');

  const kpis = intelligence?.kpis;

  const wardChartData = useMemo(() => {
    if (!intelligence?.byWard) return [];
    const copy = [...intelligence.byWard];
    copy.sort((a, b) => {
      if (wardSortMode === 'budget') return b.budgetAllocated - a.budgetAllocated;
      if (wardSortMode === 'completion') return b.avgCompletionPct - a.avgCompletionPct;
      return b.totalProjects - a.totalProjects || b.spatialAssetsCount - a.spatialAssetsCount;
    });
    return copy.map(w => ({
      ...w,
      budgetM: Number((w.budgetAllocated / 1_000_000).toFixed(2)),
      spentM: Number((w.expenditureToDate / 1_000_000).toFixed(2)),
    }));
  }, [intelligence?.byWard, wardSortMode]);

  const subCountyChartData = useMemo(() => {
    if (!intelligence?.bySubCounty) return [];
    return intelligence.bySubCounty.map(sc => ({
      ...sc,
      budgetM: Number((sc.budgetAllocated / 1_000_000).toFixed(2)),
      spentM: Number((sc.expenditureToDate / 1_000_000).toFixed(2)),
      resolutionPct: sc.serviceResolutionRate ?? 0,
    }));
  }, [intelligence?.bySubCounty]);

  const categoryPieData = useMemo(() => {
    if (!intelligence?.byCategory) return [];
    return intelligence.byCategory
      .filter(c => c.count > 0)
      .map((c, idx) => ({
        ...c,
        color: SECTOR_PALETTE[idx % SECTOR_PALETTE.length],
      }));
  }, [intelligence?.byCategory]);

  const visiblePieData = useMemo(
    () => categoryPieData.filter(c => !hiddenCategories.has(c.category)),
    [categoryPieData, hiddenCategories]
  );

  const toggleCategoryVisibility = (cat: string) => {
    setHiddenCategories(prev => {
      const next = new Set(prev);
      if (next.has(cat)) next.delete(cat);
      else if (next.size < categoryPieData.length - 1) next.add(cat);
      return next;
    });
  };

  const handleExportAnalyticsCsv = () => {
    if (!intelligence) return;
    exportRowsToCsv(
      `EMC360_GIS_Ward_Analytics_${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Sub-County',
        'Ward',
        'Total Projects',
        'Mapped Projects',
        'Completed',
        'Ongoing',
        'Delayed',
        'Pending',
        'Cancelled',
        'Budget Allocated (KES)',
        'Expenditure (KES)',
        'Avg Completion (%)',
        'Facilities Count',
        'Spatial Assets',
        'Open Incidents',
      ],
      intelligence.byWard.map(w => [
        w.subCounty,
        w.ward,
        w.totalProjects,
        w.mappedProjects,
        w.completedCount,
        w.ongoingCount,
        w.delayedCount,
        w.pendingCount,
        w.cancelledCount,
        w.budgetAllocated,
        w.expenditureToDate,
        w.avgCompletionPct,
        w.facilitiesCount,
        w.spatialAssetsCount,
        w.openIncidentsCount,
      ])
    );
  };

  if (loading && !intelligence) {
    return (
      <div className="bg-white rounded-xl border border-[#DCE3DE] p-12 text-center text-sm text-slate-500">
        Loading county geographic intelligence &amp; ward analytics...
      </div>
    );
  }

  if (!intelligence || !kpis) {
    return (
      <div className="bg-white rounded-xl border border-[#DCE3DE] p-12 text-center text-sm text-slate-500">
        No geographic intelligence records available for the active filters.
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header & Export Bar */}
      <div className="bg-white rounded-xl border border-[#DCE3DE] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm sm:text-base font-semibold text-[#14532D] flex items-center gap-2">
            <Compass className="w-4 h-4 text-[#D4A72C]" />
            <span>Geographic Intelligence &amp; Spatial Delivery Analytics</span>
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Live SQLite spatial distribution across all 4 sub-counties and 20 official wards. Click any ward or sub-county bar to drill down.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportAnalyticsCsv}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#14532D] hover:bg-[#166534] text-white text-xs font-semibold transition-colors cursor-pointer self-start sm:self-auto shrink-0"
        >
          <Download className="w-3.5 h-3.5 text-[#D4A72C]" />
          <span>Export Ward CSV</span>
        </button>
      </div>

      {/* 8 Dynamic Map KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-3">
        <div className="bg-white rounded-xl border border-[#DCE3DE] p-3.5">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
            <span>Mapped Projects</span>
            <MapPin className="w-3.5 h-3.5 text-[#14532D]" />
          </div>
          <div className="text-xl font-bold text-[#14532D] tabular-nums">{kpis.mappedProjects}</div>
          <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">
            of {kpis.totalProjects} total
          </div>
        </div>

        <div className="bg-white rounded-xl border border-[#DCE3DE] p-3.5">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
            <span>Completed</span>
            <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A]" />
          </div>
          <div className="text-xl font-bold text-[#16A34A] tabular-nums">{kpis.completedProjects}</div>
          <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">
            {kpis.totalProjects > 0 ? Math.round((kpis.completedProjects / kpis.totalProjects) * 100) : 0}% of portfolio
          </div>
        </div>

        <div className="bg-white rounded-xl border border-[#DCE3DE] p-3.5">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
            <span>Ongoing</span>
            <Clock className="w-3.5 h-3.5 text-[#D4A72C]" />
          </div>
          <div className="text-xl font-bold text-[#B78813] tabular-nums">{kpis.ongoingProjects}</div>
          <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">Active sites</div>
        </div>

        <div className="bg-white rounded-xl border border-[#DCE3DE] p-3.5">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
            <span>Delayed</span>
            <AlertTriangle className="w-3.5 h-3.5 text-[#DC2626]" />
          </div>
          <div className="text-xl font-bold text-[#DC2626] tabular-nums">{kpis.delayedProjects}</div>
          <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">Needs attention</div>
        </div>

        <div className="bg-white rounded-xl border border-[#DCE3DE] p-3.5">
          <span className="text-xs text-slate-500 block mb-1">Total Budget</span>
          <div className="text-lg font-bold text-slate-900 tabular-nums">{formatKES(kpis.totalBudgetAllocated)}</div>
          <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">Filtered allocation</div>
        </div>

        <div className="bg-white rounded-xl border border-[#DCE3DE] p-3.5">
          <span className="text-xs text-slate-500 block mb-1">Expenditure</span>
          <div className="text-lg font-bold text-slate-900 tabular-nums">{formatKES(kpis.totalExpenditure)}</div>
          <div className="text-[11px] text-emerald-700 font-semibold tabular-nums mt-0.5">
            {kpis.budgetAbsorptionPct}% absorption
          </div>
        </div>

        <div className="bg-white rounded-xl border border-[#DCE3DE] p-3.5">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
            <span>Avg Completion</span>
            <TrendingUp className="w-3.5 h-3.5 text-emerald-700" />
          </div>
          <div className="text-xl font-bold text-[#14532D] tabular-nums">{kpis.averageCompletionPct}%</div>
          <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden mt-1">
            <div className="h-full bg-[#16A34A]" style={{ width: `${Math.min(100, kpis.averageCompletionPct)}%` }} />
          </div>
        </div>

        <div className="bg-white rounded-xl border border-[#DCE3DE] p-3.5">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
            <span>Wards Covered</span>
            <Layers className="w-3.5 h-3.5 text-[#14532D]" />
          </div>
          <div className="text-xl font-bold text-slate-900 tabular-nums">
            {kpis.wardsWithProjects} / {kpis.totalOfficialWards}
          </div>
          <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">
            {kpis.totalSpatialAssets} spatial assets
          </div>
        </div>
      </div>

      {/* Primary Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* 1. Projects by Ward */}
        <div className="bg-white rounded-xl border border-[#DCE3DE] p-4 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h4 className="text-sm font-semibold text-slate-900">Projects by Ward (All 20 Wards)</h4>
              <p className="text-[11px] text-slate-500">Click a ward bar to open its full geographic drill-down</p>
            </div>
            <select
              value={wardSortMode}
              onChange={e => setWardSortMode(e.target.value as any)}
              aria-label="Sort ward analytics"
              className="text-xs border border-[#DCE3DE] rounded-lg px-2 py-1 bg-[#F8FAF9] text-slate-700"
            >
              <option value="projects">Sort by Projects</option>
              <option value="budget">Sort by Budget</option>
              <option value="completion">Sort by Completion %</option>
            </select>
          </div>
          <div className="w-full h-[320px] min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={wardChartData} margin={{ top: 8, right: 12, left: -12, bottom: 52 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis
                  dataKey="ward"
                  angle={-38}
                  textAnchor="end"
                  interval={0}
                  height={64}
                  tick={{ fontSize: 10, fill: '#475569' }}
                />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip
                  formatter={(value: any, name: any) => [value, name]}
                  labelFormatter={(label, payload) => {
                    const row = payload?.[0]?.payload;
                    return row ? `${label} Ward (${row.subCounty})` : String(label);
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar
                  dataKey="completedCount"
                  name="Completed"
                  stackId="a"
                  fill={STATUS_COLORS.completed}
                  onClick={(data: any) => data?.ward && onSelectWard(data.subCounty, data.ward)}
                  className="cursor-pointer"
                />
                <Bar
                  dataKey="ongoingCount"
                  name="Ongoing"
                  stackId="a"
                  fill={STATUS_COLORS.ongoing}
                  onClick={(data: any) => data?.ward && onSelectWard(data.subCounty, data.ward)}
                  className="cursor-pointer"
                />
                <Bar
                  dataKey="delayedCount"
                  name="Delayed"
                  stackId="a"
                  fill={STATUS_COLORS.delayed}
                  onClick={(data: any) => data?.ward && onSelectWard(data.subCounty, data.ward)}
                  className="cursor-pointer"
                />
                <Bar
                  dataKey="pendingCount"
                  name="Pending"
                  stackId="a"
                  fill={STATUS_COLORS.pending}
                  onClick={(data: any) => data?.ward && onSelectWard(data.subCounty, data.ward)}
                  className="cursor-pointer"
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 2. Projects by Sub-County */}
        <div className="bg-white rounded-xl border border-[#DCE3DE] p-4 flex flex-col">
          <div className="mb-3">
            <h4 className="text-sm font-semibold text-slate-900">Projects &amp; Assets by Sub-County</h4>
            <p className="text-[11px] text-slate-500">Click any sub-county column to inspect its wards and projects</p>
          </div>
          <div className="w-full h-[320px] min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={subCountyChartData} margin={{ top: 8, right: 12, left: -12, bottom: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="subCounty" tick={{ fontSize: 11, fill: '#334155' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar
                  dataKey="completedCount"
                  name="Completed"
                  fill={STATUS_COLORS.completed}
                  radius={[4, 4, 0, 0]}
                  onClick={(data: any) => data?.subCounty && onSelectSubCounty(data.subCounty)}
                  className="cursor-pointer"
                />
                <Bar
                  dataKey="ongoingCount"
                  name="Ongoing"
                  fill={STATUS_COLORS.ongoing}
                  radius={[4, 4, 0, 0]}
                  onClick={(data: any) => data?.subCounty && onSelectSubCounty(data.subCounty)}
                  className="cursor-pointer"
                />
                <Bar
                  dataKey="delayedCount"
                  name="Delayed"
                  fill={STATUS_COLORS.delayed}
                  radius={[4, 4, 0, 0]}
                  onClick={(data: any) => data?.subCounty && onSelectSubCounty(data.subCounty)}
                  className="cursor-pointer"
                />
                <Bar
                  dataKey="spatialAssetsCount"
                  name="Spatial Assets"
                  fill="#0F766E"
                  radius={[4, 4, 0, 0]}
                  onClick={(data: any) => data?.subCounty && onSelectSubCounty(data.subCounty)}
                  className="cursor-pointer"
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 3. Budget Allocation & Expenditure by Ward */}
        <div className="bg-white rounded-xl border border-[#DCE3DE] p-4 flex flex-col">
          <div className="mb-3">
            <h4 className="text-sm font-semibold text-slate-900">Budget Allocation vs Expenditure by Ward (KES M)</h4>
            <p className="text-[11px] text-slate-500">Financial distribution across all 20 county wards</p>
          </div>
          <div className="w-full h-[300px] min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={wardChartData} margin={{ top: 8, right: 12, left: -8, bottom: 52 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis
                  dataKey="ward"
                  angle={-38}
                  textAnchor="end"
                  interval={0}
                  height={64}
                  tick={{ fontSize: 10, fill: '#475569' }}
                />
                <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip
                  formatter={(val: any, name: any) => [`KES ${Number(val).toFixed(2)}M`, name]}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar
                  dataKey="budgetM"
                  name="Budget Allocated (M)"
                  fill="#14532D"
                  onClick={(data: any) => data?.ward && onSelectWard(data.subCounty, data.ward)}
                  className="cursor-pointer"
                />
                <Bar
                  dataKey="spentM"
                  name="Expenditure (M)"
                  fill="#D4A72C"
                  onClick={(data: any) => data?.ward && onSelectWard(data.subCounty, data.ward)}
                  className="cursor-pointer"
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 4. Development Distribution by Sector / Category */}
        <div className="bg-white rounded-xl border border-[#DCE3DE] p-4 flex flex-col">
          <div className="mb-2">
            <h4 className="text-sm font-semibold text-slate-900">Development Distribution by Category</h4>
            <p className="text-[11px] text-slate-500">Click legend items below to toggle category visibility</p>
          </div>
          {categoryPieData.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-xs text-slate-500 min-h-[240px]">
              No categorized project allocations match the current filters.
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row items-center gap-4 flex-1">
              <div className="w-full sm:w-1/2 h-[240px] min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={visiblePieData}
                      dataKey="count"
                      nameKey="category"
                      cx="50%"
                      cy="50%"
                      innerRadius={48}
                      outerRadius={84}
                      paddingAngle={2}
                    >
                      {visiblePieData.map(entry => (
                        <Cell key={entry.category} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val: any, _name: any, props: any) => [
                        `${val} project(s) · ${formatKES(props?.payload?.budgetAllocated)}`,
                        props?.payload?.category,
                      ]}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="w-full sm:w-1/2 space-y-1.5">
                {categoryPieData.map(c => {
                  const isHidden = hiddenCategories.has(c.category);
                  return (
                    <button
                      key={c.category}
                      type="button"
                      onClick={() => toggleCategoryVisibility(c.category)}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-xs transition-opacity cursor-pointer ${
                        isHidden
                          ? 'opacity-45 bg-slate-50 border-slate-200'
                          : 'bg-[#F8FAF9] border-[#DCE3DE] hover:border-[#14532D]'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: c.color }} />
                        <span className="truncate font-medium text-slate-800">{c.category}</span>
                      </span>
                      <span className="font-bold text-[#14532D] tabular-nums shrink-0">
                        {c.count} ({c.avgCompletionPct}%)
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Ward Completion Leaderboard & Sub-County Service Delivery Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* 5. Project Completion by Ward */}
        <div className="bg-white rounded-xl border border-[#DCE3DE] p-4 space-y-3">
          <div>
            <h4 className="text-sm font-semibold text-slate-900">Project Completion Rate by Ward</h4>
            <p className="text-[11px] text-slate-500">Average physical completion percentage across mapped and unlocated projects</p>
          </div>
          <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
            {wardChartData.map(w => (
              <button
                key={`${w.subCounty}-${w.ward}`}
                type="button"
                onClick={() => onSelectWard(w.subCounty, w.ward)}
                className="w-full text-left p-2 rounded-lg hover:bg-[#F8FAF9] border border-transparent hover:border-[#DCE3DE] transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-medium text-slate-800">
                    {w.ward} <span className="text-slate-400">· {w.subCounty}</span>
                  </span>
                  <span className="font-bold text-[#14532D] tabular-nums">
                    {w.avgCompletionPct}% <span className="text-slate-400 font-normal">({w.totalProjects} proj)</span>
                  </span>
                </div>
                <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#16A34A] transition-all"
                    style={{ width: `${Math.min(100, Math.max(0, w.avgCompletionPct))}%` }}
                  />
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* 6. Geographic Service Delivery Performance */}
        <div className="bg-white rounded-xl border border-[#DCE3DE] p-4 space-y-3">
          <div>
            <h4 className="text-sm font-semibold text-slate-900">Geographic Service Delivery Performance</h4>
            <p className="text-[11px] text-slate-500">Citizen service resolution rates, facilities, and open disruptions per sub-county</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {subCountyChartData.map(sc => (
              <button
                key={sc.subCounty}
                type="button"
                onClick={() => onSelectSubCounty(sc.subCounty)}
                className="p-3 rounded-lg border border-[#DCE3DE] bg-[#F8FAF9] hover:border-[#14532D] text-left transition-colors space-y-1.5 cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#14532D]">{sc.subCounty}</span>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </div>
                <div className="grid grid-cols-2 gap-1 text-[11px] tabular-nums text-slate-600">
                  <span>Facilities: <strong className="text-slate-900">{sc.facilitiesCount}</strong></span>
                  <span>Assets: <strong className="text-slate-900">{sc.spatialAssetsCount}</strong></span>
                  <span>Service Cases: <strong className="text-slate-900">{sc.serviceCasesTotal}</strong></span>
                  <span>Open Incidents: <strong className={sc.openIncidentsCount > 0 ? 'text-rose-600' : 'text-emerald-700'}>{sc.openIncidentsCount}</strong></span>
                </div>
                <div className="text-[11px] text-slate-500 tabular-nums">
                  Resolution Rate:{' '}
                  <strong className="text-emerald-700">
                    {sc.serviceResolutionRate !== null ? `${sc.serviceResolutionRate}%` : 'No service cases logged'}
                  </strong>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 7. Departmental Activity by Location Matrix */}
      <div className="bg-white rounded-xl border border-[#DCE3DE] overflow-hidden">
        <div className="p-4 border-b border-[#DCE3DE]">
          <h4 className="text-sm font-semibold text-slate-900">Departmental Activity by Sub-County Matrix</h4>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Project allocations and spatial asset presence per County Docket across all 4 sub-counties
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F8FAF9] border-b border-[#DCE3DE] text-slate-600 text-[11px] font-semibold">
              <tr>
                <th className="py-2.5 px-4">County Docket</th>
                <th className="py-2.5 px-3 text-center">Keiyo North</th>
                <th className="py-2.5 px-3 text-center">Keiyo South</th>
                <th className="py-2.5 px-3 text-center">Marakwet East</th>
                <th className="py-2.5 px-3 text-center">Marakwet West</th>
                <th className="py-2.5 px-4 text-right">Portfolio Budget</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {intelligence.departmentLocationMatrix.map(row => (
                <tr key={row.docketId} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-4">
                    <span className="font-semibold text-slate-900 block">{row.docketName}</span>
                    <span className="text-[10px] text-slate-500">{row.abbreviation}</span>
                  </td>
                  {row.cells.map(cell => {
                    const intensity = cell.projectCount + cell.spatialAssetsCount;
                    const bgClass =
                      intensity >= 5
                        ? 'bg-emerald-100 text-emerald-950 font-semibold'
                        : intensity >= 2
                        ? 'bg-emerald-50 text-emerald-900'
                        : intensity >= 1
                        ? 'bg-amber-50/70 text-slate-800'
                        : 'text-slate-400';
                    return (
                      <td key={cell.subCounty} className="py-2 px-3 text-center">
                        <button
                          type="button"
                          onClick={() => onSelectSubCounty(cell.subCounty)}
                          className={`w-full py-1.5 px-2 rounded-md text-[11px] transition-colors cursor-pointer ${bgClass}`}
                        >
                          <div>{cell.projectCount} proj · {cell.spatialAssetsCount} assets</div>
                          {cell.budgetAllocated > 0 && (
                            <div className="text-[10px] opacity-80">{formatKES(cell.budgetAllocated)}</div>
                          )}
                        </button>
                      </td>
                    );
                  })}
                  <td className="py-2.5 px-4 text-right font-semibold text-[#14532D]">
                    {formatKESFull(row.totalBudget)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 8. Underserved / Underdeveloped Wards (Strictly Data-Derived) */}
      <div className="bg-white rounded-xl border border-[#DCE3DE] p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-[#D4A72C]" />
              <span>Low Coverage &amp; Underserved Areas ({intelligence.underservedAreas.length} Wards)</span>
            </h4>
            <p className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1">
              <Info className="w-3 h-3 shrink-0 text-slate-400" />
              <span>Identified strictly from live SQLite records where wards currently have zero projects, low budgets, or sparse mapped facilities.</span>
            </p>
          </div>
        </div>

        {intelligence.underservedAreas.length === 0 ? (
          <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
            All 20 county wards have active development coverage under the selected filters.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {intelligence.underservedAreas.map(area => {
              const wardMatch = intelligence.byWard.find(
                w => w.ward === area.ward && w.subCounty === area.subCounty
              );
              return (
                <div
                  key={`${area.subCounty}-${area.ward}`}
                  className="p-3 rounded-lg border border-amber-200/80 bg-amber-50/40 flex flex-col justify-between gap-2"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-xs text-slate-900">{area.ward} Ward</span>
                      <span className="text-[10px] font-medium text-slate-500">{area.subCounty}</span>
                    </div>
                    <p className="text-[11px] text-amber-900 mt-1">{area.gapReason}</p>
                    <div className="text-[10px] text-slate-500 tabular-nums mt-1">
                      {area.totalProjects} projects · {area.facilitiesCount} facilities · {area.spatialAssetsCount} spatial assets
                    </div>
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onSelectWard(area.subCounty, area.ward)}
                      className="flex-1 py-1 px-2 rounded bg-[#14532D] hover:bg-[#166534] text-white text-[11px] font-semibold cursor-pointer"
                    >
                      Inspect Ward
                    </button>
                    {wardMatch?.centroidLat && wardMatch?.centroidLng && onFocusMapLocation && (
                      <button
                        type="button"
                        onClick={() => onFocusMapLocation(wardMatch.centroidLat!, wardMatch.centroidLng!)}
                        className="py-1 px-2 rounded border border-[#DCE3DE] bg-white hover:bg-slate-100 text-slate-700 text-[11px] font-medium cursor-pointer"
                      >
                        Map
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
