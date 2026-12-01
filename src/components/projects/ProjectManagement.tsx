import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../lib/api';
import type {
  Project,
  Docket,
  ProjectCategoryConfig,
  ProjectDashboardAnalytics,
} from '../../types';
import { StatusBadge } from '../common/StatusBadge';
import { EmptyState } from '../common/EmptyState';
import { ProjectAnalyticsDashboard } from './ProjectAnalyticsDashboard';
import { ProjectRegistrationForm } from './ProjectRegistrationForm';
import { ProjectDetailWorkspace } from './ProjectDetailWorkspace';
import {
  ProjectInspectionsView,
  FieldProgressUpdatesView,
  ProjectDocumentsGalleryView,
  ContractorsRegistryView,
  ProjectFinancialTrackingView,
  ProjectReportsView,
  ProjectCategoryManagerModal,
} from './ProjectSubModules';
import {
  WARDS_BY_SUBCOUNTY,
  ALL_SUBCOUNTIES,
  ALL_LIFECYCLE_STATUSES,
  ProjectModuleView,
  formatKESFull,
  exportRowsToCsv,
} from './projectConstants';
import {
  Briefcase,
  PlusCircle,
  Search,
  MapPin,
  AlertTriangle,
  RotateCcw,
  BarChart3,
  Camera,
  FileText,
  ClipboardCheck,
  Building2,
  Coins,
  FileBarChart2,
  TrendingUp,
  Layers,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  ListChecks,
} from 'lucide-react';

interface ProjectManagementProps {
  initialCreate?: boolean;
  selectedProjectId?: string | null;
  initialView?: ProjectModuleView;
  onViewChange?: (view: ProjectModuleView) => void;
}

const ALL_MODULE_TABS: Array<{
  id: ProjectModuleView;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  fieldAllowed?: boolean;
  hideForField?: boolean;
}> = [
  { id: 'dashboard', label: 'Project Dashboard', icon: BarChart3 },
  { id: 'register', label: 'Register New Project', icon: PlusCircle, hideForField: true },
  { id: 'all', label: 'All Projects', icon: ListChecks, fieldAllowed: true },
  { id: 'ongoing', label: 'Ongoing Projects', icon: TrendingUp },
  { id: 'completed', label: 'Completed Projects', icon: CheckCircle2 },
  { id: 'delayed', label: 'Delayed Projects', icon: AlertTriangle },
  { id: 'inspections', label: 'Project Inspections', icon: ClipboardCheck, fieldAllowed: true },
  { id: 'progress', label: 'Field Progress Updates', icon: Clock, fieldAllowed: true },
  { id: 'documents', label: 'Documents & Photos', icon: FileText, fieldAllowed: true },
  { id: 'contractors', label: 'Contractors & Agencies', icon: Building2, hideForField: true },
  { id: 'financials', label: 'Financial Tracking', icon: Coins, hideForField: true },
  { id: 'reports', label: 'Project Reports', icon: FileBarChart2, hideForField: true },
];

