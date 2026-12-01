import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../lib/api';
import type { IctDashboardSummary, SeniorAccount, SeniorLeadershipRosterResponse, Docket } from '../../types';
import {
  ShieldCheck,
  UserPlus,
  Users,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
  RefreshCw,
  ExternalLink,
  Layers,
  Phone,
  Mail,
  Building,
  Key,
  Calendar,
  Lock,
  ArrowRight,
  Sliders,
  History,
  X,
  UserCheck,
  Ban,
  FileText,
  UserCog,
  Crown,
  Briefcase,
  Award,
  Clock
} from 'lucide-react';

export const IctAdministrationDashboard: React.FC = () => {
  const { user } = useAuth();
  const [data, setData] = useState<IctDashboardSummary | null>(null);
  const [seniorData, setSeniorData] = useState<SeniorLeadershipRosterResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Active view tab: 'senior_provisioning' | 'dockets' | 'cecms' | 'audit'
  const [activeTab, setActiveTab] = useState<'senior_provisioning' | 'cecms' | 'dockets' | 'audit'>('senior_provisioning');

  // Senior Leadership & HR Provisioning Modal
  const [showSeniorModal, setShowSeniorModal] = useState(false);
  const [seniorCategory, setSeniorCategory] = useState<'governor' | 'deputy_governor' | 'cecm' | 'hr_admin'>('cecm');
  const [seniorRole, setSeniorRole] = useState<'governor' | 'deputy_governor' | 'cecm' | 'hr_director' | 'hr_officer'>('cecm');
  const [fullName, setFullName] = useState('');
  const [nationalId, setNationalId] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [designation, setDesignation] = useState('');
  const [selectedDocket, setSelectedDocket] = useState('');
  const [hrScope, setHrScope] = useState('County Public Service Board & HR Directorate');
  const [appointmentRef, setAppointmentRef] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Link Ready Modal (After creating or resending an invitation)
  const [inviteModalData, setInviteModalData] = useState<{
    fullName: string;
    designation: string;
    setupUrl: string;
    token: string;
    expiresAt: string;
  } | null>(null);

  // Edit Modal
  const [editAccount, setEditAccount] = useState<SeniorAccount | null>(null);
  const [editFullName, setEditFullName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editDesignation, setEditDesignation] = useState('');
  const [editDocketId, setEditDocketId] = useState('');
  const [editHrScope, setEditHrScope] = useState('');
  const [editAppointmentRef, setEditAppointmentRef] = useState('');

  // Copy helper
  const [copiedToken, setCopiedToken] = useState<string | null>(null);

  const fetchAllData = async () => {
    try {
      setLoading(true);
      setError(null);
      const [summaryRes, seniorRes] = await Promise.all([
        api.getIctDashboardSummary(),
        api.getSeniorAccounts(),
      ]);
      setData(summaryRes);
      setSeniorData(seniorRes);
    } catch (err: any) {
      console.error('Failed to load ICT Dashboard data:', err);
      setError(err.message || 'Failed to load ICT Dashboard data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAllData();
  }, []);

  const handleCategoryChange = (cat: 'governor' | 'deputy_governor' | 'cecm' | 'hr_admin') => {
    setSeniorCategory(cat);
    if (cat === 'governor') {
      setSeniorRole('governor');
      setDesignation('Governor, Elgeyo-Marakwet County');
    } else if (cat === 'deputy_governor') {
      setSeniorRole('deputy_governor');
      setDesignation('Deputy Governor, Elgeyo-Marakwet County');
    } else if (cat === 'cecm') {
      setSeniorRole('cecm');
      setDesignation('');
    } else if (cat === 'hr_admin') {
      setSeniorRole('hr_director');
      setDesignation('Director of Human Resource Management');
    }
  };

  const handleProvisionSeniorAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nationalId || !fullName || !email || !phone) {
      setError('National ID/Payroll, Full Name, Official Email, and Phone Number are required.');
      return;
    }

    if (seniorCategory === 'cecm' && !selectedDocket) {
      setError('Please assign a valid County Docket to this CECM.');
      return;
    }

    try {
      setIsSubmitting(true);
      setError(null);
      const res = await api.provisionSeniorAccount({
        category: seniorCategory,
        role: seniorRole,
        nationalId,
        fullName,
        email,
        phone,
        designation: designation || undefined,
        docketId: seniorCategory === 'cecm' ? selectedDocket : undefined,
        hrScope: seniorCategory === 'hr_admin' ? hrScope : undefined,
        appointmentLetterRef: appointmentRef || undefined,
      });

      setSuccessMsg(res.message);
      setShowSeniorModal(false);
      resetSeniorForm();

      // Show secure link modal
      if (res.user?.setupUrl) {
        setInviteModalData({
          fullName: res.user.fullName,
          designation: res.user.designation,
          setupUrl: res.user.setupUrl,
          token: res.user.invitationToken,
          expiresAt: res.user.invitationExpiresAt,
        });
      }

      await fetchAllData();
    } catch (err: any) {
      setError(err.message || 'Error provisioning privileged leadership account.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpdateSeniorAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editAccount) return;

    try {
      setIsSubmitting(true);
      setError(null);
      const res = await api.updateSeniorAccount(editAccount.id, {
        fullName: editFullName,
        phone: editPhone,
        designation: editDesignation,
        docketId: editDocketId || undefined,
        hrScope: editHrScope || undefined,
        appointmentLetterRef: editAppointmentRef || undefined,
      });

      setSuccessMsg(res.message);
      setEditAccount(null);
      await fetchAllData();
    } catch (err: any) {
      setError(err.message || 'Failed to update account details.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleSeniorStatus = async (id: string) => {
    try {
      setError(null);
      const res = await api.toggleSeniorAccountStatus(id);
      setSuccessMsg(res.message);
      await fetchAllData();
    } catch (err: any) {
      setError(err.message || 'Failed to toggle account activation status.');
    }
  };

  const handleResendSeniorInvite = async (account: SeniorAccount) => {
    try {
      setError(null);
      const res = await api.resendSeniorAccountInvite(account.id);
      setSuccessMsg(res.message);

      setInviteModalData({
        fullName: account.full_name,
        designation: account.designation,
        setupUrl: res.setupUrl,
        token: res.invitationToken,
        expiresAt: res.expiresAt,
      });

      await fetchAllData();
    } catch (err: any) {
      setError(err.message || 'Failed to issue onboarding invitation.');
    }
  };

  const copyToClipboard = (tokenOrUrl: string) => {
    const origin = window.location.origin;
    const finalUrl = tokenOrUrl.startsWith('http')
      ? tokenOrUrl
      : tokenOrUrl.startsWith('/')
      ? `${origin}${tokenOrUrl}`
      : `${origin}/auth/invitation?token=${tokenOrUrl}`;

    navigator.clipboard.writeText(finalUrl);
    setCopiedToken(tokenOrUrl);
    setTimeout(() => setCopiedToken(null), 3000);
  };

  const resetSeniorForm = () => {
    setFullName('');
    setNationalId('');
    setEmail('');
    setPhone('');
    setDesignation('');
    setSelectedDocket('');
    setAppointmentRef('');
  };

  const openEditModal = (acc: SeniorAccount) => {
    setEditAccount(acc);
    setEditFullName(acc.full_name || '');
    setEditPhone(acc.phone || '');
    setEditDesignation(acc.designation || '');
    setEditDocketId(acc.docket_id || '');
    setEditHrScope(acc.hr_scope || '');
    setEditAppointmentRef(acc.appointment_letter_ref || '');
  };

  const stats = seniorData?.stats || {
    total: 0,
    active: 0,
    pendingSetup: 0,
    suspended: 0,
    governorCount: 0,
    deputyGovernorCount: 0,
    cecmCount: 0,
    hrAdminCount: 0,
  };

  return (
    <div className="space-y-6">
      {/* Feedback Alerts */}
      {error && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-lg text-rose-800 text-xs flex items-center justify-between shadow-xs">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{error}</span>
          </div>
          <button onClick={() => setError(null)} className="text-rose-500 hover:text-rose-800">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {successMsg && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-800 text-xs flex items-center justify-between shadow-xs">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{successMsg}</span>
          </div>
          <button onClick={() => setSuccessMsg(null)} className="text-emerald-500 hover:text-emerald-800">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Hero Header Banner */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <span className="font-mono text-[10px] font-bold px-2 py-0.5 bg-[#052E16] text-[#D4A72C] rounded uppercase tracking-wider">
                Authority Console • Stage 4
              </span>
              <span className="text-xs text-slate-500 font-medium">Elgeyo-Marakwet County Government</span>
            </div>
            <h1 className="text-2xl font-bold text-[#052E16] tracking-tight">
              Senior Leadership & HR Account Provisioning
            </h1>
            <p className="text-xs text-slate-600 max-w-3xl leading-relaxed mt-1">
              Authorized County ICT technical authority for controlled registration, cryptographic token issuance, docket portfolio binding, and administrative lifecycle management for Senior Leadership (Governor, Deputy Governor, CECMs) and Human Resources administrators.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              onClick={() => {
                resetSeniorForm();
                setShowSeniorModal(true);
              }}
              className="flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-[#052E16] bg-[#D4A72C] hover:bg-[#b88f24] rounded-lg transition-colors shadow-sm"
            >
              <UserPlus className="w-4 h-4" />
              <span>Provision Leadership Account</span>
            </button>
            <button
              onClick={fetchAllData}
              className="p-2.5 border border-slate-200 hover:bg-slate-50 rounded-lg text-slate-600 transition-colors shadow-2xs"
              title="Refresh Roster"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 4-Category Governance Card Banner */}
        <div className="mt-5 pt-4 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="bg-slate-50 border border-slate-200/80 p-3 rounded-lg">
            <div className="flex items-center gap-2 text-slate-500 font-medium">
              <Crown className="w-3.5 h-3.5 text-amber-600" />
              <span>1. Governor</span>
            </div>
            <p className="font-bold text-slate-800 text-sm mt-1">{stats.governorCount} Account</p>
            <p className="text-[10px] text-slate-500 mt-0.5">Exclusive Executive Access</p>
          </div>

          <div className="bg-slate-50 border border-slate-200/80 p-3 rounded-lg">
            <div className="flex items-center gap-2 text-slate-500 font-medium">
              <Award className="w-3.5 h-3.5 text-blue-600" />
              <span>2. Deputy Governor</span>
            </div>
            <p className="font-bold text-slate-800 text-sm mt-1">{stats.deputyGovernorCount} Account</p>
            <p className="text-[10px] text-slate-500 mt-0.5">Executive Coordination</p>
          </div>

          <div className="bg-slate-50 border border-slate-200/80 p-3 rounded-lg">
            <div className="flex items-center gap-2 text-slate-500 font-medium">
              <Briefcase className="w-3.5 h-3.5 text-emerald-600" />
              <span>3. CECMs</span>
            </div>
            <p className="font-bold text-slate-800 text-sm mt-1">{stats.cecmCount} Appointees</p>
            <p className="text-[10px] text-slate-500 mt-0.5">Assigned Docket Portfolios</p>
          </div>

          <div className="bg-slate-50 border border-slate-200/80 p-3 rounded-lg">
            <div className="flex items-center gap-2 text-slate-500 font-medium">
              <UserCog className="w-3.5 h-3.5 text-indigo-600" />
              <span>4. HR Administrators</span>
            </div>
            <p className="font-bold text-slate-800 text-sm mt-1">{stats.hrAdminCount} Officers</p>
            <p className="text-[10px] text-slate-500 mt-0.5">HR & Workforce Authority</p>
          </div>
        </div>
      </div>

      {/* Tabs Navigation */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200">
        {[
          { id: 'senior_provisioning', label: 'Senior Leadership & HR Roster', count: stats.total },
          { id: 'dockets', label: 'County Dockets Configuration', count: data?.dockets.length },
          { id: 'audit', label: 'ICT Provisioning Audit Trail', count: data?.recentAuditLogs.length },
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as any)}
            className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-all flex items-center gap-1.5 ${
              activeTab === tab.id
                ? 'border-[#052E16] text-[#052E16] bg-white rounded-t-lg shadow-2xs'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <span>{tab.label}</span>
            {tab.count !== undefined && (
              <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                activeTab === tab.id ? 'bg-[#052E16] text-[#D4A72C]' : 'bg-slate-100 text-slate-600'
              }`}>
                {tab.count}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* TAB 1: SENIOR LEADERSHIP & HR ROSTER */}
      {activeTab === 'senior_provisioning' && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
          <div className="p-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3 bg-slate-50/50">
            <div>
              <h2 className="text-sm font-bold text-[#052E16]">
                Controlled Senior Leadership & HR Administrators Directory
              </h2>
              <p className="text-xs text-slate-500">
                Official institutional accounts provisioned by County ICT. Real-time activation status, single-use token issuance, and docket bindings.
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs font-mono">
              <span className="flex items-center gap-1 text-emerald-700">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                Active: {stats.active}
              </span>
              <span className="flex items-center gap-1 text-amber-700">
                <span className="w-2 h-2 rounded-full bg-amber-500" />
                Pending: {stats.pendingSetup}
              </span>
              <span className="flex items-center gap-1 text-rose-700">
                <span className="w-2 h-2 rounded-full bg-rose-500" />
                Suspended: {stats.suspended}
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[10px] font-bold tracking-wider">
                <tr>
                  <th className="py-3 px-4">Officer & Category</th>
                  <th className="py-3 px-4">Role & Designation</th>
                  <th className="py-3 px-4">Docket / HR Jurisdiction</th>
                  <th className="py-3 px-4">Contact & Payroll ID</th>
                  <th className="py-3 px-4">Activation Status</th>
                  <th className="py-3 px-4">Audit & Dates</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {seniorData?.accounts && seniorData.accounts.length > 0 ? (
                  seniorData.accounts.map((acc: SeniorAccount) => (
                    <tr key={acc.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs shrink-0 ${
                            acc.role === 'governor'
                              ? 'bg-amber-100 text-amber-900 border border-amber-300'
                              : acc.role === 'deputy_governor'
                              ? 'bg-blue-100 text-blue-900 border border-blue-300'
                              : acc.role === 'cecm'
                              ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                              : 'bg-indigo-100 text-indigo-900 border border-indigo-300'
                          }`}>
                            {acc.full_name?.charAt(0) || 'U'}
                          </div>
                          <div>
                            <p className="font-bold text-slate-900">{acc.full_name}</p>
                            <span className="text-[10px] font-mono text-slate-400 block">{acc.id}</span>
                            {acc.appointment_letter_ref && (
                              <p className="text-[10px] text-slate-500 font-mono mt-0.5">Ref: {acc.appointment_letter_ref}</p>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <span className="font-semibold text-slate-800 text-xs">{acc.role_title || acc.role}</span>
                        <p className="text-[11px] text-slate-500 mt-0.5">{acc.designation}</p>
                      </td>

                      <td className="py-3.5 px-4">
                        {acc.role === 'cecm' ? (
                          acc.docket_name ? (
                            <div>
                              <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 bg-slate-100 text-slate-800 rounded border border-slate-200">
                                {acc.docket_abbreviation}
                              </span>
                              <p className="font-medium text-slate-800 text-[11px] mt-0.5">{acc.docket_name}</p>
                            </div>
                          ) : (
                            <span className="text-amber-600 font-semibold text-[11px]">Unassigned</span>
                          )
                        ) : ['hr_director', 'hr_officer'].includes(acc.role) ? (
                          <div className="space-y-0.5">
                            <span className="text-[10px] font-mono bg-indigo-50 text-indigo-700 px-1.5 py-0.5 rounded border border-indigo-200">
                              HR Jurisdiction
                            </span>
                            <p className="text-[11px] text-slate-700">{acc.hr_scope || 'County-wide HR'}</p>
                          </div>
                        ) : (
                          <span className="text-slate-400 font-mono text-[11px]">County Executive Scope</span>
                        )}
                      </td>

                      <td className="py-3.5 px-4 font-mono">
                        <p className="text-slate-800 font-semibold">{acc.national_id_or_payroll}</p>
                        <p className="text-slate-500 text-[11px]">{acc.email}</p>
                        {acc.phone && <p className="text-slate-400 text-[10px]">{acc.phone}</p>}
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="space-y-1">
                          <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            acc.is_active === 0
                              ? 'bg-rose-100 text-rose-800 border border-rose-200'
                              : acc.invitation_status === 'pending_setup'
                              ? 'bg-amber-100 text-amber-800 border border-amber-200'
                              : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                          }`}>
                            {acc.is_active === 0 ? (
                              <>
                                <Ban className="w-2.5 h-2.5" />
                                Suspended
                              </>
                            ) : acc.invitation_status === 'pending_setup' ? (
                              <>
                                <Clock className="w-2.5 h-2.5" />
                                Pending Setup
                              </>
                            ) : (
                              <>
                                <CheckCircle2 className="w-2.5 h-2.5" />
                                Active
                              </>
                            )}
                          </span>
                          {acc.activated_at && (
                            <span className="block text-[10px] text-slate-400 font-mono">
                              Act: {new Date(acc.activated_at).toLocaleDateString()}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 font-mono text-[11px] text-slate-500">
                        <div>
                          <p>Created: {new Date(acc.created_at).toLocaleDateString()}</p>
                          {acc.last_login_at ? (
                            <p className="text-slate-400 text-[10px]">Login: {new Date(acc.last_login_at).toLocaleDateString()}</p>
                          ) : (
                            <p className="text-amber-600 text-[10px]">Never Logged In</p>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => openEditModal(acc)}
                            className="p-1.5 border border-slate-200 hover:bg-slate-50 rounded text-slate-700"
                            title="Edit details or reassign docket"
                          >
                            <Sliders className="w-3.5 h-3.5" />
                          </button>

                          {acc.invitation_status === 'pending_setup' && (
                            <button
                              onClick={() => handleResendSeniorInvite(acc)}
                              className="p-1.5 border border-amber-200 bg-amber-50 hover:bg-amber-100 rounded text-amber-800 font-semibold text-[11px] flex items-center gap-1"
                              title="Generate fresh single-use activation token"
                            >
                              <Mail className="w-3.5 h-3.5" />
                              <span>Invite</span>
                            </button>
                          )}

                          <button
                            onClick={() => handleToggleSeniorStatus(acc.id)}
                            className={`p-1.5 border rounded ${
                              acc.is_active === 1
                                ? 'border-rose-200 text-rose-700 hover:bg-rose-50'
                                : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                            }`}
                            title={acc.is_active === 1 ? 'Suspend Account' : 'Reactivate Account'}
                          >
                            {acc.is_active === 1 ? <Ban className="w-3.5 h-3.5" /> : <UserCheck className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400">
                      No senior leadership or HR accounts registered yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: COUNTY DOCKETS */}
      {activeTab === 'dockets' && (
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex justify-between items-center bg-slate-50/50">
            <div>
              <h2 className="text-sm font-bold text-[#052E16]">Official County Dockets Configuration</h2>
              <p className="text-xs text-slate-500">
                10 Constitutional and Devolved Executive Portfolios of Elgeyo-Marakwet County Government.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {data?.dockets.map((docket: any) => {
              const hasCecm = Boolean(docket.cecm_user_id && docket.cecm_name);
              return (
                <div
                  key={docket.id}
                  className={`bg-white rounded-xl border p-4.5 shadow-xs transition-all ${
                    hasCecm ? 'border-slate-200' : 'border-amber-300 bg-amber-50/20'
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-mono text-xs font-bold px-2 py-0.5 bg-[#052E16] text-[#D4A72C] rounded">
                      {docket.abbreviation}
                    </span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        hasCecm
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-amber-100 text-amber-800 border border-amber-300'
                      }`}
                    >
                      {hasCecm ? 'Assigned' : 'Vacant'}
                    </span>
                  </div>

                  <h3 className="font-bold text-slate-900 text-sm">{docket.name}</h3>
                  <p className="text-[11px] text-slate-500 mt-1 line-clamp-2">{docket.description}</p>

                  <div className="mt-4 pt-3 border-t border-slate-100 space-y-2 text-xs">
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-semibold block">Substantive CECM</span>
                      {hasCecm ? (
                        <div>
                          <p className="font-bold text-slate-900 text-xs mt-0.5">{docket.cecm_name}</p>
                          <p className="text-[10px] text-slate-500 font-mono">{docket.cecm_email}</p>
                        </div>
                      ) : (
                        <p className="text-amber-700 font-semibold text-xs mt-0.5 italic">
                          No Substantive CECM Assigned
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: AUDIT TRAIL */}
      {activeTab === 'audit' && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
          <div className="p-4 border-b border-slate-200 bg-slate-50/50">
            <h2 className="text-sm font-bold text-[#052E16]">ICT Provisioning & Access Audit Trail</h2>
            <p className="text-xs text-slate-500">
              Immutable log of privileged registrations, docket reassignments, status alterations, and security events.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[10px] font-bold tracking-wider">
                <tr>
                  <th className="py-3 px-4">Timestamp</th>
                  <th className="py-3 px-4">Action Event</th>
                  <th className="py-3 px-4">Officer Acting</th>
                  <th className="py-3 px-4">Target Resource</th>
                  <th className="py-3 px-4">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono">
                {data?.recentAuditLogs && data.recentAuditLogs.length > 0 ? (
                  data.recentAuditLogs.map((log: any) => (
                    <tr key={log.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 text-slate-500 text-[11px]">
                        {new Date(log.timestamp).toLocaleString()}
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-mono font-bold text-[10px] px-2 py-0.5 bg-slate-100 text-[#052E16] rounded border border-slate-200">
                          {log.action}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-800">
                        {log.user_name || 'System / ICT Admin'}
                      </td>
                      <td className="py-3 px-4 text-slate-600 text-[11px]">
                        {log.resource_type}: {log.resource_id}
                      </td>
                      <td className="py-3 px-4 text-slate-500 text-[11px]">
                        {log.details ? (
                          <pre className="text-[10px] font-mono bg-slate-50 p-1.5 rounded max-w-xs overflow-x-auto">
                            {JSON.stringify(log.details, null, 2)}
                          </pre>
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-400 font-sans">
                      No ICT provisioning events recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* PROVISION SENIOR ACCOUNT MODAL */}
      {showSeniorModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 w-full max-w-xl p-6 text-xs max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 mb-4">
              <div>
                <h3 className="text-base font-bold text-[#052E16]">Provision Senior Leadership / HR Account</h3>
                <p className="text-slate-500 text-xs">Controlled Institutional Provisioning Workflow</p>
              </div>
              <button onClick={() => setShowSeniorModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleProvisionSeniorAccount} className="space-y-4">
              {/* Account Category Selector */}
              <div>
                <label className="block font-semibold text-slate-800 mb-1.5">Account Category *</label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { id: 'governor', label: '1. Governor' },
                    { id: 'deputy_governor', label: '2. Deputy Gov' },
                    { id: 'cecm', label: '3. CECM' },
                    { id: 'hr_admin', label: '4. HR Admin' },
                  ].map(c => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => handleCategoryChange(c.id as any)}
                      className={`p-2 rounded-lg border text-center font-semibold transition-all ${
                        seniorCategory === c.id
                          ? 'border-[#052E16] bg-[#052E16] text-[#D4A72C] shadow-xs'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Conditional Docket assignment for CECM */}
              {seniorCategory === 'cecm' && (
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">Assigned County Docket *</label>
                  <select
                    required
                    value={selectedDocket}
                    onChange={e => setSelectedDocket(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white font-medium text-slate-900"
                  >
                    <option value="">-- Select County Docket --</option>
                    {data?.dockets.map(d => (
                      <option key={d.id} value={d.id}>
                        {d.name} ({d.abbreviation}) {d.cecm_user_id ? '— (Reassigning current CECM)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Conditional Role for HR Admin */}
              {seniorCategory === 'hr_admin' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block font-semibold text-slate-800 mb-1">HR Role</label>
                    <select
                      value={seniorRole}
                      onChange={(e: any) => setSeniorRole(e.target.value)}
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white"
                    >
                      <option value="hr_director">Director of Human Resource Management</option>
                      <option value="hr_officer">Principal HR Officer</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-800 mb-1">Administrative Scope</label>
                    <input
                      type="text"
                      value={hrScope}
                      onChange={e => setHrScope(e.target.value)}
                      placeholder="e.g. County Public Service Board & HR Directorate"
                      className="w-full border border-slate-300 rounded-lg px-3 py-2"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">Full Legal Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Kipchumba Lagat"
                    value={fullName}
                    onChange={e => setFullName(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">National ID / Payroll Number *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. EMC/EXEC/033"
                    value={nationalId}
                    onChange={e => setNationalId(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">Official County Email *</label>
                  <input
                    type="email"
                    required
                    placeholder="officer.name@elgeyomarakwet.go.ke"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">Official Mobile Phone *</label>
                  <input
                    type="tel"
                    required
                    placeholder="+254 700 028 xxx"
                    value={phone}
                    onChange={e => setPhone(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">Official Designation</label>
                  <input
                    type="text"
                    placeholder="e.g. CECM — Water, Environment & Natural Resources"
                    value={designation}
                    onChange={e => setDesignation(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">Gazette / Appointment Letter Ref</label>
                  <input
                    type="text"
                    placeholder="e.g. EMC/CPSB/2026/EXEC/045"
                    value={appointmentRef}
                    onChange={e => setAppointmentRef(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
              </div>

              <div className="bg-emerald-50 border border-emerald-200 p-3 rounded-lg flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                <div className="text-[11px] text-emerald-900">
                  <p className="font-semibold">Cryptographic Security Notice</p>
                  <p className="text-emerald-800 mt-0.5">
                    Upon provisioning, the system generates a single-use, time-limited token hashed with SHA-256 in the database. The officer establishes their personal credentials upon verifying the invitation link.
                  </p>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowSeniorModal(false)}
                  className="px-4 py-2 border border-slate-300 rounded-lg font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 bg-[#052E16] text-[#D4A72C] rounded-lg font-bold hover:bg-emerald-950 transition-colors disabled:opacity-50"
                >
                  {isSubmitting ? 'Provisioning...' : 'Provision Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* INVITATION LINK READY MODAL */}
      {inviteModalData && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 w-full max-w-lg p-6 text-xs space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                <h3 className="text-base font-bold text-slate-900">Activation Link Generated</h3>
              </div>
              <button onClick={() => setInviteModalData(null)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-slate-600 leading-relaxed">
              The account for <span className="font-bold text-slate-900">{inviteModalData.fullName}</span> ({inviteModalData.designation}) has been registered with pending activation.
            </p>

            <div className="bg-slate-50 border border-slate-200 p-3 rounded-lg space-y-2">
              <label className="block text-[11px] font-bold text-slate-700">
                Single-Use Onboarding Activation Link:
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={`${window.location.origin}${inviteModalData.setupUrl}`}
                  className="w-full bg-white border border-slate-300 rounded px-2.5 py-1.5 font-mono text-[11px] text-slate-800"
                />
                <button
                  onClick={() => copyToClipboard(inviteModalData.setupUrl)}
                  className="px-3 py-1.5 bg-[#052E16] text-[#D4A72C] font-bold rounded flex items-center gap-1 shrink-0"
                >
                  {copiedToken === inviteModalData.setupUrl ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
              <p className="text-[10px] text-slate-500 font-mono">
                Expires in 7 days: {new Date(inviteModalData.expiresAt).toLocaleDateString()}
              </p>
            </div>

            <div className="bg-amber-50 border border-amber-200 p-3 rounded-lg text-[11px] text-amber-900">
              <p className="font-bold">Security Compliance Assurance:</p>
              <p className="mt-0.5">
                In strict compliance with EMC 360 security policy, activation tokens are hashed using SHA-256 in the database. No plaintext tokens or temporary passwords are retained in the database or logs.
              </p>
            </div>

            <div className="flex justify-end pt-2">
              <button
                onClick={() => setInviteModalData(null)}
                className="px-4 py-2 bg-slate-800 text-white rounded-lg font-semibold hover:bg-slate-900"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EDIT MODAL */}
      {editAccount && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 w-full max-w-lg p-6 text-xs space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-[#052E16]">Update Account Particulars</h3>
                <p className="text-slate-500 text-xs">{editAccount.full_name} ({editAccount.role})</p>
              </div>
              <button onClick={() => setEditAccount(null)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleUpdateSeniorAccount} className="space-y-3.5">
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Full Legal Name</label>
                <input
                  type="text"
                  value={editFullName}
                  onChange={e => setEditFullName(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-800 mb-1">Official Mobile Phone</label>
                <input
                  type="tel"
                  value={editPhone}
                  onChange={e => setEditPhone(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-800 mb-1">Official Designation</label>
                <input
                  type="text"
                  value={editDesignation}
                  onChange={e => setEditDesignation(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2"
                />
              </div>

              {editAccount.role === 'cecm' && (
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">Assigned County Docket</label>
                  <select
                    value={editDocketId}
                    onChange={e => setEditDocketId(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white"
                  >
                    {data?.dockets.map(d => (
                      <option key={d.id} value={d.id}>
                        {d.name} ({d.abbreviation})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {['hr_director', 'hr_officer'].includes(editAccount.role) && (
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">HR Administrative Scope</label>
                  <input
                    type="text"
                    value={editHrScope}
                    onChange={e => setEditHrScope(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2"
                  />
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-800 mb-1">Appointment Letter Ref</label>
                <input
                  type="text"
                  value={editAppointmentRef}
                  onChange={e => setEditAppointmentRef(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setEditAccount(null)}
                  className="px-4 py-2 border border-slate-300 rounded-lg font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 bg-[#052E16] text-[#D4A72C] rounded-lg font-bold hover:bg-emerald-950 transition-colors disabled:opacity-50"
                >
                  {isSubmitting ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
