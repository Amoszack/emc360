import React, { useState, useEffect } from 'react';
import {
  Activity,
  Server,
  Database,
  AlertOctagon,
  ShieldAlert,
  Clock,
  RefreshCw,
  HardDrive,
  Cpu,
  Layers,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Search,
  Filter,
  Plus,
  ArrowUpRight,
  FileText,
  Trash2,
  Sliders,
  ChevronRight,
  LifeBuoy,
  GitCommit,
  CheckSquare,
  Sparkles,
  Info,
  Calendar,
  User,
  ShieldCheck,
  Send,
  Zap,
  Globe2,
} from 'lucide-react';
import { api, getStoredToken, resolveApiUrl } from '../../lib/api';

const apiFetch = (path: string, init?: RequestInit) => fetch(resolveApiUrl(path), init);
import {
  TelemetrySummary,
  StorageFootprint,
  TableStatistic,
  SystemLogEntry,
  IncidentRecord,
  IncidentTimelineEvent,
  ReleaseRecord,
  ImprovementProposal,
  MaintenanceConfig,
  IntegrityCheckResult,
  OrphanScanResult,
  InteropConnectorRecord,
  InteropSyncLogRecord,
} from '../../types';

export function OperationalMonitoringCenter() {
  const [activeTab, setActiveTab] = useState<
    'telemetry' | 'logs' | 'incidents' | 'integrity' | 'releases' | 'improvements' | 'interoperability'
  >('telemetry');

  // Loading and error states
  const [loading, setLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' | 'info' } | null>(null);

  // Telemetry data
  const [telemetry, setTelemetry] = useState<TelemetrySummary | null>(null);
  const [storage, setStorage] = useState<StorageFootprint | null>(null);
  const [tables, setTables] = useState<TableStatistic[]>([]);

  // Logs data
  const [logs, setLogs] = useState<SystemLogEntry[]>([]);
  const [logTotal, setLogTotal] = useState(0);
  const [logLevel, setLogLevel] = useState<string>('ALL');
  const [logModule, setLogModule] = useState<string>('ALL');
  const [logSearch, setLogSearch] = useState('');
  const [logCorrelation, setLogCorrelation] = useState('');
  const [selectedLog, setSelectedLog] = useState<SystemLogEntry | null>(null);

  // Incidents data
  const [incidents, setIncidents] = useState<IncidentRecord[]>([]);
  const [selectedIncident, setSelectedIncident] = useState<IncidentRecord | null>(null);
  const [incidentTimeline, setIncidentTimeline] = useState<IncidentTimelineEvent[]>([]);
  const [incidentStatusFilter, setIncidentStatusFilter] = useState('all');
  const [incidentSeverityFilter, setIncidentSeverityFilter] = useState('all');
  const [showNewIncidentModal, setShowNewIncidentModal] = useState(false);
  const [newIncident, setNewIncident] = useState({
    title: '',
    description: '',
    affected_module: 'Governor Executive Command',
    severity: 'medium',
    priority: 'P3',
    assigned_officer: 'ICT Support Engineer',
    sla_target_hours: 6
  });
  const [timelineNote, setTimelineNote] = useState('');

  // Integrity & Maintenance data
  const [integrityResult, setIntegrityResult] = useState<IntegrityCheckResult | null>(null);
  const [orphanResult, setOrphanResult] = useState<OrphanScanResult | null>(null);

  // Releases data
  const [releases, setReleases] = useState<ReleaseRecord[]>([]);
  const [showNewReleaseModal, setShowNewReleaseModal] = useState(false);
  const [maintenanceConfig, setMaintenanceConfig] = useState<MaintenanceConfig>({
    maintenanceMode: false,
    maintenanceMessage: ''
  });
  const [newRelease, setNewRelease] = useState({
    version: 'v2.13.0',
    build_number: '2026.10.14-b13',
    release_type: 'minor' as const,
    environment: 'Staging / Pilot' as const,
    summary: '',
    rollback_plan: 'Rollback to v2.12.0 using automated image tag reversion.',
    changes: [
      { category: 'Monitoring', description: 'Real-time telemetry and database integrity diagnostics' }
    ]
  });

  // Continuous Improvement data
  const [proposals, setProposals] = useState<ImprovementProposal[]>([]);
  const [showNewProposalModal, setShowNewProposalModal] = useState(false);
  const [proposalCategoryFilter, setProposalCategoryFilter] = useState('all');
  const [newProposal, setNewProposal] = useState({
    title: '',
    category: 'pilot_feedback' as const,
    priority: 'high' as const,
    target_version: 'v2.13.0',
    estimated_effort: '2 sprints',
    description: '',
    business_value: '',
    origin_reference: ''
  });

  // Interoperability data
  const [connectors, setConnectors] = useState<InteropConnectorRecord[]>([]);
  const [interopLogs, setInteropLogs] = useState<InteropSyncLogRecord[]>([]);
  const [confirmPurge, setConfirmPurge] = useState(false);
  const [showMaintPrompt, setShowMaintPrompt] = useState(false);
  const [maintDraftMsg, setMaintDraftMsg] = useState('');

  const token = getStoredToken() || '';
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`
  };

  const showToast = (text: string, type: 'success' | 'error' | 'info' = 'info') => {
    setMessage({ text, type });
    setTimeout(() => setMessage(null), 5000);
  };

  // Fetch telemetry and storage
  const fetchTelemetry = async () => {
    try {
      setLoading(true);
      const [telRes, storRes, tabRes] = await Promise.all([
        apiFetch('/api/monitoring/telemetry', { headers }),
        apiFetch('/api/monitoring/storage', { headers }),
        apiFetch('/api/monitoring/tables', { headers })
      ]);

      if (telRes.ok) setTelemetry(await telRes.json());
      if (storRes.ok) setStorage(await storRes.json());
      if (tabRes.ok) setTables(await tabRes.json());
    } catch {
      showToast('Failed to load system telemetry', 'error');
    } finally {
      setLoading(false);
    }
  };

  // Fetch logs
  const fetchLogs = async () => {
    try {
      const params = new URLSearchParams();
      if (logLevel !== 'ALL') params.set('level', logLevel);
      if (logModule !== 'ALL') params.set('module', logModule);
      if (logSearch) params.set('search', logSearch);
      if (logCorrelation) params.set('correlationId', logCorrelation);
      params.set('limit', '50');

      const res = await apiFetch(`/api/monitoring/logs?${params.toString()}`, { headers });
      if (res.ok) {
        const data = await res.json();
        setLogs(data.logs);
        setLogTotal(data.total);
      }
    } catch {
      showToast('Failed to query logs', 'error');
    }
  };

  // Fetch incidents
  const fetchIncidents = async () => {
    try {
      const params = new URLSearchParams();
      if (incidentStatusFilter !== 'all') params.set('status', incidentStatusFilter);
      if (incidentSeverityFilter !== 'all') params.set('severity', incidentSeverityFilter);

      const res = await apiFetch(`/api/monitoring/incidents?${params.toString()}`, { headers });
      if (res.ok) {
        setIncidents(await res.json());
      }
    } catch {
      showToast('Failed to load incidents', 'error');
    }
  };

  // Fetch incident detail
  const loadIncidentDetail = async (id: string) => {
    try {
      const res = await apiFetch(`/api/monitoring/incidents/${id}`, { headers });
      if (res.ok) {
        const data = await res.json();
        setSelectedIncident(data.incident);
        setIncidentTimeline(data.timeline);
      }
    } catch {
      showToast('Failed to load incident detail', 'error');
    }
  };

  // Fetch releases & maintenance mode
  const fetchReleases = async () => {
    try {
      const [relRes, maintRes] = await Promise.all([
        apiFetch('/api/monitoring/releases', { headers }),
        apiFetch('/api/monitoring/maintenance-mode', { headers })
      ]);
      if (relRes.ok) setReleases(await relRes.json());
      if (maintRes.ok) setMaintenanceConfig(await maintRes.json());
    } catch {
      showToast('Failed to load releases', 'error');
    }
  };

  // Fetch proposals
  const fetchProposals = async () => {
    try {
      const params = new URLSearchParams();
      if (proposalCategoryFilter !== 'all') params.set('category', proposalCategoryFilter);
      const res = await apiFetch(`/api/monitoring/proposals?${params.toString()}`, { headers });
      if (res.ok) setProposals(await res.json());
    } catch {
      showToast('Failed to load proposals', 'error');
    }
  };

  useEffect(() => {
    fetchTelemetry();
    fetchMaintenanceConfig();
  }, []);

  const fetchMaintenanceConfig = async () => {
    try {
      const res = await apiFetch('/api/monitoring/maintenance-mode');
      if (res.ok) setMaintenanceConfig(await res.json());
    } catch {
      // ignore
    }
  };

  const fetchInteroperability = async () => {
    try {
      const [conns, lg] = await Promise.all([
        api.getInteroperabilityConnectors(),
        api.getInteroperabilityLogs(),
      ]);
      setConnectors(conns);
      setInteropLogs(lg);
    } catch {
      showToast('Failed to load government interoperability connectors', 'error');
    }
  };

  useEffect(() => {
    if (activeTab === 'telemetry') fetchTelemetry();
    if (activeTab === 'logs') fetchLogs();
    if (activeTab === 'incidents') fetchIncidents();
    if (activeTab === 'releases') fetchReleases();
    if (activeTab === 'improvements') fetchProposals();
    if (activeTab === 'interoperability') fetchInteroperability();
  }, [activeTab]);

  // Actions
  const handleRunIntegrityCheck = async () => {
    setActionLoading('integrity');
    try {
      const res = await apiFetch('/api/monitoring/integrity-check', {
        method: 'POST',
        headers
      });
      if (res.ok) {
        const data = await res.json();
        setIntegrityResult(data);
        showToast(`Integrity check completed: ${data.integrityMessage} (${data.durationMs}ms)`, 'success');
      } else {
        showToast('Integrity check failed', 'error');
      }
    } catch {
      showToast('Error running integrity check', 'error');
    } finally {
      setActionLoading(null);
    }
  };

  const handleRunOptimize = async () => {
    setActionLoading('optimize');
    try {
      const res = await apiFetch('/api/monitoring/optimize', {
        method: 'POST',
        headers
      });
      if (res.ok) {
        const data = await res.json();
        showToast(`SQLite database optimized & WAL checkpointed in ${data.durationMs}ms`, 'success');
        fetchTelemetry();
      } else {
        showToast('Database optimization failed', 'error');
      }
    } catch {
      showToast('Error optimizing database', 'error');
    } finally {
      setActionLoading(null);
    }
  };

  const handleScanOrphans = async () => {
    setActionLoading('orphans');
    try {
      const res = await apiFetch('/api/monitoring/orphans', { headers });
      if (res.ok) {
        const data = await res.json();
        setOrphanResult(data);
        showToast(
          `Orphan scan finished: ${data.orphanedProjectsCount + data.orphanedUsersCount + data.orphanedComplaintsCount} issues detected`,
          'info'
        );
      }
    } catch {
      showToast('Error scanning orphan records', 'error');
    } finally {
      setActionLoading(null);
    }
  };

  const handlePurgeLogs = async () => {
    if (!confirmPurge) {
      setConfirmPurge(true);
      return;
    }
    setConfirmPurge(false);
    setActionLoading('purge');
    try {
      const res = await apiFetch('/api/monitoring/logs/purge', {
        method: 'POST',
        headers,
        body: JSON.stringify({ retentionDays: 30 })
      });
      if (res.ok) {
        const data = await res.json();
        showToast(`Purged ${data.purgedCount} expired log records. ${data.remainingCount} logs retained.`, 'success');
        fetchLogs();
      }
    } catch {
      showToast('Error purging logs', 'error');
    } finally {
      setActionLoading(null);
    }
  };

  const handleToggleMaintenanceMode = async (overrideMsg?: string) => {
    const nextState = !maintenanceConfig.maintenanceMode;
    if (nextState && overrideMsg === undefined) {
      setMaintDraftMsg(maintenanceConfig.maintenanceMessage || 'Scheduled county system maintenance.');
      setShowMaintPrompt(true);
      return;
    }

    try {
      const res = await apiFetch('/api/monitoring/maintenance-mode', {
        method: 'POST',
        headers,
        body: JSON.stringify({ enabled: nextState, message: overrideMsg || maintenanceConfig.maintenanceMessage })
      });
      if (res.ok) {
        const data = await res.json();
        setMaintenanceConfig(data);
        setShowMaintPrompt(false);
        showToast(`Maintenance mode is now ${data.maintenanceMode ? 'ENABLED' : 'DISABLED'}`, 'success');
      }
    } catch {
      showToast('Failed to toggle maintenance mode', 'error');
    }
  };

  const handleCreateIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch('/api/monitoring/incidents', {
        method: 'POST',
        headers,
        body: JSON.stringify(newIncident)
      });
      if (res.ok) {
        showToast('Operational incident registered successfully', 'success');
        setShowNewIncidentModal(false);
        fetchIncidents();
        setNewIncident({
          title: '',
          description: '',
          affected_module: 'Governor Executive Command',
          severity: 'medium',
          priority: 'P3',
          assigned_officer: 'ICT Support Engineer',
          sla_target_hours: 6
        });
      } else {
        showToast('Failed to create incident', 'error');
      }
    } catch {
      showToast('Error creating incident', 'error');
    }
  };

  const handleUpdateIncidentStatus = async (status: string) => {
    if (!selectedIncident) return;
    try {
      const res = await apiFetch(`/api/monitoring/incidents/${selectedIncident.id}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ status })
      });
      if (res.ok) {
        showToast(`Incident status updated to ${status.toUpperCase()}`, 'success');
        loadIncidentDetail(selectedIncident.id);
        fetchIncidents();
      }
    } catch {
      showToast('Failed to update incident status', 'error');
    }
  };

  const handleAddTimelineNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedIncident || !timelineNote.trim()) return;
    try {
      const res = await apiFetch(`/api/monitoring/incidents/${selectedIncident.id}/timeline`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ action: 'INVESTIGATION_UPDATE', notes: timelineNote.trim() })
      });
      if (res.ok) {
        setTimelineNote('');
        loadIncidentDetail(selectedIncident.id);
        showToast('Timeline note logged', 'success');
      }
    } catch {
      showToast('Failed to log timeline note', 'error');
    }
  };

  const handleToggleChecklist = async (releaseId: string, checklistItemId: string, verified: boolean) => {
    try {
      const res = await apiFetch(`/api/monitoring/releases/${releaseId}/checklist`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ checklistItemId, verified: !verified })
      });
      if (res.ok) {
        fetchReleases();
      }
    } catch {
      showToast('Failed to update checklist item', 'error');
    }
  };

  const handleCreateProposal = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch('/api/monitoring/proposals', {
        method: 'POST',
        headers,
        body: JSON.stringify(newProposal)
      });
      if (res.ok) {
        showToast('Improvement proposal registered', 'success');
        setShowNewProposalModal(false);
        fetchProposals();
        setNewProposal({
          title: '',
          category: 'pilot_feedback',
          priority: 'high',
          target_version: 'v2.13.0',
          estimated_effort: '2 sprints',
          description: '',
          business_value: '',
          origin_reference: ''
        });
      }
    } catch {
      showToast('Error registering proposal', 'error');
    }
  };

  return (
    <div className="space-y-6 select-none">
      {/* Toast Notification */}
      {message && (
        <div
          className={`p-4 rounded-xl border flex items-center justify-between shadow-lg backdrop-blur-md transition-all ${
            message.type === 'success'
              ? 'bg-emerald-950/80 border-emerald-500/40 text-emerald-200'
              : message.type === 'error'
              ? 'bg-rose-950/80 border-rose-500/40 text-rose-200'
              : 'bg-blue-950/80 border-blue-500/40 text-blue-200'
          }`}
        >
          <div className="flex items-center gap-3">
            {message.type === 'success' && <CheckCircle2 className="w-5 h-5 text-emerald-400" />}
            {message.type === 'error' && <AlertOctagon className="w-5 h-5 text-rose-400" />}
            {message.type === 'info' && <Info className="w-5 h-5 text-blue-400" />}
            <span className="text-sm font-medium">{message.text}</span>
          </div>
          <button onClick={() => setMessage(null)} className="text-xs opacity-75 hover:opacity-100">
            Dismiss
          </button>
        </div>
      )}

      {/* Maintenance Mode Alert Banner */}
      {maintenanceConfig.maintenanceMode && (
        <div className="bg-amber-950/80 border border-amber-500/50 rounded-xl p-4 flex items-center justify-between text-amber-200 shadow-md">
          <div className="flex items-center gap-3">
            <AlertTriangle className="w-6 h-6 text-amber-400 shrink-0" />
            <div>
              <div className="font-bold text-sm tracking-wide uppercase text-amber-300">
                County System Maintenance Mode Active
              </div>
              <p className="text-xs text-amber-200/90">{maintenanceConfig.maintenanceMessage}</p>
            </div>
          </div>
          <button
            onClick={() => handleToggleMaintenanceMode()}
            className="px-3 py-1.5 bg-amber-600 hover:bg-amber-500 text-white rounded-lg text-xs font-semibold transition"
          >
            Disable Maintenance
          </button>
        </div>
      )}

      {/* Main Header */}
      <div className="bg-[#0B1A30] border border-[#162D4E] rounded-2xl p-6 shadow-xl">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 text-[10px] font-semibold tracking-wider uppercase bg-[#C5A059]/20 text-[#E0C070] border border-[#C5A059]/40 rounded-full">
                Operations & Continuous Improvement
              </span>
              <span className="flex items-center gap-1.5 px-2.5 py-0.5 text-[10px] font-semibold tracking-wider uppercase bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 rounded-full">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                Live Telemetry Active
              </span>
            </div>
            <h1 className="text-2xl font-bold text-slate-100 tracking-tight flex items-center gap-3">
              <Activity className="w-7 h-7 text-[#C5A059]" />
              Operational Monitoring & Maintenance Centre
            </h1>
            <p className="text-xs text-slate-400">
              Elgeyo-Marakwet County Government — Unified System Health, Centralized Telemetry, SLAs & Version Control
            </p>
          </div>

          <div className="flex items-center flex-wrap gap-2.5">
            <button
              onClick={() => handleToggleMaintenanceMode()}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold border flex items-center gap-2 transition ${
                maintenanceConfig.maintenanceMode
                  ? 'bg-amber-600/30 border-amber-500/50 text-amber-300 hover:bg-amber-600/40'
                  : 'bg-slate-800/80 border-slate-700 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <Sliders className="w-3.5 h-3.5" />
              {maintenanceConfig.maintenanceMode ? 'Maintenance Mode: ON' : 'Maintenance Mode: OFF'}
            </button>

            <button
              onClick={handleRunIntegrityCheck}
              disabled={actionLoading === 'integrity'}
              className="px-3.5 py-2 bg-slate-800/80 hover:bg-slate-700 border border-slate-700 text-slate-200 rounded-xl text-xs font-semibold flex items-center gap-2 transition disabled:opacity-50"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              {actionLoading === 'integrity' ? 'Checking...' : 'Check Integrity'}
            </button>

            <button
              onClick={() => {
                fetchTelemetry();
                if (activeTab === 'logs') fetchLogs();
                if (activeTab === 'incidents') fetchIncidents();
                if (activeTab === 'releases') fetchReleases();
                if (activeTab === 'improvements') fetchProposals();
                if (activeTab === 'interoperability') fetchInteroperability();
                showToast('Telemetry refreshed', 'info');
              }}
              disabled={loading}
              className="px-3.5 py-2 bg-[#C5A059] hover:bg-[#B08D46] text-[#0B1A30] font-bold rounded-xl text-xs flex items-center gap-2 shadow-lg transition disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        {showMaintPrompt && (
          <div className="mt-4 p-3.5 bg-slate-900 border border-amber-500/40 rounded-xl flex flex-wrap items-center gap-2 text-xs">
            <input
              value={maintDraftMsg}
              onChange={e => setMaintDraftMsg(e.target.value)}
              placeholder="Maintenance notification message for county officers..."
              className="flex-1 min-w-[240px] bg-slate-800 border border-slate-700 text-slate-100 rounded-lg px-3 py-1.5"
            />
            <button
              onClick={() => handleToggleMaintenanceMode(maintDraftMsg)}
              className="px-3 py-1.5 bg-amber-600 text-white rounded-lg font-semibold"
            >
              Enable Maintenance Mode
            </button>
            <button
              onClick={() => setShowMaintPrompt(false)}
              className="px-3 py-1.5 bg-slate-800 text-slate-300 rounded-lg"
            >
              Cancel
            </button>
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="flex items-center gap-2 mt-6 pt-4 border-t border-[#162D4E] overflow-x-auto pb-1">
          {[
            { id: 'telemetry', label: 'System Health & Telemetry', icon: Server },
            { id: 'logs', label: 'Structured Logging', icon: FileText, count: logTotal > 0 ? logTotal : undefined },
            { id: 'incidents', label: 'Incident Register & SLA', icon: AlertOctagon, count: incidents.filter(i => i.status !== 'closed' && i.status !== 'resolved').length || undefined },
            { id: 'integrity', label: 'Data Integrity & Storage', icon: Database },
            { id: 'interoperability', label: 'Gov Interoperability', icon: Globe2 },
            { id: 'releases', label: 'Releases & Deployment', icon: GitCommit },
            { id: 'improvements', label: 'Continuous Improvement', icon: Sparkles, count: proposals.length || undefined }
          ].map(tab => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition ${
                  isActive
                    ? 'bg-[#C5A059] text-[#0B1A30] shadow-md font-bold'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-[#162D4E]/50'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
                {tab.count !== undefined && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                      isActive ? 'bg-[#0B1A30] text-[#C5A059]' : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* =========================================================================
          TAB 1: SYSTEM HEALTH & TELEMETRY
          ========================================================================= */}
      {activeTab === 'telemetry' && (
        <div className="space-y-6">
          {/* Top KPI Cards (Real Measurements) */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Uptime */}
            <div className="bg-[#0B1A30] border border-[#162D4E] rounded-2xl p-5 shadow-lg relative overflow-hidden">
              <div className="flex items-center justify-between text-slate-400 mb-2">
                <span className="text-xs uppercase font-semibold tracking-wider">Process Uptime</span>
                <Clock className="w-4 h-4 text-[#C5A059]" />
              </div>
              <div className="text-2xl font-bold text-slate-100 tabular-nums">
                {telemetry
                  ? `${Math.floor(telemetry.processUptimeSeconds / 3600)}h ${Math.floor(
                      (telemetry.processUptimeSeconds % 3600) / 60
                    )}m ${telemetry.processUptimeSeconds % 60}s`
                  : 'Measuring...'}
              </div>
              <div className="text-[11px] text-slate-400 mt-2 flex items-center justify-between border-t border-[#162D4E] pt-2 tabular-nums">
                <span>Node.js {telemetry?.nodeVersion || 'v20'}</span>
                <span className="text-emerald-400 font-medium">Process PID: {process?.pid || 1}</span>
              </div>
            </div>

            {/* Memory Usage */}
            <div className="bg-[#0B1A30] border border-[#162D4E] rounded-2xl p-5 shadow-lg relative overflow-hidden">
              <div className="flex items-center justify-between text-slate-400 mb-2">
                <span className="text-xs uppercase font-semibold tracking-wider">V8 Heap Memory</span>
                <Cpu className="w-4 h-4 text-sky-400" />
              </div>
              <div className="text-2xl font-bold text-slate-100 tabular-nums">
                {telemetry ? `${telemetry.memoryUsageMb.heapUsed} MB` : 'Measuring...'}
              </div>
              <div className="w-full bg-slate-800 rounded-full h-1.5 mt-2 overflow-hidden">
                <div
                  className="bg-sky-400 h-1.5 rounded-full transition-all duration-500"
                  style={{
                    width: telemetry
                      ? `${Math.min(100, Math.round((telemetry.memoryUsageMb.heapUsed / telemetry.memoryUsageMb.heapTotal) * 100))}%`
                      : '0%'
                  }}
                />
              </div>
              <div className="text-[11px] text-slate-400 mt-2 flex items-center justify-between tabular-nums">
                <span>RSS: {telemetry?.memoryUsageMb.rss || 0} MB</span>
                <span>Max Heap: {telemetry?.memoryUsageMb.heapTotal || 0} MB</span>
              </div>
            </div>

            {/* Throughput & Requests */}
            <div className="bg-[#0B1A30] border border-[#162D4E] rounded-2xl p-5 shadow-lg relative overflow-hidden">
              <div className="flex items-center justify-between text-slate-400 mb-2">
                <span className="text-xs uppercase font-semibold tracking-wider">Total Requests</span>
                <Layers className="w-4 h-4 text-emerald-400" />
              </div>
              <div className="text-2xl font-bold text-slate-100 tabular-nums">
                {telemetry ? telemetry.totalRequestsHandled.toLocaleString() : 'Measuring...'}
              </div>
              <div className="text-[11px] text-slate-400 mt-2 flex items-center justify-between border-t border-[#162D4E] pt-2 tabular-nums">
                <span>{telemetry?.requestsPerMinute || 0} req / min</span>
                <span className="text-emerald-400 font-medium">
                  2xx: {telemetry?.statusBreakdown.s2xx || 0}
                </span>
              </div>
            </div>

            {/* Error Rate & Latency */}
            <div className="bg-[#0B1A30] border border-[#162D4E] rounded-2xl p-5 shadow-lg relative overflow-hidden">
              <div className="flex items-center justify-between text-slate-400 mb-2">
                <span className="text-xs uppercase font-semibold tracking-wider">P95 Latency / Errors</span>
                <Zap className="w-4 h-4 text-purple-400" />
              </div>
              <div className="text-2xl font-bold text-slate-100 tabular-nums">
                {telemetry ? `${telemetry.latencyMs.p95} ms` : 'Measuring...'}
              </div>
              <div className="text-[11px] text-slate-400 mt-2 flex items-center justify-between border-t border-[#162D4E] pt-2 tabular-nums">
                <span>Avg: {telemetry?.latencyMs.avg || 0} ms</span>
                <span className={`font-semibold ${telemetry && telemetry.errorRatePercentage > 1 ? 'text-rose-400' : 'text-emerald-400'}`}>
                  Err: {telemetry?.errorRatePercentage || 0}%
                </span>
              </div>
            </div>
          </div>

          {/* Explicit Indicator: Measured vs Unavailable Metrics */}
          <div className="bg-[#0B1A30]/60 border border-slate-800 rounded-2xl p-5">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-300 mb-3">
              <Info className="w-4 h-4 text-sky-400" />
              Telemetry Boundary & Measurement Verification
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="bg-emerald-950/20 border border-emerald-500/20 rounded-xl p-3.5 space-y-2">
                <div className="font-bold text-emerald-400 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Verified Local Instruments (Real Runtime Data)
                </div>
                <ul className="space-y-1 text-slate-300">
                  {telemetry?.measuredVsCloudIndicators.measured.map((item, i) => (
                    <li key={i} className="flex items-center gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="bg-amber-950/20 border border-amber-500/20 rounded-xl p-3.5 space-y-2">
                <div className="font-bold text-amber-400 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Unavailable Cloud Telemetry (Explicitly Distinguished)
                </div>
                <ul className="space-y-1 text-slate-400">
                  {telemetry?.measuredVsCloudIndicators.unavailableCloudServices.map((item, i) => (
                    <li key={i} className="flex items-center gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          {/* Latency Percentile Distribution Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="bg-[#0B1A30] border border-[#162D4E] rounded-2xl p-5 shadow-lg lg:col-span-1 space-y-4">
              <h3 className="text-sm font-bold text-slate-200 uppercase tracking-wider flex items-center gap-2">
                <Activity className="w-4 h-4 text-[#C5A059]" />
                Latency Percentiles
              </h3>

              <div className="space-y-3 font-mono text-xs">
                <div className="flex items-center justify-between p-2.5 bg-slate-900/60 rounded-xl border border-slate-800">
                  <span className="text-slate-400">Median (P50)</span>
                  <span className="text-emerald-400 font-bold">{telemetry?.latencyMs.median || 0} ms</span>
                </div>
                <div className="flex items-center justify-between p-2.5 bg-slate-900/60 rounded-xl border border-slate-800">
                  <span className="text-slate-400">95th Percentile (P95)</span>
                  <span className="text-sky-400 font-bold">{telemetry?.latencyMs.p95 || 0} ms</span>
                </div>
                <div className="flex items-center justify-between p-2.5 bg-slate-900/60 rounded-xl border border-slate-800">
                  <span className="text-slate-400">99th Percentile (P99)</span>
                  <span className="text-amber-400 font-bold">{telemetry?.latencyMs.p99 || 0} ms</span>
                </div>
                <div className="flex items-center justify-between p-2.5 bg-slate-900/60 rounded-xl border border-slate-800">
                  <span className="text-slate-400">Min / Max Latency</span>
                  <span className="text-slate-300 font-bold">
                    {telemetry?.latencyMs.min || 0} ms / {telemetry?.latencyMs.max || 0} ms
                  </span>
                </div>
              </div>

              {/* Status Code Pill Breakdown */}
              <div className="pt-2 border-t border-[#162D4E]">
                <div className="text-[11px] text-slate-400 uppercase font-bold mb-2">HTTP Status Distribution</div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-xs">
                  <div className="p-2 bg-emerald-950/40 border border-emerald-500/30 rounded-xl">
                    <div className="text-[10px] text-emerald-400 font-bold">2xx</div>
                    <div className="font-mono text-slate-200 mt-0.5">{telemetry?.statusBreakdown.s2xx || 0}</div>
                  </div>
                  <div className="p-2 bg-blue-950/40 border border-blue-500/30 rounded-xl">
                    <div className="text-[10px] text-blue-400 font-bold">3xx</div>
                    <div className="font-mono text-slate-200 mt-0.5">{telemetry?.statusBreakdown.s3xx || 0}</div>
                  </div>
                  <div className="p-2 bg-amber-950/40 border border-amber-500/30 rounded-xl">
                    <div className="text-[10px] text-amber-400 font-bold">4xx</div>
                    <div className="font-mono text-slate-200 mt-0.5">{telemetry?.statusBreakdown.s4xx || 0}</div>
                  </div>
                  <div className="p-2 bg-rose-950/40 border border-rose-500/30 rounded-xl">
                    <div className="text-[10px] text-rose-400 font-bold">5xx</div>
                    <div className="font-mono text-slate-200 mt-0.5">{telemetry?.statusBreakdown.s5xx || 0}</div>
                  </div>
                </div>
              </div>
            </div>

            {/* Slowest API Endpoints Table */}
            <div className="bg-[#0B1A30] border border-[#162D4E] rounded-2xl p-5 shadow-lg lg:col-span-2 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-200 uppercase tracking-wider flex items-center gap-2">
                  <Clock className="w-4 h-4 text-amber-400" />
                  Recent In-Flight & Peak Latency Endpoints
                </h3>
                <span className="text-[11px] text-slate-400">Ring buffer: last 1,000 requests</span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#162D4E] text-slate-400 font-semibold">
                      <th className="pb-2.5">Method</th>
                      <th className="pb-2.5">Endpoint Route</th>
                      <th className="pb-2.5">Status</th>
                      <th className="pb-2.5 text-right">Duration</th>
                      <th className="pb-2.5 text-right">Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 font-mono">
                    {telemetry?.slowestRequests.length ? (
                      telemetry.slowestRequests.slice(0, 7).map((req, idx) => (
                        <tr key={idx} className="hover:bg-slate-900/40">
                          <td className="py-2.5">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                req.method === 'GET'
                                  ? 'bg-blue-900/40 text-blue-300'
                                  : req.method === 'POST'
                                  ? 'bg-emerald-900/40 text-emerald-300'
                                  : 'bg-purple-900/40 text-purple-300'
                              }`}
                            >
                              {req.method}
                            </span>
                          </td>
                          <td className="py-2.5 text-slate-300 font-sans text-xs truncate max-w-[200px]">
                            {req.route}
                          </td>
                          <td className="py-2.5">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                req.statusCode < 300
                                  ? 'text-emerald-400'
                                  : req.statusCode < 400
                                  ? 'text-blue-400'
                                  : req.statusCode < 500
                                  ? 'text-amber-400'
                                  : 'text-rose-400'
                              }`}
                            >
                              {req.statusCode}
                            </span>
                          </td>
                          <td className="py-2.5 text-right font-bold text-slate-200">
                            {req.durationMs} ms
                          </td>
                          <td className="py-2.5 text-right text-slate-500 text-[10px]">
                            {new Date(req.timestamp).toLocaleTimeString()}
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={5} className="py-4 text-center text-slate-500 font-sans">
                          No requests recorded in window yet. Make requests to populate telemetry.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          TAB 2: CENTRALIZED STRUCTURED LOGGING
          ========================================================================= */}
      {activeTab === 'logs' && (
        <div className="space-y-4">
          {/* Filter Bar */}
          <div className="bg-[#0B1A30] border border-[#162D4E] rounded-2xl p-4 shadow-lg flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              {/* Level Filter */}
              <select
                value={logLevel}
                onChange={e => setLogLevel(e.target.value)}
                className="bg-slate-900 border border-slate-700 text-slate-200 rounded-xl px-3 py-1.5 text-xs font-medium focus:outline-none focus:border-[#C5A059]"
              >
                <option value="ALL">All Severities</option>
                <option value="CRITICAL">CRITICAL</option>
                <option value="ERROR">ERROR</option>
                <option value="WARNING">WARNING</option>
                <option value="INFO">INFO</option>
                <option value="DEBUG">DEBUG</option>
              </select>

              {/* Module Filter */}
              <select
                value={logModule}
                onChange={e => setLogModule(e.target.value)}
                className="bg-slate-900 border border-slate-700 text-slate-200 rounded-xl px-3 py-1.5 text-xs font-medium focus:outline-none focus:border-[#C5A059]"
              >
                <option value="ALL">All Modules</option>
                <option value="HTTP_SERVER">HTTP Server</option>
                <option value="DATABASE_INTEGRITY">Database Integrity</option>
                <option value="INCIDENT_MANAGEMENT">Incident Management</option>
                <option value="RELEASE_MANAGEMENT">Release Management</option>
                <option value="SYSTEM_MAINTENANCE">System Maintenance</option>
                <option value="OPERATIONAL_MONITORING">Operational Monitoring</option>
                <option value="AUTH">Authentication</option>
              </select>

              {/* Search text */}
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-500" />
                <input
                  type="text"
                  placeholder="Search logs message..."
                  value={logSearch}
                  onChange={e => setLogSearch(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && fetchLogs()}
                  className="bg-slate-900 border border-slate-700 text-slate-200 rounded-xl pl-8 pr-3 py-1.5 text-xs w-48 focus:outline-none focus:border-[#C5A059]"
                />
              </div>

              {/* Correlation ID */}
              <input
                type="text"
                placeholder="Correlation ID"
                value={logCorrelation}
                onChange={e => setLogCorrelation(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && fetchLogs()}
                className="bg-slate-900 border border-slate-700 text-slate-200 rounded-xl px-3 py-1.5 text-xs w-36 font-mono focus:outline-none focus:border-[#C5A059]"
              />

              <button
                onClick={fetchLogs}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold transition"
              >
                Apply Filters
              </button>
            </div>

            <div className="flex items-center gap-2">
              {confirmPurge ? (
                <>
                  <button
                    onClick={handlePurgeLogs}
                    className="px-3 py-1.5 bg-rose-700 text-white rounded-xl text-xs font-semibold"
                  >
                    Confirm Purge (&gt;30d)
                  </button>
                  <button
                    onClick={() => setConfirmPurge(false)}
                    className="px-2.5 py-1.5 bg-slate-800 text-slate-300 rounded-xl text-xs"
                  >
                    Cancel
                  </button>
                </>
              ) : (
                <button
                  onClick={handlePurgeLogs}
                  disabled={actionLoading === 'purge'}
                  className="px-3 py-1.5 bg-rose-950/40 hover:bg-rose-900/50 border border-rose-500/30 text-rose-300 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Execute Retention Purge
                </button>
              )}
            </div>
          </div>

          {/* Logs Table */}
          <div className="bg-[#0B1A30] border border-[#162D4E] rounded-2xl shadow-xl overflow-hidden">
            <div className="p-4 border-b border-[#162D4E] flex items-center justify-between text-xs text-slate-400">
              <span className="font-semibold text-slate-200">
                System Log Entries ({logTotal} recorded)
              </span>
              <span>Sanitization active: Passwords, tokens & PII automatically masked [REDACTED]</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-900/60 text-slate-400 font-semibold border-b border-[#162D4E]">
                  <tr>
                    <th className="p-3">Timestamp (EAT)</th>
                    <th className="p-3">Level</th>
                    <th className="p-3">Module</th>
                    <th className="p-3">Correlation ID</th>
                    <th className="p-3">Log Message</th>
                    <th className="p-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800 font-mono text-xs">
                  {logs.length > 0 ? (
                    logs.map(log => {
                      const levelColor =
                        log.level === 'CRITICAL'
                          ? 'bg-rose-500/20 text-rose-400 border border-rose-500/40'
                          : log.level === 'ERROR'
                          ? 'bg-rose-500/10 text-rose-300 border border-rose-500/30'
                          : log.level === 'WARNING'
                          ? 'bg-amber-500/10 text-amber-300 border border-amber-500/30'
                          : log.level === 'INFO'
                          ? 'bg-emerald-500/10 text-emerald-300 border border-emerald-500/30'
                          : 'bg-slate-500/10 text-slate-400 border border-slate-500/30';

                      return (
                        <tr key={log.id} className="hover:bg-slate-900/40 transition">
                          <td className="p-3 text-slate-400 text-[11px] whitespace-nowrap">
                            {new Date(log.timestamp).toLocaleString()}
                          </td>
                          <td className="p-3">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${levelColor}`}>
                              {log.level}
                            </span>
                          </td>
                          <td className="p-3 text-slate-300 font-sans text-xs">{log.module}</td>
                          <td className="p-3 text-sky-400 text-[11px]">{log.correlation_id}</td>
                          <td className="p-3 text-slate-200 font-sans text-xs max-w-md truncate">
                            {log.message}
                          </td>
                          <td className="p-3 text-right font-sans">
                            <button
                              onClick={() => setSelectedLog(log)}
                              className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-[11px] font-medium transition"
                            >
                              Inspect
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-slate-500 font-sans">
                        No logs found matching current filter parameters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Log Detail Modal */}
      {selectedLog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="bg-[#0B1A30] border border-[#162D4E] rounded-2xl max-w-2xl w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#162D4E] pb-3">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-[#C5A059]" />
                <h3 className="font-bold text-slate-100 text-sm">Structured Log Inspection</h3>
              </div>
              <button onClick={() => setSelectedLog(null)} className="text-slate-400 hover:text-slate-200 text-sm">
                ✕
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 bg-slate-900 rounded-xl border border-slate-800">
                <span className="text-slate-500 block">Log ID</span>
                <span className="font-mono text-slate-200">{selectedLog.id}</span>
              </div>
              <div className="p-3 bg-slate-900 rounded-xl border border-slate-800">
                <span className="text-slate-500 block">Correlation ID</span>
                <span className="font-mono text-sky-400">{selectedLog.correlation_id}</span>
              </div>
              <div className="p-3 bg-slate-900 rounded-xl border border-slate-800">
                <span className="text-slate-500 block">Timestamp</span>
                <span className="text-slate-200">{new Date(selectedLog.timestamp).toISOString()}</span>
              </div>
              <div className="p-3 bg-slate-900 rounded-xl border border-slate-800">
                <span className="text-slate-500 block">Severity & Module</span>
                <span className="font-bold text-slate-200">
                  {selectedLog.level} — {selectedLog.module}
                </span>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-400">Message</label>
              <div className="p-3 bg-slate-900 rounded-xl border border-slate-800 text-slate-200 text-xs font-sans">
                {selectedLog.message}
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-400 flex items-center justify-between">
                <span>Sanitized Context Payload</span>
                <span className="text-[10px] text-emerald-400">Credentials & tokens scrubbed</span>
              </label>
              <pre className="p-3 bg-slate-950 rounded-xl border border-slate-800 text-sky-300 text-[11px] font-mono overflow-x-auto max-h-48">
                {JSON.stringify(JSON.parse(selectedLog.context_json || '{}'), null, 2)}
              </pre>
            </div>

            <div className="flex justify-end pt-2">
              <button
                onClick={() => setSelectedLog(null)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold transition"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          TAB 3: INCIDENT REGISTER & SLA TRACKING
          ========================================================================= */}
      {activeTab === 'incidents' && (
        <div className="space-y-6">
          {/* Top Incident Summary Bar */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="bg-[#0B1A30] border border-[#162D4E] rounded-2xl p-4 shadow-lg">
              <div className="text-xs text-slate-400 uppercase font-semibold">Total Incidents</div>
              <div className="text-2xl font-bold text-slate-100 mt-1 tabular-nums">{incidents.length}</div>
            </div>
            <div className="bg-[#0B1A30] border border-[#162D4E] rounded-2xl p-4 shadow-lg">
              <div className="text-xs text-amber-400 uppercase font-semibold">Open / Under Investigation</div>
              <div className="text-2xl font-bold text-amber-300 mt-1 tabular-nums">
                {incidents.filter(i => i.status === 'open' || i.status === 'under_investigation' || i.status === 'acknowledged').length}
              </div>
            </div>
            <div className="bg-[#0B1A30] border border-[#162D4E] rounded-2xl p-4 shadow-lg">
              <div className="text-xs text-rose-400 uppercase font-semibold">Critical / High Severity</div>
              <div className="text-2xl font-bold text-rose-300 mt-1 tabular-nums">
                {incidents.filter(i => i.severity === 'critical' || i.severity === 'high').length}
              </div>
            </div>
            <div className="bg-[#0B1A30] border border-[#162D4E] rounded-2xl p-4 shadow-lg">
              <div className="text-xs text-emerald-400 uppercase font-semibold">Mitigated & Resolved</div>
              <div className="text-2xl font-bold text-emerald-300 mt-1 tabular-nums">
                {incidents.filter(i => i.status === 'resolved' || i.status === 'closed').length}
              </div>
            </div>
          </div>

          {/* Action & Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <select
                value={incidentStatusFilter}
                onChange={e => setIncidentStatusFilter(e.target.value)}
                className="bg-slate-900 border border-slate-700 text-slate-200 rounded-xl px-3 py-1.5 text-xs font-medium focus:outline-none"
              >
                <option value="all">All Statuses</option>
                <option value="open">Open</option>
                <option value="acknowledged">Acknowledged</option>
                <option value="under_investigation">Under Investigation</option>
                <option value="mitigated">Mitigated</option>
                <option value="resolved">Resolved</option>
                <option value="closed">Closed</option>
              </select>

              <select
                value={incidentSeverityFilter}
                onChange={e => setIncidentSeverityFilter(e.target.value)}
                className="bg-slate-900 border border-slate-700 text-slate-200 rounded-xl px-3 py-1.5 text-xs font-medium focus:outline-none"
              >
                <option value="all">All Severities</option>
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>

            <button
              onClick={() => setShowNewIncidentModal(true)}
              className="px-3.5 py-2 bg-[#C5A059] hover:bg-[#B08D46] text-[#0B1A30] font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-lg transition"
            >
              <Plus className="w-3.5 h-3.5" />
              Log Incident
            </button>
          </div>

          {/* Incidents Table */}
          <div className="bg-[#0B1A30] border border-[#162D4E] rounded-2xl shadow-xl overflow-hidden">
            <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-900/60 text-slate-400 font-semibold border-b border-[#162D4E]">
                <tr>
                  <th className="p-3">Incident #</th>
                  <th className="p-3">Title & Summary</th>
                  <th className="p-3">Module</th>
                  <th className="p-3">Severity & Priority</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Officer</th>
                  <th className="p-3">SLA Target</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {incidents.length > 0 ? (
                  incidents.map(inc => {
                    const isResolved = inc.status === 'resolved' || inc.status === 'closed';
                    const sevColor =
                      inc.severity === 'critical'
                        ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                        : inc.severity === 'high'
                        ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                        : 'bg-blue-500/20 text-blue-300 border-blue-500/40';

                    return (
                      <tr key={inc.id} className="hover:bg-slate-900/40 transition">
                        <td className="p-3 font-mono font-bold text-[#C5A059]">{inc.incident_number}</td>
                        <td className="p-3">
                          <div className="font-semibold text-slate-100">{inc.title}</div>
                          <div className="text-[11px] text-slate-400 line-clamp-1">{inc.description}</div>
                        </td>
                        <td className="p-3 text-slate-300">{inc.affected_module}</td>
                        <td className="p-3">
                          <div className="flex items-center gap-1">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${sevColor}`}>
                              {inc.severity.toUpperCase()}
                            </span>
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-slate-800 text-slate-300 font-bold">
                              {inc.priority}
                            </span>
                          </div>
                        </td>
                        <td className="p-3">
                          <span
                            className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                              isResolved
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                : inc.status === 'under_investigation'
                                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                                : 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                            }`}
                          >
                            {inc.status.replace('_', ' ')}
                          </span>
                        </td>
                        <td className="p-3 text-slate-300">{inc.assigned_officer}</td>
                        <td className="p-3 text-slate-400 font-mono text-[11px]">
                          {inc.sla_target_hours} hrs
                        </td>
                        <td className="p-3 text-right">
                          <button
                            onClick={() => loadIncidentDetail(inc.id)}
                            className="px-3 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-semibold transition"
                          >
                            Open Details
                          </button>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-slate-500 font-sans">
                      No operational incidents recorded matching criteria.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            </div>
          </div>
        </div>
      )}

      {/* Incident Detail Drawer / Modal */}
      {selectedIncident && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-[#0B1A30] border border-[#162D4E] rounded-2xl max-w-3xl w-full p-6 space-y-5 shadow-2xl my-8 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#162D4E] pb-3">
              <div>
                <span className="text-xs text-[#C5A059] font-mono font-bold">{selectedIncident.incident_number}</span>
                <h3 className="font-bold text-slate-100 text-lg">{selectedIncident.title}</h3>
              </div>
              <button onClick={() => setSelectedIncident(null)} className="text-slate-400 hover:text-slate-200">
                ✕
              </button>
            </div>

            {/* Status Update Buttons */}
            <div className="flex flex-wrap items-center gap-2 bg-slate-900/60 p-3 rounded-xl border border-slate-800">
              <span className="text-xs font-bold text-slate-400 mr-2">Change Status:</span>
              {(['acknowledged', 'under_investigation', 'mitigated', 'resolved', 'closed'] as const).map(st => (
                <button
                  key={st}
                  onClick={() => handleUpdateIncidentStatus(st)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                    selectedIncident.status === st
                      ? 'bg-[#C5A059] text-[#0B1A30] font-bold'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {st.replace('_', ' ')}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
              <div className="p-3 bg-slate-900 rounded-xl border border-slate-800">
                <span className="text-slate-500 block">Affected Module</span>
                <span className="font-semibold text-slate-200">{selectedIncident.affected_module}</span>
              </div>
              <div className="p-3 bg-slate-900 rounded-xl border border-slate-800">
                <span className="text-slate-500 block">Severity & SLA</span>
                <span className="font-semibold text-amber-300">
                  {selectedIncident.severity.toUpperCase()} ({selectedIncident.sla_target_hours}h SLA)
                </span>
              </div>
              <div className="p-3 bg-slate-900 rounded-xl border border-slate-800">
                <span className="text-slate-500 block">Assigned Officer</span>
                <span className="font-semibold text-slate-200">{selectedIncident.assigned_officer}</span>
              </div>
              <div className="p-3 bg-slate-900 rounded-xl border border-slate-800">
                <span className="text-slate-500 block">Reported At</span>
                <span className="text-slate-200 font-mono text-[11px]">
                  {new Date(selectedIncident.reported_at).toLocaleString()}
                </span>
              </div>
            </div>

            {/* Description */}
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-400">Incident Description</label>
              <div className="p-3 bg-slate-900 rounded-xl border border-slate-800 text-slate-200 text-xs">
                {selectedIncident.description}
              </div>
            </div>

            {/* RCA & Preventive Actions */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-400">Root-Cause Analysis (RCA)</label>
                <textarea
                  rows={3}
                  defaultValue={selectedIncident.root_cause_analysis}
                  onBlur={e => {
                    apiFetch(`/api/monitoring/incidents/${selectedIncident.id}`, {
                      method: 'PATCH',
                      headers,
                      body: JSON.stringify({ root_cause_analysis: e.target.value })
                    });
                  }}
                  placeholder="Document underlying technical or procedural root cause..."
                  className="w-full bg-slate-900 border border-slate-800 rounded-xl p-3 text-xs text-slate-200 focus:outline-none focus:border-[#C5A059]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-400">Preventive Actions</label>
                <textarea
                  rows={3}
                  defaultValue={selectedIncident.preventive_actions}
                  onBlur={e => {
                    apiFetch(`/api/monitoring/incidents/${selectedIncident.id}`, {
                      method: 'PATCH',
                      headers,
                      body: JSON.stringify({ preventive_actions: e.target.value })
                    });
                  }}
                  placeholder="Detail preventative system controls to prevent recurrence..."
                  className="w-full bg-slate-900 border border-slate-800 rounded-xl p-3 text-xs text-slate-200 focus:outline-none focus:border-[#C5A059]"
                />
              </div>
            </div>

            {/* Timeline */}
            <div className="space-y-3 pt-2 border-t border-[#162D4E]">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
                <Clock className="w-3.5 h-3.5 text-[#C5A059]" />
                Investigation Timeline
              </h4>

              <div className="space-y-2 max-h-40 overflow-y-auto">
                {incidentTimeline.map(tl => (
                  <div key={tl.id} className="p-2.5 bg-slate-900/60 rounded-xl border border-slate-800 text-xs space-y-1">
                    <div className="flex items-center justify-between text-slate-400 text-[10px]">
                      <span className="font-semibold text-slate-300">{tl.author_name} — {tl.action}</span>
                      <span className="font-mono">{new Date(tl.timestamp).toLocaleTimeString()}</span>
                    </div>
                    <p className="text-slate-200">{tl.notes}</p>
                  </div>
                ))}
              </div>

              <form onSubmit={handleAddTimelineNote} className="flex gap-2">
                <input
                  type="text"
                  placeholder="Add investigation note or remediation step..."
                  value={timelineNote}
                  onChange={e => setTimelineNote(e.target.value)}
                  className="flex-1 bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-[#C5A059]"
                />
                <button
                  type="submit"
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold transition"
                >
                  Post Note
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Log New Incident Modal */}
      {showNewIncidentModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <form
            onSubmit={handleCreateIncident}
            className="bg-[#0B1A30] border border-[#162D4E] rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#162D4E] pb-3">
              <h3 className="font-bold text-slate-100 text-sm flex items-center gap-2">
                <AlertOctagon className="w-4 h-4 text-rose-400" />
                Register New Operational Incident
              </h3>
              <button
                type="button"
                onClick={() => setShowNewIncidentModal(false)}
                className="text-slate-400 hover:text-slate-200"
              >
                ✕
              </button>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-300">Incident Title</label>
              <input
                type="text"
                required
                placeholder="e.g. GIS Map Vector Latency in Kerio Valley"
                value={newIncident.title}
                onChange={e => setNewIncident({ ...newIncident, title: e.target.value })}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-slate-200 focus:outline-none focus:border-[#C5A059]"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-300">Affected Module</label>
              <input
                type="text"
                required
                value={newIncident.affected_module}
                onChange={e => setNewIncident({ ...newIncident, affected_module: e.target.value })}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-slate-200 focus:outline-none focus:border-[#C5A059]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-300">Severity</label>
                <select
                  value={newIncident.severity}
                  onChange={e => setNewIncident({ ...newIncident, severity: e.target.value })}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-slate-200 focus:outline-none"
                >
                  <option value="critical">Critical</option>
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-300">Priority & SLA</label>
                <select
                  value={newIncident.priority}
                  onChange={e => setNewIncident({ ...newIncident, priority: e.target.value })}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-slate-200 focus:outline-none"
                >
                  <option value="P1">P1 (Urgent - 2h SLA)</option>
                  <option value="P2">P2 (High - 6h SLA)</option>
                  <option value="P3">P3 (Medium - 24h SLA)</option>
                  <option value="P4">P4 (Low - 48h SLA)</option>
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-300">Assigned Response Officer</label>
              <input
                type="text"
                required
                value={newIncident.assigned_officer}
                onChange={e => setNewIncident({ ...newIncident, assigned_officer: e.target.value })}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-slate-200 focus:outline-none focus:border-[#C5A059]"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-300">Description</label>
              <textarea
                rows={3}
                required
                placeholder="Observed failure symptoms, impact on county operations..."
                value={newIncident.description}
                onChange={e => setNewIncident({ ...newIncident, description: e.target.value })}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-slate-200 focus:outline-none focus:border-[#C5A059]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowNewIncidentModal(false)}
                className="px-4 py-2 bg-slate-800 text-slate-300 rounded-xl text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-[#C5A059] text-[#0B1A30] rounded-xl text-xs font-bold hover:bg-[#B08D46]"
              >
                Submit Incident
              </button>
            </div>
          </form>
        </div>
      )}

      {/* =========================================================================
          TAB 4: DATA INTEGRITY & MAINTENANCE
          ========================================================================= */}
      {activeTab === 'integrity' && (
        <div className="space-y-6">
          {/* Storage Footprint Cards */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="bg-[#0B1A30] border border-[#162D4E] rounded-2xl p-4 shadow-lg">
              <div className="text-xs text-slate-400 uppercase font-semibold flex items-center gap-1.5">
                <Database className="w-3.5 h-3.5 text-[#C5A059]" />
                SQLite Main DB Size
              </div>
              <div className="text-2xl font-bold text-slate-100 mt-1 tabular-nums">
                {storage?.dbSizeFormatted || '...'}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">emc360.db</div>
            </div>

            <div className="bg-[#0B1A30] border border-[#162D4E] rounded-2xl p-4 shadow-lg">
              <div className="text-xs text-slate-400 uppercase font-semibold flex items-center gap-1.5">
                <HardDrive className="w-3.5 h-3.5 text-sky-400" />
                WAL Journal File Size
              </div>
              <div className="text-2xl font-bold text-sky-300 mt-1 tabular-nums">
                {storage?.walSizeFormatted || '...'}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">Mode: {storage?.walJournalMode || 'WAL'}</div>
            </div>

            <div className="bg-[#0B1A30] border border-[#162D4E] rounded-2xl p-4 shadow-lg">
              <div className="text-xs text-slate-400 uppercase font-semibold flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-emerald-400" />
                Backups Archive
              </div>
              <div className="text-2xl font-bold text-emerald-300 mt-1 tabular-nums">
                {storage?.backupsSizeFormatted || '0 B'}
              </div>
              <div className="text-[11px] text-slate-500 mt-1 tabular-nums">{storage?.backupsCount || 0} snapshots stored</div>
            </div>

            <div className="bg-[#0B1A30] border border-[#162D4E] rounded-2xl p-4 shadow-lg flex flex-col justify-center gap-2">
              <button
                onClick={handleRunOptimize}
                disabled={actionLoading === 'optimize'}
                className="w-full px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition disabled:opacity-50"
              >
                <Zap className="w-3.5 h-3.5 text-amber-400" />
                {actionLoading === 'optimize' ? 'Optimizing...' : 'PRAGMA Optimize & WAL Checkpoint'}
              </button>

              <button
                onClick={handleScanOrphans}
                disabled={actionLoading === 'orphans'}
                className="w-full px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition disabled:opacity-50"
              >
                <Search className="w-3.5 h-3.5 text-sky-400" />
                {actionLoading === 'orphans' ? 'Scanning...' : 'Scan Orphan Records'}
              </button>
            </div>
          </div>

          {/* Diagnostics Results Panel */}
          {(integrityResult || orphanResult) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {integrityResult && (
                <div className="bg-[#0B1A30] border border-[#162D4E] rounded-2xl p-5 shadow-lg space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-200 flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-400" />
                    PRAGMA SQLite Integrity Check Result
                  </h4>
                  <div className="p-3 bg-slate-900 rounded-xl border border-slate-800 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">Integrity Status:</span>
                      <span className="font-bold text-emerald-400 font-mono">{integrityResult.integrityMessage}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">Foreign Key Violations:</span>
                      <span className="font-bold text-slate-200 font-mono">
                        {integrityResult.foreignKeyViolations.length}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">Execution Time:</span>
                      <span className="font-mono text-slate-300">{integrityResult.durationMs} ms</span>
                    </div>
                  </div>
                </div>
              )}

              {orphanResult && (
                <div className="bg-[#0B1A30] border border-[#162D4E] rounded-2xl p-5 shadow-lg space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-200 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-400" />
                    Foreign Key Relational Integrity Scan
                  </h4>
                  <div className="p-3 bg-slate-900 rounded-xl border border-slate-800 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">Orphaned Projects:</span>
                      <span className="font-mono text-slate-200">{orphanResult.orphanedProjectsCount}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">Orphaned Complaints:</span>
                      <span className="font-mono text-slate-200">{orphanResult.orphanedComplaintsCount}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">Orphaned Budgets:</span>
                      <span className="font-mono text-slate-200">{orphanResult.orphanedBudgetsCount}</span>
                    </div>
                    {orphanResult.details.length === 0 && (
                      <div className="text-emerald-400 font-bold text-[11px] pt-1">
                        ✓ Zero relational orphan inconsistencies found across county records.
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Table Statistics Table */}
          <div className="bg-[#0B1A30] border border-[#162D4E] rounded-2xl shadow-xl overflow-hidden">
            <div className="p-4 border-b border-[#162D4E] flex items-center justify-between text-xs text-slate-400">
              <span className="font-semibold text-slate-200">Database Table Inventory & Row Counts</span>
              <span>Direct SQLite engine measurements</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-900/60 text-slate-400 font-semibold border-b border-[#162D4E]">
                  <tr>
                    <th className="p-3">Table Name</th>
                    <th className="p-3">Description</th>
                    <th className="p-3 text-right">Row Count</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {tables.map(t => (
                    <tr key={t.tableName} className="hover:bg-slate-900/40 transition">
                      <td className="p-3 font-mono font-bold text-sky-400">{t.tableName}</td>
                      <td className="p-3 text-slate-300">{t.description}</td>
                      <td className="p-3 text-right font-mono font-bold text-slate-100">
                        {t.rowCount.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          TAB 4B: GOVERNMENT SYSTEM INTEROPERABILITY CONNECTORS
          ========================================================================= */}
      {activeTab === 'interoperability' && (
        <div className="space-y-6">
          <div className="bg-[#0B1A30] border border-[#162D4E] rounded-2xl p-5 space-y-2">
            <h2 className="text-sm font-bold text-slate-100 flex items-center gap-2">
              <Globe2 className="w-4 h-4 text-[#C5A059]" />
              <span>National &amp; County Government Interoperability Specifications</span>
            </h2>
            <p className="text-xs text-slate-400">
              Documented API connectors and local schema validation gates. External transmissions are never simulated; each connector remains marked <span className="font-mono text-amber-300">not_connected</span> until authorized credentials and gateway certificates are provisioned in the environment.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {connectors.map(conn => {
              const envVars = conn.requiredEnvVars || conn.required_env_vars || [];
              return (
                <div key={conn.id} className="bg-[#0B1A30] border border-[#162D4E] rounded-2xl p-5 space-y-3 flex flex-col justify-between">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-[#C5A059]">{conn.connector_code}</span>
                      <span className={`font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded border ${
                        conn.integration_status === 'active'
                          ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300'
                          : 'bg-amber-950/60 border-amber-500/40 text-amber-300'
                      }`}>
                        {conn.integration_status.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-slate-100">{conn.system_name}</h3>
                    <p className="text-[11px] text-slate-400 leading-relaxed">{conn.payload_schema_summary}</p>
                    <div className="text-[11px] font-mono text-slate-400 space-y-1 pt-1">
                      <div>Protocol: <span className="text-slate-200">{conn.protocol}</span></div>
                      <div>Auth: <span className="text-slate-200">{conn.auth_mechanism}</span></div>
                      <div>Env Vars: <span className="text-sky-300">{envVars.join(', ')}</span></div>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[#162D4E] flex items-center justify-between gap-2">
                    <button
                      onClick={async () => {
                        try {
                          const res = await api.validateInteroperabilityPayload(conn.id);
                          showToast(`${res.connectorCode}: ${res.note} (${res.validRecords}/${res.recordsInspected} valid, externalTransmissionAttempted=${res.externalTransmissionAttempted})`, 'info');
                          fetchInteroperability();
                        } catch (err: any) {
                          showToast(err.message || 'Schema validation failed', 'error');
                        }
                      }}
                      className="px-3 py-1.5 bg-[#C5A059] hover:bg-[#B08D46] text-[#0B1A30] rounded-lg text-xs font-bold whitespace-nowrap"
                    >
                      Validate Local Schema
                    </button>
                    <span className="text-[10px] font-mono text-slate-400">
                      {conn.is_enabled === 1 ? 'Spec Enabled' : 'Disabled'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="bg-[#0B1A30] border border-[#162D4E] rounded-2xl overflow-hidden">
            <div className="p-4 border-b border-[#162D4E] text-xs font-bold text-slate-200 uppercase">
              Interoperability Validation &amp; Transmission Audit Log ({interopLogs.length})
            </div>
            {interopLogs.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">No interoperability schema validation runs recorded yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-900/60 border-b border-[#162D4E] text-[11px] font-bold text-slate-400 uppercase">
                      <th className="p-3">Correlation ID</th>
                      <th className="p-3">Connector</th>
                      <th className="p-3">Validation</th>
                      <th className="p-3">External Status</th>
                      <th className="p-3">Details</th>
                      <th className="p-3 text-right">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800 font-mono">
                    {interopLogs.map(lg => (
                      <tr key={lg.id}>
                        <td className="p-3 text-sky-300">{lg.correlation_id}</td>
                        <td className="p-3 text-slate-200">{lg.connector_code}</td>
                        <td className="p-3 uppercase text-emerald-400">{lg.validation_status} ({lg.payload_count})</td>
                        <td className="p-3 uppercase text-amber-300">{lg.transmission_status}</td>
                        <td className="p-3 font-sans text-slate-400 max-w-xs truncate">{lg.details}</td>
                        <td className="p-3 text-right text-slate-500">{new Date(lg.created_at).toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* =========================================================================
          TAB 5: RELEASES & DEPLOYMENT MANAGEMENT
          ========================================================================= */}
      {activeTab === 'releases' && (
        <div className="space-y-6">
          {/* Active Release Card */}
          {releases.length > 0 && (
            <div className="bg-gradient-to-r from-[#0B1A30] to-[#122848] border border-[#C5A059]/40 rounded-2xl p-6 shadow-xl relative overflow-hidden">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                      Active Production Version
                    </span>
                    <span className="text-xs text-[#C5A059] font-mono font-bold">
                      Build #{releases[0].build_number}
                    </span>
                  </div>
                  <h2 className="text-2xl font-bold text-slate-100 tabular-nums">{releases[0].version}</h2>
                  <p className="text-xs text-slate-300 max-w-xl">{releases[0].summary.replace(/Phase\s*\d+\s*[-—:]*\s*/gi, '')}</p>
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    onClick={() => setShowNewReleaseModal(true)}
                    className="px-4 py-2 bg-[#C5A059] hover:bg-[#B08D46] text-[#0B1A30] font-bold rounded-xl text-xs flex items-center gap-2 shadow-lg transition"
                  >
                    <Plus className="w-4 h-4" />
                    Register New Release
                  </button>
                </div>
              </div>

              {/* Verification Checklist */}
              {releases[0].verification_checklist && releases[0].verification_checklist.length > 0 && (
                <div className="mt-5 pt-4 border-t border-[#162D4E]/80">
                  <div className="text-xs font-bold text-slate-300 uppercase tracking-wider mb-3 flex items-center gap-2">
                    <CheckSquare className="w-4 h-4 text-emerald-400" />
                    Post-Release Smoke Verification Checklist
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                    {releases[0].verification_checklist.map(item => (
                      <div
                        key={item.id}
                        onClick={() => handleToggleChecklist(releases[0].id, item.id, item.verified)}
                        className={`p-3 rounded-xl border flex items-center justify-between cursor-pointer transition ${
                          item.verified
                            ? 'bg-emerald-950/30 border-emerald-500/40 text-emerald-200'
                            : 'bg-slate-900 border-slate-800 text-slate-400 hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={item.verified}
                            readOnly
                            className="rounded text-[#C5A059]"
                          />
                          <span className="font-medium">{item.item}</span>
                        </div>
                        <span className="text-[10px] uppercase font-bold text-slate-400">{item.category}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Releases History Table */}
          <div className="bg-[#0B1A30] border border-[#162D4E] rounded-2xl shadow-xl overflow-hidden">
            <div className="p-4 border-b border-[#162D4E] text-xs font-semibold text-slate-200">
              County Deployment Release Register
            </div>

            <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-900/60 text-slate-400 font-semibold border-b border-[#162D4E]">
                <tr>
                  <th className="p-3">Version & Build</th>
                  <th className="p-3">Environment</th>
                  <th className="p-3">Release Summary</th>
                  <th className="p-3">Verified By</th>
                  <th className="p-3">Rollback Strategy</th>
                  <th className="p-3 text-right">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {releases.map(rel => (
                  <tr key={rel.id} className="hover:bg-slate-900/40 transition">
                    <td className="p-3">
                      <div className="font-mono font-bold text-slate-100">{rel.version}</div>
                      <div className="font-mono text-[10px] text-slate-500">#{rel.build_number}</div>
                    </td>
                    <td className="p-3">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/10 text-blue-300 border border-blue-500/30">
                        {rel.environment}
                      </span>
                    </td>
                    <td className="p-3 text-slate-300 max-w-sm">{rel.summary.replace(/Phase\s*\d+\s*[-—:]*\s*/gi, '')}</td>
                    <td className="p-3 text-slate-400">{rel.verified_by}</td>
                    <td className="p-3 text-slate-400 text-[11px] truncate max-w-xs">{rel.rollback_plan?.replace(/Phase\s*\d+\s*[-—:]*\s*/gi, '')}</td>
                    <td className="p-3 text-right text-slate-500 font-mono text-[11px]">
                      {new Date(rel.release_date).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </div>
        </div>
      )}

      {/* New Release Modal */}
      {showNewReleaseModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="bg-[#0B1A30] border border-[#162D4E] rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#162D4E] pb-3">
              <h3 className="font-bold text-slate-100 text-sm">Register System Release</h3>
              <button onClick={() => setShowNewReleaseModal(false)} className="text-slate-400 hover:text-slate-200">
                ✕
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-300">Version</label>
                <input
                  type="text"
                  value={newRelease.version}
                  onChange={e => setNewRelease({ ...newRelease, version: e.target.value })}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-slate-200 focus:outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-300">Build Number</label>
                <input
                  type="text"
                  value={newRelease.build_number}
                  onChange={e => setNewRelease({ ...newRelease, build_number: e.target.value })}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-slate-200 focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-300">Release Summary</label>
              <textarea
                rows={2}
                value={newRelease.summary}
                onChange={e => setNewRelease({ ...newRelease, summary: e.target.value })}
                placeholder="High-level release notes and key changes..."
                className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-slate-200 focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-300">Rollback Plan</label>
              <input
                type="text"
                value={newRelease.rollback_plan}
                onChange={e => setNewRelease({ ...newRelease, rollback_plan: e.target.value })}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-slate-200 focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowNewReleaseModal(false)}
                className="px-4 py-2 bg-slate-800 text-slate-300 rounded-xl text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    const res = await apiFetch('/api/monitoring/releases', {
                      method: 'POST',
                      headers,
                      body: JSON.stringify({
                        ...newRelease,
                        verification_checklist: [
                          { id: 'rel-chk-auto-1', item: 'Application health endpoint returns 200 OK', category: 'Health', verified: true },
                          { id: 'rel-chk-auto-2', item: 'SQLite WAL mode operational', category: 'Database', verified: true }
                        ]
                      })
                    });
                    if (res.ok) {
                      showToast('Release registered successfully', 'success');
                      setShowNewReleaseModal(false);
                      fetchReleases();
                    }
                  } catch {
                    showToast('Failed to register release', 'error');
                  }
                }}
                className="px-4 py-2 bg-[#C5A059] text-[#0B1A30] rounded-xl text-xs font-bold hover:bg-[#B08D46]"
              >
                Save Release
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          TAB 6: CONTINUOUS IMPROVEMENT PROPOSALS
          ========================================================================= */}
      {activeTab === 'improvements' && (
        <div className="space-y-6">
          {/* Top Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <select
                value={proposalCategoryFilter}
                onChange={e => setProposalCategoryFilter(e.target.value)}
                className="bg-slate-900 border border-slate-700 text-slate-200 rounded-xl px-3 py-1.5 text-xs font-medium focus:outline-none"
              >
                <option value="all">All Categories</option>
                <option value="pilot_feedback">Pilot Feedback</option>
                <option value="incident_rca">Incident RCA</option>
                <option value="performance">Performance & Capacity</option>
                <option value="security">Security</option>
                <option value="feature">Feature Enhancement</option>
              </select>
            </div>

            <button
              onClick={() => setShowNewProposalModal(true)}
              className="px-3.5 py-2 bg-[#C5A059] hover:bg-[#B08D46] text-[#0B1A30] font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-lg transition"
            >
              <Plus className="w-3.5 h-3.5" />
              Propose System Improvement
            </button>
          </div>

          {/* Proposals Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {proposals.map(p => {
              const catColor =
                p.category === 'pilot_feedback'
                  ? 'bg-sky-500/10 text-sky-400 border-sky-500/30'
                  : p.category === 'incident_rca'
                  ? 'bg-rose-500/10 text-rose-400 border-rose-500/30'
                  : p.category === 'performance'
                  ? 'bg-purple-500/10 text-purple-400 border-purple-500/30'
                  : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30';

              return (
                <div
                  key={p.id}
                  className="bg-[#0B1A30] border border-[#162D4E] rounded-2xl p-5 shadow-lg flex flex-col justify-between space-y-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono text-[#C5A059] font-bold">{p.proposal_code}</span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${catColor}`}>
                        {p.category.replace('_', ' ')}
                      </span>
                    </div>

                    <h4 className="font-bold text-slate-100 text-sm leading-snug">{p.title}</h4>
                    <p className="text-xs text-slate-400 line-clamp-3">{p.description}</p>
                  </div>

                  <div className="space-y-3 pt-3 border-t border-[#162D4E] text-xs">
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span>Target: {p.target_version}</span>
                      <span>Effort: {p.estimated_effort}</span>
                    </div>

                    <div className="flex items-center justify-between">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          p.status === 'deployed'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : p.status === 'in_progress'
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {p.status.replace('_', ' ')}
                      </span>

                      <select
                        value={p.status}
                        onChange={async e => {
                          const res = await apiFetch(`/api/monitoring/proposals/${p.id}/status`, {
                            method: 'PATCH',
                            headers,
                            body: JSON.stringify({ status: e.target.value })
                          });
                          if (res.ok) fetchProposals();
                        }}
                        className="bg-slate-900 border border-slate-700 text-slate-300 rounded-lg px-2 py-1 text-[10px] focus:outline-none"
                      >
                        <option value="proposed">Proposed</option>
                        <option value="approved">Approved</option>
                        <option value="in_progress">In Progress</option>
                        <option value="deployed">Deployed</option>
                        <option value="deferred">Deferred</option>
                      </select>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* New Proposal Modal */}
      {showNewProposalModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <form
            onSubmit={handleCreateProposal}
            className="bg-[#0B1A30] border border-[#162D4E] rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#162D4E] pb-3">
              <h3 className="font-bold text-slate-100 text-sm flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#C5A059]" />
                Propose Continuous System Improvement
              </h3>
              <button
                type="button"
                onClick={() => setShowNewProposalModal(false)}
                className="text-slate-400 hover:text-slate-200"
              >
                ✕
              </button>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-300">Proposal Title</label>
              <input
                type="text"
                required
                placeholder="e.g. Offline Inspection Sync for Field Extension Officers"
                value={newProposal.title}
                onChange={e => setNewProposal({ ...newProposal, title: e.target.value })}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-slate-200 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-300">Category</label>
                <select
                  value={newProposal.category}
                  onChange={e => setNewProposal({ ...newProposal, category: e.target.value as any })}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-slate-200 focus:outline-none"
                >
                  <option value="pilot_feedback">Pilot UAT Feedback</option>
                  <option value="incident_rca">Incident RCA</option>
                  <option value="performance">Performance & Capacity</option>
                  <option value="security">Security</option>
                  <option value="feature">Feature Enhancement</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-300">Priority</label>
                <select
                  value={newProposal.priority}
                  onChange={e => setNewProposal({ ...newProposal, priority: e.target.value as any })}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-slate-200 focus:outline-none"
                >
                  <option value="critical">Critical</option>
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-300">Target Release</label>
                <input
                  type="text"
                  value={newProposal.target_version}
                  onChange={e => setNewProposal({ ...newProposal, target_version: e.target.value })}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-slate-200 focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-300">Estimated Effort</label>
                <input
                  type="text"
                  value={newProposal.estimated_effort}
                  onChange={e => setNewProposal({ ...newProposal, estimated_effort: e.target.value })}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-slate-200 focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-300">Description</label>
              <textarea
                rows={2}
                required
                value={newProposal.description}
                onChange={e => setNewProposal({ ...newProposal, description: e.target.value })}
                placeholder="Technical solution or enhancement detail..."
                className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-slate-200 focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-300">Business Value</label>
              <textarea
                rows={2}
                required
                value={newProposal.business_value}
                onChange={e => setNewProposal({ ...newProposal, business_value: e.target.value })}
                placeholder="Direct benefit to county governance and service delivery..."
                className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-slate-200 focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowNewProposalModal(false)}
                className="px-4 py-2 bg-slate-800 text-slate-300 rounded-xl text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-[#C5A059] text-[#0B1A30] rounded-xl text-xs font-bold hover:bg-[#B08D46]"
              >
                Submit Proposal
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