export const ProjectManagement: React.FC<ProjectManagementProps> = ({
  initialCreate = false,
  selectedProjectId: initialSelectedId = null,
  initialView = 'dashboard',
  onViewChange,
}) => {
  const { user, hasRole } = useAuth();
  const isFieldOnly = hasRole('field_officer', 'field_inspector', 'engineer');
  const isDocketScoped = Boolean(
    user?.docket_id &&
      [
        'cecm',
        'chief_officer',
        'docket_admin',
        'dept_officer',
        'project_manager',
        'sub_county_officer',
        'ward_officer',
        'field_officer',
        'field_inspector',
        'engineer',
      ].includes(user.role)
  );
  const canRegister = hasRole(
    'governor',
    'deputy_governor',
    'cecm',
    'chief_officer',
    'docket_admin',
    'project_manager',
    'dept_officer',
    'sys_admin'
  );
  const canConfigureCategories = hasRole(
    'governor',
    'deputy_governor',
    'cecm',
    'chief_officer',
    'docket_admin',
    'sys_admin'
  );

  const sanitizedInitialView: ProjectModuleView =
    initialCreate && canRegister
      ? 'register'
      : isFieldOnly && ['register', 'contractors', 'financials', 'reports'].includes(initialView)
      ? 'all'
      : initialView;

  const [activeView, setActiveView] = useState<ProjectModuleView>(sanitizedInitialView);
  const [projects, setProjects] = useState<Project[]>([]);
  const [baselineProjects, setBaselineProjects] = useState<Project[]>([]);
  const [dockets, setDockets] = useState<Docket[]>([]);
  const [categories, setCategories] = useState<ProjectCategoryConfig[]>([]);
  const [docketStaff, setDocketStaff] = useState<any[]>([]);
  const [analytics, setAnalytics] = useState<ProjectDashboardAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [showAnalytics, setShowAnalytics] = useState(true);

  // 6 Unified Filters + Search
  const [search, setSearch] = useState('');
  const [selectedDocket, setSelectedDocket] = useState(
    isDocketScoped && user?.docket_id ? user.docket_id : 'all'
  );
  const [selectedSubCounty, setSelectedSubCounty] = useState('all');
  const [selectedWard, setSelectedWard] = useState('all');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [selectedFY, setSelectedFY] = useState('all');

  // Detail & Modal state
  const [activeProject, setActiveProject] = useState<Project | null>(null);
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (initialCreate && canRegister) {
      setActiveView('register');
      setActiveProject(null);
      return;
    }
    const nextView =
      isFieldOnly && ['register', 'contractors', 'financials', 'reports'].includes(initialView)
        ? 'all'
        : initialView;
    setActiveView(nextView);
    if (!initialSelectedId) {
      setActiveProject(null);
    }
  }, [initialView, initialCreate, isFieldOnly, canRegister]);

  const effectiveDocketId = isDocketScoped && user?.docket_id ? user.docket_id : selectedDocket;

  const handleSwitchView = (view: ProjectModuleView) => {
    if (isFieldOnly && ['register', 'contractors', 'financials', 'reports'].includes(view)) {
      return;
    }
    setActiveProject(null);
    setActiveView(view);
    if (onViewChange) onViewChange(view);
  };

  const handleResetFilters = () => {
    setSelectedDocket(isDocketScoped && user?.docket_id ? user.docket_id : 'all');
    setSelectedSubCounty('all');
    setSelectedWard('all');
    setSelectedCategory('all');
    setSelectedStatus('all');
    setSelectedFY('all');
    setSearch('');
  };

  const loadCategoriesAndStaff = async () => {
    try {
      const catDocket = effectiveDocketId !== 'all' ? effectiveDocketId : undefined;
      const cats = await api.getProjectCategories(catDocket);
      setCategories(cats || []);
      if (!isFieldOnly && (effectiveDocketId !== 'all' || user?.docket_id)) {
        const staffRes = await api
          .getDepartmentalUsers(effectiveDocketId !== 'all' ? effectiveDocketId : user!.docket_id!)
          .catch(() => null);
        setDocketStaff(staffRes?.staff || []);
      }
    } catch {
      // non-fatal
    }
  };

  const loadProjectsAndAnalytics = async () => {
    try {
      setLoading(true);
      const isFiltered =
        effectiveDocketId !== 'all' ||
        selectedSubCounty !== 'all' ||
        selectedWard !== 'all' ||
        selectedCategory !== 'all' ||
        selectedStatus !== 'all' ||
        selectedFY !== 'all' ||
        Boolean(search.trim());

      const [projRes, dockRes, analyticsRes, baseRes] = await Promise.allSettled([
        api.getProjects({
          docketId: effectiveDocketId,
          subCounty: selectedSubCounty,
          ward: selectedWard !== 'all' ? selectedWard : undefined,
          category: selectedCategory !== 'all' ? selectedCategory : undefined,
          status: selectedStatus,
          financialYear: selectedFY,
          search: search.trim() || undefined,
        }),
        api.getDockets(),
        api.getProjectDashboardAnalytics({
          docketId: effectiveDocketId,
          subCounty: selectedSubCounty,
          ward: selectedWard !== 'all' ? selectedWard : undefined,
          category: selectedCategory !== 'all' ? selectedCategory : undefined,
          financialYear: selectedFY,
        }),
        isFiltered
          ? api.getProjects({ docketId: isDocketScoped && user?.docket_id ? user.docket_id : 'all' })
          : Promise.resolve(null),
      ]);

      if (projRes.status === 'fulfilled') {
        const rows = projRes.value || [];
        setProjects(rows);
        if (!isFiltered || baseRes.status !== 'fulfilled' || !baseRes.value) {
          setBaselineProjects(rows);
        }
      }
      if (baseRes.status === 'fulfilled' && baseRes.value) {
        setBaselineProjects(baseRes.value);
      }
      if (dockRes.status === 'fulfilled') {
        setDockets(dockRes.value || []);
      }
      if (analyticsRes.status === 'fulfilled') {
        setAnalytics(analyticsRes.value);
      }
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || 'Failed to load county projects.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProjectsAndAnalytics();
  }, [
    effectiveDocketId,
    selectedSubCounty,
    selectedWard,
    selectedCategory,
    selectedStatus,
    selectedFY,
    search,
  ]);

  useEffect(() => {
    loadCategoriesAndStaff();
  }, [effectiveDocketId]);

  const openProjectById = async (projectId: string) => {
    try {
      const detail = await api.getProject(projectId);
      setActiveProject(detail);
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || 'Unable to load project workspace.' });
    }
  };

  useEffect(() => {
    if (initialSelectedId) {
      openProjectById(initialSelectedId);
    }
  }, [initialSelectedId]);

  // View-scoped project rows for Ongoing / Completed / Delayed list tabs
  const displayedProjects = useMemo(() => {
    if (activeView === 'ongoing') {
      return projects.filter(p => ['ongoing', 'under_inspection'].includes(p.status));
    }
    if (activeView === 'completed') {
      return projects.filter(p => ['completed', 'handed_over'].includes(p.status));
    }
    if (activeView === 'delayed') {
      return projects.filter(p => ['delayed', 'requires_intervention', 'suspended'].includes(p.status));
    }
    return projects;
  }, [projects, activeView]);

  const availableWards = useMemo(() => {
    if (selectedSubCounty !== 'all' && WARDS_BY_SUBCOUNTY[selectedSubCounty]) {
      return WARDS_BY_SUBCOUNTY[selectedSubCounty];
    }
    return Array.from(new Set(Object.values(WARDS_BY_SUBCOUNTY).flat()));
  }, [selectedSubCounty]);

  const distinctCategoryNames = useMemo(() => {
    const set = new Set<string>();
    categories.forEach(c => {
      if (c.category_name) set.add(c.category_name);
    });
    baselineProjects.forEach(p => {
      if (p.project_category) set.add(p.project_category);
    });
    return Array.from(set).sort();
  }, [categories, baselineProjects]);

  const visibleTabs = useMemo(() => {
    return ALL_MODULE_TABS.filter(tab => {
      if (isFieldOnly) return Boolean(tab.fieldAllowed);
      if (tab.id === 'register' && !canRegister) return false;
      return true;
    });
  }, [isFieldOnly, canRegister]);

  const currentDocketTitle = useMemo(() => {
    if (effectiveDocketId !== 'all') {
      const match = dockets.find(d => d.id === effectiveDocketId);
      if (match) return match.name;
    }
    return user?.docket_name || 'All County Ministerial Dockets';
  }, [effectiveDocketId, dockets, user?.docket_name]);

  const hasActiveFilters =
    (!isDocketScoped && selectedDocket !== 'all') ||
    selectedSubCounty !== 'all' ||
    selectedWard !== 'all' ||
    selectedCategory !== 'all' ||
    selectedStatus !== 'all' ||
    selectedFY !== 'all' ||
    Boolean(search.trim());

  const renderFilterAndLedger = (sectionHeading: string, showStatusFilter = true) => (
    <div className="space-y-4">
      {/* 6-Filter Bar & Export */}
      <div className="bg-white rounded-xl border border-[#DCE3DE] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[#14532D]">{sectionHeading}</h3>
            <p className="text-xs text-[#52665A] tabular-nums">
              {displayedProjects.length} matching records · {currentDocketTitle}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#14532D] hover:bg-[#F3F5F4] rounded-lg border border-[#DCE3DE] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Filters</span>
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                exportRowsToCsv(
                  `emc360_projects_${activeView}.csv`,
                  [
                    'Project Code',
                    'Title',
                    'Docket',
                    'Category',
                    'Sub-County',
                    'Ward',
                    'FY',
                    'Status',
                    'Verified %',
                    'Reported %',
                    ...(isFieldOnly ? [] : ['Budget (KES)', 'Actual Spend (KES)']),
                  ],
                  displayedProjects.map(p => [
                    p.project_code,
                    p.title,
                    p.docket_abbreviation || p.docket_id,
                    p.project_category || '',
                    p.sub_county,
                    p.ward,
                    p.financial_year,
                    p.status,
                    p.verified_progress_percentage ?? p.progress_percentage,
                    p.progress_percentage,
                    ...(isFieldOnly ? [] : [p.budget_allocated, p.expenditure_to_date]),
                  ])
                )
              }
              className="flex items-center gap-1.5 px-3 py-1.5 bg-[#F3F5F4] hover:bg-slate-200 border border-[#DCE3DE] rounded-lg text-xs font-semibold text-[#24332B] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 text-xs">
          {/* 1. Search */}
          <div className="relative lg:col-span-2">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search code, title, contractor, or locality..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 border border-[#DCE3DE] rounded-lg bg-white"
            />
          </div>

          {/* 2. Docket (when not docket-locked) */}
          {!isDocketScoped && (
            <select
              value={selectedDocket}
              onChange={e => {
                setSelectedDocket(e.target.value);
                setSelectedCategory('all');
              }}
              className="px-2.5 py-1.5 border border-[#DCE3DE] rounded-lg bg-white text-[#24332B]"
            >
              <option value="all">All 10 Dockets</option>
              {dockets.map(d => (
                <option key={d.id} value={d.id}>
                  {d.abbreviation} — {d.name}
                </option>
              ))}
            </select>
          )}

          {/* 3. Sub-County */}
          <select
            value={selectedSubCounty}
            onChange={e => {
              setSelectedSubCounty(e.target.value);
              setSelectedWard('all');
            }}
            className="px-2.5 py-1.5 border border-[#DCE3DE] rounded-lg bg-white text-[#24332B]"
          >
            <option value="all">All 4 Sub-Counties</option>
            {ALL_SUBCOUNTIES.map(sc => (
              <option key={sc} value={sc}>
                {sc}
              </option>
            ))}
          </select>

          {/* 4. Ward */}
          <select
            value={selectedWard}
            onChange={e => setSelectedWard(e.target.value)}
            className="px-2.5 py-1.5 border border-[#DCE3DE] rounded-lg bg-white text-[#24332B]"
          >
            <option value="all">All Wards</option>
            {availableWards.map(w => (
              <option key={w} value={w}>
                {w} Ward
              </option>
            ))}
          </select>

          {/* 5. Category */}
          <select
            value={selectedCategory}
            onChange={e => setSelectedCategory(e.target.value)}
            className="px-2.5 py-1.5 border border-[#DCE3DE] rounded-lg bg-white text-[#24332B]"
          >
            <option value="all">All Categories</option>
            {distinctCategoryNames.map(c => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          {/* 6. Status / FY */}
          <div className="flex gap-2">
            {showStatusFilter && (
              <select
                value={selectedStatus}
                onChange={e => setSelectedStatus(e.target.value)}
                className="flex-1 min-w-0 px-2 py-1.5 border border-[#DCE3DE] rounded-lg bg-white text-[#24332B]"
              >
                <option value="all">All Statuses</option>
                {ALL_LIFECYCLE_STATUSES.map(st => (
                  <option key={st.key} value={st.key}>
                    {st.label}
                  </option>
                ))}
              </select>
            )}
            <select
              value={selectedFY}
              onChange={e => setSelectedFY(e.target.value)}
              className="w-28 px-2 py-1.5 border border-[#DCE3DE] rounded-lg bg-white text-[#24332B]"
            >
              <option value="all">All FYs</option>
              <option value="2025/2026">2025/2026</option>
              <option value="2024/2025">2024/2025</option>
              <option value="2023/2024">2023/2024</option>
            </select>
          </div>
        </div>
      </div>

      {/* Unified Projects Table */}
      <div className="bg-white rounded-xl border border-[#DCE3DE] overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-xs text-[#52665A]">
            Synchronizing county project tracking registry...
          </div>
        ) : displayedProjects.length === 0 ? (
          <div className="p-8">
            <EmptyState
              title="No Projects Found"
              description="No county projects match your active filters or current docket scope."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F3F5F4] border-b border-[#DCE3DE] text-[#52665A] uppercase text-[10px] font-semibold tracking-wider">
                <tr>
                  <th className="py-3 px-4">Code &amp; Project Title</th>
                  <th className="py-3 px-4">Category &amp; Docket</th>
                  <th className="py-3 px-4">Jurisdiction</th>
                  <th className="py-3 px-4">Verified Progress</th>
                  {!isFieldOnly && <th className="py-3 px-4 text-right">Budget &amp; Spend</th>}
                  <th className="py-3 px-4">Evidence</th>
                  <th className="py-3 px-4">Lifecycle Status</th>
                  <th className="py-3 px-4 text-right">Workspace</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE3DE]/70">
                {displayedProjects.map(p => {
                  const verifiedPct = Number(p.verified_progress_percentage ?? p.progress_percentage) || 0;
                  const reportedPct = Number(p.progress_percentage) || 0;
                  const hasPendingDelta = reportedPct !== verifiedPct;

                  return (
                    <tr
                      key={p.id}
                      onClick={() => openProjectById(p.id)}
                      className="hover:bg-[#F3F5F4]/70 cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-4 max-w-sm">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-semibold text-[#14532D] text-[11px]">
                            {p.project_code}
                          </span>
                          <span className="text-[10px] text-[#52665A] tabular-nums">{p.financial_year}</span>
                        </div>
                        <p className="font-semibold text-[#24332B] mt-0.5 line-clamp-1">{p.title}</p>
                        {p.contractor_name && (
                          <p className="text-[11px] text-[#52665A] line-clamp-1 mt-0.5">
                            Contractor: {p.contractor_name}
                          </p>
                        )}
                      </td>

                      <td className="py-3 px-4">
                        <p className="font-medium text-[#24332B]">{p.project_category || 'General Capital'}</p>
                        <p className="text-[11px] text-[#52665A]">
                          {p.docket_abbreviation || p.docket_name || p.docket_id}
                        </p>
                      </td>

                      <td className="py-3 px-4">
                        <p className="font-medium text-[#24332B]">{p.sub_county}</p>
                        <p className="text-[11px] text-[#52665A] flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-[#14532D]" />
                          <span>{p.ward} Ward</span>
                        </p>
                      </td>

                      <td className="py-3 px-4 w-44 tabular-nums">
                        <div className="flex items-center justify-between text-[11px] mb-1">
                          <span className="font-semibold text-[#14532D]">{verifiedPct}% verified</span>
                          {hasPendingDelta && (
                            <span className="text-[10px] text-amber-700 font-medium">
                              {reportedPct}% field
                            </span>
                          )}
                        </div>
                        <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[#14532D] rounded-full"
                            style={{ width: `${Math.min(100, Math.max(0, verifiedPct))}%` }}
                          />
                        </div>
                      </td>

                      {!isFieldOnly && (
                        <td className="py-3 px-4 text-right tabular-nums whitespace-nowrap">
                          <p className="font-semibold text-[#24332B]">{formatKESFull(p.budget_allocated)}</p>
                          <p className="text-[11px] text-[#52665A]">
                            Spend: {formatKESFull(p.expenditure_to_date)}
                          </p>
                        </td>
                      )}

                      <td className="py-3 px-4 tabular-nums text-[11px] text-[#52665A] whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span className="inline-flex items-center gap-1">
                            <FileText className="w-3 h-3 text-[#14532D]" />
                            {p.document_count ?? 0}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Camera className="w-3 h-3 text-[#D4A72C]" />
                            {p.photo_count ?? 0}
                          </span>
                        </div>
                        {(p.unverified_updates_count ?? 0) > 0 && (
                          <span className="text-[10px] text-amber-700 font-semibold block">
                            {p.unverified_updates_count} pending review
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <StatusBadge status={p.status} />
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={e => {
                            e.stopPropagation();
                            openProjectById(p.id);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#F3F5F4] hover:bg-[#14532D] hover:text-white text-[#14532D] rounded-lg text-[11px] font-semibold border border-[#DCE3DE] transition-colors cursor-pointer"
                        >
                          <span>Open File</span>
                          <ExternalLink className="w-3 h-3" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      {banner && (
        <div
          className={`px-4 py-2.5 rounded-lg border text-xs flex items-center justify-between ${
            banner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <span>{banner.text}</span>
          <button type="button" onClick={() => setBanner(null)} className="font-semibold underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Top Module Bar & Action Buttons */}
      <div className="bg-white rounded-xl border border-[#DCE3DE] p-3.5 space-y-3 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-[#14532D] text-[#D4A72C] flex items-center justify-center shrink-0">
              <Briefcase className="w-4 h-4" />
            </div>
            <div>
              <h1 className="text-base font-bold text-[#14532D] tracking-tight">
                County Project Lifecycle &amp; Monitoring Engine
              </h1>
              <p className="text-xs text-[#52665A]">
                {currentDocketTitle} · Unified Tracking, Verification &amp; Spatial Oversight
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeView === 'dashboard' && !activeProject && (
              <button
                type="button"
                onClick={() => setShowAnalytics(prev => !prev)}
                className="px-3 py-1.5 border border-[#DCE3DE] rounded-lg text-xs font-semibold text-[#24332B] hover:bg-[#F3F5F4] cursor-pointer"
              >
                {showAnalytics ? 'Hide Charts' : 'Show Charts'}
              </button>
            )}
            {canConfigureCategories && (
              <button
                type="button"
                onClick={() => setShowCategoryModal(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 border border-[#DCE3DE] rounded-lg text-xs font-semibold text-[#14532D] hover:bg-[#F3F5F4] cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5 text-[#D4A72C]" />
                <span>Configure Categories</span>
              </button>
            )}
            {canRegister && activeView !== 'register' && (
              <button
                type="button"
                onClick={() => handleSwitchView('register')}
                className="flex items-center gap-1.5 px-3.5 py-1.5 bg-[#14532D] hover:bg-[#114224] text-white rounded-lg text-xs font-semibold cursor-pointer"
              >
                <PlusCircle className="w-3.5 h-3.5 text-[#D4A72C]" />
                <span>Register New Project</span>
              </button>
            )}
          </div>
        </div>

        {/* Horizontal 12-View Contextual Switcher */}
        <div className="flex items-center gap-1 overflow-x-auto pb-1 border-t border-[#DCE3DE] pt-2.5">
          {visibleTabs.map(tab => {
            const Icon = tab.icon;
            const isCurrent = !activeProject && activeView === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSwitchView(tab.id)}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isCurrent
                    ? 'bg-[#14532D] text-white font-semibold'
                    : 'text-[#52665A] hover:bg-[#F3F5F4] hover:text-[#14532D]'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${isCurrent ? 'text-[#D4A72C]' : ''}`} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Dedicated Project Detail Workspace */}
      {activeProject ? (
        <ProjectDetailWorkspace
          project={activeProject}
          categories={categories}
          docketStaff={docketStaff}
          onBack={() => {
            setActiveProject(null);
            loadProjectsAndAnalytics();
          }}
          onRefreshProject={openProjectById}
        />
      ) : activeView === 'register' ? (
        <ProjectRegistrationForm
          dockets={dockets}
          defaultDocketId={effectiveDocketId !== 'all' ? effectiveDocketId : ''}
          mode="inline"
          onSuccess={async created => {
            setBanner({
              type: 'success',
              text: `Registered project ${created.projectCode} and initialized lifecycle audit trail.`,
            });
            await loadProjectsAndAnalytics();
            handleSwitchView('all');
            await openProjectById(created.id);
          }}
          onCancel={() => handleSwitchView('dashboard')}
        />
      ) : activeView === 'dashboard' ? (
        <div className="space-y-4">
          {/* Live Operational Alerts Panel from DB */}
          {analytics && analytics.alerts.length > 0 && (
            <div className="bg-white rounded-xl border border-[#DCE3DE] p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600" />
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#24332B]">
                    Live Project Alerts &amp; Escalations ({analytics.alertCounts.total})
                  </h3>
                </div>
                <span className="text-[11px] text-[#52665A] tabular-nums">
                  {analytics.alertCounts.critical} critical · {analytics.alertCounts.warning} warning
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {analytics.alerts.slice(0, 6).map(al => (
                  <button
                    key={al.id}
                    type="button"
                    onClick={() => openProjectById(al.projectId)}
                    className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                      al.severity === 'critical'
                        ? 'bg-rose-50/70 border-rose-200 hover:bg-rose-50'
                        : 'bg-amber-50/70 border-amber-200 hover:bg-amber-50'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] font-semibold uppercase">
                      <span className={al.severity === 'critical' ? 'text-rose-700' : 'text-amber-800'}>
                        {al.title}
                      </span>
                      <span className="font-mono text-[#52665A]">{al.projectCode}</span>
                    </div>
                    <p className="font-semibold text-xs text-[#24332B] mt-0.5 truncate">{al.projectTitle}</p>
                    <p className="text-[11px] text-[#52665A] mt-0.5 line-clamp-1">{al.detail}</p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {showAnalytics && (
            <ProjectAnalyticsDashboard
              projects={baselineProjects.length > 0 ? baselineProjects : projects}
              dockets={dockets}
              selectedDocket={selectedDocket}
              selectedSubCounty={selectedSubCounty}
              selectedStatus={selectedStatus}
              onSelectDocket={val => {
                if (!isDocketScoped) setSelectedDocket(val);
              }}
              onSelectSubCounty={val => {
                setSelectedSubCounty(val);
                setSelectedWard('all');
              }}
              onSelectStatus={val => setSelectedStatus(val)}
              onResetFilters={handleResetFilters}
              onRegisterProject={canRegister ? () => handleSwitchView('register') : undefined}
            />
          )}

          {renderFilterAndLedger('County Projects Master Ledger', true)}
        </div>
      ) : activeView === 'all' ? (
        renderFilterAndLedger(isFieldOnly ? 'All Assigned Field Projects' : 'All Registered County Projects', true)
      ) : activeView === 'ongoing' ? (
        renderFilterAndLedger('Ongoing Works & Site Inspections', false)
      ) : activeView === 'completed' ? (
        renderFilterAndLedger('Completed & Handed Over Projects', false)
      ) : activeView === 'delayed' ? (
        renderFilterAndLedger('Delayed, Suspended & Intervention Required Projects', false)
      ) : activeView === 'inspections' ? (
        <ProjectInspectionsView
          projects={projects}
          docketId={effectiveDocketId}
          onSelectProject={openProjectById}
          onRefreshParent={loadProjectsAndAnalytics}
        />
      ) : activeView === 'progress' ? (
        <FieldProgressUpdatesView
          projects={projects}
          docketId={effectiveDocketId}
          onSelectProject={openProjectById}
          onRefreshParent={loadProjectsAndAnalytics}
        />
      ) : activeView === 'documents' ? (
        <ProjectDocumentsGalleryView
          projects={projects}
          docketId={effectiveDocketId}
          onSelectProject={openProjectById}
          onRefreshParent={loadProjectsAndAnalytics}
        />
      ) : activeView === 'contractors' ? (
        <ContractorsRegistryView docketId={effectiveDocketId} onSelectProject={openProjectById} />
      ) : activeView === 'financials' ? (
        <ProjectFinancialTrackingView
          docketId={effectiveDocketId}
          subCounty={selectedSubCounty}
          ward={selectedWard}
          category={selectedCategory}
          financialYear={selectedFY}
          onSelectProject={openProjectById}
        />
      ) : (
        <ProjectReportsView
          projects={projects}
          analytics={analytics}
          scopeLabel={currentDocketTitle}
          onSelectProject={openProjectById}
        />
      )}

      {showCategoryModal && (
        <ProjectCategoryManagerModal
          dockets={dockets}
          initialDocketId={effectiveDocketId}
          onClose={() => setShowCategoryModal(false)}
          onCategoriesUpdated={loadCategoriesAndStaff}
        />
      )}
    </div>
  );
};
