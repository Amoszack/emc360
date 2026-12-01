import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../lib/api';
import type {
  StaffRecord,
  EstablishmentRecord,
  RecruitmentRequisitionRecord,
  RecruitmentCandidateRecord,
  LeaveApplicationRecord,
  AttendanceLogRecord,
  PerformanceAppraisalRecord,
  TrainingProgrammeRecord,
  PayrollPeriodRecord,
  StaffDocumentRecord,
  OrganizationalUnitRecord,
  HrExecutiveMetrics,
  Docket,
  StaffServiceHistoryRecord,
  EmployeePaymentRecord,
  DuplicateDetectionReport,
  PayrollReconciliationSummary,
} from '../../types';
import {
  Users,
  UserCheck,
  UserPlus,
  Briefcase,
  Layers,
  Calendar,
  Award,
  GraduationCap,
  FileText,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Search,
  Filter,
  Download,
  Building2,
  ChevronRight,
  ShieldCheck,
  XCircle,
  Eye,
  Edit,
  Trash2,
  Plus,
  DollarSign,
  TrendingUp,
  MapPin,
  Mail,
  Phone,
  Check,
  X,
  FileCheck,
  Upload,
  Sparkles,
  FileSpreadsheet,
  RefreshCw,
} from 'lucide-react';
import {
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
  ResponsiveContainer,
} from 'recharts';
import { ChartCard, CircularProgressGauge, DOCKET_PALETTE, EmcTooltip } from '../charts';

