import React, { useState } from 'react';
import { api } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import type { Project, ProjectCategoryConfig } from '../../types';
import { StatusBadge } from '../common/StatusBadge';
import { LeafletLocationPicker } from './LeafletLocationPicker';
import {
  LIFECYCLE_CORE_STAGES,
  LIFECYCLE_EXCEPTION_STATUSES,
  ALL_LIFECYCLE_STATUSES,
  PROJECT_DOC_TYPE_OPTIONS,
  formatKESFull,
} from './projectConstants';
import {
  ArrowLeft,
  CheckCircle2,
  TrendingUp,
  MapPin,
  Calendar,
  Building2,
  ClipboardCheck,
  Camera,
  FileText,
  Coins,
  History,
  ShieldCheck,
  Award,
  Upload,
  Send,
  AlertTriangle,
  Edit3,
  ExternalLink,
} from 'lucide-react';

interface ProjectDetailWorkspaceProps {
  project: Project;
  categories?: ProjectCategoryConfig[];
  docketStaff?: any[];
  onBack: () => void;
  onRefreshProject: (projectId: string) => Promise<void>;
}

type DetailTab = 'overview' | 'lifecycle' | 'progress' | 'inspections' | 'media' | 'financials' | 'timeline';

export const ProjectDetailWorkspace: React.FC<ProjectDetailWorkspaceProps> = ({
  project,
  categories = [],
  docketStaff = [],
  onBack,
  onRefreshProject,
}) => {
  const { user, isGovernor, isDeputyGovernor, hasRole } = useAuth();
  const isFieldOnly = hasRole('field_officer', 'field_inspector', 'engineer');
  const isSupervisor = hasRole('governor', 'deputy_governor', 'cecm', 'chief_officer', 'sys_admin');
  const canAssent = isGovernor || isDeputyGovernor;
  const canModify = hasRole('governor', 'deputy_governor', 'cecm', 'chief_officer', 'docket_admin', 'project_manager', 'field_officer', 'field_inspector', 'engineer', 'sys_admin');

  const [activeTab, setActiveTab] = useState<DetailTab>('overview');
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Lifecycle Transition Form
  const [targetStatus, setTargetStatus] = useState<string>(project.status || 'ongoing');
  const [transitionNotes, setTransitionNotes] = useState('');
  const [handoverTo, setHandoverTo] = useState(project.handed_over_to || '');
  const [handoverCert, setHandoverCert] = useState(project.handover_certificate_no || '');
  const [transitioning, setTransitioning] = useState(false);

  // Progress Update Form
  const [progPct, setProgPct] = useState<number>(Number(project.progress_percentage) || 0);
  const [reportingPeriod, setReportingPeriod] = useState(new Date().toISOString().slice(0, 7));
  const [inspectionDate, setInspectionDate] = useState(new Date().toISOString().slice(0, 10));
  const [workCompleted, setWorkCompleted] = useState('');
  const [challenges, setChallenges] = useState('');
  const [recommendations, setRecommendations] = useState('');
  const [updLat, setUpdLat] = useState<string>(project.latitude ? String(project.latitude) : '');
  const [updLng, setUpdLng] = useState<string>(project.longitude ? String(project.longitude) : '');
  const [submittingProgress, setSubmittingProgress] = useState(false);

  // Inspection Form
  const [inspDate, setInspDate] = useState(new Date().toISOString().slice(0, 10));
  const [inspStatus, setInspStatus] = useState<'passed' | 'conditional' | 'failed'>('passed');
  const [inspRating, setInspRating] = useState(4);
  const [inspSnags, setInspSnags] = useState('');
  const [inspRec, setInspRec] = useState('');
  const [submittingInsp, setSubmittingInsp] = useState(false);

  // Photo Upload Form
  const [photoUrl, setPhotoUrl] = useState('');
  const [photoCaption, setPhotoCaption] = useState('');
  const [photoDesc, setPhotoDesc] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  // Document Upload Form
  const [docType, setDocType] = useState<string>('supporting_evidence');
  const [docTitle, setDocTitle] = useState('');
  const [docUrlOrData, setDocUrlOrData] = useState('');
  const [docFileName, setDocFileName] = useState('');
  const [docNotes, setDocNotes] = useState('');
  const [uploadingDoc, setUploadingDoc] = useState(false);

  // Metadata Edit Form
  const [showEditMeta, setShowEditMeta] = useState(false);
  const [metaContractor, setMetaContractor] = useState(project.contractor_name || '');
  const [metaContractorPin, setMetaContractorPin] = useState(project.contractor_pin || '');
  const [metaAgency, setMetaAgency] = useState(project.implementing_agency || '');
  const [metaFieldOfficer, setMetaFieldOfficer] = useState(project.assigned_field_officer_id || '');
  const [metaEngineer, setMetaEngineer] = useState(project.assigned_engineer_id || '');
  const [metaCategory, setMetaCategory] = useState(project.project_category || '');
  const [metaExpectedEnd, setMetaExpectedEnd] = useState(project.expected_end_date || '');
  const [savingMeta, setSavingMeta] = useState(false);

  const verifiedPct = Number(project.verified_progress_percentage ?? project.progress_percentage) || 0;
  const reportedPct = Number(project.progress_percentage) || 0;
  const plannedPct = Number(project.plannedProgressPct ?? 0);
  const hasUnverifiedGap = reportedPct !== verifiedPct;

  const milestones = project.milestones || [];
  const inspections = project.inspections || [];
  const photos = project.photos || [];
  const progressUpdates = project.progressUpdates || [];
  const documents = project.documents || [];
  const statusHistory = project.statusHistory || [];
  const timeline = project.chronologicalTimeline || [];
  const fin = project.financialSummary;

  const handleLifecycleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setTransitioning(true);
      setBanner(null);
      await api.transitionProjectLifecycle(project.id, {
        toStatus: targetStatus,
        reasonNotes: transitionNotes.trim() || undefined,
        handedOverTo: targetStatus === 'handed_over' ? handoverTo.trim() || undefined : undefined,
        handoverCertificateNo: targetStatus === 'handed_over' ? handoverCert.trim() || undefined : undefined,
      });
      setTransitionNotes('');
      await onRefreshProject(project.id);
      setBanner({ type: 'success', text: `Project transitioned to "${targetStatus.replace(/_/g, ' ')}".` });
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || 'Lifecycle transition rejected.' });
    } finally {
      setTransitioning(false);
    }
  };

  const handleProgressSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workCompleted.trim()) return;
    try {
      setSubmittingProgress(true);
      setBanner(null);
      const res = await api.submitProjectProgressReport(project.id, {
        progressPercentage: progPct,
        reportingPeriod,
        inspectionDate,
        workCompleted: workCompleted.trim(),
        challenges: challenges.trim() || undefined,
        recommendations: recommendations.trim() || undefined,
        latitude: updLat !== '' ? Number(updLat) : undefined,
        longitude: updLng !== '' ? Number(updLng) : undefined,
        verifiedLocation: `${project.sub_county}, ${project.ward}`,
      });
      setWorkCompleted('');
      setChallenges('');
      setRecommendations('');
      await onRefreshProject(project.id);
      setBanner({ type: 'success', text: res.message || 'Progress update submitted.' });
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || 'Failed to submit progress update.' });
    } finally {
      setSubmittingProgress(false);
    }
  };

  const handleVerifyProgress = async (updateId: string, decision: 'verified' | 'rejected') => {
    try {
      setBanner(null);
      const res = await api.verifyProjectProgressUpdate(project.id, updateId, decision);
      await onRefreshProject(project.id);
      setBanner({ type: 'success', text: res.message });
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || 'Failed to verify progress update.' });
    }
  };

  const handleVerifyPhoto = async (photoId: string, decision: 'verified' | 'rejected') => {
    try {
      setBanner(null);
      await api.verifyProjectPhoto(project.id, photoId, decision);
      await onRefreshProject(project.id);
      setBanner({ type: 'success', text: `Photograph marked as ${decision}.` });
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || 'Failed to verify photograph.' });
    }
  };

  const handleVerifyDocument = async (docId: string, decision: 'verified' | 'rejected') => {
    try {
      setBanner(null);
      await api.verifyProjectDocument(project.id, docId, decision);
      await onRefreshProject(project.id);
      setBanner({ type: 'success', text: `Document marked as ${decision}.` });
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || 'Failed to verify document.' });
    }
  };

  const handleRecordInspection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspRec.trim()) return;
    try {
      setSubmittingInsp(true);
      setBanner(null);
      await api.createInspection({
        projectId: project.id,
        inspectionDate: inspDate,
        workmanshipRating: inspRating,
        snagsIdentified: inspSnags.trim() || undefined,
        recommendation: inspRec.trim(),
        status: inspStatus,
        latitude: project.latitude ?? undefined,
        longitude: project.longitude ?? undefined,
        locationName: `${project.sub_county}, ${project.ward}`,
      });
      setInspSnags('');
      setInspRec('');
      await onRefreshProject(project.id);
      setBanner({ type: 'success', text: 'Site inspection logged to project dossier.' });
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || 'Failed to record inspection.' });
    } finally {
      setSubmittingInsp(false);
    }
  };

  const handleToggleMilestone = async (milestoneId: string, currentStatus: string) => {
    const nextStatus = currentStatus === 'completed' ? 'in_progress' : 'completed';
    try {
      setBanner(null);
      await api.updateMilestone(milestoneId, {
        status: nextStatus,
        completionDate: nextStatus === 'completed' ? new Date().toISOString().slice(0, 10) : undefined,
      });
      await onRefreshProject(project.id);
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || 'Unable to update milestone.' });
    }
  };

  const handlePhotoFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      setBanner({ type: 'error', text: 'Image exceeds 4MB limit.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setPhotoUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleUploadPhoto = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!photoUrl.trim()) return;
    try {
      setUploadingPhoto(true);
      setBanner(null);
      await api.uploadProjectPhoto(project.id, {
        photoUrl: photoUrl.trim(),
        caption: photoCaption.trim() || 'Site Progress Photograph',
        description: photoDesc.trim() || undefined,
        latitude: project.latitude ?? undefined,
        longitude: project.longitude ?? undefined,
      });
      setPhotoUrl('');
      setPhotoCaption('');
      setPhotoDesc('');
      await onRefreshProject(project.id);
      setBanner({ type: 'success', text: 'Site photograph uploaded with GPS & timestamp metadata.' });
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || 'Failed to upload photograph.' });
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleDocFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      setBanner({ type: 'error', text: 'Document exceeds 4MB limit.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setDocUrlOrData(reader.result);
        setDocFileName(file.name);
        if (!docTitle.trim()) setDocTitle(file.name.replace(/\.[^.]+$/, ''));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleUploadDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docTitle.trim() || !docUrlOrData.trim()) return;
    try {
      setUploadingDoc(true);
      setBanner(null);
      await api.uploadProjectDocument(project.id, {
        docType,
        title: docTitle.trim(),
        fileName: docFileName || docTitle.trim(),
        fileUrlOrData: docUrlOrData.trim(),
        notes: docNotes.trim() || undefined,
      });
      setDocTitle('');
      setDocUrlOrData('');
      setDocFileName('');
      setDocNotes('');
      await onRefreshProject(project.id);
      setBanner({ type: 'success', text: 'Project document recorded.' });
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || 'Failed to upload document.' });
    } finally {
      setUploadingDoc(false);
    }
  };

  const handleSaveMeta = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSavingMeta(true);
      setBanner(null);
      await api.updateProject(project.id, {
        contractorName: metaContractor,
        contractorPin: metaContractorPin,
        implementingAgency: metaAgency,
        projectCategory: metaCategory || undefined,
        expectedEndDate: metaExpectedEnd || undefined,
        ...(isFieldOnly
          ? {}
          : {
              assignedFieldOfficerId: metaFieldOfficer || undefined,
              assignedEngineerId: metaEngineer || undefined,
            }),
      });
      setShowEditMeta(false);
      await onRefreshProject(project.id);
      setBanner({ type: 'success', text: 'Project metadata saved.' });
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || 'Failed to update metadata.' });
    } finally {
      setSavingMeta(false);
    }
  };

  const handleGrantAssent = async () => {
    try {
      setBanner(null);
      await api.approveProject(project.id);
      await onRefreshProject(project.id);
      setBanner({ type: 'success', text: 'Executive assent granted.' });
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || 'Failed to grant assent.' });
    }
  };

  const currentStageIndex = LIFECYCLE_CORE_STAGES.findIndex(s => s.key === project.status);

  return (
    <div className="space-y-4 text-xs">
      {/* Top Breadcrumb & Action Bar */}
      <div className="bg-white rounded-xl border border-[#DCE3DE] p-4 sm:p-5 shadow-xs space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#14532D] hover:underline cursor-pointer mb-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Project Register</span>
            </button>

            <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#52665A]">
              <span className="font-mono font-semibold text-[#14532D]">{project.project_code}</span>
              <span>·</span>
              <span>{project.docket_name || project.docket_abbreviation}</span>
              {project.project_category && (
                <>
                  <span>·</span>
                  <span className="font-medium text-[#24332B]">{project.project_category}</span>
                </>
              )}
              {project.project_type && (
                <>
                  <span>/</span>
                  <span>{project.project_type}</span>
                </>
              )}
            </div>

            <h2 className="text-lg font-bold text-[#14532D] tracking-tight">{project.title}</h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={project.status} />
            {project.approval_status === 'pending_approval' && canAssent && (
              <button
                type="button"
                onClick={handleGrantAssent}
                className="px-3 py-1.5 bg-[#14532D] hover:bg-[#166534] text-white rounded-md font-semibold text-xs cursor-pointer"
              >
                Grant Executive Assent
              </button>
            )}
            {canModify && (
              <button
                type="button"
                onClick={() => setShowEditMeta(prev => !prev)}
                className="px-3 py-1.5 border border-[#DCE3DE] bg-white hover:bg-[#F3F5F4] text-[#24332B] rounded-md font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5 text-[#14532D]" />
                <span>Edit Details</span>
              </button>
            )}
          </div>
        </div>

        {/* Summary Key Facts */}
        <div className="grid grid-cols-1 min-[420px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 pt-3 border-t border-[#DCE3DE]">
          <div>
            <span className="text-[10px] uppercase tracking-wider text-[#52665A] block">Location</span>
            <span className="font-semibold text-[#24332B]">
              {project.sub_county} · {project.ward}
            </span>
            {project.village_locality && (
              <span className="block text-[10px] text-[#52665A]">{project.village_locality}</span>
            )}
          </div>
          <div>
            <span className="text-[10px] uppercase tracking-wider text-[#52665A] block">GPS Coordinates</span>
            <span className="font-mono font-medium text-[#24332B] tabular-nums">
              {project.latitude && project.longitude
                ? `${Number(project.latitude).toFixed(4)}°N, ${Number(project.longitude).toFixed(4)}°E`
                : 'Unlocated'}
            </span>
          </div>
          <div>
            <span className="text-[10px] uppercase tracking-wider text-[#52665A] block">Schedule Window</span>
            <span className="font-medium text-[#24332B] tabular-nums">
              {project.start_date || '—'} → {project.expected_end_date || '—'}
            </span>
          </div>
          <div>
            <span className="text-[10px] uppercase tracking-wider text-[#52665A] block">Verified Progress</span>
            <span className="font-bold text-[#14532D] tabular-nums">
              {verifiedPct}% Verified
              {hasUnverifiedGap && (
                <span className="text-amber-700 font-medium"> ({reportedPct}% Reported)</span>
              )}
            </span>
          </div>
          <div>
            <span className="text-[10px] uppercase tracking-wider text-[#52665A] block">
              {isFieldOnly ? 'Financial Year' : 'Approved Budget'}
            </span>
            <span className="font-bold text-[#24332B] tabular-nums">
              {isFieldOnly ? `FY ${project.financial_year}` : formatKESFull(project.budget_allocated)}
            </span>
          </div>
        </div>
      </div>

      {banner && (
        <div
          className={`p-3 rounded-lg border flex items-center justify-between text-xs ${
            banner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <span>{banner.text}</span>
          <button type="button" onClick={() => setBanner(null)} className="font-semibold underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* Inline Metadata Edit Drawer */}
      {showEditMeta && canModify && (
        <form onSubmit={handleSaveMeta} className="bg-white rounded-xl border border-[#DCE3DE] p-4 space-y-3 shadow-xs">
          <h4 className="font-semibold text-[#14532D] text-xs">Update Implementation Metadata</h4>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-[#52665A] mb-1">Category</label>
              {categories.length > 0 ? (
                <select
                  value={metaCategory}
                  onChange={e => setMetaCategory(e.target.value)}
                  className="w-full border border-[#DCE3DE] rounded px-2.5 py-1.5 bg-white text-xs"
                >
                  <option value="">Select Category</option>
                  {categories.map(c => (
                    <option key={c.id} value={c.category_name}>{c.category_name}</option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={metaCategory}
                  onChange={e => setMetaCategory(e.target.value)}
                  className="w-full border border-[#DCE3DE] rounded px-2.5 py-1.5 text-xs"
                />
              )}
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#52665A] mb-1">Contractor Name</label>
              <input
                type="text"
                value={metaContractor}
                onChange={e => setMetaContractor(e.target.value)}
                className="w-full border border-[#DCE3DE] rounded px-2.5 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#52665A] mb-1">Contractor KRA PIN</label>
              <input
                type="text"
                value={metaContractorPin}
                onChange={e => setMetaContractorPin(e.target.value)}
                className="w-full border border-[#DCE3DE] rounded px-2.5 py-1.5 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#52665A] mb-1">Implementing Agency</label>
              <input
                type="text"
                value={metaAgency}
                onChange={e => setMetaAgency(e.target.value)}
                className="w-full border border-[#DCE3DE] rounded px-2.5 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#52665A] mb-1">Expected Completion</label>
              <input
                type="date"
                value={metaExpectedEnd}
                onChange={e => setMetaExpectedEnd(e.target.value)}
                className="w-full border border-[#DCE3DE] rounded px-2.5 py-1.5 text-xs"
              />
            </div>
            {!isFieldOnly && (
              <>
                <div>
                  <label className="block text-[11px] font-medium text-[#52665A] mb-1">Assigned Field Officer</label>
                  <select
                    value={metaFieldOfficer}
                    onChange={e => setMetaFieldOfficer(e.target.value)}
                    className="w-full border border-[#DCE3DE] rounded px-2.5 py-1.5 bg-white text-xs"
                  >
                    <option value="">Unassigned</option>
                    {docketStaff
                      .filter(s => ['field_officer', 'field_inspector', 'sub_county_officer', 'ward_officer', 'dept_officer'].includes(s.role))
                      .map(s => (
                        <option key={s.id} value={s.id}>{s.full_name} ({s.role})</option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#52665A] mb-1">Assigned Engineer</label>
                  <select
                    value={metaEngineer}
                    onChange={e => setMetaEngineer(e.target.value)}
                    className="w-full border border-[#DCE3DE] rounded px-2.5 py-1.5 bg-white text-xs"
                  >
                    <option value="">Unassigned</option>
                    {docketStaff
                      .filter(s => ['engineer', 'project_manager', 'dept_officer'].includes(s.role))
                      .map(s => (
                        <option key={s.id} value={s.id}>{s.full_name} ({s.role})</option>
                      ))}
                  </select>
                </div>
              </>
            )}
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowEditMeta(false)}
              className="px-3 py-1.5 border border-[#DCE3DE] rounded text-[#52665A] font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingMeta}
              className="px-4 py-1.5 bg-[#14532D] text-white rounded font-semibold hover:bg-[#166534] cursor-pointer"
            >
              {savingMeta ? 'Saving...' : 'Save Metadata'}
            </button>
          </div>
        </form>
      )}

      {/* Workspace Navigation Tabs */}
      <div className="bg-white rounded-xl border border-[#DCE3DE] overflow-hidden shadow-xs">
        <div className="flex border-b border-[#DCE3DE] bg-[#F3F5F4] px-3 pt-2 gap-1 overflow-x-auto">
          {(
            [
              { id: 'overview', label: 'Overview & Milestones', icon: Building2 },
              { id: 'lifecycle', label: `Lifecycle (${statusHistory.length})`, icon: ShieldCheck },
              { id: 'progress', label: `Field Progress (${progressUpdates.length})`, icon: TrendingUp },
              { id: 'inspections', label: `Inspections (${inspections.length})`, icon: ClipboardCheck },
              { id: 'media', label: `Docs & Photos (${documents.length + photos.length})`, icon: Camera },
              ...(!isFieldOnly ? [{ id: 'financials', label: 'Financial Tracking', icon: Coins }] : []),
              { id: 'timeline', label: `Audit Timeline (${timeline.length})`, icon: History },
            ] as const
          ).map(tab => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as DetailTab)}
                className={`px-3 py-2 border-b-2 font-semibold text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active
                    ? 'border-[#14532D] text-[#14532D] bg-white rounded-t-md'
                    : 'border-transparent text-[#52665A] hover:text-[#14532D]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* TAB: OVERVIEW */}
        {activeTab === 'overview' && (
          <div className="p-5 space-y-5">
            {/* Planned vs Actual vs Verified Progress Comparison */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 rounded-lg border border-[#DCE3DE] bg-[#F3F5F4]">
              <div>
                <div className="flex items-center justify-between text-[11px] font-semibold text-[#52665A] mb-1.5">
                  <span>Schedule Planned Progress</span>
                  <span className="tabular-nums text-[#24332B]">{plannedPct}%</span>
                </div>
                <div className="w-full h-2 bg-white rounded-full overflow-hidden border border-[#DCE3DE]">
                  <div className="h-full bg-slate-500 rounded-full" style={{ width: `${Math.min(100, plannedPct)}%` }} />
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between text-[11px] font-semibold text-[#52665A] mb-1.5">
                  <span>Supervisor-Verified Progress</span>
                  <span className="tabular-nums text-[#14532D]">{verifiedPct}%</span>
                </div>
                <div className="w-full h-2 bg-white rounded-full overflow-hidden border border-[#DCE3DE]">
                  <div className="h-full bg-[#14532D] rounded-full" style={{ width: `${Math.min(100, verifiedPct)}%` }} />
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between text-[11px] font-semibold text-[#52665A] mb-1.5">
                  <span>Latest Field-Reported Progress</span>
                  <span className={`tabular-nums ${hasUnverifiedGap ? 'text-amber-700' : 'text-[#14532D]'}`}>
                    {reportedPct}% {hasUnverifiedGap ? '(Pending Verification)' : ''}
                  </span>
                </div>
                <div className="w-full h-2 bg-white rounded-full overflow-hidden border border-[#DCE3DE]">
                  <div
                    className={`h-full rounded-full ${hasUnverifiedGap ? 'bg-[#D4A72C]' : 'bg-emerald-600'}`}
                    style={{ width: `${Math.min(100, reportedPct)}%` }}
                  />
                </div>
              </div>
            </div>

            {project.description && (
              <div>
                <h4 className="font-semibold text-[#14532D] mb-1.5">Project Description &amp; Development Programme</h4>
                <p className="text-[#24332B] leading-relaxed p-3 rounded-lg border border-[#DCE3DE] bg-white">
                  {project.description}
                </p>
                {project.development_programme && (
                  <p className="text-[11px] text-[#52665A] mt-1.5">
                    Programme Linkage: <strong className="text-[#14532D]">{project.development_programme}</strong>
                  </p>
                )}
              </div>
            )}

            {/* Contractor & Personnel Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-lg border border-[#DCE3DE] space-y-2 min-w-0">
                <h4 className="font-semibold text-[#14532D]">Contractor &amp; Implementing Agency</h4>
                <div className="space-y-1.5 text-xs">
                  <div className="flex flex-wrap justify-between gap-2">
                    <span className="text-[#52665A]">Contractor</span>
                    <span className="font-medium text-[#24332B] text-right break-words">{project.contractor_name || 'In-House / Departmental'}</span>
                  </div>
                  <div className="flex flex-wrap justify-between gap-2">
                    <span className="text-[#52665A]">KRA PIN</span>
                    <span className="font-mono text-[#24332B]">{project.contractor_pin || 'Not Recorded'}</span>
                  </div>
                  <div className="flex flex-wrap justify-between gap-2">
                    <span className="text-[#52665A]">Contact</span>
                    <span className="text-[#24332B]">{project.contractor_contact || 'Not Recorded'}</span>
                  </div>
                  <div className="flex flex-wrap justify-between gap-2">
                    <span className="text-[#52665A]">Implementing Agency</span>
                    <span className="text-[#24332B] text-right break-words">{project.implementing_agency || project.docket_name}</span>
                  </div>
                  <div className="flex flex-wrap justify-between gap-2">
                    <span className="text-[#52665A]">Procurement Ref</span>
                    <span className="font-mono text-[#24332B]">{project.procurement_ref || 'Pending'}</span>
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-lg border border-[#DCE3DE] space-y-2 min-w-0">
                <h4 className="font-semibold text-[#14532D]">Assigned Implementation Officers</h4>
                <div className="space-y-1.5 text-xs">
                  <div className="flex flex-wrap justify-between gap-2">
                    <span className="text-[#52665A]">Project Manager</span>
                    <span className="font-medium text-[#24332B] text-right break-words">{project.project_manager_name || 'Departmental Lead'}</span>
                  </div>
                  <div className="flex flex-wrap justify-between gap-2">
                    <span className="text-[#52665A]">Site Engineer</span>
                    <span className="font-medium text-[#24332B] text-right break-words">{project.assigned_engineer_name || 'Unassigned'}</span>
                  </div>
                  <div className="flex flex-wrap justify-between gap-2">
                    <span className="text-[#52665A]">Field Officer</span>
                    <span className="font-medium text-[#24332B] text-right break-words">{project.assigned_field_officer_name || 'Unassigned'}</span>
                  </div>
                  <div className="flex flex-wrap justify-between gap-2">
                    <span className="text-[#52665A]">Executive Approval</span>
                    <span className="font-medium capitalize text-[#24332B]">{String(project.approval_status).replace(/_/g, ' ')}</span>
                  </div>
                  {project.handover_certificate_no && (
                    <div className="flex flex-wrap justify-between gap-2">
                      <span className="text-[#52665A]">Handover Certificate</span>
                      <span className="font-mono font-semibold text-emerald-700 text-right break-words">
                        {project.handover_certificate_no} ({project.handed_over_to || 'User Dept'})
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Challenges & Recommendations */}
            {(project.challenges || project.corrective_actions) && (
              <div className="p-4 rounded-lg border border-amber-200 bg-amber-50 space-y-1.5">
                <h4 className="font-semibold text-amber-900 flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-amber-700" />
                  <span>Active Challenges &amp; Technical Recommendations</span>
                </h4>
                {project.challenges && <p className="text-amber-900"><strong>Challenges:</strong> {project.challenges}</p>}
                {project.corrective_actions && <p className="text-amber-900"><strong>Recommendations:</strong> {project.corrective_actions}</p>}
              </div>
            )}

            {/* Milestones Table */}
            <div className="space-y-2">
              <h4 className="font-semibold text-[#14532D]">Project Milestones ({milestones.length})</h4>
              {milestones.length === 0 ? (
                <p className="text-[#52665A] p-4 border border-[#DCE3DE] rounded-lg">No milestones defined for this project.</p>
              ) : (
                <div className="border border-[#DCE3DE] rounded-lg overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F3F5F4] text-[#52665A] uppercase text-[10px] font-semibold">
                      <tr>
                        <th className="py-2.5 px-3">Milestone Deliverable</th>
                        <th className="py-2.5 px-3">Due Date</th>
                        <th className="py-2.5 px-3 text-right">Weight</th>
                        <th className="py-2.5 px-3">Status</th>
                        {canModify && <th className="py-2.5 px-3 text-right">Action</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#DCE3DE]">
                      {milestones.map(ms => (
                        <tr key={ms.id} className="hover:bg-[#F3F5F4]/60">
                          <td className="py-2.5 px-3 font-medium text-[#24332B]">{ms.title}</td>
                          <td className="py-2.5 px-3 font-mono tabular-nums text-[#52665A]">{ms.due_date}</td>
                          <td className="py-2.5 px-3 text-right tabular-nums font-medium">{ms.weight_percentage}%</td>
                          <td className="py-2.5 px-3"><StatusBadge status={ms.status} /></td>
                          {canModify && (
                            <td className="py-2.5 px-3 text-right">
                              <button
                                type="button"
                                onClick={() => handleToggleMilestone(ms.id, ms.status)}
                                className="text-[#14532D] font-semibold hover:underline cursor-pointer"
                              >
                                {ms.status === 'completed' ? 'Reopen' : 'Mark Complete'}
                              </button>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB: LIFECYCLE WORKFLOW */}
        {activeTab === 'lifecycle' && (
          <div className="p-5 space-y-5">
            {/* Visual 7-Stage Pipeline */}
            <div className="space-y-2">
              <h4 className="font-semibold text-[#14532D]">Core Lifecycle Stage Progression</h4>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                {LIFECYCLE_CORE_STAGES.map((stage, idx) => {
                  const isCurrent = project.status === stage.key;
                  const isPassed = currentStageIndex > idx;
                  return (
                    <div
                      key={stage.key}
                      className={`p-2.5 rounded-lg border text-center transition-colors ${
                        isCurrent
                          ? 'bg-[#14532D] text-white border-[#14532D] font-semibold'
                          : isPassed
                          ? 'bg-emerald-50 text-emerald-900 border-emerald-200 font-medium'
                          : 'bg-[#F3F5F4] text-[#52665A] border-[#DCE3DE]'
                      }`}
                    >
                      <span className="text-[10px] block tabular-nums opacity-75">Stage {idx + 1}</span>
                      <span className="text-[11px] leading-tight block mt-0.5">{stage.label}</span>
                    </div>
                  );
                })}
              </div>
              {LIFECYCLE_EXCEPTION_STATUSES.some(e => e.key === project.status) && (
                <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-rose-900 font-semibold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600" />
                  <span>Exception State Active: {String(project.status).replace(/_/g, ' ').toUpperCase()}</span>
                </div>
              )}
            </div>

            {/* Transition Form */}
            {canModify && (
              <form onSubmit={handleLifecycleSubmit} className="p-4 rounded-lg border border-[#DCE3DE] bg-[#F3F5F4] space-y-3">
                <h4 className="font-semibold text-[#14532D]">Transition Lifecycle Status</h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-[#52665A] mb-1">Target Stage</label>
                    <select
                      value={targetStatus}
                      onChange={e => setTargetStatus(e.target.value)}
                      className="w-full border border-[#DCE3DE] rounded px-2.5 py-2 bg-white text-xs font-medium"
                    >
                      {ALL_LIFECYCLE_STATUSES.map(st => (
                        <option key={st.key} value={st.key}>{st.label}</option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-medium text-[#52665A] mb-1">Reason / Technical Remarks</label>
                    <input
                      type="text"
                      value={transitionNotes}
                      onChange={e => setTransitionNotes(e.target.value)}
                      placeholder="State justification or committee resolution reference..."
                      className="w-full border border-[#DCE3DE] rounded px-2.5 py-2 bg-white text-xs"
                    />
                  </div>
                </div>

                {targetStatus === 'handed_over' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-[#52665A] mb-1">Handed Over To (Receiving Officer / Facility Committee)</label>
                      <input
                        type="text"
                        value={handoverTo}
                        onChange={e => setHandoverTo(e.target.value)}
                        placeholder="e.g. Kapcherop Health Facility Management Committee"
                        className="w-full border border-[#DCE3DE] rounded px-2.5 py-2 bg-white text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[#52665A] mb-1">Handover Certificate No. (optional)</label>
                      <input
                        type="text"
                        value={handoverCert}
                        onChange={e => setHandoverCert(e.target.value)}
                        placeholder="Auto-generated if blank"
                        className="w-full border border-[#DCE3DE] rounded px-2.5 py-2 bg-white text-xs font-mono"
                      />
                    </div>
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={transitioning}
                    className="px-4 py-1.5 bg-[#14532D] hover:bg-[#166534] text-white rounded font-semibold cursor-pointer disabled:opacity-60"
                  >
                    {transitioning ? 'Applying...' : 'Commit Status Transition'}
                  </button>
                </div>
              </form>
            )}

            {/* Immutable Status History */}
            <div className="space-y-2">
              <h4 className="font-semibold text-[#14532D]">Immutable Status Transition History ({statusHistory.length})</h4>
              {statusHistory.length === 0 ? (
                <p className="text-[#52665A] p-4 border border-[#DCE3DE] rounded-lg">No lifecycle transitions recorded yet.</p>
              ) : (
                <div className="border border-[#DCE3DE] rounded-lg overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F3F5F4] text-[#52665A] uppercase text-[10px] font-semibold">
                      <tr>
                        <th className="py-2 px-3">Date &amp; Time</th>
                        <th className="py-2 px-3">Transition</th>
                        <th className="py-2 px-3">Remarks</th>
                        <th className="py-2 px-3">Officer</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#DCE3DE]">
                      {statusHistory.map(h => (
                        <tr key={h.id}>
                          <td className="py-2 px-3 font-mono tabular-nums text-[#52665A] whitespace-nowrap">
                            {h.created_at?.slice(0, 16).replace('T', ' ')}
                          </td>
                          <td className="py-2 px-3 font-medium text-[#24332B]">
                            {h.from_status.replace(/_/g, ' ')} → <strong className="text-[#14532D]">{h.to_status.replace(/_/g, ' ')}</strong>
                          </td>
                          <td className="py-2 px-3 text-[#52665A]">{h.reason_notes || '—'}</td>
                          <td className="py-2 px-3 text-[#24332B]">
                            {h.performed_by_name} · <span className="text-[#52665A]">{h.performed_by_role}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB: FIELD PROGRESS & VERIFICATION */}
        {activeTab === 'progress' && (
          <div className="p-5 space-y-5">
            {canModify && (
              <form onSubmit={handleProgressSubmit} className="p-4 rounded-lg border border-[#DCE3DE] bg-[#F3F5F4] space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-semibold text-[#14532D]">Submit Field Progress Observation</h4>
                  <span className="text-[11px] text-[#52665A]">
                    {isSupervisor ? 'Supervisor submission auto-verified' : 'Field submission queued for CECM/CO verification'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-[#52665A] mb-1">
                      Observed Physical Progress: <strong className="text-[#14532D] tabular-nums">{progPct}%</strong>
                    </label>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={progPct}
                      onChange={e => setProgPct(Number(e.target.value))}
                      className="w-full accent-[#14532D]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#52665A] mb-1">Reporting Period</label>
                    <input
                      type="text"
                      value={reportingPeriod}
                      onChange={e => setReportingPeriod(e.target.value)}
                      className="w-full border border-[#DCE3DE] rounded px-2.5 py-1.5 bg-white text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#52665A] mb-1">Site Observation Date</label>
                    <input
                      type="date"
                      value={inspectionDate}
                      onChange={e => setInspectionDate(e.target.value)}
                      className="w-full border border-[#DCE3DE] rounded px-2.5 py-1.5 bg-white text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-[#52665A] mb-1">Work Completed &amp; Physical Observations *</label>
                  <textarea
                    rows={2}
                    required
                    value={workCompleted}
                    onChange={e => setWorkCompleted(e.target.value)}
                    placeholder="Document verified physical works, quantities, and site status..."
                    className="w-full border border-[#DCE3DE] rounded px-2.5 py-1.5 bg-white text-xs"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-[#52665A] mb-1">Challenges / Risks</label>
                    <input
                      type="text"
                      value={challenges}
                      onChange={e => setChallenges(e.target.value)}
                      placeholder="Weather, supply, access..."
                      className="w-full border border-[#DCE3DE] rounded px-2.5 py-1.5 bg-white text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#52665A] mb-1">Recommendations</label>
                    <input
                      type="text"
                      value={recommendations}
                      onChange={e => setRecommendations(e.target.value)}
                      placeholder="Corrective action required"
                      className="w-full border border-[#DCE3DE] rounded px-2.5 py-1.5 bg-white text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#52665A] mb-1">Site Lat (°N)</label>
                    <input
                      type="number"
                      step="any"
                      value={updLat}
                      onChange={e => setUpdLat(e.target.value)}
                      className="w-full border border-[#DCE3DE] rounded px-2.5 py-1.5 bg-white text-xs font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#52665A] mb-1">Site Lng (°E)</label>
                    <input
                      type="number"
                      step="any"
                      value={updLng}
                      onChange={e => setUpdLng(e.target.value)}
                      className="w-full border border-[#DCE3DE] rounded px-2.5 py-1.5 bg-white text-xs font-mono tabular-nums"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={submittingProgress}
                    className="px-4 py-1.5 bg-[#14532D] hover:bg-[#166534] text-white rounded font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{submittingProgress ? 'Submitting...' : 'Record Progress Update'}</span>
                  </button>
                </div>
              </form>
            )}

            {/* Immutable Progress History with Supervisor Verification */}
            <div className="space-y-2.5">
              <h4 className="font-semibold text-[#14532D]">Progress History &amp; Verification Ledger ({progressUpdates.length})</h4>
              {progressUpdates.length === 0 ? (
                <p className="text-[#52665A] p-4 border border-[#DCE3DE] rounded-lg">No progress updates submitted for this project yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {progressUpdates.map(u => {
                    const vStatus = u.verification_status || 'submitted';
                    return (
                      <div key={u.id} className="p-3.5 rounded-lg border border-[#DCE3DE] bg-white space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-[#14532D] tabular-nums">
                              {u.previous_progress_percentage !== null && u.previous_progress_percentage !== undefined
                                ? `${u.previous_progress_percentage}% → ${u.progress_percentage}%`
                                : `${u.progress_percentage}%`}
                            </span>
                            <span className="text-[#52665A]">· {u.reporting_period}</span>
                            <StatusBadge status={vStatus} />
                          </div>
                          <span className="font-mono text-[11px] text-[#52665A] tabular-nums">
                            {u.inspection_date || u.created_at?.slice(0, 10)}
                          </span>
                        </div>

                        <p className="text-[#24332B]">{u.work_completed}</p>
                        {(u.challenges || u.recommendations || u.required_intervention) && (
                          <div className="text-[11px] bg-amber-50 border border-amber-200 rounded p-2 text-amber-900 space-y-0.5">
                            {u.challenges && <p><strong>Challenges:</strong> {u.challenges}</p>}
                            {(u.recommendations || u.required_intervention) && (
                              <p><strong>Recommendations:</strong> {u.recommendations || u.required_intervention}</p>
                            )}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[#DCE3DE] text-[11px] text-[#52665A]">
                          <div>
                            Reported by <strong className="text-[#24332B]">{u.reported_by_name}</strong>
                            {u.verified_by_name && (
                              <span> · Verified by <strong className="text-emerald-700">{u.verified_by_name}</strong></span>
                            )}
                          </div>

                          {isSupervisor && ['submitted', 'awaiting_verification', 'evidence_requested'].includes(vStatus) && (
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleVerifyProgress(u.id, 'verified')}
                                className="px-2.5 py-1 bg-[#14532D] text-white rounded font-semibold hover:bg-[#166534] cursor-pointer"
                              >
                                Verify Progress
                              </button>
                              <button
                                type="button"
                                onClick={() => handleVerifyProgress(u.id, 'rejected')}
                                className="px-2.5 py-1 bg-rose-50 text-rose-700 border border-rose-200 rounded font-semibold hover:bg-rose-100 cursor-pointer"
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
          </div>
        )}

        {/* TAB: INSPECTIONS */}
        {activeTab === 'inspections' && (
          <div className="p-5 space-y-5">
            {canModify && (
              <form onSubmit={handleRecordInspection} className="p-4 rounded-lg border border-[#DCE3DE] bg-[#F3F5F4] space-y-3">
                <h4 className="font-semibold text-[#14532D]">Log Field Technical Inspection</h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-[#52665A] mb-1">Inspection Date</label>
                    <input
                      type="date"
                      value={inspDate}
                      onChange={e => setInspDate(e.target.value)}
                      className="w-full border border-[#DCE3DE] rounded px-2.5 py-1.5 bg-white text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#52665A] mb-1">Inspection Outcome</label>
                    <select
                      value={inspStatus}
                      onChange={e => setInspStatus(e.target.value as any)}
                      className="w-full border border-[#DCE3DE] rounded px-2.5 py-1.5 bg-white text-xs"
                    >
                      <option value="passed">Passed — Compliant</option>
                      <option value="conditional">Conditional — Snags Noted</option>
                      <option value="failed">Failed — Remediation Ordered</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#52665A] mb-1">Workmanship Rating ({inspRating}/5)</label>
                    <input
                      type="range"
                      min={1}
                      max={5}
                      value={inspRating}
                      onChange={e => setInspRating(Number(e.target.value))}
                      className="w-full accent-[#14532D]"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-[#52665A] mb-1">Snags / Defects Identified</label>
                    <input
                      type="text"
                      value={inspSnags}
                      onChange={e => setInspSnags(e.target.value)}
                      placeholder="Optional technical snags..."
                      className="w-full border border-[#DCE3DE] rounded px-2.5 py-1.5 bg-white text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#52665A] mb-1">Recommendation *</label>
                    <input
                      type="text"
                      required
                      value={inspRec}
                      onChange={e => setInspRec(e.target.value)}
                      placeholder="Inspector finding and required next action"
                      className="w-full border border-[#DCE3DE] rounded px-2.5 py-1.5 bg-white text-xs"
                    />
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={submittingInsp}
                    className="px-4 py-1.5 bg-[#14532D] hover:bg-[#166534] text-white rounded font-semibold cursor-pointer"
                  >
                    {submittingInsp ? 'Logging...' : 'Record Inspection'}
                  </button>
                </div>
              </form>
            )}

            <div className="space-y-2">
              <h4 className="font-semibold text-[#14532D]">Inspection History ({inspections.length})</h4>
              {inspections.length === 0 ? (
                <p className="text-[#52665A] p-4 border border-[#DCE3DE] rounded-lg">No site inspections recorded for this project yet.</p>
              ) : (
                <div className="space-y-2">
                  {inspections.map(insp => (
                    <div key={insp.id} className="p-3.5 rounded-lg border border-[#DCE3DE] bg-white space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-[#24332B]">{insp.inspector_name || 'County Engineer'}</span>
                          <StatusBadge status={insp.status} />
                          <span className="text-[11px] text-[#52665A] tabular-nums">Rating {insp.workmanship_rating}/5</span>
                        </div>
                        <span className="font-mono text-[11px] text-[#52665A]">{insp.inspection_date?.slice(0, 10)}</span>
                      </div>
                      <p className="text-[#24332B]">{insp.recommendation}</p>
                      {insp.snags_identified && (
                        <p className="text-[11px] text-amber-800"><strong>Snags:</strong> {insp.snags_identified}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB: DOCUMENTS & SITE PHOTOGRAPHS */}
        {activeTab === 'media' && (
          <div className="p-5 space-y-6">
            {/* Documents Section */}
            <div className="space-y-3">
              <h4 className="font-semibold text-[#14532D] flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-[#D4A72C]" />
                <span>Project Documents ({documents.length})</span>
              </h4>

              {canModify && (
                <form onSubmit={handleUploadDoc} className="p-4 rounded-lg border border-[#DCE3DE] bg-[#F3F5F4] space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                    <select
                      value={docType}
                      onChange={e => setDocType(e.target.value)}
                      className="border border-[#DCE3DE] rounded px-2.5 py-1.5 bg-white text-xs"
                    >
                      {PROJECT_DOC_TYPE_OPTIONS.map(opt => (
                        <option key={opt.key} value={opt.key}>{opt.label}</option>
                      ))}
                    </select>
                    <input
                      type="text"
                      required
                      value={docTitle}
                      onChange={e => setDocTitle(e.target.value)}
                      placeholder="Document title *"
                      className="border border-[#DCE3DE] rounded px-2.5 py-1.5 bg-white text-xs"
                    />
                    <input
                      type="text"
                      required
                      value={docUrlOrData}
                      onChange={e => setDocUrlOrData(e.target.value)}
                      placeholder="File URL or select local file →"
                      className="border border-[#DCE3DE] rounded px-2.5 py-1.5 bg-white text-xs"
                    />
                    <div className="flex items-center gap-1.5">
                      <label className="px-2.5 py-1.5 bg-white border border-[#DCE3DE] rounded text-xs font-medium text-[#14532D] cursor-pointer flex items-center gap-1">
                        <Upload className="w-3.5 h-3.5" />
                        <span>Browse</span>
                        <input type="file" onChange={handleDocFile} className="hidden" />
                      </label>
                      <button
                        type="submit"
                        disabled={uploadingDoc || !docTitle.trim() || !docUrlOrData.trim()}
                        className="flex-1 px-3 py-1.5 bg-[#14532D] text-white rounded font-semibold hover:bg-[#166534] cursor-pointer disabled:opacity-50"
                      >
                        {uploadingDoc ? 'Saving...' : 'Upload'}
                      </button>
                    </div>
                  </div>
                </form>
              )}

              {documents.length === 0 ? (
                <p className="text-[#52665A] p-3.5 border border-[#DCE3DE] rounded-lg">No project documents attached yet.</p>
              ) : (
                <div className="border border-[#DCE3DE] rounded-lg overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F3F5F4] text-[#52665A] uppercase text-[10px] font-semibold">
                      <tr>
                        <th className="py-2 px-3">Title &amp; File</th>
                        <th className="py-2 px-3">Classification</th>
                        <th className="py-2 px-3">Uploaded By</th>
                        <th className="py-2 px-3">Verification</th>
                        <th className="py-2 px-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#DCE3DE]">
                      {documents.map(doc => (
                        <tr key={doc.id}>
                          <td className="py-2 px-3 font-medium text-[#24332B]">{doc.title}</td>
                          <td className="py-2 px-3 capitalize text-[#52665A]">{doc.doc_type.replace(/_/g, ' ')}</td>
                          <td className="py-2 px-3 text-[#52665A]">{doc.uploaded_by_name}</td>
                          <td className="py-2 px-3"><StatusBadge status={doc.verification_status} /></td>
                          <td className="py-2 px-3 text-right">
                            <div className="flex items-center justify-end gap-2">
                              <a
                                href={doc.file_url_or_data}
                                download={doc.file_name || doc.title}
                                target="_blank"
                                rel="noreferrer"
                                className="text-[#14532D] font-semibold hover:underline inline-flex items-center gap-1"
                              >
                                <ExternalLink className="w-3 h-3" />
                                <span>Open</span>
                              </a>
                              {isSupervisor && doc.verification_status === 'submitted' && (
                                <button
                                  type="button"
                                  onClick={() => handleVerifyDocument(doc.id, 'verified')}
                                  className="text-emerald-700 font-semibold hover:underline cursor-pointer"
                                >
                                  Verify
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Site Photographs Section */}
            <div className="space-y-3 pt-4 border-t border-[#DCE3DE]">
              <h4 className="font-semibold text-[#14532D] flex items-center gap-1.5">
                <Camera className="w-4 h-4 text-[#D4A72C]" />
                <span>Site Evidence Photographs ({photos.length})</span>
              </h4>

              {canModify && (
                <form onSubmit={handleUploadPhoto} className="p-4 rounded-lg border border-[#DCE3DE] bg-[#F3F5F4] space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                    <input
                      type="text"
                      value={photoCaption}
                      onChange={e => setPhotoCaption(e.target.value)}
                      placeholder="Photo caption / stage"
                      className="border border-[#DCE3DE] rounded px-2.5 py-1.5 bg-white text-xs"
                    />
                    <input
                      type="text"
                      value={photoDesc}
                      onChange={e => setPhotoDesc(e.target.value)}
                      placeholder="Site observation notes"
                      className="border border-[#DCE3DE] rounded px-2.5 py-1.5 bg-white text-xs"
                    />
                    <input
                      type="text"
                      required
                      value={photoUrl}
                      onChange={e => setPhotoUrl(e.target.value)}
                      placeholder="Photo URL or choose image →"
                      className="border border-[#DCE3DE] rounded px-2.5 py-1.5 bg-white text-xs"
                    />
                    <div className="flex items-center gap-1.5">
                      <label className="px-2.5 py-1.5 bg-white border border-[#DCE3DE] rounded text-xs font-medium text-[#14532D] cursor-pointer flex items-center gap-1">
                        <Upload className="w-3.5 h-3.5" />
                        <span>Photo</span>
                        <input type="file" accept="image/*" onChange={handlePhotoFile} className="hidden" />
                      </label>
                      <button
                        type="submit"
                        disabled={uploadingPhoto || !photoUrl.trim()}
                        className="flex-1 px-3 py-1.5 bg-[#14532D] text-white rounded font-semibold hover:bg-[#166534] cursor-pointer disabled:opacity-50"
                      >
                        {uploadingPhoto ? 'Uploading...' : 'Save'}
                      </button>
                    </div>
                  </div>
                </form>
              )}

              {photos.length === 0 ? (
                <p className="text-[#52665A] p-3.5 border border-[#DCE3DE] rounded-lg">No site photographs uploaded yet.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {photos.map(ph => {
                    const vStat = ph.verification_status || (ph.approval_status === 'approved' ? 'verified' : 'submitted');
                    return (
                      <div key={ph.id} className="rounded-lg border border-[#DCE3DE] overflow-hidden bg-white">
                        <img
                          src={ph.photo_url}
                          alt={ph.caption || 'Site photo'}
                          className="w-full h-36 object-cover bg-slate-100"
                        />
                        <div className="p-2.5 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="font-semibold text-[#24332B] truncate">{ph.caption}</p>
                            <StatusBadge status={vStat} />
                          </div>
                          {ph.description && <p className="text-[11px] text-[#52665A]">{ph.description}</p>}
                          <div className="flex items-center justify-between text-[10px] text-[#52665A] pt-1 border-t border-[#DCE3DE] tabular-nums">
                            <span>{ph.submitter_name || 'Officer'}</span>
                            <span>
                              {ph.latitude && ph.longitude
                                ? `${Number(ph.latitude).toFixed(3)}°N, ${Number(ph.longitude).toFixed(3)}°E`
                                : (ph.captured_at || ph.created_at || '').slice(0, 10)}
                            </span>
                          </div>
                          {isSupervisor && ['submitted', 'awaiting_verification', 'evidence_requested'].includes(vStat) && (
                            <div className="flex items-center gap-1.5 pt-1">
                              <button
                                type="button"
                                onClick={() => handleVerifyPhoto(ph.id, 'verified')}
                                className="flex-1 py-1 bg-[#14532D] text-white rounded font-semibold text-[11px] cursor-pointer"
                              >
                                Verify
                              </button>
                              <button
                                type="button"
                                onClick={() => handleVerifyPhoto(ph.id, 'rejected')}
                                className="flex-1 py-1 bg-rose-50 text-rose-700 border border-rose-200 rounded font-semibold text-[11px] cursor-pointer"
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
          </div>
        )}

        {/* TAB: FINANCIAL TRACKING */}
        {activeTab === 'financials' && !isFieldOnly && (
          <div className="p-5 space-y-5">
            {!fin ? (
              <p className="text-[#52665A]">Financial data unavailable.</p>
            ) : (
              <>
                <div className="grid grid-cols-1 min-[420px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
                  <div className="p-3.5 rounded-lg border border-[#DCE3DE] bg-[#F3F5F4]">
                    <span className="text-[10px] uppercase text-[#52665A] block">Approved Budget</span>
                    <span className="text-sm font-bold text-[#14532D] tabular-nums">{formatKESFull(fin.approvedBudget)}</span>
                  </div>
                  <div className="p-3.5 rounded-lg border border-[#DCE3DE] bg-[#F3F5F4]">
                    <span className="text-[10px] uppercase text-[#52665A] block">Contract Sum</span>
                    <span className="text-sm font-bold text-[#24332B] tabular-nums">{formatKESFull(fin.contractSum)}</span>
                  </div>
                  <div className="p-3.5 rounded-lg border border-[#DCE3DE] bg-[#F3F5F4]">
                    <span className="text-[10px] uppercase text-[#52665A] block">Actual Expenditure</span>
                    <span className="text-sm font-bold text-[#14532D] tabular-nums">{formatKESFull(fin.actualExpenditure)}</span>
                  </div>
                  <div className="p-3.5 rounded-lg border border-[#DCE3DE] bg-[#F3F5F4]">
                    <span className="text-[10px] uppercase text-[#52665A] block">Active Commitments</span>
                    <span className="text-sm font-bold text-amber-800 tabular-nums">{formatKESFull(fin.activeCommitments)}</span>
                  </div>
                  <div className="p-3.5 rounded-lg border border-[#DCE3DE] bg-[#F3F5F4]">
                    <span className="text-[10px] uppercase text-[#52665A] block">Remaining Balance</span>
                    <span className="text-sm font-bold text-[#24332B] tabular-nums">
                      {formatKESFull(fin.remainingBalance)} ({fin.utilizationPct}% Utilized)
                    </span>
                  </div>
                </div>

                {/* Linked Expenditure Vouchers */}
                <div className="space-y-2">
                  <h4 className="font-semibold text-[#14532D]">Recorded Expenditure Vouchers ({fin.expenditures.length})</h4>
                  {fin.expenditures.length === 0 ? (
                    <p className="text-[#52665A] p-3.5 border border-[#DCE3DE] rounded-lg">
                      No posted IFMIS/county expenditure vouchers linked to this project yet.
                    </p>
                  ) : (
                    <div className="border border-[#DCE3DE] rounded-lg overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[#F3F5F4] text-[#52665A] uppercase text-[10px] font-semibold">
                          <tr>
                            <th className="py-2 px-3">Voucher Ref</th>
                            <th className="py-2 px-3">Date</th>
                            <th className="py-2 px-3">Description / Supplier</th>
                            <th className="py-2 px-3 text-right">Amount</th>
                            <th className="py-2 px-3">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#DCE3DE]">
                          {fin.expenditures.map((ex: any) => (
                            <tr key={ex.id}>
                              <td className="py-2 px-3 font-mono font-semibold text-[#14532D]">{ex.expenditure_ref}</td>
                              <td className="py-2 px-3 font-mono tabular-nums text-[#52665A]">{ex.transaction_date}</td>
                              <td className="py-2 px-3 text-[#24332B]">
                                {ex.description}
                                {ex.supplier_name ? ` · ${ex.supplier_name}` : ''}
                              </td>
                              <td className="py-2 px-3 text-right font-semibold tabular-nums">{formatKESFull(ex.amount)}</td>
                              <td className="py-2 px-3"><StatusBadge status={ex.status} /></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Linked Contracts & IPCs */}
                {(fin.contracts.length > 0 || fin.paymentCertificates.length > 0) && (
                  <div className="space-y-2">
                    <h4 className="font-semibold text-[#14532D]">
                      Linked Contracts ({fin.contracts.length}) &amp; Payment Certificates ({fin.paymentCertificates.length})
                    </h4>
                    <div className="space-y-1.5">
                      {fin.paymentCertificates.map((ipc: any) => (
                        <div key={ipc.id} className="p-2.5 border border-[#DCE3DE] rounded flex items-center justify-between">
                          <div>
                            <span className="font-mono font-semibold text-[#14532D]">{ipc.certificate_number}</span>
                            <span className="text-[#52665A] ml-2">{ipc.milestone_description || 'Interim Payment Certificate'}</span>
                          </div>
                          <div className="flex items-center gap-3 tabular-nums">
                            <span className="font-semibold">{formatKESFull(ipc.certified_amount)}</span>
                            <StatusBadge status={ipc.status} />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* TAB: CHRONOLOGICAL AUDIT TIMELINE */}
        {activeTab === 'timeline' && (
          <div className="p-5 space-y-3">
            <h4 className="font-semibold text-[#14532D]">Unified Chronological Project Timeline ({timeline.length})</h4>
            {timeline.length === 0 ? (
              <p className="text-[#52665A] p-4 border border-[#DCE3DE] rounded-lg">No activity events recorded yet.</p>
            ) : (
              <div className="space-y-2">
                {timeline.map(ev => (
                  <div key={ev.id} className="p-3 rounded-lg border border-[#DCE3DE] bg-white flex flex-wrap items-start justify-between gap-2 sm:gap-3">
                    <div className="space-y-0.5 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-[#14532D]">{ev.title}</span>
                        <span className="text-[10px] uppercase text-[#52665A]">{ev.eventCategory}</span>
                        {ev.verificationStatus && <StatusBadge status={ev.verificationStatus} />}
                      </div>
                      <p className="text-[#24332B]">{ev.summary}</p>
                      <p className="text-[11px] text-[#52665A]">
                        Actor: {ev.actor}
                        {ev.actorRole ? ` (${ev.actorRole})` : ''}
                      </p>
                    </div>
                    <span className="font-mono text-[11px] text-[#52665A] tabular-nums shrink-0">
                      {ev.timestamp?.slice(0, 16).replace('T', ' ')}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
