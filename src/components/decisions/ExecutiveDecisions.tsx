import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../lib/api';
import type { ExecutiveDecision, Docket, User } from '../../types';
import { StatusBadge } from '../common/StatusBadge';
import { EmptyState } from '../common/EmptyState';
import {
  FileCheck2,
  PlusCircle,
  Check,
  X,
  ShieldAlert,
  AlertCircle,
  MessageSquare,
  Gavel,
  Clock,
  CheckCircle2,
  TrendingUp,
  UserCheck,
  AlertTriangle,
  ArrowRight,
  Filter,
} from 'lucide-react';

export const ExecutiveDecisions: React.FC = () => {
  const { user, isGovernor, isDeputyGovernor, hasRole } = useAuth();
  const [activeTab, setActiveTab] = useState<'memos' | 'directives'>('memos');

  // Memos Data
  const [decisions, setDecisions] = useState<ExecutiveDecision[]>([]);
  const [dockets, setDockets] = useState<Docket[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);

  // Memos Modals
  const [showMemoModal, setShowMemoModal] = useState(false);
  const [activeDecision, setActiveDecision] = useState<ExecutiveDecision | null>(null);
  const [actionComment, setActionComment] = useState('');

  // Memo Form fields
  const [title, setTitle] = useState('');
  const [docketId, setDocketId] = useState('');
  const [category, setCategory] = useState<any>('policy_directive');
  const [priority, setPriority] = useState<any>('medium');
  const [summary, setSummary] = useState('');
  const [financialImplication, setFinancialImplication] = useState('');

  // Directives Data
  const [actions, setActions] = useState<any[]>([]);
  const [actionsFilterStatus, setActionsFilterStatus] = useState<string>('all');
  const [showDirectiveModal, setShowDirectiveModal] = useState(false);

  // Directive Form fields
  const [directiveTitle, setDirectiveTitle] = useState('');
  const [directiveDesc, setDirectiveDesc] = useState('');
  const [directiveOffice, setDirectiveOffice] = useState('');
  const [directiveOfficerId, setDirectiveOfficerId] = useState('');
  const [directiveDocketId, setDirectiveDocketId] = useState('');
  const [directiveDueDate, setDirectiveDueDate] = useState('');
  const [directivePriority, setDirectivePriority] = useState<'routine' | 'urgent' | 'critical'>('urgent');

  // Directive Progress Update Modal
  const [selectedActionForProgress, setSelectedActionForProgress] = useState<any | null>(null);
  const [progressPercentage, setProgressPercentage] = useState(50);
  const [progressNotes, setProgressNotes] = useState('');
  const [evidenceNotes, setEvidenceNotes] = useState('');

  // Governor Verification Modal
  const [selectedActionForVerify, setSelectedActionForVerify] = useState<any | null>(null);
  const [verifyComments, setVerifyComments] = useState('');

  const fetchAllData = async () => {
    try {
      const [decData, dockData, actData, usrData] = await Promise.all([
        api.getDecisions({}).catch(() => []),
        api.getDockets().catch(() => []),
        api.getExecutiveActions({ status: actionsFilterStatus !== 'all' ? actionsFilterStatus : undefined }).catch(() => []),
        api.getUsers().catch(() => []),
      ]);
      setDecisions(decData || []);
      setDockets(dockData || []);
      setActions(actData || []);
      setUsers(usrData || []);

      if (dockData.length > 0 && !docketId) setDocketId(dockData[0].id);
      if (dockData.length > 0 && !directiveDocketId) setDirectiveDocketId(dockData[0].id);
      if (usrData.length > 0 && !directiveOfficerId) setDirectiveOfficerId(usrData[0].id);
    } catch (err) {
      console.error('Error fetching decisions and directives:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAllData();
  }, [actionsFilterStatus]);

  const handleCreateMemo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title || !docketId || !summary) return;

    try {
      await api.createDecision({
        title,
        docketId,
        category,
        priority,
        summary,
        financialImplication: Number(financialImplication) || 0,
      });
      setShowMemoModal(false);
      setTitle('');
      setSummary('');
      setFinancialImplication('');
      await fetchAllData();
    } catch (err: any) {
      alert(err.message || 'Error submitting memo');
    }
  };

  const handleExecutiveAction = async (action: 'approved_by_governor' | 'declined') => {
    if (!activeDecision) return;
    try {
      await api.actionDecision(activeDecision.id, action, actionComment);
      setActiveDecision(null);
      setActionComment('');
      await fetchAllData();
    } catch (err: any) {
      alert(err.message || 'Error recording assent');
    }
  };

  const handleCreateDirective = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!directiveTitle || !directiveDocketId || !directiveOfficerId || !directiveDueDate) return;

    try {
      await api.createExecutiveAction({
        title: directiveTitle,
        description: directiveDesc,
        responsibleOffice: directiveOffice || 'County Executive Directorate',
        assignedOfficerId: directiveOfficerId,
        docketId: directiveDocketId,
        dueDate: directiveDueDate,
        priority: directivePriority,
      });
      setShowDirectiveModal(false);
      setDirectiveTitle('');
      setDirectiveDesc('');
      setDirectiveOffice('');
      setDirectiveDueDate('');
      await fetchAllData();
    } catch (err: any) {
      alert(err.message || 'Error assigning directive');
    }
  };

  const handleUpdateProgress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedActionForProgress) return;

    try {
      await api.updateExecutiveActionProgress(selectedActionForProgress.id, {
        progressPercentage: Number(progressPercentage),
        progressNotes,
        evidenceNotes,
        status: progressPercentage >= 100 ? 'awaiting_verification' : 'in_progress',
      });
      setSelectedActionForProgress(null);
      setProgressNotes('');
      setEvidenceNotes('');
      await fetchAllData();
    } catch (err: any) {
      alert(err.message || 'Error committing progress');
    }
  };

  const handleVerifyDirective = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedActionForVerify) return;

    try {
      await api.verifyExecutiveAction(selectedActionForVerify.id, verifyComments);
      setSelectedActionForVerify(null);
      setVerifyComments('');
      await fetchAllData();
    } catch (err: any) {
      alert(err.message || 'Error verifying completion');
    }
  };

  const canAssent = isGovernor || isDeputyGovernor;
  const canSubmit = hasRole('cecm', 'chief_officer', 'governor', 'deputy_governor', 'sys_admin');
  const canIssueDirectives = hasRole('governor', 'deputy_governor', 'cecm', 'sys_admin');

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white rounded-lg border border-slate-200 p-5 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold text-[#C5A059] uppercase tracking-wider">
                Governor's Decision Desk
              </span>
              <span className="text-slate-300">·</span>
              <span className="text-xs text-slate-500 font-mono">Executive Directives & Cabinet Assent</span>
            </div>
            <h1 className="text-xl font-bold text-[#0F2444] tracking-tight mt-0.5">
              Executive Decisions & Directives
            </h1>
            <p className="text-xs text-slate-500 mt-1 max-w-2xl leading-relaxed">
              Cabinet policy memos, statutory approvals, and binding gubernatorial directives tracked through full delivery lifecycle across all county dockets.
            </p>
          </div>

          <div className="flex items-center gap-2 self-start md:self-auto shrink-0">
            {activeTab === 'memos' && canSubmit && (
              <button
                onClick={() => setShowMemoModal(true)}
                className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F2444] hover:bg-[#183B70] rounded-md transition-colors shadow-xs"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>Submit Cabinet Memo</span>
              </button>
            )}

            {activeTab === 'directives' && canIssueDirectives && (
              <button
                onClick={() => setShowDirectiveModal(true)}
                className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F2444] hover:bg-[#183B70] rounded-md transition-colors shadow-xs"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>Issue Executive Directive</span>
              </button>
            )}
          </div>
        </div>

        {/* Tab Toggle Navigation */}
        <div className="flex items-center gap-2 border-b border-slate-200 mt-5 pt-1">
          <button
            onClick={() => setActiveTab('memos')}
            className={`flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium border-b-2 transition-all cursor-pointer ${
              activeTab === 'memos'
                ? 'border-[#0F2444] text-[#0F2444] font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <FileCheck2 className="w-3.5 h-3.5" />
            <span>Cabinet Memos & Assent ({decisions.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('directives')}
            className={`flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium border-b-2 transition-all cursor-pointer ${
              activeTab === 'directives'
                ? 'border-[#0F2444] text-[#0F2444] font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Gavel className="w-3.5 h-3.5" />
            <span>Directives & Action Tracker ({actions.length})</span>
          </button>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* TAB 1: CABINET MEMOS */}
      {/* ===================================================================== */}
      {activeTab === 'memos' && (
        <>
          {loading ? (
            <div className="p-8 text-center text-xs text-slate-500 animate-pulse">
              Loading Executive Memos...
            </div>
          ) : decisions.length === 0 ? (
            <EmptyState
              title="No Executive Memos Pending"
              description="There are currently zero pending executive decision memos in the Governor's tray. CECMs and Chief Officers can submit policy memoranda for gubernatorial review."
              icon={FileCheck2}
              actionLabel={canSubmit ? 'Draft Executive Memo' : undefined}
              onAction={canSubmit ? () => setShowMemoModal(true) : undefined}
            />
          ) : (
            <div className="space-y-4">
              {decisions.map(d => (
                <div
                  key={d.id}
                  className="bg-white rounded-lg border border-slate-200 p-5 shadow-xs space-y-3"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[#0F2444]">{d.decision_number}</span>
                        <span className="px-1.5 py-0.5 bg-slate-100 rounded text-[10px] font-semibold text-slate-700 uppercase">
                          {d.priority} Priority
                        </span>
                        <span className="px-1.5 py-0.5 bg-slate-100 rounded text-[10px] font-semibold text-[#0F2444]">
                          {d.docket_abbreviation || d.docket_name}
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-slate-900 mt-1">{d.title}</h3>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Requested by: <strong className="text-slate-800">{d.requested_by_name}</strong> ({d.requested_by_role})
                      </p>
                    </div>
                    <StatusBadge status={d.status} />
                  </div>

                  <p className="text-xs text-slate-700 bg-slate-50 p-3 rounded border border-slate-100 leading-relaxed">
                    {d.summary}
                  </p>

                  {d.governor_comment && (
                    <div className="p-3 bg-amber-50/70 border border-amber-200 rounded text-xs text-amber-900">
                      <span className="font-bold block text-[10px] uppercase text-amber-800 flex items-center gap-1">
                        <MessageSquare className="w-3 h-3" />
                        Governor's Written Minute:
                      </span>
                      <p className="mt-0.5">{d.governor_comment}</p>
                    </div>
                  )}

                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
                    <span className="font-mono text-slate-500">
                      Implication: <strong className="text-slate-900">KES {Number(d.financial_implication || 0).toLocaleString()}</strong>
                    </span>

                    {d.status === 'pending_governor' && canAssent ? (
                      <button
                        onClick={() => setActiveDecision(d)}
                        className="px-3 py-1.5 bg-[#0F2444] text-white rounded font-semibold text-xs hover:bg-[#183B70]"
                      >
                        Review & Decide →
                      </button>
                    ) : (
                      <span className="text-slate-400 font-mono text-[11px]">
                        Filed {new Date(d.created_at).toLocaleDateString()}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: DIRECTIVES & ACTION TRACKER */}
      {/* ===================================================================== */}
      {activeTab === 'directives' && (
        <div className="space-y-4">
          {/* Status Filter Bar */}
          <div className="flex items-center justify-between bg-white p-3.5 rounded-lg border border-slate-200 text-xs">
            <div className="flex items-center gap-2">
              <Filter className="w-3.5 h-3.5 text-slate-400" />
              <span className="font-semibold text-slate-700">Directive Status:</span>
              <select
                value={actionsFilterStatus}
                onChange={e => setActionsFilterStatus(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded px-2.5 py-1 text-slate-800 text-xs"
              >
                <option value="all">All Directives</option>
                <option value="pending">Pending Kickoff</option>
                <option value="in_progress">In Progress</option>
                <option value="awaiting_verification">Awaiting Governor Verification</option>
                <option value="completed">Completed & Verified</option>
                <option value="overdue">Overdue</option>
              </select>
            </div>

            <span className="text-slate-500 font-mono text-[11px]">
              {actions.length} tracked directives
            </span>
          </div>

          {actions.length === 0 ? (
            <EmptyState
              title="No Executive Directives Found"
              description="Governor directives, cabinet resolutions, and expedited inter-departmental action items will appear here."
              icon={Gavel}
              actionLabel={canIssueDirectives ? 'Issue Executive Directive' : undefined}
              onAction={canIssueDirectives ? () => setShowDirectiveModal(true) : undefined}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {actions.map(act => (
                <div
                  key={act.id}
                  className="bg-white rounded-lg border border-slate-200 p-5 shadow-xs space-y-3 flex flex-col justify-between"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-[#0F2444] px-1.5 py-0.5 bg-slate-100 rounded">
                            {act.action_code}
                          </span>
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                            act.priority === 'critical' ? 'bg-rose-100 text-rose-800' :
                            act.priority === 'urgent' ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-700'
                          }`}>
                            {act.priority}
                          </span>
                        </div>
                        <h3 className="text-sm font-bold text-slate-900 mt-1">{act.title}</h3>
                      </div>
                      <StatusBadge status={act.status} />
                    </div>

                    <p className="text-xs text-slate-600 leading-relaxed bg-slate-50/70 p-2.5 rounded border border-slate-100">
                      {act.description}
                    </p>

                    <div className="space-y-1 pt-1">
                      <div className="flex justify-between text-[11px] text-slate-500">
                        <span>Delivery Progress:</span>
                        <span className="font-mono font-bold text-slate-800">{act.progress_percentage}%</span>
                      </div>
                      <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            act.status === 'completed' ? 'bg-emerald-600' :
                            act.progress_percentage >= 75 ? 'bg-blue-600' : 'bg-[#C5A059]'
                          }`}
                          style={{ width: `${act.progress_percentage}%` }}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-2 text-[11px] text-slate-600">
                      <div>
                        <span className="text-slate-400 block text-[10px] uppercase font-semibold">Assigned Officer</span>
                        <p className="font-semibold text-slate-800 mt-0.5">{act.assigned_officer_name}</p>
                        <p className="text-[10px] text-slate-400">{act.responsible_office}</p>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px] uppercase font-semibold">Due Date</span>
                        <p className="font-mono font-bold text-slate-900 mt-0.5">{act.due_date}</p>
                        <span className="text-[10px] text-slate-400">{act.docket_abbreviation} Docket</span>
                      </div>
                    </div>

                    {act.reviewer_comments && (
                      <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded text-xs text-emerald-900">
                        <span className="font-bold text-[10px] uppercase block">Governor's Clearance:</span>
                        <p className="mt-0.5">{act.reviewer_comments}</p>
                      </div>
                    )}
                  </div>

                  {/* Actions Bar */}
                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                    <button
                      onClick={() => {
                        setSelectedActionForProgress(act);
                        setProgressPercentage(act.progress_percentage);
                        setProgressNotes(act.progress_notes || '');
                        setEvidenceNotes(act.evidence_notes || '');
                      }}
                      className="px-2.5 py-1 text-slate-700 bg-slate-100 hover:bg-slate-200 rounded font-medium text-xs transition-colors"
                    >
                      Update Progress
                    </button>

                    {act.status === 'awaiting_verification' && canAssent && (
                      <button
                        onClick={() => setSelectedActionForVerify(act)}
                        className="px-3 py-1 bg-emerald-700 text-white rounded font-semibold text-xs hover:bg-emerald-800 shadow-xs flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Governor Verify & Close</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Review Modal for Governor Assent */}
      {activeDecision && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl border border-slate-200 w-full max-w-lg p-5 text-xs">
            <h3 className="text-sm font-bold text-slate-900 mb-1">
              Gubernatorial Executive Assent
            </h3>
            <p className="text-slate-500 mb-3">Memo: {activeDecision.decision_number} — {activeDecision.title}</p>

            <div className="p-3 bg-slate-50 rounded border border-slate-200 mb-3 space-y-1">
              <span className="text-[10px] font-bold uppercase text-slate-400">Request Details</span>
              <p className="text-slate-700 leading-relaxed">{activeDecision.summary}</p>
              <p className="font-mono font-bold text-[#0F2444] pt-1">
                Financial Implication: KES {Number(activeDecision.financial_implication || 0).toLocaleString()}
              </p>
            </div>

            <div className="space-y-2 mb-4">
              <label className="block font-semibold text-slate-800">
                Governor's Official Minute & Instructions:
              </label>
              <textarea
                rows={3}
                placeholder="Enter executive directive or reason for decision..."
                value={actionComment}
                onChange={e => setActionComment(e.target.value)}
                className="w-full border border-slate-300 rounded p-2 text-xs"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setActiveDecision(null)}
                className="px-3 py-1.5 border border-slate-300 rounded text-slate-600 font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleExecutiveAction('declined')}
                className="px-3 py-1.5 bg-rose-600 text-white rounded font-semibold hover:bg-rose-700"
              >
                Decline Memo
              </button>
              <button
                type="button"
                onClick={() => handleExecutiveAction('approved_by_governor')}
                className="px-3.5 py-1.5 bg-[#0F2444] text-white rounded font-semibold hover:bg-[#183B70]"
              >
                Grant Governor's Assent
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Submit Memo Modal */}
      {showMemoModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl border border-slate-200 w-full max-w-lg p-5 text-xs">
            <h3 className="text-sm font-bold text-slate-900 mb-3">Submit Executive Policy Memo</h3>
            <form onSubmit={handleCreateMemo} className="space-y-3">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Memo Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Approval for Kerio Valley Furrows Emergency Desilting"
                  value={title}
                  onChange={e => setTitle(e.target.value)}
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Target Docket</label>
                  <select
                    value={docketId}
                    onChange={e => setDocketId(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs bg-white"
                  >
                    {dockets.map(d => (
                      <option key={d.id} value={d.id}>
                        {d.abbreviation} — {d.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Category</label>
                  <select
                    value={category}
                    onChange={e => setCategory(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs bg-white"
                  >
                    <option value="policy_directive">Policy Directive</option>
                    <option value="budget_reallocation">Budget Reallocation</option>
                    <option value="emergency_intervention">Emergency Intervention</option>
                    <option value="statutory_gazettement">Statutory Gazettement</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Priority</label>
                  <select
                    value={priority}
                    onChange={e => setPriority(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs bg-white"
                  >
                    <option value="routine">Routine</option>
                    <option value="medium">Medium</option>
                    <option value="urgent">Urgent</option>
                    <option value="critical">Critical / Emergency</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Financial Implication (KES)</label>
                  <input
                    type="number"
                    placeholder="0"
                    value={financialImplication}
                    onChange={e => setFinancialImplication(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Executive Summary & Justification *</label>
                <textarea
                  rows={4}
                  required
                  placeholder="Summarize context, statutory authority, affected communities, and recommendations..."
                  value={summary}
                  onChange={e => setSummary(e.target.value)}
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowMemoModal(false)}
                  className="px-3 py-1.5 border border-slate-300 rounded font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 bg-[#0F2444] text-white rounded font-semibold"
                >
                  Submit Memo to Governor
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Issue Directive Modal */}
      {showDirectiveModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl border border-slate-200 w-full max-w-lg p-5 text-xs">
            <h3 className="text-sm font-bold text-slate-900 mb-1">Issue Executive Directive</h3>
            <p className="text-[11px] text-slate-500 mb-3">Enforceable Gubernatorial or Cabinet Action Item</p>

            <form onSubmit={handleCreateDirective} className="space-y-3">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Directive Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Expedite Installation of Kerio Gravity Pipes at Endo"
                  value={directiveTitle}
                  onChange={e => setDirectiveTitle(e.target.value)}
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Assigned Portfolio / Docket *</label>
                  <select
                    value={directiveDocketId}
                    onChange={e => setDirectiveDocketId(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs bg-white"
                  >
                    {dockets.map(d => (
                      <option key={d.id} value={d.id}>
                        {d.abbreviation} — {d.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-medium text-slate-700 mb-1">Assigned Officer *</label>
                  <select
                    value={directiveOfficerId}
                    onChange={e => setDirectiveOfficerId(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs bg-white"
                  >
                    {users.map(u => (
                      <option key={u.id} value={u.id}>
                        {u.full_name} ({u.role})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Responsible Directorate / Office</label>
                  <input
                    type="text"
                    placeholder="e.g. Directorate of Water Resources"
                    value={directiveOffice}
                    onChange={e => setDirectiveOffice(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs"
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-700 mb-1">Enforcement Due Date *</label>
                  <input
                    type="date"
                    required
                    value={directiveDueDate}
                    onChange={e => setDirectiveDueDate(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Urgency Priority</label>
                <select
                  value={directivePriority}
                  onChange={e => setDirectivePriority(e.target.value as any)}
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs bg-white"
                >
                  <option value="routine">Routine Operational Action</option>
                  <option value="urgent">Urgent Cabinet Priority</option>
                  <option value="critical">Critical / Emergency Intervention</option>
                </select>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Action Description & Milestone Target *</label>
                <textarea
                  rows={3}
                  required
                  placeholder="Detail exact milestones, required site inspections, and deliverables..."
                  value={directiveDesc}
                  onChange={e => setDirectiveDesc(e.target.value)}
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowDirectiveModal(false)}
                  className="px-3 py-1.5 border border-slate-300 rounded font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 bg-[#0F2444] text-white rounded font-semibold shadow-xs"
                >
                  Dispatch Directive
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Update Progress Modal */}
      {selectedActionForProgress && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl border border-slate-200 w-full max-w-md p-5 text-xs">
            <h3 className="text-sm font-bold text-slate-900 mb-1">Update Directive Delivery Progress</h3>
            <p className="text-slate-500 mb-3">{selectedActionForProgress.action_code}: {selectedActionForProgress.title}</p>

            <form onSubmit={handleUpdateProgress} className="space-y-3">
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Progress Completed: {progressPercentage}%
                </label>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={progressPercentage}
                  onChange={e => setProgressPercentage(Number(e.target.value))}
                  className="w-full accent-[#0F2444]"
                />
                <div className="flex justify-between text-[10px] text-slate-400 font-mono">
                  <span>0% Not Started</span>
                  <span>50% In Execution</span>
                  <span>100% Ready for Verification</span>
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Implementation Status Notes *</label>
                <textarea
                  rows={2}
                  required
                  placeholder="Describe works done on the ground, contractors deployed, or meetings held..."
                  value={progressNotes}
                  onChange={e => setProgressNotes(e.target.value)}
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Evidence / Field Verification Notes</label>
                <textarea
                  rows={2}
                  placeholder="Reference site handover sheet, voucher number, or photos..."
                  value={evidenceNotes}
                  onChange={e => setEvidenceNotes(e.target.value)}
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedActionForProgress(null)}
                  className="px-3 py-1.5 border border-slate-300 rounded font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 bg-[#0F2444] text-white rounded font-semibold"
                >
                  Save Progress
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Verify Directive Modal (Governor) */}
      {selectedActionForVerify && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl border border-slate-200 w-full max-w-md p-5 text-xs">
            <h3 className="text-sm font-bold text-slate-900 mb-1">Verify Directive Completion</h3>
            <p className="text-slate-500 mb-3">{selectedActionForVerify.action_code}: {selectedActionForVerify.title}</p>

            <div className="p-3 bg-slate-50 rounded border border-slate-200 mb-3 space-y-1">
              <span className="text-[10px] font-bold uppercase text-slate-400">Field Report Submitted</span>
              <p className="text-slate-700">{selectedActionForVerify.progress_notes || 'All requirements reported completed.'}</p>
              {selectedActionForVerify.evidence_notes && (
                <p className="text-[11px] text-slate-500 italic mt-1">{selectedActionForVerify.evidence_notes}</p>
              )}
            </div>

            <form onSubmit={handleVerifyDirective} className="space-y-3">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Governor's Review & Attestation *</label>
                <textarea
                  rows={2}
                  required
                  placeholder="e.g. Inspected and verified by H.E. The Governor. Action closed."
                  value={verifyComments}
                  onChange={e => setVerifyComments(e.target.value)}
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedActionForVerify(null)}
                  className="px-3 py-1.5 border border-slate-300 rounded font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 bg-emerald-700 text-white rounded font-semibold"
                >
                  Confirm & Mark Completed
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
