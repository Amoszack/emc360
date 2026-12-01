import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../lib/api';
import type { DepartmentalUsersResponse, User } from '../../types';
import {
  Users,
  UserPlus,
  ShieldCheck,
  Building2,
  MapPin,
  Briefcase,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
  RefreshCw,
  X,
  Phone,
  Mail,
  FolderGit2,
  Search,
  Filter,
} from 'lucide-react';

interface DepartmentalUserManagementProps {
  docketId?: string;
  isEmbeddedInWorkspace?: boolean;
}

export const SUB_COUNTIES = [
  'Keiyo North',
  'Keiyo South',
  'Marakwet East',
  'Marakwet West',
];

export const WARDS_BY_SUB_COUNTY: Record<string, string[]> = {
  'Keiyo North': ['Emsoo', 'Kamariny', 'Kapchemutwa', 'Tambach'],
  'Keiyo South': ['Kaptarakwa', 'Chepkorio', 'Soy North', 'Soy South', 'Kabiemit', 'Metkei'],
  'Marakwet East': ['Kapyego', 'Sambirir', 'Endo', 'Embobut / Embolot'],
  'Marakwet West': ['Lelan', 'Sengwer', 'Cherang\'any / Chebororwa', 'Moiben / Kuserwo', 'Kapsowar', 'Arror'],
};

export const DEPARTMENTAL_ROLES = [
  { key: 'field_officer', title: 'Field Officer', desc: 'Assigned to specific projects for site reporting, geolocation, and progress photos' },
  { key: 'engineer', title: 'Departmental / Site Engineer', desc: 'Assigned to technical projects for engineering supervision, verification, and snags' },
  { key: 'field_inspector', title: 'Field Quality Inspector', desc: 'Conducts physical site audits, workmanship ratings, and snag lists' },
  { key: 'project_manager', title: 'Project Manager', desc: 'Leads project execution, contractor supervision, and milestone updates' },
  { key: 'dept_officer', title: 'Departmental / Technical Officer', desc: 'Drafts reports, reviews project milestones, and coordinates operations' },
  { key: 'sub_county_officer', title: 'Sub-County Officer / Administrator', desc: 'Coordinates departmental activities at the Sub-County administrative level' },
  { key: 'ward_officer', title: 'Ward Officer / Focal Person', desc: 'Ward-level ground coordinator for departmental services and projects' },
  { key: 'docket_admin', title: 'Docket Operational Administrator', desc: 'Assists CECM with administrative docket configuration and indicator tracking' },
];

