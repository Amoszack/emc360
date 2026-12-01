import React, { useState, useEffect, useMemo } from 'react';
import { api } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import type {
  Project,
  Docket,
  Inspection,
  ProjectProgressUpdate,
  ProjectDocumentRecord,
  ProjectPhotoRecord,
  ContractorSummary,
  ProjectFinancialsOverviewResponse,
  ProjectDashboardAnalytics,
  ProjectCategoryConfig,
} from '../../types';
import { StatusBadge } from '../common/StatusBadge';
import {
  ALL_SUBCOUNTIES,
  PROJECT_DOC_TYPE_OPTIONS,
  formatKES,
  formatKESFull,
  exportRowsToCsv,
} from './projectConstants';
import { autoPickCountyLocation } from '../../lib/locationAutoPick';
import {
  ClipboardCheck,
  TrendingUp,
  FileText,
  Camera,
  Building2,
  Coins,
  FileBarChart2,
  CheckCircle2,
  XCircle,
  Search,
  Download,
  Printer,
  Plus,
  X,
  ExternalLink,
  ChevronDown,
  ChevronRight,
  AlertTriangle,
  MapPin,
  ShieldCheck,
  Upload,
  Layers,
  Navigation,
} from 'lucide-react';

// =========================================================================
// 1. PROJECT INSPECTIONS VIEW
// =========================================================================
export const ProjectInspectionsView: React.FC<{
  projects: Project[];
  docketId?: string;
  onSelectProject: (projectId: string) => void;
  onRefreshParent?: () => void;
}> = ({ projects, docketId, onSelectProject, onRefreshParent }) => {
  const { hasRole } = useAuth();
  const canCreate = hasRole(
    'governor',
    'deputy_governor',
    'cecm',
    'chief_officer',
    'docket_admin',
    'project_manager',
    'field_inspector',
    'field_officer',
    'engineer',
    'sys_admin'
  );

  const [inspections, setInspections] = useState<Inspection[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);

  // Create form state
  const [newProjectId, setNewProjectId] = useState(projects[0]?.id || '');
  const [inspDate, setInspDate] = useState(new Date().toISOString().slice(0, 10));
  const [overallStatus, setOverallStatus] = useState<'passed' | 'conditional' | 'failed'>('passed');
  const [rating, setRating] = useState(4);
  const [findings, setFindings] = useState('');
  const [recommendations, setRecommendations] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadInspections = async () => {
    try {
      setLoading(true);
      const res = await api.getInspections({
        docketId: docketId && docketId !== 'all' ? docketId : undefined,
        status: statusFilter !== 'all' ? statusFilter : undefined,
      });
      setInspections(res || []);
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || 'Failed to load inspections.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadInspections();
  }, [docketId, statusFilter]);

  useEffect(() => {
    if (!newProjectId && projects.length > 0) {
      setNewProjectId(projects[0].id);
    }
  }, [projects, newProjectId]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return inspections;
    return inspections.filter(
      i =>
        (i.project_title || '').toLowerCase().includes(q) ||
        (i.inspector_name || '').toLowerCase().includes(q) ||
        (i.recommendation || '').toLowerCase().includes(q) ||
        (i.snags_identified || '').toLowerCase().includes(q) ||
        (i.docket_name || '').toLowerCase().includes(q)
    );
  }, [inspections, search]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProjectId || !findings.trim()) return;
    try {
      setSubmitting(true);
      await api.createInspection({
        projectId: newProjectId,
        inspectionDate: inspDate,
        status: overallStatus,
        workmanshipRating: rating,
        recommendation: findings.trim(),
        snagsIdentified: recommendations.trim() || undefined,
      });
      setShowCreateModal(false);
      setFindings('');
      setRecommendations('');
      setBanner({ type: 'success', text: 'Site inspection report recorded and linked to project.' });
      await loadInspections();
      if (onRefreshParent) onRefreshParent();
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || 'Unable to save inspection.' });
    } finally {
      setSubmitting(false);
    }
  };

  const counts = useMemo(() => {
    const passed = inspections.filter(i => i.status === 'passed').length;
    const conditional = inspections.filter(i => i.status === 'conditional').length;
    const failed = inspections.filter(i => i.status === 'failed').length;
    return { total: inspections.length, passed, conditional, failed };
  }, [inspections]);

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
          <button type="button" onClick={() => setBanner(null)} className="p-0.5 hover:opacity-75">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-xl border border-[#DCE3DE] p-3.5">
          <span className="text-[11px] font-medium text-[#52665A]">Total Site Inspections</span>
          <p className="text-xl font-bold tabular-nums text-[#14532D] mt-0.5">{counts.total}</p>
        </div>
        <div className="bg-white rounded-xl border border-[#DCE3DE] p-3.5">
          <span className="text-[11px] font-medium text-[#52665A]">Passed Quality Audit</span>
          <p className="text-xl font-bold tabular-nums text-emerald-700 mt-0.5">{counts.passed}</p>
        </div>
        <div className="bg-white rounded-xl border border-[#DCE3DE] p-3.5">
          <span className="text-[11px] font-medium text-[#52665A]">Conditional / Snags</span>
          <p className="text-xl font-bold tabular-nums text-amber-700 mt-0.5">{counts.conditional}</p>
        </div>
        <div className="bg-white rounded-xl border border-[#DCE3DE] p-3.5">
          <span className="text-[11px] font-medium text-[#52665A]">Failed / Non-Compliant</span>
          <p className="text-xl font-bold tabular-nums text-rose-700 mt-0.5">{counts.failed}</p>
        </div>
      </div>

      {/* Filter & Actions Toolbar */}
      <div className="bg-white rounded-xl border border-[#DCE3DE] p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-0 w-full sm:w-auto">
          <div className="relative w-full sm:flex-1 sm:min-w-[200px] sm:max-w-xs min-w-0">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search project, inspector, or findings..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 text-xs border border-[#DCE3DE] rounded-lg focus:outline-hidden focus:border-[#14532D]"
            />
          </div>

          <select
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value)}
            className="w-full sm:w-auto max-w-full min-w-0 px-2.5 py-1.5 text-xs border border-[#DCE3DE] rounded-lg bg-white font-medium text-[#24332B]"
          >
            <option value="all">All Inspection Outcomes</option>
            <option value="passed">Passed</option>
            <option value="conditional">Conditional</option>
            <option value="failed">Failed</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          {canCreate && projects.length > 0 && (
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-[#14532D] hover:bg-[#114224] text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-[#D4A72C]" />
              <span>Record Inspection</span>
            </button>
          )}
        </div>
      </div>

      {/* Inspections Table */}
      <div className="bg-white rounded-xl border border-[#DCE3DE] overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-xs text-[#52665A]">Loading technical inspections...</div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center text-xs text-[#52665A]">
            No project inspection reports match the current filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F3F5F4] border-b border-[#DCE3DE] text-[#52665A] uppercase text-[10px] font-semibold tracking-wider">
                <tr>
                  <th className="py-2.5 px-4">Date</th>
                  <th className="py-2.5 px-4">Project &amp; Docket</th>
                  <th className="py-2.5 px-4">Inspector</th>
                  <th className="py-2.5 px-4">Findings &amp; Snags</th>
                  <th className="py-2.5 px-4">Rating</th>
                  <th className="py-2.5 px-4">Outcome</th>
                  <th className="py-2.5 px-4 text-right">File</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE3DE]/70">
                {filtered.map(item => (
                  <tr key={item.id} className="hover:bg-[#F3F5F4]/60 transition-colors">
                    <td className="py-3 px-4 tabular-nums font-medium text-[#24332B] whitespace-nowrap">
                      {item.inspection_date}
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => onSelectProject(item.project_id)}
                        className="font-semibold text-[#14532D] hover:underline text-left cursor-pointer"
                      >
                        {item.project_title || item.project_id}
                      </button>
                      {item.docket_name && (
                        <p className="text-[11px] text-[#52665A] mt-0.5">{item.docket_name}</p>
                      )}
                    </td>
                    <td className="py-3 px-4 text-[#24332B] font-medium">
                      {item.inspector_name || 'County Inspector'}
                    </td>
                    <td className="py-3 px-4 max-w-sm">
                      <p className="text-[#24332B] line-clamp-2">{item.recommendation}</p>
                      {item.snags_identified && (
                        <p className="text-[11px] text-[#52665A] mt-0.5 line-clamp-1">
                          Snags: {item.snags_identified}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-4 tabular-nums font-semibold text-[#24332B]">
                      {item.workmanship_rating ?? '—'} / 5
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge status={item.status} />
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => onSelectProject(item.project_id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#F3F5F4] hover:bg-[#14532D] hover:text-white text-[#14532D] rounded text-[11px] font-semibold border border-[#DCE3DE] transition-colors cursor-pointer"
                      >
                        <span>Open</span>
                        <ExternalLink className="w-3 h-3" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create Inspection Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-[#DCE3DE] shadow-xl w-full max-w-lg overflow-hidden text-xs">
            <div className="p-4 bg-[#14532D] text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ClipboardCheck className="w-4 h-4 text-[#D4A72C]" />
                <h3 className="font-semibold text-sm">Record Technical Site Inspection</h3>
              </div>
              <button type="button" onClick={() => setShowCreateModal(false)} className="text-emerald-100 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-5 space-y-3.5">
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Project *</label>
                <select
                  required
                  value={newProjectId}
                  onChange={e => setNewProjectId(e.target.value)}
                  className="w-full border border-[#DCE3DE] rounded-lg px-2.5 py-2 bg-white"
                >
                  {projects.map(p => (
                    <option key={p.id} value={p.id}>
                      {p.project_code} — {p.title}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-[#24332B] mb-1">Inspection Date *</label>
                  <input
                    type="date"
                    required
                    value={inspDate}
                    onChange={e => setInspDate(e.target.value)}
                    className="w-full border border-[#DCE3DE] rounded-lg px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#24332B] mb-1">Outcome *</label>
                  <select
                    value={overallStatus}
                    onChange={e => setOverallStatus(e.target.value as any)}
                    className="w-full border border-[#DCE3DE] rounded-lg px-2 py-1.5 bg-white"
                  >
                    <option value="passed">Passed</option>
                    <option value="conditional">Conditional</option>
                    <option value="failed">Failed</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#24332B] mb-1">Quality Rating (1–5)</label>
                  <input
                    type="number"
                    min={1}
                    max={5}
                    value={rating}
                    onChange={e => setRating(Number(e.target.value) || 3)}
                    className="w-full border border-[#DCE3DE] rounded-lg px-2.5 py-1.5 tabular-nums"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Technical Findings &amp; Recommendation *</label>
                <textarea
                  rows={3}
                  required
                  placeholder="Describe structural quality, materials compliance, workmanship, and recommended actions..."
                  value={findings}
                  onChange={e => setFindings(e.target.value)}
                  className="w-full border border-[#DCE3DE] rounded-lg px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Snags / Defects Identified</label>
                <textarea
                  rows={2}
                  placeholder="Any observed technical snags or remedial items..."
                  value={recommendations}
                  onChange={e => setRecommendations(e.target.value)}
                  className="w-full border border-[#DCE3DE] rounded-lg px-3 py-2"
                />
              </div>
              <div className="pt-3 border-t border-[#DCE3DE] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-3.5 py-1.5 border border-[#DCE3DE] rounded-lg font-semibold text-[#52665A] hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-1.5 bg-[#14532D] text-white rounded-lg font-semibold hover:bg-[#114224] cursor-pointer"
                >
                  {submitting ? 'Saving...' : 'Submit Inspection Report'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

// =========================================================================
// 2. FIELD PROGRESS UPDATES FEED & ENGINEER REPORTING VIEW
// =========================================================================
export const FieldProgressUpdatesView: React.FC<{
  projects?: Project[];
  docketId?: string;
  onSelectProject: (projectId: string) => void;
  onRefreshParent?: () => void;
}> = ({ projects = [], docketId, onSelectProject, onRefreshParent }) => {
  const { hasRole } = useAuth();
  const isSupervisor = hasRole('governor', 'deputy_governor', 'cecm', 'chief_officer', 'sys_admin');
  const canSubmitReport = hasRole(
    'governor',
    'deputy_governor',
    'cecm',
    'chief_officer',
    'docket_admin',
    'project_manager',
    'dept_officer',
    'sub_county_officer',
    'ward_officer',
    'field_officer',
    'field_inspector',
    'engineer',
    'sys_admin'
  );

  const [updates, setUpdates] = useState<ProjectProgressUpdate[]>([]);
  const [loading, setLoading] = useState(true);
  const [verificationFilter, setVerificationFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Field Officer & Engineer Report Modal state
  const [showReportModal, setShowReportModal] = useState(false);
  const [repProjectId, setRepProjectId] = useState(projects[0]?.id || '');
  const [repPeriod, setRepPeriod] = useState(new Date().toISOString().slice(0, 7));
  const [repInspDate, setRepInspDate] = useState(new Date().toISOString().slice(0, 10));
  const [repPct, setRepPct] = useState<number>(Number(projects[0]?.progress_percentage) || 0);
  const [repWork, setRepWork] = useState('');
  const [repChallenges, setRepChallenges] = useState('');
  const [repRecommendations, setRepRecommendations] = useState('');
  const [repLat, setRepLat] = useState<string>(projects[0]?.latitude ? String(projects[0].latitude) : '');
  const [repLng, setRepLng] = useState<string>(projects[0]?.longitude ? String(projects[0].longitude) : '');
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [photoCaption, setPhotoCaption] = useState('');
  const [docDataUrl, setDocDataUrl] = useState('');
  const [docFileName, setDocFileName] = useState('');
  const [docTitle, setDocTitle] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);

  const loadFeed = async () => {
    try {
      setLoading(true);
      const res = await api.getProjectProgressFeed({
        docketId: docketId && docketId !== 'all' ? docketId : undefined,
        verificationStatus: verificationFilter !== 'all' ? verificationFilter : undefined,
      });
      setUpdates(res || []);
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || 'Failed to load field progress updates.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFeed();
  }, [docketId, verificationFilter]);

  useEffect(() => {
    if (!repProjectId && projects.length > 0) {
      const p0 = projects[0];
      setRepProjectId(p0.id);
      setRepPct(Number(p0.progress_percentage) || 0);
      setRepLat(p0.latitude ? String(p0.latitude) : '');
      setRepLng(p0.longitude ? String(p0.longitude) : '');
    }
  }, [projects, repProjectId]);

  const handleProjectSelectionChange = (pid: string) => {
    setRepProjectId(pid);
    const chosen = projects.find(p => p.id === pid);
    if (chosen) {
      setRepPct(Number(chosen.progress_percentage) || 0);
      setRepLat(chosen.latitude ? String(chosen.latitude) : '');
      setRepLng(chosen.longitude ? String(chosen.longitude) : '');
    }
  };

  const handleCaptureGps = async () => {
    setGpsStatus('Auto-picking location...');
    const chosen = projects.find(p => p.id === repProjectId);
    const picked = await autoPickCountyLocation({
      preferredSubCounty: chosen?.sub_county,
      preferredWard: chosen?.ward,
      fallbackLat: chosen?.latitude ? Number(chosen.latitude) : undefined,
      fallbackLng: chosen?.longitude ? Number(chosen.longitude) : undefined,
    });
    setRepLat(picked.lat.toFixed(6));
    setRepLng(picked.lng.toFixed(6));
    setGpsStatus(picked.notice);
  };

  const handleReportPhotoFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!photoCaption) setPhotoCaption(file.name.replace(/\.[^.]+$/, ''));
    const reader = new FileReader();
    reader.onload = () => {
      const raw = reader.result as string;
      const img = new Image();
      img.onload = () => {
        try {
          const maxDim = 1280;
          let w = img.width;
          let h = img.height;
          if (w > maxDim || h > maxDim) {
            if (w > h) {
              h = Math.round((h * maxDim) / w);
              w = maxDim;
            } else {
              w = Math.round((w * maxDim) / h);
              h = maxDim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, w, h);
            setPhotoDataUrl(canvas.toDataURL('image/jpeg', 0.82));
          } else {
            setPhotoDataUrl(raw);
          }
        } catch {
          setPhotoDataUrl(raw);
        }
      };
      img.onerror = () => setPhotoDataUrl(raw);
      img.src = raw;
    };
    reader.readAsDataURL(file);
  };

  const handleReportDocFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setDocFileName(file.name);
    if (!docTitle) setDocTitle(file.name.replace(/\.[^.]+$/, ''));
    const reader = new FileReader();
    reader.onload = () => setDocDataUrl(reader.result as string);
    reader.readAsDataURL(file);
  };

  const handleSubmitFieldReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!repProjectId || !repWork.trim()) return;
    const chosenProj = projects.find(p => p.id === repProjectId);
    try {
      setSubmittingReport(true);
      const evidenceUrls: string[] = [];
      const documentIds: string[] = [];

      if (photoDataUrl.trim()) {
        const photoRes = await api.uploadProjectPhoto(repProjectId, {
          photoUrl: photoDataUrl.trim(),
          caption: photoCaption.trim() || `${chosenProj?.title || 'Project'} field inspection`,
          latitude: repLat !== '' ? Number(repLat) : undefined,
          longitude: repLng !== '' ? Number(repLng) : undefined,
        });
        if (photoRes?.id) evidenceUrls.push(photoRes.id);
      }

      if (docDataUrl.trim()) {
        const docRes = await api.uploadProjectDocument(repProjectId, {
          docType: 'supporting_evidence',
          title: docTitle.trim() || docFileName || 'Field Inspection Evidence',
          fileName: docFileName || 'field_evidence.pdf',
          fileUrlOrData: docDataUrl.trim(),
          notes: `Attached with field progress update (${repPeriod})`,
        });
        if (docRes?.id) documentIds.push(docRes.id);
      }

      const res = await api.submitProjectProgressReport(repProjectId, {
        progressPercentage: repPct,
        reportingPeriod: repPeriod,
        inspectionDate: repInspDate,
        workCompleted: repWork.trim(),
        challenges: repChallenges.trim() || undefined,
        recommendations: repRecommendations.trim() || undefined,
        latitude: repLat !== '' ? Number(repLat) : undefined,
        longitude: repLng !== '' ? Number(repLng) : undefined,
        verifiedLocation: chosenProj ? `${chosenProj.sub_county}, ${chosenProj.ward}` : undefined,
        evidenceUrls,
        documentIds,
      });

      setShowReportModal(false);
      setRepWork('');
      setRepChallenges('');
      setRepRecommendations('');
      setPhotoDataUrl('');
      setPhotoCaption('');
      setDocDataUrl('');
      setDocFileName('');
      setDocTitle('');
      setGpsStatus(null);
      setBanner({
        type: 'success',
        text: res?.message || 'Field observation report submitted to immutable project ledger.',
      });
      await loadFeed();
      if (onRefreshParent) onRefreshParent();
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || 'Failed to submit field progress report.' });
    } finally {
      setSubmittingReport(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return updates;
    return updates.filter(
      u =>
        (u.project_title || '').toLowerCase().includes(q) ||
        (u.project_code || '').toLowerCase().includes(q) ||
        (u.reported_by_name || '').toLowerCase().includes(q) ||
        (u.work_completed || '').toLowerCase().includes(q)
    );
  }, [updates, search]);

  const handleVerify = async (u: ProjectProgressUpdate, decision: 'verified' | 'rejected') => {
    try {
      setProcessingId(u.id);
      await api.verifyProjectProgressUpdate(u.project_id, u.id, decision);
      setBanner({
        type: 'success',
        text:
          decision === 'verified'
            ? `Verified field progress (${u.progress_percentage}%) for ${u.project_code || u.project_id}.`
            : `Rejected field progress report for ${u.project_code || u.project_id} and reverted verified baseline.`,
      });
      await loadFeed();
      if (onRefreshParent) onRefreshParent();
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || 'Verification action failed.' });
    } finally {
      setProcessingId(null);
    }
  };

  const pendingStatuses = ['submitted', 'awaiting_verification', 'evidence_requested'];
  const pendingCount = updates.filter(u => pendingStatuses.includes(u.verification_status || 'submitted')).length;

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
          <button type="button" onClick={() => setBanner(null)} className="p-0.5 hover:opacity-75">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Filter Bar & Field Reporting Action */}
      <div className="bg-white rounded-xl border border-[#DCE3DE] p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-0 w-full sm:w-auto">
          <div className="relative w-full sm:flex-1 sm:min-w-[200px] sm:max-w-xs min-w-0">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search project, officer, or work summary..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 text-xs border border-[#DCE3DE] rounded-lg focus:outline-hidden focus:border-[#14532D]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1 bg-[#F3F5F4] p-1 rounded-lg border border-[#DCE3DE] max-w-full">
            {(
              [
                { id: 'all', label: 'All Updates' },
                { id: 'submitted', label: `Pending Review${pendingCount > 0 ? ` (${pendingCount})` : ''}` },
                { id: 'verified', label: 'Verified' },
                { id: 'rejected', label: 'Rejected' },
              ] as const
            ).map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setVerificationFilter(tab.id)}
                className={`px-2.5 py-1 rounded text-[11px] font-semibold transition-colors cursor-pointer ${
                  verificationFilter === tab.id
                    ? 'bg-white text-[#14532D] shadow-2xs'
                    : 'text-[#52665A] hover:text-[#24332B]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {canSubmitReport && projects.length > 0 && (
          <button
            type="button"
            onClick={() => setShowReportModal(true)}
            className="flex items-center gap-1.5 px-3.5 py-1.5 bg-[#14532D] hover:bg-[#114224] text-white rounded-lg text-xs font-semibold cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5 text-[#D4A72C]" />
            <span>Submit Field Progress Report</span>
          </button>
        )}
      </div>

      {/* Field Officer & Engineer Reporting Modal */}
      {showReportModal && (
        <div className="fixed inset-0 z-[1100] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-xl border border-[#DCE3DE] shadow-2xl w-full max-w-2xl overflow-hidden my-4">
            <div className="px-5 py-3.5 bg-[#14532D] text-white flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold">Field Officer &amp; Engineer Progress Report</h3>
                <p className="text-[11px] text-emerald-100/80">
                  Submits immutable physical progress, GPS telemetry, site photos, and evidence for supervisor review
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowReportModal(false)}
                className="text-emerald-100 hover:text-white p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitFieldReport} className="p-5 space-y-3.5 text-xs max-h-[82vh] overflow-y-auto">
              <div>
                <label className="block text-[11px] font-semibold text-[#52665A] mb-1">Assigned Project *</label>
                <select
                  required
                  value={repProjectId}
                  onChange={e => handleProjectSelectionChange(e.target.value)}
                  className="w-full border border-[#DCE3DE] rounded-lg px-3 py-2 bg-white"
                >
                  {projects.map(p => (
                    <option key={p.id} value={p.id}>
                      {p.project_code} — {p.title} ({p.sub_county} · Verified {p.verified_progress_percentage ?? p.progress_percentage}%)
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#52665A] mb-1">Reporting Period</label>
                  <input
                    type="month"
                    value={repPeriod}
                    onChange={e => setRepPeriod(e.target.value)}
                    className="w-full border border-[#DCE3DE] rounded-lg px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#52665A] mb-1">Site Inspection Date</label>
                  <input
                    type="date"
                    value={repInspDate}
                    onChange={e => setRepInspDate(e.target.value)}
                    className="w-full border border-[#DCE3DE] rounded-lg px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#52665A] mb-1">
                    Reported Completion: <span className="font-bold text-[#14532D] tabular-nums">{repPct}%</span>
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={repPct}
                    onChange={e => setRepPct(Number(e.target.value))}
                    className="w-full accent-[#14532D] mt-2"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#52665A] mb-1">
                  Work Completed &amp; Physical Verification Summary *
                </label>
                <textarea
                  required
                  rows={3}
                  value={repWork}
                  onChange={e => setRepWork(e.target.value)}
                  placeholder="Detail concrete works completed, measurements verified on site, materials delivered, or installations tested..."
                  className="w-full border border-[#DCE3DE] rounded-lg px-3 py-2"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#52665A] mb-1">Site Challenges / Risks</label>
                  <textarea
                    rows={2}
                    value={repChallenges}
                    onChange={e => setRepChallenges(e.target.value)}
                    placeholder="Weather, supply delays, terrain, or utility relocations..."
                    className="w-full border border-[#DCE3DE] rounded-lg px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#52665A] mb-1">Corrective Recommendations</label>
                  <textarea
                    rows={2}
                    value={repRecommendations}
                    onChange={e => setRepRecommendations(e.target.value)}
                    placeholder="Engineering action or supervisor directive requested..."
                    className="w-full border border-[#DCE3DE] rounded-lg px-3 py-2"
                  />
                </div>
              </div>

              {/* GPS Telemetry Capture */}
              <div className="p-3 bg-[#F3F5F4] rounded-lg border border-[#DCE3DE] space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-[#14532D] flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5" />
                    Site GPS Coordinates (WGS84)
                  </span>
                  <button
                    type="button"
                    onClick={handleCaptureGps}
                    className="inline-flex items-center gap-1 px-2.5 py-1 bg-white hover:bg-emerald-50 border border-[#DCE3DE] rounded text-[11px] font-semibold text-[#14532D] cursor-pointer"
                  >
                    <Navigation className="w-3 h-3 text-[#D4A72C]" />
                    <span>Capture Live GPS</span>
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="number"
                    step="0.000001"
                    value={repLat}
                    onChange={e => setRepLat(e.target.value)}
                    placeholder="Latitude (e.g. 0.6728)"
                    className="border border-[#DCE3DE] rounded-lg px-2.5 py-1.5 bg-white tabular-nums"
                  />
                  <input
                    type="number"
                    step="0.000001"
                    value={repLng}
                    onChange={e => setRepLng(e.target.value)}
                    placeholder="Longitude (e.g. 35.5082)"
                    className="border border-[#DCE3DE] rounded-lg px-2.5 py-1.5 bg-white tabular-nums"
                  />
                </div>
                {gpsStatus && <p className="text-[10px] text-[#52665A]">{gpsStatus}</p>}
              </div>

              {/* Optional Site Photo & Supporting Document Attachments */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 bg-white rounded-lg border border-[#DCE3DE] space-y-2">
                  <label className="block text-[11px] font-semibold text-[#24332B] flex items-center gap-1">
                    <Camera className="w-3.5 h-3.5 text-[#D4A72C]" />
                    Attach Site Photograph (Optional)
                  </label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleReportPhotoFile}
                    className="w-full text-[11px] text-[#52665A]"
                  />
                  {photoDataUrl && (
                    <input
                      type="text"
                      value={photoCaption}
                      onChange={e => setPhotoCaption(e.target.value)}
                      placeholder="Photo caption..."
                      className="w-full border border-[#DCE3DE] rounded px-2 py-1 text-[11px]"
                    />
                  )}
                </div>

                <div className="p-3 bg-white rounded-lg border border-[#DCE3DE] space-y-2">
                  <label className="block text-[11px] font-semibold text-[#24332B] flex items-center gap-1">
                    <FileText className="w-3.5 h-3.5 text-[#14532D]" />
                    Attach Supporting Document (Optional)
                  </label>
                  <input
                    type="file"
                    onChange={handleReportDocFile}
                    className="w-full text-[11px] text-[#52665A]"
                  />
                  {docDataUrl && (
                    <input
                      type="text"
                      value={docTitle}
                      onChange={e => setDocTitle(e.target.value)}
                      placeholder="Document title..."
                      className="w-full border border-[#DCE3DE] rounded px-2 py-1 text-[11px]"
                    />
                  )}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#DCE3DE]">
                <button
                  type="button"
                  onClick={() => setShowReportModal(false)}
                  className="px-3.5 py-2 border border-[#DCE3DE] rounded-lg font-semibold text-[#52665A] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingReport || !repWork.trim()}
                  className="px-4 py-2 bg-[#14532D] hover:bg-[#114224] text-white rounded-lg font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {submittingReport ? 'Submitting Report...' : 'Submit Field Progress Report'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Immutable Progress Ledger List */}
      <div className="space-y-3">
        {loading ? (
          <div className="bg-white rounded-xl border border-[#DCE3DE] p-10 text-center text-xs text-[#52665A]">
            Loading immutable progress update feed...
          </div>
        ) : filtered.length === 0 ? (
          <div className="bg-white rounded-xl border border-[#DCE3DE] p-10 text-center text-xs text-[#52665A]">
            No field progress updates match the selected filter.
          </div>
        ) : (
          filtered.map(u => {
            const vStatus = u.verification_status || 'submitted';
            return (
              <div
                key={u.id}
                className="bg-white rounded-xl border border-[#DCE3DE] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:border-[#14532D]/40 transition-colors"
              >
                <div className="space-y-1.5 flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="font-mono font-semibold text-[#14532D]">
                      {u.project_code || 'PROJECT'}
                    </span>
                    <span className="text-slate-300">·</span>
                    <button
                      type="button"
                      onClick={() => onSelectProject(u.project_id)}
                      className="font-semibold text-sm text-[#24332B] hover:text-[#14532D] hover:underline text-left cursor-pointer"
                    >
                      {u.project_title || u.project_id}
                    </button>
                    <StatusBadge status={vStatus} />
                  </div>

                  <p className="text-xs text-[#24332B] leading-relaxed">{u.work_completed}</p>

                  {u.challenges && (
                    <p className="text-[11px] text-amber-800 bg-amber-50/70 border border-amber-200/70 rounded px-2.5 py-1">
                      <strong>Site Challenge:</strong> {u.challenges}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#52665A] pt-0.5">
                    <span>
                      Officer: <strong className="text-[#24332B]">{u.reported_by_name}</strong>
                    </span>
                    <span className="text-slate-300">·</span>
                    <span>Period: {u.reporting_period}</span>
                    {u.sub_county && (
                      <>
                        <span className="text-slate-300">·</span>
                        <span>
                          {u.sub_county} · {u.ward} Ward
                        </span>
                      </>
                    )}
                    <span className="text-slate-300">·</span>
                    <span className="tabular-nums">{new Date(u.created_at).toLocaleDateString('en-KE')}</span>
                  </div>
                </div>

                <div className="flex flex-wrap sm:flex-nowrap items-center gap-3 shrink-0 border-t lg:border-t-0 pt-3 lg:pt-0 border-[#DCE3DE]">
                  <div className="bg-[#F3F5F4] border border-[#DCE3DE] rounded-lg px-3 py-2 text-right tabular-nums">
                    <div className="text-[10px] font-medium text-[#52665A]">Reported Delta</div>
                    <div className="text-xs font-bold text-[#14532D]">
                      {u.previous_progress_percentage ?? 0}% → {u.progress_percentage}%
                    </div>
                    {typeof u.verified_progress_percentage === 'number' && (
                      <div className="text-[10px] text-[#52665A]">
                        Verified Baseline: {u.verified_progress_percentage}%
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    {isSupervisor && pendingStatuses.includes(vStatus) && (
                      <>
                        <button
                          type="button"
                          disabled={processingId === u.id}
                          onClick={() => handleVerify(u, 'verified')}
                          className="flex items-center gap-1 px-2.5 py-1.5 bg-[#14532D] hover:bg-[#114224] text-white rounded-lg text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#D4A72C]" />
                          <span>Verify</span>
                        </button>
                        <button
                          type="button"
                          disabled={processingId === u.id}
                          onClick={() => handleVerify(u, 'rejected')}
                          className="flex items-center gap-1 px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Reject</span>
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => onSelectProject(u.project_id)}
                      className="px-2.5 py-1.5 bg-white hover:bg-[#F3F5F4] border border-[#DCE3DE] text-[#24332B] rounded-lg text-[11px] font-semibold cursor-pointer"
                    >
                      View Project
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

// =========================================================================
// 3. PROJECT DOCUMENTS & SITE PHOTOGRAPHS REPOSITORY
// =========================================================================
export const ProjectDocumentsGalleryView: React.FC<{
  projects: Project[];
  docketId?: string;
  onSelectProject: (projectId: string) => void;
  onRefreshParent?: () => void;
}> = ({ projects, docketId, onSelectProject, onRefreshParent }) => {
  const { hasRole } = useAuth();
  const isSupervisor = hasRole('governor', 'deputy_governor', 'cecm', 'chief_officer', 'sys_admin');

  const [subTab, setSubTab] = useState<'documents' | 'photos'>('documents');
  const [documents, setDocuments] = useState<ProjectDocumentRecord[]>([]);
  const [photos, setPhotos] = useState<ProjectPhotoRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [docTypeFilter, setDocTypeFilter] = useState('all');
  const [photoStatusFilter, setPhotoStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Upload Document Modal
  const [showUploadDoc, setShowUploadDoc] = useState(false);
  const [upProjectId, setUpProjectId] = useState(projects[0]?.id || '');
  const [upDocType, setUpDocType] = useState('proposal');
  const [upTitle, setUpTitle] = useState('');
  const [upFileName, setUpFileName] = useState('');
  const [upDataUrl, setUpDataUrl] = useState('');
  const [upNotes, setUpNotes] = useState('');
  const [uploading, setUploading] = useState(false);

  const loadRepository = async () => {
    try {
      setLoading(true);
      const [docsRes, photosRes] = await Promise.all([
        api.getProjectDocumentsIndex({
          docketId: docketId && docketId !== 'all' ? docketId : undefined,
          docType: docTypeFilter !== 'all' ? docTypeFilter : undefined,
        }),
        api.getProjectPhotosIndex({
          docketId: docketId && docketId !== 'all' ? docketId : undefined,
          verificationStatus: photoStatusFilter !== 'all' ? photoStatusFilter : undefined,
        }),
      ]);
      setDocuments(docsRes || []);
      setPhotos(photosRes || []);
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || 'Failed to load repository.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRepository();
  }, [docketId, docTypeFilter, photoStatusFilter]);

  useEffect(() => {
    if (!upProjectId && projects.length > 0) setUpProjectId(projects[0].id);
  }, [projects, upProjectId]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUpFileName(file.name);
    if (!upTitle) setUpTitle(file.name.replace(/\.[^.]+$/, ''));
    const reader = new FileReader();
    reader.onload = () => setUpDataUrl(reader.result as string);
    reader.readAsDataURL(file);
  };

  const handleUploadDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!upProjectId || !upTitle.trim() || !upDataUrl.trim()) return;
    try {
      setUploading(true);
      await api.uploadProjectDocument(upProjectId, {
        docType: upDocType,
        title: upTitle.trim(),
        fileName: upFileName || `${upTitle.trim()}.pdf`,
        fileUrlOrData: upDataUrl.trim(),
        notes: upNotes.trim() || undefined,
      });
      setShowUploadDoc(false);
      setUpTitle('');
      setUpDataUrl('');
      setUpFileName('');
      setUpNotes('');
      setBanner({ type: 'success', text: 'Project document uploaded and logged in institutional archive.' });
      await loadRepository();
      if (onRefreshParent) onRefreshParent();
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || 'Document upload failed.' });
    } finally {
      setUploading(false);
    }
  };

  const handleVerifyDocument = async (doc: ProjectDocumentRecord, decision: 'verified' | 'rejected') => {
    try {
      await api.verifyProjectDocument(doc.project_id, doc.id, decision);
      setBanner({ type: 'success', text: `Document "${doc.title}" marked as ${decision}.` });
      await loadRepository();
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || 'Document verification failed.' });
    }
  };

  const handleVerifyPhoto = async (photo: ProjectPhotoRecord, decision: 'verified' | 'rejected') => {
    try {
      await api.verifyProjectPhoto(photo.project_id, photo.id, decision);
      setBanner({ type: 'success', text: `Site photograph "${photo.caption || 'Photo'}" marked as ${decision}.` });
      await loadRepository();
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || 'Photo verification failed.' });
    }
  };

  const filteredDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return documents;
    return documents.filter(
      d =>
        d.title.toLowerCase().includes(q) ||
        (d.project_title || '').toLowerCase().includes(q) ||
        (d.project_code || '').toLowerCase().includes(q) ||
        d.file_name.toLowerCase().includes(q)
    );
  }, [documents, search]);

  const filteredPhotos = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return photos;
    return photos.filter(
      p =>
        (p.caption || '').toLowerCase().includes(q) ||
        (p.project_title || '').toLowerCase().includes(q) ||
        (p.project_code || '').toLowerCase().includes(q)
    );
  }, [photos, search]);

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
          <button type="button" onClick={() => setBanner(null)}>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Sub-navigation & Filters */}
      <div className="bg-white rounded-xl border border-[#DCE3DE] p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1 bg-[#F3F5F4] p-1 rounded-lg border border-[#DCE3DE]">
            <button
              type="button"
              onClick={() => setSubTab('documents')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold cursor-pointer transition-colors ${
                subTab === 'documents' ? 'bg-white text-[#14532D] shadow-2xs' : 'text-[#52665A] hover:text-[#24332B]'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Official Documents ({documents.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('photos')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold cursor-pointer transition-colors ${
                subTab === 'photos' ? 'bg-white text-[#14532D] shadow-2xs' : 'text-[#52665A] hover:text-[#24332B]'
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Site Photographs ({photos.length})</span>
            </button>
          </div>

          <div className="relative w-full sm:w-auto sm:min-w-[200px] min-w-0">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search repository..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="pl-8 pr-3 py-1.5 text-xs border border-[#DCE3DE] rounded-lg w-full"
            />
          </div>

          {subTab === 'documents' ? (
            <select
              value={docTypeFilter}
              onChange={e => setDocTypeFilter(e.target.value)}
              className="w-full sm:w-auto max-w-full min-w-0 px-2.5 py-1.5 text-xs border border-[#DCE3DE] rounded-lg bg-white"
            >
              <option value="all">All Document Types</option>
              {PROJECT_DOC_TYPE_OPTIONS.map(opt => (
                <option key={opt.key} value={opt.key}>
                  {opt.label}
                </option>
              ))}
            </select>
          ) : (
            <select
              value={photoStatusFilter}
              onChange={e => setPhotoStatusFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs border border-[#DCE3DE] rounded-lg bg-white"
            >
              <option value="all">All Verification States</option>
              <option value="submitted">Pending Verification</option>
              <option value="verified">Verified Evidence</option>
              <option value="rejected">Rejected</option>
            </select>
          )}
        </div>

        {projects.length > 0 && subTab === 'documents' && (
          <button
            type="button"
            onClick={() => setShowUploadDoc(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-[#14532D] hover:bg-[#114224] text-white text-xs font-semibold rounded-lg cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 text-[#D4A72C]" />
            <span>Upload Document</span>
          </button>
        )}
      </div>

      {loading ? (
        <div className="bg-white rounded-xl border border-[#DCE3DE] p-10 text-center text-xs text-[#52665A]">
          Loading documents &amp; field evidence...
        </div>
      ) : subTab === 'documents' ? (
        <div className="bg-white rounded-xl border border-[#DCE3DE] overflow-hidden">
          {filteredDocs.length === 0 ? (
            <div className="p-10 text-center text-xs text-[#52665A]">
              No project documents match the selected filters.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F3F5F4] border-b border-[#DCE3DE] text-[#52665A] uppercase text-[10px] font-semibold">
                  <tr>
                    <th className="py-2.5 px-4">Document Title</th>
                    <th className="py-2.5 px-4">Type</th>
                    <th className="py-2.5 px-4">Project</th>
                    <th className="py-2.5 px-4">Uploaded By</th>
                    <th className="py-2.5 px-4">Verification</th>
                    <th className="py-2.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DCE3DE]/70">
                  {filteredDocs.map(doc => (
                    <tr key={doc.id} className="hover:bg-[#F3F5F4]/60">
                      <td className="py-3 px-4">
                        <p className="font-semibold text-[#24332B]">{doc.title}</p>
                        <p className="text-[11px] text-[#52665A]">{doc.file_name}</p>
                      </td>
                      <td className="py-3 px-4 capitalize text-[#52665A]">
                        {doc.doc_type.replace(/_/g, ' ')}
                      </td>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => onSelectProject(doc.project_id)}
                          className="font-semibold text-[#14532D] hover:underline text-left cursor-pointer"
                        >
                          {doc.project_code} · {doc.project_title}
                        </button>
                      </td>
                      <td className="py-3 px-4 text-[#24332B]">
                        <span>{doc.uploaded_by_name}</span>
                        <p className="text-[10px] text-[#52665A] tabular-nums">
                          {new Date(doc.created_at).toLocaleDateString('en-KE')}
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        <StatusBadge status={doc.verification_status} />
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <a
                            href={doc.file_url_or_data}
                            download={doc.file_name}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2 py-1 bg-[#F3F5F4] hover:bg-slate-200 text-[#24332B] rounded text-[11px] font-semibold"
                          >
                            View
                          </a>
                          {isSupervisor && doc.verification_status === 'submitted' && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleVerifyDocument(doc, 'verified')}
                                className="px-2 py-1 bg-[#14532D] text-white rounded text-[11px] font-semibold cursor-pointer"
                              >
                                Verify
                              </button>
                              <button
                                type="button"
                                onClick={() => handleVerifyDocument(doc, 'rejected')}
                                className="px-2 py-1 bg-rose-50 text-rose-700 border border-rose-200 rounded text-[11px] font-semibold cursor-pointer"
                              >
                                Reject
                              </button>
                            </>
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
      ) : filteredPhotos.length === 0 ? (
        <div className="bg-white rounded-xl border border-[#DCE3DE] p-10 text-center text-xs text-[#52665A]">
          No project site photographs recorded under these filters.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredPhotos.map(photo => (
            <div key={photo.id} className="bg-white rounded-xl border border-[#DCE3DE] overflow-hidden flex flex-col">
              <div className="h-44 bg-slate-100 relative overflow-hidden">
                <img
                  src={photo.photo_url}
                  alt={photo.caption || 'Project site evidence'}
                  className="w-full h-full object-cover"
                />
                <div className="absolute top-2 right-2">
                  <StatusBadge status={photo.verification_status || 'submitted'} />
                </div>
              </div>
              <div className="p-3.5 space-y-2 flex-1 flex flex-col justify-between text-xs">
                <div>
                  <button
                    type="button"
                    onClick={() => onSelectProject(photo.project_id)}
                    className="font-semibold text-[#14532D] hover:underline text-left cursor-pointer"
                  >
                    {photo.project_code} · {photo.project_title}
                  </button>
                  <p className="font-medium text-[#24332B] mt-1">{photo.caption || 'Field Site Evidence'}</p>
                  <div className="flex items-center gap-2 text-[11px] text-[#52665A] mt-1">
                    <span>{photo.submitter_name || 'Field Officer'}</span>
                    {photo.latitude && photo.longitude && (
                      <>
                        <span>·</span>
                        <span className="tabular-nums">
                          {Number(photo.latitude).toFixed(4)}°N, {Number(photo.longitude).toFixed(4)}°E
                        </span>
                      </>
                    )}
                  </div>
                </div>

                {isSupervisor && ['submitted', 'awaiting_verification', 'evidence_requested'].includes(photo.verification_status || 'submitted') && (
                  <div className="flex items-center gap-2 pt-2 border-t border-[#DCE3DE]">
                    <button
                      type="button"
                      onClick={() => handleVerifyPhoto(photo, 'verified')}
                      className="flex-1 py-1 bg-[#14532D] text-white rounded font-semibold text-[11px] cursor-pointer"
                    >
                      Verify Photo
                    </button>
                    <button
                      type="button"
                      onClick={() => handleVerifyPhoto(photo, 'rejected')}
                      className="flex-1 py-1 bg-rose-50 text-rose-700 border border-rose-200 rounded font-semibold text-[11px] cursor-pointer"
                    >
                      Reject
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Upload Document Modal */}
      {showUploadDoc && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-[#DCE3DE] shadow-xl w-full max-w-lg overflow-hidden text-xs">
            <div className="p-4 bg-[#14532D] text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#D4A72C]" />
                <h3 className="font-semibold text-sm">Upload Official Project Document</h3>
              </div>
              <button type="button" onClick={() => setShowUploadDoc(false)} className="text-emerald-100 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleUploadDoc} className="p-5 space-y-3.5">
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Project *</label>
                <select
                  required
                  value={upProjectId}
                  onChange={e => setUpProjectId(e.target.value)}
                  className="w-full border border-[#DCE3DE] rounded-lg px-2.5 py-2 bg-white"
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
                  <label className="block font-semibold text-[#24332B] mb-1">Document Category *</label>
                  <select
                    value={upDocType}
                    onChange={e => setUpDocType(e.target.value)}
                    className="w-full border border-[#DCE3DE] rounded-lg px-2.5 py-2 bg-white"
                  >
                    {PROJECT_DOC_TYPE_OPTIONS.map(opt => (
                      <option key={opt.key} value={opt.key}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#24332B] mb-1">Document Title *</label>
                  <input
                    type="text"
                    required
                    value={upTitle}
                    onChange={e => setUpTitle(e.target.value)}
                    placeholder="e.g. Signed BOQ Addendum"
                    className="w-full border border-[#DCE3DE] rounded-lg px-2.5 py-1.5"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Attach File or Document Link *</label>
                <div className="flex items-center gap-2 mb-2">
                  <label className="px-3 py-1.5 bg-[#F3F5F4] hover:bg-slate-200 border border-[#DCE3DE] rounded-lg cursor-pointer font-semibold text-[#24332B] flex items-center gap-1.5">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Choose File</span>
                    <input type="file" onChange={handleFileChange} className="hidden" />
                  </label>
                  {upFileName && <span className="text-[11px] text-[#14532D] font-medium truncate">{upFileName}</span>}
                </div>
                <input
                  type="text"
                  required
                  value={upDataUrl}
                  onChange={e => setUpDataUrl(e.target.value)}
                  placeholder="Or paste document URL (https://...)"
                  className="w-full border border-[#DCE3DE] rounded-lg px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={upNotes}
                  onChange={e => setUpNotes(e.target.value)}
                  className="w-full border border-[#DCE3DE] rounded-lg px-2.5 py-1.5"
                />
              </div>
              <div className="pt-3 border-t border-[#DCE3DE] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowUploadDoc(false)}
                  className="px-3.5 py-1.5 border border-[#DCE3DE] rounded-lg font-semibold text-[#52665A]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={uploading || !upDataUrl.trim()}
                  className="px-4 py-1.5 bg-[#14532D] text-white rounded-lg font-semibold hover:bg-[#114224] cursor-pointer"
                >
                  {uploading ? 'Uploading...' : 'Save Document'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

// =========================================================================
// 4. CONTRACTORS & IMPLEMENTING AGENCIES REGISTRY
// =========================================================================
export const ContractorsRegistryView: React.FC<{
  docketId?: string;
  onSelectProject: (projectId: string) => void;
}> = ({ docketId, onSelectProject }) => {
  const [contractors, setContractors] = useState<ContractorSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [subCounty, setSubCounty] = useState('all');
  const [expanded, setExpanded] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadContractors = async () => {
    try {
      setLoading(true);
      const res = await api.getProjectContractorsSummary({
        docketId: docketId && docketId !== 'all' ? docketId : undefined,
        subCounty: subCounty !== 'all' ? subCounty : undefined,
        search: search.trim() || undefined,
      });
      setContractors(res || []);
      setError(null);
    } catch (err: any) {
      setError(err?.message || 'Unable to load contractor registry.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadContractors();
  }, [docketId, subCounty]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return contractors;
    return contractors.filter(
      c =>
        (c.contractorName || '').toLowerCase().includes(q) ||
        (c.contractorPin || '').toLowerCase().includes(q) ||
        (c.implementingAgencies || []).some(a => a.toLowerCase().includes(q))
    );
  }, [contractors, search]);

  const totals = useMemo(() => {
    return filtered.reduce(
      (acc, c) => ({
        contractors: acc.contractors + 1,
        projects: acc.projects + (Number(c.projectCount) || 0),
        contractValue: acc.contractValue + (Number(c.totalContractValue) || 0),
        spend: acc.spend + (Number(c.totalActualExpenditure) || 0),
      }),
      { contractors: 0, projects: 0, contractValue: 0, spend: 0 }
    );
  }, [filtered]);

  return (
    <div className="space-y-4">
      {error && (
        <div className="p-3 bg-rose-50 border border-rose-200 text-rose-900 rounded-lg text-xs">{error}</div>
      )}

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-xl border border-[#DCE3DE] p-3.5">
          <span className="text-[11px] font-medium text-[#52665A]">Registered Contractors</span>
          <p className="text-xl font-bold tabular-nums text-[#14532D] mt-0.5">{totals.contractors}</p>
        </div>
        <div className="bg-white rounded-xl border border-[#DCE3DE] p-3.5">
          <span className="text-[11px] font-medium text-[#52665A]">Awarded Projects</span>
          <p className="text-xl font-bold tabular-nums text-[#24332B] mt-0.5">{totals.projects}</p>
        </div>
        <div className="bg-white rounded-xl border border-[#DCE3DE] p-3.5">
          <span className="text-[11px] font-medium text-[#52665A]">Portfolio Contract Value</span>
          <p className="text-xl font-bold tabular-nums text-[#14532D] mt-0.5">{formatKES(totals.contractValue)}</p>
        </div>
        <div className="bg-white rounded-xl border border-[#DCE3DE] p-3.5">
          <span className="text-[11px] font-medium text-[#52665A]">Certified Disbursed Spend</span>
          <p className="text-xl font-bold tabular-nums text-[#24332B] mt-0.5">{formatKES(totals.spend)}</p>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-[#DCE3DE] p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-0 w-full sm:w-auto">
          <div className="relative w-full sm:flex-1 sm:min-w-[200px] sm:max-w-xs min-w-0">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search contractor, KRA PIN, or agency..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 text-xs border border-[#DCE3DE] rounded-lg"
            />
          </div>

          <select
            value={subCounty}
            onChange={e => setSubCounty(e.target.value)}
            className="w-full sm:w-auto max-w-full min-w-0 px-2.5 py-1.5 text-xs border border-[#DCE3DE] rounded-lg bg-white"
          >
            <option value="all">All Sub-Counties</option>
            {ALL_SUBCOUNTIES.map(sc => (
              <option key={sc} value={sc}>
                {sc}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() =>
            exportRowsToCsv(
              'emc360_contractors_registry.csv',
              ['Contractor', 'KRA PIN', 'Projects', 'Completed', 'Ongoing', 'Delayed', 'Contract Value (KES)', 'Actual Spend (KES)', 'Avg Verified %'],
              filtered.map(c => [
                c.contractorName,
                c.contractorPin || '',
                c.projectCount,
                c.completedCount,
                c.ongoingCount,
                c.delayedCount,
                c.totalContractValue,
                c.totalActualExpenditure,
                c.avgVerifiedProgress,
              ])
            )
          }
          className="flex items-center gap-1.5 px-3 py-1.5 bg-[#F3F5F4] hover:bg-slate-200 border border-[#DCE3DE] rounded-lg text-xs font-semibold text-[#24332B] cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export CSV</span>
        </button>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-[#DCE3DE] overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-xs text-[#52665A]">Aggregating contractors &amp; implementing agencies...</div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center text-xs text-[#52665A]">No contractors or implementing agencies recorded yet.</div>
        ) : (
          <div className="divide-y divide-[#DCE3DE]">
            {filtered.map(c => {
              const isOpen = expanded === c.contractorName;
              return (
                <div key={c.contractorName} className="text-xs">
                  <button
                    type="button"
                    onClick={() => setExpanded(isOpen ? null : c.contractorName)}
                    className="w-full p-4 flex flex-wrap items-center justify-between gap-4 hover:bg-[#F3F5F4]/60 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {isOpen ? (
                        <ChevronDown className="w-4 h-4 text-[#14532D] shrink-0" />
                      ) : (
                        <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <p className="font-semibold text-sm text-[#24332B] truncate">{c.contractorName}</p>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#52665A] mt-0.5">
                          {c.contractorPin && <span className="font-mono">PIN: {c.contractorPin}</span>}
                          {c.contractorContact && (
                            <>
                              <span>·</span>
                              <span>{c.contractorContact}</span>
                            </>
                          )}
                          {(c.implementingAgencies || []).length > 0 && (
                            <>
                              <span>·</span>
                              <span>Agency: {(c.implementingAgencies || []).join(', ')}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-5 tabular-nums shrink-0">
                      <div className="text-right">
                        <span className="text-[10px] text-[#52665A] block">Projects</span>
                        <span className="font-bold text-[#24332B]">
                          {c.projectCount || 0} ({c.completedCount || 0} done · {c.delayedCount || 0} delayed)
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="text-[10px] text-[#52665A] block">Contract Value</span>
                        <span className="font-bold text-[#14532D]">{formatKESFull(c.totalContractValue || 0)}</span>
                      </div>
                      <div className="text-right">
                        <span className="text-[10px] text-[#52665A] block">Actual Spend</span>
                        <span className="font-semibold text-[#24332B]">{formatKESFull(c.totalActualExpenditure || 0)}</span>
                      </div>
                      <div className="w-24">
                        <div className="flex items-center justify-between text-[10px] mb-1">
                          <span className="text-[#52665A]">Verified</span>
                          <span className="font-bold text-[#14532D]">{c.avgVerifiedProgress ?? 0}%</span>
                        </div>
                        <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[#14532D]"
                            style={{ width: `${Math.min(100, c.avgVerifiedProgress ?? 0)}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </button>

                  {isOpen && (
                    <div className="bg-[#F3F5F4]/60 px-6 pb-4 pt-2 border-t border-[#DCE3DE]/60">
                      <div className="bg-white rounded-lg border border-[#DCE3DE] overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-[#F3F5F4] text-[10px] uppercase text-[#52665A]">
                            <tr>
                              <th className="py-2 px-3">Project</th>
                              <th className="py-2 px-3">Jurisdiction</th>
                              <th className="py-2 px-3">Budget</th>
                              <th className="py-2 px-3">Verified Progress</th>
                              <th className="py-2 px-3">Status</th>
                              <th className="py-2 px-3 text-right">Due Date</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#DCE3DE]/60">
                            {(c.projects || []).map(p => (
                              <tr key={p.id} className="hover:bg-slate-50">
                                <td className="py-2 px-3">
                                  <button
                                    type="button"
                                    onClick={() => onSelectProject(p.id)}
                                    className="font-semibold text-[#14532D] hover:underline text-left cursor-pointer"
                                  >
                                    {p.project_code} · {p.title}
                                  </button>
                                </td>
                                <td className="py-2 px-3 text-[#52665A]">
                                  {p.sub_county} · {p.ward}
                                </td>
                                <td className="py-2 px-3 tabular-nums font-medium">{formatKESFull(p.budget_allocated)}</td>
                                <td className="py-2 px-3 tabular-nums font-semibold text-[#14532D]">
                                  {p.verified_progress_percentage}%
                                </td>
                                <td className="py-2 px-3">
                                  <StatusBadge status={p.status} />
                                </td>
                                <td className="py-2 px-3 text-right tabular-nums text-[#52665A]">
                                  {p.expected_end_date || '—'}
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
            })}
          </div>
        )}
      </div>
    </div>
  );
};

// =========================================================================
// 5. PROJECT FINANCIAL TRACKING VIEW
// =========================================================================
export const ProjectFinancialTrackingView: React.FC<{
  docketId?: string;
  subCounty?: string;
  ward?: string;
  category?: string;
  financialYear?: string;
  onSelectProject: (projectId: string) => void;
}> = ({ docketId, subCounty, ward, category, financialYear, onSelectProject }) => {
  const { hasRole } = useAuth();
  const isFieldOnly = hasRole('field_officer', 'field_inspector', 'engineer');

  const [data, setData] = useState<ProjectFinancialsOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isFieldOnly) {
      setLoading(false);
      return;
    }
    const load = async () => {
      try {
        setLoading(true);
        const res = await api.getProjectFinancialsSummary({
          docketId: docketId && docketId !== 'all' ? docketId : undefined,
          subCounty: subCounty && subCounty !== 'all' ? subCounty : undefined,
          ward: ward && ward !== 'all' ? ward : undefined,
          category: category && category !== 'all' ? category : undefined,
          financialYear: financialYear && financialYear !== 'all' ? financialYear : undefined,
        });
        setData(res);
        setError(null);
      } catch (err: any) {
        setError(err?.message || 'Unable to load project financial tracking ledger.');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [docketId, subCounty, ward, category, financialYear, isFieldOnly]);

  const rows = useMemo(() => {
    const list = data?.projects || [];
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      r =>
        r.projectCode.toLowerCase().includes(q) ||
        r.title.toLowerCase().includes(q) ||
        (r.fundingSource || '').toLowerCase().includes(q)
    );
  }, [data, search]);

  if (isFieldOnly) {
    return (
      <div className="bg-white rounded-xl border border-[#DCE3DE] p-8 text-center text-xs text-[#52665A]">
        Financial ledgers and budget absorption reports are restricted to supervisory, executive, and finance roles.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {error && (
        <div className="p-3 bg-rose-50 border border-rose-200 text-rose-900 rounded-lg text-xs">{error}</div>
      )}

      {data && (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="bg-white rounded-xl border border-[#DCE3DE] p-3.5">
            <span className="text-[11px] font-medium text-[#52665A]">Approved Budget</span>
            <p className="text-lg font-bold tabular-nums text-[#14532D] mt-0.5">
              {formatKES(data.totals.totalApprovedBudget)}
            </p>
          </div>
          <div className="bg-white rounded-xl border border-[#DCE3DE] p-3.5">
            <span className="text-[11px] font-medium text-[#52665A]">Total Contract Sum</span>
            <p className="text-lg font-bold tabular-nums text-[#24332B] mt-0.5">
              {formatKES(data.totals.totalContractSum)}
            </p>
          </div>
          <div className="bg-white rounded-xl border border-[#DCE3DE] p-3.5">
            <span className="text-[11px] font-medium text-[#52665A]">Actual Expenditure</span>
            <p className="text-lg font-bold tabular-nums text-emerald-700 mt-0.5">
              {formatKES(data.totals.totalActualExpenditure)}
            </p>
          </div>
          <div className="bg-white rounded-xl border border-[#DCE3DE] p-3.5">
            <span className="text-[11px] font-medium text-[#52665A]">Active Commitments</span>
            <p className="text-lg font-bold tabular-nums text-amber-700 mt-0.5">
              {formatKES(data.totals.totalCommitments)}
            </p>
          </div>
          <div className="bg-white rounded-xl border border-[#DCE3DE] p-3.5">
            <span className="text-[11px] font-medium text-[#52665A]">Budget Absorption</span>
            <p className="text-lg font-bold tabular-nums text-[#14532D] mt-0.5">
              {data.totals.overallUtilizationPct}%
            </p>
          </div>
        </div>
      )}

      <div className="bg-white rounded-xl border border-[#DCE3DE] p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full sm:flex-1 sm:min-w-[200px] sm:max-w-xs min-w-0">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Filter projects by code, title, or funding source..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full pl-8 pr-3 py-1.5 text-xs border border-[#DCE3DE] rounded-lg"
          />
        </div>

        <button
          type="button"
          onClick={() =>
            exportRowsToCsv(
              'emc360_project_financial_ledger.csv',
              [
                'Project Code',
                'Project Title',
                'Sub-County',
                'Ward',
                'FY',
                'Funding Source',
                'Approved Budget (KES)',
                'Contract Sum (KES)',
                'Actual Expenditure (KES)',
                'Remaining Balance (KES)',
                'Utilization %',
                'Verified Physical %',
              ],
              rows.map(r => [
                r.projectCode,
                r.title,
                r.subCounty,
                r.ward,
                r.financialYear,
                r.fundingSource,
                r.approvedBudget,
                r.contractSum,
                r.actualExpenditure,
                r.remainingBalance,
                r.utilizationPct,
                r.verifiedProgressPercentage,
              ])
            )
          }
          className="flex items-center gap-1.5 px-3 py-1.5 bg-[#F3F5F4] hover:bg-slate-200 border border-[#DCE3DE] rounded-lg text-xs font-semibold text-[#24332B] cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export Fiscal Ledger (CSV)</span>
        </button>
      </div>

      <div className="bg-white rounded-xl border border-[#DCE3DE] overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-xs text-[#52665A]">Computing real project financial ledgers...</div>
        ) : rows.length === 0 ? (
          <div className="p-10 text-center text-xs text-[#52665A]">No financial records match the selected filters.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F3F5F4] border-b border-[#DCE3DE] text-[#52665A] uppercase text-[10px] font-semibold">
                <tr>
                  <th className="py-2.5 px-4">Project &amp; Vote Source</th>
                  <th className="py-2.5 px-4 text-right">Approved Budget</th>
                  <th className="py-2.5 px-4 text-right">Contract Sum</th>
                  <th className="py-2.5 px-4 text-right">Actual Spend</th>
                  <th className="py-2.5 px-4 text-right">Remaining</th>
                  <th className="py-2.5 px-4 text-right">Absorption</th>
                  <th className="py-2.5 px-4 text-right">Verified %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE3DE]/70 tabular-nums">
                {rows.map(r => (
                  <tr key={r.projectId} className="hover:bg-[#F3F5F4]/60">
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => onSelectProject(r.projectId)}
                        className="font-semibold text-[#14532D] hover:underline text-left cursor-pointer"
                      >
                        {r.projectCode} · {r.title}
                      </button>
                      <p className="text-[11px] text-[#52665A] mt-0.5">
                        {r.subCounty} · {r.ward} · {r.fundingSource} ({r.budgetClassification})
                      </p>
                    </td>
                    <td className="py-3 px-4 text-right font-semibold text-[#24332B]">
                      {formatKESFull(r.approvedBudget)}
                    </td>
                    <td className="py-3 px-4 text-right text-[#52665A]">{formatKESFull(r.contractSum)}</td>
                    <td className="py-3 px-4 text-right font-semibold text-emerald-700">
                      {formatKESFull(r.actualExpenditure)}
                    </td>
                    <td className="py-3 px-4 text-right text-[#24332B]">{formatKESFull(r.remainingBalance)}</td>
                    <td className="py-3 px-4 text-right font-semibold text-[#14532D]">{r.utilizationPct}%</td>
                    <td className="py-3 px-4 text-right font-semibold text-[#24332B]">
                      {r.verifiedProgressPercentage}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

// =========================================================================
// 6. PROJECT REPORTS GENERATOR & PRINTABLE REGISTER
// =========================================================================
export const ProjectReportsView: React.FC<{
  projects: Project[];
  analytics: ProjectDashboardAnalytics | null;
  scopeLabel?: string;
  onSelectProject: (projectId: string) => void;
}> = ({ projects, analytics, scopeLabel = 'County Portfolio', onSelectProject }) => {
  const [reportType, setReportType] = useState<'portfolio' | 'delayed' | 'territory'>('portfolio');

  const delayedList = useMemo(
    () =>
      projects.filter(p =>
        ['delayed', 'requires_intervention', 'suspended'].includes(p.status)
      ),
    [projects]
  );

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl border border-[#DCE3DE] p-3.5 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="flex flex-wrap items-center gap-1.5 bg-[#F3F5F4] p-1 rounded-lg border border-[#DCE3DE]">
          {(
            [
              { id: 'portfolio', label: 'Executive Portfolio Brief' },
              { id: 'delayed', label: `Exception & Delay Register (${delayedList.length})` },
              { id: 'territory', label: 'Sub-County & Category Matrix' },
            ] as const
          ).map(t => (
            <button
              key={t.id}
              type="button"
              onClick={() => setReportType(t.id)}
              className={`px-3 py-1.5 rounded text-xs font-semibold cursor-pointer transition-colors ${
                reportType === t.id ? 'bg-white text-[#14532D] shadow-2xs' : 'text-[#52665A] hover:text-[#24332B]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              exportRowsToCsv(
                `emc360_${reportType}_project_report.csv`,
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
                  'Budget (KES)',
                  'Expenditure (KES)',
                  'Expected End',
                ],
                (reportType === 'delayed' ? delayedList : projects).map(p => [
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
                  p.budget_allocated,
                  p.expenditure_to_date,
                  p.expected_end_date || '',
                ])
              )
            }
            className="flex items-center gap-1.5 px-3 py-1.5 bg-[#F3F5F4] hover:bg-slate-200 border border-[#DCE3DE] rounded-lg text-xs font-semibold text-[#24332B] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-[#14532D] hover:bg-[#114224] text-white rounded-lg text-xs font-semibold cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5 text-[#D4A72C]" />
            <span>Print Report</span>
          </button>
        </div>
      </div>

      {/* Report Sheet */}
      <div className="bg-white rounded-xl border border-[#DCE3DE] p-6 space-y-5">
        <div className="pb-4 border-b border-[#DCE3DE] flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#14532D]">
              Elgeyo-Marakwet County Government · Official Monitoring Report
            </p>
            <h2 className="text-lg font-bold text-[#24332B] mt-0.5">
              {reportType === 'portfolio'
                ? 'Development Projects Portfolio Implementation Report'
                : reportType === 'delayed'
                ? 'Delayed, Suspended & Intervention Register'
                : 'Sub-County & Project Category Allocation Matrix'}
            </h2>
            <p className="text-xs text-[#52665A] mt-0.5">
              Scope: {scopeLabel} · Generated {new Date().toLocaleDateString('en-KE')}
            </p>
          </div>
          {analytics && (
            <div className="text-right tabular-nums text-xs">
              <div className="font-semibold text-[#14532D]">{analytics.summary.totalProjects} Projects</div>
              <div className="text-[#52665A]">
                Avg Verified Progress: {analytics.summary.avgVerifiedProgress}% · Absorption: {analytics.summary.utilizationPct}%
              </div>
            </div>
          )}
        </div>

        {reportType === 'territory' && analytics ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#52665A] mb-2">
                Sub-County Distribution
              </h3>
              <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border border-[#DCE3DE] rounded-lg overflow-hidden">
                <thead className="bg-[#F3F5F4] text-[10px] uppercase text-[#52665A]">
                  <tr>
                    <th className="py-2 px-3">Sub-County</th>
                    <th className="py-2 px-3 text-right">Projects</th>
                    <th className="py-2 px-3 text-right">Completed</th>
                    <th className="py-2 px-3 text-right">Avg %</th>
                    <th className="py-2 px-3 text-right">Budget</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DCE3DE] tabular-nums">
                  {analytics.bySubCounty.map(sc => (
                    <tr key={sc.subCounty}>
                      <td className="py-2 px-3 font-semibold text-[#24332B]">{sc.subCounty}</td>
                      <td className="py-2 px-3 text-right">{sc.count}</td>
                      <td className="py-2 px-3 text-right text-emerald-700 font-semibold">{sc.completedCount}</td>
                      <td className="py-2 px-3 text-right">{sc.avgProgress}%</td>
                      <td className="py-2 px-3 text-right font-medium">{formatKESFull(sc.totalBudget)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#52665A] mb-2">
                Project Categories Breakdown
              </h3>
              <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border border-[#DCE3DE] rounded-lg overflow-hidden">
                <thead className="bg-[#F3F5F4] text-[10px] uppercase text-[#52665A]">
                  <tr>
                    <th className="py-2 px-3">Category</th>
                    <th className="py-2 px-3 text-right">Count</th>
                    <th className="py-2 px-3 text-right">Avg %</th>
                    <th className="py-2 px-3 text-right">Allocation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DCE3DE] tabular-nums">
                  {analytics.byCategory.map(cat => (
                    <tr key={cat.category}>
                      <td className="py-2 px-3 font-semibold text-[#24332B]">{cat.category}</td>
                      <td className="py-2 px-3 text-right">{cat.count}</td>
                      <td className="py-2 px-3 text-right">{cat.avgProgress}%</td>
                      <td className="py-2 px-3 text-right font-medium">{formatKESFull(cat.totalBudget)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border border-[#DCE3DE]">
              <thead className="bg-[#F3F5F4] text-[10px] uppercase text-[#52665A] border-b border-[#DCE3DE]">
                <tr>
                  <th className="py-2.5 px-3">Code &amp; Project Title</th>
                  <th className="py-2.5 px-3">Category</th>
                  <th className="py-2.5 px-3">Jurisdiction</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Verified %</th>
                  <th className="py-2.5 px-3 text-right">Budget</th>
                  <th className="py-2.5 px-3 text-right">Target End</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE3DE] tabular-nums">
                {(reportType === 'delayed' ? delayedList : projects).map(p => (
                  <tr key={p.id} className="hover:bg-[#F3F5F4]/50">
                    <td className="py-2.5 px-3">
                      <button
                        type="button"
                        onClick={() => onSelectProject(p.id)}
                        className="font-semibold text-[#14532D] hover:underline text-left cursor-pointer"
                      >
                        {p.project_code} · {p.title}
                      </button>
                    </td>
                    <td className="py-2.5 px-3 text-[#52665A]">{p.project_category || 'General'}</td>
                    <td className="py-2.5 px-3 text-[#24332B]">
                      {p.sub_county} · {p.ward}
                    </td>
                    <td className="py-2.5 px-3">
                      <StatusBadge status={p.status} />
                    </td>
                    <td className="py-2.5 px-3 text-right font-semibold text-[#14532D]">
                      {p.verified_progress_percentage ?? p.progress_percentage}%
                    </td>
                    <td className="py-2.5 px-3 text-right font-medium">{formatKESFull(p.budget_allocated)}</td>
                    <td className="py-2.5 px-3 text-right text-[#52665A]">{p.expected_end_date || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

// =========================================================================
// 7. CONFIGURABLE DOCKET PROJECT CATEGORIES MODAL
// =========================================================================
export const ProjectCategoryManagerModal: React.FC<{
  dockets: Docket[];
  initialDocketId?: string;
  onClose: () => void;
  onCategoriesUpdated: () => void;
}> = ({ dockets, initialDocketId, onClose, onCategoriesUpdated }) => {
  const { user } = useAuth();
  const isDocketIsolated = Boolean(
    user?.docket_id && ['cecm', 'chief_officer', 'docket_admin'].includes(user.role)
  );
  const [docketId, setDocketId] = useState(
    isDocketIsolated && user?.docket_id
      ? user.docket_id
      : initialDocketId && initialDocketId !== 'all'
      ? initialDocketId
      : dockets[0]?.id || ''
  );
  const [categories, setCategories] = useState<ProjectCategoryConfig[]>([]);
  const [loading, setLoading] = useState(true);
  const [catName, setCatName] = useState('');
  const [typesInput, setTypesInput] = useState('');
  const [descInput, setDescInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadCategories = async () => {
    if (!docketId) return;
    try {
      setLoading(true);
      const res = await api.getProjectCategories(docketId, true);
      setCategories(res || []);
      setError(null);
    } catch (err: any) {
      setError(err?.message || 'Failed to load docket categories.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCategories();
  }, [docketId]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docketId || !catName.trim()) return;
    try {
      setSaving(true);
      const projectTypes = typesInput
        .split(',')
        .map(s => s.trim())
        .filter(Boolean);
      await api.createProjectCategory({
        docketId,
        categoryName: catName.trim(),
        projectTypes,
        description: descInput.trim() || undefined,
      });
      setCatName('');
      setTypesInput('');
      setDescInput('');
      await loadCategories();
      onCategoriesUpdated();
    } catch (err: any) {
      setError(err?.message || 'Failed to create category.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (cat: ProjectCategoryConfig) => {
    try {
      await api.updateProjectCategory(cat.id, { isActive: !Boolean(cat.is_active) });
      await loadCategories();
      onCategoriesUpdated();
    } catch (err: any) {
      setError(err?.message || 'Failed to update category.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-xl border border-[#DCE3DE] shadow-xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden text-xs">
        <div className="p-4 bg-[#14532D] text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#D4A72C]" />
            <h3 className="font-semibold text-sm">Configure Docket Project Categories &amp; Types</h3>
          </div>
          <button type="button" onClick={onClose} className="text-emerald-100 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {error && (
            <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-900 rounded-lg">{error}</div>
          )}

          {!isDocketIsolated && (
            <div>
              <label className="block font-semibold text-[#24332B] mb-1">Select Ministerial Docket</label>
              <select
                value={docketId}
                onChange={e => setDocketId(e.target.value)}
                className="w-full border border-[#DCE3DE] rounded-lg px-2.5 py-2 bg-white"
              >
                {dockets.map(d => (
                  <option key={d.id} value={d.id}>
                    {d.abbreviation} — {d.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <form onSubmit={handleCreate} className="p-3.5 bg-[#F3F5F4] rounded-xl border border-[#DCE3DE] space-y-3">
            <h4 className="font-semibold text-[#14532D]">Add Custom Project Category</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-[#52665A] mb-1">Category Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Rural Bridges & Box Culverts"
                  value={catName}
                  onChange={e => setCatName(e.target.value)}
                  className="w-full border border-[#DCE3DE] rounded-lg px-2.5 py-1.5 bg-white"
                />
              </div>
              <div>
                <label className="block font-medium text-[#52665A] mb-1">Project Types (comma-separated)</label>
                <input
                  type="text"
                  placeholder="e.g. New Construction, Rehabilitation, Emergency Repair"
                  value={typesInput}
                  onChange={e => setTypesInput(e.target.value)}
                  className="w-full border border-[#DCE3DE] rounded-lg px-2.5 py-1.5 bg-white"
                />
              </div>
            </div>
            <div className="flex items-center justify-between gap-3">
              <input
                type="text"
                placeholder="Optional operational description..."
                value={descInput}
                onChange={e => setDescInput(e.target.value)}
                className="flex-1 border border-[#DCE3DE] rounded-lg px-2.5 py-1.5 bg-white"
              />
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-1.5 bg-[#14532D] hover:bg-[#114224] text-white rounded-lg font-semibold cursor-pointer"
              >
                {saving ? 'Adding...' : 'Add Category'}
              </button>
            </div>
          </form>

          <div className="border border-[#DCE3DE] rounded-xl overflow-x-auto">
            {loading ? (
              <div className="p-6 text-center text-[#52665A]">Loading categories...</div>
            ) : categories.length === 0 ? (
              <div className="p-6 text-center text-[#52665A]">No categories configured for this docket.</div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F3F5F4] text-[10px] uppercase text-[#52665A] border-b border-[#DCE3DE]">
                  <tr>
                    <th className="py-2 px-3">Category</th>
                    <th className="py-2 px-3">Configured Types</th>
                    <th className="py-2 px-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DCE3DE]">
                  {categories.map(cat => (
                    <tr key={cat.id}>
                      <td className="py-2.5 px-3">
                        <p className="font-semibold text-[#24332B]">{cat.category_name}</p>
                        {cat.description && <p className="text-[11px] text-[#52665A]">{cat.description}</p>}
                      </td>
                      <td className="py-2.5 px-3 text-[#52665A]">
                        {(cat.project_types || []).join(', ') || 'Standard'}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleToggleActive(cat)}
                          className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                            cat.is_active
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-slate-100 text-slate-600 border border-slate-200'
                          }`}
                        >
                          {cat.is_active ? 'Active' : 'Disabled'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
