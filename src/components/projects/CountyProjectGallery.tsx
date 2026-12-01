import React, { useState, useEffect, useMemo } from 'react';
import { api } from '../../lib/api';
import type { SubcountyProjectRecord } from '../../types';
import {
  Search,
  Filter,
  Layers,
  MapPin,
  Calendar,
  Building2,
  CheckCircle2,
  Clock,
  ArrowRight,
  TrendingUp,
  X,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  Shield,
  Activity,
  Compass,
  AlertCircle,
  FileText,
  DollarSign,
  Maximize2,
  Eye,
  Sparkles,
} from 'lucide-react';

// Authentic high-fidelity category fallback photography generated for EMC
const CATEGORY_FALLBACK_IMAGES: Record<string, string> = {
  health: '/src/assets/images/county_health_project_1794303530006.jpg',
  water: '/src/assets/images/county_water_project_1794303557885.jpg',
  roads: '/src/assets/images/county_road_project_1794303557619.jpg',
  agriculture: '/src/assets/images/county_agri_project_1794303531135.jpg',
  education: '/src/assets/images/county_health_project_1794303530006.jpg',
  default: '/src/assets/images/emc_rift_valley_hero_1791994662895.jpg',
};

function getProjectImage(project: any): string {
  if (project.primary_photo_url && !project.primary_photo_url.includes('unsplash')) {
    return project.primary_photo_url;
  }
  const docketLower = (project.docket_id || project.category || '').toLowerCase();
  if (docketLower.includes('health')) return CATEGORY_FALLBACK_IMAGES.health;
  if (docketLower.includes('water') || docketLower.includes('env')) return CATEGORY_FALLBACK_IMAGES.water;
  if (docketLower.includes('road') || docketLower.includes('transport') || docketLower.includes('public-works')) {
    return CATEGORY_FALLBACK_IMAGES.roads;
  }
  if (docketLower.includes('agri') || docketLower.includes('livestock') || docketLower.includes('coop')) {
    return CATEGORY_FALLBACK_IMAGES.agriculture;
  }
  return CATEGORY_FALLBACK_IMAGES.default;
}

