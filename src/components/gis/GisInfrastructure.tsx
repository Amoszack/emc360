import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useRealtime } from '../../context/RealtimeContext';
import { api } from '../../lib/api';
import type {
  SpatialFeature,
  SpatialBoundaryFeature,
  Docket,
  LiveOfficerMonitorRow,
  GisIntelligenceResponse,
} from '../../types';
import { CountyMap, type ActiveLayersState } from './CountyMap';
import { GisFeatureDetailModal } from './GisFeatureDetailModal';
import { LocationPinModal } from './LocationPinModal';
import { GisImportModal } from './GisImportModal';
import { UnlocatedProjectsDrawer } from './UnlocatedProjectsDrawer';
import { WardDrilldownPanel } from './WardDrilldownPanel';
import { GisAnalyticsPanel } from './GisAnalyticsPanel';
import { ProjectInvestigationModal } from '../dashboard/ProjectInvestigationModal';
import { formatKES, WARDS_BY_SUBCOUNTY } from '../projects/projectConstants';
import {
  MapPin,
  Layers,
  Search,
  Filter,
  RefreshCw,
  Compass,
  UploadCloud,
  AlertTriangle,
  CheckCircle2,
  Building,
  ShieldCheck,
  Wrench,
  Navigation,
  FileText,
  Database,
  ExternalLink,
  ChevronDown,
  Eye,
  EyeOff,
  PlusCircle,
  X,
  Send,
  UserCheck,
  Info,
  Crosshair,
  Camera,
  Download,
  BarChart3,
  SlidersHorizontal,
} from 'lucide-react';
import { FACILITY_PRESETS } from './CountyMap';
import { getPhotosForFeature } from '../../lib/locationPhotos';

interface GisInfrastructureProps {
  onNavigateToProject?: (projectId: string) => void;
  onOpenSiteVerification?: (projectId: string) => void;
  initialFilterDocket?: string;
  initialFilterSubCounty?: string;
}

