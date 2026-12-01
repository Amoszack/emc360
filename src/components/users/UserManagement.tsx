import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../lib/api';
import type { User, Docket } from '../../types';
import { IctAdministrationDashboard } from './IctAdministrationDashboard';
import { DepartmentalUserManagement } from '../dockets/DepartmentalUserManagement';
import {
  Users,
  UserPlus,
  ShieldCheck,
  Check,
  X,
  ShieldAlert,
  KeyRound,
  Filter,
  Search,
  Building,
  RefreshCw,
  Eye,
  Sliders,
} from 'lucide-react';

export const UserManagement: React.FC = () => {
  const { user, isGovernor, isSysAdmin, hasRole } = useAuth();

  // If CECM is navigating to User Management, directly present their Departmental User Management
  if (user?.role === 'cecm') {
    return <DepartmentalUserManagement />;
  }

  // If Sys Admin, provide both ICT Administration Dashboard and All Cadres Roster
  const [adminTab, setAdminTab] = useState<'ict_admin' | 'all_cadres'>('ict_admin');

  // Governor & Deputy Governor view the County Executive Cadre Roster
  const [users, setUsers] = useState<User[]>([]);
  const [dockets, setDockets] = useState<Docket[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [docketFilter, setDocketFilter] = useState('all');
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const fetchUsers = async () => {
    try {
      setLoading(true);
      const [uData, dData] = await Promise.all([
        api.getUsers(),
        api.getDockets(),
      ]);
      setUsers(uData);
      setDockets(dData);
    } catch (err) {
      console.error('Error fetching users:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const handleToggleStatus = async (id: string) => {
    try {
      await api.toggleUserStatus(id);
      await fetchUsers();
    } catch (err: any) {
      alert(err.message || 'Error updating status');
    }
  };

  const roleLabels: Record<string, string> = {
    governor: 'Governor',
    deputy_governor: 'Deputy Governor',
    cecm: 'County Executive Committee Member (CECM)',
    chief_officer: 'Chief Officer (Accounting Officer)',
    docket_admin: 'Docket Administrator',
    dept_officer: 'Departmental Officer',
    project_manager: 'Project Manager / Engineer',
    finance_officer: 'Finance / Treasury Officer',
    field_inspector: 'Field Quality Inspector',
    sub_county_officer: 'Sub-County Officer / Administrator',
    ward_officer: 'Ward Officer / Focal Person',
    auditor: 'Auditor / Oversight Reviewer',
    sys_admin: 'County ICT Administrator',
  };

  // Filter users for Cadre Roster view
  const filteredUsers = users.filter(u => {
    const matchesSearch =
      !searchQuery ||
      u.full_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u.national_id_or_payroll.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (u.designation && u.designation.toLowerCase().includes(searchQuery.toLowerCase()));

    const matchesDocket = docketFilter === 'all' || u.docket_id === docketFilter;
    const matchesRole = roleFilter === 'all' || u.role === roleFilter;
    const matchesStatus =
      statusFilter === 'all' ||
      (statusFilter === 'active' && u.is_active === 1) ||
      (statusFilter === 'suspended' && u.is_active === 0);

    return matchesSearch && matchesDocket && matchesRole && matchesStatus;
  });

  return (
    <div className="space-y-6">
      {/* Top Switcher for ICT Admin */}
      {isSysAdmin && (
        <div className="flex items-center justify-between bg-white border border-slate-200 px-4 py-2.5 rounded-lg shadow-2xs">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-[#0F2444]">Administrative View:</span>
            <div className="flex rounded-md p-0.5 bg-slate-100 border border-slate-200 text-xs">
              <button
                onClick={() => setAdminTab('ict_admin')}
                className={`px-3 py-1 font-semibold rounded transition-colors ${
                  adminTab === 'ict_admin'
                    ? 'bg-[#0F2444] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                ICT Provisioning & CECM Authority
              </button>
              <button
                onClick={() => setAdminTab('all_cadres')}
                className={`px-3 py-1 font-semibold rounded transition-colors ${
                  adminTab === 'all_cadres'
                    ? 'bg-[#0F2444] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All Public Service Cadres ({users.length})
              </button>
            </div>
          </div>
          <span className="text-[11px] font-mono text-slate-500">ICT Admin Session</span>
        </div>
      )}

      {isSysAdmin && adminTab === 'ict_admin' ? (
        <IctAdministrationDashboard />
      ) : (
        <>
          {/* Header Banner */}
          <div className="bg-white rounded-lg border border-slate-200 p-5 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold text-[#C5A059] uppercase tracking-wider font-mono">
                {isGovernor ? "Governor's Executive Oversight" : 'County Public Service Roster'}
              </span>
              <span className="text-slate-300">·</span>
              <span className="text-xs text-slate-500 font-mono">County 028 · Iten</span>
            </div>
            <h1 className="text-xl font-bold text-[#0F2444] tracking-tight mt-0.5">
              Authorized County Cadres & Staff Directory
            </h1>
            <p className="text-xs text-slate-500 mt-1 max-w-2xl leading-relaxed">
              Institutional roster of executive leadership, ministerial CECMs, chief officers, project engineers, and departmental field officers across Elgeyo-Marakwet County Government.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={fetchUsers}
              className="p-2 border border-slate-200 hover:bg-slate-50 rounded-md text-slate-600"
              title="Refresh roster"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Executive Boundary Notice for Governor */}
        {isGovernor && (
          <div className="mt-4 p-3 bg-slate-50 border border-slate-200 rounded text-xs text-slate-600 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#C5A059] shrink-0" />
            <span>
              <strong>Executive Oversight Principle:</strong> As Governor / Deputy Governor, you have full county-wide read and approval authority over all dockets and cadres without the operational burden of registering individual staff accounts. Technical account provisioning is handled by County ICT.
            </span>
          </div>
        )}
      </div>

      {/* Search and Filters */}
      <div className="bg-white rounded-lg border border-slate-200 p-3.5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search officers by name, email, or payroll ID..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-200 rounded-md focus:border-[#0F2444] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value={docketFilter}
            onChange={e => setDocketFilter(e.target.value)}
            className="border border-slate-200 rounded px-2.5 py-1.5 bg-white text-slate-700"
          >
            <option value="all">All County Dockets</option>
            {dockets.map(d => (
              <option key={d.id} value={d.id}>
                {d.name} ({d.abbreviation})
              </option>
            ))}
          </select>

          <select
            value={roleFilter}
            onChange={e => setRoleFilter(e.target.value)}
            className="border border-slate-200 rounded px-2.5 py-1.5 bg-white text-slate-700"
          >
            <option value="all">All Cadres</option>
            {Object.entries(roleLabels).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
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
            <option value="suspended">Suspended Only</option>
          </select>
        </div>
      </div>

      {/* Cadres Table */}
      {loading ? (
        <div className="p-8 text-center text-xs text-slate-500 animate-pulse">Loading Cadres Roster...</div>
      ) : (
        <div className="bg-white rounded-lg border border-slate-200 overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[10px] font-bold tracking-wider">
                <tr>
                  <th className="py-3 px-4">Officer Name & Designation</th>
                  <th className="py-3 px-4">Payroll / National ID</th>
                  <th className="py-3 px-4">Role Cadre</th>
                  <th className="py-3 px-4">Assigned Docket</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  {isSysAdmin && <th className="py-3 px-4 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredUsers.length > 0 ? (
                  filteredUsers.map(u => (
                    <tr key={u.id} className="hover:bg-slate-50 transition-colors">
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-900">{u.full_name}</p>
                        <p className="text-[11px] text-slate-500">{u.designation}</p>
                        <p className="text-[10px] text-slate-400 font-mono">{u.email}</p>
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-700 font-medium">
                        {u.national_id_or_payroll}
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-semibold text-[#0F2444] block">
                          {roleLabels[u.role] || u.role}
                        </span>
                        <span className="text-[10px] text-slate-400 font-mono">role: {u.role}</span>
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        {u.docket_abbreviation ? (
                          <span className="font-mono text-xs font-semibold px-1.5 py-0.5 bg-slate-100 rounded text-slate-800">
                            {u.docket_abbreviation}
                          </span>
                        ) : (
                          <span className="text-slate-400">Executive / Cross-County</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span
                          className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                            u.is_active === 1 ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              u.is_active === 1 ? 'bg-emerald-500' : 'bg-rose-500'
                            }`}
                          />
                          {u.is_active === 1 ? 'Active' : 'Suspended'}
                        </span>
                      </td>
                      {isSysAdmin && (
                        <td className="py-3 px-4 text-right">
                          {u.role !== 'governor' && (
                            <button
                              onClick={() => handleToggleStatus(u.id)}
                              className={`px-2 py-1 text-[11px] rounded font-medium transition-colors ${
                                u.is_active === 1
                                  ? 'text-rose-700 hover:bg-rose-50 border border-rose-200'
                                  : 'text-emerald-700 hover:bg-emerald-50 border border-emerald-200'
                              }`}
                            >
                              {u.is_active === 1 ? 'Suspend' : 'Reactivate'}
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400 text-xs">
                      No officers found matching the specified filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
      </>
      )}
    </div>
  );
};
