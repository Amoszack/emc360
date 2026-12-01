import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../lib/api';
import type { Docket, User } from '../../types';
import { DocketWorkspace } from './DocketWorkspace';
import { StatusBadge } from '../common/StatusBadge';
import {
  Layers,
  PlusCircle,
  Building2,
  Users,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  Eye,
  Check,
  X,
  FileCheck,
  Search,
  Filter,
  Ban,
  Play,
  SlidersHorizontal,
  History,
  Coins,
  FolderGit2,
  RefreshCw,
} from 'lucide-react';

interface DocketManagementProps {
  onSelectProject?: (projectId: string) => void;
}

export const DocketManagement: React.FC<DocketManagementProps> = ({ onSelectProject }) => {
  const { user, isGovernor, hasRole } = useAuth();
  const [dockets, setDockets] = useState<Docket[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedDocketId, setSelectedDocketId] = useState<string | null>(null);

  // Search & Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'draft' | 'suspended'>('all');

  // New Docket Creation Wizard State
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [currentStep, setCurrentStep] = useState<number>(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [previewData, setPreviewData] = useState<any>(null);

  // Form Fields
  const [name, setName] = useState('');
  const [abbreviation, setAbbreviation] = useState('');
  const [description, setDescription] = useState('');
  const [cecmUserId, setCecmUserId] = useState('');
  const [chiefOfficerUserId, setChiefOfficerUserId] = useState('');
  const [docketAdminUserId, setDocketAdminUserId] = useState('');
  const [departments, setDepartments] = useState<string[]>(['Administration & Planning', 'Technical Operations']);
  const [newDeptInput, setNewDeptInput] = useState('');
  const [operationalModules, setOperationalModules] = useState<string[]>([
    'projects',
    'budget_expenditure',
    'inspections',
    'service_infrastructure',
    'custom_forms',
    'reports_analytics',
  ]);
  const [projectCategories, setProjectCategories] = useState<string[]>([
    'Infrastructure',
    'Service Modernization',
    'Capacity Development',
  ]);
  const [newCatInput, setNewCatInput] = useState('');
  const [kpis, setKpis] = useState<{ name: string; target: string; frequency: string }[]>([
    { name: 'Core Ministerial Mandate Delivery Index', target: '90%', frequency: 'Quarterly' },
    { name: 'Annual Development Budget Absorption', target: '85%', frequency: 'Annual' },
  ]);
  const [newKpiName, setNewKpiName] = useState('');
  const [newKpiTarget, setNewKpiTarget] = useState('');
  const [newKpiFreq, setNewKpiFreq] = useState('Quarterly');

  // Quick Action Dialogs State
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const [activeDocketForAction, setActiveDocketForAction] = useState<Docket | null>(null);
  const [showSuspendModal, setShowSuspendModal] = useState(false);
  const [suspendReason, setSuspendReason] = useState('');

  const [showActivateModal, setShowActivateModal] = useState(false);

  const [showReconfigModal, setShowReconfigModal] = useState(false);
  const [reconfigModulesList, setReconfigModulesList] = useState<string[]>([]);

  const [showAuditModal, setShowAuditModal] = useState(false);
  const [auditLogsList, setAuditLogsList] = useState<any[]>([]);

  const fetchDockets = async () => {
    try {
      setLoading(true);
      const data = await api.getDockets({
        search: searchQuery || undefined,
        status: statusFilter !== 'all' ? statusFilter : undefined,
      });
      setDockets(data);

      if (hasRole('governor', 'deputy_governor', 'sys_admin')) {
        try {
          const userList = await api.getUsers();
          setUsers(userList);
        } catch {
          // ignore
        }
      }
    } catch (err: any) {
      console.error('Error fetching dockets:', err);
      setActionError(err.message || 'Failed to fetch county dockets');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user?.docket_id && ['cecm', 'chief_officer', 'docket_admin'].includes(user.role)) {
      setSelectedDocketId(user.docket_id);
    }
  }, [user]);

  useEffect(() => {
    fetchDockets();
  }, [statusFilter]);

  // Handle Search Submission
  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchDockets();
  };

  // KPI Calculations
  const stats = useMemo(() => {
    const total = dockets.length;
    const active = dockets.filter(d => d.status === 'active').length;
    const draft = dockets.filter(d => d.status === 'draft').length;
    const suspended = dockets.filter(d => d.status === 'suspended').length;
    const totalBudget = dockets.reduce((acc, d) => acc + (d.totalBudget || 0), 0);
    const totalProjects = dockets.reduce((acc, d) => acc + (d.projectCount || 0), 0);

    return { total, active, draft, suspended, totalBudget, totalProjects };
  }, [dockets]);

  const formatKES = (val: number) => {
    if (val >= 1_000_000_000) return `KES ${(val / 1_000_000_000).toFixed(2)}B`;
    if (val >= 1_000_000) return `KES ${(val / 1_000_000).toFixed(1)}M`;
    if (val >= 1_000) return `KES ${(val / 1_000).toFixed(0)}K`;
    return `KES ${val.toLocaleString()}`;
  };

  // Wizard Helpers
  const handleAddDept = () => {
    if (newDeptInput.trim() && !departments.includes(newDeptInput.trim())) {
      setDepartments([...departments, newDeptInput.trim()]);
      setNewDeptInput('');
    }
  };

  const handleRemoveDept = (index: number) => {
    setDepartments(departments.filter((_, i) => i !== index));
  };

  const handleAddCat = () => {
    if (newCatInput.trim() && !projectCategories.includes(newCatInput.trim())) {
      setProjectCategories([...projectCategories, newCatInput.trim()]);
      setNewCatInput('');
    }
  };

  const handleRemoveCat = (index: number) => {
    setProjectCategories(projectCategories.filter((_, i) => i !== index));
  };

  const handleAddKpi = () => {
    if (newKpiName.trim() && newKpiTarget.trim()) {
      setKpis([...kpis, { name: newKpiName.trim(), target: newKpiTarget.trim(), frequency: newKpiFreq }]);
      setNewKpiName('');
      setNewKpiTarget('');
    }
  };

  const handleRemoveKpi = (index: number) => {
    setKpis(kpis.filter((_, i) => i !== index));
  };

  const toggleModule = (mod: string) => {
    if (operationalModules.includes(mod)) {
      setOperationalModules(operationalModules.filter(m => m !== mod));
    } else {
      setOperationalModules([...operationalModules, mod]);
    }
  };

  // Proceed to Step 4: Validate and Preview
  const handleProceedToPreview = async () => {
    setValidationErrors([]);
    try {
      setIsSubmitting(true);
      const res = await api.validateDocket({
        name,
        abbreviation,
        description,
        departments,
        operationalModules,
        projectCategories,
        performanceIndicators: kpis,
        reportingRequirements: { frequency: 'Monthly', mandate: 'County Executive & Assembly' },
        approvalWorkflow: { stages: ['Officer Drafting', 'Chief Officer Concurrence', 'CECM Endorsement', 'Governor Assent'] },
      });

      if (res.valid) {
        setPreviewData(res.preview);
        setCurrentStep(4);
      }
    } catch (err: any) {
      setValidationErrors([err.message]);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Final Activate via Provisioning Service
  const handleActivateDocket = async () => {
    try {
      setIsSubmitting(true);
      const res = await api.createDocket({
        name,
        abbreviation,
        description,
        cecmUserId: cecmUserId || null,
        chiefOfficerUserId: chiefOfficerUserId || null,
        docketAdminUserId: docketAdminUserId || null,
        departments,
        operationalModules,
        projectCategories,
        performanceIndicators: kpis,
        reportingRequirements: { frequency: 'Monthly', mandate: 'County Executive & Assembly' },
        approvalWorkflow: { stages: ['Officer Drafting', 'Chief Officer Concurrence', 'CECM Endorsement', 'Governor Assent'] },
        status: 'active',
      });

      setShowCreateModal(false);
      resetForm();
      setActionSuccess(`New ministerial portfolio '${name}' established and provisioned via DocketProvisioningService.`);
      await fetchDockets();
    } catch (err: any) {
      setValidationErrors([err.message]);
    } finally {
      setIsSubmitting(false);
    }
  };

  const resetForm = () => {
    setCurrentStep(1);
    setName('');
    setAbbreviation('');
    setDescription('');
    setCecmUserId('');
    setChiefOfficerUserId('');
    setDocketAdminUserId('');
    setValidationErrors([]);
    setPreviewData(null);
  };

  // Quick Action: Suspend Docket
  const executeSuspend = async () => {
    if (!activeDocketForAction || !suspendReason.trim()) return;
    try {
      setIsSubmitting(true);
      setActionError(null);
      await api.suspendDocket(activeDocketForAction.id, suspendReason.trim());
      setActionSuccess(`Docket '${activeDocketForAction.name}' has been suspended.`);
      setShowSuspendModal(false);
      setActiveDocketForAction(null);
      setSuspendReason('');
      await fetchDockets();
    } catch (err: any) {
      setActionError(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Quick Action: Activate Docket
  const executeActivate = async () => {
    if (!activeDocketForAction) return;
    try {
      setIsSubmitting(true);
      setActionError(null);
      await api.activateDocket(activeDocketForAction.id);
      setActionSuccess(`Docket '${activeDocketForAction.name}' operational workspace provisioned and activated.`);
      setShowActivateModal(false);
      setActiveDocketForAction(null);
      await fetchDockets();
    } catch (err: any) {
      setActionError(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Quick Action: Reconfigure Modules
  const executeReconfigure = async () => {
    if (!activeDocketForAction) return;
    try {
      setIsSubmitting(true);
      setActionError(null);
      await api.reconfigureModules(activeDocketForAction.id, reconfigModulesList);
      setActionSuccess(`Operational module suite updated for '${activeDocketForAction.abbreviation}'.`);
      setShowReconfigModal(false);
      setActiveDocketForAction(null);
      await fetchDockets();
    } catch (err: any) {
      setActionError(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Quick Action: Open Audit History
  const openAuditHistory = async (docket: Docket) => {
    try {
      setActiveDocketForAction(docket);
      const history = await api.getDocketAuditHistory(docket.id);
      setAuditLogsList(history);
      setShowAuditModal(true);
    } catch (err: any) {
      setActionError(err.message);
    }
  };

  // Render Single Workspace View
  if (selectedDocketId) {
    const lockedToOwnDocket = Boolean(user?.docket_id && ['cecm', 'chief_officer', 'docket_admin'].includes(user.role));
    return (
      <DocketWorkspace
        docketId={selectedDocketId}
        onBack={
          lockedToOwnDocket
            ? undefined
            : () => {
                setSelectedDocketId(null);
                fetchDockets();
              }
        }
        onSelectProject={onSelectProject}
      />
    );
  }

  const canAdminister = hasRole('governor', 'deputy_governor', 'sys_admin');

  return (
    <div className="space-y-6">
      {/* Alert / Feedback messages */}
      {actionError && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded text-rose-700 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{actionError}</span>
          </div>
          <button onClick={() => setActionError(null)} className="text-rose-500 hover:text-rose-800">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {actionSuccess && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded text-emerald-800 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            <span>{actionSuccess}</span>
          </div>
          <button onClick={() => setActionSuccess(null)} className="text-emerald-500 hover:text-emerald-800">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* HEADER BANNER */}
      <div className="bg-white rounded-lg border border-slate-200 p-6 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold text-[#C5A059] uppercase tracking-wider">
                Devolved Ministerial Portfolios
              </span>
              <span className="text-slate-300">·</span>
              <span className="text-xs text-slate-500 font-mono">Dynamic Docket Engine Active</span>
            </div>
            <h1 className="text-xl font-bold text-[#0F2444] tracking-tight mt-0.5">
              Docket Management & Executive Portfolio Administration
            </h1>
            <p className="text-xs text-slate-500 mt-1 max-w-3xl leading-relaxed">
              Constitutional executive portfolios of Elgeyo-Marakwet County Government. H.E. The Governor can establish, configure, preview, activate, suspend, and reconfigure ministerial workspaces backed by the idempotent <code>DocketProvisioningService</code>.
            </p>
          </div>

          {canAdminister && (
            <button
              onClick={() => {
                resetForm();
                setShowCreateModal(true);
              }}
              className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F2444] hover:bg-[#183B70] rounded-md transition-colors shadow-xs self-start md:self-auto shrink-0"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>Establish New Docket</span>
            </button>
          )}
        </div>

        {/* METRICS SUMMARY CARDS */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mt-6 pt-5 border-t border-slate-100">
          <div className="p-3 bg-slate-50/70 border border-slate-200/80 rounded-md">
            <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide">Total Portfolios</span>
            <p className="text-base font-bold text-[#0F2444] font-mono mt-0.5">{stats.total}</p>
          </div>

          <div className="p-3 bg-emerald-50/70 border border-emerald-200/80 rounded-md">
            <span className="text-[10px] font-semibold text-emerald-700 uppercase tracking-wide">Active</span>
            <p className="text-base font-bold text-emerald-800 font-mono mt-0.5">{stats.active}</p>
          </div>

          <div className="p-3 bg-slate-50/70 border border-slate-200/80 rounded-md">
            <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide">Draft</span>
            <p className="text-base font-bold text-slate-700 font-mono mt-0.5">{stats.draft}</p>
          </div>

          <div className="p-3 bg-amber-50/70 border border-amber-200/80 rounded-md">
            <span className="text-[10px] font-semibold text-amber-700 uppercase tracking-wide">Suspended</span>
            <p className="text-base font-bold text-amber-800 font-mono mt-0.5">{stats.suspended}</p>
          </div>

          <div className="p-3 bg-slate-50/70 border border-slate-200/80 rounded-md">
            <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide">Projects Managed</span>
            <p className="text-base font-bold text-slate-900 font-mono mt-0.5">{stats.totalProjects}</p>
          </div>

          <div className="p-3 bg-slate-50/70 border border-slate-200/80 rounded-md">
            <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide">Combined Budget</span>
            <p className="text-base font-bold text-[#C5A059] font-mono mt-0.5">{formatKES(stats.totalBudget)}</p>
          </div>
        </div>
      </div>

      {/* SEARCH & FILTER CONTROLS */}
      <div className="bg-white rounded-lg border border-slate-200 p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
        <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 flex-1 max-w-md">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            <input
              type="text"
              placeholder="Search by docket name, abbreviation, or mandate..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full border border-slate-300 rounded pl-8 pr-3 py-1.5 text-xs focus:outline-hidden focus:border-[#0F2444]"
            />
          </div>
          <button
            type="submit"
            className="px-3 py-1.5 bg-slate-800 text-white font-medium rounded hover:bg-slate-700 transition-colors"
          >
            Search
          </button>
        </form>

        {/* Status Filter Tabs */}
        <div className="flex items-center gap-1 border border-slate-200 p-0.5 rounded-md bg-slate-50 shrink-0">
          {(['all', 'active', 'draft', 'suspended'] as const).map(tab => (
            <button
              key={tab}
              onClick={() => setStatusFilter(tab)}
              className={`px-3 py-1 rounded text-xs font-semibold capitalize transition-colors ${
                statusFilter === tab
                  ? 'bg-white text-[#0F2444] shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              {tab === 'all' ? `All (${stats.total})` : `${tab} (${(stats as any)[tab] || 0})`}
            </button>
          ))}
        </div>
      </div>

      {/* DOCKETS GRID */}
      {loading ? (
        <div className="p-12 text-center text-xs text-slate-500 animate-pulse bg-white rounded-lg border border-slate-200">
          Loading County Dockets Directory...
        </div>
      ) : dockets.length === 0 ? (
        <div className="p-12 text-center text-xs text-slate-400 bg-white rounded-lg border border-slate-200">
          No county ministerial portfolios found matching your search criteria.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
          {dockets.map(d => (
            <div
              key={d.id}
              className="bg-white rounded-lg border border-slate-200 p-5 flex flex-col justify-between shadow-xs"
            >
              <div>
                {/* Header Row */}
                <div className="flex items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 bg-[#0F2444] text-[#C5A059] text-xs font-mono font-bold rounded">
                      {d.abbreviation}
                    </span>
                    <StatusBadge status={d.status} />
                    {d.is_provisioned === 1 && (
                      <span className="text-[10px] text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded font-mono font-bold">
                        Provisioned
                      </span>
                    )}
                  </div>
                  <span className="text-xs text-slate-400 font-mono">
                    {d.departments?.length || 0} Depts
                  </span>
                </div>

                <h3
                  onClick={() => setSelectedDocketId(d.id)}
                  className="text-sm font-bold text-slate-900 hover:text-[#0F2444] cursor-pointer"
                >
                  {d.name}
                </h3>
                <p className="text-xs text-slate-500 mt-1 line-clamp-2 leading-relaxed">
                  {d.description}
                </p>

                {/* Leadership Snippet */}
                <div className="mt-4 pt-3 border-t border-slate-100 grid grid-cols-2 gap-2 text-[11px]">
                  <div>
                    <span className="text-slate-400 uppercase text-[10px] font-medium">Assigned CECM:</span>
                    <p className="font-semibold text-slate-800 truncate">
                      {d.cecm_name || 'Substantive Unassigned'}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-400 uppercase text-[10px] font-medium">Chief Officer:</span>
                    <p className="font-semibold text-slate-800 truncate">
                      {d.chief_officer_name || 'Substantive Unassigned'}
                    </p>
                  </div>
                </div>

                {/* Modules pill preview */}
                <div className="mt-3 pt-2 border-t border-slate-100 flex flex-wrap gap-1">
                  {d.operational_modules?.slice(0, 4).map((mod, i) => (
                    <span key={i} className="text-[10px] px-1.5 py-0.5 bg-slate-100 text-slate-600 rounded capitalize">
                      {mod.replace(/_/g, ' ')}
                    </span>
                  ))}
                  {(d.operational_modules?.length || 0) > 4 && (
                    <span className="text-[10px] px-1.5 py-0.5 bg-slate-100 text-slate-400 rounded">
                      +{d.operational_modules.length - 4} more
                    </span>
                  )}
                </div>
              </div>

              {/* Bottom stats & Actions */}
              <div className="mt-4 pt-3 border-t border-slate-100 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-3 text-slate-600 font-mono">
                    <span><strong>{d.projectCount || 0}</strong> projects</span>
                    <span className="text-slate-300">·</span>
                    <span>{formatKES(d.totalBudget || 0)}</span>
                  </div>

                  <button
                    onClick={() => setSelectedDocketId(d.id)}
                    className="text-[#C5A059] font-bold flex items-center gap-1 hover:underline cursor-pointer"
                  >
                    <span>Open Workspace</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Administration Row */}
                {canAdminister && (
                  <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-1.5 text-[11px]">
                    <button
                      onClick={() => {
                        setActiveDocketForAction(d);
                        setReconfigModulesList(d.operational_modules || []);
                        setShowReconfigModal(true);
                      }}
                      className="px-2 py-1 text-slate-600 hover:text-slate-900 bg-slate-50 hover:bg-slate-100 rounded border border-slate-200"
                    >
                      Modules
                    </button>

                    <button
                      onClick={() => openAuditHistory(d)}
                      className="px-2 py-1 text-slate-600 hover:text-slate-900 bg-slate-50 hover:bg-slate-100 rounded border border-slate-200"
                    >
                      Audit
                    </button>

                    {d.status === 'active' ? (
                      <button
                        onClick={() => {
                          setActiveDocketForAction(d);
                          setShowSuspendModal(true);
                        }}
                        className="px-2 py-1 text-rose-700 bg-rose-50 hover:bg-rose-100 rounded border border-rose-200"
                      >
                        Suspend
                      </button>
                    ) : (
                      <button
                        onClick={() => {
                          setActiveDocketForAction(d);
                          setShowActivateModal(true);
                        }}
                        className="px-2 py-1 text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded border border-emerald-200 font-semibold"
                      >
                        Activate
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ===================================================================== */}
      {/* 4-STEP DOCKET CREATION WIZARD MODAL */}
      {/* ===================================================================== */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-lg shadow-xl border border-slate-200 w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden text-xs">
            {/* Modal Header */}
            <div className="p-4 bg-[#0F2444] text-white flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold">Establish New County Ministerial Docket</h3>
                <p className="text-[11px] text-slate-300">
                  Step {currentStep} of 4 · Elgeyo-Marakwet Executive Portfolio Setup
                </p>
              </div>
              <button
                onClick={() => setShowCreateModal(false)}
                className="text-slate-300 hover:text-white p-1 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Error notifications */}
            {validationErrors.length > 0 && (
              <div className="bg-rose-50 border-b border-rose-200 p-3 text-rose-700 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">Validation Error(s):</p>
                  <ul className="list-disc list-inside mt-0.5 space-y-0.5">
                    {validationErrors.map((e, idx) => (
                      <li key={idx}>{e}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}

            {/* Modal Body */}
            <div className="p-5 overflow-y-auto flex-1 space-y-4">
              {/* Step 1: Basics */}
              {currentStep === 1 && (
                <div className="space-y-4">
                  <div>
                    <label className="block font-semibold text-slate-800 mb-1">
                      Docket Full Name *
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Youth Affairs, Sports, Talent Development & Cultural Heritage"
                      value={name}
                      onChange={e => setName(e.target.value)}
                      className="w-full border border-slate-300 rounded px-3 py-2 text-xs focus:outline-hidden focus:border-[#0F2444]"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-800 mb-1">
                        Abbreviation / Code *
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. YASTD"
                        value={abbreviation}
                        onChange={e => setAbbreviation(e.target.value.toUpperCase())}
                        className="w-full border border-slate-300 rounded px-3 py-2 text-xs font-mono font-bold focus:outline-hidden focus:border-[#0F2444]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-800 mb-1">
                      Constitutional Mandate & Description *
                    </label>
                    <textarea
                      rows={3}
                      placeholder="Detail the portfolio's strategic jurisdiction, devolved statutory functions, and policy objectives in Elgeyo-Marakwet..."
                      value={description}
                      onChange={e => setDescription(e.target.value)}
                      className="w-full border border-slate-300 rounded px-3 py-2 text-xs focus:outline-hidden focus:border-[#0F2444]"
                    />
                  </div>
                </div>
              )}

              {/* Step 2: Leadership & Departments */}
              {currentStep === 2 && (
                <div className="space-y-4">
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded">
                    <p className="font-semibold text-slate-800 mb-2">Executive Leadership Appointments</p>
                    <div className="space-y-3">
                      <div>
                        <label className="block text-[11px] text-slate-600 mb-1">Assigned CECM</label>
                        <select
                          value={cecmUserId}
                          onChange={e => setCecmUserId(e.target.value)}
                          className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs bg-white"
                        >
                          <option value="">Unassigned (Substantive vacancy)</option>
                          {users.map(u => (
                            <option key={u.id} value={u.id}>
                              {u.full_name} ({u.designation})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] text-slate-600 mb-1">Chief Officer (Accounting Officer)</label>
                        <select
                          value={chiefOfficerUserId}
                          onChange={e => setChiefOfficerUserId(e.target.value)}
                          className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs bg-white"
                        >
                          <option value="">Unassigned (Substantive vacancy)</option>
                          {users.map(u => (
                            <option key={u.id} value={u.id}>
                              {u.full_name} ({u.designation})
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* Dynamic Departments list */}
                  <div>
                    <label className="block font-semibold text-slate-800 mb-1">
                      Constituent Departments ({departments.length})
                    </label>
                    <div className="flex gap-2 mb-2">
                      <input
                        type="text"
                        placeholder="Add department name..."
                        value={newDeptInput}
                        onChange={e => setNewDeptInput(e.target.value)}
                        className="flex-1 border border-slate-300 rounded px-3 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={handleAddDept}
                        className="px-3 py-1.5 bg-slate-800 text-white rounded font-medium"
                      >
                        Add Dept
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {departments.map((dept, idx) => (
                        <span
                          key={idx}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-slate-100 text-slate-800 rounded border border-slate-200"
                        >
                          <span>{dept}</span>
                          <button
                            type="button"
                            onClick={() => handleRemoveDept(idx)}
                            className="text-slate-400 hover:text-rose-600"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Step 3: Modules, Categories & KPIs */}
              {currentStep === 3 && (
                <div className="space-y-4">
                  <div>
                    <label className="block font-semibold text-slate-800 mb-1.5">
                      Operational Modules to Auto-Provision
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        { id: 'projects', label: 'Development Projects Ledger' },
                        { id: 'budget_expenditure', label: 'Vote Head & Budget Accounting' },
                        { id: 'inspections', label: 'Field Quality Inspections' },
                        { id: 'service_infrastructure', label: 'Service & Infrastructure Directory' },
                        { id: 'custom_forms', label: 'Custom Forms & Surveys' },
                        { id: 'reports_analytics', label: 'Statutory & Docket Reporting' },
                      ].map(mod => (
                        <label
                          key={mod.id}
                          className="flex items-center gap-2 p-2 border border-slate-200 rounded cursor-pointer hover:bg-slate-50"
                        >
                          <input
                            type="checkbox"
                            checked={operationalModules.includes(mod.id)}
                            onChange={() => toggleModule(mod.id)}
                            className="rounded text-[#0F2444]"
                          />
                          <span className="text-slate-800 font-medium">{mod.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  {/* Project categories */}
                  <div>
                    <label className="block font-semibold text-slate-800 mb-1">Project Categories</label>
                    <div className="flex gap-2 mb-2">
                      <input
                        type="text"
                        placeholder="Add category (e.g. Gravity Schemes)..."
                        value={newCatInput}
                        onChange={e => setNewCatInput(e.target.value)}
                        className="flex-1 border border-slate-300 rounded px-3 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={handleAddCat}
                        className="px-3 py-1.5 bg-slate-800 text-white rounded font-medium"
                      >
                        Add Category
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {projectCategories.map((cat, idx) => (
                        <span
                          key={idx}
                          className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-slate-100 text-slate-800 rounded border border-slate-200"
                        >
                          <span>{cat}</span>
                          <button
                            type="button"
                            onClick={() => handleRemoveCat(idx)}
                            className="text-slate-400 hover:text-rose-600"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* CIDP KPIs */}
                  <div>
                    <label className="block font-semibold text-slate-800 mb-1">
                      CIDP Key Performance Indicators ({kpis.length})
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mb-2">
                      <input
                        type="text"
                        placeholder="Indicator title..."
                        value={newKpiName}
                        onChange={e => setNewKpiName(e.target.value)}
                        className="sm:col-span-1 border border-slate-300 rounded px-2.5 py-1.5 text-xs"
                      />
                      <input
                        type="text"
                        placeholder="Target (e.g. 85%)..."
                        value={newKpiTarget}
                        onChange={e => setNewKpiTarget(e.target.value)}
                        className="border border-slate-300 rounded px-2.5 py-1.5 text-xs"
                      />
                      <div className="flex gap-1">
                        <select
                          value={newKpiFreq}
                          onChange={e => setNewKpiFreq(e.target.value)}
                          className="border border-slate-300 rounded px-2 py-1.5 text-xs flex-1 bg-white"
                        >
                          <option value="Monthly">Monthly</option>
                          <option value="Quarterly">Quarterly</option>
                          <option value="Annual">Annual</option>
                        </select>
                        <button
                          type="button"
                          onClick={handleAddKpi}
                          className="px-2.5 py-1.5 bg-slate-800 text-white rounded font-medium"
                        >
                          Add
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1">
                      {kpis.map((kpi, idx) => (
                        <div
                          key={idx}
                          className="flex items-center justify-between p-2 bg-slate-50 border border-slate-200 rounded text-xs"
                        >
                          <div>
                            <span className="font-semibold text-slate-800">{kpi.name}</span>
                            <span className="text-slate-400 ml-2">({kpi.frequency})</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-[#0F2444]">{kpi.target}</span>
                            <button
                              type="button"
                              onClick={() => handleRemoveKpi(idx)}
                              className="text-slate-400 hover:text-rose-600"
                            >
                              ×
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Step 4: VALIDATION & LIVE PREVIEW BEFORE ACTIVATION */}
              {currentStep === 4 && previewData && (
                <div className="space-y-4">
                  <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-lg">
                    <div className="flex items-center gap-2 text-emerald-800 font-bold text-sm mb-1">
                      <FileCheck className="w-5 h-5" />
                      Docket Validation Succeeded · Ready for Official Activation
                    </div>
                    <p className="text-emerald-700 text-xs">
                      All structural, statutory, and role validations have passed. The <code>DocketProvisioningService</code> will execute the 11-step provisioning sequence upon confirmation.
                    </p>
                  </div>

                  <div className="border border-slate-200 rounded-lg p-4 space-y-3 bg-slate-50">
                    <div className="flex justify-between items-center pb-2 border-b border-slate-200">
                      <span className="text-slate-500 font-medium">Proposed Ministerial Portfolio:</span>
                      <span className="font-bold text-slate-900 text-sm">
                        {name} <span className="text-[#0F2444] font-mono">({abbreviation})</span>
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div>
                        <span className="text-slate-500">Departments Configured:</span>
                        <p className="font-semibold text-slate-800">{departments.length} Directorates</p>
                      </div>
                      <div>
                        <span className="text-slate-500">Operational Modules:</span>
                        <p className="font-semibold text-slate-800">{operationalModules.length} Modules Active</p>
                      </div>
                      <div>
                        <span className="text-slate-500">CIDP Indicators:</span>
                        <p className="font-semibold text-slate-800">{kpis.length} Tracked KPIs</p>
                      </div>
                      <div>
                        <span className="text-slate-500">Provisioned Registers:</span>
                        <p className="font-semibold text-slate-800">Projects, Budgets, Assets</p>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-200">
                      <span className="text-slate-500 text-[11px] block mb-1">Audit Policy:</span>
                      <p className="text-[11px] text-slate-700 bg-white p-2 rounded border border-slate-200 font-mono">
                        {previewData.provisioningSummary?.auditPolicy}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer Controls */}
            <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
              {currentStep > 1 && (
                <button
                  type="button"
                  onClick={() => setCurrentStep(currentStep - 1)}
                  className="px-3.5 py-1.5 border border-slate-300 rounded font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Back
                </button>
              )}
              {currentStep === 1 && <div />}

              <div className="flex items-center gap-2">
                {currentStep < 3 && (
                  <button
                    type="button"
                    onClick={() => {
                      if (!name || !abbreviation || !description) {
                        setValidationErrors(['Name, abbreviation, and description are required.']);
                        return;
                      }
                      setValidationErrors([]);
                      setCurrentStep(currentStep + 1);
                    }}
                    className="px-4 py-2 bg-[#0F2444] text-white rounded font-semibold hover:bg-[#183B70]"
                  >
                    Next Step →
                  </button>
                )}

                {currentStep === 3 && (
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={handleProceedToPreview}
                    className="px-4 py-2 bg-[#0F2444] text-white rounded font-semibold hover:bg-[#183B70] flex items-center gap-1.5"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Validate & Preview Docket</span>
                  </button>
                )}

                {currentStep === 4 && (
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={handleActivateDocket}
                    className="px-4 py-2 bg-emerald-700 text-white rounded font-semibold hover:bg-emerald-800 flex items-center gap-1.5 shadow-xs"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{isSubmitting ? 'Provisioning...' : 'Activate & Provision Workspace'}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* QUICK SUSPEND MODAL */}
      {showSuspendModal && activeDocketForAction && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl border border-slate-200 w-full max-w-md p-5 text-xs space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2 bg-rose-100 text-rose-700 rounded-full shrink-0">
                <Ban className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Suspend Ministerial Docket</h3>
                <p className="text-slate-600 mt-1">
                  Suspend <strong>{activeDocketForAction.name}</strong>?
                </p>
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-800 mb-1">
                Executive Suspension Reason *
              </label>
              <textarea
                rows={3}
                required
                placeholder="State the executive directive or portfolio restructuring reason..."
                value={suspendReason}
                onChange={e => setSuspendReason(e.target.value)}
                className="w-full border border-slate-300 rounded p-2 text-xs"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowSuspendModal(false)}
                className="px-3 py-1.5 text-slate-600 font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSubmitting || !suspendReason.trim()}
                onClick={executeSuspend}
                className="px-4 py-1.5 bg-rose-700 text-white font-semibold rounded hover:bg-rose-800 disabled:opacity-50"
              >
                {isSubmitting ? 'Suspending...' : 'Confirm Suspension'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* QUICK ACTIVATE MODAL */}
      {showActivateModal && activeDocketForAction && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl border border-slate-200 w-full max-w-md p-5 text-xs space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2 bg-emerald-100 text-emerald-800 rounded-full shrink-0">
                <Play className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Activate Docket Workspace</h3>
                <p className="text-slate-600 mt-1">
                  Execute <code>DocketProvisioningService</code> for <strong>{activeDocketForAction.name}</strong>.
                </p>
              </div>
            </div>

            <p className="text-slate-500 text-[11px] leading-relaxed">
              This will provision and verify module instances, register default audit instruments, and unlock live project and budget entries.
            </p>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowActivateModal(false)}
                className="px-3 py-1.5 text-slate-600 font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={executeActivate}
                className="px-4 py-1.5 bg-emerald-700 text-white font-semibold rounded hover:bg-emerald-800"
              >
                {isSubmitting ? 'Provisioning...' : 'Confirm Activation'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* QUICK RECONFIGURE MODAL */}
      {showReconfigModal && activeDocketForAction && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl border border-slate-200 w-full max-w-md p-5 text-xs space-y-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Reconfigure Modules</h3>
              <p className="text-slate-500 mt-0.5">
                Toggle operational modules for <strong>{activeDocketForAction.abbreviation}</strong>
              </p>
            </div>

            <div className="space-y-2">
              {[
                { id: 'projects', label: 'Development Projects Ledger' },
                { id: 'budget_expenditure', label: 'Vote Head & Budget Accounting' },
                { id: 'inspections', label: 'Field Quality Inspections' },
                { id: 'service_infrastructure', label: 'Service & Infrastructure Directory' },
                { id: 'custom_forms', label: 'Custom Forms & Surveys' },
                { id: 'reports_analytics', label: 'Statutory & Docket Reporting' },
              ].map(m => (
                <label
                  key={m.id}
                  className="flex items-center justify-between p-2.5 border border-slate-200 rounded cursor-pointer hover:bg-slate-50"
                >
                  <span className="font-semibold text-slate-800">{m.label}</span>
                  <input
                    type="checkbox"
                    checked={reconfigModulesList.includes(m.id)}
                    onChange={() => {
                      if (reconfigModulesList.includes(m.id)) {
                        setReconfigModulesList(reconfigModulesList.filter(x => x !== m.id));
                      } else {
                        setReconfigModulesList([...reconfigModulesList, m.id]);
                      }
                    }}
                    className="rounded text-[#0F2444]"
                  />
                </label>
              ))}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowReconfigModal(false)}
                className="px-3 py-1.5 text-slate-600 font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={executeReconfigure}
                className="px-4 py-1.5 bg-[#0F2444] text-white font-semibold rounded hover:bg-[#183B70]"
              >
                {isSubmitting ? 'Saving...' : 'Save Modules'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* QUICK AUDIT HISTORY MODAL */}
      {showAuditModal && activeDocketForAction && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl border border-slate-200 w-full max-w-xl p-5 text-xs space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Docket Audit History: {activeDocketForAction.name}
                </h3>
                <p className="text-[11px] text-slate-500 font-mono">Immutable Configuration Ledger</p>
              </div>
              <button onClick={() => setShowAuditModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>

            {auditLogsList.length === 0 ? (
              <p className="text-slate-400 text-center py-6">No historical change logs recorded for this portfolio.</p>
            ) : (
              <div className="divide-y divide-slate-100 space-y-2">
                {auditLogsList.map(item => (
                  <div key={item.id} className="pt-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-[10px] uppercase px-1.5 py-0.5 bg-slate-100 rounded text-slate-800">
                        {item.change_type}
                      </span>
                      <span className="font-mono text-slate-400 text-[10px]">{item.timestamp}</span>
                    </div>
                    <p className="font-semibold text-slate-800 mt-1">{item.reason}</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      By: <strong>{item.changer_name || 'Executive Officer'}</strong> ({item.changer_role || 'Executive'})
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
