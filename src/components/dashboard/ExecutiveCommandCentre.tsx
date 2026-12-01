import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import type {
  ExecutiveCommandIntelligence,
  Docket,
  FinanceCommandCenterPayload,
  RevenueIntelligencePayload,
  ContractExpiryAlert,
  PaymentCertificateRecord,
  HrExecutiveMetrics,
  PayrollReconciliationSummary,
  PayrollIntegrityExceptionRecord,
  DuplicateDetectionReport,
  CitizenExecutiveMetrics,
  SlaAnalyticsResponse,
  CitizenServiceRequestRecord,
  CitizenComplaintRecord,
  ExecutiveDecision,
  ElectronicDocumentRecord,
  UnifiedNotificationCentrePayload,
  CidpPriorityRecord,
  AnnualWorkPlanRecord,
  EmergencySummary,
  CountyAssetsSummary,
  Project,
  ExecutiveDocketDrilldownResponse,
  ProjectCategoryConfig,
  TrendGranularity,
} from '../../types';
import { WARDS_BY_SUBCOUNTY, ALL_LIFECYCLE_STATUSES } from '../projects/projectConstants';
import {
  LayoutDashboard,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Briefcase,
  Coins,
  Users,
  MessageSquareText,
  MapPin,
  FileCheck2,
  Printer,
  ChevronRight,
  ShieldAlert,
  TrendingUp,
  X,
  Building2,
  Clock,
  ShieldCheck,
  Target,
  Bell,
  Siren,
  Package,
  ArrowUpRight,
  RotateCcw,
  SlidersHorizontal,
  ChevronDown,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { GovernorRechartsSuite } from './GovernorRechartsSuite';
import {
  ChartCard,
  CircularProgressGauge,
  DOCKET_PALETTE,
  EmcTooltip,
  ExecutiveKpiCard,
  STATUS_COLORS,
  formatKshCompact,
} from '../charts';
import {
  DateRangeSelector,
  resolveDateRange,
  type DateRangePreset,
} from './DateRangeSelector';
import { GovernorFieldMonitoringPanel } from './GovernorFieldMonitoringPanel';

interface ExecutiveCommandCentreProps {
  onNavigate?: (section: string, params?: any) => void;
}

type CommandTab = 'overview' | 'fiscal' | 'workforce' | 'citizen' | 'approvals' | 'field_monitoring';

const SUB_COUNTIES = ['all', 'Keiyo North', 'Keiyo South', 'Marakwet East', 'Marakwet West'];
const FINANCIAL_YEARS = ['all', '2025/2026', '2024/2025', '2023/2024'];

export const ExecutiveCommandCentre: React.FC<ExecutiveCommandCentreProps> = ({ onNavigate }) => {
  const { user } = useAuth();
  const isGovernor = user?.role === 'governor';

  const [activeTab, setActiveTab] = useState<CommandTab>('overview');
  const [data, setData] = useState<ExecutiveCommandIntelligence | null>(null);
  const [dockets, setDockets] = useState<Docket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [docketId, setDocketId] = useState('all');
  const [subCounty, setSubCounty] = useState('all');
  const [ward, setWard] = useState('all');
  const [category, setCategory] = useState('all');
  const [projectStatus, setProjectStatus] = useState('all');
  const [financialYear, setFinancialYear] = useState('all');
  const [datePreset, setDatePreset] = useState<DateRangePreset>('last_6m');
  const [customStartDate, setCustomStartDate] = useState('2026-06-01');
  const [customEndDate, setCustomEndDate] = useState('2026-11-30');
  const [granularity, setGranularity] = useState<TrendGranularity>('monthly');
  const [projectCategories, setProjectCategories] = useState<ProjectCategoryConfig[]>([]);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const resolvedDateRange = React.useMemo(
    () => resolveDateRange(datePreset, financialYear, customStartDate, customEndDate),
    [datePreset, financialYear, customStartDate, customEndDate]
  );

  // Tab 2: Finance, Revenue & Contracts
  const [fiscalLoading, setFiscalLoading] = useState(false);
  const [financeCenter, setFinanceCenter] = useState<FinanceCommandCenterPayload | null>(null);
  const [revenueIntel, setRevenueIntel] = useState<RevenueIntelligencePayload | null>(null);
  const [expiringContracts, setExpiringContracts] = useState<ContractExpiryAlert[]>([]);
  const [certificates, setCertificates] = useState<PaymentCertificateRecord[]>([]);

  // Tab 3: Workforce & Payroll
  const [workforceLoading, setWorkforceLoading] = useState(false);
  const [hrMetrics, setHrMetrics] = useState<HrExecutiveMetrics | null>(null);
  const [payrollRecon, setPayrollRecon] = useState<PayrollReconciliationSummary | null>(null);
  const [payrollExceptions, setPayrollExceptions] = useState<PayrollIntegrityExceptionRecord[]>([]);
  const [duplicateReport, setDuplicateReport] = useState<DuplicateDetectionReport | null>(null);

  // Tab 4: Citizen Service Delivery & SLAs
  const [citizenLoading, setCitizenLoading] = useState(false);
  const [citizenMetrics, setCitizenMetrics] = useState<CitizenExecutiveMetrics | null>(null);
  const [slaAnalytics, setSlaAnalytics] = useState<SlaAnalyticsResponse | null>(null);
  const [citizenRequests, setCitizenRequests] = useState<CitizenServiceRequestRecord[]>([]);
  const [citizenComplaints, setCitizenComplaints] = useState<CitizenComplaintRecord[]>([]);

  // Tab 5: Approvals, Alerts & CIDP
  const [approvalsLoading, setApprovalsLoading] = useState(false);
  const [decisions, setDecisions] = useState<ExecutiveDecision[]>([]);
  const [elecDocs, setElecDocs] = useState<ElectronicDocumentRecord[]>([]);
  const [unifiedNotifs, setUnifiedNotifs] = useState<UnifiedNotificationCentrePayload | null>(null);
  const [cidpPriorities, setCidpPriorities] = useState<CidpPriorityRecord[]>([]);
  const [workPlans, setWorkPlans] = useState<AnnualWorkPlanRecord[]>([]);
  const [emergencySummary, setEmergencySummary] = useState<EmergencySummary | null>(null);
  const [assetsSummary, setAssetsSummary] = useState<CountyAssetsSummary | null>(null);

  // Docket Executive Detail Drawer
  const [drawerDocketId, setDrawerDocketId] = useState<string | null>(null);
  const [drawerLoading, setDrawerLoading] = useState(false);
  const [drawerDetail, setDrawerDetail] = useState<(Docket & { projectList?: Project[]; departmentList?: any[] }) | null>(null);
  const [drawerDrilldown, setDrawerDrilldown] = useState<ExecutiveDocketDrilldownResponse | null>(null);

  const fetchIntelligence = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [intel, dList, catList] = await Promise.all([
        api.getExecutiveCommandIntelligence({
          docketId,
          subCounty,
          ward,
          category,
          status: projectStatus,
          financialYear,
          startDate: resolvedDateRange.startDate,
          endDate: resolvedDateRange.endDate,
          granularity,
        }),
        api.getDockets().catch(() => []),
        api.getProjectCategories(docketId !== 'all' ? docketId : undefined).catch(() => []),
      ]);
      setData(intel);
      setDockets(dList);
      setProjectCategories(catList || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load Executive Command Intelligence.');
    } finally {
      setLoading(false);
    }
  }, [docketId, subCounty, ward, category, projectStatus, financialYear, resolvedDateRange.startDate, resolvedDateRange.endDate, granularity]);

  const fetchFiscalTab = useCallback(async () => {
    setFiscalLoading(true);
    try {
      const fyParam = financialYear === 'all' ? undefined : financialYear;
      const dkParam = docketId === 'all' ? undefined : docketId;
      const [fc, rev, exp, ipcs] = await Promise.all([
        api.getFinanceCommandCenter({ financialYear: fyParam, docketId: dkParam }).catch(() => null),
        api.getRevenueIntelligence(fyParam).catch(() => null),
        api.getContractExpiryAlerts(60, dkParam).catch(() => []),
        api.getAllPaymentCertificates().catch(() => []),
      ]);
      setFinanceCenter(fc);
      setRevenueIntel(rev);
      setExpiringContracts(exp);
      setCertificates(ipcs);
    } finally {
      setFiscalLoading(false);
    }
  }, [docketId, financialYear]);

  const fetchWorkforceTab = useCallback(async () => {
    setWorkforceLoading(true);
    try {
      const [hr, recon, excRes, dupes] = await Promise.all([
        api.getHrMetrics().catch(() => null),
        api.getPayrollReconciliation().catch(() => null),
        api.getPayrollIntegrityExceptions(docketId !== 'all' ? { docketId } : undefined).catch(() => ({ exceptions: [], summary: null as any })),
        api.getDuplicateEmployees().catch(() => null),
      ]);
      setHrMetrics(hr);
      setPayrollRecon(recon);
      setPayrollExceptions(excRes?.exceptions || []);
      setDuplicateReport(dupes);
    } finally {
      setWorkforceLoading(false);
    }
  }, [docketId]);

  const fetchCitizenTab = useCallback(async () => {
    setCitizenLoading(true);
    try {
      const [cm, sla, reqs, comps] = await Promise.all([
        api.getCitizenMetrics({ docketId, subCounty }).catch(() => null),
        api.getSlaAnalytics().catch(() => null),
        api.getCitizenRequests({ docketId, subCounty }).catch(() => []),
        api.getCitizenComplaints({ docketId }).catch(() => []),
      ]);
      setCitizenMetrics(cm);
      setSlaAnalytics(sla);
      setCitizenRequests(reqs);
      setCitizenComplaints(comps);
    } finally {
      setCitizenLoading(false);
    }
  }, [docketId, subCounty]);

  const fetchApprovalsTab = useCallback(async () => {
    setApprovalsLoading(true);
    try {
      const dkParam = docketId === 'all' ? undefined : docketId;
      const [decs, docs, unified, cidp, awps, emerg, assets] = await Promise.all([
        api.getDecisions({ docketId: dkParam }).catch(() => []),
        api.getElectronicDocuments({ docketId }).catch(() => []),
        api.getUnifiedNotificationCentre().catch(() => null),
        api.getCidpPriorities({ docketId, financialYear }).catch(() => []),
        api.getAnnualWorkPlans({ docketId, financialYear }).catch(() => []),
        api.getEmergencySummary().catch(() => null),
        api.getCountyAssetsSummary().catch(() => null),
      ]);
      setDecisions(decs);
      setElecDocs(docs);
      setUnifiedNotifs(unified);
      setCidpPriorities(cidp);
      setWorkPlans(awps);
      setEmergencySummary(emerg);
      setAssetsSummary(assets);
    } finally {
      setApprovalsLoading(false);
    }
  }, [docketId, financialYear]);

  useEffect(() => {
    fetchIntelligence();
  }, [fetchIntelligence]);

  useEffect(() => {
    if (activeTab === 'fiscal') fetchFiscalTab();
    if (activeTab === 'workforce') fetchWorkforceTab();
    if (activeTab === 'citizen') fetchCitizenTab();
    if (activeTab === 'approvals') fetchApprovalsTab();
  }, [activeTab, fetchFiscalTab, fetchWorkforceTab, fetchCitizenTab, fetchApprovalsTab]);

  const openDocketDrawer = async (id: string) => {
    setDrawerDocketId(id);
    setDrawerLoading(true);
    setDrawerDetail(null);
    setDrawerDrilldown(null);
    try {
      const [res, drill] = await Promise.allSettled([
        api.getDocket(id),
        api.getExecutiveDocketDrilldown(id),
      ]);
      setDrawerDetail(res.status === 'fulfilled' ? (res.value as any) : null);
      setDrawerDrilldown(drill.status === 'fulfilled' ? drill.value : null);
    } catch {
      setDrawerDetail(null);
      setDrawerDrilldown(null);
    } finally {
      setDrawerLoading(false);
    }
  };

  const handleRefreshAll = () => {
    fetchIntelligence();
    if (activeTab === 'fiscal') fetchFiscalTab();
    if (activeTab === 'workforce') fetchWorkforceTab();
    if (activeTab === 'citizen') fetchCitizenTab();
    if (activeTab === 'approvals') fetchApprovalsTab();
  };

  const handleAlertRoute = (alert: { id: string; targetView: string }) => {
    if (alert.targetView === 'finance') {
      if (alert.id.toLowerCase().includes('payroll')) {
        setActiveTab('workforce');
      } else {
        setActiveTab('fiscal');
      }
      return;
    }
    if (alert.targetView === 'citizen') {
      setActiveTab('citizen');
      return;
    }
    if (alert.targetView === 'workflows') {
      setActiveTab('approvals');
      return;
    }
    if (alert.targetView === 'performance') {
      onNavigate?.('reports');
      return;
    }
    if (alert.targetView === 'dashboard') {
      onNavigate?.(isGovernor ? 'dashboard' : 'gis');
      return;
    }
    if (onNavigate) {
      onNavigate(alert.targetView);
    }
  };

  const formatKsh = (val: number) => {
    const num = Number(val || 0);
    if (num >= 1_000_000_000) return `KES ${(num / 1_000_000_000).toFixed(2)}B`;
    if (num >= 1_000_000) return `KES ${(num / 1_000_000).toFixed(2)}M`;
    return `KES ${Math.round(num).toLocaleString()}`;
  };

  if (loading && !data) {
    return (
      <div className="space-y-4">
        <div className="h-28 bg-white border border-[#DCE3DE] rounded-xl" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map(i => (
            <div key={i} className="h-28 bg-white border border-[#DCE3DE] rounded-xl" />
          ))}
        </div>
        <div className="h-80 bg-white border border-[#DCE3DE] rounded-xl" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-white border border-rose-200 rounded-xl p-6 flex items-start gap-4">
        <ShieldAlert className="w-6 h-6 text-rose-600 shrink-0 mt-0.5" />
        <div className="flex-1">
          <h3 className="text-sm font-bold text-rose-900">Executive Intelligence Unavailable</h3>
          <p className="text-xs text-rose-700 mt-1">{error}</p>
          <button
            onClick={fetchIntelligence}
            className="mt-3 px-3 py-1.5 bg-[#14532D] text-white text-xs font-semibold rounded-md hover:bg-emerald-900 whitespace-nowrap"
          >
            Retry Connection
          </button>
        </div>
      </div>
    );
  }

  if (!data) return null;

  const ov = data.overview;
  const pendingDecisionCount = decisions.filter(d => d.status === 'pending_governor' || d.status === 'under_review').length;
  const pendingDocsCount = elecDocs.filter(d => !['approved', 'rejected', 'archived'].includes(d.approval_stage)).length;

  const tabs: Array<{ id: CommandTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'overview', label: 'Overview & Dockets', icon: LayoutDashboard },
    { id: 'field_monitoring', label: 'Field Monitoring & GPS', icon: ShieldCheck },
    { id: 'fiscal', label: 'Finance, Revenue & Contracts', icon: Coins },
    { id: 'workforce', label: 'Workforce & Payroll', icon: Users },
    { id: 'citizen', label: 'Citizen Delivery & SLAs', icon: MessageSquareText },
    { id: 'approvals', label: 'Approvals, Alerts & CIDP', icon: FileCheck2 },
  ];

  const activeFilterCount =
    (docketId !== 'all' ? 1 : 0) +
    (subCounty !== 'all' ? 1 : 0) +
    (ward !== 'all' ? 1 : 0) +
    (category !== 'all' ? 1 : 0) +
    (projectStatus !== 'all' ? 1 : 0) +
    (financialYear !== 'all' ? 1 : 0) +
    (datePreset !== 'last_6m' ? 1 : 0);

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Executive Header Banner & Filters */}
      <div className="bg-[#071E10] text-white rounded-xl border border-[#14532D] p-3.5 sm:p-5 shadow-xs">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 sm:gap-4 min-w-0">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-[#D4A72C] text-[10px] sm:text-[11px] font-mono uppercase tracking-wider font-semibold">
              <LayoutDashboard className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span>
                {isGovernor
                  ? 'Governor · Level 1 Executive Clearance'
                  : 'Deputy Governor · Authorized Executive Oversight'}
              </span>
            </div>
            <h1 className="text-lg sm:text-xl font-bold tracking-tight mt-1 leading-snug">
              Executive County Command Centre
            </h1>
            <p className="text-[11px] sm:text-xs text-emerald-100/80 mt-0.5 max-w-2xl leading-relaxed">
              Consolidated cross-docket operational, treasury, workforce, citizen SLA, and strategic priority intelligence verified directly against county ledgers.
            </p>
          </div>

          <div className="print:hidden min-w-0 max-w-full space-y-2">
            {/* Mobile Compact Filter & Action Strip */}
            <div className="grid grid-cols-2 min-[390px]:flex sm:hidden items-center gap-1.5">
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(prev => !prev)}
                aria-expanded={mobileFiltersOpen}
                className={`inline-flex items-center justify-center gap-1.5 px-2.5 min-h-[40px] rounded-md text-xs font-semibold border transition-colors cursor-pointer min-[390px]:flex-1 ${
                  mobileFiltersOpen || activeFilterCount > 0
                    ? 'bg-[#14532D] border-[#D4A72C]/70 text-white'
                    : 'bg-[#0D331C] border-[#1E5E36] text-emerald-100'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#D4A72C] shrink-0" />
                <span className="truncate">
                  Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
                </span>
                <ChevronDown className={`w-3.5 h-3.5 shrink-0 transition-transform ${mobileFiltersOpen ? 'rotate-180' : ''}`} />
              </button>

              {onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate(isGovernor ? 'dashboard' : 'gis')}
                  className="inline-flex items-center justify-center gap-1.5 px-2.5 min-h-[40px] bg-[#0D331C] hover:bg-[#14532D] border border-[#D4A72C]/60 rounded-md text-xs font-semibold text-[#D4A72C] transition-colors cursor-pointer"
                >
                  <MapPin className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">GIS Twin</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleRefreshAll}
                disabled={loading || fiscalLoading || workforceLoading || citizenLoading || approvalsLoading}
                aria-label="Refresh Dashboard"
                className="inline-flex items-center justify-center gap-1.5 px-2.5 min-h-[40px] bg-[#14532D] hover:bg-emerald-800 border border-emerald-600/50 rounded-md text-xs font-semibold text-white transition-colors cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${(loading || fiscalLoading || workforceLoading || citizenLoading || approvalsLoading) ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>

              <button
                type="button"
                onClick={() => window.print()}
                aria-label="Export Executive Brief"
                className="inline-flex items-center justify-center gap-1.5 px-2.5 min-h-[40px] bg-[#D4A72C] hover:bg-amber-400 text-[#071E10] rounded-md text-xs font-bold transition-colors cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5 shrink-0" />
                <span>Export</span>
              </button>
            </div>

            {/* Responsive Filters & Desktop Actions */}
            <div className={`${mobileFiltersOpen ? 'grid' : 'hidden'} sm:flex grid-cols-2 sm:flex-wrap items-center gap-2 min-w-0 max-w-full`}>
              <select
                value={docketId}
                onChange={(e) => setDocketId(e.target.value)}
                aria-label="Filter by Docket"
                className="w-full sm:w-auto max-w-full min-w-0 min-h-[40px] sm:min-h-0 px-2.5 py-1.5 bg-[#0D331C] border border-[#1E5E36] rounded-md text-xs text-white focus:outline-hidden"
              >
                <option value="all">All 10 County Dockets</option>
                {dockets.map(d => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>

              <select
                value={subCounty}
                onChange={(e) => {
                  setSubCounty(e.target.value);
                  setWard('all');
                }}
                aria-label="Filter by Sub-County"
                className="w-full sm:w-auto max-w-full min-w-0 min-h-[40px] sm:min-h-0 px-2.5 py-1.5 bg-[#0D331C] border border-[#1E5E36] rounded-md text-xs text-white focus:outline-hidden"
              >
                {SUB_COUNTIES.map(sc => (
                  <option key={sc} value={sc}>{sc === 'all' ? 'All Sub-Counties' : sc}</option>
                ))}
              </select>

              <select
                value={ward}
                onChange={(e) => setWard(e.target.value)}
                aria-label="Filter by Ward"
                className="w-full sm:w-auto max-w-full min-w-0 min-h-[40px] sm:min-h-0 px-2.5 py-1.5 bg-[#0D331C] border border-[#1E5E36] rounded-md text-xs text-white focus:outline-hidden"
              >
                <option value="all">All Wards</option>
                {(subCounty !== 'all' && WARDS_BY_SUBCOUNTY[subCounty]
                  ? WARDS_BY_SUBCOUNTY[subCounty]
                  : Array.from(new Set(Object.values(WARDS_BY_SUBCOUNTY).flat()))
                ).map(w => (
                  <option key={w} value={w}>{w}</option>
                ))}
              </select>

              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                aria-label="Filter by Project Category"
                className="w-full sm:w-auto max-w-full min-w-0 min-h-[40px] sm:min-h-0 px-2.5 py-1.5 bg-[#0D331C] border border-[#1E5E36] rounded-md text-xs text-white focus:outline-hidden"
              >
                <option value="all">All Project Categories</option>
                {Array.from(new Set(projectCategories.map(c => c.category_name))).sort().map(cat => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>

              <select
                value={projectStatus}
                onChange={(e) => setProjectStatus(e.target.value)}
                aria-label="Filter by Project Status"
                className="w-full sm:w-auto max-w-full min-w-0 min-h-[40px] sm:min-h-0 px-2.5 py-1.5 bg-[#0D331C] border border-[#1E5E36] rounded-md text-xs text-white focus:outline-hidden"
              >
                <option value="all">All Project Statuses</option>
                {ALL_LIFECYCLE_STATUSES.map(st => (
                  <option key={st.key} value={st.key}>{st.label}</option>
                ))}
              </select>

              <select
                value={financialYear}
                onChange={(e) => setFinancialYear(e.target.value)}
                aria-label="Filter by Financial Year"
                className="w-full sm:w-auto max-w-full min-w-0 min-h-[40px] sm:min-h-0 px-2.5 py-1.5 bg-[#0D331C] border border-[#1E5E36] rounded-md text-xs text-white focus:outline-hidden"
              >
                {FINANCIAL_YEARS.map(fy => (
                  <option key={fy} value={fy}>{fy === 'all' ? 'All Financial Years' : `FY ${fy}`}</option>
                ))}
              </select>

              <div className="col-span-2 sm:col-span-1 w-full sm:w-auto min-w-0">
                <DateRangeSelector
                  preset={datePreset}
                  financialYear={financialYear}
                  customStart={customStartDate}
                  customEnd={customEndDate}
                  onPresetChange={setDatePreset}
                  onCustomStartChange={setCustomStartDate}
                  onCustomEndChange={setCustomEndDate}
                  variant="dark"
                />
              </div>

              <button
                onClick={handleRefreshAll}
                disabled={loading || fiscalLoading || workforceLoading || citizenLoading || approvalsLoading}
                className="hidden sm:inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-[#14532D] hover:bg-emerald-800 border border-emerald-600/50 rounded-md text-xs font-semibold text-white whitespace-nowrap max-w-full transition-colors cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${(loading || fiscalLoading || workforceLoading || citizenLoading || approvalsLoading) ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>

              {onNavigate && (
                <button
                  onClick={() => onNavigate(isGovernor ? 'dashboard' : 'gis')}
                  className="hidden sm:inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-[#0D331C] hover:bg-[#14532D] border border-[#D4A72C]/60 rounded-md text-xs font-semibold text-[#D4A72C] whitespace-nowrap max-w-full transition-colors cursor-pointer"
                >
                  <MapPin className="w-3.5 h-3.5 shrink-0" />
                  <span>{isGovernor ? 'Open Governor GIS Twin' : 'County GIS & Infrastructure'}</span>
                </button>
              )}

              <button
                onClick={() => window.print()}
                className="hidden sm:inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-[#D4A72C] hover:bg-amber-400 text-[#071E10] rounded-md text-xs font-bold whitespace-nowrap max-w-full transition-colors cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5 shrink-0" />
                <span>Export Brief</span>
              </button>
            </div>
          </div>
        </div>

        {/* Consolidated Oversight Sub-Tabs */}
        <div className="mt-3.5 sm:mt-5 pt-3 border-t border-white/10 grid grid-cols-2 sm:grid-cols-3 lg:flex lg:flex-wrap items-stretch lg:items-center gap-1.5 sm:gap-2 print:hidden min-w-0">
          {tabs.map(tab => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 sm:py-1.5 min-h-[42px] sm:min-h-0 rounded-md text-[11px] sm:text-xs font-semibold whitespace-normal lg:whitespace-nowrap max-w-full text-left leading-tight transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#D4A72C] text-[#071E10] shadow-xs'
                    : 'bg-[#0D331C] text-emerald-100/85 hover:bg-[#14532D] hover:text-white border border-white/10'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="min-w-0">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ===================================================================== */}
      {/* TAB 1: OVERVIEW & ALL 10 COUNTY DOCKETS                               */}
      {/* ===================================================================== */}
      {activeTab === 'overview' && (
        <>
          {(docketId !== 'all' || subCounty !== 'all' || ward !== 'all' || category !== 'all' || projectStatus !== 'all' || financialYear !== 'all') && (
            <div className="bg-white border border-[#DCE3DE] rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                <span className="font-semibold text-[#14532D]">Active Drill-Down Filters:</span>
                {docketId !== 'all' && (
                  <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-[#14532D] font-medium">
                    Docket: {dockets.find(d => d.id === docketId)?.abbreviation || docketId}
                  </span>
                )}
                {subCounty !== 'all' && (
                  <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-[#14532D] font-medium">
                    Sub-County: {subCounty}
                  </span>
                )}
                {ward !== 'all' && (
                  <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-[#14532D] font-medium">
                    Ward: {ward}
                  </span>
                )}
                {projectStatus !== 'all' && (
                  <span className="px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 font-medium capitalize">
                    Status: {projectStatus}
                  </span>
                )}
                {category !== 'all' && (
                  <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-700 font-medium">
                    Category: {category}
                  </span>
                )}
                {financialYear !== 'all' && (
                  <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-700 font-medium">
                    FY {financialYear}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setDocketId('all');
                  setSubCounty('all');
                  setWard('all');
                  setCategory('all');
                  setProjectStatus('all');
                  setFinancialYear('all');
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#F3F5F4] hover:bg-emerald-50 border border-[#DCE3DE] text-[11px] font-semibold text-[#14532D] cursor-pointer shrink-0"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset Filters</span>
              </button>
            </div>
          )}

          {/* 4 Core Executive KPI Cards with Period Comparisons & Target Gauges */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <ExecutiveKpiCard
              title="Project Portfolio"
              value={ov.totalProjects}
              subtitle={`${ov.avgPhysicalProgress}% avg progress · ${ov.completedProjects} completed · ${ov.ongoingProjects} ongoing`}
              icon={<Briefcase className="w-4 h-4" />}
              deltaText={
                data.previousPeriodComparison && data.previousPeriodComparison.projectsDelta !== 0
                  ? `${data.previousPeriodComparison.projectsDelta > 0 ? '+' : ''}${data.previousPeriodComparison.projectsDelta} vs prior`
                  : data.previousPeriodComparison
                  ? 'Steady vs prior'
                  : undefined
              }
              deltaDirection={
                (data.previousPeriodComparison?.projectsDelta || 0) > 0
                  ? 'up'
                  : (data.previousPeriodComparison?.projectsDelta || 0) < 0
                  ? 'down'
                  : 'neutral'
              }
              statusLabel={ov.delayedProjects > 0 ? `${ov.delayedProjects} delayed` : 'On Schedule'}
              statusTone={ov.delayedProjects > 0 ? 'warning' : 'success'}
              progressPct={ov.avgPhysicalProgress}
              targetLabel="Target Physical Completion"
              onClick={() => onNavigate?.('projects')}
            />

            <ExecutiveKpiCard
              title="Budget & Absorption"
              value={`${ov.absorptionRate}%`}
              subtitle={`Budget: ${formatKsh(ov.approvedBudget)} · Exp: ${formatKsh(ov.postedExpenditure)} · OSR: ${formatKsh(ov.revenueCollected)}`}
              icon={<Coins className="w-4 h-4 text-[#D4A72C]" />}
              deltaText={
                data.previousPeriodComparison &&
                data.previousPeriodComparison.expenditureDeltaPct !== null &&
                data.previousPeriodComparison.expenditureDeltaPct !== 0
                  ? `${data.previousPeriodComparison.expenditureDeltaPct > 0 ? '+' : ''}${data.previousPeriodComparison.expenditureDeltaPct}% spend`
                  : data.previousPeriodComparison
                  ? 'Baseline spend'
                  : undefined
              }
              deltaDirection={
                (data.previousPeriodComparison?.expenditureDeltaPct || 0) > 0
                  ? 'up'
                  : (data.previousPeriodComparison?.expenditureDeltaPct || 0) < 0
                  ? 'down'
                  : 'neutral'
              }
              statusLabel={ov.absorptionRate >= 65 ? 'Target Track' : ov.approvedBudget > 0 ? 'Executing' : 'No Budget'}
              statusTone={ov.absorptionRate >= 50 ? 'success' : 'info'}
              progressPct={ov.absorptionRate}
              targetLabel="Treasury Vote Absorption"
              onClick={() => setActiveTab('fiscal')}
            />

            <ExecutiveKpiCard
              title="Workforce & Payroll"
              value={ov.activeStaffCount}
              subtitle={`${ov.mappedSpatialFeatures} GIS spatial assets · ${ov.overdueKpis} overdue KPIs`}
              icon={<Users className="w-4 h-4" />}
              statusLabel={ov.openPayrollExceptions > 0 ? `${ov.openPayrollExceptions} payroll flags` : 'Audit Clean'}
              statusTone={ov.openPayrollExceptions > 0 ? 'danger' : 'success'}
              progressPct={
                ov.activeStaffCount > 0
                  ? Math.max(0, Math.round(((ov.activeStaffCount - ov.openPayrollExceptions) / Math.max(1, ov.activeStaffCount)) * 100))
                  : 100
              }
              targetLabel="Verified Establishment Integrity"
              onClick={() => setActiveTab('workforce')}
            />

            <ExecutiveKpiCard
              title="Governance & Citizenry"
              value={ov.citizenOpenRequests}
              subtitle={`${ov.pendingWorkflowDocuments + ov.pendingExecutiveDecisions} pending approvals · ${ov.activeComplaints} complaints`}
              icon={<MessageSquareText className="w-4 h-4" />}
              statusLabel={ov.citizenOverdueRequests > 0 ? `${ov.citizenOverdueRequests} SLA overdue` : 'SLA Compliant'}
              statusTone={ov.citizenOverdueRequests > 0 ? 'danger' : 'success'}
              progressPct={data.operationalIntelligence?.countyServiceDeliveryTotals?.slaCompliancePct ?? 100}
              targetLabel="Citizen Service SLA Rate"
              onClick={() => setActiveTab('citizen')}
            />
          </div>

          {/* Interactive Recharts Suite: Gauges, Pie/Bar, Stacked Status, Multi-Granularity Trends, 6M Spend & Heatmaps */}
          <GovernorRechartsSuite
            data={data}
            onSelectDocket={openDocketDrawer}
            onSelectStatus={(status) => setProjectStatus(status)}
            onSelectCell={(f) => {
              if (f.docketId) setDocketId(f.docketId);
              if (f.subCounty) setSubCounty(f.subCounty);
              if (f.ward) setWard(f.ward);
            }}
            dateRangeLabel={resolvedDateRange.label}
            granularity={granularity}
            onGranularityChange={setGranularity}
          />

          {/* Main Executive Grid: Charts & Critical Alerts */}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            {/* Comparative Docket Delivery vs Budget Absorption Visualization */}
            <div className="xl:col-span-2 bg-white border border-[#DCE3DE] rounded-xl p-5 shadow-xs min-w-0">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-[#14532D] flex items-center gap-2">
                    <TrendingUp className="w-4 h-4 text-[#D4A72C] shrink-0" />
                    <span>Cross-Docket Delivery vs. Fiscal Absorption</span>
                  </h2>
                  <p className="text-xs text-[#52665A] mt-0.5">
                    Click any docket name to inspect its leadership, departments, budget vote heads, and active project register.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-[#52665A] shrink-0">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-[#14532D]" /> Physical Progress
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-[#D4A72C]" /> Budget Absorption
                  </span>
                </div>
              </div>

              <div className="mt-4 space-y-3">
                {data.docketComparisons.map(d => (
                  <div key={d.docketId} className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs">
                      <button
                        onClick={() => openDocketDrawer(d.docketId)}
                        className="font-semibold text-[#24332B] hover:text-[#14532D] hover:underline text-left whitespace-normal break-words leading-snug sm:truncate max-w-full sm:max-w-[60%] min-w-0"
                        title={`Inspect ${d.docketName}`}
                      >
                        <span className="font-mono text-[10px] text-[#52665A] mr-1.5">{d.abbreviation}</span>
                        {d.docketName}
                      </button>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-mono tabular-nums text-[#52665A]">
                        <span>{d.projectCount} proj</span>
                        <span className="text-[#14532D] font-semibold">{d.avgProjectProgress}% phys</span>
                        <span className="text-amber-700 font-semibold">{d.absorptionRate}% abs</span>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#14532D] transition-all duration-300"
                          style={{ width: `${Math.min(100, d.avgProjectProgress)}%` }}
                        />
                      </div>
                      <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#D4A72C] transition-all duration-300"
                          style={{ width: `${Math.min(100, d.absorptionRate)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Critical County Alerts Panel */}
            <div className="bg-white border border-[#DCE3DE] rounded-xl p-5 shadow-xs flex flex-col">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <h2 className="text-sm font-bold text-[#14532D] flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                  <span>Critical Executive Alerts</span>
                </h2>
                <span className="text-[11px] font-mono font-semibold text-[#52665A] tabular-nums">
                  {data.criticalAlerts.length} active
                </span>
              </div>

              <div className="mt-3 flex-1 space-y-2.5 overflow-y-auto max-h-[380px]">
                {data.criticalAlerts.length === 0 ? (
                  <div className="py-10 text-center space-y-2">
                    <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
                    <p className="text-xs font-semibold text-[#14532D]">No Critical Escalations Recorded</p>
                    <p className="text-[11px] text-[#52665A] max-w-xs mx-auto">
                      All active projects, payroll exception queues, KPI targets, and citizen SLA timers are currently within operational bounds.
                    </p>
                  </div>
                ) : (
                  data.criticalAlerts.map(alert => (
                    <div
                      key={alert.id}
                      className="p-3 rounded-lg border border-slate-200 bg-slate-50/70 hover:bg-slate-50 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-[10px] font-bold uppercase tracking-wider font-mono ${
                            alert.severity === 'critical'
                              ? 'text-rose-700'
                              : alert.severity === 'high'
                              ? 'text-amber-700'
                              : 'text-slate-600'
                          }`}
                        >
                          {alert.severity} · {alert.category}
                        </span>
                        <button
                          onClick={() => handleAlertRoute(alert)}
                          className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#14532D] hover:underline whitespace-nowrap"
                        >
                          <span>Inspect</span>
                          <ChevronRight className="w-3 h-3" />
                        </button>
                      </div>
                      <p className="text-xs font-bold text-[#24332B] mt-1">{alert.title}</p>
                      <p className="text-[11px] text-[#52665A] mt-0.5 leading-relaxed">{alert.detail}</p>
                    </div>
                  ))
                )}
              </div>

              {/* Quick Executive Navigation Links */}
              <div className="mt-4 pt-3 border-t border-slate-100 grid grid-cols-1 min-[360px]:grid-cols-2 gap-2 print:hidden">
                <button
                  onClick={() => setActiveTab('approvals')}
                  className="flex items-center justify-center gap-1.5 px-2.5 py-2 bg-[#F3F5F4] hover:bg-emerald-50 border border-[#DCE3DE] rounded-md text-xs font-semibold text-[#14532D] text-center"
                >
                  <FileCheck2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Approvals &amp; CIDP</span>
                </button>
                <button
                  onClick={() => onNavigate?.('reports')}
                  className="flex items-center justify-center gap-1.5 px-2.5 py-2 bg-[#F3F5F4] hover:bg-emerald-50 border border-[#DCE3DE] rounded-md text-xs font-semibold text-[#14532D] text-center"
                >
                  <Target className="w-3.5 h-3.5 shrink-0" />
                  <span>KPI &amp; Reports</span>
                </button>
                <button
                  onClick={() => onNavigate?.('decisions')}
                  className="flex items-center justify-center gap-1.5 px-2.5 py-2 bg-[#F3F5F4] hover:bg-emerald-50 border border-[#DCE3DE] rounded-md text-xs font-semibold text-[#14532D] text-center"
                >
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>Decisions ({ov.pendingExecutiveDecisions})</span>
                </button>
                <button
                  onClick={() => onNavigate?.('intelligence')}
                  className="flex items-center justify-center gap-1.5 px-2.5 py-2 bg-[#14532D] hover:bg-emerald-900 text-white rounded-md text-xs font-semibold text-center"
                >
                  <span>Ask EMC 360</span>
                </button>
              </div>
            </div>
          </div>

          {/* Consolidated Operational & Service Delivery Intelligence */}
          {data.operationalIntelligence && (
            <div className="bg-white border border-[#DCE3DE] rounded-xl p-5 shadow-xs space-y-4 min-w-0">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-[#14532D] flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-[#D4A72C] shrink-0" />
                    <span>Consolidated Docket Operations, Facility Readiness &amp; Service Delivery SLA</span>
                  </h2>
                  <p className="text-xs text-[#52665A]">
                    Aggregated non-PII operational indicators across all 10 county dockets, health facilities, and essential stocks.
                  </p>
                </div>
                <span className="text-[11px] font-mono text-[#52665A] tabular-nums shrink-0">
                  SLA Compliance: <strong className="text-[#14532D]">{data.operationalIntelligence.countyServiceDeliveryTotals?.slaCompliancePct ?? 100}%</strong>
                </span>
              </div>

              <div className="grid grid-cols-1 min-[420px]:grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
                <div className="p-3.5 rounded-lg border border-[#DCE3DE] bg-[#F3F5F4]/50">
                  <span className="text-[10px] font-bold text-[#52665A] uppercase">County Facilities</span>
                  <div className="mt-1 text-xl font-bold text-[#14532D]">
                    {data.operationalIntelligence.operationalFacilities}/{data.operationalIntelligence.totalFacilities}
                  </div>
                  <p className="text-[11px] text-[#52665A] mt-1">Operational across all dockets</p>
                </div>

                <div className="p-3.5 rounded-lg border border-[#DCE3DE] bg-[#F3F5F4]/50">
                  <span className="text-[10px] font-bold text-[#52665A] uppercase">Essential Drug Availability</span>
                  <div className="mt-1 text-xl font-bold text-[#14532D]">
                    {data.operationalIntelligence.medicineAvailabilitySummary?.avgEssentialDrugStockPct ?? 0}%
                  </div>
                  <p className="text-[11px] text-[#52665A] mt-1">
                    {data.operationalIntelligence.medicineAvailabilitySummary?.lowStockAlerts ?? 0} low stock · {data.operationalIntelligence.medicineAvailabilitySummary?.expiryAlerts ?? 0} expiry alerts
                  </p>
                </div>

                <div className="p-3.5 rounded-lg border border-[#DCE3DE] bg-[#F3F5F4]/50">
                  <span className="text-[10px] font-bold text-[#52665A] uppercase">Service Delivery Engine</span>
                  <div className="mt-1 text-xl font-bold text-[#14532D]">
                    {data.operationalIntelligence.countyServiceDeliveryTotals?.resolved ?? 0}/{data.operationalIntelligence.countyServiceDeliveryTotals?.total ?? 0}
                  </div>
                  <p className="text-[11px] text-[#52665A] mt-1">
                    {data.operationalIntelligence.countyServiceDeliveryTotals?.pendingVerification ?? 0} pending verification · {data.operationalIntelligence.countyServiceDeliveryTotals?.slaBreached ?? 0} breached
                  </p>
                </div>

                <div className="p-3.5 rounded-lg border border-[#DCE3DE] bg-[#F3F5F4]/50">
                  <span className="text-[10px] font-bold text-[#52665A] uppercase">Corrective &amp; Stock Flags</span>
                  <div className={`mt-1 text-xl font-bold ${(data.operationalIntelligence.overdueCorrectiveActions + data.operationalIntelligence.lowStockResourcesTotal) > 0 ? 'text-amber-700' : 'text-emerald-700'}`}>
                    {data.operationalIntelligence.overdueCorrectiveActions + data.operationalIntelligence.lowStockResourcesTotal}
                  </div>
                  <p className="text-[11px] text-[#52665A] mt-1">
                    {data.operationalIntelligence.overdueCorrectiveActions} open inspections · {data.operationalIntelligence.lowStockResourcesTotal} low stock
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Comprehensive Cross-Docket Executive Scorecard Table */}
          <div className="bg-white border border-[#DCE3DE] rounded-xl shadow-xs overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-[#14532D]">
                  Comprehensive Cross-Docket Performance Scorecard
                </h2>
                <p className="text-xs text-[#52665A]">
                  Unified executive ledger across capital projects, treasury vote absorption, PSB establishment, KPIs, and citizen case load.
                </p>
              </div>
              <span className="text-[11px] font-mono text-[#52665A]">
                Snapshot: {new Date(data.generatedAt).toLocaleString()}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#F3F5F4] border-b border-[#DCE3DE] text-[11px] font-bold text-[#52665A] uppercase tracking-wider">
                    <th className="py-3 px-4">County Docket</th>
                    <th className="py-3 px-3 text-right">Projects</th>
                    <th className="py-3 px-3 text-right">Delayed</th>
                    <th className="py-3 px-3 text-right">Phys. Avg</th>
                    <th className="py-3 px-3 text-right">Budget Allocated</th>
                    <th className="py-3 px-3 text-right">Absorption</th>
                    <th className="py-3 px-3 text-right">Staff</th>
                    <th className="py-3 px-3 text-right">KPI Score</th>
                    <th className="py-3 px-3 text-right">Open Cases</th>
                    <th className="py-3 px-4 text-right print:hidden">Inspect</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {data.docketComparisons.map(d => (
                    <tr
                      key={d.docketId}
                      onClick={() => openDocketDrawer(d.docketId)}
                      className="hover:bg-emerald-50/40 transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[#14532D]">{d.docketName}</div>
                        <div className="text-[10px] font-mono text-[#52665A]">{d.abbreviation}</div>
                      </td>
                      <td className="py-3 px-3 text-right font-semibold">
                        {d.projectCount}
                        {d.completedProjects > 0 && (
                          <span className="block text-[10px] font-normal text-emerald-700">{d.completedProjects} done</span>
                        )}
                      </td>
                      <td className={`py-3 px-3 text-right font-semibold ${d.delayedProjects > 0 ? 'text-rose-700' : 'text-slate-500'}`}>
                        {d.delayedProjects}
                      </td>
                      <td className="py-3 px-3 text-right font-mono">{d.avgProjectProgress}%</td>
                      <td className="py-3 px-3 text-right font-mono">{formatKsh(d.budgetAllocated)}</td>
                      <td className="py-3 px-3 text-right font-mono">
                        <span className={d.absorptionRate >= 60 ? 'text-emerald-700 font-semibold' : 'text-[#24332B]'}>
                          {d.absorptionRate}%
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono">{d.staffCount}</td>
                      <td className="py-3 px-3 text-right font-mono">
                        {d.kpiCount > 0 ? `${d.kpiAchievementPct}% (${d.kpiCount})` : '—'}
                      </td>
                      <td className="py-3 px-3 text-right font-mono">{d.openCitizenCases}</td>
                      <td className="py-3 px-4 text-right print:hidden">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openDocketDrawer(d.docketId);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#F3F5F4] hover:bg-[#14532D] text-[#14532D] hover:text-white text-[11px] font-semibold transition-colors whitespace-nowrap"
                        >
                          <span>Brief</span>
                          <ChevronRight className="w-3 h-3" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: FINANCE, REVENUE & CONTRACTS                                   */}
      {/* ===================================================================== */}
      {activeTab === 'fiscal' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <ExecutiveKpiCard
              title="Approved Budget"
              value={formatKsh(financeCenter?.kpis.totalApprovedBudget ?? ov.approvedBudget)}
              subtitle={`Remaining: ${formatKsh(financeCenter?.kpis.remainingBudget ?? Math.max(0, ov.approvedBudget - ov.postedExpenditure))}`}
              icon={<Coins className="w-4 h-4 text-[#D4A72C]" />}
              statusLabel="Approved Vote"
              statusTone="info"
              progressPct={100}
            />
            <ExecutiveKpiCard
              title="Recorded Expenditure"
              value={formatKsh(financeCenter?.kpis.totalExpenditure ?? ov.postedExpenditure)}
              subtitle={`Commitments: ${formatKsh(ov.activeCommitments)}`}
              icon={<TrendingUp className="w-4 h-4" />}
              statusLabel={`${financeCenter?.kpis.absorptionRate ?? ov.absorptionRate}% Absorbed`}
              statusTone={(financeCenter?.kpis.absorptionRate ?? ov.absorptionRate) >= 60 ? 'success' : 'warning'}
              progressPct={financeCenter?.kpis.absorptionRate ?? ov.absorptionRate}
              targetLabel="Budget Absorption"
            />
            <ExecutiveKpiCard
              title="Own-Source Revenue (OSR)"
              value={formatKsh(revenueIntel?.summary.totalCollected ?? ov.revenueCollected)}
              subtitle={`Arrears: ${formatKsh(revenueIntel?.summary.totalArrears ?? 0)}`}
              icon={<Coins className="w-4 h-4 text-[#059669]" />}
              statusLabel={`${revenueIntel?.summary.collectionRate ?? 0}% Collected`}
              statusTone={(revenueIntel?.summary.collectionRate ?? 0) >= 65 ? 'success' : 'warning'}
              progressPct={revenueIntel?.summary.collectionRate ?? 0}
              targetLabel="Annual OSR Target"
            />
            <ExecutiveKpiCard
              title="Contracts Expiring (60d)"
              value={expiringContracts.length}
              subtitle={`${certificates.filter(c => c.status === 'submitted' || c.status === 'verified').length} IPCs awaiting clearance`}
              icon={<FileCheck2 className="w-4 h-4" />}
              statusLabel={expiringContracts.length > 0 ? 'Renewal Watch' : 'Clear'}
              statusTone={expiringContracts.length > 0 ? 'warning' : 'success'}
            />
          </div>

          {/* Fiscal Interactive Charts: Gauges + Vote Absorption Bar + OSR Streams Bar */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 min-w-0">
            <ChartCard
              className="xl:col-span-7"
              title="Treasury Vote Allocation vs. Expenditure by Docket"
              subtitle="Approved ceiling vs recorded expenditure in KES Millions. Click any bar to open the Docket Brief."
              icon={<TrendingUp className="w-4 h-4 text-[#D4A72C]" />}
              periodTag={resolvedDateRange.label}
              exportFilename="emc-fiscal-docket-absorption"
              csvRows={data.docketComparisons.map(d => ({
                docket: d.docketName,
                abbr: d.abbreviation,
                budgetKES: d.budgetAllocated,
                expenditureKES: d.expenditureRecorded,
                absorptionPct: d.absorptionRate,
              }))}
            >
              <div className="w-full h-[300px] min-w-0">
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <BarChart
                    data={data.docketComparisons.map(d => ({
                      docketId: d.docketId,
                      abbr: d.abbreviation,
                      fullName: d.docketName,
                      approvedM: Number((d.budgetAllocated / 1_000_000).toFixed(2)),
                      expenditureM: Number((d.expenditureRecorded / 1_000_000).toFixed(2)),
                      absorption: d.absorptionRate,
                    }))}
                    margin={{ top: 10, right: 8, left: 0, bottom: 8 }}
                    onClick={(st: any) => {
                      const id = st?.activePayload?.[0]?.payload?.docketId;
                      if (id) openDocketDrawer(id);
                    }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8E4" vertical={false} />
                    <XAxis dataKey="abbr" tick={{ fontSize: 10, fill: '#52665A', fontWeight: 600 }} axisLine={{ stroke: '#DCE3DE' }} tickLine={false} interval={0} angle={-22} textAnchor="end" height={42} />
                    <YAxis width={42} tick={{ fontSize: 10, fill: '#52665A' }} axisLine={false} tickLine={false} tickFormatter={v => `${v}M`} />
                    <Tooltip content={<EmcTooltip formatter={(v) => `KES ${Number(v).toFixed(2)}M`} />} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="approvedM" name="Approved Budget (KES M)" fill="#14532D" radius={[4, 4, 0, 0]} maxBarSize={22} className="cursor-pointer" />
                    <Bar dataKey="expenditureM" name="Expenditure (KES M)" fill="#D4A72C" radius={[4, 4, 0, 0]} maxBarSize={22} className="cursor-pointer" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>

            <ChartCard
              className="xl:col-span-5"
              title="Own-Source Revenue Streams vs. Target"
              subtitle="Top county revenue streams reconciled against annual target (KES Millions)."
              icon={<Coins className="w-4 h-4 text-[#059669]" />}
              periodTag={resolvedDateRange.label}
              exportFilename="emc-osr-streams"
              csvRows={(revenueIntel?.byStream || []).map(s => ({
                stream: s.stream,
                collectedKES: s.collected,
                targetKES: s.target,
                attainmentPct: s.attainmentPct,
              }))}
            >
              {(revenueIntel?.byStream?.length ?? 0) === 0 ? (
                <div className="flex-1 flex items-center justify-center py-12 text-xs text-[#52665A]">
                  {fiscalLoading ? 'Loading revenue streams...' : 'No own-source revenue stream records found.'}
                </div>
              ) : (
                <div className="w-full h-[300px] min-w-0">
                  <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                    <BarChart
                      data={revenueIntel!.byStream.slice(0, 7).map(s => ({
                        stream: s.stream.length > 14 ? `${s.stream.slice(0, 14)}…` : s.stream,
                        fullName: s.stream,
                        collectedM: Number((s.collected / 1_000_000).toFixed(2)),
                        targetM: Number((s.target / 1_000_000).toFixed(2)),
                      }))}
                      margin={{ top: 10, right: 8, left: 0, bottom: 10 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8E4" vertical={false} />
                      <XAxis dataKey="stream" tick={{ fontSize: 10, fill: '#52665A' }} axisLine={{ stroke: '#DCE3DE' }} tickLine={false} interval={0} angle={-18} textAnchor="end" height={46} />
                      <YAxis width={42} tick={{ fontSize: 10, fill: '#52665A' }} axisLine={false} tickLine={false} tickFormatter={v => `${v}M`} />
                      <Tooltip content={<EmcTooltip formatter={(v) => `KES ${Number(v).toFixed(2)}M`} />} />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Bar dataKey="targetM" name="Target (KES M)" fill="#94A3B8" radius={[4, 4, 0, 0]} maxBarSize={20} />
                      <Bar dataKey="collectedM" name="Collected (KES M)" fill="#059669" radius={[4, 4, 0, 0]} maxBarSize={20} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </ChartCard>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            {/* OSR Streams Breakdown */}
            <div className="bg-white border border-[#DCE3DE] rounded-xl p-5 shadow-xs min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-[#14532D]">Own-Source Revenue Streams</h2>
                  <p className="text-xs text-[#52665A]">Collection target vs. reconciled receipts across county revenue streams</p>
                </div>
                <span className="text-[11px] font-mono text-[#52665A] tabular-nums shrink-0">
                  {revenueIntel?.summary.activeCentresCount ?? 0} active centres
                </span>
              </div>
              <div className="mt-4 space-y-3">
                {fiscalLoading && !revenueIntel ? (
                  <p className="text-xs text-[#52665A] py-6 text-center">Loading revenue intelligence...</p>
                ) : (revenueIntel?.byStream?.length ?? 0) === 0 ? (
                  <p className="text-xs text-[#52665A] py-6 text-center">No revenue stream records found for the selected filter.</p>
                ) : (
                  revenueIntel!.byStream.slice(0, 8).map(stream => (
                    <div key={stream.stream} className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
                        <span className="font-semibold text-[#24332B] truncate max-w-full sm:max-w-[55%]">{stream.stream}</span>
                        <span className="font-mono text-[11px] text-[#52665A] tabular-nums">
                          {formatKsh(stream.collected)} / {formatKsh(stream.target)} ({stream.attainmentPct}%)
                        </span>
                      </div>
                      <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#14532D]"
                          style={{ width: `${Math.min(100, stream.attainmentPct)}%` }}
                        />
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Budget Absorption by Docket */}
            <div className="bg-white border border-[#DCE3DE] rounded-xl p-5 shadow-xs min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-[#14532D]">Vote Absorption by Docket</h2>
                  <p className="text-xs text-[#52665A]">Treasury expenditure absorption across approved county budgets</p>
                </div>
                <button
                  onClick={() => onNavigate?.('reports')}
                  className="text-xs font-semibold text-[#14532D] hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  <span>Full Reports</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="mt-4 space-y-3">
                {(financeCenter?.budgetAbsorption?.length ?? 0) === 0 ? (
                  data.docketComparisons.slice(0, 8).map(d => (
                    <div key={d.docketId} className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
                        <span className="font-semibold text-[#24332B] truncate max-w-full sm:max-w-[55%]">{d.docketName}</span>
                        <span className="font-mono text-[11px] text-[#52665A] tabular-nums">
                          {formatKsh(d.expenditureRecorded)} / {formatKsh(d.budgetAllocated)} ({d.absorptionRate}%)
                        </span>
                      </div>
                      <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div className="h-full bg-[#D4A72C]" style={{ width: `${Math.min(100, d.absorptionRate)}%` }} />
                      </div>
                    </div>
                  ))
                ) : (
                  financeCenter!.budgetAbsorption.slice(0, 8).map(item => (
                    <div key={item.docketName} className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
                        <span className="font-semibold text-[#24332B] truncate max-w-full sm:max-w-[55%]">{item.docketName}</span>
                        <span className="font-mono text-[11px] text-[#52665A] tabular-nums">
                          {formatKsh(item.expenditure)} / {formatKsh(item.approved)} ({item.rate}%)
                        </span>
                      </div>
                      <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div className="h-full bg-[#D4A72C]" style={{ width: `${Math.min(100, item.rate)}%` }} />
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Contract Expiry Alerts & Payment Certificates */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <div className="bg-white border border-[#DCE3DE] rounded-xl shadow-xs overflow-hidden min-w-0">
              <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-[#14532D] min-w-0">Contracts Expiring Within 60 Days</h2>
                <span className="text-[11px] font-mono text-[#52665A] tabular-nums shrink-0">{expiringContracts.length} flagged</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#F3F5F4] border-b border-[#DCE3DE] text-[11px] font-bold text-[#52665A] uppercase">
                      <th className="py-2.5 px-4">Contract</th>
                      <th className="py-2.5 px-3">Contractor</th>
                      <th className="py-2.5 px-3 text-right">Amount</th>
                      <th className="py-2.5 px-4 text-right">Days Left</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {expiringContracts.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-8 text-center text-[#52665A]">No active contracts expiring within 60 days.</td>
                      </tr>
                    ) : (
                      expiringContracts.slice(0, 8).map(c => (
                        <tr key={c.id} className="hover:bg-slate-50">
                          <td className="py-2.5 px-4">
                            <div className="font-semibold text-[#14532D]">{c.contract_title}</div>
                            <div className="text-[10px] font-mono text-[#52665A]">{c.contract_ref} · {c.docket_name || 'County'}</div>
                          </td>
                          <td className="py-2.5 px-3 text-[#24332B]">{c.contractor_name}</td>
                          <td className="py-2.5 px-3 text-right font-mono">{formatKsh(c.contract_amount)}</td>
                          <td className={`py-2.5 px-4 text-right font-mono font-semibold ${c.daysRemaining <= 14 ? 'text-rose-700' : 'text-amber-700'}`}>
                            {c.daysRemaining}d
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-white border border-[#DCE3DE] rounded-xl shadow-xs overflow-hidden min-w-0">
              <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-[#14532D] min-w-0">Recent Payment Certificates (IPCs)</h2>
                <span className="text-[11px] font-mono text-[#52665A] tabular-nums shrink-0">{certificates.length} records</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#F3F5F4] border-b border-[#DCE3DE] text-[11px] font-bold text-[#52665A] uppercase">
                      <th className="py-2.5 px-4">IPC Ref</th>
                      <th className="py-2.5 px-3">Contractor</th>
                      <th className="py-2.5 px-3 text-right">Net Payable</th>
                      <th className="py-2.5 px-4 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {certificates.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-8 text-center text-[#52665A]">No interim payment certificates recorded yet.</td>
                      </tr>
                    ) : (
                      certificates.slice(0, 8).map(cert => (
                        <tr key={cert.id} className="hover:bg-slate-50">
                          <td className="py-2.5 px-4">
                            <div className="font-semibold text-[#14532D] font-mono">{cert.cert_number}</div>
                            <div className="text-[10px] text-[#52665A] truncate max-w-[180px]">{cert.contract_title || cert.contract_ref}</div>
                          </td>
                          <td className="py-2.5 px-3 text-[#24332B]">{cert.contractor_name || '—'}</td>
                          <td className="py-2.5 px-3 text-right font-mono">{formatKsh(cert.net_payable)}</td>
                          <td className="py-2.5 px-4 text-right">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              cert.status === 'paid'
                                ? 'bg-emerald-50 text-emerald-700'
                                : cert.status === 'rejected'
                                ? 'bg-rose-50 text-rose-700'
                                : 'bg-amber-50 text-amber-700'
                            }`}>
                              {cert.status}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: WORKFORCE & PAYROLL INTELLIGENCE                               */}
      {/* ===================================================================== */}
      {activeTab === 'workforce' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <ExecutiveKpiCard
              title="County Establishment"
              value={hrMetrics?.activeStaff ?? ov.activeStaffCount}
              subtitle={`Approved: ${hrMetrics?.approvedEstablishment ?? 0} · Vacant: ${hrMetrics?.vacantPositions ?? 0}`}
              icon={<Users className="w-4 h-4" />}
              statusLabel={`${hrMetrics?.establishmentAbsorptionRate ?? 0}% filled`}
              statusTone="success"
              progressPct={hrMetrics?.establishmentAbsorptionRate ?? 0}
              targetLabel="Establishment Fill Rate"
            />
            <ExecutiveKpiCard
              title="Monthly Payroll Gross"
              value={formatKsh(hrMetrics?.monthlyPayrollTotalGross ?? payrollRecon?.totalGrossAmount ?? 0)}
              subtitle={`Verified Net: ${formatKsh(payrollRecon?.verifiedNetAmount ?? 0)} (${payrollRecon?.verifiedCount ?? 0} verified)`}
              icon={<Coins className="w-4 h-4 text-[#D4A72C]" />}
              statusLabel="Active Run"
              statusTone="info"
            />
            <ExecutiveKpiCard
              title="Payroll Integrity Flags"
              value={payrollRecon?.openIntegrityExceptions ?? ov.openPayrollExceptions}
              subtitle={`Funds at Risk: ${formatKsh(payrollRecon?.openRiskAmount ?? 0)}`}
              icon={<ShieldAlert className="w-4 h-4" />}
              statusLabel={(payrollRecon?.openIntegrityExceptions ?? ov.openPayrollExceptions) > 0 ? 'Audit Action Needed' : 'Verified Clean'}
              statusTone={(payrollRecon?.openIntegrityExceptions ?? ov.openPayrollExceptions) > 0 ? 'danger' : 'success'}
            />
            <ExecutiveKpiCard
              title="Duplicate Detection"
              value={duplicateReport?.duplicateGroupsCount ?? payrollRecon?.duplicateGroupsCount ?? 0}
              subtitle={`${duplicateReport?.totalActiveStaffScanned ?? ov.activeStaffCount} staff scanned · ${duplicateReport?.criticalMatchesCount ?? 0} critical`}
              icon={<ShieldCheck className="w-4 h-4" />}
              statusLabel={(duplicateReport?.criticalMatchesCount ?? 0) > 0 ? 'Critical Match' : 'Cleared'}
              statusTone={(duplicateReport?.criticalMatchesCount ?? 0) > 0 ? 'warning' : 'success'}
            />
          </div>

          {/* Workforce Interactive Charts */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 min-w-0">
            <ChartCard
              className="xl:col-span-7"
              title="Staff Headcount & Establishment Share by Docket"
              subtitle="Active County Public Service Board personnel distribution across dockets."
              icon={<Users className="w-4 h-4 text-[#14532D]" />}
              exportFilename="emc-workforce-dockets"
              csvRows={(hrMetrics?.staffByDocket || []).map(r => ({
                docket: r.docketName,
                abbr: r.abbreviation,
                staffCount: r.count,
                budgetSharePct: r.budgetPercentage,
              }))}
            >
              {(hrMetrics?.staffByDocket?.length ?? 0) === 0 ? (
                <div className="flex-1 flex items-center justify-center py-12 text-xs text-[#52665A]">
                  {workforceLoading ? 'Loading workforce analytics...' : 'No docket staffing records available.'}
                </div>
              ) : (
                <div className="w-full h-[290px] min-w-0">
                  <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                    <BarChart
                      data={(hrMetrics?.staffByDocket || []).map(r => ({
                        abbr: r.abbreviation,
                        fullName: r.docketName,
                        staffCount: r.count,
                      }))}
                      margin={{ top: 10, right: 8, left: 0, bottom: 8 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8E4" vertical={false} />
                      <XAxis dataKey="abbr" tick={{ fontSize: 10, fill: '#52665A', fontWeight: 600 }} axisLine={{ stroke: '#DCE3DE' }} tickLine={false} interval={0} angle={-22} textAnchor="end" height={42} />
                      <YAxis width={36} allowDecimals={false} tick={{ fontSize: 10, fill: '#52665A' }} axisLine={false} tickLine={false} />
                      <Tooltip content={<EmcTooltip formatter={(v) => `${v} staff`} />} />
                      <Bar dataKey="staffCount" name="Active Staff" fill="#14532D" radius={[4, 4, 0, 0]} maxBarSize={28} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </ChartCard>

            <ChartCard
              className="xl:col-span-5"
              title="Employment Terms Composition"
              subtitle="Permanent & pensionable vs contract, casual, and seconded appointments."
              icon={<ShieldCheck className="w-4 h-4 text-[#D4A72C]" />}
              exportFilename="emc-employment-terms"
              csvRows={hrMetrics?.staffByEmploymentType || []}
            >
              {(hrMetrics?.staffByEmploymentType?.length ?? 0) === 0 ? (
                <div className="flex-1 flex items-center justify-center py-12 text-xs text-[#52665A]">
                  {workforceLoading ? 'Loading employment terms...' : 'No employment breakdown available.'}
                </div>
              ) : (
                <div className="w-full h-[290px] min-w-0">
                  <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                    <PieChart>
                      <Pie
                        data={hrMetrics!.staffByEmploymentType}
                        dataKey="count"
                        nameKey="label"
                        cx="50%"
                        cy="46%"
                        innerRadius="46%"
                        outerRadius="74%"
                        paddingAngle={2}
                      >
                        {hrMetrics!.staffByEmploymentType.map((entry, idx) => (
                          <Cell key={entry.type} fill={DOCKET_PALETTE[idx % DOCKET_PALETTE.length]} />
                        ))}
                      </Pie>
                      <Tooltip content={<EmcTooltip formatter={(v) => `${v} staff`} />} />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </ChartCard>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            {/* Payroll Integrity Exceptions */}
            <div className="xl:col-span-2 bg-white border border-[#DCE3DE] rounded-xl shadow-xs overflow-hidden min-w-0">
              <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-[#14532D]">Payroll Integrity &amp; Audit Exceptions</h2>
                  <p className="text-xs text-[#52665A]">Ghost-worker detection, bank/ID anomalies, and unverified disbursements</p>
                </div>
                <span className="text-[11px] font-mono text-[#52665A] tabular-nums shrink-0">{payrollExceptions.length} records</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#F3F5F4] border-b border-[#DCE3DE] text-[11px] font-bold text-[#52665A] uppercase">
                      <th className="py-2.5 px-4">Employee</th>
                      <th className="py-2.5 px-3">Anomaly</th>
                      <th className="py-2.5 px-3">Risk</th>
                      <th className="py-2.5 px-3 text-right">Amount</th>
                      <th className="py-2.5 px-4 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {workforceLoading && payrollExceptions.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-[#52665A]">Loading payroll exception audit queue...</td>
                      </tr>
                    ) : payrollExceptions.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-emerald-700 font-medium">No payroll integrity exceptions recorded for current filter.</td>
                      </tr>
                    ) : (
                      payrollExceptions.slice(0, 10).map(ex => (
                        <tr key={ex.id} className="hover:bg-slate-50">
                          <td className="py-2.5 px-4">
                            <div className="font-semibold text-[#14532D]">{ex.employee_name}</div>
                            <div className="text-[10px] font-mono text-[#52665A]">{ex.employee_ref} · {ex.docket_name || 'County'}</div>
                          </td>
                          <td className="py-2.5 px-3 text-[#24332B]">
                            <div className="font-medium capitalize">{ex.anomaly_type.replace(/_/g, ' ')}</div>
                            <div className="text-[10px] text-[#52665A] truncate max-w-[220px]">{ex.evidence_reason}</div>
                          </td>
                          <td className="py-2.5 px-3">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              ex.risk_level === 'critical'
                                ? 'bg-rose-50 text-rose-700'
                                : ex.risk_level === 'high'
                                ? 'bg-amber-50 text-amber-700'
                                : 'bg-slate-100 text-slate-700'
                            }`}>
                              {ex.risk_level}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono">{formatKsh(ex.affected_amount)}</td>
                          <td className="py-2.5 px-4 text-right capitalize font-medium text-[#52665A]">
                            {ex.investigation_status.replace(/_/g, ' ')}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Establishment Distribution by Docket */}
            <div className="bg-white border border-[#DCE3DE] rounded-xl p-5 shadow-xs min-w-0">
              <h2 className="text-sm font-bold text-[#14532D]">Workforce Distribution by Docket</h2>
              <p className="text-xs text-[#52665A] mt-0.5 pb-3 border-b border-slate-100">
                Active PSB staff headcount &amp; establishment share
              </p>
              <div className="mt-4 space-y-3">
                {(hrMetrics?.staffByDocket ?? []).map(row => (
                  <div key={row.docketId} className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
                      <span className="font-semibold text-[#24332B] truncate max-w-full sm:max-w-[65%]">
                        <span className="font-mono text-[10px] text-[#52665A] mr-1">{row.abbreviation}</span>
                        {row.docketName}
                      </span>
                      <span className="font-mono text-[11px] text-[#14532D] font-semibold tabular-nums">
                        {row.count} staff ({row.budgetPercentage}%)
                      </span>
                    </div>
                    <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div className="h-full bg-[#14532D]" style={{ width: `${Math.min(100, row.budgetPercentage)}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 4: CITIZEN SERVICE DELIVERY & SLAs                                */}
      {/* ===================================================================== */}
      {activeTab === 'citizen' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <ExecutiveKpiCard
              title="Service Requests"
              value={citizenMetrics?.totalRequests ?? ov.citizenOpenRequests}
              subtitle={`Resolved: ${citizenMetrics?.resolvedClosed ?? 0} · Overdue: ${citizenMetrics?.overdueCount ?? ov.citizenOverdueRequests}`}
              icon={<MessageSquareText className="w-4 h-4" />}
              statusLabel={(citizenMetrics?.overdueCount ?? ov.citizenOverdueRequests) > 0 ? 'Overdue Queue' : 'Active'}
              statusTone={(citizenMetrics?.overdueCount ?? ov.citizenOverdueRequests) > 0 ? 'warning' : 'success'}
            />
            <ExecutiveKpiCard
              title="Active Complaints"
              value={citizenMetrics?.complaintsActive ?? ov.activeComplaints}
              subtitle={`Total Logged: ${citizenMetrics?.complaintsTotal ?? 0} · Overdue: ${citizenMetrics?.complaintsOverdue ?? 0}`}
              icon={<AlertTriangle className="w-4 h-4" />}
              statusLabel={(citizenMetrics?.complaintsOverdue ?? 0) > 0 ? 'Escalated' : 'In Review'}
              statusTone={(citizenMetrics?.complaintsOverdue ?? 0) > 0 ? 'danger' : 'info'}
            />
            <ExecutiveKpiCard
              title="SLA Compliance Rate"
              value={`${slaAnalytics?.summary.slaCompliancePct ?? 0}%`}
              subtitle={`Breached: ${slaAnalytics?.summary.breachedCases ?? 0} · Near Breach (24h): ${slaAnalytics?.summary.approachingBreach24h ?? 0}`}
              icon={<Clock className="w-4 h-4" />}
              statusLabel={(slaAnalytics?.summary.slaCompliancePct ?? 100) >= 85 ? 'SLA Compliant' : 'Needs Review'}
              statusTone={(slaAnalytics?.summary.slaCompliancePct ?? 100) >= 85 ? 'success' : 'warning'}
              progressPct={slaAnalytics?.summary.slaCompliancePct ?? 0}
              targetLabel="Service Charter Target"
            />
            <ExecutiveKpiCard
              title="Avg Resolution Time"
              value={`${slaAnalytics?.summary.avgResolutionHours ?? 0} hrs`}
              subtitle={`Satisfaction: ${citizenMetrics?.satisfactionAverage ?? 0}/5 (${citizenMetrics?.satisfactionRatedCount ?? 0} rated)`}
              icon={<CheckCircle2 className="w-4 h-4" />}
              statusLabel="Response Turnaround"
              statusTone="info"
            />
          </div>

          {/* Citizen Delivery Interactive Charts */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 min-w-0">
            <ChartCard
              className="xl:col-span-6"
              title="Sub-County Citizen Requests vs. Resolved"
              subtitle="Volume and closure performance across Elgeyo-Marakwet sub-counties."
              icon={<MapPin className="w-4 h-4 text-[#14532D]" />}
              exportFilename="emc-citizen-subcounty"
              csvRows={citizenMetrics?.bySubCounty || []}
            >
              {(citizenMetrics?.bySubCounty?.length ?? 0) === 0 ? (
                <div className="flex-1 flex items-center justify-center py-12 text-xs text-[#52665A]">
                  {citizenLoading ? 'Loading citizen request metrics...' : 'No sub-county citizen requests recorded.'}
                </div>
              ) : (
                <div className="w-full h-[280px] min-w-0">
                  <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                    <BarChart data={citizenMetrics!.bySubCounty} margin={{ top: 10, right: 8, left: 0, bottom: 8 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8E4" vertical={false} />
                      <XAxis dataKey="subCounty" tick={{ fontSize: 10, fill: '#52665A', fontWeight: 600 }} axisLine={{ stroke: '#DCE3DE' }} tickLine={false} />
                      <YAxis width={34} allowDecimals={false} tick={{ fontSize: 10, fill: '#52665A' }} axisLine={false} tickLine={false} />
                      <Tooltip content={<EmcTooltip formatter={(v) => `${v} cases`} />} />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Bar dataKey="count" name="Total Logged" fill="#14532D" radius={[4, 4, 0, 0]} maxBarSize={26} />
                      <Bar dataKey="resolved" name="Resolved" fill="#10B981" radius={[4, 4, 0, 0]} maxBarSize={26} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </ChartCard>

            <ChartCard
              className="xl:col-span-6"
              title="Docket Service Queue & Overdue SLA"
              subtitle="Active citizen caseload and overdue SLA escalations by docket."
              icon={<Clock className="w-4 h-4 text-[#D4A72C]" />}
              exportFilename="emc-citizen-dockets"
              csvRows={citizenMetrics?.byDocket || []}
            >
              {(citizenMetrics?.byDocket?.length ?? 0) === 0 ? (
                <div className="flex-1 flex items-center justify-center py-12 text-xs text-[#52665A]">
                  {citizenLoading ? 'Loading docket SLA distribution...' : 'No docket service caseload recorded.'}
                </div>
              ) : (
                <div className="w-full h-[280px] min-w-0">
                  <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                    <BarChart
                      data={citizenMetrics!.byDocket.map(d => ({
                        abbr: d.docketName.slice(0, 12),
                        fullName: d.docketName,
                        total: d.total,
                        overdue: d.overdue,
                      }))}
                      margin={{ top: 10, right: 8, left: 0, bottom: 8 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8E4" vertical={false} />
                      <XAxis dataKey="abbr" tick={{ fontSize: 10, fill: '#52665A' }} axisLine={{ stroke: '#DCE3DE' }} tickLine={false} interval={0} angle={-18} textAnchor="end" height={44} />
                      <YAxis width={34} allowDecimals={false} tick={{ fontSize: 10, fill: '#52665A' }} axisLine={false} tickLine={false} />
                      <Tooltip content={<EmcTooltip formatter={(v) => `${v} cases`} />} />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Bar dataKey="total" name="Logged Requests" fill="#14532D" radius={[4, 4, 0, 0]} maxBarSize={22} />
                      <Bar dataKey="overdue" name="SLA Overdue" fill="#DC2626" radius={[4, 4, 0, 0]} maxBarSize={22} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </ChartCard>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            {/* SLA Breached Cases */}
            <div className="bg-white border border-[#DCE3DE] rounded-xl shadow-xs overflow-hidden min-w-0">
              <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-[#14532D] flex items-center gap-2 min-w-0">
                  <Clock className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>SLA Breached &amp; Escalated Cases</span>
                </h2>
                <span className="text-[11px] font-mono text-[#52665A] tabular-nums shrink-0">
                  {slaAnalytics?.breachedItems.length ?? 0} overdue
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#F3F5F4] border-b border-[#DCE3DE] text-[11px] font-bold text-[#52665A] uppercase">
                      <th className="py-2.5 px-4">Reference</th>
                      <th className="py-2.5 px-3">Docket</th>
                      <th className="py-2.5 px-3">Priority</th>
                      <th className="py-2.5 px-4 text-right">Overdue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {citizenLoading && !slaAnalytics ? (
                      <tr>
                        <td colSpan={4} className="py-8 text-center text-[#52665A]">Loading citizen SLA analytics...</td>
                      </tr>
                    ) : (slaAnalytics?.breachedItems.length ?? 0) === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-8 text-center text-emerald-700 font-medium">No SLA breaches recorded.</td>
                      </tr>
                    ) : (
                      slaAnalytics!.breachedItems.slice(0, 8).map(item => (
                        <tr key={item.id} className="hover:bg-slate-50">
                          <td className="py-2.5 px-4">
                            <div className="font-semibold text-[#14532D] font-mono">{item.refNumber}</div>
                            <div className="text-[10px] text-[#52665A] truncate max-w-[200px]">{item.subject}</div>
                          </td>
                          <td className="py-2.5 px-3 text-[#24332B]">{item.docketName}</td>
                          <td className="py-2.5 px-3 uppercase font-mono text-[10px] font-bold text-amber-700">{item.priority}</td>
                          <td className="py-2.5 px-4 text-right font-mono font-semibold text-rose-700">+{item.hoursOverdue}h</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Sub-County Service Delivery Breakdown & Recent Complaints */}
            <div className="bg-white border border-[#DCE3DE] rounded-xl p-5 shadow-xs space-y-5 min-w-0">
              <div>
                <h2 className="text-sm font-bold text-[#14532D]">Sub-County Service Request Throughput</h2>
                <p className="text-xs text-[#52665A]">Citizen service resolution rate by sub-county</p>
                <div className="mt-3 space-y-2.5">
                  {(citizenMetrics?.bySubCounty ?? []).map(sc => {
                    const pct = sc.count > 0 ? Math.round((sc.resolved / sc.count) * 100) : 0;
                    return (
                      <div key={sc.subCounty} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-[#24332B]">{sc.subCounty}</span>
                          <span className="font-mono text-[11px] text-[#52665A] tabular-nums">
                            {sc.resolved} / {sc.count} resolved ({pct}%)
                          </span>
                        </div>
                        <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div className="h-full bg-[#14532D]" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100">
                <h3 className="text-xs font-bold text-[#14532D] uppercase tracking-wider mb-2">
                  Latest Citizen Requests &amp; Complaints ({citizenRequests.length} req · {citizenComplaints.length} complaints)
                </h3>
                <div className="space-y-2">
                  {citizenComplaints.slice(0, 3).map(c => (
                    <div key={c.id} className="p-2.5 rounded-lg bg-[#F3F5F4] border border-[#DCE3DE] flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <span className="font-mono text-[10px] font-bold text-rose-700 mr-2">{c.complaint_number}</span>
                        <span className="font-semibold text-[#24332B] truncate">{c.subject}</span>
                      </div>
                      <span className="text-[10px] font-mono uppercase text-[#52665A] shrink-0">
                        {c.investigation_status.replace(/_/g, ' ')}
                      </span>
                    </div>
                  ))}
                  {citizenRequests.slice(0, 3).map(r => (
                    <div key={r.id} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <span className="font-mono text-[10px] font-bold text-[#14532D] mr-2">{r.tracking_number}</span>
                        <span className="font-semibold text-[#24332B] truncate">{r.subject}</span>
                      </div>
                      <span className="text-[10px] font-mono uppercase text-[#52665A] shrink-0">
                        {r.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 5: EXECUTIVE APPROVALS, GOVERNANCE ALERTS & CIDP PRIORITIES       */}
      {/* ===================================================================== */}
      {activeTab === 'approvals' && (
        <div className="space-y-6">
          {/* Operational Readiness Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <ExecutiveKpiCard
              title="Pending Executive Decisions"
              value={pendingDecisionCount}
              subtitle={`${decisions.length} total executive submissions`}
              icon={<ShieldCheck className="w-4 h-4" />}
              statusLabel={pendingDecisionCount > 0 ? 'Action Pending' : 'Up to Date'}
              statusTone={pendingDecisionCount > 0 ? 'warning' : 'success'}
              onClick={() => onNavigate?.('decisions')}
            />
            <ExecutiveKpiCard
              title="Document Approval Queue"
              value={pendingDocsCount}
              subtitle={`${elecDocs.length} electronic records tracked`}
              icon={<FileCheck2 className="w-4 h-4 text-[#D4A72C]" />}
              statusLabel={pendingDocsCount > 0 ? 'In Workflow' : 'Cleared'}
              statusTone={pendingDocsCount > 0 ? 'info' : 'success'}
            />
            <ExecutiveKpiCard
              title="Emergency & Disaster Desk"
              value={emergencySummary?.openIncidents ?? 0}
              subtitle={`${emergencySummary?.criticalActive ?? 0} critical · ${emergencySummary?.availableResourceUnits ?? 0} units ready`}
              icon={<Siren className="w-4 h-4 text-rose-600" />}
              statusLabel={(emergencySummary?.criticalActive ?? 0) > 0 ? 'Critical Incident' : 'Standby'}
              statusTone={(emergencySummary?.criticalActive ?? 0) > 0 ? 'danger' : 'success'}
            />
            <ExecutiveKpiCard
              title="County Asset Register"
              value={assetsSummary?.activeAssets ?? 0}
              subtitle={`Valuation: ${formatKsh(assetsSummary?.totalCurrentValuation ?? 0)} · ${assetsSummary?.maintenanceDueCount ?? 0} maint. due`}
              icon={<Package className="w-4 h-4" />}
              statusLabel="Asset Ledger"
              statusTone="info"
            />
          </div>

          {/* Executive Pipeline & CIDP Strategic Attainment Charts */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 min-w-0">
            <ChartCard
              className="xl:col-span-5"
              title="Executive Decision & Workflow Status"
              subtitle="Breakdown of executive decisions and electronic approval documents by stage."
              icon={<FileCheck2 className="w-4 h-4 text-[#D4A72C]" />}
              exportFilename="emc-executive-pipeline"
              csvRows={[
                ...decisions.map(d => ({ type: 'decision', code: d.decision_number, status: d.status })),
                ...elecDocs.map(d => ({ type: 'document', code: d.doc_number, status: d.approval_stage })),
              ]}
            >
              {(() => {
                const counts: Record<string, number> = {};
                decisions.forEach(d => {
                  const key = d.status.replace(/_/g, ' ');
                  counts[key] = (counts[key] || 0) + 1;
                });
                elecDocs.forEach(d => {
                  const key = d.approval_stage.replace(/_/g, ' ');
                  counts[key] = (counts[key] || 0) + 1;
                });
                const pieRows = Object.entries(counts).map(([name, value], idx) => ({
                  name,
                  value,
                  color: STATUS_COLORS[name.replace(/ /g, '_')] || DOCKET_PALETTE[idx % DOCKET_PALETTE.length],
                }));
                if (pieRows.length === 0) {
                  return (
                    <div className="flex-1 flex items-center justify-center py-12 text-xs text-[#52665A]">
                      {approvalsLoading ? 'Loading approval pipeline...' : 'No decisions or workflow documents recorded.'}
                    </div>
                  );
                }
                return (
                  <div className="w-full h-[270px] min-w-0">
                    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                      <PieChart>
                        <Pie data={pieRows} dataKey="value" nameKey="name" cx="50%" cy="45%" innerRadius="46%" outerRadius="74%" paddingAngle={2}>
                          {pieRows.map(r => (
                            <Cell key={r.name} fill={r.color} />
                          ))}
                        </Pie>
                        <Tooltip content={<EmcTooltip formatter={(v) => `${v} items`} />} />
                        <Legend wrapperStyle={{ fontSize: 11 }} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                );
              })()}
            </ChartCard>

            <ChartCard
              className="xl:col-span-7"
              title="CIDP 2023–2027 Flagship Attainment (%)"
              subtitle="Recorded progress vs target percentage across strategic county development priorities."
              icon={<Target className="w-4 h-4 text-[#14532D]" />}
              exportFilename="emc-cidp-attainment"
              csvRows={cidpPriorities.map(p => ({
                code: p.priority_code,
                programme: p.programme_name,
                targetPct: p.target_pct,
                achievedPct: p.current_progress_pct,
                status: p.status,
              }))}
            >
              {cidpPriorities.length === 0 ? (
                <div className="flex-1 flex items-center justify-center py-12 text-xs text-[#52665A]">
                  {approvalsLoading ? 'Loading CIDP priorities...' : 'No CIDP priority records match the selected filters.'}
                </div>
              ) : (
                <div className="w-full h-[270px] min-w-0">
                  <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                    <BarChart
                      data={cidpPriorities.slice(0, 8).map(p => ({
                        code: p.priority_code,
                        fullName: p.programme_name,
                        achieved: p.current_progress_pct,
                        target: p.target_pct,
                      }))}
                      margin={{ top: 10, right: 8, left: 0, bottom: 8 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8E4" vertical={false} />
                      <XAxis dataKey="code" tick={{ fontSize: 10, fill: '#52665A', fontWeight: 600 }} axisLine={{ stroke: '#DCE3DE' }} tickLine={false} />
                      <YAxis width={38} domain={[0, 100]} tick={{ fontSize: 10, fill: '#52665A' }} axisLine={false} tickLine={false} tickFormatter={v => `${v}%`} />
                      <Tooltip content={<EmcTooltip formatter={(v) => `${v}%`} />} />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Bar dataKey="achieved" name="Current Progress (%)" fill="#14532D" radius={[4, 4, 0, 0]} maxBarSize={24} />
                      <Bar dataKey="target" name="Target (%)" fill="#D4A72C" radius={[4, 4, 0, 0]} maxBarSize={24} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </ChartCard>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 min-w-0">
            {/* Executive Decisions & Workflow Approvals */}
            <div className="bg-white border border-[#DCE3DE] rounded-xl p-4 sm:p-5 shadow-xs space-y-4 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-[#14532D]">Executive Approvals &amp; Document Pipeline</h2>
                  <p className="text-xs text-[#52665A]">Cabinet memos, variations, and executive action items</p>
                </div>
                {onNavigate && (
                  <button
                    onClick={() => onNavigate('decisions')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[#14532D] text-white rounded text-xs font-semibold hover:bg-emerald-900 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>Open Executive Decisions</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {approvalsLoading && decisions.length === 0 && elecDocs.length === 0 ? (
                <p className="text-xs text-[#52665A] py-6 text-center">Loading executive approval queues...</p>
              ) : (
                <div className="space-y-2.5">
                  {decisions.slice(0, 4).map(dec => (
                    <div key={dec.id} className="p-3 rounded-lg border border-slate-200 bg-slate-50/70 flex flex-wrap sm:flex-nowrap items-start justify-between gap-2 sm:gap-3 min-w-0">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] font-mono">
                          <span className="font-bold text-[#14532D]">{dec.decision_number}</span>
                          <span className="uppercase text-amber-700 font-semibold">{dec.priority}</span>
                          <span className="text-[#52665A] truncate">{dec.docket_name || dec.docket_abbreviation}</span>
                        </div>
                        <p className="text-xs font-bold text-[#24332B] mt-0.5 truncate">{dec.title}</p>
                      </div>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase shrink-0 ${
                        dec.status === 'approved_by_governor'
                          ? 'bg-emerald-50 text-emerald-700'
                          : dec.status === 'declined'
                          ? 'bg-rose-50 text-rose-700'
                          : 'bg-amber-50 text-amber-700'
                      }`}>
                        {dec.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                  ))}

                  {elecDocs.slice(0, 4).map(doc => (
                    <div key={doc.id} className="p-3 rounded-lg border border-[#DCE3DE] bg-[#F3F5F4]/60 flex flex-wrap sm:flex-nowrap items-start justify-between gap-2 sm:gap-3 min-w-0">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] font-mono">
                          <span className="font-bold text-[#14532D]">{doc.doc_number}</span>
                          <span className="uppercase text-[#52665A]">{doc.doc_type.replace(/_/g, ' ')}</span>
                        </div>
                        <p className="text-xs font-semibold text-[#24332B] mt-0.5 truncate">{doc.title}</p>
                      </div>
                      <span className="px-2 py-0.5 rounded bg-white border border-[#DCE3DE] text-[10px] font-semibold uppercase text-[#14532D] shrink-0">
                        {doc.approval_stage.replace(/_/g, ' ')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Unified Operational & Governance Alerts */}
            <div className="bg-white border border-[#DCE3DE] rounded-xl p-4 sm:p-5 shadow-xs space-y-4 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-[#14532D] flex items-center gap-2">
                    <Bell className="w-4 h-4 text-[#D4A72C] shrink-0" />
                    <span>Unified Governance &amp; Operational Alerts</span>
                  </h2>
                  <p className="text-xs text-[#52665A]">Contract expiries, SLA breaches, overdue KPIs, and emergencies</p>
                </div>
                {onNavigate && (
                  <button
                    onClick={() => onNavigate('notifications')}
                    className="text-xs font-semibold text-[#14532D] hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>Notification Centre</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="space-y-2.5 max-h-[320px] overflow-y-auto">
                {(unifiedNotifs?.operationalAlerts?.length ?? 0) === 0 ? (
                  <p className="text-xs text-[#52665A] py-8 text-center">No active operational alerts in the unified notification hub.</p>
                ) : (
                  unifiedNotifs!.operationalAlerts.slice(0, 8).map(item => (
                    <div key={item.id} className="p-3 rounded-lg border border-slate-200 bg-slate-50/70 min-w-0">
                      <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] font-mono uppercase">
                        <span className="font-bold text-amber-700">{item.severity} · {item.category.replace(/_/g, ' ')}</span>
                        <span className="text-[#52665A]">{item.dueDate}</span>
                      </div>
                      <p className="text-xs font-bold text-[#24332B] mt-0.5 break-words">{item.title}</p>
                      <p className="text-[11px] text-[#52665A] mt-0.5 break-words">{item.detail}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* County Development Priorities (CIDP & AWP) */}
          <div className="bg-white border border-[#DCE3DE] rounded-xl p-4 sm:p-5 shadow-xs min-w-0">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-[#14532D] flex items-center gap-2">
                  <Target className="w-4 h-4 text-[#D4A72C] shrink-0" />
                  <span>County Development Priorities (CIDP 2023–2027 &amp; Annual Work Plans)</span>
                </h2>
                <p className="text-xs text-[#52665A]">Strategic flagship programmes linked to departmental deliverables and budget votes</p>
              </div>
              {onNavigate && (
                <button
                  onClick={() => onNavigate('reports')}
                  className="inline-flex items-center justify-center sm:justify-start gap-1 px-3 py-1.5 bg-[#F3F5F4] hover:bg-emerald-50 border border-[#DCE3DE] rounded-md text-xs font-semibold text-[#14532D] whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer"
                >
                  <span>Full CIDP &amp; KPI Reports</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="mt-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {cidpPriorities.length === 0 ? (
                <p className="text-xs text-[#52665A] col-span-full py-6 text-center">No CIDP priority records match the selected filters.</p>
              ) : (
                cidpPriorities.slice(0, 6).map(p => (
                  <div key={p.id} className="p-4 rounded-xl border border-[#DCE3DE] bg-[#F3F5F4]/50 space-y-2 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono">
                      <span className="font-bold text-[#14532D]">{p.priority_code}</span>
                      <span className={`px-2 py-0.5 rounded font-bold uppercase ${
                        p.status === 'achieved' || p.status === 'on_track'
                          ? 'bg-emerald-50 text-emerald-700'
                          : p.status === 'delayed'
                          ? 'bg-rose-50 text-rose-700'
                          : 'bg-amber-50 text-amber-700'
                      }`}>
                        {p.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <p className="text-xs font-bold text-[#14532D] break-words">{p.programme_name}</p>
                    <p className="text-[11px] text-[#52665A]">{p.strategic_pillar} · {p.docket_name || 'Countywide'}</p>
                    <div className="pt-1 space-y-1">
                      <div className="flex justify-between text-[11px] font-mono tabular-nums">
                        <span className="text-[#52665A]">Target: {p.target_pct}%</span>
                        <span className="font-bold text-[#14532D]">{p.current_progress_pct}% achieved</span>
                      </div>
                      <div className="h-2 bg-white rounded-full overflow-hidden border border-[#DCE3DE]">
                        <div className="h-full bg-[#14532D]" style={{ width: `${Math.min(100, p.current_progress_pct)}%` }} />
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            {workPlans.length > 0 && (
              <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-[#52665A] tabular-nums">
                <span>Active Annual Work Plan Activities: <strong className="text-[#14532D]">{workPlans.length}</strong></span>
                <span>Completed AWP Activities: <strong className="text-emerald-700">{workPlans.filter(w => w.status === 'completed').length}</strong></span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 6: COUNTYWIDE FIELD MONITORING, GPS CHECK-INS & VERIFICATION      */}
      {/* ===================================================================== */}
      {activeTab === 'field_monitoring' && (
        <GovernorFieldMonitoringPanel
          docketId={docketId}
          subCounty={subCounty}
          onNavigate={onNavigate}
        />
      )}

      {/* ===================================================================== */}
      {/* DOCKET EXECUTIVE DETAIL DRAWER                                        */}
      {/* ===================================================================== */}
      {drawerDocketId && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/50 backdrop-blur-[1px] print:hidden">
          <div className="w-full max-w-xl bg-white h-full shadow-2xl border-l border-[#DCE3DE] flex flex-col overflow-hidden">
            <div className="bg-[#071E10] text-white px-5 py-4 flex items-center justify-between">
              <div className="min-w-0">
                <div className="text-[10px] font-mono uppercase tracking-wider text-[#D4A72C] font-bold flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5" />
                  <span>Docket Executive Brief</span>
                </div>
                <h3 className="text-base font-bold truncate mt-0.5">
                  {drawerDetail?.name || 'Loading Docket...'}
                </h3>
              </div>
              <button
                onClick={() => setDrawerDocketId(null)}
                aria-label="Close Docket Brief"
                className="p-1.5 rounded-md hover:bg-white/10 text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3.5 sm:p-5 space-y-5">
              {drawerLoading ? (
                <p className="text-xs text-[#52665A] py-12 text-center">Loading authorized docket dossier...</p>
              ) : !drawerDetail ? (
                <p className="text-xs text-rose-700 py-12 text-center">Unable to retrieve docket dossier.</p>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="p-3 rounded-lg bg-[#F3F5F4] border border-[#DCE3DE]">
                      <span className="text-[10px] font-bold text-[#52665A] uppercase">CECM</span>
                      <p className="font-semibold text-[#14532D] mt-0.5">{drawerDetail.cecm_name || 'Unassigned'}</p>
                    </div>
                    <div className="p-3 rounded-lg bg-[#F3F5F4] border border-[#DCE3DE]">
                      <span className="text-[10px] font-bold text-[#52665A] uppercase">Chief Officer</span>
                      <p className="font-semibold text-[#14532D] mt-0.5">{drawerDetail.chief_officer_name || 'Unassigned'}</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 min-[420px]:grid-cols-3 gap-3 text-xs tabular-nums">
                    <div className="p-3 rounded-lg border border-[#DCE3DE]">
                      <span className="text-[10px] font-bold text-[#52665A] uppercase">Projects</span>
                      <p className="text-lg font-bold text-[#14532D] mt-0.5">{drawerDetail.projectList?.length ?? drawerDetail.projectCount ?? 0}</p>
                    </div>
                    <div className="p-3 rounded-lg border border-[#DCE3DE]">
                      <span className="text-[10px] font-bold text-[#52665A] uppercase">Total Budget</span>
                      <p className="text-sm font-bold text-[#14532D] mt-1 font-mono">{formatKsh(drawerDetail.totalBudget ?? 0)}</p>
                    </div>
                    <div className="p-3 rounded-lg border border-[#DCE3DE]">
                      <span className="text-[10px] font-bold text-[#52665A] uppercase">Expenditure</span>
                      <p className="text-sm font-bold text-amber-700 mt-1 font-mono">{formatKsh(drawerDetail.totalExpenditure ?? 0)}</p>
                    </div>
                  </div>

                  {drawerDrilldown && (
                    <div className="space-y-3 p-3.5 rounded-lg border border-[#DCE3DE] bg-[#F3F5F4]/40 text-xs tabular-nums">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                        <span className="text-[11px] font-bold text-[#14532D] uppercase tracking-wider">
                          Sanitized Operational Intelligence
                        </span>
                        <span className="text-[10px] font-mono text-[#52665A]">
                          SLA {drawerDrilldown.serviceDeliveryMetrics.slaCompliancePct}%
                        </span>
                      </div>
                      <p className="text-[11px] text-[#52665A]">{drawerDrilldown.privacyNotice}</p>

                      <div className="grid grid-cols-1 min-[380px]:grid-cols-3 gap-2">
                        <div className="p-2 bg-white rounded border border-slate-200">
                          <span className="text-[10px] text-[#52665A] uppercase">Facilities</span>
                          <p className="font-bold text-[#14532D] mt-0.5">
                            {drawerDrilldown.performance.facilitiesOperational}/{drawerDrilldown.performance.facilitiesTotal}
                          </p>
                        </div>
                        <div className="p-2 bg-white rounded border border-slate-200">
                          <span className="text-[10px] text-[#52665A] uppercase">Stock Alerts</span>
                          <p className="font-bold text-amber-700 mt-0.5">
                            {drawerDrilldown.resourcesSummary.lowStockCount + drawerDrilldown.resourcesSummary.expiryAlertCount}
                          </p>
                        </div>
                        <div className="p-2 bg-white rounded border border-slate-200">
                          <span className="text-[10px] text-[#52665A] uppercase">Service Cases</span>
                          <p className="font-bold text-[#14532D] mt-0.5">
                            {drawerDrilldown.serviceDeliveryMetrics.resolved}/{drawerDrilldown.serviceDeliveryMetrics.total}
                          </p>
                        </div>
                      </div>

                      {drawerDrilldown.registerSummaries.length > 0 && (
                        <div className="space-y-1.5">
                          <span className="text-[10px] font-bold text-[#52665A] uppercase">Mandate Registers</span>
                          {drawerDrilldown.registerSummaries.map(reg => (
                            <div key={reg.registerKey} className="p-2 bg-white rounded border border-slate-200 flex items-center justify-between gap-2">
                              <span className="font-medium text-[#24332B] min-w-0 truncate">
                                {reg.title} {reg.privacyRestricted ? '(Privacy Masked)' : ''}
                              </span>
                              <span className="font-mono font-bold text-[#14532D] shrink-0">{reg.entryCount} records</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {drawerDetail.departmentList && drawerDetail.departmentList.length > 0 && (
                    <div>
                      <h4 className="text-xs font-bold text-[#14532D] uppercase tracking-wider mb-2">
                        Departments ({drawerDetail.departmentList.length})
                      </h4>
                      <div className="flex flex-wrap gap-1.5">
                        {drawerDetail.departmentList.map((dept: any) => (
                          <span key={dept.id || dept.name} className="px-2.5 py-1 rounded bg-[#F3F5F4] border border-[#DCE3DE] text-[11px] font-medium text-[#24332B]">
                            {dept.name}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <h4 className="text-xs font-bold text-[#14532D] uppercase tracking-wider">
                        Registered Capital Projects ({drawerDetail.projectList?.length ?? 0})
                      </h4>
                      {onNavigate && (
                        <button
                          onClick={() => {
                            const id = drawerDetail.id;
                            setDrawerDocketId(null);
                            onNavigate('projects', { docketId: id });
                          }}
                          className="text-xs font-semibold text-[#14532D] hover:underline inline-flex items-center gap-1"
                        >
                          <span>Open in Development Projects</span>
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <div className="space-y-2">
                      {(drawerDetail.projectList ?? []).slice(0, 12).map(proj => (
                        <div key={proj.id} className="p-3 rounded-lg border border-slate-200 flex items-center justify-between gap-3 text-xs">
                          <div className="min-w-0">
                            <div className="text-[10px] font-mono text-[#52665A]">{proj.project_code} · {proj.sub_county}</div>
                            <div className="font-semibold text-[#14532D] truncate">{proj.title}</div>
                          </div>
                          <div className="text-right shrink-0 tabular-nums">
                            <div className="font-mono font-bold text-[#14532D]">{proj.progress_percentage ?? 0}%</div>
                            <div className="text-[10px] uppercase text-[#52665A]">{proj.status}</div>
                          </div>
                        </div>
                      ))}
                      {(drawerDetail.projectList?.length ?? 0) === 0 && (
                        <p className="text-xs text-[#52665A] py-4 text-center">No capital projects registered under this docket.</p>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
