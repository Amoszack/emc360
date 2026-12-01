import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import type {
  ElectronicDocumentRecord,
  DigitalCorrespondenceRecord,
  ProcurementWorkflowRecord,
  WorkflowApprovalStep,
  Docket,
  Project,
  CountyRecordSearchItem,
  RecordAuditHistoryResponse,
} from '../../types';
import {
  FileCheck2,
  Mail,
  ShoppingBag,
  History,
  Plus,
  RefreshCw,
  CheckCircle2,
  XCircle,
  ArrowRight,
  Archive,
  AlertCircle,
  X,
  FileText,
  FolderSearch,
  Lock,
} from 'lucide-react';

type WorkflowTab = 'documents' | 'correspondence' | 'procurement' | 'erms' | 'history';

export const DigitalWorkflowsCenter: React.FC = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<WorkflowTab>('documents');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const [summary, setSummary] = useState({
    totalDocs: 0,
    pendingDocs: 0,
    totalCorrespondence: 0,
    overdueCorrespondence: 0,
    totalProcurement: 0,
    activeProcurement: 0,
  });

  const [documents, setDocuments] = useState<ElectronicDocumentRecord[]>([]);
  const [correspondence, setCorrespondence] = useState<DigitalCorrespondenceRecord[]>([]);
  const [procurements, setProcurements] = useState<ProcurementWorkflowRecord[]>([]);
  const [history, setHistory] = useState<WorkflowApprovalStep[]>([]);
  const [dockets, setDockets] = useState<Docket[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);

  const [filterDocket, setFilterDocket] = useState('all');

  // ERMS Search & Retention state
  const [ermsQuery, setErmsQuery] = useState('');
  const [ermsClassification, setErmsClassification] = useState('all');
  const [ermsArchivedOnly, setErmsArchivedOnly] = useState(false);
  const [ermsDocs, setErmsDocs] = useState<CountyRecordSearchItem[]>([]);
  const [ermsCorr, setErmsCorr] = useState<DigitalCorrespondenceRecord[]>([]);
  const [retentionModalDoc, setRetentionModalDoc] = useState<CountyRecordSearchItem | null>(null);
  const [retentionForm, setRetentionForm] = useState({
    retentionCategory: 'Administrative & Cabinet Records',
    retentionYears: '7',
    archiveBoxRef: '',
    legalHold: false,
    dispositionStatus: 'active' as 'active' | 'pending_disposal' | 'archived' | 'disposed',
  });
  const [auditTrailModal, setAuditTrailModal] = useState<{ title: string; data: RecordAuditHistoryResponse } | null>(null);

  // Modals
  const [showDocModal, setShowDocModal] = useState(false);
  const [showCorrModal, setShowCorrModal] = useState(false);
  const [showProcModal, setShowProcModal] = useState(false);
  const [procStageModal, setProcStageModal] = useState<ProcurementWorkflowRecord | null>(null);

  // Forms
  const [docForm, setDocForm] = useState({
    title: '',
    doc_type: 'cabinet_memo',
    docket_id: user?.docket_id || '',
    classification: 'internal',
    summary: '',
    file_url: '',
    related_project_id: '',
    submit_for_approval: true,
  });

  const [corrForm, setCorrForm] = useState({
    direction: 'internal_memo',
    subject: '',
    body_summary: '',
    recipient_docket_id: '',
    recipient_role: 'cecm',
    priority: 'routine',
    due_date: '',
    action_officer_name: '',
  });

  const [procForm, setProcForm] = useState({
    title: '',
    docket_id: user?.docket_id || '',
    project_id: '',
    procurement_method: 'open_tender',
    estimated_cost: '',
    closing_date: '',
  });

  const [procAdvanceForm, setProcAdvanceForm] = useState({
    stage: 'tender_advertised',
    vendor_name: '',
    vendor_pin: '',
    awarded_amount: '',
    comments: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [sum, docs, corr, proc, hist, dList, pList, ermsRes] = await Promise.all([
        api.getWorkflowSummary(),
        api.getElectronicDocuments({ docketId: filterDocket }),
        api.getDigitalCorrespondence({ docketId: filterDocket }),
        api.getProcurementWorkflows({ docketId: filterDocket }),
        api.getDigitalWorkflowHistory(),
        api.getDockets().catch(() => []),
        api.getProjects().catch(() => []),
        api.searchCountyRecords({
          q: ermsQuery.trim() || undefined,
          classification: ermsClassification,
          docketId: filterDocket,
          archivedOnly: ermsArchivedOnly,
        }).catch(() => ({ documents: [], correspondence: [] })),
      ]);
      setSummary(sum);
      setDocuments(docs);
      setCorrespondence(corr);
      setProcurements(proc);
      setHistory(hist);
      setDockets(dList);
      setProjects(pList);
      setErmsDocs(ermsRes.documents || []);
      setErmsCorr(ermsRes.correspondence || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load digital government workflows.');
    } finally {
      setLoading(false);
    }
  }, [filterDocket, ermsQuery, ermsClassification, ermsArchivedOnly]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreateDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await api.createElectronicDocument(docForm);
      setShowDocModal(false);
      setDocForm({
        title: '',
        doc_type: 'cabinet_memo',
        docket_id: user?.docket_id || '',
        classification: 'internal',
        summary: '',
        file_url: '',
        related_project_id: '',
        submit_for_approval: true,
      });
      setActionMsg('Electronic document registered and audit step recorded.');
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to register document.');
    }
  };

  const handleRouteDoc = async (id: string, action: 'advance' | 'approve' | 'reject' | 'archive') => {
    setError(null);
    setActionMsg(null);
    try {
      await api.routeElectronicDocument(id, action, `Action '${action}' executed via Digital Workflows Console.`);
      setActionMsg(`Document workflow updated (${action}).`);
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Routing action denied or failed.');
    }
  };

  const handleCreateCorr = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await api.createDigitalCorrespondence(corrForm);
      setShowCorrModal(false);
      setCorrForm({
        direction: 'internal_memo',
        subject: '',
        body_summary: '',
        recipient_docket_id: '',
        recipient_role: 'cecm',
        priority: 'routine',
        due_date: '',
        action_officer_name: '',
      });
      setActionMsg('Official correspondence dispatched and logged.');
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to dispatch correspondence.');
    }
  };

  const handleUpdateCorrStatus = async (id: string, status: string) => {
    setError(null);
    try {
      await api.updateDigitalCorrespondence(id, { status });
      setActionMsg(`Correspondence marked as ${status.replace(/_/g, ' ')}.`);
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to update correspondence.');
    }
  };

  const handleCreateProc = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await api.createProcurementWorkflow({
        ...procForm,
        estimated_cost: Number(procForm.estimated_cost) || 0,
      });
      setShowProcModal(false);
      setProcForm({
        title: '',
        docket_id: user?.docket_id || '',
        project_id: '',
        procurement_method: 'open_tender',
        estimated_cost: '',
        closing_date: '',
      });
      setActionMsg('Procurement requisition workflow initiated.');
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to initiate procurement.');
    }
  };

  const handleAdvanceProc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!procStageModal) return;
    setError(null);
    try {
      await api.advanceProcurementWorkflow(procStageModal.id, {
        stage: procAdvanceForm.stage,
        vendor_name: procAdvanceForm.vendor_name || undefined,
        vendor_pin: procAdvanceForm.vendor_pin || undefined,
        awarded_amount: procAdvanceForm.awarded_amount ? Number(procAdvanceForm.awarded_amount) : undefined,
        comments: procAdvanceForm.comments || undefined,
      });
      setProcStageModal(null);
      setActionMsg(`Procurement stage advanced to ${procAdvanceForm.stage.replace(/_/g, ' ')}.`);
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to advance procurement stage.');
    }
  };

  const handleSaveRetention = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!retentionModalDoc) return;
    setError(null);
    try {
      await api.updateDocumentRetention(retentionModalDoc.id, {
        retentionCategory: retentionForm.retentionCategory,
        retentionYears: Number(retentionForm.retentionYears) || 7,
        archiveBoxRef: retentionForm.archiveBoxRef || undefined,
        legalHold: retentionForm.legalHold,
        dispositionStatus: retentionForm.dispositionStatus,
      });
      setRetentionModalDoc(null);
      setActionMsg('Document retention schedule & legal hold status updated.');
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to update retention schedule.');
    }
  };

  const handleOpenAuditTrail = async (entityType: string, id: string, title: string) => {
    setError(null);
    try {
      const data = await api.getRecordAuditHistory(entityType, id);
      setAuditTrailModal({ title, data });
    } catch (err: any) {
      setError(err.message || 'Failed to retrieve record audit history.');
    }
  };

  const canModify = user?.role !== 'auditor';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-[#DCE3DE] rounded-xl p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-bold text-[#14532D] flex items-center gap-2">
            <FileCheck2 className="w-5 h-5 text-[#D4A72C]" />
            <span>Digital Government Workflows &amp; EDMS</span>
          </h1>
          <p className="text-xs text-[#52665A] mt-0.5">
            Electronic document routing, official county correspondence, procurement stage gates, and tamper-evident approval histories.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={filterDocket}
            onChange={(e) => setFilterDocket(e.target.value)}
            aria-label="Filter workflows by docket"
            className="px-2.5 py-1.5 bg-[#F3F5F4] border border-[#DCE3DE] rounded-md text-xs text-[#24332B]"
          >
            <option value="all">All Dockets</option>
            {dockets.map(d => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>

          <button
            onClick={loadData}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#F3F5F4] hover:bg-slate-200 border border-[#DCE3DE] rounded-md text-xs font-semibold text-[#24332B] whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          {canModify && (
            <>
              <button
                onClick={() => setShowDocModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#14532D] hover:bg-emerald-900 text-white rounded-md text-xs font-semibold whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Document</span>
              </button>
              <button
                onClick={() => setShowCorrModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0D331C] hover:bg-[#14532D] text-white rounded-md text-xs font-semibold whitespace-nowrap"
              >
                <Mail className="w-3.5 h-3.5" />
                <span>Dispatch Memo</span>
              </button>
              <button
                onClick={() => setShowProcModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#D4A72C] hover:bg-amber-400 text-[#071E10] rounded-md text-xs font-bold whitespace-nowrap"
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                <span>New Tender</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Feedback / Error Banners */}
      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 px-4 py-3 rounded-lg text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button onClick={() => setError(null)} className="text-rose-700 hover:text-rose-900">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {actionMsg && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 px-4 py-3 rounded-lg text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" />
            <span>{actionMsg}</span>
          </div>
          <button onClick={() => setActionMsg(null)} className="text-emerald-700 hover:text-emerald-900">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#DCE3DE] rounded-xl p-4">
          <p className="text-[11px] font-bold text-[#52665A] uppercase tracking-wider">Electronic Documents</p>
          <div className="mt-1.5 flex items-baseline justify-between tabular-nums">
            <span className="text-2xl font-bold text-[#14532D]">{summary.totalDocs}</span>
            <span className="text-xs font-mono text-amber-700 font-semibold">{summary.pendingDocs} pending routing</span>
          </div>
        </div>
        <div className="bg-white border border-[#DCE3DE] rounded-xl p-4">
          <p className="text-[11px] font-bold text-[#52665A] uppercase tracking-wider">Official Correspondence</p>
          <div className="mt-1.5 flex items-baseline justify-between tabular-nums">
            <span className="text-2xl font-bold text-[#14532D]">{summary.totalCorrespondence}</span>
            <span className={`text-xs font-mono font-semibold ${summary.overdueCorrespondence > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
              {summary.overdueCorrespondence} overdue action
            </span>
          </div>
        </div>
        <div className="bg-white border border-[#DCE3DE] rounded-xl p-4">
          <p className="text-[11px] font-bold text-[#52665A] uppercase tracking-wider">Procurement Workflows</p>
          <div className="mt-1.5 flex items-baseline justify-between tabular-nums">
            <span className="text-2xl font-bold text-[#14532D]">{summary.totalProcurement}</span>
            <span className="text-xs font-mono text-[#52665A]">{summary.activeProcurement} active tenders</span>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="bg-white border border-[#DCE3DE] rounded-xl shadow-xs overflow-hidden">
        <div className="border-b border-[#DCE3DE] bg-[#F3F5F4] px-3 sm:px-4 flex flex-wrap gap-1">
          {[
            { id: 'documents', label: 'Electronic Documents', icon: FileText, count: documents.length },
            { id: 'correspondence', label: 'Digital Correspondence', icon: Mail, count: correspondence.length },
            { id: 'procurement', label: 'Procurement Workflows', icon: ShoppingBag, count: procurements.length },
            { id: 'erms', label: 'County Records & Retention (ERMS)', icon: FolderSearch, count: ermsDocs.length + ermsCorr.length },
            { id: 'history', label: 'Approval History Ledger', icon: History, count: history.length },
          ].map(tab => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as WorkflowTab)}
                className={`inline-flex items-center gap-2 px-3 sm:px-4 py-2.5 sm:py-3 text-xs font-semibold border-b-2 transition-colors max-w-full whitespace-normal text-left sm:whitespace-nowrap ${
                  active
                    ? 'border-[#14532D] text-[#14532D] bg-white'
                    : 'border-transparent text-[#52665A] hover:text-[#14532D]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.label}</span>
                <span className="font-mono text-[11px] opacity-75 tabular-nums shrink-0">({tab.count})</span>
              </button>
            );
          })}
        </div>

        <div className="p-5">
          {/* TAB 1: ELECTRONIC DOCUMENTS */}
          {activeTab === 'documents' && (
            documents.length === 0 ? (
              <div className="py-12 text-center space-y-2">
                <FileText className="w-9 h-9 text-slate-300 mx-auto" />
                <p className="text-sm font-semibold text-[#14532D]">No Electronic Documents Registered</p>
                <p className="text-xs text-[#52665A] max-w-md mx-auto">
                  Register cabinet memos, engineering designs, contract agreements, or circulars to initiate multi-stage digital approvals.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] font-bold text-[#52665A] uppercase">
                      <th className="py-2.5 px-3">Ref &amp; Checksum</th>
                      <th className="py-2.5 px-3">Document Title &amp; Type</th>
                      <th className="py-2.5 px-3">Docket</th>
                      <th className="py-2.5 px-3">Stage</th>
                      <th className="py-2.5 px-3">Author</th>
                      <th className="py-2.5 px-3 text-right">Workflow Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {documents.map(doc => (
                      <tr key={doc.id} className="hover:bg-slate-50">
                        <td className="py-3 px-3 font-mono">
                          <div className="font-semibold text-[#14532D]">{doc.doc_number}</div>
                          <div className="text-[10px] text-slate-400">SHA:{doc.checksum}</div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-semibold text-[#24332B]">{doc.title}</div>
                          <div className="text-[11px] text-[#52665A] capitalize">
                            {doc.doc_type.replace(/_/g, ' ')} · {doc.classification}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-[#52665A]">{doc.docket_name || 'Countywide'}</td>
                        <td className="py-3 px-3">
                          <span className={`font-mono text-[11px] font-semibold uppercase ${
                            doc.approval_stage === 'approved'
                              ? 'text-emerald-700'
                              : doc.approval_stage === 'rejected'
                              ? 'text-rose-700'
                              : 'text-amber-700'
                          }`}>
                            {doc.approval_stage.replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-[#52665A]">{doc.uploaded_by_name}</td>
                        <td className="py-3 px-3 text-right">
                          {canModify && !['approved', 'rejected', 'archived'].includes(doc.approval_stage) ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                onClick={() => handleRouteDoc(doc.id, 'advance')}
                                className="inline-flex items-center gap-1 px-2 py-1 bg-[#14532D] text-white rounded text-[11px] font-semibold hover:bg-emerald-900 whitespace-nowrap"
                              >
                                <ArrowRight className="w-3 h-3" /> Advance
                              </button>
                              <button
                                onClick={() => handleRouteDoc(doc.id, 'approve')}
                                className="inline-flex items-center gap-1 px-2 py-1 bg-emerald-700 text-white rounded text-[11px] font-semibold hover:bg-emerald-800 whitespace-nowrap"
                              >
                                <CheckCircle2 className="w-3 h-3" /> Approve
                              </button>
                              <button
                                onClick={() => handleRouteDoc(doc.id, 'reject')}
                                className="inline-flex items-center gap-1 px-2 py-1 bg-rose-50 text-rose-700 border border-rose-200 rounded text-[11px] font-semibold hover:bg-rose-100 whitespace-nowrap"
                              >
                                <XCircle className="w-3 h-3" /> Reject
                              </button>
                            </div>
                          ) : canModify && doc.approval_stage !== 'archived' ? (
                            <button
                              onClick={() => handleRouteDoc(doc.id, 'archive')}
                              className="inline-flex items-center gap-1 px-2 py-1 bg-slate-100 text-slate-700 rounded text-[11px] font-semibold hover:bg-slate-200 whitespace-nowrap"
                            >
                              <Archive className="w-3 h-3" /> Archive
                            </button>
                          ) : (
                            <span className="text-[11px] text-slate-400">Finalized</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          )}

          {/* TAB 2: DIGITAL CORRESPONDENCE */}
          {activeTab === 'correspondence' && (
            correspondence.length === 0 ? (
              <div className="py-12 text-center space-y-2">
                <Mail className="w-9 h-9 text-slate-300 mx-auto" />
                <p className="text-sm font-semibold text-[#14532D]">No Dispatched Correspondence</p>
                <p className="text-xs text-[#52665A]">
                  Log incoming letters, outgoing circulars, or internal executive memos to track response deadlines across dockets.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] font-bold text-[#52665A] uppercase">
                      <th className="py-2.5 px-3">Memo Ref</th>
                      <th className="py-2.5 px-3">Subject &amp; Sender</th>
                      <th className="py-2.5 px-3">Recipient Docket</th>
                      <th className="py-2.5 px-3">Priority / Due</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3 text-right">Update</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {correspondence.map(c => (
                      <tr key={c.id} className="hover:bg-slate-50">
                        <td className="py-3 px-3 font-mono font-semibold text-[#14532D]">{c.ref_number}</td>
                        <td className="py-3 px-3">
                          <div className="font-semibold text-[#24332B]">{c.subject}</div>
                          <div className="text-[11px] text-[#52665A]">
                            From: {c.sender_name} ({c.sender_office}) · {c.direction.replace(/_/g, ' ')}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-[#52665A]">{c.recipient_docket_name || 'All Offices'}</td>
                        <td className="py-3 px-3 font-mono">
                          <div className={`uppercase text-[10px] font-bold ${c.priority === 'immediate' ? 'text-rose-700' : 'text-[#52665A]'}`}>
                            {c.priority}
                          </div>
                          <div className="text-[11px] text-slate-500">{c.due_date || 'No deadline'}</div>
                        </td>
                        <td className="py-3 px-3 font-mono text-[11px] uppercase font-semibold text-[#14532D]">
                          {c.status.replace(/_/g, ' ')}
                        </td>
                        <td className="py-3 px-3 text-right">
                          {canModify && !['responded', 'closed'].includes(c.status) && (
                            <div className="inline-flex items-center gap-1.5">
                              {c.status !== 'action_in_progress' && (
                                <button
                                  onClick={() => handleUpdateCorrStatus(c.id, 'action_in_progress')}
                                  className="px-2 py-1 bg-slate-100 hover:bg-slate-200 rounded text-[11px] font-semibold text-[#24332B] whitespace-nowrap"
                                >
                                  In Progress
                                </button>
                              )}
                              <button
                                onClick={() => handleUpdateCorrStatus(c.id, 'responded')}
                                className="px-2 py-1 bg-[#14532D] hover:bg-emerald-900 text-white rounded text-[11px] font-semibold whitespace-nowrap"
                              >
                                Mark Responded
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          )}

          {/* TAB 3: PROCUREMENT WORKFLOWS */}
          {activeTab === 'procurement' && (
            procurements.length === 0 ? (
              <div className="py-12 text-center space-y-2">
                <ShoppingBag className="w-9 h-9 text-slate-300 mx-auto" />
                <p className="text-sm font-semibold text-[#14532D]">No Active Procurement Workflows</p>
                <p className="text-xs text-[#52665A]">
                  Initiate tender requisitions to track advertisement, evaluation, award recommendation, and contract signing.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] font-bold text-[#52665A] uppercase">
                      <th className="py-2.5 px-3">Tender No.</th>
                      <th className="py-2.5 px-3">Procurement Title &amp; Method</th>
                      <th className="py-2.5 px-3">Docket</th>
                      <th className="py-2.5 px-3 text-right">Estimated / Awarded</th>
                      <th className="py-2.5 px-3">Stage</th>
                      <th className="py-2.5 px-3 text-right">Transition</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {procurements.map(pw => (
                      <tr key={pw.id} className="hover:bg-slate-50">
                        <td className="py-3 px-3 font-mono font-semibold text-[#14532D]">{pw.tender_number}</td>
                        <td className="py-3 px-3">
                          <div className="font-semibold text-[#24332B]">{pw.title}</div>
                          <div className="text-[11px] text-[#52665A] capitalize">
                            {pw.procurement_method.replace(/_/g, ' ')}
                            {pw.vendor_name ? ` · Vendor: ${pw.vendor_name}` : ''}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-[#52665A]">{pw.docket_name || pw.docket_id}</td>
                        <td className="py-3 px-3 text-right font-mono">
                          <div>KES {Number(pw.estimated_cost).toLocaleString()}</div>
                          {pw.awarded_amount !== null && (
                            <div className="text-[10px] text-emerald-700 font-semibold">
                              Awarded: KES {Number(pw.awarded_amount).toLocaleString()}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3 font-mono text-[11px] uppercase font-semibold text-amber-800">
                          {pw.stage.replace(/_/g, ' ')}
                        </td>
                        <td className="py-3 px-3 text-right">
                          {canModify && !['contract_signed', 'rejected'].includes(pw.stage) && (
                            <button
                              onClick={() => {
                                setProcStageModal(pw);
                                setProcAdvanceForm({
                                  stage: 'evaluation',
                                  vendor_name: pw.vendor_name || '',
                                  vendor_pin: pw.vendor_pin || '',
                                  awarded_amount: pw.awarded_amount ? String(pw.awarded_amount) : '',
                                  comments: '',
                                });
                              }}
                              className="px-2.5 py-1 bg-[#14532D] hover:bg-emerald-900 text-white rounded text-[11px] font-semibold whitespace-nowrap"
                            >
                              Update Stage
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          )}

          {/* TAB 3B: ELECTRONIC RECORDS MANAGEMENT & RETENTION (ERMS) */}
          {activeTab === 'erms' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center gap-3 bg-[#F3F5F4] p-3.5 rounded-lg border border-[#DCE3DE] text-xs">
                <input
                  value={ermsQuery}
                  onChange={e => setErmsQuery(e.target.value)}
                  placeholder="Search reference number, title, archive box ref..."
                  className="px-3 py-1.5 bg-white border border-[#DCE3DE] rounded-md flex-1 min-w-[220px]"
                />
                <select value={ermsClassification} onChange={e => setErmsClassification(e.target.value)} className="px-2.5 py-1.5 bg-white border border-[#DCE3DE] rounded-md">
                  <option value="all">All Classifications</option>
                  <option value="public">Public</option>
                  <option value="internal">Internal</option>
                  <option value="confidential">Confidential</option>
                  <option value="restricted">Restricted</option>
                </select>
                <label className="inline-flex items-center gap-1.5 font-medium text-[#24332B] cursor-pointer">
                  <input type="checkbox" checked={ermsArchivedOnly} onChange={e => setErmsArchivedOnly(e.target.checked)} />
                  <span>Archived / Disposed Only</span>
                </label>
              </div>

              {ermsDocs.length === 0 && ermsCorr.length === 0 ? (
                <div className="py-10 text-center text-xs text-[#52665A]">No county records match the ERMS query criteria.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-[11px] font-bold text-[#52665A] uppercase">
                        <th className="py-2.5 px-3">Ref Number</th>
                        <th className="py-2.5 px-3">Title &amp; Retention Schedule</th>
                        <th className="py-2.5 px-3">Box / Classification</th>
                        <th className="py-2.5 px-3">Disposition / Hold</th>
                        <th className="py-2.5 px-3 text-right">ERMS Controls</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {ermsDocs.map(doc => (
                        <tr key={doc.id} className="hover:bg-slate-50">
                          <td className="py-3 px-3 font-mono font-bold text-[#14532D]">{doc.doc_number}</td>
                          <td className="py-3 px-3">
                            <div className="font-semibold text-[#24332B]">{doc.title}</div>
                            <div className="text-[11px] text-[#52665A]">
                              {doc.retention_category || 'General Official Record'} · Retain {doc.retention_years ?? 7} yrs
                            </div>
                          </td>
                          <td className="py-3 px-3 font-mono text-[11px] text-[#52665A]">
                            <div>{doc.classification.toUpperCase()}</div>
                            <div>{doc.archive_box_ref ? `Box: ${doc.archive_box_ref}` : 'Digital Vault'}</div>
                          </td>
                          <td className="py-3 px-3 font-mono text-[11px]">
                            <div className="uppercase font-bold text-[#14532D]">{(doc.disposition_status || 'active').replace(/_/g, ' ')}</div>
                            {doc.legal_hold === 1 && (
                              <div className="inline-flex items-center gap-1 text-rose-700 font-bold mt-0.5">
                                <Lock className="w-3 h-3" /> LEGAL HOLD
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              {canModify && (
                                <button
                                  onClick={() => {
                                    setRetentionModalDoc(doc);
                                    setRetentionForm({
                                      retentionCategory: doc.retention_category || 'Administrative & Cabinet Records',
                                      retentionYears: String(doc.retention_years ?? 7),
                                      archiveBoxRef: doc.archive_box_ref || '',
                                      legalHold: doc.legal_hold === 1,
                                      dispositionStatus: doc.disposition_status || 'active',
                                    });
                                  }}
                                  className="px-2.5 py-1 bg-[#F3F5F4] hover:bg-emerald-50 border border-[#DCE3DE] rounded text-[11px] font-semibold text-[#14532D] whitespace-nowrap"
                                >
                                  Retention &amp; Hold
                                </button>
                              )}
                              <button
                                onClick={() => handleOpenAuditTrail('document', doc.id, `${doc.doc_number}: ${doc.title}`)}
                                className="px-2.5 py-1 bg-white hover:bg-slate-100 border border-[#DCE3DE] rounded text-[11px] font-semibold text-[#24332B] whitespace-nowrap"
                              >
                                Audit Trail
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                      {ermsCorr.map(c => (
                        <tr key={c.id} className="hover:bg-slate-50">
                          <td className="py-3 px-3 font-mono font-bold text-[#14532D]">{c.ref_number}</td>
                          <td className="py-3 px-3">
                            <div className="font-semibold text-[#24332B]">{c.subject}</div>
                            <div className="text-[11px] text-[#52665A]">Correspondence · {c.direction.replace(/_/g, ' ')}</div>
                          </td>
                          <td className="py-3 px-3 font-mono text-[11px] text-[#52665A]">{c.priority.toUpperCase()}</td>
                          <td className="py-3 px-3 font-mono text-[11px] uppercase text-[#14532D]">{c.status.replace(/_/g, ' ')}</td>
                          <td className="py-3 px-3 text-right">
                            <button
                              onClick={() => handleOpenAuditTrail('correspondence', c.id, `${c.ref_number}: ${c.subject}`)}
                              className="px-2.5 py-1 bg-white hover:bg-slate-100 border border-[#DCE3DE] rounded text-[11px] font-semibold text-[#24332B] whitespace-nowrap"
                            >
                              Audit Trail
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: APPROVAL HISTORY LEDGER */}
          {activeTab === 'history' && (
            history.length === 0 ? (
              <div className="py-12 text-center space-y-2">
                <History className="w-9 h-9 text-slate-300 mx-auto" />
                <p className="text-sm font-semibold text-[#14532D]">No Workflow Transitions Logged Yet</p>
                <p className="text-xs text-[#52665A]">
                  Every document approval, correspondence dispatch, and procurement stage transition is recorded here immutably.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] font-bold text-[#52665A] uppercase">
                      <th className="py-2.5 px-3">Timestamp</th>
                      <th className="py-2.5 px-3">Reference</th>
                      <th className="py-2.5 px-3">Entity</th>
                      <th className="py-2.5 px-3">Stage / Decision</th>
                      <th className="py-2.5 px-3">Authorized Actor</th>
                      <th className="py-2.5 px-3">Remarks</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {history.map(step => (
                      <tr key={step.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-mono text-[11px] text-[#52665A] whitespace-nowrap">
                          {new Date(step.created_at).toLocaleString()}
                        </td>
                        <td className="py-2.5 px-3 font-mono font-semibold text-[#14532D]">{step.entity_ref}</td>
                        <td className="py-2.5 px-3 capitalize text-[#52665A]">{step.entity_type.replace(/_/g, ' ')}</td>
                        <td className="py-2.5 px-3 font-mono text-[11px] uppercase">
                          <span className="font-semibold text-[#24332B]">{step.stage_name.replace(/_/g, ' ')}</span>
                          <span className="text-slate-400"> · {step.decision}</span>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-[#24332B]">{step.actor_name}</div>
                          <div className="text-[10px] font-mono text-[#52665A] uppercase">{step.actor_role}</div>
                        </td>
                        <td className="py-2.5 px-3 text-[#52665A] max-w-xs truncate">{step.comments || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          )}
        </div>
      </div>

      {/* Modal: New Electronic Document */}
      {showDocModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleCreateDoc} className="bg-white rounded-xl border border-[#DCE3DE] max-w-lg w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-[#14532D]">Register Electronic Document</h3>
              <button type="button" onClick={() => setShowDocModal(false)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Document Title *</label>
                <input
                  required
                  value={docForm.title}
                  onChange={e => setDocForm({ ...docForm, title: e.target.value })}
                  className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md"
                  placeholder="e.g. FY 2025/2026 Water Infrastructure Cabinet Memo"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#24332B] mb-1">Document Type</label>
                  <select
                    value={docForm.doc_type}
                    onChange={e => setDocForm({ ...docForm, doc_type: e.target.value })}
                    className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md"
                  >
                    <option value="cabinet_memo">Cabinet Memo</option>
                    <option value="policy_brief">Policy Brief</option>
                    <option value="engineering_design">Engineering Design</option>
                    <option value="contract_agreement">Contract Agreement</option>
                    <option value="inspection_certificate">Inspection Certificate</option>
                    <option value="circular">Official Circular</option>
                    <option value="audit_response">Audit Response</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#24332B] mb-1">Classification</label>
                  <select
                    value={docForm.classification}
                    onChange={e => setDocForm({ ...docForm, classification: e.target.value })}
                    className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md"
                  >
                    <option value="internal">Internal</option>
                    <option value="public">Public</option>
                    <option value="confidential">Confidential</option>
                    <option value="restricted">Restricted</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#24332B] mb-1">County Docket</label>
                  <select
                    value={docForm.docket_id}
                    onChange={e => setDocForm({ ...docForm, docket_id: e.target.value })}
                    className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md"
                  >
                    <option value="">Countywide / Executive</option>
                    {dockets.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#24332B] mb-1">Linked Project (Optional)</label>
                  <select
                    value={docForm.related_project_id}
                    onChange={e => setDocForm({ ...docForm, related_project_id: e.target.value })}
                    className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md"
                  >
                    <option value="">None</option>
                    {projects.map(p => <option key={p.id} value={p.id}>{p.project_code}: {p.title}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Executive Summary *</label>
                <textarea
                  required
                  rows={3}
                  value={docForm.summary}
                  onChange={e => setDocForm({ ...docForm, summary: e.target.value })}
                  className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md"
                  placeholder="Key objectives, legal basis, and requested action..."
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-[#24332B]">
                <input
                  type="checkbox"
                  checked={docForm.submit_for_approval}
                  onChange={e => setDocForm({ ...docForm, submit_for_approval: e.target.checked })}
                />
                <span>Immediately route for Chief Officer / CECM approval</span>
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setShowDocModal(false)} className="px-3 py-1.5 text-xs font-semibold text-slate-600">Cancel</button>
              <button type="submit" className="px-4 py-1.5 bg-[#14532D] text-white rounded-md text-xs font-semibold">Register Document</button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Dispatch Correspondence */}
      {showCorrModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleCreateCorr} className="bg-white rounded-xl border border-[#DCE3DE] max-w-lg w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-[#14532D]">Dispatch Digital Correspondence</h3>
              <button type="button" onClick={() => setShowCorrModal(false)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Subject *</label>
                <input
                  required
                  value={corrForm.subject}
                  onChange={e => setCorrForm({ ...corrForm, subject: e.target.value })}
                  className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#24332B] mb-1">Direction</label>
                  <select
                    value={corrForm.direction}
                    onChange={e => setCorrForm({ ...corrForm, direction: e.target.value })}
                    className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md"
                  >
                    <option value="internal_memo">Internal Memo</option>
                    <option value="incoming">Incoming Official Letter</option>
                    <option value="outgoing">Outgoing Directive</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#24332B] mb-1">Priority</label>
                  <select
                    value={corrForm.priority}
                    onChange={e => setCorrForm({ ...corrForm, priority: e.target.value })}
                    className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md"
                  >
                    <option value="routine">Routine</option>
                    <option value="urgent">Urgent</option>
                    <option value="immediate">Immediate</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#24332B] mb-1">Recipient Docket</label>
                  <select
                    value={corrForm.recipient_docket_id}
                    onChange={e => setCorrForm({ ...corrForm, recipient_docket_id: e.target.value })}
                    className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md"
                  >
                    <option value="">All County Offices</option>
                    {dockets.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#24332B] mb-1">Action Due Date</label>
                  <input
                    type="date"
                    value={corrForm.due_date}
                    onChange={e => setCorrForm({ ...corrForm, due_date: e.target.value })}
                    className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Action Summary *</label>
                <textarea
                  required
                  rows={3}
                  value={corrForm.body_summary}
                  onChange={e => setCorrForm({ ...corrForm, body_summary: e.target.value })}
                  className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setShowCorrModal(false)} className="px-3 py-1.5 text-xs font-semibold text-slate-600">Cancel</button>
              <button type="submit" className="px-4 py-1.5 bg-[#14532D] text-white rounded-md text-xs font-semibold">Dispatch Memo</button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Initiate Procurement */}
      {showProcModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleCreateProc} className="bg-white rounded-xl border border-[#DCE3DE] max-w-lg w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-[#14532D]">Initiate Procurement Workflow</h3>
              <button type="button" onClick={() => setShowProcModal(false)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Tender / Requisition Title *</label>
                <input
                  required
                  value={procForm.title}
                  onChange={e => setProcForm({ ...procForm, title: e.target.value })}
                  className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#24332B] mb-1">Docket *</label>
                  <select
                    required
                    value={procForm.docket_id}
                    onChange={e => setProcForm({ ...procForm, docket_id: e.target.value })}
                    className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md"
                  >
                    <option value="">Select Docket</option>
                    {dockets.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#24332B] mb-1">Procurement Method</label>
                  <select
                    value={procForm.procurement_method}
                    onChange={e => setProcForm({ ...procForm, procurement_method: e.target.value })}
                    className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md"
                  >
                    <option value="open_tender">Open Tender</option>
                    <option value="restricted_tender">Restricted Tender</option>
                    <option value="rfq">Request for Quotation (RFQ)</option>
                    <option value="direct_procurement">Direct Procurement</option>
                    <option value="framework">Framework Agreement</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#24332B] mb-1">Estimated Cost (KES) *</label>
                  <input
                    required
                    type="number"
                    min="0"
                    value={procForm.estimated_cost}
                    onChange={e => setProcForm({ ...procForm, estimated_cost: e.target.value })}
                    className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#24332B] mb-1">Closing Date</label>
                  <input
                    type="date"
                    value={procForm.closing_date}
                    onChange={e => setProcForm({ ...procForm, closing_date: e.target.value })}
                    className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md"
                  />
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setShowProcModal(false)} className="px-3 py-1.5 text-xs font-semibold text-slate-600">Cancel</button>
              <button type="submit" className="px-4 py-1.5 bg-[#14532D] text-white rounded-md text-xs font-semibold">Create Tender</button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Advance Procurement Stage */}
      {procStageModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleAdvanceProc} className="bg-white rounded-xl border border-[#DCE3DE] max-w-md w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-[#14532D]">Transition {procStageModal.tender_number}</h3>
              <button type="button" onClick={() => setProcStageModal(null)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Next Stage *</label>
                <select
                  value={procAdvanceForm.stage}
                  onChange={e => setProcAdvanceForm({ ...procAdvanceForm, stage: e.target.value })}
                  className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md"
                >
                  <option value="tender_advertised">Tender Advertised</option>
                  <option value="evaluation">Technical &amp; Financial Evaluation</option>
                  <option value="award_recommendation">Award Recommendation</option>
                  <option value="award_approved">Award Approved (Accounting Officer)</option>
                  <option value="contract_signed">Contract Signed</option>
                  <option value="rejected">Rejected / Terminated</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Recommended / Awarded Vendor</label>
                <input
                  value={procAdvanceForm.vendor_name}
                  onChange={e => setProcAdvanceForm({ ...procAdvanceForm, vendor_name: e.target.value })}
                  className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#24332B] mb-1">Vendor KRA PIN</label>
                  <input
                    value={procAdvanceForm.vendor_pin}
                    onChange={e => setProcAdvanceForm({ ...procAdvanceForm, vendor_pin: e.target.value })}
                    className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#24332B] mb-1">Awarded Amount (KES)</label>
                  <input
                    type="number"
                    value={procAdvanceForm.awarded_amount}
                    onChange={e => setProcAdvanceForm({ ...procAdvanceForm, awarded_amount: e.target.value })}
                    className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Committee Minutes / Remarks</label>
                <textarea
                  rows={2}
                  value={procAdvanceForm.comments}
                  onChange={e => setProcAdvanceForm({ ...procAdvanceForm, comments: e.target.value })}
                  className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setProcStageModal(null)} className="px-3 py-1.5 text-xs font-semibold text-slate-600">Cancel</button>
              <button type="submit" className="px-4 py-1.5 bg-[#14532D] text-white rounded-md text-xs font-semibold">Record Stage</button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: ERMS Retention & Legal Hold */}
      {retentionModalDoc && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleSaveRetention} className="bg-white rounded-xl border border-[#DCE3DE] max-w-md w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-[#14532D]">ERMS Retention &amp; Legal Hold ({retentionModalDoc.doc_number})</h3>
              <button type="button" onClick={() => setRetentionModalDoc(null)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Retention Schedule Category</label>
                <input value={retentionForm.retentionCategory} onChange={e => setRetentionForm({ ...retentionForm, retentionCategory: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#24332B] mb-1">Retention Years</label>
                  <input type="number" min="1" max="100" value={retentionForm.retentionYears} onChange={e => setRetentionForm({ ...retentionForm, retentionYears: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md font-mono" />
                </div>
                <div>
                  <label className="block font-semibold text-[#24332B] mb-1">Physical Archive Box Ref</label>
                  <input value={retentionForm.archiveBoxRef} onChange={e => setRetentionForm({ ...retentionForm, archiveBoxRef: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md font-mono" placeholder="e.g. BOX-EMC-2026-04" />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Disposition Status</label>
                <select value={retentionForm.dispositionStatus} onChange={e => setRetentionForm({ ...retentionForm, dispositionStatus: e.target.value as any })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md">
                  <option value="active">Active Operational Record</option>
                  <option value="pending_disposal">Pending Disposal Review</option>
                  <option value="archived">Archived to County Vault</option>
                  <option value="disposed">Disposed / Destroyed per Policy</option>
                </select>
              </div>
              <label className="flex items-center gap-2 p-2.5 bg-rose-50 border border-rose-200 rounded-md cursor-pointer">
                <input type="checkbox" checked={retentionForm.legalHold} onChange={e => setRetentionForm({ ...retentionForm, legalHold: e.target.checked })} />
                <span className="font-semibold text-rose-900">Enforce Legal / Audit Hold (blocks archival &amp; disposal)</span>
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setRetentionModalDoc(null)} className="px-3 py-1.5 text-xs font-semibold text-slate-600">Cancel</button>
              <button type="submit" className="px-4 py-1.5 bg-[#14532D] text-white rounded-md text-xs font-semibold">Apply Schedule</button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Record Audit Trail */}
      {auditTrailModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-[#DCE3DE] max-w-2xl w-full p-5 space-y-4 shadow-xl max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-[#14532D]">Audit Trail: {auditTrailModal.title}</h3>
              <button type="button" onClick={() => setAuditTrailModal(null)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <div className="space-y-4 text-xs">
              <div>
                <h4 className="font-bold text-[#24332B] uppercase text-[11px] mb-2">Workflow Approval Steps ({auditTrailModal.data.workflowSteps.length})</h4>
                {auditTrailModal.data.workflowSteps.length === 0 ? (
                  <p className="text-[#52665A]">No workflow steps logged.</p>
                ) : (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                    {auditTrailModal.data.workflowSteps.map(s => (
                      <div key={s.id} className="p-2.5 flex justify-between gap-2">
                        <div>
                          <div className="font-semibold text-[#14532D] uppercase font-mono text-[11px]">{s.stage_name} · {s.decision}</div>
                          <div className="text-[#52665A]">{s.actor_name} ({s.actor_role}) {s.comments ? `— ${s.comments}` : ''}</div>
                        </div>
                        <span className="font-mono text-[10px] text-slate-400 shrink-0">{new Date(s.created_at).toLocaleString()}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div>
                <h4 className="font-bold text-[#24332B] uppercase text-[11px] mb-2">Immutable Security Audit Logs ({auditTrailModal.data.auditLogs.length})</h4>
                {auditTrailModal.data.auditLogs.length === 0 ? (
                  <p className="text-[#52665A]">No security audit events recorded for this record.</p>
                ) : (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                    {auditTrailModal.data.auditLogs.map(l => (
                      <div key={l.id} className="p-2.5 flex justify-between gap-2">
                        <div>
                          <div className="font-mono font-bold text-[#24332B] text-[11px]">{l.stage_name}</div>
                          <div className="text-[#52665A]">{l.actor_name || 'System'} · {typeof l.comments === 'string' ? l.comments : JSON.stringify(l.comments || '')}</div>
                        </div>
                        <span className="font-mono text-[10px] text-slate-400 shrink-0">{new Date(l.created_at).toLocaleString()}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