export const DepartmentalUserManagement: React.FC<DepartmentalUserManagementProps> = ({
  docketId,
  isEmbeddedInWorkspace = false,
}) => {
  const { user } = useAuth();
  const [data, setData] = useState<DepartmentalUsersResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  // Register Modal
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [nationalId, setNationalId] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState('dept_officer');
  const [designation, setDesignation] = useState('');
  const [subCounty, setSubCounty] = useState('Keiyo North');
  const [ward, setWard] = useState('Tambach');
  const [assignedProjectId, setAssignedProjectId] = useState('');
  const [initialPassword, setInitialPassword] = useState('');
  const [useInviteLink, setUseInviteLink] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Edit Modal
  const [editOfficer, setEditOfficer] = useState<User | null>(null);
  const [editRole, setEditRole] = useState('');
  const [editDesignation, setEditDesignation] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editSubCounty, setEditSubCounty] = useState('');
  const [editWard, setEditWard] = useState('');
  const [editProjectId, setEditProjectId] = useState('');

  // Copy helper
  const [copiedToken, setCopiedToken] = useState<string | null>(null);

  const targetDocketId = docketId || user?.docket_id || undefined;

  const fetchData = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await api.getDepartmentalUsers(targetDocketId);
      setData(res);
    } catch (err: any) {
      setError(err.message || 'Failed to load departmental personnel roster.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [targetDocketId]);

  const handleRegisterOfficer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nationalId || !fullName || !email || !role) {
      setError('National ID/Payroll, Full Name, Email, and Departmental Role are required.');
      return;
    }

    try {
      setIsSubmitting(true);
      setError(null);
      const res = await api.provisionDepartmentalUser({
        nationalId,
        fullName,
        email,
        phone: phone || undefined,
        role,
        designation: designation || DEPARTMENTAL_ROLES.find(r => r.key === role)?.title || 'Officer',
        subCounty,
        ward,
        assignedProjectId: assignedProjectId || undefined,
        initialPassword: useInviteLink ? undefined : initialPassword,
        docketId: targetDocketId,
      });

      setSuccessMsg(res.message);
      setShowRegisterModal(false);
      resetForm();
      await fetchData();
    } catch (err: any) {
      setError(err.message || 'Failed to register departmental officer.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpdateOfficer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editOfficer) return;

    try {
      setIsSubmitting(true);
      setError(null);
      const res = await api.updateDepartmentalUser(editOfficer.id, {
        role: editRole,
        designation: editDesignation,
        phone: editPhone,
        subCounty: editSubCounty,
        ward: editWard,
        assignedProjectId: editProjectId,
      });

      setSuccessMsg(res.message);
      setEditOfficer(null);
      await fetchData();
    } catch (err: any) {
      setError(err.message || 'Failed to update officer.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleStatus = async (officerId: string) => {
    try {
      setError(null);
      const res = await api.toggleDepartmentalUserStatus(officerId);
      setSuccessMsg(res.message);
      await fetchData();
    } catch (err: any) {
      setError(err.message || 'Failed to toggle officer status.');
    }
  };

  const copyToClipboard = (token: string) => {
    const origin = window.location.origin;
    const url = `${origin}/#invite=${token}`;
    navigator.clipboard.writeText(url);
    setCopiedToken(token);
    setTimeout(() => setCopiedToken(null), 3000);
  };

  const resetForm = () => {
    setNationalId('');
    setFullName('');
    setEmail('');
    setPhone('');
    setRole('dept_officer');
    setDesignation('');
    setSubCounty('Keiyo North');
    setWard('Tambach');
    setAssignedProjectId('');
    setInitialPassword('');
    setUseInviteLink(true);
  };

  const openEditModal = (officer: User) => {
    setEditOfficer(officer);
    setEditRole(officer.role);
    setEditDesignation(officer.designation || '');
    setEditPhone(officer.phone || '');
    setEditSubCounty(officer.sub_county || 'Keiyo North');
    setEditWard(officer.ward || 'Tambach');
    setEditProjectId(officer.assigned_project_id || '');
  };

  // Filter staff
  const filteredStaff = (data?.staff || []).filter(s => {
    const matchesSearch =
      !searchQuery ||
      s.full_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.national_id_or_payroll.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (s.designation && s.designation.toLowerCase().includes(searchQuery.toLowerCase()));

    const matchesRole = roleFilter === 'all' || s.role === roleFilter;
    const matchesStatus =
      statusFilter === 'all' ||
      (statusFilter === 'active' && s.is_active === 1) ||
      (statusFilter === 'suspended' && s.is_active === 0);

    return matchesSearch && matchesRole && matchesStatus;
  });

  if (loading && !data) {
    return (
      <div className="p-8 text-center text-xs text-slate-500 animate-pulse flex flex-col items-center gap-2">
        <div className="w-6 h-6 border-2 border-[#0F2444] border-t-[#C5A059] rounded-full animate-spin" />
        <p className="font-mono">Loading Departmental Personnel Roster...</p>
      </div>
    );
  }

  const docket = data?.docket;
  const stats = data?.stats || {
    totalStaff: 0,
    activeStaff: 0,
    suspendedStaff: 0,
    fieldInspectors: 0,
    projectManagers: 0,
    technicalOfficers: 0,
    subCountyWardOfficers: 0,
  };

  return (
    <div className="space-y-6">
      {/* Feedback Messages */}
      {error && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-lg text-rose-800 text-xs flex items-center justify-between">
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
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-800 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{successMsg}</span>
          </div>
          <button onClick={() => setSuccessMsg(null)} className="text-emerald-500 hover:text-emerald-800">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Header Banner */}
      {!isEmbeddedInWorkspace && (
        <div className="bg-white rounded-lg border border-slate-200 p-5 shadow-xs">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold text-[#C5A059] uppercase tracking-wider font-mono">
                  CECM Ministerial Authority
                </span>
                <span className="text-slate-300">·</span>
                <span className="text-xs text-slate-500 font-mono">
                  {docket ? docket.name : 'Assigned Docket'}
                </span>
              </div>
              <h1 className="text-xl font-bold text-[#0F2444] tracking-tight mt-0.5">
                Departmental User Management
              </h1>
              <p className="text-xs text-slate-500 mt-1 max-w-2xl leading-relaxed">
                Register, provision, and deploy field inspectors, project managers, technical officers, and sub-county/ward administrators specifically for your docket.
              </p>
            </div>

            <button
              onClick={() => {
                resetForm();
                setShowRegisterModal(true);
              }}
              className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F2444] hover:bg-[#183B70] rounded-md transition-colors shadow-xs self-start md:self-auto shrink-0"
            >
              <UserPlus className="w-3.5 h-3.5 text-[#C5A059]" />
              <span>Register Departmental Officer</span>
            </button>
          </div>
        </div>
      )}

      {/* Embedded Action Bar */}
      {isEmbeddedInWorkspace && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-lg border border-slate-200 shadow-xs">
          <div>
            <h2 className="text-sm font-bold text-[#0F2444] flex items-center gap-1.5">
              <Users className="w-4 h-4 text-[#C5A059]" />
              Portfolio Departmental Personnel & Field Staff
            </h2>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Field quality inspectors, project engineers, technical officers, and ward administrators under your ministerial authority.
            </p>
          </div>

          <button
            onClick={() => {
              resetForm();
              setShowRegisterModal(true);
            }}
            className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F2444] hover:bg-[#183B70] rounded-md transition-colors shadow-xs shrink-0"
          >
            <UserPlus className="w-3.5 h-3.5 text-[#C5A059]" />
            <span>Register Officer</span>
          </button>
        </div>
      )}

      {/* KPI Stats Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3">
        <div className="p-3 bg-white border border-slate-200 rounded-md shadow-2xs">
          <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide">Total Staff</span>
          <p className="text-xl font-bold text-[#0F2444] font-mono mt-0.5">{stats.totalStaff}</p>
          <span className="text-[10px] text-slate-400">In this Docket</span>
        </div>

        <div className="p-3 bg-white border border-slate-200 rounded-md shadow-2xs">
          <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide">Field Inspectors</span>
          <p className="text-xl font-bold text-slate-800 font-mono mt-0.5">{stats.fieldInspectors}</p>
          <span className="text-[10px] text-slate-400">Site Quality Audits</span>
        </div>

        <div className="p-3 bg-white border border-slate-200 rounded-md shadow-2xs">
          <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide">Project Managers</span>
          <p className="text-xl font-bold text-slate-800 font-mono mt-0.5">{stats.projectManagers}</p>
          <span className="text-[10px] text-slate-400">Project Engineers</span>
        </div>

        <div className="p-3 bg-white border border-slate-200 rounded-md shadow-2xs">
          <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide">Sub-County / Ward</span>
          <p className="text-xl font-bold text-slate-800 font-mono mt-0.5">{stats.subCountyWardOfficers}</p>
          <span className="text-[10px] text-slate-400">Civic Focal Persons</span>
        </div>

        <div className="p-3 bg-white border border-slate-200 rounded-md shadow-2xs col-span-2 sm:col-span-1">
          <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide">Active Officers</span>
          <p className="text-xl font-bold text-emerald-700 font-mono mt-0.5">{stats.activeStaff}</p>
          <span className="text-[10px] text-emerald-600">Active Roster</span>
        </div>
      </div>

      {/* Search and Filters */}
      <div className="bg-white rounded-lg border border-slate-200 p-3.5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by name, email, payroll number, or designation..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-200 rounded-md focus:border-[#0F2444] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value={roleFilter}
            onChange={e => setRoleFilter(e.target.value)}
            className="border border-slate-200 rounded px-2.5 py-1.5 bg-white text-slate-700"
          >
            <option value="all">All Cadres</option>
            {DEPARTMENTAL_ROLES.map(r => (
              <option key={r.key} value={r.key}>
                {r.title}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value)}
            className="border border-slate-200 rounded px-2.5 py-1.5 bg-white text-slate-700"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active Only</option>
            <option value="suspended">Suspended</option>
          </select>

          <button
            onClick={fetchData}
            className="p-1.5 border border-slate-200 hover:bg-slate-50 rounded text-slate-600"
            title="Refresh list"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Officers Table */}
      <div className="bg-white rounded-lg border border-slate-200 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[10px] font-bold tracking-wider">
              <tr>
                <th className="py-3 px-4">Officer Name & Designation</th>
                <th className="py-3 px-4">Departmental Cadre</th>
                <th className="py-3 px-4">Assigned Location</th>
                <th className="py-3 px-4">Assigned Project</th>
                <th className="py-3 px-4">Account Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredStaff.length > 0 ? (
                filteredStaff.map(s => {
                  const roleObj = DEPARTMENTAL_ROLES.find(r => r.key === s.role);
                  return (
                    <tr key={s.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4">
                        <p className="font-bold text-slate-900">{s.full_name}</p>
                        <p className="text-[11px] text-slate-500">{s.designation}</p>
                        <p className="text-[10px] text-slate-400 font-mono">
                          {s.national_id_or_payroll} · {s.email}
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-semibold text-[#0F2444] block">
                          {roleObj?.title || s.role}
                        </span>
                        <span className="text-[10px] text-slate-400 font-mono">cadre: {s.role}</span>
                      </td>
                      <td className="py-3 px-4">
                        {s.sub_county ? (
                          <div className="text-[11px]">
                            <span className="font-medium text-slate-800">{s.sub_county}</span>
                            {s.ward && <span className="text-slate-500 block text-[10px]">Ward: {s.ward}</span>}
                          </div>
                        ) : (
                          <span className="text-slate-400 text-[11px]">County-Wide</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        {s.assigned_project_title ? (
                          <div>
                            <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 bg-slate-100 text-[#0F2444] rounded">
                              {s.assigned_project_code}
                            </span>
                            <p className="font-medium text-slate-800 text-[11px] mt-0.5 line-clamp-1">
                              {s.assigned_project_title}
                            </p>
                          </div>
                        ) : (
                          <span className="text-slate-400 text-[11px]">None Assigned</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                            s.is_active === 1 ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              s.is_active === 1 ? 'bg-emerald-500' : 'bg-rose-500'
                            }`}
                          />
                          {s.is_active === 1 ? 'Active' : 'Suspended'}
                        </span>
                        {s.invitation_status === 'pending_setup' && s.invitation_token && (
                          <button
                            onClick={() => copyToClipboard(s.invitation_token!)}
                            className="mt-1 text-[10px] text-[#0F2444] hover:underline flex items-center gap-1 font-mono block"
                          >
                            {copiedToken === s.invitation_token ? (
                              <span className="text-emerald-600 font-bold">Copied!</span>
                            ) : (
                              <>
                                <Copy className="w-2.5 h-2.5 text-slate-400" />
                                <span>Copy Invite Link</span>
                              </>
                            )}
                          </button>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => openEditModal(s)}
                            className="px-2 py-1 text-[11px] border border-slate-200 rounded text-slate-700 hover:bg-slate-100 font-medium"
                          >
                            Edit
                          </button>
                          <button
                            onClick={() => handleToggleStatus(s.id)}
                            className={`px-2 py-1 text-[11px] rounded font-medium border ${
                              s.is_active === 1
                                ? 'border-rose-200 text-rose-700 hover:bg-rose-50'
                                : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                            }`}
                          >
                            {s.is_active === 1 ? 'Suspend' : 'Reactivate'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400 text-xs">
                    {searchQuery || roleFilter !== 'all'
                      ? 'No departmental officers match your filters.'
                      : 'No departmental personnel registered yet. Click "Register Departmental Officer" to begin.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* REGISTER DEPARTMENTAL OFFICER MODAL */}
      {showRegisterModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl border border-slate-200 w-full max-w-xl p-6 text-xs max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 mb-4">
              <div>
                <h3 className="text-base font-bold text-[#0F2444]">Register Departmental Officer</h3>
                <p className="text-slate-500 text-xs">Portfolio: {docket?.name || 'Your Docket'}</p>
              </div>
              <button onClick={() => setShowRegisterModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleRegisterOfficer} className="space-y-4">
              {/* Role Selection */}
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Authorized Departmental Role *</label>
                <select
                  required
                  value={role}
                  onChange={e => setRole(e.target.value)}
                  className="w-full border border-slate-300 rounded px-3 py-2 bg-white font-medium text-slate-900"
                >
                  {DEPARTMENTAL_ROLES.map(r => (
                    <option key={r.key} value={r.key}>
                      {r.title} — ({r.desc})
                    </option>
                  ))}
                </select>
                <p className="text-[10px] text-slate-500 mt-0.5">
                  Notice: CECM authority allows provisioning departmental and field cadres only. Executive leadership and ICT roles are restricted.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">Full Legal Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Emmanuel Kiprotich"
                    value={fullName}
                    onChange={e => setFullName(e.target.value)}
                    className="w-full border border-slate-300 rounded px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">Payroll / National ID *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. EMC/INSP/042"
                    value={nationalId}
                    onChange={e => setNationalId(e.target.value)}
                    className="w-full border border-slate-300 rounded px-3 py-2 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">Official Email Address *</label>
                  <input
                    type="email"
                    required
                    placeholder="e.g. kiprotich@elgeyomarakwet.go.ke"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    className="w-full border border-slate-300 rounded px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">Phone Number</label>
                  <input
                    type="tel"
                    placeholder="+254 700 000 000"
                    value={phone}
                    onChange={e => setPhone(e.target.value)}
                    className="w-full border border-slate-300 rounded px-3 py-2 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-800 mb-1">Official Designation Title</label>
                <input
                  type="text"
                  placeholder="e.g. Senior Water Quality Inspector (Cherangany)"
                  value={designation}
                  onChange={e => setDesignation(e.target.value)}
                  className="w-full border border-slate-300 rounded px-3 py-2"
                />
              </div>

              {/* Location Bindings */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">Assigned Sub-County</label>
                  <select
                    value={subCounty}
                    onChange={e => {
                      const sc = e.target.value;
                      setSubCounty(sc);
                      setWard(WARDS_BY_SUB_COUNTY[sc]?.[0] || '');
                    }}
                    className="w-full border border-slate-300 rounded px-3 py-2 bg-white"
                  >
                    {SUB_COUNTIES.map(sc => (
                      <option key={sc} value={sc}>
                        {sc}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">Assigned Ward</label>
                  <select
                    value={ward}
                    onChange={e => setWard(e.target.value)}
                    className="w-full border border-slate-300 rounded px-3 py-2 bg-white"
                  >
                    {(WARDS_BY_SUB_COUNTY[subCounty] || []).map(w => (
                      <option key={w} value={w}>
                        {w}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Project Assignment */}
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Assign Primary Capital Project (Optional)</label>
                <select
                  value={assignedProjectId}
                  onChange={e => setAssignedProjectId(e.target.value)}
                  className="w-full border border-slate-300 rounded px-3 py-2 bg-white"
                >
                  <option value="">-- No Specific Project (General Departmental Duties) --</option>
                  {(data?.projects || []).map(p => (
                    <option key={p.id} value={p.id}>
                      [{p.project_code}] {p.title} ({p.sub_county} - {p.ward})
                    </option>
                  ))}
                </select>
              </div>

              {/* Password Mode */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded space-y-2">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="deptUseInvite"
                    checked={useInviteLink}
                    onChange={e => setUseInviteLink(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <label htmlFor="deptUseInvite" className="font-semibold text-slate-800 cursor-pointer">
                    Issue Secure Onboarding Link (Recommended)
                  </label>
                </div>
                <p className="text-[11px] text-slate-500">
                  {useInviteLink
                    ? 'Officer receives a secure 7-day onboarding token to initialize their official password.'
                    : 'Set a temporary password meeting security policy.'}
                </p>

                {!useInviteLink && (
                  <div className="mt-2">
                    <label className="block font-semibold text-slate-800 mb-1">Initial Password *</label>
                    <input
                      type="password"
                      required={!useInviteLink}
                      placeholder="Min 8 characters, uppercase, lowercase, digit"
                      value={initialPassword}
                      onChange={e => setInitialPassword(e.target.value)}
                      className="w-full border border-slate-300 rounded px-3 py-2 font-mono bg-white"
                    />
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowRegisterModal(false)}
                  className="px-4 py-2 border border-slate-300 rounded text-slate-700 hover:bg-slate-50 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 bg-[#0F2444] text-white rounded font-semibold hover:bg-[#183B70] disabled:opacity-50 transition-colors"
                >
                  {isSubmitting ? 'Registering...' : 'Register Officer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT OFFICER MODAL */}
      {editOfficer && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl border border-slate-200 w-full max-w-lg p-6 text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 mb-4">
              <div>
                <h3 className="text-base font-bold text-[#0F2444]">Update Officer Assignment</h3>
                <p className="text-slate-500 text-xs">{editOfficer.full_name} ({editOfficer.national_id_or_payroll})</p>
              </div>
              <button onClick={() => setEditOfficer(null)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleUpdateOfficer} className="space-y-3.5">
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Departmental Role</label>
                <select
                  value={editRole}
                  onChange={e => setEditRole(e.target.value)}
                  className="w-full border border-slate-300 rounded px-3 py-2 bg-white"
                >
                  {DEPARTMENTAL_ROLES.map(r => (
                    <option key={r.key} value={r.key}>
                      {r.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-800 mb-1">Designation</label>
                <input
                  type="text"
                  value={editDesignation}
                  onChange={e => setEditDesignation(e.target.value)}
                  className="w-full border border-slate-300 rounded px-3 py-2"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-800 mb-1">Phone Number</label>
                <input
                  type="tel"
                  value={editPhone}
                  onChange={e => setEditPhone(e.target.value)}
                  className="w-full border border-slate-300 rounded px-3 py-2 font-mono"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">Sub-County</label>
                  <select
                    value={editSubCounty}
                    onChange={e => {
                      const sc = e.target.value;
                      setEditSubCounty(sc);
                      setEditWard(WARDS_BY_SUB_COUNTY[sc]?.[0] || '');
                    }}
                    className="w-full border border-slate-300 rounded px-3 py-2 bg-white"
                  >
                    {SUB_COUNTIES.map(sc => (
                      <option key={sc} value={sc}>
                        {sc}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-800 mb-1">Ward</label>
                  <select
                    value={editWard}
                    onChange={e => setEditWard(e.target.value)}
                    className="w-full border border-slate-300 rounded px-3 py-2 bg-white"
                  >
                    {(WARDS_BY_SUB_COUNTY[editSubCounty] || []).map(w => (
                      <option key={w} value={w}>
                        {w}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-800 mb-1">Assigned Project</label>
                <select
                  value={editProjectId}
                  onChange={e => setEditProjectId(e.target.value)}
                  className="w-full border border-slate-300 rounded px-3 py-2 bg-white"
                >
                  <option value="">-- No Specific Project --</option>
                  {(data?.projects || []).map(p => (
                    <option key={p.id} value={p.id}>
                      [{p.project_code}] {p.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setEditOfficer(null)}
                  className="px-4 py-2 border border-slate-300 rounded text-slate-700 hover:bg-slate-50 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 bg-[#0F2444] text-white rounded font-semibold hover:bg-[#183B70] disabled:opacity-50"
                >
                  {isSubmitting ? 'Saving...' : 'Save Updates'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
