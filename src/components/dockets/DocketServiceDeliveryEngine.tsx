import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../lib/api';
import type { ServiceDeliveryRecord, ServiceDeliveryMetrics } from '../../types';
import {
  Activity,
  PlusCircle,
  Search,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  ShieldCheck,
  Clock,
  ArrowUpRight,
  RotateCcw,
  X,
} from 'lucide-react';

interface DocketServiceDeliveryEngineProps {
  docketId: string;
  docketName: string;
  isSuspended?: boolean;
}

const SUBCOUNTIES = ['Keiyo North', 'Keiyo South', 'Marakwet East', 'Marakwet West'];
const STATUS_OPTIONS = [
  'registered',
  'assigned',
  'under_assessment',
  'approved',
  'in_progress',
  'verification',
  'resolved',
  'closed',
  'escalated',
  'reopened',
  'rejected',
  'cancelled',
];

const NEXT_STEPS: Record<string, Array<{ toStatus: string; label: string; style: string }>> = {
  registered: [
    { toStatus: 'under_assessment', label: 'Start Assessment', style: 'border-slate-300 text-slate-700 hover:bg-slate-100' },
    { toStatus: 'in_progress', label: 'Execute Work', style: 'bg-[#0F2444] text-white hover:bg-[#183B70]' },
  ],
  assigned: [
    { toStatus: 'under_assessment', label: 'Assess Case', style: 'border-slate-300 text-slate-700 hover:bg-slate-100' },
    { toStatus: 'in_progress', label: 'Start Work', style: 'bg-[#0F2444] text-white hover:bg-[#183B70]' },
  ],
  under_assessment: [
    { toStatus: 'approved', label: 'Approve Action', style: 'border-emerald-300 text-emerald-800 hover:bg-emerald-50' },
    { toStatus: 'in_progress', label: 'Start Work', style: 'bg-[#0F2444] text-white hover:bg-[#183B70]' },
  ],
  approved: [
    { toStatus: 'in_progress', label: 'Start Execution', style: 'bg-[#0F2444] text-white hover:bg-[#183B70]' },
  ],
  in_progress: [
    { toStatus: 'verification', label: 'Submit for Independent Verification', style: 'bg-[#14532D] text-white hover:bg-emerald-900' },
  ],
  verification: [
    { toStatus: 'resolved', label: 'Independently Verify & Resolve', style: 'bg-[#14532D] text-white hover:bg-emerald-900' },
    { toStatus: 'in_progress', label: 'Return for Rework', style: 'border-amber-300 text-amber-800 hover:bg-amber-50' },
  ],
  resolved: [
    { toStatus: 'closed', label: 'Confirm & Close', style: 'bg-slate-900 text-white hover:bg-slate-800' },
  ],
  escalated: [
    { toStatus: 'in_progress', label: 'Resume Execution', style: 'bg-[#0F2444] text-white hover:bg-[#183B70]' },
    { toStatus: 'verification', label: 'Submit Verification', style: 'bg-[#14532D] text-white hover:bg-emerald-900' },
  ],
  reopened: [
    { toStatus: 'in_progress', label: 'Start Rework', style: 'bg-[#0F2444] text-white hover:bg-[#183B70]' },
    { toStatus: 'verification', label: 'Submit Verification', style: 'bg-[#14532D] text-white hover:bg-emerald-900' },
  ],
};

