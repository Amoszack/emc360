import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useRealtime } from '../../context/RealtimeContext';
import { api } from '../../lib/api';
import { CountyMap, type ActiveLayersState } from '../gis/CountyMap';
import type {
  Docket,
  LiveOfficerMonitorResponse,
  LiveOfficerMonitorRow,
  MonitoringAlertRecord,
  MonitoringAlertRulesConfig,
  Project,
  ProjectSiteVerificationPanelResponse,
  SpatialBoundaryFeature,
  SpatialFeature,
  User,
} from '../../types';
import {
  ShieldCheck,
  Radio,
  MapPin,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  HelpCircle,
  RefreshCw,
  Sliders,
  Users,
  Camera,
  ClipboardCheck,
  Send,
  Wrench,
  Clock,
  Crosshair,
  Play,
  Square,
  UserPlus,
  Bell,
  ListChecks,
} from 'lucide-react';
import { detectDevicePosition } from '../../lib/locationAutoPick';
import type { LocationSharingSessionRecord } from '../../types';

interface EngineerVerificationDashboardProps {
  initialProjectId?: string | null;
  onNavigateToProject?: (projectId: string) => void;
}

export const EngineerVerificationDashboard: React.FC<EngineerVerificationDashboardProps> = ({
  initialProjectId = null,
  onNavigateToProject,
}) => {
  const { user, hasRole } = useAuth();
  const { liveLocationDeltas, locationUpdateSeq, verificationSeq, isConnected } = useRealtime();

  const [viewMode, setViewMode] = useState<'monitor' | 'site_panel' | 'alerts'>(initialProjectId ? 'site_panel' : 'monitor');
  const [monitorData, setMonitorData] = useState<LiveOfficerMonitorResponse | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [dockets, setDockets] = useState<Docket[]>([]);
  const [docketUsers, setDocketUsers] = useState<User[]>([]);
  const [features, setFeatures] = useState<SpatialFeature[]>([]);
  const [boundaries, setBoundaries] = useState<SpatialBoundaryFeature[]>([]);
  const [flyToTarget, setFlyToTarget] = useState<{ lat: number; lng: number; zoom?: number } | null>(null);

  const [filterDocket, setFilterDocket] = useState<string>('all');
  const [filterProject, setFilterProject] = useState<string>(initialProjectId || 'all');
  const [filterFreshness, setFilterFreshness] = useState<string>('all');

  const [selectedProjectId, setSelectedProjectId] = useState<string>(initialProjectId || '');
  const [sitePanel, setSitePanel] = useState<ProjectSiteVerificationPanelResponse | null>(null);
  const [loadingMonitor, setLoadingMonitor] = useState(true);
  const [loadingPanel, setLoadingPanel] = useState(false);

  // Geofence Policy Editor State
  const [radiusInput, setRadiusInput] = useState<number>(150);
  const [accuracyInput, setAccuracyInput] = useState<number>(50);
  const [savingGeofence, setSavingGeofence] = useState(false);

  // Monitoring Alerts & Rules State
  const [monitoringAlerts, setMonitoringAlerts] = useState<MonitoringAlertRecord[]>([]);
  const [monitoringRules, setMonitoringRules] = useState<MonitoringAlertRulesConfig | null>(null);
  const [loadingAlerts, setLoadingAlerts] = useState(false);
  const [evaluatingAlerts, setEvaluatingAlerts] = useState(false);
  const [savingRules, setSavingRules] = useState(false);
  const [alertStatusFilter, setAlertStatusFilter] = useState<string>('open');
  const [ruleOverdueDays, setRuleOverdueDays] = useState<number>(14);
  const [ruleDiscrepancyPct, setRuleDiscrepancyPct] = useState<number>(20);
  const [ruleUpcomingDays, setRuleUpcomingDays] = useState<number>(14);
  const [ruleEvidenceRetentionDays, setRuleEvidenceRetentionDays] = useState<number>(1825);
  const [ruleLocationRetentionDays, setRuleLocationRetentionDays] = useState<number>(365);
  const [ruleHumanReviewForStalled, setRuleHumanReviewForStalled] = useState<boolean>(true);

  // Verification Action Modal State
  const [verifyTarget, setVerifyTarget] = useState<{
    type: 'inspection' | 'progress' | 'photo' | 'milestone';
    id: string;
    label: string;
    decision: 'verified' | 'rejected' | 'evidence_requested';
  } | null>(null);
  const [verifyNotes, setVerifyNotes] = useState('');
  const [engineerObservations, setEngineerObservations] = useState('');
  const [createCorrectiveAction, setCreateCorrectiveAction] = useState(false);
  const [defectFinding, setDefectFinding] = useState('');
  const [actionRequired, setActionRequired] = useState('');
  const [correctiveDueDate, setCorrectiveDueDate] = useState('');
  const [submittingVerify, setSubmittingVerify] = useState(false);

  // Follow-up Assignment Modal State
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [assignProjectId, setAssignProjectId] = useState('');
  const [assignOfficerId, setAssignOfficerId] = useState('');
  const [assignTitle, setAssignTitle] = useState('');
  const [assignNotes, setAssignNotes] = useState('');
  const [submittingAssign, setSubmittingAssign] = useState(false);

  // Self GPS Share State (for field-enabled roles on site)
  const [mySession, setMySession] = useState<LocationSharingSessionRecord | null>(null);
  const [togglingMyGps, setTogglingMyGps] = useState(false);

  // Raise Field Issue Modal State
  const [showIssueModal, setShowIssueModal] = useState(false);
  const [issueTitle, setIssueTitle] = useState('');
  const [issuePriority, setIssuePriority] = useState<'medium' | 'high' | 'emergency'>('high');
  const [issueDesc, setIssueDesc] = useState('');
  const [submittingIssue, setSubmittingIssue] = useState(false);

  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [mapLayers, setMapLayers] = useState<ActiveLayersState>({
    boundaries: true,
    roads: true,
    water: true,
    health: true,
    education: true,
    agriculture: true,
    civic: true,
    projects: true,
    incidents: false,
    fieldTeam: true,
  });

  const isCountyWide = hasRole('sys_admin', 'governor', 'deputy_governor', 'auditor');
  const canVerifySubmissions = hasRole('engineer', 'cecm', 'chief_officer', 'governor', 'deputy_governor', 'sys_admin');

  const canDispatchAssignments = hasRole(
    'sys_admin',
    'governor',
    'deputy_governor',
    'cecm',
    'chief_officer',
    'docket_admin',
    'project_manager',
    'engineer'
  );

  const loadMonitorData = useCallback(async () => {
    try {
      setLoadingMonitor(true);
      const [monRes, projRes, featRes, bndRes, dockRes, rosterRes, sessRes] = await Promise.allSettled([
        api.getLiveFieldOfficers({
          docketId: isCountyWide && filterDocket !== 'all' ? filterDocket : undefined,
          projectId: filterProject !== 'all' ? filterProject : undefined,
          freshness: filterFreshness !== 'all' ? filterFreshness : undefined,
        }),
        api.getProjects({}),
        api.getGisFeatures({
          docketId: isCountyWide && filterDocket !== 'all' ? filterDocket : undefined,
          limit: 250,
        }),
        api.getGisBoundaries('all'),
        api.getDockets(),
        api.getFieldTeamRoster(isCountyWide && filterDocket !== 'all' ? filterDocket : undefined),
        api.getActiveLocationSession(),
      ]);

      if (monRes.status === 'fulfilled') setMonitorData(monRes.value);
      if (projRes.status === 'fulfilled' && Array.isArray(projRes.value)) {
        setProjects(projRes.value);
        if (!selectedProjectId && projRes.value.length > 0) {
          setSelectedProjectId(projRes.value[0].id);
        }
      }
      if (featRes.status === 'fulfilled') setFeatures(featRes.value.features || []);
      if (bndRes.status === 'fulfilled') setBoundaries(bndRes.value.features || []);
      if (dockRes.status === 'fulfilled') setDockets(dockRes.value || []);
      if (rosterRes.status === 'fulfilled' && Array.isArray(rosterRes.value)) {
        setDocketUsers(rosterRes.value);
      }
      if (sessRes.status === 'fulfilled') {
        setMySession(sessRes.value?.session || null);
      }
    } finally {
      setLoadingMonitor(false);
    }
  }, [isCountyWide, filterDocket, filterProject, filterFreshness, selectedProjectId]);

  const loadSitePanel = useCallback(async (projectId: string) => {
    if (!projectId) return;
    try {
      setLoadingPanel(true);
      const panel = await api.getProjectSiteVerificationPanel(projectId);
      setSitePanel(panel);
      setRadiusInput(Number(panel.geofenceConfig?.geofence_radius_meters) || 150);
      setAccuracyInput(Number(panel.geofenceConfig?.required_accuracy_meters) || 50);

      // Load field team roster scoped cleanly to the project docket without 403s
      try {
        const rosterList = await api.getFieldTeamRoster(panel.project?.docket_id);
        if (Array.isArray(rosterList)) {
          setDocketUsers(rosterList);
        }
      } catch {
        // ignore if unavailable
      }
    } catch (err: any) {
      setBanner({ type: 'error', text: err.message || 'Unable to load site verification panel.' });
    } finally {
      setLoadingPanel(false);
    }
  }, []);

  const loadAlertsAndRules = useCallback(async () => {
    try {
      setLoadingAlerts(true);
      const res = await api.getMonitoringAlerts({
        status: alertStatusFilter !== 'all' ? alertStatusFilter : undefined,
        docketId: isCountyWide && filterDocket !== 'all' ? filterDocket : undefined,
      });
      setMonitoringAlerts(res.alerts || []);
      if (res.rules) {
        setMonitoringRules(res.rules);
        setRuleOverdueDays(Number(res.rules.overdue_inspection_days) || 14);
        setRuleDiscrepancyPct(Number(res.rules.progress_discrepancy_pct) || 20);
        setRuleUpcomingDays(Number(res.rules.upcoming_deadline_days) || 14);
        setRuleEvidenceRetentionDays(Number(res.rules.evidence_retention_days) || 1825);
        setRuleLocationRetentionDays(Number(res.rules.location_retention_days) || 365);
        setRuleHumanReviewForStalled(Boolean(res.rules.require_human_review_for_stalled));
      }
    } catch {
      // ignore if user role does not have alerts access
    } finally {
      setLoadingAlerts(false);
    }
  }, [alertStatusFilter, isCountyWide, filterDocket]);

  useEffect(() => {
    loadMonitorData();
  }, [loadMonitorData]);

  useEffect(() => {
    if (viewMode === 'alerts') {
      loadAlertsAndRules();
    }
  }, [viewMode, loadAlertsAndRules]);

  // Refresh live monitor table on SSE field-location activity & 30s heartbeat
  useEffect(() => {
    if (locationUpdateSeq > 0) {
      api
        .getLiveFieldOfficers({
          docketId: isCountyWide && filterDocket !== 'all' ? filterDocket : undefined,
          projectId: filterProject !== 'all' ? filterProject : undefined,
          freshness: filterFreshness !== 'all' ? filterFreshness : undefined,
        })
        .then(res => setMonitorData(res))
        .catch(() => {});
    }
  }, [locationUpdateSeq, isCountyWide, filterDocket, filterProject, filterFreshness]);

  useEffect(() => {
    const timer = setInterval(() => {
      api
        .getLiveFieldOfficers({
          docketId: isCountyWide && filterDocket !== 'all' ? filterDocket : undefined,
          projectId: filterProject !== 'all' ? filterProject : undefined,
          freshness: filterFreshness !== 'all' ? filterFreshness : undefined,
        })
        .then(res => setMonitorData(res))
        .catch(() => {});
    }, 30000);
    return () => clearInterval(timer);
  }, [isCountyWide, filterDocket, filterProject, filterFreshness]);

  useEffect(() => {
    if (initialProjectId) {
      setSelectedProjectId(initialProjectId);
      setViewMode('site_panel');
    }
  }, [initialProjectId]);

  useEffect(() => {
    if (selectedProjectId) {
      loadSitePanel(selectedProjectId);
    }
  }, [selectedProjectId, verificationSeq, loadSitePanel]);

  // Merge real-time SSE deltas into live officer table & map markers without resetting zoom
  const liveOfficers = useMemo<LiveOfficerMonitorRow[]>(() => {
    const base = monitorData?.officers || [];
    return base.map(row => {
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
  }, [monitorData, liveLocationDeltas]);

  const summary = useMemo(() => {
    return {
      totalOfficers: liveOfficers.length,
      liveCount: liveOfficers.filter(o => o.freshnessState === 'LIVE').length,
      lowAccuracyCount: liveOfficers.filter(o => o.freshnessState === 'LOW ACCURACY').length,
      staleCount: liveOfficers.filter(o => o.freshnessState === 'STALE').length,
      offlineCount: liveOfficers.filter(o => o.freshnessState === 'OFFLINE').length,
      permissionDeniedCount: liveOfficers.filter(o => o.freshnessState === 'LOCATION PERMISSION DENIED').length,
      withinSiteRadiusCount: liveOfficers.filter(o => o.withinGeofence).length,
      awaitingCount: liveOfficers.filter(o => o.verificationStatus === 'awaiting_verification').length,
    };
  }, [liveOfficers]);

  const handleSaveGeofence = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProjectId) return;
    try {
      setSavingGeofence(true);
      const res = await api.updateProjectGeofenceConfig(selectedProjectId, {
        geofenceRadiusMeters: radiusInput,
        requiredAccuracyMeters: accuracyInput,
      });
      setBanner({ type: 'success', text: res.message });
      await loadSitePanel(selectedProjectId);
    } catch (err: any) {
      setBanner({ type: 'error', text: err.message || 'Failed to update geofence settings.' });
    } finally {
      setSavingGeofence(false);
    }
  };

  const handleSubmitVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyTarget) return;
    try {
      setSubmittingVerify(true);
      const res = await api.verifyFieldSubmission(
        verifyTarget.type,
        verifyTarget.id,
        verifyTarget.decision,
        verifyNotes.trim() || undefined,
        {
          engineerObservations: engineerObservations.trim() || undefined,
          createCorrectiveAction: createCorrectiveAction
            ? {
                finding: defectFinding.trim() || verifyNotes.trim() || `${verifyTarget.label} flagged during engineer review`,
                actionRequired: actionRequired.trim() || 'Remediate non-compliance and upload fresh verification evidence',
                dueDate: correctiveDueDate || new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10),
              }
            : undefined,
        }
      );
      setBanner({ type: 'success', text: res.message });
      setVerifyTarget(null);
      setVerifyNotes('');
      setEngineerObservations('');
      setCreateCorrectiveAction(false);
      setDefectFinding('');
      setActionRequired('');
      setCorrectiveDueDate('');
      if (selectedProjectId) await loadSitePanel(selectedProjectId);
      await loadMonitorData();
    } catch (err: any) {
      setBanner({ type: 'error', text: err.message || 'Verification decision failed.' });
    } finally {
      setSubmittingVerify(false);
    }
  };

  const handleEvaluateMonitoringRules = async () => {
    try {
      setEvaluatingAlerts(true);
      const res = await api.evaluateMonitoringAlerts();
      setBanner({
        type: 'success',
        text: `Monitoring rules evaluated (${res.activeAlertCount} active alerts, ${res.notificationsDispatched} notifications dispatched). Missed check-ins never auto-classify projects as stalled.`,
      });
      await loadAlertsAndRules();
    } catch (err: any) {
      setBanner({ type: 'error', text: err.message || 'Failed to evaluate monitoring rules.' });
    } finally {
      setEvaluatingAlerts(false);
    }
  };

  const handleReviewMonitoringAlert = async (
    alertId: string,
    status: 'acknowledged' | 'under_review' | 'resolved' | 'dismissed'
  ) => {
    try {
      const res = await api.reviewMonitoringAlert(alertId, status);
      setBanner({ type: 'success', text: `Monitoring alert marked ${res.alert.status.replace(/_/g, ' ')}.` });
      await loadAlertsAndRules();
    } catch (err: any) {
      setBanner({ type: 'error', text: err.message || 'Failed to update monitoring alert.' });
    }
  };

  const handleSaveMonitoringRules = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSavingRules(true);
      const res = await api.updateMonitoringRules({
        overdueInspectionDays: ruleOverdueDays,
        progressDiscrepancyPct: ruleDiscrepancyPct,
        upcomingDeadlineDays: ruleUpcomingDays,
        evidenceRetentionDays: ruleEvidenceRetentionDays,
        locationRetentionDays: ruleLocationRetentionDays,
        requireHumanReviewForStalled: ruleHumanReviewForStalled,
      });
      setMonitoringRules(res.rules);
      setBanner({ type: 'success', text: 'County monitoring thresholds & evidence retention rules updated.' });
    } catch (err: any) {
      setBanner({ type: 'error', text: err.message || 'Failed to update monitoring rules.' });
    } finally {
      setSavingRules(false);
    }
  };

  const openDispatchModal = useCallback(
    (prefillOfficerId = '', prefillProjectId = '') => {
      const targetProj =
        prefillProjectId ||
        (filterProject !== 'all' ? filterProject : '') ||
        selectedProjectId ||
        projects[0]?.id ||
        '';
      setAssignProjectId(targetProj);
      setAssignOfficerId(prefillOfficerId);
      setShowAssignModal(true);
    },
    [filterProject, selectedProjectId, projects]
  );

  const handleToggleMyFieldGps = async () => {
    try {
      setTogglingMyGps(true);
      if (mySession?.status === 'active') {
        await api.stopLocationSharingSession(mySession.id, 'Stopped from Field Verification Command');
        setMySession({ ...mySession, status: 'stopped', stopped_at: new Date().toISOString() });
        setBanner({ type: 'success', text: 'Your live field GPS broadcast has been stopped.' });
        await loadMonitorData();
        return;
      }

      const targetProjId = (filterProject !== 'all' ? filterProject : selectedProjectId) || null;
      const started = await api.startLocationSharingSession({
        projectId: targetProjId,
        consentGranted: true,
        consentStatement: 'Authorized field supervisor enabled live work-assignment location broadcast.',
      });
      setMySession(started.session);

      const pos = await detectDevicePosition({
        highAccuracyTimeoutMs: 5000,
        fallbackTimeoutMs: 6000,
        highAccuracyMaxAgeMs: 15000,
      });

      if (pos.status === 'ok') {
        await api.sendFieldLocationPing({
          sessionId: started.session.id,
          latitude: pos.lat,
          longitude: pos.lng,
          accuracyMeters: pos.accuracyMeters,
          altitudeMeters: pos.altitudeMeters,
          heading: pos.heading,
          speedMps: pos.speedMps,
          deviceCapturedAt: new Date(pos.timestamp).toISOString(),
          projectId: targetProjId,
        });
        if (pos.insideCounty) {
          setFlyToTarget({ lat: pos.lat, lng: pos.lng, zoom: 14 });
        }
        setBanner({
          type: 'success',
          text: `Live GPS broadcast active (${pos.lat.toFixed(4)}°, ${pos.lng.toFixed(4)}° · ±${Math.round(pos.accuracyMeters || 0)}m).`,
        });
      } else if (pos.status === 'denied') {
        await api.reportLocationPermissionDenied({
          sessionId: started.session.id,
          projectId: targetProjId,
          errorMessage: pos.message,
        });
        setBanner({ type: 'error', text: 'Location permission denied by browser. Enable GPS access to publish coordinates.' });
      } else {
        setBanner({
          type: 'success',
          text: 'Live work session activated. Waiting for device GPS coordinate fix.',
        });
      }
      await loadMonitorData();
    } catch (err: any) {
      setBanner({ type: 'error', text: err.message || 'Unable to toggle live GPS broadcast.' });
    } finally {
      setTogglingMyGps(false);
    }
  };

  const handleCreateAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetProjectId = assignProjectId || selectedProjectId;
    if (!targetProjectId || !assignOfficerId || !assignTitle.trim()) return;
    try {
      setSubmittingAssign(true);
      await api.createFieldAssignment({
        projectId: targetProjectId,
        officerUserId: assignOfficerId,
        engineerUserId: user?.role === 'engineer' ? user.id : undefined,
        assignmentTitle: assignTitle.trim(),
        assignmentNotes: assignNotes.trim() || undefined,
        geofenceRadiusMeters: radiusInput,
        requiredAccuracyMeters: accuracyInput,
      });
      setShowAssignModal(false);
      setAssignTitle('');
      setAssignNotes('');
      setSelectedProjectId(targetProjectId);
      setBanner({ type: 'success', text: 'Field inspection assignment dispatched and synced to live roster.' });
      await loadSitePanel(targetProjectId);
      await loadMonitorData();
    } catch (err: any) {
      setBanner({ type: 'error', text: err.message || 'Failed to create field assignment.' });
    } finally {
      setSubmittingAssign(false);
    }
  };

  const handleRaiseIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sitePanel?.project || !issueTitle.trim()) return;
    try {
      setSubmittingIssue(true);
      await api.createInfrastructureIssue({
        title: issueTitle.trim(),
        category: 'field_verification_defect',
        docketId: sitePanel.project.docket_id,
        subCounty: sitePanel.project.sub_county,
        ward: sitePanel.project.ward,
        priority: issuePriority,
        description: issueDesc.trim() || `Field verification issue flagged on ${sitePanel.project.project_code}`,
      });
      setShowIssueModal(false);
      setIssueTitle('');
      setIssueDesc('');
      setBanner({ type: 'success', text: 'Field issue raised and routed to county incident workflow.' });
    } catch (err: any) {
      setBanner({ type: 'error', text: err.message || 'Failed to raise field issue.' });
    } finally {
      setSubmittingIssue(false);
    }
  };

  const freshnessBadge = (state: string) => {
    switch (state) {
      case 'LIVE':
        return <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[11px] font-bold"><Radio className="w-3 h-3 animate-pulse" /> LIVE</span>;
      case 'LOW ACCURACY':
        return <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[11px] font-bold">LOW ACCURACY</span>;
      case 'STALE':
        return <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-orange-100 text-orange-800 text-[11px] font-bold">STALE</span>;
      case 'LOCATION PERMISSION DENIED':
        return <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-100 text-rose-800 text-[11px] font-bold">PERMISSION DENIED</span>;
      default:
        return <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[11px] font-bold">OFFLINE</span>;
    }
  };

  const geofenceBadge = (outcome?: string | null, dist?: number | null) => {
    const distLabel = dist != null ? ` (${dist < 1000 ? `${Math.round(dist)}m` : `${(dist / 1000).toFixed(2)}km`})` : '';
    switch (outcome) {
      case 'within_site_radius':
        return <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">Within Radius{distLabel}</span>;
      case 'outside_site_radius':
        return <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-bold">Outside Radius{distLabel}</span>;
      case 'low_accuracy':
        return <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">Low GPS Accuracy{distLabel}</span>;
      case 'location_unavailable':
        return <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-bold">Location Unavailable</span>;
      default:
        return <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold">Awaiting Check</span>;
    }
  };

  return (
    <div className="space-y-4">
      {/* Header Bar */}
      <div className="bg-white rounded-xl border border-[#DCE3DE] p-4 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-[#14532D]">
            <ShieldCheck className="w-4 h-4 text-[#D4A72C]" />
            <span>EMC 360 Field Verification &amp; Live GPS Command</span>
            <span className={`px-2 py-0.5 rounded text-[10px] ${isConnected ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>
              {isConnected ? 'SSE Live Stream Connected' : 'Polling Fallback'}
            </span>
          </div>
          <h1 className="text-lg font-bold text-slate-900 mt-0.5">
            Live Field Officer Monitoring &amp; Project Site Verification
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setViewMode('monitor')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold border cursor-pointer ${
              viewMode === 'monitor'
                ? 'bg-[#14532D] text-white border-[#14532D]'
                : 'bg-white text-slate-700 border-[#DCE3DE] hover:bg-slate-50'
            }`}
          >
            Live Map &amp; Field Team
          </button>
          <button
            type="button"
            onClick={() => setViewMode('site_panel')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold border cursor-pointer ${
              viewMode === 'site_panel'
                ? 'bg-[#14532D] text-white border-[#14532D]'
                : 'bg-white text-slate-700 border-[#DCE3DE] hover:bg-slate-50'
            }`}
          >
            Project Site Verification Panel
          </button>
          <button
            type="button"
            onClick={() => setViewMode('alerts')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold border flex items-center gap-1.5 cursor-pointer ${
              viewMode === 'alerts'
                ? 'bg-[#14532D] text-white border-[#14532D]'
                : 'bg-white text-slate-700 border-[#DCE3DE] hover:bg-slate-50'
            }`}
          >
            <Bell className={`w-3.5 h-3.5 ${viewMode === 'alerts' ? 'text-[#D4A72C]' : 'text-[#14532D]'}`} />
            <span>Monitoring Alerts &amp; Rules</span>
          </button>
          <button
            type="button"
            onClick={() => {
              loadMonitorData();
              if (selectedProjectId) loadSitePanel(selectedProjectId);
              if (viewMode === 'alerts') loadAlertsAndRules();
            }}
            className="px-3 py-2 rounded-lg text-xs font-semibold bg-emerald-50 hover:bg-emerald-100 text-[#14532D] border border-emerald-200 flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingMonitor || loadingAlerts ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          {hasRole('engineer', 'field_officer', 'field_inspector', 'project_manager') && (
            <button
              type="button"
              disabled={togglingMyGps}
              onClick={handleToggleMyFieldGps}
              className={`px-3 py-2 rounded-lg text-xs font-bold border flex items-center gap-1.5 cursor-pointer ${
                mySession?.status === 'active'
                  ? 'bg-rose-600 hover:bg-rose-700 text-white border-rose-700'
                  : 'bg-[#D4A72C] hover:bg-[#E0B742] text-[#05110A] border-[#B48A1E]'
              }`}
            >
              {mySession?.status === 'active' ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{mySession?.status === 'active' ? 'Stop My GPS' : 'Share My GPS'}</span>
            </button>
          )}
        </div>
      </div>

      {banner && (
        <div
          className={`rounded-xl p-3 text-xs flex items-center justify-between gap-2 border ${
            banner.type === 'success'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
              : 'bg-rose-50 border-rose-300 text-rose-900'
          }`}
        >
          <span>{banner.text}</span>
          <button type="button" onClick={() => setBanner(null)} className="font-bold underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
        {[
          { label: 'Authorized Team', value: summary.totalOfficers, tone: 'text-slate-900' },
          { label: 'LIVE GPS', value: summary.liveCount, tone: 'text-emerald-700' },
          { label: 'Within Radius', value: summary.withinSiteRadiusCount, tone: 'text-[#14532D]' },
          { label: 'LOW ACCURACY', value: summary.lowAccuracyCount, tone: 'text-amber-700' },
          { label: 'STALE', value: summary.staleCount, tone: 'text-orange-700' },
          { label: 'OFFLINE', value: summary.offlineCount, tone: 'text-slate-600' },
          { label: 'PERMISSION DENIED', value: summary.permissionDeniedCount, tone: 'text-rose-700' },
        ].map(kpi => (
          <div key={kpi.label} className="bg-white rounded-xl border border-[#DCE3DE] p-3">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{kpi.label}</div>
            <div className={`text-xl font-bold tabular-nums mt-1 ${kpi.tone}`}>{kpi.value}</div>
          </div>
        ))}
      </div>

      {/* VIEW 1: LIVE GIS MAP + LIVE FIELD OFFICER MONITORING TABLE */}
      {viewMode === 'monitor' && (
        <div className="space-y-4">
          {/* Filters Bar */}
          <div className="bg-white rounded-xl border border-[#DCE3DE] p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2.5 min-w-0 flex-1">
              {isCountyWide && (
                <select
                  value={filterDocket}
                  onChange={e => setFilterDocket(e.target.value)}
                  className="px-3 py-1.5 border border-[#DCE3DE] rounded-lg bg-[#F8FAF9] font-medium max-w-full"
                >
                  <option value="all">All County Dockets</option>
                  {dockets.map(d => (
                    <option key={d.id} value={d.id}>{d.name}</option>
                  ))}
                </select>
              )}

              <select
                value={filterProject}
                onChange={e => setFilterProject(e.target.value)}
                className="px-3 py-1.5 border border-[#DCE3DE] rounded-lg bg-[#F8FAF9] font-medium max-w-full sm:max-w-xs"
              >
                <option value="all">All Assigned Projects</option>
                {projects.map(p => (
                  <option key={p.id} value={p.id}>{p.project_code} — {p.title}</option>
                ))}
              </select>

              <select
                value={filterFreshness}
                onChange={e => setFilterFreshness(e.target.value)}
                className="px-3 py-1.5 border border-[#DCE3DE] rounded-lg bg-[#F8FAF9] font-medium max-w-full"
              >
                <option value="all">All Freshness States</option>
                <option value="LIVE">LIVE</option>
                <option value="LOW ACCURACY">LOW ACCURACY</option>
                <option value="STALE">STALE</option>
                <option value="OFFLINE">OFFLINE</option>
                <option value="LOCATION PERMISSION DENIED">LOCATION PERMISSION DENIED</option>
              </select>
            </div>

            {canDispatchAssignments && (
              <button
                type="button"
                onClick={() => openDispatchModal()}
                className="px-3.5 py-2 bg-[#14532D] hover:bg-[#166534] text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5 text-[#D4A72C]" />
                <span>Dispatch Field Officer</span>
              </button>
            )}
          </div>

          {/* Live GIS Map Canvas */}
          <div className="h-[300px] sm:h-[400px] lg:h-[460px] flex flex-col rounded-xl overflow-hidden border border-[#DCE3DE] shadow-xs relative">
            <CountyMap
              features={features}
              boundaries={boundaries}
              liveOfficers={liveOfficers}
              flyToLocation={flyToTarget}
              activeLayers={mapLayers}
              layerCounts={{ fieldTeam: liveOfficers.length }}
              onToggleLayer={key => setMapLayers(prev => ({ ...prev, [key]: !prev[key] }))}
              onVerifyProjectSite={pid => {
                setSelectedProjectId(pid);
                setViewMode('site_panel');
              }}
              onSelectOfficer={officer => {
                if (officer.projectId) {
                  setSelectedProjectId(officer.projectId);
                }
              }}
              loading={loadingMonitor}
            />
          </div>

          {/* Live Field Officer Monitoring Table (All Section C Columns) */}
          <div className="bg-white rounded-xl border border-[#DCE3DE] overflow-hidden shadow-2xs">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-[#14532D]">Live Field Officer &amp; Engineer Telemetry Ledger</h2>
                <p className="text-xs text-slate-500">
                  Real-time device location freshness, GPS accuracy, geofence distance, and latest inspection verification state.
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F8FAF9] border-b border-[#DCE3DE] text-[10px] uppercase font-bold text-[#52665A]">
                  <tr>
                    <th className="p-3">Officer &amp; Role</th>
                    <th className="p-3">Docket</th>
                    <th className="p-3">Project &amp; Assignment</th>
                    <th className="p-3">Latest GPS &amp; Accuracy</th>
                    <th className="p-3">Freshness &amp; Sharing</th>
                    <th className="p-3">Site Coords &amp; Distance</th>
                    <th className="p-3">Latest Inspection &amp; Verification</th>
                    <th className="p-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {liveOfficers.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="p-8 text-center text-slate-500">
                        No authorized field officers match the current filter.
                      </td>
                    </tr>
                  ) : (
                    liveOfficers.map(row => (
                      <tr key={row.officerId} className="hover:bg-emerald-50/30">
                        <td className="p-3">
                          <div className="font-bold text-slate-900">{row.officerName}</div>
                          <div className="text-[11px] text-slate-500 capitalize">
                            {row.officerRole.replace(/_/g, ' ')}
                          </div>
                        </td>
                        <td className="p-3 font-medium text-slate-700">
                          {row.docketAbbreviation || row.docketName || '—'}
                        </td>
                        <td className="p-3 max-w-[220px]">
                          <div className="font-semibold text-[#14532D] truncate">
                            {row.projectCode ? `${row.projectCode} · ` : ''}{row.projectTitle || 'Unassigned'}
                          </div>
                          {row.assignmentTitle && (
                            <div className="text-[11px] text-slate-500 truncate">{row.assignmentTitle}</div>
                          )}
                        </td>
                        <td className="p-3 tabular-nums">
                          {row.latestLat !== null && row.latestLng !== null ? (
                            <>
                              <div className="font-mono text-[11px] text-slate-800">
                                {row.latestLat.toFixed(5)}°, {row.latestLng.toFixed(5)}°
                              </div>
                              <div className="text-[10px] text-slate-500">
                                Accuracy: {row.accuracyMeters !== null ? `±${Math.round(row.accuracyMeters)}m` : 'N/A'}
                                {row.isOfflineCapture ? ' · Offline Sync' : ''}
                              </div>
                              {row.deviceCapturedAt && (
                                <div className="text-[10px] text-slate-400">
                                  {new Date(row.deviceCapturedAt).toLocaleString()}
                                </div>
                              )}
                            </>
                          ) : (
                            <span className="text-slate-400">No GPS telemetry</span>
                          )}
                        </td>
                        <td className="p-3 space-y-1">
                          <div>{freshnessBadge(row.freshnessState)}</div>
                          <div className="text-[10px] text-slate-500 capitalize">
                            Sharing: {row.sessionStatus.replace(/_/g, ' ')}
                          </div>
                        </td>
                        <td className="p-3 tabular-nums">
                          <div className="font-bold text-slate-800">{row.distanceLabel}</div>
                          <div className="mt-0.5">{geofenceBadge(row.geofenceOutcome, row.distanceToSiteMeters)}</div>
                          {row.projectSiteLat != null && row.projectSiteLng != null && (
                            <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                              Site: {Number(row.projectSiteLat).toFixed(4)}°, {Number(row.projectSiteLng).toFixed(4)}°
                            </div>
                          )}
                        </td>
                        <td className="p-3">
                          {row.latestInspection ? (
                            <div className="space-y-0.5">
                              <div className="font-semibold text-slate-800 capitalize">
                                {row.latestInspection.status} ({row.latestInspection.inspection_date})
                              </div>
                              <div className="text-[10px] uppercase font-bold text-[#14532D]">
                                {String(row.verificationStatus).replace(/_/g, ' ')}
                              </div>
                            </div>
                          ) : (
                            <span className="text-slate-400">No inspections yet</span>
                          )}
                        </td>
                        <td className="p-3 text-right">
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            {(row.latestLat != null && row.latestLng != null) ||
                            (row.projectSiteLat != null && row.projectSiteLng != null) ? (
                              <button
                                type="button"
                                onClick={() => {
                                  const lat = row.latestLat != null ? Number(row.latestLat) : Number(row.projectSiteLat);
                                  const lng = row.latestLng != null ? Number(row.latestLng) : Number(row.projectSiteLng);
                                  setMapLayers(prev => ({ ...prev, fieldTeam: true }));
                                  setFlyToTarget({ lat, lng, zoom: 14 });
                                }}
                                className="px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-[#14532D] border border-emerald-200 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Crosshair className="w-3 h-3" />
                                <span>Locate</span>
                              </button>
                            ) : null}

                            {canDispatchAssignments && (
                              <button
                                type="button"
                                onClick={() => openDispatchModal(row.officerId, row.projectId || '')}
                                className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-[11px] font-bold cursor-pointer"
                              >
                                Assign
                              </button>
                            )}

                            {row.projectId && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedProjectId(row.projectId!);
                                  setViewMode('site_panel');
                                }}
                                className="px-2.5 py-1.5 bg-[#14532D] hover:bg-[#166534] text-white rounded-lg text-[11px] font-bold cursor-pointer"
                              >
                                Verify Site
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 2: PROJECT SITE VERIFICATION PANEL */}
      {viewMode === 'site_panel' && (
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-[#DCE3DE] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex-1">
              <label className="block text-[11px] font-bold uppercase text-[#52665A] mb-1">
                Select Project for Site Verification
              </label>
              <select
                value={selectedProjectId}
                onChange={e => setSelectedProjectId(e.target.value)}
                className="w-full px-3 py-2 border border-[#DCE3DE] rounded-lg text-sm font-semibold text-[#14532D] bg-[#F8FAF9]"
              >
                {projects.map(p => (
                  <option key={p.id} value={p.id}>
                    {p.project_code} — {p.title} ({p.ward} Ward)
                  </option>
                ))}
              </select>
            </div>

            {sitePanel?.project && (
              <div className="flex flex-wrap items-center gap-2 pt-2 sm:pt-5">
                <button
                  type="button"
                  onClick={() => openDispatchModal('', sitePanel.project.id)}
                  className="px-3.5 py-2 bg-[#14532D] hover:bg-[#166534] text-white rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5 text-[#D4A72C]" />
                  <span>Assign Follow-Up Inspection</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowIssueModal(true)}
                  className="px-3.5 py-2 bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Wrench className="w-3.5 h-3.5" />
                  <span>Raise Field Issue</span>
                </button>
                {onNavigateToProject && (
                  <button
                    type="button"
                    onClick={() => onNavigateToProject(sitePanel.project.id)}
                    className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-bold cursor-pointer"
                  >
                    Open Project File
                  </button>
                )}
              </div>
            )}
          </div>

          {loadingPanel ? (
            <div className="bg-white rounded-xl border border-[#DCE3DE] p-8 text-center text-xs text-slate-500">
              Loading project site verification telemetry...
            </div>
          ) : !sitePanel ? (
            <div className="bg-white rounded-xl border border-[#DCE3DE] p-8 text-center text-xs text-slate-500">
              Select a project to inspect field verification telemetry and submissions.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* Left Column: Project Geofence Settings & Officers on Site */}
              <div className="space-y-4">
                <form
                  onSubmit={handleSaveGeofence}
                  className="bg-white rounded-xl border border-[#DCE3DE] p-4 space-y-3 text-xs"
                >
                  <div className="flex items-center gap-2 font-bold text-[#14532D] text-sm">
                    <Sliders className="w-4 h-4 text-[#D4A72C]" />
                    <span>Geofence &amp; Accuracy Settings</span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Default is 150m site radius and ±50m GPS accuracy. Increase to 500m+ for linear road or water pipeline corridors.
                  </p>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Geofence Radius (meters)</label>
                    <input
                      type="number"
                      min={25}
                      max={25000}
                      value={radiusInput}
                      onChange={e => setRadiusInput(Number(e.target.value))}
                      className="w-full px-3 py-2 border border-[#DCE3DE] rounded-lg tabular-nums"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Max GPS Accuracy Tolerance (±meters)</label>
                    <input
                      type="number"
                      min={5}
                      max={500}
                      value={accuracyInput}
                      onChange={e => setAccuracyInput(Number(e.target.value))}
                      className="w-full px-3 py-2 border border-[#DCE3DE] rounded-lg tabular-nums"
                    />
                  </div>

                  {canVerifySubmissions && (
                    <button
                      type="submit"
                      disabled={savingGeofence}
                      className="w-full py-2 bg-[#14532D] hover:bg-[#166534] text-white rounded-lg font-bold cursor-pointer"
                    >
                      {savingGeofence ? 'Saving Policy...' : 'Update Site Geofence'}
                    </button>
                  )}
                </form>

                {/* Officers Assigned to Project */}
                <div className="bg-white rounded-xl border border-[#DCE3DE] p-4 space-y-3 text-xs">
                  <div className="flex items-center gap-2 font-bold text-[#14532D] text-sm">
                    <Users className="w-4 h-4 text-[#D4A72C]" />
                    <span>Officers on Project ({sitePanel.officersOnProject.length})</span>
                  </div>
                  {sitePanel.officersOnProject.length === 0 ? (
                    <p className="text-slate-500">No field officers currently linked to this project.</p>
                  ) : (
                    <div className="space-y-2">
                      {sitePanel.officersOnProject.map(off => (
                        <div key={off.officerId} className="p-2.5 rounded-lg border border-slate-200 bg-[#F8FAF9] space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-slate-900">{off.officerName}</span>
                            {freshnessBadge(off.freshnessState)}
                          </div>
                          <div className="text-[11px] text-slate-600 tabular-nums">
                            Distance: <strong>{off.distanceLabel}</strong> · Accuracy:{' '}
                            {off.accuracyMeters != null ? `±${Math.round(off.accuracyMeters)}m` : 'N/A'}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Recent Site Check-Ins Audit Log */}
                <div className="bg-white rounded-xl border border-[#DCE3DE] p-4 space-y-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-bold text-[#14532D] text-sm">
                      <MapPin className="w-4 h-4 text-[#D4A72C]" />
                      <span>Site Check-Ins ({sitePanel.recentCheckins?.length || 0})</span>
                    </div>
                  </div>
                  {!sitePanel.recentCheckins || sitePanel.recentCheckins.length === 0 ? (
                    <p className="text-slate-500">No officer check-ins recorded on this project yet.</p>
                  ) : (
                    <div className="space-y-2 max-h-64 overflow-y-auto">
                      {sitePanel.recentCheckins.map(chk => (
                        <div key={chk.id} className="p-2.5 rounded-lg border border-slate-200 bg-[#F8FAF9] space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-slate-900">
                              {chk.officer_name} ({chk.checkin_type === 'check_out' ? 'Out' : 'In'})
                            </span>
                            <span
                              className={`text-[10px] font-bold ${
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
                            {new Date(chk.device_captured_at || chk.server_received_at).toLocaleString()}
                            {chk.distance_to_site_meters != null ? ` · ${Math.round(chk.distance_to_site_meters)}m` : ''}
                            {chk.accuracy_meters != null ? ` · ±${Math.round(chk.accuracy_meters)}m` : ''}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Right 2 Columns: Inspections, Progress Comparison & Photos */}
              <div className="lg:col-span-2 space-y-4">
                {/* Progress Submissions (Previous vs Current) */}
                <div className="bg-white rounded-xl border border-[#DCE3DE] p-4 space-y-3 text-xs">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <h3 className="text-sm font-bold text-[#14532D]">
                      Field Progress Comparison ({sitePanel.project.verified_progress_percentage ?? 0}% Verified vs {sitePanel.project.progress_percentage}% Latest Field)
                    </h3>
                  </div>

                  {sitePanel.progressUpdates.length === 0 ? (
                    <p className="text-slate-500 py-3">No progress reports submitted yet.</p>
                  ) : (
                    <div className="space-y-2.5">
                      {sitePanel.progressUpdates.map(upd => (
                        <div key={upd.id} className="p-3 rounded-lg border border-slate-200 bg-[#F8FAF9] space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <span className="font-bold text-slate-900">{upd.reported_by_name}</span>
                              <span className="ml-2 font-bold text-[#14532D] tabular-nums">
                                {upd.previous_progress_percentage ?? 0}% → {upd.progress_percentage}%
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {geofenceBadge(upd.geofence_outcome, upd.distance_from_site_meters)}
                              {upd.is_offline_submission ? (
                                <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">Offline Capture</span>
                              ) : null}
                              <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-800 text-[10px] font-bold uppercase">
                                {String(upd.verification_status || 'awaiting_verification').replace(/_/g, ' ')}
                              </span>
                            </div>
                          </div>
                          <p className="text-slate-700">{upd.work_completed}</p>
                          {upd.challenges && (
                            <p className="text-amber-800 bg-amber-50 p-2 rounded border border-amber-200">
                              <strong>Challenges:</strong> {upd.challenges}
                            </p>
                          )}
                          {canVerifySubmissions && (
                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => setVerifyTarget({ type: 'progress', id: upd.id, label: `Progress ${upd.progress_percentage}% by ${upd.reported_by_name}`, decision: 'verified' })}
                                className="px-2.5 py-1 bg-emerald-700 hover:bg-emerald-800 text-white rounded font-bold cursor-pointer"
                              >
                                Verify
                              </button>
                              <button
                                type="button"
                                onClick={() => setVerifyTarget({ type: 'progress', id: upd.id, label: `Progress ${upd.progress_percentage}%`, decision: 'evidence_requested' })}
                                className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded font-bold cursor-pointer"
                              >
                                Request Evidence
                              </button>
                              <button
                                type="button"
                                onClick={() => setVerifyTarget({ type: 'progress', id: upd.id, label: `Progress ${upd.progress_percentage}%`, decision: 'rejected' })}
                                className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded font-bold cursor-pointer"
                              >
                                Reject
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Inspections Verification Queue */}
                <div className="bg-white rounded-xl border border-[#DCE3DE] p-4 space-y-3 text-xs">
                  <div className="flex items-center gap-2 font-bold text-[#14532D] text-sm border-b border-slate-100 pb-2">
                    <ClipboardCheck className="w-4 h-4 text-[#D4A72C]" />
                    <span>Site Inspections &amp; Geofence Outcomes ({sitePanel.inspections.length})</span>
                  </div>

                  {sitePanel.inspections.length === 0 ? (
                    <p className="text-slate-500 py-3">No field inspections submitted yet.</p>
                  ) : (
                    <div className="space-y-2.5">
                      {sitePanel.inspections.map(insp => (
                        <div key={insp.id} className="p-3 rounded-lg border border-slate-200 bg-[#F8FAF9] space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <span className="font-bold text-slate-900">{insp.inspector_name}</span>
                              <span className="ml-2 text-slate-600">
                                {insp.inspection_date} · Rating {insp.workmanship_rating}/5 ({insp.status})
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {geofenceBadge(insp.geofence_outcome, insp.distance_from_site_meters)}
                              <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-800 text-[10px] font-bold uppercase">
                                {String(insp.verification_status || 'awaiting_verification').replace(/_/g, ' ')}
                              </span>
                            </div>
                          </div>
                          <p className="text-slate-700">{insp.recommendation}</p>
                          {insp.snags_identified && (
                            <p className="text-rose-800 bg-rose-50 p-2 rounded border border-rose-200">
                              <strong>Snags:</strong> {insp.snags_identified}
                            </p>
                          )}
                          {canVerifySubmissions && (
                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => setVerifyTarget({ type: 'inspection', id: insp.id, label: `Inspection by ${insp.inspector_name}`, decision: 'verified' })}
                                className="px-2.5 py-1 bg-emerald-700 hover:bg-emerald-800 text-white rounded font-bold cursor-pointer"
                              >
                                Verify
                              </button>
                              <button
                                type="button"
                                onClick={() => setVerifyTarget({ type: 'inspection', id: insp.id, label: `Inspection by ${insp.inspector_name}`, decision: 'evidence_requested' })}
                                className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded font-bold cursor-pointer"
                              >
                                Request Evidence
                              </button>
                              <button
                                type="button"
                                onClick={() => setVerifyTarget({ type: 'inspection', id: insp.id, label: `Inspection by ${insp.inspector_name}`, decision: 'rejected' })}
                                className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded font-bold cursor-pointer"
                              >
                                Reject
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Geotagged Site Photographs */}
                <div className="bg-white rounded-xl border border-[#DCE3DE] p-4 space-y-3 text-xs">
                  <div className="flex items-center gap-2 font-bold text-[#14532D] text-sm border-b border-slate-100 pb-2">
                    <Camera className="w-4 h-4 text-[#D4A72C]" />
                    <span>Geotagged Site Photographs ({sitePanel.photos.length})</span>
                  </div>

                  {sitePanel.photos.length === 0 ? (
                    <p className="text-slate-500 py-3">No site photographs uploaded yet.</p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {sitePanel.photos.map(ph => {
                        let deviceMeta: any = null;
                        let systemMeta: any = null;
                        try {
                          if (ph.device_metadata_json) deviceMeta = JSON.parse(ph.device_metadata_json);
                        } catch {}
                        try {
                          if (ph.system_metadata_json) systemMeta = JSON.parse(ph.system_metadata_json);
                        } catch {}
                        const categoryLabel = ph.photo_category
                          ? ph.photo_category.replace(/_/g, ' ')
                          : 'site evidence';
                        return (
                          <div key={ph.id} className="rounded-lg border border-slate-200 overflow-hidden bg-[#F8FAF9]">
                            <img src={ph.photo_url} alt={ph.caption} className="w-full h-40 object-cover bg-slate-900" />
                            <div className="p-2.5 space-y-1.5">
                              <div className="flex items-start justify-between gap-2">
                                <div className="font-bold text-slate-900">{ph.caption}</div>
                                <span className="text-[10px] font-semibold uppercase text-[#14532D] shrink-0">
                                  {categoryLabel}
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                {geofenceBadge(ph.geofence_outcome, ph.distance_from_site_meters)}
                                <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-800 text-[10px] font-bold uppercase">
                                  {String(ph.verification_status || 'awaiting_verification').replace(/_/g, ' ')}
                                </span>
                              </div>
                              {ph.verification_status !== 'verified' && (
                                <p className="text-[10px] font-semibold text-amber-800">
                                  Uploaded photo — awaiting Engineer review
                                </p>
                              )}
                              <div className="text-[10px] text-slate-500 tabular-nums">
                                By {ph.submitter_name} ·{' '}
                                {ph.latitude != null && ph.longitude != null
                                  ? `${Number(ph.latitude).toFixed(5)}°, ${Number(ph.longitude).toFixed(5)}°`
                                  : 'No GPS'}
                              </div>
                              {(deviceMeta || systemMeta) && (
                                <div className="text-[10px] text-slate-500 tabular-nums">
                                  {deviceMeta?.capturedAt && `Device: ${new Date(deviceMeta.capturedAt).toLocaleString()}`}
                                  {systemMeta?.originalFileSizeBytes
                                    ? ` · ${Math.round(Number(systemMeta.originalFileSizeBytes) / 1024)} KB`
                                    : ''}
                                </div>
                              )}
                              {canVerifySubmissions && (
                                <div className="flex items-center gap-1.5 pt-1">
                                  <button
                                    type="button"
                                    onClick={() => setVerifyTarget({ type: 'photo', id: ph.id, label: ph.caption, decision: 'verified' })}
                                    className="px-2 py-1 bg-emerald-700 text-white rounded text-[11px] font-bold cursor-pointer"
                                  >
                                    Verify
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setVerifyTarget({ type: 'photo', id: ph.id, label: ph.caption, decision: 'evidence_requested' })}
                                    className="px-2 py-1 bg-amber-600 text-white rounded text-[11px] font-bold cursor-pointer"
                                  >
                                    Request Evidence
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setVerifyTarget({ type: 'photo', id: ph.id, label: ph.caption, decision: 'rejected' })}
                                    className="px-2 py-1 bg-rose-600 text-white rounded text-[11px] font-bold cursor-pointer"
                                  >
                                    Reject
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Project Milestone Engineer Verification */}
                <div className="bg-white rounded-xl border border-[#DCE3DE] p-4 space-y-3 text-xs">
                  <div className="flex items-center gap-2 font-bold text-[#14532D] text-sm border-b border-slate-100 pb-2">
                    <ListChecks className="w-4 h-4 text-[#D4A72C]" />
                    <span>Project Milestones Verification ({sitePanel.milestones?.length || 0})</span>
                  </div>
                  {!sitePanel.milestones || sitePanel.milestones.length === 0 ? (
                    <p className="text-slate-500 py-3">No milestones defined for this project yet.</p>
                  ) : (
                    <div className="space-y-2.5">
                      {sitePanel.milestones.map(ms => (
                        <div key={ms.id} className="p-3 rounded-lg border border-slate-200 bg-[#F8FAF9] space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold text-slate-900">{ms.title}</span>
                            <div className="flex items-center gap-1.5 tabular-nums">
                              <span className="text-[11px] text-slate-600">Due: {ms.due_date}</span>
                              <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-800 text-[10px] font-bold uppercase">
                                {String(ms.verification_status || 'awaiting_verification').replace(/_/g, ' ')}
                              </span>
                            </div>
                          </div>
                          <div className="text-[11px] text-slate-600 tabular-nums">
                            Status: <strong className="capitalize">{ms.status.replace(/_/g, ' ')}</strong> · Weight: {ms.weight_percentage}%
                          </div>
                          {canVerifySubmissions && (
                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => setVerifyTarget({ type: 'milestone', id: ms.id, label: `Milestone: ${ms.title}`, decision: 'verified' })}
                                className="px-2.5 py-1 bg-emerald-700 hover:bg-emerald-800 text-white rounded font-bold cursor-pointer"
                              >
                                Verify
                              </button>
                              <button
                                type="button"
                                onClick={() => setVerifyTarget({ type: 'milestone', id: ms.id, label: `Milestone: ${ms.title}`, decision: 'evidence_requested' })}
                                className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded font-bold cursor-pointer"
                              >
                                Request Evidence
                              </button>
                              <button
                                type="button"
                                onClick={() => setVerifyTarget({ type: 'milestone', id: ms.id, label: `Milestone: ${ms.title}`, decision: 'rejected' })}
                                className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded font-bold cursor-pointer"
                              >
                                Reject
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* VIEW 3: MONITORING ALERTS & THRESHOLD RULES */}
      {viewMode === 'alerts' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 bg-white rounded-xl border border-[#DCE3DE] p-4 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-sm font-bold text-[#14532D] flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-[#D4A72C]" />
                  <span>Automated Field Monitoring Alerts ({monitoringAlerts.length})</span>
                </h2>
                <p className="text-[11px] text-slate-500">
                  Evaluated from project deadlines, overdue milestones, uninspected projects, unresolved defects, and reported-vs-verified gaps.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={alertStatusFilter}
                  onChange={e => setAlertStatusFilter(e.target.value)}
                  className="px-2.5 py-1.5 border border-[#DCE3DE] rounded-lg bg-[#F8FAF9] font-medium"
                >
                  <option value="all">All Alert Statuses</option>
                  <option value="open">Open Alerts</option>
                  <option value="acknowledged">Acknowledged</option>
                  <option value="under_review">Under Review</option>
                  <option value="resolved">Resolved</option>
                  <option value="dismissed">Dismissed</option>
                </select>
                {canVerifySubmissions && (
                  <button
                    type="button"
                    disabled={evaluatingAlerts}
                    onClick={handleEvaluateMonitoringRules}
                    className="px-3 py-1.5 bg-[#14532D] hover:bg-[#166534] text-white rounded-lg font-bold cursor-pointer disabled:opacity-50"
                  >
                    {evaluatingAlerts ? 'Evaluating...' : 'Run Alert Evaluation'}
                  </button>
                )}
              </div>
            </div>

            {loadingAlerts ? (
              <p className="text-slate-500 py-8 text-center">Loading monitoring alerts...</p>
            ) : monitoringAlerts.length === 0 ? (
              <p className="text-slate-500 py-8 text-center">No monitoring alerts match this status filter.</p>
            ) : (
              <div className="space-y-2.5">
                {monitoringAlerts.map(alert => (
                  <div key={alert.id} className="p-3 rounded-lg border border-slate-200 bg-[#F8FAF9] space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            alert.severity === 'critical'
                              ? 'bg-rose-100 text-rose-800'
                              : alert.severity === 'high'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-sky-100 text-sky-800'
                          }`}
                        >
                          {alert.severity}
                        </span>
                        <span className="font-mono text-[10px] uppercase text-slate-600">
                          {alert.rule_type.replace(/_/g, ' ')}
                        </span>
                        {alert.metric_value && (
                          <span className="text-[11px] font-bold tabular-nums text-[#14532D]">
                            {alert.metric_value}
                          </span>
                        )}
                      </div>
                      <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-800 text-[10px] font-bold uppercase">
                        {alert.status.replace(/_/g, ' ')}
                      </span>
                    </div>

                    <div className="font-bold text-slate-900">{alert.title}</div>
                    <p className="text-slate-600">{alert.detail}</p>
                    <div className="text-[11px] text-slate-500 flex flex-wrap items-center justify-between gap-2 pt-1">
                      <span>
                        {alert.project_code} · {alert.project_title} ({alert.sub_county})
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedProjectId(alert.project_id);
                            setViewMode('site_panel');
                          }}
                          className="px-2 py-1 bg-white border border-slate-300 text-[#14532D] rounded font-bold cursor-pointer"
                        >
                          Inspect Site
                        </button>
                        {canVerifySubmissions && alert.status !== 'resolved' && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleReviewMonitoringAlert(alert.id, 'acknowledged')}
                              className="px-2 py-1 bg-slate-700 text-white rounded font-bold cursor-pointer"
                            >
                              Acknowledge
                            </button>
                            <button
                              type="button"
                              onClick={() => handleReviewMonitoringAlert(alert.id, 'under_review')}
                              className="px-2 py-1 bg-amber-600 text-white rounded font-bold cursor-pointer"
                            >
                              Under Review
                            </button>
                            <button
                              type="button"
                              onClick={() => handleReviewMonitoringAlert(alert.id, 'resolved')}
                              className="px-2 py-1 bg-emerald-700 text-white rounded font-bold cursor-pointer"
                            >
                              Resolve
                            </button>
                            <button
                              type="button"
                              onClick={() => handleReviewMonitoringAlert(alert.id, 'dismissed')}
                              className="px-2 py-1 bg-slate-200 text-slate-700 rounded font-bold cursor-pointer"
                            >
                              Dismiss
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Thresholds & Retention Rules Form */}
          <form onSubmit={handleSaveMonitoringRules} className="bg-white rounded-xl border border-[#DCE3DE] p-4 space-y-3 text-xs h-fit">
            <div className="flex items-center gap-2 font-bold text-[#14532D] text-sm border-b border-slate-100 pb-2">
              <Sliders className="w-4 h-4 text-[#D4A72C]" />
              <span>Alert Thresholds &amp; Retention</span>
            </div>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              Missed officer GPS check-ins raise monitoring alerts only — projects are never automatically marked stalled without Engineer or Executive human review.
            </p>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Missing Inspection Threshold (days)</label>
              <input
                type="number"
                min={1}
                max={365}
                value={ruleOverdueDays}
                onChange={e => setRuleOverdueDays(Number(e.target.value))}
                className="w-full px-3 py-2 border border-[#DCE3DE] rounded-lg tabular-nums"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Reported vs Verified Gap Alert (%)</label>
              <input
                type="number"
                min={5}
                max={100}
                value={ruleDiscrepancyPct}
                onChange={e => setRuleDiscrepancyPct(Number(e.target.value))}
                className="w-full px-3 py-2 border border-[#DCE3DE] rounded-lg tabular-nums"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Upcoming Deadline Window (days)</label>
              <input
                type="number"
                min={1}
                max={180}
                value={ruleUpcomingDays}
                onChange={e => setRuleUpcomingDays(Number(e.target.value))}
                className="w-full px-3 py-2 border border-[#DCE3DE] rounded-lg tabular-nums"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Evidence Retention (days)</label>
                <input
                  type="number"
                  min={30}
                  max={3650}
                  value={ruleEvidenceRetentionDays}
                  onChange={e => setRuleEvidenceRetentionDays(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-[#DCE3DE] rounded-lg tabular-nums"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">GPS Trail Retention (days)</label>
                <input
                  type="number"
                  min={30}
                  max={3650}
                  value={ruleLocationRetentionDays}
                  onChange={e => setRuleLocationRetentionDays(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-[#DCE3DE] rounded-lg tabular-nums"
                />
              </div>
            </div>
            <label className="flex items-start gap-2 pt-1 cursor-pointer">
              <input
                type="checkbox"
                checked={ruleHumanReviewForStalled}
                onChange={e => setRuleHumanReviewForStalled(e.target.checked)}
                className="mt-0.5 accent-[#14532D]"
              />
              <span className="text-[11px] text-slate-700">
                Require human Engineer / CECM review before flagging any project stalled
              </span>
            </label>
            {monitoringRules?.updated_by_name && (
              <p className="text-[10px] text-slate-500">
                Last updated by {monitoringRules.updated_by_name}
              </p>
            )}
            {canVerifySubmissions && (
              <button
                type="submit"
                disabled={savingRules}
                className="w-full py-2 bg-[#14532D] hover:bg-[#166534] text-white rounded-lg font-bold cursor-pointer disabled:opacity-50"
              >
                {savingRules ? 'Saving Rules...' : 'Save Monitoring Policy'}
              </button>
            )}
          </form>
        </div>
      )}

      {/* Verification Confirmation Modal */}
      {verifyTarget && (
        <div className="fixed inset-0 z-[10000] bg-black/75 flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitVerification}
            className="bg-white rounded-xl border border-[#DCE3DE] max-w-md w-full p-5 space-y-3 text-xs shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <h3 className="text-sm font-bold text-[#14532D] capitalize">
              {verifyTarget.decision.replace(/_/g, ' ')}: {verifyTarget.label}
            </h3>
            <p className="text-slate-600">
              {verifyTarget.decision === 'verified'
                ? 'Confirm verification of this submission. Note: GPS proximity verification never auto-completes the project.'
                : 'Provide clear technical instructions explaining what must be corrected or resubmitted.'}
            </p>
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Verification Decision Notes {verifyTarget.decision !== 'verified' ? '*' : ''}
              </label>
              <textarea
                required={verifyTarget.decision !== 'verified'}
                rows={2}
                value={verifyNotes}
                onChange={e => setVerifyNotes(e.target.value)}
                placeholder="Verification notes or evidence request..."
                className="w-full px-3 py-2 border border-[#DCE3DE] rounded-lg"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Engineer Technical Observations (Optional)
              </label>
              <textarea
                rows={2}
                value={engineerObservations}
                onChange={e => setEngineerObservations(e.target.value)}
                placeholder="Structural, material, or measurement verification notes..."
                className="w-full px-3 py-2 border border-[#DCE3DE] rounded-lg"
              />
            </div>

            {verifyTarget.type !== 'photo' && (
              <div className="pt-1 border-t border-slate-100 space-y-2">
                <label className="flex items-center gap-2 font-bold text-[#14532D] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={createCorrectiveAction}
                    onChange={e => setCreateCorrectiveAction(e.target.checked)}
                    className="accent-[#14532D]"
                  />
                  <span>Create Corrective Action / Defect Order</span>
                </label>

                {createCorrectiveAction && (
                  <div className="space-y-2 p-2.5 rounded-lg bg-[#F8FAF9] border border-[#DCE3DE]">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Defect / Non-Compliance Finding *</label>
                      <input
                        required
                        type="text"
                        value={defectFinding}
                        onChange={e => setDefectFinding(e.target.value)}
                        placeholder="e.g., Inadequate concrete curing on headwall"
                        className="w-full px-2.5 py-1.5 border border-[#DCE3DE] rounded bg-white"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Required Remediation Action *</label>
                      <input
                        required
                        type="text"
                        value={actionRequired}
                        onChange={e => setActionRequired(e.target.value)}
                        placeholder="e.g., Apply curing compound & submit test cube report"
                        className="w-full px-2.5 py-1.5 border border-[#DCE3DE] rounded bg-white"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Target Due Date</label>
                      <input
                        type="date"
                        value={correctiveDueDate}
                        onChange={e => setCorrectiveDueDate(e.target.value)}
                        className="w-full px-2.5 py-1.5 border border-[#DCE3DE] rounded bg-white"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setVerifyTarget(null);
                  setCreateCorrectiveAction(false);
                }}
                className="px-4 py-2 rounded-lg border border-slate-300 font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingVerify}
                className="px-4 py-2 rounded-lg bg-[#14532D] text-white font-bold cursor-pointer"
              >
                {submittingVerify ? 'Saving...' : 'Confirm Decision'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Assign Follow-up Inspection Modal */}
      {showAssignModal && (
        <div className="fixed inset-0 z-[10000] bg-black/75 flex items-end sm:items-center justify-center p-2 sm:p-4">
          <form
            onSubmit={handleCreateAssignment}
            className="bg-white rounded-xl border border-[#DCE3DE] max-w-md w-full p-4 sm:p-5 space-y-3 text-xs shadow-2xl max-h-[90dvh] overflow-y-auto"
          >
            <h3 className="text-sm font-bold text-[#14532D]">Dispatch Field Officer / Follow-Up Inspection</h3>
            <div>
              <label className="block font-bold mb-1">Target Project *</label>
              <select
                required
                value={assignProjectId}
                onChange={e => setAssignProjectId(e.target.value)}
                className="w-full px-3 py-2 border border-[#DCE3DE] rounded-lg bg-[#F8FAF9]"
              >
                <option value="">Select county project...</option>
                {projects.map(p => (
                  <option key={p.id} value={p.id}>
                    {p.project_code} — {p.title} ({p.ward} Ward)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold mb-1">Target Field Officer *</label>
              <select
                required
                value={assignOfficerId}
                onChange={e => setAssignOfficerId(e.target.value)}
                className="w-full px-3 py-2 border border-[#DCE3DE] rounded-lg bg-[#F8FAF9]"
              >
                <option value="">Select authorized officer...</option>
                {docketUsers.map(u => (
                  <option key={u.id} value={u.id}>
                    {u.full_name} ({u.role.replace(/_/g, ' ')})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold mb-1">Assignment Title *</label>
              <input
                required
                type="text"
                value={assignTitle}
                onChange={e => setAssignTitle(e.target.value)}
                placeholder="e.g., Culvert Wingwall Re-inspection"
                className="w-full px-3 py-2 border border-[#DCE3DE] rounded-lg"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">Instructions</label>
              <textarea
                rows={2}
                value={assignNotes}
                onChange={e => setAssignNotes(e.target.value)}
                className="w-full px-3 py-2 border border-[#DCE3DE] rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAssignModal(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingAssign}
                className="px-4 py-2 rounded-lg bg-[#14532D] text-white font-bold cursor-pointer"
              >
                {submittingAssign ? 'Assigning...' : 'Dispatch Assignment'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Raise Field Issue Modal */}
      {showIssueModal && (
        <div className="fixed inset-0 z-[10000] bg-black/75 flex items-end sm:items-center justify-center p-2 sm:p-4">
          <form
            onSubmit={handleRaiseIssue}
            className="bg-white rounded-xl border border-[#DCE3DE] max-w-md w-full p-4 sm:p-5 space-y-3 text-xs shadow-2xl max-h-[90dvh] overflow-y-auto"
          >
            <h3 className="text-sm font-bold text-rose-800">Raise Field Verification Issue</h3>
            <div>
              <label className="block font-bold mb-1">Issue Title *</label>
              <input
                required
                type="text"
                value={issueTitle}
                onChange={e => setIssueTitle(e.target.value)}
                placeholder="e.g., Concrete curing non-compliance at abutment"
                className="w-full px-3 py-2 border border-[#DCE3DE] rounded-lg"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">Priority</label>
              <select
                value={issuePriority}
                onChange={e => setIssuePriority(e.target.value as any)}
                className="w-full px-3 py-2 border border-[#DCE3DE] rounded-lg"
              >
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="emergency">Emergency</option>
              </select>
            </div>
            <div>
              <label className="block font-bold mb-1">Technical Details</label>
              <textarea
                rows={3}
                value={issueDesc}
                onChange={e => setIssueDesc(e.target.value)}
                className="w-full px-3 py-2 border border-[#DCE3DE] rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowIssueModal(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingIssue}
                className="px-4 py-2 rounded-lg bg-rose-700 text-white font-bold cursor-pointer"
              >
                {submittingIssue ? 'Raising...' : 'Raise Field Issue'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
