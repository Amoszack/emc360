import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../lib/api';
import type {
  Docket,
  Project,
  BudgetVoteHead,
  Inspection,
  ServiceInfrastructureAsset,
  CustomForm,
  FormSubmission,
  DocketReport,
  DocketAuditHistoryEntry,
  FormFieldDefinition,
  DocketPerformanceIntelligence,
} from '../../types';
import { StatusBadge } from '../common/StatusBadge';
import { DepartmentalUserManagement } from './DepartmentalUserManagement';
import { DocketHealthOperations } from './DocketHealthOperations';
import { DocketSectorRegisters } from './DocketSectorRegisters';
import { DocketServiceDeliveryEngine } from './DocketServiceDeliveryEngine';
import {
  ArrowLeft,
  Building2,
  ShieldCheck,
  Layers,
  FolderGit2,
  Coins,
  FileText,
  CheckCircle2,
  AlertCircle,
  Calendar,
  PlusCircle,
  Wrench,
  Star,
  MapPin,
  SlidersHorizontal,
  History,
  Ban,
  Play,
  RefreshCw,
  FilePlus,
  Send,
  Eye,
  Download,
  Search,
  Filter,
  Check,
  X,
  ChevronRight,
  ClipboardCheck,
  Users,
} from 'lucide-react';

interface DocketWorkspaceProps {
  docketId: string;
  onBack?: () => void;
  onSelectProject?: (projectId: string) => void;
}

