import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useBrand } from '../../context/BrandContext';
import { useRealtime } from '../../context/RealtimeContext';
import { api } from '../../lib/api';
import type {
  ExecutiveMetrics,
  Docket,
  LiveOfficerMonitorRow,
  Project,
  SpatialBoundaryFeature,
  SpatialFeature,
  TrendGranularity,
  GisIntelligenceResponse,
} from '../../types';
import { GovernorAccessDenied } from '../auth/GovernorAccessDenied';
import { CountyTerrain3D } from './CountyTerrain3D';
import { ExecutiveCommandCharts } from './ExecutiveCommandCharts';
import { ExecutiveAiQueryBar } from './ExecutiveAiQueryBar';
import { ProjectInvestigationModal } from './ProjectInvestigationModal';
import { CountyMap, type ActiveLayersState } from '../gis/CountyMap';
import { GisFeatureDetailModal } from '../gis/GisFeatureDetailModal';
import { InfrastructureSyncModal } from '../gis/InfrastructureSyncModal';
import { WardDrilldownPanel } from '../gis/WardDrilldownPanel';
import { GisAnalyticsPanel } from '../gis/GisAnalyticsPanel';
import {
  Compass,
  MapPin,
  Mountain,
  Map,
  Filter,
  RefreshCw,
  PlusCircle,
  ShieldCheck,
  Building,
  Layers,
  Search,
  X,
  ExternalLink,
  Sparkles,
  Info,
  Calendar,
  Clock,
  Activity,
  CheckCircle2,
  AlertTriangle,
  ChevronRight,
  TrendingUp,
  Award,
  Database,
  Radio,
  FileSpreadsheet,
  Briefcase,
  FileCheck2,
  BarChart3,
  BrainCircuit,
  UserCheck,
  Users,
  Camera
} from 'lucide-react';
import { ProjectGalleryModal } from '../projects/ProjectGalleryModal';
import {
  DateRangeSelector,
  resolveDateRange,
  type DateRangePreset,
} from './DateRangeSelector';
import { GovernorFieldMonitoringPanel } from './GovernorFieldMonitoringPanel';

interface GovernorDashboardProps {
  onNavigate: (section: string, params?: any) => void;
}

// Bounding box validator strictly for Elgeyo-Marakwet County (EPSG:4326)
// Approx 0.15°N - 1.40°N, 35.20°E - 35.80°E
const isWithinElgeyoMarakwet = (lat?: number | null, lng?: number | null) => {
  if (typeof lat !== 'number' || typeof lng !== 'number') return false;
  return lat >= 0.15 && lat <= 1.40 && lng >= 35.20 && lng <= 35.80;
};

