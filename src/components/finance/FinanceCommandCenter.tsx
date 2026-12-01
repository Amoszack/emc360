import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../lib/api';
import type {
  FinanceCommandCenterPayload,
  RevenueRecordItem,
  PayrollIntegrityExceptionRecord,
  PayrollRegistryEmployee,
  FinanceReportExport,
  Docket,
  FinancialYear,
  BudgetAllocation,
  ExpenditureRecord,
  DuplicateDetectionReport,
  PayrollReconciliationSummary,
  CountySupplier,
  CountyContract,
  PaymentCertificateRecord,
  ContractExpiryAlert,
  RevenueIntelligencePayload,
  RevenueCollectionCentre,
} from '../../types';
import {
  Coins,
  TrendingUp,
  Receipt,
  Users,
  ShieldAlert,
  Search,
  Filter,
  RefreshCw,
  PlusCircle,
  FileSpreadsheet,
  Printer,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Eye,
  X,
  FileCheck2,
  Building,
  Landmark,
  Scale,
  ShieldCheck,
  ChevronRight,
  SlidersHorizontal,
  ArrowUpRight,
  AlertCircle,
  Lock,
  Layers,
  BarChart3,
  PieChart as PieIcon,
  Download,
  Check,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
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
import {
  ChartCard,
  CircularProgressGauge,
  DOCKET_PALETTE,
  EmcTooltip,
  formatKshCompact,
} from '../charts';

export const FinanceCommandCenter: React.FC = () => {
  const { user, hasRole } = useAuth();
  const [visibleMonthlySeries, setVisibleMonthlySeries] = useState({
    revenue: true,
    expenditure: true,
    payroll: true,
  });

  // Navigation tab
  const [activeTab, setActiveTab] = useState<
    'analytics' | 'payroll_registry' | 'ghost_worker_integrity' | 'reconciliation' | 'revenues' | 'procurement_contracts' | 'reports' | 'allocations_expenditure'
  >('analytics');

  // Filter state
  const [selectedFY, setSelectedFY] = useState('2024/2025');
  const [selectedDocket, setSelectedDocket] = useState('all');
  const [periodMonth, setPeriodMonth] = useState('all');

  // Core data states
  const [loading, setLoading] = useState(true);
  const [commandData, setCommandData] = useState<FinanceCommandCenterPayload | null>(null);
  const [dockets, setDockets] = useState<Docket[]>([]);
  const [financialYears, setFinancialYears] = useState<FinancialYear[]>([]);

  // Sub-workspace states
  const [revenues, setRevenues] = useState<RevenueRecordItem[]>([]);
  const [exceptions, setExceptions] = useState<PayrollIntegrityExceptionRecord[]>([]);
  const [exceptionSummary, setExceptionSummary] = useState<any>(null);
  const [payrollEmployees, setPayrollEmployees] = useState<PayrollRegistryEmployee[]>([]);
  const [duplicateReport, setDuplicateReport] = useState<DuplicateDetectionReport | null>(null);
  const [hrReconciliation, setHrReconciliation] = useState<PayrollReconciliationSummary | null>(null);

  // Filtering sub-views
  const [searchEmployee, setSearchEmployee] = useState('');
  const [empStatusFilter, setEmpStatusFilter] = useState('all');
  const [verificationFilter, setVerificationFilter] = useState('all');
  const [jobGroupFilter, setJobGroupFilter] = useState('all');

  const [exceptionStatusFilter, setExceptionStatusFilter] = useState('all');
  const [exceptionRiskFilter, setExceptionRiskFilter] = useState('all');
  const [exceptionSearch, setExceptionSearch] = useState('');

  // Modals state
  const [showScanModal, setShowScanModal] = useState(false);
  const [scanResult, setScanResult] = useState<any>(null);
  const [isScanning, setIsScanning] = useState(false);

  const [selectedExceptionForReview, setSelectedExceptionForReview] = useState<PayrollIntegrityExceptionRecord | null>(null);
  const [investigationStatus, setInvestigationStatus] = useState<string>('under_investigation');
  const [reviewNotes, setReviewNotes] = useState('');
  const [resolutionSummary, setResolutionSummary] = useState('');
  const [submittingInvestigation, setSubmittingInvestigation] = useState(false);

  // Compensation Adjustment Modal
  const [selectedEmpForSalary, setSelectedEmpForSalary] = useState<PayrollRegistryEmployee | null>(null);
  const [adjBasic, setAdjBasic] = useState<number>(0);
  const [adjHouse, setAdjHouse] = useState<number>(0);
  const [adjCommuter, setAdjCommuter] = useState<number>(0);
  const [adjOther, setAdjOther] = useState<number>(0);
  const [adjJustification, setAdjJustification] = useState('');
  const [adjAuthRef, setAdjAuthRef] = useState('');
  const [submittingSalary, setSubmittingSalary] = useState(false);
  const [salarySelfError, setSalarySelfError] = useState<string | null>(null);

  // Verification Modal
  const [selectedEmpForVerify, setSelectedEmpForVerify] = useState<PayrollRegistryEmployee | null>(null);
  const [verifyEvidenceType, setVerifyEvidenceType] = useState('Physical Biometric Audit & Identity Card');
  const [verifyEvidenceRef, setVerifyEvidenceRef] = useState('');
  const [verifyNotes, setVerifyNotes] = useState('');
  const [submittingVerify, setSubmittingVerify] = useState(false);

  // Revenue Modal
  const [showAddRevenueModal, setShowAddRevenueModal] = useState(false);
  const [revStream, setRevStream] = useState('Single Business Permits (SBP)');
  const [revCategory, setRevCategory] = useState<'own_source_revenue' | 'national_transfer' | 'conditional_grant'>('own_source_revenue');
  const [revPeriod, setRevPeriod] = useState('2024-07');
  const [revTarget, setRevTarget] = useState('');
  const [revCollected, setRevCollected] = useState('');
  const [revSubCounty, setRevSubCounty] = useState('Keiyo North');
  const [revStation, setRevStation] = useState('Iten Town Revenue Point');
  const [revBankSlip, setRevBankSlip] = useState('');
  const [revChannel, setRevChannel] = useState<'bank_deposit' | 'mpesa_paybill' | 'pos_terminal' | 'ifmis_eft' | 'cash_receipt'>('mpesa_paybill');
  const [revCentreId, setRevCentreId] = useState('');
  const [revReceiptRef, setRevReceiptRef] = useState('');
  const [revArrears, setRevArrears] = useState('0');
  const [submittingRev, setSubmittingRev] = useState(false);

  // Revenue Intelligence & Centres
  const [revIntel, setRevIntel] = useState<RevenueIntelligencePayload | null>(null);
  const [revCentres, setRevCentres] = useState<RevenueCollectionCentre[]>([]);
  const [showAddCentreModal, setShowAddCentreModal] = useState(false);
  const [centreForm, setCentreForm] = useState({
    name: '',
    subCounty: 'Keiyo North',
    ward: 'Kamariny',
    streamCategory: 'Market Stalls & Public Amenities',
    collectorOfficerName: '',
    dailyTarget: '25000',
  });

  // Procurement & Contract Management state
  const [suppliers, setSuppliers] = useState<CountySupplier[]>([]);
  const [contracts, setContracts] = useState<CountyContract[]>([]);
  const [expiryAlerts, setExpiryAlerts] = useState<ContractExpiryAlert[]>([]);
  const [allCerts, setAllCerts] = useState<PaymentCertificateRecord[]>([]);
  const [selectedContract, setSelectedContract] = useState<CountyContract | null>(null);
  const [contractCerts, setContractCerts] = useState<PaymentCertificateRecord[]>([]);
  const [showSupplierModal, setShowSupplierModal] = useState(false);
  const [showContractModal, setShowContractModal] = useState(false);
  const [supplierForm, setSupplierForm] = useState({
    companyName: '',
    kraPin: '',
    businessRegNo: '',
    category: 'Civil Works & Infrastructure',
    agpoCategory: 'None',
    bankName: '',
    contactPerson: '',
    phone: '',
    email: '',
    taxComplianceExpiry: '',
  });
  const [contractForm, setContractForm] = useState({
    docketId: user?.docket_id || '',
    supplierId: '',
    contractTitle: '',
    contractAmount: '',
    startDate: new Date().toISOString().split('T')[0],
    expectedCompletionDate: '',
    performanceBondRef: '',
    retentionPercentage: '10',
  });
  const [milestoneForm, setMilestoneForm] = useState({ milestoneName: '', weightPercentage: '25', targetAmount: '', dueDate: '' });
  const [ipcForm, setIpcForm] = useState({ milestoneId: '', grossAmount: '', workVerifiedBy: user?.full_name || '', approvalNotes: '' });
  const [evalForm, setEvalForm] = useState({ ratingQuality: '4', ratingTimeliness: '4', ratingCompliance: '4', remarks: '' });

  // Drilldown Drawer
  const [drilldownModal, setDrilldownModal] = useState<{ title: string; category: string; data: any[] } | null>(null);

  // Report Export State
  const [selectedReportType, setSelectedReportType] = useState('budget_expenditure');
  const [exportPreview, setExportPreview] = useState<FinanceReportExport | null>(null);
  const [loadingExport, setLoadingExport] = useState(false);

  // Toast / Status Feedback
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Formatters
  const formatKES = (val: number) => {
    if (val === 0 || isNaN(val)) return 'KES 0';
    if (val >= 1_000_000_000) return `KES ${(val / 1_000_000_000).toFixed(2)}B`;
    if (val >= 1_000_000) return `KES ${(val / 1_000_000).toFixed(1)}M`;
    if (val >= 1_000) return `KES ${(val / 1_000).toFixed(0)}K`;
    return `KES ${val.toLocaleString()}`;
  };

  const loadAllData = async () => {
    try {
      setLoading(true);
      setErrorMsg(null);

      const [ccData, docketsData, yearsData] = await Promise.all([
        api.getFinanceCommandCenter({
          financialYear: selectedFY,
          docketId: selectedDocket !== 'all' ? selectedDocket : undefined,
          periodMonth: periodMonth !== 'all' ? periodMonth : undefined,
        }),
        api.getDockets(),
        api.getFinancialYears().catch(() => []),
      ]);

      setCommandData(ccData);
      setDockets(docketsData);
      setFinancialYears(yearsData);

      // Load sub-workspace data
      if (activeTab === 'payroll_registry') {
        const staff = await api.getPayrollRegistry({
          docketId: selectedDocket !== 'all' ? selectedDocket : undefined,
          search: searchEmployee || undefined,
          employmentStatus: empStatusFilter !== 'all' ? empStatusFilter : undefined,
          jobGroup: jobGroupFilter !== 'all' ? jobGroupFilter : undefined,
          verificationStatus: verificationFilter !== 'all' ? verificationFilter : undefined,
        });
        setPayrollEmployees(staff);
      } else if (activeTab === 'ghost_worker_integrity') {
        const [exc, dupRes] = await Promise.all([
          api.getPayrollIntegrityExceptions({
            docketId: selectedDocket !== 'all' ? selectedDocket : undefined,
            status: exceptionStatusFilter !== 'all' ? exceptionStatusFilter : undefined,
            riskLevel: exceptionRiskFilter !== 'all' ? exceptionRiskFilter : undefined,
            search: exceptionSearch || undefined,
          }),
          api.getDuplicateEmployees().catch(() => null),
        ]);
        setExceptions(exc.exceptions);
        setExceptionSummary(exc.summary);
        setDuplicateReport(dupRes);
      } else if (activeTab === 'reconciliation') {
        const [recRes, dupRes] = await Promise.all([
          api.getPayrollReconciliation().catch(() => null),
          api.getDuplicateEmployees().catch(() => null),
        ]);
        setHrReconciliation(recRes);
        setDuplicateReport(dupRes);
      } else if (activeTab === 'revenues') {
        const [revs, intel, centres] = await Promise.all([
          api.getRevenues({ financialYear: selectedFY }),
          api.getRevenueIntelligence(selectedFY).catch(() => null),
          api.getCollectionCentres().catch(() => []),
        ]);
        setRevenues(revs);
        setRevIntel(intel);
        setRevCentres(centres);
      } else if (activeTab === 'procurement_contracts') {
        const [sups, conts, alerts, certs] = await Promise.all([
          api.getSuppliers().catch(() => []),
          api.getContracts({ docketId: selectedDocket !== 'all' ? selectedDocket : undefined }).catch(() => []),
          api.getContractExpiryAlerts(60, selectedDocket !== 'all' ? selectedDocket : undefined).catch(() => []),
          api.getAllPaymentCertificates().catch(() => []),
        ]);
        setSuppliers(sups);
        setContracts(conts);
        setExpiryAlerts(alerts);
        setAllCerts(certs);
      }
    } catch (err: any) {
      console.error('Error loading finance command centre:', err);
      setErrorMsg(err.message || 'Failed to load financial data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAllData();
  }, [selectedFY, selectedDocket, periodMonth, activeTab]);

  // Handle Tab-specific secondary fetch
  useEffect(() => {
    if (activeTab === 'payroll_registry') {
      api.getPayrollRegistry({
        docketId: selectedDocket !== 'all' ? selectedDocket : undefined,
        search: searchEmployee || undefined,
        employmentStatus: empStatusFilter !== 'all' ? empStatusFilter : undefined,
        jobGroup: jobGroupFilter !== 'all' ? jobGroupFilter : undefined,
        verificationStatus: verificationFilter !== 'all' ? verificationFilter : undefined,
      }).then(setPayrollEmployees).catch(console.error);
    } else if (activeTab === 'ghost_worker_integrity') {
      api.getPayrollIntegrityExceptions({
        docketId: selectedDocket !== 'all' ? selectedDocket : undefined,
        status: exceptionStatusFilter !== 'all' ? exceptionStatusFilter : undefined,
        riskLevel: exceptionRiskFilter !== 'all' ? exceptionRiskFilter : undefined,
        search: exceptionSearch || undefined,
      }).then(res => {
        setExceptions(res.exceptions);
        setExceptionSummary(res.summary);
      }).catch(console.error);
    } else if (activeTab === 'revenues') {
      api.getRevenues({ financialYear: selectedFY }).then(setRevenues).catch(console.error);
    }
  }, [searchEmployee, empStatusFilter, jobGroupFilter, verificationFilter, exceptionStatusFilter, exceptionRiskFilter, exceptionSearch]);

  // Execute Anomaly Scan
  const handleTriggerAnomalyScan = async () => {
    try {
      setIsScanning(true);
      setErrorMsg(null);
      const res = await api.runPayrollAnomalyScan();
      setScanResult(res);
      setShowScanModal(true);
      setSuccessMsg(`Automated payroll integrity scan completed: ${res.totalScanned} records audited, ${res.newlyFlagged} newly flagged anomalies.`);
      await loadAllData();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to execute anomaly scan');
    } finally {
      setIsScanning(false);
    }
  };

  // Submit Investigation Update
  const handleSubmitInvestigation = async () => {
    if (!selectedExceptionForReview) return;
    try {
      setSubmittingInvestigation(true);
      await api.updatePayrollException(selectedExceptionForReview.id, {
        investigationStatus: investigationStatus as any,
        reviewNotes,
        resolutionSummary,
        assignedReviewerId: user?.id,
        assignedReviewerName: user?.full_name,
      });
      setSuccessMsg(`Exception for ${selectedExceptionForReview.employee_name} updated to ${investigationStatus.replace('_', ' ')}.`);
      setSelectedExceptionForReview(null);
      await loadAllData();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to update investigation');
    } finally {
      setSubmittingInvestigation(false);
    }
  };

  // Open Salary Adjustment Modal
  const handleOpenSalaryModal = (emp: PayrollRegistryEmployee) => {
    // Check Separation of Duties
    if (user?.national_id_or_payroll && (user.national_id_or_payroll === emp.staff_number || user.national_id_or_payroll === emp.national_id_masked)) {
      setSalarySelfError('Separation of Duties Restriction: You cannot adjust your own compensation or approve personal salary revisions.');
      setSelectedEmpForSalary(emp);
      return;
    }
    setSalarySelfError(null);
    setSelectedEmpForSalary(emp);
    setAdjBasic(emp.basic_salary || 0);
    setAdjHouse(emp.house_allowance || 0);
    setAdjCommuter(emp.commuter_allowance || 0);
    setAdjOther(emp.other_allowances || 0);
    setAdjJustification('');
    setAdjAuthRef('');
  };

  // Auto-calculated statutory deductions for modal
  const liveCompensationCalc = useMemo(() => {
    const gross = (adjBasic || 0) + (adjHouse || 0) + (adjCommuter || 0) + (adjOther || 0);
    const nssfTier1 = Math.min(adjBasic, 7000) * 0.06;
    const nssfTier2 = Math.max(0, Math.min(adjBasic, 36000) - 7000) * 0.06;
    const nssf = Math.round(nssfTier1 + nssfTier2);
    const shif = Math.round(Math.max(300, gross * 0.0275));
    const housingLevy = Math.round(gross * 0.015);
    const taxablePay = Math.max(0, gross - nssf);

    let tax = 0;
    if (taxablePay <= 24000) {
      tax = taxablePay * 0.10;
    } else if (taxablePay <= 32333) {
      tax = 2400 + (taxablePay - 24000) * 0.25;
    } else if (taxablePay <= 500000) {
      tax = 2400 + 2083.25 + (taxablePay - 32333) * 0.30;
    } else {
      tax = 2400 + 2083.25 + 140300 + (taxablePay - 500000) * 0.325;
    }
    const paye = Math.round(Math.max(0, tax - 2400));
    const totalDeductions = paye + nssf + shif + housingLevy;
    const net = Math.max(0, gross - totalDeductions);

    return { gross, nssf, shif, housingLevy, paye, totalDeductions, net };
  }, [adjBasic, adjHouse, adjCommuter, adjOther]);

  // Submit Salary Adjustment
  const handleSubmitSalaryAdjustment = async () => {
    if (!selectedEmpForSalary || !adjJustification.trim() || !adjAuthRef.trim()) return;
    try {
      setSubmittingSalary(true);
      await api.updateEmployeeCompensation({
        staffId: selectedEmpForSalary.id,
        basicSalary: adjBasic,
        houseAllowance: adjHouse,
        commuterAllowance: adjCommuter,
        otherAllowances: adjOther,
        justification: adjJustification.trim(),
        authorizationRef: adjAuthRef.trim(),
      });
      setSuccessMsg(`Compensation and statutory deductions for ${selectedEmpForSalary.full_name} updated successfully.`);
      setSelectedEmpForSalary(null);
      await loadAllData();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to update compensation');
    } finally {
      setSubmittingSalary(false);
    }
  };

  // Submit Official Employee Verification
  const handleSubmitEmployeeVerification = async () => {
    if (!selectedEmpForVerify || !verifyEvidenceRef.trim()) return;
    try {
      setSubmittingVerify(true);
      await api.verifyEmployee({
        staffId: selectedEmpForVerify.id,
        evidenceType: verifyEvidenceType,
        evidenceRef: verifyEvidenceRef.trim(),
        notes: verifyNotes.trim(),
      });
      setSuccessMsg(`Official personnel verification recorded for ${selectedEmpForVerify.full_name} (${selectedEmpForVerify.staff_number}).`);
      setSelectedEmpForVerify(null);
      await loadAllData();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to verify employee');
    } finally {
      setSubmittingVerify(false);
    }
  };

  // Submit Revenue Record
  const handleRecordRevenue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revStream || !revCollected) return;
    try {
      setSubmittingRev(true);
      setErrorMsg(null);
      await api.recordRevenue({
        financialYear: selectedFY,
        periodMonth: revPeriod,
        revenueStream: revStream,
        category: revCategory,
        targetAmount: Number(revTarget) || Number(revCollected),
        collectedAmount: Number(revCollected),
        subCounty: revSubCounty,
        collectionPoint: revStation,
        bankSlipRef: revBankSlip || undefined,
        centreId: revCentreId || undefined,
        paymentChannel: revChannel,
        mpesaOrReceiptRef: revReceiptRef || undefined,
        arrearsAmount: Number(revArrears) || 0,
        status: 'collected',
      });
      setSuccessMsg(`Revenue collection recorded for ${revStream} (KES ${Number(revCollected).toLocaleString()}).`);
      setShowAddRevenueModal(false);
      setRevCollected('');
      setRevTarget('');
      setRevBankSlip('');
      setRevReceiptRef('');
      setRevArrears('0');
      await loadAllData();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to record revenue');
    } finally {
      setSubmittingRev(false);
    }
  };

  const openContractDetail = async (c: CountyContract) => {
    try {
      const [detail, certs] = await Promise.all([
        api.getContract(c.id),
        api.getContractCertificates(c.id),
      ]);
      setSelectedContract(detail);
      setContractCerts(certs);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to load contract details');
    }
  };

  // Generate Report Export Preview
  const handleGenerateReportExport = async () => {
    try {
      setLoadingExport(true);
      const res = await api.exportFinanceReport({
        reportType: selectedReportType,
        financialYear: selectedFY,
        docketId: selectedDocket !== 'all' ? selectedDocket : undefined,
      });
      setExportPreview(res);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to export report');
    } finally {
      setLoadingExport(false);
    }
  };

  // Download CSV
  const handleDownloadCSV = () => {
    if (!exportPreview || !exportPreview.records || exportPreview.records.length === 0) return;
    const headers = Object.keys(exportPreview.records[0]);
    const csvContent = [
      headers.join(','),
      ...exportPreview.records.map(row =>
        headers.map(h => `"${String(row[h] ?? '').replace(/"/g, '""')}"`).join(',')
      ),
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${exportPreview.reportType}_${selectedFY.replace('/', '-')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const kpis = commandData?.kpis;

  return (
    <div className="space-y-6 pb-12 w-full max-w-full">
      {/* Toast notifications */}
      {successMsg && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-800 text-xs flex items-center justify-between shadow-xs">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{successMsg}</span>
          </div>
          <button onClick={() => setSuccessMsg(null)} className="text-emerald-500 hover:text-emerald-800">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-800 text-xs flex items-center justify-between shadow-xs">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button onClick={() => setErrorMsg(null)} className="text-rose-500 hover:text-rose-800">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* TOP HEADER BANNER */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span className="font-semibold text-emerald-800 uppercase tracking-wider font-mono">
                County Treasury & Public Finance
              </span>
              <span aria-hidden="true">·</span>
              <span>Public Finance Management Act 2012</span>
              <span aria-hidden="true">·</span>
              <span className="text-slate-600 font-medium">Elgeyo-Marakwet County 028</span>
            </div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight mt-1 flex items-center gap-3">
              <span>County Finance, Payroll & Integrity Command Centre</span>
            </h1>
            <p className="text-xs text-slate-600 mt-1.5 max-w-4xl leading-relaxed">
              Authoritative financial intelligence, employee establishment control, statutory compensation governance, automated payroll-to-HR reconciliation, and auditable ghost worker prevention for Elgeyo-Marakwet County Government.
            </p>
          </div>

          {/* Quick Actions */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={handleTriggerAnomalyScan}
              disabled={isScanning}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-emerald-800 text-white text-xs font-semibold hover:bg-emerald-900 transition-colors shadow-xs disabled:opacity-60"
            >
              <ShieldAlert className={`w-4 h-4 ${isScanning ? 'animate-spin' : ''}`} />
              <span>{isScanning ? 'Scanning Roster...' : 'Run Anomaly Scan'}</span>
            </button>

            <button
              onClick={() => {
                setActiveTab('revenues');
                setShowAddRevenueModal(true);
              }}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition-colors shadow-xs"
            >
              <PlusCircle className="w-4 h-4" />
              <span>Record Revenue</span>
            </button>

            <button
              onClick={loadAllData}
              title="Refresh all data"
              className="p-2 border border-slate-200 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Global Filter Bar */}
        <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap items-center gap-4 text-xs">
          <div className="flex items-center gap-2">
            <label className="font-medium text-slate-700">Financial Year:</label>
            <select
              value={selectedFY}
              onChange={(e) => setSelectedFY(e.target.value)}
              className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-md font-mono text-xs focus:ring-1 focus:ring-emerald-700 outline-hidden"
            >
              <option value="2024/2025">FY 2024/2025 (Active)</option>
              <option value="2023/2024">FY 2023/2024 (Closed)</option>
              <option value="2025/2026">FY 2025/2026 (Planning)</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto min-w-0">
            <label className="font-medium text-slate-700 shrink-0">Portfolio / Docket:</label>
            <select
              value={selectedDocket}
              onChange={(e) => setSelectedDocket(e.target.value)}
              className="w-full sm:w-auto max-w-full sm:max-w-xs min-w-0 px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-md text-xs focus:ring-1 focus:ring-emerald-700 outline-hidden"
            >
              <option value="all">County-Wide (All Dockets)</option>
              {dockets.map(d => (
                <option key={d.id} value={d.id}>
                  {d.abbreviation} — {d.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label className="font-medium text-slate-700">Reporting Month:</label>
            <select
              value={periodMonth}
              onChange={(e) => setPeriodMonth(e.target.value)}
              className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-md font-mono text-xs focus:ring-1 focus:ring-emerald-700 outline-hidden"
            >
              <option value="all">Full Financial Year</option>
              <option value="2024-07">July 2024</option>
              <option value="2024-08">August 2024</option>
              <option value="2024-09">September 2024</option>
              <option value="2024-10">October 2024</option>
              <option value="2024-11">November 2024</option>
              <option value="2024-12">December 2024</option>
              <option value="2025-01">January 2025</option>
              <option value="2025-02">February 2025</option>
              <option value="2025-03">March 2025</option>
              <option value="2025-04">April 2025</option>
              <option value="2025-05">May 2025</option>
              <option value="2025-06">June 2025</option>
            </select>
          </div>
        </div>
      </div>

      {/* INTERACTIVE WORKSPACE TABS */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/80 rounded-xl overflow-x-auto">
        <button
          onClick={() => setActiveTab('analytics')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
            activeTab === 'analytics'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <BarChart3 className="w-4 h-4 text-emerald-800" />
          <span>Finance & Payroll Analytics</span>
        </button>

        <button
          onClick={() => setActiveTab('ghost_worker_integrity')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors relative ${
            activeTab === 'ghost_worker_integrity'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <ShieldAlert className="w-4 h-4 text-amber-700" />
          <span>Ghost Worker & Integrity Queue</span>
          {kpis && kpis.activeGhostExceptionsCount > 0 && (
            <span className="ml-1 text-[10px] font-mono font-bold text-amber-700 bg-amber-100 px-1.5 py-0.2 rounded-full">
              {kpis.activeGhostExceptionsCount}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('payroll_registry')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
            activeTab === 'payroll_registry'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Users className="w-4 h-4 text-emerald-700" />
          <span>Employee & Payroll Registry</span>
        </button>

        <button
          onClick={() => setActiveTab('reconciliation')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
            activeTab === 'reconciliation'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Scale className="w-4 h-4 text-blue-700" />
          <span>Payroll Reconciliation</span>
        </button>

        <button
          onClick={() => setActiveTab('revenues')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
            activeTab === 'revenues'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <TrendingUp className="w-4 h-4 text-purple-700" />
          <span>Revenue Intelligence</span>
        </button>

        <button
          onClick={() => setActiveTab('procurement_contracts')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
            activeTab === 'procurement_contracts'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <FileCheck2 className="w-4 h-4 text-emerald-800" />
          <span>Procurement &amp; Contracts</span>
        </button>

        <button
          onClick={() => setActiveTab('allocations_expenditure')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
            activeTab === 'allocations_expenditure'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Coins className="w-4 h-4 text-slate-700" />
          <span>Budgets & Ledger</span>
        </button>

        <button
          onClick={() => setActiveTab('reports')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
            activeTab === 'reports'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <FileSpreadsheet className="w-4 h-4 text-slate-700" />
          <span>Audit Reports & Exports</span>
        </button>
      </div>

      {/* ========================================================================= */}
      {/* TAB 1: EXECUTIVE FINANCIAL & PAYROLL VISUALIZATIONS DASHBOARD */}
      {/* ========================================================================= */}
      {activeTab === 'analytics' && (
        <div className="space-y-6">
          {/* Executive Overview HUD */}
          {kpis && (
            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3.5">
              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
                <span className="text-[11px] font-medium text-slate-500 uppercase tracking-wide">Approved Budget</span>
                <p className="text-lg font-bold text-slate-900 mt-1 font-mono">{formatKES(kpis.totalApprovedBudget)}</p>
                <div className="text-[11px] text-slate-500 mt-1">Absorption: <span className="font-semibold text-emerald-800">{kpis.absorptionRate}%</span></div>
              </div>

              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
                <span className="text-[11px] font-medium text-slate-500 uppercase tracking-wide">Total Expenditure</span>
                <p className="text-lg font-bold text-slate-900 mt-1 font-mono">{formatKES(kpis.totalExpenditure)}</p>
                <div className="text-[11px] text-slate-500 mt-1">Bal: <span className="font-mono">{formatKES(kpis.remainingBudget)}</span></div>
              </div>

              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
                <span className="text-[11px] font-medium text-slate-500 uppercase tracking-wide">Revenue Collected</span>
                <p className="text-lg font-bold text-slate-900 mt-1 font-mono">{formatKES(kpis.totalRevenueCollected)}</p>
                <div className="text-[11px] text-slate-500 mt-1">Target: <span className="font-mono">{formatKES(kpis.totalRevenueTarget)}</span></div>
              </div>

              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
                <span className="text-[11px] font-medium text-slate-500 uppercase tracking-wide">Payroll Disbursed</span>
                <p className="text-lg font-bold text-slate-900 mt-1 font-mono">{formatKES(kpis.totalPayrollDisbursed)}</p>
                <div className="text-[11px] text-slate-500 mt-1">Variance: <span className={`font-mono font-medium ${kpis.payrollDiscrepancy > 0 ? 'text-amber-700' : 'text-emerald-700'}`}>{formatKES(kpis.payrollDiscrepancy)}</span></div>
              </div>

              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
                <span className="text-[11px] font-medium text-slate-500 uppercase tracking-wide">Staff Establishment</span>
                <p className="text-lg font-bold text-slate-900 mt-1 font-mono">{kpis.totalFilledPositions} <span className="text-xs text-slate-400 font-normal">/ {kpis.totalStaffEstablishment}</span></p>
                <div className="text-[11px] text-slate-500 mt-1">Verified: <span className="font-semibold text-emerald-800">{kpis.verifiedStaffCount}</span></div>
              </div>

              <div className={`p-4 rounded-xl border shadow-xs ${kpis.activeGhostExceptionsCount > 0 ? 'bg-amber-50/50 border-amber-200' : 'bg-white border-slate-200'}`}>
                <span className="text-[11px] font-medium text-slate-500 uppercase tracking-wide">Integrity Exceptions</span>
                <p className={`text-lg font-bold mt-1 font-mono ${kpis.activeGhostExceptionsCount > 0 ? 'text-amber-900' : 'text-slate-900'}`}>
                  {kpis.activeGhostExceptionsCount}
                </p>
                <div className="text-[11px] text-slate-500 mt-1">At Risk: <span className="font-mono text-amber-800 font-semibold">{formatKES(kpis.fundsAtRiskAmount)}</span></div>
              </div>
            </div>
          )}

          {/* VISUALIZATION GRID: EXECUTIVE RECHARTS ENGINE */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 min-w-0">
            {/* CHART 1: COUNTY BUDGET & ABSORPTION ANALYSIS */}
            <ChartCard
              title="County Budget Allocation vs. Actual Expenditure"
              subtitle={`Approved ceilings, commitments, and classification split (${selectedFY}).`}
              icon={<Coins className="w-4 h-4 text-[#D4A72C]" />}
              periodTag={`FY ${selectedFY}`}
              exportFilename={`emc-finance-budget-${selectedFY}`}
              csvRows={commandData?.budgetAnalysis.byClassification || []}
            >
              {commandData && commandData.budgetAnalysis.approved > 0 ? (
                <div className="space-y-4 min-w-0">
                  <CircularProgressGauge
                    value={commandData.budgetAnalysis.absorptionRate || 0}
                    label="Overall Treasury Absorption"
                    sublabel={`${formatKES(commandData.budgetAnalysis.expenditure)} spent of ${formatKES(commandData.budgetAnalysis.approved)}`}
                    statusLabel={(commandData.budgetAnalysis.absorptionRate || 0) >= 60 ? 'On Target' : 'Executing'}
                    tone="emerald"
                  />
                  <div className="w-full h-[210px] min-w-0">
                    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                      <BarChart
                        data={commandData.budgetAnalysis.byClassification.map(c => ({
                          name: c.name,
                          approvedM: Number((c.approved / 1_000_000).toFixed(2)),
                          expenditureM: Number((c.expenditure / 1_000_000).toFixed(2)),
                          balanceM: Number((c.balance / 1_000_000).toFixed(2)),
                        }))}
                        margin={{ top: 8, right: 10, left: -10, bottom: 4 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8E4" vertical={false} />
                        <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#52665A', fontWeight: 600 }} axisLine={{ stroke: '#DCE3DE' }} tickLine={false} />
                        <YAxis tick={{ fontSize: 11, fill: '#52665A' }} axisLine={false} tickLine={false} tickFormatter={v => `${v}M`} />
                        <Tooltip content={<EmcTooltip formatter={(v) => `KES ${Number(v).toFixed(2)}M`} />} />
                        <Legend wrapperStyle={{ fontSize: 11 }} />
                        <Bar dataKey="approvedM" name="Approved (KES M)" fill="#14532D" radius={[4, 4, 0, 0]} maxBarSize={28} />
                        <Bar dataKey="expenditureM" name="Spent (KES M)" fill="#D4A72C" radius={[4, 4, 0, 0]} maxBarSize={28} />
                        <Bar dataKey="balanceM" name="Balance (KES M)" fill="#059669" radius={[4, 4, 0, 0]} maxBarSize={28} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              ) : (
                <div className="py-12 text-center text-xs text-slate-500">
                  <p>No budget allocations posted for financial year {selectedFY}.</p>
                  <button
                    onClick={() => setActiveTab('allocations_expenditure')}
                    className="mt-2 text-emerald-800 font-semibold hover:underline inline-flex items-center gap-1"
                  >
                    Record First Vote Head Allocation <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </ChartCard>

            {/* CHART 2: REVENUE PERFORMANCE BY SOURCE */}
            <ChartCard
              title="Revenue Performance by Source & Stream"
              subtitle={`Reconciled OSR receipts against statutory targets (${selectedFY}).`}
              icon={<TrendingUp className="w-4 h-4 text-[#059669]" />}
              periodTag={`FY ${selectedFY}`}
              exportFilename={`emc-finance-revenue-${selectedFY}`}
              csvRows={commandData?.revenuePerformance.streams || []}
            >
              {commandData && commandData.revenuePerformance.streams.length > 0 ? (
                <div className="space-y-4 min-w-0">
                  <CircularProgressGauge
                    value={commandData.revenuePerformance.collectionRate || 0}
                    label="OSR Target Attainment"
                    sublabel={`${commandData.revenuePerformance.streams.length} active revenue streams`}
                    statusLabel={(commandData.revenuePerformance.collectionRate || 0) >= 75 ? 'Target Track' : 'In Collection'}
                    tone="gold"
                  />
                  <div className="w-full h-[210px] min-w-0">
                    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                      <BarChart
                        data={commandData.revenuePerformance.streams.slice(0, 6).map(s => ({
                          stream: s.stream.length > 14 ? `${s.stream.slice(0, 14)}…` : s.stream,
                          fullName: s.stream,
                          targetM: Number((s.target / 1_000_000).toFixed(2)),
                          collectedM: Number((s.collected / 1_000_000).toFixed(2)),
                        }))}
                        margin={{ top: 8, right: 10, left: -10, bottom: 12 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8E4" vertical={false} />
                        <XAxis dataKey="stream" tick={{ fontSize: 10, fill: '#52665A' }} axisLine={{ stroke: '#DCE3DE' }} tickLine={false} interval={0} angle={-18} textAnchor="end" height={42} />
                        <YAxis tick={{ fontSize: 11, fill: '#52665A' }} axisLine={false} tickLine={false} tickFormatter={v => `${v}M`} />
                        <Tooltip content={<EmcTooltip formatter={(v) => `KES ${Number(v).toFixed(2)}M`} />} />
                        <Legend wrapperStyle={{ fontSize: 11 }} />
                        <Bar dataKey="targetM" name="Target (KES M)" fill="#94A3B8" radius={[4, 4, 0, 0]} maxBarSize={20} />
                        <Bar dataKey="collectedM" name="Collected (KES M)" fill="#059669" radius={[4, 4, 0, 0]} maxBarSize={20} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              ) : (
                <div className="py-12 text-center text-xs text-slate-500">
                  <p>No revenue records recorded for {selectedFY}.</p>
                  <button
                    onClick={() => {
                      setActiveTab('revenues');
                      setShowAddRevenueModal(true);
                    }}
                    className="mt-2 text-[#14532D] font-semibold hover:underline inline-flex items-center gap-1"
                  >
                    Record Revenue Collection <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </ChartCard>

            {/* CHART 3: MONTHLY FINANCIAL TRENDS (Revenue vs Expenditure vs Payroll) */}
            <ChartCard
              className="lg:col-span-2"
              title="Monthly Fiscal Trends: Revenue, Expenditure & Payroll"
              subtitle={`Chronological cashflow trajectory across calendar months of ${selectedFY} (KES Millions).`}
              icon={<BarChart3 className="w-4 h-4 text-[#14532D]" />}
              periodTag={`FY ${selectedFY}`}
              exportFilename={`emc-monthly-fiscal-trends-${selectedFY}`}
              csvRows={commandData?.monthlyTrends || []}
            >
              {commandData && commandData.monthlyTrends.some(t => t.revenue > 0 || t.expenditure > 0 || t.payroll > 0) ? (
                <div className="w-full h-[300px] min-w-0">
                  <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                    <AreaChart
                      data={commandData.monthlyTrends.map(m => ({
                        month: m.month,
                        label: m.month.slice(5),
                        revenueM: Number((m.revenue / 1_000_000).toFixed(2)),
                        expenditureM: Number((m.expenditure / 1_000_000).toFixed(2)),
                        payrollM: Number((m.payroll / 1_000_000).toFixed(2)),
                      }))}
                      margin={{ top: 10, right: 14, left: -8, bottom: 8 }}
                    >
                      <defs>
                        <linearGradient id="finRevGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#059669" stopOpacity={0.28} />
                          <stop offset="95%" stopColor="#059669" stopOpacity={0} />
                        </linearGradient>
                        <linearGradient id="finExpGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#14532D" stopOpacity={0.28} />
                          <stop offset="95%" stopColor="#14532D" stopOpacity={0} />
                        </linearGradient>
                        <linearGradient id="finPayGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#D4A72C" stopOpacity={0.28} />
                          <stop offset="95%" stopColor="#D4A72C" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8E4" vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#52665A', fontWeight: 600 }} axisLine={{ stroke: '#DCE3DE' }} tickLine={false} />
                      <YAxis tick={{ fontSize: 11, fill: '#52665A' }} axisLine={false} tickLine={false} tickFormatter={v => `${v}M`} />
                      <Tooltip content={<EmcTooltip formatter={(v) => `KES ${Number(v).toFixed(2)}M`} />} />
                      <Legend
                        verticalAlign="bottom"
                        wrapperStyle={{ width: '100%', left: 0 }}
                        content={() => (
                          <div className="flex flex-wrap items-center justify-center gap-2 pt-2 border-t border-slate-100">
                            {(
                              [
                                { key: 'revenue', label: 'Revenue (KES M)', color: '#059669' },
                                { key: 'expenditure', label: 'Expenditure (KES M)', color: '#14532D' },
                                { key: 'payroll', label: 'Payroll (KES M)', color: '#D4A72C' },
                              ] as const
                            ).map(s => {
                              const active = visibleMonthlySeries[s.key];
                              return (
                                <button
                                  key={s.key}
                                  type="button"
                                  aria-pressed={active}
                                  onClick={() =>
                                    setVisibleMonthlySeries(prev => {
                                      const next = { ...prev, [s.key]: !prev[s.key] };
                                      return !next.revenue && !next.expenditure && !next.payroll ? prev : next;
                                    })
                                  }
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded border text-[11px] font-medium cursor-pointer ${
                                    active ? 'bg-white border-[#DCE3DE] text-[#24332B]' : 'bg-slate-50 border-slate-200 text-slate-400 line-through opacity-65'
                                  }`}
                                >
                                  <span className="w-2.5 h-2.5 rounded-xs" style={{ backgroundColor: s.color }} />
                                  <span>{s.label}</span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      />
                      {visibleMonthlySeries.revenue && (
                        <Area type="monotone" dataKey="revenueM" name="Revenue (KES M)" stroke="#059669" strokeWidth={2.5} fill="url(#finRevGrad)" />
                      )}
                      {visibleMonthlySeries.expenditure && (
                        <Area type="monotone" dataKey="expenditureM" name="Expenditure (KES M)" stroke="#14532D" strokeWidth={2.5} fill="url(#finExpGrad)" />
                      )}
                      {visibleMonthlySeries.payroll && (
                        <Area type="monotone" dataKey="payrollM" name="Payroll (KES M)" stroke="#D4A72C" strokeWidth={2.5} fill="url(#finPayGrad)" />
                      )}
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="py-16 text-center text-xs text-slate-500">
                  <p>No chronological financial transactions recorded across the monthly periods of {selectedFY}.</p>
                </div>
              )}
            </ChartCard>

            {/* CHART 4: PAYROLL EXPENDITURE & SALARY DISTRIBUTION */}
            <ChartCard
              title="Payroll Expenditure by Department"
              subtitle="Personnel emoluments share across county ministerial portfolios."
              icon={<PieIcon className="w-4 h-4 text-[#D4A72C]" />}
              exportFilename={`emc-payroll-dockets-${selectedFY}`}
              csvRows={commandData?.payrollExpenditure.byDepartment || []}
            >
              {commandData && commandData.payrollExpenditure.byDepartment.length > 0 ? (
                <div className="w-full h-[290px] min-w-0">
                  <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                    <PieChart>
                      <Pie
                        data={commandData.payrollExpenditure.byDepartment.slice(0, 8)}
                        dataKey="amount"
                        nameKey="departmentName"
                        cx="50%"
                        cy="45%"
                        innerRadius="46%"
                        outerRadius="74%"
                        paddingAngle={2}
                      >
                        {commandData.payrollExpenditure.byDepartment.slice(0, 8).map((d, idx) => (
                          <Cell key={d.departmentName} fill={DOCKET_PALETTE[idx % DOCKET_PALETTE.length]} />
                        ))}
                      </Pie>
                      <Tooltip content={<EmcTooltip formatter={(v) => formatKshCompact(v)} />} />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="py-12 text-center text-xs text-slate-500">
                  <p>No disbursed payroll records found for this period.</p>
                </div>
              )}
            </ChartCard>

            {/* CHART 5: BUDGET ABSORPTION COMPARISON ACROSS DOCKETS */}
            <ChartCard
              title="Departmental Budget Absorption Index"
              subtitle="Actual expenditure vs approved vote ceilings across dockets (%)."
              icon={<Layers className="w-4 h-4 text-[#14532D]" />}
              exportFilename={`emc-docket-absorption-${selectedFY}`}
              csvRows={commandData?.budgetAbsorption || []}
            >
              {commandData && commandData.budgetAbsorption.length > 0 ? (
                <div className="w-full h-[290px] min-w-0">
                  <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                    <BarChart
                      data={commandData.budgetAbsorption.map(b => ({
                        abbr: b.docketAbbr || b.docketName.slice(0, 8),
                        fullName: b.docketName,
                        rate: b.rate,
                      }))}
                      margin={{ top: 10, right: 12, left: -12, bottom: 8 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8E4" vertical={false} />
                      <XAxis dataKey="abbr" tick={{ fontSize: 11, fill: '#52665A', fontWeight: 600 }} axisLine={{ stroke: '#DCE3DE' }} tickLine={false} interval={0} angle={-18} textAnchor="end" height={42} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#52665A' }} axisLine={false} tickLine={false} tickFormatter={v => `${v}%`} />
                      <Tooltip content={<EmcTooltip formatter={(v) => `${v}%`} />} />
                      <Bar dataKey="rate" name="Absorption Rate (%)" fill="#14532D" radius={[4, 4, 0, 0]} maxBarSize={26} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="py-12 text-center text-xs text-slate-500">
                  <p>No departmental budget absorption metrics available.</p>
                </div>
              )}
            </ChartCard>

            {/* CHART 6: EMPLOYEE ESTABLISHMENT CONTROL & VACANCIES */}
            <ChartCard
              title="County Staff Establishment Control"
              subtitle="Authorized posts vs filled staff vs annual biometric verification."
              icon={<Users className="w-4 h-4 text-[#14532D]" />}
              exportFilename="emc-staff-establishment"
              csvRows={commandData ? [commandData.employeeEstablishment] : []}
            >
              {commandData && commandData.employeeEstablishment.approvedPositions > 0 ? (
                <div className="space-y-4 min-w-0">
                  <CircularProgressGauge
                    value={
                      commandData.employeeEstablishment.filledPositions > 0
                        ? Math.round(
                            (commandData.employeeEstablishment.verifiedPositions /
                              commandData.employeeEstablishment.filledPositions) *
                              100
                          )
                        : 0
                    }
                    label="Biometric Payroll Verification"
                    sublabel={`${commandData.employeeEstablishment.verifiedPositions} verified of ${commandData.employeeEstablishment.filledPositions} filled · ${commandData.employeeEstablishment.vacantPositions} vacant`}
                    statusLabel="Establishment Audit"
                    tone="forest"
                  />
                  <div className="w-full h-[180px] min-w-0">
                    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                      <BarChart
                        data={[
                          { stage: 'Approved', count: commandData.employeeEstablishment.approvedPositions },
                          { stage: 'Filled', count: commandData.employeeEstablishment.filledPositions },
                          { stage: 'Verified', count: commandData.employeeEstablishment.verifiedPositions },
                          { stage: 'Vacant', count: commandData.employeeEstablishment.vacantPositions },
                        ]}
                        margin={{ top: 8, right: 10, left: -12, bottom: 4 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8E4" vertical={false} />
                        <XAxis dataKey="stage" tick={{ fontSize: 11, fill: '#52665A', fontWeight: 600 }} axisLine={{ stroke: '#DCE3DE' }} tickLine={false} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#52665A' }} axisLine={false} tickLine={false} />
                        <Tooltip content={<EmcTooltip formatter={(v) => `${v} posts`} />} />
                        <Bar dataKey="count" name="Positions" fill="#14532D" radius={[4, 4, 0, 0]} maxBarSize={36} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              ) : (
                <div className="py-12 text-center text-xs text-slate-500">
                  <p>Establishment register is currently empty.</p>
                </div>
              )}
            </ChartCard>

            {/* CHART 7: PAYROLL INTEGRITY & ANOMALY SEVERITY BREAKDOWN */}
            <ChartCard
              title="Payroll Exceptions & Ghost Worker Indicators"
              subtitle="Automated algorithmic checks by risk tier and anomaly category."
              icon={<ShieldAlert className="w-4 h-4 text-rose-700" />}
              exportFilename="emc-payroll-integrity"
              csvRows={commandData?.payrollExceptionsSummary.byAnomalyType || []}
              rightControls={
                <button
                  type="button"
                  onClick={() => setActiveTab('ghost_worker_integrity')}
                  className="text-xs text-[#14532D] font-semibold hover:underline cursor-pointer"
                >
                  View Queue →
                </button>
              }
            >
              {commandData && commandData.payrollExceptionsSummary.totalOpen > 0 ? (
                <div className="space-y-4 min-w-0">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-xs">
                    <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-rose-900">
                      <span className="text-[10px] uppercase font-bold text-rose-700">Critical</span>
                      <p className="text-base font-bold font-mono mt-0.5">{commandData.payrollExceptionsSummary.byRisk.critical}</p>
                    </div>
                    <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-amber-900">
                      <span className="text-[10px] uppercase font-bold text-amber-700">High</span>
                      <p className="text-base font-bold font-mono mt-0.5">{commandData.payrollExceptionsSummary.byRisk.high}</p>
                    </div>
                    <div className="p-2.5 bg-blue-50 border border-blue-200 rounded-lg text-blue-900">
                      <span className="text-[10px] uppercase font-bold text-blue-700">Medium</span>
                      <p className="text-base font-bold font-mono mt-0.5">{commandData.payrollExceptionsSummary.byRisk.medium}</p>
                    </div>
                    <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-700">
                      <span className="text-[10px] uppercase font-bold text-slate-600">Low</span>
                      <p className="text-base font-bold font-mono mt-0.5">{commandData.payrollExceptionsSummary.byRisk.low}</p>
                    </div>
                  </div>
                  <div className="w-full h-[180px] min-w-0">
                    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                      <BarChart
                        data={commandData.payrollExceptionsSummary.byAnomalyType.slice(0, 6).map(a => ({
                          type: a.type.replace(/_/g, ' ').slice(0, 16),
                          fullName: a.type.replace(/_/g, ' '),
                          cases: a.count,
                        }))}
                        margin={{ top: 8, right: 10, left: -12, bottom: 10 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8E4" vertical={false} />
                        <XAxis dataKey="type" tick={{ fontSize: 10, fill: '#52665A' }} axisLine={{ stroke: '#DCE3DE' }} tickLine={false} interval={0} angle={-15} textAnchor="end" height={38} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#52665A' }} axisLine={false} tickLine={false} />
                        <Tooltip content={<EmcTooltip formatter={(v) => `${v} cases`} />} />
                        <Bar dataKey="cases" name="Exception Cases" fill="#DC2626" radius={[4, 4, 0, 0]} maxBarSize={26} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              ) : (
                <div className="py-12 text-center text-xs text-slate-500">
                  <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto mb-2 opacity-80" />
                  <p className="font-semibold text-slate-800">Zero Active Payroll Anomaly Exceptions</p>
                  <p className="text-slate-500 text-[11px] mt-0.5">Roster is fully reconciled or pending a fresh scan.</p>
                </div>
              )}
            </ChartCard>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: GHOST WORKER DETECTION & PAYROLL INTEGRITY WORKSPACE */}
      {/* ========================================================================= */}
      {activeTab === 'ghost_worker_integrity' && (
        <div className="space-y-6">
          {/* Integrity Header HUD */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
              <span className="text-xs text-slate-500 uppercase tracking-wide">Open Exceptions</span>
              <p className="text-xl font-bold text-slate-900 font-mono mt-1">
                {exceptionSummary?.openExceptions ?? exceptions.length}
              </p>
              <span className="text-[11px] text-slate-500">Total detected by automated scan</span>
            </div>

            <div className="bg-rose-50 p-4 rounded-xl border border-rose-200 shadow-xs">
              <span className="text-xs text-rose-700 uppercase tracking-wide font-semibold">Critical Risk Anomaly</span>
              <p className="text-xl font-bold text-rose-900 font-mono mt-1">
                {exceptionSummary?.criticalCount ?? 0}
              </p>
              <span className="text-[11px] text-rose-700">Unmatched staff / inactive recipients</span>
            </div>

            <div className="bg-amber-50 p-4 rounded-xl border border-amber-200 shadow-xs">
              <span className="text-xs text-amber-700 uppercase tracking-wide font-semibold">High / Medium Risk</span>
              <p className="text-xl font-bold text-amber-900 font-mono mt-1">
                {(exceptionSummary?.highCount ?? 0) + (exceptionSummary?.mediumCount ?? 0)}
              </p>
              <span className="text-[11px] text-amber-700">Contract / salary / approval flags</span>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
              <span className="text-xs text-slate-500 uppercase tracking-wide">Funds Potentially At Risk</span>
              <p className="text-xl font-bold text-slate-900 font-mono mt-1">
                {formatKES(exceptionSummary?.affectedFundsAtRisk ?? 0)}
              </p>
              <span className="text-[11px] text-slate-500">Under documented audit verification</span>
            </div>
          </div>

          {/* Exception Filters and Actions */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                <div className="relative flex-1 sm:w-64">
                  <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Search name, payroll ref, or flag reason..."
                    value={exceptionSearch}
                    onChange={(e) => setExceptionSearch(e.target.value)}
                    className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg outline-hidden focus:ring-1 focus:ring-emerald-700"
                  />
                </div>

                <select
                  value={exceptionRiskFilter}
                  onChange={(e) => setExceptionRiskFilter(e.target.value)}
                  className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg outline-hidden"
                >
                  <option value="all">All Risk Tiers</option>
                  <option value="critical">Critical</option>
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>

                <select
                  value={exceptionStatusFilter}
                  onChange={(e) => setExceptionStatusFilter(e.target.value)}
                  className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg outline-hidden"
                >
                  <option value="all">All Investigation Statuses</option>
                  <option value="pending_review">Pending Review</option>
                  <option value="under_investigation">Under Investigation</option>
                  <option value="verified">Verified (Dismissed)</option>
                  <option value="correction_required">Correction Required</option>
                  <option value="escalated">Escalated</option>
                  <option value="resolved">Resolved</option>
                </select>
              </div>

              <button
                onClick={handleTriggerAnomalyScan}
                disabled={isScanning}
                className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-emerald-800 text-white text-xs font-semibold hover:bg-emerald-900 transition-colors shadow-xs shrink-0 disabled:opacity-60"
              >
                <ShieldAlert className={`w-3.5 h-3.5 ${isScanning ? 'animate-spin' : ''}`} />
                <span>Re-run Anomaly Engine</span>
              </button>
            </div>
          </div>

          {/* Live Duplicate Employee Detection Cross-Check */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Duplicate Employee Identity Detection</h3>
                <p className="text-xs text-slate-500">
                  Real-time deduplication across National IDs, payroll numbers, phone numbers, official emails, and DOB matches.
                </p>
              </div>
              <span className="text-xs font-mono font-semibold text-slate-700 tabular-nums">
                {duplicateReport?.totalActiveStaffScanned ?? 0} Active Scanned · {duplicateReport?.duplicateGroupsCount ?? 0} Duplicate Groups
              </span>
            </div>

            {duplicateReport && duplicateReport.groups.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                {duplicateReport.groups.map(grp => (
                  <div key={grp.id} className="p-3 rounded-lg border border-rose-200 bg-rose-50/50 space-y-1">
                    <div className="flex items-center justify-between font-mono font-bold text-rose-900">
                      <span>{grp.matchType.replace(/_/g, ' ')}: {grp.matchValue}</span>
                      <span className="text-[10px] uppercase">{grp.severity}</span>
                    </div>
                    <p className="text-[11px] text-rose-800">
                      Matched staff: {grp.records.map(r => `${r.full_name} (${r.staff_number})`).join(' · ')}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                No duplicate personnel identities detected in the active county establishment register.
              </p>
            )}
          </div>

          {/* Exception Management Table */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                    <th className="py-3 px-4">Risk & Anomaly</th>
                    <th className="py-3 px-4">Employee / Payroll Ref</th>
                    <th className="py-3 px-4">Portfolio / Station</th>
                    <th className="py-3 px-4">Evidence / Reason</th>
                    <th className="py-3 px-4">Affected Amount</th>
                    <th className="py-3 px-4">Status & Reviewer</th>
                    <th className="py-3 px-4 text-right">Investigation Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {exceptions.length > 0 ? (
                    exceptions.map((exc) => {
                      const riskColor =
                        exc.risk_level === 'critical'
                          ? 'bg-rose-50 text-rose-800 border-rose-200'
                          : exc.risk_level === 'high'
                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                          : exc.risk_level === 'medium'
                          ? 'bg-blue-50 text-blue-800 border-blue-200'
                          : 'bg-slate-100 text-slate-800 border-slate-200';

                      return (
                        <tr key={exc.id} className="hover:bg-slate-50/60 transition-colors">
                          <td className="py-3 px-4">
                            <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${riskColor}`}>
                              {exc.risk_level}
                            </span>
                            <p className="font-mono font-semibold text-slate-900 mt-1">{exc.anomaly_type.replace(/_/g, ' ')}</p>
                          </td>
                          <td className="py-3 px-4 font-medium text-slate-900">
                            {exc.employee_name}
                            <p className="text-[11px] text-slate-500 font-mono mt-0.5">{exc.employee_ref}</p>
                          </td>
                          <td className="py-3 px-4 text-slate-600">
                            {exc.docket_name || 'County Department'}
                            {exc.department_name && <p className="text-[11px] text-slate-400">{exc.department_name}</p>}
                          </td>
                          <td className="py-3 px-4 text-slate-600 max-w-sm">
                            <p className="line-clamp-2" title={exc.evidence_reason}>{exc.evidence_reason}</p>
                          </td>
                          <td className="py-3 px-4 font-mono font-semibold text-slate-800">
                            {formatKES(exc.affected_amount)}
                          </td>
                          <td className="py-3 px-4">
                            <span className="font-medium text-slate-800 capitalize">
                              {exc.investigation_status.replace(/_/g, ' ')}
                            </span>
                            {exc.assigned_reviewer_name && (
                              <p className="text-[10px] text-slate-400 mt-0.5">Auditor: {exc.assigned_reviewer_name}</p>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              onClick={() => {
                                setSelectedExceptionForReview(exc);
                                setInvestigationStatus(exc.investigation_status);
                                setReviewNotes(exc.review_notes || '');
                                setResolutionSummary(exc.resolution_summary || '');
                              }}
                              className="px-3 py-1.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium text-xs transition-colors"
                            >
                              Investigate
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-slate-500 text-xs">
                        No integrity exceptions found matching the active filter criteria.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 3: EMPLOYEE & PAYROLL REGISTRY */}
      {/* ========================================================================= */}
      {activeTab === 'payroll_registry' && (
        <div className="space-y-6">
          {/* Search & Filter Bar */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                <div className="relative flex-1 sm:w-64">
                  <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Search name, staff #, email, or designation..."
                    value={searchEmployee}
                    onChange={(e) => setSearchEmployee(e.target.value)}
                    className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg outline-hidden focus:ring-1 focus:ring-emerald-700"
                  />
                </div>

                <select
                  value={verificationFilter}
                  onChange={(e) => setVerificationFilter(e.target.value)}
                  className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg outline-hidden"
                >
                  <option value="all">All Verification Statuses</option>
                  <option value="verified">Verified</option>
                  <option value="pending_verification">Pending Verification</option>
                  <option value="flagged_review">Flagged for Review</option>
                </select>

                <select
                  value={empStatusFilter}
                  onChange={(e) => setEmpStatusFilter(e.target.value)}
                  className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg outline-hidden"
                >
                  <option value="all">All Employment Statuses</option>
                  <option value="active">Active</option>
                  <option value="probation">Probation</option>
                  <option value="on_leave">On Leave</option>
                  <option value="suspended">Suspended</option>
                  <option value="separated">Separated</option>
                  <option value="retired">Retired</option>
                </select>
              </div>

              <span className="text-xs text-slate-500 font-mono shrink-0">
                {payrollEmployees.length} registered personnel
              </span>
            </div>
          </div>

          {/* Registry Table */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                    <th className="py-3 px-4">Employee Details</th>
                    <th className="py-3 px-4">Designation & Grade</th>
                    <th className="py-3 px-4">Docket & Station</th>
                    <th className="py-3 px-4">Basic Pay</th>
                    <th className="py-3 px-4">Statutory Deductions</th>
                    <th className="py-3 px-4">Net Salary</th>
                    <th className="py-3 px-4">Verification</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {payrollEmployees.length > 0 ? (
                    payrollEmployees.map(emp => (
                      <tr key={emp.id} className="hover:bg-slate-50/60 transition-colors">
                        <td className="py-3 px-4">
                          <p className="font-semibold text-slate-900">{emp.full_name}</p>
                          <div className="flex items-center gap-2 text-[11px] text-slate-500 font-mono mt-0.5">
                            <span>{emp.staff_number}</span>
                            <span>·</span>
                            <span>ID: {emp.national_id_masked}</span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-slate-800">
                          <p className="font-medium">{emp.job_title}</p>
                          <span className="text-[11px] font-mono text-slate-500">{emp.job_group}</span>
                        </td>
                        <td className="py-3 px-4 text-slate-600">
                          <p className="truncate max-w-[160px]">{emp.docket_name || 'County Department'}</p>
                          <p className="text-[11px] text-slate-400 truncate max-w-[160px]">{emp.duty_station}</p>
                        </td>
                        <td className="py-3 px-4 font-mono font-medium text-slate-800">
                          {formatKES(emp.basic_salary || 0)}
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-600 text-[11px]">
                          {formatKES(emp.statutory_deductions || 0)}
                        </td>
                        <td className="py-3 px-4 font-mono font-bold text-emerald-800">
                          {formatKES(emp.net_salary || 0)}
                        </td>
                        <td className="py-3 px-4">
                          <span className={`inline-flex items-center gap-1 text-[11px] font-semibold ${emp.verification_status === 'verified' ? 'text-emerald-700' : 'text-amber-700'}`}>
                            {emp.verification_status === 'verified' ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Clock className="w-3.5 h-3.5 text-amber-600" />
                            )}
                            <span className="capitalize">{emp.verification_status.replace('_', ' ')}</span>
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => handleOpenSalaryModal(emp)}
                              className="px-2.5 py-1 text-xs rounded border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 transition-colors"
                              title="Adjust compensation & statutory deductions"
                            >
                              Compensation
                            </button>
                            {emp.verification_status !== 'verified' && (
                              <button
                                onClick={() => {
                                  setSelectedEmpForVerify(emp);
                                  setVerifyEvidenceRef('');
                                  setVerifyNotes('');
                                }}
                                className="px-2.5 py-1 text-xs rounded bg-emerald-800 hover:bg-emerald-900 text-white transition-colors"
                                title="Officially verify employee"
                              >
                                Verify
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-500 text-xs">
                        No employees found matching the filter criteria.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 4: PAYROLL RECONCILIATION */}
      {/* ========================================================================= */}
      {activeTab === 'reconciliation' && (
        <div className="space-y-6">
          {/* 5-Point Reconciliation Matrix */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
            <h2 className="text-sm font-bold text-slate-900 mb-1">5-Point Statutory Payroll Reconciliation Framework</h2>
            <p className="text-xs text-slate-500 mb-4">Comparison of authorized establishment against payment confirmations</p>

            <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-100">
                <span className="text-[11px] font-medium text-slate-500">1. HR Register</span>
                <p className="text-base font-bold text-slate-900 font-mono mt-1">{commandData?.employeeEstablishment.filledPositions || 0} Staff</p>
                <span className="text-[10px] text-slate-400">Authorized personnel</span>
              </div>

              <div className="p-3 bg-slate-50 rounded-lg border border-slate-100">
                <span className="text-[11px] font-medium text-slate-500">2. Establishment</span>
                <p className="text-base font-bold text-slate-900 font-mono mt-1">{commandData?.employeeEstablishment.approvedPositions || 0} Posts</p>
                <span className="text-[10px] text-slate-400">CPSB approved establishment</span>
              </div>

              <div className="p-3 bg-slate-50 rounded-lg border border-slate-100">
                <span className="text-[11px] font-medium text-slate-500">3. Payroll Approved</span>
                <p className="text-base font-bold text-slate-900 font-mono mt-1">{formatKES(commandData?.payrollReconciliation.expectedTotal || 0)}</p>
                <span className="text-[10px] text-slate-400">Executive authorized gross</span>
              </div>

              <div className="p-3 bg-slate-50 rounded-lg border border-slate-100">
                <span className="text-[11px] font-medium text-slate-500">4. Bank Disbursed</span>
                <p className="text-base font-bold text-slate-900 font-mono mt-1">{formatKES(commandData?.payrollReconciliation.verifiedTotal || 0)}</p>
                <span className="text-[10px] text-slate-400">Bank confirmations posted</span>
              </div>

              <div className={`p-3 rounded-lg border ${(commandData?.payrollReconciliation.discrepancyTotal || 0) > 0 ? 'bg-amber-50 border-amber-200' : 'bg-emerald-50 border-emerald-200'}`}>
                <span className="text-[11px] font-medium text-slate-500">5. Discrepancy Balance</span>
                <p className={`text-base font-bold font-mono mt-1 ${(commandData?.payrollReconciliation.discrepancyTotal || 0) > 0 ? 'text-amber-900' : 'text-emerald-900'}`}>
                  {formatKES(commandData?.payrollReconciliation.discrepancyTotal || 0)}
                </p>
                <span className="text-[10px] font-semibold text-emerald-800">{(commandData?.payrollReconciliation.discrepancyTotal || 0) === 0 ? 'Zero Variance Reconciled' : 'Variance Detected'}</span>
              </div>
            </div>
            {hrReconciliation && (
              <div className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                <div className="p-3 bg-emerald-50/70 rounded-lg border border-emerald-200">
                  <span className="text-[11px] font-medium text-emerald-900">Verified Payments</span>
                  <p className="text-sm font-bold text-emerald-950 font-mono mt-0.5 tabular-nums">
                    {hrReconciliation.verifiedCount} ({formatKES(hrReconciliation.verifiedNetAmount)})
                  </p>
                </div>
                <div className="p-3 bg-amber-50/70 rounded-lg border border-amber-200">
                  <span className="text-[11px] font-medium text-amber-900">Unverified Payments</span>
                  <p className="text-sm font-bold text-amber-950 font-mono mt-0.5 tabular-nums">
                    {hrReconciliation.unverifiedCount} ({formatKES(hrReconciliation.unverifiedNetAmount)})
                  </p>
                </div>
                <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                  <span className="text-[11px] font-medium text-slate-600">Open Integrity Flags</span>
                  <p className="text-sm font-bold text-slate-900 font-mono mt-0.5 tabular-nums">
                    {hrReconciliation.openIntegrityExceptions} ({formatKES(hrReconciliation.openRiskAmount)})
                  </p>
                </div>
                <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                  <span className="text-[11px] font-medium text-slate-600">Duplicate Clusters</span>
                  <p className="text-sm font-bold text-slate-900 font-mono mt-0.5 tabular-nums">
                    {hrReconciliation.duplicateGroupsCount} Groups
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Periods Table */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex justify-between items-center">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Payroll Periods Reconciliation Register</h3>
                <p className="text-xs text-slate-500">Monthly payroll authorization cycles and payment disbursement matching</p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                    <th className="py-3 px-4">Period Month</th>
                    <th className="py-3 px-4">Period Label</th>
                    <th className="py-3 px-4">Headcount</th>
                    <th className="py-3 px-4">Expected Payroll Gross</th>
                    <th className="py-3 px-4">Actual Net Disbursed</th>
                    <th className="py-3 px-4">Discrepancy Amount</th>
                    <th className="py-3 px-4">Reconciliation Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {commandData && commandData.payrollReconciliation.periods.length > 0 ? (
                    commandData.payrollReconciliation.periods.map(pr => (
                      <tr key={pr.period} className="hover:bg-slate-50/60 transition-colors">
                        <td className="py-3 px-4 font-mono font-medium text-slate-900">{pr.period}</td>
                        <td className="py-3 px-4 font-medium text-slate-800">{pr.periodLabel}</td>
                        <td className="py-3 px-4 font-mono text-slate-600">{pr.headcount}</td>
                        <td className="py-3 px-4 font-mono text-slate-800">{formatKES(pr.expectedGross)}</td>
                        <td className="py-3 px-4 font-mono text-emerald-800 font-semibold">{formatKES(pr.actualDisbursed)}</td>
                        <td className="py-3 px-4 font-mono text-amber-800">{formatKES(pr.discrepancy)}</td>
                        <td className="py-3 px-4">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                            <Check className="w-3 h-3 text-emerald-600" />
                            <span className="capitalize">{pr.status}</span>
                          </span>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-slate-500 text-xs">
                        No authorized payroll periods found for {selectedFY}.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 5: REVENUE PERFORMANCE & RECONCILIATION */}
      {/* ========================================================================= */}
      {activeTab === 'revenues' && (
        <div className="space-y-6">
          <div className="flex flex-wrap justify-between items-center gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">Own-Source Revenue Intelligence &amp; Collection Reconciliation</h2>
              <p className="text-xs text-slate-500">Revenue streams, collection centres, payment channels, arrears &amp; duplicate slip protection ({selectedFY})</p>
            </div>
            <div className="flex gap-2">
              {user?.role !== 'auditor' && (
                <>
                  <button
                    onClick={() => setShowAddCentreModal(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-300 text-slate-800 text-xs font-semibold hover:bg-slate-50"
                  >
                    <Building className="w-4 h-4" />
                    <span>Add Collection Centre</span>
                  </button>
                  <button
                    onClick={() => setShowAddRevenueModal(true)}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-emerald-800 text-white text-xs font-semibold hover:bg-emerald-900 transition-colors shadow-xs"
                  >
                    <PlusCircle className="w-4 h-4" />
                    <span>Record Collection</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {revIntel && (
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
              <div className="bg-white p-4 rounded-xl border border-slate-200">
                <span className="text-[11px] font-bold text-slate-500 uppercase">Collected Total</span>
                <p className="text-lg font-bold text-emerald-800 font-mono mt-1 tabular-nums">{formatKES(revIntel.summary.totalCollected)}</p>
                <span className="text-[11px] text-slate-500">{revIntel.summary.collectionRate}% of {formatKES(revIntel.summary.totalTarget)}</span>
              </div>
              <div className="bg-white p-4 rounded-xl border border-slate-200">
                <span className="text-[11px] font-bold text-slate-500 uppercase">Reconciled Funds</span>
                <p className="text-lg font-bold text-slate-900 font-mono mt-1 tabular-nums">{formatKES(revIntel.summary.reconciledAmount)}</p>
                <span className="text-[11px] text-amber-700">{revIntel.summary.unreconciledCount} pending reconciliation</span>
              </div>
              <div className="bg-white p-4 rounded-xl border border-slate-200">
                <span className="text-[11px] font-bold text-slate-500 uppercase">Tracked Arrears</span>
                <p className="text-lg font-bold text-rose-700 font-mono mt-1 tabular-nums">{formatKES(revIntel.summary.totalArrears)}</p>
                <span className="text-[11px] text-slate-500">Outstanding land rates &amp; fees</span>
              </div>
              <div className="bg-white p-4 rounded-xl border border-slate-200">
                <span className="text-[11px] font-bold text-slate-500 uppercase">Collection Centres</span>
                <p className="text-lg font-bold text-slate-900 font-mono mt-1 tabular-nums">{revIntel.summary.activeCentresCount}</p>
                <span className="text-[11px] text-slate-500">Active revenue stations</span>
              </div>
              <div className="bg-white p-4 rounded-xl border border-slate-200">
                <span className="text-[11px] font-bold text-slate-500 uppercase">Sub-County Streams</span>
                <p className="text-lg font-bold text-slate-900 font-mono mt-1 tabular-nums">{revIntel.bySubCounty.length}</p>
                <span className="text-[11px] text-slate-500">{revIntel.byChannel.length} payment channels</span>
              </div>
            </div>
          )}

          {revIntel && (revIntel.bySubCounty.length > 0 || revIntel.byChannel.length > 0) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2">
                <h3 className="text-xs font-bold text-slate-800 uppercase">Collections by Sub-County</h3>
                <div className="divide-y divide-slate-100 text-xs tabular-nums">
                  {revIntel.bySubCounty.map(sc => (
                    <div key={sc.subCounty} className="py-2 flex justify-between">
                      <span className="font-medium text-slate-800">{sc.subCounty} ({sc.records} txns)</span>
                      <span className="font-mono font-bold text-emerald-800">{formatKES(sc.collected)}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2">
                <h3 className="text-xs font-bold text-slate-800 uppercase">Collections by Payment Channel</h3>
                <div className="divide-y divide-slate-100 text-xs tabular-nums">
                  {revIntel.byChannel.map(ch => (
                    <div key={ch.channel} className="py-2 flex justify-between">
                      <span className="font-medium text-slate-800 uppercase font-mono">{ch.channel.replace(/_/g, ' ')} ({ch.count})</span>
                      <span className="font-mono font-bold text-emerald-800">{formatKES(ch.collected)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                    <th className="py-3 px-4">Reference &amp; Month</th>
                    <th className="py-3 px-4">Revenue Stream &amp; Channel</th>
                    <th className="py-3 px-4">Target / Collected</th>
                    <th className="py-3 px-4">Arrears</th>
                    <th className="py-3 px-4">Sub-County / Station</th>
                    <th className="py-3 px-4">Slip / Status</th>
                    <th className="py-3 px-4 text-right">Reconcile</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {revenues.length > 0 ? (
                    revenues.map((r: any) => (
                      <tr key={r.id} className="hover:bg-slate-50/60 transition-colors">
                        <td className="py-3 px-4">
                          <p className="font-mono font-semibold text-slate-900">{r.revenue_ref}</p>
                          <p className="text-[11px] text-slate-500 font-mono mt-0.5">{r.period_month}</p>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-800">{r.revenue_stream}</div>
                          <div className="text-[11px] text-slate-500 font-mono uppercase">{(r.payment_channel || r.category).replace(/_/g, ' ')}</div>
                        </td>
                        <td className="py-3 px-4 font-mono">
                          <div className="font-bold text-emerald-800">{formatKES(r.collected_amount)}</div>
                          <div className="text-[11px] text-slate-500">Target {formatKES(r.target_amount)}</div>
                        </td>
                        <td className="py-3 px-4 font-mono text-rose-700">{formatKES(r.arrears_amount || 0)}</td>
                        <td className="py-3 px-4 text-slate-600">
                          {r.sub_county || 'County Central'}
                          {r.collection_point && <p className="text-[11px] text-slate-400">{r.collection_point}</p>}
                        </td>
                        <td className="py-3 px-4 font-mono">
                          <div className="text-[11px] font-bold uppercase text-emerald-800">{r.status}</div>
                          {(r.bank_slip_ref || r.mpesa_or_receipt_ref) && (
                            <p className="text-[10px] text-slate-500 mt-0.5">{r.mpesa_or_receipt_ref || r.bank_slip_ref}</p>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          {user?.role !== 'auditor' && !['reconciled', 'banked'].includes(r.status) && (
                            <button
                              onClick={async () => {
                                try {
                                  await api.reconcileRevenue(r.id, 'reconciled', 'Verified against bank/paybill statement');
                                  setSuccessMsg(`Revenue ${r.revenue_ref} reconciled.`);
                                  await loadAllData();
                                } catch (err: any) {
                                  setErrorMsg(err.message || 'Failed to reconcile');
                                }
                              }}
                              className="px-2.5 py-1 bg-emerald-800 hover:bg-emerald-900 text-white rounded text-[11px] font-semibold"
                            >
                              Reconcile
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-slate-500 text-xs">
                        No revenue collections recorded for {selectedFY}.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 5B: PROCUREMENT, SUPPLIERS, CONTRACTS & PAYMENT CERTIFICATES (IPCs)   */}
      {/* ========================================================================= */}
      {activeTab === 'procurement_contracts' && (
        <div className="space-y-6">
          <div className="flex flex-wrap justify-between items-center gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">Procurement, Supplier Registry &amp; Contract Management</h2>
              <p className="text-xs text-slate-500">Supplier KRA PIN compliance, contract milestones, Interim Payment Certificates (with SoD verification), and 60-day expiry alerts</p>
            </div>
            {user?.role !== 'auditor' && (
              <div className="flex gap-2">
                <button
                  onClick={() => setShowSupplierModal(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-300 text-slate-800 text-xs font-semibold hover:bg-slate-50"
                >
                  <PlusCircle className="w-4 h-4" /> Register Supplier
                </button>
                <button
                  onClick={() => setShowContractModal(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-800 text-white text-xs font-semibold hover:bg-emerald-900"
                >
                  <PlusCircle className="w-4 h-4" /> Register Contract
                </button>
              </div>
            )}
          </div>

          {expiryAlerts.length > 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 space-y-2">
              <div className="text-xs font-bold text-amber-900 uppercase flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-700" />
                <span>Contract Expiry Alerts (Within 60 Days — {expiryAlerts.length})</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                {expiryAlerts.map(a => (
                  <div key={a.id} className="bg-white border border-amber-200 rounded-lg p-3 flex justify-between items-center">
                    <div>
                      <div className="font-mono font-bold text-slate-900">{a.contract_ref} · {a.contractor_name}</div>
                      <div className="text-slate-600">{a.contract_title}</div>
                    </div>
                    <span className={`font-mono font-bold ${a.daysRemaining <= 0 ? 'text-rose-700' : 'text-amber-800'}`}>
                      {a.daysRemaining <= 0 ? `Overdue ${Math.abs(a.daysRemaining)}d` : `${a.daysRemaining}d left`}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Contracts Register */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex justify-between items-center">
              <h3 className="text-sm font-bold text-slate-900">County Contracts &amp; Milestones ({contracts.length})</h3>
              <span className="text-xs font-mono text-slate-500">{allCerts.length} IPCs filed</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                    <th className="py-3 px-4">Contract Ref</th>
                    <th className="py-3 px-4">Title &amp; Contractor</th>
                    <th className="py-3 px-4">Docket</th>
                    <th className="py-3 px-4 text-right">Contract Sum</th>
                    <th className="py-3 px-4">Completion Date / Status</th>
                    <th className="py-3 px-4 text-right">Manage</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {contracts.length === 0 ? (
                    <tr><td colSpan={6} className="py-10 text-center text-slate-500">No contracts registered yet.</td></tr>
                  ) : contracts.map(c => (
                    <tr key={c.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-mono font-bold text-emerald-900">{c.contract_ref}</td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{c.contract_title}</div>
                        <div className="text-[11px] text-slate-500">{c.contractor_name} {c.contractor_pin ? `· PIN: ${c.contractor_pin}` : ''}</div>
                      </td>
                      <td className="py-3 px-4 text-slate-600">{c.docket_name || c.docket_id}</td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-slate-900">{formatKES(c.contract_amount)}</td>
                      <td className="py-3 px-4 font-mono text-[11px]">
                        <div>{c.expected_completion_date}</div>
                        <div className="uppercase font-bold text-emerald-800">{c.status.replace(/_/g, ' ')}</div>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          onClick={() => openContractDetail(c)}
                          className="px-2.5 py-1 bg-slate-100 hover:bg-emerald-50 border border-slate-200 rounded text-[11px] font-semibold text-emerald-900"
                        >
                          Milestones &amp; IPCs
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Registered Suppliers Table */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">Pre-Qualified County Suppliers Directory ({suppliers.length})</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                    <th className="py-3 px-4">Supplier Code</th>
                    <th className="py-3 px-4">Company Name &amp; KRA PIN</th>
                    <th className="py-3 px-4">Category / AGPO</th>
                    <th className="py-3 px-4 text-right">Performance Score</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {suppliers.length === 0 ? (
                    <tr><td colSpan={6} className="py-10 text-center text-slate-500">No suppliers registered yet.</td></tr>
                  ) : suppliers.map(s => (
                    <tr key={s.id}>
                      <td className="py-3 px-4 font-mono font-bold text-emerald-900">{s.supplier_code}</td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{s.company_name}</div>
                        <div className="text-[11px] font-mono text-slate-500">PIN: {s.kra_pin} {s.contact_person ? `· ${s.contact_person}` : ''}</div>
                      </td>
                      <td className="py-3 px-4 text-slate-600">{s.category} · {s.agpo_category}</td>
                      <td className="py-3 px-4 text-right font-mono font-bold">{s.performance_score !== null ? `${s.performance_score}/5` : 'Unrated'}</td>
                      <td className="py-3 px-4 font-mono text-[11px] uppercase font-bold text-emerald-800">{s.status}</td>
                      <td className="py-3 px-4 text-right">
                        {user?.role !== 'auditor' && (
                          <button
                            onClick={async () => {
                              const next = s.status === 'active' ? 'suspended' : 'active';
                              await api.updateSupplierStatus(s.id, next);
                              await loadAllData();
                            }}
                            className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 rounded text-[11px] font-semibold text-slate-700"
                          >
                            {s.status === 'active' ? 'Suspend' : 'Activate'}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 6: BUDGETS, COMMITMENTS & LEDGER */}
      {/* ========================================================================= */}
      {activeTab === 'allocations_expenditure' && (
        <div className="space-y-6">
          <div className="flex justify-between items-center">
            <div>
              <h2 className="text-base font-bold text-slate-900">Approved Budget Vote Heads & Expenditure Ledger</h2>
              <p className="text-xs text-slate-500">Official appropriations and posted payment vouchers ({selectedFY})</p>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex justify-between items-center">
              <h3 className="text-sm font-bold text-slate-900">Budget Allocations by Docket & Programme</h3>
              <span className="text-xs font-mono text-slate-500">
                Total Ceiling: <strong>{formatKES(commandData?.budgetAnalysis.approved || 0)}</strong>
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                    <th className="py-3 px-4">Docket / Portfolio</th>
                    <th className="py-3 px-4">Recurrent Budget</th>
                    <th className="py-3 px-4">Development Budget</th>
                    <th className="py-3 px-4">Total Ceiling</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {commandData && commandData.budgetAllocation.length > 0 ? (
                    commandData.budgetAllocation.map(d => (
                      <tr key={d.docketName} className="hover:bg-slate-50/60 transition-colors">
                        <td className="py-3 px-4 font-medium text-slate-900">
                          {d.docketAbbr} — {d.docketName}
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-700">{formatKES(d.recurrent)}</td>
                        <td className="py-3 px-4 font-mono text-slate-700">{formatKES(d.development)}</td>
                        <td className="py-3 px-4 font-mono font-bold text-emerald-800">{formatKES(d.total)}</td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={4} className="py-12 text-center text-slate-500 text-xs">
                        No budget allocations posted for {selectedFY}.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 7: AUDIT REPORTS & EXPORTS */}
      {/* ========================================================================= */}
      {activeTab === 'reports' && (
        <div className="space-y-6">
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
            <h2 className="text-sm font-bold text-slate-900 mb-1">Authoritative County Financial Reports & Audit Export Generator</h2>
            <p className="text-xs text-slate-500 mb-5">Generates certified financial reports backed by the County Integrated Financial System</p>

            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2 text-xs">
                <label className="font-medium text-slate-700">Select Report Type:</label>
                <select
                  value={selectedReportType}
                  onChange={(e) => {
                    setSelectedReportType(e.target.value);
                    setExportPreview(null);
                  }}
                  className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs outline-hidden"
                >
                  <option value="budget_expenditure">Budget vs Expenditure & Absorption Report</option>
                  <option value="revenue_performance">Own Source Revenue & Collection Performance</option>
                  <option value="staff_establishment">County Staff Establishment & Staffing Levels</option>
                  <option value="payroll_reconciliation">Payroll Reconciliation & Discrepancies Register</option>
                  <option value="ghost_worker_integrity">Payroll Integrity & Ghost Worker Risk Investigation Summary</option>
                </select>
              </div>

              <button
                onClick={handleGenerateReportExport}
                disabled={loadingExport}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-800 text-white text-xs font-semibold hover:bg-emerald-900 transition-colors shadow-xs disabled:opacity-60"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>{loadingExport ? 'Generating Report...' : 'Generate Official Report'}</span>
              </button>
            </div>
          </div>

          {exportPreview && (
            <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-100 pb-4 gap-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900">{exportPreview.reportTitle}</h3>
                  <div className="flex items-center gap-2 text-xs text-slate-500 mt-1 font-mono">
                    <span>Generated: {new Date(exportPreview.generationDate).toLocaleString()}</span>
                    <span>·</span>
                    <span>Officer: {exportPreview.generatedBy}</span>
                    <span>·</span>
                    <span>Records: {exportPreview.recordsCount}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={handleDownloadCSV}
                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium transition-colors"
                  >
                    <Download className="w-4 h-4" />
                    <span>Download CSV</span>
                  </button>

                  <button
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium transition-colors"
                  >
                    <Printer className="w-4 h-4" />
                    <span>Print</span>
                  </button>
                </div>
              </div>

              {/* Preview Table */}
              <div className="overflow-x-auto max-h-96 border border-slate-100 rounded-lg">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 bg-slate-50 border-b border-slate-200">
                    <tr>
                      {exportPreview.records.length > 0 &&
                        Object.keys(exportPreview.records[0]).map(k => (
                          <th key={k} className="py-2.5 px-3 font-semibold text-slate-700 uppercase tracking-wide text-[10px]">
                            {k.replace(/_/g, ' ')}
                          </th>
                        ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono text-[11px]">
                    {exportPreview.records.map((r, i) => (
                      <tr key={i} className="hover:bg-slate-50">
                        {Object.values(r).map((v: any, j) => (
                          <td key={j} className="py-2 px-3 text-slate-800 truncate max-w-xs">
                            {typeof v === 'number' ? (v >= 1000 ? v.toLocaleString() : v) : String(v ?? '')}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: ANOMALY SCAN CONFIRMATION & FINDINGS */}
      {/* ========================================================================= */}
      {showScanModal && scanResult && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-5 h-5 text-emerald-800" />
                <h3 className="font-bold text-slate-900 text-sm">Automated Payroll Scan Results</h3>
              </div>
              <button onClick={() => setShowScanModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <p className="text-slate-600">
                The automated algorithmic anomaly engine analyzed all active personnel establishment slots, appointment records, and payment disbursements:
              </p>
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-100 space-y-1.5 font-mono">
                <div className="flex justify-between">
                  <span>Total Records Audited:</span>
                  <strong>{scanResult.totalScanned}</strong>
                </div>
                <div className="flex justify-between text-amber-800 font-bold">
                  <span>Newly Flagged Anomalies:</span>
                  <strong>{scanResult.newlyFlagged}</strong>
                </div>
                <div className="flex justify-between text-slate-800">
                  <span>Total Open Exceptions in Queue:</span>
                  <strong>{scanResult.totalOpenExceptions}</strong>
                </div>
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                onClick={() => {
                  setShowScanModal(false);
                  setActiveTab('ghost_worker_integrity');
                }}
                className="px-4 py-2 bg-emerald-800 text-white rounded-lg text-xs font-semibold hover:bg-emerald-900 transition-colors"
              >
                Inspect Integrity Queue
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: INVESTIGATE ANOMALY & DOCUMENT RESOLUTION */}
      {/* ========================================================================= */}
      {selectedExceptionForReview && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-xl w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <span className="text-[10px] uppercase font-bold text-amber-800 bg-amber-50 px-2 py-0.5 rounded">
                  {selectedExceptionForReview.risk_level} Risk
                </span>
                <h3 className="font-bold text-slate-900 text-base mt-1">Investigate Payroll Anomaly</h3>
              </div>
              <button onClick={() => setSelectedExceptionForReview(null)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-100 space-y-1">
                <div><strong>Employee:</strong> {selectedExceptionForReview.employee_name} ({selectedExceptionForReview.employee_ref})</div>
                <div><strong>Docket / Portfolio:</strong> {selectedExceptionForReview.docket_name || 'County Department'}</div>
                <div><strong>Anomaly Type:</strong> <span className="font-mono">{selectedExceptionForReview.anomaly_type.replace(/_/g, ' ')}</span></div>
                <div><strong>Evidence Reason:</strong> {selectedExceptionForReview.evidence_reason}</div>
                <div><strong>Affected Amount:</strong> <span className="font-mono font-bold text-slate-900">{formatKES(selectedExceptionForReview.affected_amount)}</span></div>
              </div>

              <div>
                <label className="font-medium text-slate-700 block mb-1">Investigation Status:</label>
                <select
                  value={investigationStatus}
                  onChange={(e) => setInvestigationStatus(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs outline-hidden"
                >
                  <option value="pending_review">Pending Review</option>
                  <option value="under_investigation">Under Investigation</option>
                  <option value="verified">Verified (Dismiss Anomaly)</option>
                  <option value="correction_required">Correction Required</option>
                  <option value="escalated">Escalated to County Public Service Board</option>
                  <option value="resolved">Resolved & Closed</option>
                </select>
              </div>

              <div>
                <label className="font-medium text-slate-700 block mb-1">Auditor Review Notes:</label>
                <textarea
                  rows={2}
                  placeholder="Record investigative steps taken and documentation examined..."
                  value={reviewNotes}
                  onChange={(e) => setReviewNotes(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs outline-hidden"
                />
              </div>

              <div>
                <label className="font-medium text-slate-700 block mb-1">Resolution Summary / Action Taken:</label>
                <textarea
                  rows={2}
                  placeholder="Provide authoritative justification for closing or resolving this exception..."
                  value={resolutionSummary}
                  onChange={(e) => setResolutionSummary(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs outline-hidden"
                />
              </div>
            </div>

            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSelectedExceptionForReview(null)}
                className="px-4 py-2 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSubmitInvestigation}
                disabled={submittingInvestigation}
                className="px-4 py-2 bg-emerald-800 text-white rounded-lg text-xs font-semibold hover:bg-emerald-900 transition-colors disabled:opacity-60"
              >
                {submittingInvestigation ? 'Saving...' : 'Save Investigation Record'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: COMPENSATION & STATUTORY SALARY ADJUSTMENT */}
      {/* ========================================================================= */}
      {selectedEmpForSalary && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-xl w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="font-bold text-slate-900 text-base">Adjust Employee Compensation</h3>
                <p className="text-xs text-slate-500 mt-0.5">{selectedEmpForSalary.full_name} ({selectedEmpForSalary.staff_number})</p>
              </div>
              <button onClick={() => setSelectedEmpForSalary(null)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>

            {salarySelfError ? (
              <div className="p-4 bg-rose-50 border border-rose-200 rounded-lg text-rose-800 text-xs flex items-center gap-3">
                <Lock className="w-5 h-5 text-rose-600 shrink-0" />
                <div>
                  <p className="font-bold">Separation of Duties Enforced</p>
                  <p className="mt-0.5">{salarySelfError}</p>
                </div>
              </div>
            ) : (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-medium text-slate-700 block mb-1">Basic Salary (KES):</label>
                    <input
                      type="number"
                      value={adjBasic}
                      onChange={(e) => setAdjBasic(Number(e.target.value) || 0)}
                      className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg font-mono outline-hidden"
                    />
                  </div>
                  <div>
                    <label className="font-medium text-slate-700 block mb-1">House Allowance (KES):</label>
                    <input
                      type="number"
                      value={adjHouse}
                      onChange={(e) => setAdjHouse(Number(e.target.value) || 0)}
                      className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg font-mono outline-hidden"
                    />
                  </div>
                  <div>
                    <label className="font-medium text-slate-700 block mb-1">Commuter Allowance (KES):</label>
                    <input
                      type="number"
                      value={adjCommuter}
                      onChange={(e) => setAdjCommuter(Number(e.target.value) || 0)}
                      className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg font-mono outline-hidden"
                    />
                  </div>
                  <div>
                    <label className="font-medium text-slate-700 block mb-1">Other Allowances (KES):</label>
                    <input
                      type="number"
                      value={adjOther}
                      onChange={(e) => setAdjOther(Number(e.target.value) || 0)}
                      className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg font-mono outline-hidden"
                    />
                  </div>
                </div>

                {/* Auto Statutory Calculations Summary */}
                <div className="p-3 bg-slate-50 rounded-lg border border-slate-100 space-y-1 font-mono text-[11px]">
                  <div className="flex justify-between">
                    <span>Gross Pay:</span>
                    <strong>{formatKES(liveCompensationCalc.gross)}</strong>
                  </div>
                  <div className="flex justify-between text-slate-500">
                    <span>PAYE (after relief):</span>
                    <span>{formatKES(liveCompensationCalc.paye)}</span>
                  </div>
                  <div className="flex justify-between text-slate-500">
                    <span>SHIF (2.75%):</span>
                    <span>{formatKES(liveCompensationCalc.shif)}</span>
                  </div>
                  <div className="flex justify-between text-slate-500">
                    <span>NSSF Tier 1 & 2:</span>
                    <span>{formatKES(liveCompensationCalc.nssf)}</span>
                  </div>
                  <div className="flex justify-between text-slate-500">
                    <span>Housing Levy (1.5%):</span>
                    <span>{formatKES(liveCompensationCalc.housingLevy)}</span>
                  </div>
                  <div className="flex justify-between pt-1 border-t border-slate-200 text-emerald-800 font-bold text-xs">
                    <span>Calculated Net Salary:</span>
                    <span>{formatKES(liveCompensationCalc.net)}</span>
                  </div>
                </div>

                <div>
                  <label className="font-medium text-slate-700 block mb-1">Justification / CPSB Minute Ref:</label>
                  <input
                    type="text"
                    placeholder="e.g., Annual increment / promotion endorsement"
                    value={adjJustification}
                    onChange={(e) => setAdjJustification(e.target.value)}
                    className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg outline-hidden"
                  />
                </div>

                <div>
                  <label className="font-medium text-slate-700 block mb-1">Official Authorization Reference Number:</label>
                  <input
                    type="text"
                    placeholder="e.g., EMC/CPSB/SAL/2024/042"
                    value={adjAuthRef}
                    onChange={(e) => setAdjAuthRef(e.target.value)}
                    className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg font-mono outline-hidden"
                  />
                </div>
              </div>
            )}

            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSelectedEmpForSalary(null)}
                className="px-4 py-2 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Close
              </button>
              {!salarySelfError && (
                <button
                  type="button"
                  onClick={handleSubmitSalaryAdjustment}
                  disabled={submittingSalary || !adjJustification.trim() || !adjAuthRef.trim()}
                  className="px-4 py-2 bg-emerald-800 text-white rounded-lg text-xs font-semibold hover:bg-emerald-900 transition-colors disabled:opacity-60"
                >
                  {submittingSalary ? 'Updating...' : 'Save Authorized Compensation'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: OFFICIAL EMPLOYEE VERIFICATION */}
      {/* ========================================================================= */}
      {selectedEmpForVerify && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="font-bold text-slate-900 text-base">Official Personnel Verification</h3>
                <p className="text-xs text-slate-500 mt-0.5">{selectedEmpForVerify.full_name} ({selectedEmpForVerify.staff_number})</p>
              </div>
              <button onClick={() => setSelectedEmpForVerify(null)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-medium text-slate-700 block mb-1">Evidence Verification Method:</label>
                <select
                  value={verifyEvidenceType}
                  onChange={(e) => setVerifyEvidenceType(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg outline-hidden"
                >
                  <option value="Physical Biometric Audit & Identity Card">Physical Biometric Audit & Identity Card</option>
                  <option value="Appointment Letter & Establishment Confirmation">Appointment Letter & Establishment Confirmation</option>
                  <option value="Departmental Supervisor In-Person Headcount">Departmental Supervisor In-Person Headcount</option>
                  <option value="Bank Account & National Identity Verification">Bank Account & National Identity Verification</option>
                </select>
              </div>

              <div>
                <label className="font-medium text-slate-700 block mb-1">Evidence Reference / File Number:</label>
                <input
                  type="text"
                  placeholder="e.g., BIO/AUDIT/2024/099 or ID Number Match"
                  value={verifyEvidenceRef}
                  onChange={(e) => setVerifyEvidenceRef(e.target.value)}
                  className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg font-mono outline-hidden"
                />
              </div>

              <div>
                <label className="font-medium text-slate-700 block mb-1">Verification Remarks:</label>
                <textarea
                  rows={2}
                  placeholder="Record official audit remarks..."
                  value={verifyNotes}
                  onChange={(e) => setVerifyNotes(e.target.value)}
                  className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg outline-hidden"
                />
              </div>
            </div>

            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSelectedEmpForVerify(null)}
                className="px-4 py-2 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSubmitEmployeeVerification}
                disabled={submittingVerify || !verifyEvidenceRef.trim()}
                className="px-4 py-2 bg-emerald-800 text-white rounded-lg text-xs font-semibold hover:bg-emerald-900 transition-colors disabled:opacity-60"
              >
                {submittingVerify ? 'Verifying...' : 'Confirm Official Verification'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: RECORD REVENUE */}
      {/* ========================================================================= */}
      {showAddRevenueModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form onSubmit={handleRecordRevenue} className="bg-white rounded-xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-base">Record County Revenue Collection</h3>
              <button type="button" onClick={() => setShowAddRevenueModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-medium text-slate-700 block mb-1">Financial Year:</label>
                  <input
                    type="text"
                    value={selectedFY}
                    readOnly
                    className="w-full px-3 py-1.5 bg-slate-100 border border-slate-200 rounded-lg font-mono outline-hidden"
                  />
                </div>
                <div>
                  <label className="font-medium text-slate-700 block mb-1">Period Month:</label>
                  <input
                    type="month"
                    value={revPeriod}
                    onChange={(e) => setRevPeriod(e.target.value)}
                    className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg font-mono outline-hidden"
                  />
                </div>
              </div>

              <div>
                <label className="font-medium text-slate-700 block mb-1">Revenue Stream:</label>
                <select
                  value={revStream}
                  onChange={(e) => setRevStream(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg outline-hidden"
                >
                  <option value="Single Business Permits (SBP)">Single Business Permits (SBP)</option>
                  <option value="Land Rates & Property Valuation">Land Rates & Property Valuation</option>
                  <option value="Hospital & Health User Fees">Hospital & Health User Fees</option>
                  <option value="Parking & Transit Fees">Parking & Transit Fees</option>
                  <option value="Agricultural Produce Cess">Agricultural Produce Cess</option>
                  <option value="Quarry, Sand & Mining Royalties">Quarry, Sand & Mining Royalties</option>
                  <option value="Liquor Licensing & Regulation">Liquor Licensing & Regulation</option>
                  <option value="Market Stalls & Public Amenities">Market Stalls & Public Amenities</option>
                  <option value="Building Plan Approvals">Building Plan Approvals</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-medium text-slate-700 block mb-1">Budget Target (KES):</label>
                  <input
                    type="number"
                    placeholder="Optional target"
                    value={revTarget}
                    onChange={(e) => setRevTarget(e.target.value)}
                    className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg font-mono outline-hidden"
                  />
                </div>
                <div>
                  <label className="font-medium text-slate-700 block mb-1">Collected Amount (KES):</label>
                  <input
                    type="number"
                    required
                    placeholder="Actual collections"
                    value={revCollected}
                    onChange={(e) => setRevCollected(e.target.value)}
                    className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg font-mono outline-hidden font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-medium text-slate-700 block mb-1">Sub-County:</label>
                  <select
                    value={revSubCounty}
                    onChange={(e) => setRevSubCounty(e.target.value)}
                    className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg outline-hidden"
                  >
                    <option value="Keiyo North">Keiyo North</option>
                    <option value="Keiyo South">Keiyo South</option>
                    <option value="Marakwet West">Marakwet West</option>
                    <option value="Marakwet East">Marakwet East</option>
                  </select>
                </div>
                <div>
                  <label className="font-medium text-slate-700 block mb-1">Payment Channel:</label>
                  <select
                    value={revChannel}
                    onChange={(e) => setRevChannel(e.target.value as any)}
                    className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg outline-hidden"
                  >
                    <option value="mpesa_paybill">M-Pesa Paybill</option>
                    <option value="bank_deposit">Bank Deposit Slip</option>
                    <option value="pos_terminal">POS Terminal</option>
                    <option value="ifmis_eft">IFMIS / EFT</option>
                    <option value="cash_receipt">Official Cash Receipt</option>
                  </select>
                </div>
                <div>
                  <label className="font-medium text-slate-700 block mb-1">Bank Slip / M-Pesa Ref:</label>
                  <input
                    type="text"
                    placeholder="Unique slip or MPesa ref"
                    value={revReceiptRef || revBankSlip}
                    onChange={(e) => {
                      setRevReceiptRef(e.target.value);
                      setRevBankSlip(e.target.value);
                    }}
                    className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg font-mono outline-hidden"
                  />
                </div>
                <div>
                  <label className="font-medium text-slate-700 block mb-1">Arrears (KES):</label>
                  <input
                    type="number"
                    min="0"
                    value={revArrears}
                    onChange={(e) => setRevArrears(e.target.value)}
                    className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg font-mono outline-hidden"
                  />
                </div>
              </div>
              {revCentres.length > 0 && (
                <div>
                  <label className="font-medium text-slate-700 block mb-1">Collection Centre (Optional):</label>
                  <select value={revCentreId} onChange={e => setRevCentreId(e.target.value)} className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg outline-hidden">
                    <option value="">General County Station</option>
                    {revCentres.map(c => <option key={c.id} value={c.id}>{c.centre_code}: {c.name} ({c.sub_county})</option>)}
                  </select>
                </div>
              )}
            </div>

            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddRevenueModal(false)}
                className="px-4 py-2 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingRev || !revCollected}
                className="px-4 py-2 bg-emerald-800 text-white rounded-lg text-xs font-semibold hover:bg-emerald-900 transition-colors disabled:opacity-60"
              >
                {submittingRev ? 'Recording...' : 'Record Revenue Collection'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: ADD COLLECTION CENTRE */}
      {showAddCentreModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await api.createCollectionCentre({ ...centreForm, dailyTarget: Number(centreForm.dailyTarget) || 0 });
                setShowAddCentreModal(false);
                setSuccessMsg('Revenue collection centre registered.');
                await loadAllData();
              } catch (err: any) {
                setErrorMsg(err.message || 'Failed to add collection centre');
              }
            }}
            className="bg-white rounded-xl max-w-md w-full p-5 shadow-2xl border border-slate-200 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="font-bold text-slate-900 text-sm">Register Revenue Collection Centre</h3>
              <button type="button" onClick={() => setShowAddCentreModal(false)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <div>
              <label className="font-medium block mb-1">Centre Name *</label>
              <input required value={centreForm.name} onChange={e => setCentreForm({ ...centreForm, name: e.target.value })} className="w-full px-3 py-1.5 border border-slate-200 rounded-lg" placeholder="e.g. Iten Main Market Revenue Kiosk" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-medium block mb-1">Sub-County</label>
                <select value={centreForm.subCounty} onChange={e => setCentreForm({ ...centreForm, subCounty: e.target.value })} className="w-full px-3 py-1.5 border border-slate-200 rounded-lg">
                  <option value="Keiyo North">Keiyo North</option>
                  <option value="Keiyo South">Keiyo South</option>
                  <option value="Marakwet West">Marakwet West</option>
                  <option value="Marakwet East">Marakwet East</option>
                </select>
              </div>
              <div>
                <label className="font-medium block mb-1">Daily Target (KES)</label>
                <input type="number" min="0" value={centreForm.dailyTarget} onChange={e => setCentreForm({ ...centreForm, dailyTarget: e.target.value })} className="w-full px-3 py-1.5 border border-slate-200 rounded-lg font-mono" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowAddCentreModal(false)} className="px-3 py-1.5 border border-slate-200 rounded-lg">Cancel</button>
              <button type="submit" className="px-4 py-1.5 bg-emerald-800 text-white rounded-lg font-semibold">Save Centre</button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: REGISTER SUPPLIER */}
      {showSupplierModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await api.createSupplier(supplierForm);
                setShowSupplierModal(false);
                setSuccessMsg(`Supplier ${supplierForm.companyName} registered.`);
                await loadAllData();
              } catch (err: any) {
                setErrorMsg(err.message || 'Failed to register supplier');
              }
            }}
            className="bg-white rounded-xl max-w-lg w-full p-5 shadow-2xl border border-slate-200 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="font-bold text-slate-900 text-sm">Register Pre-Qualified Supplier</h3>
              <button type="button" onClick={() => setShowSupplierModal(false)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="font-medium block mb-1">Company Legal Name *</label>
                <input required value={supplierForm.companyName} onChange={e => setSupplierForm({ ...supplierForm, companyName: e.target.value })} className="w-full px-3 py-1.5 border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="font-medium block mb-1">KRA PIN *</label>
                <input required value={supplierForm.kraPin} onChange={e => setSupplierForm({ ...supplierForm, kraPin: e.target.value })} className="w-full px-3 py-1.5 border border-slate-200 rounded-lg font-mono uppercase" placeholder="P051..." />
              </div>
              <div>
                <label className="font-medium block mb-1">AGPO Category</label>
                <select value={supplierForm.agpoCategory} onChange={e => setSupplierForm({ ...supplierForm, agpoCategory: e.target.value })} className="w-full px-3 py-1.5 border border-slate-200 rounded-lg">
                  <option value="None">General / Open</option>
                  <option value="Youth">Youth</option>
                  <option value="Women">Women</option>
                  <option value="PWD">PWD</option>
                </select>
              </div>
              <div>
                <label className="font-medium block mb-1">Sector Category</label>
                <input value={supplierForm.category} onChange={e => setSupplierForm({ ...supplierForm, category: e.target.value })} className="w-full px-3 py-1.5 border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="font-medium block mb-1">Contact Person</label>
                <input value={supplierForm.contactPerson} onChange={e => setSupplierForm({ ...supplierForm, contactPerson: e.target.value })} className="w-full px-3 py-1.5 border border-slate-200 rounded-lg" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowSupplierModal(false)} className="px-3 py-1.5 border border-slate-200 rounded-lg">Cancel</button>
              <button type="submit" className="px-4 py-1.5 bg-emerald-800 text-white rounded-lg font-semibold">Register Supplier</button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: REGISTER CONTRACT */}
      {showContractModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await api.createContract({
                  ...contractForm,
                  contractAmount: Number(contractForm.contractAmount) || 0,
                  retentionPercentage: Number(contractForm.retentionPercentage) || 10,
                });
                setShowContractModal(false);
                setSuccessMsg('Contract registered.');
                await loadAllData();
              } catch (err: any) {
                setErrorMsg(err.message || 'Failed to register contract');
              }
            }}
            className="bg-white rounded-xl max-w-lg w-full p-5 shadow-2xl border border-slate-200 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="font-bold text-slate-900 text-sm">Register County Contract</h3>
              <button type="button" onClick={() => setShowContractModal(false)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="font-medium block mb-1">Contract Title *</label>
                <input required value={contractForm.contractTitle} onChange={e => setContractForm({ ...contractForm, contractTitle: e.target.value })} className="w-full px-3 py-1.5 border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="font-medium block mb-1">Docket *</label>
                <select required value={contractForm.docketId} onChange={e => setContractForm({ ...contractForm, docketId: e.target.value })} className="w-full px-3 py-1.5 border border-slate-200 rounded-lg">
                  <option value="">Select Docket</option>
                  {dockets.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </div>
              <div>
                <label className="font-medium block mb-1">Awarded Supplier *</label>
                <select required value={contractForm.supplierId} onChange={e => setContractForm({ ...contractForm, supplierId: e.target.value })} className="w-full px-3 py-1.5 border border-slate-200 rounded-lg">
                  <option value="">Select Supplier</option>
                  {suppliers.filter(s => s.status === 'active').map(s => <option key={s.id} value={s.id}>{s.company_name} ({s.kra_pin})</option>)}
                </select>
              </div>
              <div>
                <label className="font-medium block mb-1">Contract Amount (KES) *</label>
                <input type="number" min="1" required value={contractForm.contractAmount} onChange={e => setContractForm({ ...contractForm, contractAmount: e.target.value })} className="w-full px-3 py-1.5 border border-slate-200 rounded-lg font-mono" />
              </div>
              <div>
                <label className="font-medium block mb-1">Expected Completion *</label>
                <input type="date" required value={contractForm.expectedCompletionDate} onChange={e => setContractForm({ ...contractForm, expectedCompletionDate: e.target.value })} className="w-full px-3 py-1.5 border border-slate-200 rounded-lg" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowContractModal(false)} className="px-3 py-1.5 border border-slate-200 rounded-lg">Cancel</button>
              <button type="submit" className="px-4 py-1.5 bg-emerald-800 text-white rounded-lg font-semibold">Save Contract</button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: CONTRACT DETAIL (MILESTONES, IPCs & CONTRACTOR EVALUATION) */}
      {selectedContract && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-3xl w-full p-5 shadow-2xl border border-slate-200 space-y-5 text-xs max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <span className="font-mono text-[11px] font-bold text-emerald-800">{selectedContract.contract_ref}</span>
                <h3 className="font-bold text-slate-900 text-sm">{selectedContract.contract_title} — {selectedContract.contractor_name}</h3>
              </div>
              <button onClick={() => setSelectedContract(null)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>

            {/* Milestones */}
            <div className="space-y-2">
              <h4 className="font-bold text-slate-800 uppercase text-[11px]">Contract Milestones ({selectedContract.milestones?.length || 0})</h4>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                {(selectedContract.milestones || []).map(m => (
                  <div key={m.id} className="p-2.5 flex justify-between items-center gap-2">
                    <div>
                      <div className="font-semibold text-slate-900">{m.milestone_name} ({m.weight_percentage}%)</div>
                      <div className="text-[11px] font-mono text-slate-500">Target {formatKES(m.target_amount)} · Due {m.due_date} · {m.status}</div>
                    </div>
                    {user?.role !== 'auditor' && m.status !== 'verified' && (
                      <button
                        onClick={async () => {
                          await api.updateContractMilestone(selectedContract.id, m.id, { status: 'verified' });
                          await openContractDetail(selectedContract);
                        }}
                        className="px-2 py-1 bg-emerald-800 text-white rounded text-[11px] font-semibold"
                      >
                        Mark Verified
                      </button>
                    )}
                  </div>
                ))}
              </div>
              {user?.role !== 'auditor' && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await api.addContractMilestone(selectedContract.id, {
                      milestoneName: milestoneForm.milestoneName,
                      weightPercentage: Number(milestoneForm.weightPercentage) || 25,
                      targetAmount: Number(milestoneForm.targetAmount) || 0,
                      dueDate: milestoneForm.dueDate,
                    });
                    setMilestoneForm({ milestoneName: '', weightPercentage: '25', targetAmount: '', dueDate: '' });
                    await openContractDetail(selectedContract);
                  }}
                  className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-1"
                >
                  <input required placeholder="Milestone name" value={milestoneForm.milestoneName} onChange={e => setMilestoneForm({ ...milestoneForm, milestoneName: e.target.value })} className="px-2 py-1.5 border border-slate-200 rounded" />
                  <input type="number" required placeholder="Amount (KES)" value={milestoneForm.targetAmount} onChange={e => setMilestoneForm({ ...milestoneForm, targetAmount: e.target.value })} className="px-2 py-1.5 border border-slate-200 rounded font-mono" />
                  <input type="date" required value={milestoneForm.dueDate} onChange={e => setMilestoneForm({ ...milestoneForm, dueDate: e.target.value })} className="px-2 py-1.5 border border-slate-200 rounded" />
                  <button type="submit" className="px-2.5 py-1.5 bg-slate-800 text-white rounded font-semibold">+ Add Milestone</button>
                </form>
              )}
            </div>

            {/* Payment Certificates (IPCs) */}
            <div className="space-y-2">
              <h4 className="font-bold text-slate-800 uppercase text-[11px]">Interim Payment Certificates (IPCs — Segregation of Duties Enforced)</h4>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                {contractCerts.length === 0 ? (
                  <p className="p-3 text-slate-500">No payment certificates submitted for this contract.</p>
                ) : contractCerts.map(cert => (
                  <div key={cert.id} className="p-2.5 flex flex-wrap justify-between items-center gap-2">
                    <div>
                      <div className="font-mono font-bold text-emerald-900">{cert.cert_number} · Net Payable: {formatKES(cert.net_payable)}</div>
                      <div className="text-[11px] text-slate-500">Gross {formatKES(cert.gross_amount)} · Retention {formatKES(cert.retention_deducted)} · Submitted by {cert.submitted_by_name} · Status: <strong>{cert.status.toUpperCase()}</strong></div>
                    </div>
                    {user?.role !== 'auditor' && !['paid', 'rejected'].includes(cert.status) && (
                      <div className="flex gap-1.5">
                        {cert.status === 'submitted' && (
                          <button
                            onClick={async () => {
                              try {
                                await api.updatePaymentCertificateStatus(cert.id, 'verified', 'Engineering quantity verified');
                                await openContractDetail(selectedContract);
                              } catch (err: any) {
                                setErrorMsg(err.message);
                              }
                            }}
                            className="px-2 py-1 bg-amber-600 text-white rounded text-[11px] font-semibold"
                          >
                            Verify
                          </button>
                        )}
                        {cert.status === 'verified' && (
                          <button
                            onClick={async () => {
                              try {
                                await api.updatePaymentCertificateStatus(cert.id, 'approved', 'Treasury approved');
                                await openContractDetail(selectedContract);
                              } catch (err: any) {
                                setErrorMsg(err.message);
                              }
                            }}
                            className="px-2 py-1 bg-emerald-800 text-white rounded text-[11px] font-semibold"
                          >
                            Approve
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
              {user?.role !== 'auditor' && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await api.submitPaymentCertificate(selectedContract.id, {
                      milestoneId: ipcForm.milestoneId || undefined,
                      grossAmount: Number(ipcForm.grossAmount) || 0,
                      workVerifiedBy: ipcForm.workVerifiedBy || undefined,
                      approvalNotes: ipcForm.approvalNotes || undefined,
                    });
                    setIpcForm({ milestoneId: '', grossAmount: '', workVerifiedBy: user?.full_name || '', approvalNotes: '' });
                    await openContractDetail(selectedContract);
                  }}
                  className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1"
                >
                  <input type="number" required min="1" placeholder="IPC Gross Amount (KES)" value={ipcForm.grossAmount} onChange={e => setIpcForm({ ...ipcForm, grossAmount: e.target.value })} className="px-2 py-1.5 border border-slate-200 rounded font-mono" />
                  <input placeholder="Verification Ref / Notes" value={ipcForm.approvalNotes} onChange={e => setIpcForm({ ...ipcForm, approvalNotes: e.target.value })} className="px-2 py-1.5 border border-slate-200 rounded" />
                  <button type="submit" className="px-2.5 py-1.5 bg-emerald-800 text-white rounded font-semibold">Submit IPC</button>
                </form>
              )}
            </div>

            {/* Contractor Performance Evaluation */}
            {user?.role !== 'auditor' && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await api.evaluateContractor(selectedContract.id, {
                    ratingQuality: Number(evalForm.ratingQuality),
                    ratingTimeliness: Number(evalForm.ratingTimeliness),
                    ratingCompliance: Number(evalForm.ratingCompliance),
                    remarks: evalForm.remarks,
                  });
                  setSuccessMsg('Contractor performance score updated.');
                  await loadAllData();
                }}
                className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2"
              >
                <h4 className="font-bold text-slate-800 uppercase text-[11px]">Contractor Performance Evaluation (1-5)</h4>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                  <input type="number" min="1" max="5" value={evalForm.ratingQuality} onChange={e => setEvalForm({ ...evalForm, ratingQuality: e.target.value })} className="px-2 py-1 bg-white border border-slate-200 rounded" title="Quality" />
                  <input type="number" min="1" max="5" value={evalForm.ratingTimeliness} onChange={e => setEvalForm({ ...evalForm, ratingTimeliness: e.target.value })} className="px-2 py-1 bg-white border border-slate-200 rounded" title="Timeliness" />
                  <input type="number" min="1" max="5" value={evalForm.ratingCompliance} onChange={e => setEvalForm({ ...evalForm, ratingCompliance: e.target.value })} className="px-2 py-1 bg-white border border-slate-200 rounded" title="Compliance" />
                  <button type="submit" className="px-3 py-1 bg-[#14532D] text-white rounded font-semibold">Submit Rating</button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
