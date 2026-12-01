import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useRealtime } from '../../context/RealtimeContext';
import { api } from '../../lib/api';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { PWAInstallButton } from '../common/PWAInstallButton';
import {
  compressFieldPhoto,
  enqueueOfflineCapture,
  getOfflineQueue,
  haversineDistanceMeters,
  syncPendingCaptures,
  type QueuedFieldCapture,
} from '../../lib/offlineFieldQueue';
import { detectDevicePosition } from '../../lib/locationAutoPick';
import { CountyMap, type ActiveLayersState } from '../gis/CountyMap';
import type {
  FieldAssignmentRecord,
  LiveOfficerMonitorRow,
  LocationSharingSessionRecord,
  PhotoEvidenceCategory,
  Project,
  ProjectSiteVerificationPanelResponse,
  SiteCheckInRecord,
  SpatialBoundaryFeature,
  SpatialFeature,
} from '../../types';
import {
  MapPin,
  Navigation,
  Radio,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  Camera,
  UploadCloud,
  Wifi,
  WifiOff,
  Play,
  Square,
  Clock,
  RefreshCw,
  FileText,
  XCircle,
  HelpCircle,
  Lock,
  Smartphone,
  LogIn,
  LogOut,
  Layers,
} from 'lucide-react';

interface DevicePosition {
  lat: number;
  lng: number;
  accuracyMeters: number | null;
  altitudeMeters: number | null;
  heading: number | null;
  speedMps: number | null;
  capturedAt: string;
}

