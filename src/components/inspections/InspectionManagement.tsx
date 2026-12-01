import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../lib/api';
import type { Inspection, Project, User, FieldSyncQueueItem, FieldSyncHistoryRecord } from '../../types';
import { StatusBadge } from '../common/StatusBadge';
import { EmptyState } from '../common/EmptyState';
import { autoPickCountyLocation } from '../../lib/locationAutoPick';
import {
  ClipboardCheck,
  PlusCircle,
  Star,
  AlertTriangle,
  MapPin,
  X,
  CheckCircle2,
  Filter,
  Compass,
  Camera,
  CloudUpload,
  Wifi,
  WifiOff,
  AlertCircle,
} from 'lucide-react';

const OFFLINE_QUEUE_KEY = 'emc360_field_sync_queue';

export const InspectionManagement: React.FC = () => {
  const { user, hasRole } = useAuth();
  const [activeTab, setActiveTab] = useState<'inspections' | 'corrective' | 'mobile_sync'>('inspections');

  // Inspections Data
  const [inspections, setInspections] = useState<Inspection[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  // Mobile Field Sync Queue & History
  const [isOnline, setIsOnline] = useState<boolean>(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [offlineQueue, setOfflineQueue] = useState<FieldSyncQueueItem[]>(() => {
    try {
      const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [syncHistory, setSyncHistory] = useState<FieldSyncHistoryRecord[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);

  // Inspection Modal
  const [showInspectionModal, setShowInspectionModal] = useState(false);
  const [projectId, setProjectId] = useState('');
  const [inspectionDate, setInspectionDate] = useState(new Date().toISOString().split('T')[0]);
  const [implementationStage, setImplementationStage] = useState('superstructure');
  const [workCompleted, setWorkCompleted] = useState('');
  const [workRemaining, setWorkRemaining] = useState('');
  const [qualityAssessment, setQualityAssessment] = useState('');
  const [safetyComplianceObservations, setSafetyComplianceObservations] = useState('');
  const [identifiedChallenges, setIdentifiedChallenges] = useState('');
  const [recommendedInterventions, setRecommendedInterventions] = useState('');
  const [expectedResolutionDate, setExpectedResolutionDate] = useState('');
  const [workmanshipRating, setWorkmanshipRating] = useState(4);
  const [snagsIdentified, setSnagsIdentified] = useState('');
  const [recommendation, setRecommendation] = useState('');
  const [status, setStatus] = useState<'passed' | 'conditional' | 'failed'>('passed');
  const [latitude, setLatitude] = useState<string>('');
  const [longitude, setLongitude] = useState<string>('');
  const [locationName, setLocationName] = useState<string>('');
  const [coordSourceType, setCoordSourceType] = useState<'device_gps' | 'manual_entry'>('manual_entry');
  const [gpsAccuracyMeters, setGpsAccuracyMeters] = useState<number | null>(null);
  const [gpsCapturedAt, setGpsCapturedAt] = useState<string | null>(null);
  const [photoDataUrl, setPhotoDataUrl] = useState<string>('');
  const [photoCaption, setPhotoCaption] = useState<string>('');
  const [photoCategory, setPhotoCategory] = useState<'before_project' | 'during_implementation' | 'after_completion' | 'inspection' | 'defect'>('inspection');
  const [photoFileMeta, setPhotoFileMeta] = useState<{ name: string; type: string; size: number } | null>(null);
  const [detectingGps, setDetectingGps] = useState(false);

  // Corrective Actions Data
  const [correctiveActions, setCorrectiveActions] = useState<any[]>([]);
  const [correctiveFilterStatus, setCorrectiveFilterStatus] = useState<string>('all');

  // Corrective Action Create Modal
  const [showCorrectiveModal, setShowCorrectiveModal] = useState(false);
  const [caProjectId, setCaProjectId] = useState('');
  const [caFinding, setCaFinding] = useState('');
  const [caActionRequired, setCaActionRequired] = useState('');
  const [caAssignedUserId, setCaAssignedUserId] = useState('');
  const [caDueDate, setCaDueDate] = useState('');

  // Corrective Action Resolve Modal
  const [activeCaForResolve, setActiveCaForResolve] = useState<any | null>(null);
  const [resolutionNotes, setResolutionNotes] = useState('');

  const persistQueue = (items: FieldSyncQueueItem[]) => {
    setOfflineQueue(items);
    try {
      localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(items));
    } catch {
      // ignore storage quota errors
    }
  };

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const fetchAllData = async () => {
    try {
      setLoading(true);
      const [iData, pData, caData, uData, histData] = await Promise.all([
        api.getInspections({}).catch(() => []),
        api.getProjects({}).catch(() => []),
        api.getCorrectiveActions({ status: correctiveFilterStatus !== 'all' ? correctiveFilterStatus : undefined }).catch(() => []),
        api.getUsers().catch(() => []),
        api.getFieldSyncHistory().catch(() => []),
      ]);
      setInspections(iData || []);
      setProjects(pData || []);
      setCorrectiveActions(caData || []);
      setUsers(uData || []);
      setSyncHistory(histData || []);

      if (pData.length > 0 && !projectId) setProjectId(pData[0].id);
      if (pData.length > 0 && !caProjectId) setCaProjectId(pData[0].id);
      if (uData.length > 0 && !caAssignedUserId) setCaAssignedUserId(uData[0].id);
    } catch (err) {
      console.error('Error fetching inspections and corrective actions:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAllData();
  }, [correctiveFilterStatus]);

  const handleDetectGps = async () => {
    setDetectingGps(true);
    setErrorMsg(null);
    try {
      const selectedProj = projects.find(p => p.id === projectId);
      const picked = await autoPickCountyLocation({
        preferredSubCounty: selectedProj?.sub_county,
        preferredWard: selectedProj?.ward,
        fallbackLat: selectedProj?.latitude ? Number(selectedProj.latitude) : undefined,
        fallbackLng: selectedProj?.longitude ? Number(selectedProj.longitude) : undefined,
      });
      setLatitude(picked.lat.toFixed(6));
      setLongitude(picked.lng.toFixed(6));
      if (!picked.usedFallback && picked.accuracyMeters !== null) {
        setCoordSourceType('device_gps');
        setGpsAccuracyMeters(picked.accuracyMeters);
        setGpsCapturedAt(new Date().toISOString());
      } else {
        setCoordSourceType('manual_entry');
        setGpsAccuracyMeters(null);
        setGpsCapturedAt(null);
      }
      if (!locationName.trim() && picked.amenityName) {
        setLocationName(`${picked.amenityName} (${picked.subCounty} · ${picked.ward} Ward)`);
      }
      setNoticeMsg(picked.notice);
    } finally {
      setDetectingGps(false);
    }
  };

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      setErrorMsg('Photo evidence must be under 4 MB.');
      return;
    }
    setPhotoFileMeta({ name: file.name, type: file.type || 'image/jpeg', size: file.size });
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPhotoDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const buildInspectionPayload = (clientCaptureId?: string) => ({
    projectId,
    inspectionDate,
    implementationStage,
    workCompleted: workCompleted.trim() || undefined,
    workRemaining: workRemaining.trim() || undefined,
    qualityAssessment: qualityAssessment.trim() || undefined,
    safetyComplianceObservations: safetyComplianceObservations.trim() || undefined,
    identifiedChallenges: identifiedChallenges.trim() || snagsIdentified.trim() || undefined,
    recommendedInterventions: recommendedInterventions.trim() || recommendation.trim(),
    expectedResolutionDate: expectedResolutionDate || undefined,
    workmanshipRating,
    snagsIdentified: snagsIdentified.trim() || identifiedChallenges.trim() || undefined,
    recommendation: recommendation.trim(),
    status,
    latitude: latitude ? Number(latitude) : undefined,
    longitude: longitude ? Number(longitude) : undefined,
    accuracyMeters: coordSourceType === 'device_gps' ? gpsAccuracyMeters : undefined,
    capturedAt: gpsCapturedAt || undefined,
    locationName: locationName || undefined,
    photoDataUrl: photoDataUrl || undefined,
    photoCaption: photoCaption || undefined,
    photoCategory,
    originalFileName: photoFileMeta?.name,
    originalMimeType: photoFileMeta?.type,
    originalFileSizeBytes: photoFileMeta?.size,
    clientCaptureId,
  });

  const resetInspectionForm = () => {
    setWorkCompleted('');
    setWorkRemaining('');
    setQualityAssessment('');
    setSafetyComplianceObservations('');
    setIdentifiedChallenges('');
    setRecommendedInterventions('');
    setExpectedResolutionDate('');
    setSnagsIdentified('');
    setRecommendation('');
    setPhotoDataUrl('');
    setPhotoCaption('');
    setPhotoFileMeta(null);
  };

  const handleQueueOfflineCapture = () => {
    if (!projectId || !recommendation) {
      setErrorMsg('Select a project and enter engineering recommendation before queueing.');
      return;
    }
    const clientCaptureId = `cap-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const newItem: FieldSyncQueueItem = {
      clientCaptureId,
      captureType: 'inspection',
      capturedAt: new Date().toISOString(),
      payload: buildInspectionPayload(clientCaptureId),
    };
    persistQueue([newItem, ...offlineQueue]);
    setShowInspectionModal(false);
    resetInspectionForm();
    setNoticeMsg(`Field inspection queued offline (${newItem.clientCaptureId}). Synchronize when connectivity is ready.`);
  };

  const handleSyncOfflineQueue = async () => {
    if (offlineQueue.length === 0) return;
    setIsSyncing(true);
    setErrorMsg(null);
    try {
      const res = await api.syncFieldOperations(offlineQueue);
      const remaining = offlineQueue.filter(item => {
        const result = res.results.find(r => r.clientCaptureId === item.clientCaptureId);
        return result?.status === 'error';
      });
      persistQueue(remaining);
      setNoticeMsg(`Field sync completed: ${res.syncedCount} uploaded, ${res.duplicateSkippedCount} duplicates skipped, ${res.errorCount} failed.`);
      await fetchAllData();
    } catch (err: any) {
      setErrorMsg(err.message || 'Field synchronization failed.');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleCreateInspection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectId || !recommendation) return;

    if (!isOnline) {
      handleQueueOfflineCapture();
      return;
    }

    try {
      setErrorMsg(null);
      await api.createInspection(buildInspectionPayload(`insp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`));

      if (status === 'failed' && (snagsIdentified.trim() || identifiedChallenges.trim())) {
        const prj = projects.find(p => p.id === projectId);
        if (prj) {
          try {
            await api.createCorrectiveAction({
              projectId,
              finding: snagsIdentified || identifiedChallenges,
              actionRequired: recommendedInterventions || recommendation,
              assignedToUserId: user?.id || (users[0]?.id ?? ''),
              dueDate: expectedResolutionDate || new Date(Date.now() + 14 * 24 * 3600 * 1000).toISOString().split('T')[0],
            });
          } catch {
            // ignore
          }
        }
      }

      setShowInspectionModal(false);
      resetInspectionForm();
      setNoticeMsg('Site inspection submitted with GPS & photo evidence.');
      await fetchAllData();
    } catch (err: any) {
      setErrorMsg(err.message || 'Error filing inspection');
    }
  };

  const handleCreateCorrectiveAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!caProjectId || !caFinding || !caActionRequired || !caAssignedUserId || !caDueDate) return;

    try {
      setErrorMsg(null);
      await api.createCorrectiveAction({
        projectId: caProjectId,
        finding: caFinding,
        actionRequired: caActionRequired,
        assignedToUserId: caAssignedUserId,
        dueDate: caDueDate,
      });
      setShowCorrectiveModal(false);
      setCaFinding('');
      setCaActionRequired('');
      setNoticeMsg('Corrective action assigned.');
      await fetchAllData();
    } catch (err: any) {
      setErrorMsg(err.message || 'Error creating corrective action');
    }
  };

  const handleResolveCorrectiveAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCaForResolve) return;

    try {
      setErrorMsg(null);
      await api.resolveCorrectiveAction(activeCaForResolve.id, resolutionNotes);
      setActiveCaForResolve(null);
      setResolutionNotes('');
      setNoticeMsg('Corrective action marked resolved.');
      await fetchAllData();
    } catch (err: any) {
      setErrorMsg(err.message || 'Error resolving corrective action');
    }
  };

  const canInspect = hasRole('field_inspector', 'field_officer', 'engineer', 'project_manager', 'chief_officer', 'sys_admin');

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white rounded-lg border border-slate-200 p-5 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold text-[#C5A059] uppercase tracking-wider">
                Field Quality Assurance & Compliance
              </span>
              <span className="text-slate-300">·</span>
              <span className="text-xs text-slate-500 font-mono">Physical Audits & Snag Tracking</span>
            </div>
            <h1 className="text-xl font-bold text-[#0F2444] tracking-tight mt-0.5">
              Inspections & Corrective Actions
            </h1>
            <p className="text-xs text-slate-500 mt-1 max-w-2xl leading-relaxed">
              Standardized engineering audits, snag registers, and tracked remedial actions across all capital project sites in Keiyo and Marakwet.
            </p>
          </div>

          <div className="flex items-center gap-2 self-start md:self-auto shrink-0">
            {activeTab === 'inspections' && canInspect && (
              <button
                onClick={() => setShowInspectionModal(true)}
                className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F2444] hover:bg-[#183B70] rounded-md transition-colors shadow-xs"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>File Site Inspection</span>
              </button>
            )}

            {activeTab === 'corrective' && canInspect && (
              <button
                onClick={() => setShowCorrectiveModal(true)}
                className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F2444] hover:bg-[#183B70] rounded-md transition-colors shadow-xs"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>Assign Corrective Action</span>
              </button>
            )}
          </div>
        </div>

        {/* Tab Toggle Navigation */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 mt-5 pt-1">
          <button
            onClick={() => setActiveTab('inspections')}
            className={`flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium border-b-2 transition-all cursor-pointer min-h-[44px] ${
              activeTab === 'inspections'
                ? 'border-[#14532D] text-[#14532D] font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <ClipboardCheck className="w-3.5 h-3.5" />
            <span>Field Inspection Audits ({inspections.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('corrective')}
            className={`flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium border-b-2 transition-all cursor-pointer min-h-[44px] ${
              activeTab === 'corrective'
                ? 'border-[#14532D] text-[#14532D] font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>Corrective Actions Register ({correctiveActions.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('mobile_sync')}
            className={`flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium border-b-2 transition-all cursor-pointer min-h-[44px] ${
              activeTab === 'mobile_sync'
                ? 'border-[#14532D] text-[#14532D] font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <CloudUpload className="w-3.5 h-3.5" />
            <span>Mobile Field Sync ({offlineQueue.length} queued)</span>
          </button>

          <div className="ml-auto flex items-center gap-1.5 text-[11px] font-mono px-2">
            {isOnline ? (
              <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold"><Wifi className="w-3.5 h-3.5" /> Online</span>
            ) : (
              <span className="inline-flex items-center gap-1 text-amber-700 font-semibold"><WifiOff className="w-3.5 h-3.5" /> Offline Mode</span>
            )}
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 px-4 py-3 rounded-lg text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2"><AlertCircle className="w-4 h-4 shrink-0" /><span>{errorMsg}</span></div>
          <button onClick={() => setErrorMsg(null)}><X className="w-4 h-4" /></button>
        </div>
      )}
      {noticeMsg && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 px-4 py-3 rounded-lg text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" /><span>{noticeMsg}</span></div>
          <button onClick={() => setNoticeMsg(null)}><X className="w-4 h-4" /></button>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 1: FIELD INSPECTIONS AUDITS */}
      {/* ===================================================================== */}
      {activeTab === 'inspections' && (
        <>
          {loading ? (
            <div className="p-8 text-center text-xs text-slate-500 animate-pulse">
              Loading Field Inspection Register...
            </div>
          ) : inspections.length === 0 ? (
            <EmptyState
              title="No Field Inspections Recorded Yet"
              description="Site inspection registers will populate as authorized field engineers and technical officers submit quality audits and snag lists."
              icon={ClipboardCheck}
              actionLabel={canInspect ? 'File First Site Inspection' : undefined}
              onAction={canInspect ? () => setShowInspectionModal(true) : undefined}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {inspections.map(insp => (
                <div key={insp.id} className="bg-white rounded-lg border border-slate-200 p-5 shadow-xs space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-mono text-[10px] text-slate-400 font-bold">{insp.project_code}</span>
                      <h3 className="text-sm font-bold text-slate-900 mt-0.5">{insp.project_title}</h3>
                      <p className="text-[11px] text-slate-500 flex flex-wrap items-center gap-1.5 mt-0.5 tabular-nums">
                        <MapPin className="w-3 h-3 text-[#14532D]" />
                        <span>{insp.location_name || `${insp.sub_county}, ${insp.ward}`}</span>
                        {insp.implementation_stage && (
                          <span>· Stage: {insp.implementation_stage.replace(/_/g, ' ')}</span>
                        )}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <StatusBadge status={insp.status} />
                      <span
                        className={`text-[10px] font-semibold ${
                          insp.verification_status === 'verified'
                            ? 'text-emerald-700'
                            : insp.verification_status === 'rejected'
                            ? 'text-rose-700'
                            : 'text-amber-700'
                        }`}
                      >
                        {String(insp.verification_status || 'awaiting_verification').replace(/_/g, ' ')}
                      </span>
                    </div>
                  </div>

                  {/* Rating & GPS provenance */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="text-slate-500">Workmanship:</span>
                      <div className="flex items-center text-amber-500">
                        {[1, 2, 3, 4, 5].map(star => (
                          <Star
                            key={star}
                            className={`w-3.5 h-3.5 ${
                              star <= insp.workmanship_rating ? 'fill-amber-400 text-amber-400' : 'text-slate-300'
                            }`}
                          />
                        ))}
                      </div>
                      <span className="font-mono text-slate-700 font-semibold tabular-nums">{insp.workmanship_rating}/5</span>
                    </div>

                    <span className="text-[11px] text-slate-500 tabular-nums">
                      {insp.gps_accuracy_meters != null
                        ? `Device GPS ±${Math.round(insp.gps_accuracy_meters)}m`
                        : insp.latitude != null
                        ? 'Coordinate Entry'
                        : 'No GPS Tag'}
                      {insp.distance_from_site_meters != null ? ` · ${Math.round(insp.distance_from_site_meters)}m from pin` : ''}
                    </span>
                  </div>

                  {(insp.work_completed || insp.quality_assessment || insp.safety_compliance_observations) && (
                    <div className="p-2.5 bg-[#F8FAF9] border border-[#DCE3DE] rounded text-[11px] text-slate-700 space-y-1">
                      {insp.work_completed && (
                        <div><strong className="text-[#14532D]">Completed:</strong> {insp.work_completed}</div>
                      )}
                      {insp.work_remaining && (
                        <div><strong className="text-slate-700">Remaining:</strong> {insp.work_remaining}</div>
                      )}
                      {insp.quality_assessment && (
                        <div><strong className="text-[#14532D]">Quality:</strong> {insp.quality_assessment}</div>
                      )}
                      {insp.safety_compliance_observations && (
                        <div><strong className="text-slate-700">Safety:</strong> {insp.safety_compliance_observations}</div>
                      )}
                    </div>
                  )}

                  {insp.snags_identified && (
                    <div className="p-2.5 bg-rose-50/60 border border-rose-100 rounded text-xs text-rose-900">
                      <span className="font-semibold block text-[10px] uppercase text-rose-700">Snags / Challenges Flagged:</span>
                      <p className="mt-0.5">{insp.snags_identified}</p>
                    </div>
                  )}

                  <div className="p-2.5 bg-slate-50 border border-slate-100 rounded text-xs text-slate-800 space-y-1">
                    <span className="font-semibold block text-[10px] uppercase text-slate-500">Recommendation / Interventions:</span>
                    <p className="leading-relaxed">{insp.recommendation}</p>
                    {insp.expected_resolution_date && (
                      <div className="text-[11px] text-slate-500 tabular-nums">
                        Target Resolution: {insp.expected_resolution_date}
                      </div>
                    )}
                  </div>

                  {insp.engineer_observations && (
                    <div className="p-2.5 bg-emerald-50/70 border border-emerald-200 rounded text-xs text-emerald-900">
                      <span className="font-semibold block text-[10px] uppercase">Engineer Verification Notes:</span>
                      <p className="mt-0.5">{insp.engineer_observations}</p>
                    </div>
                  )}

                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
                    <span>Inspector: <strong className="text-slate-700">{insp.inspector_name}</strong></span>
                    <span className="font-mono tabular-nums">{insp.inspection_date}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: CORRECTIVE ACTIONS REGISTER */}
      {/* ===================================================================== */}
      {activeTab === 'corrective' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between bg-white p-3.5 rounded-lg border border-slate-200 text-xs">
            <div className="flex items-center gap-2">
              <Filter className="w-3.5 h-3.5 text-slate-400" />
              <span className="font-semibold text-slate-700">Action Status:</span>
              <select
                value={correctiveFilterStatus}
                onChange={e => setCorrectiveFilterStatus(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded px-2.5 py-1 text-slate-800 text-xs"
              >
                <option value="all">All Corrective Actions</option>
                <option value="pending">Pending Remediation</option>
                <option value="in_progress">In Progress</option>
                <option value="resolved">Resolved & Verified</option>
              </select>
            </div>
            <span className="text-slate-500 font-mono text-[11px]">{correctiveActions.length} actions</span>
          </div>

          {correctiveActions.length === 0 ? (
            <EmptyState
              title="No Pending Corrective Actions"
              description="There are currently zero open snag remediation items requiring enforcement."
              icon={CheckCircle2}
              actionLabel={canInspect ? 'Assign Corrective Action' : undefined}
              onAction={canInspect ? () => setShowCorrectiveModal(true) : undefined}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {correctiveActions.map(ca => (
                <div
                  key={ca.id}
                  className="bg-white rounded-lg border border-slate-200 p-5 shadow-xs space-y-3 flex flex-col justify-between"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className="font-mono text-[10px] text-slate-500 font-bold">{ca.project_code}</span>
                        <h3 className="text-sm font-bold text-slate-900 mt-0.5">{ca.project_title}</h3>
                        <span className="text-[11px] text-slate-500">{ca.docket_abbreviation} Docket</span>
                      </div>
                      <StatusBadge status={ca.status} />
                    </div>

                    <div className="p-2.5 bg-rose-50/70 border border-rose-200 rounded text-xs text-rose-900">
                      <span className="font-bold text-[10px] uppercase block text-rose-800">Inspection Finding / Defect:</span>
                      <p className="mt-0.5">{ca.finding}</p>
                    </div>

                    <div className="p-2.5 bg-slate-50 border border-slate-200 rounded text-xs text-slate-800">
                      <span className="font-bold text-[10px] uppercase block text-slate-600">Action Required:</span>
                      <p className="mt-0.5">{ca.action_required}</p>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-1 text-[11px] text-slate-600">
                      <div>
                        <span className="text-slate-400 block text-[10px] uppercase font-semibold">Assigned Officer</span>
                        <p className="font-semibold text-slate-800 mt-0.5">{ca.assigned_to_name}</p>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px] uppercase font-semibold">Remediation Due Date</span>
                        <p className="font-mono font-bold text-rose-600 mt-0.5">{ca.due_date}</p>
                      </div>
                    </div>

                    {ca.resolution_notes && (
                      <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded text-xs text-emerald-900">
                        <span className="font-bold text-[10px] uppercase block">Remediation Verified:</span>
                        <p className="mt-0.5">{ca.resolution_notes}</p>
                      </div>
                    )}
                  </div>

                  {ca.status !== 'resolved' && (
                    <div className="pt-3 border-t border-slate-100 flex justify-end">
                      <button
                        onClick={() => {
                          setActiveCaForResolve(ca);
                          setResolutionNotes('');
                        }}
                        className="px-3 py-1 bg-emerald-700 text-white rounded font-semibold text-xs hover:bg-emerald-800 shadow-xs flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Mark Resolved & Verified</span>
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: MOBILE FIELD OPERATIONS OFFLINE SYNC & HISTORY */}
      {/* ===================================================================== */}
      {activeTab === 'mobile_sync' && (
        <div className="space-y-6">
          <div className="bg-white rounded-lg border border-slate-200 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-[#14532D]">Offline Capture Queue ({offlineQueue.length} pending)</h2>
                <p className="text-xs text-slate-500">
                  Field engineers can record GPS-tagged site inspections and photographic evidence offline across Kerio Valley and transmit via idempotent batch sync.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {canInspect && (
                  <button
                    onClick={() => setShowInspectionModal(true)}
                    className="min-h-[44px] px-4 py-2 bg-[#F3F5F4] border border-[#DCE3DE] text-[#14532D] rounded-lg text-xs font-semibold flex items-center gap-1.5"
                  >
                    <PlusCircle className="w-4 h-4" /> Capture Field Audit
                  </button>
                )}
                <button
                  onClick={handleSyncOfflineQueue}
                  disabled={offlineQueue.length === 0 || isSyncing}
                  className="min-h-[44px] px-4 py-2 bg-[#14532D] hover:bg-emerald-900 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
                >
                  <CloudUpload className="w-4 h-4" />
                  <span>{isSyncing ? 'Synchronizing...' : `Sync Queue Now (${offlineQueue.length})`}</span>
                </button>
              </div>
            </div>

            {offlineQueue.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 bg-slate-50 rounded-lg border border-slate-200">
                No pending offline field captures in local device storage.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
                {offlineQueue.map(item => (
                  <div key={item.clientCaptureId} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="font-mono font-bold text-[#14532D]">{item.clientCaptureId}</div>
                      <div className="text-slate-700 font-semibold mt-0.5">
                        {item.captureType} · Date: {item.payload?.inspectionDate} · Status: {item.payload?.status}
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono">
                        GPS: {item.payload?.latitude ?? '—'}, {item.payload?.longitude ?? '—'} · Photo: {item.payload?.photoDataUrl ? 'Attached' : 'None'}
                      </div>
                    </div>
                    <button
                      onClick={() => persistQueue(offlineQueue.filter(q => q.clientCaptureId !== item.clientCaptureId))}
                      className="text-rose-700 text-xs font-semibold hover:underline self-start sm:self-center"
                    >
                      Discard
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-200 text-xs font-bold text-[#14532D] uppercase">
              Synchronized Mobile Field Captures History ({syncHistory.length})
            </div>
            {syncHistory.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">No field synchronization batches recorded yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600 uppercase">
                      <th className="py-2.5 px-4">Capture ID</th>
                      <th className="py-2.5 px-4">Type</th>
                      <th className="py-2.5 px-4">Field Officer</th>
                      <th className="py-2.5 px-4">Sync Status</th>
                      <th className="py-2.5 px-4 text-right">Synced At</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono">
                    {syncHistory.map(h => (
                      <tr key={h.id}>
                        <td className="py-2.5 px-4 font-semibold text-[#14532D]">{h.client_capture_id}</td>
                        <td className="py-2.5 px-4 font-sans capitalize">{h.capture_type.replace(/_/g, ' ')}</td>
                        <td className="py-2.5 px-4 font-sans">{h.device_user_name}</td>
                        <td className="py-2.5 px-4 uppercase text-emerald-700 font-bold">{h.sync_status}</td>
                        <td className="py-2.5 px-4 text-right text-slate-500">{new Date(h.synced_at).toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal: File Comprehensive Digital Inspection */}
      {showInspectionModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl border border-slate-200 w-full max-w-2xl p-5 text-xs max-h-[92vh] overflow-y-auto">
            <h3 className="text-sm font-bold text-[#14532D] mb-3">File Digital Site Inspection Report (GPS &amp; Photo Evidence)</h3>
            <form onSubmit={handleCreateInspection} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Target Project *</label>
                  <select
                    value={projectId}
                    onChange={e => setProjectId(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs bg-white"
                  >
                    {projects.map(p => (
                      <option key={p.id} value={p.id}>
                        {p.project_code} — {p.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-medium text-slate-700 mb-1">Implementation Stage *</label>
                  <select
                    value={implementationStage}
                    onChange={e => setImplementationStage(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs bg-white"
                  >
                    <option value="mobilization">Site Mobilization</option>
                    <option value="substructure">Substructure / Foundation</option>
                    <option value="superstructure">Superstructure / Civil Works</option>
                    <option value="finishing">Finishing &amp; M&amp;E</option>
                    <option value="testing_commissioning">Testing &amp; Commissioning</option>
                    <option value="handover">Practical Completion / Handover</option>
                    <option value="maintenance">Defects Liability / Maintenance</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Inspection Date *</label>
                  <input
                    type="date"
                    required
                    value={inspectionDate}
                    onChange={e => setInspectionDate(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Inspection Verdict</label>
                  <select
                    value={status}
                    onChange={e => setStatus(e.target.value as any)}
                    className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white"
                  >
                    <option value="passed">Passed (Work Nominal)</option>
                    <option value="conditional">Conditional (Snags Minor)</option>
                    <option value="failed">Failed (Work Deficient)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Workmanship: {workmanshipRating}/5
                  </label>
                  <input
                    type="range"
                    min="1"
                    max="5"
                    value={workmanshipRating}
                    onChange={e => setWorkmanshipRating(Number(e.target.value))}
                    className="w-full accent-[#14532D] mt-1.5"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Work Completed</label>
                  <textarea
                    rows={2}
                    placeholder="Measured work completed..."
                    value={workCompleted}
                    onChange={e => setWorkCompleted(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Work Remaining</label>
                  <textarea
                    rows={2}
                    placeholder="Remaining scope before completion..."
                    value={workRemaining}
                    onChange={e => setWorkRemaining(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2.5 py-1.5"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Technical Quality Assessment</label>
                  <textarea
                    rows={2}
                    placeholder="Material quality, compaction, concrete curing, alignment..."
                    value={qualityAssessment}
                    onChange={e => setQualityAssessment(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Safety &amp; Compliance Observations</label>
                  <textarea
                    rows={2}
                    placeholder="PPE compliance, site fencing, signage, environmental safeguards..."
                    value={safetyComplianceObservations}
                    onChange={e => setSafetyComplianceObservations(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2.5 py-1.5"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Snags / Challenges Identified</label>
                  <textarea
                    rows={2}
                    placeholder="Cracks, drainage defects, non-compliance, delays..."
                    value={snagsIdentified}
                    onChange={e => {
                      setSnagsIdentified(e.target.value);
                      setIdentifiedChallenges(e.target.value);
                    }}
                    className="w-full border border-slate-300 rounded px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Recommended Interventions &amp; Resolution Date</label>
                  <textarea
                    rows={1}
                    placeholder="Corrective directive or escalation..."
                    value={recommendedInterventions}
                    onChange={e => setRecommendedInterventions(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2.5 py-1.5 mb-1.5"
                  />
                  <input
                    type="date"
                    value={expectedResolutionDate}
                    onChange={e => setExpectedResolutionDate(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2.5 py-1"
                    title="Expected Resolution Date"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Engineering Recommendation Summary *</label>
                <textarea
                  rows={2}
                  required
                  placeholder="Recommend milestone clearance, snag remediation before payment, or variation..."
                  value={recommendation}
                  onChange={e => setRecommendation(e.target.value)}
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5"
                />
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-slate-800 flex items-center gap-1.5">
                    <Compass className="w-3.5 h-3.5 text-[#14532D]" /> GPS Coordinates ({coordSourceType === 'device_gps' ? 'Device GPS' : 'Manual Entry'})
                  </span>
                  <button
                    type="button"
                    onClick={handleDetectGps}
                    disabled={detectingGps}
                    className="px-2.5 py-1 bg-white border border-slate-300 rounded font-semibold text-[#14532D] hover:bg-emerald-50"
                  >
                    {detectingGps ? 'Detecting GPS...' : 'Use Device GPS'}
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="number"
                    step="any"
                    placeholder="Lat (0.15..1.45)"
                    value={latitude}
                    onChange={e => {
                      setLatitude(e.target.value);
                      setCoordSourceType('manual_entry');
                      setGpsAccuracyMeters(null);
                      setGpsCapturedAt(null);
                    }}
                    className="border border-slate-300 rounded px-2 py-1.5 font-mono bg-white tabular-nums"
                  />
                  <input
                    type="number"
                    step="any"
                    placeholder="Lng (35.20..35.85)"
                    value={longitude}
                    onChange={e => {
                      setLongitude(e.target.value);
                      setCoordSourceType('manual_entry');
                      setGpsAccuracyMeters(null);
                      setGpsCapturedAt(null);
                    }}
                    className="border border-slate-300 rounded px-2 py-1.5 font-mono bg-white tabular-nums"
                  />
                  <input
                    type="text"
                    placeholder="Site landmark"
                    value={locationName}
                    onChange={e => setLocationName(e.target.value)}
                    className="border border-slate-300 rounded px-2 py-1.5 bg-white"
                  />
                </div>
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="font-semibold text-slate-800 flex items-center gap-1.5">
                    <Camera className="w-3.5 h-3.5 text-[#14532D]" /> Categorized Photo Evidence (Optional)
                  </label>
                  <span className="text-[10px] text-amber-700 font-semibold">Uploaded photo — awaiting Engineer verification</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
                  <select
                    value={photoCategory}
                    onChange={e => setPhotoCategory(e.target.value as any)}
                    className="border border-slate-300 rounded px-2 py-1.5 bg-white"
                  >
                    <option value="inspection">Inspection Evidence</option>
                    <option value="before_project">Before Project</option>
                    <option value="during_implementation">During Implementation</option>
                    <option value="after_completion">After Completion</option>
                    <option value="defect">Defect / Snag</option>
                  </select>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoSelect}
                    className="text-[11px]"
                  />
                  <input
                    type="text"
                    placeholder="Photo caption..."
                    value={photoCaption}
                    onChange={e => setPhotoCaption(e.target.value)}
                    className="border border-slate-300 rounded px-2 py-1.5 bg-white"
                  />
                </div>
                {photoDataUrl && (
                  <img src={photoDataUrl} alt="Site evidence preview" className="h-20 rounded border border-slate-200 object-cover" />
                )}
              </div>

              <div className="pt-3 border-t border-slate-200 flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowInspectionModal(false)}
                  className="min-h-[44px] px-3 py-1.5 border border-slate-300 rounded font-medium"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleQueueOfflineCapture}
                  className="min-h-[44px] px-3 py-1.5 bg-amber-50 border border-amber-300 text-amber-900 rounded font-semibold"
                >
                  Queue Offline
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-3.5 py-1.5 bg-[#14532D] text-white rounded font-semibold"
                >
                  Submit Inspection
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Create Corrective Action */}
      {showCorrectiveModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl border border-slate-200 w-full max-w-lg p-5 text-xs">
            <h3 className="text-sm font-bold text-slate-900 mb-1">Assign Corrective Action</h3>
            <p className="text-[11px] text-slate-500 mb-3">Enforce mandatory remedial measures for defective works</p>

            <form onSubmit={handleCreateCorrectiveAction} className="space-y-3">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Target Project *</label>
                <select
                  value={caProjectId}
                  onChange={e => setCaProjectId(e.target.value)}
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs bg-white"
                >
                  {projects.map(p => (
                    <option key={p.id} value={p.id}>
                      {p.project_code} — {p.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Assign Responsible Officer *</label>
                  <select
                    value={caAssignedUserId}
                    onChange={e => setCaAssignedUserId(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs bg-white"
                  >
                    {users.map(u => (
                      <option key={u.id} value={u.id}>
                        {u.full_name} ({u.role})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-medium text-slate-700 mb-1">Due Date for Remediation *</label>
                  <input
                    type="date"
                    required
                    value={caDueDate}
                    onChange={e => setCaDueDate(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Deficiency / Inspection Finding *</label>
                <textarea
                  rows={2}
                  required
                  placeholder="Detail non-compliance, cracks, structural deflection, or substandard materials..."
                  value={caFinding}
                  onChange={e => setCaFinding(e.target.value)}
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Required Remedial Action *</label>
                <textarea
                  rows={2}
                  required
                  placeholder="Specify exact remediation steps (e.g. demolish and recast retaining wall, re-compact sub-base)..."
                  value={caActionRequired}
                  onChange={e => setCaActionRequired(e.target.value)}
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCorrectiveModal(false)}
                  className="px-3 py-1.5 border border-slate-300 rounded font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 bg-[#0F2444] text-white rounded font-semibold"
                >
                  Assign Corrective Action
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Resolve Corrective Action */}
      {activeCaForResolve && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl border border-slate-200 w-full max-w-md p-5 text-xs">
            <h3 className="text-sm font-bold text-slate-900 mb-1">Verify Corrective Action Resolution</h3>
            <p className="text-slate-500 mb-3">{activeCaForResolve.project_title}</p>

            <div className="p-3 bg-slate-50 rounded border border-slate-200 mb-3 space-y-1">
              <span className="text-[10px] font-bold uppercase text-slate-400">Required Action</span>
              <p className="text-slate-700">{activeCaForResolve.action_required}</p>
            </div>

            <form onSubmit={handleResolveCorrectiveAction} className="space-y-3">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Remediation Notes & Attestation *</label>
                <textarea
                  rows={3}
                  required
                  placeholder="Describe verified repairs, compaction test results, or contractor remediation on site..."
                  value={resolutionNotes}
                  onChange={e => setResolutionNotes(e.target.value)}
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setActiveCaForResolve(null)}
                  className="px-3 py-1.5 border border-slate-300 rounded font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 bg-emerald-700 text-white rounded font-semibold"
                >
                  Confirm Remediation & Close
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