export const HumanResourceManagement: React.FC = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<
    'overview' | 'directory' | 'establishment' | 'recruitment' | 'leaves' | 'appraisals' | 'training' | 'payroll' | 'reports'
  >('overview');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Data states
  const [metrics, setMetrics] = useState<HrExecutiveMetrics | null>(null);
  const [staffList, setStaffList] = useState<StaffRecord[]>([]);
  const [totalStaffCount, setTotalStaffCount] = useState(0);
  const [establishments, setEstablishments] = useState<EstablishmentRecord[]>([]);
  const [orgUnits, setOrgUnits] = useState<OrganizationalUnitRecord[]>([]);
  const [requisitions, setRequisitions] = useState<RecruitmentRequisitionRecord[]>([]);
  const [leaves, setLeaves] = useState<LeaveApplicationRecord[]>([]);
  const [attendanceLogs, setAttendanceLogs] = useState<AttendanceLogRecord[]>([]);
  const [appraisals, setAppraisals] = useState<PerformanceAppraisalRecord[]>([]);
  const [trainings, setTrainings] = useState<TrainingProgrammeRecord[]>([]);
  const [payrolls, setPayrolls] = useState<PayrollPeriodRecord[]>([]);
  const [dockets, setDockets] = useState<Docket[]>([]);

  // Filters for Directory
  const [searchQuery, setSearchQuery] = useState('');
  const [filterDocket, setFilterDocket] = useState('all');
  const [filterSubCounty, setFilterSubCounty] = useState('all');
  const [filterEmploymentType, setFilterEmploymentType] = useState('all');
  const [filterEmploymentStatus, setFilterEmploymentStatus] = useState('all');

  // Modals & Drawers
  const [selectedStaff, setSelectedStaff] = useState<StaffRecord | null>(null);
  const [staffDocs, setStaffDocs] = useState<StaffDocumentRecord[]>([]);
  const [showAddStaffModal, setShowAddStaffModal] = useState(false);
  const [showApplyLeaveModal, setShowApplyLeaveModal] = useState(false);
  const [showAddRequisitionModal, setShowAddRequisitionModal] = useState(false);
  const [showAddEstablishmentModal, setShowAddEstablishmentModal] = useState(false);
  const [showLogAttendanceModal, setShowLogAttendanceModal] = useState(false);
  const [showAddTrainingModal, setShowAddTrainingModal] = useState(false);
  const [showAppraisalModal, setShowAppraisalModal] = useState(false);
  const [selectedRequisitionId, setSelectedRequisitionId] = useState<string | null>(null);
  const [candidateList, setCandidateList] = useState<RecruitmentCandidateRecord[]>([]);
  const [reviewingAppraisal, setReviewingAppraisal] = useState<PerformanceAppraisalRecord | null>(null);

  // Service History Modal State
  const [selectedStaffForHistory, setSelectedStaffForHistory] = useState<StaffRecord | null>(null);
  const [serviceHistoryList, setServiceHistoryList] = useState<StaffServiceHistoryRecord[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [showAddServiceEvent, setShowAddServiceEvent] = useState(false);
  const [serviceEventForm, setServiceEventForm] = useState({
    event_type: 'promotion' as 'appointment' | 'transfer' | 'promotion' | 'disciplinary' | 'separation' | 'salary_review',
    title: '',
    effective_date: new Date().toISOString().split('T')[0],
    description: '',
    previous_value: '',
    new_value: '',
    reference_letter_number: '',
  });

  // Payroll Employee Payments & Verification State
  const [paymentRecords, setPaymentRecords] = useState<EmployeePaymentRecord[]>([]);
  const [loadingPayments, setLoadingPayments] = useState(false);
  const [paymentSearch, setPaymentSearch] = useState('');
  const [paymentStatusFilter, setPaymentStatusFilter] = useState('all');
  const [paymentPeriodFilter, setPaymentPeriodFilter] = useState('all');
  const [paymentVerificationFilter, setPaymentVerificationFilter] = useState('all');
  const [duplicateReport, setDuplicateReport] = useState<DuplicateDetectionReport | null>(null);
  const [reconciliationSummary, setReconciliationSummary] = useState<PayrollReconciliationSummary | null>(null);
  const [loadingIntegrityAudit, setLoadingIntegrityAudit] = useState(false);

  // Form states
  const [staffForm, setStaffForm] = useState({
    staff_number: '',
    national_id: '',
    first_name: '',
    last_name: '',
    gender: 'male',
    date_of_birth: '1990-01-01',
    official_email: '',
    phone_number: '+254 7',
    job_title: '',
    docket_id: 'public-service-ict',
    department_id: '',
    directorate: '',
    unit: '',
    employment_type: 'permanent_pensionable',
    employment_status: 'active',
    job_group: 'CPSB 08',
    salary_scale: 'Scale C2',
    sub_county: 'County HQ - Iten',
    ward: '',
    duty_station: 'County Headquarters, Iten',
    date_of_appointment: new Date().toISOString().split('T')[0],
    contract_start_date: '',
    contract_end_date: '',
    supervisor_id: '',
    supervisor_name: '',
    qualifications: '',
    skills: '',
    basic_salary: '',
    bank_name: 'Kenya Commercial Bank (KCB)',
    bank_account_masked: '',
  });

  // Bulk workforce onboarding & CSV registration state
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [bulkInputText, setBulkInputText] = useState('');
  const [bulkLoading, setBulkLoading] = useState(false);
  const [onboardLoading, setOnboardLoading] = useState(false);
  const [bulkResult, setBulkResult] = useState<{ registered: number; updated: number; skipped: number; total: number; errors: string[] } | null>(null);

  const [leaveForm, setLeaveForm] = useState({
    staff_id: '',
    leave_type: 'annual',
    start_date: new Date().toISOString().split('T')[0],
    end_date: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    reason: '',
    handover_to_staff_name: '',
  });

  const [reqForm, setReqForm] = useState({
    position_title: '',
    docket_id: 'water-environment',
    department_id: '',
    job_group: 'CPSB 08',
    number_of_vacancies: 1,
    employment_type: 'permanent_pensionable',
    duty_station: 'County Headquarters, Iten',
    justification: '',
    notes: '',
  });

  const [estForm, setEstForm] = useState({
    position_title: '',
    docket_id: 'water-environment',
    department_id: '',
    job_group: 'CPSB 07',
    approved_establishment: 2,
    filled_positions: 1,
    job_description: '',
    minimum_qualifications: '',
  });

  const [trainingForm, setTrainingForm] = useState({
    title: '',
    description: '',
    institution_provider: 'Kenya School of Government (KSG)',
    category: 'leadership_governance',
    start_date: new Date().toISOString().split('T')[0],
    end_date: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    duration_days: 5,
    target_docket_id: 'public-service-ict',
    approved_budget_cost: 1500000,
    linked_vote_head: '2640101 - Staff Capacity Building',
  });

  const [appraisalReviewForm, setAppraisalReviewForm] = useState({
    supervisor_score: 85,
    supervisor_comments: '',
    identified_training_needs: '',
  });

  // User permission helper
  const isHrAdmin = ['governor', 'deputy_governor', 'hr_director', 'hr_officer', 'sys_admin'].includes(user?.role || '');
  const canViewPayroll = ['governor', 'deputy_governor', 'cecm', 'chief_officer', 'hr_director', 'finance_officer', 'auditor', 'sys_admin'].includes(user?.role || '');

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);

      const [metricsRes, staffRes, docketsRes] = await Promise.all([
        api.getHrMetrics(),
        api.getStaffList({
          docket_id: filterDocket,
          sub_county: filterSubCounty,
          employment_type: filterEmploymentType,
          employment_status: filterEmploymentStatus,
          search: searchQuery,
        }),
        api.getDockets(),
      ]);

      setMetrics(metricsRes);
      setStaffList(staffRes.records);
      setTotalStaffCount(staffRes.total);
      setDockets(docketsRes);

      if (activeTab === 'establishment') {
        const [estRes, orgRes] = await Promise.all([api.getEstablishment(filterDocket), api.getOrganizationalUnits()]);
        setEstablishments(estRes);
        setOrgUnits(orgRes);
      } else if (activeTab === 'recruitment') {
        const reqRes = await api.getRecruitmentRequisitions(filterDocket);
        setRequisitions(reqRes);
      } else if (activeTab === 'leaves') {
        const [lvRes, attRes] = await Promise.all([
          api.getLeaveApplications({ docket_id: filterDocket }),
          api.getAttendanceLogs({ docket_id: filterDocket }),
        ]);
        setLeaves(lvRes);
        setAttendanceLogs(attRes);
      } else if (activeTab === 'appraisals') {
        const pasRes = await api.getAppraisals({ docket_id: filterDocket });
        setAppraisals(pasRes);
      } else if (activeTab === 'training') {
        const trnRes = await api.getTrainingProgrammes(filterDocket);
        setTrainings(trnRes);
      } else if (activeTab === 'payroll' && canViewPayroll) {
        setLoadingIntegrityAudit(true);
        const [payRes, paymentsRes, dupRes, recRes] = await Promise.all([
          api.getPayrollPeriods(),
          api.getEmployeePaymentRecords({
            payroll_period: paymentPeriodFilter !== 'all' ? paymentPeriodFilter : undefined,
            payment_status: paymentStatusFilter !== 'all' ? paymentStatusFilter : undefined,
            verification_status: paymentVerificationFilter !== 'all' ? paymentVerificationFilter : undefined,
            search: paymentSearch.trim() || undefined,
          }),
          api.getDuplicateEmployees().catch(() => null),
          api.getPayrollReconciliation().catch(() => null),
        ]);
        setPayrolls(payRes);
        setPaymentRecords(paymentsRes);
        setDuplicateReport(dupRes);
        setReconciliationSummary(recRes);
        setLoadingIntegrityAudit(false);
      }
    } catch (err: any) {
      console.error('Error loading HR data:', err);
      setError(err.message || 'Failed to load Human Resource records.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [activeTab, filterDocket, filterSubCounty, filterEmploymentType, filterEmploymentStatus]);

  useEffect(() => {
    if (activeTab === 'payroll' && canViewPayroll) {
      fetchPaymentRecords();
    }
  }, [paymentPeriodFilter, paymentStatusFilter, paymentVerificationFilter, paymentSearch]);

  // Handle staff search debounced
  useEffect(() => {
    const timer = setTimeout(() => {
      api
        .getStaffList({
          docket_id: filterDocket,
          sub_county: filterSubCounty,
          employment_type: filterEmploymentType,
          employment_status: filterEmploymentStatus,
          search: searchQuery,
        })
        .then(res => {
          setStaffList(res.records);
          setTotalStaffCount(res.total);
        })
        .catch(console.error);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const viewStaffProfile = async (staff: StaffRecord) => {
    setSelectedStaff(staff);
    try {
      const docs = await api.getStaffDocuments(staff.id);
      setStaffDocs(docs);
    } catch (e) {
      console.error(e);
      setStaffDocs([]);
    }
  };

  const handleOpenServiceHistory = async (st: StaffRecord) => {
    setSelectedStaffForHistory(st);
    setShowAddServiceEvent(false);
    try {
      setLoadingHistory(true);
      const history = await api.getStaffServiceHistory(st.id);
      setServiceHistoryList(history);
    } catch (err: any) {
      console.error('Failed to load service history:', err);
    } finally {
      setLoadingHistory(false);
    }
  };

  const handleRecordServiceEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStaffForHistory) return;
    try {
      await api.recordStaffServiceEvent(selectedStaffForHistory.id, {
        ...serviceEventForm,
        staff_id: selectedStaffForHistory.id,
        staff_number: selectedStaffForHistory.staff_number,
      });
      setSuccessMsg(`Service event recorded for ${selectedStaffForHistory.full_name}`);
      setShowAddServiceEvent(false);
      setServiceEventForm({
        event_type: 'promotion',
        title: '',
        effective_date: new Date().toISOString().split('T')[0],
        description: '',
        previous_value: '',
        new_value: '',
        reference_letter_number: '',
      });
      const updated = await api.getStaffServiceHistory(selectedStaffForHistory.id);
      setServiceHistoryList(updated);
    } catch (err: any) {
      setError(err.message || 'Failed to record service history event.');
    }
  };

  const fetchPaymentRecords = async () => {
    try {
      setLoadingPayments(true);
      const res = await api.getEmployeePaymentRecords({
        payroll_period: paymentPeriodFilter !== 'all' ? paymentPeriodFilter : undefined,
        payment_status: paymentStatusFilter !== 'all' ? paymentStatusFilter : undefined,
        verification_status: paymentVerificationFilter !== 'all' ? paymentVerificationFilter : undefined,
        search: paymentSearch.trim() || undefined,
      });
      setPaymentRecords(res);
    } catch (err: any) {
      console.error('Error fetching employee payment records:', err);
    } finally {
      setLoadingPayments(false);
    }
  };

  const handleVerifyPayment = async (paymentId: string) => {
    try {
      await api.verifyEmployeePayment(paymentId, 'Verified in HR Payroll reconciliation desk');
      setSuccessMsg('Employee payment verified successfully.');
      fetchPaymentRecords();
    } catch (err: any) {
      setError(err.message || 'Error verifying employee payment.');
    }
  };

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setError(null);
      await api.createStaffRecord({
        ...staffForm,
        basic_salary: staffForm.basic_salary ? Number(staffForm.basic_salary) : undefined,
        qualifications: staffForm.qualifications ? JSON.stringify(staffForm.qualifications.split('\n').filter(Boolean)) : '[]',
        skills: staffForm.skills ? JSON.stringify(staffForm.skills.split(',').map(s => s.trim()).filter(Boolean)) : '[]',
      });
      setSuccessMsg(`Staff member ${staffForm.first_name} ${staffForm.last_name} (${staffForm.staff_number}) registered successfully.`);
      setShowAddStaffModal(false);
      loadData();
      setTimeout(() => setSuccessMsg(null), 5000);
    } catch (err: any) {
      setError(err.message || 'Failed to register staff record.');
    }
  };

  const handleOnboardRoster = async () => {
    try {
      setOnboardLoading(true);
      setError(null);
      const res = await api.onboardCountyRoster();
      setSuccessMsg(res.message);
      loadData();
      setTimeout(() => setSuccessMsg(null), 6000);
    } catch (err: any) {
      setError(err.message || 'Failed to onboard county roster.');
    } finally {
      setOnboardLoading(false);
    }
  };

  const handleBulkRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bulkInputText.trim()) {
      setError('Please provide CSV or roster records to register.');
      return;
    }
    try {
      setBulkLoading(true);
      setError(null);
      setBulkResult(null);

      let workers: any[] = [];
      const trimmed = bulkInputText.trim();
      if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
        workers = JSON.parse(trimmed);
      } else {
        const lines = trimmed.split('\n').map(l => l.trim()).filter(Boolean);
        if (lines.length === 0) throw new Error('No valid records found in input.');

        let startIndex = 0;
        const firstLine = lines[0].toLowerCase();
        let headers = ['first_name', 'last_name', 'staff_number', 'national_id', 'job_title', 'docket_id', 'job_group', 'sub_county', 'duty_station', 'official_email'];
        if (firstLine.includes('name') || firstLine.includes('staff_number') || firstLine.includes('payroll')) {
          headers = lines[0].split(',').map(h => h.trim().toLowerCase().replace(/\s+/g, '_'));
          startIndex = 1;
        }

        for (let i = startIndex; i < lines.length; i++) {
          const cols = lines[i].split(',').map(c => c.trim());
          if (cols.length < 2) continue;
          const rec: Record<string, any> = {};
          headers.forEach((h, idx) => {
            if (cols[idx] !== undefined) {
              rec[h] = cols[idx];
            }
          });
          if (!rec.first_name && rec.full_name) {
            const parts = rec.full_name.split(' ');
            rec.first_name = parts[0];
            rec.last_name = parts.slice(1).join(' ') || 'Staff';
          }
          if (rec.first_name) {
            workers.push(rec);
          }
        }
      }

      if (workers.length === 0) {
        throw new Error('No valid worker records detected in the submitted input. Please verify column formatting.');
      }

      const res = await api.bulkRegisterStaff(workers);
      setBulkResult(res);
      setSuccessMsg(`Workforce batch registration complete: ${res.registered} registered, ${res.updated} updated.`);
      loadData();
      if (res.errors.length === 0) {
        setTimeout(() => setShowBulkModal(false), 2500);
      }
    } catch (err: any) {
      setError(err.message || 'Error processing bulk workforce registration.');
    } finally {
      setBulkLoading(false);
    }
  };

  const handleLoadSampleCsv = () => {
    const sample = `first_name,last_name,staff_number,national_id,job_title,docket_id,job_group,sub_county,duty_station,official_email
Chebet,Kiprotich,EMC/WECC/101,31094821,Assistant Water Engineer,water-environment,CPSB 08,Keiyo South,Chepkorio Water Office,chebet.kiprotich@elgeyomarakwet.go.ke
Kiprono,Chelimo,EMC/MED/102,29871204,Registered Clinical Officer,health-services,CPSB 08,Marakwet West,Chebiemit Sub-County Hospital,kiprono.chelimo@elgeyomarakwet.go.ke
Jemutai,Komen,EMC/FIN/103,28451298,Accountant II,finance-planning,CPSB 09,County HQ - Iten,County Treasury Iten,jemutai.komen@elgeyomarakwet.go.ke
Cheruiyot,Biwott,EMC/RPWT/104,33451298,Road Maintenance Inspector,roads-public-works,CPSB 09,Keiyo North,Iten Public Works Yard,cheruiyot.biwott@elgeyomarakwet.go.ke
Jepchirchir,Tanui,EMC/AGRI/105,32145678,Livestock Production Officer,agriculture-livestock,CPSB 08,Marakwet East,Tot Livestock Depot,jepchirchir.tanui@elgeyomarakwet.go.ke`;
    setBulkInputText(sample);
  };

  const handleApplyLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setError(null);
      await api.submitLeaveApplication(leaveForm);
      setSuccessMsg('Leave application submitted successfully for review.');
      setShowApplyLeaveModal(false);
      loadData();
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err: any) {
      setError(err.message || 'Failed to submit leave application.');
    }
  };

  const handleProcessLeave = async (id: string, action: string) => {
    try {
      setError(null);
      await api.processLeaveApplication(id, action, 'Processed via HR management workflow');
      setSuccessMsg(`Leave request successfully updated: ${action.replace('_', ' ').toUpperCase()}`);
      loadData();
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err: any) {
      setError(err.message || 'Failed to process leave.');
    }
  };

  const handleCreateRequisition = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setError(null);
      await api.createRecruitmentRequisition(reqForm);
      setSuccessMsg('Recruitment requisition logged successfully.');
      setShowAddRequisitionModal(false);
      loadData();
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err: any) {
      setError(err.message || 'Failed to create requisition.');
    }
  };

  const handleAdvanceRequisitionStatus = async (id: string, nextStatus: string, cpsbRef?: string) => {
    try {
      setError(null);
      await api.updateRecruitmentStatus(id, nextStatus, cpsbRef || null);
      setSuccessMsg(`Recruitment requisition transitioned to ${nextStatus.replace('_', ' ').toUpperCase()}`);
      loadData();
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err: any) {
      setError(err.message || 'Failed to update requisition status.');
    }
  };

  const viewRequisitionCandidates = async (reqId: string) => {
    setSelectedRequisitionId(reqId);
    try {
      const cands = await api.getCandidatesByRequisition(reqId);
      setCandidateList(cands);
    } catch (e) {
      console.error(e);
      setCandidateList([]);
    }
  };

  const handleCreateEstablishment = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setError(null);
      await api.createEstablishmentPosition(estForm);
      setSuccessMsg('Establishment position successfully approved and added.');
      setShowAddEstablishmentModal(false);
      loadData();
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err: any) {
      setError(err.message || 'Failed to add establishment position.');
    }
  };

  const handleCreateTraining = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setError(null);
      await api.createTrainingProgramme(trainingForm);
      setSuccessMsg('Training programme scheduled and linked to vote head.');
      setShowAddTrainingModal(false);
      loadData();
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err: any) {
      setError(err.message || 'Failed to create training programme.');
    }
  };

  const handleAuthorizePayroll = async (id: string) => {
    if (!window.confirm('Authorize disbursement of this verified monthly payroll run? This action will be audited.')) return;
    try {
      setError(null);
      await api.authorizePayrollPeriod(id);
      setSuccessMsg('Payroll period authorized successfully by authorized officer.');
      loadData();
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err: any) {
      setError(err.message || 'Failed to authorize payroll.');
    }
  };

  const handleSupervisorReviewAppraisal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewingAppraisal) return;
    try {
      setError(null);
      await api.reviewAppraisalBySupervisor(reviewingAppraisal.id, {
        supervisor_score: Number(appraisalReviewForm.supervisor_score),
        supervisor_comments: appraisalReviewForm.supervisor_comments,
        identified_training_needs: appraisalReviewForm.identified_training_needs,
      });
      setSuccessMsg('Supervisor appraisal review submitted and composite score calculated.');
      setReviewingAppraisal(null);
      loadData();
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err: any) {
      setError(err.message || 'Failed to review appraisal.');
    }
  };

  const exportStaffCsv = () => {
    const headers = ['Staff Number', 'Full Name', 'Job Title', 'Docket', 'Job Group', 'Duty Station', 'Sub-County', 'Employment Type', 'Status'];
    const rows = staffList.map(s => [
      s.staff_number,
      s.full_name,
      s.job_title,
      s.docket_name || s.docket_id,
      s.job_group,
      `"${s.duty_station}"`,
      s.sub_county,
      s.employment_type,
      s.employment_status,
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `EMC_Staff_Directory_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const formatKES = (val: number) => {
    return `KES ${Number(val || 0).toLocaleString('en-KE')}`;
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Executive Header Banner */}
      <div className="bg-[#0F2444] text-white rounded-xl p-6 shadow-md border-b-4 border-[#C88A2C]">
        <div className="flex flex-col xl:flex-row items-start xl:items-center justify-between gap-4 min-w-0">
          <div className="min-w-0">
            <div className="flex items-center gap-3 mb-1">
              <span className="px-2.5 py-0.5 rounded text-xs font-bold tracking-wider uppercase bg-[#C88A2C] text-[#0F2444]">
                County Public Service
              </span>
              <span className="text-xs text-slate-300">County Code 028</span>
            </div>
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight">
              Human Resource Management & Staff Administration
            </h1>
            <p className="text-slate-300 text-sm mt-1 max-w-3xl">
              One County. One System. Informed Decisions. Better Services. Centralized establishment control, merit-based career tracking, statutory leave workflows, and workforce capacity analytics for Elgeyo-Marakwet County Government.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 w-full xl:w-auto min-w-0">
            {isHrAdmin && (
              <>
                <button
                  onClick={() => setShowAddStaffModal(true)}
                  className="flex items-center gap-2 bg-[#C88A2C] hover:bg-[#b07823] text-[#0F2444] font-semibold text-xs md:text-sm px-3.5 py-2.5 rounded-lg shadow-sm transition"
                >
                  <UserPlus className="w-4 h-4" />
                  Register Staff Member
                </button>
                <button
                  onClick={handleOnboardRoster}
                  disabled={onboardLoading}
                  className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs md:text-sm px-3.5 py-2.5 rounded-lg shadow-sm transition disabled:opacity-50"
                  title="Onboard verified official roster across all 10 county dockets"
                >
                  <Sparkles className="w-4 h-4 text-emerald-200" />
                  {onboardLoading ? 'Onboarding Roster...' : 'Onboard County Roster'}
                </button>
                <button
                  onClick={() => setShowBulkModal(true)}
                  className="flex items-center gap-2 bg-white/10 hover:bg-white/20 text-white font-medium text-xs md:text-sm px-3.5 py-2.5 rounded-lg transition border border-white/20"
                >
                  <FileSpreadsheet className="w-4 h-4 text-amber-300" />
                  Batch / CSV Register
                </button>
              </>
            )}
            <button
              onClick={() => setShowApplyLeaveModal(true)}
              className="flex items-center gap-2 bg-white/10 hover:bg-white/20 text-white font-medium text-sm px-4 py-2.5 rounded-lg transition border border-white/20"
            >
              <Calendar className="w-4 h-4" />
              Apply Leave
            </button>
          </div>
        </div>

        {/* Global Notifications / Alerts */}
        {error && (
          <div className="mt-4 p-3 bg-rose-900/50 border border-rose-500 rounded-lg text-rose-100 text-xs flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{error}</span>
            </div>
            <button onClick={() => setError(null)} className="text-rose-300 hover:text-white">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {successMsg && (
          <div className="mt-4 p-3 bg-emerald-900/50 border border-emerald-500 rounded-lg text-emerald-100 text-xs flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{successMsg}</span>
            </div>
            <button onClick={() => setSuccessMsg(null)} className="text-emerald-300 hover:text-white">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* Tabs Navigation */}
      <div className="flex items-center gap-1 border-b border-slate-200 overflow-x-auto pb-1 text-sm font-semibold">
        {[
          { id: 'overview', label: 'HR Intelligence & Overview', icon: TrendingUp },
          { id: 'directory', label: `Staff Register (${totalStaffCount})`, icon: Users },
          { id: 'establishment', label: 'Establishment & Org Structure', icon: Building2 },
          { id: 'recruitment', label: 'Recruitment & CPSB Pipeline', icon: Briefcase },
          { id: 'leaves', label: 'Leave & Attendance', icon: Calendar },
          { id: 'appraisals', label: 'Performance Appraisals (PAS)', icon: Award },
          { id: 'training', label: 'Training & Development', icon: GraduationCap },
          ...(canViewPayroll ? [{ id: 'payroll', label: 'Restricted Payroll & Reconciliation', icon: DollarSign }] : []),
          { id: 'reports', label: 'Audit Reports & Exports', icon: FileText },
        ].map(tab => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-t-lg transition whitespace-nowrap border-b-2 font-medium ${
                isActive
                  ? 'border-[#0F2444] text-[#0F2444] bg-slate-50 font-bold'
                  : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-50/50'
              }`}
            >
              <Icon className={`w-4 h-4 ${isActive ? 'text-[#C88A2C]' : 'text-slate-400'}`} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW & HR INTELLIGENCE */}
      {activeTab === 'overview' && metrics && (
        <div className="space-y-6">
          {/* Top KPI Cards */}
          <div className="grid grid-cols-1 min-[400px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
              <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">Total Staff</span>
              <p className="text-2xl font-bold tabular-nums text-slate-900 mt-1">{metrics.totalStaff}</p>
              <span className="text-[11px] text-emerald-600 font-medium">100% Verified Records</span>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
              <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">Active on Duty</span>
              <p className="text-2xl font-bold tabular-nums text-emerald-700 mt-1">{metrics.activeStaff}</p>
              <span className="text-[11px] text-slate-500 tabular-nums">
                {metrics.staffOnLeave} on authorized leave
              </span>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
              <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">Approved Establishment</span>
              <p className="text-2xl font-bold tabular-nums text-slate-900 mt-1">{metrics.approvedEstablishment}</p>
              <span className="text-[11px] text-slate-500 tabular-nums">
                {metrics.vacantPositions} approved vacancies
              </span>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
              <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">Establishment Absorption</span>
              <p className="text-2xl font-bold tabular-nums text-[#0F2444] mt-1">{metrics.establishmentAbsorptionRate}%</p>
              <span className="text-[11px] text-slate-500">Filled vs Approved Cap</span>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
              <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">Contracts Expiring &lt;90d</span>
              <p className={`text-2xl font-bold tabular-nums mt-1 ${metrics.upcomingContractExpirationsCount > 0 ? 'text-amber-600' : 'text-slate-900'}`}>
                {metrics.upcomingContractExpirationsCount}
              </p>
              <span className="text-[11px] text-slate-500">Renewals requiring review</span>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
              <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">Retirements &lt;12m</span>
              <p className={`text-2xl font-bold tabular-nums mt-1 ${metrics.upcomingRetirementsCount > 0 ? 'text-rose-600' : 'text-slate-900'}`}>
                {metrics.upcomingRetirementsCount}
              </p>
              <span className="text-[11px] text-slate-500">Succession planning</span>
            </div>
          </div>

          {/* Interactive Workforce Visualization Grids */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 min-w-0">
            {/* Staff by Docket BarChart */}
            <ChartCard
              className="lg:col-span-7"
              title="Workforce Distribution by Docket"
              subtitle="Active County Public Service Board headcount across 10 ministerial portfolios."
              icon={<Layers className="w-4 h-4 text-[#14532D]" />}
              exportFilename="emc-hr-workforce-dockets"
              csvRows={metrics.staffByDocket.map(d => ({
                docket: d.docketName,
                abbr: d.abbreviation,
                staffCount: d.count,
                sharePct: d.budgetPercentage,
              }))}
            >
              <div className="w-full h-[300px] min-w-0">
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <BarChart data={metrics.staffByDocket} margin={{ top: 10, right: 12, left: -12, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8E4" vertical={false} />
                    <XAxis
                      dataKey="abbreviation"
                      tick={{ fontSize: 11, fill: '#52665A', fontWeight: 600 }}
                      axisLine={{ stroke: '#DCE3DE' }}
                      tickLine={false}
                      interval={0}
                      angle={-18}
                      textAnchor="end"
                      height={42}
                    />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#52665A' }} axisLine={false} tickLine={false} />
                    <Tooltip content={<EmcTooltip formatter={(v) => `${v} staff`} />} />
                    <Bar dataKey="count" name="Active Staff" fill="#14532D" radius={[4, 4, 0, 0]} maxBarSize={28} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>

            {/* Employment Type & Establishment Gauge */}
            <ChartCard
              className="lg:col-span-5"
              title="Establishment Fill Rate & Engagement Terms"
              subtitle={`${metrics.filledPositions} filled of ${metrics.approvedEstablishment} approved posts (${metrics.vacantPositions} vacant).`}
              icon={<ShieldCheck className="w-4 h-4 text-[#D4A72C]" />}
              exportFilename="emc-hr-employment-terms"
              csvRows={metrics.staffByEmploymentType}
            >
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center min-w-0">
                <div className="sm:col-span-5 flex justify-center py-2">
                  <CircularProgressGauge
                    value={metrics.establishmentAbsorptionRate}
                    label="Establishment Filled"
                    sublabel={`${metrics.vacantPositions} vacancies`}
                    tone="forest"
                    size={122}
                  />
                </div>
                <div className="sm:col-span-7 w-full h-[220px] min-w-0">
                  <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                    <PieChart>
                      <Pie
                        data={metrics.staffByEmploymentType}
                        dataKey="count"
                        nameKey="label"
                        cx="50%"
                        cy="46%"
                        innerRadius="44%"
                        outerRadius="72%"
                        paddingAngle={2}
                      >
                        {metrics.staffByEmploymentType.map((entry, idx) => (
                          <Cell key={entry.type} fill={DOCKET_PALETTE[idx % DOCKET_PALETTE.length]} />
                        ))}
                      </Pie>
                      <Tooltip content={<EmcTooltip formatter={(v) => `${v} staff`} />} />
                      <Legend wrapperStyle={{ fontSize: 10 }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </ChartCard>
          </div>

          {/* Geographic Staff Deployment BarChart */}
          <ChartCard
            title="Geographic Staff Deployment Across Sub-Counties"
            subtitle="Personnel distribution across Keiyo North, Keiyo South, Marakwet East, Marakwet West, and County Headquarters."
            icon={<MapPin className="w-4 h-4 text-[#14532D]" />}
            exportFilename="emc-hr-subcounty-deployment"
            csvRows={metrics.staffBySubCounty}
          >
            <div className="w-full h-[240px] min-w-0">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <BarChart data={metrics.staffBySubCounty} margin={{ top: 10, right: 12, left: -12, bottom: 6 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8E4" vertical={false} />
                  <XAxis dataKey="subCounty" tick={{ fontSize: 11, fill: '#52665A', fontWeight: 600 }} axisLine={{ stroke: '#DCE3DE' }} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#52665A' }} axisLine={false} tickLine={false} />
                  <Tooltip content={<EmcTooltip formatter={(v) => `${v} staff`} />} />
                  <Bar dataKey="count" name="Deployed Staff" fill="#059669" radius={[4, 4, 0, 0]} maxBarSize={36} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </ChartCard>

          {/* Alerts & Critical Succession Planning Section */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Upcoming Expirations */}
            <div className="bg-white rounded-xl border border-amber-200 p-5 shadow-xs">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <Clock className="w-5 h-5 text-amber-600" />
                  <h3 className="font-bold text-slate-900">Upcoming Contract Expirations (&lt;90 Days)</h3>
                </div>
                <span className="text-xs px-2 py-0.5 bg-amber-100 text-amber-800 rounded font-bold">
                  {metrics.upcomingContractExpirationsCount} records
                </span>
              </div>

              {metrics.upcomingExpirations.length === 0 ? (
                <p className="text-xs text-slate-500 italic py-4">No contractual staff expiring in the next 90 days.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {metrics.upcomingExpirations.map(exp => (
                    <div key={exp.id} className="py-2.5 flex items-center justify-between text-xs">
                      <div>
                        <p className="font-bold text-slate-900">{exp.full_name}</p>
                        <p className="text-slate-500">{exp.job_title} · {exp.docket_name}</p>
                      </div>
                      <div className="text-right">
                        <span className="font-semibold text-amber-700">Due: {exp.contract_end_date}</span>
                        <p className="text-[10px] text-slate-400">{exp.days_remaining} days remaining</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Approaching Retirements */}
            <div className="bg-white rounded-xl border border-rose-200 p-5 shadow-xs">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-5 h-5 text-rose-600" />
                  <h3 className="font-bold text-slate-900">Workforce Succession Alert (Age ≥ 59)</h3>
                </div>
                <span className="text-xs px-2 py-0.5 bg-rose-100 text-rose-800 rounded font-bold">
                  {metrics.upcomingRetirementsCount} approaching 60
                </span>
              </div>

              {metrics.approachingRetirements.length === 0 ? (
                <p className="text-xs text-slate-500 italic py-4">Zero staff members approaching mandatory retirement.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {metrics.approachingRetirements.map(ret => (
                    <div key={ret.id} className="py-2.5 flex items-center justify-between text-xs">
                      <div>
                        <p className="font-bold text-slate-900">{ret.full_name}</p>
                        <p className="text-slate-500">{ret.job_title} · {ret.docket_name}</p>
                      </div>
                      <div className="text-right">
                        <span className="font-bold text-rose-700">Age: {ret.age} yrs</span>
                        <p className="text-[10px] text-slate-400">DOB: {ret.date_of_birth}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: CENTRAL STAFF DIRECTORY */}
      {activeTab === 'directory' && (
        <div className="space-y-4">
          {/* Controls Strip */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              <div className="relative min-w-[240px] flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type="text"
                  placeholder="Search by name, payroll number, title, duty station..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#0F2444]"
                />
              </div>

              <select
                value={filterDocket}
                onChange={e => setFilterDocket(e.target.value)}
                className="text-xs border border-slate-200 rounded-lg px-2.5 py-2 text-slate-700 bg-white"
              >
                <option value="all">All Portfolios (10 Dockets)</option>
                {dockets.map(d => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>

              <select
                value={filterSubCounty}
                onChange={e => setFilterSubCounty(e.target.value)}
                className="text-xs border border-slate-200 rounded-lg px-2.5 py-2 text-slate-700 bg-white"
              >
                <option value="all">All Sub-Counties</option>
                <option value="County HQ - Iten">County HQ - Iten</option>
                <option value="Keiyo North">Keiyo North</option>
                <option value="Keiyo South">Keiyo South</option>
                <option value="Marakwet East">Marakwet East</option>
                <option value="Marakwet West">Marakwet West</option>
              </select>

              <select
                value={filterEmploymentType}
                onChange={e => setFilterEmploymentType(e.target.value)}
                className="text-xs border border-slate-200 rounded-lg px-2.5 py-2 text-slate-700 bg-white"
              >
                <option value="all">All Terms</option>
                <option value="permanent_pensionable">Permanent & Pensionable (P&P)</option>
                <option value="contractual">Contractual</option>
                <option value="casual">Casual Staff</option>
                <option value="intern_attache">Intern / Attaché</option>
                <option value="seconded">Seconded</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isHrAdmin && (
                <>
                  <button
                    onClick={() => setShowAddStaffModal(true)}
                    className="flex items-center gap-1.5 px-3 py-2 bg-[#0F2444] hover:bg-[#1a3660] text-white rounded-lg text-xs font-bold transition shadow-2xs"
                  >
                    <UserPlus className="w-3.5 h-3.5 text-[#C88A2C]" />
                    Register Staff
                  </button>
                  <button
                    onClick={handleOnboardRoster}
                    disabled={onboardLoading}
                    className="flex items-center gap-1.5 px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition disabled:opacity-50 shadow-2xs"
                    title="Onboard verified 39-member county workforce across all 10 dockets"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-emerald-200" />
                    {onboardLoading ? 'Onboarding...' : 'Onboard Roster'}
                  </button>
                  <button
                    onClick={() => setShowBulkModal(true)}
                    className="flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-semibold transition"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-slate-600" />
                    Batch CSV
                  </button>
                </>
              )}
              <button
                onClick={exportStaffCsv}
                className="flex items-center gap-1.5 px-3 py-2 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV
              </button>
            </div>
          </div>

          {/* Staff Table */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[11px]">
                    <th className="py-3 px-4">Staff No.</th>
                    <th className="py-3 px-4">Full Name & ID</th>
                    <th className="py-3 px-4">Official Designation</th>
                    <th className="py-3 px-4">Docket & Department</th>
                    <th className="py-3 px-4">Grade</th>
                    <th className="py-3 px-4">Duty Station & Sub-County</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {staffList.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-12 px-6 text-center">
                        {totalStaffCount === 0 ? (
                          <div className="max-w-md mx-auto space-y-3">
                            <div className="w-12 h-12 bg-amber-50 rounded-full flex items-center justify-center mx-auto text-[#C88A2C]">
                              <Users className="w-6 h-6" />
                            </div>
                            <h4 className="font-bold text-slate-900 text-sm">Central Staff Registry Ready For Registration</h4>
                            <p className="text-xs text-slate-500 leading-relaxed">
                              Human Resources has full administrative authority to register all Elgeyo-Marakwet county workers into the central database.
                            </p>
                            {isHrAdmin && (
                              <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                                <button
                                  onClick={handleOnboardRoster}
                                  disabled={onboardLoading}
                                  className="flex items-center gap-2 bg-[#0F2444] hover:bg-[#1a3660] text-white font-bold text-xs px-3.5 py-2 rounded-lg shadow-sm transition disabled:opacity-50"
                                >
                                  <Sparkles className="w-4 h-4 text-[#C88A2C]" />
                                  {onboardLoading ? 'Registering Workforce...' : 'Onboard Verified County Workforce Roster'}
                                </button>
                                <button
                                  onClick={() => setShowAddStaffModal(true)}
                                  className="flex items-center gap-2 bg-[#C88A2C] hover:bg-[#b07823] text-[#0F2444] font-bold text-xs px-3.5 py-2 rounded-lg shadow-sm transition"
                                >
                                  <UserPlus className="w-4 h-4" />
                                  Register Individual Worker
                                </button>
                                <button
                                  onClick={() => setShowBulkModal(true)}
                                  className="flex items-center gap-2 border border-slate-200 text-slate-700 hover:bg-slate-50 font-semibold text-xs px-3 py-2 rounded-lg transition"
                                >
                                  <FileSpreadsheet className="w-4 h-4 text-slate-500" />
                                  Paste / Upload CSV
                                </button>
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="space-y-2">
                            <p className="text-slate-500 font-medium">No staff records found matching the active search/filters.</p>
                            <button
                              onClick={() => {
                                setSearchQuery('');
                                setFilterDocket('all');
                                setFilterSubCounty('all');
                                setFilterEmploymentType('all');
                              }}
                              className="text-xs text-[#0F2444] font-bold underline hover:text-[#C88A2C]"
                            >
                              Reset active filters
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ) : (
                    staffList.map(st => (
                      <tr key={st.id} className="hover:bg-slate-50/70 transition">
                        <td className="py-3 px-4 font-mono font-bold text-[#0F2444] whitespace-nowrap">
                          {st.staff_number}
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-bold text-slate-900">{st.full_name}</p>
                          <p className="text-[10px] text-slate-400">ID: {st.national_id} · {st.gender}</p>
                        </td>
                        <td className="py-3 px-4 font-medium text-slate-800">
                          {st.job_title}
                          <p className="text-[10px] text-slate-400 capitalize">{st.employment_type.replace('_', ' ')}</p>
                        </td>
                        <td className="py-3 px-4">
                          <span className="font-semibold text-slate-800">{st.docket_name || st.docket_id}</span>
                          {st.directorate && <p className="text-[10px] text-slate-400">{st.directorate}</p>}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className="px-2 py-0.5 bg-slate-100 border border-slate-200 text-slate-700 rounded font-semibold text-[10px]">
                            {st.job_group}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-medium text-slate-800">{st.duty_station}</p>
                          <p className="text-[10px] text-slate-400">{st.sub_county}</p>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                              st.employment_status === 'active'
                                ? 'bg-emerald-100 text-emerald-800'
                                : st.employment_status === 'on_leave'
                                ? 'bg-blue-100 text-blue-800'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {st.employment_status.replace('_', ' ')}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <button
                            onClick={() => viewStaffProfile(st)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 hover:bg-[#0F2444] hover:text-white text-slate-700 font-semibold rounded text-[11px] transition"
                          >
                            <Eye className="w-3 h-3" />
                            Profile
                          </button>
                          <button
                            onClick={() => handleOpenServiceHistory(st)}
                            title="View career promotions, transfers, and service milestones"
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-blue-50 hover:bg-[#0F2444] hover:text-white text-blue-800 font-semibold rounded text-[11px] transition ml-1.5"
                          >
                            <Clock className="w-3 h-3" />
                            History
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: ESTABLISHMENT & ORG STRUCTURE */}
      {activeTab === 'establishment' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-900">Authorized Staff Establishment Register</h3>
              <p className="text-xs text-slate-500">
                Statutory authorized positions, current filled headcount, and vacant establishment under County Public Service Board guidelines.
              </p>
            </div>
            {isHrAdmin && (
              <button
                onClick={() => setShowAddEstablishmentModal(true)}
                className="flex items-center gap-1.5 px-3 py-2 bg-[#0F2444] text-white text-xs font-bold rounded-lg shadow-sm hover:bg-[#0b1a32] transition"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Approved Position
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {establishments.map(est => {
              const variance = est.approved_establishment - est.filled_positions;
              return (
                <div key={est.id} className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-2">
                  <div className="flex items-start justify-between">
                    <div>
                      <h4 className="font-bold text-slate-900 text-sm">{est.position_title}</h4>
                      <p className="text-xs text-slate-500">{est.docket_name || est.docket_id}</p>
                    </div>
                    <span className="px-2 py-0.5 bg-slate-100 text-slate-700 font-mono text-[10px] rounded font-bold">
                      {est.job_group}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 py-2 border-y border-slate-100 text-center">
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase">Approved</span>
                      <p className="text-base font-bold text-slate-900">{est.approved_establishment}</p>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase">Filled</span>
                      <p className="text-base font-bold text-emerald-700">{est.filled_positions}</p>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase">Vacant</span>
                      <p className={`text-base font-bold ${variance > 0 ? 'text-amber-600' : 'text-slate-400'}`}>
                        {variance}
                      </p>
                    </div>
                  </div>

                  {est.minimum_qualifications && (
                    <p className="text-[11px] text-slate-600 italic">
                      Req: {est.minimum_qualifications}
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          {/* Organizational Units Hierarchy Preview */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
            <h4 className="font-bold text-slate-900 text-sm mb-3">Configurable County Organizational Units Hierarchy</h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {orgUnits.map(ou => (
                <div key={ou.id} className="p-3 bg-slate-50 border border-slate-100 rounded-lg text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900">{ou.name}</span>
                    <span className="font-mono text-[10px] text-slate-400">{ou.unit_code}</span>
                  </div>
                  <p className="text-slate-600">Head: <strong className="text-[#0F2444]">{ou.head_of_unit_name}</strong> ({ou.head_of_unit_title})</p>
                  <p className="text-slate-500 text-[11px]">{ou.description}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: RECRUITMENT & CPSB PIPELINE */}
      {activeTab === 'recruitment' && (
        <div className="space-y-6">
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-xs text-amber-900 flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Statutory Legal Framework Notice</p>
              <p className="mt-0.5">
                Pursuant to the County Governments Act, statutory recruitment and appointment authority remains vested with the legally authorized County Public Service Board (CPSB). EMC 360 provides departmental requisitions, candidate tracking, and establishment controls.
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-900">Recruitment Requisitions & CPSB Pipeline</h3>
              <p className="text-xs text-slate-500">Track authorized vacancy requisitions and selection stages.</p>
            </div>
            {isHrAdmin && (
              <button
                onClick={() => setShowAddRequisitionModal(true)}
                className="flex items-center gap-1.5 px-3 py-2 bg-[#0F2444] text-white text-xs font-bold rounded-lg shadow-sm hover:bg-[#0b1a32] transition"
              >
                <Plus className="w-3.5 h-3.5" />
                New Requisition
              </button>
            )}
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[11px]">
                    <th className="py-3 px-4">Req No.</th>
                    <th className="py-3 px-4">Position & Docket</th>
                    <th className="py-3 px-4">Grade & Vacancies</th>
                    <th className="py-3 px-4">CPSB Ref</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {requisitions.map(r => (
                    <tr key={r.id} className="hover:bg-slate-50/70 transition">
                      <td className="py-3 px-4 font-mono font-bold text-[#0F2444]">{r.requisition_number}</td>
                      <td className="py-3 px-4">
                        <p className="font-bold text-slate-900">{r.position_title}</p>
                        <p className="text-[10px] text-slate-500">{r.docket_name || r.docket_id} · {r.duty_station}</p>
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-bold text-slate-800">{r.job_group}</span> · {r.number_of_vacancies} posts
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-600">
                        {r.cpsb_reference || <span className="text-slate-400 italic">Pending CPSB</span>}
                      </td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-blue-100 text-blue-800">
                          {r.status.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                        <button
                          onClick={() => viewRequisitionCandidates(r.id)}
                          className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded font-semibold text-[11px]"
                        >
                          Candidates
                        </button>
                        {isHrAdmin && r.status === 'requisitioned' && (
                          <button
                            onClick={() => handleAdvanceRequisitionStatus(r.id, 'forwarded_to_cpsb', 'CPSB/ADV/2024/09')}
                            className="px-2.5 py-1 bg-[#0F2444] hover:bg-[#0b1a32] text-white rounded font-bold text-[11px]"
                          >
                            Forward to CPSB
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Candidate list drawer/panel if selected */}
          {selectedRequisitionId && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-slate-900 text-sm">
                  Candidate Applicants ({candidateList.length}) for Requisition
                </h4>
                <button
                  onClick={() => setSelectedRequisitionId(null)}
                  className="text-xs text-slate-500 hover:text-slate-800"
                >
                  Close
                </button>
              </div>

              {candidateList.length === 0 ? (
                <p className="text-xs text-slate-400 italic">No candidates short-listed for this requisition yet.</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {candidateList.map(c => (
                    <div key={c.id} className="bg-white p-3 rounded-lg border border-slate-200 text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-900">{c.candidate_name}</span>
                        <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded font-bold text-[10px] uppercase">
                          {c.shortlist_status}
                        </span>
                      </div>
                      <p className="text-slate-500">{c.highest_qualification} · {c.experience_years} yrs exp</p>
                      {c.interview_score && (
                        <p className="text-slate-700">Interview Score: <strong className="text-[#0F2444]">{c.interview_score}%</strong></p>
                      )}
                      {c.cpsb_appointment_letter_ref && (
                        <p className="text-[10px] text-emerald-700 font-mono">Appt Ref: {c.cpsb_appointment_letter_ref}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: LEAVE & ATTENDANCE */}
      {activeTab === 'leaves' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-900">Leave Applications & Approval Queue</h3>
              <p className="text-xs text-slate-500">
                Departmental review, conflict detection, supervisor endorsements, and authorized HR approvals.
              </p>
            </div>
            <button
              onClick={() => setShowApplyLeaveModal(true)}
              className="flex items-center gap-1.5 px-3 py-2 bg-[#0F2444] text-white text-xs font-bold rounded-lg shadow-sm hover:bg-[#0b1a32] transition"
            >
              <Plus className="w-3.5 h-3.5" />
              Apply for Leave
            </button>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[11px]">
                    <th className="py-3 px-4">Application No.</th>
                    <th className="py-3 px-4">Staff Member</th>
                    <th className="py-3 px-4">Leave Category</th>
                    <th className="py-3 px-4">Dates & Duration</th>
                    <th className="py-3 px-4">Handover Officer</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {leaves.map(lv => (
                    <tr key={lv.id} className="hover:bg-slate-50/70 transition">
                      <td className="py-3 px-4 font-mono font-bold text-[#0F2444]">{lv.application_number}</td>
                      <td className="py-3 px-4">
                        <p className="font-bold text-slate-900">{lv.staff_name}</p>
                        <p className="text-[10px] text-slate-400">{lv.staff_number}</p>
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-700 capitalize">
                        {lv.leave_type} Leave
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-800">{lv.start_date} to {lv.end_date}</p>
                        <p className="text-[10px] text-slate-400 font-bold">{lv.total_days} working days</p>
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        {lv.handover_to_staff_name || 'None'}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            lv.status === 'hr_approved'
                              ? 'bg-emerald-100 text-emerald-800'
                              : lv.status === 'supervisor_recommended'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {lv.status.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                        {/* Separation of duties: User cannot approve their own leave */}
                        {lv.staff_id !== user?.id && lv.status === 'submitted' && (
                          <button
                            onClick={() => handleProcessLeave(lv.id, 'supervisor_recommend')}
                            className="px-2 py-1 bg-amber-600 text-white font-bold rounded text-[10px] hover:bg-amber-700"
                          >
                            Recommend
                          </button>
                        )}
                        {lv.staff_id !== user?.id && isHrAdmin && lv.status === 'supervisor_recommended' && (
                          <button
                            onClick={() => handleProcessLeave(lv.id, 'hr_approve')}
                            className="px-2 py-1 bg-emerald-600 text-white font-bold rounded text-[10px] hover:bg-emerald-700"
                          >
                            Approve
                          </button>
                        )}
                        {lv.staff_id !== user?.id && (lv.status === 'submitted' || lv.status === 'supervisor_recommended') && (
                          <button
                            onClick={() => handleProcessLeave(lv.id, 'supervisor_reject')}
                            className="px-2 py-1 bg-rose-100 text-rose-700 font-bold rounded text-[10px] hover:bg-rose-200"
                          >
                            Reject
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

      {/* TAB 6: PERFORMANCE APPRAISALS */}
      {activeTab === 'appraisals' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-900">Staff Performance Appraisal System (PAS)</h3>
              <p className="text-xs text-slate-500">
                FY 2024/2025 Staff Appraisals, Self-Evaluations, Supervisor Ratings, and CECM Ministerial Endorsements.
              </p>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[11px]">
                    <th className="py-3 px-4">Appraisal No.</th>
                    <th className="py-3 px-4">Officer & Job Title</th>
                    <th className="py-3 px-4">Cycle Year</th>
                    <th className="py-3 px-4">Self Rating</th>
                    <th className="py-3 px-4">Supervisor Score</th>
                    <th className="py-3 px-4">Grade</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {appraisals.map(pas => (
                    <tr key={pas.id} className="hover:bg-slate-50/70 transition">
                      <td className="py-3 px-4 font-mono font-bold text-[#0F2444]">{pas.appraisal_number}</td>
                      <td className="py-3 px-4">
                        <p className="font-bold text-slate-900">{pas.staff_name}</p>
                        <p className="text-[10px] text-slate-400">{pas.job_title} ({pas.job_group})</p>
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-700">{pas.cycle_year}</td>
                      <td className="py-3 px-4 font-bold text-slate-800">
                        {pas.employee_self_score ? `${pas.employee_self_score}%` : '—'}
                      </td>
                      <td className="py-3 px-4 font-bold text-slate-800">
                        {pas.supervisor_score ? `${pas.supervisor_score}%` : '—'}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {pas.performance_rating_grade ? (
                          <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded font-bold text-[10px]">
                            {pas.performance_rating_grade}
                          </span>
                        ) : (
                          <span className="text-slate-400 italic">Pending</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-100 text-slate-700">
                          {pas.status.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                        {pas.status === 'submitted_by_staff' && pas.staff_id !== user?.id && (
                          <button
                            onClick={() => {
                              setReviewingAppraisal(pas);
                              setAppraisalReviewForm({
                                supervisor_score: 85,
                                supervisor_comments: '',
                                identified_training_needs: '',
                              });
                            }}
                            className="px-2.5 py-1 bg-[#0F2444] text-white font-bold rounded text-[11px] hover:bg-[#0b1a32]"
                          >
                            Review & Score
                          </button>
                        )}
                        {pas.status === 'supervisor_reviewed' && isHrAdmin && (
                          <button
                            onClick={async () => {
                              await api.finalizeAppraisalByHr(pas.id, 'CECM / Director HR Endorsement recorded.');
                              loadData();
                            }}
                            className="px-2.5 py-1 bg-emerald-700 text-white font-bold rounded text-[11px] hover:bg-emerald-800"
                          >
                            Finalize HR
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

      {/* TAB 7: TRAINING & CAPACITY DEVELOPMENT */}
      {activeTab === 'training' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-900">Staff Training & Capacity Development</h3>
              <p className="text-xs text-slate-500">
                Institutional programmes, training providers (KSG, ICPAK, EBK), and linked vote-head expenditures.
              </p>
            </div>
            {isHrAdmin && (
              <button
                onClick={() => setShowAddTrainingModal(true)}
                className="flex items-center gap-1.5 px-3 py-2 bg-[#0F2444] text-white text-xs font-bold rounded-lg shadow-sm hover:bg-[#0b1a32] transition"
              >
                <Plus className="w-3.5 h-3.5" />
                Schedule Programme
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {trainings.map(t => {
              const participants = JSON.parse(t.participants_list || '[]');
              return (
                <div key={t.id} className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-3">
                  <div className="flex items-start justify-between">
                    <div>
                      <span className="font-mono text-xs font-bold text-[#0F2444]">{t.training_code}</span>
                      <h4 className="font-bold text-slate-900 text-sm mt-0.5">{t.title}</h4>
                      <p className="text-xs text-slate-500 font-medium">{t.institution_provider}</p>
                    </div>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-blue-100 text-blue-800">
                      {t.status}
                    </span>
                  </div>

                  <p className="text-xs text-slate-600 line-clamp-2">{t.description}</p>

                  <div className="grid grid-cols-2 gap-2 py-2 border-y border-slate-100 text-xs">
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase">Dates & Duration</span>
                      <p className="font-semibold text-slate-800">{t.start_date} ({t.duration_days} days)</p>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase">Approved Budget Cost</span>
                      <p className="font-bold text-[#0F2444]">{formatKES(t.approved_budget_cost)}</p>
                    </div>
                  </div>

                  <div>
                    <span className="text-[11px] font-bold text-slate-700">Enrolled Participants ({participants.length}):</span>
                    <div className="flex flex-wrap gap-1.5 mt-1.5">
                      {participants.map((p: any, idx: number) => (
                        <span key={idx} className="px-2 py-0.5 bg-slate-100 border border-slate-200 text-slate-700 rounded text-[10px] font-medium">
                          {p.staff_name} ({p.staff_number})
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 8: RESTRICTED PAYROLL & RECONCILIATION */}
      {activeTab === 'payroll' && canViewPayroll && (
        <div className="space-y-6">
          <div className="bg-[#071E10] text-slate-100 p-4 rounded-xl text-xs flex flex-wrap items-center justify-between gap-3 border border-[#14532D]">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#D4A72C] shrink-0" />
              <span>
                <strong>Confidential Payroll Administration:</strong> Access restricted to Governor, Deputy Governor, CECM Finance, Chief Officer Finance, Director HRM, and Internal Auditor.
              </span>
            </div>
            <button
              type="button"
              onClick={async () => {
                setLoadingIntegrityAudit(true);
                try {
                  const [dupRes, recRes] = await Promise.all([
                    api.getDuplicateEmployees().catch(() => null),
                    api.getPayrollReconciliation().catch(() => null),
                  ]);
                  setDuplicateReport(dupRes);
                  setReconciliationSummary(recRes);
                } finally {
                  setLoadingIntegrityAudit(false);
                }
              }}
              disabled={loadingIntegrityAudit}
              className="px-3 py-1.5 bg-[#D4A72C] hover:bg-[#B88E1C] text-[#071E10] font-bold rounded-lg flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingIntegrityAudit ? 'animate-spin' : ''}`} />
              <span>{loadingIntegrityAudit ? 'Scanning...' : 'Run Duplicate & Reconciliation Audit'}</span>
            </button>
          </div>

          {/* DUPLICATE EMPLOYEE DETECTION & PAYROLL RECONCILIATION SUMMARY */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <h4 className="font-bold text-slate-900 text-sm">Duplicate Employee Detection & Payroll Reconciliation</h4>
                <p className="text-xs text-slate-500">
                  Live cross-check across National IDs, staff payroll numbers, phones, official emails, and DOB matches.
                </p>
              </div>
              {duplicateReport && (
                <span className="text-[11px] font-mono text-slate-500">
                  Scanned: {new Date(duplicateReport.scannedAt).toLocaleString()}
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                <span className="text-[11px] text-slate-500 uppercase font-semibold">Active Staff Scanned</span>
                <p className="text-lg font-bold font-mono text-slate-900 mt-1 tabular-nums">
                  {duplicateReport?.totalActiveStaffScanned ?? reconciliationSummary?.activeStaffCount ?? 0}
                </p>
              </div>
              <div className={`p-3 rounded-lg border ${(duplicateReport?.duplicateGroupsCount ?? 0) > 0 ? 'bg-rose-50 border-rose-200' : 'bg-emerald-50 border-emerald-200'}`}>
                <span className="text-[11px] text-slate-600 uppercase font-semibold">Duplicate Match Groups</span>
                <p className={`text-lg font-bold font-mono mt-1 tabular-nums ${(duplicateReport?.duplicateGroupsCount ?? 0) > 0 ? 'text-rose-800' : 'text-emerald-800'}`}>
                  {duplicateReport?.duplicateGroupsCount ?? 0}
                </p>
                <span className="text-[10px] text-slate-500">
                  Critical ID/Staff# Matches: {duplicateReport?.criticalMatchesCount ?? 0}
                </span>
              </div>
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                <span className="text-[11px] text-slate-500 uppercase font-semibold">Verified Net Disbursed</span>
                <p className="text-lg font-bold font-mono text-emerald-800 mt-1 tabular-nums">
                  {formatKES(reconciliationSummary?.verifiedNetAmount ?? 0)}
                </p>
                <span className="text-[10px] text-slate-500">
                  {reconciliationSummary?.verifiedCount ?? 0} of {reconciliationSummary?.totalPaymentRecords ?? 0} payments reconciled
                </span>
              </div>
              <div className={`p-3 rounded-lg border ${(reconciliationSummary?.openRiskAmount ?? 0) > 0 || (reconciliationSummary?.unverifiedCount ?? 0) > 0 ? 'bg-amber-50 border-amber-200' : 'bg-slate-50 border-slate-200'}`}>
                <span className="text-[11px] text-slate-600 uppercase font-semibold">Unverified & Risk Exposure</span>
                <p className="text-lg font-bold font-mono text-amber-900 mt-1 tabular-nums">
                  {formatKES((reconciliationSummary?.unverifiedNetAmount ?? 0) + (reconciliationSummary?.openRiskAmount ?? 0))}
                </p>
                <span className="text-[10px] text-slate-600">
                  {reconciliationSummary?.unverifiedCount ?? 0} unverified · {reconciliationSummary?.openIntegrityExceptions ?? 0} open flags
                </span>
              </div>
            </div>

            {duplicateReport && duplicateReport.groups.length > 0 ? (
              <div className="space-y-2.5">
                <p className="text-xs font-bold text-rose-800">
                  Detected Duplicate Personnel Clusters ({duplicateReport.groups.length})
                </p>
                <div className="space-y-2">
                  {duplicateReport.groups.map(grp => (
                    <div key={grp.id} className="p-3 rounded-lg border border-rose-200 bg-rose-50/40 text-xs space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-rose-900 uppercase font-mono">
                          {grp.matchType.replace(/_/g, ' ')}: {grp.matchValue}
                        </span>
                        <span className="text-[10px] font-bold uppercase text-rose-700">
                          {grp.severity} severity · {grp.records.length} records
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {grp.records.map(r => (
                          <div key={r.id} className="p-2 bg-white rounded border border-rose-100 flex items-center justify-between">
                            <div>
                              <p className="font-semibold text-slate-900">{r.full_name}</p>
                              <p className="text-[10px] font-mono text-slate-500">
                                {r.staff_number} · ID: {r.national_id}
                              </p>
                            </div>
                            <span className="text-[10px] text-slate-600 font-medium">{r.docket_name || r.docket_id}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="p-3 rounded-lg bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-900 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>
                  Zero duplicate National IDs, staff numbers, phone numbers, official emails, or name+DOB overlaps detected across active staff.
                </span>
              </div>
            )}
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h4 className="font-bold text-slate-900 text-sm">Monthly Payroll Periods & Verification Status</h4>
                <p className="text-xs text-slate-500">Reconciled against verified active establishment.</p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[11px]">
                    <th className="py-3 px-4">Period</th>
                    <th className="py-3 px-4">Financial Year</th>
                    <th className="py-3 px-4">Active Headcount</th>
                    <th className="py-3 px-4">Total Gross Pay</th>
                    <th className="py-3 px-4">Employer Contributions</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {payrolls.map(pay => (
                    <tr key={pay.id} className="hover:bg-slate-50/70 transition">
                      <td className="py-3 px-4 font-bold text-slate-900">{pay.period_label}</td>
                      <td className="py-3 px-4 text-slate-600">{pay.financial_year}</td>
                      <td className="py-3 px-4 font-mono font-bold text-[#0F2444]">{pay.active_headcount} staff</td>
                      <td className="py-3 px-4 font-bold text-slate-900">{formatKES(pay.total_gross_pay)}</td>
                      <td className="py-3 px-4 text-slate-600">{formatKES(pay.total_employer_contributions)}</td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            pay.status === 'authorized'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {pay.status.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        {pay.status === 'under_verification' && (
                          <button
                            onClick={() => handleAuthorizePayroll(pay.id)}
                            className="px-2.5 py-1 bg-emerald-600 text-white font-bold rounded text-[11px] hover:bg-emerald-700"
                          >
                            Authorize
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* INDIVIDUAL EMPLOYEE SALARY DISBURSALS & RECONCILIATION TABLE */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden space-y-4">
            <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                  <DollarSign className="w-4 h-4 text-emerald-600" />
                  <span>Employee Payment-Status & Bank Reconciliation Register</span>
                </h4>
                <p className="text-xs text-slate-500">
                  Authoritative bank remittance records, voucher references, and statutory audit verification.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Search */}
                <div className="relative min-w-[200px]">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                  <input
                    type="text"
                    placeholder="Search staff, voucher, bank..."
                    value={paymentSearch}
                    onChange={e => setPaymentSearch(e.target.value)}
                    className="w-full pl-8 pr-2.5 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#0F2444]"
                  />
                </div>

                {/* Period Filter */}
                <select
                  value={paymentPeriodFilter}
                  onChange={e => setPaymentPeriodFilter(e.target.value)}
                  className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white text-slate-700 font-medium"
                >
                  <option value="all">All Payroll Periods</option>
                  {payrolls.map(p => (
                    <option key={p.period_label} value={p.period_label}>
                      {p.period_label}
                    </option>
                  ))}
                </select>

                {/* Status Filter */}
                <select
                  value={paymentStatusFilter}
                  onChange={e => setPaymentStatusFilter(e.target.value)}
                  className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white text-slate-700 font-medium"
                >
                  <option value="all">All Disbursal Statuses</option>
                  <option value="processed">Processed (Paid)</option>
                  <option value="pending">Pending Remittance</option>
                  <option value="requires_verification">Requires Verification</option>
                  <option value="failed">Failed Remittance</option>
                </select>

                {/* Verification Filter */}
                <select
                  value={paymentVerificationFilter}
                  onChange={e => setPaymentVerificationFilter(e.target.value)}
                  className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white text-slate-700 font-medium"
                >
                  <option value="all">All Verification</option>
                  <option value="verified">Verified Records</option>
                  <option value="unverified">Unverified Records</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[11px]">
                    <th className="py-3 px-4">Staff No.</th>
                    <th className="py-3 px-4">Employee Legal Name</th>
                    <th className="py-3 px-4">Portfolio / Docket</th>
                    <th className="py-3 px-4">Period</th>
                    <th className="py-3 px-4">Voucher / EFT Ref</th>
                    <th className="py-3 px-4">Bank & Account</th>
                    <th className="py-3 px-4 text-right">Net Disbursed</th>
                    <th className="py-3 px-4">Payment Status</th>
                    <th className="py-3 px-4">Audit Status</th>
                    <th className="py-3 px-4 text-right">Verification</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loadingPayments ? (
                    <tr>
                      <td colSpan={10} className="py-8 text-center text-slate-400">
                        <Clock className="w-5 h-5 animate-spin mx-auto mb-1 text-slate-400" />
                        Loading payment reconciliation records...
                      </td>
                    </tr>
                  ) : paymentRecords.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="py-8 text-center text-slate-400">
                        No employee payment records found matching the active filter criteria.
                      </td>
                    </tr>
                  ) : (
                    paymentRecords.map(pm => (
                      <tr key={pm.id} className="hover:bg-slate-50/70 transition">
                        <td className="py-3 px-4 font-mono font-bold text-[#0F2444] whitespace-nowrap">
                          {pm.staff_number}
                        </td>
                        <td className="py-3 px-4 font-semibold text-slate-900 whitespace-nowrap">
                          {pm.employee_name}
                        </td>
                        <td className="py-3 px-4 text-slate-600">
                          {pm.docket_name || pm.docket_name_resolved || pm.docket_id}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap font-medium text-slate-700">
                          {pm.payroll_period}
                        </td>
                        <td className="py-3 px-4 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                          {pm.payroll_reference}
                        </td>
                        <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                          <p className="font-semibold text-slate-800">{pm.bank_name || 'Kenya Commercial Bank'}</p>
                          <p className="font-mono text-[10px] text-slate-400">{pm.account_number_masked || '**** **** 1092'}</p>
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                          {formatKES(pm.net_amount)}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                              pm.payment_status === 'processed'
                                ? 'bg-emerald-100 text-emerald-800'
                                : pm.payment_status === 'pending'
                                ? 'bg-amber-100 text-amber-800'
                                : pm.payment_status === 'requires_verification'
                                ? 'bg-purple-100 text-purple-800'
                                : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {pm.payment_status.replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-semibold flex items-center gap-1 w-fit ${
                              pm.verification_status === 'verified'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-slate-100 text-slate-600 border border-slate-200'
                            }`}
                          >
                            {pm.verification_status === 'verified' ? (
                              <>
                                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                Verified
                              </>
                            ) : (
                              <>
                                <AlertTriangle className="w-3 h-3 text-amber-500" />
                                Unverified
                              </>
                            )}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          {pm.verification_status !== 'verified' ? (
                            <button
                              onClick={() => handleVerifyPayment(pm.id)}
                              className="px-2.5 py-1 bg-[#0F2444] text-white rounded text-[11px] font-bold hover:bg-[#183B70] flex items-center gap-1 ml-auto shadow-xs"
                            >
                              <ShieldCheck className="w-3 h-3 text-[#C5A059]" />
                              <span>Verify</span>
                            </button>
                          ) : (
                            <span className="text-[11px] font-mono text-emerald-700 font-semibold">
                              ✓ Reconciled
                            </span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 9: AUDIT REPORTS & EXPORTS */}
      {activeTab === 'reports' && (
        <div className="space-y-6">
          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-4">
            <h3 className="font-bold text-slate-900 text-base">County Workforce Reports & Statutory Extracts</h3>
            <p className="text-xs text-slate-500">
              Download verified database reports for the County Public Service Board, County Assembly Oversight Committee, and Salaries & Remuneration Commission (SRC).
            </p>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
              <div className="p-4 border border-slate-200 rounded-xl bg-slate-50 space-y-2">
                <Users className="w-6 h-6 text-[#0F2444]" />
                <h4 className="font-bold text-slate-900 text-sm">Full Staff Register</h4>
                <p className="text-xs text-slate-500">Complete listing of registered staff across all 10 county dockets.</p>
                <button
                  onClick={exportStaffCsv}
                  className="w-full flex items-center justify-center gap-2 py-2 bg-white border border-slate-200 text-slate-700 text-xs font-bold rounded-lg hover:bg-slate-100 transition"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download Staff CSV
                </button>
              </div>

              <div className="p-4 border border-slate-200 rounded-xl bg-slate-50 space-y-2">
                <Building2 className="w-6 h-6 text-[#0F2444]" />
                <h4 className="font-bold text-slate-900 text-sm">Establishment & Vacancies</h4>
                <p className="text-xs text-slate-500">Approved headcount cap vs occupied positions and current vacancies.</p>
                <button
                  onClick={exportStaffCsv}
                  className="w-full flex items-center justify-center gap-2 py-2 bg-white border border-slate-200 text-slate-700 text-xs font-bold rounded-lg hover:bg-slate-100 transition"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download Establishment CSV
                </button>
              </div>

              <div className="p-4 border border-slate-200 rounded-xl bg-slate-50 space-y-2">
                <Calendar className="w-6 h-6 text-[#0F2444]" />
                <h4 className="font-bold text-slate-900 text-sm">Leave Utilization Summary</h4>
                <p className="text-xs text-slate-500">Annual, sick, and study leave utilization records by department.</p>
                <button
                  onClick={exportStaffCsv}
                  className="w-full flex items-center justify-center gap-2 py-2 bg-white border border-slate-200 text-slate-700 text-xs font-bold rounded-lg hover:bg-slate-100 transition"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download Leaves CSV
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* STAFF PROFILE DRAWER / MODAL */}
      {selectedStaff && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-200 p-6 space-y-5">
            <div className="flex items-start justify-between border-b border-slate-100 pb-4">
              <div>
                <span className="font-mono text-xs font-semibold text-[#C88A2C] tabular-nums">{selectedStaff.staff_number}</span>
                <h3 className="text-xl font-semibold text-slate-900">{selectedStaff.full_name}</h3>
                <p className="text-xs text-slate-500">{selectedStaff.job_title} · {selectedStaff.docket_name || selectedStaff.docket_id}</p>
              </div>
              <button
                onClick={() => setSelectedStaff(null)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs bg-slate-50 p-3 rounded-xl border border-slate-100">
              <div>
                <span className="text-slate-400">National ID</span>
                <p className="font-bold text-slate-900">{selectedStaff.national_id}</p>
              </div>
              <div>
                <span className="text-slate-400">Job Group</span>
                <p className="font-bold text-slate-900">{selectedStaff.job_group}</p>
              </div>
              <div>
                <span className="text-slate-400">Duty Station</span>
                <p className="font-bold text-slate-900">{selectedStaff.duty_station}</p>
              </div>
              <div>
                <span className="text-slate-400">Sub-County</span>
                <p className="font-bold text-slate-900">{selectedStaff.sub_county}</p>
              </div>
            </div>

            <div className="space-y-3 text-xs">
              <h4 className="font-bold text-slate-900 uppercase tracking-wider text-[11px]">Official Employment Details</h4>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className="text-slate-400">Terms of Employment</span>
                  <p className="font-semibold text-slate-800 capitalize">{selectedStaff.employment_type.replace('_', ' ')}</p>
                </div>
                <div>
                  <span className="text-slate-400">Date of Appointment</span>
                  <p className="font-semibold text-slate-800">{selectedStaff.date_of_appointment}</p>
                </div>
                <div>
                  <span className="text-slate-400">Reporting Officer / Supervisor</span>
                  <p className="font-semibold text-slate-800">{selectedStaff.supervisor_name || 'Departmental Head'}</p>
                </div>
                <div>
                  <span className="text-slate-400">Official Work Email</span>
                  <p className="font-semibold text-slate-800">{selectedStaff.official_email}</p>
                </div>
              </div>

              {/* Qualifications */}
              <div className="pt-2">
                <span className="font-bold text-slate-800 block mb-1">Academic & Professional Qualifications:</span>
                <ul className="list-disc list-inside space-y-0.5 text-slate-600">
                  {JSON.parse(selectedStaff.qualifications || '[]').map((q: string, idx: number) => (
                    <li key={idx}>{q}</li>
                  ))}
                </ul>
              </div>

              {/* Documents */}
              <div className="pt-2 border-t border-slate-100">
                <span className="font-bold text-slate-800 block mb-2">Attached Personnel Documents ({staffDocs.length}):</span>
                {staffDocs.length === 0 ? (
                  <p className="text-slate-400 italic">No digital documents attached to this personnel file.</p>
                ) : (
                  <div className="space-y-1.5">
                    {staffDocs.map(doc => (
                      <div key={doc.id} className="flex items-center justify-between p-2 bg-slate-50 border border-slate-200 rounded-lg">
                        <div className="flex items-center gap-2">
                          <FileText className="w-4 h-4 text-[#0F2444]" />
                          <div>
                            <p className="font-semibold text-slate-900">{doc.document_title}</p>
                            <p className="text-[10px] text-slate-400">{doc.document_reference || doc.document_type} · {doc.file_size_kb} KB</p>
                          </div>
                        </div>
                        <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 text-[10px] font-bold rounded">
                          Verified
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="flex justify-end pt-3 border-t border-slate-100">
              <button
                onClick={() => setSelectedStaff(null)}
                className="px-4 py-2 bg-slate-100 text-slate-700 text-xs font-bold rounded-lg hover:bg-slate-200 transition"
              >
                Close Profile
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: REGISTER NEW STAFF */}
      {showAddStaffModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-200 p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <UserPlus className="w-5 h-5 text-[#0F2444]" />
                <h3 className="font-bold text-slate-900 text-base">Register New County Staff Member</h3>
              </div>
              <button onClick={() => setShowAddStaffModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateStaff} className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Staff Payroll Number *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. EMC/WECC/072"
                    value={staffForm.staff_number}
                    onChange={e => setStaffForm({ ...staffForm, staff_number: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono focus:outline-none focus:ring-1 focus:ring-[#0F2444]"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-bold mb-1">National ID / Passport *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. 29104821"
                    value={staffForm.national_id}
                    onChange={e => setStaffForm({ ...staffForm, national_id: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#0F2444]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">First Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Kipchumba"
                    value={staffForm.first_name}
                    onChange={e => setStaffForm({ ...staffForm, first_name: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#0F2444]"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Last Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Bett"
                    value={staffForm.last_name}
                    onChange={e => setStaffForm({ ...staffForm, last_name: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#0F2444]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Official Job Title *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Public Health Officer"
                    value={staffForm.job_title}
                    onChange={e => setStaffForm({ ...staffForm, job_title: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#0F2444]"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Docket (Portfolio) *</label>
                  <select
                    value={staffForm.docket_id}
                    onChange={e => setStaffForm({ ...staffForm, docket_id: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    {dockets.map(d => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Job Group *</label>
                  <input
                    type="text"
                    required
                    value={staffForm.job_group}
                    onChange={e => setStaffForm({ ...staffForm, job_group: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Employment Type *</label>
                  <select
                    value={staffForm.employment_type}
                    onChange={e => setStaffForm({ ...staffForm, employment_type: e.target.value as any })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="permanent_pensionable">Permanent & Pensionable (P&P)</option>
                    <option value="contractual">Contractual</option>
                    <option value="casual">Casual Staff</option>
                    <option value="intern_attache">Intern / Attaché</option>
                    <option value="seconded">Seconded</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Sub-County *</label>
                  <select
                    value={staffForm.sub_county}
                    onChange={e => setStaffForm({ ...staffForm, sub_county: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="County HQ - Iten">County HQ - Iten</option>
                    <option value="Keiyo North">Keiyo North</option>
                    <option value="Keiyo South">Keiyo South</option>
                    <option value="Marakwet East">Marakwet East</option>
                    <option value="Marakwet West">Marakwet West</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Official Work Email *</label>
                  <input
                    type="email"
                    required
                    placeholder="first.last@elgeyomarakwet.go.ke"
                    value={staffForm.official_email}
                    onChange={e => setStaffForm({ ...staffForm, official_email: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Phone Number</label>
                  <input
                    type="tel"
                    placeholder="+254 700 000 000"
                    value={staffForm.phone_number}
                    onChange={e => setStaffForm({ ...staffForm, phone_number: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Duty Station *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Iten Referral Hospital"
                    value={staffForm.duty_station}
                    onChange={e => setStaffForm({ ...staffForm, duty_station: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Basic Monthly Pay (KES)</label>
                  <input
                    type="number"
                    placeholder="Auto-calculated if blank"
                    value={staffForm.basic_salary}
                    onChange={e => setStaffForm({ ...staffForm, basic_salary: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Salary Bank</label>
                  <select
                    value={staffForm.bank_name}
                    onChange={e => setStaffForm({ ...staffForm, bank_name: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="Kenya Commercial Bank (KCB)">Kenya Commercial Bank (KCB)</option>
                    <option value="Co-operative Bank of Kenya">Co-operative Bank of Kenya</option>
                    <option value="Equity Bank Kenya">Equity Bank Kenya</option>
                    <option value="Absa Bank Kenya">Absa Bank Kenya</option>
                    <option value="Stanbic Bank Kenya">Stanbic Bank Kenya</option>
                    <option value="National Bank of Kenya">National Bank of Kenya</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">Qualifications (One per line)</label>
                <textarea
                  rows={2}
                  placeholder="e.g. BSc Environmental Health (Moi University)&#10;Registered with Public Health Officers Council"
                  value={staffForm.qualifications}
                  onChange={e => setStaffForm({ ...staffForm, qualifications: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    const rnd = Math.floor(100 + Math.random() * 900);
                    const docketCode = staffForm.docket_id.replace(/-/g, '').slice(0, 4).toUpperCase();
                    const first = staffForm.first_name.trim().toLowerCase() || 'worker';
                    const last = staffForm.last_name.trim().toLowerCase() || 'staff';
                    setStaffForm({
                      ...staffForm,
                      staff_number: `EMC/${docketCode}/${rnd}`,
                      official_email: `${first}.${last}@elgeyomarakwet.go.ke`
                    });
                  }}
                  className="text-xs text-[#0F2444] font-semibold hover:underline flex items-center gap-1"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#C88A2C]" />
                  Auto-generate Payroll No. & Email
                </button>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAddStaffModal(false)}
                    className="px-4 py-2 border border-slate-200 text-slate-700 rounded-lg font-bold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-[#0F2444] text-white font-bold rounded-lg shadow-sm hover:bg-[#0b1a32]"
                  >
                    Save Staff Record
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: BATCH REGISTER & CSV IMPORT */}
      {showBulkModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-200 p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="w-5 h-5 text-[#0F2444]" />
                <div>
                  <h3 className="font-bold text-slate-900 text-base">Bulk County Workforce Registration</h3>
                  <p className="text-xs text-slate-500">Register multiple county workers into the central staff directory across all 10 dockets.</p>
                </div>
              </div>
              <button onClick={() => setShowBulkModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Quick Action Banner */}
            <div className="bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-200 p-4 rounded-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
              <div>
                <p className="font-bold text-slate-900 text-xs">Official Elgeyo-Marakwet Workforce Roster (39 Staff Members)</p>
                <p className="text-[11px] text-slate-600">Pre-verified official roster spanning Executive leadership, Health, Roads, Water, Finance, Agriculture, TVET, Cooperatives, Lands, and Sports dockets.</p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await handleOnboardRoster();
                  setShowBulkModal(false);
                }}
                disabled={onboardLoading}
                className="shrink-0 flex items-center gap-2 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-lg shadow-xs transition disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5 text-emerald-200" />
                {onboardLoading ? 'Onboarding...' : 'Onboard Official Roster Now'}
              </button>
            </div>

            <form onSubmit={handleBulkRegister} className="space-y-4 text-xs">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="font-bold text-slate-800">
                    Paste Personnel Records (CSV or JSON format)
                  </label>
                  <button
                    type="button"
                    onClick={handleLoadSampleCsv}
                    className="text-xs text-[#0F2444] font-bold hover:underline flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3 text-[#C88A2C]" />
                    Load Sample CSV Template
                  </button>
                </div>
                <textarea
                  rows={8}
                  required
                  placeholder={`first_name,last_name,staff_number,national_id,job_title,docket_id,job_group,sub_county,duty_station,official_email\nJane,Chesire,EMC/HRM/001,24891023,Director of HR,public-service-ict,CPSB 03,County HQ - Iten,Iten HQ,hr.director@elgeyomarakwet.go.ke\nPatrick,Bett,EMC/MED/008,26451298,Medical Superintendent,health-services,CPSB 04,County HQ - Iten,Iten Referral Hospital,med.bett@elgeyomarakwet.go.ke`}
                  value={bulkInputText}
                  onChange={e => setBulkInputText(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono text-[11px] focus:outline-none focus:ring-1 focus:ring-[#0F2444]"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Supported columns: <code>first_name</code>, <code>last_name</code>, <code>staff_number</code>, <code>national_id</code>, <code>job_title</code>, <code>docket_id</code>, <code>job_group</code>, <code>sub_county</code>, <code>duty_station</code>, <code>official_email</code>. Missing fields are automatically populated with county defaults.
                </p>
              </div>

              {/* Status and Feedback */}
              {bulkResult && (
                <div className={`p-3 rounded-xl border text-xs ${bulkResult.errors.length > 0 ? 'bg-amber-50 border-amber-200 text-amber-900' : 'bg-emerald-50 border-emerald-200 text-emerald-900'}`}>
                  <p className="font-bold">
                    Batch Result: {bulkResult.registered} newly registered, {bulkResult.updated} updated, {bulkResult.skipped} skipped (Total: {bulkResult.total}).
                  </p>
                  {bulkResult.errors.length > 0 && (
                    <ul className="list-disc list-inside mt-1.5 space-y-0.5 text-[11px] text-amber-800">
                      {bulkResult.errors.slice(0, 5).map((err, i) => (
                        <li key={i}>{err}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowBulkModal(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-700 rounded-lg font-bold"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={bulkLoading}
                  className="flex items-center gap-2 px-4 py-2 bg-[#0F2444] text-white font-bold rounded-lg shadow-sm hover:bg-[#0b1a32] disabled:opacity-50"
                >
                  <Upload className="w-4 h-4 text-[#C88A2C]" />
                  {bulkLoading ? 'Processing Batch...' : 'Register Worker Batch'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: APPLY FOR LEAVE */}
      {showApplyLeaveModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Calendar className="w-5 h-5 text-[#0F2444]" />
                <h3 className="font-bold text-slate-900 text-base">Submit Leave Application</h3>
              </div>
              <button onClick={() => setShowApplyLeaveModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleApplyLeave} className="space-y-4 text-xs">
              <div>
                <label className="block text-slate-700 font-bold mb-1">Applying Staff Member *</label>
                <select
                  required
                  value={leaveForm.staff_id}
                  onChange={e => setLeaveForm({ ...leaveForm, staff_id: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="">Select staff member...</option>
                  {staffList.map(s => (
                    <option key={s.id} value={s.id}>
                      {s.full_name} ({s.staff_number}) — {s.job_title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">Leave Category *</label>
                <select
                  value={leaveForm.leave_type}
                  onChange={e => setLeaveForm({ ...leaveForm, leave_type: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="annual">Annual Leave</option>
                  <option value="sick">Sick Leave</option>
                  <option value="maternity">Maternity Leave</option>
                  <option value="paternity">Paternity Leave</option>
                  <option value="compassionate">Compassionate Leave</option>
                  <option value="study">Study Leave</option>
                  <option value="unpaid">Unpaid Leave</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Start Date *</label>
                  <input
                    type="date"
                    required
                    value={leaveForm.start_date}
                    onChange={e => setLeaveForm({ ...leaveForm, start_date: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-bold mb-1">End Date *</label>
                  <input
                    type="date"
                    required
                    value={leaveForm.end_date}
                    onChange={e => setLeaveForm({ ...leaveForm, end_date: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">Duty Handover Officer Name</label>
                <input
                  type="text"
                  placeholder="e.g. Brenda Cherono"
                  value={leaveForm.handover_to_staff_name}
                  onChange={e => setLeaveForm({ ...leaveForm, handover_to_staff_name: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">Reason / Notes *</label>
                <textarea
                  rows={2}
                  required
                  placeholder="State justification..."
                  value={leaveForm.reason}
                  onChange={e => setLeaveForm({ ...leaveForm, reason: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowApplyLeaveModal(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-700 rounded-lg font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#0F2444] text-white font-bold rounded-lg shadow-sm hover:bg-[#0b1a32]"
                >
                  Submit Application
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ADD RECRUITMENT REQUISITION */}
      {showAddRequisitionModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Briefcase className="w-5 h-5 text-[#0F2444]" />
                <h3 className="font-bold text-slate-900 text-base">New Vacancy Recruitment Requisition</h3>
              </div>
              <button onClick={() => setShowAddRequisitionModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateRequisition} className="space-y-4 text-xs">
              <div>
                <label className="block text-slate-700 font-bold mb-1">Position Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Senior Registered Nurse"
                  value={reqForm.position_title}
                  onChange={e => setReqForm({ ...reqForm, position_title: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Docket *</label>
                  <select
                    value={reqForm.docket_id}
                    onChange={e => setReqForm({ ...reqForm, docket_id: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    {dockets.map(d => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Job Group *</label>
                  <input
                    type="text"
                    required
                    value={reqForm.job_group}
                    onChange={e => setReqForm({ ...reqForm, job_group: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Vacancies *</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={reqForm.number_of_vacancies}
                    onChange={e => setReqForm({ ...reqForm, number_of_vacancies: parseInt(e.target.value, 10) || 1 })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Duty Station *</label>
                  <input
                    type="text"
                    required
                    value={reqForm.duty_station}
                    onChange={e => setReqForm({ ...reqForm, duty_station: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">Operational Justification *</label>
                <textarea
                  rows={2}
                  required
                  placeholder="Explain operational necessity..."
                  value={reqForm.justification}
                  onChange={e => setReqForm({ ...reqForm, justification: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAddRequisitionModal(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-700 rounded-lg font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#0F2444] text-white font-bold rounded-lg shadow-sm hover:bg-[#0b1a32]"
                >
                  Submit Requisition
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ADD ESTABLISHMENT POSITION */}
      {showAddEstablishmentModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Building2 className="w-5 h-5 text-[#0F2444]" />
                <h3 className="font-bold text-slate-900 text-base">Authorize New Establishment Position</h3>
              </div>
              <button onClick={() => setShowAddEstablishmentModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateEstablishment} className="space-y-4 text-xs">
              <div>
                <label className="block text-slate-700 font-bold mb-1">Position Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Chief Accountant"
                  value={estForm.position_title}
                  onChange={e => setEstForm({ ...estForm, position_title: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Docket *</label>
                  <select
                    value={estForm.docket_id}
                    onChange={e => setEstForm({ ...estForm, docket_id: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    {dockets.map(d => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Job Group *</label>
                  <input
                    type="text"
                    required
                    value={estForm.job_group}
                    onChange={e => setEstForm({ ...estForm, job_group: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Approved Establishment Cap *</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={estForm.approved_establishment}
                    onChange={e => setEstForm({ ...estForm, approved_establishment: parseInt(e.target.value, 10) || 1 })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Current Filled Positions</label>
                  <input
                    type="number"
                    min={0}
                    value={estForm.filled_positions}
                    onChange={e => setEstForm({ ...estForm, filled_positions: parseInt(e.target.value, 10) || 0 })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">Minimum Qualifications</label>
                <input
                  type="text"
                  placeholder="e.g. CPA(K) Finalist, 5 years public finance experience"
                  value={estForm.minimum_qualifications}
                  onChange={e => setEstForm({ ...estForm, minimum_qualifications: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAddEstablishmentModal(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-700 rounded-lg font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#0F2444] text-white font-bold rounded-lg shadow-sm hover:bg-[#0b1a32]"
                >
                  Save Position
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: SCHEDULE TRAINING */}
      {showAddTrainingModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <GraduationCap className="w-5 h-5 text-[#0F2444]" />
                <h3 className="font-bold text-slate-900 text-base">Schedule Staff Capacity Training</h3>
              </div>
              <button onClick={() => setShowAddTrainingModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateTraining} className="space-y-4 text-xs">
              <div>
                <label className="block text-slate-700 font-bold mb-1">Programme Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Leadership and County Governance Induction"
                  value={trainingForm.title}
                  onChange={e => setTrainingForm({ ...trainingForm, title: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">Institution Provider *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Kenya School of Government (KSG)"
                  value={trainingForm.institution_provider}
                  onChange={e => setTrainingForm({ ...trainingForm, institution_provider: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Start Date *</label>
                  <input
                    type="date"
                    required
                    value={trainingForm.start_date}
                    onChange={e => setTrainingForm({ ...trainingForm, start_date: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-bold mb-1">End Date *</label>
                  <input
                    type="date"
                    required
                    value={trainingForm.end_date}
                    onChange={e => setTrainingForm({ ...trainingForm, end_date: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Approved Budget Cost (KES) *</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={trainingForm.approved_budget_cost}
                    onChange={e => setTrainingForm({ ...trainingForm, approved_budget_cost: parseFloat(e.target.value) || 0 })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Linked Vote Head *</label>
                  <input
                    type="text"
                    required
                    value={trainingForm.linked_vote_head}
                    onChange={e => setTrainingForm({ ...trainingForm, linked_vote_head: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono text-[11px]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">Description & Target Objectives</label>
                <textarea
                  rows={2}
                  value={trainingForm.description}
                  onChange={e => setTrainingForm({ ...trainingForm, description: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAddTrainingModal(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-700 rounded-lg font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#0F2444] text-white font-bold rounded-lg shadow-sm hover:bg-[#0b1a32]"
                >
                  Schedule Training
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: SUPERVISOR REVIEW OF PERFORMANCE APPRAISAL */}
      {reviewingAppraisal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Award className="w-5 h-5 text-[#0F2444]" />
                <h3 className="font-bold text-slate-900 text-base">Supervisor Appraisal Review</h3>
              </div>
              <button onClick={() => setReviewingAppraisal(null)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-slate-50 p-3 rounded-lg text-xs space-y-1">
              <p className="font-bold text-slate-900">{reviewingAppraisal.staff_name} ({reviewingAppraisal.staff_number})</p>
              <p className="text-slate-500">{reviewingAppraisal.job_title} · Self-Score: <strong className="text-[#0F2444]">{reviewingAppraisal.employee_self_score}%</strong></p>
            </div>

            <form onSubmit={handleSupervisorReviewAppraisal} className="space-y-4 text-xs">
              <div>
                <label className="block text-slate-700 font-bold mb-1">Supervisor Score (0 - 100%) *</label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  step={0.5}
                  required
                  value={appraisalReviewForm.supervisor_score}
                  onChange={e => setAppraisalReviewForm({ ...appraisalReviewForm, supervisor_score: parseFloat(e.target.value) || 0 })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-bold"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">Supervisor Assessment Comments *</label>
                <textarea
                  rows={2}
                  required
                  placeholder="Detail performance on key objectives..."
                  value={appraisalReviewForm.supervisor_comments}
                  onChange={e => setAppraisalReviewForm({ ...appraisalReviewForm, supervisor_comments: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">Identified Training & Capacity Needs</label>
                <input
                  type="text"
                  placeholder="e.g. Advanced GIS Mapping Certification"
                  value={appraisalReviewForm.identified_training_needs}
                  onChange={e => setAppraisalReviewForm({ ...appraisalReviewForm, identified_training_needs: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setReviewingAppraisal(null)}
                  className="px-4 py-2 border border-slate-200 text-slate-700 rounded-lg font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#0F2444] text-white font-bold rounded-lg shadow-sm hover:bg-[#0b1a32]"
                >
                  Submit Supervisor Review
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: STAFF SERVICE HISTORY & CAREER TIMELINE */}
      {selectedStaffForHistory && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 overflow-y-auto">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden text-xs my-auto">
            {/* Header */}
            <div className="p-4 bg-[#0F2444] text-white flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-sm font-bold flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[#C5A059]" />
                  <span>County Career Service History & Milestones</span>
                </h3>
                <p className="text-[11px] text-slate-300 font-mono mt-0.5">
                  {selectedStaffForHistory.staff_number} — {selectedStaffForHistory.full_name} ({selectedStaffForHistory.job_title})
                </p>
              </div>
              <button
                onClick={() => setSelectedStaffForHistory(null)}
                className="text-slate-300 hover:text-white p-1 hover:bg-white/10 rounded-lg transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Sub-Header Context & Add Button */}
            <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between shrink-0">
              <div>
                <p className="font-semibold text-slate-800 text-xs">
                  {selectedStaffForHistory.docket_name || selectedStaffForHistory.docket_id} · Grade: {selectedStaffForHistory.job_group}
                </p>
                <p className="text-[10px] text-slate-500">
                  Duty Station: {selectedStaffForHistory.duty_station} ({selectedStaffForHistory.sub_county})
                </p>
              </div>

              {isHrAdmin && (
                <button
                  type="button"
                  onClick={() => setShowAddServiceEvent(!showAddServiceEvent)}
                  className="px-3 py-1.5 bg-[#0F2444] text-white rounded-md font-bold text-[11px] hover:bg-[#183B70] flex items-center gap-1 shadow-xs transition"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{showAddServiceEvent ? 'Close Form' : 'Record Service Event'}</span>
                </button>
              )}
            </div>

            {/* Scrollable Content */}
            <div className="p-5 overflow-y-auto flex-1 space-y-4">
              {/* Form to record new event if opened */}
              {showAddServiceEvent && (
                <form
                  onSubmit={handleRecordServiceEvent}
                  className="p-4 bg-blue-50/50 border border-blue-200 rounded-xl space-y-3"
                >
                  <div className="flex items-center justify-between pb-2 border-b border-blue-200">
                    <span className="font-bold text-blue-900 text-xs flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-[#C5A059]" />
                      Record Official Career Event / Gazette Action
                    </span>
                    <span className="text-[10px] text-blue-700 font-mono">HR Board Resolution</span>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">Event Type *</label>
                      <select
                        value={serviceEventForm.event_type}
                        onChange={e => setServiceEventForm({ ...serviceEventForm, event_type: e.target.value as any })}
                        className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white text-xs font-semibold"
                      >
                        <option value="promotion">Promotion (Grade / Scale Upgrade)</option>
                        <option value="transfer">Inter-Departmental Transfer / Station Reassignment</option>
                        <option value="appointment">Official Appointment / Confirmation</option>
                        <option value="salary_review">SRC Approved Salary Review</option>
                        <option value="disciplinary">Disciplinary Action / Surcharge</option>
                        <option value="separation">Retirement / Separation / Resignation</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">Effective Date *</label>
                      <input
                        type="date"
                        required
                        value={serviceEventForm.effective_date}
                        onChange={e => setServiceEventForm({ ...serviceEventForm, effective_date: e.target.value })}
                        className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white text-xs"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">Action Title *</label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Promotion to Principal Officer"
                        value={serviceEventForm.title}
                        onChange={e => setServiceEventForm({ ...serviceEventForm, title: e.target.value })}
                        className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white text-xs"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Board Reference Letter No. *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. EMC/CPSB/SEC/PROM/2024/048"
                        value={serviceEventForm.reference_letter_number}
                        onChange={e => setServiceEventForm({ ...serviceEventForm, reference_letter_number: e.target.value })}
                        className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white font-mono text-xs"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">Previous Value / Post</label>
                      <input
                        type="text"
                        placeholder="e.g. CPSB 09 (Senior Officer)"
                        value={serviceEventForm.previous_value}
                        onChange={e => setServiceEventForm({ ...serviceEventForm, previous_value: e.target.value })}
                        className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white text-xs"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">New Value / Post</label>
                      <input
                        type="text"
                        placeholder="e.g. CPSB 08 (Principal Officer)"
                        value={serviceEventForm.new_value}
                        onChange={e => setServiceEventForm({ ...serviceEventForm, new_value: e.target.value })}
                        className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white text-xs font-semibold"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Official Remarks / Board Minute Extract
                    </label>
                    <textarea
                      rows={2}
                      placeholder="Enter justification, Board minute reference, and relevant statutory terms..."
                      value={serviceEventForm.description}
                      onChange={e => setServiceEventForm({ ...serviceEventForm, description: e.target.value })}
                      className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white text-xs"
                    />
                  </div>

                  <div className="flex justify-end gap-2 pt-2 border-t border-blue-200">
                    <button
                      type="button"
                      onClick={() => setShowAddServiceEvent(false)}
                      className="px-3 py-1.5 border border-slate-300 rounded text-slate-700 font-semibold"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-1.5 bg-[#0F2444] text-white rounded font-bold hover:bg-[#183B70]"
                    >
                      Commit Service Event
                    </button>
                  </div>
                </form>
              )}

              {/* Event Timeline */}
              {loadingHistory ? (
                <div className="py-12 text-center text-slate-400">
                  <Clock className="w-5 h-5 animate-spin mx-auto mb-1 text-slate-400" />
                  Loading chronological service history...
                </div>
              ) : serviceHistoryList.length === 0 ? (
                <div className="p-8 text-center text-slate-400 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                  <Clock className="w-6 h-6 mx-auto text-slate-300 mb-2" />
                  <p className="font-semibold text-slate-700 text-xs">No Service History Events Logged</p>
                  <p className="text-[11px] text-slate-500">
                    Use the 'Record Service Event' button above to capture promotions, transfers, or salary reviews for this employee.
                  </p>
                </div>
              ) : (
                <div className="space-y-3 relative before:absolute before:inset-0 before:left-3.5 before:w-0.5 before:bg-slate-200">
                  {serviceHistoryList.map(ev => (
                    <div key={ev.id} className="relative flex items-start gap-3 pl-1">
                      <div className="w-6 h-6 rounded-full bg-[#0F2444] text-white flex items-center justify-center shrink-0 z-10 text-[10px] font-bold shadow-xs">
                        •
                      </div>
                      <div className="flex-1 bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs space-y-1.5">
                        <div className="flex items-center justify-between flex-wrap gap-1">
                          <span className="font-bold text-slate-900 text-xs">{ev.title}</span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              ev.event_type === 'promotion'
                                ? 'bg-emerald-100 text-emerald-800'
                                : ev.event_type === 'transfer'
                                ? 'bg-blue-100 text-blue-800'
                                : ev.event_type === 'salary_review'
                                ? 'bg-purple-100 text-purple-800'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {ev.event_type.replace(/_/g, ' ')}
                          </span>
                        </div>

                        <div className="flex items-center gap-3 text-[10px] text-slate-500">
                          <span>Effective: <strong className="text-slate-700">{ev.effective_date}</strong></span>
                          {ev.reference_letter_number && (
                            <span>Ref: <strong className="font-mono text-slate-700">{ev.reference_letter_number}</strong></span>
                          )}
                        </div>

                        {(ev.previous_value || ev.new_value) && (
                          <div className="p-2 bg-slate-50 rounded border border-slate-100 text-[11px] flex items-center gap-2">
                            <span className="text-slate-500 line-through">{ev.previous_value || 'None'}</span>
                            <span className="text-slate-400">→</span>
                            <span className="font-semibold text-slate-900">{ev.new_value || 'N/A'}</span>
                          </div>
                        )}

                        {ev.description && (
                          <p className="text-[11px] text-slate-600 italic">
                            "{ev.description}"
                          </p>
                        )}

                        <div className="pt-1 border-t border-slate-100 flex items-center justify-between text-[10px] text-slate-400">
                          <span>Recorded by: {ev.recorder_name || 'CPSB Secretary'}</span>
                          <span>{new Date(ev.created_at).toLocaleDateString()}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="p-3 bg-slate-50 border-t border-slate-200 flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => setSelectedStaffForHistory(null)}
                className="px-4 py-1.5 bg-slate-200 text-slate-700 rounded-md font-bold hover:bg-slate-300 transition"
              >
                Close Timeline
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
