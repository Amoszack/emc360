import React, { useMemo, useState } from 'react';
import type { GisIntelligenceResponse, GisWardAnalyticsRow, GisSubCountyAnalyticsRow } from '../../types';
import { WARDS_BY_SUBCOUNTY, formatKES, formatKESFull } from '../projects/projectConstants';
import {
  X,
  ChevronRight,
  MapPin,
  ExternalLink,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Building2,
  Activity,
  Navigation,
  Search,
  Layers,
  ShieldCheck,
} from 'lucide-react';

interface WardDrilldownPanelProps {
  isOpen: boolean;
  intelligence: GisIntelligenceResponse | null;
  selectedSubCounty: string | null;
  selectedWard: string | null;
  onSelectSubCounty: (subCounty: string | null) => void;
  onSelectWard: (subCounty: string, ward: string | null) => void;
  onViewFullProject: (projectId: string) => void;
  onFocusProjectOnMap?: (lat: number, lng: number, projectId?: string) => void;
  onClose: () => void;
}

function normalizeWardKey(raw?: string | null): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/\bward\b/g, '')
    .replace(/['’]/g, '')
    .replace(/\s*\/\s*/g, '/')
    .replace(/\s+/g, ' ')
    .replace('embulot', 'embolot')
    .trim();
}

function statusMeta(rawStatus?: string | null): {
  bucket: 'completed' | 'ongoing' | 'delayed' | 'pending' | 'cancelled';
  label: string;
  dotColor: string;
  badgeClass: string;
} {
  const s = String(rawStatus || '').toLowerCase().trim();
  if (s === 'completed' || s === 'handed_over') {
    return {
      bucket: 'completed',
      label: s.replace(/_/g, ' '),
      dotColor: '#16A34A',
      badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    };
  }
  if (s === 'delayed' || s === 'requires_intervention') {
    return {
      bucket: 'delayed',
      label: s.replace(/_/g, ' '),
      dotColor: '#DC2626',
      badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
    };
  }
  if (s === 'cancelled' || s === 'suspended') {
    return {
      bucket: 'cancelled',
      label: s.replace(/_/g, ' '),
      dotColor: '#64748B',
      badgeClass: 'bg-slate-100 text-slate-700 border-slate-300',
    };
  }
  if (s === 'planning' || s === 'submitted_for_review' || s === 'draft' || s === 'pending') {
    return {
      bucket: 'pending',
      label: s.replace(/_/g, ' '),
      dotColor: '#2563EB',
      badgeClass: 'bg-blue-50 text-blue-800 border-blue-200',
    };
  }
  return {
    bucket: 'ongoing',
    label: s ? s.replace(/_/g, ' ') : 'ongoing',
    dotColor: '#D4A72C',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  };
}

export const WardDrilldownPanel: React.FC<WardDrilldownPanelProps> = ({
  isOpen,
  intelligence,
  selectedSubCounty,
  selectedWard,
  onSelectSubCounty,
  onSelectWard,
  onViewFullProject,
  onFocusProjectOnMap,
  onClose,
}) => {
  const [projectStatusFilter, setProjectStatusFilter] = useState<'all' | 'completed' | 'ongoing' | 'delayed' | 'pending' | 'cancelled'>('all');
  const [localSearch, setLocalSearch] = useState('');

  const wardSummary: GisWardAnalyticsRow | null = useMemo(() => {
    if (!intelligence || !selectedWard) return null;
    const key = normalizeWardKey(selectedWard);
    return (
      intelligence.byWard.find(
        w =>
          normalizeWardKey(w.ward) === key &&
          (!selectedSubCounty || w.subCounty === selectedSubCounty)
      ) ||
      intelligence.byWard.find(w => normalizeWardKey(w.ward) === key) ||
      null
    );
  }, [intelligence, selectedWard, selectedSubCounty]);

  const effectiveSubCounty = selectedSubCounty || wardSummary?.subCounty || null;

  const subCountySummary: GisSubCountyAnalyticsRow | null = useMemo(() => {
    if (!intelligence || !effectiveSubCounty) return null;
    return intelligence.bySubCounty.find(sc => sc.subCounty === effectiveSubCounty) || null;
  }, [intelligence, effectiveSubCounty]);

  const wardsInSubCounty = useMemo(() => {
    if (!intelligence || !effectiveSubCounty) return [] as GisWardAnalyticsRow[];
    const rows = intelligence.byWard.filter(w => w.subCounty === effectiveSubCounty);
    if (rows.length > 0) return rows;
    return (WARDS_BY_SUBCOUNTY[effectiveSubCounty] || []).map(w => ({
      ward: w,
      subCounty: effectiveSubCounty,
      centroidLat: null,
      centroidLng: null,
      totalProjects: 0,
      mappedProjects: 0,
      completedCount: 0,
      ongoingCount: 0,
      delayedCount: 0,
      pendingCount: 0,
      cancelledCount: 0,
      budgetAllocated: 0,
      expenditureToDate: 0,
      avgCompletionPct: 0,
      spatialAssetsCount: 0,
      facilitiesCount: 0,
      openIncidentsCount: 0,
      categoriesBreakdown: {},
      serviceCasesTotal: 0,
      serviceCasesResolved: 0,
      serviceResolutionRate: null,
    }));
  }, [intelligence, effectiveSubCounty]);

  const scopedProjects = useMemo(() => {
    if (!intelligence) return [];
    const targetWardKey = selectedWard ? normalizeWardKey(selectedWard) : null;
    return (intelligence.projects || []).filter(p => {
      if (effectiveSubCounty && p.sub_county !== effectiveSubCounty) return false;
      if (targetWardKey && normalizeWardKey(p.ward) !== targetWardKey) return false;
      if (projectStatusFilter !== 'all' && statusMeta(p.status).bucket !== projectStatusFilter) return false;
      if (localSearch.trim()) {
        const q = localSearch.toLowerCase();
        return (
          String(p.title || '').toLowerCase().includes(q) ||
          String(p.project_code || '').toLowerCase().includes(q) ||
          String(p.category || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [intelligence, effectiveSubCounty, selectedWard, projectStatusFilter, localSearch]);

  const scopedFacilities = useMemo(() => {
    if (!intelligence) return [];
    const targetWardKey = selectedWard ? normalizeWardKey(selectedWard) : null;
    return (intelligence.facilities || []).filter(f => {
      if (effectiveSubCounty && f.subCounty !== effectiveSubCounty) return false;
      if (targetWardKey && normalizeWardKey(f.ward) !== targetWardKey) return false;
      return true;
    });
  }, [intelligence, effectiveSubCounty, selectedWard]);

  const scopedActivities = useMemo(() => {
    if (!intelligence) return [];
    const targetWardKey = selectedWard ? normalizeWardKey(selectedWard) : null;
    return (intelligence.recentActivities || [])
      .filter(act => {
        if (effectiveSubCounty && act.subCounty !== effectiveSubCounty) return false;
        if (targetWardKey && normalizeWardKey(act.ward) !== targetWardKey) return false;
        return true;
      })
      .slice(0, 8);
  }, [intelligence, effectiveSubCounty, selectedWard]);

  if (!isOpen) return null;

  const activeMetrics = selectedWard && wardSummary
    ? {
        title: `${wardSummary.ward} Ward`,
        subtitle: `${wardSummary.subCounty} Sub-County`,
        totalProjects: wardSummary.totalProjects,
        mappedProjects: wardSummary.mappedProjects,
        completedCount: wardSummary.completedCount,
        ongoingCount: wardSummary.ongoingCount,
        delayedCount: wardSummary.delayedCount,
        pendingCount: wardSummary.pendingCount,
        cancelledCount: wardSummary.cancelledCount,
        budgetAllocated: wardSummary.budgetAllocated,
        expenditureToDate: wardSummary.expenditureToDate,
        avgCompletionPct: wardSummary.avgCompletionPct,
        facilitiesCount: wardSummary.facilitiesCount,
        spatialAssetsCount: wardSummary.spatialAssetsCount,
        openIncidentsCount: wardSummary.openIncidentsCount,
        categoriesBreakdown: wardSummary.categoriesBreakdown,
      }
    : subCountySummary
    ? {
        title: `${subCountySummary.subCounty} Sub-County`,
        subtitle: `${subCountySummary.wardsCount} Official Wards · ${subCountySummary.wardsWithProjects} Active`,
        totalProjects: subCountySummary.totalProjects,
        mappedProjects: subCountySummary.mappedProjects,
        completedCount: subCountySummary.completedCount,
        ongoingCount: subCountySummary.ongoingCount,
        delayedCount: subCountySummary.delayedCount,
        pendingCount: subCountySummary.pendingCount,
        cancelledCount: subCountySummary.cancelledCount,
        budgetAllocated: subCountySummary.budgetAllocated,
        expenditureToDate: subCountySummary.expenditureToDate,
        avgCompletionPct: subCountySummary.avgCompletionPct,
        facilitiesCount: subCountySummary.facilitiesCount,
        spatialAssetsCount: subCountySummary.spatialAssetsCount,
        openIncidentsCount: subCountySummary.openIncidentsCount,
        categoriesBreakdown: {} as Record<string, number>,
      }
    : null;

  return (
    <div
      className="fixed inset-0 z-[9150] bg-black/55 backdrop-blur-xs flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Jurisdiction Geographic Intelligence Drawer"
    >
      <div className="w-full sm:max-w-xl md:max-w-2xl h-full bg-[#F3F5F4] text-slate-900 shadow-2xl border-l border-[#DCE3DE] flex flex-col overflow-hidden">
        {/* Executive Header & Interactive Breadcrumb */}
        <div className="bg-[#071E10] text-white px-4 sm:px-5 py-3.5 border-b border-[#14532D] shrink-0 space-y-2">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1 text-[11px] text-emerald-200/80">
                <button
                  type="button"
                  onClick={() => {
                    onSelectSubCounty(null);
                    onClose();
                  }}
                  className="hover:text-[#D4A72C] transition-colors cursor-pointer"
                >
                  County (028)
                </button>
                {effectiveSubCounty && (
                  <>
                    <ChevronRight className="w-3 h-3 text-emerald-400/60 shrink-0" />
                    <button
                      type="button"
                      onClick={() => onSelectWard(effectiveSubCounty, null)}
                      className={`transition-colors cursor-pointer ${
                        !selectedWard ? 'text-[#D4A72C] font-semibold' : 'hover:text-white'
                      }`}
                    >
                      {effectiveSubCounty}
                    </button>
                  </>
                )}
                {selectedWard && (
                  <>
                    <ChevronRight className="w-3 h-3 text-emerald-400/60 shrink-0" />
                    <span className="text-[#D4A72C] font-semibold truncate">{selectedWard} Ward</span>
                  </>
                )}
              </div>

              <h3 className="text-base sm:text-lg font-semibold tracking-tight text-white mt-0.5 truncate">
                {activeMetrics?.title || 'County Jurisdiction Intelligence'}
              </h3>
              <p className="text-xs text-emerald-200/80">
                {activeMetrics?.subtitle || 'Select a sub-county or ward to explore projects, budgets & infrastructure'}
              </p>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close drill-down panel"
              className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Drill-Down Content */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* Sub-County / Ward KPI Summary Strip */}
          {activeMetrics && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="bg-white rounded-xl border border-[#DCE3DE] p-3">
                <span className="text-[11px] font-medium text-slate-500 block">Projects</span>
                <span className="text-xl font-bold text-[#14532D] tabular-nums">{activeMetrics.totalProjects}</span>
                <span className="text-[11px] text-slate-500 block tabular-nums">
                  {activeMetrics.mappedProjects} mapped on GIS
                </span>
              </div>

              <div className="bg-white rounded-xl border border-[#DCE3DE] p-3">
                <span className="text-[11px] font-medium text-slate-500 block">Avg Completion</span>
                <span className="text-xl font-bold text-emerald-700 tabular-nums">
                  {activeMetrics.avgCompletionPct}%
                </span>
                <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden mt-1">
                  <div
                    className="h-full bg-[#16A34A]"
                    style={{ width: `${Math.min(100, Math.max(0, activeMetrics.avgCompletionPct))}%` }}
                  />
                </div>
              </div>

              <div className="bg-white rounded-xl border border-[#DCE3DE] p-3">
                <span className="text-[11px] font-medium text-slate-500 block">Budget Allocated</span>
                <span className="text-base sm:text-lg font-bold text-slate-900 tabular-nums block">
                  {formatKES(activeMetrics.budgetAllocated)}
                </span>
                <span className="text-[11px] text-slate-500 tabular-nums">
                  Spent: {formatKES(activeMetrics.expenditureToDate)}
                </span>
              </div>

              <div className="bg-white rounded-xl border border-[#DCE3DE] p-3">
                <span className="text-[11px] font-medium text-slate-500 block">Assets &amp; Facilities</span>
                <span className="text-xl font-bold text-slate-900 tabular-nums">
                  {activeMetrics.facilitiesCount + activeMetrics.spatialAssetsCount}
                </span>
                <span className="text-[11px] text-slate-500 tabular-nums">
                  {activeMetrics.openIncidentsCount} open incident{activeMetrics.openIncidentsCount === 1 ? '' : 's'}
                </span>
              </div>
            </div>
          )}

          {/* Status Distribution Breakdown */}
          {activeMetrics && (
            <div className="bg-white rounded-xl border border-[#DCE3DE] p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-800">Project Status Distribution</span>
                <span className="text-[11px] text-slate-500 tabular-nums">
                  Click any status below to filter list
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 text-center">
                {(
                  [
                    { key: 'completed', label: 'Completed', count: activeMetrics.completedCount, dot: '#16A34A' },
                    { key: 'ongoing', label: 'Ongoing', count: activeMetrics.ongoingCount, dot: '#D4A72C' },
                    { key: 'delayed', label: 'Delayed', count: activeMetrics.delayedCount, dot: '#DC2626' },
                    { key: 'pending', label: 'Pending', count: activeMetrics.pendingCount, dot: '#2563EB' },
                    { key: 'cancelled', label: 'Cancelled', count: activeMetrics.cancelledCount, dot: '#64748B' },
                  ] as const
                ).map(item => {
                  const active = projectStatusFilter === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setProjectStatusFilter(prev => (prev === item.key ? 'all' : item.key))}
                      className={`p-2 rounded-lg border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#14532D] text-white border-[#14532D]'
                          : 'bg-[#F8FAF9] hover:bg-slate-100 border-[#DCE3DE] text-slate-800'
                      }`}
                    >
                      <div className="flex items-center justify-center gap-1 mb-0.5">
                        <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: item.dot }} />
                        <span className="text-sm font-bold tabular-nums">{item.count}</span>
                      </div>
                      <span className={`text-[10px] block truncate ${active ? 'text-emerald-100' : 'text-slate-500'}`}>
                        {item.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Development Categories inside Ward */}
          {selectedWard && wardSummary && Object.keys(wardSummary.categoriesBreakdown || {}).length > 0 && (
            <div className="bg-white rounded-xl border border-[#DCE3DE] p-3.5">
              <span className="text-xs font-semibold text-slate-800 block mb-2">
                Development Categories in {wardSummary.ward}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {Object.entries(wardSummary.categoriesBreakdown).map(([cat, count]) => (
                  <span
                    key={cat}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#F3F5F4] border border-[#DCE3DE] text-xs font-medium text-slate-800 tabular-nums"
                  >
                    <span>{cat}</span>
                    <span className="font-bold text-[#14532D]">{count}</span>
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Sub-County Wards Drill-Down Selector (when viewing Sub-County level) */}
          {!selectedWard && effectiveSubCounty && wardsInSubCounty.length > 0 && (
            <div className="bg-white rounded-xl border border-[#DCE3DE] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-semibold text-slate-800">
                  Wards in {effectiveSubCounty} ({wardsInSubCounty.length})
                </h4>
                <span className="text-[11px] text-slate-500">Select a ward to drill down</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {wardsInSubCounty.map(w => (
                  <button
                    key={w.ward}
                    type="button"
                    onClick={() => onSelectWard(w.subCounty, w.ward)}
                    className="p-2.5 rounded-lg border border-[#DCE3DE] hover:border-[#14532D] bg-[#F8FAF9] hover:bg-emerald-50/40 text-left transition-colors flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-xs text-slate-900 truncate">{w.ward} Ward</div>
                      <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                        {w.totalProjects} project{w.totalProjects === 1 ? '' : 's'} · {formatKES(w.budgetAllocated)}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-xs font-bold text-[#14532D] tabular-nums">{w.avgCompletionPct}%</span>
                      <ChevronRight className="w-4 h-4 text-slate-400" />
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Projects in Selected Jurisdiction */}
          <div className="bg-white rounded-xl border border-[#DCE3DE] p-3.5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h4 className="text-xs font-semibold text-slate-800 tabular-nums">
                Projects in {selectedWard ? `${selectedWard} Ward` : effectiveSubCounty || 'County'} ({scopedProjects.length})
              </h4>
              <div className="relative w-full sm:w-52">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                <input
                  type="text"
                  value={localSearch}
                  onChange={e => setLocalSearch(e.target.value)}
                  placeholder="Filter projects..."
                  className="w-full pl-8 pr-2.5 py-1.5 text-xs border border-[#DCE3DE] rounded-lg bg-[#F8FAF9] focus:outline-hidden focus:border-[#14532D]"
                />
              </div>
            </div>

            {scopedProjects.length === 0 ? (
              <div className="p-6 text-center bg-[#F8FAF9] rounded-lg border border-dashed border-[#DCE3DE] text-xs text-slate-500">
                No projects match the active criteria in this jurisdiction.
              </div>
            ) : (
              <div className="space-y-2.5">
                {scopedProjects.map(p => {
                  const st = statusMeta(p.status);
                  const pct = Number(p.progress_percentage) || 0;
                  const budget = Number(p.budget_allocated) || 0;
                  const spent = Number(p.expenditure_to_date) || 0;
                  const hasCoords = typeof p.latitude === 'number' && typeof p.longitude === 'number';
                  return (
                    <div
                      key={p.id}
                      className="p-3 rounded-lg border border-[#DCE3DE] bg-[#F8FAF9] hover:border-[#14532D]/50 transition-colors space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-[11px] tabular-nums">
                            <span className="font-semibold text-[#14532D]">{p.project_code}</span>
                            {p.docket_abbreviation && (
                              <>
                                <span className="text-slate-300">·</span>
                                <span className="text-slate-600 font-medium">{p.docket_abbreviation}</span>
                              </>
                            )}
                            <span className="text-slate-300">·</span>
                            <span className="text-slate-500">{p.ward} Ward</span>
                          </div>
                          <h5 className="text-xs sm:text-sm font-semibold text-slate-900 leading-snug mt-0.5">
                            {p.title}
                          </h5>
                        </div>

                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-semibold capitalize shrink-0 ${st.badgeClass}`}
                        >
                          <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: st.dotColor }} />
                          {st.label}
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 text-[11px] tabular-nums">
                        <div>
                          <span className="text-slate-500 block text-[10px]">Budget</span>
                          <span className="font-semibold text-slate-900">{formatKES(budget)}</span>
                        </div>
                        <div>
                          <span className="text-slate-500 block text-[10px]">Amount Spent</span>
                          <span className="font-semibold text-slate-900">{formatKES(spent)}</span>
                        </div>
                        <div>
                          <span className="text-slate-500 block text-[10px]">Completion</span>
                          <span className="font-bold text-emerald-700">{pct}%</span>
                        </div>
                      </div>

                      <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                        <div
                          className="h-full transition-all"
                          style={{
                            width: `${Math.min(100, Math.max(0, pct))}%`,
                            backgroundColor: st.dotColor,
                          }}
                        />
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px]">
                        <span className="text-slate-500 truncate">
                          {p.category || 'Development Project'}
                          {p.responsible_officer_name ? ` · Officer: ${p.responsible_officer_name}` : ''}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {hasCoords && onFocusProjectOnMap && (
                            <button
                              type="button"
                              onClick={() => {
                                onFocusProjectOnMap(p.latitude, p.longitude, p.id);
                                onClose();
                              }}
                              className="px-2 py-1 rounded border border-[#DCE3DE] bg-white hover:bg-slate-100 text-slate-700 font-medium flex items-center gap-1 cursor-pointer"
                            >
                              <Navigation className="w-3 h-3 text-[#14532D]" />
                              <span>Locate</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onViewFullProject(p.id)}
                            className="px-2.5 py-1 rounded bg-[#14532D] hover:bg-[#166534] text-white font-semibold flex items-center gap-1 cursor-pointer"
                          >
                            <ExternalLink className="w-3 h-3 text-[#D4A72C]" />
                            <span>View Full Project</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Infrastructure & County Facilities in Jurisdiction */}
          <div className="bg-white rounded-xl border border-[#DCE3DE] p-3.5 space-y-2.5">
            <h4 className="text-xs font-semibold text-slate-800 flex items-center gap-1.5 tabular-nums">
              <Building2 className="w-4 h-4 text-[#14532D]" />
              <span>Infrastructure &amp; County Facilities ({scopedFacilities.length})</span>
            </h4>
            {scopedFacilities.length === 0 ? (
              <p className="text-xs text-slate-500">
                No registered county facilities recorded in this ward under current filters.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {scopedFacilities.map(fac => (
                  <div
                    key={fac.id}
                    className="p-2.5 rounded-lg border border-[#DCE3DE] bg-[#F8FAF9] flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 truncate">{fac.name}</div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {fac.type} · {fac.ward}
                      </div>
                    </div>
                    {typeof fac.latitude === 'number' && typeof fac.longitude === 'number' && onFocusProjectOnMap && (
                      <button
                        type="button"
                        onClick={() => {
                          onFocusProjectOnMap(fac.latitude!, fac.longitude!);
                          onClose();
                        }}
                        title="Focus facility on map"
                        className="p-1.5 rounded border border-[#DCE3DE] bg-white hover:bg-emerald-50 text-[#14532D] shrink-0 cursor-pointer"
                      >
                        <MapPin className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Recent Ward / Sub-County Activities */}
          <div className="bg-white rounded-xl border border-[#DCE3DE] p-3.5 space-y-2.5">
            <h4 className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
              <Activity className="w-4 h-4 text-[#D4A72C]" />
              <span>Recent Field &amp; Service Activities ({scopedActivities.length})</span>
            </h4>
            {scopedActivities.length === 0 ? (
              <p className="text-xs text-slate-500">No recent inspections, progress updates, or incident logs recorded here.</p>
            ) : (
              <div className="space-y-2">
                {scopedActivities.map(act => (
                  <div
                    key={`${act.type}-${act.id}`}
                    className="p-2.5 rounded-lg border border-[#DCE3DE] bg-[#F8FAF9] text-xs space-y-0.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900 flex items-center gap-1.5">
                        {act.type === 'inspection' ? (
                          <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                        ) : act.type === 'incident' ? (
                          <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                        ) : (
                          <Clock className="w-3.5 h-3.5 text-[#D4A72C] shrink-0" />
                        )}
                        <span className="truncate">{act.title}</span>
                      </span>
                      <span className="text-[10px] text-slate-400 tabular-nums shrink-0">
                        {act.timestamp ? String(act.timestamp).slice(0, 10) : ''}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600">{act.description}</p>
                    <div className="text-[10px] text-slate-400">
                      {act.ward} Ward{act.actorName ? ` · ${act.actorName}` : ''}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