export const DocketServiceDeliveryEngine: React.FC<DocketServiceDeliveryEngineProps> = ({
  docketId,
  docketName,
  isSuspended = false,
}) => {
  const { user } = useAuth();
  const [records, setRecords] = useState<ServiceDeliveryRecord[]>([]);
  const [metrics, setMetrics] = useState<ServiceDeliveryMetrics | null>(null);
  const [selectedRecord, setSelectedRecord] = useState<ServiceDeliveryRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Filters
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [subCountyFilter, setSubCountyFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Create Case Modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newCase, setNewCase] = useState({
    serviceCategory: 'Infrastructure & Service Maintenance',
    title: '',
    description: '',
    subCounty: 'Keiyo North',
    ward: 'Tambach',
    facilityName: '',
    priority: 'normal' as 'low' | 'normal' | 'high' | 'critical',
    slaHours: '48',
    latitude: '',
    longitude: '',
  });

  // Transition / Escalate / Reopen notes
  const [actionNotes, setActionNotes] = useState('');
  const [escalateReason, setEscalateReason] = useState('');
  const [reopenReason, setReopenReason] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [recs, met] = await Promise.all([
        api.getServiceDeliveryRecords({
          docketId,
          status: statusFilter,
          priority: priorityFilter,
          subCounty: subCountyFilter,
          search: searchQuery || undefined,
        }),
        api.getServiceDeliveryMetrics(docketId),
      ]);
      setRecords(recs);
      setMetrics(met);
    } catch (err: any) {
      setError(err.message || 'Failed to load service delivery records.');
    } finally {
      setLoading(false);
    }
  }, [docketId, statusFilter, priorityFilter, subCountyFilter, searchQuery]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openDetail = async (id: string) => {
    setError(null);
    try {
      const full = await api.getServiceDeliveryRecord(id);
      setSelectedRecord(full);
      setActionNotes('');
      setEscalateReason('');
      setReopenReason('');
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleCreateCase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSuspended) return;
    setIsSubmitting(true);
    setError(null);
    try {
      await api.createServiceDeliveryRecord({
        docketId,
        ...newCase,
        slaHours: Number(newCase.slaHours) || 48,
        latitude: newCase.latitude ? Number(newCase.latitude) : undefined,
        longitude: newCase.longitude ? Number(newCase.longitude) : undefined,
      });
      setSuccess(`Service delivery case '${newCase.title}' registered under ${docketName}.`);
      setShowCreateModal(false);
      setNewCase(prev => ({ ...prev, title: '', description: '', facilityName: '', latitude: '', longitude: '' }));
      await loadData();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleTransition = async (toStatus: string) => {
    if (!selectedRecord || isSuspended) return;
    setIsSubmitting(true);
    setError(null);
    try {
      const updated = await api.transitionServiceDeliveryRecord(selectedRecord.id, {
        toStatus,
        notes: actionNotes.trim() || undefined,
        outcomeNotes: toStatus === 'resolved' || toStatus === 'closed' ? actionNotes.trim() || undefined : undefined,
      });
      setSelectedRecord(updated);
      setActionNotes('');
      setSuccess(`Case ${updated.case_code} transitioned to '${toStatus.replace(/_/g, ' ')}'.`);
      await loadData();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEscalate = async () => {
    if (!selectedRecord || !escalateReason.trim() || isSuspended) return;
    setIsSubmitting(true);
    setError(null);
    try {
      const updated = await api.escalateServiceDeliveryRecord(selectedRecord.id, escalateReason.trim());
      setSelectedRecord(updated);
      setEscalateReason('');
      setSuccess(`Case ${updated.case_code} escalated to level ${updated.escalation_level}.`);
      await loadData();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReopen = async () => {
    if (!selectedRecord || !reopenReason.trim() || isSuspended) return;
    setIsSubmitting(true);
    setError(null);
    try {
      const updated = await api.reopenServiceDeliveryRecord(selectedRecord.id, reopenReason.trim());
      setSelectedRecord(updated);
      setReopenReason('');
      setSuccess(`Case ${updated.case_code} reopened for fresh corrective intervention.`);
      await loadData();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const isCurrentUserBlockedBySeparationOfDuties = (rec: ServiceDeliveryRecord, targetStatus: string) => {
    if (!['resolved', 'closed'].includes(targetStatus) || !user) return false;
    return rec.performed_by_id === user.id || rec.responsible_officer_id === user.id;
  };

  return (
    <div className="space-y-5">
      {error && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-md text-rose-800 text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
          <button type="button" onClick={() => setError(null)} className="text-rose-500 hover:text-rose-800"><X className="w-4 h-4" /></button>
        </div>
      )}

      {success && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-md text-emerald-900 text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" />
            <span>{success}</span>
          </div>
          <button type="button" onClick={() => setSuccess(null)} className="text-emerald-600 hover:text-emerald-900"><X className="w-4 h-4" /></button>
        </div>
      )}

      {/* Service Delivery Metrics Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 tabular-nums">
        <div className="bg-white border border-slate-200 rounded-lg p-3.5">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Total Cases</span>
          <p className="text-xl font-bold text-[#0F2444] mt-1">{metrics?.total ?? 0}</p>
          <p className="text-[11px] text-slate-500 mt-1">{metrics?.active ?? 0} active</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-3.5">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Pending Verification</span>
          <p className="text-xl font-bold text-amber-700 mt-1">{metrics?.pendingVerification ?? 0}</p>
          <p className="text-[11px] text-slate-500 mt-1">Awaiting independent check</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-3.5">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">SLA Compliance</span>
          <p className="text-xl font-bold text-[#14532D] mt-1">{metrics?.slaCompliancePct ?? 100}%</p>
          <p className="text-[11px] text-slate-500 mt-1">{metrics?.slaBreached ?? 0} SLA breached</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-3.5">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Avg Resolution</span>
          <p className="text-xl font-bold text-slate-900 mt-1">{metrics?.avgResolutionHours ?? 0}h</p>
          <p className="text-[11px] text-slate-500 mt-1">Resp: {metrics?.avgResponseHours ?? 0}h avg</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-3.5">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Resolved &amp; Closed</span>
          <p className="text-xl font-bold text-emerald-700 mt-1">{metrics?.resolved ?? 0}</p>
          <p className="text-[11px] text-slate-500 mt-1">{metrics?.escalated ?? 0} escalated</p>
        </div>
      </div>

      {/* Filter & Actions Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search case code, title, facility..."
              className="pl-8 pr-3 py-1.5 border border-slate-300 rounded-md text-xs w-48"
            />
          </div>
          <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className="border border-slate-300 rounded-md px-2.5 py-1.5 text-xs bg-white capitalize">
            <option value="all">All Statuses</option>
            {STATUS_OPTIONS.map(s => <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>)}
          </select>
          <select value={priorityFilter} onChange={e => setPriorityFilter(e.target.value)} className="border border-slate-300 rounded-md px-2.5 py-1.5 text-xs bg-white">
            <option value="all">All Priorities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="normal">Normal</option>
            <option value="low">Low</option>
          </select>
          <select value={subCountyFilter} onChange={e => setSubCountyFilter(e.target.value)} className="border border-slate-300 rounded-md px-2.5 py-1.5 text-xs bg-white">
            <option value="all">All Sub-Counties</option>
            {SUBCOUNTIES.map(sc => <option key={sc} value={sc}>{sc}</option>)}
          </select>
          <button
            type="button"
            onClick={loadData}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-slate-300 rounded-md text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        <button
          type="button"
          disabled={isSuspended}
          onClick={() => setShowCreateModal(true)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#14532D] hover:bg-emerald-900 text-white rounded-md text-xs font-semibold whitespace-nowrap shrink-0 disabled:opacity-50"
        >
          <PlusCircle className="w-3.5 h-3.5" />
          <span>Register Service Delivery Case</span>
        </button>
      </div>

      {/* Cases Queue Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase">
              <tr>
                <th className="py-2.5 px-3">Case Code</th>
                <th className="py-2.5 px-3">Service Case &amp; Category</th>
                <th className="py-2.5 px-3">Sub-County &amp; Facility</th>
                <th className="py-2.5 px-3">Priority &amp; SLA</th>
                <th className="py-2.5 px-3">Assigned / Performer</th>
                <th className="py-2.5 px-3">Stage</th>
                <th className="py-2.5 px-3 text-right">Workflow</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {records.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">No service delivery records found for the active filters.</td>
                </tr>
              ) : (
                records.map(r => (
                  <tr key={r.id} onClick={() => openDetail(r.id)} className="hover:bg-slate-50/80 cursor-pointer">
                    <td className="py-2.5 px-3 font-mono font-bold text-[#0F2444]">{r.case_code}</td>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-slate-900">{r.title}</div>
                      <div className="text-[11px] text-slate-500">{r.service_category}</div>
                    </td>
                    <td className="py-2.5 px-3 text-slate-600">
                      <div>{r.sub_county}{r.ward ? ` · ${r.ward}` : ''}</div>
                      {r.facility_name && <div className="text-[11px] text-slate-500">{r.facility_name}</div>}
                    </td>
                    <td className="py-2.5 px-3">
                      <span className={`font-semibold uppercase text-[11px] ${r.priority === 'critical' ? 'text-rose-700' : r.priority === 'high' ? 'text-amber-700' : 'text-slate-700'}`}>
                        {r.priority}
                      </span>
                      <div className={`text-[11px] font-mono ${r.is_sla_breached ? 'text-rose-700 font-bold' : 'text-slate-500'}`}>
                        {r.is_sla_breached ? 'SLA Breached' : `${r.sla_hours}h SLA`}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-slate-700">{r.performed_by_name || r.responsible_officer_name || 'Unassigned'}</td>
                    <td className="py-2.5 px-3 capitalize font-semibold text-slate-800">{r.status.replace(/_/g, ' ')}</td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={e => {
                          e.stopPropagation();
                          openDetail(r.id);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-300 rounded text-[11px] font-semibold text-[#14532D] hover:bg-emerald-50 whitespace-nowrap shrink-0"
                      >
                        <span>Manage</span>
                        <ArrowUpRight className="w-3 h-3" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* CASE DETAIL & WORKFLOW DRAWER */}
      {selectedRecord && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/50">
          <div className="w-full max-w-xl bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col overflow-hidden">
            <div className="bg-[#071E10] text-white px-5 py-4 flex items-center justify-between">
              <div className="min-w-0">
                <div className="text-[11px] font-mono text-[#D4A72C] font-bold">
                  {selectedRecord.case_code} · {selectedRecord.service_category}
                </div>
                <h3 className="text-sm font-bold truncate mt-0.5">{selectedRecord.title}</h3>
              </div>
              <button type="button" onClick={() => setSelectedRecord(null)} className="p-1.5 rounded hover:bg-white/10 text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 tabular-nums">
                <div className="p-2.5 border border-slate-200 rounded bg-slate-50">
                  <span className="text-[10px] text-slate-500 uppercase font-semibold">Current Stage</span>
                  <p className="font-bold text-[#14532D] capitalize mt-0.5">{selectedRecord.status.replace(/_/g, ' ')}</p>
                </div>
                <div className="p-2.5 border border-slate-200 rounded bg-slate-50">
                  <span className="text-[10px] text-slate-500 uppercase font-semibold">Priority</span>
                  <p className="font-bold uppercase text-slate-800 mt-0.5">{selectedRecord.priority}</p>
                </div>
                <div className="p-2.5 border border-slate-200 rounded bg-slate-50">
                  <span className="text-[10px] text-slate-500 uppercase font-semibold">SLA Target</span>
                  <p className={`font-bold font-mono mt-0.5 ${selectedRecord.is_sla_breached ? 'text-rose-700' : 'text-slate-900'}`}>
                    {selectedRecord.sla_hours}h {selectedRecord.is_sla_breached ? '(Breached)' : ''}
                  </p>
                </div>
                <div className="p-2.5 border border-slate-200 rounded bg-slate-50">
                  <span className="text-[10px] text-slate-500 uppercase font-semibold">Reopened</span>
                  <p className="font-bold font-mono text-slate-900 mt-0.5">{selectedRecord.reopened_count}x</p>
                </div>
              </div>

              <div className="space-y-1">
                <h4 className="font-bold text-slate-900 uppercase text-[11px] tracking-wider">Operational Description</h4>
                <p className="text-slate-700 leading-relaxed">{selectedRecord.description}</p>
                <p className="text-[11px] text-slate-500 pt-1">
                  Location: {selectedRecord.sub_county}{selectedRecord.ward ? ` · ${selectedRecord.ward}` : ''}
                  {selectedRecord.facility_name ? ` · ${selectedRecord.facility_name}` : ''}
                  {selectedRecord.latitude && selectedRecord.longitude ? ` (${selectedRecord.latitude.toFixed(4)}, ${selectedRecord.longitude.toFixed(4)})` : ''}
                </p>
              </div>

              {/* Accountability Matrix */}
              <div className="p-3 border border-slate-200 rounded-md bg-slate-50/60 grid grid-cols-2 gap-2.5 text-[11px]">
                <div>
                  <span className="text-slate-500">Registered By:</span>
                  <p className="font-semibold text-slate-900">{selectedRecord.created_by_name}</p>
                </div>
                <div>
                  <span className="text-slate-500">Assigned / Performed By:</span>
                  <p className="font-semibold text-slate-900">{selectedRecord.performed_by_name || selectedRecord.responsible_officer_name || 'Pending Assignment'}</p>
                </div>
                <div>
                  <span className="text-slate-500">Approved By:</span>
                  <p className="font-semibold text-slate-900">{selectedRecord.approved_by_name || '—'}</p>
                </div>
                <div>
                  <span className="text-slate-500">Independent Verifier:</span>
                  <p className="font-semibold text-[#14532D]">{selectedRecord.verified_by_name || 'Awaiting Independent Verification'}</p>
                </div>
              </div>

              {/* Workflow Actions */}
              {!isSuspended && (
                <div className="p-4 border border-slate-200 rounded-lg space-y-3">
                  <div className="flex items-center gap-2 font-bold text-slate-900">
                    <ShieldCheck className="w-4 h-4 text-[#14532D]" />
                    <span>Workflow Transition &amp; Independent Verification</span>
                  </div>

                  <textarea
                    rows={2}
                    value={actionNotes}
                    onChange={e => setActionNotes(e.target.value)}
                    placeholder="Enter verification findings, technical notes, or outcome remarks..."
                    className="w-full border border-slate-300 rounded p-2 text-xs"
                  />

                  <div className="flex flex-wrap gap-2">
                    {(NEXT_STEPS[selectedRecord.status] || []).map(step => {
                      const sodBlocked = isCurrentUserBlockedBySeparationOfDuties(selectedRecord, step.toStatus);
                      return (
                        <button
                          key={step.toStatus}
                          type="button"
                          disabled={isSubmitting || sodBlocked}
                          onClick={() => handleTransition(step.toStatus)}
                          title={sodBlocked ? 'Separation of Duties: Officer who performed/was assigned this work cannot verify or resolve it.' : undefined}
                          className={`px-3 py-1.5 rounded-md border font-semibold text-xs whitespace-nowrap shrink-0 transition-colors disabled:opacity-50 ${step.style}`}
                        >
                          {step.label}
                        </button>
                      );
                    })}
                  </div>

                  {selectedRecord.status === 'verification' && isCurrentUserBlockedBySeparationOfDuties(selectedRecord, 'resolved') && (
                    <div className="p-2.5 bg-amber-50 border border-amber-200 rounded text-[11px] text-amber-900">
                      <strong>Separation of Duties Enforced:</strong> Because you are recorded as the performing or assigned officer for this case, an independent supervisor or inspector must verify and resolve it.
                    </div>
                  )}

                  {/* Escalate / Reopen */}
                  {!['resolved', 'closed', 'rejected', 'cancelled'].includes(selectedRecord.status) && (
                    <div className="pt-3 border-t border-slate-100 flex gap-2">
                      <input
                        type="text"
                        value={escalateReason}
                        onChange={e => setEscalateReason(e.target.value)}
                        placeholder="Escalation reason (if stalled or SLA at risk)..."
                        className="flex-1 border border-slate-300 rounded px-2.5 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        disabled={isSubmitting || escalateReason.trim().length < 5}
                        onClick={handleEscalate}
                        className="px-3 py-1.5 bg-rose-700 hover:bg-rose-800 text-white rounded text-xs font-semibold whitespace-nowrap shrink-0 disabled:opacity-50"
                      >
                        Escalate
                      </button>
                    </div>
                  )}

                  {['resolved', 'closed', 'rejected', 'cancelled'].includes(selectedRecord.status) && (
                    <div className="pt-3 border-t border-slate-100 flex gap-2">
                      <input
                        type="text"
                        value={reopenReason}
                        onChange={e => setReopenReason(e.target.value)}
                        placeholder="Justification to reopen case for corrective rework..."
                        className="flex-1 border border-slate-300 rounded px-2.5 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        disabled={isSubmitting || reopenReason.trim().length < 5}
                        onClick={handleReopen}
                        className="inline-flex items-center gap-1 px-3 py-1.5 border border-amber-400 text-amber-900 hover:bg-amber-50 rounded text-xs font-semibold whitespace-nowrap shrink-0 disabled:opacity-50"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Reopen Case</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Chronological Audit Trail */}
              <div className="space-y-2.5">
                <h4 className="font-bold text-slate-900 uppercase text-[11px] tracking-wider flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[#14532D]" />
                  <span>Chronological Case Audit History ({selectedRecord.history?.length ?? 0})</span>
                </h4>
                <div className="space-y-2">
                  {(selectedRecord.history || []).map(h => (
                    <div key={h.id} className="p-3 border border-slate-200 rounded bg-slate-50/70">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-bold text-[#0F2444] capitalize">{h.to_status.replace(/_/g, ' ')}</span>
                        <span className="font-mono text-slate-500">{h.created_at}</span>
                      </div>
                      <p className="text-slate-700 mt-1">{h.notes}</p>
                      <p className="text-[10px] text-slate-500 mt-1">Actor: {h.actor_name} ({h.actor_role})</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* REGISTER CASE MODAL */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleCreateCase} className="bg-white rounded-lg border border-slate-200 shadow-xl w-full max-w-lg p-5 text-xs space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="text-sm font-bold text-slate-900">Register Service Delivery Case in {docketName}</h3>
              <button type="button" onClick={() => setShowCreateModal(false)} className="text-slate-400 hover:text-slate-700"><X className="w-4 h-4" /></button>
            </div>
            <div>
              <label className="block font-semibold text-slate-800 mb-1">Service Category *</label>
              <input type="text" required value={newCase.serviceCategory} onChange={e => setNewCase({ ...newCase, serviceCategory: e.target.value })} className="w-full border border-slate-300 rounded px-2.5 py-1.5" />
            </div>
            <div>
              <label className="block font-semibold text-slate-800 mb-1">Case Title *</label>
              <input type="text" required value={newCase.title} onChange={e => setNewCase({ ...newCase, title: e.target.value })} placeholder="e.g. Kapcherop Health Centre Solar Inverter Restoration" className="w-full border border-slate-300 rounded px-2.5 py-1.5" />
            </div>
            <div>
              <label className="block font-semibold text-slate-800 mb-1">Operational Description *</label>
              <textarea rows={2} required value={newCase.description} onChange={e => setNewCase({ ...newCase, description: e.target.value })} className="w-full border border-slate-300 rounded p-2" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Sub-County *</label>
                <select value={newCase.subCounty} onChange={e => setNewCase({ ...newCase, subCounty: e.target.value })} className="w-full border border-slate-300 rounded px-2 py-1.5 bg-white">
                  {SUBCOUNTIES.map(sc => <option key={sc} value={sc}>{sc}</option>)}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Ward</label>
                <input type="text" value={newCase.ward} onChange={e => setNewCase({ ...newCase, ward: e.target.value })} className="w-full border border-slate-300 rounded px-2.5 py-1.5" />
              </div>
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Priority</label>
                <select value={newCase.priority} onChange={e => setNewCase({ ...newCase, priority: e.target.value as any })} className="w-full border border-slate-300 rounded px-2 py-1.5 bg-white">
                  <option value="low">Low (96h SLA)</option>
                  <option value="normal">Normal (48h SLA)</option>
                  <option value="high">High (24h SLA)</option>
                  <option value="critical">Critical (12h SLA)</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Facility / Site Name</label>
                <input type="text" value={newCase.facilityName} onChange={e => setNewCase({ ...newCase, facilityName: e.target.value })} className="w-full border border-slate-300 rounded px-2.5 py-1.5" />
              </div>
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Latitude (for GIS Map)</label>
                <input type="number" step="0.0001" placeholder="0.6720" value={newCase.latitude} onChange={e => setNewCase({ ...newCase, latitude: e.target.value })} className="w-full border border-slate-300 rounded px-2.5 py-1.5 font-mono" />
              </div>
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Longitude (for GIS Map)</label>
                <input type="number" step="0.0001" placeholder="35.5080" value={newCase.longitude} onChange={e => setNewCase({ ...newCase, longitude: e.target.value })} className="w-full border border-slate-300 rounded px-2.5 py-1.5 font-mono" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setShowCreateModal(false)} className="px-3 py-1.5 text-slate-600 font-semibold">Cancel</button>
              <button type="submit" disabled={isSubmitting} className="px-4 py-1.5 bg-[#14532D] text-white font-semibold rounded">{isSubmitting ? 'Registering...' : 'Register Case'}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
