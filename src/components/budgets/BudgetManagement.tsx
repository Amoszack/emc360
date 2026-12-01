import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../lib/api';
import type {
  BudgetAllocation,
  BudgetRevision,
  ExpenditureRecord,
  ProcurementPlan,
  CountyContract,
  FinancialYear,
  FinanceExecutiveMetrics,
  Docket,
} from '../../types';
import {
  Coins,
  PlusCircle,
  Receipt,
  FileText,
  Briefcase,
  CheckCircle2,
  Clock,
  AlertTriangle,
  RotateCcw,
  Search,
  Filter,
  Layers,
  ChevronRight,
  ShieldCheck,
  FileSpreadsheet,
  Building,
  TrendingUp,
  Tag,
  Scale,
  Calendar,
  X,
  ExternalLink,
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
import {
  ChartCard,
  CircularProgressGauge,
  EmcTooltip,
} from '../charts';

export const BudgetManagement: React.FC = () => {
  const { user, hasRole } = useAuth();

  // Active workspace tab
  const [activeTab, setActiveTab] = useState<
    'allocations' | 'expenditures' | 'procurement' | 'contracts' | 'approvals' | 'fiscal_years'
  >('allocations');

  // Master data
  const [financialYears, setFinancialYears] = useState<FinancialYear[]>([]);
  const [dockets, setDockets] = useState<Docket[]>([]);
  const [allocations, setAllocations] = useState<BudgetAllocation[]>([]);
  const [revisions, setRevisions] = useState<BudgetRevision[]>([]);
  const [expenditures, setExpenditures] = useState<ExpenditureRecord[]>([]);
  const [procurements, setProcurements] = useState<ProcurementPlan[]>([]);
  const [contracts, setContracts] = useState<CountyContract[]>([]);
  const [metrics, setMetrics] = useState<FinanceExecutiveMetrics | null>(null);

  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);

  // Global filters
  const [selectedFY, setSelectedFY] = useState('2024/2025');
  const [selectedDocket, setSelectedDocket] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [classificationFilter, setClassificationFilter] = useState('all');
  const [expStatusFilter, setExpStatusFilter] = useState('all');

  // Modals state
  const [showAddAllocModal, setShowAddAllocModal] = useState(false);
  const [showRevisionModal, setShowRevisionModal] = useState(false);
  const [selectedAllocForRevision, setSelectedAllocForRevision] = useState<BudgetAllocation | null>(null);

  const [showAddExpModal, setShowAddExpModal] = useState(false);
  const [showReverseModal, setShowReverseModal] = useState(false);
  const [selectedExpForReversal, setSelectedExpForReversal] = useState<ExpenditureRecord | null>(null);
  const [reversalReason, setReversalReason] = useState('');

  const [showAddProcModal, setShowAddProcModal] = useState(false);
  const [showUpdateProcStatusModal, setShowUpdateProcStatusModal] = useState(false);
  const [selectedProcForStatus, setSelectedProcForStatus] = useState<ProcurementPlan | null>(null);
  const [newProcStatus, setNewProcStatus] = useState('');

  const [showAddVariationModal, setShowAddVariationModal] = useState(false);
  const [selectedContractForVariation, setSelectedContractForVariation] = useState<CountyContract | null>(null);

  const [showAddFYModal, setShowAddFYModal] = useState(false);
  const [selectedContractDrawer, setSelectedContractDrawer] = useState<CountyContract | null>(null);

  // Form states - Allocation
  const [allocDocketId, setAllocDocketId] = useState('');
  const [allocVoteHeadCode, setAllocVoteHeadCode] = useState('');
  const [allocVoteHeadName, setAllocVoteHeadName] = useState('');
  const [allocProgramme, setAllocProgramme] = useState('');
  const [allocClassification, setAllocClassification] = useState<'recurrent' | 'development'>('development');
  const [allocEconClass, setAllocEconClass] = useState('Capital Development');
  const [allocFundingSource, setAllocFundingSource] = useState('Equitable Share');
  const [allocAmount, setAllocAmount] = useState('');
  const [allocApprovalRef, setAllocApprovalRef] = useState('');

  // Form states - Revision
  const [revType, setRevType] = useState<'supplementary_budget' | 'virement' | 'reallocation' | 'reduction' | 'grant_adjustment'>('supplementary_budget');
  const [revAmount, setRevAmount] = useState('');
  const [revJustification, setRevJustification] = useState('');
  const [revLegalRef, setRevLegalRef] = useState('');

  // Form states - Expenditure Voucher
  const [expAllocId, setExpAllocId] = useState('');
  const [expDesc, setExpDesc] = useState('');
  const [expCategory, setExpCategory] = useState('Contractor Certificate');
  const [expAmount, setExpAmount] = useState('');
  const [expDate, setExpDate] = useState(new Date().toISOString().slice(0, 10));
  const [expSupplier, setExpSupplier] = useState('');
  const [expSupplierPin, setExpSupplierPin] = useState('');
  const [expDocs, setExpDocs] = useState('');

  // Form states - Procurement Plan
  const [procDept, setProcDept] = useState('');
  const [procDocketId, setProcDocketId] = useState('');
  const [procTitle, setProcTitle] = useState('');
  const [procCategory, setProcCategory] = useState<'Works' | 'Goods' | 'Non-Consultancy Services' | 'Consultancy Services'>('Works');
  const [procMethod, setProcMethod] = useState('Open National Tender');
  const [procBudget, setProcBudget] = useState('');
  const [procAgpo, setProcAgpo] = useState<'Open' | 'Youth' | 'Women' | 'PWD'>('Open');
  const [procOfficer, setProcOfficer] = useState('');
  const [procTenderRef, setProcTenderRef] = useState('');

  // Form states - Contract Variation
  const [varAmount, setVarAmount] = useState('');
  const [varJustification, setVarJustification] = useState('');
  const [varApprovalRef, setVarApprovalRef] = useState('');

  // Form states - Financial Year
  const [fyName, setFyName] = useState('');
  const [fyStartDate, setFyStartDate] = useState('');
  const [fyEndDate, setFyEndDate] = useState('');
  const [fyProposed, setFyProposed] = useState('');
  const [fyApproved, setFyApproved] = useState('');
  const [fyActRef, setFyActRef] = useState('');

  // Load core data
  const fetchData = async () => {
    try {
      setLoading(true);
      const [fyData, dData, mData, aData, rData, eData, pData, cData] = await Promise.all([
        api.getFinancialYears().catch(() => []),
        api.getDockets().catch(() => []),
        api.getFinanceMetrics(selectedFY, selectedDocket).catch(() => null),
        api.getBudgetAllocations({
          financialYear: selectedFY,
          docketId: selectedDocket,
          classification: classificationFilter,
          search: searchQuery,
        }).catch(() => []),
        api.getBudgetRevisions().catch(() => []),
        api.getExpenditures({
          financialYear: selectedFY,
          docketId: selectedDocket,
          status: expStatusFilter,
          search: searchQuery,
        }).catch(() => []),
        api.getProcurementPlans({
          financialYear: selectedFY,
          docketId: selectedDocket,
        }).catch(() => []),
        api.getContracts({
          docketId: selectedDocket,
        }).catch(() => []),
      ]);

      setFinancialYears(fyData);
      setDockets(dData);
      setMetrics(mData);
      setAllocations(aData);
      setRevisions(rData);
      setExpenditures(eData);
      setProcurements(pData);
      setContracts(cData);

      if (dData.length > 0) {
        if (!allocDocketId) setAllocDocketId(dData[0].id);
        if (!procDocketId) setProcDocketId(dData[0].id);
      }
      if (aData.length > 0 && !expAllocId) {
        setExpAllocId(aData[0].id);
      }
    } catch (err) {
      console.error('Error fetching financial records:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [selectedFY, selectedDocket, classificationFilter, expStatusFilter]);

  // Handlers
  const handleCreateAllocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!allocVoteHeadCode || !allocVoteHeadName || !allocAmount) return;

    try {
      setActionLoading(true);
      await api.createBudgetAllocation({
        financialYear: selectedFY,
        docketId: allocDocketId || dockets[0]?.id,
        voteHeadCode: allocVoteHeadCode.trim(),
        voteHeadName: allocVoteHeadName.trim(),
        programmeName: allocProgramme || 'Programme Infrastructure',
        classification: allocClassification,
        economicClassification: allocEconClass,
        fundingSource: allocFundingSource,
        originalAmount: Number(allocAmount),
        approvalRef: allocApprovalRef || 'County Assembly Annual Appropriation Act',
      });

      setShowAddAllocModal(false);
      setAllocVoteHeadCode('');
      setAllocVoteHeadName('');
      setAllocProgramme('');
      setAllocAmount('');
      setAllocApprovalRef('');
      await fetchData();
    } catch (err: any) {
      alert(err.message || 'Error recording allocation');
    } finally {
      setActionLoading(false);
    }
  };

  const handleProposeRevision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAllocForRevision || !revAmount || !revJustification) return;

    try {
      setActionLoading(true);
      await api.createBudgetRevision({
        allocationId: selectedAllocForRevision.id,
        revisionType: revType,
        adjustmentAmount: Number(revAmount),
        justification: revJustification.trim(),
        legalAuthorityRef: revLegalRef || 'County Assembly Supplementary Appropriation Act',
      });

      setShowRevisionModal(false);
      setSelectedAllocForRevision(null);
      setRevAmount('');
      setRevJustification('');
      await fetchData();
    } catch (err: any) {
      alert(err.message || 'Error submitting revision');
    } finally {
      setActionLoading(false);
    }
  };

  const handleApproveRevision = async (revId: string) => {
    try {
      setActionLoading(true);
      await api.approveBudgetRevision(revId);
      await fetchData();
    } catch (err: any) {
      alert(err.message || 'Error approving revision');
    } finally {
      setActionLoading(false);
    }
  };

  const handleRecordExpenditure = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expAllocId || !expAmount || !expDesc) return;

    try {
      setActionLoading(true);
      await api.recordExpenditureVoucher({
        allocationId: expAllocId,
        transactionDate: expDate,
        description: expDesc.trim(),
        category: expCategory,
        amount: Number(expAmount),
        supplierName: expSupplier,
        supplierPinReg: expSupplierPin,
        supportingDocRef: expDocs,
      });

      setShowAddExpModal(false);
      setExpDesc('');
      setExpAmount('');
      setExpSupplier('');
      setExpSupplierPin('');
      setExpDocs('');
      await fetchData();
    } catch (err: any) {
      alert(err.message || 'Error recording expenditure voucher');
    } finally {
      setActionLoading(false);
    }
  };

  const handleReviewExp = async (id: string) => {
    try {
      setActionLoading(true);
      await api.reviewExpenditure(id);
      await fetchData();
    } catch (err: any) {
      alert(err.message || 'Failed to review expenditure');
    } finally {
      setActionLoading(false);
    }
  };

  const handleApproveExp = async (id: string) => {
    try {
      setActionLoading(true);
      await api.approveExpenditure(id);
      await fetchData();
    } catch (err: any) {
      alert(err.message || 'Failed to approve expenditure');
    } finally {
      setActionLoading(false);
    }
  };

  const handlePostExp = async (id: string) => {
    const extRef = prompt('Enter official verification reference (e.g., IFMIS PV number or Bank Advice Ref):', 'IFMIS PV-Verified');
    if (extRef === null) return;

    try {
      setActionLoading(true);
      await api.postExpenditureToLedger(id, extRef);
      await fetchData();
    } catch (err: any) {
      alert(err.message || 'Failed to post expenditure');
    } finally {
      setActionLoading(false);
    }
  };

  const handleExecuteReversal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedExpForReversal || !reversalReason) return;

    try {
      setActionLoading(true);
      await api.reverseExpenditure(selectedExpForReversal.id, reversalReason.trim());
      setShowReverseModal(false);
      setSelectedExpForReversal(null);
      setReversalReason('');
      await fetchData();
    } catch (err: any) {
      alert(err.message || 'Error executing reversal');
    } finally {
      setActionLoading(false);
    }
  };

  const handleCreateProcurement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!procTitle || !procBudget) return;

    try {
      setActionLoading(true);
      await api.createProcurementPlan({
        financialYear: selectedFY,
        procuringDepartment: procDept || 'County Directorate',
        docketId: procDocketId || dockets[0]?.id,
        title: procTitle.trim(),
        category: procCategory,
        procurementMethod: procMethod,
        estimatedBudget: Number(procBudget),
        agpoTarget: procAgpo,
        tenderReference: procTenderRef,
        responsibleOfficer: procOfficer || user?.full_name || 'Procurement Officer',
      });

      setShowAddProcModal(false);
      setProcTitle('');
      setProcBudget('');
      setProcTenderRef('');
      await fetchData();
    } catch (err: any) {
      alert(err.message || 'Error creating procurement plan item');
    } finally {
      setActionLoading(false);
    }
  };

  const handleUpdateProcStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProcForStatus || !newProcStatus) return;

    try {
      setActionLoading(true);
      await api.updateProcurementStatus(selectedProcForStatus.id, newProcStatus);
      setShowUpdateProcStatusModal(false);
      setSelectedProcForStatus(null);
      await fetchData();
    } catch (err: any) {
      alert(err.message || 'Error updating status');
    } finally {
      setActionLoading(false);
    }
  };

  const handleRecordVariation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedContractForVariation || !varAmount || !varJustification || !varApprovalRef) return;

    try {
      setActionLoading(true);
      await api.recordContractVariation(selectedContractForVariation.id, {
        variationAmount: Number(varAmount),
        justification: varJustification.trim(),
        approvalRef: varApprovalRef.trim(),
      });

      setShowAddVariationModal(false);
      setSelectedContractForVariation(null);
      setVarAmount('');
      setVarJustification('');
      setVarApprovalRef('');
      await fetchData();
    } catch (err: any) {
      alert(err.message || 'Error recording contract variation');
    } finally {
      setActionLoading(false);
    }
  };

  const handleCreateFinancialYear = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fyName || !fyStartDate || !fyEndDate) return;

    try {
      setActionLoading(true);
      await api.createFinancialYear({
        name: fyName.trim(),
        startDate: fyStartDate,
        endDate: fyEndDate,
        start_date: fyStartDate,
        end_date: fyEndDate,
        status: 'active',
        total_proposed_budget: Number(fyProposed) || 0,
        total_approved_budget: Number(fyApproved) || 0,
        appropriation_act_ref: fyActRef,
      });

      setShowAddFYModal(false);
      setFyName('');
      setFyStartDate('');
      setFyEndDate('');
      setFyProposed('');
      setFyApproved('');
      await fetchData();
    } catch (err: any) {
      alert(err.message || 'Error configuring financial year');
    } finally {
      setActionLoading(false);
    }
  };

  const formatKES = (val: number) => {
    return `KES ${Number(val || 0).toLocaleString()}`;
  };

  const formatCompactKES = (val: number) => {
    if (val >= 1_000_000_000) return `KES ${(val / 1_000_000_000).toFixed(2)}B`;
    if (val >= 1_000_000) return `KES ${(val / 1_000_000).toFixed(1)}M`;
    return formatKES(val);
  };

  // Pending approvals counts
  const pendingRevisions = revisions.filter(r => r.status === 'submitted');
  const pendingExpenditures = expenditures.filter(e => ['submitted', 'under_review'].includes(e.status));

  return (
    <div className="space-y-6">
      {/* Institutional County Finance Header */}
      <div className="bg-[#0A1A31] text-white border border-[#162D4E] rounded-xl p-6 shadow-md relative overflow-hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-mono text-[#C5A059] uppercase tracking-wider mb-1">
              <Scale className="w-4 h-4" />
              <span>Department of Finance & Economic Planning · EMC 028</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
              County Finance, Budget, Procurement & Expenditure Intelligence
            </h1>
            <p className="text-slate-300 text-xs mt-1 max-w-3xl">
              One County. One System. Informed Decisions. Better Services. Centralized public financial management,
              budget allocation register, expenditure tracking, procurement milestones, and statutory oversight.
            </p>
          </div>

          {/* Financial Year Selector & Refresh */}
          <div className="flex items-center gap-3">
            <div className="bg-[#071324] border border-[#1E3F6E] rounded-lg px-3 py-1.5 flex items-center gap-2">
              <Calendar className="w-4 h-4 text-[#C5A059]" />
              <div className="text-left">
                <span className="text-[10px] text-slate-400 block font-mono">FINANCIAL YEAR</span>
                <select
                  value={selectedFY}
                  onChange={(e) => setSelectedFY(e.target.value)}
                  className="bg-transparent text-white text-xs font-semibold focus:outline-none cursor-pointer"
                >
                  {financialYears.length > 0 ? (
                    financialYears.map((fy) => (
                      <option key={fy.id} value={fy.name} className="bg-[#0A1A31] text-white">
                        FY {fy.name} {fy.is_current ? '(Active)' : `(${fy.status})`}
                      </option>
                    ))
                  ) : (
                    <option value="2024/2025" className="bg-[#0A1A31]">FY 2024/2025 (Active)</option>
                  )}
                </select>
              </div>
            </div>

            {hasRole('finance_officer', 'chief_officer', 'cecm', 'sys_admin') && (
              <button
                onClick={() => setShowAddAllocModal(true)}
                className="bg-[#C5A059] hover:bg-[#B58F45] text-[#071324] px-3.5 py-2 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 shadow-sm shrink-0"
              >
                <PlusCircle className="w-4 h-4" />
                <span>New Allocation</span>
              </button>
            )}
          </div>
        </div>

        {/* Disclaimer / Statutory Notice Banner */}
        <div className="mt-4 pt-3 border-t border-[#162D4E] flex items-center gap-2 text-[11px] text-slate-300">
          <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>
            <strong>Statutory Compliance:</strong> This workspace operates under Public Finance Management (PFM) Act 2012 and PPADA 2015.
            Budget balances are reconciled with County Assembly Appropriation Acts. Payments reflect posted vouchers with verified references.
          </span>
        </div>
      </div>

      {/* Top Real-Time KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <span className="text-[11px] font-mono text-slate-500 uppercase block">Current Approved Budget</span>
          <div className="text-xl font-bold text-slate-900 mt-1">
            {formatCompactKES(metrics?.totalApprovedBudget || 0)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1 flex items-center justify-between">
            <span>Dev: {formatCompactKES(metrics?.developmentBudget || 0)}</span>
            <span>Rec: {formatCompactKES(metrics?.recurrentBudget || 0)}</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <span className="text-[11px] font-mono text-slate-500 uppercase block">Eligible Posted Expenditure</span>
          <div className="text-xl font-bold text-emerald-700 mt-1">
            {formatCompactKES(metrics?.recordedExpenditure || 0)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Absorption Rate: <strong className="text-emerald-700">{metrics?.overallAbsorptionRate || 0}%</strong>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <span className="text-[11px] font-mono text-slate-500 uppercase block">Verified Commitments</span>
          <div className="text-xl font-bold text-blue-700 mt-1">
            {formatCompactKES(metrics?.totalCommitments || 0)}
          </div>
          <span className="text-[11px] text-slate-500 block mt-1">
            Active encumbrances & LPOs
          </span>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <span className="text-[11px] font-mono text-slate-500 uppercase block">Available Budget Balance</span>
          <div className="text-xl font-bold text-amber-700 mt-1">
            {formatCompactKES(metrics?.availableBalance || 0)}
          </div>
          <span className="text-[11px] text-slate-500 block mt-1">
            Net of expenditure & commitments
          </span>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <span className="text-[11px] font-mono text-slate-500 uppercase block">Pending Approvals</span>
          <div className="text-xl font-bold text-slate-900 mt-1 flex items-center gap-2">
            <span>{(metrics?.pendingRevisionsCount || 0) + (metrics?.pendingExpendituresCount || 0)}</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            <span>{metrics?.pendingRevisionsCount || 0} Revisions · {metrics?.pendingExpendituresCount || 0} Vouchers</span>
          </div>
        </div>
      </div>

      {/* Budget Visual Summary Strip */}
      {(allocations.length > 0 || (metrics?.totalApprovedBudget || 0) > 0) && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 min-w-0">
          <ChartCard
            className="xl:col-span-5"
            title="Classification Split & Absorption"
            subtitle="Development vs Recurrent appropriation share and utilization rate."
            icon={<Coins className="w-4 h-4 text-[#D4A72C]" />}
            exportFilename="emc-budget-classification"
            csvRows={[
              { category: 'Development', amountKES: metrics?.developmentBudget || 0 },
              { category: 'Recurrent', amountKES: metrics?.recurrentBudget || 0 },
            ]}
          >
            <div className="space-y-4 min-w-0">
              <CircularProgressGauge
                value={metrics?.overallAbsorptionRate || 0}
                label="Budget Absorption"
                sublabel={`${formatCompactKES(metrics?.recordedExpenditure || 0)} spent of ${formatCompactKES(metrics?.totalApprovedBudget || 0)}`}
                statusLabel={(metrics?.overallAbsorptionRate || 0) >= 60 ? 'On Target' : 'Executing'}
                tone="emerald"
              />
              <div className="w-full h-[200px] min-w-0">
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <PieChart>
                    <Pie
                      data={[
                        { name: 'Development', value: metrics?.developmentBudget || 0, color: '#14532D' },
                        { name: 'Recurrent', value: metrics?.recurrentBudget || 0, color: '#D4A72C' },
                      ].filter(x => x.value > 0)}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="45%"
                      innerRadius="45%"
                      outerRadius="75%"
                      paddingAngle={2}
                    >
                      <Cell fill="#14532D" />
                      <Cell fill="#D4A72C" />
                    </Pie>
                    <Tooltip content={<EmcTooltip formatter={(v) => formatCompactKES(v)} />} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
          </ChartCard>

          <ChartCard
            className="xl:col-span-7"
            title="Docket Vote Allocation vs. Expenditure"
            subtitle="Grouped current approved ceilings vs posted expenditure by docket (KES Millions)."
            icon={<TrendingUp className="w-4 h-4 text-[#14532D]" />}
            exportFilename="emc-docket-budget-ledger"
            csvRows={Object.values(
              allocations.reduce<Record<string, { docket: string; approvedKES: number; spentKES: number }>>((acc, a) => {
                const key = a.docket_abbreviation || a.docket_name || a.docket_id;
                if (!acc[key]) acc[key] = { docket: key, approvedKES: 0, spentKES: 0 };
                acc[key].approvedKES += Number(a.current_amount || 0);
                acc[key].spentKES += Number(a.expenditure_posted || 0);
                return acc;
              }, {})
            )}
          >
            {allocations.length === 0 ? (
              <div className="flex-1 flex items-center justify-center py-12 text-xs text-slate-500">
                No vote allocations loaded for current filters.
              </div>
            ) : (
              <div className="w-full h-[290px] min-w-0">
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <BarChart
                    data={Object.values(
                      allocations.reduce<Record<string, { docket: string; approvedM: number; spentM: number }>>((acc, a) => {
                        const key = a.docket_abbreviation || a.docket_name || a.docket_id;
                        if (!acc[key]) acc[key] = { docket: key, approvedM: 0, spentM: 0 };
                        acc[key].approvedM = Number((acc[key].approvedM + Number(a.current_amount || 0) / 1_000_000).toFixed(2));
                        acc[key].spentM = Number((acc[key].spentM + Number(a.expenditure_posted || 0) / 1_000_000).toFixed(2));
                        return acc;
                      }, {})
                    )}
                    margin={{ top: 10, right: 12, left: -10, bottom: 8 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8E4" vertical={false} />
                    <XAxis dataKey="docket" tick={{ fontSize: 11, fill: '#52665A', fontWeight: 600 }} axisLine={{ stroke: '#DCE3DE' }} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: '#52665A' }} axisLine={false} tickLine={false} tickFormatter={v => `${v}M`} />
                    <Tooltip content={<EmcTooltip formatter={(v) => `KES ${Number(v).toFixed(2)}M`} />} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="approvedM" name="Current Budget (KES M)" fill="#14532D" radius={[4, 4, 0, 0]} maxBarSize={24} />
                    <Bar dataKey="spentM" name="Posted Exp (KES M)" fill="#D4A72C" radius={[4, 4, 0, 0]} maxBarSize={24} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </ChartCard>
        </div>
      )}

      {/* Financial Exceptions & Alerts Banner (If Any) */}
      {metrics?.financialAlerts && metrics.financialAlerts.length > 0 && (
        <div className="space-y-2">
          {metrics.financialAlerts.map((alert) => (
            <div
              key={alert.id}
              className={`p-3 rounded-lg border text-xs flex items-start gap-3 ${
                alert.severity === 'critical'
                  ? 'bg-rose-50 border-rose-200 text-rose-900'
                  : alert.severity === 'warning'
                  ? 'bg-amber-50 border-amber-200 text-amber-900'
                  : 'bg-blue-50 border-blue-200 text-blue-900'
              }`}
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="flex-1">
                <strong>{alert.title}:</strong> {alert.description}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Main Workspace Frame with Tabs */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        {/* Navigation Tabs */}
        <div className="border-b border-slate-200 bg-slate-50/80 px-4 pt-3 flex items-center gap-2 overflow-x-auto">
          <button
            onClick={() => setActiveTab('allocations')}
            className={`px-4 py-2 text-xs font-semibold border-b-2 transition-colors flex items-center gap-2 whitespace-nowrap ${
              activeTab === 'allocations'
                ? 'border-[#0A1A31] text-[#0A1A31]'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Coins className="w-4 h-4" />
            <span>Budget Allocations</span>
            <span className="text-[10px] bg-slate-200 px-1.5 py-0.2 rounded font-mono">
              {allocations.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('expenditures')}
            className={`px-4 py-2 text-xs font-semibold border-b-2 transition-colors flex items-center gap-2 whitespace-nowrap ${
              activeTab === 'expenditures'
                ? 'border-[#0A1A31] text-[#0A1A31]'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Receipt className="w-4 h-4" />
            <span>Expenditure & Payments</span>
            <span className="text-[10px] bg-slate-200 px-1.5 py-0.2 rounded font-mono">
              {expenditures.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('procurement')}
            className={`px-4 py-2 text-xs font-semibold border-b-2 transition-colors flex items-center gap-2 whitespace-nowrap ${
              activeTab === 'procurement'
                ? 'border-[#0A1A31] text-[#0A1A31]'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Procurement Plans & Tenders</span>
            <span className="text-[10px] bg-slate-200 px-1.5 py-0.2 rounded font-mono">
              {procurements.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('contracts')}
            className={`px-4 py-2 text-xs font-semibold border-b-2 transition-colors flex items-center gap-2 whitespace-nowrap ${
              activeTab === 'contracts'
                ? 'border-[#0A1A31] text-[#0A1A31]'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Briefcase className="w-4 h-4" />
            <span>Contracts & Deliveries</span>
            <span className="text-[10px] bg-slate-200 px-1.5 py-0.2 rounded font-mono">
              {contracts.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('approvals')}
            className={`px-4 py-2 text-xs font-semibold border-b-2 transition-colors flex items-center gap-2 whitespace-nowrap ${
              activeTab === 'approvals'
                ? 'border-[#0A1A31] text-[#0A1A31]'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Approvals Queue</span>
            {pendingRevisions.length + pendingExpenditures.length > 0 && (
              <span className="text-[10px] bg-amber-500 text-white px-1.5 py-0.2 rounded font-mono font-bold">
                {pendingRevisions.length + pendingExpenditures.length}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('fiscal_years')}
            className={`px-4 py-2 text-xs font-semibold border-b-2 transition-colors flex items-center gap-2 whitespace-nowrap ${
              activeTab === 'fiscal_years'
                ? 'border-[#0A1A31] text-[#0A1A31]'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Calendar className="w-4 h-4" />
            <span>Fiscal Years & Policy</span>
          </button>
        </div>

        {/* Action & Filter Toolbar */}
        <div className="p-4 border-b border-slate-200 bg-white flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {/* Search */}
            <div className="relative min-w-[220px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Search vote head, voucher, supplier..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#0A1A31]"
              />
            </div>

            {/* Docket Filter */}
            <select
              value={selectedDocket}
              onChange={(e) => setSelectedDocket(e.target.value)}
              className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white text-slate-700 focus:outline-none"
            >
              <option value="all">All County Dockets</option>
              {dockets.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.abbreviation})
                </option>
              ))}
            </select>

            {/* Classification Filter (for Allocations) */}
            {activeTab === 'allocations' && (
              <select
                value={classificationFilter}
                onChange={(e) => setClassificationFilter(e.target.value)}
                className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white text-slate-700 focus:outline-none"
              >
                <option value="all">Recurrent & Development</option>
                <option value="development">Development (Capital)</option>
                <option value="recurrent">Recurrent</option>
              </select>
            )}

            {/* Status Filter (for Expenditures) */}
            {activeTab === 'expenditures' && (
              <select
                value={expStatusFilter}
                onChange={(e) => setExpStatusFilter(e.target.value)}
                className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white text-slate-700 focus:outline-none"
              >
                <option value="all">All Voucher Statuses</option>
                <option value="submitted">Submitted</option>
                <option value="under_review">Under Review</option>
                <option value="approved">Approved</option>
                <option value="posted">Posted to Ledger</option>
                <option value="reversed">Reversed</option>
              </select>
            )}
          </div>

          {/* Quick Action Button depending on tab */}
          <div className="flex items-center gap-2">
            {activeTab === 'expenditures' && hasRole('finance_officer', 'chief_officer', 'project_manager', 'sys_admin') && (
              <button
                onClick={() => setShowAddExpModal(true)}
                className="bg-[#0A1A31] hover:bg-[#142944] text-white px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>Record Voucher</span>
              </button>
            )}

            {activeTab === 'procurement' && hasRole('finance_officer', 'chief_officer', 'cecm', 'project_manager', 'sys_admin') && (
              <button
                onClick={() => setShowAddProcModal(true)}
                className="bg-[#0A1A31] hover:bg-[#142944] text-white px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>New Procurement Item</span>
              </button>
            )}

            {activeTab === 'fiscal_years' && hasRole('finance_officer', 'chief_officer', 'cecm', 'governor', 'sys_admin') && (
              <button
                onClick={() => setShowAddFYModal(true)}
                className="bg-[#0A1A31] hover:bg-[#142944] text-white px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>Configure Financial Year</span>
              </button>
            )}
          </div>
        </div>

        {/* Tab 1: Budget Allocations Register */}
        {activeTab === 'allocations' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-mono text-[11px] uppercase">
                <tr>
                  <th className="py-3 px-4">Vote Head / Allocation Ref</th>
                  <th className="py-3 px-4">Docket & Programme</th>
                  <th className="py-3 px-4">Type / Funding Source</th>
                  <th className="py-3 px-4 text-right">Original Budget</th>
                  <th className="py-3 px-4 text-right">Revisions</th>
                  <th className="py-3 px-4 text-right">Current Budget</th>
                  <th className="py-3 px-4 text-right">Posted Exp.</th>
                  <th className="py-3 px-4 text-right">Available Balance</th>
                  <th className="py-3 px-4 text-center">Abs. %</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-sans">
                {allocations.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-8 text-center text-slate-400">
                      No budget allocations found matching the current filters.
                    </td>
                  </tr>
                ) : (
                  allocations.map((a) => (
                    <tr key={a.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{a.vote_head_code}</div>
                        <div className="text-[11px] text-slate-600 line-clamp-1">{a.vote_head_name}</div>
                        <span className="text-[10px] font-mono text-slate-400">{a.allocation_ref}</span>
                      </td>

                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{a.docket_abbreviation || a.docket_name}</div>
                        <div className="text-[11px] text-slate-500">{a.programme_name}</div>
                        {a.project_title && (
                          <div className="text-[10px] text-emerald-700">Prj: {a.project_title}</div>
                        )}
                      </td>

                      <td className="py-3 px-4">
                        <span className="font-semibold capitalize text-slate-800">
                          {a.classification}
                        </span>
                        <div className="text-[11px] text-slate-500">{a.funding_source}</div>
                      </td>

                      <td className="py-3 px-4 text-right font-mono text-slate-700">
                        {formatKES(a.original_amount)}
                      </td>

                      <td className="py-3 px-4 text-right font-mono">
                        {a.approved_adjustments > 0 ? (
                          <span className="text-emerald-700">+{formatKES(a.approved_adjustments)}</span>
                        ) : a.approved_adjustments < 0 ? (
                          <span className="text-rose-700">{formatKES(a.approved_adjustments)}</span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>

                      <td className="py-3 px-4 text-right font-mono font-bold text-slate-900">
                        {formatKES(a.current_amount)}
                      </td>

                      <td className="py-3 px-4 text-right font-mono text-emerald-700">
                        {formatKES(a.expenditure_posted || 0)}
                      </td>

                      <td className="py-3 px-4 text-right font-mono font-bold">
                        <span className={(a.available_balance || 0) < 0 ? 'text-rose-700' : 'text-slate-800'}>
                          {formatKES(a.available_balance || 0)}
                        </span>
                      </td>

                      <td className="py-3 px-4 text-center">
                        <span className="font-mono text-xs font-semibold text-slate-700">
                          {a.utilization_percentage || 0}%
                        </span>
                      </td>

                      <td className="py-3 px-4 text-right">
                        {hasRole('finance_officer', 'chief_officer', 'cecm', 'sys_admin') && (
                          <button
                            onClick={() => {
                              setSelectedAllocForRevision(a);
                              setShowRevisionModal(true);
                            }}
                            className="text-[#0A1A31] hover:text-[#C5A059] text-[11px] font-semibold underline transition-colors"
                          >
                            Propose Revision
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Tab 2: Expenditure & Payment Ledger */}
        {activeTab === 'expenditures' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-mono text-[11px] uppercase">
                <tr>
                  <th className="py-3 px-4">Voucher Ref / Date</th>
                  <th className="py-3 px-4">Vote Head / Docket</th>
                  <th className="py-3 px-4">Description & Supplier</th>
                  <th className="py-3 px-4">Category / Supporting Doc</th>
                  <th className="py-3 px-4 text-right">Amount (KES)</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-right">Workflow Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-sans">
                {expenditures.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400">
                      No expenditure records found matching current filters.
                    </td>
                  </tr>
                ) : (
                  expenditures.map((e) => (
                    <tr key={e.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-mono font-bold text-slate-900">{e.expenditure_ref}</div>
                        <div className="text-[11px] text-slate-500 font-mono">{e.transaction_date}</div>
                        {e.external_system_ref && (
                          <div className="text-[10px] text-slate-400 line-clamp-1">{e.external_system_ref}</div>
                        )}
                      </td>

                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{e.vote_head_code}</div>
                        <div className="text-[11px] text-slate-600 line-clamp-1">{e.vote_head_name}</div>
                        <div className="text-[10px] text-slate-400">{e.docket_name}</div>
                      </td>

                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{e.description}</div>
                        {e.supplier_name && (
                          <div className="text-[11px] text-slate-600">
                            Payee: <strong>{e.supplier_name}</strong> {e.supplier_pin_reg && `(${e.supplier_pin_reg})`}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4">
                        <span className="text-slate-800">{e.category}</span>
                        {e.supporting_doc_ref && (
                          <div className="text-[11px] text-slate-500 line-clamp-1">{e.supporting_doc_ref}</div>
                        )}
                      </td>

                      <td className="py-3 px-4 text-right font-mono font-bold text-slate-900">
                        {formatKES(e.amount)}
                      </td>

                      <td className="py-3 px-4 text-center">
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[10px] font-mono font-semibold uppercase ${
                            e.status === 'posted'
                              ? 'bg-emerald-100 text-emerald-800'
                              : e.status === 'approved'
                              ? 'bg-blue-100 text-blue-800'
                              : e.status === 'under_review'
                              ? 'bg-amber-100 text-amber-800'
                              : e.status === 'reversed'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {e.status}
                        </span>
                        {e.reversal_ref && (
                          <div className="text-[9px] text-rose-600 font-mono mt-0.5">{e.reversal_ref}</div>
                        )}
                      </td>

                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {e.status === 'submitted' && hasRole('finance_officer', 'chief_officer', 'auditor', 'sys_admin') && (
                            <button
                              onClick={() => handleReviewExp(e.id)}
                              className="px-2 py-1 text-[11px] bg-slate-100 hover:bg-slate-200 text-slate-800 rounded font-semibold transition-colors"
                            >
                              Review
                            </button>
                          )}

                          {e.status === 'under_review' && hasRole('chief_officer', 'cecm', 'sys_admin', 'governor') && (
                            <button
                              onClick={() => handleApproveExp(e.id)}
                              className="px-2 py-1 text-[11px] bg-blue-50 hover:bg-blue-100 text-blue-800 rounded font-semibold transition-colors"
                            >
                              Approve
                            </button>
                          )}

                          {e.status === 'approved' && hasRole('finance_officer', 'chief_officer', 'sys_admin') && (
                            <button
                              onClick={() => handlePostExp(e.id)}
                              className="px-2 py-1 text-[11px] bg-emerald-600 hover:bg-emerald-700 text-white rounded font-semibold transition-colors"
                            >
                              Post Ledger
                            </button>
                          )}

                          {e.status === 'posted' && hasRole('finance_officer', 'chief_officer', 'cecm', 'governor', 'sys_admin') && (
                            <button
                              onClick={() => {
                                setSelectedExpForReversal(e);
                                setShowReverseModal(true);
                              }}
                              className="px-2 py-1 text-[11px] text-rose-700 hover:bg-rose-50 rounded font-semibold transition-colors flex items-center gap-1"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Reverse</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Tab 3: Procurement Plans & Tenders */}
        {activeTab === 'procurement' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-mono text-[11px] uppercase">
                <tr>
                  <th className="py-3 px-4">Procurement Ref</th>
                  <th className="py-3 px-4">Docket & Dept</th>
                  <th className="py-3 px-4">Title & Method</th>
                  <th className="py-3 px-4">Category / AGPO</th>
                  <th className="py-3 px-4 text-right">Est. Budget</th>
                  <th className="py-3 px-4">Tender Ref</th>
                  <th className="py-3 px-4 text-center">Lifecycle Stage</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-sans">
                {procurements.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-slate-400">
                      No procurement items recorded.
                    </td>
                  </tr>
                ) : (
                  procurements.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="py-3 px-4 font-mono font-bold text-slate-900">
                        {p.procurement_ref}
                      </td>

                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{p.docket_name}</div>
                        <div className="text-[11px] text-slate-500">{p.procuring_department}</div>
                      </td>

                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{p.title}</div>
                        <div className="text-[11px] text-slate-500">{p.procurement_method}</div>
                      </td>

                      <td className="py-3 px-4">
                        <span className="text-slate-800">{p.category}</span>
                        {p.agpo_target !== 'Open' && (
                          <div className="text-[10px] font-mono text-purple-700 font-semibold">
                            AGPO: {p.agpo_target}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4 text-right font-mono font-bold text-slate-900">
                        {formatKES(p.estimated_budget)}
                      </td>

                      <td className="py-3 px-4 font-mono text-[11px] text-slate-600">
                        {p.tender_reference || 'Pending Solicitation'}
                      </td>

                      <td className="py-3 px-4 text-center">
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[10px] font-mono font-semibold uppercase ${
                            p.status === 'contract_signed' || p.status === 'in_progress'
                              ? 'bg-emerald-100 text-emerald-800'
                              : p.status === 'evaluation' || p.status === 'award_pending'
                              ? 'bg-purple-100 text-purple-800'
                              : p.status === 'tender_published'
                              ? 'bg-blue-100 text-blue-800'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {p.status.replace(/_/g, ' ')}
                        </span>
                      </td>

                      <td className="py-3 px-4 text-right">
                        {hasRole('finance_officer', 'chief_officer', 'cecm', 'sys_admin') && (
                          <button
                            onClick={() => {
                              setSelectedProcForStatus(p);
                              setNewProcStatus(p.status);
                              setShowUpdateProcStatusModal(true);
                            }}
                            className="text-[#0A1A31] hover:text-[#C5A059] text-[11px] font-semibold underline transition-colors"
                          >
                            Update Stage
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Tab 4: Contracts & Delivery Register */}
        {activeTab === 'contracts' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-mono text-[11px] uppercase">
                <tr>
                  <th className="py-3 px-4">Contract Ref</th>
                  <th className="py-3 px-4">Title & Docket</th>
                  <th className="py-3 px-4">Contractor & PIN</th>
                  <th className="py-3 px-4 text-right">Original Sum</th>
                  <th className="py-3 px-4 text-right">Approved Variations</th>
                  <th className="py-3 px-4 text-right">Current Contract Sum</th>
                  <th className="py-3 px-4">Timeline</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-sans">
                {contracts.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-8 text-center text-slate-400">
                      No contracts recorded.
                    </td>
                  </tr>
                ) : (
                  contracts.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="py-3 px-4 font-mono font-bold text-slate-900">
                        {c.contract_ref}
                      </td>

                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{c.contract_title}</div>
                        <div className="text-[11px] text-slate-500">{c.docket_name}</div>
                      </td>

                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{c.contractor_name}</div>
                        <div className="text-[10px] font-mono text-slate-400">PIN: {c.contractor_pin || 'On File'}</div>
                      </td>

                      <td className="py-3 px-4 text-right font-mono text-slate-700">
                        {formatKES(c.original_amount)}
                      </td>

                      <td className="py-3 px-4 text-right font-mono">
                        {c.variations_total > 0 ? (
                          <span className="text-amber-700">+{formatKES(c.variations_total)}</span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>

                      <td className="py-3 px-4 text-right font-mono font-bold text-slate-900">
                        {formatKES(c.contract_amount)}
                      </td>

                      <td className="py-3 px-4 text-[11px] font-mono text-slate-600">
                        <div>Start: {c.start_date}</div>
                        <div>End: {c.expected_completion_date}</div>
                      </td>

                      <td className="py-3 px-4 text-center">
                        <span className="inline-block px-2 py-0.5 rounded text-[10px] font-mono font-semibold uppercase bg-emerald-100 text-emerald-800">
                          {c.status.replace(/_/g, ' ')}
                        </span>
                      </td>

                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => setSelectedContractDrawer(c)}
                            className="text-[#0A1A31] hover:text-[#C5A059] text-[11px] font-semibold underline"
                          >
                            Milestones ({c.milestones?.length || 0})
                          </button>

                          {hasRole('chief_officer', 'cecm', 'sys_admin', 'governor') && (
                            <button
                              onClick={() => {
                                setSelectedContractForVariation(c);
                                setShowAddVariationModal(true);
                              }}
                              className="text-amber-700 hover:text-amber-900 text-[11px] font-semibold underline"
                            >
                              + Variation
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Tab 5: Approvals Queue */}
        {activeTab === 'approvals' && (
          <div className="p-6 space-y-6">
            <div>
              <h3 className="text-sm font-bold text-slate-900 mb-2 flex items-center gap-2">
                <Clock className="w-4 h-4 text-amber-600" />
                <span>Pending Supplementary Budget Revisions Awaiting Assent ({pendingRevisions.length})</span>
              </h3>
              {pendingRevisions.length === 0 ? (
                <p className="text-xs text-slate-500 py-3">No supplementary budget revisions awaiting approval.</p>
              ) : (
                <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg overflow-hidden">
                  {pendingRevisions.map((rev) => (
                    <div key={rev.id} className="p-4 bg-slate-50/50 flex flex-col md:flex-row md:items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-slate-900 text-xs">{rev.revision_ref}</span>
                          <span className="text-[10px] bg-amber-100 text-amber-800 font-mono px-1.5 py-0.2 rounded font-semibold uppercase">
                            {rev.revision_type.replace(/_/g, ' ')}
                          </span>
                        </div>
                        <div className="text-xs font-semibold text-slate-800 mt-1">
                          Vote Head: {rev.vote_head_code} ({rev.vote_head_name})
                        </div>
                        <p className="text-xs text-slate-600 mt-0.5">
                          <strong>Justification:</strong> {rev.justification}
                        </p>
                        <div className="text-[11px] font-mono text-slate-500 mt-1">
                          Previous: {formatKES(rev.previous_amount)} → Adjustment: <strong>{formatKES(rev.adjustment_amount)}</strong> → New Total: <strong>{formatKES(rev.new_amount)}</strong>
                        </div>
                      </div>

                      {hasRole('chief_officer', 'cecm', 'governor', 'sys_admin') && (
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            onClick={() => handleApproveRevision(rev.id)}
                            disabled={actionLoading}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded text-xs font-bold transition-colors"
                          >
                            Assent & Approve
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-slate-200">
              <h3 className="text-sm font-bold text-slate-900 mb-2 flex items-center gap-2">
                <Receipt className="w-4 h-4 text-blue-600" />
                <span>Expenditure Vouchers In Approval Workflow ({pendingExpenditures.length})</span>
              </h3>
              {pendingExpenditures.length === 0 ? (
                <p className="text-xs text-slate-500 py-3">No vouchers awaiting review or payment approval.</p>
              ) : (
                <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg overflow-hidden">
                  {pendingExpenditures.map((exp) => (
                    <div key={exp.id} className="p-4 bg-slate-50/50 flex flex-col md:flex-row md:items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-slate-900 text-xs">{exp.expenditure_ref}</span>
                          <span className="text-[10px] bg-blue-100 text-blue-800 font-mono px-1.5 py-0.2 rounded font-semibold uppercase">
                            {exp.status.replace(/_/g, ' ')}
                          </span>
                        </div>
                        <div className="text-xs font-semibold text-slate-800 mt-1">
                          {exp.description} — Payee: {exp.supplier_name || 'N/A'}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                          Vote Head: {exp.vote_head_code} · Date: {exp.transaction_date}
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <span className="font-mono text-sm font-bold text-slate-900">
                          {formatKES(exp.amount)}
                        </span>

                        {exp.status === 'submitted' && hasRole('finance_officer', 'chief_officer', 'auditor', 'sys_admin') && (
                          <button
                            onClick={() => handleReviewExp(exp.id)}
                            className="bg-slate-200 hover:bg-slate-300 text-slate-800 px-3 py-1.5 rounded text-xs font-semibold transition-colors"
                          >
                            Mark Reviewed
                          </button>
                        )}

                        {exp.status === 'under_review' && hasRole('chief_officer', 'cecm', 'sys_admin', 'governor') && (
                          <button
                            onClick={() => handleApproveExp(exp.id)}
                            className="bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 rounded text-xs font-semibold transition-colors"
                          >
                            Approve for Payment
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Tab 6: Fiscal Years & Policy */}
        {activeTab === 'fiscal_years' && (
          <div className="p-6">
            <div className="w-full space-y-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900 mb-1">
                  Kenyan Government Financial Years (1 July – 30 June)
                </h3>
                <p className="text-xs text-slate-500">
                  Configure statutory county financial years, appropriation acts, gazette references, and budget versions.
                </p>
              </div>

              <div className="space-y-3">
                {financialYears.map((fy) => (
                  <div
                    key={fy.id}
                    className={`p-4 rounded-xl border ${
                      fy.is_current
                        ? 'bg-blue-50/50 border-blue-300 ring-1 ring-blue-200'
                        : 'bg-white border-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <span className="text-base font-bold text-slate-900">
                          FY {fy.name}
                        </span>
                        {fy.is_current ? (
                          <span className="bg-emerald-100 text-emerald-800 font-mono text-[10px] font-bold px-2 py-0.5 rounded uppercase">
                            Active Operational FY
                          </span>
                        ) : (
                          <span className="bg-slate-100 text-slate-700 font-mono text-[10px] font-bold px-2 py-0.5 rounded uppercase">
                            {fy.status}
                          </span>
                        )}
                      </div>

                      <div className="text-right font-mono text-xs text-slate-600">
                        Period: {fy.start_date} → {fy.end_date}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-3 pt-3 border-t border-slate-200/80 text-xs">
                      <div>
                        <span className="text-slate-500 text-[11px] block">Proposed Estimates:</span>
                        <strong className="font-mono text-slate-800">{formatKES(fy.total_proposed_budget)}</strong>
                      </div>
                      <div>
                        <span className="text-slate-500 text-[11px] block">Approved Budget:</span>
                        <strong className="font-mono text-emerald-800">{formatKES(fy.total_approved_budget)}</strong>
                      </div>
                      <div>
                        <span className="text-slate-500 text-[11px] block">Appropriation Act Ref:</span>
                        <span className="text-slate-700 text-[11px] font-mono">{fy.appropriation_act_ref || 'In Drafting'}</span>
                      </div>
                    </div>

                    {fy.notes && (
                      <p className="text-[11px] text-slate-500 mt-2 bg-slate-50 p-2 rounded border border-slate-100">
                        {fy.notes}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* MODALS */}
      {/* ========================================================================= */}

      {/* 1. New Allocation Modal */}
      {showAddAllocModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-lg w-full border border-slate-200 shadow-2xl p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <Coins className="w-4 h-4 text-[#C5A059]" />
                <span>New Budget Allocation ({selectedFY})</span>
              </h3>
              <button onClick={() => setShowAddAllocModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateAllocation} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block text-slate-700 font-semibold mb-1">Responsible County Docket</label>
                <select
                  value={allocDocketId}
                  onChange={(e) => setAllocDocketId(e.target.value)}
                  className="w-full border border-slate-300 rounded p-2 bg-white"
                  required
                >
                  {dockets.map((d) => (
                    <option key={d.id} value={d.id}>{d.name} ({d.abbreviation})</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Vote Head Code</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. 1011000100"
                    value={allocVoteHeadCode}
                    onChange={(e) => setAllocVoteHeadCode(e.target.value)}
                    className="w-full border border-slate-300 rounded p-2"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Classification</label>
                  <select
                    value={allocClassification}
                    onChange={(e) => setAllocClassification(e.target.value as any)}
                    className="w-full border border-slate-300 rounded p-2 bg-white"
                  >
                    <option value="development">Development (Capital)</option>
                    <option value="recurrent">Recurrent</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Vote Head Description / Item Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Escarpment Road Bituminization & Drainage"
                  value={allocVoteHeadName}
                  onChange={(e) => setAllocVoteHeadName(e.target.value)}
                  className="w-full border border-slate-300 rounded p-2"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Programme Name</label>
                  <input
                    type="text"
                    placeholder="e.g. Transport Infrastructure"
                    value={allocProgramme}
                    onChange={(e) => setAllocProgramme(e.target.value)}
                    className="w-full border border-slate-300 rounded p-2"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Funding Source</label>
                  <select
                    value={allocFundingSource}
                    onChange={(e) => setAllocFundingSource(e.target.value)}
                    className="w-full border border-slate-300 rounded p-2 bg-white"
                  >
                    <option value="Equitable Share">Equitable Share</option>
                    <option value="Own Source Revenue">Own Source Revenue</option>
                    <option value="Conditional Grant - Road Maintenance (RMLF)">Conditional Grant - RMLF</option>
                    <option value="World Bank (FLLoCA / KESP)">World Bank (FLLoCA / KESP)</option>
                    <option value="Equalization Fund">Equalization Fund</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Original Approved Amount (KES)</label>
                <input
                  type="number"
                  required
                  min="1"
                  placeholder="e.g. 150000000"
                  value={allocAmount}
                  onChange={(e) => setAllocAmount(e.target.value)}
                  className="w-full border border-slate-300 rounded p-2 font-mono"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Legal Appropriation Act Reference</label>
                <input
                  type="text"
                  placeholder="e.g. County Appropriation Act No. 4 of 2024"
                  value={allocApprovalRef}
                  onChange={(e) => setAllocApprovalRef(e.target.value)}
                  className="w-full border border-slate-300 rounded p-2"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowAddAllocModal(false)}
                  className="px-4 py-2 border border-slate-300 rounded text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-4 py-2 bg-[#0A1A31] hover:bg-[#142944] text-white rounded font-bold"
                >
                  {actionLoading ? 'Allocating...' : 'Record Allocation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 2. Propose Supplementary Revision Modal */}
      {showRevisionModal && selectedAllocForRevision && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-lg w-full border border-slate-200 shadow-2xl p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-amber-600" />
                <span>Supplementary Budget Revision</span>
              </h3>
              <button onClick={() => setShowRevisionModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-3 p-3 bg-slate-50 rounded text-xs space-y-1">
              <div><strong>Vote Head:</strong> {selectedAllocForRevision.vote_head_code} - {selectedAllocForRevision.vote_head_name}</div>
              <div><strong>Current Allocation:</strong> {formatKES(selectedAllocForRevision.current_amount)}</div>
            </div>

            <form onSubmit={handleProposeRevision} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block text-slate-700 font-semibold mb-1">Revision Type</label>
                <select
                  value={revType}
                  onChange={(e) => setRevType(e.target.value as any)}
                  className="w-full border border-slate-300 rounded p-2 bg-white"
                >
                  <option value="supplementary_budget">Supplementary Budget Reallocation</option>
                  <option value="virement">Virement (Inter-Vote Head)</option>
                  <option value="grant_adjustment">Conditional Grant Adjustment</option>
                  <option value="reduction">Budgetary Austerity Reduction</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">
                  Adjustment Amount in KES (Use positive for increment, negative for reduction)
                </label>
                <input
                  type="number"
                  required
                  placeholder="e.g. 15000000 or -5000000"
                  value={revAmount}
                  onChange={(e) => setRevAmount(e.target.value)}
                  className="w-full border border-slate-300 rounded p-2 font-mono"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Documented Justification</label>
                <textarea
                  required
                  rows={3}
                  placeholder="Explain the fiscal necessity for this adjustment..."
                  value={revJustification}
                  onChange={(e) => setRevJustification(e.target.value)}
                  className="w-full border border-slate-300 rounded p-2"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">County Assembly Authority Reference</label>
                <input
                  type="text"
                  placeholder="e.g. EMC Supplementary Appropriation Act No. 1 of 2024"
                  value={revLegalRef}
                  onChange={(e) => setRevLegalRef(e.target.value)}
                  className="w-full border border-slate-300 rounded p-2"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowRevisionModal(false)}
                  className="px-4 py-2 border border-slate-300 rounded text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded font-bold"
                >
                  {actionLoading ? 'Submitting...' : 'Submit for Assent'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 3. Record Expenditure Voucher Modal */}
      {showAddExpModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-lg w-full border border-slate-200 shadow-2xl p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <Receipt className="w-4 h-4 text-emerald-600" />
                <span>Record Expenditure Voucher</span>
              </h3>
              <button onClick={() => setShowAddExpModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleRecordExpenditure} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block text-slate-700 font-semibold mb-1">Target Vote Head Allocation</label>
                <select
                  value={expAllocId}
                  onChange={(e) => setExpAllocId(e.target.value)}
                  className="w-full border border-slate-300 rounded p-2 bg-white"
                  required
                >
                  {allocations.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.vote_head_code} - {a.vote_head_name} (Avail: {formatCompactKES(a.available_balance || 0)})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Transaction Date</label>
                  <input
                    type="date"
                    required
                    value={expDate}
                    onChange={(e) => setExpDate(e.target.value)}
                    className="w-full border border-slate-300 rounded p-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Expenditure Category</label>
                  <select
                    value={expCategory}
                    onChange={(e) => setExpCategory(e.target.value)}
                    className="w-full border border-slate-300 rounded p-2 bg-white"
                  >
                    <option value="Contractor Certificate">Contractor Certificate (IPC)</option>
                    <option value="Procurement Milestone">Procurement Milestone</option>
                    <option value="Supplies & Equipment">Supplies & Equipment</option>
                    <option value="Utility & Fuel">Utility & Fuel</option>
                    <option value="Training & Capacity">Training & Capacity</option>
                    <option value="Operational Expense">Operational Expense</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Voucher Description / Particulars</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Interim Payment Certificate #2: Sub-base Compaction"
                  value={expDesc}
                  onChange={(e) => setExpDesc(e.target.value)}
                  className="w-full border border-slate-300 rounded p-2"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Amount (KES)</label>
                <input
                  type="number"
                  required
                  min="1"
                  placeholder="e.g. 45000000"
                  value={expAmount}
                  onChange={(e) => setExpAmount(e.target.value)}
                  className="w-full border border-slate-300 rounded p-2 font-mono"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Supplier / Contractor Name</label>
                  <input
                    type="text"
                    placeholder="e.g. Kerio Valley Engineering Ltd"
                    value={expSupplier}
                    onChange={(e) => setExpSupplier(e.target.value)}
                    className="w-full border border-slate-300 rounded p-2"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">KRA PIN / Reg Number</label>
                  <input
                    type="text"
                    placeholder="e.g. P051289341Z"
                    value={expSupplierPin}
                    onChange={(e) => setExpSupplierPin(e.target.value)}
                    className="w-full border border-slate-300 rounded p-2 font-mono uppercase"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Supporting Document Reference</label>
                <input
                  type="text"
                  placeholder="e.g. Invoice #204, Delivery Note #551, Site Inspection Certificate"
                  value={expDocs}
                  onChange={(e) => setExpDocs(e.target.value)}
                  className="w-full border border-slate-300 rounded p-2"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowAddExpModal(false)}
                  className="px-4 py-2 border border-slate-300 rounded text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded font-bold"
                >
                  {actionLoading ? 'Recording...' : 'Submit Voucher'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 4. Auditable Reversal Modal */}
      {showReverseModal && selectedExpForReversal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full border border-rose-300 shadow-2xl p-6">
            <div className="flex items-center justify-between pb-3 border-b border-rose-100">
              <h3 className="font-bold text-rose-900 text-sm flex items-center gap-2">
                <RotateCcw className="w-4 h-4 text-rose-600" />
                <span>Audited Reversal of Posted Payment</span>
              </h3>
              <button onClick={() => setShowReverseModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-3 p-3 bg-rose-50 rounded text-xs space-y-1 text-rose-900">
              <p><strong>Warning:</strong> In compliance with government audit regulations, financial vouchers cannot be deleted. This will record an official reversing entry linked to voucher <strong>{selectedExpForReversal.expenditure_ref}</strong>.</p>
              <div><strong>Amount:</strong> {formatKES(selectedExpForReversal.amount)}</div>
              <div><strong>Payee:</strong> {selectedExpForReversal.supplier_name || 'N/A'}</div>
            </div>

            <form onSubmit={handleExecuteReversal} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block text-slate-800 font-semibold mb-1">
                  Statutory Reversal Reason / Audit Query Reference
                </label>
                <textarea
                  required
                  rows={3}
                  placeholder="e.g. Duplicate voucher posting / Incorrect bank account return / Audit query clearance..."
                  value={reversalReason}
                  onChange={(e) => setReversalReason(e.target.value)}
                  className="w-full border border-slate-300 rounded p-2"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowReverseModal(false)}
                  className="px-4 py-2 border border-slate-300 rounded text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-4 py-2 bg-rose-700 hover:bg-rose-800 text-white rounded font-bold"
                >
                  {actionLoading ? 'Reversing...' : 'Execute Reversal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 5. New Procurement Plan Item Modal */}
      {showAddProcModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-lg w-full border border-slate-200 shadow-2xl p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-[#C5A059]" />
                <span>New Procurement Item ({selectedFY})</span>
              </h3>
              <button onClick={() => setShowAddProcModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateProcurement} className="mt-4 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Docket</label>
                  <select
                    value={procDocketId}
                    onChange={(e) => setProcDocketId(e.target.value)}
                    className="w-full border border-slate-300 rounded p-2 bg-white"
                  >
                    {dockets.map((d) => (
                      <option key={d.id} value={d.id}>{d.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Procuring Department</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Roads Directorate"
                    value={procDept}
                    onChange={(e) => setProcDept(e.target.value)}
                    className="w-full border border-slate-300 rounded p-2"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Description of Works / Goods / Services</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Construction of Tartan Running Track"
                  value={procTitle}
                  onChange={(e) => setProcTitle(e.target.value)}
                  className="w-full border border-slate-300 rounded p-2"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Category</label>
                  <select
                    value={procCategory}
                    onChange={(e) => setProcCategory(e.target.value as any)}
                    className="w-full border border-slate-300 rounded p-2 bg-white"
                  >
                    <option value="Works">Works (Infrastructure)</option>
                    <option value="Goods">Goods</option>
                    <option value="Non-Consultancy Services">Non-Consultancy Services</option>
                    <option value="Consultancy Services">Consultancy Services</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Procurement Method</label>
                  <select
                    value={procMethod}
                    onChange={(e) => setProcMethod(e.target.value)}
                    className="w-full border border-slate-300 rounded p-2 bg-white"
                  >
                    <option value="Open National Tender">Open National Tender</option>
                    <option value="Request for Quotations">Request for Quotations (RFQ)</option>
                    <option value="Restricted Tendering">Restricted Tendering</option>
                    <option value="Direct Procurement">Direct Procurement</option>
                    <option value="Framework Agreement">Framework Agreement</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Estimated Budget (KES)</label>
                  <input
                    type="number"
                    required
                    placeholder="e.g. 280000000"
                    value={procBudget}
                    onChange={(e) => setProcBudget(e.target.value)}
                    className="w-full border border-slate-300 rounded p-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">AGPO Affirmative Target</label>
                  <select
                    value={procAgpo}
                    onChange={(e) => setProcAgpo(e.target.value as any)}
                    className="w-full border border-slate-300 rounded p-2 bg-white"
                  >
                    <option value="Open">Open Tender</option>
                    <option value="Youth">Youth Enterprise</option>
                    <option value="Women">Women Enterprise</option>
                    <option value="PWD">Persons with Disabilities (PWD)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Tender Reference (If Published)</label>
                <input
                  type="text"
                  placeholder="e.g. EMC/ONT/SYAC/004/2024-2025"
                  value={procTenderRef}
                  onChange={(e) => setProcTenderRef(e.target.value)}
                  className="w-full border border-slate-300 rounded p-2 font-mono"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowAddProcModal(false)}
                  className="px-4 py-2 border border-slate-300 rounded text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-4 py-2 bg-[#0A1A31] hover:bg-[#142944] text-white rounded font-bold"
                >
                  {actionLoading ? 'Saving...' : 'Add to Procurement Plan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 6. Update Procurement Lifecycle Stage Modal */}
      {showUpdateProcStatusModal && selectedProcForStatus && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full border border-slate-200 shadow-2xl p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="font-bold text-slate-900 text-sm">
                Advance Procurement Stage
              </h3>
              <button onClick={() => setShowUpdateProcStatusModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-3 p-3 bg-slate-50 rounded text-xs">
              <div className="font-bold text-slate-900">{selectedProcForStatus.title}</div>
              <div className="text-slate-500 font-mono text-[11px]">{selectedProcForStatus.procurement_ref}</div>
            </div>

            <form onSubmit={handleUpdateProcStatus} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block text-slate-700 font-semibold mb-1">New Procurement Stage</label>
                <select
                  value={newProcStatus}
                  onChange={(e) => setNewProcStatus(e.target.value)}
                  className="w-full border border-slate-300 rounded p-2 bg-white"
                >
                  <option value="planned">1. Planned</option>
                  <option value="submitted">2. Submitted for Review</option>
                  <option value="approved">3. Approved for Processing</option>
                  <option value="tender_published">4. Tender Published (Solicitation Active)</option>
                  <option value="evaluation">5. Bid Evaluation in Progress</option>
                  <option value="award_pending">6. Award Decision Pending</option>
                  <option value="awarded">7. Awarded (Notification Issued)</option>
                  <option value="contract_signed">8. Contract Signed</option>
                  <option value="in_progress">9. Works / Delivery in Progress</option>
                  <option value="completed">10. Completed</option>
                  <option value="cancelled">11. Cancelled</option>
                </select>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowUpdateProcStatusModal(false)}
                  className="px-4 py-2 border border-slate-300 rounded text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-4 py-2 bg-[#0A1A31] hover:bg-[#142944] text-white rounded font-bold"
                >
                  {actionLoading ? 'Updating...' : 'Update Stage'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 7. Contract Variation Modal */}
      {showAddVariationModal && selectedContractForVariation && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full border border-slate-200 shadow-2xl p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <Scale className="w-4 h-4 text-amber-600" />
                <span>Authorized Contract Variation</span>
              </h3>
              <button onClick={() => setShowAddVariationModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-3 p-3 bg-slate-50 rounded text-xs space-y-1">
              <div><strong>Contract:</strong> {selectedContractForVariation.contract_title}</div>
              <div><strong>Current Amount:</strong> {formatKES(selectedContractForVariation.contract_amount)}</div>
            </div>

            <form onSubmit={handleRecordVariation} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block text-slate-700 font-semibold mb-1">Variation Amount in KES (+/-)</label>
                <input
                  type="number"
                  required
                  placeholder="e.g. 12000000"
                  value={varAmount}
                  onChange={(e) => setVarAmount(e.target.value)}
                  className="w-full border border-slate-300 rounded p-2 font-mono"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Technical / Engineering Justification</label>
                <textarea
                  required
                  rows={3}
                  placeholder="e.g. Unforeseen rock excavation along escarpment corridor..."
                  value={varJustification}
                  onChange={(e) => setVarJustification(e.target.value)}
                  className="w-full border border-slate-300 rounded p-2"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Approval Reference</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. County Executive Committee Memo No. 14 of 2024"
                  value={varApprovalRef}
                  onChange={(e) => setVarApprovalRef(e.target.value)}
                  className="w-full border border-slate-300 rounded p-2"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowAddVariationModal(false)}
                  className="px-4 py-2 border border-slate-300 rounded text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded font-bold"
                >
                  {actionLoading ? 'Recording...' : 'Approve Variation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 8. Contract Milestones Drawer */}
      {selectedContractDrawer && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-end">
          <div className="bg-white max-w-lg w-full h-full shadow-2xl p-6 overflow-y-auto border-l border-slate-200 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-slate-200">
                <div>
                  <span className="text-[10px] font-mono text-slate-400 block uppercase">CONTRACT DETAILS</span>
                  <h3 className="font-bold text-slate-900 text-sm">{selectedContractDrawer.contract_title}</h3>
                </div>
                <button onClick={() => setSelectedContractDrawer(null)} className="text-slate-400 hover:text-slate-700">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="mt-4 space-y-2 text-xs">
                <div className="p-3 bg-slate-50 rounded-lg">
                  <div><strong>Contract Ref:</strong> <span className="font-mono">{selectedContractDrawer.contract_ref}</span></div>
                  <div><strong>Contractor:</strong> {selectedContractDrawer.contractor_name}</div>
                  <div><strong>Contract Sum:</strong> <span className="font-mono font-bold text-emerald-800">{formatKES(selectedContractDrawer.contract_amount)}</span></div>
                  <div><strong>Retention:</strong> {selectedContractDrawer.retention_percentage}%</div>
                </div>

                <h4 className="font-bold text-slate-900 text-xs pt-3">Contract Milestones & Deliverables</h4>
                <div className="space-y-2">
                  {selectedContractDrawer.milestones && selectedContractDrawer.milestones.length > 0 ? (
                    selectedContractDrawer.milestones.map((m) => (
                      <div key={m.id} className="p-3 border border-slate-200 rounded-lg bg-white">
                        <div className="flex items-center justify-between">
                          <strong className="text-slate-900">{m.milestone_name}</strong>
                          <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-slate-100 font-semibold uppercase">
                            {m.status.replace(/_/g, ' ')}
                          </span>
                        </div>
                        <div className="text-slate-600 mt-1">{m.deliverable_description}</div>
                        <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-100 text-[11px] font-mono text-slate-500">
                          <span>Weight: {m.weight_percentage}%</span>
                          <span>Target: {formatKES(m.target_amount)}</span>
                        </div>
                        {m.inspection_cert_ref && (
                          <div className="text-[10px] text-emerald-700 mt-1 font-mono">
                            Verified Cert: {m.inspection_cert_ref}
                          </div>
                        )}
                      </div>
                    ))
                  ) : (
                    <p className="text-slate-400 py-2">No milestone breakdown configured.</p>
                  )}
                </div>

                {selectedContractDrawer.variations && selectedContractDrawer.variations.length > 0 && (
                  <div className="pt-4 border-t border-slate-200">
                    <h4 className="font-bold text-slate-900 text-xs mb-2">Approved Variations History</h4>
                    <div className="space-y-2">
                      {selectedContractDrawer.variations.map((v) => (
                        <div key={v.id} className="p-2.5 bg-amber-50/60 border border-amber-200 rounded text-xs">
                          <div className="flex items-center justify-between font-mono font-bold text-amber-900">
                            <span>{v.variation_ref}</span>
                            <span>+{formatKES(v.variation_amount)}</span>
                          </div>
                          <p className="text-slate-700 mt-1">{v.justification}</p>
                          <div className="text-[10px] text-slate-500 font-mono mt-1">Ref: {v.approval_ref}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200">
              <button
                onClick={() => setSelectedContractDrawer(null)}
                className="w-full py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-xs font-semibold"
              >
                Close Drawer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 9. Configure Financial Year Modal */}
      {showAddFYModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full border border-slate-200 shadow-2xl p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#0A1A31]" />
                <span>Configure New Financial Year</span>
              </h3>
              <button onClick={() => setShowAddFYModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateFinancialYear} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block text-slate-700 font-semibold mb-1">Financial Year Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 2025/2026"
                  value={fyName}
                  onChange={(e) => setFyName(e.target.value)}
                  className="w-full border border-slate-300 rounded p-2 font-mono"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Start Date</label>
                  <input
                    type="date"
                    required
                    value={fyStartDate}
                    onChange={(e) => setFyStartDate(e.target.value)}
                    className="w-full border border-slate-300 rounded p-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">End Date</label>
                  <input
                    type="date"
                    required
                    value={fyEndDate}
                    onChange={(e) => setFyEndDate(e.target.value)}
                    className="w-full border border-slate-300 rounded p-2 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Approved Budget Ceiling (KES)</label>
                <input
                  type="number"
                  placeholder="e.g. 7200000000"
                  value={fyApproved}
                  onChange={(e) => setFyApproved(e.target.value)}
                  className="w-full border border-slate-300 rounded p-2 font-mono"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Appropriation Act Reference</label>
                <input
                  type="text"
                  placeholder="e.g. County Appropriation Act No. 5 of 2025"
                  value={fyActRef}
                  onChange={(e) => setFyActRef(e.target.value)}
                  className="w-full border border-slate-300 rounded p-2"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowAddFYModal(false)}
                  className="px-4 py-2 border border-slate-300 rounded text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-4 py-2 bg-[#0A1A31] hover:bg-[#142944] text-white rounded font-bold"
                >
                  {actionLoading ? 'Configuring...' : 'Configure FY'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