export const GisInfrastructure: React.FC<GisInfrastructureProps> = ({
  onNavigateToProject,
  onOpenSiteVerification,
  initialFilterDocket = 'all',
  initialFilterSubCounty = 'all',
}) => {
  const { user, hasRole } = useAuth();
  const { liveLocationDeltas, verificationSeq } = useRealtime();
  const [activeTab, setActiveTab] = useState<'map' | 'analytics' | 'register' | 'incidents' | 'import_logs'>('map');

  // GIS Data State
  const [features, setFeatures] = useState<SpatialFeature[]>([]);
  const [boundaries, setBoundaries] = useState<SpatialBoundaryFeature[]>([]);
  const [intelligence, setIntelligence] = useState<GisIntelligenceResponse | null>(null);
  const [dockets, setDockets] = useState<Docket[]>([]);
  const [incidents, setIncidents] = useState<any[]>([]);
  const [liveOfficersRaw, setLiveOfficersRaw] = useState<LiveOfficerMonitorRow[]>([]);
  const [unlocatedCount, setUnlocatedCount] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [gisError, setGisError] = useState<string | null>(null);

  // 9 Interactive Map & Intelligence Filters State
  const isDocketScopedUser = Boolean(
    user?.docket_id &&
    ['cecm', 'chief_officer', 'docket_admin', 'dept_officer', 'sub_county_officer', 'ward_officer', 'project_manager', 'field_inspector'].includes(user.role)
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDocket, setSelectedDocket] = useState(
    isDocketScopedUser ? user!.docket_id! : initialFilterDocket
  );
  const [selectedSubCounty, setSelectedSubCounty] = useState(initialFilterSubCounty);
  const [selectedWard, setSelectedWard] = useState('all');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedProjectCategory, setSelectedProjectCategory] = useState('all');
  const [selectedProjectStatus, setSelectedProjectStatus] = useState('all');
  const [selectedFinancialYear, setSelectedFinancialYear] = useState('all');
  const [selectedFundingSource, setSelectedFundingSource] = useState('all');
  const [budgetPreset, setBudgetPreset] = useState<'all' | 'under_5m' | '5m_20m' | '20m_50m' | 'over_50m'>('all');
  const [completionPreset, setCompletionPreset] = useState<'all' | '0_25' | '26_50' | '51_75' | '76_99' | '100'>('all');
  const [projectCategoriesList, setProjectCategoriesList] = useState<string[]>([]);
  const [selectedVerification, setSelectedVerification] = useState('all');
  const [selectedInspectionStatus, setSelectedInspectionStatus] = useState('all');

  // Collapsible Workspace Strips (Zero-Overlap Flow Layout)
  const [showFiltersBar, setShowFiltersBar] = useState(false);
  const [showKpiStrip, setShowKpiStrip] = useState(false);

  // Ward / Sub-County Drill-Down & Full Project Modal
  const [drilldownSubCounty, setDrilldownSubCounty] = useState<string | null>(null);
  const [drilldownWard, setDrilldownWard] = useState<string | null>(null);
  const [showDrilldown, setShowDrilldown] = useState(false);
  const [investigatingProjectId, setInvestigatingProjectId] = useState<string | null>(null);

  // Layer Toggles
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

  // Modal / Drawer States
  const [selectedFeature, setSelectedFeature] = useState<SpatialFeature | null>(null);
  const [inspectingFeature, setInspectingFeature] = useState<SpatialFeature | null>(null);
  const [showUnlocatedDrawer, setShowUnlocatedDrawer] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [projectToPin, setProjectToPin] = useState<any | null>(null);
  const [importLogs, setImportLogs] = useState<any[]>([]);

  // Coordinate Navigation & Direct Camera Jump State
  const [flyToLocation, setFlyToLocation] = useState<{ lat: number; lng: number; zoom?: number } | null>(null);
  const [exportSignal, setExportSignal] = useState(0);

  // Incident Desk States (Live Operations)
  const [showReportIncidentModal, setShowReportIncidentModal] = useState(false);
  const [activeIncidentForResolve, setActiveIncidentForResolve] = useState<any | null>(null);
  const [incidentStatusFilter, setIncidentStatusFilter] = useState('all');
  const [incidentPriorityFilter, setIncidentPriorityFilter] = useState('all');
  const [newIncidentTitle, setNewIncidentTitle] = useState('');
  const [newIncidentCategory, setNewIncidentCategory] = useState('road_washout');
  const [newIncidentDocketId, setNewIncidentDocketId] = useState('');
  const [newIncidentSubCounty, setNewIncidentSubCounty] = useState('Keiyo North');
  const [newIncidentWard, setNewIncidentWard] = useState('Kamariny');
  const [newIncidentPriority, setNewIncidentPriority] = useState<'routine' | 'medium' | 'high' | 'emergency'>('high');
  const [newIncidentDescription, setNewIncidentDescription] = useState('');
  const [resolveIncidentStatus, setResolveIncidentStatus] = useState<'under_investigation' | 'contractor_dispatched' | 'resolved'>('resolved');
  const [resolveIncidentNotes, setResolveIncidentNotes] = useState('');
  const [isSubmittingIncident, setIsSubmittingIncident] = useState(false);

  const wardsBySubCounty = WARDS_BY_SUBCOUNTY;

  const [lastUpdated, setLastUpdated] = useState<Date>(new Date());
  const [isPolling, setIsPolling] = useState(true);

  const resolvedRangeParams = useMemo(() => {
    let minBudget: number | undefined;
    let maxBudget: number | undefined;
    if (budgetPreset === 'under_5m') maxBudget = 5_000_000;
    else if (budgetPreset === '5m_20m') { minBudget = 5_000_000; maxBudget = 20_000_000; }
    else if (budgetPreset === '20m_50m') { minBudget = 20_000_000; maxBudget = 50_000_000; }
    else if (budgetPreset === 'over_50m') minBudget = 50_000_000;

    let minCompletion: number | undefined;
    let maxCompletion: number | undefined;
    if (completionPreset === '0_25') { minCompletion = 0; maxCompletion = 25; }
    else if (completionPreset === '26_50') { minCompletion = 26; maxCompletion = 50; }
    else if (completionPreset === '51_75') { minCompletion = 51; maxCompletion = 75; }
    else if (completionPreset === '76_99') { minCompletion = 76; maxCompletion = 99; }
    else if (completionPreset === '100') { minCompletion = 100; maxCompletion = 100; }

    return { minBudget, maxBudget, minCompletion, maxCompletion };
  }, [budgetPreset, completionPreset]);

  const activeFiltersCount = useMemo(() => {
    let n = 0;
    if (!isDocketScopedUser && selectedDocket !== 'all') n++;
    if (selectedSubCounty !== 'all') n++;
    if (selectedWard !== 'all') n++;
    if (selectedProjectCategory !== 'all') n++;
    if (selectedProjectStatus !== 'all') n++;
    if (selectedFinancialYear !== 'all') n++;
    if (selectedFundingSource !== 'all') n++;
    if (budgetPreset !== 'all') n++;
    if (completionPreset !== 'all') n++;
    if (selectedInspectionStatus !== 'all') n++;
    return n;
  }, [
    isDocketScopedUser,
    selectedDocket,
    selectedSubCounty,
    selectedWard,
    selectedProjectCategory,
    selectedProjectStatus,
    selectedFinancialYear,
    selectedFundingSource,
    budgetPreset,
    completionPreset,
    selectedInspectionStatus,
  ]);

  const handleResetFilters = () => {
    if (!isDocketScopedUser) setSelectedDocket('all');
    setSelectedSubCounty('all');
    setSelectedWard('all');
    setSelectedCategory('all');
    setSelectedProjectCategory('all');
    setSelectedProjectStatus('all');
    setSelectedFinancialYear('all');
    setSelectedFundingSource('all');
    setBudgetPreset('all');
    setCompletionPreset('all');
    setSelectedVerification('all');
    setSelectedInspectionStatus('all');
    setSearchQuery('');
  };

  const fetchGisData = async (showLoadingState = true) => {
    try {
      if (showLoadingState) setLoading(true);
      setGisError(null);
      const { minBudget, maxBudget, minCompletion, maxCompletion } = resolvedRangeParams;
      const [featRes, intelRes, bndRes, dockRes, incRes, unlocRes, catRes, offRes] = await Promise.allSettled([
        api.getGisFeatures({
          docketId: selectedDocket !== 'all' ? selectedDocket : undefined,
          subCounty: selectedSubCounty !== 'all' ? selectedSubCounty : undefined,
          ward: selectedWard !== 'all' ? selectedWard : undefined,
          category: selectedCategory !== 'all' ? selectedCategory : undefined,
          projectCategory: selectedProjectCategory !== 'all' ? selectedProjectCategory : undefined,
          projectStatus: selectedProjectStatus !== 'all' ? selectedProjectStatus : undefined,
          financialYear: selectedFinancialYear !== 'all' ? selectedFinancialYear : undefined,
          fundingSource: selectedFundingSource !== 'all' ? selectedFundingSource : undefined,
          minBudget,
          maxBudget,
          minCompletion,
          maxCompletion,
          verificationStatus: selectedVerification !== 'all' ? selectedVerification : undefined,
          inspectionStatus: selectedInspectionStatus !== 'all' ? selectedInspectionStatus : undefined,
          search: searchQuery.trim() || undefined,
          limit: 300,
        }),
        api.getGisIntelligence({
          docketId: selectedDocket !== 'all' ? selectedDocket : undefined,
          subCounty: selectedSubCounty !== 'all' ? selectedSubCounty : undefined,
          ward: selectedWard !== 'all' ? selectedWard : undefined,
          projectCategory: selectedProjectCategory !== 'all' ? selectedProjectCategory : undefined,
          status: selectedProjectStatus !== 'all' ? selectedProjectStatus : undefined,
          financialYear: selectedFinancialYear !== 'all' ? selectedFinancialYear : undefined,
          fundingSource: selectedFundingSource !== 'all' ? selectedFundingSource : undefined,
          minBudget,
          maxBudget,
          minCompletion,
          maxCompletion,
          inspectionStatus: selectedInspectionStatus !== 'all' ? selectedInspectionStatus : undefined,
          search: searchQuery.trim() || undefined,
        }),
        api.getGisBoundaries('all', selectedSubCounty !== 'all' ? selectedSubCounty : undefined),
        api.getDockets(),
        api.getInfrastructureIssues({}),
        api.getUnlocatedProjects({}),
        api.getProjectCategories(selectedDocket !== 'all' ? selectedDocket : undefined),
        api.getLiveFieldOfficers({
          docketId: selectedDocket !== 'all' ? selectedDocket : undefined,
        }),
      ]);

      if (featRes.status === 'fulfilled') {
        setFeatures(featRes.value.features || []);
      } else {
        setGisError('Unable to load spatial infrastructure features from server.');
      }
      if (intelRes.status === 'fulfilled') {
        setIntelligence(intelRes.value);
      }
      if (bndRes.status === 'fulfilled') setBoundaries(bndRes.value.features || []);
      if (dockRes.status === 'fulfilled') {
        const dList = dockRes.value || [];
        setDockets(dList);
        if (dList.length > 0 && !newIncidentDocketId) {
          setNewIncidentDocketId(dList[0].id);
        }
      }
      if (incRes.status === 'fulfilled') setIncidents(incRes.value || []);
      if (unlocRes.status === 'fulfilled') setUnlocatedCount(unlocRes.value.count || 0);
      if (catRes.status === 'fulfilled' && Array.isArray(catRes.value)) {
        const names = Array.from(
          new Set(catRes.value.map((c: any) => c.category_name).filter(Boolean))
        ) as string[];
        setProjectCategoriesList(names.sort());
      }
      if (offRes.status === 'fulfilled' && Array.isArray(offRes.value?.officers)) {
        setLiveOfficersRaw(offRes.value.officers);
      }
      setLastUpdated(new Date());
    } catch (err: any) {
      console.error('Error loading GIS data:', err);
      setGisError(err?.message || 'Failed to load GIS spatial data.');
    } finally {
      if (showLoadingState) setLoading(false);
    }
  };

  const fetchImportLogs = async () => {
    try {
      const logs = await api.getGisImportLogs();
      setImportLogs(logs);
    } catch (err) {
      console.error('Error fetching import logs:', err);
    }
  };

  useEffect(() => {
    fetchGisData(true);
  }, [
    selectedDocket,
    selectedSubCounty,
    selectedWard,
    selectedCategory,
    selectedProjectCategory,
    selectedProjectStatus,
    selectedFinancialYear,
    selectedFundingSource,
    budgetPreset,
    completionPreset,
    selectedVerification,
    selectedInspectionStatus,
  ]);

  // Periodic Live GIS Polling (every 30 seconds)
  useEffect(() => {
    if (!isPolling) return;
    const interval = setInterval(() => {
      fetchGisData(false);
    }, 30000);
    return () => clearInterval(interval);
  }, [
    isPolling,
    selectedDocket,
    selectedSubCounty,
    selectedWard,
    selectedCategory,
    selectedProjectCategory,
    selectedProjectStatus,
    selectedFinancialYear,
    selectedFundingSource,
    budgetPreset,
    completionPreset,
    selectedVerification,
    selectedInspectionStatus,
    searchQuery,
  ]);

  useEffect(() => {
    if (activeTab === 'import_logs') {
      fetchImportLogs();
    }
  }, [activeTab]);

  useEffect(() => {
    if (verificationSeq > 0) {
      fetchGisData(false);
    }
  }, [verificationSeq]);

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

  const handleSubCountyFilterChange = (sc: string) => {
    setSelectedSubCounty(sc);
    setSelectedWard('all');
  };

  const handleToggleLayer = (layerKey: keyof ActiveLayersState) => {
    setActiveLayers(prev => ({ ...prev, [layerKey]: !prev[layerKey] }));
  };

  const availableWardsForSelectedSubCounty = useMemo(() => {
    if (selectedSubCounty !== 'all') {
      return wardsBySubCounty[selectedSubCounty] || [];
    }
    return Object.values(wardsBySubCounty).flat();
  }, [selectedSubCounty]);

  const effectiveCategoryOptions = useMemo(() => {
    const merged = new Set<string>([...projectCategoriesList, ...(intelligence?.filterOptions?.categories || [])]);
    return Array.from(merged).sort();
  }, [projectCategoriesList, intelligence?.filterOptions?.categories]);

  const handleIncidentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newIncidentTitle.trim() || !newIncidentDocketId) return;

    try {
      setIsSubmittingIncident(true);
      await api.createInfrastructureIssue({
        title: newIncidentTitle.trim(),
        category: newIncidentCategory,
        docketId: newIncidentDocketId,
        subCounty: newIncidentSubCounty,
        ward: newIncidentWard,
        priority: newIncidentPriority,
        description: newIncidentDescription.trim() || 'Service disruption reported on infrastructure.',
      });

      setShowReportIncidentModal(false);
      setNewIncidentTitle('');
      setNewIncidentDescription('');
      await fetchGisData();
    } catch (err: any) {
      alert(err.message || 'Error submitting incident');
    } finally {
      setIsSubmittingIncident(false);
    }
  };

  const handleUpdateIncidentStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeIncidentForResolve) return;

    try {
      await api.updateInfrastructureIssue(activeIncidentForResolve.id, {
        status: resolveIncidentStatus,
        resolutionNotes: resolveIncidentNotes.trim() || 'Remediation completed on site.',
      });
      setActiveIncidentForResolve(null);
      setResolveIncidentNotes('');
      await fetchGisData();
    } catch (err: any) {
      alert(err.message || 'Error updating incident');
    }
  };

  const dedupedFeatures = React.useMemo(() => {
    const seenIds = new Set<string>();
    const seenCoordNames = new Set<string>();
    const q = searchQuery.trim().toLowerCase();

    return features.filter(f => {
      const p = f.properties;
      const idKey = f.id || p.id;
      if (idKey && seenIds.has(idKey)) return false;
      if (p.linkedProjectId && seenIds.has(`proj:${p.linkedProjectId}`)) return false;

      if (f.geometry?.type === 'Point' && Array.isArray(f.geometry.coordinates)) {
        const coordNameKey = `${Number(f.geometry.coordinates[1]).toFixed(4)}|${Number(f.geometry.coordinates[0]).toFixed(4)}|${(p.name || '').trim().toLowerCase()}`;
        if (seenCoordNames.has(coordNameKey)) return false;
        seenCoordNames.add(coordNameKey);
      }

      if (idKey) seenIds.add(idKey);
      if (p.linkedProjectId) seenIds.add(`proj:${p.linkedProjectId}`);

      if (q) {
        const matches =
          p.name?.toLowerCase().includes(q) ||
          p.featureCode?.toLowerCase().includes(q) ||
          p.subCounty?.toLowerCase().includes(q) ||
          p.ward?.toLowerCase().includes(q) ||
          p.category?.toLowerCase().includes(q) ||
          p.docketName?.toLowerCase().includes(q);
        if (!matches) return false;
      }

      return true;
    });
  }, [features, searchQuery]);

  const activeIncidentsCount = incidents.filter(i => i.status !== 'resolved').length;
  const canManageGisImport = hasRole('governor', 'sys_admin', 'cecm');

  return (
    <div className={`h-full w-full flex-1 min-h-0 flex flex-col overflow-hidden ${activeTab === 'map' ? 'bg-[#050E09]' : 'bg-[#F3F5F4]'}`}>
      {/* Slim Single-Row GIS Workspace Strip (~42px) */}
      <div className="bg-[#05110A] text-slate-100 border-b border-[#1A3F28] px-3 sm:px-4 py-1.5 flex items-center justify-between gap-2 shrink-0 overflow-x-auto">
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('map')}
            className={`px-2.5 py-1 rounded text-xs font-medium transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'map'
                ? 'bg-[#14532D] text-white border border-emerald-500/60 font-semibold'
                : 'text-emerald-100/80 hover:text-white hover:bg-white/10'
            }`}
          >
            <Compass className="w-3.5 h-3.5 text-[#D4A72C]" />
            <span>Interactive Map</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('analytics')}
            className={`px-2.5 py-1 rounded text-xs font-medium transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'analytics'
                ? 'bg-[#14532D] text-white border border-emerald-500/60 font-semibold'
                : 'text-emerald-100/80 hover:text-white hover:bg-white/10'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5 text-[#D4A72C]" />
            <span>Geographic Analytics</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('register')}
            className={`px-2.5 py-1 rounded text-xs font-medium transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
              activeTab === 'register'
                ? 'bg-[#14532D] text-white border border-emerald-500/60 font-semibold'
                : 'text-emerald-100/80 hover:text-white hover:bg-white/10'
            }`}
          >
            <Database className="w-3.5 h-3.5 text-[#D4A72C]" />
            <span>Asset Register ({dedupedFeatures.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('incidents')}
            className={`px-2.5 py-1 rounded text-xs font-medium transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
              activeTab === 'incidents'
                ? 'bg-[#14532D] text-white border border-emerald-500/60 font-semibold'
                : 'text-emerald-100/80 hover:text-white hover:bg-white/10'
            }`}
          >
            <Wrench className="w-3.5 h-3.5 text-rose-400" />
            <span>Incidents{activeIncidentsCount > 0 ? ` (${activeIncidentsCount})` : ''}</span>
          </button>

          {canManageGisImport && (
            <button
              type="button"
              onClick={() => setActiveTab('import_logs')}
              className={`px-2.5 py-1 rounded text-xs font-medium transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'import_logs'
                  ? 'bg-[#14532D] text-white border border-emerald-500/60 font-semibold'
                  : 'text-emerald-100/80 hover:text-white hover:bg-white/10'
              }`}
            >
              <FileText className="w-3.5 h-3.5 text-[#D4A72C]" />
              <span>Import Logs</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowFiltersBar(prev => !prev)}
            className={`flex items-center gap-1 px-2.5 py-1 rounded border text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
              showFiltersBar || activeFiltersCount > 0
                ? 'bg-[#14532D] text-white border-[#D4A72C]/70'
                : 'bg-[#0A2013] hover:bg-[#10301D] text-slate-100 border-[#1E462D]'
            }`}
            title="Toggle 9-dimensional GIS map & analytics filters"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#D4A72C]" />
            <span>Filters{activeFiltersCount > 0 ? ` (${activeFiltersCount})` : ''}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowKpiStrip(prev => !prev)}
            className={`flex items-center gap-1 px-2.5 py-1 rounded border text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              showKpiStrip
                ? 'bg-[#14532D] text-white border-emerald-500/60'
                : 'bg-[#0A2013] hover:bg-[#10301D] text-slate-100 border-[#1E462D]'
            }`}
            title="Toggle dynamic GIS KPI cards strip"
          >
            <Layers className="w-3.5 h-3.5 text-[#10B981]" />
            <span>KPIs</span>
          </button>

          {unlocatedCount > 0 && (
            <button
              type="button"
              onClick={() => setShowUnlocatedDrawer(true)}
              className="flex items-center gap-1 px-2.5 py-1 bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 rounded border border-amber-400/40 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums"
              title="Review projects lacking verified coordinates"
            >
              <AlertTriangle className="w-3 h-3 text-amber-300" />
              <span>{unlocatedCount} Unlocated</span>
            </button>
          )}

          {canManageGisImport && (
            <button
              type="button"
              onClick={() => setShowImportModal(true)}
              className="flex items-center gap-1 px-2.5 py-1 bg-[#0A2013] hover:bg-[#10301D] text-slate-100 rounded border border-[#1E462D] text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <UploadCloud className="w-3.5 h-3.5 text-[#D4A72C]" />
              <span className="hidden lg:inline">Import Data</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsPolling(prev => !prev)}
            className="hidden md:flex items-center gap-1 px-2 py-1 bg-[#0A2013] hover:bg-[#10301D] text-emerald-200 rounded border border-[#1E462D] text-[11px] font-medium tabular-nums transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title={`Last synced at ${lastUpdated.toLocaleTimeString()}`}
          >
            <span>{isPolling ? 'Auto-Sync 30s' : 'Manual Sync'}</span>
          </button>

          <button
            type="button"
            onClick={() => fetchGisData(true)}
            disabled={loading}
            title="Refresh Spatial Features"
            className="flex items-center gap-1 px-2.5 py-1 bg-[#14532D] hover:bg-[#166534] text-white rounded border border-emerald-500/40 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-3 h-3 text-[#D4A72C] ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        </div>
      </div>

      {/* COLLAPSIBLE 8-KPI SUMMARY STRIP (Zero-Overlap Flow Block) */}
      {showKpiStrip && intelligence?.kpis && (
        <div className="bg-[#071B0F] border-b border-[#1A3F28] px-3 sm:px-4 py-2 shrink-0 overflow-x-auto">
          <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-2 min-w-0">
            <div className="bg-[#0B2415] border border-[#1E462D] rounded-lg px-2.5 py-1.5">
              <span className="text-[10px] text-emerald-200/75 block">Mapped Projects</span>
              <span className="text-sm font-bold text-white tabular-nums">
                {intelligence.kpis.mappedProjects} <span className="text-[10px] font-normal text-slate-400">/ {intelligence.kpis.totalProjects}</span>
              </span>
            </div>
            <div className="bg-[#0B2415] border border-[#1E462D] rounded-lg px-2.5 py-1.5">
              <span className="text-[10px] text-emerald-200/75 block">Completed</span>
              <span className="text-sm font-bold text-[#16A34A] tabular-nums">{intelligence.kpis.completedProjects}</span>
            </div>
            <div className="bg-[#0B2415] border border-[#1E462D] rounded-lg px-2.5 py-1.5">
              <span className="text-[10px] text-emerald-200/75 block">Ongoing</span>
              <span className="text-sm font-bold text-[#D4A72C] tabular-nums">{intelligence.kpis.ongoingProjects}</span>
            </div>
            <div className="bg-[#0B2415] border border-[#1E462D] rounded-lg px-2.5 py-1.5">
              <span className="text-[10px] text-emerald-200/75 block">Delayed</span>
              <span className="text-sm font-bold text-rose-400 tabular-nums">{intelligence.kpis.delayedProjects}</span>
            </div>
            <div className="bg-[#0B2415] border border-[#1E462D] rounded-lg px-2.5 py-1.5">
              <span className="text-[10px] text-emerald-200/75 block">Total Budget</span>
              <span className="text-sm font-bold text-white tabular-nums">{formatKES(intelligence.kpis.totalBudgetAllocated)}</span>
            </div>
            <div className="bg-[#0B2415] border border-[#1E462D] rounded-lg px-2.5 py-1.5">
              <span className="text-[10px] text-emerald-200/75 block">Expenditure</span>
              <span className="text-sm font-bold text-emerald-300 tabular-nums">{formatKES(intelligence.kpis.totalExpenditure)}</span>
            </div>
            <div className="bg-[#0B2415] border border-[#1E462D] rounded-lg px-2.5 py-1.5">
              <span className="text-[10px] text-emerald-200/75 block">Avg Completion</span>
              <span className="text-sm font-bold text-emerald-400 tabular-nums">{intelligence.kpis.averageCompletionPct}%</span>
            </div>
            <div className="bg-[#0B2415] border border-[#1E462D] rounded-lg px-2.5 py-1.5">
              <span className="text-[10px] text-emerald-200/75 block">Wards Covered</span>
              <span className="text-sm font-bold text-[#D4A72C] tabular-nums">
                {intelligence.kpis.wardsWithProjects} / {intelligence.kpis.totalOfficialWards}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* COLLAPSIBLE 9-FILTER INTELLIGENCE BAR */}
      {showFiltersBar && (
        <div className="bg-[#071B0F] border-b border-[#1A3F28] px-3 sm:px-4 py-2.5 shrink-0 text-xs text-slate-100 max-h-[55vh] overflow-y-auto">
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 xl:grid-cols-9 gap-2 items-end">
            {/* 1. Department */}
            <div>
              <label className="block text-[10px] font-semibold uppercase tracking-wider text-emerald-300 mb-0.5">
                Department
              </label>
              <select
                value={selectedDocket}
                disabled={isDocketScopedUser}
                onChange={e => {
                  setSelectedDocket(e.target.value);
                  setSelectedProjectCategory('all');
                }}
                aria-label="Filter by Department"
                className="w-full bg-[#0B2014] border border-[#1E462D] rounded px-2 py-1 text-[11px] text-slate-100 disabled:opacity-60"
              >
                <option value="all">All Departments</option>
                {dockets.map(d => (
                  <option key={d.id} value={d.id}>
                    {d.abbreviation} — {d.name}
                  </option>
                ))}
              </select>
            </div>

            {/* 2. Sub-County */}
            <div>
              <label className="block text-[10px] font-semibold uppercase tracking-wider text-emerald-300 mb-0.5">
                Sub-County
              </label>
              <select
                value={selectedSubCounty}
                onChange={e => handleSubCountyFilterChange(e.target.value)}
                aria-label="Filter by Sub-County"
                className="w-full bg-[#0B2014] border border-[#1E462D] rounded px-2 py-1 text-[11px] text-slate-100"
              >
                <option value="all">All 4 Sub-Counties</option>
                <option value="Keiyo North">Keiyo North</option>
                <option value="Keiyo South">Keiyo South</option>
                <option value="Marakwet East">Marakwet East</option>
                <option value="Marakwet West">Marakwet West</option>
              </select>
            </div>

            {/* 3. Ward */}
            <div>
              <label className="block text-[10px] font-semibold uppercase tracking-wider text-emerald-300 mb-0.5">
                Ward
              </label>
              <select
                value={selectedWard}
                onChange={e => setSelectedWard(e.target.value)}
                aria-label="Filter by Ward"
                className="w-full bg-[#0B2014] border border-[#1E462D] rounded px-2 py-1 text-[11px] text-slate-100"
              >
                <option value="all">All Wards ({availableWardsForSelectedSubCounty.length})</option>
                {availableWardsForSelectedSubCounty.map(w => (
                  <option key={w} value={w}>
                    {w} Ward
                  </option>
                ))}
              </select>
            </div>

            {/* 4. Project Category */}
            <div>
              <label className="block text-[10px] font-semibold uppercase tracking-wider text-emerald-300 mb-0.5">
                Project Category
              </label>
              <select
                value={selectedProjectCategory}
                onChange={e => setSelectedProjectCategory(e.target.value)}
                aria-label="Filter by Project Category"
                className="w-full bg-[#0B2014] border border-[#1E462D] rounded px-2 py-1 text-[11px] text-slate-100"
              >
                <option value="all">All Categories</option>
                {effectiveCategoryOptions.map(cat => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            {/* 5. Project Status */}
            <div>
              <label className="block text-[10px] font-semibold uppercase tracking-wider text-emerald-300 mb-0.5">
                Project Status
              </label>
              <select
                value={selectedProjectStatus}
                onChange={e => setSelectedProjectStatus(e.target.value)}
                aria-label="Filter by Project Status"
                className="w-full bg-[#0B2014] border border-[#1E462D] rounded px-2 py-1 text-[11px] text-slate-100"
              >
                <option value="all">All Statuses</option>
                <option value="completed">Completed</option>
                <option value="ongoing">Ongoing</option>
                <option value="delayed">Delayed</option>
                <option value="pending">Pending</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>

            {/* 6. Financial Year */}
            <div>
              <label className="block text-[10px] font-semibold uppercase tracking-wider text-emerald-300 mb-0.5">
                Financial Year
              </label>
              <select
                value={selectedFinancialYear}
                onChange={e => setSelectedFinancialYear(e.target.value)}
                aria-label="Filter by Financial Year"
                className="w-full bg-[#0B2014] border border-[#1E462D] rounded px-2 py-1 text-[11px] text-slate-100"
              >
                <option value="all">All Financial Years</option>
                {(intelligence?.filterOptions?.financialYears || []).map(fy => (
                  <option key={fy} value={fy}>
                    FY {fy}
                  </option>
                ))}
              </select>
            </div>

            {/* 7. Funding Source */}
            <div>
              <label className="block text-[10px] font-semibold uppercase tracking-wider text-emerald-300 mb-0.5">
                Funding Source
              </label>
              <select
                value={selectedFundingSource}
                onChange={e => setSelectedFundingSource(e.target.value)}
                aria-label="Filter by Funding Source"
                className="w-full bg-[#0B2014] border border-[#1E462D] rounded px-2 py-1 text-[11px] text-slate-100"
              >
                <option value="all">All Funding Sources</option>
                {(intelligence?.filterOptions?.fundingSources || []).map(fs => (
                  <option key={fs} value={fs}>
                    {fs}
                  </option>
                ))}
              </select>
            </div>

            {/* 8. Budget Range */}
            <div>
              <label className="block text-[10px] font-semibold uppercase tracking-wider text-emerald-300 mb-0.5">
                Budget Range
              </label>
              <select
                value={budgetPreset}
                onChange={e => setBudgetPreset(e.target.value as any)}
                aria-label="Filter by Budget Range"
                className="w-full bg-[#0B2014] border border-[#1E462D] rounded px-2 py-1 text-[11px] text-slate-100"
              >
                <option value="all">All Budgets</option>
                <option value="under_5m">Under KES 5M</option>
                <option value="5m_20m">KES 5M – 20M</option>
                <option value="20m_50m">KES 20M – 50M</option>
                <option value="over_50m">Above KES 50M</option>
              </select>
            </div>

            {/* 9. Completion % */}
            <div>
              <label className="block text-[10px] font-semibold uppercase tracking-wider text-emerald-300 mb-0.5">
                Completion %
              </label>
              <select
                value={completionPreset}
                onChange={e => setCompletionPreset(e.target.value as any)}
                aria-label="Filter by Completion Percentage"
                className="w-full bg-[#0B2014] border border-[#1E462D] rounded px-2 py-1 text-[11px] text-slate-100"
              >
                <option value="all">0% – 100%</option>
                <option value="0_25">0% – 25%</option>
                <option value="26_50">26% – 50%</option>
                <option value="51_75">51% – 75%</option>
                <option value="76_99">76% – 99%</option>
                <option value="100">100% Complete</option>
              </select>
            </div>

            {/* 10. Inspection Verification Status & Reset */}
            <div className="flex items-end gap-1.5">
              <div className="flex-1 min-w-0">
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-emerald-300 mb-0.5">
                  Inspection Status
                </label>
                <select
                  value={selectedInspectionStatus}
                  onChange={e => setSelectedInspectionStatus(e.target.value)}
                  aria-label="Filter by Inspection Verification Status"
                  className="w-full bg-[#0B2014] border border-[#1E462D] rounded px-2 py-1 text-[11px] text-slate-100"
                >
                  <option value="all">All Verification States</option>
                  <option value="verified">Engineer Verified</option>
                  <option value="awaiting_verification">Awaiting Verification</option>
                  <option value="evidence_requested">Evidence Requested</option>
                  <option value="rejected">Rejected / Snags</option>
                  <option value="uninspected">Uninspected Projects</option>
                </select>
              </div>

              {activeFiltersCount > 0 && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  title="Reset all filters"
                  className="px-2 py-1 rounded bg-rose-950/80 hover:bg-rose-900 border border-rose-500/40 text-rose-200 text-[11px] font-semibold whitespace-nowrap cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* VIEW 1: FULL-SCREEN INTERACTIVE COUNTY GIS MAP */}
      {activeTab === 'map' && (
        <div className="flex-1 min-h-0 w-full relative flex flex-col bg-[#050E09]">
          <CountyMap
            features={dedupedFeatures}
            boundaries={boundaries}
            wardSummaries={intelligence?.byWard || []}
            incidents={incidents}
            liveOfficers={liveOfficers}
            onVerifyProjectSite={onOpenSiteVerification}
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
            onViewFullProject={projectId => setInvestigatingProjectId(projectId)}
            selectedFeatureId={selectedFeature?.id}
            selectedFeature={selectedFeature}
            onSelectFeature={f => setSelectedFeature(f)}
            onClearSelectedFeature={() => setSelectedFeature(null)}
            onInspectFeature={f => setInspectingFeature(f)}
            onSelectIncident={inc => setActiveIncidentForResolve(inc)}
            onEnterCoordinates={(lat, lng) => {
              setProjectToPin({
                id: `proj-manual-${Date.now()}`,
                title: 'New Spatial Infrastructure Project',
                project_code: `EMC/PIN/${Date.now().toString().slice(-4)}`,
                sub_county: selectedSubCounty !== 'all' ? selectedSubCounty : 'Keiyo North',
                ward: 'Kamariny',
                latitude: lat,
                longitude: lng,
              });
            }}
            flyToLocation={flyToLocation}
            activeLayers={activeLayers}
            onToggleLayer={handleToggleLayer}
            focusSubCounty={selectedSubCounty}
            onFocusSubCountyChange={handleSubCountyFilterChange}
            dockets={dockets}
            selectedDocket={selectedDocket}
            onDocketChange={val => {
              setSelectedDocket(val);
              setSelectedProjectCategory('all');
            }}
            projectCategories={effectiveCategoryOptions}
            selectedProjectCategory={selectedProjectCategory}
            onProjectCategoryChange={setSelectedProjectCategory}
            selectedProjectStatus={selectedProjectStatus}
            onProjectStatusChange={setSelectedProjectStatus}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            triggerExportSignal={exportSignal}
            loading={loading}
            error={gisError}
            onRefresh={() => fetchGisData(true)}
            className="flex-1 w-full h-full min-h-0 rounded-none border-0"
          />
        </div>
      )}

      {/* NON-MAP WORKSPACE TABS (Scrollable Content Shell) */}
      {activeTab !== 'map' && (
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-4">
      {/* VIEW 1B: GEOGRAPHIC ANALYTICS & SPATIAL INTELLIGENCE */}
      {activeTab === 'analytics' && (
        <GisAnalyticsPanel
          intelligence={intelligence}
          loading={loading}
          onSelectWard={(subCounty, ward) => {
            setDrilldownSubCounty(subCounty);
            setDrilldownWard(ward);
            setShowDrilldown(true);
          }}
          onSelectSubCounty={subCounty => {
            setDrilldownSubCounty(subCounty);
            setDrilldownWard(null);
            setShowDrilldown(true);
          }}
          onFocusMapLocation={(lat, lng) => {
            setFlyToLocation({ lat, lng, zoom: 14 });
            setActiveTab('map');
          }}
        />
      )}
      {/* VIEW 2: INFRASTRUCTURE ASSET REGISTER (SEARCHABLE TABLE) */}
      {activeTab === 'register' && (
        <div className="bg-white rounded-lg border border-slate-200 overflow-hidden shadow-xs">
          <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-bold text-slate-900 text-sm">
                County Infrastructure Asset & Georeferenced Register
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {features.length} persistent spatial assets recorded in official Elgeyo-Marakwet spatial database
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono text-slate-400">Showing {dedupedFeatures.length} Assets</span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[10px] font-bold tracking-wider">
                <tr>
                  <th className="py-3 px-4">Feature Code</th>
                  <th className="py-3 px-4">Asset Name</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Docket</th>
                  <th className="py-3 px-4">Sub-County & Ward</th>
                  <th className="py-3 px-4">Geometry</th>
                  <th className="py-3 px-4">Verification</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {dedupedFeatures.map(f => {
                  const p = f.properties;
                  return (
                    <tr
                      key={p.id}
                      className="hover:bg-slate-50/80 transition-colors cursor-pointer"
                      onClick={() => setInspectingFeature(f)}
                    >
                      <td className="py-3 px-4 font-mono font-bold text-[#0F2444]">{p.featureCode}</td>
                      <td className="py-3 px-4">
                        <span className="font-semibold text-slate-900 block">{p.name}</span>
                        {getPhotosForFeature(f).length > 0 && (
                          <span className="inline-flex items-center gap-1 text-[10px] text-emerald-700 font-semibold mt-0.5">
                            <Camera className="w-3 h-3" /> {getPhotosForFeature(f).length} location photo{getPhotosForFeature(f).length > 1 ? 's' : ''}
                          </span>
                        )}
                        {p.projectTitle && (
                          <span className="text-[10px] text-slate-400 truncate block mt-0.5">
                            Linked: {p.projectTitle}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-600 capitalize">
                        {p.category.replace('_', ' ')}
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-mono font-semibold text-[#0F2444] px-1.5 py-0.5 bg-slate-100 rounded text-[10px]">
                          {p.docketAbbreviation || p.docketName}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-medium text-slate-800 block">{p.subCounty}</span>
                        <span className="text-[10px] text-slate-400">{p.ward} Ward</span>
                      </td>
                      <td className="py-3 px-4 font-mono text-[10px] text-slate-600">
                        {f.geometry?.type || 'Point'}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                            p.verificationStatus === 'survey_grade'
                              ? 'bg-emerald-100 text-emerald-800'
                              : p.verificationStatus === 'field_verified'
                              ? 'bg-blue-100 text-blue-800'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {p.verificationStatus?.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right" onClick={e => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-2">
                          {f.geometry?.type === 'Point' && Array.isArray(f.geometry.coordinates) && (
                            <button
                              onClick={() => {
                                const [lng, lat] = f.geometry.coordinates;
                                setSelectedFeature(f);
                                setFlyToLocation({ lat, lng, zoom: 16 });
                                setActiveTab('map');
                              }}
                              className="px-2 py-1 bg-[#0F2444]/5 hover:bg-[#0F2444] text-[#0F2444] hover:text-white rounded font-semibold text-[11px] transition-colors flex items-center gap-1 shadow-2xs"
                              title="Zoom & Fly to Hospital / Asset on Map"
                            >
                              <Navigation className="w-3 h-3 text-[#D4A72C]" />
                              <span>Go to Location</span>
                            </button>
                          )}
                          <button
                            onClick={() => {
                              setInspectingFeature(f);
                            }}
                            className="text-[#C5A059] font-semibold hover:underline text-xs"
                          >
                            Inspect →
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VIEW 3: INCIDENT DESK & SERVICE DISRUPTIONS */}
      {activeTab === 'incidents' && (() => {
        const filteredIncidents = incidents.filter(i => {
          if (incidentStatusFilter !== 'all' && i.status !== incidentStatusFilter) return false;
          if (incidentPriorityFilter !== 'all' && i.priority !== incidentPriorityFilter) return false;
          return true;
        });
        return (
        <div className="space-y-4">
          <div className="bg-white rounded-lg border border-slate-200 p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Status</label>
                <select
                  value={incidentStatusFilter}
                  onChange={e => setIncidentStatusFilter(e.target.value)}
                  className="border border-slate-200 rounded px-2.5 py-1.5 text-xs bg-slate-50"
                >
                  <option value="all">All Incident Statuses</option>
                  <option value="reported">Reported</option>
                  <option value="under_investigation">Under Investigation</option>
                  <option value="contractor_dispatched">Contractor / Crew Dispatched</option>
                  <option value="resolved">Resolved & Restored</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Priority</label>
                <select
                  value={incidentPriorityFilter}
                  onChange={e => setIncidentPriorityFilter(e.target.value)}
                  className="border border-slate-200 rounded px-2.5 py-1.5 text-xs bg-slate-50"
                >
                  <option value="all">All Priorities</option>
                  <option value="emergency">Emergency / Impassable</option>
                  <option value="high">High Severity</option>
                  <option value="medium">Medium</option>
                  <option value="routine">Routine</option>
                </select>
              </div>
            </div>

            <button
              onClick={() => setShowReportIncidentModal(true)}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white font-semibold rounded text-xs transition-colors self-start sm:self-auto"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>Report Infrastructure Incident</span>
            </button>
          </div>

          {filteredIncidents.length === 0 ? (
            <div className="p-12 text-center bg-white rounded-lg border border-slate-200">
              <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
              <h3 className="text-sm font-bold text-slate-800">No Active Service Disruptions</h3>
              <p className="text-xs text-slate-500 mt-1">
                Zero infrastructure emergency washouts or damage reports match the selected filters.
              </p>
            </div>
          ) : (
            <div className="bg-white rounded-lg border border-slate-200 overflow-hidden shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[10px] font-bold tracking-wider">
                    <tr>
                      <th className="py-3 px-4">Ref Code</th>
                      <th className="py-3 px-4">Incident Description</th>
                      <th className="py-3 px-4">Sub-County & Ward</th>
                      <th className="py-3 px-4">Priority</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredIncidents.map(inc => (
                      <tr key={inc.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-mono font-bold text-[#0F2444]">{inc.issue_code}</td>
                        <td className="py-3 px-4 max-w-sm">
                          <p className="font-semibold text-slate-800">{inc.title}</p>
                          <p className="text-[11px] text-slate-500 line-clamp-2 mt-0.5">{inc.description}</p>
                          {inc.resolution_notes && (
                            <div className="mt-1.5 p-1.5 bg-emerald-50 rounded border border-emerald-200 text-[10px] text-emerald-800">
                              <strong>Remediation:</strong> {inc.resolution_notes}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <span className="font-semibold text-slate-800 block">{inc.sub_county}</span>
                          <span className="text-[10px] text-slate-500">{inc.ward} Ward</span>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              inc.priority === 'emergency'
                                ? 'bg-rose-100 text-rose-800'
                                : inc.priority === 'high'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {inc.priority}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              inc.status === 'resolved'
                                ? 'bg-emerald-100 text-emerald-800'
                                : inc.status === 'contractor_dispatched'
                                ? 'bg-blue-100 text-blue-800'
                                : 'bg-rose-50 text-rose-700'
                            }`}
                          >
                            {inc.status?.replace('_', ' ')}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            onClick={() => {
                              setActiveIncidentForResolve(inc);
                              setResolveIncidentStatus(inc.status === 'resolved' ? 'resolved' : 'resolved');
                              setResolveIncidentNotes(inc.resolution_notes || '');
                            }}
                            className="px-2.5 py-1 text-[11px] bg-slate-100 hover:bg-[#0F2444] hover:text-white text-slate-700 font-semibold rounded border border-slate-200 transition-colors"
                          >
                            Update / Action
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
        );
      })()}

      {/* VIEW 4: SPATIAL IMPORT LOGS & QC AUDIT */}
      {activeTab === 'import_logs' && (
        <div className="bg-white rounded-lg border border-slate-200 overflow-hidden shadow-xs space-y-4 p-5">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div>
              <h3 className="font-bold text-slate-900 text-sm">Spatial Dataset Ingestion Audit Ledger</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Historical record of GeoJSON and CSV cadastral uploads, geometries validated, and commit actors.
              </p>
            </div>
            <button
              onClick={() => setShowImportModal(true)}
              className="px-3.5 py-1.5 bg-[#0F2444] text-white font-semibold rounded text-xs hover:bg-[#183B70]"
            >
              Upload New Dataset
            </button>
          </div>

          {importLogs.length === 0 ? (
            <p className="text-center py-10 text-xs text-slate-400">No spatial datasets imported yet.</p>
          ) : (
            <div className="border border-slate-200 rounded overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[10px] font-bold">
                  <tr>
                    <th className="p-3">File Name & Type</th>
                    <th className="p-3">Total Records</th>
                    <th className="p-3">Valid Features</th>
                    <th className="p-3">Imported By</th>
                    <th className="p-3">Conflict Resolution</th>
                    <th className="p-3 text-right">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {importLogs.map(log => (
                    <tr key={log.id} className="hover:bg-slate-50">
                      <td className="p-3">
                        <span className="font-semibold text-slate-800">{log.filename}</span>
                        <span className="text-[10px] font-mono text-slate-400 uppercase ml-2">
                          ({log.file_type})
                        </span>
                      </td>
                      <td className="p-3 font-mono">{log.total_features}</td>
                      <td className="p-3 font-mono text-emerald-700 font-semibold">{log.valid_features}</td>
                      <td className="p-3">{log.imported_by_name}</td>
                      <td className="p-3 capitalize text-slate-600">{log.conflict_resolution}</td>
                      <td className="p-3 text-right font-mono text-slate-400 text-[11px]">{log.imported_at}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
        </div>
      )}

      {/* SLIDE-OUT / MODAL FOR FULL FEATURE DOSSIER */}
      {inspectingFeature && (
        <GisFeatureDetailModal
          feature={inspectingFeature}
          onClose={() => setInspectingFeature(null)}
          onNavigateToProject={onNavigateToProject}
          onOpenSiteVerification={onOpenSiteVerification}
          onFocusOnMap={(lat, lng) => {
            setSelectedFeature(inspectingFeature);
            setInspectingFeature(null);
            setActiveTab('map');
            setFlyToLocation({ lat, lng, zoom: 16 });
          }}
          onUpdateLocation={feat => {
            const p = feat.properties;
            setProjectToPin({
              id: p.linkedProjectId || p.id,
              title: p.name,
              project_code: p.featureCode,
              sub_county: p.subCounty,
              ward: p.ward,
              latitude: feat.geometry?.type === 'Point' ? feat.geometry.coordinates[1] : null,
              longitude: feat.geometry?.type === 'Point' ? feat.geometry.coordinates[0] : null,
            });
            setInspectingFeature(null);
          }}
          onReportIncident={feat => {
            const p = feat.properties;
            setNewIncidentTitle(`Service Disruption at ${p.name}`);
            setNewIncidentDocketId(p.docketId);
            setNewIncidentSubCounty(p.subCounty);
            setNewIncidentWard(p.ward);
            setShowReportIncidentModal(true);
            setInspectingFeature(null);
          }}
        />
      )}

      {/* UNLOCATED PROJECTS DRAWER */}
      <UnlocatedProjectsDrawer
        isOpen={showUnlocatedDrawer}
        onClose={() => setShowUnlocatedDrawer(false)}
        onPinProject={prj => {
          setProjectToPin(prj);
          setShowUnlocatedDrawer(false);
        }}
      />

      {/* LOCATION PINNING MODAL */}
      {projectToPin && (
        <LocationPinModal
          projectId={projectToPin.id}
          projectTitle={projectToPin.title}
          projectCode={projectToPin.project_code}
          subCounty={projectToPin.sub_county}
          ward={projectToPin.ward}
          currentLat={projectToPin.latitude}
          currentLng={projectToPin.longitude}
          onClose={() => setProjectToPin(null)}
          onSuccess={() => {
            setProjectToPin(null);
            fetchGisData();
          }}
        />
      )}

      {/* GIS IMPORT MODAL */}
      {showImportModal && (
        <GisImportModal
          onClose={() => setShowImportModal(false)}
          onImportSuccess={() => {
            fetchGisData();
          }}
        />
      )}

      {/* REPORT INCIDENT MODAL (LIVE OPERATIONS) */}
      {showReportIncidentModal && (
        <div className="fixed inset-0 z-[9999] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-lg shadow-xl border border-slate-200 w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden text-xs">
            <div className="p-4 bg-rose-950 text-white flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold flex items-center gap-1.5">
                  <Wrench className="w-4 h-4 text-rose-400" />
                  <span>Report Infrastructure Service Disruption</span>
                </h3>
                <p className="text-[11px] text-rose-200">Elgeyo-Marakwet Emergency Public Works Incident Desk</p>
              </div>
              <button
                onClick={() => setShowReportIncidentModal(false)}
                className="text-slate-300 hover:text-white p-1 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleIncidentSubmit} className="p-5 overflow-y-auto flex-1 space-y-4">
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Incident Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Landslide Blockage on Metkei Escarpment Road"
                  value={newIncidentTitle}
                  onChange={e => setNewIncidentTitle(e.target.value)}
                  className="w-full border border-slate-300 rounded px-3 py-2 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">Category *</label>
                  <select
                    value={newIncidentCategory}
                    onChange={e => setNewIncidentCategory(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2.5 py-2 text-xs bg-white"
                  >
                    <option value="road_washout">Road Washout / Mudslide</option>
                    <option value="furrow_leak">Irrigation Furrow Collapse</option>
                    <option value="water_pipeline">Gravity Pipeline Burst</option>
                    <option value="bridge_damage">Footbridge / Culvert Damage</option>
                    <option value="health_facility">Health Facility Disruption</option>
                    <option value="other">Other Public Infrastructure</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-800 mb-1">Priority Level *</label>
                  <select
                    value={newIncidentPriority}
                    onChange={e => setNewIncidentPriority(e.target.value as any)}
                    className="w-full border border-slate-300 rounded px-2.5 py-2 text-xs bg-white"
                  >
                    <option value="emergency">Emergency (Immediate Risk)</option>
                    <option value="high">High Priority</option>
                    <option value="medium">Medium Priority</option>
                    <option value="routine">Routine</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">Sub-County *</label>
                  <select
                    value={newIncidentSubCounty}
                    onChange={e => {
                      setNewIncidentSubCounty(e.target.value);
                      const wards = wardsBySubCounty[e.target.value] || [];
                      setNewIncidentWard(wards[0] || '');
                    }}
                    className="w-full border border-slate-300 rounded px-2.5 py-2 text-xs bg-white"
                  >
                    <option value="Keiyo North">Keiyo North</option>
                    <option value="Keiyo South">Keiyo South</option>
                    <option value="Marakwet East">Marakwet East</option>
                    <option value="Marakwet West">Marakwet West</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-800 mb-1">Ward *</label>
                  <select
                    value={newIncidentWard}
                    onChange={e => setNewIncidentWard(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2.5 py-2 text-xs bg-white"
                  >
                    {(wardsBySubCounty[newIncidentSubCounty] || []).map(w => (
                      <option key={w} value={w}>
                        {w} Ward
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-800 mb-1">Responsible Docket *</label>
                <select
                  required
                  value={newIncidentDocketId}
                  onChange={e => setNewIncidentDocketId(e.target.value)}
                  className="w-full border border-slate-300 rounded px-2.5 py-2 text-xs bg-white"
                >
                  {dockets.map(d => (
                    <option key={d.id} value={d.id}>
                      {d.abbreviation} — {d.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-800 mb-1">Incident Description *</label>
                <textarea
                  rows={3}
                  required
                  placeholder="Detail exact km mark, affected transport link, communities cut off, or water cutoff..."
                  value={newIncidentDescription}
                  onChange={e => setNewIncidentDescription(e.target.value)}
                  className="w-full border border-slate-300 rounded px-3 py-2 text-xs"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowReportIncidentModal(false)}
                  className="px-3.5 py-1.5 border border-slate-300 rounded font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingIncident}
                  className="px-4 py-2 bg-rose-600 text-white rounded font-semibold hover:bg-rose-700 flex items-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{isSubmittingIncident ? 'Submitting...' : 'Transmit Incident Report'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RESOLVE / UPDATE INCIDENT STATUS MODAL */}
      {activeIncidentForResolve && (
        <div className="fixed inset-0 z-[9999] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl border border-slate-200 w-full max-w-md overflow-hidden text-xs">
            <div className="p-4 bg-[#0F2444] text-white flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold">Update Infrastructure Incident</h3>
                <p className="text-[11px] text-slate-300">
                  {activeIncidentForResolve.issue_code} — {activeIncidentForResolve.title}
                </p>
              </div>
              <button
                onClick={() => setActiveIncidentForResolve(null)}
                className="text-slate-300 hover:text-white p-1 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleUpdateIncidentStatus} className="p-5 space-y-4">
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Operational Status *</label>
                <select
                  value={resolveIncidentStatus}
                  onChange={e => setResolveIncidentStatus(e.target.value as any)}
                  className="w-full border border-slate-300 rounded px-2.5 py-2 text-xs bg-white font-semibold"
                >
                  <option value="under_investigation">Under Investigation / Site Visit</option>
                  <option value="contractor_dispatched">Contractor / Heavy Plant Machinery Dispatched</option>
                  <option value="resolved">Resolved / Facility Service Fully Restored</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-800 mb-1">Resolution & Verification Notes *</label>
                <textarea
                  rows={3}
                  required
                  placeholder="Describe works carried out, contractor or crew responsible, and restoration status..."
                  value={resolveIncidentNotes}
                  onChange={e => setResolveIncidentNotes(e.target.value)}
                  className="w-full border border-slate-300 rounded px-3 py-2 text-xs"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setActiveIncidentForResolve(null)}
                  className="px-3.5 py-1.5 border border-slate-300 rounded font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#0F2444] text-white rounded font-semibold hover:bg-[#183B70]"
                >
                  Commit Update
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* WARD & SUB-COUNTY GEOGRAPHIC DRILL-DOWN PANEL */}
      <WardDrilldownPanel
        isOpen={showDrilldown}
        intelligence={intelligence}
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
        onViewFullProject={pid => setInvestigatingProjectId(pid)}
        onFocusProjectOnMap={(lat, lng, pid) => {
          setFlyToLocation({ lat, lng, zoom: 16 });
          setActiveTab('map');
          if (pid) {
            const match = dedupedFeatures.find(f => f.properties?.linkedProjectId === pid || f.id === pid);
            if (match) setSelectedFeature(match);
          }
        }}
        onClose={() => setShowDrilldown(false)}
      />

      {/* VIEW FULL PROJECT EXECUTIVE DOSSIER MODAL */}
      {investigatingProjectId && (
        <ProjectInvestigationModal
          projectId={investigatingProjectId}
          onClose={() => setInvestigatingProjectId(null)}
          onNavigateToProject={id => {
            setInvestigatingProjectId(null);
            if (onNavigateToProject) onNavigateToProject(id);
          }}
        />
      )}
    </div>
  );
};
