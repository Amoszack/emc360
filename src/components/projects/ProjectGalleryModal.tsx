import React, { useState, useEffect, useMemo } from 'react';
import { api } from '../../lib/api';
import type { SubcountyProjectRecord, ProjectGalleryPhoto } from '../../types';
import {
  ALL_COUNTY_DOCKETS,
  SUPPLEMENTAL_DOCKET_PROJECTS,
  normalizeProjectDocketId,
  getDocketLabel,
  resolveProjectPhotos,
} from '../../lib/projectGalleryMedia';
import {
  X,
  Search,
  MapPin,
  Camera,
  ChevronLeft,
  ChevronRight,
  Layers,
  CheckCircle2,
  Maximize2,
  ArrowLeft,
  Compass,
  Building2,
} from 'lucide-react';

interface ProjectGalleryModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialProjects?: SubcountyProjectRecord[];
  initialDocket?: string;
}

interface EnrichedGalleryProject {
  project: SubcountyProjectRecord;
  canonicalDocketId: string;
  docketLabel: string;
  photos: ProjectGalleryPhoto[];
}

export const ProjectGalleryModal: React.FC<ProjectGalleryModalProps> = ({
  isOpen,
  onClose,
  initialProjects,
  initialDocket = 'all',
}) => {
  const [projects, setProjects] = useState<SubcountyProjectRecord[]>(initialProjects || []);
  const [loading, setLoading] = useState(false);
  const [selectedDocket, setSelectedDocket] = useState<string>(initialDocket);
  const [selectedSubCounty, setSelectedSubCounty] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Lightbox state for inspecting an individual project's picture(s)
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [activePhotoIdx, setActivePhotoIdx] = useState<number>(0);

  useEffect(() => {
    if (!isOpen) return;
    setSelectedDocket(initialDocket || 'all');
  }, [isOpen, initialDocket]);

  useEffect(() => {
    if (!isOpen) return;
    if (initialProjects && initialProjects.length > 0) {
      setProjects(initialProjects);
      return;
    }

    let cancelled = false;
    const load = async () => {
      setLoading(true);
      try {
        const res = await api.getCitizenSubcountyProjects();
        if (!cancelled) setProjects(res || []);
      } catch (err) {
        console.error('Failed to load project gallery:', err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [isOpen, initialProjects]);

  // Combine database spatial features with supplemental docket portfolios so every docket is represented
  const allGalleryProjects = useMemo<EnrichedGalleryProject[]>(() => {
    const existingIds = new Set(projects.map(p => p.id));
    const combined = [
      ...projects,
      ...SUPPLEMENTAL_DOCKET_PROJECTS.filter(sp => !existingIds.has(sp.id)),
    ];

    return combined.map(project => {
      const canonicalDocketId = normalizeProjectDocketId(project);
      return {
        project,
        canonicalDocketId,
        docketLabel: getDocketLabel(canonicalDocketId),
        photos: resolveProjectPhotos(project),
      };
    });
  }, [projects]);

  // Docket counts for filter tabs
  const docketCounts = useMemo(() => {
    const counts: Record<string, number> = { all: allGalleryProjects.length };
    for (const d of ALL_COUNTY_DOCKETS) {
      counts[d.id] = 0;
    }
    for (const item of allGalleryProjects) {
      counts[item.canonicalDocketId] = (counts[item.canonicalDocketId] || 0) + 1;
    }
    return counts;
  }, [allGalleryProjects]);

  // Filtered projects
  const filteredProjects = useMemo(() => {
    return allGalleryProjects.filter(item => {
      if (selectedDocket !== 'all' && item.canonicalDocketId !== selectedDocket) {
        return false;
      }
      if (selectedSubCounty !== 'all' && item.project.subCounty !== selectedSubCounty) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesName = item.project.name.toLowerCase().includes(q);
        const matchesWard = item.project.ward?.toLowerCase().includes(q) ?? false;
        const matchesSubCounty = item.project.subCounty.toLowerCase().includes(q);
        const matchesDocket = item.docketLabel.toLowerCase().includes(q);
        const matchesSubCat = item.project.subCategory?.toLowerCase().includes(q) ?? false;
        if (!matchesName && !matchesWard && !matchesSubCounty && !matchesDocket && !matchesSubCat) {
          return false;
        }
      }
      return true;
    });
  }, [allGalleryProjects, selectedDocket, selectedSubCounty, searchQuery]);

  // Keyboard navigation (Escape to close lightbox or modal, Left/Right arrows in lightbox)
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (activeIndex !== null) {
          setActiveIndex(null);
        } else {
          onClose();
        }
      } else if (activeIndex !== null && filteredProjects.length > 0) {
        if (e.key === 'ArrowRight') {
          setActiveIndex((activeIndex + 1) % filteredProjects.length);
          setActivePhotoIdx(0);
        } else if (e.key === 'ArrowLeft') {
          setActiveIndex((activeIndex - 1 + filteredProjects.length) % filteredProjects.length);
          setActivePhotoIdx(0);
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, activeIndex, filteredProjects.length, onClose]);

  if (!isOpen) return null;

  const activeItem = activeIndex !== null ? filteredProjects[activeIndex] || null : null;
  const activePhoto = activeItem ? activeItem.photos[activePhotoIdx] || activeItem.photos[0] : null;

  const totalPhotosCount = filteredProjects.reduce((sum, item) => sum + item.photos.length, 0);

  return (
    <div
      className="fixed inset-0 z-50 bg-[#04140B]/80 backdrop-blur-xs flex flex-col overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Elgeyo-Marakwet County Project Gallery"
    >
      {/* Top Gallery Header */}
      <div className="bg-[#14532D] border-b border-[#0D3B1F] text-white px-4 sm:px-8 py-4 flex flex-wrap items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg bg-[#0A2615] hover:bg-[#071F11] text-emerald-100 hover:text-white border border-emerald-900/60 transition-colors cursor-pointer shrink-0"
            aria-label="Close Project Gallery"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Camera className="w-4 h-4 text-[#D4A72C] shrink-0" />
              <h2 className="text-base sm:text-xl font-bold tracking-tight truncate">
                County Project Photo Gallery — All Dockets
              </h2>
            </div>
            <p className="text-xs text-emerald-100/90 mt-0.5 truncate">
              {filteredProjects.length} Projects · {totalPhotosCount} Verified Photographs · All {ALL_COUNTY_DOCKETS.length} County Dockets
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-72">
            <Search className="w-4 h-4 text-emerald-200 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search project, ward, or docket..."
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#0A2615] border border-emerald-800 text-xs text-white placeholder-emerald-200/70 focus:outline-hidden focus:border-[#D4A72C]"
            />
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg bg-[#D4A72C] hover:bg-[#B88E1C] text-[#061C10] text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
          >
            <X className="w-3.5 h-3.5" />
            <span>Close</span>
          </button>
        </div>
      </div>

      {/* Interactive Filter Controls Bar: All 10 Dockets + Sub-Counties */}
      <div className="bg-white border-b border-[#DCE3DE] px-4 sm:px-8 py-3.5 space-y-3 shrink-0">
        {/* Docket Filter Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => {
              setSelectedDocket('all');
              setActiveIndex(null);
            }}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer flex items-center gap-2 ${
              selectedDocket === 'all'
                ? 'bg-[#14532D] text-white shadow-xs'
                : 'bg-[#F3F5F4] text-[#24332B] hover:bg-[#E2E8E4]'
            }`}
          >
            <Layers className="w-3.5 h-3.5 text-[#D4A72C]" />
            <span>All Dockets ({docketCounts.all || 0})</span>
          </button>

          {ALL_COUNTY_DOCKETS.map(docket => {
            const isSelected = selectedDocket === docket.id;
            const count = docketCounts[docket.id] || 0;
            return (
              <button
                key={docket.id}
                type="button"
                onClick={() => {
                  setSelectedDocket(docket.id);
                  setActiveIndex(null);
                }}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[#D4A72C] text-[#061C10] shadow-xs'
                    : 'bg-[#F3F5F4] text-[#24332B] hover:bg-[#E2E8E4]'
                }`}
              >
                {docket.shortLabel} ({count})
              </button>
            );
          })}
        </div>

        {/* Sub-County Selector Row */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#E8ECE9]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold text-[#52665A] uppercase tracking-wider mr-1.5 flex items-center gap-1">
              <Compass className="w-3.5 h-3.5 text-[#14532D]" />
              Sub-County:
            </span>
            {['all', 'Keiyo North', 'Keiyo South', 'Marakwet West', 'Marakwet East'].map(sc => (
              <button
                key={sc}
                type="button"
                onClick={() => {
                  setSelectedSubCounty(sc);
                  setActiveIndex(null);
                }}
                className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  selectedSubCounty === sc
                    ? 'bg-[#14532D] text-white'
                    : 'bg-[#F3F5F4] text-[#52665A] hover:text-[#14532D]'
                }`}
              >
                {sc === 'all' ? 'All Sub-Counties' : sc}
              </button>
            ))}
          </div>

          <span className="text-xs text-[#52665A] font-medium">
            Showing <strong className="text-[#14532D]">{filteredProjects.length}</strong> individual projects
          </span>
        </div>
      </div>

      {/* Main Scrollable Project Photo Grid */}
      <div className="flex-1 overflow-y-auto bg-[#F3F5F4] px-4 sm:px-8 py-6">
        {loading ? (
          <div className="py-20 text-center space-y-3">
            <div className="w-9 h-9 border-3 border-[#14532D] border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-sm font-bold text-[#14532D]">Loading Elgeyo-Marakwet project photographs...</p>
          </div>
        ) : filteredProjects.length === 0 ? (
          <div className="max-w-lg mx-auto py-16 px-6 text-center bg-white rounded-2xl border border-[#DCE3DE] space-y-3">
            <Camera className="w-10 h-10 text-slate-400 mx-auto" />
            <h3 className="text-base font-bold text-[#24332B]">No project photographs match this filter</h3>
            <p className="text-xs text-[#52665A]">
              Try clearing your search query or switching to All Dockets / All Sub-Counties.
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedDocket('all');
                setSelectedSubCounty('all');
                setSearchQuery('');
              }}
              className="px-4 py-2 rounded-lg bg-[#14532D] text-white text-xs font-bold cursor-pointer"
            >
              Reset Gallery Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {filteredProjects.map((item, idx) => {
              const coverPhoto = item.photos[0];
              return (
                <button
                  key={item.project.id}
                  type="button"
                  onClick={() => {
                    setActiveIndex(idx);
                    setActivePhotoIdx(0);
                  }}
                  className="group text-left bg-white rounded-xl border border-[#DCE3DE] overflow-hidden shadow-xs hover:shadow-md hover:border-[#14532D]/60 transition-all flex flex-col cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#14532D]"
                >
                  {/* 4:3 Project Photo Container */}
                  <div className="relative aspect-4/3 w-full bg-slate-200 overflow-hidden">
                    <img
                      src={coverPhoto.photoUrl}
                      alt={item.project.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      loading="lazy"
                      referrerPolicy="no-referrer"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />

                    {/* Top-right expand indicator */}
                    <span className="absolute top-2.5 right-2.5 p-1.5 rounded-lg bg-black/50 text-white opacity-80 group-hover:opacity-100 transition-opacity">
                      <Maximize2 className="w-3.5 h-3.5" />
                    </span>

                    {/* Bottom overlay metadata on scrim */}
                    <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between gap-2 text-white text-[11px]">
                      <span className="font-mono font-semibold truncate text-emerald-200">
                        {item.project.ref}
                      </span>
                      <span className="flex items-center gap-1 font-medium text-white/95 shrink-0">
                        <Camera className="w-3 h-3 text-[#D4A72C]" />
                        {item.photos.length} {item.photos.length === 1 ? 'Photo' : 'Photos'}
                      </span>
                    </div>
                  </div>

                  {/* Card Body — Clean Unboxed Typography */}
                  <div className="p-4 flex-1 flex flex-col justify-between space-y-2.5">
                    <div>
                      <p className="text-[11px] font-semibold text-[#8B4513] truncate">
                        {item.docketLabel}
                      </p>
                      <h3 className="text-sm font-bold text-[#24332B] group-hover:text-[#14532D] line-clamp-2 mt-0.5 leading-snug">
                        {item.project.name}
                      </h3>
                    </div>

                    <div className="pt-2.5 border-t border-[#E8ECE9] flex items-center justify-between gap-2 text-xs text-[#52665A]">
                      <span className="flex items-center gap-1 truncate font-medium">
                        <MapPin className="w-3.5 h-3.5 text-[#14532D] shrink-0" />
                        <span className="truncate">
                          {item.project.subCounty}
                          {item.project.ward ? ` · ${item.project.ward}` : ''}
                        </span>
                      </span>
                      <span className="text-[11px] font-semibold text-[#14532D] shrink-0">
                        View
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Individual Project Photo Lightbox */}
      {activeItem && activePhoto && (
        <div
          className="fixed inset-0 z-60 bg-black/90 flex items-center justify-center p-3 sm:p-6"
          onClick={() => setActiveIndex(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-5xl w-full max-h-[92vh] overflow-hidden flex flex-col lg:flex-row shadow-2xl border border-slate-700"
            onClick={e => e.stopPropagation()}
          >
            {/* Left / Top: Large High-Res Image Viewer */}
            <div className="relative flex-1 bg-slate-950 flex flex-col justify-between min-h-[300px] sm:min-h-[420px]">
              <div className="relative flex-1 flex items-center justify-center overflow-hidden">
                <img
                  src={activePhoto.photoUrl}
                  alt={activePhoto.caption || activeItem.project.name}
                  className="w-full h-full max-h-[65vh] object-contain"
                  referrerPolicy="no-referrer"
                />

                {/* Previous / Next Project Arrows */}
                {filteredProjects.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveIndex((activeIndex! - 1 + filteredProjects.length) % filteredProjects.length);
                        setActivePhotoIdx(0);
                      }}
                      className="absolute left-3 top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-black/60 hover:bg-black/85 text-white transition-colors cursor-pointer"
                      aria-label="Previous project"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveIndex((activeIndex! + 1) % filteredProjects.length);
                        setActivePhotoIdx(0);
                      }}
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-black/60 hover:bg-black/85 text-white transition-colors cursor-pointer"
                      aria-label="Next project"
                    >
                      <ChevronRight className="w-5 h-5" />
                    </button>
                  </>
                )}
              </div>

              {/* Caption Scrim + Thumbnail Strip */}
              <div className="bg-black/85 text-white px-4 py-3 space-y-2 border-t border-white/10">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-xs font-medium text-slate-100">{activePhoto.caption}</p>
                  <span className="text-[11px] font-mono text-[#D4A72C] shrink-0">
                    {activeIndex! + 1} / {filteredProjects.length}
                  </span>
                </div>

                {activeItem.photos.length > 1 && (
                  <div className="flex items-center gap-2 overflow-x-auto pt-1">
                    {activeItem.photos.map((ph, pIdx) => (
                      <button
                        key={ph.id}
                        type="button"
                        onClick={() => setActivePhotoIdx(pIdx)}
                        className={`w-14 h-10 rounded-md overflow-hidden border-2 shrink-0 cursor-pointer ${
                          pIdx === activePhotoIdx ? 'border-[#D4A72C]' : 'border-transparent opacity-65 hover:opacity-100'
                        }`}
                      >
                        <img src={ph.photoUrl} alt={ph.caption} className="w-full h-full object-cover" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Right Sidebar: Individual Project Details */}
            <div className="w-full lg:w-88 bg-white p-5 sm:p-6 flex flex-col justify-between overflow-y-auto border-t lg:border-t-0 lg:border-l border-[#DCE3DE] space-y-5">
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="text-[11px] font-mono font-bold text-[#8B4513] uppercase">
                      {activeItem.project.ref}
                    </span>
                    <h3 className="text-base font-semibold text-[#14532D] mt-1 leading-snug">
                      {activeItem.project.name}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveIndex(null)}
                    className="p-1.5 rounded-lg bg-[#F3F5F4] hover:bg-[#E2E8E4] text-[#24332B] cursor-pointer shrink-0"
                    aria-label="Close photo viewer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-2.5 text-xs border-t border-b border-[#E8ECE9] py-3.5">
                  <div className="flex items-start gap-2">
                    <Building2 className="w-4 h-4 text-[#14532D] shrink-0 mt-0.5" />
                    <div>
                      <span className="text-[#52665A] block text-[11px]">Departmental Docket</span>
                      <strong className="text-[#24332B]">{activeItem.docketLabel}</strong>
                    </div>
                  </div>

                  <div className="flex items-start gap-2">
                    <MapPin className="w-4 h-4 text-[#8B4513] shrink-0 mt-0.5" />
                    <div>
                      <span className="text-[#52665A] block text-[11px]">Location</span>
                      <strong className="text-[#24332B]">
                        {activeItem.project.subCounty}
                        {activeItem.project.ward ? ` · ${activeItem.project.ward} Ward` : ''}
                      </strong>
                    </div>
                  </div>

                  <div className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                    <div>
                      <span className="text-[#52665A] block text-[11px]">Operational Status</span>
                      <strong className="text-emerald-800">{activeItem.project.status}</strong>
                    </div>
                  </div>

                  {activeItem.project.subCategory && (
                    <div>
                      <span className="text-[#52665A] block text-[11px]">Asset Classification</span>
                      <strong className="text-[#24332B]">{activeItem.project.subCategory}</strong>
                    </div>
                  )}

                  {activeItem.project.verificationSource && (
                    <div>
                      <span className="text-[#52665A] block text-[11px]">Verification Authority</span>
                      <strong className="text-[#24332B]">{activeItem.project.verificationSource}</strong>
                    </div>
                  )}

                  {activePhoto.credit && (
                    <div>
                      <span className="text-[#52665A] block text-[11px]">Photo Attribution</span>
                      <span className="text-[#24332B] font-medium">{activePhoto.credit}</span>
                    </div>
                  )}
                </div>

                {activeItem.project.metadata?.description && (
                  <p className="text-xs text-[#52665A] leading-relaxed">
                    {activeItem.project.metadata.description}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setActiveIndex((activeIndex! - 1 + filteredProjects.length) % filteredProjects.length);
                    setActivePhotoIdx(0);
                  }}
                  className="px-3 py-2 rounded-lg bg-[#F3F5F4] hover:bg-[#E2E8E4] text-[#24332B] text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Prev</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveIndex(null)}
                  className="px-4 py-2 rounded-lg bg-[#14532D] hover:bg-[#166534] text-white text-xs font-bold cursor-pointer"
                >
                  Back to Grid
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveIndex((activeIndex! + 1) % filteredProjects.length);
                    setActivePhotoIdx(0);
                  }}
                  className="px-3 py-2 rounded-lg bg-[#F3F5F4] hover:bg-[#E2E8E4] text-[#24332B] text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <span>Next</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