export const FieldOfficerWorkspace: React.FC<{
  initialProjectId?: string | null;
}> = ({ initialProjectId = null }) => {
  const { user } = useAuth();
  const { verificationSeq } = useRealtime();
  const isOnline = useOnlineStatus();

  const [projects, setProjects] = useState<Project[]>([]);
  const [assignments, setAssignments] = useState<FieldAssignmentRecord[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>(initialProjectId || '');
  const [activeAssignmentId, setActiveAssignmentId] = useState<string>('');
  const [sitePanel, setSitePanel] = useState<ProjectSiteVerificationPanelResponse | null>(null);

  const [session, setSession] = useState<LocationSharingSessionRecord | null>(null);
  const [consentChecked, setConsentChecked] = useState(false);
  const [showConsentModal, setShowConsentModal] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [gpsPermissionDenied, setGpsPermissionDenied] = useState(false);
  const [devicePos, setDevicePos] = useState<DevicePosition | null>(null);
  const [capturingGps, setCapturingGps] = useState(false);

  const [offlineQueue, setOfflineQueue] = useState<QueuedFieldCapture[]>([]);
  const [syncingQueue, setSyncingQueue] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error' | 'warning'; text: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [boundaries, setBoundaries] = useState<SpatialBoundaryFeature[]>([]);
  const [mapFlyTarget, setMapFlyTarget] = useState<{ lat: number; lng: number; zoom?: number } | null>(null);
  const [siteMapLayers, setSiteMapLayers] = useState<ActiveLayersState>({
    boundaries: true,
    roads: false,
    water: false,
    health: false,
    education: false,
    agriculture: false,
    civic: false,
    projects: true,
    incidents: false,
    fieldTeam: true,
  });

  const [activeTab, setActiveTab] = useState<'overview' | 'progress' | 'inspection' | 'photo' | 'history'>('overview');

  // Site Check-In & Check-Out State
  const [siteCheckIns, setSiteCheckIns] = useState<SiteCheckInRecord[]>([]);
  const [checkingIn, setCheckingIn] = useState(false);
  const [checkingOut, setCheckingOut] = useState(false);
  const [checkInNotes, setCheckInNotes] = useState('');
  const [checkOutNotes, setCheckOutNotes] = useState('');

  // Optional Boundary Vertices Capture State (Device GPS)
  const [showBoundaryCapture, setShowBoundaryCapture] = useState(false);
  const [boundaryVertices, setBoundaryVertices] = useState<Array<{ lat: number; lng: number; capturedAt: string }>>([]);
  const [savingBoundary, setSavingBoundary] = useState(false);

  // Progress & Challenges Form
  const [progressPct, setProgressPct] = useState<number>(0);
  const [workCompleted, setWorkCompleted] = useState('');
  const [challenges, setChallenges] = useState('');
  const [recommendations, setRecommendations] = useState('');
  const [submittingProgress, setSubmittingProgress] = useState(false);

  // Comprehensive Digital Inspection Form
  const [inspMilestoneId, setInspMilestoneId] = useState<string>('');
  const [inspImplementationStage, setInspImplementationStage] = useState<string>('superstructure');
  const [inspWorkCompleted, setInspWorkCompleted] = useState('');
  const [inspWorkRemaining, setInspWorkRemaining] = useState('');
  const [inspProgressObservations, setInspProgressObservations] = useState('');
  const [inspQualityAssessment, setInspQualityAssessment] = useState('');
  const [inspSafetyObservations, setInspSafetyObservations] = useState('');
  const [inspRating, setInspRating] = useState<number>(3);
  const [inspStatus, setInspStatus] = useState<'passed' | 'conditional' | 'failed'>('conditional');
  const [snagsIdentified, setSnagsIdentified] = useState('');
  const [inspCorrectiveActions, setInspCorrectiveActions] = useState('');
  const [inspExpectedResolutionDate, setInspExpectedResolutionDate] = useState('');
  const [inspRecommendation, setInspRecommendation] = useState('');
  const [inspPhotoDataUrl, setInspPhotoDataUrl] = useState<string>('');
  const [inspPhotoCaption, setInspPhotoCaption] = useState('');
  const [inspPhotoCategory, setInspPhotoCategory] = useState<PhotoEvidenceCategory>('inspection');
  const [inspPhotoMeta, setInspPhotoMeta] = useState<{ name: string; type: string; size: number } | null>(null);
  const [submittingInspection, setSubmittingInspection] = useState(false);

  // Standalone Categorized Photo Capture Form
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [photoCaption, setPhotoCaption] = useState('');
  const [photoDescription, setPhotoDescription] = useState('');
  const [photoCategory, setPhotoCategory] = useState<PhotoEvidenceCategory>('during_implementation');
  const [photoMeta, setPhotoMeta] = useState<{ name: string; type: string; size: number } | null>(null);
  const [submittingPhoto, setSubmittingPhoto] = useState(false);

  const watchIdRef = useRef<number | null>(null);
  const lastPingAtRef = useRef<number>(0);
  const lastPingCoordsRef = useRef<{ lat: number; lng: number } | null>(null);

  const selectedProject = useMemo(
    () => projects.find(p => p.id === selectedProjectId) || null,
    [projects, selectedProjectId]
  );

  const activeAssignment = useMemo(
    () => assignments.find(a => a.id === activeAssignmentId) || assignments.find(a => a.project_id === selectedProjectId && ['active', 'assigned', 'paused'].includes(a.status)) || null,
    [assignments, activeAssignmentId, selectedProjectId]
  );

  const refreshQueue = useCallback(async () => {
    const q = await getOfflineQueue();
    setOfflineQueue(q);
  }, []);

  const loadWorkspaceData = useCallback(async () => {
    try {
      setLoading(true);
      const [projRes, assignRes, sessRes, bndRes] = await Promise.allSettled([
        api.getProjects({}),
        api.getFieldAssignments({}),
        api.getActiveLocationSession(),
        api.getGisBoundaries('all'),
      ]);

      let loadedAssignments: FieldAssignmentRecord[] = [];
      if (assignRes.status === 'fulfilled' && Array.isArray(assignRes.value)) {
        loadedAssignments = assignRes.value;
        setAssignments(loadedAssignments);
      }

      let loadedProjects: Project[] = [];
      if (projRes.status === 'fulfilled' && Array.isArray(projRes.value)) {
        loadedProjects = [...projRes.value];
      }

      // Ensure projects referenced by active field assignments are always selectable
      loadedAssignments.forEach(a => {
        if (a.project_id && !loadedProjects.some(p => p.id === a.project_id)) {
          loadedProjects.push({
            id: a.project_id,
            project_code: a.project_code || a.assignment_code,
            title: a.project_title || a.assignment_title,
            docket_id: a.docket_id,
            docket_name: a.docket_name,
            sub_county: a.sub_county || 'Keiyo North',
            ward: a.ward || 'Kamariny',
            latitude: a.project_lat ?? null,
            longitude: a.project_lng ?? null,
            status: (a.project_status as any) || 'ongoing',
            progress_percentage: a.progress_percentage ?? 0,
            verified_progress_percentage: a.verified_progress_percentage ?? 0,
            geofence_radius_meters: a.geofence_radius_meters,
            required_gps_accuracy_meters: a.required_accuracy_meters,
          } as Project);
        }
      });

      setProjects(loadedProjects);

      const preferred =
        loadedAssignments.find(a => a.status === 'active') ||
        loadedAssignments.find(a => a.status === 'assigned') ||
        loadedAssignments[0];

      if (preferred && !selectedProjectId) {
        setSelectedProjectId(preferred.project_id);
        setActiveAssignmentId(preferred.id);
      } else if (!selectedProjectId && loadedProjects.length > 0) {
        setSelectedProjectId(loadedProjects[0].id);
      }

      if (sessRes.status === 'fulfilled' && sessRes.value?.session) {
        const s = sessRes.value.session;
        setSession(s);
        if (s.status === 'permission_denied') {
          setGpsPermissionDenied(true);
          setGpsError(s.last_permission_error || 'Geolocation permission was denied on this device.');
        }
      }

      if (bndRes.status === 'fulfilled') {
        setBoundaries(bndRes.value.features || []);
      }
    } finally {
      setLoading(false);
    }
  }, [selectedProjectId]);

  const loadSelectedSitePanel = useCallback(async (projectId: string) => {
    if (!projectId) return;
    try {
      const [panel, checkins] = await Promise.all([
        api.getProjectSiteVerificationPanel(projectId),
        api.getSiteCheckIns({ projectId, limit: 15 }).catch(() => null),
      ]);
      setSitePanel(panel);
      if (panel?.project) {
        setProgressPct(Number(panel.project.progress_percentage) || 0);
      }
      if (Array.isArray(checkins)) {
        setSiteCheckIns(checkins);
      } else if (Array.isArray(panel?.recentCheckins)) {
        setSiteCheckIns(panel.recentCheckins);
      }
    } catch {
      // Offline or unavailable; leave cached state
    }
  }, []);

  useEffect(() => {
    loadWorkspaceData();
    refreshQueue();
  }, []);

  useEffect(() => {
    if (selectedProjectId) {
      loadSelectedSitePanel(selectedProjectId);
    }
  }, [selectedProjectId, verificationSeq, loadSelectedSitePanel]);

  const handleSyncOfflineQueue = useCallback(async () => {
    if (!isOnline) {
      setStatusMessage({ type: 'warning', text: 'Device is offline. Captures remain safely saved in your local queue.' });
      return;
    }
    try {
      setSyncingQueue(true);
      const res = await syncPendingCaptures(items => api.syncFieldOperations(items));
      await refreshQueue();
      if (res.attempted > 0) {
        setStatusMessage({
          type: res.errorCount > 0 ? 'warning' : 'success',
          text: `Synced ${res.syncedCount} queued capture(s)${res.duplicateSkippedCount ? `, skipped ${res.duplicateSkippedCount} duplicate(s)` : ''}${res.errorCount ? `, ${res.errorCount} failed` : ''}.`,
        });
        if (selectedProjectId) await loadSelectedSitePanel(selectedProjectId);
      }
    } catch (err: any) {
      setStatusMessage({ type: 'error', text: err.message || 'Offline sync failed.' });
    } finally {
      setSyncingQueue(false);
    }
  }, [isOnline, refreshQueue, selectedProjectId, loadSelectedSitePanel]);

  // Auto-sync queued items when connectivity resumes
  useEffect(() => {
    if (isOnline && offlineQueue.length > 0) {
      handleSyncOfflineQueue();
    }
  }, [isOnline]);

  // Stop geolocation watch cleanly on unmount
  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && typeof navigator !== 'undefined' && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  const liveDistanceInfo = useMemo(() => {
    const siteLat = selectedProject?.latitude;
    const siteLng = selectedProject?.longitude;
    const radius = sitePanel?.geofenceConfig?.geofence_radius_meters || selectedProject?.geofence_radius_meters || 150;
    const reqAcc = sitePanel?.geofenceConfig?.required_accuracy_meters || selectedProject?.required_gps_accuracy_meters || 50;

    if (!devicePos || siteLat == null || siteLng == null) {
      return {
        distanceMeters: null as number | null,
        withinRadius: false,
        accuracyOk: devicePos?.accuracyMeters != null ? devicePos.accuracyMeters <= reqAcc : false,
        radius,
        reqAcc,
      };
    }

    const dist = haversineDistanceMeters(devicePos.lat, devicePos.lng, Number(siteLat), Number(siteLng));
    const accuracyOk = devicePos.accuracyMeters === null || devicePos.accuracyMeters <= reqAcc;
    return {
      distanceMeters: dist,
      withinRadius: dist <= radius,
      accuracyOk,
      radius,
      reqAcc,
    };
  }, [devicePos, selectedProject, sitePanel]);

  // Map feature & live telemetry overlay for the selected assignment site
  const siteMapFeatures = useMemo<SpatialFeature[]>(() => {
    if (!selectedProject || selectedProject.latitude == null || selectedProject.longitude == null) {
      return [];
    }
    return [
      {
        type: 'Feature',
        id: selectedProject.id,
        geometry: {
          type: 'Point',
          coordinates: [Number(selectedProject.longitude), Number(selectedProject.latitude)],
        },
        properties: {
          id: selectedProject.id,
          featureCode: selectedProject.project_code,
          name: selectedProject.title,
          category: 'project',
          docketId: selectedProject.docket_id,
          docketName: selectedProject.docket_name,
          subCounty: selectedProject.sub_county,
          ward: selectedProject.ward,
          verificationStatus: 'field_verified',
          linkedProjectId: selectedProject.id,
          projectTitle: selectedProject.title,
          projectCode: selectedProject.project_code,
          projectStatus: selectedProject.status,
          progressPercentage: selectedProject.verified_progress_percentage ?? selectedProject.progress_percentage,
          status: selectedProject.status,
          dataOrigin: 'verified_live_project',
        },
      },
    ];
  }, [selectedProject]);

  const selfMonitorOverlay = useMemo<LiveOfficerMonitorRow[]>(() => {
    if (!user || !selectedProject) return [];
    const dist = liveDistanceInfo.distanceMeters;
    const distLabel =
      dist == null ? 'Not captured' : dist < 1000 ? `${Math.round(dist)} m` : `${(dist / 1000).toFixed(2)} km`;

    return [
      {
        officerId: user.id,
        officerName: user.full_name,
        officerRole: user.role,
        designation: user.designation,
        docketId: user.docket_id || selectedProject.docket_id,
        docketName: selectedProject.docket_name,
        projectId: selectedProject.id,
        projectCode: selectedProject.project_code,
        projectTitle: selectedProject.title,
        projectSubCounty: selectedProject.sub_county,
        projectWard: selectedProject.ward,
        projectSiteLat: selectedProject.latitude ?? null,
        projectSiteLng: selectedProject.longitude ?? null,
        configuredRadiusMeters: liveDistanceInfo.radius,
        requiredAccuracyMeters: liveDistanceInfo.reqAcc,
        assignmentId: activeAssignment?.id || null,
        assignmentCode: activeAssignment?.assignment_code || null,
        assignmentTitle: activeAssignment?.assignment_title || null,
        assignmentStatus: activeAssignment?.status || null,
        sessionId: session?.id || null,
        sessionStatus: session?.status || 'stopped',
        consentGranted: Boolean(session?.consent_granted),
        latestLat: devicePos?.lat ?? null,
        latestLng: devicePos?.lng ?? null,
        accuracyMeters: devicePos?.accuracyMeters ?? null,
        isOfflineCapture: !isOnline,
        deviceCapturedAt: devicePos?.capturedAt || null,
        ageSeconds: devicePos ? 0 : null,
        freshnessState: gpsPermissionDenied
          ? 'LOCATION PERMISSION DENIED'
          : session?.status === 'active' && devicePos
          ? liveDistanceInfo.accuracyOk
            ? 'LIVE'
            : 'LOW ACCURACY'
          : devicePos
          ? 'STALE'
          : 'OFFLINE',
        distanceToSiteMeters: dist,
        distanceLabel: distLabel,
        withinGeofence: liveDistanceInfo.withinRadius,
        geofenceOutcome: !devicePos
          ? 'location_unavailable'
          : !liveDistanceInfo.accuracyOk
          ? 'low_accuracy'
          : liveDistanceInfo.withinRadius
          ? 'within_site_radius'
          : 'outside_site_radius',
        verificationStatus: 'awaiting_verification',
      },
    ];
  }, [user, selectedProject, activeAssignment, session, devicePos, liveDistanceInfo, gpsPermissionDenied, isOnline]);

  const publishLocationPing = useCallback(
    async (sessionId: string, pos: DevicePosition) => {
      try {
        await api.sendFieldLocationPing({
          sessionId,
          latitude: pos.lat,
          longitude: pos.lng,
          accuracyMeters: pos.accuracyMeters,
          altitudeMeters: pos.altitudeMeters,
          heading: pos.heading,
          speedMps: pos.speedMps,
          deviceCapturedAt: pos.capturedAt,
          isOfflineCapture: !isOnline,
          projectId: selectedProjectId || null,
          assignmentId: activeAssignment?.id || null,
        });
      } catch (err: any) {
        console.warn('Ping publish notice:', err.message);
      }
    },
    [isOnline, selectedProjectId, activeAssignment?.id]
  );

  const attachWatchPosition = useCallback(
    (sessionId: string) => {
      if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
        setGpsError('Device browser does not support GPS geolocation.');
        return;
      }

      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }

      const startWatch = (highAccuracy: boolean) => {
        if (watchIdRef.current !== null) {
          navigator.geolocation.clearWatch(watchIdRef.current);
        }
        watchIdRef.current = navigator.geolocation.watchPosition(
          position => {
            setGpsPermissionDenied(false);
            setGpsError(null);
            const nextPos: DevicePosition = {
              lat: position.coords.latitude,
              lng: position.coords.longitude,
              accuracyMeters: position.coords.accuracy ?? null,
              altitudeMeters: position.coords.altitude ?? null,
              heading: position.coords.heading ?? null,
              speedMps: position.coords.speed ?? null,
              capturedAt: new Date(position.timestamp || Date.now()).toISOString(),
            };
            setDevicePos(nextPos);

            const nowMs = Date.now();
            const movedMeters = lastPingCoordsRef.current
              ? haversineDistanceMeters(lastPingCoordsRef.current.lat, lastPingCoordsRef.current.lng, nextPos.lat, nextPos.lng)
              : 999;

            if (nowMs - lastPingAtRef.current >= 12000 || movedMeters >= 15) {
              lastPingAtRef.current = nowMs;
              lastPingCoordsRef.current = { lat: nextPos.lat, lng: nextPos.lng };
              publishLocationPing(sessionId, nextPos);
            }
          },
          async err => {
            if (err.code === 1) {
              setGpsPermissionDenied(true);
              const msg = 'Location permission denied on device. Please enable GPS permissions in browser/device settings.';
              setGpsError(msg);
              try {
                await api.reportLocationPermissionDenied({
                  sessionId,
                  projectId: selectedProjectId || null,
                  assignmentId: activeAssignment?.id || null,
                  errorMessage: msg,
                });
              } catch {
                // ignore
              }
            } else if (highAccuracy) {
              // Automatically fall back to network/Wi-Fi watch for computers and indoor devices
              startWatch(false);
            } else {
              setGpsError(`GPS signal warning: ${err.message}`);
            }
          },
          highAccuracy
            ? { enableHighAccuracy: true, maximumAge: 10000, timeout: 12000 }
            : { enableHighAccuracy: false, maximumAge: 60000, timeout: 15000 }
        );
      };

      startWatch(true);
    },
    [publishLocationPing, selectedProjectId, activeAssignment?.id]
  );

  // Resume watch if active session already exists on load
  useEffect(() => {
    if (session?.status === 'active' && session.consent_granted && watchIdRef.current === null) {
      attachWatchPosition(session.id);
    }
  }, [session?.id, session?.status, session?.consent_granted, attachWatchPosition]);

  const handleCaptureSingleGps = async (): Promise<DevicePosition | null> => {
    setCapturingGps(true);
    const res = await detectDevicePosition({
      highAccuracyTimeoutMs: 7000,
      fallbackTimeoutMs: 9000,
      highAccuracyMaxAgeMs: 0,
    });
    setCapturingGps(false);

    if (res.status === 'ok') {
      setGpsPermissionDenied(false);
      setGpsError(null);
      const captured: DevicePosition = {
        lat: res.lat,
        lng: res.lng,
        accuracyMeters: res.accuracyMeters,
        altitudeMeters: res.altitudeMeters,
        heading: res.heading,
        speedMps: res.speedMps,
        capturedAt: new Date(res.timestamp).toISOString(),
      };
      setDevicePos(captured);
      return captured;
    }

    if (res.status === 'denied') {
      setGpsPermissionDenied(true);
      setGpsError('LOCATION PERMISSION DENIED: Enable location access in your browser/device settings to capture live coordinates.');
      try {
        await api.reportLocationPermissionDenied({
          sessionId: session?.id || null,
          projectId: selectedProjectId || null,
          assignmentId: activeAssignment?.id || null,
          errorMessage: res.message,
        });
      } catch {
        // ignore
      }
    } else {
      setGpsError(`Unable to acquire GPS fix: ${res.message}`);
    }
    return null;
  };

  const handleConfirmStartSharing = async () => {
    if (!consentChecked) return;
    try {
      setShowConsentModal(false);
      const res = await api.startLocationSharingSession({
        projectId: selectedProjectId || null,
        assignmentId: activeAssignment?.id || null,
        consentGranted: true,
        consentStatement: 'Officer explicitly consented to work-assignment location sharing for county site verification.',
        deviceInfo: {
          userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : 'unknown',
          platform: typeof navigator !== 'undefined' ? navigator.platform : 'unknown',
        },
      });
      setSession(res.session);
      attachWatchPosition(res.session.id);
      const pos = await handleCaptureSingleGps();
      if (pos) {
        await publishLocationPing(res.session.id, pos);
      }
      setStatusMessage({ type: 'success', text: 'Live work-assignment location sharing activated.' });
    } catch (err: any) {
      setStatusMessage({ type: 'error', text: err.message || 'Could not start location sharing.' });
    }
  };

  const handleStopSharing = async () => {
    if (watchIdRef.current !== null && typeof navigator !== 'undefined' && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    if (!session) return;
    try {
      await api.stopLocationSharingSession(session.id, 'Officer toggled location sharing off');
      setSession({ ...session, status: 'stopped', stopped_at: new Date().toISOString() });
      setStatusMessage({ type: 'warning', text: 'Live location sharing stopped. Status is now OFFLINE.' });
    } catch (err: any) {
      setStatusMessage({ type: 'error', text: err.message || 'Failed to stop sharing session.' });
    }
  };

  const handleAssignmentAction = async (assignment: FieldAssignmentRecord, nextStatus: 'active' | 'completed') => {
    try {
      const res = await api.updateFieldAssignmentStatus(assignment.id, nextStatus);
      setAssignments(prev => prev.map(a => (a.id === assignment.id ? { ...a, ...res.assignment } : a)));
      if (nextStatus === 'completed' && session?.status === 'active') {
        await handleStopSharing();
      }
      setStatusMessage({
        type: 'success',
        text: `Field assignment ${assignment.assignment_code} marked ${nextStatus}.`,
      });
    } catch (err: any) {
      setStatusMessage({ type: 'error', text: err.message || 'Failed to update assignment.' });
    }
  };

  const checkedOutCheckInIds = useMemo(
    () =>
      new Set(
        siteCheckIns
          .filter(c => c.checkin_type === 'check_out' && c.linked_checkin_id)
          .map(c => c.linked_checkin_id!)
      ),
    [siteCheckIns]
  );

  const activeOpenCheckIn = useMemo(
    () =>
      siteCheckIns.find(
        c =>
          c.checkin_type === 'check_in' &&
          c.officer_user_id === user?.id &&
          !checkedOutCheckInIds.has(c.id)
      ) || null,
    [siteCheckIns, user?.id, checkedOutCheckInIds]
  );

  const latestProjectCheckIn = useMemo(
    () => siteCheckIns[0] || null,
    [siteCheckIns]
  );

  const handleSiteCheckIn = async () => {
    if (!selectedProjectId) return;
    setCheckingIn(true);
    const clientCaptureId = `checkin-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    let permissionGranted = !gpsPermissionDenied;
    let capturedPos: DevicePosition | null = null;

    if (permissionGranted) {
      setCapturingGps(true);
      const res = await detectDevicePosition({
        highAccuracyTimeoutMs: 7000,
        fallbackTimeoutMs: 9000,
        highAccuracyMaxAgeMs: 0,
      });
      setCapturingGps(false);

      if (res.status === 'ok') {
        setGpsPermissionDenied(false);
        setGpsError(null);
        capturedPos = {
          lat: res.lat,
          lng: res.lng,
          accuracyMeters: res.accuracyMeters,
          altitudeMeters: res.altitudeMeters,
          heading: res.heading,
          speedMps: res.speedMps,
          capturedAt: new Date(res.timestamp).toISOString(),
        };
        setDevicePos(capturedPos);
      } else if (res.status === 'denied') {
        permissionGranted = false;
        setGpsPermissionDenied(true);
        setGpsError('LOCATION PERMISSION DENIED: Enable location access in your device settings to verify site arrival.');
      } else {
        setGpsError(`GPS sensor unavailable (${res.message}). Check-in will be logged as Verification Pending.`);
      }
    }

    const payload = {
      projectId: selectedProjectId,
      latitude: capturedPos?.lat ?? null,
      longitude: capturedPos?.lng ?? null,
      accuracyMeters: capturedPos?.accuracyMeters ?? null,
      permissionGranted,
      capturedAt: capturedPos?.capturedAt || new Date().toISOString(),
      notes: checkInNotes.trim() || undefined,
      clientCaptureId,
    };

    try {
      if (!isOnline) throw new Error('OFFLINE_MODE');
      const res = await api.recordSiteCheckIn(payload);
      setCheckInNotes('');
      const recordedCheckIn = res.checkIn || res.checkin;
      const st = recordedCheckIn?.verification_status || 'Verification Pending';
      setStatusMessage({
        type: st === 'Verified On-Site' ? 'success' : st === 'Verification Pending' ? 'warning' : 'error',
        text: `${res.message} Physical progress still requires inspection evidence and Engineer sign-off.`,
      });
      await loadSelectedSitePanel(selectedProjectId);
    } catch (err: any) {
      if (!isOnline || err.message === 'OFFLINE_MODE' || err.message?.includes('Failed to fetch')) {
        await enqueueOfflineCapture({
          clientCaptureId,
          captureType: 'site_checkin',
          capturedAt: payload.capturedAt,
          label: `Site Check-In (${permissionGranted ? (capturedPos ? 'GPS Locked' : 'Pending') : 'Permission Denied'})`,
          projectTitle: selectedProject?.title,
          payload,
        });
        await refreshQueue();
        setCheckInNotes('');
        setStatusMessage({
          type: 'warning',
          text: 'Site check-in saved to Offline Queue with captured timestamp & device GPS.',
        });
      } else {
        setStatusMessage({ type: 'error', text: err.message || 'Site check-in failed.' });
      }
    } finally {
      setCheckingIn(false);
    }
  };

  const handleSiteCheckOut = async () => {
    if (!activeOpenCheckIn || !selectedProjectId) return;
    setCheckingOut(true);
    try {
      const pos = devicePos || (await handleCaptureSingleGps());
      const res = await api.recordSiteCheckOut({
        checkInId: activeOpenCheckIn.id,
        projectId: selectedProjectId,
        latitude: pos?.lat ?? null,
        longitude: pos?.lng ?? null,
        notes: checkOutNotes.trim() || undefined,
      });
      setCheckOutNotes('');
      setStatusMessage({
        type: 'success',
        text: res.message || 'Site check-out recorded.',
      });
      await loadSelectedSitePanel(selectedProjectId);
    } catch (err: any) {
      setStatusMessage({ type: 'error', text: err.message || 'Site check-out failed.' });
    } finally {
      setCheckingOut(false);
    }
  };

  const handleCaptureProjectLocation = async (updatePin = false) => {
    if (!selectedProjectId) return;
    const pos = await handleCaptureSingleGps();
    if (!pos) return;
    try {
      const res = await api.captureProjectFieldLocation(selectedProjectId, {
        latitude: pos.lat,
        longitude: pos.lng,
        accuracyMeters: pos.accuracyMeters,
        locationSourceType: 'device_gps',
        updateProjectCoordinates: updatePin,
        capturedAt: pos.capturedAt,
      });
      setStatusMessage({ type: 'success', text: res.message });
      await loadSelectedSitePanel(selectedProjectId);
      await loadWorkspaceData();
    } catch (err: any) {
      setStatusMessage({ type: 'error', text: err.message || 'Failed to record project GPS checkpoint.' });
    }
  };

  const handleAddBoundaryVertex = async () => {
    const pos = await handleCaptureSingleGps();
    if (!pos) return;
    setBoundaryVertices(prev => [...prev, { lat: pos.lat, lng: pos.lng, capturedAt: pos.capturedAt }]);
  };

  const handleSaveSiteBoundary = async (geomType: 'Polygon' | 'LineString') => {
    if (!selectedProjectId) return;
    const minPts = geomType === 'Polygon' ? 3 : 2;
    if (boundaryVertices.length < minPts) {
      setStatusMessage({
        type: 'warning',
        text: `${geomType} site boundary requires at least ${minPts} GPS-captured vertices.`,
      });
      return;
    }
    setSavingBoundary(true);
    try {
      const coords = boundaryVertices.map(v => [v.lng, v.lat]);
      if (geomType === 'Polygon') {
        const first = coords[0];
        const last = coords[coords.length - 1];
        if (first[0] !== last[0] || first[1] !== last[1]) {
          coords.push([first[0], first[1]]);
        }
      }
      const siteBoundaryGeojson =
        geomType === 'Polygon'
          ? { type: 'Polygon', coordinates: [coords] }
          : { type: 'LineString', coordinates: coords };

      const anchor = boundaryVertices[0];
      const res = await api.captureProjectFieldLocation(selectedProjectId, {
        latitude: anchor.lat,
        longitude: anchor.lng,
        accuracyMeters: devicePos?.accuracyMeters ?? 15,
        locationSourceType: 'device_gps',
        updateProjectCoordinates: false,
        siteBoundaryGeojson,
        capturedAt: anchor.capturedAt,
        notes: `${geomType} site boundary (${boundaryVertices.length} GPS vertices)`,
      });
      setBoundaryVertices([]);
      setShowBoundaryCapture(false);
      setStatusMessage({ type: 'success', text: res.message });
      await loadSelectedSitePanel(selectedProjectId);
    } catch (err: any) {
      setStatusMessage({ type: 'error', text: err.message || 'Failed to save site boundary.' });
    } finally {
      setSavingBoundary(false);
    }
  };

  const handleSubmitProgress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProjectId || !workCompleted.trim()) return;
    setSubmittingProgress(true);
    const pos = devicePos || (await handleCaptureSingleGps());
    const payload = {
      projectId: selectedProjectId,
      assignmentId: activeAssignment?.id || null,
      progressPercentage: Number(progressPct) || 0,
      workCompleted: workCompleted.trim(),
      challenges: challenges.trim() || undefined,
      recommendations: recommendations.trim() || undefined,
      latitude: pos?.lat ?? null,
      longitude: pos?.lng ?? null,
      accuracyMeters: pos?.accuracyMeters ?? null,
      capturedAt: pos?.capturedAt || new Date().toISOString(),
      verifiedLocation: pos ? `${pos.lat.toFixed(5)}, ${pos.lng.toFixed(5)}` : selectedProject?.ward,
    };

    try {
      if (!isOnline) throw new Error('OFFLINE_MODE');
      const res = await api.submitProjectProgressReport(selectedProjectId, payload);
      setWorkCompleted('');
      setChallenges('');
      setRecommendations('');
      setStatusMessage({
        type: 'success',
        text: `${res.message} Status: awaiting engineer/supervisor verification.`,
      });
      await loadSelectedSitePanel(selectedProjectId);
    } catch (err: any) {
      if (!isOnline || err.message === 'OFFLINE_MODE' || err.message?.includes('Failed to fetch')) {
        await enqueueOfflineCapture({
          clientCaptureId: `prog-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          captureType: 'project_progress',
          capturedAt: payload.capturedAt,
          label: `Progress ${payload.progressPercentage}%`,
          projectTitle: selectedProject?.title,
          payload,
        });
        await refreshQueue();
        setWorkCompleted('');
        setChallenges('');
        setRecommendations('');
        setStatusMessage({
          type: 'warning',
          text: 'Saved to Offline Draft Queue with original GPS & timestamp. Will sync automatically when online.',
        });
      } else {
        setStatusMessage({ type: 'error', text: err.message || 'Progress submission failed.' });
      }
    } finally {
      setSubmittingProgress(false);
    }
  };

  const handleSubmitInspection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProjectId || !inspRecommendation.trim()) return;
    setSubmittingInspection(true);
    const clientCaptureId = `insp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const pos = devicePos || (await handleCaptureSingleGps());
    const today = new Date().toISOString().slice(0, 10);
    const payload = {
      projectId: selectedProjectId,
      assignmentId: activeAssignment?.id || null,
      milestoneId: inspMilestoneId || undefined,
      inspectionDate: today,
      implementationStage: inspImplementationStage,
      workCompleted: inspWorkCompleted.trim() || undefined,
      workRemaining: inspWorkRemaining.trim() || undefined,
      progressObservations: inspProgressObservations.trim() || undefined,
      qualityAssessment: inspQualityAssessment.trim() || undefined,
      safetyComplianceObservations: inspSafetyObservations.trim() || undefined,
      identifiedChallenges: snagsIdentified.trim() || undefined,
      workmanshipRating: inspRating,
      status: inspStatus,
      snagsIdentified: snagsIdentified.trim() || undefined,
      correctiveActionsText: inspCorrectiveActions.trim() || undefined,
      recommendedInterventions: inspRecommendation.trim(),
      expectedResolutionDate: inspExpectedResolutionDate || undefined,
      recommendation: inspRecommendation.trim(),
      latitude: pos?.lat ?? null,
      longitude: pos?.lng ?? null,
      accuracyMeters: pos?.accuracyMeters ?? null,
      capturedAt: pos?.capturedAt || new Date().toISOString(),
      photoDataUrl: inspPhotoDataUrl || undefined,
      photoCaption: inspPhotoCaption.trim() || `Site Inspection (${today})`,
      photoCategory: inspPhotoCategory,
      originalFileName: inspPhotoMeta?.name,
      originalMimeType: inspPhotoMeta?.type,
      originalFileSizeBytes: inspPhotoMeta?.size,
      clientCaptureId,
    };

    const resetInspectionFields = () => {
      setInspMilestoneId('');
      setInspWorkCompleted('');
      setInspWorkRemaining('');
      setInspProgressObservations('');
      setInspQualityAssessment('');
      setInspSafetyObservations('');
      setSnagsIdentified('');
      setInspCorrectiveActions('');
      setInspExpectedResolutionDate('');
      setInspRecommendation('');
      setInspPhotoDataUrl('');
      setInspPhotoCaption('');
      setInspPhotoMeta(null);
    };

    try {
      if (!isOnline) throw new Error('OFFLINE_MODE');
      const res = await api.createInspection(payload);
      resetInspectionFields();
      setStatusMessage({
        type: 'success',
        text: `Inspection report submitted (${res.geofence?.geofenceOutcome?.replace(/_/g, ' ') || 'recorded'}). Awaiting engineer verification.`,
      });
      await loadSelectedSitePanel(selectedProjectId);
    } catch (err: any) {
      if (!isOnline || err.message === 'OFFLINE_MODE' || err.message?.includes('Failed to fetch')) {
        await enqueueOfflineCapture({
          clientCaptureId,
          captureType: 'inspection',
          capturedAt: payload.capturedAt,
          label: `Inspection (${inspStatus})`,
          projectTitle: selectedProject?.title,
          payload,
        });
        await refreshQueue();
        resetInspectionFields();
        setStatusMessage({
          type: 'warning',
          text: 'Inspection saved to Offline Queue with captured GPS timestamp.',
        });
      } else {
        setStatusMessage({ type: 'error', text: err.message || 'Inspection submission failed.' });
      }
    } finally {
      setSubmittingInspection(false);
    }
  };

  const handleSubmitPhoto = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProjectId || !photoDataUrl) return;
    setSubmittingPhoto(true);
    const pos = devicePos || (await handleCaptureSingleGps());
    const payload = {
      projectId: selectedProjectId,
      photoUrl: photoDataUrl,
      caption: photoCaption.trim() || 'Field Site Verification Photograph',
      description: photoDescription.trim() || undefined,
      photoCategory,
      latitude: pos?.lat ?? null,
      longitude: pos?.lng ?? null,
      accuracyMeters: pos?.accuracyMeters ?? null,
      capturedAt: pos?.capturedAt || new Date().toISOString(),
      originalFileName: photoMeta?.name,
      originalMimeType: photoMeta?.type,
      originalFileSizeBytes: photoMeta?.size,
    };

    try {
      if (!isOnline) throw new Error('OFFLINE_MODE');
      await api.uploadProjectPhoto(selectedProjectId, payload);
      setPhotoDataUrl('');
      setPhotoCaption('');
      setPhotoDescription('');
      setPhotoMeta(null);
      setStatusMessage({ type: 'success', text: 'Uploaded photo — awaiting Engineer verification.' });
      await loadSelectedSitePanel(selectedProjectId);
    } catch (err: any) {
      if (!isOnline || err.message === 'OFFLINE_MODE' || err.message?.includes('Failed to fetch')) {
        await enqueueOfflineCapture({
          clientCaptureId: `photo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          captureType: 'project_photo',
          capturedAt: payload.capturedAt,
          label: payload.caption,
          projectTitle: selectedProject?.title,
          payload,
        });
        await refreshQueue();
        setPhotoDataUrl('');
        setPhotoCaption('');
        setPhotoDescription('');
        setPhotoMeta(null);
        setStatusMessage({
          type: 'warning',
          text: 'Photo queued offline with GPS coordinates & original timestamp.',
        });
      } else {
        setStatusMessage({ type: 'error', text: err.message || 'Photo upload failed.' });
      }
    } finally {
      setSubmittingPhoto(false);
    }
  };

  const handlePhotoFileChange = async (
    file: File | undefined,
    setter: (dataUrl: string) => void,
    metaSetter?: (meta: { name: string; type: string; size: number } | null) => void
  ) => {
    if (!file) return;
    try {
      metaSetter?.({ name: file.name, type: file.type || 'image/jpeg', size: file.size });
      const compressed = await compressFieldPhoto(file);
      setter(compressed);
      if (!devicePos) {
        await handleCaptureSingleGps();
      }
    } catch (err: any) {
      setStatusMessage({ type: 'error', text: err.message || 'Unable to process selected photograph.' });
    }
  };

  const isSharingActive = session?.status === 'active';

  const verificationBadge = (status?: string) => {
    switch (status) {
      case 'verified':
        return <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[11px] font-bold"><CheckCircle2 className="w-3 h-3" /> Verified</span>;
      case 'rejected':
        return <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-100 text-rose-800 text-[11px] font-bold"><XCircle className="w-3 h-3" /> Rejected</span>;
      case 'evidence_requested':
        return <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[11px] font-bold"><HelpCircle className="w-3 h-3" /> Evidence Requested</span>;
      default:
        return <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px] font-bold"><Clock className="w-3 h-3" /> Awaiting Verification</span>;
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-4 pb-12">
      {/* Top Mobile-First Command Header */}
      <div className="bg-[#14532D] text-white rounded-xl p-4 sm:p-5 border border-emerald-700/60 shadow-sm space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-[11px] uppercase tracking-wider font-bold text-[#D4A72C]">
              <Smartphone className="w-4 h-4" />
              <span>EMC 360 Field Operations &amp; Mobile GPS</span>
            </div>
            <h1 className="text-lg sm:text-xl font-bold mt-0.5">
              {user?.full_name} · {user?.role?.replace(/_/g, ' ').toUpperCase()}
            </h1>
            <p className="text-xs text-emerald-100/80 mt-0.5">
              Consent-based work-assignment GPS connectivity, site verification &amp; offline field capture.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold border ${
                isOnline
                  ? 'bg-emerald-900/60 border-emerald-400/40 text-emerald-200'
                  : 'bg-amber-900/70 border-amber-400/50 text-amber-200'
              }`}
            >
              {isOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
              <span>{isOnline ? 'Online' : 'Offline Queue Mode'}</span>
            </span>

            <PWAInstallButton compact />
          </div>
        </div>

        {/* Live Consent Location Sharing Toggle Bar */}
        <div className="bg-[#0A2E19] border border-emerald-600/40 rounded-lg p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Radio className={`w-4 h-4 ${isSharingActive ? 'text-emerald-400 animate-pulse' : 'text-slate-400'}`} />
              <span className="text-xs font-bold uppercase tracking-wider">
                Work Location Sharing:{' '}
                <span className={isSharingActive ? 'text-emerald-300' : gpsPermissionDenied ? 'text-rose-300' : 'text-amber-300'}>
                  {gpsPermissionDenied ? 'LOCATION PERMISSION DENIED' : isSharingActive ? 'LIVE' : 'OFFLINE / STOPPED'}
                </span>
              </span>
            </div>
            <p className="text-[11px] text-emerald-100/75">
              {isSharingActive
                ? 'Active only for your selected work assignment. You can stop sharing anytime.'
                : 'GPS is never shared without your explicit permission.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleCaptureSingleGps()}
              disabled={capturingGps}
              className="min-h-[44px] px-3.5 py-2 bg-[#166534] hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 border border-emerald-400/30 cursor-pointer"
            >
              <Navigation className={`w-4 h-4 text-[#D4A72C] ${capturingGps ? 'animate-spin' : ''}`} />
              <span>{capturingGps ? 'Getting Fix...' : 'Capture GPS Fix'}</span>
            </button>

            {!isSharingActive ? (
              <button
                type="button"
                onClick={() => {
                  setConsentChecked(false);
                  setShowConsentModal(true);
                }}
                className="min-h-[44px] px-4 py-2 bg-[#D4A72C] hover:bg-[#E0B742] text-[#05110A] rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Play className="w-4 h-4" />
                <span>Share Work Location</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleStopSharing}
                className="min-h-[44px] px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Square className="w-4 h-4" />
                <span>Stop Sharing</span>
              </button>
            )}
          </div>
        </div>

        {/* Device GPS Readout & Geofence Proximity Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
          <div className="bg-[#0B351D] border border-emerald-700/50 rounded-lg px-3 py-2">
            <div className="text-[10px] uppercase text-emerald-200/70">Device GPS Coordinates</div>
            <div className="font-semibold tabular-nums mt-0.5">
              {devicePos ? `${devicePos.lat.toFixed(5)}°N, ${devicePos.lng.toFixed(5)}°E` : 'No GPS fix captured yet'}
            </div>
          </div>

          <div className="bg-[#0B351D] border border-emerald-700/50 rounded-lg px-3 py-2">
            <div className="text-[10px] uppercase text-emerald-200/70">GPS Accuracy Tolerance</div>
            <div className="font-semibold tabular-nums mt-0.5">
              {devicePos?.accuracyMeters != null
                ? `±${Math.round(devicePos.accuracyMeters)} m (${liveDistanceInfo.accuracyOk ? 'Within ≤' + liveDistanceInfo.reqAcc + 'm' : 'Low Accuracy >' + liveDistanceInfo.reqAcc + 'm'})`
                : `Policy limit: ≤${liveDistanceInfo.reqAcc} m`}
            </div>
          </div>

          <div className="bg-[#0B351D] border border-emerald-700/50 rounded-lg px-3 py-2">
            <div className="text-[10px] uppercase text-emerald-200/70">Project Site Proximity</div>
            <div className="font-semibold tabular-nums mt-0.5">
              {liveDistanceInfo.distanceMeters != null ? (
                <span className={liveDistanceInfo.withinRadius ? 'text-emerald-300' : 'text-amber-300'}>
                  {liveDistanceInfo.distanceMeters < 1000
                    ? `${liveDistanceInfo.distanceMeters} m`
                    : `${(liveDistanceInfo.distanceMeters / 1000).toFixed(2)} km`}{' '}
                  ({liveDistanceInfo.withinRadius ? `Inside ${liveDistanceInfo.radius}m radius` : `Outside ${liveDistanceInfo.radius}m radius`})
                </span>
              ) : (
                'Select project & capture GPS'
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Banners: Permission Denied / Errors / Feedback / Offline Queue */}
      {gpsError && (
        <div className="bg-rose-50 border border-rose-300 text-rose-900 rounded-xl p-3.5 text-xs flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <div className="flex-1">
            <strong className="block font-bold">
              {gpsPermissionDenied ? 'LOCATION PERMISSION DENIED' : 'GPS Signal Notice'}
            </strong>
            <p className="mt-0.5">{gpsError}</p>
          </div>
        </div>
      )}

      {statusMessage && (
        <div
          className={`rounded-xl p-3.5 text-xs flex items-center justify-between gap-2 border ${
            statusMessage.type === 'success'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
              : statusMessage.type === 'warning'
              ? 'bg-amber-50 border-amber-300 text-amber-900'
              : 'bg-rose-50 border-rose-300 text-rose-900'
          }`}
        >
          <span>{statusMessage.text}</span>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="text-xs font-bold underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {offlineQueue.length > 0 && (
        <div className="bg-amber-50 border border-amber-300 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-amber-900">
            <strong className="font-bold block">
              {offlineQueue.length} Offline Capture{offlineQueue.length > 1 ? 's' : ''} Pending Sync
            </strong>
            <span>Original capture timestamps and GPS coordinates are preserved. Synced drafts are labeled as offline submissions.</span>
          </div>
          <button
            type="button"
            onClick={handleSyncOfflineQueue}
            disabled={!isOnline || syncingQueue}
            className="min-h-[44px] px-4 py-2 bg-[#14532D] hover:bg-[#166534] disabled:opacity-50 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${syncingQueue ? 'animate-spin' : ''}`} />
            <span>{syncingQueue ? 'Syncing...' : 'Sync Now'}</span>
          </button>
        </div>
      )}

      {/* Assigned Project Selector */}
      <div className="bg-white rounded-xl border border-[#DCE3DE] p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex-1">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#52665A] mb-1">
              My Assigned Project Workspace
            </label>
            <select
              value={selectedProjectId}
              onChange={e => setSelectedProjectId(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 border border-[#DCE3DE] rounded-lg text-sm font-semibold text-[#14532D] bg-[#F8FAF9]"
            >
              {projects.length === 0 && <option value="">No assigned projects found</option>}
              {projects.map(p => (
                <option key={p.id} value={p.id}>
                  {p.project_code} — {p.title} ({p.ward} Ward)
                </option>
              ))}
            </select>
          </div>

          {selectedProject && (
            <div className="flex flex-wrap items-center gap-2 pt-2 sm:pt-5">
              <button
                type="button"
                onClick={() => handleCaptureProjectLocation(selectedProject.latitude == null)}
                className="min-h-[44px] px-3.5 py-2 bg-emerald-50 hover:bg-emerald-100 text-[#14532D] border border-emerald-300 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <MapPin className="w-4 h-4" />
                <span>
                  {selectedProject.latitude == null ? 'Pin Site GPS' : 'Verify Site GPS'}
                </span>
              </button>
            </div>
          )}
        </div>

        {/* Active Field Assignments for Selected Project */}
        {assignments.filter(a => !selectedProjectId || a.project_id === selectedProjectId).length > 0 && (
          <div className="pt-2 border-t border-slate-100 space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#52665A]">
              Field Assignments
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {assignments
                .filter(a => !selectedProjectId || a.project_id === selectedProjectId)
                .map(a => (
                  <div
                    key={a.id}
                    className={`p-3 rounded-lg border text-xs flex items-center justify-between gap-2 ${
                      a.status === 'active'
                        ? 'bg-emerald-50 border-emerald-300'
                        : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-[#14532D] truncate">{a.assignment_title}</div>
                      <div className="text-[11px] text-slate-600 tabular-nums">
                        {a.assignment_code} · Radius {a.geofence_radius_meters}m · <span className="uppercase font-semibold">{a.status}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {a.status === 'assigned' || a.status === 'paused' ? (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveAssignmentId(a.id);
                            handleAssignmentAction(a, 'active');
                          }}
                          className="min-h-[44px] px-3 py-1.5 bg-[#14532D] text-white rounded-lg text-xs font-bold cursor-pointer"
                        >
                          Start
                        </button>
                      ) : a.status === 'active' ? (
                        <button
                          type="button"
                          onClick={() => handleAssignmentAction(a, 'completed')}
                          className="min-h-[44px] px-3 py-1.5 bg-slate-800 text-white rounded-lg text-xs font-bold cursor-pointer"
                        >
                          End
                        </button>
                      ) : null}
                    </div>
                  </div>
                ))}
            </div>
          </div>
        )}

        {/* Site Check-In & Check-Out Presence Verification Bar */}
        {selectedProject && (
          <div className="pt-3 border-t border-slate-100 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#14532D]">
                  Site Arrival Check-In &amp; Check-Out
                </div>
                <p className="text-[11px] text-slate-500">
                  Verifies on-site presence within {liveDistanceInfo.radius}m · Proximity never auto-completes physical work.
                </p>
              </div>
              {latestProjectCheckIn && (
                <div className="text-xs font-semibold tabular-nums text-right">
                  <span
                    className={
                      latestProjectCheckIn.verification_status === 'Verified On-Site'
                        ? 'text-emerald-700'
                        : latestProjectCheckIn.verification_status === 'Verification Pending'
                        ? 'text-amber-700'
                        : 'text-rose-700'
                    }
                  >
                    {latestProjectCheckIn.verification_status}
                  </span>
                  {latestProjectCheckIn.distance_to_site_meters != null && (
                    <span className="text-slate-500 font-normal">
                      {' '}· {Math.round(latestProjectCheckIn.distance_to_site_meters)}m away
                    </span>
                  )}
                </div>
              )}
            </div>

            {!activeOpenCheckIn ? (
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={checkInNotes}
                  onChange={e => setCheckInNotes(e.target.value)}
                  placeholder="Optional arrival notes (e.g., met site foreman, inspecting slab pour)..."
                  className="flex-1 min-h-[44px] px-3 py-2 border border-[#DCE3DE] rounded-lg text-xs bg-[#F8FAF9]"
                />
                <button
                  type="button"
                  onClick={handleSiteCheckIn}
                  disabled={checkingIn}
                  className="min-h-[44px] px-4 py-2 bg-[#14532D] hover:bg-[#166534] disabled:opacity-50 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                >
                  <LogIn className="w-4 h-4 text-[#D4A72C]" />
                  <span>{checkingIn ? 'Verifying Site GPS...' : 'Check In at Site'}</span>
                </button>
              </div>
            ) : (
              <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-lg space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-[#14532D]">
                    Checked In: {activeOpenCheckIn.verification_status}
                  </span>
                  <span className="text-slate-600 tabular-nums">
                    {new Date(activeOpenCheckIn.device_captured_at || activeOpenCheckIn.server_received_at).toLocaleTimeString()} ·{' '}
                    {activeOpenCheckIn.distance_to_site_meters != null ? `${Math.round(activeOpenCheckIn.distance_to_site_meters)}m from pin` : 'Distance pending'}
                  </span>
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={checkOutNotes}
                    onChange={e => setCheckOutNotes(e.target.value)}
                    placeholder="Site departure notes..."
                    className="flex-1 min-h-[44px] px-3 py-2 border border-emerald-200 rounded-lg text-xs bg-white"
                  />
                  <button
                    type="button"
                    onClick={handleSiteCheckOut}
                    disabled={checkingOut}
                    className="min-h-[44px] px-4 py-2 bg-slate-800 hover:bg-slate-900 disabled:opacity-50 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <LogOut className="w-4 h-4 text-[#D4A72C]" />
                    <span>{checkingOut ? 'Checking Out...' : 'Check Out'}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Mobile Action Tabs (44px+ Touch Targets) */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {[
          { id: 'overview', label: 'Site Overview', icon: ShieldCheck },
          { id: 'progress', label: 'Progress & Challenges', icon: FileText },
          { id: 'inspection', label: 'Inspection Report', icon: CheckCircle2 },
          { id: 'photo', label: 'Capture Photo', icon: Camera },
          { id: 'history', label: 'My Submissions & Feedback', icon: Clock },
        ].map(tab => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as any)}
              className={`min-h-[44px] px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                active
                  ? 'bg-[#14532D] text-white border-[#14532D]'
                  : 'bg-white text-[#24332B] border-[#DCE3DE] hover:bg-emerald-50'
              }`}
            >
              <Icon className={`w-4 h-4 ${active ? 'text-[#D4A72C]' : 'text-[#14532D]'}`} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="bg-white rounded-xl border border-[#DCE3DE] p-4 sm:p-5 space-y-4">
          {loading ? (
            <p className="text-xs text-slate-500 py-8 text-center">Loading assigned project workspace...</p>
          ) : !selectedProject ? (
            <p className="text-xs text-slate-500 py-8 text-center">
              No projects are currently assigned to your account. Contact your supervising Engineer or CECM.
            </p>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <span className="text-[11px] font-mono font-bold text-[#14532D] bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                    {selectedProject.project_code}
                  </span>
                  <h2 className="text-base font-bold text-slate-900 mt-1">{selectedProject.title}</h2>
                  <p className="text-xs text-slate-600 mt-0.5">
                    {selectedProject.sub_county} · {selectedProject.ward} Ward · Status:{' '}
                    <strong className="uppercase text-[#14532D]">{selectedProject.status.replace(/_/g, ' ')}</strong>
                  </p>
                </div>

                <div className="text-right text-xs tabular-nums">
                  <div className="text-slate-500">Verified Progress</div>
                  <div className="text-lg font-bold text-[#14532D]">
                    {selectedProject.verified_progress_percentage ?? 0}%
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Field Reported: {selectedProject.progress_percentage}%
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3 bg-[#F8FAF9] rounded-lg border border-[#DCE3DE] space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#14532D]">Registered Site Coordinates</span>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setShowBoundaryCapture(prev => !prev)}
                        className="text-[11px] font-bold text-[#14532D] hover:underline cursor-pointer flex items-center gap-1"
                      >
                        <Layers className="w-3 h-3" />
                        <span>{showBoundaryCapture ? 'Hide Boundary' : 'Capture Boundary'}</span>
                      </button>
                      {selectedProject.latitude != null && selectedProject.longitude != null && (
                        <button
                          type="button"
                          onClick={() =>
                            setMapFlyTarget({
                              lat: Number(selectedProject.latitude),
                              lng: Number(selectedProject.longitude),
                              zoom: 15,
                            })
                          }
                          className="text-[11px] font-bold text-[#14532D] hover:underline cursor-pointer"
                        >
                          Center on Map
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="tabular-nums text-slate-700">
                    {selectedProject.latitude != null && selectedProject.longitude != null
                      ? `${Number(selectedProject.latitude).toFixed(5)}°N, ${Number(selectedProject.longitude).toFixed(5)}°E`
                      : 'Not yet pinned — use "Pin Site GPS" while physically on site.'}
                  </div>
                  <div className="text-[11px] text-slate-600 tabular-nums">
                    Source:{' '}
                    <strong className={selectedProject.location_source_type === 'device_gps' ? 'text-emerald-800' : selectedProject.latitude == null || selectedProject.location_source_type === 'registry_import' ? 'text-slate-600' : 'text-amber-800'}>
                      {selectedProject.location_source_type === 'device_gps'
                        ? 'Device GPS Capture'
                        : selectedProject.latitude == null || selectedProject.location_source_type === 'registry_import'
                          ? 'Registry / Unpinned'
                          : 'Manual Coordinate Entry'}
                    </strong>
                    {selectedProject.location_accuracy_meters != null && ` · ±${Math.round(selectedProject.location_accuracy_meters)}m`}
                  </div>
                  <div className="text-[11px] text-slate-500 tabular-nums">
                    Geofence radius: {liveDistanceInfo.radius} m · Max GPS accuracy: ±{liveDistanceInfo.reqAcc} m
                  </div>
                </div>

                <div className="p-3 bg-[#F8FAF9] rounded-lg border border-[#DCE3DE] space-y-1">
                  <div className="font-bold text-[#14532D]">Verification Policy Notice</div>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    GPS proximity confirms physical presence on site. Project progress and completion are never auto-approved without inspection evidence and Engineer or Supervisor verification.
                  </p>
                </div>
              </div>

              {showBoundaryCapture && (
                <div className="p-3.5 bg-[#F8FAF9] rounded-lg border border-emerald-300 space-y-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-bold text-[#14532D]">Walk Site Perimeter / Road Corridor (Device GPS)</span>
                      <p className="text-[11px] text-slate-600">
                        Record vertex points while walking around the site or road alignment. Saved strictly as Device GPS boundary geometry.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleAddBoundaryVertex}
                      disabled={capturingGps}
                      className="min-h-[44px] px-3 py-1.5 bg-[#14532D] text-white rounded-lg font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <MapPin className="w-3.5 h-3.5 text-[#D4A72C]" />
                      <span>Add GPS Vertex ({boundaryVertices.length})</span>
                    </button>
                  </div>
                  {boundaryVertices.length > 0 && (
                    <div className="space-y-2">
                      <div className="flex flex-wrap gap-2 text-[11px] font-mono tabular-nums text-slate-700">
                        {boundaryVertices.map((v, idx) => (
                          <span key={idx} className="bg-white border border-slate-200 px-2 py-1 rounded">
                            #{idx + 1}: {v.lat.toFixed(5)}, {v.lng.toFixed(5)}
                          </span>
                        ))}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={savingBoundary || boundaryVertices.length < 2}
                          onClick={() => handleSaveSiteBoundary('LineString')}
                          className="min-h-[44px] px-3 py-1.5 bg-white border border-slate-300 text-slate-800 rounded-lg font-bold disabled:opacity-50 cursor-pointer"
                        >
                          Save Corridor Line (≥2 pts)
                        </button>
                        <button
                          type="button"
                          disabled={savingBoundary || boundaryVertices.length < 3}
                          onClick={() => handleSaveSiteBoundary('Polygon')}
                          className="min-h-[44px] px-3 py-1.5 bg-emerald-700 text-white rounded-lg font-bold disabled:opacity-50 cursor-pointer"
                        >
                          Save Site Polygon (≥3 pts)
                        </button>
                        <button
                          type="button"
                          onClick={() => setBoundaryVertices([])}
                          className="min-h-[44px] px-3 py-1.5 text-rose-700 font-semibold cursor-pointer"
                        >
                          Clear Points
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Live Site Geofence & Device Proximity Map */}
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-[#14532D]">Live Site Geofence &amp; GPS Telemetry Map</span>
                  <span className="text-[11px] text-slate-500">
                    Shows site geofence circle ({liveDistanceInfo.radius}m) &amp; your device GPS tether
                  </span>
                </div>
                <div className="h-[280px] sm:h-[320px] flex flex-col rounded-xl overflow-hidden border border-[#DCE3DE] relative">
                  <CountyMap
                    features={siteMapFeatures}
                    boundaries={boundaries}
                    liveOfficers={selfMonitorOverlay}
                    flyToLocation={mapFlyTarget}
                    activeLayers={siteMapLayers}
                    layerCounts={{ projects: siteMapFeatures.length, fieldTeam: selfMonitorOverlay.length }}
                    onToggleLayer={key => setSiteMapLayers(prev => ({ ...prev, [key]: !prev[key] }))}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={() => setActiveTab('progress')}
                  className="min-h-[48px] p-3 bg-[#14532D] hover:bg-[#166534] text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <FileText className="w-4 h-4 text-[#D4A72C]" />
                  <span>Submit Progress Update</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('inspection')}
                  className="min-h-[48px] p-3 bg-[#0F2444] hover:bg-[#183B70] text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4 text-[#D4A72C]" />
                  <span>Submit Inspection Report</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('photo')}
                  className="min-h-[48px] p-3 bg-emerald-50 hover:bg-emerald-100 text-[#14532D] border border-emerald-300 rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  <span>Take Site Photograph</span>
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 2: PROGRESS UPDATE & CHALLENGES */}
      {activeTab === 'progress' && (
        <form onSubmit={handleSubmitProgress} className="bg-white rounded-xl border border-[#DCE3DE] p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-sm font-bold text-[#14532D]">Submit Field Progress &amp; Challenges</h3>
              <p className="text-xs text-slate-500">Tagged automatically with your device GPS, accuracy ±m, and timestamp.</p>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Observed Physical Completion ({progressPct}%)
            </label>
            <input
              type="range"
              min={0}
              max={100}
              value={progressPct}
              onChange={e => setProgressPct(Number(e.target.value))}
              className="w-full h-3 accent-[#14532D]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Work Completed on Site *</label>
            <textarea
              required
              rows={3}
              value={workCompleted}
              onChange={e => setWorkCompleted(e.target.value)}
              placeholder="Describe concrete works, pipe laying, grading, or installations verified on site..."
              className="w-full px-3 py-2.5 border border-[#DCE3DE] rounded-lg text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Field Challenges / Site Obstacles</label>
            <textarea
              rows={2}
              value={challenges}
              onChange={e => setChallenges(e.target.value)}
              placeholder="Record weather delays, material shortages, right-of-way disputes, or technical snags..."
              className="w-full px-3 py-2.5 border border-[#DCE3DE] rounded-lg text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Recommendations to Supervising Engineer</label>
            <input
              type="text"
              value={recommendations}
              onChange={e => setRecommendations(e.target.value)}
              placeholder="Requested engineering intervention or contractor directive..."
              className="w-full min-h-[44px] px-3 py-2 border border-[#DCE3DE] rounded-lg text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={submittingProgress || !selectedProjectId}
            className="w-full min-h-[48px] bg-[#14532D] hover:bg-[#166534] disabled:opacity-50 text-white font-bold rounded-xl text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <UploadCloud className="w-4 h-4 text-[#D4A72C]" />
            <span>{submittingProgress ? 'Submitting...' : isOnline ? 'Submit Progress Update' : 'Save to Offline Queue'}</span>
          </button>
        </form>
      )}

      {/* TAB 3: COMPREHENSIVE DIGITAL INSPECTION REPORT */}
      {activeTab === 'inspection' && (
        <form onSubmit={handleSubmitInspection} className="bg-white rounded-xl border border-[#DCE3DE] p-4 sm:p-5 space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-sm font-bold text-[#14532D]">Digital Field Inspection Report</h3>
            <p className="text-xs text-slate-500">
              Evaluated against project geofence ({liveDistanceInfo.radius}m radius). Captures progress, quality, safety, challenges, and corrective actions for Engineer review.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Implementation Stage *</label>
              <select
                value={inspImplementationStage}
                onChange={e => setInspImplementationStage(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 border border-[#DCE3DE] rounded-lg text-sm bg-white"
              >
                <option value="mobilization">Site Mobilization &amp; Survey</option>
                <option value="substructure">Substructure / Foundation / Earthworks</option>
                <option value="superstructure">Superstructure / Pipework / Civil Works</option>
                <option value="finishing">Finishing, Fixtures &amp; M&amp;E</option>
                <option value="testing_commissioning">Testing &amp; Commissioning</option>
                <option value="handover">Practical Completion &amp; Handover</option>
                <option value="maintenance">Defects Liability / Maintenance</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Linked Project Milestone (Optional)</label>
              <select
                value={inspMilestoneId}
                onChange={e => setInspMilestoneId(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 border border-[#DCE3DE] rounded-lg text-sm bg-white"
              >
                <option value="">General Site Inspection (All Works)</option>
                {(sitePanel?.milestones || []).map(m => (
                  <option key={m.id} value={m.id}>
                    {m.title} ({m.status.replace(/_/g, ' ')})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Work Completed</label>
              <textarea
                rows={2}
                value={inspWorkCompleted}
                onChange={e => setInspWorkCompleted(e.target.value)}
                placeholder="Measured physical outputs completed since last visit..."
                className="w-full px-3 py-2.5 border border-[#DCE3DE] rounded-lg text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Work Remaining</label>
              <textarea
                rows={2}
                value={inspWorkRemaining}
                onChange={e => setInspWorkRemaining(e.target.value)}
                placeholder="Outstanding scope items to reach practical completion..."
                className="w-full px-3 py-2.5 border border-[#DCE3DE] rounded-lg text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Progress Observations</label>
              <textarea
                rows={2}
                value={inspProgressObservations}
                onChange={e => setInspProgressObservations(e.target.value)}
                placeholder="Workforce size, equipment mobilization, schedule pace..."
                className="w-full px-3 py-2.5 border border-[#DCE3DE] rounded-lg text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Technical Quality Assessment</label>
              <textarea
                rows={2}
                value={inspQualityAssessment}
                onChange={e => setInspQualityAssessment(e.target.value)}
                placeholder="Material standards, curing, compaction, alignment &amp; tolerances..."
                className="w-full px-3 py-2.5 border border-[#DCE3DE] rounded-lg text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Workmanship Rating (1–5)</label>
              <select
                value={inspRating}
                onChange={e => setInspRating(Number(e.target.value))}
                className="w-full min-h-[44px] px-3 py-2 border border-[#DCE3DE] rounded-lg text-sm bg-white"
              >
                <option value={5}>5 — Excellent / Specification Compliant</option>
                <option value={4}>4 — Good / Minor Touch-ups</option>
                <option value={3}>3 — Satisfactory / Conditional</option>
                <option value={2}>2 — Below Standard / Snags Found</option>
                <option value={1}>1 — Critical Defect / Failed</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Inspection Finding</label>
              <select
                value={inspStatus}
                onChange={e => setInspStatus(e.target.value as any)}
                className="w-full min-h-[44px] px-3 py-2 border border-[#DCE3DE] rounded-lg text-sm bg-white"
              >
                <option value="passed">Passed Specification</option>
                <option value="conditional">Conditional (Snags Noted)</option>
                <option value="failed">Failed / Stop Work Recommended</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Safety &amp; Compliance Observations</label>
              <textarea
                rows={2}
                value={inspSafetyObservations}
                onChange={e => setInspSafetyObservations(e.target.value)}
                placeholder="PPE usage, trench shoring, public signage, NEMA/OSHA compliance..."
                className="w-full px-3 py-2.5 border border-[#DCE3DE] rounded-lg text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Identified Challenges &amp; Snags</label>
              <textarea
                rows={2}
                value={snagsIdentified}
                onChange={e => setSnagsIdentified(e.target.value)}
                placeholder="List defects, material shortages, access or weather delays..."
                className="w-full px-3 py-2.5 border border-[#DCE3DE] rounded-lg text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1">Corrective Actions Required</label>
              <input
                type="text"
                value={inspCorrectiveActions}
                onChange={e => setInspCorrectiveActions(e.target.value)}
                placeholder="Specific contractor remediation steps..."
                className="w-full min-h-[44px] px-3 py-2 border border-[#DCE3DE] rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Expected Resolution Date</label>
              <input
                type="date"
                value={inspExpectedResolutionDate}
                onChange={e => setInspExpectedResolutionDate(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 border border-[#DCE3DE] rounded-lg text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Recommended Interventions &amp; Technical Sign-Off Summary *</label>
            <textarea
              required
              rows={3}
              value={inspRecommendation}
              onChange={e => setInspRecommendation(e.target.value)}
              placeholder="Summarize site findings and recommended engineering or executive action..."
              className="w-full px-3 py-2.5 border border-[#DCE3DE] rounded-lg text-sm"
            />
          </div>

          <div className="p-3 bg-[#F8FAF9] border border-[#DCE3DE] rounded-lg space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="block text-xs font-bold text-[#14532D]">Attach Evidence Photograph (Camera)</label>
              <span className="text-[11px] font-semibold text-amber-700">Uploaded photo — awaiting Engineer verification</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <select
                value={inspPhotoCategory}
                onChange={e => setInspPhotoCategory(e.target.value as PhotoEvidenceCategory)}
                className="w-full min-h-[44px] px-3 py-2 border border-[#DCE3DE] rounded-lg text-xs bg-white font-medium"
              >
                <option value="inspection">Inspection Photo</option>
                <option value="before_project">Before Project (Baseline)</option>
                <option value="during_implementation">During Implementation</option>
                <option value="after_completion">After Completion</option>
                <option value="defect">Defect / Snag Evidence</option>
              </select>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                onChange={e => handlePhotoFileChange(e.target.files?.[0], setInspPhotoDataUrl, setInspPhotoMeta)}
                className="block w-full text-xs text-slate-700 file:mr-3 file:py-2.5 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-[#14532D] file:text-white"
              />
            </div>
            {inspPhotoDataUrl && (
              <div className="space-y-2">
                <img src={inspPhotoDataUrl} alt="Inspection preview" className="max-h-48 rounded-lg border border-slate-200 object-cover" />
                {inspPhotoMeta && (
                  <p className="text-[11px] text-slate-500 tabular-nums">
                    File: {inspPhotoMeta.name} · {Math.round(inspPhotoMeta.size / 1024)} KB
                  </p>
                )}
                <input
                  type="text"
                  value={inspPhotoCaption}
                  onChange={e => setInspPhotoCaption(e.target.value)}
                  placeholder="Photo caption..."
                  className="w-full min-h-[44px] px-3 py-2 border border-[#DCE3DE] rounded-lg text-xs"
                />
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={submittingInspection || !selectedProjectId}
            className="w-full min-h-[48px] bg-[#14532D] hover:bg-[#166534] disabled:opacity-50 text-white font-bold rounded-xl text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4 text-[#D4A72C]" />
            <span>{submittingInspection ? 'Submitting...' : isOnline ? 'Submit Digital Inspection Report' : 'Queue Inspection Offline'}</span>
          </button>
        </form>
      )}

      {/* TAB 4: CATEGORIZED GEOTAGGED PHOTO CAPTURE */}
      {activeTab === 'photo' && (
        <form onSubmit={handleSubmitPhoto} className="bg-white rounded-xl border border-[#DCE3DE] p-4 sm:p-5 space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="text-sm font-bold text-[#14532D]">Capture Categorized Geotagged Site Photograph</h3>
            <p className="text-xs text-slate-500">
              Records original file &amp; device GPS metadata separately from server verification records. Uploaded photos await Engineer review.
            </p>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Evidence Category *</label>
            <select
              value={photoCategory}
              onChange={e => setPhotoCategory(e.target.value as PhotoEvidenceCategory)}
              className="w-full min-h-[44px] px-3 py-2 border border-[#DCE3DE] rounded-lg text-sm bg-white"
            >
              <option value="before_project">Before Project (Pre-Construction Baseline)</option>
              <option value="during_implementation">During Implementation (Active Works)</option>
              <option value="after_completion">After Completion (Finished Asset)</option>
              <option value="inspection">Inspection Audit Evidence</option>
              <option value="defect">Defect / Safety Snag Documentation</option>
            </select>
          </div>

          <input
            type="file"
            accept="image/*"
            capture="environment"
            onChange={e => handlePhotoFileChange(e.target.files?.[0], setPhotoDataUrl, setPhotoMeta)}
            className="block w-full text-xs text-slate-700 file:mr-3 file:py-3 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-[#14532D] file:text-white"
          />

          {photoDataUrl && (
            <div className="space-y-1.5">
              <img src={photoDataUrl} alt="Captured site evidence" className="w-full max-h-72 object-cover rounded-xl border border-slate-200" />
              {photoMeta && (
                <p className="text-[11px] text-slate-500 tabular-nums">
                  {photoMeta.name} · {Math.round(photoMeta.size / 1024)} KB · Status upon upload: Awaiting Engineer Verification
                </p>
              )}
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Photograph Caption</label>
            <input
              type="text"
              value={photoCaption}
              onChange={e => setPhotoCaption(e.target.value)}
              placeholder="e.g., Foundation reinforcement steelwork inspection"
              className="w-full min-h-[44px] px-3 py-2 border border-[#DCE3DE] rounded-lg text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Evidence Notes</label>
            <textarea
              rows={2}
              value={photoDescription}
              onChange={e => setPhotoDescription(e.target.value)}
              placeholder="Observations visible in this photograph..."
              className="w-full px-3 py-2.5 border border-[#DCE3DE] rounded-lg text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={submittingPhoto || !photoDataUrl || !selectedProjectId}
            className="w-full min-h-[48px] bg-[#14532D] hover:bg-[#166534] disabled:opacity-50 text-white font-bold rounded-xl text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <Camera className="w-4 h-4 text-[#D4A72C]" />
            <span>{submittingPhoto ? 'Uploading...' : isOnline ? 'Upload Geotagged Photograph' : 'Save Photo Offline'}</span>
          </button>
        </form>
      )}

      {/* TAB 5: PREVIOUS SUBMISSIONS, CHECK-INS & ENGINEER VERIFICATION FEEDBACK */}
      {activeTab === 'history' && (
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-[#DCE3DE] p-4 space-y-3">
            <h3 className="text-sm font-bold text-[#14532D]">Site Check-In &amp; Check-Out Log</h3>
            {siteCheckIns.length === 0 ? (
              <p className="text-xs text-slate-500 py-3 text-center">No check-ins recorded on this project yet.</p>
            ) : (
              <div className="space-y-2">
                {siteCheckIns.map(chk => (
                  <div key={chk.id} className="p-3 rounded-lg border border-slate-200 bg-[#F8FAF9] text-xs space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-slate-900">
                        {chk.officer_name} · {chk.checkin_type === 'check_out' ? 'Check-Out' : 'Check-In'}
                      </span>
                      <span
                        className={`font-bold ${
                          chk.verification_status === 'Verified On-Site'
                            ? 'text-emerald-700'
                            : chk.verification_status === 'Verification Pending'
                            ? 'text-amber-700'
                            : 'text-rose-700'
                        }`}
                      >
                        {chk.verification_status}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600 tabular-nums">
                      Captured: {new Date(chk.device_captured_at || chk.server_received_at).toLocaleString()}
                      {chk.checkin_type === 'check_in' && (
                        checkedOutCheckInIds.has(chk.id) ? ' · Checked out' : ' · Active on site'
                      )}
                      {chk.distance_to_site_meters != null ? ` · Distance: ${Math.round(chk.distance_to_site_meters)}m` : ''}
                      {chk.accuracy_meters != null ? ` · Accuracy: ±${Math.round(chk.accuracy_meters)}m` : ''}
                    </div>
                    {chk.notes && <p className="text-slate-700">{chk.notes}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white rounded-xl border border-[#DCE3DE] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#14532D]">Recent Inspections &amp; Verification Feedback</h3>
              <button
                type="button"
                onClick={() => selectedProjectId && loadSelectedSitePanel(selectedProjectId)}
                className="text-xs font-semibold text-[#14532D] flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Refresh</span>
              </button>
            </div>

            {!sitePanel || sitePanel.inspections.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">No inspections logged on this project yet.</p>
            ) : (
              <div className="space-y-2.5">
                {sitePanel.inspections.map(insp => (
                  <div key={insp.id} className="p-3 rounded-lg border border-slate-200 bg-[#F8FAF9] text-xs space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-slate-900">
                        {insp.inspection_date} · Rating {insp.workmanship_rating}/5 ({insp.status})
                        {insp.implementation_stage ? ` · ${insp.implementation_stage.replace(/_/g, ' ')}` : ''}
                      </span>
                      {verificationBadge(insp.verification_status)}
                    </div>
                    <p className="text-slate-700">{insp.recommendation}</p>
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 tabular-nums">
                      <span>Geofence: <strong>{String(insp.geofence_outcome || 'awaiting_verification').replace(/_/g, ' ')}</strong></span>
                      {insp.distance_from_site_meters != null && (
                        <span>Distance: <strong>{Math.round(insp.distance_from_site_meters)}m</strong></span>
                      )}
                      {insp.is_offline_submission ? (
                        <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">Offline Sync</span>
                      ) : null}
                    </div>
                    {(insp.verification_notes || insp.engineer_observations) && (
                      <div className="p-2 rounded bg-white border border-slate-200 text-slate-800 space-y-1">
                        {insp.verification_notes && (
                          <div><strong>Engineer Feedback ({insp.verified_by_name || 'Supervisor'}):</strong> {insp.verification_notes}</div>
                        )}
                        {insp.engineer_observations && (
                          <div><strong>Technical Observations:</strong> {insp.engineer_observations}</div>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white rounded-xl border border-[#DCE3DE] p-4 space-y-3">
            <h3 className="text-sm font-bold text-[#14532D]">Recent Progress Submissions</h3>
            {!sitePanel || sitePanel.progressUpdates.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">No progress reports submitted yet.</p>
            ) : (
              <div className="space-y-2.5">
                {sitePanel.progressUpdates.map(upd => (
                  <div key={upd.id} className="p-3 rounded-lg border border-slate-200 bg-[#F8FAF9] text-xs space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-slate-900 tabular-nums">
                        Progress: {upd.previous_progress_percentage ?? 0}% → {upd.progress_percentage}%
                      </span>
                      {verificationBadge(upd.verification_status)}
                    </div>
                    <p className="text-slate-700">{upd.work_completed}</p>
                    {upd.verification_notes && (
                      <div className="p-2 rounded bg-white border border-slate-200 text-slate-800">
                        <strong>Reviewer Notes ({upd.verified_by_name || 'Engineer'}):</strong> {upd.verification_notes}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Explicit Consent Modal for Live Location Sharing */}
      {showConsentModal && (
        <div className="fixed inset-0 z-[10000] bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-[#DCE3DE] max-w-md w-full p-5 space-y-4 text-xs shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-lg bg-[#14532D] text-[#D4A72C] flex items-center justify-center shrink-0">
                <Lock className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#14532D]">Confirm Work-Assignment Location Sharing</h3>
                <p className="text-slate-600 mt-0.5">
                  Elgeyo-Marakwet County Field Monitoring Consent Notice
                </p>
              </div>
            </div>

            <div className="p-3 rounded-lg bg-[#F8FAF9] border border-[#DCE3DE] space-y-1.5 text-slate-700 leading-relaxed">
              <p>• Your live GPS coordinates will ONLY be shared while this work session is active.</p>
              <p>• Authorized supervising Engineers, CECMs, and County Executives can view your work assignment proximity and GPS accuracy.</p>
              <p>• You can press <strong>Stop Sharing</strong> at any moment to immediately end live tracking.</p>
            </div>

            <label className="flex items-start gap-2.5 p-2.5 rounded-lg border border-emerald-200 bg-emerald-50/70 cursor-pointer">
              <input
                type="checkbox"
                checked={consentChecked}
                onChange={e => setConsentChecked(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-[#14532D]"
              />
              <span className="font-semibold text-[#14532D]">
                I explicitly consent to share my device location for this active field assignment.
              </span>
            </label>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowConsentModal(false)}
                className="min-h-[44px] px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!consentChecked}
                onClick={handleConfirmStartSharing}
                className="min-h-[44px] px-4 py-2 rounded-lg bg-[#14532D] hover:bg-[#166534] disabled:opacity-40 text-white font-bold cursor-pointer"
              >
                Activate Live GPS
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
