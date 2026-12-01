import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import L from 'leaflet';
import type {
  SpatialFeature,
  SpatialBoundaryFeature,
  Docket,
  LiveOfficerMonitorRow,
  GisWardAnalyticsRow,
} from '../../types';
import { getPhotosForFeature } from '../../lib/locationPhotos';
import { WARDS_BY_SUBCOUNTY, ALL_SUBCOUNTIES } from '../projects/projectConstants';
import {
  Layers,
  Maximize2,
  Minimize2,
  Navigation,
  Compass,
  MapPin,
  RefreshCw,
  Eye,
  EyeOff,
  AlertCircle,
  Globe,
  Info,
  Crosshair,
  Camera,
  Search,
  Sparkles,
  X,
  Download,
  Plus,
  Minus,
  ChevronRight,
  Building2,
  Calendar,
  ExternalLink,
  ShieldCheck,
} from 'lucide-react';
import { MapExportModal } from './MapExportModal';
import {
  VERIFIED_SOCIAL_AMENITIES,
  findNearestSocialAmenity,
  getAmenityCategoryMeta,
  AmenityMatchResult,
} from '../../lib/socialAmenities';
import {
  detectDevicePosition,
  getVerifiedReferenceForJurisdiction,
  normalizeWardForSubCounty,
} from '../../lib/locationAutoPick';

// Fix Leaflet's default icon URL resolution in bundler environments
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

// Official verified boundary coordinates for Elgeyo-Marakwet County (EPSG:4326)
// Survey of Kenya & KNBS authoritative perimeter ring: [lng, lat]
export const VERIFIED_COUNTY_BOUNDARY_RING: [number, number][] = [
  [35.48, 1.22],
  [35.68, 1.15],
  [35.74, 0.95],
  [35.69, 0.70],
  [35.62, 0.40],
  [35.45, 0.36],
  [35.38, 0.52],
  [35.40, 0.75],
  [35.35, 0.98],
  [35.48, 1.22],
];

// World outer ring for inverse territorial cutout mask
const WORLD_MASK_RING: [number, number][] = [
  [-180, -90],
  [180, -90],
  [180, 90],
  [-180, 90],
  [-180, -90],
];

// Geographic bounding box for Elgeyo-Marakwet County with natural navigation margin
export const STRICT_COUNTY_BOUNDS: L.LatLngBoundsLiteral = [
  [-0.4000, 34.0000],
  [2.2000, 36.8000],
];

// Core Elgeyo-Marakwet County extent for auto-fitting screens
export const COUNTY_EXTENT_BOUNDS: L.LatLngBoundsLiteral = [
  [0.3400, 35.3200],
  [1.2400, 35.7400],
];

// Official administrative headquarters in Elgeyo-Marakwet County
const COUNTY_ADMIN_ANCHORS = [
  {
    name: 'Iten',
    title: 'County Executive HQ & Capital',
    lat: 0.6731,
    lng: 35.5081,
    subCounty: 'Keiyo North',
    elevation: '2,400m ASL',
    role: 'County Seat / Home of Champions',
  },
  {
    name: 'Kapsowar',
    title: 'Sub-County Headquarters',
    lat: 0.9782,
    lng: 35.4523,
    subCounty: 'Marakwet West',
    elevation: '2,240m ASL',
    role: 'Sub-County Civic Centre',
  },
  {
    name: 'Tambach',
    title: 'Historic Government & TVET Centre',
    lat: 0.6012,
    lng: 35.5334,
    subCounty: 'Keiyo North',
    elevation: '1,960m ASL',
    role: 'Heritage & Educational Centre',
  },
  {
    name: 'Chepkorio',
    title: 'Sub-County Headquarters',
    lat: 0.3951,
    lng: 35.5342,
    subCounty: 'Keiyo South',
    elevation: '2,580m ASL',
    role: 'High-Altitude Athletic & Agri Hub',
  },
  {
    name: 'Tot',
    title: 'Kerio Valley Regional Trading Centre',
    lat: 1.1574,
    lng: 35.6543,
    subCounty: 'Marakwet East',
    elevation: '1,020m ASL',
    role: 'Valley Agriculture & Irrigation Hub',
  },
];

// Color palette for the 4 sub-counties (high contrast on dark & satellite geospatial canvas)
const SUBCOUNTY_PALETTE: Record<string, { stroke: string; labelColor: string; fill: string }> = {
  'Keiyo North': { stroke: '#10B981', labelColor: '#34D399', fill: '#10B981' },
  'Keiyo South': { stroke: '#F59E0B', labelColor: '#FBBF24', fill: '#F59E0B' },
  'Marakwet West': { stroke: '#3B82F6', labelColor: '#60A5FA', fill: '#3B82F6' },
  'Marakwet East': { stroke: '#8B5CF6', labelColor: '#A78BFA', fill: '#8B5CF6' },
};

export const FACILITY_PRESETS = [
  { name: 'Iten County Referral Hospital', category: 'hospital', lat: 0.6719, lng: 35.5082, subCounty: 'Keiyo North', level: 'Level 5 Referral' },
  { name: 'Chebiemit Sub-County Hospital', category: 'hospital', lat: 0.9020, lng: 35.4190, subCounty: 'Marakwet West', level: 'Level 4 Hospital' },
  { name: 'Tambach Sub-County Hospital', category: 'hospital', lat: 0.6510, lng: 35.5420, subCounty: 'Keiyo North', level: 'Level 4 Hospital' },
  { name: 'Tot Sub-County Hospital', category: 'hospital', lat: 1.1570, lng: 35.6540, subCounty: 'Marakwet East', level: 'Level 4 Hospital' },
  { name: 'Kaptarakwa Sub-County Hospital', category: 'hospital', lat: 0.5350, lng: 35.4950, subCounty: 'Keiyo South', level: 'Level 4 Hospital' },
  { name: 'Kocholwo Model Health Centre', category: 'hospital', lat: 0.4630, lng: 35.5560, subCounty: 'Keiyo South', level: 'Level 3 Health Centre' },
  { name: 'Kapcherop Health Centre', category: 'hospital', lat: 1.0150, lng: 35.3810, subCounty: 'Marakwet West', level: 'Level 3 Health Centre' },
  { name: 'Tambach Technical & Teachers Campus', category: 'school', lat: 0.6030, lng: 35.5360, subCounty: 'Keiyo North', level: 'TVET & Tertiary' },
  { name: 'Kapcherop Vocational Training Centre', category: 'school', lat: 1.0180, lng: 35.3780, subCounty: 'Marakwet West', level: 'Vocational Training' },
  { name: 'Chepkorio Model ECDE Centre', category: 'school', lat: 0.4350, lng: 35.5090, subCounty: 'Keiyo South', level: 'ECDE of Excellence' },
  { name: 'Kamariny Youth Innovation & Digital Hub', category: 'school', lat: 0.6790, lng: 35.5110, subCounty: 'Keiyo North', level: 'Digital Innovation' },
  { name: 'Chebiemit Vocational Training Centre', category: 'school', lat: 0.9050, lng: 35.4220, subCounty: 'Marakwet West', level: 'Vocational Training' },
];

export type ActiveLayersState = {
  countyBoundary?: boolean;
  boundaries: boolean;
  wardBoundaries?: boolean;
  roads: boolean;
  water: boolean;
  health: boolean;
  education: boolean;
  agriculture: boolean;
  civic: boolean;
  projects: boolean;
  infrastructureProjects?: boolean;
  constructionProjects?: boolean;
  heatmap?: boolean;
  incidents: boolean;
  fieldTeam?: boolean;
  fieldInspections?: boolean;
  other?: boolean;
};

interface CountyMapProps {
  features: SpatialFeature[];
  boundaries: SpatialBoundaryFeature[];
  wardSummaries?: GisWardAnalyticsRow[];
  incidents?: any[];
  liveOfficers?: LiveOfficerMonitorRow[];
  onSelectOfficer?: (officer: LiveOfficerMonitorRow) => void;
  onVerifyProjectSite?: (projectId: string) => void;
  onSelectWard?: (subCounty: string, ward: string) => void;
  onSelectSubCountyBoundary?: (subCounty: string) => void;
  onViewFullProject?: (projectId: string) => void;
  selectedFeatureId?: string | null;
  selectedFeature?: SpatialFeature | null;
  onSelectFeature?: (feature: SpatialFeature) => void;
  onClearSelectedFeature?: () => void;
  onInspectFeature?: (feature: SpatialFeature) => void;
  onSelectIncident?: (incident: any) => void;
  onMapClickCoordinates?: (lat: number, lng: number) => void;
  onEnterCoordinates?: (lat: number, lng: number) => void;
  flyToLocation?: { lat: number; lng: number; zoom?: number } | null;
  isPinningLocation?: boolean;
  activeLayers: ActiveLayersState;
  onToggleLayer?: (layerKey: keyof ActiveLayersState) => void;
  layerCounts?: Partial<Record<keyof ActiveLayersState, number>>;
  className?: string;
  focusSubCounty?: string;
  onFocusSubCountyChange?: (subCounty: string) => void;
  dockets?: Docket[];
  selectedDocket?: string;
  onDocketChange?: (docketId: string) => void;
  projectCategories?: string[];
  selectedProjectCategory?: string;
  onProjectCategoryChange?: (category: string) => void;
  selectedProjectStatus?: string;
  onProjectStatusChange?: (status: string) => void;
  searchQuery?: string;
  onSearchChange?: (q: string) => void;
  triggerExportSignal?: number;
  loading?: boolean;
  error?: string | null;
  onRefresh?: () => void;
  onFullscreenChange?: (isFullscreen: boolean) => void;
}