export const DocketWorkspace: React.FC<DocketWorkspaceProps> = ({
  docketId,
  onBack,
  onSelectProject,
}) => {
  const { user, isGovernor, hasRole } = useAuth();

  // Core Data States
  const [docket, setDocket] = useState<(Docket & { projectList: Project[]; departmentList: any[] }) | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<string>('overview');

  // Sub-modules Data
  const [budgets, setBudgets] = useState<BudgetVoteHead[]>([]);
  const [inspections, setInspections] = useState<Inspection[]>([]);
  const [assets, setAssets] = useState<ServiceInfrastructureAsset[]>([]);
  const [customForms, setCustomForms] = useState<CustomForm[]>([]);
  const [reports, setReports] = useState<DocketReport[]>([]);
  const [auditHistory, setAuditHistory] = useState<DocketAuditHistoryEntry[]>([]);
  const [perfIntel, setPerfIntel] = useState<DocketPerformanceIntelligence | null>(null);
  const [perfFy, setPerfFy] = useState<string>('all');
  const [perfSubCounty, setPerfSubCounty] = useState<string>('all');
  const [perfStatus, setPerfStatus] = useState<string>('all');

  // Action / Modal States
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Modals
  const [showSuspendModal, setShowSuspendModal] = useState(false);
  const [suspendReason, setSuspendReason] = useState('');

  const [showActivateModal, setShowActivateModal] = useState(false);

  const [showReconfigureModal, setShowReconfigureModal] = useState(false);
  const [reconfigModules, setReconfigModules] = useState<string[]>([]);

  // Module Mutation Modals
  const [showAddProjectModal, setShowAddProjectModal] = useState(false);
  const [newProjectTitle, setNewProjectTitle] = useState('');
  const [newProjectSubCounty, setNewProjectSubCounty] = useState('Keiyo North');
  const [newProjectWard, setNewProjectWard] = useState('Tambach');
  const [newProjectBudget, setNewProjectBudget] = useState('5000000');
  const [newProjectCategory, setNewProjectCategory] = useState('');

  const [showAddBudgetModal, setShowAddBudgetModal] = useState(false);
  const [newVoteHeadCode, setNewVoteHeadCode] = useState('');
  const [newVoteHeadName, setNewVoteHeadName] = useState('');
  const [newRecurrentAlloc, setNewRecurrentAlloc] = useState('10000000');
  const [newDevAlloc, setNewDevAlloc] = useState('25000000');

  const [showAddAssetModal, setShowAddAssetModal] = useState(false);
  const [newAssetName, setNewAssetName] = useState('');
  const [newAssetCategory, setNewAssetCategory] = useState('Water Supply & Boreholes');
  const [newAssetSubCounty, setNewAssetSubCounty] = useState('Keiyo North');
  const [newAssetWard, setNewAssetWard] = useState('Tambach');
  const [newAssetCondition, setNewAssetCondition] = useState<'excellent' | 'good' | 'fair' | 'critical'>('good');

  const [showFormBuilderModal, setShowFormBuilderModal] = useState(false);
  const [newFormTitle, setNewFormTitle] = useState('');
  const [newFormDescription, setNewFormDescription] = useState('');
  const [newFormFields, setNewFormFields] = useState<FormFieldDefinition[]>([
    { key: 'facility_name', label: 'Facility / Scheme Name', type: 'text', required: true, displayOrder: 1, active: true },
    { key: 'operational_status', label: 'Operational Status', type: 'dropdown', options: ['Operational', 'Partially Operational', 'Non-Functional'], required: true, displayOrder: 2, active: true },
    { key: 'officer_notes', label: 'Officer Assessment Notes', type: 'textarea', required: false, displayOrder: 3, active: true },
  ]);

  const [activeFormToRun, setActiveFormToRun] = useState<CustomForm | null>(null);
  const [formResponses, setFormResponses] = useState<Record<string, any>>({});
  const [formSubmissions, setFormSubmissions] = useState<FormSubmission[]>([]);
  const [showSubmissionsModal, setShowSubmissionsModal] = useState(false);

  const [showReportModal, setShowReportModal] = useState(false);
  const [reportTitle, setReportTitle] = useState('');
  const [reportPeriod, setReportPeriod] = useState('Monthly (October 2026)');
  const [reportExecutiveSummary, setReportExecutiveSummary] = useState('');

  // Fetch Docket & Sub-data
  const fetchAllData = async () => {
    try {
      setLoading(true);
      const docketData = await api.getDocket(docketId);
      setDocket(docketData);
      setReconfigModules(docketData.operational_modules || []);

      // Fetch module records in parallel
      const [budgetsRes, inspRes, assetsRes, formsRes, repRes, histRes, perfRes] = await Promise.allSettled([
        api.getBudgets({ docketId }),
        api.getInspections({ docketId }),
        api.getDocketAssets(docketId),
        api.getCustomForms(docketId),
        api.getDocketReports(docketId),
        api.getDocketAuditHistory(docketId),
        api.getDocketPerformanceIntelligence(docketId, {
          financialYear: perfFy,
          subCounty: perfSubCounty,
          status: perfStatus,
        }),
      ]);

      if (budgetsRes.status === 'fulfilled') setBudgets(budgetsRes.value);
      if (inspRes.status === 'fulfilled') setInspections(inspRes.value);
      if (assetsRes.status === 'fulfilled') setAssets(assetsRes.value);
      if (formsRes.status === 'fulfilled') setCustomForms(formsRes.value);
      if (repRes.status === 'fulfilled') setReports(repRes.value);
      if (histRes.status === 'fulfilled') setAuditHistory(histRes.value);
      if (perfRes.status === 'fulfilled') setPerfIntel(perfRes.value);
    } catch (err: any) {
      console.error('Error fetching docket workspace:', err);
      setActionError(err.message || 'Failed to load docket workspace data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAllData();
  }, [docketId]);

  useEffect(() => {
    api.getDocketPerformanceIntelligence(docketId, {
      financialYear: perfFy,
      subCounty: perfSubCounty,
      status: perfStatus,
    }).then(setPerfIntel).catch(() => {});
  }, [docketId, perfFy, perfSubCounty, perfStatus]);

  const isSuspended = docket?.status === 'suspended';

  // Format Currency
  const formatKES = (val: number) => {
    if (val >= 1_000_000_000) return `KES ${(val / 1_000_000_000).toFixed(2)}B`;
    if (val >= 1_000_000) return `KES ${(val / 1_000_000).toFixed(1)}M`;
    if (val >= 1_000) return `KES ${(val / 1_000).toFixed(0)}K`;
    return `KES ${val.toLocaleString()}`;
  };

  // Check if an operational module is enabled
  const hasModule = (moduleKey: string) => {
    if (!docket?.operational_modules) return false;
    return docket.operational_modules.some(
      (m: string) => m.toLowerCase().includes(moduleKey.toLowerCase()) || moduleKey.toLowerCase().includes(m.toLowerCase())
    );
  };

  // Actions
  const handleSuspend = async () => {
    if (!suspendReason.trim()) {
      setActionError('Executive suspension reason is required.');
      return;
    }
    try {
      setIsSubmitting(true);
      setActionError(null);
      await api.suspendDocket(docketId, suspendReason.trim());
      setActionSuccess(`Docket '${docket?.name}' has been suspended. Operational submissions are restricted.`);
      setShowSuspendModal(false);
      setSuspendReason('');
      await fetchAllData();
    } catch (err: any) {
      setActionError(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleActivate = async () => {
    try {
      setIsSubmitting(true);
      setActionError(null);
      const res = await api.activateDocket(docketId);
      setActionSuccess(`Docket workspace provisioned and reactivated successfully.`);
      setShowActivateModal(false);
      await fetchAllData();
    } catch (err: any) {
      setActionError(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReconfigure = async () => {
    try {
      setIsSubmitting(true);
      setActionError(null);
      await api.reconfigureModules(docketId, reconfigModules);
      setActionSuccess('Operational module suite reconfigured successfully.');
      setShowReconfigureModal(false);
      await fetchAllData();
    } catch (err: any) {
      setActionError(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSuspended) return;
    try {
      setIsSubmitting(true);
      setActionError(null);
      await api.createProject({
        title: newProjectTitle,
        docketId,
        subCounty: newProjectSubCounty,
        ward: newProjectWard,
        budgetAllocated: Number(newProjectBudget) || 1000000,
        financialYear: '2024/2025',
        projectCategory: newProjectCategory || 'Infrastructure',
      });
      setActionSuccess(`New capital project '${newProjectTitle}' registered in ${docket?.abbreviation}.`);
      setShowAddProjectModal(false);
      setNewProjectTitle('');
      await fetchAllData();
    } catch (err: any) {
      setActionError(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCreateBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSuspended) return;
    try {
      setIsSubmitting(true);
      setActionError(null);
      await api.createBudget({
        docketId,
        voteHeadCode: newVoteHeadCode,
        voteHeadName: newVoteHeadName,
        financialYear: '2024/2025',
        recurrentAllocation: Number(newRecurrentAlloc) || 0,
        developmentAllocation: Number(newDevAlloc) || 0,
      });
      setActionSuccess(`Vote Head '${newVoteHeadCode}' established in docket budget ledger.`);
      setShowAddBudgetModal(false);
      setNewVoteHeadCode('');
      setNewVoteHeadName('');
      await fetchAllData();
    } catch (err: any) {
      setActionError(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCreateAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSuspended) return;
    try {
      setIsSubmitting(true);
      setActionError(null);
      const res = await api.createDocketAsset(docketId, {
        name: newAssetName,
        category: newAssetCategory,
        subCounty: newAssetSubCounty,
        ward: newAssetWard,
        conditionStatus: newAssetCondition,
        operationalStatus: newAssetCondition === 'critical' ? 'non_functional' : 'operational',
      });
      setActionSuccess(`Asset registered successfully with County Code: ${res.assetCode}`);
      setShowAddAssetModal(false);
      setNewAssetName('');
      await fetchAllData();
    } catch (err: any) {
      setActionError(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCreateCustomForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSuspended) return;
    try {
      setIsSubmitting(true);
      setActionError(null);
      await api.createCustomForm(docketId, {
        title: newFormTitle,
        description: newFormDescription,
        category: 'inspection',
        fieldsSchema: newFormFields,
      });
      setActionSuccess(`Dynamic form '${newFormTitle}' created and published version 1.`);
      setShowFormBuilderModal(false);
      setNewFormTitle('');
      setNewFormDescription('');
      await fetchAllData();
    } catch (err: any) {
      setActionError(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOpenFormRunner = async (form: CustomForm) => {
    try {
      const fullForm = await api.getCustomForm(form.id);
      setActiveFormToRun(fullForm);
      setFormResponses({});
    } catch (err: any) {
      setActionError(err.message);
    }
  };

  const handleSubmitFormResponses = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeFormToRun || isSuspended) return;
    try {
      setIsSubmitting(true);
      setActionError(null);
      await api.submitCustomForm(activeFormToRun.id, formResponses);
      setActionSuccess(`Field response for '${activeFormToRun.title}' successfully recorded with server-side validation.`);
      setActiveFormToRun(null);
      setFormResponses({});
      await fetchAllData();
    } catch (err: any) {
      setActionError(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleViewSubmissions = async (form: CustomForm) => {
    try {
      const subs = await api.getFormSubmissions(form.id);
      setFormSubmissions(subs);
      setShowSubmissionsModal(true);
    } catch (err: any) {
      setActionError(err.message);
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSuspended) return;
    try {
      setIsSubmitting(true);
      setActionError(null);
      await api.submitDocketReport(docketId, {
        reportTitle,
        reportingPeriod: reportPeriod,
        financialYear: '2024/2025',
        content: {
          summary: reportExecutiveSummary,
          projectCount: docket?.projectList?.length || 0,
          totalBudget: docket?.totalBudget || 0,
          totalExpenditure: docket?.totalExpenditure || 0,
        },
      });
      setActionSuccess(`Statutory report '${reportTitle}' submitted for County Executive review.`);
      setShowReportModal(false);
      setReportTitle('');
      setReportExecutiveSummary('');
      await fetchAllData();
    } catch (err: any) {
      setActionError(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="p-12 text-center text-xs text-slate-500 animate-pulse flex flex-col items-center gap-3">
        <div className="w-8 h-8 border-2 border-[#0F2444] border-t-[#C5A059] rounded-full animate-spin" />
        <p className="font-mono">Provisioning & Rendering Docket Operational Workspace...</p>
      </div>
    );
  }

  if (!docket) {
    return (
      <div className="p-8 text-center text-xs text-slate-500 bg-white rounded-lg border border-slate-200">
        <AlertCircle className="w-8 h-8 text-slate-400 mx-auto mb-2" />
        <p className="font-semibold text-slate-800">Docket Not Found</p>
        <button onClick={onBack} className="mt-4 px-4 py-2 bg-[#0F2444] text-white rounded text-xs">
          Return to Registry
        </button>
      </div>
    );
  }

  // Calculate budget stats
  const totalAlloc = budgets.reduce((acc, b) => acc + (b.total_allocation || 0), 0) || docket.totalBudget || 0;
  const totalExp = budgets.reduce((acc, b) => acc + (b.expenditure_recorded || 0), 0) || docket.totalExpenditure || 0;
  const absorptionRate = totalAlloc > 0 ? ((totalExp / totalAlloc) * 100).toFixed(1) : '0.0';

  const canAdminister = hasRole('governor', 'deputy_governor', 'sys_admin');
  const isAssignedCECM = user?.role === 'cecm' && user.docket_id === docket.id;
  const isAssignedCO = user?.role === 'chief_officer' && user.docket_id === docket.id;

  return (
    <div className="space-y-6">
      {/* Notifications / Feedback */}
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

      {/* PROMINENT SUSPENSION BANNER */}
      {isSuspended && (
        <div className="bg-amber-50 border-2 border-amber-400/80 rounded-lg p-4 shadow-xs">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="p-2 bg-amber-500 text-white rounded-md mt-0.5">
                <Ban className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="font-bold text-amber-950 text-sm tracking-tight">
                    PORTFOLIO CURRENTLY SUSPENDED BY EXECUTIVE ORDER
                  </h4>
                  <span className="px-2 py-0.5 bg-amber-200 text-amber-900 rounded font-mono text-[10px] font-bold">
                    READ-ONLY MODE
                  </span>
                </div>
                <p className="text-xs text-amber-800 mt-1 max-w-3xl leading-relaxed">
                  In accordance with Elgeyo-Marakwet County Government Administrative Directives, operational data entry (creating projects, committing expenditures, submitting inspection audits, and executing forms) has been locked. Historical registers remain immutable and accessible for oversight.
                </p>
              </div>
            </div>

            {canAdminister && (
              <button
                onClick={() => setShowActivateModal(true)}
                className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md transition-colors shadow-xs shrink-0 self-start md:self-auto"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Reactivate Portfolio</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* WORKSPACE HEADER */}
      <div className="bg-white rounded-lg border border-slate-200 p-6 shadow-xs">
        {/* Navigation Breadcrumb */}
        <div className="flex items-center justify-between mb-4">
          {onBack && user?.role !== 'cecm' ? (
            <button
              onClick={onBack}
              className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to All County Dockets</span>
            </button>
          ) : (
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0F2444] bg-slate-100 border border-slate-200 px-2.5 py-1 rounded">
              <ShieldCheck className="w-3.5 h-3.5 text-[#C5A059]" />
              <span>CECM Authorized Ministerial Portfolio</span>
            </div>
          )}

          <div className="flex items-center gap-2">
            <button
              onClick={() => window.print()}
              className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded transition-colors"
              title="Print Portfolio Digest"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Export Digest</span>
            </button>

            {canAdminister && (
              <>
                <button
                  onClick={() => setShowReconfigureModal(true)}
                  className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded transition-colors"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>Reconfigure Modules</span>
                </button>

                {!isSuspended ? (
                  <button
                    onClick={() => setShowSuspendModal(true)}
                    className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded transition-colors"
                  >
                    <Ban className="w-3.5 h-3.5" />
                    <span>Suspend Docket</span>
                  </button>
                ) : (
                  <button
                    onClick={() => setShowActivateModal(true)}
                    className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded transition-colors"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Activate</span>
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {/* Portfolio Title & Executive Card */}
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
          <div className="space-y-2 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-1 bg-[#0F2444] text-[#C5A059] text-xs font-mono font-bold rounded">
                {docket.abbreviation}
              </span>
              <StatusBadge status={docket.status} />
              <span className="text-xs text-slate-400 font-mono">
                Provisioned v{docket.workspace?.provisioned_version || 1}
              </span>
              <span className="text-slate-300">·</span>
              <span className="text-xs text-slate-500">
                Elgeyo-Marakwet County Government
              </span>
            </div>

            <h1 className="text-2xl font-bold text-[#0F2444] tracking-tight">{docket.name}</h1>
            <p className="text-xs text-slate-600 leading-relaxed">{docket.description}</p>
          </div>

          {/* Ministerial Leadership Overview */}
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 text-xs space-y-2.5 shrink-0 lg:w-80">
            <div className="flex items-center justify-between border-b border-slate-200 pb-1.5">
              <span className="font-bold text-[#0F2444] flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#C5A059]" />
                Ministerial Portfolio Leadership
              </span>
            </div>

            <div>
              <span className="text-[10px] text-slate-400 uppercase font-semibold">Assigned CECM</span>
              <p className="font-bold text-slate-900 mt-0.5">
                {docket.cecm_name || 'Substantive CECM Unassigned'}
              </p>
              {docket.cecm_email && <p className="text-[10px] text-slate-500 font-mono">{docket.cecm_email}</p>}
            </div>

            <div className="pt-1.5 border-t border-slate-100">
              <span className="text-[10px] text-slate-400 uppercase font-semibold">Chief Officer (Accounting Officer)</span>
              <p className="font-semibold text-slate-800 mt-0.5">
                {docket.chief_officer_name || 'Substantive CO Unassigned'}
              </p>
              {docket.chief_officer_email && <p className="text-[10px] text-slate-500 font-mono">{docket.chief_officer_email}</p>}
            </div>

            <div className="pt-1.5 border-t border-slate-100 flex justify-between text-[11px]">
              <span className="text-slate-500">Reporting Cadence:</span>
              <span className="font-semibold text-slate-800">{docket.reporting_requirements?.frequency || 'Monthly'}</span>
            </div>
          </div>
        </div>

        {/* FINANCIAL & OPERATIONAL STATS BAR */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6 pt-5 border-t border-slate-100">
          <div className="p-3 bg-slate-50/70 border border-slate-200/80 rounded-md">
            <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide">Approved Budget</span>
            <p className="text-base font-bold text-[#0F2444] font-mono mt-0.5">{formatKES(totalAlloc)}</p>
          </div>

          <div className="p-3 bg-slate-50/70 border border-slate-200/80 rounded-md">
            <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide">Recorded Expenditure</span>
            <p className="text-base font-bold text-[#C5A059] font-mono mt-0.5">{formatKES(totalExp)}</p>
          </div>

          <div className="p-3 bg-slate-50/70 border border-slate-200/80 rounded-md">
            <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide">Absorption Rate</span>
            <p className="text-base font-bold text-slate-900 font-mono mt-0.5">{absorptionRate}%</p>
          </div>

          <div className="p-3 bg-slate-50/70 border border-slate-200/80 rounded-md">
            <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide">Capital Projects</span>
            <p className="text-base font-bold text-slate-900 font-mono mt-0.5">{docket.projectList?.length || 0}</p>
          </div>
        </div>

        {/* LIVE DOCKET PERFORMANCE INTELLIGENCE & MULTI-DIMENSIONAL FILTERS */}
        {perfIntel && (
          <div className="mt-4 p-3.5 bg-slate-50/70 border border-slate-200 rounded-md flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs tabular-nums">
            <div className="flex flex-wrap items-center gap-4 text-[11px]">
              <span>
                <span className="text-slate-500">Facilities:</span>{' '}
                <strong className="text-slate-900 font-mono">{perfIntel.facilitiesOperational}/{perfIntel.facilitiesTotal}</strong>
              </span>
              <span>
                <span className="text-slate-500">SLA Compliance:</span>{' '}
                <strong className="text-[#14532D] font-mono">{perfIntel.slaCompliancePct}%</strong>
                <span className="text-slate-400 ml-1">({perfIntel.serviceDeliveryResolved}/{perfIntel.serviceDeliveryTotal} cases)</span>
              </span>
              <span>
                <span className="text-slate-500">Audit Score:</span>{' '}
                <strong className="text-slate-900 font-mono">{perfIntel.avgComplianceScore}%</strong>
              </span>
              <span>
                <span className="text-slate-500">Low Stock Alerts:</span>{' '}
                <strong className={perfIntel.lowStockResources > 0 ? 'text-amber-700 font-mono' : 'text-emerald-700 font-mono'}>
                  {perfIntel.lowStockResources}
                </strong>
              </span>
              <span>
                <span className="text-slate-500">Staff:</span>{' '}
                <strong className="text-slate-900 font-mono">{perfIntel.activeStaff}</strong>
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <select
                aria-label="Filter by Financial Year"
                value={perfFy}
                onChange={e => setPerfFy(e.target.value)}
                className="border border-slate-300 rounded px-2 py-1 text-[11px] bg-white"
              >
                <option value="all">All FYs</option>
                <option value="2024/2025">FY 2024/2025</option>
                <option value="2025/2026">FY 2025/2026</option>
              </select>
              <select
                aria-label="Filter by Sub-County"
                value={perfSubCounty}
                onChange={e => setPerfSubCounty(e.target.value)}
                className="border border-slate-300 rounded px-2 py-1 text-[11px] bg-white"
              >
                <option value="all">All Sub-Counties</option>
                <option value="Keiyo North">Keiyo North</option>
                <option value="Keiyo South">Keiyo South</option>
                <option value="Marakwet East">Marakwet East</option>
                <option value="Marakwet West">Marakwet West</option>
              </select>
              <select
                aria-label="Filter by Operational Status"
                value={perfStatus}
                onChange={e => setPerfStatus(e.target.value)}
                className="border border-slate-300 rounded px-2 py-1 text-[11px] bg-white"
              >
                <option value="all">All Statuses</option>
                <option value="ongoing">Ongoing</option>
                <option value="completed">Completed</option>
                <option value="delayed">Delayed</option>
              </select>
            </div>
          </div>
        )}

        {/* DYNAMIC MODULE TABS NAVIGATION */}
        <div className="flex items-center gap-1 border-b border-slate-200 mt-5 pt-1 overflow-x-auto">
          {[
            { id: 'overview', label: 'Mandate & Structure', icon: Building2 },
            {
              id: 'sector_operations',
              label: docket.id === 'health-services'
                ? 'Health Facilities & Medicine Stock'
                : 'Sector Registers & Resources',
              icon: Layers,
            },
            {
              id: 'service_delivery',
              label: `Service Delivery (${perfIntel?.serviceDeliveryTotal ?? 0})`,
              icon: ClipboardCheck,
            },
            { id: 'projects', label: `Projects (${docket.projectList?.length || 0})`, icon: FolderGit2, enabled: true },
            { id: 'budgets', label: `Vote Heads (${budgets.length})`, icon: Coins, enabled: hasModule('budget') || hasModule('projects') },
            { id: 'inspections', label: `Inspections (${inspections.length})`, icon: Star, enabled: hasModule('inspection') || true },
            { id: 'assets', label: `Service Assets (${assets.length})`, icon: Wrench, enabled: hasModule('infrastructure') || hasModule('service') || hasModule('gis') || true },
            { id: 'custom_forms', label: `Custom Forms (${customForms.length})`, icon: ClipboardCheck, enabled: true },
            { id: 'reports', label: `Statutory Reports (${reports.length})`, icon: FileText, enabled: true },
            { id: 'departmental_users', label: 'Departmental Personnel', icon: Users, enabled: true },
            { id: 'audit', label: `Audit Log (${auditHistory.length})`, icon: History, enabled: true },
          ].map(tab => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-medium border-b-2 transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === tab.id
                    ? 'border-[#0F2444] text-[#0F2444] font-bold'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ===================================================================== */}
      {/* TAB 1: OVERVIEW & MANDATE */}
      {/* ===================================================================== */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            {/* Departments */}
            <div className="bg-white rounded-lg border border-slate-200 p-5 shadow-xs">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-[#0F2444]" />
                  Constituent Executive Departments ({docket.departments?.length || 0})
                </h3>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {docket.departments?.map((dept: any, idx: number) => {
                  const name = typeof dept === 'string' ? dept : dept.name;
                  const code = typeof dept === 'object' && dept.code ? dept.code : `D-${idx + 1}`;
                  return (
                    <div key={idx} className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/50">
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-mono font-bold text-[#0F2444] px-1.5 py-0.5 bg-slate-200 rounded">
                          {code}
                        </span>
                        <span className="text-xs font-bold text-slate-900">{name}</span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1">
                        Operational directorate responsible for program execution and compliance.
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* CIDP KPIs */}
            <div className="bg-white rounded-lg border border-slate-200 p-5 shadow-xs">
              <h3 className="text-sm font-bold text-slate-900 mb-3 flex items-center gap-2">
                <Star className="w-4 h-4 text-[#C5A059]" />
                CIDP Key Performance Indicators ({docket.performance_indicators?.length || 0})
              </h3>
              <div className="divide-y divide-slate-100">
                {docket.performance_indicators?.map((kpi, idx) => (
                  <div key={idx} className="py-2.5 flex items-center justify-between text-xs">
                    <div>
                      <p className="font-semibold text-slate-800">{kpi.name}</p>
                      <p className="text-[10px] text-slate-500">Cadence: {kpi.frequency}</p>
                    </div>
                    <span className="font-mono font-bold text-[#0F2444] px-2.5 py-1 bg-slate-100 rounded border border-slate-200">
                      Target: {kpi.target}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Authorized Project Categories */}
            <div className="bg-white rounded-lg border border-slate-200 p-5 shadow-xs">
              <h3 className="text-sm font-bold text-slate-900 mb-2">Project Categories Authorized</h3>
              <div className="flex flex-wrap gap-2">
                {docket.project_categories?.map((cat, i) => (
                  <span key={i} className="px-2.5 py-1 text-xs bg-slate-100 text-slate-800 rounded border border-slate-200 font-medium">
                    {cat}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Right Column: Provisioned Modules list */}
          <div className="space-y-6">
            <div className="bg-white rounded-lg border border-slate-200 p-5 shadow-xs">
              <h3 className="text-sm font-bold text-slate-900 mb-3 flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#0F2444]" />
                Provisioned Module Suite
              </h3>
              <p className="text-[11px] text-slate-500 mb-3">
                The Dynamic Docket Engine generated these operational micro-services upon executive activation.
              </p>
              <div className="space-y-2">
                {docket.operational_modules?.map((mod, idx) => (
                  <div key={idx} className="p-2.5 border border-slate-200 rounded-md bg-slate-50 flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800 capitalize">
                      {mod.replace(/_/g, ' ')}
                    </span>
                    <span className="text-[10px] text-emerald-700 bg-emerald-100 font-semibold px-2 py-0.5 rounded flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" /> Ready
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-lg border border-slate-200 p-5 shadow-xs">
              <h3 className="text-sm font-bold text-slate-900 mb-2">Statutory Approval Chain</h3>
              <div className="space-y-1.5 text-xs">
                {(docket.approval_workflow?.stages || ['Officer Drafting', 'Chief Officer Review', 'CECM Endorsement', 'Governor Assent']).map((stage: string, idx: number) => (
                  <div key={idx} className="flex items-center gap-2 text-slate-700">
                    <span className="w-5 h-5 rounded-full bg-[#0F2444] text-[#C5A059] font-mono text-[10px] font-bold flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <span>{stage}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: DEVELOPMENT PROJECTS */}
      {/* ===================================================================== */}
      {activeTab === 'projects' && (
        <div className="bg-white rounded-lg border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Capital Projects Register</h3>
              <p className="text-xs text-slate-500">
                All development initiatives executed under {docket.name}
              </p>
            </div>

            <button
              disabled={isSuspended}
              onClick={() => setShowAddProjectModal(true)}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded transition-colors ${
                isSuspended
                  ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                  : 'bg-[#0F2444] text-white hover:bg-[#183B70]'
              }`}
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>Register New Project</span>
            </button>
          </div>

          {docket.projectList?.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-lg">
              No development projects recorded in this portfolio yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-3">Project Code</th>
                    <th className="py-2.5 px-3">Title & Ward</th>
                    <th className="py-2.5 px-3">Financial Year</th>
                    <th className="py-2.5 px-3 text-right">Allocation</th>
                    <th className="py-2.5 px-3 text-right">Progress</th>
                    <th className="py-2.5 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {docket.projectList?.map(p => (
                    <tr
                      key={p.id}
                      onClick={() => onSelectProject?.(p.id)}
                      className="hover:bg-slate-50 cursor-pointer transition-colors"
                    >
                      <td className="py-2.5 px-3 font-mono text-slate-500 font-semibold">{p.project_code}</td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-900">{p.title}</div>
                        <div className="text-[11px] text-slate-500">{p.sub_county} · {p.ward}</div>
                      </td>
                      <td className="py-2.5 px-3 font-mono">{p.financial_year}</td>
                      <td className="py-2.5 px-3 text-right font-mono font-semibold text-slate-800">
                        {formatKES(p.budget_allocated)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-semibold">
                        {p.progress_percentage}%
                      </td>
                      <td className="py-2.5 px-3">
                        <StatusBadge status={p.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: BUDGET & VOTE HEADS */}
      {/* ===================================================================== */}
      {activeTab === 'budgets' && (
        <div className="bg-white rounded-lg border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Vote Head Ledger & Expenditure</h3>
              <p className="text-xs text-slate-500">
                Official County Treasury allocations and recorded commitments for {docket.abbreviation}
              </p>
            </div>

            <button
              disabled={isSuspended}
              onClick={() => setShowAddBudgetModal(true)}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded transition-colors ${
                isSuspended
                  ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                  : 'bg-[#0F2444] text-white hover:bg-[#183B70]'
              }`}
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>Establish Vote Head</span>
            </button>
          </div>

          {budgets.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-lg">
              No vote heads initialized for this docket yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-3">Vote Head Code</th>
                    <th className="py-2.5 px-3">Description</th>
                    <th className="py-2.5 px-3 text-right">Recurrent</th>
                    <th className="py-2.5 px-3 text-right">Development</th>
                    <th className="py-2.5 px-3 text-right">Total Budget</th>
                    <th className="py-2.5 px-3 text-right">Expenditure</th>
                    <th className="py-2.5 px-3 text-right">Absorption</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {budgets.map(b => {
                    const abs = b.total_allocation > 0 ? ((b.expenditure_recorded / b.total_allocation) * 100).toFixed(1) : '0.0';
                    return (
                      <tr key={b.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-mono font-bold text-[#0F2444]">{b.vote_head_code}</td>
                        <td className="py-2.5 px-3 font-semibold text-slate-800">{b.vote_head_name}</td>
                        <td className="py-2.5 px-3 text-right font-mono text-slate-600">{formatKES(b.recurrent_allocation)}</td>
                        <td className="py-2.5 px-3 text-right font-mono text-slate-600">{formatKES(b.development_allocation)}</td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">{formatKES(b.total_allocation)}</td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-[#C5A059]">{formatKES(b.expenditure_recorded)}</td>
                        <td className="py-2.5 px-3 text-right font-mono font-semibold">
                          <span className={`px-2 py-0.5 rounded text-[11px] ${
                            Number(abs) >= 70 ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-700'
                          }`}>
                            {abs}%
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 4: FIELD INSPECTIONS */}
      {/* ===================================================================== */}
      {activeTab === 'inspections' && (
        <div className="bg-white rounded-lg border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">On-Site Field Quality Inspections</h3>
              <p className="text-xs text-slate-500">
                Quality checks, snags identified, and workmanship ratings for projects in {docket.abbreviation}
              </p>
            </div>
          </div>

          {inspections.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-lg">
              No field inspections logged for projects in this docket yet.
            </div>
          ) : (
            <div className="space-y-3">
              {inspections.map(insp => (
                <div key={insp.id} className="p-4 border border-slate-200 rounded-lg bg-slate-50/50 space-y-2 text-xs">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-2">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900">{insp.project_title}</span>
                      <span className="font-mono text-slate-400">({insp.project_code})</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-slate-500 font-mono">{insp.inspection_date}</span>
                      <StatusBadge status={insp.status} />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
                    <div>
                      <span className="text-slate-400 font-medium">Inspector:</span>
                      <p className="font-semibold text-slate-800">{insp.inspector_name}</p>
                    </div>
                    <div>
                      <span className="text-slate-400 font-medium">Workmanship Rating:</span>
                      <div className="flex items-center gap-1 text-[#C5A059] mt-0.5">
                        {Array.from({ length: 5 }).map((_, i) => (
                          <Star
                            key={i}
                            className={`w-3.5 h-3.5 ${
                              i < insp.workmanship_rating ? 'fill-current text-[#C5A059]' : 'text-slate-300'
                            }`}
                          />
                        ))}
                        <span className="text-slate-700 ml-1 font-mono">{insp.workmanship_rating}/5</span>
                      </div>
                    </div>
                    <div>
                      <span className="text-slate-400 font-medium">Location:</span>
                      <p className="text-slate-700">{insp.sub_county} · {insp.ward}</p>
                    </div>
                  </div>

                  <div className="pt-2">
                    <span className="text-slate-400 font-medium">Inspector Recommendation:</span>
                    <p className="text-slate-800 bg-white p-2.5 rounded border border-slate-200 font-sans mt-1">
                      {insp.recommendation}
                    </p>
                  </div>

                  {insp.snags_identified && (
                    <div className="text-rose-700 bg-rose-50 p-2 rounded border border-rose-200 text-[11px]">
                      <strong>Snags Identified:</strong> {insp.snags_identified}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 5: SERVICE & INFRASTRUCTURE DIRECTORY */}
      {/* ===================================================================== */}
      {activeTab === 'assets' && (
        <div className="bg-white rounded-lg border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Service & Infrastructure Asset Register</h3>
              <p className="text-xs text-slate-500">
                Operational county public assets (water schemes, health centers, vocational institutions, markets, roads)
              </p>
            </div>

            <button
              disabled={isSuspended}
              onClick={() => setShowAddAssetModal(true)}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded transition-colors ${
                isSuspended
                  ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                  : 'bg-[#0F2444] text-white hover:bg-[#183B70]'
              }`}
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>Register Public Asset</span>
            </button>
          </div>

          {assets.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-lg">
              No public assets registered in this portfolio directory yet. Click "Register Public Asset" above to add one.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {assets.map(asset => (
                <div key={asset.id} className="p-4 border border-slate-200 rounded-lg bg-slate-50/50 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2">
                    <div>
                      <span className="font-mono text-[10px] font-bold text-[#0F2444] px-1.5 py-0.5 bg-slate-200 rounded">
                        {asset.asset_code}
                      </span>
                      <h4 className="font-bold text-slate-900 text-sm mt-1">{asset.name}</h4>
                    </div>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                      asset.condition_status === 'good' || asset.condition_status === 'excellent'
                        ? 'bg-emerald-100 text-emerald-800'
                        : asset.condition_status === 'fair'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-rose-100 text-rose-800'
                    }`}>
                      {asset.condition_status}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-slate-600">
                    <div>
                      <span className="text-slate-400 text-[10px] uppercase font-semibold">Category:</span>
                      <p className="font-medium text-slate-800 truncate">{asset.category}</p>
                    </div>
                    <div>
                      <span className="text-slate-400 text-[10px] uppercase font-semibold">Location:</span>
                      <p className="font-medium text-slate-800 truncate">{asset.sub_county} · {asset.ward}</p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-200 text-[11px]">
                    <span className="text-slate-500 font-mono flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-slate-400" />
                      Status: {asset.operational_status}
                    </span>
                    <span className="text-slate-400">
                      {asset.maintenance_history?.length || 0} service logs
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 6: CUSTOM FORMS & SURVEYS */}
      {/* ===================================================================== */}
      {activeTab === 'custom_forms' && (
        <div className="bg-white rounded-lg border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Custom Form Builder & Field Surveys</h3>
              <p className="text-xs text-slate-500">
                Design, version, and deploy structured data collection forms for officers in {docket.name}
              </p>
            </div>

            <button
              disabled={isSuspended}
              onClick={() => setShowFormBuilderModal(true)}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded transition-colors ${
                isSuspended
                  ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                  : 'bg-[#0F2444] text-white hover:bg-[#183B70]'
              }`}
            >
              <FilePlus className="w-3.5 h-3.5" />
              <span>Create Dynamic Form</span>
            </button>
          </div>

          {customForms.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-lg">
              No custom survey forms published for this docket yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {customForms.map(form => (
                <div key={form.id} className="p-4 border border-slate-200 rounded-lg bg-slate-50/50 space-y-3 text-xs flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="px-2 py-0.5 bg-slate-200 text-slate-700 font-mono text-[10px] font-bold rounded">
                        v{form.current_version}
                      </span>
                      <span className="text-[11px] text-emerald-700 font-semibold bg-emerald-100 px-2 py-0.5 rounded">
                        Published
                      </span>
                    </div>

                    <h4 className="font-bold text-slate-900 text-sm">{form.title}</h4>
                    <p className="text-slate-500 text-[11px] mt-1 line-clamp-2 leading-relaxed">
                      {form.description || 'Standardized survey and inspection instrument.'}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-slate-200 flex items-center justify-between">
                    <button
                      onClick={() => handleViewSubmissions(form)}
                      className="text-slate-600 hover:text-slate-900 font-medium flex items-center gap-1"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>{form.submission_count || 0} Submissions</span>
                    </button>

                    <button
                      disabled={isSuspended}
                      onClick={() => handleOpenFormRunner(form)}
                      className={`flex items-center gap-1 px-3 py-1 text-xs font-semibold rounded ${
                        isSuspended
                          ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                          : 'bg-[#0F2444] text-white hover:bg-[#183B70]'
                      }`}
                    >
                      <Send className="w-3 h-3" />
                      <span>Fill & Submit</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 7: STATUTORY & EXECUTIVE REPORTS */}
      {/* ===================================================================== */}
      {activeTab === 'reports' && (
        <div className="bg-white rounded-lg border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Statutory & Ministerial Executive Briefings</h3>
              <p className="text-xs text-slate-500">
                Periodic CIDP progress briefs submitted to H.E. The Governor and the County Executive
              </p>
            </div>

            <button
              disabled={isSuspended}
              onClick={() => setShowReportModal(true)}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded transition-colors ${
                isSuspended
                  ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                  : 'bg-[#0F2444] text-white hover:bg-[#183B70]'
              }`}
            >
              <FilePlus className="w-3.5 h-3.5" />
              <span>Submit Executive Briefing</span>
            </button>
          </div>

          {reports.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-lg">
              No statutory periodic briefings filed for {docket.abbreviation} yet.
            </div>
          ) : (
            <div className="space-y-3">
              {reports.map(rep => (
                <div key={rep.id} className="p-4 border border-slate-200 rounded-lg bg-slate-50/50 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2">
                    <div>
                      <h4 className="font-bold text-slate-900 text-sm">{rep.report_title}</h4>
                      <p className="text-[11px] text-slate-500">
                        Period: {rep.reporting_period} · FY {rep.financial_year} · By {rep.submitter_name}
                      </p>
                    </div>
                    <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 text-[10px] font-bold rounded">
                      Submitted
                    </span>
                  </div>

                  <div className="bg-white p-3 rounded border border-slate-200 font-sans text-slate-700 leading-relaxed">
                    {typeof rep.content === 'object' && rep.content.summary
                      ? rep.content.summary
                      : typeof rep.content === 'string'
                      ? rep.content
                      : JSON.stringify(rep.content)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 8: DOCKET AUDIT TRAIL */}
      {/* ===================================================================== */}
      {activeTab === 'audit' && (
        <div className="bg-white rounded-lg border border-slate-200 p-5 shadow-xs space-y-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Immutable Docket Configuration Audit Trail</h3>
            <p className="text-xs text-slate-500">
              Verifiable event ledger recording all executive actions, activations, suspensions, and modifications for {docket.name}
            </p>
          </div>

          {auditHistory.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-lg">
              No configuration changes recorded in docket audit log yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {auditHistory.map(entry => (
                <div key={entry.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 bg-slate-100 text-slate-800 font-mono text-[10px] font-bold rounded uppercase">
                        {entry.change_type}
                      </span>
                      <span className="font-semibold text-slate-800">{entry.reason}</span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Executed by: <strong>{entry.changer_name || 'County Executive'}</strong> ({entry.changer_role || 'Executive'})
                    </p>
                  </div>
                  <span className="text-[11px] font-mono text-slate-400 shrink-0">
                    {entry.timestamp}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB: SECTOR / HEALTH OPERATIONAL REGISTRY & STOCK                     */}
      {/* ===================================================================== */}
      {activeTab === 'sector_operations' && (
        docket.id === 'health-services' ? (
          <DocketHealthOperations isSuspended={isSuspended} />
        ) : (
          <DocketSectorRegisters docketId={docket.id} isSuspended={isSuspended} />
        )
      )}

      {/* ===================================================================== */}
      {/* TAB: UNIFIED SERVICE DELIVERY TRACKING ENGINE                         */}
      {/* ===================================================================== */}
      {activeTab === 'service_delivery' && (
        <DocketServiceDeliveryEngine
          docketId={docket.id}
          docketName={docket.name}
          isSuspended={isSuspended}
        />
      )}

      {/* ===================================================================== */}
      {/* TAB: DEPARTMENTAL PERSONNEL & FIELD STAFF */}
      {/* ===================================================================== */}
      {activeTab === 'departmental_users' && (
        <DepartmentalUserManagement docketId={docket.id} isEmbeddedInWorkspace={true} />
      )}

      {/* ===================================================================== */}
      {/* MODALS */}
      {/* ===================================================================== */}

      {/* 1. SUSPEND CONFIRMATION MODAL */}
      {showSuspendModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl border border-slate-200 w-full max-w-md p-5 text-xs space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2 bg-rose-100 text-rose-700 rounded-full shrink-0">
                <Ban className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Suspend Ministerial Portfolio</h3>
                <p className="text-slate-600 mt-1">
                  Are you sure you want to suspend <strong>{docket.name}</strong>?
                </p>
              </div>
            </div>

            <p className="text-[11px] text-slate-500 leading-relaxed">
              Suspending this portfolio restricts new project creation, vote head expenditures, and form submissions. Historical registers and audit trails remain preserved in read-only mode.
            </p>

            <div>
              <label className="block font-semibold text-slate-800 mb-1">
                Executive Suspension Reason *
              </label>
              <textarea
                rows={3}
                required
                placeholder="State the directive, restructuring mandate, or executive audit findings justifying this action..."
                value={suspendReason}
                onChange={e => setSuspendReason(e.target.value)}
                className="w-full border border-slate-300 rounded p-2 text-xs focus:outline-hidden focus:border-rose-600"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowSuspendModal(false)}
                className="px-3 py-1.5 text-slate-600 hover:text-slate-800 font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSubmitting || !suspendReason.trim()}
                onClick={handleSuspend}
                className="px-4 py-1.5 bg-rose-700 text-white font-semibold rounded hover:bg-rose-800 disabled:opacity-50"
              >
                {isSubmitting ? 'Suspending...' : 'Confirm Suspension'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2. ACTIVATE CONFIRMATION MODAL */}
      {showActivateModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl border border-slate-200 w-full max-w-md p-5 text-xs space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2 bg-emerald-100 text-emerald-800 rounded-full shrink-0">
                <Play className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Activate Docket Workspace</h3>
                <p className="text-slate-600 mt-1">
                  Activate <strong>{docket.name}</strong> via the DocketProvisioningService.
                </p>
              </div>
            </div>

            <div className="p-3 bg-slate-50 border border-slate-200 rounded text-[11px] text-slate-700 space-y-1">
              <p className="font-semibold text-slate-900">11-Step Idempotent Provisioning Engine:</p>
              <ul className="list-disc list-inside space-y-0.5 text-slate-600">
                <li>Validates configurations and department trees</li>
                <li>Mounts operational micro-services & layout container</li>
                <li>Applies CECM & Chief Officer authorization scopes</li>
                <li>Unlocks live project, budget, and inspection registers</li>
              </ul>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowActivateModal(false)}
                className="px-3 py-1.5 text-slate-600 hover:text-slate-800 font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleActivate}
                className="px-4 py-1.5 bg-emerald-700 text-white font-semibold rounded hover:bg-emerald-800 disabled:opacity-50"
              >
                {isSubmitting ? 'Provisioning...' : 'Provision & Activate'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3. RECONFIGURE MODULES MODAL */}
      {showReconfigureModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl border border-slate-200 w-full max-w-md p-5 text-xs space-y-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Reconfigure Operational Modules</h3>
              <p className="text-slate-500 mt-0.5">
                Toggle operational module templates for <strong>{docket.abbreviation}</strong>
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
                    checked={reconfigModules.includes(m.id)}
                    onChange={() => {
                      if (reconfigModules.includes(m.id)) {
                        setReconfigModules(reconfigModules.filter(x => x !== m.id));
                      } else {
                        setReconfigModules([...reconfigModules, m.id]);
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
                onClick={() => setShowReconfigureModal(false)}
                className="px-3 py-1.5 text-slate-600 hover:text-slate-800 font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleReconfigure}
                className="px-4 py-1.5 bg-[#0F2444] text-white font-semibold rounded hover:bg-[#183B70] disabled:opacity-50"
              >
                {isSubmitting ? 'Saving...' : 'Apply Reconfiguration'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 4. ADD PROJECT MODAL */}
      {showAddProjectModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={handleCreateProject} className="bg-white rounded-lg shadow-xl border border-slate-200 w-full max-w-md p-5 text-xs space-y-4">
            <h3 className="text-sm font-bold text-slate-900">Register Capital Project in {docket.abbreviation}</h3>

            <div>
              <label className="block font-semibold text-slate-800 mb-1">Project Title *</label>
              <input
                type="text"
                required
                placeholder="e.g. Tambach Gravity Water Pipeline Extension"
                value={newProjectTitle}
                onChange={e => setNewProjectTitle(e.target.value)}
                className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Sub-County</label>
                <select
                  value={newProjectSubCounty}
                  onChange={e => setNewProjectSubCounty(e.target.value)}
                  className="w-full border border-slate-300 rounded px-2 py-1.5 text-xs bg-white"
                >
                  <option value="Keiyo North">Keiyo North</option>
                  <option value="Keiyo South">Keiyo South</option>
                  <option value="Marakwet East">Marakwet East</option>
                  <option value="Marakwet West">Marakwet West</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-800 mb-1">Ward</label>
                <input
                  type="text"
                  required
                  placeholder="Ward name..."
                  value={newProjectWard}
                  onChange={e => setNewProjectWard(e.target.value)}
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-800 mb-1">Budget Allocation (KES) *</label>
              <input
                type="number"
                required
                value={newProjectBudget}
                onChange={e => setNewProjectBudget(e.target.value)}
                className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs font-mono"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowAddProjectModal(false)}
                className="px-3 py-1.5 text-slate-600 font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-4 py-1.5 bg-[#0F2444] text-white font-semibold rounded hover:bg-[#183B70]"
              >
                {isSubmitting ? 'Registering...' : 'Register Project'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 5. ADD VOTE HEAD MODAL */}
      {showAddBudgetModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={handleCreateBudget} className="bg-white rounded-lg shadow-xl border border-slate-200 w-full max-w-md p-5 text-xs space-y-4">
            <h3 className="text-sm font-bold text-slate-900">Establish Budget Vote Head in {docket.abbreviation}</h3>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Vote Head Code *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 5211-101"
                  value={newVoteHeadCode}
                  onChange={e => setNewVoteHeadCode(e.target.value)}
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs font-mono"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-800 mb-1">Financial Year</label>
                <input
                  type="text"
                  disabled
                  value="2024/2025"
                  className="w-full border border-slate-200 bg-slate-50 rounded px-2.5 py-1.5 text-xs font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-800 mb-1">Vote Head Description *</label>
              <input
                type="text"
                required
                placeholder="e.g. Rural Water Supply Maintenance & Borehole Rehabilitation"
                value={newVoteHeadName}
                onChange={e => setNewVoteHeadName(e.target.value)}
                className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Recurrent Alloc (KES)</label>
                <input
                  type="number"
                  value={newRecurrentAlloc}
                  onChange={e => setNewRecurrentAlloc(e.target.value)}
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs font-mono"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-800 mb-1">Development Alloc (KES)</label>
                <input
                  type="number"
                  value={newDevAlloc}
                  onChange={e => setNewDevAlloc(e.target.value)}
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs font-mono"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowAddBudgetModal(false)}
                className="px-3 py-1.5 text-slate-600 font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-4 py-1.5 bg-[#0F2444] text-white font-semibold rounded hover:bg-[#183B70]"
              >
                {isSubmitting ? 'Saving...' : 'Establish Vote Head'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 6. ADD SERVICE ASSET MODAL */}
      {showAddAssetModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={handleCreateAsset} className="bg-white rounded-lg shadow-xl border border-slate-200 w-full max-w-md p-5 text-xs space-y-4">
            <h3 className="text-sm font-bold text-slate-900">Register Public Service Asset in {docket.abbreviation}</h3>

            <div>
              <label className="block font-semibold text-slate-800 mb-1">Asset Name *</label>
              <input
                type="text"
                required
                placeholder="e.g. Kaptagat Water Treatment Plant"
                value={newAssetName}
                onChange={e => setNewAssetName(e.target.value)}
                className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-800 mb-1">Category</label>
              <input
                type="text"
                required
                value={newAssetCategory}
                onChange={e => setNewAssetCategory(e.target.value)}
                className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Sub-County</label>
                <select
                  value={newAssetSubCounty}
                  onChange={e => setNewAssetSubCounty(e.target.value)}
                  className="w-full border border-slate-300 rounded px-2 py-1.5 text-xs bg-white"
                >
                  <option value="Keiyo North">Keiyo North</option>
                  <option value="Keiyo South">Keiyo South</option>
                  <option value="Marakwet East">Marakwet East</option>
                  <option value="Marakwet West">Marakwet West</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-800 mb-1">Ward</label>
                <input
                  type="text"
                  required
                  value={newAssetWard}
                  onChange={e => setNewAssetWard(e.target.value)}
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-800 mb-1">Condition Status</label>
              <select
                value={newAssetCondition}
                onChange={e => setNewAssetCondition(e.target.value as any)}
                className="w-full border border-slate-300 rounded px-2 py-1.5 text-xs bg-white"
              >
                <option value="excellent">Excellent</option>
                <option value="good">Good</option>
                <option value="fair">Fair (Needs Minor Maintenance)</option>
                <option value="critical">Critical (Non-Functional)</option>
              </select>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowAddAssetModal(false)}
                className="px-3 py-1.5 text-slate-600 font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-4 py-1.5 bg-[#0F2444] text-white font-semibold rounded hover:bg-[#183B70]"
              >
                {isSubmitting ? 'Registering...' : 'Register Asset'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 7. CUSTOM FORM BUILDER MODAL */}
      {showFormBuilderModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <form onSubmit={handleCreateCustomForm} className="bg-white rounded-lg shadow-xl border border-slate-200 w-full max-w-lg p-5 text-xs space-y-4 max-h-[90vh] overflow-y-auto">
            <h3 className="text-sm font-bold text-slate-900">Create & Publish Dynamic Form</h3>

            <div>
              <label className="block font-semibold text-slate-800 mb-1">Form Title *</label>
              <input
                type="text"
                required
                placeholder="e.g. ECDE Center Readiness & Enrollment Survey"
                value={newFormTitle}
                onChange={e => setNewFormTitle(e.target.value)}
                className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-800 mb-1">Description</label>
              <textarea
                rows={2}
                placeholder="Purpose of this data collection instrument..."
                value={newFormDescription}
                onChange={e => setNewFormDescription(e.target.value)}
                className="w-full border border-slate-300 rounded p-2 text-xs"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="font-semibold text-slate-800">Field Schema Definitions ({newFormFields.length})</span>
                <button
                  type="button"
                  onClick={() => {
                    const idx = newFormFields.length + 1;
                    setNewFormFields([
                      ...newFormFields,
                      { key: `custom_field_${idx}`, label: `Survey Field ${idx}`, type: 'text', required: false, displayOrder: idx, active: true },
                    ]);
                  }}
                  className="text-xs text-[#0F2444] font-semibold hover:underline"
                >
                  + Add Field
                </button>
              </div>

              <div className="space-y-2">
                {newFormFields.map((f, idx) => (
                  <div key={idx} className="p-2.5 border border-slate-200 rounded bg-slate-50 space-y-1.5">
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={f.label}
                        onChange={e => {
                          const updated = [...newFormFields];
                          updated[idx].label = e.target.value;
                          setNewFormFields(updated);
                        }}
                        className="flex-1 border border-slate-300 rounded px-2 py-1 text-xs bg-white"
                      />
                      <select
                        value={f.type}
                        onChange={e => {
                          const updated = [...newFormFields];
                          updated[idx].type = e.target.value as any;
                          setNewFormFields(updated);
                        }}
                        className="border border-slate-300 rounded px-2 py-1 text-xs bg-white"
                      >
                        <option value="text">Text</option>
                        <option value="number">Number</option>
                        <option value="dropdown">Dropdown</option>
                        <option value="textarea">Textarea</option>
                        <option value="date">Date</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => setNewFormFields(newFormFields.filter((_, i) => i !== idx))}
                        className="text-slate-400 hover:text-rose-600 font-bold px-1"
                      >
                        ×
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowFormBuilderModal(false)}
                className="px-3 py-1.5 text-slate-600 font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-4 py-1.5 bg-[#0F2444] text-white font-semibold rounded hover:bg-[#183B70]"
              >
                {isSubmitting ? 'Publishing...' : 'Publish Form v1'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 8. INTERACTIVE FORM RUNNER MODAL */}
      {activeFormToRun && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <form onSubmit={handleSubmitFormResponses} className="bg-white rounded-lg shadow-xl border border-slate-200 w-full max-w-lg p-5 text-xs space-y-4 max-h-[90vh] overflow-y-auto">
            <div>
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] text-slate-400 font-bold uppercase">
                  Version {activeFormToRun.current_version}
                </span>
                <button type="button" onClick={() => setActiveFormToRun(null)} className="text-slate-400 hover:text-slate-700">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <h3 className="text-sm font-bold text-slate-900 mt-1">{activeFormToRun.title}</h3>
              {activeFormToRun.description && (
                <p className="text-[11px] text-slate-500 mt-0.5">{activeFormToRun.description}</p>
              )}
            </div>

            <div className="space-y-3 pt-2 border-t border-slate-100">
              {(activeFormToRun.schema || []).map(f => (
                <div key={f.key}>
                  <label className="block font-semibold text-slate-800 mb-1">
                    {f.label} {f.required && <span className="text-rose-600">*</span>}
                  </label>
                  {f.type === 'dropdown' ? (
                    <select
                      required={f.required}
                      value={formResponses[f.key] || ''}
                      onChange={e => setFormResponses({ ...formResponses, [f.key]: e.target.value })}
                      className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs bg-white"
                    >
                      <option value="">Select option...</option>
                      {(f.options || []).map(opt => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  ) : f.type === 'textarea' ? (
                    <textarea
                      required={f.required}
                      rows={3}
                      value={formResponses[f.key] || ''}
                      onChange={e => setFormResponses({ ...formResponses, [f.key]: e.target.value })}
                      className="w-full border border-slate-300 rounded p-2 text-xs"
                    />
                  ) : (
                    <input
                      type={f.type === 'number' ? 'number' : 'text'}
                      required={f.required}
                      value={formResponses[f.key] || ''}
                      onChange={e => setFormResponses({ ...formResponses, [f.key]: e.target.value })}
                      className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs"
                    />
                  )}
                </div>
              ))}
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setActiveFormToRun(null)}
                className="px-3 py-1.5 text-slate-600 font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-4 py-1.5 bg-[#0F2444] text-white font-semibold rounded hover:bg-[#183B70]"
              >
                {isSubmitting ? 'Submitting...' : 'Submit Entry (Server Validated)'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 9. SUBMISSIONS VIEWER MODAL */}
      {showSubmissionsModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-lg shadow-xl border border-slate-200 w-full max-w-2xl p-5 text-xs space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <h3 className="text-sm font-bold text-slate-900">Recorded Form Submissions ({formSubmissions.length})</h3>
              <button onClick={() => setShowSubmissionsModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>

            {formSubmissions.length === 0 ? (
              <p className="text-slate-400 text-center py-6">No submissions recorded for this form yet.</p>
            ) : (
              <div className="space-y-3">
                {formSubmissions.map(sub => (
                  <div key={sub.id} className="p-3 border border-slate-200 rounded-md bg-slate-50 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span>Submitted by <strong>{sub.submitter_name}</strong></span>
                      <span className="font-mono">{sub.submitted_at}</span>
                    </div>
                    <div className="bg-white p-2.5 rounded border border-slate-200 space-y-1 font-mono text-[11px]">
                      {Object.entries(sub.submission_data || {}).map(([k, v]) => (
                        <div key={k} className="flex justify-between">
                          <span className="text-slate-500 font-sans">{k.replace(/_/g, ' ')}:</span>
                          <span className="font-bold text-slate-900">{String(v)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 10. STATUTORY REPORT MODAL */}
      {showReportModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={handleSubmitReport} className="bg-white rounded-lg shadow-xl border border-slate-200 w-full max-w-md p-5 text-xs space-y-4">
            <h3 className="text-sm font-bold text-slate-900">Submit Ministerial Executive Briefing</h3>

            <div>
              <label className="block font-semibold text-slate-800 mb-1">Briefing Title *</label>
              <input
                type="text"
                required
                placeholder="e.g. Q1 Progress & Devolved Service Delivery Briefing"
                value={reportTitle}
                onChange={e => setReportTitle(e.target.value)}
                className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-800 mb-1">Reporting Cadence</label>
              <input
                type="text"
                required
                value={reportPeriod}
                onChange={e => setReportPeriod(e.target.value)}
                className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-800 mb-1">Executive Summary *</label>
              <textarea
                rows={4}
                required
                placeholder="Summarize key project achievements, challenges, budget absorption, and strategic directives..."
                value={reportExecutiveSummary}
                onChange={e => setReportExecutiveSummary(e.target.value)}
                className="w-full border border-slate-300 rounded p-2 text-xs"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowReportModal(false)}
                className="px-3 py-1.5 text-slate-600 font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-4 py-1.5 bg-[#0F2444] text-white font-semibold rounded hover:bg-[#183B70]"
              >
                {isSubmitting ? 'Filing Brief...' : 'File Executive Brief'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