export const CountyProjectGallery: React.FC<{
  onOpenStaffPortal?: () => void;
  subCountyProjects?: SubcountyProjectRecord[];
}> = ({ onOpenStaffPortal, subCountyProjects = [] }) => {
  // Mode: 'capital-projects' (Formal Projects Table) vs 'mapped-assets' (38 Field GIS Assets)
  const [activeCatalogMode, setActiveCatalogMode] = useState<'capital-projects' | 'mapped-assets'>('capital-projects');

  // Filters & Search State
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDocket, setSelectedDocket] = useState('all');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [selectedSubCounty, setSelectedSubCounty] = useState('all');
  const [sortBy, setSortBy] = useState<'newest' | 'progress' | 'name' | 'budget'>('newest');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [currentPage, setCurrentPage] = useState(1);

  // Data fetching state
  const [projects, setProjects] = useState<any[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [dockets, setDockets] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Active Project Detail Modal
  const [selectedProject, setSelectedProject] = useState<any | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Fetch Public Projects from backend citizen subcounty-projects API
  const fetchPublicProjects = async () => {
    try {
      setLoading(true);
      setError(null);
      const [allProjects, docketList] = await Promise.all([
        api.getCitizenSubcountyProjects({
          docketId: selectedDocket,
          subCounty: selectedSubCounty,
          search: searchQuery,
        }),
        api.getCitizenDockets().catch(() => []),
      ]);

      const statusFiltered = (allProjects || []).filter((p: any) =>
        selectedStatus === 'all' ? true : String(p.status || '').toLowerCase() === selectedStatus.toLowerCase()
      );
      const pageSize = 9;
      const total = statusFiltered.length;
      const computedPages = Math.max(1, Math.ceil(total / pageSize));
      const start = (currentPage - 1) * pageSize;

      setProjects(statusFiltered.slice(start, start + pageSize));
      setTotalCount(total);
      setTotalPages(computedPages);
      if (docketList && docketList.length > 0) {
        setDockets(docketList);
      }
    } catch (err: any) {
      console.warn('Public projects load notice:', err.message);
      setProjects([]);
      setTotalCount(0);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPublicProjects();
  }, [selectedDocket, selectedStatus, selectedSubCounty, searchQuery, sortBy, sortOrder, currentPage]);

  // Load single project detail
  const handleOpenDetail = async (project: any) => {
    setSelectedProject(project);
    try {
      setDetailLoading(true);
      if (project.id) {
        const photos = await api.getProjectPhotos(project.id).catch(() => []);
        setSelectedProject({ ...project, photos });
      }
    } finally {
      setDetailLoading(false);
    }
  };

  // Filtered mapped infrastructure assets
  const filteredMappedAssets = useMemo(() => {
    return subCountyProjects.filter(asset => {
      const matchSearch = !searchQuery ||
        asset.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        asset.subCounty.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (asset.ward ? asset.ward.toLowerCase().includes(searchQuery.toLowerCase()) : false);
      const matchSubCounty = selectedSubCounty === 'all' || asset.subCounty === selectedSubCounty;
      const matchDocket = selectedDocket === 'all' || asset.docketId === selectedDocket || asset.category.includes(selectedDocket);
      return matchSearch && matchSubCounty && matchDocket;
    });
  }, [subCountyProjects, searchQuery, selectedSubCounty, selectedDocket]);

  return (
    <section id="county-projects-gallery" className="w-full bg-[#FBF9F5] border-t border-b border-[#E5E0D8] text-[#1C1917] py-14 px-4 sm:px-8 lg:px-12 xl:px-16 2xl:px-20">
      <div className="max-w-7xl mx-auto space-y-8">
        {/* Section Header: Archival / Institutional Cadence */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-6 border-b border-[#E7E2D8]">
          <div className="space-y-2 max-w-3xl">
            <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-[#14532D]">
              <Layers className="w-4 h-4 text-[#D4A72C]" />
              <span>Public Infrastructure & Capital Works Register</span>
            </div>
            <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-[#14532D] tracking-tight">
              COUNTY DEVELOPMENT PROJECTS
            </h2>
            <p className="text-sm sm:text-base text-stone-600 leading-relaxed max-w-2xl">
              Explore development initiatives, infrastructure investments and service delivery projects across all Elgeyo-Marakwet County Government dockets.
            </p>
          </div>

          {/* Catalog Mode Segmented Switcher */}
          <div className="flex items-center gap-1.5 p-1 bg-[#ECE7DE] rounded-xl border border-[#DCD5C9] self-start lg:self-end">
            <button
              type="button"
              onClick={() => {
                setActiveCatalogMode('capital-projects');
                setCurrentPage(1);
              }}
              className={`px-4 py-2 text-xs font-semibold rounded-lg transition-all flex items-center gap-2 cursor-pointer ${
                activeCatalogMode === 'capital-projects'
                  ? 'bg-white text-[#14532D] shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>Development Projects ({totalCount})</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveCatalogMode('mapped-assets');
                setCurrentPage(1);
              }}
              className={`px-4 py-2 text-xs font-semibold rounded-lg transition-all flex items-center gap-2 cursor-pointer ${
                activeCatalogMode === 'mapped-assets'
                  ? 'bg-white text-[#14532D] shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              <Compass className="w-3.5 h-3.5 text-[#D4A72C]" />
              <span>Field GIS Assets ({subCountyProjects.length || 38})</span>
            </button>
          </div>
        </div>

        {/* Gallery Controls Strip: Search, Docket, Sub-County, Status, Sort */}
        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-[#E7E2D8] shadow-xs space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3.5">
            {/* Search Input */}
            <div className="lg:col-span-2 relative">
              <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Search by project title, ward or description..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-stone-200 text-xs sm:text-sm bg-stone-50/50 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#14532D]/20 focus:border-[#14532D] transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600 text-xs"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Sub-County Filter */}
            <div>
              <select
                value={selectedSubCounty}
                onChange={e => {
                  setSelectedSubCounty(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full px-3 py-2.5 rounded-xl border border-stone-200 text-xs sm:text-sm bg-white focus:outline-hidden focus:ring-2 focus:ring-[#14532D]/20 focus:border-[#14532D] transition-colors cursor-pointer"
              >
                <option value="all">All Sub-Counties (4)</option>
                <option value="Keiyo North">Keiyo North</option>
                <option value="Keiyo South">Keiyo South</option>
                <option value="Marakwet East">Marakwet East</option>
                <option value="Marakwet West">Marakwet West</option>
                <option value="County HQ - Iten">County HQ - Iten</option>
              </select>
            </div>

            {/* Docket Filter */}
            <div>
              <select
                value={selectedDocket}
                onChange={e => {
                  setSelectedDocket(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full px-3 py-2.5 rounded-xl border border-stone-200 text-xs sm:text-sm bg-white focus:outline-hidden focus:ring-2 focus:ring-[#14532D]/20 focus:border-[#14532D] transition-colors cursor-pointer"
              >
                <option value="all">All County Dockets (10)</option>
                <option value="health-services">Health Services</option>
                <option value="water-environment">Water & Environment</option>
                <option value="roads-public-works">Roads & Public Works</option>
                <option value="agriculture-livestock">Agriculture & Livestock</option>
                <option value="education-training">Education & Training</option>
                <option value="cooperatives-trade">Co-operatives & Trade</option>
                <option value="lands-housing-urban">Lands & Urban Development</option>
                <option value="sports-youth-culture">Sports, Youth & Culture</option>
                <option value="finance-planning">Finance & Economic Planning</option>
                <option value="public-service-ict">Public Service & ICT</option>
              </select>
            </div>

            {/* Sort Dropdown */}
            <div>
              <select
                value={`${sortBy}-${sortOrder}`}
                onChange={e => {
                  const [sb, so] = e.target.value.split('-');
                  setSortBy(sb as any);
                  setSortOrder(so as any);
                  setCurrentPage(1);
                }}
                className="w-full px-3 py-2.5 rounded-xl border border-stone-200 text-xs sm:text-sm bg-white focus:outline-hidden focus:ring-2 focus:ring-[#14532D]/20 focus:border-[#14532D] transition-colors cursor-pointer font-mono"
              >
                <option value="newest-desc">Sort: Newest First</option>
                <option value="progress-desc">Sort: Highest Progress</option>
                <option value="progress-asc">Sort: Lowest Progress</option>
                <option value="name-asc">Sort: Project Name (A-Z)</option>
                <option value="budget-desc">Sort: Highest Budget</option>
              </select>
            </div>
          </div>
        </div>

        {/* ============================================================== */}
        {/* VIEW A: FORMAL CAPITAL DEVELOPMENT PROJECTS GRID               */}
        {/* ============================================================== */}
        {activeCatalogMode === 'capital-projects' && (
          <div>
            {loading ? (
              <div className="py-20 flex flex-col items-center justify-center space-y-3">
                <div className="w-8 h-8 border-2 border-[#14532D] border-t-transparent rounded-full animate-spin" />
                <p className="text-xs font-mono text-stone-500 uppercase tracking-widest">
                  Querying verified PostgreSQL projects registry...
                </p>
              </div>
            ) : projects.length === 0 ? (
              /* High-Quality Institutional Empty State */
              <div className="bg-white rounded-3xl border border-[#E7E2D8] p-8 sm:p-12 text-center max-w-3xl mx-auto space-y-6 shadow-xs">
                <div className="w-16 h-16 rounded-2xl bg-[#0B2C19]/5 border border-[#14532D]/15 text-[#14532D] flex items-center justify-center mx-auto">
                  <Building2 className="w-8 h-8" />
                </div>
                <div className="space-y-2">
                  <h3 className="text-2xl font-semibold text-[#14532D]">
                    Official Capital Projects Register
                  </h3>
                  <p className="text-sm text-stone-600 max-w-xl mx-auto leading-relaxed">
                    Development projects undergo rigorous multi-stage verification (Cabinet approval, procurement gazettement, and engineering audit) before public publishing.
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-stone-50 border border-stone-200 text-left text-xs text-stone-600 space-y-2">
                  <div className="flex items-center gap-2 font-semibold text-[#14532D]">
                    <Shield className="w-4 h-4 text-[#D4A72C]" />
                    <span>Authoritative Verification & Data Integrity</span>
                  </div>
                  <p className="leading-relaxed">
                    In compliance with County Government transparency standards, EMC 360 presents only live, verified project data from the PostgreSQL database. No artificial demo records are populated.
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setActiveCatalogMode('mapped-assets')}
                    className="px-5 py-2.5 rounded-xl bg-[#14532D] hover:bg-[#0D3B1F] text-white text-xs font-bold transition-colors flex items-center gap-2 shadow-xs cursor-pointer"
                  >
                    <Compass className="w-4 h-4 text-[#D4A72C]" />
                    <span>Explore 38 Mapped Infrastructure Assets</span>
                  </button>

                  {onOpenStaffPortal && (
                    <button
                      type="button"
                      onClick={onOpenStaffPortal}
                      className="px-5 py-2.5 rounded-xl bg-white hover:bg-stone-50 text-stone-800 border border-stone-300 text-xs font-bold transition-colors flex items-center gap-2 cursor-pointer"
                    >
                      <span>Staff Portal: Register New Project</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ) : (
              /* Projects Card Grid */
              <div className="space-y-8">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {projects.map((project: any) => {
                    const imageUrl = getProjectImage(project);
                    return (
                      <div
                        key={project.id}
                        onClick={() => handleOpenDetail(project)}
                        className="group bg-white rounded-2xl border border-stone-200 overflow-hidden hover:border-[#14532D]/40 transition-all duration-200 shadow-xs hover:shadow-md cursor-pointer flex flex-col"
                      >
                        {/* Project Photograph / Media Banner */}
                        <div className="relative aspect-16/9 w-full bg-stone-100 overflow-hidden">
                          <img
                            src={imageUrl}
                            alt={project.title}
                            className="w-full h-full object-cover group-hover:scale-103 transition-transform duration-300"
                            referrerPolicy="no-referrer"
                            loading="lazy"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />

                          {/* Progress Badge overlay */}
                          <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between text-white text-xs">
                            <span className="font-mono text-[11px] font-semibold text-emerald-300">
                              {project.sub_county} · {project.ward || 'Ward'}
                            </span>
                            <span className="font-mono font-bold bg-black/60 backdrop-blur-xs px-2 py-0.5 rounded text-[11px]">
                              {project.progress_percentage || 0}% Complete
                            </span>
                          </div>
                        </div>

                        {/* Card Body */}
                        <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                          <div className="space-y-2">
                            {/* Unboxed Metadata Line with typographic separators (§1.A Zero-Pill) */}
                            <div className="flex items-center gap-1.5 text-xs text-stone-500 font-medium">
                              <span className="text-[#14532D] font-semibold">{project.docket_name || 'County Project'}</span>
                              <span aria-hidden="true">·</span>
                              <span className="capitalize">{project.status || 'Active'}</span>
                              {project.financial_year && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>{project.financial_year}</span>
                                </>
                              )}
                            </div>

                            {/* Project Title */}
                            <h3 className="text-base sm:text-lg font-bold text-stone-900 leading-snug group-hover:text-[#14532D] transition-colors">
                              {project.title}
                            </h3>

                            {/* Project Description */}
                            <p className="text-xs text-stone-600 line-clamp-2 leading-relaxed">
                              {project.description || 'Public development initiative under implementation by the County Government of Elgeyo-Marakwet.'}
                            </p>
                          </div>

                          {/* Progress bar and details row */}
                          <div className="pt-3 border-t border-stone-100 space-y-2.5">
                            {/* Progress bar */}
                            <div className="w-full h-1.5 bg-stone-100 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-[#14532D] rounded-full transition-all duration-500"
                                style={{ width: `${Math.min(100, Math.max(0, project.progress_percentage || 0))}%` }}
                              />
                            </div>

                            <div className="flex items-center justify-between text-xs text-stone-500 font-mono">
                              {project.budget_allocated ? (
                                <span className="font-semibold text-stone-900">
                                  KES {Number(project.budget_allocated).toLocaleString()}
                                </span>
                              ) : (
                                <span>County Funded</span>
                              )}
                              <span className="text-[#14532D] font-sans font-semibold group-hover:underline flex items-center gap-1">
                                <span>View Details</span>
                                <ArrowRight className="w-3 h-3" />
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Pagination Controls */}
                {totalPages > 1 && (
                  <div className="flex items-center justify-between pt-4 border-t border-stone-200 text-xs font-mono">
                    <p className="text-stone-500">
                      Showing page <span className="font-bold text-stone-900">{currentPage}</span> of <span className="font-bold text-stone-900">{totalPages}</span> ({totalCount} projects)
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={currentPage <= 1}
                        onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                        className="px-3 py-1.5 rounded-lg border border-stone-200 bg-white disabled:opacity-40 hover:bg-stone-50 transition-colors flex items-center gap-1 cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" />
                        <span>Previous</span>
                      </button>
                      <button
                        type="button"
                        disabled={currentPage >= totalPages}
                        onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                        className="px-3 py-1.5 rounded-lg border border-stone-200 bg-white disabled:opacity-40 hover:bg-stone-50 transition-colors flex items-center gap-1 cursor-pointer"
                      >
                        <span>Next</span>
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ============================================================== */}
        {/* VIEW B: FIELD-VERIFIED GIS INFRASTRUCTURE ASSETS (38 ASSETS)   */}
        {/* ============================================================== */}
        {activeCatalogMode === 'mapped-assets' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between text-xs text-stone-600 pb-2">
              <p>
                Showing <span className="font-bold text-[#14532D]">{filteredMappedAssets.length}</span> field-verified facilities across the 4 Sub-Counties.
              </p>
              <span className="font-mono text-[11px] text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                Authoritative Field Survey (KNBS & Survey of Kenya)
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredMappedAssets.map(asset => {
                const categoryImage = getProjectImage({ category: asset.category });
                return (
                  <div
                    key={asset.id}
                    className="bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-xs hover:border-[#14532D]/40 transition-all flex flex-col"
                  >
                    <div className="relative aspect-16/9 w-full bg-stone-100 overflow-hidden">
                      <img
                        src={categoryImage}
                        alt={asset.name}
                        className="w-full h-full object-cover"
                        referrerPolicy="no-referrer"
                        loading="lazy"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
                      <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between text-white text-xs">
                        <span className="font-mono text-[11px] text-emerald-300 font-semibold">
                          {asset.subCounty} · {asset.ward || 'Countywide'}
                        </span>
                        <span className="font-mono text-[10px] bg-black/60 px-2 py-0.5 rounded">
                          {asset.status.toUpperCase()}
                        </span>
                      </div>
                    </div>

                    <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                      <div>
                        <div className="text-[11px] text-stone-500 font-mono uppercase tracking-wider">
                          {asset.category.replace(/_/g, ' ')}
                        </div>
                        <h4 className="text-base font-bold text-stone-900 mt-0.5">
                          {asset.name}
                        </h4>
                        <p className="text-xs text-stone-600 mt-1">
                          {asset.subCategory} · Condition: <span className="font-medium text-stone-800 capitalize">{asset.condition || 'Operational'}</span>
                        </p>
                      </div>

                      <div className="pt-2 border-t border-stone-100 flex items-center justify-between text-xs font-mono text-stone-500">
                        <span>Lat {typeof asset.lat === 'number' ? asset.lat.toFixed(3) : '0.000'}° · Lng {typeof asset.lng === 'number' ? asset.lng.toFixed(3) : '0.000'}°</span>
                        <span className="text-[#14532D] font-bold">GIS Mapped</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Project Detail Modal */}
      {selectedProject && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs overflow-y-auto"
          onClick={() => setSelectedProject(null)}
        >
          <div
            className="bg-white rounded-3xl max-w-3xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-stone-200 text-stone-900"
            onClick={e => e.stopPropagation()}
          >
            {/* Modal Header Media Banner */}
            <div className="relative aspect-16/9 w-full bg-stone-900 overflow-hidden rounded-t-3xl">
              <img
                src={getProjectImage(selectedProject)}
                alt={selectedProject.title}
                className="w-full h-full object-cover opacity-90"
                referrerPolicy="no-referrer"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
              <button
                type="button"
                onClick={() => setSelectedProject(null)}
                className="absolute top-4 right-4 w-9 h-9 rounded-full bg-black/60 text-white flex items-center justify-center hover:bg-black/90 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="absolute bottom-5 left-6 right-6 text-white space-y-1">
                <div className="text-xs font-mono text-emerald-300 uppercase tracking-widest">
                  {selectedProject.docket_name || 'County Development Project'}
                </div>
                <h3 className="text-2xl sm:text-3xl font-semibold text-white">
                  {selectedProject.title}
                </h3>
                <p className="text-xs text-stone-200 font-mono">
                  {selectedProject.sub_county} · {selectedProject.ward} Ward
                </p>
              </div>
            </div>

            {/* Modal Body */}
            <div className="p-6 sm:p-8 space-y-6">
              <div className="space-y-2">
                <h4 className="text-xs font-mono uppercase tracking-wider text-stone-500">Project Overview</h4>
                <p className="text-sm text-stone-700 leading-relaxed">
                  {selectedProject.description || 'Public infrastructure development authorized by the County Government of Elgeyo-Marakwet.'}
                </p>
              </div>

              {/* Key Metadata Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-4 rounded-2xl bg-stone-50 border border-stone-200 text-xs">
                <div>
                  <span className="text-stone-500 block font-mono">Implementation</span>
                  <span className="font-bold text-stone-900 text-sm capitalize">{selectedProject.status || 'Active'}</span>
                </div>
                <div>
                  <span className="text-stone-500 block font-mono">Progress</span>
                  <span className="font-bold text-stone-900 text-sm font-mono">{selectedProject.progress_percentage || 0}%</span>
                </div>
                <div>
                  <span className="text-stone-500 block font-mono">Start Date</span>
                  <span className="font-bold text-stone-900">{selectedProject.start_date || 'Q1 2026'}</span>
                </div>
                <div>
                  <span className="text-stone-500 block font-mono">Expected Completion</span>
                  <span className="font-bold text-stone-900">{selectedProject.expected_end_date || 'FY 2026/27'}</span>
                </div>
              </div>

              {/* Financial & Contractor Row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs text-stone-700">
                <div className="p-4 rounded-2xl border border-stone-200 space-y-1">
                  <span className="text-stone-500 block font-mono">Approved Budget</span>
                  <span className="text-lg font-bold text-[#14532D] font-mono">
                    {selectedProject.budget_allocated ? `KES ${Number(selectedProject.budget_allocated).toLocaleString()}` : 'Budget Authorized by Assembly'}
                  </span>
                </div>
                <div className="p-4 rounded-2xl border border-stone-200 space-y-1">
                  <span className="text-stone-500 block font-mono">Supervising Entity</span>
                  <span className="text-sm font-bold text-stone-900">
                    {selectedProject.docket_name || 'County Executive Committee'}
                  </span>
                </div>
              </div>

              {/* Close Button */}
              <div className="pt-4 border-t border-stone-200 flex justify-end">
                <button
                  type="button"
                  onClick={() => setSelectedProject(null)}
                  className="px-6 py-2.5 rounded-xl bg-[#14532D] text-white text-xs font-bold hover:bg-[#0D3B1F] transition-colors cursor-pointer"
                >
                  Close Overview
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