function escapeHtml(val: unknown): string {
  if (val === null || val === undefined) return '';
  return String(val)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getFeatureLatLng(feature: SpatialFeature): { lat: number; lng: number } | null {
  const geom = feature.geometry;
  if (!geom || !geom.coordinates) return null;
  if (geom.type === 'Point' && Array.isArray(geom.coordinates)) {
    const [lng, lat] = geom.coordinates;
    if (typeof lat === 'number' && typeof lng === 'number') return { lat, lng };
  } else if (geom.type === 'LineString' && Array.isArray(geom.coordinates) && geom.coordinates.length > 0) {
    const mid = geom.coordinates[Math.floor(geom.coordinates.length / 2)];
    if (Array.isArray(mid) && typeof mid[1] === 'number' && typeof mid[0] === 'number') {
      return { lat: mid[1], lng: mid[0] };
    }
  } else if (
    geom.type === 'Polygon' &&
    Array.isArray(geom.coordinates) &&
    Array.isArray(geom.coordinates[0]) &&
    geom.coordinates[0].length > 0
  ) {
    const ring = geom.coordinates[0] as [number, number][];
    const sum = ring.reduce(
      (acc, c) => [acc[0] + (c[0] || 0), acc[1] + (c[1] || 0)],
      [0, 0]
    );
    return { lat: sum[1] / ring.length, lng: sum[0] / ring.length };
  }
  return null;
}

function formatDateReadable(value?: string | null): string | null {
  if (!value) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return String(value);
  return parsed.toLocaleDateString('en-KE', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function getProjectStatusVisual(rawStatus?: string | null): {
  bucket: 'completed' | 'ongoing' | 'delayed' | 'pending' | 'cancelled';
  label: string;
  color: string;
  icon: string;
  textClass: string;
} {
  const s = String(rawStatus || '').toLowerCase().trim();
  if (s === 'completed' || s === 'handed_over') {
    return { bucket: 'completed', label: s.replace(/_/g, ' '), color: '#16A34A', icon: '✓', textClass: 'text-emerald-400' };
  }
  if (s === 'delayed' || s === 'requires_intervention') {
    return { bucket: 'delayed', label: s.replace(/_/g, ' '), color: '#DC2626', icon: '!', textClass: 'text-rose-400' };
  }
  if (s === 'cancelled' || s === 'suspended') {
    return { bucket: 'cancelled', label: s.replace(/_/g, ' '), color: '#64748B', icon: '×', textClass: 'text-slate-400' };
  }
  if (s === 'planning' || s === 'submitted_for_review' || s === 'draft' || s === 'pending') {
    return { bucket: 'pending', label: s.replace(/_/g, ' '), color: '#2563EB', icon: '◷', textClass: 'text-sky-400' };
  }
  return {
    bucket: 'ongoing',
    label: s ? s.replace(/_/g, ' ') : 'ongoing',
    color: '#D4A72C',
    icon: '●',
    textClass: 'text-[#D4A72C]',
  };
}

function isConstructionProject(p: SpatialFeature['properties']): boolean {
  const txt = `${p.projectCategory || ''} ${p.projectType || ''} ${p.category || ''} ${p.name || ''}`.toLowerCase();
  return /construct|building|market|school|ecde|tvet|hospital|clinic|dispensary|office|hall|stall|house/.test(txt);
}

function isInfrastructureProject(p: SpatialFeature['properties']): boolean {
  const txt = `${p.projectCategory || ''} ${p.projectType || ''} ${p.category || ''} ${p.name || ''}`.toLowerCase();
  return /road|bridge|culvert|water|pipeline|irrigation|furrow|borehole|dam|solar|energy|transport/.test(txt);
}

function normalizeWardKeyLocal(raw?: string | null): string {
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

export const CountyMap: React.FC<CountyMapProps> = ({
  features,
  boundaries,
  wardSummaries = [],
  incidents = [],
  liveOfficers = [],
  onSelectOfficer,
  onVerifyProjectSite,
  onSelectWard,
  onSelectSubCountyBoundary,
  onViewFullProject,
  selectedFeatureId = null,
  selectedFeature: selectedFeatureProp = null,
  onSelectFeature,
  onClearSelectedFeature,
  onInspectFeature,
  onSelectIncident,
  onMapClickCoordinates,
  onEnterCoordinates,
  flyToLocation = null,
  isPinningLocation = false,
  activeLayers,
  onToggleLayer,
  layerCounts: externalLayerCounts,
  className = '',
  focusSubCounty = 'all',
  onFocusSubCountyChange,
  dockets = [],
  selectedDocket = 'all',
  onDocketChange,
  projectCategories = [],
  selectedProjectCategory = 'all',
  onProjectCategoryChange,
  selectedProjectStatus = 'all',
  onProjectStatusChange,
  searchQuery: externalSearchQuery,
  onSearchChange,
  triggerExportSignal = 0,
  loading = false,
  error = null,
  onRefresh,
  onFullscreenChange,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const heatmapCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const layerGroupsRef = useRef<{
    mask: L.LayerGroup;
    boundaries: L.LayerGroup;
    wards: L.LayerGroup;
    anchors: L.LayerGroup;
    roads: L.LayerGroup;
    water: L.LayerGroup;
    health: L.LayerGroup;
    education: L.LayerGroup;
    agriculture: L.LayerGroup;
    civic: L.LayerGroup;
    projects: L.LayerGroup;
    incidents: L.LayerGroup;
    fieldTeam: L.LayerGroup;
    fieldInspections: L.LayerGroup;
    fieldGeofences: L.LayerGroup;
    other: L.LayerGroup;
    gpsLayer: L.LayerGroup;
    amenityHighlight: L.LayerGroup;
  } | null>(null);
  const fieldTeamMarkersRef = useRef<Map<string, L.Marker>>(new Map());

  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const userInteractedRef = useRef(false);
  const programmaticMoveRef = useRef(false);
  const lastFocusedSubCountyRef = useRef<string>(focusSubCounty);
  const fitCountyBoundsRef = useRef<(animate?: boolean) => void>(() => {});

  const [currentBasemap, setCurrentBasemap] = useState<'carto_dark' | 'esri_sat' | 'carto_voyager' | 'esri_topo' | 'carto_light' | 'osm'>('carto_dark');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isNativeFullscreen, setIsNativeFullscreen] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [mouseCoords, setMouseCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [tileLoading, setTileLoading] = useState(false);
  const [tileErrorCount, setTileErrorCount] = useState(0);
  const [hasFittedInitialBounds, setHasFittedInitialBounds] = useState(false);
  const [gpsNotice, setGpsNotice] = useState<string | null>(null);
  const [zoomLevel, setZoomLevel] = useState<number>(10);

  // Unified Floating Popover Management ('none' | 'layers' | 'coords' | 'search')
  const [activePopover, setActivePopover] = useState<'none' | 'layers' | 'coords' | 'search'>('none');
  const [internalSearchQuery, setInternalSearchQuery] = useState('');
  const effectiveSearchQuery = externalSearchQuery !== undefined ? externalSearchQuery : internalSearchQuery;
  const setEffectiveSearchQuery = (val: string) => {
    setInternalSearchQuery(val);
    if (onSearchChange) onSearchChange(val);
  };

  // Internal fallback selection if parent doesn't pass selectedFeature prop
  const [internalSelectedFeature, setInternalSelectedFeature] = useState<SpatialFeature | null>(null);
  const activeSelectedFeature = useMemo(() => {
    if (selectedFeatureProp) return selectedFeatureProp;
    if (selectedFeatureId) {
      const found = features.find(f => f.id === selectedFeatureId || f.properties.id === selectedFeatureId);
      if (found) return found;
    }
    return internalSelectedFeature;
  }, [selectedFeatureProp, selectedFeatureId, features, internalSelectedFeature]);

  // Social Amenities Auto-pick State
  const [autoPickedResult, setAutoPickedResult] = useState<AmenityMatchResult | null>(null);
  const [amenityDirectoryCategory, setAmenityDirectoryCategory] = useState<'all' | 'health' | 'education' | 'water' | 'agriculture' | 'civic'>('all');
  const [amenityDirectorySearch, setAmenityDirectorySearch] = useState('');

  // Coordinate Input state
  const [coordLat, setCoordLat] = useState('');
  const [coordLng, setCoordLng] = useState('');
  const [coordFeedback, setCoordFeedback] = useState<string | null>(null);
  const [showExportModal, setShowExportModal] = useState(false);
  const [dataOriginFilter, setDataOriginFilter] = useState<'all' | 'verified_live' | 'static_reference'>('all');
  const [legendExpanded, setLegendExpanded] = useState(true);

  useEffect(() => {
    if (triggerExportSignal && triggerExportSignal > 0) {
      setShowExportModal(true);
    }
  }, [triggerExportSignal]);

  // Compute live feature counts per layer (preferring parent counts when provided)
  const computedLayerCounts = useMemo(() => {
    let roads = 0;
    let water = 0;
    let health = 0;
    let education = 0;
    let agriculture = 0;
    let civic = 0;
    let projects = 0;
    let infrastructureProjects = 0;
    let constructionProjects = 0;
    let fieldInspections = 0;
    let other = 0;

    features.forEach(f => {
      const p = f.properties;
      const cat = p?.category;
      if (cat === 'field_inspections') {
        fieldInspections++;
        return;
      }
      const isProj = Boolean(p?.linkedProjectId) || p?.dataOrigin === 'verified_live_project' || ['active_projects', 'completed_projects'].includes(cat);
      if (isProj) {
        projects++;
        if (isConstructionProject(p)) constructionProjects++;
        if (isInfrastructureProject(p)) infrastructureProjects++;
      }
      if (['road_corridor', 'bridge_culvert', 'roads_transport'].includes(cat)) roads++;
      else if (['water_pipeline', 'irrigation_furrow', 'borehole_dam', 'water_environment'].includes(cat)) water++;
      else if (['health_facility', 'health_services'].includes(cat)) health++;
      else if (['education_tvet', 'education_training'].includes(cat)) education++;
      else if (['agriculture_aggregation', 'agriculture_livestock'].includes(cat)) agriculture++;
      else if (['sports_civic', 'market_facility', 'public_buildings'].includes(cat)) civic++;
      else if (['other', 'environmental_station'].includes(cat)) other++;
      else if (!isProj) projects++;
    });

    const totalOfficialWards = Object.values(WARDS_BY_SUBCOUNTY).reduce((sum, w) => sum + w.length, 0);

    return {
      countyBoundary: 1,
      boundaries: externalLayerCounts?.boundaries ?? boundaries.filter(b => b.properties.boundaryType !== 'county').length,
      wardBoundaries: externalLayerCounts?.wardBoundaries ?? (wardSummaries.length || totalOfficialWards),
      roads: externalLayerCounts?.roads ?? roads,
      water: externalLayerCounts?.water ?? water,
      health: externalLayerCounts?.health ?? health,
      education: externalLayerCounts?.education ?? education,
      agriculture: externalLayerCounts?.agriculture ?? agriculture,
      civic: externalLayerCounts?.civic ?? civic,
      projects: externalLayerCounts?.projects ?? projects,
      infrastructureProjects: externalLayerCounts?.infrastructureProjects ?? infrastructureProjects,
      constructionProjects: externalLayerCounts?.constructionProjects ?? constructionProjects,
      heatmap: externalLayerCounts?.heatmap ?? projects,
      incidents: externalLayerCounts?.incidents ?? incidents.filter(i => i.status !== 'resolved').length,
      fieldTeam: externalLayerCounts?.fieldTeam ?? liveOfficers.filter(o => o.latestLat !== null && o.latestLng !== null).length,
      fieldInspections: externalLayerCounts?.fieldInspections ?? fieldInspections,
      other: externalLayerCounts?.other ?? other,
    };
  }, [features, boundaries, wardSummaries, incidents, liveOfficers, externalLayerCounts]);

  // High-reliability Basemap Providers config
  const basemapConfigs: Record<string, { url: string; attribution: string; subdomains: string | string[]; maxZoom: number }> = {
    carto_dark: {
      url: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png',
      attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
      subdomains: 'abcd',
      maxZoom: 19,
    },
    esri_sat: {
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      attribution: 'Tiles &copy; Esri, Maxar',
      subdomains: '',
      maxZoom: 19,
    },
    carto_voyager: {
      url: 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png',
      attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
      subdomains: 'abcd',
      maxZoom: 19,
    },
    esri_topo: {
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
      attribution: 'Tiles &copy; Esri, USGS, NOAA',
      subdomains: '',
      maxZoom: 19,
    },
    carto_light: {
      url: 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png',
      attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
      subdomains: 'abcd',
      maxZoom: 19,
    },
    osm: {
      url: 'https://{s}.tile.openstreetmap.fr/osmfr/{z}/{x}/{y}.png',
      attribution: '&copy; OpenStreetMap contributors &copy; OSM France',
      subdomains: 'abc',
      maxZoom: 19,
    },
  };

  const invalidateMapSize = useCallback(() => {
    if (mapInstanceRef.current) {
      mapInstanceRef.current.invalidateSize({ pan: false, debounceMoveend: true });
    }
  }, []);

  // Center/Bounds reset helper strictly for Elgeyo-Marakwet County
  // Asymmetric responsive padding maximizes county display while keeping top/bottom overlays clear
  const fitCountyBounds = useCallback((animate = false) => {
    if (!mapInstanceRef.current) return;
    const map = mapInstanceRef.current;
    map.invalidateSize({ pan: false });
    programmaticMoveRef.current = true;

    const containerW = mapContainerRef.current?.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : 1280);
    const isNarrow = containerW < 640;

    const padOptions = {
      paddingTopLeft: (isNarrow ? [14, 62] : [24, 64]) as [number, number],
      paddingBottomRight: (isNarrow ? [14, 34] : [24, 36]) as [number, number],
      maxZoom: focusSubCounty && focusSubCounty !== 'all' ? 13 : 11.5,
      animate,
    };

    if (boundaries && boundaries.length > 0) {
      try {
        let targetBoundaries = boundaries;
        if (focusSubCounty && focusSubCounty !== 'all') {
          const match = boundaries.filter(b => b.properties.name === focusSubCounty);
          if (match.length > 0) targetBoundaries = match;
        }

        const geoJsonGroup = L.geoJSON(targetBoundaries as any);
        const b = geoJsonGroup.getBounds();
        if (b.isValid()) {
          map.fitBounds(b, padOptions);
          setTimeout(() => {
            programmaticMoveRef.current = false;
          }, 350);
          return;
        }
      } catch (err) {
        console.warn('Could not fit bounds from boundaries GeoJSON:', err);
      }
    }

    map.fitBounds(COUNTY_EXTENT_BOUNDS, padOptions);
    setTimeout(() => {
      programmaticMoveRef.current = false;
    }, 350);
  }, [boundaries, focusSubCounty]);

  useEffect(() => {
    fitCountyBoundsRef.current = fitCountyBounds;
  }, [fitCountyBounds]);

  // Initial Map Construction
  useEffect(() => {
    if (!mapContainerRef.current) return;
    if (mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [0.7600, 35.5300],
      zoom: 10,
      zoomSnap: 0.25,
      zoomDelta: 0.5,
      wheelPxPerZoomLevel: 90,
      minZoom: 6,
      maxZoom: 18,
      worldCopyJump: true,
      zoomControl: false,
      attributionControl: true,
    });

    // Metric scale bottom-left above floating readout if needed
    L.control.scale({ imperial: false, position: 'bottomleft', metric: true }).addTo(map);

    const layerGroups = {
      mask: L.layerGroup().addTo(map),
      boundaries: L.layerGroup().addTo(map),
      wards: L.layerGroup().addTo(map),
      anchors: L.layerGroup().addTo(map),
      roads: L.layerGroup().addTo(map),
      water: L.layerGroup().addTo(map),
      health: L.layerGroup().addTo(map),
      education: L.layerGroup().addTo(map),
      agriculture: L.layerGroup().addTo(map),
      civic: L.layerGroup().addTo(map),
      projects: L.layerGroup().addTo(map),
      incidents: L.layerGroup().addTo(map),
      fieldTeam: L.layerGroup().addTo(map),
      fieldInspections: L.layerGroup().addTo(map),
      fieldGeofences: L.layerGroup().addTo(map),
      other: L.layerGroup().addTo(map),
      gpsLayer: L.layerGroup().addTo(map),
      amenityHighlight: L.layerGroup().addTo(map),
    };

    layerGroupsRef.current = layerGroups;
    mapInstanceRef.current = map;

    const initialConfig = basemapConfigs[currentBasemap] || basemapConfigs.carto_dark;
    const initialTileLayer = L.tileLayer(initialConfig.url, {
      attribution: initialConfig.attribution,
      subdomains: initialConfig.subdomains,
      maxZoom: initialConfig.maxZoom || 19,
      minZoom: 6,
      keepBuffer: 6,
      updateWhenIdle: false,
      updateWhenZooming: false,
    });
    initialTileLayer.addTo(map);
    tileLayerRef.current = initialTileLayer;

    map.on('mousemove', (e: L.LeafletMouseEvent) => {
      setMouseCoords({ lat: e.latlng.lat, lng: e.latlng.lng });
    });

    map.on('zoomend', () => {
      setZoomLevel(Number(map.getZoom().toFixed(2)));
    });

    map.on('dragstart', () => {
      userInteractedRef.current = true;
    });

    map.on('zoomstart', () => {
      if (!programmaticMoveRef.current) {
        userInteractedRef.current = true;
      }
    });

    // Map Click Listener with Social Amenity Auto-pick (when not clicking a feature)
    map.on('click', (e: L.LeafletMouseEvent) => {
      if (onMapClickCoordinates) {
        onMapClickCoordinates(e.latlng.lat, e.latlng.lng);
      }
      const match = findNearestSocialAmenity(e.latlng.lat, e.latlng.lng, VERIFIED_SOCIAL_AMENITIES);
      if (match) {
        setAutoPickedResult(match);

        if (layerGroups.amenityHighlight) {
          layerGroups.amenityHighlight.clearLayers();
          const catMeta = getAmenityCategoryMeta(match.amenity.category);

          const pulseIcon = L.divIcon({
            html: `
              <div class="relative flex items-center justify-center">
                <span class="absolute w-11 h-11 rounded-full border-2 border-[#D4A72C] bg-[#D4A72C]/25 animate-ping"></span>
                <div class="relative w-7 h-7 rounded-full bg-[#14532D] text-white flex items-center justify-center shadow-lg border-2 border-[#D4A72C] text-xs font-bold">
                  ${catMeta.icon}
                </div>
              </div>
            `,
            className: 'amenity-autopick-highlight',
            iconSize: [28, 28],
            iconAnchor: [14, 14],
          });

          const hlMarker = L.marker([match.amenity.lat, match.amenity.lng], {
            icon: pulseIcon,
            zIndexOffset: 1200,
          });
          layerGroups.amenityHighlight.addLayer(hlMarker);
        }
      }
    });

    requestAnimationFrame(() => {
      map.invalidateSize({ pan: false });
      fitCountyBoundsRef.current(false);
    });
    const timer1 = setTimeout(() => {
      map.invalidateSize({ pan: false });
      if (!userInteractedRef.current) fitCountyBoundsRef.current(false);
    }, 80);
    const timer2 = setTimeout(() => {
      map.invalidateSize({ pan: false });
      if (!userInteractedRef.current) fitCountyBoundsRef.current(false);
    }, 280);
    const timer3 = setTimeout(() => {
      map.invalidateSize({ pan: false });
    }, 650);

    let lastObservedW = mapContainerRef.current.clientWidth || 0;
    let lastObservedH = mapContainerRef.current.clientHeight || 0;
    let resizeTimer: any = null;
    let resizeSettleTimer: any = null;
    let resizeObserver: ResizeObserver | null = null;

    const handleContainerResize = () => {
      if (!mapInstanceRef.current || !mapContainerRef.current) return;
      const curW = mapContainerRef.current.clientWidth;
      const curH = mapContainerRef.current.clientHeight;
      const changedSignificantly = Math.abs(curW - lastObservedW) > 8 || Math.abs(curH - lastObservedH) > 8;

      requestAnimationFrame(() => {
        mapInstanceRef.current?.invalidateSize({ pan: false });
      });

      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        if (!mapInstanceRef.current) return;
        mapInstanceRef.current.invalidateSize({ pan: false });
        if (changedSignificantly && curW > 0 && curH > 0) {
          lastObservedW = curW;
          lastObservedH = curH;
          if (!userInteractedRef.current) {
            fitCountyBoundsRef.current(false);
          }
        }
      }, 90);

      clearTimeout(resizeSettleTimer);
      resizeSettleTimer = setTimeout(() => {
        if (!mapInstanceRef.current) return;
        mapInstanceRef.current.invalidateSize({ pan: false });
        if (!userInteractedRef.current && curW > 0 && curH > 0) {
          fitCountyBoundsRef.current(false);
        }
      }, 280);
    };

    if (mapContainerRef.current) {
      resizeObserver = new ResizeObserver(handleContainerResize);
      resizeObserver.observe(mapContainerRef.current);
    }

    window.addEventListener('resize', handleContainerResize);
    window.addEventListener('orientationchange', handleContainerResize);

    return () => {
      clearTimeout(timer1);
      clearTimeout(timer2);
      clearTimeout(timer3);
      clearTimeout(resizeTimer);
      clearTimeout(resizeSettleTimer);
      window.removeEventListener('resize', handleContainerResize);
      window.removeEventListener('orientationchange', handleContainerResize);
      if (resizeObserver) {
        resizeObserver.disconnect();
      }
      map.remove();
      mapInstanceRef.current = null;
      layerGroupsRef.current = null;
      tileLayerRef.current = null;
    };
  }, []);

  // Fullscreen Change & Escape Key Handlers (supports both Native Fullscreen API & CSS Fullscreen fallback)
  useEffect(() => {
    const handleFsChange = () => {
      const nativeActive = Boolean(document.fullscreenElement && document.fullscreenElement === rootRef.current);
      setIsNativeFullscreen(nativeActive);
      if (!nativeActive) {
        setIsFullscreen(false);
        if (onFullscreenChange) onFullscreenChange(false);
      } else {
        setIsFullscreen(true);
        if (onFullscreenChange) onFullscreenChange(true);
      }
      setTimeout(invalidateMapSize, 100);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isFullscreen) {
        if (document.fullscreenElement && document.exitFullscreen) {
          document.exitFullscreen().catch(() => {});
        }
        setIsFullscreen(false);
        setIsNativeFullscreen(false);
        if (onFullscreenChange) onFullscreenChange(false);
        setTimeout(invalidateMapSize, 100);
      }
    };

    document.addEventListener('fullscreenchange', handleFsChange);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', handleFsChange);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isFullscreen, invalidateMapSize, onFullscreenChange]);

  const handleToggleFullscreen = async () => {
    const nextState = !isFullscreen;
    if (nextState) {
      setIsFullscreen(true);
      if (onFullscreenChange) onFullscreenChange(true);
      if (rootRef.current?.requestFullscreen) {
        try {
          await rootRef.current.requestFullscreen();
          setIsNativeFullscreen(true);
        } catch {
          // CSS fixed inset-0 fallback stays active inside iframe environments
          setIsNativeFullscreen(false);
        }
      }
    } else {
      if (document.fullscreenElement && document.exitFullscreen) {
        try {
          await document.exitFullscreen();
        } catch {}
      }
      setIsFullscreen(false);
      setIsNativeFullscreen(false);
      if (onFullscreenChange) onFullscreenChange(false);
    }
    setTimeout(invalidateMapSize, 80);
    setTimeout(invalidateMapSize, 240);
  };

  // Update Basemap Provider
  useEffect(() => {
    if (!mapInstanceRef.current) return;
    const map = mapInstanceRef.current;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }

    const config = basemapConfigs[currentBasemap] || basemapConfigs.carto_dark;

    const newTileLayer = L.tileLayer(config.url, {
      attribution: config.attribution,
      subdomains: config.subdomains,
      maxZoom: config.maxZoom || 19,
      minZoom: 6,
      keepBuffer: 6,
      updateWhenIdle: false,
      updateWhenZooming: false,
    });

    newTileLayer.on('loading', () => setTileLoading(true));
    newTileLayer.on('load', () => {
      setTileLoading(false);
      setTileErrorCount(0);
    });
    newTileLayer.on('tileerror', () => {
      setTileErrorCount(prev => {
        const next = prev + 1;
        if (next >= 4) {
          setCurrentBasemap(currentBasemap === 'carto_dark' ? 'carto_voyager' : 'carto_dark');
          return 0;
        }
        return next;
      });
    });

    newTileLayer.addTo(map);
    tileLayerRef.current = newTileLayer;

    requestAnimationFrame(() => map.invalidateSize({ pan: false }));
    const invTimer = setTimeout(() => map.invalidateSize({ pan: false }), 120);

    return () => clearTimeout(invTimer);
  }, [currentBasemap]);

  // Redraw Territorial Cutout Mask, County & Sub-County Boundaries, and Ward Operational Zones
  useEffect(() => {
    if (!layerGroupsRef.current || !mapInstanceRef.current) return;
    const { mask, boundaries: group, wards: wardsGroup } = layerGroupsRef.current;
    mask.clearLayers();
    group.clearLayers();
    wardsGroup.clearLayers();

    const countyFeature = boundaries.find(
      b => b.properties.boundaryType === 'county' || b.properties.name.includes('Elgeyo-Marakwet')
    );

    let countyCoords: [number, number][] = VERIFIED_COUNTY_BOUNDARY_RING;
    if (countyFeature?.geometry) {
      if (countyFeature.geometry.type === 'Polygon') {
        const ring = countyFeature.geometry.coordinates[0];
        if (Array.isArray(ring) && ring.length >= 3) {
          countyCoords = ring as [number, number][];
        }
      } else if (countyFeature.geometry.type === 'MultiPolygon' && Array.isArray(countyFeature.geometry.coordinates[0]?.[0])) {
        const ring = countyFeature.geometry.coordinates[0][0];
        if (Array.isArray(ring) && ring.length >= 3) {
          countyCoords = ring as [number, number][];
        }
      }
    }

    if (activeLayers.countyBoundary !== false) {
      // 1. Inverse Cutout Mask outside Elgeyo-Marakwet to clearly distinguish neighbouring counties
      const inverseMask = L.geoJSON({
        type: 'Feature',
        properties: { name: 'External Counties Dim Mask' },
        geometry: {
          type: 'Polygon',
          coordinates: [WORLD_MASK_RING, countyCoords],
        },
      } as any, {
        style: {
          fillColor: '#020805',
          fillOpacity: 0.48,
          fillRule: 'evenodd',
          stroke: false,
        },
        interactive: false,
      });
      mask.addLayer(inverseMask);

      // 2. Crisp Official County Outer Perimeter
      const countyOutline = L.geoJSON({
        type: 'Feature',
        properties: { name: 'County Boundary' },
        geometry: {
          type: 'Polygon',
          coordinates: [countyCoords],
        },
      } as any, {
        style: {
          color: '#10B981',
          weight: 3.5,
          fill: false,
          opacity: 0.95,
          lineJoin: 'round',
        },
        interactive: false,
      });
      mask.addLayer(countyOutline);

      const countyGoldTrim = L.geoJSON({
        type: 'Feature',
        properties: { name: 'County Gold Trim' },
        geometry: {
          type: 'Polygon',
          coordinates: [countyCoords],
        },
      } as any, {
        style: {
          color: '#D4A72C',
          weight: 1.75,
          dashArray: '8, 6',
          fill: false,
          opacity: 0.95,
        },
        interactive: false,
      });
      mask.addLayer(countyGoldTrim);
    }

    // 3. Render Internal Sub-County Boundaries (clickable to drill down)
    if (activeLayers.boundaries && boundaries.length > 0) {
      boundaries.forEach(b => {
        if (b.properties.boundaryType === 'county' || b.properties.boundaryType === 'ward') return;
        const name = b.properties.name;
        const palette = SUBCOUNTY_PALETTE[name] || { stroke: '#10B981', labelColor: '#34D399', fill: '#10B981' };

        const layer = L.geoJSON(b as any, {
          style: {
            color: palette.stroke,
            weight: 2,
            fillColor: palette.fill,
            fillOpacity: 0.12,
            dashArray: '4, 4',
            lineJoin: 'round',
          },
        });

        layer.bindTooltip(
          `<div class="text-xs p-1">
            <div class="font-semibold text-white">${escapeHtml(name)} Sub-County</div>
            <div class="text-[10px] text-slate-300 uppercase tracking-wider font-medium">
              Click to inspect wards &amp; projects
            </div>
            ${b.properties.areaSqKm ? `<div class="text-[10px] text-[#D4A72C] tabular-nums mt-0.5">${escapeHtml(b.properties.areaSqKm)} km²</div>` : ''}
          </div>`,
          { sticky: true, opacity: 0.98 }
        );

        layer.on('click', (ev: any) => {
          L.DomEvent.stopPropagation(ev);
          if (onSelectSubCountyBoundary) onSelectSubCountyBoundary(name);
        });

        group.addLayer(layer);

        try {
          const bounds = layer.getBounds();
          if (bounds.isValid()) {
            const center = bounds.getCenter();
            const labelHtml = `
              <div class="subcounty-badge select-none pointer-events-none transform -translate-x-1/2 -translate-y-1/2">
                <div class="px-2.5 py-0.5 rounded text-[10px] font-medium tracking-wider uppercase shadow-md border backdrop-blur-xs"
                     style="background: rgba(6, 20, 12, 0.90); color: ${palette.labelColor}; border-color: ${palette.stroke}70;">
                  ${escapeHtml(name)}
                </div>
              </div>
            `;
            const labelIcon = L.divIcon({
              className: 'custom-subcounty-label',
              html: labelHtml,
              iconSize: [130, 24],
              iconAnchor: [65, 12],
            });
            group.addLayer(L.marker(center, { icon: labelIcon, interactive: false }));
          }
        } catch {}
      });
    }

    // 4. Render Ward Polygons (if present) + Verified Ward Operational Zones (clickable for Ward Drill-Down)
    if (activeLayers.wardBoundaries) {
      const wardPolygons = boundaries.filter(b => b.properties.boundaryType === 'ward');
      wardPolygons.forEach(b => {
        const wName = b.properties.ward || b.properties.name;
        const scName = b.properties.subCounty || '';
        const layer = L.geoJSON(b as any, {
          style: {
            color: '#D4A72C',
            weight: 1.4,
            fillColor: '#10B981',
            fillOpacity: 0.06,
            dashArray: '2, 4',
          },
        });
        layer.bindTooltip(
          `<div class="text-xs"><strong class="text-white">${escapeHtml(wName)} Ward</strong><br/><span class="text-[10px] text-emerald-200">${escapeHtml(scName)} · Click for Ward Drill-Down</span></div>`,
          { sticky: true }
        );
        layer.on('click', (ev: any) => {
          L.DomEvent.stopPropagation(ev);
          if (onSelectWard && scName) onSelectWard(scName, wName);
        });
        wardsGroup.addLayer(layer);
      });

      const amenityCoordByWard = new Map<string, { lat: number; lng: number }>();
      VERIFIED_SOCIAL_AMENITIES.forEach(a => {
        const key = normalizeWardKeyLocal(a.ward);
        if (!amenityCoordByWard.has(key)) {
          amenityCoordByWard.set(key, { lat: a.lat, lng: a.lng });
        }
      });

      const wardRows: Array<{
        ward: string;
        subCounty: string;
        lat: number;
        lng: number;
        totalProjects: number;
        avgCompletionPct: number;
      }> = [];

      if (wardSummaries.length > 0) {
        wardSummaries.forEach(ws => {
          const fallback = amenityCoordByWard.get(normalizeWardKeyLocal(ws.ward));
          const lat = ws.centroidLat ?? fallback?.lat ?? null;
          const lng = ws.centroidLng ?? fallback?.lng ?? null;
          if (lat !== null && lng !== null && lat >= 0.15 && lat <= 1.45 && lng >= 35.15 && lng <= 35.95) {
            wardRows.push({
              ward: ws.ward,
              subCounty: ws.subCounty,
              lat,
              lng,
              totalProjects: ws.totalProjects,
              avgCompletionPct: ws.avgCompletionPct,
            });
          }
        });
      } else {
        Object.entries(WARDS_BY_SUBCOUNTY).forEach(([sc, wards]) => {
          wards.forEach(w => {
            const fallback = amenityCoordByWard.get(normalizeWardKeyLocal(w));
            if (fallback) {
              wardRows.push({
                ward: w,
                subCounty: sc,
                lat: fallback.lat,
                lng: fallback.lng,
                totalProjects: 0,
                avgCompletionPct: 0,
              });
            }
          });
        });
      }

      wardRows.forEach(w => {
        if (focusSubCounty && focusSubCounty !== 'all' && w.subCounty !== focusSubCounty) return;
        const zoneCircle = L.circle([w.lat, w.lng], {
          radius: 1700,
          color: '#D4A72C',
          weight: 1.2,
          dashArray: '3 4',
          fillColor: w.totalProjects > 0 ? '#10B981' : '#64748B',
          fillOpacity: w.totalProjects > 0 ? 0.11 : 0.05,
        });

        zoneCircle.bindTooltip(
          `<div class="text-xs p-1">
            <div class="font-semibold text-white">${escapeHtml(w.ward)} Ward</div>
            <div class="text-[10px] text-emerald-200">${escapeHtml(w.subCounty)} · Ward Operational Zone (Registry Centroid)</div>
            <div class="text-[10px] text-[#D4A72C] tabular-nums mt-0.5">${w.totalProjects} project${w.totalProjects === 1 ? '' : 's'} · ${w.avgCompletionPct}% avg completion</div>
          </div>`,
          { sticky: true }
        );
        zoneCircle.on('click', (ev: any) => {
          L.DomEvent.stopPropagation(ev);
          if (onSelectWard) onSelectWard(w.subCounty, w.ward);
        });
        wardsGroup.addLayer(zoneCircle);

        const wardPill = L.divIcon({
          className: 'custom-ward-zone-label',
          html: `<button type="button" class="px-1.5 py-0.5 rounded bg-[#06140C]/88 border border-[#D4A72C]/50 text-[9px] font-medium text-amber-100 whitespace-nowrap shadow-xs hover:bg-[#14532D] cursor-pointer">${escapeHtml(w.ward)}${w.totalProjects > 0 ? ` (${w.totalProjects})` : ''}</button>`,
          iconSize: [110, 18],
          iconAnchor: [55, -18],
        });
        const labelMarker = L.marker([w.lat, w.lng], { icon: wardPill, zIndexOffset: 25 });
        labelMarker.on('click', () => {
          if (onSelectWard) onSelectWard(w.subCounty, w.ward);
        });
        wardsGroup.addLayer(labelMarker);
      });
    }

    // Auto-fit bounds on initial boundaries load (only before user manually pans/zooms)
    if (boundaries.length > 0 && !hasFittedInitialBounds && !userInteractedRef.current) {
      fitCountyBounds(false);
      setHasFittedInitialBounds(true);
    }
  }, [
    boundaries,
    wardSummaries,
    focusSubCounty,
    activeLayers.countyBoundary,
    activeLayers.boundaries,
    activeLayers.wardBoundaries,
    hasFittedInitialBounds,
    fitCountyBounds,
    onSelectWard,
    onSelectSubCountyBoundary,
  ]);

  // Refit only when focusSubCounty actually changes
  useEffect(() => {
    if (lastFocusedSubCountyRef.current !== focusSubCounty) {
      lastFocusedSubCountyRef.current = focusSubCounty;
      userInteractedRef.current = false;
      fitCountyBounds(true);
    }
  }, [focusSubCounty, fitCountyBounds]);

  // Render Administrative Headquarters Anchors
  useEffect(() => {
    if (!layerGroupsRef.current) return;
    const group = layerGroupsRef.current.anchors;
    group.clearLayers();

    if (!activeLayers.civic && !activeLayers.boundaries) return;

    COUNTY_ADMIN_ANCHORS.forEach(anchor => {
      const isCapital = anchor.name === 'Iten';
      const anchorHtml = `
        <div class="relative group cursor-pointer flex items-center justify-center">
          <div class="w-6 h-6 rounded-full flex items-center justify-center shadow-lg border-2 ${
            isCapital ? 'bg-[#14532D] border-[#D4A72C] ring-2 ring-[#D4A72C]/45' : 'bg-[#071E10] border-emerald-400/80'
          }">
            <span class="text-[10px] ${isCapital ? 'text-[#D4A72C]' : 'text-white'} font-semibold">${isCapital ? '★' : '•'}</span>
          </div>
          <div class="absolute left-7 top-0.5 whitespace-nowrap bg-[#06140C]/92 backdrop-blur-xs px-2 py-0.5 rounded shadow-md border border-[#235638] text-[10px] font-medium text-slate-100 pointer-events-none">
            ${escapeHtml(anchor.name)}
          </div>
        </div>
      `;

      const anchorIcon = L.divIcon({
        className: 'county-anchor-marker',
        html: anchorHtml,
        iconSize: [24, 24],
        iconAnchor: [12, 12],
      });

      const marker = L.marker([anchor.lat, anchor.lng], { icon: anchorIcon });
      marker.bindPopup(`
        <div class="text-xs p-1 space-y-1">
          <div class="flex items-center gap-1.5">
            <span class="font-semibold text-sm text-white">${escapeHtml(anchor.name)}</span>
            <span class="text-[10px] tabular-nums bg-[#0B2014] text-[#D4A72C] border border-[#235638] px-1.5 py-0.5 rounded font-medium">${escapeHtml(anchor.elevation)}</span>
          </div>
          <div class="text-xs font-medium text-emerald-300">${escapeHtml(anchor.title)}</div>
          <div class="text-[11px] text-slate-300">${escapeHtml(anchor.subCounty)} · ${escapeHtml(anchor.role)}</div>
        </div>
      `);

      marker.on('click', () => {
        if (mapInstanceRef.current) {
          programmaticMoveRef.current = true;
          mapInstanceRef.current.flyTo([anchor.lat, anchor.lng], 14, { animate: true, duration: 1.0 });
          setTimeout(() => {
            programmaticMoveRef.current = false;
          }, 1100);
        }
      });

      group.addLayer(marker);
    });
  }, [activeLayers.civic, activeLayers.boundaries]);

  // Select helper (sets internal fallback & calls parent callback)
  const handleSelectFeatureInternal = useCallback(
    (feature: SpatialFeature) => {
      setInternalSelectedFeature(feature);
      setActivePopover('none');
      if (onSelectFeature) onSelectFeature(feature);
    },
    [onSelectFeature]
  );

  // Render Spatial Features & Status-Color-Coded Project Markers + Rich Popups
  useEffect(() => {
    if (!layerGroupsRef.current) return;
    const groups = layerGroupsRef.current;

    groups.roads.clearLayers();
    groups.water.clearLayers();
    groups.health.clearLayers();
    groups.education.clearLayers();
    groups.agriculture.clearLayers();
    groups.civic.clearLayers();
    groups.projects.clearLayers();
    groups.fieldInspections.clearLayers();
    groups.other.clearLayers();

    const activeId = activeSelectedFeature?.id || activeSelectedFeature?.properties?.id || selectedFeatureId;

    features.forEach(feature => {
      const p = feature.properties;
      const geom = feature.geometry;
      if (!geom) return;

      const origin = p.dataOrigin || (p.linkedProjectId ? 'verified_live_project' : 'static_reference');
      const isLiveRecord = origin === 'verified_live_project' || origin === 'verified_live_registry';
      if (dataOriginFilter === 'verified_live' && !isLiveRecord) return;
      if (dataOriginFilter === 'static_reference' && isLiveRecord) return;

      const isSelected = activeId === p.id || activeId === feature.id;
      const isFieldInspectionEvent = p.category === 'field_inspections';
      const isLinkedProject =
        !isFieldInspectionEvent &&
        (Boolean(p.linkedProjectId) || origin === 'verified_live_project' || ['active_projects', 'completed_projects'].includes(p.category));

      let targetGroup: L.LayerGroup | null = null;
      let badgeColor = '#0F2444';
      let iconSymbol = '📁';

      if (isFieldInspectionEvent) {
        targetGroup = activeLayers.fieldInspections !== false ? groups.fieldInspections : null;
        badgeColor = '#059669';
        iconSymbol = '✓';
      } else if (['road_corridor', 'bridge_culvert', 'roads_transport'].includes(p.category)) {
        targetGroup = activeLayers.roads ? groups.roads : null;
        badgeColor = '#D97706';
        iconSymbol = '🛣';
      } else if (['water_pipeline', 'irrigation_furrow', 'borehole_dam', 'water_environment'].includes(p.category)) {
        targetGroup = activeLayers.water ? groups.water : null;
        badgeColor = '#0284C7';
        iconSymbol = '💧';
      } else if (['health_facility', 'health_services'].includes(p.category)) {
        targetGroup = activeLayers.health ? groups.health : null;
        badgeColor = '#E11D48';
        iconSymbol = '🏥';
      } else if (['education_tvet', 'education_training'].includes(p.category)) {
        targetGroup = activeLayers.education ? groups.education : null;
        badgeColor = '#4F46E5';
        iconSymbol = '🎓';
      } else if (['agriculture_aggregation', 'agriculture_livestock'].includes(p.category)) {
        targetGroup = activeLayers.agriculture ? groups.agriculture : null;
        badgeColor = '#16A34A';
        iconSymbol = '🌾';
      } else if (['sports_civic', 'market_facility', 'public_buildings'].includes(p.category)) {
        targetGroup = activeLayers.civic ? groups.civic : null;
        badgeColor = '#0F766E';
        iconSymbol = '🏛';
      } else if (['other', 'environmental_station'].includes(p.category)) {
        targetGroup = activeLayers.other !== false ? groups.other : null;
        badgeColor = '#475569';
        iconSymbol = '📡';
      } else {
        targetGroup = activeLayers.projects ? groups.projects : null;
      }

      // Apply project sub-layer toggles & status-driven marker coloring
      if (isLinkedProject) {
        const stVis = getProjectStatusVisual(p.projectStatus || p.status);
        badgeColor = stVis.color;
        iconSymbol = stVis.icon;

        const isConstr = isConstructionProject(p);
        const isInfra = isInfrastructureProject(p);
        const allowInfra = activeLayers.infrastructureProjects !== false;
        const allowConstr = activeLayers.constructionProjects !== false;

        if (!activeLayers.projects && targetGroup === groups.projects) {
          targetGroup = null;
        } else if (targetGroup === null && activeLayers.projects) {
          targetGroup = groups.projects;
        }
        if (targetGroup && isConstr && !allowConstr && !isInfra) {
          targetGroup = null;
        } else if (targetGroup && isInfra && !allowInfra && !isConstr) {
          targetGroup = null;
        }
      }

      if (!targetGroup) return;

      const buildFeaturePopupHtml = () => {
        const stVis = getProjectStatusVisual(p.projectStatus || p.status);
        const budgetVal = Number(p.budgetAllocated ?? p.budget ?? 0);
        const spentVal = Number(p.expenditureToDate ?? p.expenditure ?? 0);
        const physPct = Number(p.verifiedProgressPercentage ?? p.progressPercentage ?? p.progress ?? 0);
        const finPct = Number(p.financialProgressPercentage ?? (budgetVal > 0 ? Math.round((spentVal / budgetVal) * 100) : 0));
        const docketLabel = p.docketName || p.docketAbbreviation || dockets.find(d => d.id === p.docketId)?.name || 'County Docket';
        const btnId = `emc-popup-btn-${String(p.linkedProjectId || p.id).replace(/[^a-zA-Z0-9_-]/g, '')}`;
        const locSourceLabel =
          p.locationSourceType === 'device_gps'
            ? `Device GPS${p.locationAccuracyMeters != null ? ` (±${Math.round(Number(p.locationAccuracyMeters))}m)` : ''}`
            : p.locationSourceType === 'manual_entry'
            ? 'Manual Coordinate Entry'
            : null;
        const inspVerLabel = p.inspectionVerificationStatus
          ? String(p.inspectionVerificationStatus).replace(/_/g, ' ')
          : null;

        return `
          <div class="text-xs space-y-1.5 min-w-[235px] max-w-[280px]">
            <div class="flex items-start justify-between gap-2 border-b border-slate-700 pb-1">
              <div class="min-w-0">
                <div class="text-[10px] font-semibold text-[#D4A72C] tabular-nums">${escapeHtml(p.projectCode || p.featureCode)}</div>
                <strong class="text-white font-semibold leading-snug block">${escapeHtml(p.name)}</strong>
              </div>
              <span class="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase text-white shrink-0" style="background:${stVis.color};">
                ${escapeHtml(stVis.label)}
              </span>
            </div>
            <div class="text-[11px] text-slate-300 space-y-0.5">
              <div><span class="text-slate-400">Dept:</span> ${escapeHtml(docketLabel)}</div>
              <div><span class="text-slate-400">Location:</span> ${escapeHtml(p.subCounty)}${p.ward ? ` · ${escapeHtml(p.ward)} Ward` : ''}</div>
              ${locSourceLabel ? `<div class="tabular-nums"><span class="text-slate-400">Location Source:</span> ${escapeHtml(locSourceLabel)}</div>` : ''}
              ${inspVerLabel ? `<div class="capitalize"><span class="text-slate-400">Field Verification:</span> ${escapeHtml(inspVerLabel)}</div>` : ''}
              ${(p.unresolvedDefectsCount || 0) > 0 || (p.overdueMilestonesCount || 0) > 0 ? `<div class="text-rose-300 tabular-nums">Defects: ${Number(p.unresolvedDefectsCount || 0)} · Overdue Milestones: ${Number(p.overdueMilestonesCount || 0)}</div>` : ''}
              ${p.projectCategory ? `<div><span class="text-slate-400">Category:</span> ${escapeHtml(p.projectCategory)}</div>` : ''}
              ${budgetVal > 0 ? `<div class="tabular-nums"><span class="text-slate-400">Budget / Spent:</span> KES ${budgetVal.toLocaleString()} / KES ${spentVal.toLocaleString()}</div>` : ''}
              ${isLinkedProject ? `<div class="tabular-nums"><span class="text-slate-400">Completion:</span> Physical ${physPct}% · Financial ${finPct}%</div>` : ''}
              ${p.responsibleOfficerName ? `<div><span class="text-slate-400">Officer:</span> ${escapeHtml(p.responsibleOfficerName)}</div>` : ''}
            </div>
            <button type="button" id="${btnId}" data-feature-id="${escapeHtml(p.id)}" data-project-id="${escapeHtml(p.linkedProjectId || '')}"
              class="emc-popup-view-btn w-full mt-1 py-1.5 px-2.5 rounded bg-[#14532D] hover:bg-[#166534] text-white font-semibold text-[11px] border border-emerald-500/40 cursor-pointer text-center">
              View Full Project
            </button>
          </div>
        `;
      };

      const attachPopupButtonHandler = (layerObj: L.Layer) => {
        layerObj.on('popupopen', () => {
          setTimeout(() => {
            const btn = document.querySelector(`.emc-popup-view-btn[data-feature-id="${CSS.escape(p.id)}"]`);
            if (btn) {
              btn.addEventListener(
                'click',
                e => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (p.linkedProjectId && onViewFullProject) {
                    onViewFullProject(p.linkedProjectId);
                  } else if (onInspectFeature) {
                    onInspectFeature(feature);
                  }
                },
                { once: true }
              );
            }
          }, 0);
        });
      };

      if (geom.type === 'LineString' && Array.isArray(geom.coordinates)) {
        const latLngs = (geom.coordinates as [number, number][]).map(c => [c[1], c[0]] as [number, number]);

        const lineLayer = L.polyline(latLngs, {
          color: isSelected ? '#C5A059' : badgeColor,
          weight: isSelected ? 5.5 : 3.5,
          opacity: 0.9,
          dashArray: p.category === 'water_pipeline' ? '5, 5' : undefined,
        });

        lineLayer.bindTooltip(
          `<div class="text-xs">
            <strong class="text-white font-semibold">${escapeHtml(p.name)}</strong>
            <br/><span class="text-emerald-200/80 text-[10px] tabular-nums">${escapeHtml(p.subCounty)} · ${escapeHtml(p.featureCode)}</span>
          </div>`,
          { sticky: true }
        );
        lineLayer.bindPopup(buildFeaturePopupHtml(), { maxWidth: 300 });
        attachPopupButtonHandler(lineLayer);

        lineLayer.on('click', () => {
          if (mapInstanceRef.current) {
            programmaticMoveRef.current = true;
            mapInstanceRef.current.fitBounds(lineLayer.getBounds(), { maxZoom: 15, animate: true, padding: [48, 48] });
            setTimeout(() => {
              programmaticMoveRef.current = false;
            }, 900);
          }
          handleSelectFeatureInternal(feature);
        });

        targetGroup.addLayer(lineLayer);
      } else if (geom.type === 'Polygon' && Array.isArray(geom.coordinates)) {
        const latLngs = (geom.coordinates[0] as [number, number][]).map(c => [c[1], c[0]] as [number, number]);

        const polyLayer = L.polygon(latLngs, {
          color: isSelected ? '#D4A72C' : badgeColor,
          weight: isSelected ? 3.5 : 2,
          fillColor: badgeColor,
          fillOpacity: isSelected ? 0.38 : 0.22,
        });

        polyLayer.bindTooltip(
          `<div class="text-xs">
            <strong class="text-white font-semibold">${escapeHtml(p.name)}</strong>
            <br/><span class="text-emerald-200/80 text-[10px] tabular-nums">${escapeHtml(p.subCounty)} (${escapeHtml(p.ward)})</span>
          </div>`,
          { sticky: true }
        );
        polyLayer.bindPopup(buildFeaturePopupHtml(), { maxWidth: 300 });
        attachPopupButtonHandler(polyLayer);

        polyLayer.on('click', () => {
          if (mapInstanceRef.current) {
            programmaticMoveRef.current = true;
            mapInstanceRef.current.fitBounds(polyLayer.getBounds(), { maxZoom: 15, animate: true, padding: [48, 48] });
            setTimeout(() => {
              programmaticMoveRef.current = false;
            }, 900);
          }
          handleSelectFeatureInternal(feature);
        });

        targetGroup.addLayer(polyLayer);
      } else if (geom.type === 'Point' && Array.isArray(geom.coordinates)) {
        const [lng, lat] = geom.coordinates;
        if (typeof lat !== 'number' || typeof lng !== 'number') return;
        if (lat < 0.15 || lat > 1.45 || lng < 35.15 || lng > 35.95) return;

        const isVerifiedProject = origin === 'verified_live_project';
        const ringClass = isSelected
          ? 'border-[#D4A72C] ring-3 ring-[#D4A72C]/55 scale-110'
          : isVerifiedProject
          ? 'border-white ring-2 ring-[#D4A72C]/65'
          : isLiveRecord
          ? 'border-white'
          : 'border-slate-300 opacity-90';

        const iconHtml = `
          <div class="relative flex items-center justify-center cursor-pointer">
            <div class="w-7 h-7 rounded-full shadow-lg flex items-center justify-center border-2 ${ringClass}" style="background-color: ${badgeColor};">
              <span class="text-xs text-white leading-none">${iconSymbol}</span>
            </div>
            ${
              isLiveRecord || p.verificationStatus === 'survey_grade' || p.verificationStatus === 'field_verified'
                ? `<div class="absolute -bottom-1 -right-1 w-3 h-3 ${isVerifiedProject ? 'bg-[#D4A72C]' : 'bg-emerald-400'} rounded-full border border-[#06140C]" title="${escapeHtml(p.dataOriginLabel || 'Verified Live Record')}"></div>`
                : ''
            }
          </div>
        `;

        const divIcon = L.divIcon({
          html: iconHtml,
          className: 'custom-gis-marker',
          iconSize: [28, 28],
          iconAnchor: [14, 14],
        });

        const marker = L.marker([lat, lng], {
          icon: divIcon,
          zIndexOffset: isSelected ? 1500 : isVerifiedProject ? 350 : 100,
        });

        marker.bindTooltip(
          `<div class="text-xs">
            <strong class="text-white font-semibold">${escapeHtml(p.name)}</strong>
            <br/><span class="text-emerald-200/80 text-[10px] tabular-nums">${escapeHtml(p.subCounty)}${p.ward ? ` · ${escapeHtml(p.ward)}` : ''}</span>
          </div>`,
          { direction: 'top', offset: [0, -10] }
        );
        marker.bindPopup(buildFeaturePopupHtml(), { maxWidth: 300 });
        attachPopupButtonHandler(marker);

        marker.on('click', () => {
          if (mapInstanceRef.current) {
            programmaticMoveRef.current = true;
            mapInstanceRef.current.flyTo([lat, lng], Math.max(mapInstanceRef.current.getZoom(), 14), { animate: true, duration: 0.9 });
            setTimeout(() => {
              programmaticMoveRef.current = false;
            }, 1000);
          }
          handleSelectFeatureInternal(feature);
        });

        targetGroup.addLayer(marker);
      }
    });
  }, [features, activeSelectedFeature, selectedFeatureId, activeLayers, handleSelectFeatureInternal, dataOriginFilter, dockets, onViewFullProject, onInspectFeature]);

  // Project Density Heatmap Overlay (Canvas Gaussian Layer)
  useEffect(() => {
    const map = mapInstanceRef.current;
    const container = mapContainerRef.current;
    if (!map || !container) return;

    if (!activeLayers.heatmap) {
      if (heatmapCanvasRef.current && heatmapCanvasRef.current.parentNode) {
        heatmapCanvasRef.current.parentNode.removeChild(heatmapCanvasRef.current);
        heatmapCanvasRef.current = null;
      }
      return;
    }

    let canvas = heatmapCanvasRef.current;
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.className = 'emc-gis-heatmap-canvas';
      canvas.style.position = 'absolute';
      canvas.style.inset = '0';
      canvas.style.width = '100%';
      canvas.style.height = '100%';
      canvas.style.pointerEvents = 'none';
      canvas.style.zIndex = '380';
      container.appendChild(canvas);
      heatmapCanvasRef.current = canvas;
    }

    const heatPoints = features
      .map(f => {
        const coords = getFeatureLatLng(f);
        if (!coords) return null;
        const p = f.properties;
        const budget = Number(p?.budgetAllocated ?? p?.budget ?? 0);
        const weight = p?.linkedProjectId ? Math.min(1.6, 0.75 + budget / 50_000_000) : 0.45;
        return { lat: coords.lat, lng: coords.lng, weight };
      })
      .filter((pt): pt is { lat: number; lng: number; weight: number } => Boolean(pt));

    const drawHeat = () => {
      if (!heatmapCanvasRef.current || !mapInstanceRef.current) return;
      const rect = container.getBoundingClientRect();
      const w = Math.max(1, Math.floor(rect.width));
      const h = Math.max(1, Math.floor(rect.height));
      if (heatmapCanvasRef.current.width !== w || heatmapCanvasRef.current.height !== h) {
        heatmapCanvasRef.current.width = w;
        heatmapCanvasRef.current.height = h;
      }
      const ctx = heatmapCanvasRef.current.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, w, h);

      const zoom = mapInstanceRef.current.getZoom();
      const baseRadius = Math.max(24, Math.min(68, (zoom - 7) * 9));

      heatPoints.forEach(pt => {
        const px = mapInstanceRef.current!.latLngToContainerPoint([pt.lat, pt.lng]);
        const r = baseRadius * Math.sqrt(pt.weight);
        const grad = ctx.createRadialGradient(px.x, px.y, 0, px.x, px.y, r);
        grad.addColorStop(0, `rgba(220, 38, 38, ${Math.min(0.65, 0.35 * pt.weight)})`);
        grad.addColorStop(0.45, `rgba(212, 167, 44, ${Math.min(0.45, 0.25 * pt.weight)})`);
        grad.addColorStop(1, 'rgba(16, 185, 129, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(px.x, px.y, r, 0, Math.PI * 2);
        ctx.fill();
      });
    };

    drawHeat();
    map.on('move', drawHeat);
    map.on('zoom', drawHeat);
    map.on('resize', drawHeat);

    return () => {
      map.off('move', drawHeat);
      map.off('zoom', drawHeat);
      map.off('resize', drawHeat);
    };
  }, [activeLayers.heatmap, features]);

  // Render Infrastructure Incidents Layer
  useEffect(() => {
    if (!layerGroupsRef.current) return;
    const group = layerGroupsRef.current.incidents;
    group.clearLayers();

    if (!activeLayers.incidents || incidents.length === 0) return;

    incidents.forEach(inc => {
      if (!inc.latitude || !inc.longitude) return;

      const isResolved = inc.status === 'resolved';
      const isEmergency = inc.priority === 'emergency';
      const pulseColor = isResolved ? '#10B981' : isEmergency ? '#E11D48' : '#F59E0B';

      const iconHtml = `
        <div class="relative flex items-center justify-center cursor-pointer">
          <div class="w-6 h-6 rounded-full flex items-center justify-center text-white text-[10px] font-bold shadow-lg border-2 border-white ${
            !isResolved ? 'animate-pulse' : ''
          }" style="background-color: ${pulseColor};">
            !
          </div>
        </div>
      `;

      const marker = L.marker([inc.latitude, inc.longitude], {
        icon: L.divIcon({
          html: iconHtml,
          className: 'incident-marker',
          iconSize: [24, 24],
          iconAnchor: [12, 12],
        }),
      });

      marker.bindTooltip(
        `<div class="text-xs">
          <span class="text-rose-400 tabular-nums text-[10px] font-semibold block">${escapeHtml(inc.issue_code || 'INCIDENT')} (${escapeHtml(inc.priority?.toUpperCase())})</span>
          <strong class="text-white font-semibold">${escapeHtml(inc.title)}</strong>
          <p class="text-[10px] text-slate-300">${escapeHtml(inc.sub_county)} · Status: ${escapeHtml(inc.status)}</p>
        </div>`,
        { direction: 'top', offset: [0, -8] }
      );

      marker.on('click', () => {
        if (onSelectIncident) onSelectIncident(inc);
      });

      group.addLayer(marker);
    });
  }, [incidents, activeLayers.incidents, onSelectIncident]);

  // Incremental Real-Time Field Officers & Engineers Telemetry Marker Sync
  // Updates coordinates, freshness badges, and tooltips in-place without resetting map zoom or pan
  useEffect(() => {
    if (!layerGroupsRef.current) return;
    const group = layerGroupsRef.current.fieldTeam;
    const geofenceGroup = layerGroupsRef.current.fieldGeofences;
    const markersMap = fieldTeamMarkersRef.current;

    geofenceGroup.clearLayers();

    if (activeLayers.fieldTeam === false) {
      group.clearLayers();
      markersMap.clear();
      return;
    }

    const activeIds = new Set<string>();

    const buildOfficerIcon = (officer: LiveOfficerMonitorRow) => {
      const isEng = officer.officerRole === 'engineer';
      const state = officer.freshnessState;
      let bg = '#475569';
      let ring = 'border-slate-300';
      let pulse = '';
      let stateTag = 'OFF';

      if (state === 'LIVE') {
        bg = isEng ? '#1D4ED8' : '#059669';
        ring = 'border-white ring-2 ring-emerald-400/70';
        pulse = '<span class="absolute w-9 h-9 rounded-full bg-emerald-400/35 animate-ping"></span>';
        stateTag = 'LIVE';
      } else if (state === 'LOW ACCURACY') {
        bg = '#D97706';
        ring = 'border-amber-200';
        stateTag = 'LOW';
      } else if (state === 'STALE') {
        bg = '#B45309';
        ring = 'border-amber-300/80';
        stateTag = 'STALE';
      } else if (state === 'LOCATION PERMISSION DENIED') {
        bg = '#DC2626';
        ring = 'border-rose-200';
        stateTag = 'DENIED';
      }

      const initials = (officer.officerName || 'FO')
        .split(/\s+/)
        .slice(0, 2)
        .map(w => w[0]?.toUpperCase() || '')
        .join('');

      return L.divIcon({
        html: `
          <div class="relative flex items-center justify-center cursor-pointer">
            ${pulse}
            <div class="w-8 h-8 rounded-full shadow-xl border-2 ${ring} flex items-center justify-center text-[10px] font-bold text-white" style="background-color:${bg};">
              ${escapeHtml(initials || (isEng ? 'EN' : 'FO'))}
            </div>
            <span class="absolute -bottom-1.5 left-1/2 -translate-x-1/2 px-1 py-0 rounded bg-[#06140C] border border-[#235638] text-[8px] font-bold tracking-wider text-white whitespace-nowrap">
              ${escapeHtml(stateTag)}
            </span>
          </div>
        `,
        className: 'field-officer-live-marker',
        iconSize: [34, 34],
        iconAnchor: [17, 17],
      });
    };

    const buildOfficerPopup = (officer: LiveOfficerMonitorRow) => {
      const roleLabel = officer.officerRole === 'engineer' ? 'Project Engineer' : 'Field Officer';
      const ts = officer.deviceCapturedAt
        ? new Date(officer.deviceCapturedAt).toLocaleString()
        : 'Not captured';
      return `
        <div class="text-xs space-y-1 min-w-[210px]">
          <div class="flex items-center justify-between gap-2 border-b border-slate-700 pb-1">
            <strong class="text-white font-semibold">${escapeHtml(officer.officerName)}</strong>
            <span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-900/80 text-emerald-200">${escapeHtml(officer.freshnessState)}</span>
          </div>
          <div class="text-[11px] text-slate-300">${escapeHtml(roleLabel)}${officer.docketAbbreviation ? ` · ${escapeHtml(officer.docketAbbreviation)}` : ''}</div>
          ${officer.projectTitle ? `<div class="text-[11px] text-amber-200 font-medium">${escapeHtml(officer.projectCode || '')} ${escapeHtml(officer.projectTitle)}</div>` : ''}
          <div class="text-[11px] text-slate-200 tabular-nums">Site Distance: <strong>${escapeHtml(officer.distanceLabel)}</strong></div>
          <div class="text-[10px] text-slate-300 tabular-nums">Accuracy: ${officer.accuracyMeters !== null ? `±${Math.round(officer.accuracyMeters)}m` : 'N/A'} · Updated: ${escapeHtml(ts)}</div>
          <div class="text-[10px] text-emerald-300 capitalize">Verification: ${escapeHtml(String(officer.verificationStatus || 'awaiting_verification').replace(/_/g, ' '))}</div>
        </div>
      `;
    };

    const renderedGeofenceProjects = new Set<string>();

    liveOfficers.forEach(officer => {
      // Draw project site geofence perimeter for any monitored assignment with coordinates
      if (
        officer.projectId &&
        officer.projectSiteLat != null &&
        officer.projectSiteLng != null &&
        !renderedGeofenceProjects.has(officer.projectId)
      ) {
        renderedGeofenceProjects.add(officer.projectId);
        const siteLat = Number(officer.projectSiteLat);
        const siteLng = Number(officer.projectSiteLng);
        const radius = Math.max(25, Number(officer.configuredRadiusMeters) || 150);
        if (siteLat >= 0.15 && siteLat <= 1.45 && siteLng >= 35.15 && siteLng <= 35.9) {
          const isWithin = liveOfficers.some(o => o.projectId === officer.projectId && o.withinGeofence);
          const circle = L.circle([siteLat, siteLng], {
            radius,
            color: isWithin ? '#10B981' : '#D4A72C',
            weight: 1.75,
            dashArray: '5 4',
            fillColor: isWithin ? '#10B981' : '#D4A72C',
            fillOpacity: isWithin ? 0.12 : 0.08,
          });
          circle.bindTooltip(
            `<div class="text-xs"><strong class="text-white">${escapeHtml(officer.projectCode || 'Project Site')}</strong><br/><span class="text-[10px] text-amber-200">Verification Geofence: ${radius}m radius</span></div>`,
            { direction: 'top' }
          );
          geofenceGroup.addLayer(circle);
        }
      }

      if (officer.latestLat === null || officer.latestLng === null) return;
      if (officer.latestLat < 0.15 || officer.latestLat > 1.45 || officer.latestLng < 35.15 || officer.latestLng > 35.9) return;

      // Connect officer live GPS point to assigned project site coordinates
      if (officer.projectSiteLat != null && officer.projectSiteLng != null) {
        const line = L.polyline(
          [
            [officer.latestLat, officer.latestLng],
            [Number(officer.projectSiteLat), Number(officer.projectSiteLng)],
          ],
          {
            color: officer.withinGeofence ? '#10B981' : '#F59E0B',
            weight: 1.5,
            dashArray: '4 4',
            opacity: 0.75,
          }
        );
        geofenceGroup.addLayer(line);
      }

      activeIds.add(officer.officerId);
      const existing = markersMap.get(officer.officerId);
      const icon = buildOfficerIcon(officer);
      const tooltipHtml = `<div class="text-xs"><strong class="text-white font-semibold">${escapeHtml(officer.officerName)}</strong><br/><span class="text-[10px] text-emerald-200">${escapeHtml(officer.freshnessState)} · ${escapeHtml(officer.distanceLabel)}</span></div>`;
      const popupHtml = buildOfficerPopup(officer);

      if (existing) {
        existing.setLatLng([officer.latestLat, officer.latestLng]);
        existing.setIcon(icon);
        existing.setTooltipContent(tooltipHtml);
        existing.setPopupContent(popupHtml);
        existing.setZIndexOffset(officer.freshnessState === 'LIVE' ? 1200 : 800);
      } else {
        const marker = L.marker([officer.latestLat, officer.latestLng], {
          icon,
          zIndexOffset: officer.freshnessState === 'LIVE' ? 1200 : 800,
        });
        marker.bindTooltip(tooltipHtml, { direction: 'top', offset: [0, -12] });
        marker.bindPopup(popupHtml);
        marker.on('click', () => {
          if (onSelectOfficer) onSelectOfficer(officer);
        });
        group.addLayer(marker);
        markersMap.set(officer.officerId, marker);
      }
    });

    // Remove stale markers that are no longer present in liveOfficers
    Array.from(markersMap.entries()).forEach(([officerId, marker]) => {
      if (!activeIds.has(officerId)) {
        group.removeLayer(marker);
        markersMap.delete(officerId);
      }
    });
  }, [liveOfficers, activeLayers.fieldTeam, onSelectOfficer]);

  // GPS Device Pinning (works on both Phones & Desktop/Laptop Computers)
  const handleLocateMe = async () => {
    setGpsLoading(true);
    setGpsNotice(null);
    const res = await detectDevicePosition({
      highAccuracyTimeoutMs: 6000,
      fallbackTimeoutMs: 8000,
    });
    setGpsLoading(false);

    if (res.status === 'ok' && res.insideCounty) {
      const { lat: latitude, longitude, accuracyMeters } = {
        lat: res.lat,
        longitude: res.lng,
        accuracyMeters: res.accuracyMeters ?? 50,
      };
      const match = findNearestSocialAmenity(latitude, longitude, VERIFIED_SOCIAL_AMENITIES);
      if (match) setAutoPickedResult(match);

      if (mapInstanceRef.current && layerGroupsRef.current) {
        const map = mapInstanceRef.current;
        const gpsGroup = layerGroupsRef.current.gpsLayer;
        gpsGroup.clearLayers();

        programmaticMoveRef.current = true;
        map.flyTo([latitude, longitude], 14, { duration: 1.0 });
        setTimeout(() => {
          programmaticMoveRef.current = false;
        }, 1100);

        const circle = L.circle([latitude, longitude], {
          radius: accuracyMeters,
          color: '#3B82F6',
          fillColor: '#60A5FA',
          fillOpacity: 0.15,
          weight: 1.5,
        });
        gpsGroup.addLayer(circle);

        const gpsIcon = L.divIcon({
          html: `
            <div class="relative flex items-center justify-center">
              <span class="absolute w-8 h-8 rounded-full bg-blue-500/40 animate-ping"></span>
              <span class="w-4 h-4 rounded-full bg-blue-600 border-2 border-white shadow-lg"></span>
            </div>
          `,
          className: 'gps-user-marker',
          iconSize: [32, 32],
          iconAnchor: [16, 16],
        });

        const marker = L.marker([latitude, longitude], { icon: gpsIcon })
          .bindPopup(
            `<div class="text-xs space-y-0.5">
              <strong class="text-white font-semibold block">Your Verified Device Location</strong>
              <span class="text-emerald-200 tabular-nums">Lat: ${latitude.toFixed(5)}, Lng: ${longitude.toFixed(5)}</span><br/>
              <span class="text-slate-300 tabular-nums text-[10px]">Accuracy: ±${Math.round(accuracyMeters)}m (${res.method === 'high-accuracy' ? 'GPS' : 'Network'})</span>
            </div>`
          );

        gpsGroup.addLayer(marker);
        marker.openPopup();
      }
      if (match) {
        const ward = normalizeWardForSubCounty(match.amenity.subCounty, match.amenity.ward);
        setGpsNotice(`Location locked (±${Math.round(accuracyMeters)}m) in ${match.amenity.subCounty} · ${ward} Ward.`);
        setTimeout(() => setGpsNotice(null), 5000);
      }
      return;
    }

    // Outside County 028 or GPS blocked/unavailable on computer -> auto-pick verified County 028 reference point cleanly
    const ref = getVerifiedReferenceForJurisdiction(focusSubCounty !== 'all' ? focusSubCounty : undefined);
    const ward = normalizeWardForSubCounty(ref.subCounty, ref.ward);
    const match = findNearestSocialAmenity(ref.lat, ref.lng, VERIFIED_SOCIAL_AMENITIES);
    if (match) setAutoPickedResult(match);

    if (mapInstanceRef.current && layerGroupsRef.current) {
      const map = mapInstanceRef.current;
      const gpsGroup = layerGroupsRef.current.gpsLayer;
      gpsGroup.clearLayers();
      programmaticMoveRef.current = true;
      map.flyTo([ref.lat, ref.lng], 13, { duration: 0.9 });
      setTimeout(() => {
        programmaticMoveRef.current = false;
      }, 1000);
    }

    const prefix =
      res.status === 'ok'
        ? `Device coordinates (${res.lat.toFixed(3)}°, ${res.lng.toFixed(3)}°) are outside Elgeyo-Marakwet`
        : res.status === 'denied'
        ? 'Browser location permission is blocked'
        : 'Device GPS unavailable';
    setGpsNotice(`${prefix} — auto-picked ${ref.name} (${ref.subCounty} · ${ward} Ward).`);
    setTimeout(() => setGpsNotice(null), 6500);
  };

  // Coordinate Navigation & Flying to Coordinates
  const handleFlyToCoords = useCallback((latInput?: number, lngInput?: number, label?: string, zoomOverride?: number) => {
    const lat = latInput !== undefined ? latInput : parseFloat(coordLat);
    const lng = lngInput !== undefined ? lngInput : parseFloat(coordLng);

    if (isNaN(lat) || isNaN(lng)) {
      setCoordFeedback('Please enter valid numeric latitude and longitude.');
      return false;
    }

    if (lat < 0.15 || lat > 1.45 || lng < 35.15 || lng > 35.90) {
      setCoordFeedback(`Entered coordinates (${lat.toFixed(4)}, ${lng.toFixed(4)}) lie outside Elgeyo-Marakwet County boundaries [0.15°N - 1.45°N, 35.15°E - 35.90°E].`);
      return false;
    }

    setCoordFeedback(null);

    if (mapInstanceRef.current && layerGroupsRef.current) {
      const map = mapInstanceRef.current;
      const gpsGroup = layerGroupsRef.current.gpsLayer;
      gpsGroup.clearLayers();

      programmaticMoveRef.current = true;
      map.flyTo([lat, lng], zoomOverride || 15, { animate: true, duration: 1.0 });
      setTimeout(() => {
        programmaticMoveRef.current = false;
      }, 1100);

      const pinLabel = label || `Target Coordinate (${lat.toFixed(4)}°N, ${lng.toFixed(4)}°E)`;
      const pinHtml = `
        <div class="relative flex items-center justify-center cursor-pointer">
          <span class="absolute w-10 h-10 rounded-full bg-[#D4A72C]/40 animate-ping"></span>
          <div class="w-8 h-8 rounded-full bg-[#14532D] border-2 border-[#D4A72C] shadow-xl flex items-center justify-center text-white text-xs font-semibold ring-2 ring-[#D4A72C]/40">
            📍
          </div>
        </div>
      `;

      const pinIcon = L.divIcon({
        html: pinHtml,
        className: 'custom-coord-pin',
        iconSize: [36, 36],
        iconAnchor: [18, 18],
      });

      const pinMarker = L.marker([lat, lng], { icon: pinIcon });
      pinMarker.bindPopup(`
        <div class="text-xs p-1 space-y-1">
          <span class="text-[10px] text-[#D4A72C] font-semibold block uppercase tracking-wider">Target Coordinate Location</span>
          <strong class="text-white font-semibold block text-xs">${escapeHtml(pinLabel)}</strong>
          <div class="text-[11px] text-slate-300 tabular-nums">
            Lat: ${lat.toFixed(5)}°N, Lng: ${lng.toFixed(5)}°E
          </div>
        </div>
      `);

      gpsGroup.addLayer(pinMarker);
      setTimeout(() => {
        pinMarker.openPopup();
      }, 950);

      const matchedFeature = features.find(f => {
        if (f.geometry?.type === 'Point' && Array.isArray(f.geometry.coordinates)) {
          const dLat = Math.abs(f.geometry.coordinates[1] - lat);
          const dLng = Math.abs(f.geometry.coordinates[0] - lng);
          return dLat < 0.003 && dLng < 0.003;
        }
        return false;
      });

      setActivePopover('none');

      if (matchedFeature) {
        handleSelectFeatureInternal(matchedFeature);
      }

      return true;
    }
    return false;
  }, [coordLat, coordLng, features, handleSelectFeatureInternal]);

  // Support external flyToLocation commands
  useEffect(() => {
    if (flyToLocation && mapInstanceRef.current) {
      handleFlyToCoords(flyToLocation.lat, flyToLocation.lng, 'Selected Facility / Project Location', flyToLocation.zoom);
    }
  }, [flyToLocation, handleFlyToCoords]);

  // Social Amenities Auto-pick Trigger (uses live device position inside County 028 if available, else map focus)
  const handleTriggerAutoPickNearest = useCallback(async () => {
    if (!mapInstanceRef.current) return;
    let targetLat = mapInstanceRef.current.getCenter().lat;
    let targetLng = mapInstanceRef.current.getCenter().lng;

    try {
      const dev = await detectDevicePosition({
        highAccuracyTimeoutMs: 2500,
        fallbackTimeoutMs: 2500,
        highAccuracyMaxAgeMs: 60000,
      });
      if (dev.status === 'ok' && dev.insideCounty) {
        targetLat = dev.lat;
        targetLng = dev.lng;
      }
    } catch {
      // Fallback smoothly to current map center
    }

    const match = findNearestSocialAmenity(targetLat, targetLng, VERIFIED_SOCIAL_AMENITIES);
    if (match) {
      setAutoPickedResult(match);
      setActivePopover('none');
      if (layerGroupsRef.current?.amenityHighlight) {
        layerGroupsRef.current.amenityHighlight.clearLayers();
        const catMeta = getAmenityCategoryMeta(match.amenity.category);

        const pulseIcon = L.divIcon({
          html: `
            <div class="relative flex items-center justify-center">
              <span class="absolute w-11 h-11 rounded-full border-2 border-[#D4A72C] bg-[#D4A72C]/25 animate-ping"></span>
              <div class="relative w-8 h-8 rounded-full bg-[#14532D] text-white flex items-center justify-center shadow-xl border-2 border-[#D4A72C] text-xs font-bold">
                ${catMeta.icon}
              </div>
            </div>
          `,
          className: 'amenity-autopick-highlight',
          iconSize: [32, 32],
          iconAnchor: [16, 16],
        });

        const hlMarker = L.marker([match.amenity.lat, match.amenity.lng], {
          icon: pulseIcon,
          zIndexOffset: 1200,
        });
        layerGroupsRef.current.amenityHighlight.addLayer(hlMarker);
      }
      programmaticMoveRef.current = true;
      mapInstanceRef.current.flyTo([match.amenity.lat, match.amenity.lng], 15, {
        animate: true,
        duration: 1.0,
      });
      setTimeout(() => {
        programmaticMoveRef.current = false;
      }, 1100);
    }
  }, []);

  // Filtered Social Amenities for the Directory
  const filteredAmenities = useMemo(() => {
    return VERIFIED_SOCIAL_AMENITIES.filter(amenity => {
      if (amenityDirectoryCategory !== 'all' && amenity.category !== amenityDirectoryCategory) {
        return false;
      }
      if (amenityDirectorySearch.trim()) {
        const q = amenityDirectorySearch.toLowerCase();
        return (
          amenity.name.toLowerCase().includes(q) ||
          amenity.subCounty.toLowerCase().includes(q) ||
          amenity.ward.toLowerCase().includes(q) ||
          amenity.levelOrType.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [amenityDirectoryCategory, amenityDirectorySearch]);

  // Unified Floating Search Matches (sub-counties, 20 official wards, live features & verified amenities)
  const searchResults = useMemo(() => {
    const q = effectiveSearchQuery.trim().toLowerCase();
    if (!q) {
      return {
        subCounties: [] as Array<{ name: string; lat: number; lng: number }>,
        wards: [] as Array<{ ward: string; subCounty: string; lat: number; lng: number; totalProjects: number }>,
        liveFeatures: [] as SpatialFeature[],
        amenities: [] as typeof VERIFIED_SOCIAL_AMENITIES,
      };
    }

    const subCountyCoords: Record<string, { lat: number; lng: number }> = {
      'Keiyo North': { lat: 0.6731, lng: 35.5081 },
      'Keiyo South': { lat: 0.435, lng: 35.52 },
      'Marakwet West': { lat: 0.9782, lng: 35.4523 },
      'Marakwet East': { lat: 1.13, lng: 35.61 },
    };

    const subCounties = ALL_SUBCOUNTIES.filter(sc => sc.toLowerCase().includes(q)).map(sc => ({
      name: sc,
      ...subCountyCoords[sc],
    }));

    const amenityByWard = new Map<string, { lat: number; lng: number }>();
    VERIFIED_SOCIAL_AMENITIES.forEach(a => {
      const k = normalizeWardKeyLocal(a.ward);
      if (!amenityByWard.has(k)) amenityByWard.set(k, { lat: a.lat, lng: a.lng });
    });

    const wards: Array<{ ward: string; subCounty: string; lat: number; lng: number; totalProjects: number }> = [];
    Object.entries(WARDS_BY_SUBCOUNTY).forEach(([sc, wardList]) => {
      wardList.forEach(w => {
        if (w.toLowerCase().includes(q) || sc.toLowerCase().includes(q)) {
          const summary = wardSummaries.find(ws => normalizeWardKeyLocal(ws.ward) === normalizeWardKeyLocal(w));
          const fallback = amenityByWard.get(normalizeWardKeyLocal(w)) || subCountyCoords[sc];
          wards.push({
            ward: w,
            subCounty: sc,
            lat: summary?.centroidLat ?? fallback.lat,
            lng: summary?.centroidLng ?? fallback.lng,
            totalProjects: summary?.totalProjects ?? 0,
          });
        }
      });
    });

    const liveFeatures = features
      .filter(f => {
        const p = f.properties;
        return (
          p.name?.toLowerCase().includes(q) ||
          p.featureCode?.toLowerCase().includes(q) ||
          p.projectCode?.toLowerCase().includes(q) ||
          p.subCounty?.toLowerCase().includes(q) ||
          p.ward?.toLowerCase().includes(q) ||
          p.category?.toLowerCase().includes(q) ||
          p.projectCategory?.toLowerCase().includes(q) ||
          p.docketName?.toLowerCase().includes(q)
        );
      })
      .slice(0, 6);

    const amenities = VERIFIED_SOCIAL_AMENITIES.filter(
      a =>
        a.name.toLowerCase().includes(q) ||
        a.subCounty.toLowerCase().includes(q) ||
        a.ward.toLowerCase().includes(q) ||
        a.levelOrType.toLowerCase().includes(q)
    ).slice(0, 5);

    return { subCounties, wards: wards.slice(0, 6), liveFeatures, amenities };
  }, [effectiveSearchQuery, features, wardSummaries]);

  // Selected feature details & verified photos
  const selectedFeatureMeta = useMemo(() => {
    if (!activeSelectedFeature) return null;
    const p = activeSelectedFeature.properties;
    const coords = getFeatureLatLng(activeSelectedFeature);
    const dbPhotos = Array.isArray(p.photos) ? p.photos : [];
    const photos = dbPhotos.length > 0 ? dbPhotos : getPhotosForFeature(activeSelectedFeature);
    const origin = p.dataOrigin || (p.linkedProjectId ? 'verified_live_project' : 'static_reference');
    const isLiveRecord = origin === 'verified_live_project' || origin === 'verified_live_registry';
    const originLabel =
      p.dataOriginLabel ||
      (origin === 'verified_live_project'
        ? 'Verified Live Project'
        : isLiveRecord
        ? 'Verified Live Registry'
        : 'Static Reference');

    const docketLabel =
      p.docketName ||
      p.docketAbbreviation ||
      dockets.find(d => d.id === p.docketId)?.name ||
      dockets.find(d => d.id === p.docketId)?.abbreviation ||
      null;

    const lastUpdatedStr = formatDateReadable(p.verifiedAt || p.updatedAt);
    const statusVisual = getProjectStatusVisual(p.projectStatus || p.status);

    return {
      p,
      coords,
      photos,
      isLiveRecord,
      originLabel,
      docketLabel,
      lastUpdatedStr,
      statusVisual,
    };
  }, [activeSelectedFeature, dockets]);

  const layerDefinitions: {
    key: keyof ActiveLayersState;
    label: string;
    dotColor: string;
    count: number;
  }[] = [
    { key: 'countyBoundary', label: 'County Boundary', dotColor: '#10B981', count: computedLayerCounts.countyBoundary },
    { key: 'boundaries', label: 'Sub-County Boundaries', dotColor: '#14532D', count: computedLayerCounts.boundaries },
    { key: 'wardBoundaries', label: 'Ward Operational Zones', dotColor: '#D4A72C', count: computedLayerCounts.wardBoundaries },
    { key: 'roads', label: 'Roads & Bridges', dotColor: '#D97706', count: computedLayerCounts.roads },
    { key: 'health', label: 'Health Facilities', dotColor: '#E11D48', count: computedLayerCounts.health },
    { key: 'education', label: 'Schools & TVET', dotColor: '#4F46E5', count: computedLayerCounts.education },
    { key: 'water', label: 'Water Projects', dotColor: '#0284C7', count: computedLayerCounts.water },
    { key: 'agriculture', label: 'Agricultural Projects', dotColor: '#16A34A', count: computedLayerCounts.agriculture },
    { key: 'infrastructureProjects', label: 'Infrastructure Projects', dotColor: '#0EA5E9', count: computedLayerCounts.infrastructureProjects },
    { key: 'constructionProjects', label: 'Construction Projects', dotColor: '#F59E0B', count: computedLayerCounts.constructionProjects },
    { key: 'civic', label: 'County Facilities', dotColor: '#0F766E', count: computedLayerCounts.civic },
    { key: 'projects', label: 'Development Projects', dotColor: '#16A34A', count: computedLayerCounts.projects },
    { key: 'heatmap', label: 'Project Density Heatmap', dotColor: '#DC2626', count: computedLayerCounts.heatmap },
    { key: 'incidents', label: 'Active Incidents', dotColor: '#DC2626', count: computedLayerCounts.incidents },
    { key: 'fieldInspections', label: 'Live Field Inspections & Check-Ins', dotColor: '#059669', count: computedLayerCounts.fieldInspections },
    { key: 'fieldTeam', label: 'Live Field Team (GPS)', dotColor: '#10B981', count: computedLayerCounts.fieldTeam },
  ];

  // Container classes handle normal full-bleed parent fill AND fullscreen (native or iframe CSS fallback)
  const rootPositionClass = isFullscreen
    ? isNativeFullscreen
      ? 'emc-gis-dark relative w-full h-full flex flex-col bg-[#050E09]'
      : 'emc-gis-dark fixed inset-0 z-[9000] w-screen h-screen flex flex-col bg-[#050E09]'
    : `emc-gis-dark relative w-full h-full min-h-0 flex-1 flex flex-col overflow-hidden bg-[#050E09] ${className}`;

  return (
    <div ref={rootRef} className={rootPositionClass}>
      {/* Tile or Data Loading Top Progress Bar */}
      {(tileLoading || loading) && (
        <div className="absolute top-0 left-0 right-0 z-[1050] h-1 bg-[#06140C]/80 overflow-hidden pointer-events-none">
          <div className="h-full bg-[#D4A72C] animate-pulse w-full" />
        </div>
      )}

      {/* Primary Leaflet Map Canvas (100% Width & Height) */}
      <div
        ref={mapContainerRef}
        className="w-full h-full flex-1 min-h-0 z-0 focus:outline-hidden"
      />

      {/* =====================================================================
          FLOATING TOP-LEFT COMMAND BAR (Dark Glass, Compact, Non-Overlapping)
         ===================================================================== */}
      <div className="absolute top-2.5 sm:top-3 left-2.5 sm:left-3 z-[1000] max-w-[calc(100%-8.5rem)] sm:max-w-[calc(100%-10.5rem)] flex flex-wrap items-center gap-1 sm:gap-1.5 bg-[#06140C]/92 backdrop-blur-md px-1.5 sm:px-2 py-1.5 rounded-lg border border-[#1E462D] shadow-2xl text-xs text-slate-100 export-hide-on-capture">
        {/* 1. Search Infrastructure */}
        <div className="relative flex items-center">
          <Search className="w-3.5 h-3.5 text-emerald-300/80 absolute left-2 pointer-events-none" />
          <input
            type="text"
            value={effectiveSearchQuery}
            onFocus={() => setActivePopover('search')}
            onChange={e => {
              setEffectiveSearchQuery(e.target.value);
              setActivePopover('search');
            }}
            placeholder="Search infrastructure, wards, facilities..."
            aria-label="Search infrastructure"
            className="w-32 sm:w-52 pl-7 pr-6 py-1 min-h-[32px] sm:min-h-0 bg-[#0B2014] border border-[#1E462D] rounded text-[11px] font-normal text-slate-100 placeholder:text-slate-400 focus:outline-hidden focus:border-[#D4A72C]"
          />
          {effectiveSearchQuery && (
            <button
              type="button"
              onClick={() => {
                setEffectiveSearchQuery('');
                if (activePopover === 'search') setActivePopover('none');
              }}
              aria-label="Clear search"
              className="absolute right-1.5 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>

        {/* 2. Base Map Selector */}
        <div className="flex items-center gap-1 px-1.5 py-0.5 border-l border-[#1E462D]">
          <Globe className="w-3.5 h-3.5 text-[#D4A72C] shrink-0" />
          <select
            value={currentBasemap}
            onChange={e => setCurrentBasemap(e.target.value as any)}
            aria-label="Select base map"
            className="bg-transparent border-0 text-[11px] font-medium text-slate-100 focus:outline-hidden cursor-pointer max-w-[146px]"
            title="Select Map Style"
          >
            <option value="carto_dark" className="bg-[#06140C] text-slate-100">Dark Command</option>
            <option value="carto_voyager" className="bg-[#06140C] text-slate-100">Standard Street Map</option>
            <option value="esri_sat" className="bg-[#06140C] text-slate-100">Satellite Imagery</option>
            <option value="esri_topo" className="bg-[#06140C] text-slate-100">Terrain / Topographic</option>
            <option value="carto_light" className="bg-[#06140C] text-slate-100">Light Cadastral</option>
            <option value="osm" className="bg-[#06140C] text-slate-100">OpenStreetMap</option>
          </select>
        </div>

        {/* 3. County View (Fit Elgeyo-Marakwet Bounds) */}
        <button
          type="button"
          onClick={() => {
            userInteractedRef.current = false;
            fitCountyBounds(true);
          }}
          title="Fit full Elgeyo-Marakwet County view"
          className="px-2 py-1 hover:bg-[#0D2718] text-slate-100 rounded border border-transparent hover:border-[#235638] transition-colors flex items-center gap-1 text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Compass className="w-3.5 h-3.5 text-[#10B981]" />
          <span className="hidden md:inline">County View</span>
        </button>

        {/* 4. Layer Visibility & Spatial Legend Toggle */}
        <button
          type="button"
          onClick={() => setActivePopover(prev => (prev === 'layers' ? 'none' : 'layers'))}
          title="Toggle infrastructure layers, filters & legend"
          className={`px-2.5 py-1 rounded text-[11px] font-semibold transition-colors border flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
            activePopover === 'layers'
              ? 'bg-[#14532D] text-white border-emerald-500/60'
              : 'bg-[#0B2014] hover:bg-[#102E1C] text-slate-100 border-[#1E462D]'
          }`}
        >
          <Layers className={`w-3.5 h-3.5 ${activePopover === 'layers' ? 'text-[#D4A72C]' : 'text-[#10B981]'}`} />
          <span>Layers</span>
        </button>

        {/* 5. Enter Coordinates */}
        <button
          type="button"
          onClick={() => setActivePopover(prev => (prev === 'coords' ? 'none' : 'coords'))}
          title="Enter Latitude & Longitude or choose facility"
          className={`px-2.5 py-1 rounded text-[11px] font-semibold transition-colors border flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
            activePopover === 'coords'
              ? 'bg-[#14532D] text-white border-[#D4A72C]/70'
              : 'bg-[#0B2014] hover:bg-[#102E1C] text-slate-100 border-[#1E462D]'
          }`}
        >
          <Crosshair className="w-3.5 h-3.5 text-[#D4A72C]" />
          <span className="hidden lg:inline">Enter Coordinates</span>
          <span className="lg:hidden">Coords</span>
        </button>

        {/* 6. Auto-pick Amenities */}
        <button
          type="button"
          onClick={handleTriggerAutoPickNearest}
          title="Auto-pick nearest verified social amenity"
          className="px-2.5 py-1.5 min-h-[32px] rounded text-[11px] font-semibold bg-[#14532D] hover:bg-[#166534] border border-emerald-500/40 text-white transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5 text-[#D4A72C]" />
          <span>Auto-pick</span>
        </button>

        {/* 7. GPS Location */}
        <button
          type="button"
          onClick={handleLocateMe}
          disabled={gpsLoading}
          title="Locate current GPS or device position"
          className="px-2.5 py-1.5 min-h-[32px] rounded text-[11px] font-semibold bg-[#0B2014] hover:bg-[#102E1C] border border-[#1E462D] text-slate-100 transition-colors flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
        >
          <Navigation className={`w-3.5 h-3.5 text-[#10B981] ${gpsLoading ? 'animate-spin' : ''}`} />
          <span>{gpsLoading ? 'Locating...' : 'GPS'}</span>
        </button>

        {/* 8. Export Map PNG */}
        <button
          type="button"
          onClick={() => setShowExportModal(true)}
          title="Export high-resolution map view (PNG)"
          className="px-2.5 py-1 rounded text-[11px] font-semibold bg-[#D4A72C] hover:bg-[#E0B742] text-[#05110A] transition-colors flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Export</span>
        </button>
      </div>

      {/* =====================================================================
          FLOATING TOP-RIGHT ZOOM, REFRESH & FULLSCREEN CLUSTER
         ===================================================================== */}
      <div className="absolute top-3 right-3 z-[1000] flex items-center gap-1.5 export-hide-on-capture">
        {/* County label on wide screens (static clean metadata, zero pulsing dot) */}
        <div className="hidden 2xl:flex items-center gap-2 bg-[#06140C]/92 backdrop-blur-md px-2.5 py-1.5 rounded-lg border border-[#1E462D] shadow-xl text-[11px] font-semibold uppercase tracking-wider text-[#D4A72C] tabular-nums pointer-events-none">
          Elgeyo-Marakwet · 028
        </div>

        {/* Zoom + / - + Refresh + Fullscreen */}
        <div className="flex items-center bg-[#06140C]/92 backdrop-blur-md rounded-lg border border-[#1E462D] shadow-2xl divide-x divide-[#1E462D] text-slate-100">
          <button
            type="button"
            onClick={() => mapInstanceRef.current?.zoomIn()}
            title="Zoom in"
            aria-label="Zoom in"
            className="p-1.5 hover:bg-[#0D2718] text-slate-100 transition-colors rounded-l-lg cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => mapInstanceRef.current?.zoomOut()}
            title="Zoom out"
            aria-label="Zoom out"
            className="p-1.5 hover:bg-[#0D2718] text-slate-100 transition-colors cursor-pointer"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              invalidateMapSize();
              if (onRefresh) onRefresh();
            }}
            title="Refresh spatial features and map tiles"
            aria-label="Refresh map"
            className="p-1.5 hover:bg-[#0D2718] text-slate-100 transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-[#D4A72C]' : 'text-emerald-300'}`} />
          </button>
          <button
            type="button"
            onClick={handleToggleFullscreen}
            title={isFullscreen ? 'Exit Fullscreen GIS (Esc)' : 'Enter Fullscreen GIS Mode'}
            className={`px-2 py-1.5 text-[11px] font-semibold transition-colors flex items-center gap-1 rounded-r-lg whitespace-nowrap shrink-0 cursor-pointer ${
              isFullscreen
                ? 'bg-[#14532D] text-white hover:bg-[#166534]'
                : 'hover:bg-[#0D2718] text-slate-100'
            }`}
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5 text-[#D4A72C]" /> : <Maximize2 className="w-3.5 h-3.5 text-[#D4A72C]" />}
            {isFullscreen && <span>Exit Fullscreen</span>}
          </button>
        </div>
      </div>

      {/* =====================================================================
          TOP-LEFT FLOATING POPOVERS (Mutually Exclusive: Search | Layers | Coords)
         ===================================================================== */}
      {activePopover === 'search' && effectiveSearchQuery.trim() && (
        <div className="absolute top-28 sm:top-14 left-2.5 sm:left-3 z-[1010] w-[360px] max-w-[calc(100%-1.25rem)] bg-[#06140C]/95 backdrop-blur-md rounded-xl border border-[#1E462D] shadow-2xl p-3 text-xs text-slate-100 space-y-2 export-hide-on-capture">
          <div className="flex items-center justify-between pb-1.5 border-b border-[#163824]">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
              Search Results · Jurisdictions, Projects &amp; Assets
            </span>
            <button
              type="button"
              onClick={() => setActivePopover('none')}
              className="text-slate-400 hover:text-white p-0.5 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {searchResults.subCounties.length === 0 &&
          searchResults.wards.length === 0 &&
          searchResults.liveFeatures.length === 0 &&
          searchResults.amenities.length === 0 ? (
            <p className="text-[11px] text-slate-400 py-3 text-center">
              No projects, wards, or infrastructure records match &ldquo;{effectiveSearchQuery}&rdquo;.
            </p>
          ) : (
            <div className="max-h-72 overflow-y-auto space-y-1 pr-0.5">
              {searchResults.subCounties.map(sc => (
                <button
                  key={`sc-${sc.name}`}
                  type="button"
                  onClick={() => {
                    handleFlyToCoords(sc.lat, sc.lng, `${sc.name} Sub-County`, 12);
                    setActivePopover('none');
                    if (onSelectSubCountyBoundary) onSelectSubCountyBoundary(sc.name);
                  }}
                  className="w-full text-left p-2 rounded-lg hover:bg-[#0D2718] border border-transparent hover:border-[#235638] transition-colors flex items-center justify-between gap-2 cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-[#D4A72C] truncate">{sc.name} Sub-County</div>
                    <div className="text-[10px] text-slate-400">Open Sub-County Drill-Down &amp; Fly Camera</div>
                  </div>
                  <ChevronRight className="w-3.5 h-3.5 text-[#D4A72C] shrink-0" />
                </button>
              ))}

              {searchResults.wards.map(w => (
                <button
                  key={`ward-${w.subCounty}-${w.ward}`}
                  type="button"
                  onClick={() => {
                    handleFlyToCoords(w.lat, w.lng, `${w.ward} Ward`, 13.5);
                    setActivePopover('none');
                    if (onSelectWard) onSelectWard(w.subCounty, w.ward);
                  }}
                  className="w-full text-left p-2 rounded-lg hover:bg-[#0D2718] border border-transparent hover:border-[#235638] transition-colors flex items-center justify-between gap-2 cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-emerald-300 truncate">{w.ward} Ward</div>
                    <div className="text-[10px] text-slate-400 tabular-nums truncate">
                      {w.subCounty} · {w.totalProjects} project{w.totalProjects === 1 ? '' : 's'}
                    </div>
                  </div>
                  <ChevronRight className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                </button>
              ))}

              {searchResults.liveFeatures.map(f => {
                const coords = getFeatureLatLng(f);
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => {
                      if (coords && mapInstanceRef.current) {
                        programmaticMoveRef.current = true;
                        mapInstanceRef.current.flyTo([coords.lat, coords.lng], 15, { animate: true, duration: 0.9 });
                        setTimeout(() => {
                          programmaticMoveRef.current = false;
                        }, 1000);
                      }
                      handleSelectFeatureInternal(f);
                    }}
                    className="w-full text-left p-2 rounded-lg hover:bg-[#0D2718] border border-transparent hover:border-[#235638] transition-colors flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-white truncate">{f.properties.name}</div>
                      <div className="text-[10px] text-emerald-200/80 tabular-nums truncate">
                        {f.properties.projectCode || f.properties.featureCode} · {f.properties.subCounty}
                        {f.properties.ward ? ` · ${f.properties.ward}` : ''}
                      </div>
                    </div>
                    <ChevronRight className="w-3.5 h-3.5 text-[#D4A72C] shrink-0" />
                  </button>
                );
              })}

              {searchResults.amenities.map(amenity => {
                const catMeta = getAmenityCategoryMeta(amenity.category);
                return (
                  <button
                    key={amenity.id}
                    type="button"
                    onClick={() => {
                      handleFlyToCoords(amenity.lat, amenity.lng, amenity.name, 15);
                    }}
                    className="w-full text-left p-2 rounded-lg hover:bg-[#0D2718] border border-transparent hover:border-[#235638] transition-colors flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-sm shrink-0">{catMeta.icon}</span>
                      <div className="min-w-0">
                        <div className="font-semibold text-white truncate">{amenity.name}</div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {amenity.levelOrType} · {amenity.subCounty}
                        </div>
                      </div>
                    </div>
                    <span className="text-[9px] font-medium text-slate-400 shrink-0">Reference</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activePopover === 'layers' && (
        <div className="absolute top-28 sm:top-14 left-2.5 sm:left-3 z-[1010] w-[340px] max-w-[calc(100%-1.25rem)] max-h-[calc(100%-7.5rem)] sm:max-h-[calc(100%-5rem)] overflow-y-auto bg-[#06140C]/95 backdrop-blur-md rounded-xl border border-[#1E462D] shadow-2xl p-3.5 text-xs text-slate-100 space-y-3 export-hide-on-capture">
          <div className="flex items-center justify-between pb-2 border-b border-[#163824]">
            <div className="flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-[#D4A72C]" />
              <h4 className="font-semibold text-white">Spatial Layers &amp; Filters</h4>
            </div>
            <button
              type="button"
              onClick={() => setActivePopover('none')}
              className="text-slate-400 hover:text-white p-1 rounded cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Optional Sub-County, Docket, Category & Project Status Filters */}
          {(onFocusSubCountyChange ||
            (onDocketChange && dockets.length > 0) ||
            (onProjectCategoryChange && projectCategories.length > 0) ||
            onProjectStatusChange) && (
            <div className="grid grid-cols-1 gap-2 pb-2 border-b border-[#163824]">
              {onFocusSubCountyChange && (
                <div>
                  <label className="block text-[10px] font-semibold uppercase tracking-wider text-emerald-300 mb-1">
                    Sub-County Jurisdiction
                  </label>
                  <select
                    value={focusSubCounty}
                    onChange={e => onFocusSubCountyChange(e.target.value)}
                    className="w-full border border-[#1E462D] rounded px-2 py-1.5 text-xs bg-[#0B2014] text-slate-100 cursor-pointer focus:outline-hidden focus:border-[#D4A72C]"
                  >
                    <option value="all" className="bg-[#06140C] text-slate-100">All 4 Sub-Counties</option>
                    <option value="Keiyo North" className="bg-[#06140C] text-slate-100">Keiyo North</option>
                    <option value="Keiyo South" className="bg-[#06140C] text-slate-100">Keiyo South</option>
                    <option value="Marakwet East" className="bg-[#06140C] text-slate-100">Marakwet East</option>
                    <option value="Marakwet West" className="bg-[#06140C] text-slate-100">Marakwet West</option>
                  </select>
                </div>
              )}

              {onDocketChange && dockets.length > 0 && (
                <div>
                  <label className="block text-[10px] font-semibold uppercase tracking-wider text-emerald-300 mb-1">
                    Responsible Docket
                  </label>
                  <select
                    value={selectedDocket}
                    onChange={e => onDocketChange(e.target.value)}
                    className="w-full border border-[#1E462D] rounded px-2 py-1.5 text-xs bg-[#0B2014] text-slate-100 cursor-pointer focus:outline-hidden focus:border-[#D4A72C]"
                  >
                    <option value="all" className="bg-[#06140C] text-slate-100">All County Dockets</option>
                    {dockets.map(d => (
                      <option key={d.id} value={d.id} className="bg-[#06140C] text-slate-100">
                        {d.abbreviation} — {d.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {onProjectCategoryChange && projectCategories.length > 0 && (
                <div>
                  <label className="block text-[10px] font-semibold uppercase tracking-wider text-emerald-300 mb-1">
                    Project Category
                  </label>
                  <select
                    value={selectedProjectCategory}
                    onChange={e => onProjectCategoryChange(e.target.value)}
                    className="w-full border border-[#1E462D] rounded px-2 py-1.5 text-xs bg-[#0B2014] text-slate-100 cursor-pointer focus:outline-hidden focus:border-[#D4A72C]"
                  >
                    <option value="all" className="bg-[#06140C] text-slate-100">All Project Categories</option>
                    {projectCategories.map(cat => (
                      <option key={cat} value={cat} className="bg-[#06140C] text-slate-100">
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {onProjectStatusChange && (
                <div>
                  <label className="block text-[10px] font-semibold uppercase tracking-wider text-emerald-300 mb-1">
                    Project Lifecycle Status
                  </label>
                  <select
                    value={selectedProjectStatus}
                    onChange={e => onProjectStatusChange(e.target.value)}
                    className="w-full border border-[#1E462D] rounded px-2 py-1.5 text-xs bg-[#0B2014] text-slate-100 cursor-pointer focus:outline-hidden focus:border-[#D4A72C]"
                  >
                    <option value="all" className="bg-[#06140C] text-slate-100">All Project Statuses</option>
                    <option value="planning" className="bg-[#06140C] text-slate-100">Planning</option>
                    <option value="submitted_for_review" className="bg-[#06140C] text-slate-100">Submitted for Review</option>
                    <option value="approved" className="bg-[#06140C] text-slate-100">Approved</option>
                    <option value="ongoing" className="bg-[#06140C] text-slate-100">Ongoing</option>
                    <option value="under_inspection" className="bg-[#06140C] text-slate-100">Under Inspection</option>
                    <option value="completed" className="bg-[#06140C] text-slate-100">Completed</option>
                    <option value="handed_over" className="bg-[#06140C] text-slate-100">Handed Over</option>
                    <option value="delayed" className="bg-[#06140C] text-slate-100">Delayed</option>
                    <option value="requires_intervention" className="bg-[#06140C] text-slate-100">Requires Intervention</option>
                    <option value="suspended" className="bg-[#06140C] text-slate-100">Suspended</option>
                  </select>
                </div>
              )}
            </div>
          )}

          {/* Data Origin Filter */}
          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-emerald-300 mb-1">
              Record Provenance
            </label>
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  { id: 'all', label: 'All Layers' },
                  { id: 'verified_live', label: 'Verified Live' },
                  { id: 'static_reference', label: 'Static Ref' },
                ] as const
              ).map(opt => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDataOriginFilter(opt.id)}
                  className={`px-2 py-1 rounded text-[11px] font-semibold border transition-colors whitespace-nowrap cursor-pointer ${
                    dataOriginFilter === opt.id
                      ? 'bg-[#14532D] text-white border-[#D4A72C]/70'
                      : 'bg-[#0B2014] text-slate-300 border-[#1E462D] hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Interactive Infrastructure Layer Toggles */}
          <div className="space-y-1">
            <span className="block text-[10px] font-semibold uppercase tracking-wider text-emerald-300 mb-1">
              Infrastructure Visibility
            </span>
            {layerDefinitions.map(layer => {
              const rawVal = (activeLayers as any)[layer.key];
              const isOn =
                layer.key === 'countyBoundary' ||
                layer.key === 'infrastructureProjects' ||
                layer.key === 'constructionProjects' ||
                layer.key === 'fieldTeam'
                  ? rawVal !== false
                  : Boolean(rawVal);
              return (
                <button
                  key={layer.key}
                  type="button"
                  disabled={!onToggleLayer}
                  onClick={() => onToggleLayer && onToggleLayer(layer.key)}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg border text-left transition-colors cursor-pointer disabled:cursor-default ${
                    isOn
                      ? 'bg-[#0A2013] border-[#1E462D] text-slate-100 hover:border-[#2C6542]'
                      : 'bg-[#051009] border-[#122C1D] text-slate-500 opacity-70'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: layer.dotColor }}
                    />
                    <span className="truncate font-medium text-[11px]">{layer.label}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[10px] font-medium tabular-nums text-emerald-200/80">{layer.count}</span>
                    {onToggleLayer &&
                      (isOn ? (
                        <Eye className="w-3.5 h-3.5 text-[#10B981]" />
                      ) : (
                        <EyeOff className="w-3.5 h-3.5 text-slate-500" />
                      ))}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {activePopover === 'coords' && (
        <div className="absolute top-28 sm:top-14 left-2.5 sm:left-3 z-[1010] w-[350px] max-w-[calc(100%-1.25rem)] max-h-[calc(100%-7.5rem)] sm:max-h-[calc(100%-5rem)] overflow-y-auto bg-[#06140C]/95 backdrop-blur-md rounded-xl border border-[#1E462D] shadow-2xl p-4 text-xs text-slate-100 space-y-3 export-hide-on-capture">
          <div className="flex items-center justify-between pb-2 border-b border-[#163824]">
            <div className="flex items-center gap-2">
              <span className="p-1.5 bg-[#0B2014] border border-[#1E462D] rounded-md">
                <Crosshair className="w-4 h-4 text-[#D4A72C]" />
              </span>
              <div>
                <h4 className="font-semibold text-white text-xs">Enter Spatial Coordinates</h4>
                <p className="text-[10px] text-emerald-300/80 tabular-nums">Elgeyo-Marakwet WGS84 Extent</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActivePopover('none')}
              className="text-slate-400 hover:text-white p-1 rounded transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] font-semibold text-emerald-300 uppercase mb-0.5">Latitude (°N)</label>
                <input
                  type="number"
                  step="any"
                  placeholder="e.g. 0.6719"
                  value={coordLat}
                  onChange={e => setCoordLat(e.target.value)}
                  className="w-full border border-[#1E462D] rounded px-2.5 py-1.5 text-xs tabular-nums bg-[#0B2014] text-slate-100 placeholder:text-slate-500 focus:outline-hidden focus:border-[#D4A72C]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-emerald-300 uppercase mb-0.5">Longitude (°E)</label>
                <input
                  type="number"
                  step="any"
                  placeholder="e.g. 35.5082"
                  value={coordLng}
                  onChange={e => setCoordLng(e.target.value)}
                  className="w-full border border-[#1E462D] rounded px-2.5 py-1.5 text-xs tabular-nums bg-[#0B2014] text-slate-100 placeholder:text-slate-500 focus:outline-hidden focus:border-[#D4A72C]"
                />
              </div>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => handleFlyToCoords()}
                className="flex-1 px-3 py-2 bg-[#14532D] hover:bg-[#166534] border border-emerald-500/40 text-white rounded font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Navigation className="w-3.5 h-3.5 text-[#D4A72C]" />
                <span>Fly to Coordinates</span>
              </button>

              {onEnterCoordinates && (
                <button
                  type="button"
                  onClick={() => {
                    const lat = parseFloat(coordLat);
                    const lng = parseFloat(coordLng);
                    if (!isNaN(lat) && !isNaN(lng)) {
                      onEnterCoordinates(lat, lng);
                      setActivePopover('none');
                    } else {
                      setCoordFeedback('Enter valid coordinates before pinning a new project.');
                    }
                  }}
                  title="Pin as new infrastructure asset"
                  className="px-3 py-2 bg-[#D4A72C] hover:bg-[#E0B742] text-[#05110A] font-semibold rounded text-xs flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  <span>Pin</span>
                </button>
              )}
            </div>
          </div>

          {coordFeedback && (
            <div className="p-2.5 bg-rose-950/80 border border-rose-500/50 text-rose-200 rounded-lg text-[11px] flex items-center gap-2">
              <AlertCircle className="w-3.5 h-3.5 shrink-0 text-rose-400" />
              <span>{coordFeedback}</span>
            </div>
          )}

          {/* Social Amenities Directory */}
          <div className="pt-2 border-t border-[#163824] space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold text-emerald-300 uppercase tracking-wider tabular-nums">
                Amenities Directory ({VERIFIED_SOCIAL_AMENITIES.length})
              </span>
              <button
                type="button"
                onClick={() => {
                  const latVal = parseFloat(coordLat);
                  const lngVal = parseFloat(coordLng);
                  const searchLat = !isNaN(latVal) ? latVal : mapInstanceRef.current?.getCenter().lat || 0.6719;
                  const searchLng = !isNaN(lngVal) ? lngVal : mapInstanceRef.current?.getCenter().lng || 35.5082;
                  const match = findNearestSocialAmenity(searchLat, searchLng, VERIFIED_SOCIAL_AMENITIES);
                  if (match) {
                    setCoordLat(String(match.amenity.lat));
                    setCoordLng(String(match.amenity.lng));
                    handleFlyToCoords(match.amenity.lat, match.amenity.lng, match.amenity.name);
                    setAutoPickedResult(match);
                  }
                }}
                className="text-[10px] text-emerald-200 bg-[#0D2E1B] hover:bg-[#14532D] px-2 py-0.5 rounded border border-[#235638] font-semibold flex items-center gap-1 transition-colors cursor-pointer"
              >
                <Crosshair className="w-3 h-3 text-[#D4A72C]" />
                <span>Nearest</span>
              </button>
            </div>

            <div className="flex items-center gap-1 overflow-x-auto pb-0.5 text-[10px] font-semibold">
              {(['all', 'health', 'education', 'water', 'agriculture', 'civic'] as const).map(cat => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setAmenityDirectoryCategory(cat)}
                  className={`px-2 py-0.5 rounded whitespace-nowrap transition-colors cursor-pointer ${
                    amenityDirectoryCategory === cat
                      ? 'bg-[#14532D] text-white border border-emerald-500/50'
                      : 'bg-[#0B2014] text-slate-300 hover:bg-[#102E1C] border border-[#1E462D]'
                  }`}
                >
                  {cat === 'all' ? 'All' : cat === 'health' ? 'Health' : cat === 'education' ? 'Schools' : cat === 'water' ? 'Water' : cat === 'agriculture' ? 'Agri' : 'Civic'}
                </button>
              ))}
            </div>

            <div className="relative">
              <Search className="w-3 h-3 text-slate-400 absolute left-2 top-2" />
              <input
                type="text"
                placeholder="Filter facilities by name, sub-county, ward..."
                value={amenityDirectorySearch}
                onChange={e => setAmenityDirectorySearch(e.target.value)}
                className="w-full pl-6 pr-2 py-1 bg-[#0B2014] border border-[#1E462D] rounded text-[11px] text-slate-100 placeholder:text-slate-500 focus:outline-hidden focus:border-[#D4A72C]"
              />
            </div>

            <div className="max-h-44 overflow-y-auto space-y-1 pr-1">
              {filteredAmenities.map(amenity => {
                const catMeta = getAmenityCategoryMeta(amenity.category);
                return (
                  <button
                    key={amenity.id}
                    type="button"
                    onClick={() => {
                      setCoordLat(String(amenity.lat));
                      setCoordLng(String(amenity.lng));
                      handleFlyToCoords(amenity.lat, amenity.lng, amenity.name);
                      const match = findNearestSocialAmenity(amenity.lat, amenity.lng, VERIFIED_SOCIAL_AMENITIES);
                      if (match) setAutoPickedResult(match);
                    }}
                    className="w-full text-left p-1.5 rounded-lg hover:bg-[#0D2718] border border-[#183C26] transition-colors flex items-center justify-between gap-1.5 cursor-pointer"
                  >
                    <div className="flex items-center gap-1.5 truncate">
                      <span className="text-xs shrink-0">{catMeta.icon}</span>
                      <div className="truncate">
                        <span className="font-semibold text-slate-100 truncate text-[11px] block leading-tight">
                          {amenity.name}
                        </span>
                        <span className="text-[9px] text-slate-400 truncate block">
                          {amenity.levelOrType} · {amenity.ward} Ward
                        </span>
                      </div>
                    </div>
                    <span className="text-[9px] font-medium px-1.5 py-0.5 rounded bg-[#0B2014] border border-[#1E462D] text-emerald-300 shrink-0">
                      {amenity.subCounty.replace('Marakwet', 'Mkt')}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          INTERACTIVE FEATURE / PROJECT POPUP CARD (Responsive Zero-Overlap)
         ===================================================================== */}
      {selectedFeatureMeta && (
        <div className="absolute bottom-3 sm:bottom-11 left-3 right-3 sm:right-auto z-[1005] sm:w-[390px] max-w-[calc(100vw-1.5rem)] max-h-[58vh] overflow-y-auto bg-[#06140C]/95 backdrop-blur-md rounded-xl border border-[#1E462D] shadow-2xl p-3.5 text-xs text-slate-100 space-y-2.5 export-hide-on-capture">
          <div className="flex items-start justify-between gap-2 pb-2 border-b border-[#163824]">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[10px] tabular-nums">
                <span className="font-semibold text-[#D4A72C]">
                  {selectedFeatureMeta.p.projectCode || selectedFeatureMeta.p.featureCode}
                </span>
                <span className="text-slate-600">·</span>
                <span className={selectedFeatureMeta.isLiveRecord ? 'text-emerald-400 font-semibold' : 'text-slate-400 font-medium'}>
                  {selectedFeatureMeta.originLabel}
                </span>
              </div>
              <h4 className="font-semibold text-sm text-white leading-snug mt-0.5">
                {selectedFeatureMeta.p.name}
              </h4>
              <p className="text-[11px] text-emerald-200/75 capitalize mt-0.5">
                {selectedFeatureMeta.p.projectCategory || String(selectedFeatureMeta.p.category || 'infrastructure').replace(/_/g, ' ')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setInternalSelectedFeature(null);
                if (onClearSelectedFeature) onClearSelectedFeature();
              }}
              aria-label="Close feature information"
              className="text-slate-400 hover:text-white p-1 rounded cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Available Photographs */}
          {selectedFeatureMeta.photos.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {selectedFeatureMeta.photos.slice(0, 4).map((ph: any, idx: number) => (
                <div
                  key={ph.id || idx}
                  className="relative w-24 h-16 rounded-lg overflow-hidden border border-[#1E462D] bg-[#0A2013] shrink-0"
                >
                  <img
                    src={ph.photoUrl}
                    alt={selectedFeatureMeta.p.name}
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                  {idx === 0 && (
                    <span className="absolute bottom-1 right-1 bg-black/80 text-white text-[9px] tabular-nums px-1 py-0.2 rounded flex items-center gap-0.5">
                      <Camera className="w-2.5 h-2.5 text-[#D4A72C]" />
                      {selectedFeatureMeta.photos.length}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Core Structured Verified Details */}
          <div className="bg-[#0A2013] rounded-lg border border-[#183C26] p-2.5 space-y-1.5 text-[11px]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-400">Location</span>
              <span className="font-medium text-slate-100 text-right">
                {selectedFeatureMeta.p.subCounty}
                {selectedFeatureMeta.p.ward ? ` · ${selectedFeatureMeta.p.ward} Ward` : ''}
              </span>
            </div>

            {selectedFeatureMeta.coords && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Coordinates</span>
                <span className="font-medium tabular-nums text-emerald-300">
                  {selectedFeatureMeta.coords.lat.toFixed(5)}°N, {selectedFeatureMeta.coords.lng.toFixed(5)}°E
                  {typeof selectedFeatureMeta.p.elevationAsl === 'number'
                    ? ` · ${selectedFeatureMeta.p.elevationAsl}m`
                    : ''}
                </span>
              </div>
            )}

            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-400">Status</span>
              <span className={`font-semibold capitalize flex items-center gap-1.5 ${selectedFeatureMeta.statusVisual.textClass}`}>
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: selectedFeatureMeta.statusVisual.color }} />
                {selectedFeatureMeta.statusVisual.label}
              </span>
            </div>

            {selectedFeatureMeta.docketLabel && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Department</span>
                <span className="font-medium text-slate-100 text-right truncate max-w-[210px]">
                  {selectedFeatureMeta.docketLabel}
                </span>
              </div>
            )}

            {selectedFeatureMeta.p.responsibleOfficerName && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Project Officer</span>
                <span className="font-medium text-emerald-200 text-right truncate max-w-[210px]">
                  {selectedFeatureMeta.p.responsibleOfficerName}
                </span>
              </div>
            )}

            {selectedFeatureMeta.p.contractorName && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Contractor</span>
                <span className="font-medium text-slate-100 text-right truncate max-w-[210px]">
                  {selectedFeatureMeta.p.contractorName}
                </span>
              </div>
            )}

            {typeof (selectedFeatureMeta.p.budgetAllocated ?? selectedFeatureMeta.p.budget) === 'number' &&
              (selectedFeatureMeta.p.budgetAllocated ?? selectedFeatureMeta.p.budget) > 0 && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400">Project Budget</span>
                  <span className="font-bold tabular-nums text-[#D4A72C]">
                    KES {Number(selectedFeatureMeta.p.budgetAllocated ?? selectedFeatureMeta.p.budget).toLocaleString()}
                  </span>
                </div>
              )}

            {typeof (selectedFeatureMeta.p.expenditureToDate ?? selectedFeatureMeta.p.expenditure) === 'number' &&
              (selectedFeatureMeta.p.budgetAllocated ?? selectedFeatureMeta.p.budget) > 0 && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400">Amount Spent</span>
                  <span className="font-semibold tabular-nums text-slate-100">
                    KES {Number(selectedFeatureMeta.p.expenditureToDate ?? selectedFeatureMeta.p.expenditure ?? 0).toLocaleString()}
                  </span>
                </div>
              )}

            {(selectedFeatureMeta.p.startDate || selectedFeatureMeta.p.expectedEndDate || selectedFeatureMeta.p.targetCompletionDate) && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Timeline</span>
                <span className="tabular-nums text-slate-200 text-right">
                  {formatDateReadable(selectedFeatureMeta.p.startDate) || '—'} →{' '}
                  {formatDateReadable(selectedFeatureMeta.p.expectedEndDate || selectedFeatureMeta.p.targetCompletionDate) || '—'}
                </span>
              </div>
            )}

            {(typeof selectedFeatureMeta.p.inspectionCount === 'number' || selectedFeatureMeta.p.lastInspectionDate) && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Inspections</span>
                <span className="tabular-nums text-slate-200 text-right">
                  {selectedFeatureMeta.p.inspectionCount ?? 0} logged
                  {selectedFeatureMeta.p.lastInspectionDate
                    ? ` · Last: ${selectedFeatureMeta.p.lastInspectionDate}`
                    : ''}
                </span>
              </div>
            )}

            {selectedFeatureMeta.p.locationSourceType && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Coordinate Source</span>
                <span className={`font-semibold tabular-nums ${selectedFeatureMeta.p.locationSourceType === 'device_gps' ? 'text-emerald-300' : 'text-amber-300'}`}>
                  {selectedFeatureMeta.p.locationSourceType === 'device_gps' ? 'Device GPS Capture' : 'Manual Entry'}
                  {selectedFeatureMeta.p.locationAccuracyMeters != null ? ` · ±${Math.round(Number(selectedFeatureMeta.p.locationAccuracyMeters))}m` : ''}
                </span>
              </div>
            )}

            {selectedFeatureMeta.p.inspectionVerificationStatus && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Inspection Review</span>
                <span className="font-semibold capitalize text-emerald-200">
                  {String(selectedFeatureMeta.p.inspectionVerificationStatus).replace(/_/g, ' ')}
                </span>
              </div>
            )}

            {((selectedFeatureMeta.p.unresolvedDefectsCount ?? 0) > 0 || (selectedFeatureMeta.p.overdueMilestonesCount ?? 0) > 0) && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Field Alerts</span>
                <span className="font-semibold tabular-nums text-rose-300">
                  {selectedFeatureMeta.p.unresolvedDefectsCount ?? 0} open defects · {selectedFeatureMeta.p.overdueMilestonesCount ?? 0} overdue milestones
                </span>
              </div>
            )}

            {selectedFeatureMeta.lastUpdatedStr && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Last Verified Update</span>
                <span className="tabular-nums text-slate-300">{selectedFeatureMeta.lastUpdatedStr}</span>
              </div>
            )}
          </div>

          {/* Physical & Financial Completion Bars */}
          {(typeof selectedFeatureMeta.p.verifiedProgressPercentage === 'number' ||
            typeof selectedFeatureMeta.p.progressPercentage === 'number' ||
            typeof selectedFeatureMeta.p.financialProgressPercentage === 'number') && (
            <div className="space-y-1.5">
              {(typeof selectedFeatureMeta.p.verifiedProgressPercentage === 'number' ||
                typeof selectedFeatureMeta.p.progressPercentage === 'number') && (
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[10px] tabular-nums">
                    <span className="text-slate-400">Physical Completion</span>
                    <span className="font-bold text-emerald-400">
                      {selectedFeatureMeta.p.verifiedProgressPercentage ?? selectedFeatureMeta.p.progressPercentage}%
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-[#0B2014] border border-[#183C26] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#16A34A]"
                      style={{
                        width: `${Math.max(
                          0,
                          Math.min(
                            100,
                            selectedFeatureMeta.p.verifiedProgressPercentage ?? selectedFeatureMeta.p.progressPercentage ?? 0
                          )
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              )}

              {typeof selectedFeatureMeta.p.financialProgressPercentage === 'number' && (
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[10px] tabular-nums">
                    <span className="text-slate-400">Financial Completion</span>
                    <span className="font-bold text-[#D4A72C]">
                      {selectedFeatureMeta.p.financialProgressPercentage}%
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-[#0B2014] border border-[#183C26] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#D4A72C]"
                      style={{
                        width: `${Math.max(0, Math.min(100, selectedFeatureMeta.p.financialProgressPercentage || 0))}%`,
                      }}
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Actions */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {selectedFeatureMeta.coords && (
              <button
                type="button"
                onClick={() => {
                  if (mapInstanceRef.current && selectedFeatureMeta.coords) {
                    programmaticMoveRef.current = true;
                    mapInstanceRef.current.flyTo(
                      [selectedFeatureMeta.coords.lat, selectedFeatureMeta.coords.lng],
                      16,
                      { animate: true, duration: 0.9 }
                    );
                    setTimeout(() => {
                      programmaticMoveRef.current = false;
                    }, 1000);
                  }
                }}
                className="flex-1 py-1.5 px-2.5 bg-[#0B2014] hover:bg-[#102E1C] text-slate-100 border border-[#1E462D] rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer"
              >
                <Navigation className="w-3 h-3 text-[#10B981]" />
                <span>Zoom</span>
              </button>
            )}

            {(onViewFullProject || onInspectFeature) && (
              <button
                type="button"
                onClick={() => {
                  if (selectedFeatureMeta.p.linkedProjectId && onViewFullProject) {
                    onViewFullProject(selectedFeatureMeta.p.linkedProjectId);
                  } else if (onInspectFeature && activeSelectedFeature) {
                    onInspectFeature(activeSelectedFeature);
                  }
                }}
                className="flex-1 py-1.5 px-2.5 bg-[#14532D] hover:bg-[#166534] border border-emerald-500/40 text-white rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
              >
                <ExternalLink className="w-3 h-3 text-[#D4A72C]" />
                <span>View Full Project</span>
              </button>
            )}

            {onVerifyProjectSite && selectedFeatureMeta.p.linkedProjectId && (
              <button
                type="button"
                onClick={() => onVerifyProjectSite(selectedFeatureMeta.p.linkedProjectId!)}
                className="py-1.5 px-2.5 bg-[#D4A72C] hover:bg-[#E0B742] text-[#05110A] rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer"
                title="Open Engineer & Site Verification Panel"
              >
                <ShieldCheck className="w-3 h-3" />
                <span>Verify</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Auto-picked Social Amenity Card (Positioned bottom-left when no feature is selected) */}
      {autoPickedResult && !selectedFeatureMeta && activePopover === 'none' && (
        <div className="absolute bottom-3 sm:bottom-11 left-2.5 sm:left-3 right-2.5 sm:right-auto z-[1000] sm:w-[340px] max-w-[calc(100vw-1.25rem)] bg-[#06140C]/95 backdrop-blur-md rounded-xl border border-[#1E462D] shadow-2xl p-3 text-xs text-slate-100 export-hide-on-capture">
          <div className="flex items-start justify-between gap-2 mb-2 pb-2 border-b border-[#163824]">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-lg p-1.5 bg-[#0B2014] rounded-lg border border-[#1E462D] shrink-0">
                {getAmenityCategoryMeta(autoPickedResult.amenity.category).icon}
              </span>
              <div className="min-w-0">
                <div className="text-[10px] text-[#D4A72C] font-semibold tabular-nums">
                  Nearest Verified Amenity · {autoPickedResult.formattedDistance}
                </div>
                <h4 className="font-semibold text-white text-xs truncate">
                  {autoPickedResult.amenity.name}
                </h4>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setAutoPickedResult(null);
                if (layerGroupsRef.current?.amenityHighlight) {
                  layerGroupsRef.current.amenityHighlight.clearLayers();
                }
              }}
              className="text-slate-400 hover:text-white p-1 rounded cursor-pointer"
              title="Dismiss"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="text-[11px] text-slate-400 space-y-1 mb-2.5 bg-[#0A2013] border border-[#183C26] p-2 rounded-lg">
            <div className="flex items-center justify-between">
              <span>Classification</span>
              <span className="font-medium text-slate-100">{autoPickedResult.amenity.levelOrType}</span>
            </div>
            <div className="flex items-center justify-between">
              <span>Location</span>
              <span className="font-medium text-slate-100">
                {autoPickedResult.amenity.subCounty} · {autoPickedResult.amenity.ward} Ward
              </span>
            </div>
            <div className="flex items-center justify-between text-[10px]">
              <span>WGS84</span>
              <span className="tabular-nums text-emerald-300">
                {autoPickedResult.amenity.lat.toFixed(4)}°N, {autoPickedResult.amenity.lng.toFixed(4)}°E
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (mapInstanceRef.current) {
                  programmaticMoveRef.current = true;
                  mapInstanceRef.current.flyTo(
                    [autoPickedResult.amenity.lat, autoPickedResult.amenity.lng],
                    15,
                    { animate: true, duration: 0.9 }
                  );
                  setTimeout(() => {
                    programmaticMoveRef.current = false;
                  }, 1000);
                }
              }}
              className="flex-1 py-1.5 px-2 bg-[#14532D] hover:bg-[#166534] border border-emerald-500/40 text-white rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer"
            >
              <Navigation className="w-3 h-3 text-[#D4A72C]" />
              <span>Center Camera</span>
            </button>

            {onEnterCoordinates && (
              <button
                type="button"
                onClick={() => {
                  onEnterCoordinates(autoPickedResult.amenity.lat, autoPickedResult.amenity.lng);
                  setAutoPickedResult(null);
                }}
                className="py-1.5 px-2.5 bg-[#D4A72C] hover:bg-[#E0B742] text-[#05110A] rounded-lg text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer"
              >
                <MapPin className="w-3 h-3" />
                <span>Pin Project</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Error Banner with Retry */}
      {error && (
        <div className="absolute top-14 right-3 z-[1010] max-w-sm bg-rose-950/95 text-white border border-rose-500/60 px-3 py-2 rounded-lg text-xs shadow-lg flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-300 shrink-0" />
          <span className="flex-1">{error}</span>
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              className="px-2 py-0.5 bg-white/15 hover:bg-white/25 rounded text-[11px] font-semibold whitespace-nowrap cursor-pointer"
            >
              Retry
            </button>
          )}
        </div>
      )}

      {/* GPS Notice Banner */}
      {gpsNotice && (
        <div className="absolute top-14 right-3 z-[1010] max-w-sm bg-[#06140C]/95 text-slate-100 border border-[#D4A72C] px-3 py-1.5 rounded-lg text-xs shadow-xl flex items-center gap-2">
          <Info className="w-4 h-4 text-[#D4A72C] shrink-0" />
          <span>{gpsNotice}</span>
        </div>
      )}

      {/* Tile Error Auto-recovery Banner */}
      {tileErrorCount > 4 && (
        <div className="absolute top-14 right-3 z-[1010] bg-[#06140C]/95 text-slate-100 border border-emerald-500/40 px-3 py-1.5 rounded-lg text-xs shadow-xl flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>Switched to fallback map tiles for optimal rendering.</span>
          <button
            type="button"
            onClick={() => setTileErrorCount(0)}
            className="ml-1 text-slate-400 hover:text-white p-0.5 rounded cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Pinning Coordinates Active Indicator */}
      {isPinningLocation && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 z-[1010] bg-[#D4A72C] text-[#05110A] px-3 py-1.5 rounded-lg shadow-xl border border-[#F2D16B] text-xs font-semibold flex items-center gap-2 whitespace-nowrap">
          <MapPin className="w-4 h-4" />
          <span>Click anywhere on the map to pin verified coordinates</span>
        </div>
      )}

      {/* Bottom-Left Compact Status & Live Coordinates Readout (hidden on narrow mobile when card is open) */}
      <div
        className={`absolute bottom-3 left-3 z-[1000] items-center gap-2 bg-[#06140C]/92 backdrop-blur-md px-2.5 py-1 rounded-md border border-[#1E462D] text-[11px] font-medium tabular-nums text-slate-200 shadow-lg pointer-events-none export-hide-on-capture ${
          selectedFeatureMeta || autoPickedResult ? 'hidden sm:flex' : 'flex'
        }`}
      >
        <span className="font-semibold text-[#D4A72C]">EPSG:4326</span>
        <span className="text-slate-600">·</span>
        <span className="text-emerald-300">Z{zoomLevel}</span>
        <span className="text-slate-600">·</span>
        {mouseCoords ? (
          <span>
            {mouseCoords.lat.toFixed(4)}°N, {mouseCoords.lng.toFixed(4)}°E
          </span>
        ) : (
          <span>Elgeyo-Marakwet, KE</span>
        )}
        <span className="hidden sm:inline text-slate-600">·</span>
        <span className="hidden sm:inline text-white font-semibold">
          {features.length} Assets
        </span>
      </div>

      {/* Collapsible Spatial & Project Status Legend Overlay (Bottom-Right) */}
      <div className="absolute bottom-3 right-3 z-[1000] bg-[#06140C]/92 backdrop-blur-md rounded-lg border border-[#1E462D] shadow-2xl text-[11px] text-slate-200 hidden md:block max-w-[235px] export-hide-on-capture">
        <button
          type="button"
          onClick={() => setLegendExpanded(prev => !prev)}
          className="w-full flex items-center justify-between gap-3 px-2.5 py-1.5 text-left cursor-pointer hover:bg-[#0D2718]/60 rounded-lg transition-colors"
        >
          <span className="font-semibold text-white text-[10px] uppercase tracking-wider">
            Spatial &amp; Status Legend
          </span>
          <span className="text-[9px] font-medium text-[#D4A72C]">
            {legendExpanded ? 'Hide' : 'Show'}
          </span>
        </button>

        {legendExpanded && (
          <div className="px-2.5 pb-2.5 pt-1.5 border-t border-[#163824] space-y-1">
            <div className="text-[9px] uppercase tracking-wider font-semibold text-emerald-300/80 pb-0.5">
              Project Status Markers
            </div>
            <div className="grid grid-cols-2 gap-x-2 gap-y-1 pb-1.5 border-b border-[#163824]">
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#16A34A] shrink-0" />
                <span className="text-slate-200 text-[10px]">Completed</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#D4A72C] shrink-0" />
                <span className="text-slate-200 text-[10px]">Ongoing</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#DC2626] shrink-0" />
                <span className="text-slate-200 text-[10px]">Delayed</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#2563EB] shrink-0" />
                <span className="text-slate-200 text-[10px]">Pending</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#64748B] shrink-0" />
                <span className="text-slate-200 text-[10px]">Cancelled</span>
              </div>
            </div>

            <div className="flex items-center gap-2 pt-0.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#10B981] border border-[#D4A72C] shrink-0" />
              <span className="text-white font-medium">County &amp; Ward Zones</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[#D97706] shrink-0" />
              <span className="text-slate-300">Roads &amp; Bridges</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[#0284C7] shrink-0" />
              <span className="text-slate-300">Water Projects</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[#E11D48] shrink-0" />
              <span className="text-slate-300">Health Facilities</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[#4F46E5] shrink-0" />
              <span className="text-slate-300">Schools &amp; TVET</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[#16A34A] shrink-0" />
              <span className="text-slate-300">Agricultural Projects</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[#0F766E] shrink-0" />
              <span className="text-slate-300">County Facilities</span>
            </div>
            <div className="pt-1 mt-1 border-t border-[#163824] flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[#059669] ring-2 ring-emerald-400/70 shrink-0" />
              <span className="text-emerald-300 font-semibold">Live Field Team (GPS)</span>
            </div>
          </div>
        )}
      </div>

      {/* High-Resolution Map View Export Modal */}
      <MapExportModal
        isOpen={showExportModal}
        onClose={() => setShowExportModal(false)}
        mapElement={mapContainerRef.current}
        mapInstance={mapInstanceRef.current}
        subCounty={focusSubCounty}
        activeLayers={activeLayers}
        totalFeaturesCount={features.length}
        incidentsCount={incidents.filter(i => i.status !== 'resolved').length}
        basemapLabel={currentBasemap.replace('_', ' ').toUpperCase()}
      />
    </div>
  );
};
