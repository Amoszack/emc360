import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../lib/api';
import type {
  Docket,
  AiExecutiveInsightRecord,
  AiProjectRiskAlertRecord,
  AiExecutiveReportRecord,
  AiActionItemRecord,
  AiKnowledgeDocumentRecord,
  AskEmc360AnswerPayload,
} from '../../types';
import {
  BrainCircuit,
  Sparkles,
  Search,
  AlertTriangle,
  FileText,
  CheckCircle2,
  Clock,
  Send,
  RefreshCw,
  Plus,
  ExternalLink,
  ShieldAlert,
  ChevronRight,
  Filter,
  Layers,
  Database,
  Building2,
  FileCheck2,
  Check,
  X,
  Printer,
  Info,
  Scale,
  Zap,
} from 'lucide-react';

interface CountyIntelligenceProps {
  onNavigate?: (section: string, params?: Record<string, any>) => void;
}

export const CountyIntelligence: React.FC<CountyIntelligenceProps> = ({ onNavigate }) => {
  const { user } = useAuth();

  // Active workspace tab
  const [activeTab, setActiveTab] = useState<
    'insights' | 'ask' | 'reports' | 'risks' | 'actions' | 'knowledge'
  >('insights');

  // Common metadata
  const [dockets, setDockets] = useState<Docket[]>([]);
  const [selectedDocket, setSelectedDocket] = useState<string>('all');
  const [aiStatus, setAiStatus] = useState<{
    configured: boolean;
    model: string;
    reasoningModel: string;
    provider: string;
    capabilities: string[];
    notice: string;
  } | null>(null);

  // 1. Executive Insights State
  const [insights, setInsights] = useState<AiExecutiveInsightRecord[]>([]);
  const [insightsStatusFilter, setInsightsStatusFilter] = useState<string>('all');
  const [loadingInsights, setLoadingInsights] = useState<boolean>(false);
  const [selectedInsight, setSelectedInsight] = useState<AiExecutiveInsightRecord | null>(null);

  // 2. Ask EMC 360 State
  const [userQuery, setUserQuery] = useState<string>('');
  const [askingAssistant, setAskingAssistant] = useState<boolean>(false);
  const [assistantHistory, setAssistantHistory] = useState<
    Array<{
      query: string;
      response: AskEmc360AnswerPayload;
      timestamp: string;
    }>
  >([]);

  // 3. Executive Reports State
  const [reports, setReports] = useState<AiExecutiveReportRecord[]>([]);
  const [selectedReport, setSelectedReport] = useState<AiExecutiveReportRecord | null>(null);
  const [generatingReport, setGeneratingReport] = useState<boolean>(false);
  const [showGenerateModal, setShowGenerateModal] = useState<boolean>(false);
  const [reportFormData, setReportFormData] = useState({
    title: '',
    report_type: 'weekly_progress',
    reporting_period: 'Current Cycle · October 2026',
    docket_id: 'all',
  });

  // 4. Project Risk Alerts State
  const [riskAlerts, setRiskAlerts] = useState<AiProjectRiskAlertRecord[]>([]);
  const [riskSeverityFilter, setRiskSeverityFilter] = useState<string>('all');
  const [riskReviewFilter, setRiskReviewFilter] = useState<string>('all');
  const [selectedRiskAlert, setSelectedRiskAlert] = useState<AiProjectRiskAlertRecord | null>(null);
  const [riskReviewNotes, setRiskReviewNotes] = useState<string>('');

  // 5. Action Items State
  const [actions, setActions] = useState<AiActionItemRecord[]>([]);
  const [actionStatusFilter, setActionStatusFilter] = useState<string>('all');
  const [showCreateActionModal, setShowCreateActionModal] = useState<boolean>(false);
  const [newActionData, setNewActionData] = useState({
    title: '',
    description: '',
    source_insight_id: '',
    supporting_evidence: '',
    responsible_officer_name: '',
    responsible_docket_id: '',
    priority: 'high',
    due_date: new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0],
  });

  // 6. Knowledge Documents State
  const [knowledgeDocs, setKnowledgeDocs] = useState<AiKnowledgeDocumentRecord[]>([]);

  // Global flash messages
  const [flashMessage, setFlashMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setFlashMessage({ text, type });
    setTimeout(() => setFlashMessage(null), 4000);
  };

  // Initial load
  useEffect(() => {
    loadDockets();
    loadAiStatus();
  }, []);

  // Tab driven data loading
  useEffect(() => {
    if (activeTab === 'insights') loadInsights();
    else if (activeTab === 'reports') loadReports();
    else if (activeTab === 'risks') loadRiskAlerts();
    else if (activeTab === 'actions') loadActions();
    else if (activeTab === 'knowledge') loadKnowledgeDocs();
  }, [activeTab, selectedDocket, insightsStatusFilter, riskSeverityFilter, riskReviewFilter, actionStatusFilter]);

  const loadDockets = async () => {
    try {
      const data = await api.getDockets();
      setDockets(data);
    } catch (e) {
      console.error('Failed to load dockets:', e);
    }
  };

  const loadAiStatus = async () => {
    try {
      const st = await api.getAiStatus();
      setAiStatus(st);
    } catch (e) {
      console.error('Failed to load AI status:', e);
    }
  };

  const [refreshingAi, setRefreshingAi] = useState(false);

  const handleRefreshLiveIntelligence = async () => {
    setRefreshingAi(true);
    try {
      const res = await api.refreshAiIntelligence();
      showToast(`Live intelligence synthesized: ${res.insightsCount} insight(s), ${res.risksCount} risk alert(s).`);
      await Promise.all([loadInsights(), loadRiskAlerts()]);
    } catch (e: any) {
      showToast(e?.message || 'Failed to refresh AI intelligence.', 'error');
    } finally {
      setRefreshingAi(false);
    }
  };

  const loadInsights = async () => {
    setLoadingInsights(true);
    try {
      const data = await api.getAiInsights({
        docketId: selectedDocket,
        status: insightsStatusFilter,
      });
      setInsights(data);
    } catch (e) {
      console.error('Failed to load insights:', e);
    } finally {
      setLoadingInsights(false);
    }
  };

  const loadReports = async () => {
    try {
      const data = await api.getAiReports({ docketId: selectedDocket });
      setReports(data);
    } catch (e) {
      console.error('Failed to load reports:', e);
    }
  };

  const loadRiskAlerts = async () => {
    try {
      const data = await api.getAiRiskAlerts({
        docketId: selectedDocket,
        severity: riskSeverityFilter,
        reviewStatus: riskReviewFilter,
      });
      setRiskAlerts(data);
    } catch (e) {
      console.error('Failed to load risk alerts:', e);
    }
  };

  const loadActions = async () => {
    try {
      const data = await api.getAiActionItems({
        docketId: selectedDocket,
        status: actionStatusFilter,
      });
      setActions(data);
    } catch (e) {
      console.error('Failed to load action items:', e);
    }
  };

  const loadKnowledgeDocs = async () => {
    try {
      const data = await api.getAiKnowledgeDocuments();
      setKnowledgeDocs(data);
    } catch (e) {
      console.error('Failed to load knowledge docs:', e);
    }
  };

  // Actions
  const handleAcknowledgeInsight = async (id: string) => {
    try {
      await api.acknowledgeAiInsight(id);
      showToast('Insight marked as acknowledged by executive officer.');
      loadInsights();
      if (selectedInsight?.id === id) {
        setSelectedInsight(prev => (prev ? { ...prev, status: 'acknowledged' } : null));
      }
    } catch (e) {
      showToast('Failed to acknowledge insight.', 'error');
    }
  };

  const handleOpenActionModalFromInsight = (insight: AiExecutiveInsightRecord) => {
    setNewActionData({
      title: `Executive Follow-up: ${insight.title}`,
      description: insight.recommended_action,
      source_insight_id: insight.id,
      supporting_evidence: `${insight.finding_explanation} (Impact: ${insight.operational_impact})`,
      responsible_officer_name: '',
      responsible_docket_id: insight.docket_id || (dockets[0]?.id ?? 'roads-transport'),
      priority: insight.insight_type === 'project_risk' ? 'critical' : 'high',
      due_date: new Date(Date.now() + 5 * 86400000).toISOString().split('T')[0],
    });
    setShowCreateActionModal(true);
  };

  const handleCreateActionItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newActionData.title || !newActionData.responsible_officer_name || !newActionData.responsible_docket_id) {
      showToast('Please fill all required action fields.', 'error');
      return;
    }
    try {
      await api.createAiActionItem(newActionData);
      showToast('Executive action item formally logged with human-in-the-loop tracking.');
      setShowCreateActionModal(false);
      loadActions();
      loadInsights();
    } catch (e) {
      showToast('Failed to create action item.', 'error');
    }
  };

  const handleUpdateActionStatus = async (
    id: string,
    status: 'approved' | 'in_progress' | 'completed' | 'rejected',
    notes?: string
  ) => {
    try {
      await api.updateAiActionStatus(id, { status, completion_notes: notes });
      showToast(`Action status updated to ${status.toUpperCase()}.`);
      loadActions();
    } catch (e) {
      showToast('Failed to update action status.', 'error');
    }
  };

  const handleReviewRiskAlert = async (
    id: string,
    status: 'acknowledged' | 'investigating' | 'action_assigned' | 'resolved' | 'dismissed'
  ) => {
    try {
      await api.reviewAiRiskAlert(id, {
        review_status: status,
        review_notes: riskReviewNotes || undefined,
      });
      showToast(`Project risk alert updated to ${status}.`);
      setSelectedRiskAlert(null);
      setRiskReviewNotes('');
      loadRiskAlerts();
    } catch (e) {
      showToast('Failed to update risk alert.', 'error');
    }
  };

  const handleAskAssistant = async (queryText?: string) => {
    const q = queryText || userQuery;
    if (!q.trim()) return;

    setAskingAssistant(true);
    try {
      const response = await api.askEmc360(q);
      setAssistantHistory(prev => [
        {
          query: q,
          response,
          timestamp: new Date().toLocaleTimeString(),
        },
        ...prev,
      ]);
      setUserQuery('');
    } catch (e) {
      showToast('Failed to query Ask EMC 360 assistant.', 'error');
    } finally {
      setAskingAssistant(false);
    }
  };

  const handleGenerateReport = async (e: React.FormEvent) => {
    e.preventDefault();
    setGeneratingReport(true);
    try {
      const newRep = await api.generateAiReport({
        title: reportFormData.title || undefined,
        report_type: reportFormData.report_type,
        reporting_period: reportFormData.reporting_period,
        docket_id: reportFormData.docket_id === 'all' ? undefined : reportFormData.docket_id,
      });
      showToast(`Executive report ${newRep.report_number} drafted successfully.`);
      setShowGenerateModal(false);
      loadReports();
      setSelectedReport(newRep);
    } catch (e) {
      showToast('Failed to generate executive report.', 'error');
    } finally {
      setGeneratingReport(false);
    }
  };

  const handleApproveReport = async (id: string) => {
    try {
      await api.approveAiReport(id);
      showToast('Report formally authorized and approved by leadership.');
      loadReports();
      if (selectedReport?.id === id) {
        setSelectedReport(prev => (prev ? { ...prev, approval_status: 'approved' } : null));
      }
    } catch (e) {
      showToast('Failed to approve report.', 'error');
    }
  };

  const suggestedQuestions = [
    'What is the current status of county road projects?',
    'Which projects are behind their approved schedules?',
    'Which dockets have the highest outstanding expenditure commitments?',
    'Which service requests are overdue?',
    'What are the main reasons projects have been delayed?',
    'Summarize the latest reports from the Roads docket.',
    'What follow-up actions remain outstanding?',
  ];

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {flashMessage && (
        <div
          className={`fixed top-4 right-4 z-50 flex items-center gap-3 px-4 py-3 rounded-lg shadow-xl border text-sm transition-all duration-200 ${
            flashMessage.type === 'success'
              ? 'bg-emerald-950 text-emerald-200 border-emerald-800'
              : 'bg-rose-950 text-rose-200 border-rose-800'
          }`}
        >
          {flashMessage.type === 'success' ? <CheckCircle2 className="w-5 h-5 text-emerald-400" /> : <ShieldAlert className="w-5 h-5 text-rose-400" />}
          <span>{flashMessage.text}</span>
        </div>
      )}

      {/* Header Banner */}
      <div className="bg-[#071E10] text-white rounded-xl p-6 shadow-md border border-[#14532D] relative overflow-hidden">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <div className="w-10 h-10 rounded-lg bg-[#14532D] border border-[#D4A72C]/50 flex items-center justify-center text-[#D4A72C] shadow-inner">
                <BrainCircuit className="w-6 h-6" />
              </div>
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
                  AI County Intelligence &amp; Decision Support
                </h1>
                <p className="text-emerald-100/80 text-sm">
                  Executive analytics, grounded fact extraction, natural-language synthesis &amp; human-in-the-loop action governance
                </p>
              </div>
            </div>
            {aiStatus && (
              <div className="flex flex-wrap items-center gap-2 mt-3 text-xs text-emerald-100">
                <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#0D331C] border border-[#1E5E36]">
                  <span className={`w-2 h-2 rounded-full ${aiStatus.configured ? 'bg-emerald-400' : 'bg-[#D4A72C]'}`} />
                  {aiStatus.configured ? `Live ${aiStatus.model || 'Gemini 4 Hydrogen'} Active` : 'Deterministic Grounded Engine'}
                </span>
                <span className="px-2.5 py-1 rounded-md bg-[#0D331C] border border-[#1E5E36] text-emerald-100">
                  Provider: {aiStatus.provider}
                </span>
                <span className="px-2.5 py-1 rounded-md bg-[#0D331C] border border-[#1E5E36] text-[#D4A72C] flex items-center gap-1">
                  <Scale className="w-3.5 h-3.5" /> Strict RBAC &amp; Audit Gating
                </span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={handleRefreshLiveIntelligence}
              disabled={refreshingAi}
              className="flex items-center gap-2 px-3.5 py-2.5 bg-[#0D331C] hover:bg-[#14532D] text-white border border-emerald-600/50 font-medium text-xs rounded-lg transition-all whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#D4A72C] ${refreshingAi ? 'animate-spin' : ''}`} />
              <span>{refreshingAi ? 'Synthesizing...' : 'Refresh Live Intelligence'}</span>
            </button>
            <button
              onClick={() => {
                setActiveTab('ask');
                setUserQuery('Summarize the latest critical project and citizen delivery status across the county');
                handleAskAssistant('Summarize the latest critical project and citizen delivery status across the county');
              }}
              className="flex items-center gap-2 px-4 py-2.5 bg-[#D4A72C] hover:bg-amber-400 text-[#071E10] font-bold text-xs rounded-lg shadow-xs transition-all whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-4 h-4" />
              <span>Quick Executive Brief</span>
            </button>
            <button
              onClick={() => setShowGenerateModal(true)}
              className="flex items-center gap-2 px-4 py-2.5 bg-[#14532D] hover:bg-emerald-900 text-white border border-emerald-500/40 font-medium text-xs rounded-lg transition-all whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Generate Report</span>
            </button>
          </div>
        </div>

        {/* Disclaimer Banner: Facts vs AI boundary */}
        <div className="mt-4 pt-3 border-t border-[#14532D] flex items-start gap-2 text-xs text-emerald-100/80">
          <Info className="w-4 h-4 text-[#D4A72C] flex-shrink-0 mt-0.5" />
          <span>
            <strong className="text-white">Constitutional &amp; Administrative Boundary:</strong> Figures, project positions, budget ledgers, and citizen complaint logs represent verified county databases. Syntheses and alerts are decision aids; executive directives require official human sign-off before operational execution.
          </span>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex border-b border-slate-200 dark:border-slate-800 overflow-x-auto space-x-1">
        {[
          { id: 'insights', label: 'Executive Insights', icon: BrainCircuit, badge: insights.length },
          { id: 'ask', label: 'Ask EMC 360', icon: Sparkles, badge: 'AI' },
          { id: 'reports', label: 'Report Generator', icon: FileText, badge: reports.length },
          { id: 'risks', label: 'Project Risk Alerts', icon: AlertTriangle, badge: riskAlerts.length },
          { id: 'actions', label: 'Action Items (Human-in-Loop)', icon: CheckCircle2, badge: actions.length },
          { id: 'knowledge', label: 'County Statutory Knowledge', icon: Database, badge: knowledgeDocs.length },
        ].map(tab => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 whitespace-nowrap transition-all ${
                isActive
                  ? 'border-amber-500 text-amber-600 dark:text-amber-400 bg-amber-50/50 dark:bg-amber-950/20'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:border-slate-300'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
              {tab.badge !== undefined && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-xs font-semibold ${
                    isActive
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* TAB 1: EXECUTIVE INSIGHTS */}
      {activeTab === 'insights' && (
        <div className="space-y-4">
          {/* Filters Bar */}
          <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2 text-sm text-slate-500">
                <Filter className="w-4 h-4" />
                <span>Filters:</span>
              </div>
              <select
                value={selectedDocket}
                onChange={e => setSelectedDocket(e.target.value)}
                className="px-3 py-1.5 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-500"
              >
                <option value="all">All County Dockets</option>
                {dockets.map(d => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>

              <select
                value={insightsStatusFilter}
                onChange={e => setInsightsStatusFilter(e.target.value)}
                className="px-3 py-1.5 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-500"
              >
                <option value="all">All Statuses</option>
                <option value="active">Active Alerts</option>
                <option value="acknowledged">Acknowledged</option>
                <option value="action_created">Action Created</option>
              </select>
            </div>

            <button
              onClick={loadInsights}
              className="flex items-center gap-1.5 px-3 py-1.5 text-sm text-slate-600 dark:text-slate-300 hover:text-slate-900 bg-slate-100 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700"
            >
              <RefreshCw className="w-4 h-4" />
              Refresh
            </button>
          </div>

          {/* Insights Grid */}
          {loadingInsights ? (
            <div className="flex items-center justify-center p-12 text-slate-500">
              <RefreshCw className="w-6 h-6 animate-spin mr-2" />
              Loading executive intelligence records...
            </div>
          ) : insights.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 p-12 text-center rounded-xl border border-slate-200 dark:border-slate-800">
              <BrainCircuit className="w-12 h-12 mx-auto text-slate-400 mb-3" />
              <h3 className="text-base font-semibold text-slate-800 dark:text-slate-200">No Active Insights Found</h3>
              <p className="text-sm text-slate-500 max-w-md mx-auto mt-1">
                There are currently no flagged executive bottlenecks matching your selected criteria.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {insights.map(item => {
                let evidenceSources: any[] = [];
                try {
                  evidenceSources = JSON.parse(item.evidence_sources || '[]');
                } catch {}

                return (
                  <div
                    key={item.id}
                    className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm flex flex-col justify-between"
                  >
                    <div>
                      {/* Top Badges */}
                      <div className="flex items-start justify-between gap-2 mb-3">
                        <button
                          type="button"
                          onClick={() => onNavigate && item.docket_id && onNavigate('dockets', { docketId: item.docket_id })}
                          className="text-xs font-semibold px-2.5 py-1 rounded-md bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 flex items-center gap-1.5 hover:bg-blue-100 dark:hover:bg-blue-900 transition-colors"
                          title="View Docket in Docket Management"
                        >
                          <Building2 className="w-3.5 h-3.5" />
                          {item.docket_name}
                        </button>

                        <div className="flex items-center gap-2">
                          <span
                            className={`text-xs font-semibold px-2 py-0.5 rounded capitalize ${
                              item.status === 'active'
                                ? 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800'
                                : item.status === 'action_created'
                                ? 'bg-purple-100 dark:bg-purple-950 text-purple-800 dark:text-purple-300 border border-purple-300 dark:border-purple-800'
                                : 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800'
                            }`}
                          >
                            {item.status.replace('_', ' ')}
                          </span>

                          <span className="text-xs text-slate-400 font-mono">
                            {Math.round(item.confidence_score * 100)}% Confidence
                          </span>
                        </div>
                      </div>

                      <h3 className="text-base font-bold text-slate-900 dark:text-white mb-2 leading-snug">
                        {item.title}
                      </h3>

                      {item.project_title && (
                        <div className="text-xs text-slate-500 mb-2 flex items-center gap-1">
                          <span className="font-semibold text-slate-700 dark:text-slate-300">Project:</span>
                          <span>{item.project_title}</span>
                        </div>
                      )}

                      <div className="text-sm text-slate-700 dark:text-slate-300 mb-3 bg-slate-50 dark:bg-slate-800/60 p-3 rounded-lg border border-slate-100 dark:border-slate-800">
                        <strong className="text-xs uppercase text-slate-400 block mb-1">Finding & Data Evidence:</strong>
                        {item.finding_explanation}
                      </div>

                      <div className="text-sm text-amber-800 dark:text-amber-200 mb-3 bg-amber-50/60 dark:bg-amber-950/30 p-3 rounded-lg border border-amber-200/50 dark:border-amber-900/40">
                        <strong className="text-xs uppercase text-amber-600 dark:text-amber-400 block mb-1">
                          Operational Impact:
                        </strong>
                        {item.operational_impact}
                      </div>

                      <div className="text-sm text-slate-800 dark:text-slate-200 mb-4 bg-emerald-50/60 dark:bg-emerald-950/30 p-3 rounded-lg border border-emerald-200/50 dark:border-emerald-900/40">
                        <strong className="text-xs uppercase text-emerald-600 dark:text-emerald-400 block mb-1">
                          Recommended Follow-up:
                        </strong>
                        {item.recommended_action}
                      </div>

                      {/* Evidence Citations */}
                      {evidenceSources.length > 0 && (
                        <div className="mb-4">
                          <span className="text-xs font-semibold text-slate-500 block mb-1">Cited Central Records:</span>
                          <div className="flex flex-wrap gap-1.5">
                            {evidenceSources.map((ev, idx) => (
                              ev.type === 'project' && onNavigate && ev.id ? (
                                <button
                                  key={idx}
                                  type="button"
                                  onClick={() => onNavigate('projects', { selectedId: ev.id })}
                                  className="text-xs px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 hover:bg-blue-100 transition-colors flex items-center gap-1 font-mono"
                                  title="Open project in Development Projects"
                                >
                                  <ExternalLink className="w-3 h-3" />
                                  {ev.title} ({ev.recorded_value})
                                </button>
                              ) : (
                                <span
                                  key={idx}
                                  className="text-xs px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700"
                                >
                                  {ev.title} ({ev.recorded_value})
                                </span>
                              )
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Action Buttons */}
                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                      <span className="text-xs text-slate-400">
                        Reporting Period: {item.reporting_period}
                      </span>

                      <div className="flex items-center gap-2">
                        {item.status === 'active' && (
                          <button
                            onClick={() => handleAcknowledgeInsight(item.id)}
                            className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:text-slate-900 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors"
                          >
                            Acknowledge
                          </button>
                        )}
                        <button
                          onClick={() => handleOpenActionModalFromInsight(item)}
                          className="px-3 py-1.5 text-xs font-medium bg-amber-500 hover:bg-amber-600 text-slate-950 rounded-lg transition-colors flex items-center gap-1 font-semibold"
                        >
                          <Zap className="w-3.5 h-3.5" />
                          Assign Action
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: ASK EMC 360 */}
      {activeTab === 'ask' && (
        <div className="space-y-6">
          {/* Query Box */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm">
            <div className="flex items-center gap-2 text-slate-900 dark:text-white font-bold text-lg mb-2">
              <Sparkles className="w-5 h-5 text-amber-500" />
              Ask EMC 360 Natural-Language Intelligence Assistant
            </div>
            <p className="text-sm text-slate-500 mb-4">
              Ask questions across county road projects, budgets, delayed works, citizen requests, or HR establishment. Answers are extracted strictly from authorized database records.
            </p>

            {/* Input form */}
            <div className="flex flex-col sm:flex-row gap-3 mb-4">
              <div className="relative flex-1">
                <Search className="w-5 h-5 absolute left-3 top-3 text-slate-400" />
                <input
                  type="text"
                  value={userQuery}
                  onChange={e => setUserQuery(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter') handleAskAssistant();
                  }}
                  placeholder="e.g. Which projects are behind schedule? What are the overdue service requests?"
                  className="w-full pl-10 pr-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white placeholder-slate-400 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
              <button
                onClick={() => handleAskAssistant()}
                disabled={askingAssistant || !userQuery.trim()}
                className="flex items-center justify-center gap-2 px-5 py-2.5 bg-amber-500 hover:bg-amber-600 disabled:bg-slate-300 dark:disabled:bg-slate-800 text-slate-950 font-semibold rounded-lg text-sm transition-all shadow-sm"
              >
                {askingAssistant ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    Querying...
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    Ask Assistant
                  </>
                )}
              </button>
            </div>

            {/* Suggested Question Chips */}
            <div>
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-2">
                Frequently Asked Executive Questions:
              </span>
              <div className="flex flex-wrap gap-2">
                {suggestedQuestions.map((sq, i) => (
                  <button
                    key={i}
                    onClick={() => {
                      setUserQuery(sq);
                      handleAskAssistant(sq);
                    }}
                    className="text-xs px-3 py-1.5 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-amber-50 dark:hover:bg-amber-950/40 text-slate-700 dark:text-slate-300 hover:text-amber-600 dark:hover:text-amber-400 border border-slate-200 dark:border-slate-700 hover:border-amber-400 transition-all text-left"
                  >
                    {sq}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Conversation / Query Results */}
          <div className="space-y-4">
            {assistantHistory.map((item, index) => (
              <div
                key={index}
                className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-4"
              >
                {/* User Inquiry Header */}
                <div className="flex items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-full bg-slate-200 dark:bg-slate-700 flex items-center justify-center text-xs font-bold text-slate-700 dark:text-slate-300">
                      {user?.full_name?.charAt(0) || 'U'}
                    </div>
                    <div>
                      <span className="text-xs font-semibold text-slate-900 dark:text-white block">
                        {user?.full_name} ({user?.role})
                      </span>
                      <p className="text-sm font-medium text-slate-800 dark:text-slate-200">"{item.query}"</p>
                    </div>
                  </div>
                  <span className="text-xs text-slate-400">{item.timestamp}</span>
                </div>

                {/* AI Assistant Answer */}
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-amber-600 dark:text-amber-400">
                    <BrainCircuit className="w-4 h-4" />
                    <span>EMC 360 Grounded Analysis</span>
                    <span className="text-slate-400 font-normal">
                      · {item.response.executionDurationMs}ms execution
                    </span>
                  </div>

                  <div className="text-sm text-slate-800 dark:text-slate-200 whitespace-pre-line leading-relaxed bg-slate-50 dark:bg-slate-800/40 p-4 rounded-xl border border-slate-100 dark:border-slate-800">
                    {item.response.answer}
                  </div>

                  {/* Clarification Prompt if Ambiguous */}
                  {item.response.clarificationPrompt && (
                    <div className="bg-blue-50 dark:bg-blue-950/40 p-3 rounded-lg border border-blue-200 dark:border-blue-800 text-xs text-blue-900 dark:text-blue-200 flex items-start gap-2">
                      <Info className="w-4 h-4 text-blue-500 flex-shrink-0 mt-0.5" />
                      <div>
                        <strong>Clarification requested:</strong> {item.response.clarificationPrompt}
                      </div>
                    </div>
                  )}

                  {/* Citations & Disclosures */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
                    {/* Sources Cited */}
                    {item.response.sourcesCited.length > 0 && (
                      <div className="text-xs bg-slate-50 dark:bg-slate-800/60 p-3 rounded-lg border border-slate-200 dark:border-slate-700">
                        <strong className="text-slate-500 uppercase block mb-1.5">
                          Verifiable Sources Cited:
                        </strong>
                        <ul className="space-y-1">
                          {item.response.sourcesCited.map((sc, scIdx) => (
                            <li key={scIdx} className="text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                              <Check className="w-3.5 h-3.5 text-emerald-500" />
                              <span className="font-semibold capitalize">[{sc.type}]:</span>
                              <span>{sc.title}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Metadata & Data Boundaries */}
                    <div className="text-xs bg-slate-50 dark:bg-slate-800/60 p-3 rounded-lg border border-slate-200 dark:border-slate-700 space-y-1">
                      <strong className="text-slate-500 uppercase block mb-1">Data Audit Trail:</strong>
                      <div className="text-slate-600 dark:text-slate-400">
                        <strong>Reporting Period:</strong> {item.response.reportingPeriodCovered}
                      </div>
                      <div className="text-slate-600 dark:text-slate-400">
                        <strong>Tables Queried:</strong> {item.response.dataSourcesAccessed.join(', ') || 'None'}
                      </div>
                      {item.response.missingDataDisclosed && (
                        <div className="text-amber-600 dark:text-amber-400 font-medium">
                          <strong>Data Boundary:</strong> {item.response.missingDataDisclosed}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: EXECUTIVE REPORTS GENERATOR */}
      {activeTab === 'reports' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">Executive Reports Register</h2>
            <button
              onClick={() => setShowGenerateModal(true)}
              className="flex items-center gap-2 px-4 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 font-semibold text-sm rounded-lg shadow-sm"
            >
              <Plus className="w-4 h-4" />
              Generate New Executive Report
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {reports.map(rep => (
              <div
                key={rep.id}
                className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-xs font-mono font-semibold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                      {rep.report_number}
                    </span>
                    <span
                      className={`text-xs font-semibold px-2 py-0.5 rounded capitalize ${
                        rep.approval_status === 'approved'
                          ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300'
                          : 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300'
                      }`}
                    >
                      {rep.approval_status}
                    </span>
                  </div>

                  <h3 className="text-base font-bold text-slate-900 dark:text-white mb-2 leading-snug">
                    {rep.title}
                  </h3>

                  <div className="text-xs text-slate-500 mb-3 space-y-1">
                    <div><strong>Type:</strong> {rep.report_type.replace('_', ' ').toUpperCase()}</div>
                    <div><strong>Period:</strong> {rep.reporting_period}</div>
                    {rep.docket_name && <div><strong>Docket:</strong> {rep.docket_name}</div>}
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-3 mb-4">
                    {rep.executive_summary}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                  <span className="text-xs text-slate-400">
                    {new Date(rep.created_at).toLocaleDateString()}
                  </span>
                  <button
                    onClick={() => setSelectedReport(rep)}
                    className="text-xs font-semibold text-amber-600 dark:text-amber-400 hover:underline flex items-center gap-1"
                  >
                    View Full Report
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: PROJECT RISK ALERTS */}
      {activeTab === 'risks' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-sm text-slate-500 flex items-center gap-1.5">
                <Filter className="w-4 h-4" /> Filters:
              </span>
              <select
                value={riskSeverityFilter}
                onChange={e => setRiskSeverityFilter(e.target.value)}
                className="px-3 py-1.5 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200"
              >
                <option value="all">All Severities</option>
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>

              <select
                value={riskReviewFilter}
                onChange={e => setRiskReviewFilter(e.target.value)}
                className="px-3 py-1.5 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200"
              >
                <option value="all">All Review States</option>
                <option value="unreviewed">Unreviewed</option>
                <option value="acknowledged">Acknowledged</option>
                <option value="investigating">Investigating</option>
                <option value="action_assigned">Action Assigned</option>
                <option value="resolved">Resolved</option>
              </select>
            </div>

            <button
              onClick={loadRiskAlerts}
              className="flex items-center gap-1.5 px-3 py-1.5 text-sm bg-slate-100 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
            >
              <RefreshCw className="w-4 h-4" /> Refresh
            </button>
          </div>

          <div className="space-y-3">
            {riskAlerts.map(alert => (
              <div
                key={alert.id}
                className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="space-y-1.5 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`text-xs font-bold px-2.5 py-0.5 rounded uppercase ${
                        alert.severity === 'critical'
                          ? 'bg-rose-100 dark:bg-rose-950 text-rose-800 dark:text-rose-300 border border-rose-300 dark:border-rose-800'
                          : alert.severity === 'high'
                          ? 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800'
                          : 'bg-blue-100 dark:bg-blue-950 text-blue-800 dark:text-blue-300'
                      }`}
                    >
                      {alert.severity} Risk
                    </span>
                    <span className="text-xs font-mono text-slate-500">[{alert.project_code}]</span>
                    <span className="text-xs px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                      Category: {alert.risk_category.replace('_', ' ')}
                    </span>
                    <span className="text-xs px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 capitalize">
                      Status: {alert.review_status.replace('_', ' ')}
                    </span>
                  </div>

                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    {alert.project_title}
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-600 dark:text-slate-400 mt-2">
                    <div>
                      <strong>Expected Position:</strong> {alert.expected_position}
                    </div>
                    <div>
                      <strong>Recorded Position:</strong> {alert.recorded_position}
                    </div>
                  </div>

                  <p className="text-xs text-slate-700 dark:text-slate-300 mt-1">
                    <strong className="text-rose-600 dark:text-rose-400">Warning Reason:</strong> {alert.reason_for_warning}
                  </p>

                  <p className="text-xs text-emerald-700 dark:text-emerald-400">
                    <strong>Suggested Follow-up:</strong> {alert.suggested_followup}
                  </p>

                  {alert.review_notes && (
                    <div className="text-xs bg-slate-50 dark:bg-slate-800 p-2 rounded text-slate-600 dark:text-slate-300 mt-1">
                      <strong>Review Notes ({alert.reviewed_by}):</strong> {alert.review_notes}
                    </div>
                  )}
                </div>

                <div className="flex md:flex-col gap-2 flex-shrink-0">
                  <button
                    onClick={() => setSelectedRiskAlert(alert)}
                    className="px-4 py-2 bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg shadow-sm"
                  >
                    Update Review
                  </button>
                  <button
                    onClick={() => {
                      setNewActionData({
                        title: `Risk Mitigation: ${alert.project_title}`,
                        description: alert.suggested_followup,
                        source_insight_id: '',
                        supporting_evidence: `Project ${alert.project_code} early warning: ${alert.reason_for_warning}`,
                        responsible_officer_name: '',
                        responsible_docket_id: alert.docket_id || 'roads-transport',
                        priority: alert.severity === 'critical' ? 'critical' : 'high',
                        due_date: new Date(Date.now() + 5 * 86400000).toISOString().split('T')[0],
                      });
                      setShowCreateActionModal(true);
                    }}
                    className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold rounded-lg shadow-sm"
                  >
                    Dispatch Action
                  </button>
                  {onNavigate && alert.project_id && (
                    <button
                      type="button"
                      onClick={() => onNavigate('projects', { selectedId: alert.project_id })}
                      className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-lg shadow-xs flex items-center justify-center gap-1.5 transition-colors"
                      title="Open in Development Projects register"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      View Project
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 5: ACTION ITEMS */}
      {activeTab === 'actions' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-sm text-slate-500 flex items-center gap-1.5">
                <Filter className="w-4 h-4" /> Status:
              </span>
              <select
                value={actionStatusFilter}
                onChange={e => setActionStatusFilter(e.target.value)}
                className="px-3 py-1.5 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200"
              >
                <option value="all">All Actions</option>
                <option value="proposed">Proposed (Pending Approval)</option>
                <option value="approved">Approved</option>
                <option value="in_progress">In Progress</option>
                <option value="completed">Completed</option>
                <option value="overdue">Overdue</option>
              </select>
            </div>

            <button
              onClick={() => {
                setNewActionData({
                  title: '',
                  description: '',
                  source_insight_id: '',
                  supporting_evidence: '',
                  responsible_officer_name: '',
                  responsible_docket_id: dockets[0]?.id || 'roads-transport',
                  priority: 'high',
                  due_date: new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0],
                });
                setShowCreateActionModal(true);
              }}
              className="flex items-center gap-2 px-4 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs rounded-lg shadow-sm"
            >
              <Plus className="w-4 h-4" />
              Propose Executive Directive
            </button>
          </div>

          <div className="space-y-3">
            {actions.map(act => (
              <div
                key={act.id}
                className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                      {act.action_code}
                    </span>
                    <span
                      className={`text-xs font-bold px-2 py-0.5 rounded uppercase ${
                        act.priority === 'critical'
                          ? 'bg-rose-100 dark:bg-rose-950 text-rose-800 dark:text-rose-300'
                          : act.priority === 'high'
                          ? 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300'
                          : 'bg-blue-100 dark:bg-blue-950 text-blue-800 dark:text-blue-300'
                      }`}
                    >
                      {act.priority}
                    </span>
                    <span
                      className={`text-xs font-semibold px-2 py-0.5 rounded capitalize ${
                        act.status === 'completed'
                          ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300'
                          : act.status === 'approved' || act.status === 'in_progress'
                          ? 'bg-blue-100 dark:bg-blue-950 text-blue-800 dark:text-blue-300'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {act.status.replace('_', ' ')}
                    </span>
                  </div>

                  <div className="text-xs text-slate-500 flex items-center gap-2">
                    <Clock className="w-3.5 h-3.5" />
                    <span>Due: {act.due_date}</span>
                  </div>
                </div>

                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white mb-1">
                    {act.title}
                  </h3>
                  <p className="text-sm text-slate-700 dark:text-slate-300">{act.description}</p>
                </div>

                <div className="text-xs bg-slate-50 dark:bg-slate-800 p-3 rounded-lg border border-slate-100 dark:border-slate-700/60 flex flex-wrap gap-4 text-slate-600 dark:text-slate-400">
                  <div>
                    <strong>Responsible Officer:</strong> {act.responsible_officer_name}
                  </div>
                  <div>
                    <strong>Docket:</strong> {act.responsible_docket_name || act.responsible_docket_id}
                  </div>
                  {act.approved_by_user_name && (
                    <div>
                      <strong>Leadership Sign-off:</strong> {act.approved_by_user_name}
                    </div>
                  )}
                  {act.related_project_id && (
                    <div className="flex items-center gap-1.5">
                      <strong>Linked Project:</strong>
                      {onNavigate ? (
                        <button
                          type="button"
                          onClick={() => onNavigate('projects', { selectedId: act.related_project_id! })}
                          className="text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 font-mono"
                        >
                          <ExternalLink className="w-3 h-3" />
                          {act.related_project_title || act.related_project_id}
                        </button>
                      ) : (
                        <span>{act.related_project_title || act.related_project_id}</span>
                      )}
                    </div>
                  )}
                  {act.completion_notes && (
                    <div className="w-full mt-1 text-emerald-700 dark:text-emerald-400">
                      <strong>Completion Sign-off:</strong> {act.completion_notes}
                    </div>
                  )}
                </div>

                {/* Status Transitions */}
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2">
                  {act.status === 'proposed' && (
                    <button
                      onClick={() => handleUpdateActionStatus(act.id, 'approved')}
                      className="px-3 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg transition-colors"
                    >
                      Approve Directive
                    </button>
                  )}
                  {(act.status === 'approved' || act.status === 'proposed') && (
                    <button
                      onClick={() => handleUpdateActionStatus(act.id, 'in_progress')}
                      className="px-3 py-1.5 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors"
                    >
                      Mark In Progress
                    </button>
                  )}
                  {act.status !== 'completed' && (
                    <button
                      onClick={() => {
                        const notes = prompt('Enter officer completion notes / verification memo:');
                        if (notes !== null) {
                          handleUpdateActionStatus(act.id, 'completed', notes);
                        }
                      }}
                      className="px-3 py-1.5 text-xs font-bold bg-amber-500 hover:bg-amber-600 text-slate-950 rounded-lg transition-colors"
                    >
                      Sign-off Complete
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 6: KNOWLEDGE BASE */}
      {activeTab === 'knowledge' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-1">
              County Statutory Knowledge Base & Governance Advisor
            </h2>
            <p className="text-sm text-slate-500">
              Official reference documents, CIDP 2023-2027 blueprints, Annual Development Plans, and Citizen Service Delivery Charters indexed for grounded retrieval.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {knowledgeDocs.map(doc => {
              let entities: string[] = [];
              try {
                entities = JSON.parse(doc.key_entities || '[]');
              } catch {}

              return (
                <div
                  key={doc.id}
                  className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                      {doc.document_code}
                    </span>
                    <span className="text-xs px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 font-semibold uppercase">
                      {doc.indexing_status}
                    </span>
                  </div>

                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    {doc.title}
                  </h3>

                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {doc.summary}
                  </p>

                  <div className="bg-slate-50 dark:bg-slate-800 p-3 rounded-lg border border-slate-100 dark:border-slate-700/60 text-xs font-mono text-slate-700 dark:text-slate-300 whitespace-pre-line max-h-36 overflow-y-auto">
                    {doc.extracted_text}
                  </div>

                  {entities.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-2">
                      {entities.map((ent, eIdx) => (
                        <span
                          key={eIdx}
                          className="text-xs px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
                        >
                          {ent}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* MODAL: REPORT GENERATION WIZARD */}
      {showGenerateModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-xl w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-amber-500" />
                <h3 className="font-bold text-slate-900 dark:text-white">Generate Executive Performance Report</h3>
              </div>
              <button
                onClick={() => setShowGenerateModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleGenerateReport} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase mb-1">
                  Report Type
                </label>
                <select
                  value={reportFormData.report_type}
                  onChange={e => setReportFormData({ ...reportFormData, report_type: e.target.value })}
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                >
                  <option value="weekly_progress">Weekly Project Progress Report</option>
                  <option value="monthly_county">Monthly County Performance Review</option>
                  <option value="quarterly_departmental">Quarterly Departmental Performance</option>
                  <option value="daily_ops">Daily Operational Summary</option>
                  <option value="budget_performance">Budget & Expenditure Performance</option>
                  <option value="infrastructure_progress">Infrastructure & Roads Delivery</option>
                  <option value="citizen_delivery">Citizen Services & Complaints Delivery</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase mb-1">
                  Reporting Period
                </label>
                <input
                  type="text"
                  value={reportFormData.reporting_period}
                  onChange={e => setReportFormData({ ...reportFormData, reporting_period: e.target.value })}
                  placeholder="e.g. October 2026 or Q1 FY 2024/2025"
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase mb-1">
                  County Docket Filter
                </label>
                <select
                  value={reportFormData.docket_id}
                  onChange={e => setReportFormData({ ...reportFormData, docket_id: e.target.value })}
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                >
                  <option value="all">Entire County (All 10 Dockets)</option>
                  {dockets.map(d => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase mb-1">
                  Report Title (Optional)
                </label>
                <input
                  type="text"
                  value={reportFormData.title}
                  onChange={e => setReportFormData({ ...reportFormData, title: e.target.value })}
                  placeholder="Leave empty for automated standard title"
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                />
              </div>

              <div className="bg-amber-50 dark:bg-amber-950/40 p-3 rounded-lg text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2 border border-amber-200 dark:border-amber-800">
                <Info className="w-4 h-4 text-amber-500 flex-shrink-0 mt-0.5" />
                <span>
                  The report will assemble verified records from central tables and synthesize executive findings with Gemini 3.8 Flash, citing data limitations and source tables.
                </span>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowGenerateModal(false)}
                  className="px-4 py-2 text-sm text-slate-600 dark:text-slate-400 hover:text-slate-900"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={generatingReport}
                  className="px-5 py-2 bg-amber-500 hover:bg-amber-600 disabled:bg-slate-300 text-slate-950 font-bold text-sm rounded-lg shadow-sm flex items-center gap-2"
                >
                  {generatingReport && <RefreshCw className="w-4 h-4 animate-spin" />}
                  {generatingReport ? 'Synthesizing...' : 'Generate Report'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: VIEW REPORT DETAIL */}
      {selectedReport && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-4xl w-full max-h-[90vh] flex flex-col border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            {/* Header */}
            <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                    {selectedReport.report_number}
                  </span>
                  <span
                    className={`text-xs font-semibold px-2 py-0.5 rounded capitalize ${
                      selectedReport.approval_status === 'approved'
                        ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300'
                        : 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300'
                    }`}
                  >
                    {selectedReport.approval_status}
                  </span>
                </div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                  {selectedReport.title}
                </h2>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => window.print()}
                  className="p-2 text-slate-500 hover:text-slate-800 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                  title="Print Report"
                >
                  <Printer className="w-5 h-5" />
                </button>
                <button
                  onClick={() => setSelectedReport(null)}
                  className="text-slate-400 hover:text-slate-600 p-2"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Scrollable Body */}
            <div className="p-6 overflow-y-auto space-y-6">
              {/* Executive Summary */}
              <div>
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-400 mb-2">
                  1. Executive Summary
                </h3>
                <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-xl text-slate-800 dark:text-slate-200 text-sm leading-relaxed border border-slate-100 dark:border-slate-800">
                  {selectedReport.executive_summary}
                </div>
              </div>

              {/* Verified Achievements */}
              <div>
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-400 mb-2">
                  2. Verified Achievements
                </h3>
                <div className="bg-emerald-50/60 dark:bg-emerald-950/20 p-4 rounded-xl border border-emerald-200 dark:border-emerald-900">
                  <ul className="space-y-1.5 text-sm text-slate-800 dark:text-slate-200">
                    {(() => {
                      try {
                        const achs = JSON.parse(selectedReport.verified_achievements || '[]');
                        return achs.map((a: string, i: number) => (
                          <li key={i} className="flex items-start gap-2">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
                            <span>{a}</span>
                          </li>
                        ));
                      } catch {
                        return <li>No verified achievements recorded.</li>;
                      }
                    })()}
                  </ul>
                </div>
              </div>

              {/* Outstanding Activities */}
              <div>
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-400 mb-2">
                  3. Outstanding Activities & Bottlenecks
                </h3>
                <div className="bg-amber-50/60 dark:bg-amber-950/20 p-4 rounded-xl border border-amber-200 dark:border-amber-900">
                  <ul className="space-y-1.5 text-sm text-slate-800 dark:text-slate-200">
                    {(() => {
                      try {
                        const acts = JSON.parse(selectedReport.outstanding_activities || '[]');
                        return acts.map((a: string, i: number) => (
                          <li key={i} className="flex items-start gap-2">
                            <Clock className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                            <span>{a}</span>
                          </li>
                        ));
                      } catch {
                        return <li>No outstanding activities recorded.</li>;
                      }
                    })()}
                  </ul>
                </div>
              </div>

              {/* Budget & Citizen Indicators */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-slate-50 dark:bg-slate-800 p-4 rounded-xl border border-slate-200 dark:border-slate-700">
                  <strong className="text-xs uppercase text-slate-400 block mb-1">Budget Position:</strong>
                  <p className="text-sm text-slate-800 dark:text-slate-200 font-medium">
                    {selectedReport.budget_expenditure_summary || 'N/A'}
                  </p>
                </div>
                <div className="bg-slate-50 dark:bg-slate-800 p-4 rounded-xl border border-slate-200 dark:border-slate-700">
                  <strong className="text-xs uppercase text-slate-400 block mb-1">Citizen Service Delivery:</strong>
                  <p className="text-sm text-slate-800 dark:text-slate-200 font-medium">
                    {selectedReport.citizen_delivery_indicators || 'N/A'}
                  </p>
                </div>
              </div>

              {/* Recommended Actions */}
              <div>
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-400 mb-2">
                  4. Recommended Executive Actions
                </h3>
                <div className="bg-blue-50/60 dark:bg-blue-950/20 p-4 rounded-xl border border-blue-200 dark:border-blue-900">
                  <ul className="space-y-1.5 text-sm text-slate-800 dark:text-slate-200">
                    {(() => {
                      try {
                        const recs = JSON.parse(selectedReport.recommended_actions || '[]');
                        return recs.map((r: string, i: number) => (
                          <li key={i} className="flex items-start gap-2">
                            <ChevronRight className="w-4 h-4 text-blue-600 flex-shrink-0 mt-0.5" />
                            <span>{r}</span>
                          </li>
                        ));
                      } catch {
                        return <li>No recommendations recorded.</li>;
                      }
                    })()}
                  </ul>
                </div>
              </div>

              {/* Disclaimers & Audit Source */}
              <div className="bg-slate-100 dark:bg-slate-800/80 p-4 rounded-xl text-xs text-slate-500 space-y-1 border border-slate-200 dark:border-slate-700">
                <p><strong>Factual Boundary:</strong> {selectedReport.distinction_facts_vs_ai}</p>
                <p><strong>Sources & Limitations:</strong> {selectedReport.source_records_and_limitations}</p>
              </div>
            </div>

            {/* Footer with Approval Action */}
            <div className="p-5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <span className="text-xs text-slate-400">
                Prepared by: {selectedReport.created_by} · {selectedReport.reporting_period}
              </span>

              <div className="flex items-center gap-3">
                {selectedReport.approval_status !== 'approved' && (
                  <button
                    onClick={() => handleApproveReport(selectedReport.id)}
                    className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-lg transition-colors shadow-sm"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Authorize & Approve Report
                  </button>
                )}
                <button
                  onClick={() => setSelectedReport(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: CREATE ACTION ITEM */}
      {showCreateActionModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-xl w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-amber-500" />
                <h3 className="font-bold text-slate-900 dark:text-white">Propose Executive Directive / Action</h3>
              </div>
              <button
                onClick={() => setShowCreateActionModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateActionItem} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase mb-1">
                  Action Directive Title *
                </label>
                <input
                  type="text"
                  value={newActionData.title}
                  onChange={e => setNewActionData({ ...newActionData, title: e.target.value })}
                  placeholder="e.g. Conduct Joint Field Audit on Chebara-Kapsowar Road"
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase mb-1">
                  Detailed Operational Scope *
                </label>
                <textarea
                  value={newActionData.description}
                  onChange={e => setNewActionData({ ...newActionData, description: e.target.value })}
                  rows={3}
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase mb-1">
                    Responsible Officer Name *
                  </label>
                  <input
                    type="text"
                    value={newActionData.responsible_officer_name}
                    onChange={e => setNewActionData({ ...newActionData, responsible_officer_name: e.target.value })}
                    placeholder="e.g. Eng. Kipchumba Ruto"
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase mb-1">
                    Responsible Docket *
                  </label>
                  <select
                    value={newActionData.responsible_docket_id}
                    onChange={e => setNewActionData({ ...newActionData, responsible_docket_id: e.target.value })}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                  >
                    {dockets.map(d => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase mb-1">
                    Priority Level
                  </label>
                  <select
                    value={newActionData.priority}
                    onChange={e => setNewActionData({ ...newActionData, priority: e.target.value })}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                  >
                    <option value="critical">Critical</option>
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase mb-1">
                    Due Date *
                  </label>
                  <input
                    type="date"
                    value={newActionData.due_date}
                    onChange={e => setNewActionData({ ...newActionData, due_date: e.target.value })}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                    required
                  />
                </div>
              </div>

              <div className="bg-slate-50 dark:bg-slate-800 p-3 rounded-lg text-xs text-slate-500">
                <strong>Supporting Evidence:</strong> {newActionData.supporting_evidence || 'Direct Executive Assignment'}
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowCreateActionModal(false)}
                  className="px-4 py-2 text-sm text-slate-600 dark:text-slate-400 hover:text-slate-900"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-sm rounded-lg shadow-sm"
                >
                  Log Action Item
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: UPDATE RISK ALERT REVIEW */}
      {selectedRiskAlert && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="font-bold text-slate-900 dark:text-white">
                Review Project Risk Alert
              </h3>
              <button onClick={() => setSelectedRiskAlert(null)} className="text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="text-sm text-slate-700 dark:text-slate-300">
              <p className="font-semibold">{selectedRiskAlert.project_title}</p>
              <p className="text-xs text-slate-500 mt-1">Warning: {selectedRiskAlert.reason_for_warning}</p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase mb-1">
                Investigation / Review Notes
              </label>
              <textarea
                value={riskReviewNotes}
                onChange={e => setRiskReviewNotes(e.target.value)}
                rows={3}
                placeholder="Enter technical verification findings or remediation instructions..."
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
              />
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <span className="text-xs font-semibold text-slate-400 block uppercase">
                Update Status to:
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => handleReviewRiskAlert(selectedRiskAlert.id, 'investigating')}
                  className="px-3 py-2 text-xs font-semibold bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-400 rounded-lg"
                >
                  Investigating
                </button>
                <button
                  onClick={() => handleReviewRiskAlert(selectedRiskAlert.id, 'action_assigned')}
                  className="px-3 py-2 text-xs font-semibold bg-blue-500/20 text-blue-700 dark:text-blue-300 border border-blue-400 rounded-lg"
                >
                  Action Assigned
                </button>
                <button
                  onClick={() => handleReviewRiskAlert(selectedRiskAlert.id, 'resolved')}
                  className="px-3 py-2 text-xs font-semibold bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-400 rounded-lg"
                >
                  Resolved
                </button>
                <button
                  onClick={() => handleReviewRiskAlert(selectedRiskAlert.id, 'dismissed')}
                  className="px-3 py-2 text-xs font-semibold bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-lg"
                >
                  Dismiss
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