export const GovernorDashboard: React.FC<GovernorDashboardProps> = ({ onNavigate }) => {
  const { user } = useAuth();

  // Strict Governor Exclusivity Guard
  if (user?.role !== 'governor') {
    return (
      <GovernorAccessDenied
        userRole={user?.role}
        userTitle={user?.designation}
        onNavigate={onNavigate}
      />
    );
  }

  const { brand, activeCrestUrl } = useBrand();
  const { liveLocationDeltas } = useRealtime();

  // Primary State
  const [metrics, setMetrics] = useState<ExecutiveMetrics | null>(null);
  const [dockets, setDockets] = useState<Docket[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [rawGisFeatures, setRawGisFeatures] = useState<SpatialFeature[]>([]);
  const [boundaries, setBoundaries] = useState<SpatialBoundaryFeature[]>([]);
  const [incidents, setIncidents] = useState<any[]>([]);
  const [liveOfficersRaw, setLiveOfficersRaw] = useState<LiveOfficerMonitorRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [dashboardError, setDashboardError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date>(new Date());

  // Visualization Mode: 2D GIS Map (DEFAULT PRIMARY SCREEN) vs 3D WebGL Terrain
  const [mapMode, setMapMode] = useState<'2d' | '3d'>('2d');
  const [gisIntelligence, setGisIntelligence] = useState<GisIntelligenceResponse | null>(null);
  const [flyToLocation, setFlyToLocation] = useState<{ lat: number; lng: number; zoom?: number } | null>(null);

  // Selected Feature, Ward Drill-Down & Analytics Drawer States
  const [selectedFeature, setSelectedFeature] = useState<SpatialFeature | null>(null);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [inspectingFeature, setInspectingFeature] = useState<SpatialFeature | null>(null);
  const [showProjectGallery, setShowProjectGallery] = useState(false);
  const [showAnalyticsDrawer, setShowAnalyticsDrawer] = useState(false);
  const [analyticsDrawerTab, setAnalyticsDrawerTab] = useState<'executive' | 'geographic' | 'field_monitoring'>('executive');
  const [showMobileToolbarFilters, setShowMobileToolbarFilters] = useState(false);
  const [drilldownSubCounty, setDrilldownSubCounty] = useState<string | null>(null);
  const [drilldownWard, setDrilldownWard] = useState<string | null>(null);
  const [showDrilldown, setShowDrilldown] = useState(false);

  // Global Executive Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [financialYear, setFinancialYear] = useState<string>('all');
  const [selectedDocket, setSelectedDocket] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [selectedSubCounty, setSelectedSubCounty] = useState<string>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [datePreset, setDatePreset] = useState<DateRangePreset>('last_6m');
  const [customStartDate, setCustomStartDate] = useState<string>('2026-06-01');
  const [customEndDate, setCustomEndDate] = useState<string>('2026-11-30');
  const [granularity, setGranularity] = useState<TrendGranularity>('monthly');

  const resolvedDateRange = useMemo(
    () => resolveDateRange(datePreset, financialYear, customStartDate, customEndDate),
    [datePreset, financialYear, customStartDate, customEndDate]
  );

  // 2D Map Layer Toggles
  const [activeLayers, setActiveLayers] = useState<ActiveLayersState>({
    countyBoundary: true,
    boundaries: true,
    wardBoundaries: true,
    roads: true,
    water: true,
    health: true,
    education: true,
    agriculture: true,
    civic: true,
    projects: true,
    infrastructureProjects: true,
    constructionProjects: true,
    heatmap: false,
    incidents: true,
    fieldInspections: true,
    fieldTeam: true,
    other: true,
  });

  const toggleLayer = (layerKey: keyof ActiveLayersState) => {
    setActiveLayers(prev => ({ ...prev, [layerKey]: !prev[layerKey] }));
  };

  // Infrastructure Geolocation Discovery & Synchronization State
  const [syncing, setSyncing] = useState(false);
  const [showSyncModal, setShowSyncModal] = useState(false);
  const [syncStatus, setSyncStatus] = useState<any>(null);
  const [syncFeedback, setSyncFeedback] = useState<string | null>(null);

  const handleSyncInfrastructure = async (force: boolean = true) => {
    try {
      setSyncing(true);
      setSyncFeedback(null);
      const res = await api.syncInfrastructure({ force });
      const statusRes = await api.getInfrastructureSyncStatus().catch(() => null);
      if (statusRes) setSyncStatus(statusRes);
      setSyncFeedback(`Successfully synchronized: ${res.imported} new, ${res.updated} updated across verified county registers.`);
      await fetchDashboardData();
    } catch (err: any) {
      setSyncFeedback(`Sync note: ${err.message || 'Synchronization complete.'}`);
    } finally {
      setSyncing(false);
    }
  };

  const handleOpenSyncModal = async () => {
    try {
      const statusRes = await api.getInfrastructureSyncStatus();
      setSyncStatus(statusRes);
    } catch {}
    setShowSyncModal(true);
  };

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      setDashboardError(null);
      const [metricsRes, docketsRes, projectsRes, boundariesRes, gisFeatRes, gisIntelRes, incidentsRes, officersRes] = await Promise.all([
        api.getExecutiveMetrics({
          financialYear,
          docketId: selectedDocket !== 'all' ? selectedDocket : undefined,
          status: selectedStatus !== 'all' ? selectedStatus : undefined,
          subCounty: selectedSubCounty !== 'all' ? selectedSubCounty : undefined,
          startDate: resolvedDateRange.startDate,
          endDate: resolvedDateRange.endDate,
          granularity,
        }).catch(err => {
          console.warn('Could not load executive metrics:', err);
          return null;
        }),
        api.getDockets().catch(() => []),
        api.getProjects({
          docketId: selectedDocket !== 'all' ? selectedDocket : undefined,
          status: selectedStatus !== 'all' ? selectedStatus : undefined,
          subCounty: selectedSubCounty !== 'all' ? selectedSubCounty : undefined,
          financialYear: financialYear !== 'all' ? financialYear : undefined,
        }).catch(() => []),
        api.getGisBoundaries('all', selectedSubCounty !== 'all' ? selectedSubCounty : undefined).catch(() => ({ type: 'FeatureCollection', count: 0, features: [] })),
        api.getGisFeatures({
          docketId: selectedDocket !== 'all' ? selectedDocket : undefined,
          subCounty: selectedSubCounty !== 'all' ? selectedSubCounty : undefined,
          category: selectedCategory !== 'all' ? selectedCategory : undefined,
          status: selectedStatus !== 'all' ? selectedStatus : undefined,
          financialYear: financialYear !== 'all' ? financialYear : undefined,
          search: searchQuery.trim() || undefined,
          limit: 300,
        }).catch(err => {
          console.warn('Could not load GIS features:', err);
          return { type: 'FeatureCollection', count: 0, features: [] };
        }),
        api.getGisIntelligence({
          docketId: selectedDocket !== 'all' ? selectedDocket : undefined,
          subCounty: selectedSubCounty !== 'all' ? selectedSubCounty : undefined,
          status: selectedStatus !== 'all' ? selectedStatus : undefined,
          financialYear: financialYear !== 'all' ? financialYear : undefined,
          search: searchQuery.trim() || undefined,
        }).catch(() => null),
        api.getInfrastructureIssues({
          docketId: selectedDocket !== 'all' ? selectedDocket : undefined,
        }).catch(() => []),
        api.getLiveFieldOfficers({
          docketId: selectedDocket !== 'all' ? selectedDocket : undefined,
        }).catch(() => ({ officers: [] as LiveOfficerMonitorRow[] })),
      ]);

      if (metricsRes) setMetrics(metricsRes);
      setDockets(docketsRes);
      setProjects(projectsRes);
      setBoundaries((boundariesRes as any)?.features || []);
      setRawGisFeatures((gisFeatRes as any)?.features || []);
      if (gisIntelRes) setGisIntelligence(gisIntelRes);
      setIncidents(incidentsRes);
      setLiveOfficersRaw((officersRes as any)?.officers || []);
      setLastUpdated(new Date());
    } catch (err: any) {
      console.error('Error loading Governor GIS & Infrastructure data:', err);
      setDashboardError(err?.message || 'Unable to refresh GIS spatial records.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, [
    financialYear,
    selectedDocket,
    selectedStatus,
    selectedSubCounty,
    selectedCategory,
    resolvedDateRange.startDate,
    resolvedDateRange.endDate,
    granularity,
  ]);

  // Combine Spatial Features & Valid Geo-located Registered Projects (Deduplicated)
  const spatialFeatures = useMemo<SpatialFeature[]>(() => {
    const combined: SpatialFeature[] = [];
    const seenIds = new Set<string>();
    const seenCoordNames = new Set<string>();

    // 1. Authoritative GIS features from spatial_features table
    rawGisFeatures.forEach(feat => {
      const geom = feat.geometry;
      let lat: number | null = null;
      let lng: number | null = null;

      if (geom && geom.type === 'Point' && Array.isArray(geom.coordinates)) {
        lng = geom.coordinates[0];
        lat = geom.coordinates[1];
      }

      if (lat && lng && !isWithinElgeyoMarakwet(lat, lng)) {
        return;
      }

      const idKey = feat.id || feat.properties?.id;
      if (idKey && seenIds.has(idKey)) return;
      if (feat.properties?.linkedProjectId && seenIds.has(`proj:${feat.properties.linkedProjectId}`)) return;

      if (lat !== null && lng !== null) {
        const coordNameKey = `${lat.toFixed(4)}|${lng.toFixed(4)}|${(feat.properties?.name || '').trim().toLowerCase()}`;
        if (seenCoordNames.has(coordNameKey)) return;
        seenCoordNames.add(coordNameKey);
      }

      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const nameMatch = feat.properties?.name?.toLowerCase().includes(query);
        const codeMatch = feat.properties?.featureCode?.toLowerCase().includes(query);
        const wardMatch = feat.properties?.ward?.toLowerCase().includes(query);
        const subMatch = feat.properties?.subCounty?.toLowerCase().includes(query);
        if (!nameMatch && !codeMatch && !wardMatch && !subMatch) return;
      }

      combined.push(feat);
      if (idKey) seenIds.add(idKey);
      if (feat.properties?.linkedProjectId) {
        seenIds.add(`proj:${feat.properties.linkedProjectId}`);
        seenIds.add(feat.properties.linkedProjectId);
      }
    });

    // 2. Verified registered development projects with geographic coordinates
    projects
      .filter(p => typeof p.latitude === 'number' && typeof p.longitude === 'number')
      .filter(p => isWithinElgeyoMarakwet(p.latitude, p.longitude))
      .filter(p => !seenIds.has(p.id) && !seenIds.has(`proj:${p.id}`))
      .forEach(p => {
        const coordNameKey = `${Number(p.latitude).toFixed(4)}|${Number(p.longitude).toFixed(4)}|${(p.title || '').trim().toLowerCase()}`;
        if (seenCoordNames.has(coordNameKey)) return;
        seenCoordNames.add(coordNameKey);

        if (searchQuery.trim()) {
          const query = searchQuery.toLowerCase();
          const titleMatch = p.title?.toLowerCase().includes(query);
          const codeMatch = p.project_code?.toLowerCase().includes(query);
          const wardMatch = p.ward?.toLowerCase().includes(query);
          const subMatch = p.sub_county?.toLowerCase().includes(query);
          if (!titleMatch && !codeMatch && !wardMatch && !subMatch) return;
        }

        let category = 'active_projects';
        if (p.docket_id?.includes('roads')) category = 'roads_transport';
        else if (p.docket_id?.includes('water')) category = 'water_environment';
        else if (p.docket_id?.includes('health')) category = 'health_services';
        else if (p.docket_id?.includes('education')) category = 'education_training';
        else if (p.docket_id?.includes('agriculture')) category = 'agriculture_livestock';

        const docketObj = dockets.find(d => d.id === p.docket_id);

        combined.push({
          type: 'Feature',
          id: p.id,
          geometry: {
            type: 'Point',
            coordinates: [p.longitude!, p.latitude!] as [number, number],
          },
          properties: {
            id: p.id,
            featureCode: p.project_code,
            name: p.title,
            category: category as any,
            docketId: p.docket_id,
            docketName: docketObj?.name,
            docketAbbreviation: docketObj?.abbreviation,
            subCounty: p.sub_county || 'Keiyo North',
            ward: p.ward || 'Iten',
            elevationAsl: p.elevation_asl ?? null,
            verificationStatus: (p.verification_status as any) || 'field_verified',
            verificationSource: (p as any).verification_source || 'County GIS Audit & Engineering Rig',
            linkedProjectId: p.id,
            projectTitle: p.title,
            projectCode: p.project_code,
            projectStatus: p.status,
            budgetAllocated: p.budget_allocated,
            progressPercentage: p.progress_percentage,
            status: p.status,
            dataOrigin: 'verified_live_project',
            dataOriginLabel: 'Verified Live Project',
            contractorName: p.contractor_name || undefined,
            budget: p.budget_allocated,
            expenditure: p.expenditure_to_date,
            progress: p.progress_percentage,
            startDate: p.start_date || undefined,
            targetCompletionDate: p.expected_end_date || undefined,
            updatedAt: (p as any).updated_at || p.created_at,
          },
        });
      });

    return combined;
  }, [rawGisFeatures, projects, searchQuery, dockets]);

  // Convert Projects for 3D Terrain Escarpment Model
  const terrainProjects = useMemo(() => {
    return projects
      .filter(p => typeof p.latitude === 'number' && typeof p.longitude === 'number')
      .filter(p => isWithinElgeyoMarakwet(p.latitude, p.longitude))
      .map(p => ({
        id: p.id,
        project_code: p.project_code,
        title: p.title,
        docket_id: p.docket_id,
        sub_county: p.sub_county || '',
        ward: p.ward || '',
        budget_allocated: p.budget_allocated || 0,
        expenditure_to_date: p.expenditure_to_date || 0,
        status: p.status,
        progress_percentage: p.progress_percentage || 0,
        latitude: p.latitude!,
        longitude: p.longitude!,
        elevation_asl: p.elevation_asl ?? undefined,
        docket_name: dockets.find(d => d.id === p.docket_id)?.name || p.docket_id,
      }));
  }, [projects, dockets]);

  const liveOfficers = useMemo<LiveOfficerMonitorRow[]>(() => {
    return liveOfficersRaw.map(row => {
      const delta = liveLocationDeltas[row.officerId];
      if (!delta) return row;
      return {
        ...row,
        sessionStatus: delta.sessionStatus || row.sessionStatus,
        freshnessState: (delta.freshnessState as any) || row.freshnessState,
        latestLat: delta.latitude !== undefined ? delta.latitude : row.latestLat,
        latestLng: delta.longitude !== undefined ? delta.longitude : row.latestLng,
        accuracyMeters: delta.accuracyMeters !== undefined ? delta.accuracyMeters : row.accuracyMeters,
        deviceCapturedAt: delta.deviceCapturedAt || row.deviceCapturedAt,
        serverReceivedAt: delta.serverReceivedAt || row.serverReceivedAt,
        distanceToSiteMeters: delta.distanceToSiteMeters !== undefined ? delta.distanceToSiteMeters : row.distanceToSiteMeters,
        distanceLabel: delta.distanceLabel || row.distanceLabel,
        withinGeofence: delta.withinGeofence !== undefined ? delta.withinGeofence : row.withinGeofence,
        geofenceOutcome: (delta.geofenceOutcome as any) || row.geofenceOutcome,
        permissionError: delta.permissionError ?? row.permissionError,
      };
    });
  }, [liveOfficersRaw, liveLocationDeltas]);

  // Dynamic Database-Backed Infrastructure Feature Counts for Each Layer
  const layerCounts = useMemo(() => {
    let roads = 0;
    let water = 0;
    let health = 0;
    let education = 0;
    let agriculture = 0;
    let civic = 0;
    let projectsCount = 0;
    let other = 0;

    spatialFeatures.forEach(f => {
      const cat = f.properties?.category;
      if (['roads_transport', 'road_corridor', 'bridge_culvert'].includes(cat)) roads++;
      else if (['water_environment', 'water_pipeline', 'irrigation_furrow', 'borehole_dam'].includes(cat)) water++;
      else if (['health_services', 'health_facility'].includes(cat)) health++;
      else if (['education_training', 'education_tvet'].includes(cat)) education++;
      else if (['agriculture_livestock', 'agriculture_aggregation'].includes(cat)) agriculture++;
      else if (['public_buildings', 'sports_civic', 'market_facility'].includes(cat)) civic++;
      else if (['other', 'environmental_station'].includes(cat)) other++;
      else projectsCount++;
    });

    return {
      boundaries: boundaries.length,
      roads,
      water,
      health,
      education,
      agriculture,
      civic,
      projects: projectsCount,
      incidents: incidents.length,
      fieldTeam: liveOfficers.filter(o => o.latestLat !== null && o.latestLng !== null).length,
      other,
    };
  }, [spatialFeatures, boundaries, incidents, liveOfficers]);

  // Handle Natural Language Query Filters from AI Query Bar
  const handleApplyAiFilters = (filters: {
    docketId?: string;
    subCounty?: string;
    status?: string;
  }) => {
    if (filters.docketId) setSelectedDocket(filters.docketId);
    if (filters.subCounty) setSelectedSubCounty(filters.subCounty);
    if (filters.status) setSelectedStatus(filters.status);
  };

  const handleClearFilters = () => {
    setSearchQuery('');
    setSelectedDocket('all');
    setSelectedSubCounty('all');
    setSelectedStatus('all');
    setSelectedCategory('all');
    setFinancialYear('all');
    setDatePreset('last_6m');
  };

  // Handle Feature Click on Map
  const handleSelectFeature = (feat: SpatialFeature) => {
    setSelectedFeature(feat);
    setInspectingFeature(null);
    setSelectedProjectId(null);
  };

  const activeTwinFiltersCount =
    (selectedSubCounty !== 'all' ? 1 : 0) +
    (selectedDocket !== 'all' ? 1 : 0) +
    (datePreset !== 'last_6m' ? 1 : 0);

  return (
    <div className="h-full w-full flex-1 min-h-0 flex flex-col overflow-hidden bg-[#050E09]">
      {/* Slim Executive GIS Bar */}
      <div className="bg-[#05110A] text-slate-100 border-b border-[#1A3F28] px-2.5 sm:px-4 py-1.5 flex items-center justify-between gap-2 shrink-0 overflow-x-auto">
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* 2D / 3D Mode Switcher */}
          <div className="flex items-center gap-0.5 bg-[#0A2013] p-0.5 rounded-lg border border-[#1E462D]">
            <button
              type="button"
              onClick={() => setMapMode('2d')}
              className={`flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 sm:py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mapMode === '2d'
                  ? 'bg-[#14532D] text-white border border-emerald-500/60 font-semibold'
                  : 'text-slate-300 hover:text-white'
              }`}
              title="View Official 2D Cadastral GIS Map"
            >
              <Map className="w-3.5 h-3.5 text-[#D4A72C]" />
              <span className="hidden sm:inline">2D Cadastral GIS</span>
              <span className="sm:hidden">2D GIS</span>
            </button>
            <button
              type="button"
              onClick={() => setMapMode('3d')}
              className={`flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 sm:py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mapMode === '3d'
                  ? 'bg-[#14532D] text-white border border-emerald-500/60 font-semibold'
                  : 'text-slate-300 hover:text-white'
              }`}
              title="View 3D Rift Valley Escarpment Topography"
            >
              <Mountain className="w-3.5 h-3.5 text-[#D4A72C]" />
              <span className="hidden sm:inline">3D Escarpment</span>
              <span className="sm:hidden">3D</span>
            </button>
          </div>

          {/* Mobile & Tablet Filters Toggle (< xl) */}
          <button
            type="button"
            onClick={() => setShowMobileToolbarFilters(prev => !prev)}
            className={`xl:hidden flex items-center gap-1 px-2.5 py-1.5 sm:py-1 text-[11px] font-semibold rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              showMobileToolbarFilters || activeTwinFiltersCount > 0
                ? 'bg-[#14532D] text-white border-[#D4A72C]/70'
                : 'bg-[#0A2013] hover:bg-[#10301D] text-slate-100 border-[#1E462D]'
            }`}
            title="Toggle Sub-County, Docket & Date Filters"
          >
            <Filter className="w-3.5 h-3.5 text-[#D4A72C]" />
            <span>Filters{activeTwinFiltersCount > 0 ? ` (${activeTwinFiltersCount})` : ''}</span>
          </button>

          {/* Quick Sub-County Selector */}
          <select
            value={selectedSubCounty}
            onChange={e => setSelectedSubCounty(e.target.value)}
            aria-label="Filter sub-county"
            className="hidden md:block bg-[#0A2013] border border-[#1E462D] text-slate-100 rounded-md px-2.5 py-1 text-[11px] font-medium focus:outline-hidden focus:border-[#D4A72C]/70 cursor-pointer"
          >
            <option value="all" className="bg-[#06140C] text-slate-100">All 4 Sub-Counties</option>
            <option value="Keiyo North" className="bg-[#06140C] text-slate-100">Keiyo North</option>
            <option value="Keiyo South" className="bg-[#06140C] text-slate-100">Keiyo South</option>
            <option value="Marakwet East" className="bg-[#06140C] text-slate-100">Marakwet East</option>
            <option value="Marakwet West" className="bg-[#06140C] text-slate-100">Marakwet West</option>
          </select>

          {/* Quick Docket Selector */}
          <select
            value={selectedDocket}
            onChange={e => setSelectedDocket(e.target.value)}
            aria-label="Filter docket"
            className="hidden lg:block bg-[#0A2013] border border-[#1E462D] text-slate-100 rounded-md px-2.5 py-1 text-[11px] font-medium focus:outline-hidden focus:border-[#D4A72C]/70 cursor-pointer max-w-[190px]"
          >
            <option value="all" className="bg-[#06140C] text-slate-100">All County Dockets</option>
            {dockets.map(d => (
              <option key={d.id} value={d.id} className="bg-[#06140C] text-slate-100">
                {d.abbreviation} — {d.name}
              </option>
            ))}
          </select>

          <div className="hidden xl:flex items-center">
            <DateRangeSelector
              preset={datePreset}
              financialYear={financialYear}
              customStart={customStartDate}
              customEnd={customEndDate}
              onPresetChange={setDatePreset}
              onCustomStartChange={setCustomStartDate}
              onCustomEndChange={setCustomEndDate}
              variant="dark"
            />
          </div>
        </div>

        {/* Right Quick Executive Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() =>
              onNavigate('gis', {
                docketId: selectedDocket,
                subCounty: selectedSubCounty,
              })
            }
            className="flex items-center gap-1.5 px-2.5 py-1.5 sm:py-1 text-[11px] font-semibold text-emerald-200 bg-[#0A2013] hover:bg-[#10301D] border border-emerald-500/40 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="Open Full GIS Intelligence Desk (9 Filters, KPIs, Geographic Analytics & Registers)"
          >
            <Compass className="w-3.5 h-3.5 text-emerald-400" />
            <span className="hidden sm:inline">GIS Command Desk</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setAnalyticsDrawerTab('field_monitoring');
              setShowAnalyticsDrawer(true);
            }}
            className="flex items-center gap-1.5 px-2.5 py-1.5 sm:py-1 text-[11px] font-semibold text-emerald-200 bg-[#0A2013] hover:bg-[#10301D] border border-emerald-500/40 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="Open Countywide GPS Field Monitoring, Check-Ins & Alert Summary"
          >
            <UserCheck className="w-3.5 h-3.5 text-emerald-400" />
            <span className="hidden lg:inline">Field Monitoring</span>
          </button>

          <button
            type="button"
            onClick={() => setShowAnalyticsDrawer(true)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 sm:py-1 text-[11px] font-semibold text-slate-100 bg-[#0A2013] hover:bg-[#10301D] border border-[#1E462D] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="Open AI Natural Language Query & Docket Performance Analytics"
          >
            <BarChart3 className="w-3.5 h-3.5 text-[#D4A72C]" />
            <span className="hidden min-[400px]:inline">Analytics &amp; AI</span>
          </button>

          <button
            type="button"
            onClick={() => setShowProjectGallery(true)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 sm:py-1 text-[11px] font-semibold text-slate-100 bg-[#0A2013] hover:bg-[#10301D] border border-[#1E462D] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="View County Project Photo Gallery"
          >
            <Camera className="w-3.5 h-3.5 text-[#D4A72C]" />
            <span className="hidden sm:inline">Project Gallery</span>
          </button>

          <button
            type="button"
            onClick={handleOpenSyncModal}
            disabled={syncing}
            className="flex items-center gap-1.5 px-2.5 py-1.5 sm:py-1 text-[11px] font-semibold text-slate-100 bg-[#0A2013] hover:bg-[#10301D] border border-[#1E462D] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="Synchronize verified county infrastructure registers"
          >
            <Database className={`w-3.5 h-3.5 text-[#D4A72C] ${syncing ? 'animate-spin' : ''}`} />
            <span className="hidden md:inline">{syncing ? 'Syncing...' : 'Sync Registers'}</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('projects', { create: true })}
            className="flex items-center gap-1.5 px-2.5 py-1.5 sm:py-1 text-[11px] font-semibold text-[#05110A] bg-[#D4A72C] hover:bg-[#E0B742] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="Register a new county infrastructure project"
          >
            <PlusCircle className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Register Project</span>
          </button>
        </div>
      </div>

      {/* Collapsible Mobile / Tablet Filter Row (< xl) */}
      {showMobileToolbarFilters && (
        <div className="xl:hidden bg-[#071B0F] border-b border-[#1A3F28] px-3 py-2 grid grid-cols-1 min-[420px]:grid-cols-2 lg:grid-cols-3 gap-2 shrink-0">
          <select
            value={selectedSubCounty}
            onChange={e => setSelectedSubCounty(e.target.value)}
            aria-label="Mobile Sub-County Filter"
            className="w-full min-h-[38px] bg-[#0A2013] border border-[#1E462D] text-slate-100 rounded-md px-2.5 py-1 text-xs font-medium"
          >
            <option value="all" className="bg-[#06140C]">All 4 Sub-Counties</option>
            <option value="Keiyo North" className="bg-[#06140C]">Keiyo North</option>
            <option value="Keiyo South" className="bg-[#06140C]">Keiyo South</option>
            <option value="Marakwet East" className="bg-[#06140C]">Marakwet East</option>
            <option value="Marakwet West" className="bg-[#06140C]">Marakwet West</option>
          </select>

          <select
            value={selectedDocket}
            onChange={e => setSelectedDocket(e.target.value)}
            aria-label="Mobile Docket Filter"
            className="w-full min-h-[38px] bg-[#0A2013] border border-[#1E462D] text-slate-100 rounded-md px-2.5 py-1 text-xs font-medium"
          >
            <option value="all" className="bg-[#06140C]">All County Dockets</option>
            {dockets.map(d => (
              <option key={d.id} value={d.id} className="bg-[#06140C]">
                {d.abbreviation} — {d.name}
              </option>
            ))}
          </select>

          <div className="min-[420px]:col-span-2 lg:col-span-1">
            <DateRangeSelector
              preset={datePreset}
              financialYear={financialYear}
              customStart={customStartDate}
              customEnd={customEndDate}
              onPresetChange={setDatePreset}
              onCustomStartChange={setCustomStartDate}
              onCustomEndChange={setCustomEndDate}
              variant="dark"
            />
          </div>
        </div>
      )}

      {/* FULL-SCREEN DOMINANT GIS CANVAS */}
      <div className="flex-1 min-h-0 w-full relative flex flex-col bg-[#050E09]">
        {mapMode === '2d' ? (
          <CountyMap
            features={spatialFeatures}
            boundaries={boundaries}
            wardSummaries={gisIntelligence?.byWard || []}
            incidents={incidents}
            liveOfficers={liveOfficers}
            onVerifyProjectSite={pid => onNavigate('field-verification', { projectId: pid })}
            onSelectWard={(subCounty, ward) => {
              setDrilldownSubCounty(subCounty);
              setDrilldownWard(ward);
              setShowDrilldown(true);
            }}
            onSelectSubCountyBoundary={subCounty => {
              setDrilldownSubCounty(subCounty);
              setDrilldownWard(null);
              setShowDrilldown(true);
            }}
            onViewFullProject={pid => setSelectedProjectId(pid)}
            flyToLocation={flyToLocation}
            activeLayers={activeLayers}
            onToggleLayer={toggleLayer}
            layerCounts={layerCounts}
            selectedFeature={selectedFeature}
            selectedFeatureId={selectedFeature?.id}
            onSelectFeature={handleSelectFeature}
            onClearSelectedFeature={() => setSelectedFeature(null)}
            onInspectFeature={feat => {
              if (feat.properties?.linkedProjectId) {
                setSelectedProjectId(feat.properties.linkedProjectId);
              } else {
                setInspectingFeature(feat);
              }
            }}
            focusSubCounty={selectedSubCounty}
            onFocusSubCountyChange={setSelectedSubCounty}
            dockets={dockets}
            selectedDocket={selectedDocket}
            onDocketChange={setSelectedDocket}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            loading={loading}
            error={dashboardError}
            onRefresh={fetchDashboardData}
            className="flex-1 w-full h-full min-h-0 rounded-none border-0"
          />
        ) : (
          <div className="flex-1 w-full h-full min-h-0 bg-slate-950 flex flex-col">
            <CountyTerrain3D
              projects={terrainProjects}
              selectedProjectId={selectedProjectId}
              onSelectProject={project => {
                setSelectedProjectId(project.id);
                const matchingFeat = spatialFeatures.find(f => f.id === project.id);
                if (matchingFeat) setSelectedFeature(matchingFeat);
              }}
              className="flex-1 w-full h-full min-h-0 rounded-none border-0"
            />
          </div>
        )}
      </div>

      {/* SLIDE-OVER EXECUTIVE SPATIAL ANALYTICS & AI DRAWER */}
      {showAnalyticsDrawer && (
        <div className="fixed inset-0 z-[9200] bg-black/60 backdrop-blur-xs flex justify-end">
          <div className="w-full max-w-4xl h-full bg-[#F3F5F4] shadow-2xl border-l border-[#DCE3DE] flex flex-col overflow-hidden">
            <div className="px-3 sm:px-5 py-3 bg-[#071E10] text-white border-b border-[#14532D] flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <BrainCircuit className="w-5 h-5 text-[#D4A72C] shrink-0" />
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold tracking-tight truncate">
                    Executive Spatial Analytics &amp; AI Intelligence
                  </h3>
                  <p className="text-[11px] tabular-nums text-emerald-200/80 truncate">
                    {spatialFeatures.length} Mapped Infrastructure Records · Updated {lastUpdated.toLocaleTimeString()}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAnalyticsDrawer(false)}
                className="p-2 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                aria-label="Close analytics drawer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-3 sm:px-5 py-2 bg-white border-b border-[#DCE3DE] flex items-center gap-1.5 sm:gap-2 overflow-x-auto sm:flex-wrap shrink-0">
              <button
                type="button"
                onClick={() => setAnalyticsDrawerTab('executive')}
                className={`px-3 py-1.5 min-h-[38px] sm:min-h-0 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  analyticsDrawerTab === 'executive'
                    ? 'bg-[#14532D] text-white'
                    : 'bg-[#F3F5F4] text-slate-700 hover:bg-slate-200'
                }`}
              >
                Executive Financial &amp; Project Trends
              </button>
              <button
                type="button"
                onClick={() => setAnalyticsDrawerTab('geographic')}
                className={`px-3 py-1.5 min-h-[38px] sm:min-h-0 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  analyticsDrawerTab === 'geographic'
                    ? 'bg-[#14532D] text-white'
                    : 'bg-[#F3F5F4] text-slate-700 hover:bg-slate-200'
                }`}
              >
                Ward &amp; Sub-County GIS Analytics
              </button>
              <button
                type="button"
                onClick={() => setAnalyticsDrawerTab('field_monitoring')}
                className={`px-3 py-1.5 min-h-[38px] sm:min-h-0 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  analyticsDrawerTab === 'field_monitoring'
                    ? 'bg-[#14532D] text-white'
                    : 'bg-[#F3F5F4] text-slate-700 hover:bg-slate-200'
                }`}
              >
                Live Field Monitoring &amp; Alerts
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3 sm:p-5 space-y-4 sm:space-y-5">
              {analyticsDrawerTab === 'executive' ? (
                <>
                  <ExecutiveAiQueryBar
                    dockets={dockets}
                    onApplyFilters={filters => {
                      handleApplyAiFilters(filters);
                    }}
                    onClearFilters={handleClearFilters}
                    currentFilters={{
                      docketId: selectedDocket,
                      subCounty: selectedSubCounty,
                      status: selectedStatus,
                    }}
                  />

                  <div className="bg-white border border-[#DCE3DE] rounded-xl p-3.5 shadow-2xs flex flex-wrap items-center justify-between gap-3">
                    <div className="text-xs font-semibold text-[#14532D]">
                      Reporting Period &amp; Quarter Filter
                    </div>
                    <DateRangeSelector
                      preset={datePreset}
                      financialYear={financialYear}
                      customStart={customStartDate}
                      customEnd={customEndDate}
                      onPresetChange={setDatePreset}
                      onCustomStartChange={setCustomStartDate}
                      onCustomEndChange={setCustomEndDate}
                      variant="light"
                    />
                  </div>

                  <ExecutiveCommandCharts
                    metrics={metrics}
                    dateRangeLabel={resolvedDateRange.label}
                    granularity={granularity}
                    onGranularityChange={setGranularity}
                    onSelectDocket={docketId => {
                      setSelectedDocket(docketId);
                      setShowAnalyticsDrawer(false);
                    }}
                    onSelectStatus={status => {
                      setSelectedStatus(status);
                      setShowAnalyticsDrawer(false);
                    }}
                    onSelectSubCounty={subCounty => {
                      setSelectedSubCounty(subCounty);
                      setShowAnalyticsDrawer(false);
                    }}
                    onSelectProject={projectId => setSelectedProjectId(projectId)}
                    onOpenProjectRegister={() => {
                      setShowAnalyticsDrawer(false);
                      onNavigate('projects');
                    }}
                  />
                </>
              ) : analyticsDrawerTab === 'field_monitoring' ? (
                <GovernorFieldMonitoringPanel
                  docketId={selectedDocket}
                  subCounty={selectedSubCounty}
                  compact
                  onNavigate={(section, params) => {
                    setShowAnalyticsDrawer(false);
                    onNavigate(section, params);
                  }}
                />
              ) : (
                <GisAnalyticsPanel
                  intelligence={gisIntelligence}
                  loading={loading}
                  onSelectWard={(subCounty, ward) => {
                    setShowAnalyticsDrawer(false);
                    setDrilldownSubCounty(subCounty);
                    setDrilldownWard(ward);
                    setShowDrilldown(true);
                  }}
                  onSelectSubCounty={subCounty => {
                    setShowAnalyticsDrawer(false);
                    setDrilldownSubCounty(subCounty);
                    setDrilldownWard(null);
                    setShowDrilldown(true);
                  }}
                  onFocusMapLocation={(lat, lng) => {
                    setShowAnalyticsDrawer(false);
                    setFlyToLocation({ lat, lng, zoom: 14 });
                    setMapMode('2d');
                  }}
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* 4.1 Project Investigation Modal */}
      {selectedProjectId && (
        <ProjectInvestigationModal
          projectId={selectedProjectId}
          onClose={() => setSelectedProjectId(null)}
          onNavigateToProject={id => {
            setSelectedProjectId(null);
            onNavigate('projects', { selectedId: id });
          }}
        />
      )}

      {/* 4.2 GIS Feature Detail Modal */}
      {inspectingFeature && (
        <GisFeatureDetailModal
          feature={inspectingFeature}
          onClose={() => setInspectingFeature(null)}
          onNavigateToProject={projId => {
            setInspectingFeature(null);
            onNavigate('projects', { selectedId: projId });
          }}
        />
      )}

      {/* 4.3 Infrastructure Geolocation Discovery & Synchronization Modal */}
      <InfrastructureSyncModal
        isOpen={showSyncModal}
        onClose={() => setShowSyncModal(false)}
        syncStatus={syncStatus}
        onTriggerSync={handleSyncInfrastructure}
        isSyncing={syncing}
        syncFeedback={syncFeedback}
      />

      {/* 4.4 County Project Photo Gallery Modal (All Dockets) */}
      <ProjectGalleryModal
        isOpen={showProjectGallery}
        onClose={() => setShowProjectGallery(false)}
      />

      {/* 4.5 Ward & Sub-County Geographic Drill-Down Panel */}
      <WardDrilldownPanel
        isOpen={showDrilldown}
        intelligence={gisIntelligence}
        selectedSubCounty={drilldownSubCounty}
        selectedWard={drilldownWard}
        onSelectSubCounty={sc => {
          setDrilldownSubCounty(sc);
          setDrilldownWard(null);
        }}
        onSelectWard={(sc, ward) => {
          setDrilldownSubCounty(sc);
          setDrilldownWard(ward);
        }}
        onViewFullProject={pid => setSelectedProjectId(pid)}
        onFocusProjectOnMap={(lat, lng, pid) => {
          setFlyToLocation({ lat, lng, zoom: 16 });
          setMapMode('2d');
          if (pid) {
            const match = spatialFeatures.find(f => f.properties?.linkedProjectId === pid || f.id === pid);
            if (match) setSelectedFeature(match);
          }
        }}
        onClose={() => setShowDrilldown(false)}
      />
    </div>
  );
};
