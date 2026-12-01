import React, { useState, useEffect } from 'react';
import {
  Rocket,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Calendar,
  Users,
  Building2,
  FileCheck2,
  Download,
  RefreshCw,
  Plus,
  Filter,
  Search,
  BookOpen,
  GraduationCap,
  MessageSquare,
  ShieldAlert,
  ChevronRight,
  ExternalLink,
  ClipboardList,
  Check,
  X,
  Play
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { getStoredToken, resolveApiUrl } from '../../lib/api';

const apiFetch = (path: string, init?: RequestInit) => fetch(resolveApiUrl(path), init);
import {
  PilotSettings,
  UatTestCase,
  DefectItem,
  TrainingTrack,
  TrainingCohort,
  FeedbackSubmission,
  PilotAssessmentReport
} from '../../types';

export const PilotManagementCenter: React.FC = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<'overview' | 'uat' | 'defects' | 'training' | 'feedback' | 'assessment'>('overview');
  const [loading, setLoading] = useState(true);
  const [settings, setSettings] = useState<PilotSettings | null>(null);
  const [testCases, setTestCases] = useState<UatTestCase[]>([]);
  const [defects, setDefects] = useState<DefectItem[]>([]);
  const [tracks, setTracks] = useState<TrainingTrack[]>([]);
  const [cohorts, setCohorts] = useState<TrainingCohort[]>([]);
  const [feedbacks, setFeedbacks] = useState<FeedbackSubmission[]>([]);
  const [assessmentReport, setAssessmentReport] = useState<PilotAssessmentReport | null>(null);

  // Filters & Selected States
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [executingCase, setExecutingCase] = useState<UatTestCase | null>(null);
  const [executionResult, setExecutionResult] = useState<'pass' | 'fail' | 'blocked' | 'retest_required'>('pass');
  const [executionActual, setExecutionActual] = useState('');
  const [executionComments, setExecutionComments] = useState('');
  const [submittingExecution, setSubmittingExecution] = useState(false);

  // New Defect Modal State
  const [showDefectModal, setShowDefectModal] = useState(false);
  const [defectForm, setDefectForm] = useState({
    title: '',
    description: '',
    affected_module: 'County Projects & Infrastructure',
    steps_to_reproduce: '',
    expected_behavior: '',
    actual_behavior: '',
    severity: 'medium' as 'critical' | 'high' | 'medium' | 'low',
    priority: 'medium' as 'immediate' | 'high' | 'medium' | 'low',
    linked_test_case_id: '',
    linked_test_case_code: ''
  });

  // New Feedback State
  const [showFeedbackModal, setShowFeedbackModal] = useState(false);
  const [feedbackForm, setFeedbackForm] = useState({
    category: 'workflow_usability' as 'workflow_usability' | 'system_performance' | 'feature_gap' | 'data_accuracy' | 'user_interface',
    rating: 5,
    narrative: '',
    recommendation: '',
    sentiment: 'positive' as 'positive' | 'neutral' | 'concern' | 'critical'
  });

  const token = getStoredToken() || localStorage.getItem('emc_token');

  const fetchAllData = async () => {
    setLoading(true);
    try {
      const headers = { Authorization: `Bearer ${token}` };
      const [resSet, resUat, resDef, resTrk, resCoh, resFb, resRep] = await Promise.all([
        apiFetch('/api/pilot/settings', { headers }),
        apiFetch('/api/pilot/uat/cases', { headers }),
        apiFetch('/api/pilot/defects', { headers }),
        apiFetch('/api/pilot/training/tracks', { headers }),
        apiFetch('/api/pilot/training/cohorts', { headers }),
        apiFetch('/api/pilot/feedback', { headers }),
        apiFetch('/api/pilot/assessment-report', { headers })
      ]);

      if (resSet.ok) setSettings(await resSet.json());
      if (resUat.ok) setTestCases(await resUat.json());
      if (resDef.ok) setDefects(await resDef.json());
      if (resTrk.ok) setTracks(await resTrk.json());
      if (resCoh.ok) setCohorts(await resCoh.json());
      if (resFb.ok) setFeedbacks(await resFb.json());
      if (resRep.ok) setAssessmentReport(await resRep.json());
    } catch (err) {
      console.error('Failed to load pilot data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAllData();
  }, []);

  const handleExecuteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!executingCase) return;
    setSubmittingExecution(true);
    try {
      const res = await apiFetch(`/api/pilot/uat/cases/${executingCase.id}/execute`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          status: executionResult,
          actual_result: executionActual,
          comments: executionComments
        })
      });
      if (res.ok) {
        setExecutingCase(null);
        setExecutionActual('');
        setExecutionComments('');
        await fetchAllData();
      }
    } catch (err) {
      console.error('Execution submit error:', err);
    } finally {
      setSubmittingExecution(false);
    }
  };

  const handleDefectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch('/api/pilot/defects', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(defectForm)
      });
      if (res.ok) {
        setShowDefectModal(false);
        setDefectForm({
          title: '',
          description: '',
          affected_module: 'County Projects & Infrastructure',
          steps_to_reproduce: '',
          expected_behavior: '',
          actual_behavior: '',
          severity: 'medium',
          priority: 'medium',
          linked_test_case_id: '',
          linked_test_case_code: ''
        });
        await fetchAllData();
      }
    } catch (err) {
      console.error('Failed to submit defect:', err);
    }
  };

  const handleFeedbackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch('/api/pilot/feedback', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(feedbackForm)
      });
      if (res.ok) {
        setShowFeedbackModal(false);
        setFeedbackForm({
          category: 'workflow_usability',
          rating: 5,
          narrative: '',
          recommendation: '',
          sentiment: 'positive'
        });
        await fetchAllData();
      }
    } catch (err) {
      console.error('Failed to submit feedback:', err);
    }
  };

  const handleChecklistToggle = async (itemId: string, currentStatus: string) => {
    const nextStatus = currentStatus === 'verified' ? 'in_progress' : 'verified';
    try {
      const res = await apiFetch(`/api/pilot/checklist/${itemId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ status: nextStatus })
      });
      if (res.ok) {
        setSettings(await res.json());
      }
    } catch (err) {
      console.error('Error toggling checklist:', err);
    }
  };

  const uatCategories = Array.from(new Set(testCases.map(t => t.category)));
  const filteredTestCases = testCases.filter(t => {
    const matchCat = selectedCategory === 'all' || t.category === selectedCategory;
    const matchStat = selectedStatus === 'all' || t.status === selectedStatus;
    return matchCat && matchStat;
  });

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'pass':
      case 'verified':
      case 'completed':
        return <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[11px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"><CheckCircle2 className="w-3 h-3" /> Pass</span>;
      case 'fail':
      case 'critical':
        return <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[11px] font-semibold bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20"><AlertTriangle className="w-3 h-3" /> Fail</span>;
      case 'blocked':
        return <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[11px] font-semibold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20"><X className="w-3 h-3" /> Blocked</span>;
      case 'retest_required':
      case 'in_progress':
      case 'testing_in_progress':
        return <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[11px] font-semibold bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20"><Clock className="w-3 h-3" /> In Progress</span>;
      default:
        return <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[11px] font-semibold bg-slate-500/10 text-slate-600 dark:text-slate-400 border border-slate-500/20">Not Run</span>;
    }
  };

  if (loading && !settings) {
    return (
      <div className="flex items-center justify-center p-12 text-slate-500 gap-3">
        <RefreshCw className="w-5 h-5 animate-spin text-[#006633]" />
        <span>Loading EMC 360 Pilot Management Centre...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Banner / Header */}
      <div className="bg-[#0B1A30] border border-[#162D4E] rounded-xl p-6 text-white shadow-xl relative overflow-hidden">
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="px-2.5 py-1 rounded bg-[#006633] text-emerald-100 text-xs font-bold uppercase tracking-wider">
                Countywide Pilot
              </span>
              <span className="px-2.5 py-1 rounded bg-[#C5A059]/20 text-[#C5A059] border border-[#C5A059]/40 text-xs font-bold uppercase font-mono">
                Pilot Readiness & UAT
              </span>
              <span className="text-xs text-slate-300">
                County Executive Official Release
              </span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight">
              {(settings?.pilot_name || 'Government Pilot Management Centre').replace(/Phase\s*\d+\s*[-—:]*\s*/gi, '')}
            </h1>
            <p className="text-sm text-slate-300 mt-1 max-w-3xl">
              Controlled pre-deployment validation, User Acceptance Testing (UAT), defect remediation, and structured role-based training across all Elgeyo-Marakwet County administrative dockets.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              onClick={() => setShowFeedbackModal(true)}
              className="flex items-center gap-2 px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-100 rounded-lg text-xs font-semibold border border-slate-700 transition"
            >
              <MessageSquare className="w-4 h-4 text-[#C5A059]" />
              Submit Pilot Feedback
            </button>
            <button
              onClick={fetchAllData}
              className="flex items-center gap-2 px-3 py-2 bg-[#006633] hover:bg-[#00552b] text-white rounded-lg text-xs font-semibold shadow transition"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh Data
            </button>
          </div>
        </div>

        {/* Status Strip */}
        <div className="mt-6 pt-4 border-t border-[#162D4E] grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
          <div>
            <div className="text-slate-400">Pilot Stage:</div>
            <div className="font-semibold text-emerald-400 capitalize mt-0.5">
              {settings?.status.replace(/_/g, ' ')}
            </div>
          </div>
          <div>
            <div className="text-slate-400">Timeline:</div>
            <div className="font-semibold text-slate-200 mt-0.5">
              {settings?.start_date} → {settings?.target_completion_date}
            </div>
          </div>
          <div>
            <div className="text-slate-400">Executive Sponsor:</div>
            <div className="font-semibold text-slate-200 mt-0.5 truncate">
              {settings?.executive_sponsor}
            </div>
          </div>
          <div>
            <div className="text-slate-400">Readiness Gate:</div>
            <div className="font-semibold text-[#C5A059] mt-0.5">
              {assessmentReport?.decision_verdict === 'READY_FOR_EXPANDED_ROLLOUT' ? 'Passed (Ready)' : 'Conditional Review'}
            </div>
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex border-b border-slate-200 dark:border-slate-800 space-x-1 sm:space-x-4 overflow-x-auto">
        {[
          { id: 'overview', label: 'Pilot Overview & Checklist', icon: Rocket },
          { id: 'uat', label: `UAT Test Cases (${testCases.length})`, icon: ClipboardList },
          { id: 'defects', label: `Defect Register (${defects.length})`, icon: ShieldAlert },
          { id: 'training', label: `Training & Cohorts (${cohorts.length})`, icon: GraduationCap },
          { id: 'feedback', label: `Pilot Feedback (${feedbacks.length})`, icon: MessageSquare },
          { id: 'assessment', label: 'Readiness Assessment Report', icon: FileCheck2 }
        ].map(tab => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex items-center gap-2 py-3 px-3 text-xs sm:text-sm font-semibold border-b-2 whitespace-nowrap transition-colors ${
                isActive
                  ? 'border-[#006633] text-[#006633] dark:text-emerald-400'
                  : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-slate-300'
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: PILOT OVERVIEW & READINESS CHECKLIST */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Quick Metrics Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">UAT Pass Rate</div>
              <div className="text-2xl font-bold text-slate-900 dark:text-white mt-1">
                {assessmentReport?.uat_metrics.pass_rate_percentage || 0}%
              </div>
              <div className="text-xs text-emerald-600 dark:text-emerald-400 mt-1">
                {assessmentReport?.uat_metrics.passed} passed of {assessmentReport?.uat_metrics.total_test_cases} test cases
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">Active Defects</div>
              <div className="text-2xl font-bold text-slate-900 dark:text-white mt-1">
                {defects.filter(d => ['open', 'in_progress', 'assigned'].includes(d.status)).length}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                {defects.filter(d => d.severity === 'critical' && d.status !== 'closed').length} critical blockers
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">Staff Trained & Certified</div>
              <div className="text-2xl font-bold text-slate-900 dark:text-white mt-1">
                {assessmentReport?.training_metrics.certified_participants} / {assessmentReport?.training_metrics.total_enrolled}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                Across 5 role-based curriculum tracks
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
              <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">Pilot User Rating</div>
              <div className="text-2xl font-bold text-[#C5A059] mt-1">
                {assessmentReport?.user_feedback_summary.average_rating} / 5.0
              </div>
              <div className="text-xs text-slate-500 mt-1">
                From {assessmentReport?.user_feedback_summary.total_submissions} officer reviews
              </div>
            </div>
          </div>

          {/* Scope Summary & Participating Units */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-4">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
                <Building2 className="w-4 h-4 text-[#006633]" />
                Pilot Scope & Participating County Dockets
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {settings?.scope_summary}
              </p>

              <div>
                <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-200 mb-2">
                  Active Pilot Dockets ({settings?.participating_dockets.length}):
                </h4>
                <div className="flex flex-wrap gap-1.5">
                  {settings?.participating_dockets.map((d, i) => (
                    <span key={i} className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs rounded-md border border-slate-200 dark:border-slate-700">
                      {d}
                    </span>
                  ))}
                </div>
              </div>

              <div>
                <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-200 mb-2">
                  Assigned Pilot Coordinators:
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {settings?.assigned_coordinators.map((c, i) => (
                    <div key={i} className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-lg border border-slate-200 dark:border-slate-700 text-xs space-y-1">
                      <div className="font-bold text-slate-900 dark:text-white">{c.name}</div>
                      <div className="text-slate-500 dark:text-slate-400">{c.role_title}</div>
                      <div className="text-[11px] text-[#006633] dark:text-emerald-400">{c.email}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Sub-County Deployment Reach */}
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-4">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
                <Users className="w-4 h-4 text-[#006633]" />
                Sub-County Pilot Reach
              </h3>
              <p className="text-xs text-slate-500">
                Covers all four sub-counties of Elgeyo-Marakwet for representative urban, highland, and valley pilot testing.
              </p>
              <div className="space-y-2">
                {[
                  { name: 'Keiyo North', hq: 'Iten Municipality', status: 'Active (HQ & Field Desks)' },
                  { name: 'Keiyo South', hq: 'Chepkorio', status: 'Active (Agriculture & Roads)' },
                  { name: 'Marakwet West', hq: 'Kapsowar', status: 'Active (Health & Water Desks)' },
                  { name: 'Marakwet East', hq: 'Chesoi', status: 'Active (Irrigation & Field)' }
                ].map((sc, i) => (
                  <div key={i} className="p-2.5 rounded-lg border border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-bold text-slate-800 dark:text-slate-200">{sc.name}</div>
                      <div className="text-[11px] text-slate-400">{sc.hq}</div>
                    </div>
                    <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                      {sc.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Operational Readiness Checklist */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
                  <FileCheck2 className="w-4 h-4 text-[#006633]" />
                  Pilot Operational Readiness Checklist
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Empirical readiness gates that must be satisfied before government sign-off. Click checkmark to update status.
                </p>
              </div>
              <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                {settings?.readiness_checklist.filter(c => c.status === 'verified').length} / {settings?.readiness_checklist.length} Verified
              </div>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {settings?.readiness_checklist.map((item) => (
                <div key={item.id} className="py-3 flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <button
                      onClick={() => handleChecklistToggle(item.id, item.status)}
                      className={`mt-0.5 w-5 h-5 rounded flex items-center justify-center transition ${
                        item.status === 'verified'
                          ? 'bg-emerald-600 text-white'
                          : 'border border-slate-300 dark:border-slate-600 hover:border-emerald-500 text-transparent'
                      }`}
                      title="Click to toggle verified status"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <div>
                      <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                        {item.item}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        Category: <span className="font-medium text-slate-700 dark:text-slate-300">{item.category}</span> | Owner: <span className="font-medium">{item.owner}</span>
                      </div>
                      {item.notes && (
                        <div className="text-[11px] text-slate-600 dark:text-slate-400 italic mt-1 bg-slate-50 dark:bg-slate-800/50 p-1.5 rounded">
                          {item.notes}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="shrink-0">
                    {getStatusBadge(item.status)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: USER ACCEPTANCE TESTING (UAT) */}
      {activeTab === 'uat' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                User Acceptance Testing (UAT) Register
              </h2>
              <p className="text-xs text-slate-500">
                12 statutory & functional categories. Every test case requires manual tester verification with concrete evidence.
              </p>
            </div>

            {/* Filter controls */}
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200"
              >
                <option value="all">All Categories ({uatCategories.length})</option>
                {uatCategories.map((c, i) => (
                  <option key={i} value={c}>{c}</option>
                ))}
              </select>

              <select
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
                className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200"
              >
                <option value="all">All Statuses</option>
                <option value="pass">Pass</option>
                <option value="fail">Fail</option>
                <option value="blocked">Blocked</option>
                <option value="retest_required">Retest Required</option>
                <option value="not_run">Not Run</option>
              </select>
            </div>
          </div>

          {/* Test Case Cards */}
          <div className="space-y-4">
            {filteredTestCases.map((tc) => (
              <div
                key={tc.id}
                className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700">
                      {tc.test_case_code}
                    </span>
                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                      {tc.category}
                    </span>
                    <span className="text-xs text-slate-400">•</span>
                    <span className="text-xs text-slate-500">
                      {tc.module}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-semibold uppercase px-2 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400">
                      {tc.severity} / {tc.priority}
                    </span>
                    {getStatusBadge(tc.status)}
                  </div>
                </div>

                <div>
                  <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                    Objective: {tc.objective}
                  </h3>
                  <div className="text-[11px] text-slate-500 mt-1">
                    <strong>Preconditions:</strong> {tc.preconditions}
                  </div>
                </div>

                <div className="bg-slate-50 dark:bg-slate-800/40 p-3 rounded-lg text-xs space-y-1.5">
                  <div className="font-semibold text-slate-700 dark:text-slate-300 text-[11px] uppercase tracking-wider">
                    Step-by-Step Instructions:
                  </div>
                  <ol className="list-decimal list-inside space-y-1 text-slate-600 dark:text-slate-300 text-[11px]">
                    {tc.steps.map((st, i) => (
                      <li key={i}>{st}</li>
                    ))}
                  </ol>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div className="p-2.5 rounded bg-blue-50/50 dark:bg-blue-950/20 border border-blue-200/50 dark:border-blue-900/40">
                    <div className="font-semibold text-blue-900 dark:text-blue-300 text-[11px]">Expected Result:</div>
                    <div className="text-slate-700 dark:text-slate-300 mt-0.5 text-[11px]">{tc.expected_result}</div>
                  </div>
                  <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                    <div className="font-semibold text-slate-800 dark:text-slate-200 text-[11px]">Actual Result:</div>
                    <div className="text-slate-600 dark:text-slate-400 mt-0.5 text-[11px]">
                      {tc.actual_result || 'Pending execution run by assigned tester.'}
                    </div>
                  </div>
                </div>

                <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs border-t border-slate-100 dark:border-slate-800">
                  <div className="text-[11px] text-slate-400">
                    {tc.assigned_tester_name ? (
                      <span>Tester: <strong className="text-slate-700 dark:text-slate-300">{tc.assigned_tester_name}</strong> {tc.execution_date && `(${tc.execution_date})`}</span>
                    ) : (
                      <span>Unassigned</span>
                    )}
                    {tc.comments && <span className="ml-2 italic text-slate-500">— {tc.comments}</span>}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => {
                        setExecutingCase(tc);
                        setExecutionResult(tc.status === 'not_run' ? 'pass' : tc.status);
                        setExecutionActual(tc.actual_result || '');
                      }}
                      className="px-3 py-1.5 bg-[#006633] hover:bg-[#00552b] text-white rounded text-xs font-semibold flex items-center gap-1.5 transition"
                    >
                      <Play className="w-3 h-3" />
                      Record Test Result
                    </button>
                    <button
                      onClick={() => {
                        setDefectForm(prev => ({
                          ...prev,
                          linked_test_case_id: tc.id,
                          linked_test_case_code: tc.test_case_code,
                          affected_module: tc.module
                        }));
                        setShowDefectModal(true);
                      }}
                      className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded text-xs font-semibold border border-slate-200 dark:border-slate-700 transition"
                    >
                      Log Linked Defect
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: DEFECT AND ISSUE MANAGEMENT */}
      {activeTab === 'defects' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Pilot Defect & Remediation Register
              </h2>
              <p className="text-xs text-slate-500">
                Track bugs, usability bottlenecks, and integration defects discovered during government pilot testing.
              </p>
            </div>

            <button
              onClick={() => setShowDefectModal(true)}
              className="flex items-center gap-2 px-3.5 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-xs font-semibold transition"
            >
              <Plus className="w-4 h-4" />
              Report New Defect
            </button>
          </div>

          <div className="space-y-4">
            {defects.map((def) => (
              <div
                key={def.id}
                className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20">
                      {def.issue_number}
                    </span>
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      {def.title}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`text-[11px] font-semibold uppercase px-2 py-0.5 rounded ${
                      def.severity === 'critical'
                        ? 'bg-red-500/20 text-red-600 dark:text-red-400'
                        : 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                    }`}>
                      {def.severity}
                    </span>
                    <span className="text-[11px] font-semibold capitalize px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                      {def.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {def.description}
                </p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs bg-slate-50 dark:bg-slate-800/40 p-3 rounded-lg">
                  <div>
                    <div className="font-semibold text-slate-700 dark:text-slate-300 text-[11px]">Steps to Reproduce:</div>
                    <div className="text-slate-600 dark:text-slate-400 text-[11px] mt-0.5">{def.steps_to_reproduce}</div>
                  </div>
                  <div>
                    <div className="font-semibold text-slate-700 dark:text-slate-300 text-[11px]">Expected vs Actual:</div>
                    <div className="text-slate-600 dark:text-slate-400 text-[11px] mt-0.5">
                      <strong>Expected:</strong> {def.expected_behavior}
                    </div>
                    <div className="text-slate-600 dark:text-slate-400 text-[11px] mt-0.5">
                      <strong>Actual:</strong> {def.actual_behavior}
                    </div>
                  </div>
                </div>

                {def.resolution_notes && (
                  <div className="p-2.5 rounded bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900 text-xs">
                    <span className="font-semibold text-emerald-800 dark:text-emerald-300 text-[11px]">Remediation Action: </span>
                    <span className="text-emerald-700 dark:text-emerald-400 text-[11px]">{def.resolution_notes}</span>
                  </div>
                )}

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-400">
                  <div>
                    Reported by <strong className="text-slate-600 dark:text-slate-300">{def.reporter_name}</strong> ({def.reporter_role})
                    {def.linked_test_case_code && (
                      <span className="ml-2 font-mono text-blue-600 dark:text-blue-400">Linked: {def.linked_test_case_code}</span>
                    )}
                  </div>
                  <div>
                    Assigned: <strong className="text-slate-600 dark:text-slate-300">{def.assigned_developer || 'Unassigned'}</strong>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: TRAINING & USER READINESS */}
      {activeTab === 'training' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                County Government Training Tracks & Pilot Cohorts
              </h2>
              <p className="text-xs text-slate-500">
                Structured curriculum designed for the 5 key county staff groups across executive, operational, and frontline cadres.
              </p>
            </div>
          </div>

          {/* Curriculum Tracks */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {tracks.map((tr) => (
              <div
                key={tr.id}
                className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-3 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                      {tr.track_code}
                    </span>
                    <span className="text-xs text-slate-400 font-medium">
                      {tr.duration_hours} Hours
                    </span>
                  </div>

                  <h3 className="text-sm font-bold text-slate-900 dark:text-white mt-2">
                    {tr.title}
                  </h3>
                  <div className="text-[11px] font-semibold text-[#006633] dark:text-emerald-400 mt-0.5">
                    Target: {tr.target_audience}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-2 line-clamp-3">
                    {tr.description}
                  </p>

                  <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                    <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Curriculum Modules:
                    </div>
                    <ul className="text-[11px] text-slate-500 space-y-1 list-disc list-inside">
                      {tr.modules.map((m, i) => (
                        <li key={i} className="truncate">{m.title}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                  <span className="text-[11px] text-slate-400">Certification Available</span>
                  <span className="text-xs font-bold text-[#006633] dark:text-emerald-400">Practical Assessment</span>
                </div>
              </div>
            ))}
          </div>

          {/* Active Cohorts & Participants */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
              <Users className="w-4 h-4 text-[#006633]" />
              Scheduled Training Cohorts & Participant Roster
            </h3>

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {cohorts.map((coh) => (
                <div key={coh.id} className="py-4 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                        {coh.cohort_name}
                      </h4>
                      <div className="text-xs text-slate-500">
                        {coh.track_title} • Instructor: <strong className="text-slate-700 dark:text-slate-300">{coh.instructor_name}</strong>
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        Venue: {coh.venue_or_link} | Dates: {coh.start_date} → {coh.end_date}
                      </div>
                    </div>
                    <div>
                      {getStatusBadge(coh.status)}
                    </div>
                  </div>

                  <div className="bg-slate-50 dark:bg-slate-800/50 rounded-lg p-3">
                    <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                      Enrolled County Participants ({coh.enrolled_participants.length}):
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {coh.enrolled_participants.map((p, i) => (
                        <div key={i} className="p-2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs flex items-center justify-between">
                          <div>
                            <div className="font-bold text-slate-800 dark:text-slate-200">{p.full_name}</div>
                            <div className="text-[10px] text-slate-400">{p.designation}</div>
                          </div>
                          <div className="text-right">
                            {p.certified ? (
                              <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">Certified ({p.assessment_score}%)</span>
                            ) : (
                              <span className="text-[10px] text-amber-500 font-medium">In Progress</span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: PILOT FEEDBACK & SURFACED INSIGHTS */}
      {activeTab === 'feedback' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Pilot User Feedback & Departmental Evaluations
              </h2>
              <p className="text-xs text-slate-500">
                Direct feedback from participating CECMs, Chief Officers, accountants, and field officers.
              </p>
            </div>

            <button
              onClick={() => setShowFeedbackModal(true)}
              className="flex items-center gap-2 px-3.5 py-2 bg-[#006633] hover:bg-[#00552b] text-white rounded-lg text-xs font-semibold transition"
            >
              <Plus className="w-4 h-4" />
              Submit Feedback
            </button>
          </div>

          <div className="space-y-4">
            {feedbacks.map((fb) => (
              <div
                key={fb.id}
                className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                  <div>
                    <span className="font-mono text-xs font-bold text-slate-400 mr-2">
                      {fb.feedback_number}
                    </span>
                    <strong className="text-xs text-slate-800 dark:text-slate-200">
                      {fb.user_name}
                    </strong>
                    <span className="text-xs text-slate-400"> — {fb.role_title} ({fb.department})</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-[#C5A059]">
                      {'★'.repeat(fb.rating)}{'☆'.repeat(5 - fb.rating)}
                    </span>
                    <span className="text-[11px] font-semibold uppercase px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                      {fb.category.replace(/_/g, ' ')}
                    </span>
                  </div>
                </div>

                <div className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                  "{fb.narrative}"
                </div>

                {fb.recommendation && (
                  <div className="text-xs p-2.5 rounded bg-slate-50 dark:bg-slate-800/40 text-slate-600 dark:text-slate-400">
                    <strong>Recommendation:</strong> {fb.recommendation}
                  </div>
                )}

                {fb.admin_response && (
                  <div className="text-xs p-2.5 rounded bg-blue-50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-900 text-blue-900 dark:text-blue-300">
                    <strong>Admin Response:</strong> {fb.admin_response}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 6: FINAL PILOT ASSESSMENT REPORT */}
      {activeTab === 'assessment' && assessmentReport && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-[#006633] dark:text-emerald-400">
                County Executive Briefing
              </div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white mt-1">
                Final Government Pilot Assessment & Rollout Readiness Report
              </h2>
              <div className="text-xs text-slate-500 mt-0.5">
                Generated: {new Date(assessmentReport.report_generated_at).toLocaleString()} • Sponsor: {assessmentReport.executive_sponsor}
              </div>
            </div>

            <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-right">
              <div className="text-[11px] text-slate-500 dark:text-slate-400 uppercase font-semibold">Decision Verdict</div>
              <div className="text-sm font-bold text-emerald-600 dark:text-emerald-400">
                {assessmentReport.decision_verdict.replace(/_/g, ' ')}
              </div>
            </div>
          </div>

          {/* Metric Grids */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
            <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-lg">
              <div className="text-slate-400">Total UAT Test Cases</div>
              <div className="text-lg font-bold text-slate-900 dark:text-white mt-1">
                {assessmentReport.uat_metrics.total_test_cases}
              </div>
              <div className="text-emerald-600 text-[11px]">
                {assessmentReport.uat_metrics.passed} Passed ({assessmentReport.uat_metrics.pass_rate_percentage}%)
              </div>
            </div>

            <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-lg">
              <div className="text-slate-400">Critical Open Defects</div>
              <div className="text-lg font-bold text-red-600 mt-1">
                {assessmentReport.defect_metrics.critical_open}
              </div>
              <div className="text-slate-500 text-[11px]">
                {assessmentReport.defect_metrics.fixed_or_verified} Fixed / Remediated
              </div>
            </div>

            <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-lg">
              <div className="text-slate-400">Staff Certification Rate</div>
              <div className="text-lg font-bold text-[#C5A059] mt-1">
                {assessmentReport.training_metrics.certification_rate}%
              </div>
              <div className="text-slate-500 text-[11px]">
                {assessmentReport.training_metrics.certified_participants} of {assessmentReport.training_metrics.total_enrolled} enrolled
              </div>
            </div>

            <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-lg">
              <div className="text-slate-400">Checklist Verified</div>
              <div className="text-lg font-bold text-slate-900 dark:text-white mt-1">
                {assessmentReport.checklist_metrics.verified} / {assessmentReport.checklist_metrics.total_items}
              </div>
              <div className="text-emerald-600 text-[11px]">
                Core Architecture Ready
              </div>
            </div>
          </div>

          {/* Recommendations & Empirical Evidence */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
              Executive Findings & Rollout Recommendations
            </h3>
            <div className="space-y-2">
              {assessmentReport.recommendations.map((rec, i) => (
                <div key={i} className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/40 p-3 rounded-lg">
                  <CheckCircle2 className="w-4 h-4 text-[#006633] shrink-0 mt-0.5" />
                  <span>{rec}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500">
            Certified pursuant to Elgeyo-Marakwet County Government ICT Standards and Kenyan Public Finance Management Act (PFMA 2012) framework.
          </div>
        </div>
      )}

      {/* MODAL 1: RECORD UAT EXECUTION */}
      {executingCase && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <span className="font-mono text-xs font-bold text-slate-400">{executingCase.test_case_code}</span>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">Record UAT Execution Result</h3>
              </div>
              <button onClick={() => setExecutingCase(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleExecuteSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Execution Status</label>
                <select
                  value={executionResult}
                  onChange={(e) => setExecutionResult(e.target.value as any)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  <option value="pass">Pass — Requirement Verified</option>
                  <option value="fail">Fail — Behavior Failed Expected Outcome</option>
                  <option value="blocked">Blocked — Preconditions Not Met</option>
                  <option value="retest_required">Retest Required</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Actual Observed Result *</label>
                <textarea
                  required
                  rows={3}
                  value={executionActual}
                  onChange={(e) => setExecutionActual(e.target.value)}
                  placeholder="Describe observed behavior, response times, and verification evidence..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Tester Comments / Observations</label>
                <input
                  type="text"
                  value={executionComments}
                  onChange={(e) => setExecutionComments(e.target.value)}
                  placeholder="Optional reference notes or attachment link..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setExecutingCase(null)}
                  className="px-4 py-2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-lg font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingExecution}
                  className="px-4 py-2 bg-[#006633] text-white rounded-lg font-semibold hover:bg-[#00552b] transition"
                >
                  {submittingExecution ? 'Saving...' : 'Save Result'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: LOG DEFECT */}
      {showDefectModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-lg w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Log Defect / Issue</h3>
              <button onClick={() => setShowDefectModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleDefectSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Issue Title *</label>
                <input
                  required
                  type="text"
                  value={defectForm.title}
                  onChange={(e) => setDefectForm(prev => ({ ...prev, title: e.target.value }))}
                  placeholder="Brief summary of the issue..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Severity</label>
                  <select
                    value={defectForm.severity}
                    onChange={(e) => setDefectForm(prev => ({ ...prev, severity: e.target.value as any }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  >
                    <option value="critical">Critical (Blocker)</option>
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Priority</label>
                  <select
                    value={defectForm.priority}
                    onChange={(e) => setDefectForm(prev => ({ ...prev, priority: e.target.value as any }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  >
                    <option value="immediate">Immediate</option>
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Detailed Description *</label>
                <textarea
                  required
                  rows={2}
                  value={defectForm.description}
                  onChange={(e) => setDefectForm(prev => ({ ...prev, description: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Steps to Reproduce *</label>
                <textarea
                  required
                  rows={2}
                  value={defectForm.steps_to_reproduce}
                  onChange={(e) => setDefectForm(prev => ({ ...prev, steps_to_reproduce: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Expected Behavior</label>
                  <input
                    type="text"
                    value={defectForm.expected_behavior}
                    onChange={(e) => setDefectForm(prev => ({ ...prev, expected_behavior: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Actual Behavior</label>
                  <input
                    type="text"
                    value={defectForm.actual_behavior}
                    onChange={(e) => setDefectForm(prev => ({ ...prev, actual_behavior: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowDefectModal(false)}
                  className="px-4 py-2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-lg font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-red-600 text-white rounded-lg font-semibold hover:bg-red-700 transition"
                >
                  Submit Defect
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: SUBMIT FEEDBACK */}
      {showFeedbackModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Submit Pilot Evaluation & Feedback</h3>
              <button onClick={() => setShowFeedbackModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleFeedbackSubmit} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Feedback Category</label>
                  <select
                    value={feedbackForm.category}
                    onChange={(e) => setFeedbackForm(prev => ({ ...prev, category: e.target.value as any }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  >
                    <option value="workflow_usability">Workflow Usability</option>
                    <option value="system_performance">System Performance</option>
                    <option value="feature_gap">Feature Gap</option>
                    <option value="data_accuracy">Data Accuracy</option>
                    <option value="user_interface">User Interface</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Rating (1 to 5 Stars)</label>
                  <select
                    value={feedbackForm.rating}
                    onChange={(e) => setFeedbackForm(prev => ({ ...prev, rating: parseInt(e.target.value, 10) }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  >
                    <option value={5}>★★★★★ (5 - Excellent)</option>
                    <option value={4}>★★★★☆ (4 - Good)</option>
                    <option value={3}>★★★☆☆ (3 - Adequate)</option>
                    <option value={2}>★★☆☆☆ (2 - Needs Improvement)</option>
                    <option value={1}>★☆☆☆☆ (1 - Poor)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Your Evaluation / Observations *</label>
                <textarea
                  required
                  rows={3}
                  value={feedbackForm.narrative}
                  onChange={(e) => setFeedbackForm(prev => ({ ...prev, narrative: e.target.value }))}
                  placeholder="Provide your experience operating the module in your department..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Concrete Recommendations for Improvement</label>
                <textarea
                  rows={2}
                  value={feedbackForm.recommendation}
                  onChange={(e) => setFeedbackForm(prev => ({ ...prev, recommendation: e.target.value }))}
                  placeholder="Suggestions or workflow adjustments..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowFeedbackModal(false)}
                  className="px-4 py-2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-lg font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#006633] text-white rounded-lg font-semibold hover:bg-[#00552b] transition"
                >
                  Submit Evaluation
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
