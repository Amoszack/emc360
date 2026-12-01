import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import type { CecmStaffDirectoryPayload } from '../../types';
import {
  Users,
  Briefcase,
  Search,
  RefreshCw,
  UserCheck,
  MapPin,
  ShieldCheck,
  AlertTriangle,
  ArrowRight,
} from 'lucide-react';

interface CecmStaffAndOfficersProps {
  onNavigate: (section: string, params?: any) => void;
}

export const CecmStaffAndOfficers: React.FC<CecmStaffAndOfficersProps> = ({ onNavigate }) => {
  const { user } = useAuth();
  const [data, setData] = useState<CecmStaffDirectoryPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'assignments' | 'accounts' | 'hr'>('assignments');
  const [search, setSearch] = useState('');

  const loadDirectory = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await api.getCecmStaffDirectory(user?.docket_id || undefined);
      setData(res);
    } catch (err: any) {
      setError(err.message || 'Failed to load departmental staff and field officers.');
    } finally {
      setLoading(false);
    }
  }, [user?.docket_id]);

  useEffect(() => {
    loadDirectory();
  }, [loadDirectory]);

  if (loading && !data) {
    return (
      <div className="bg-white border border-[#DCE3DE] rounded-xl p-8 text-center text-xs text-[#52665A]">
        Loading departmental staff & field officers...
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="bg-white border border-rose-200 rounded-xl p-6 text-center space-y-3">
        <AlertTriangle className="w-7 h-7 text-rose-600 mx-auto" />
        <p className="text-xs text-rose-800">{error}</p>
        <button
          type="button"
          onClick={loadDirectory}
          className="px-3.5 py-1.5 bg-[#14532D] text-white text-xs font-semibold rounded-lg"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!data) return null;

  const q = search.trim().toLowerCase();
  const filteredAssignments = data.projectAssignments.filter(
    a =>
      !q ||
      a.officer_name.toLowerCase().includes(q) ||
      a.project_title.toLowerCase().includes(q) ||
      a.project_code.toLowerCase().includes(q)
  );
  const filteredAccounts = data.systemAccounts.filter(
    u =>
      !q ||
      u.full_name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.designation.toLowerCase().includes(q) ||
      u.role.toLowerCase().includes(q)
  );
  const filteredHr = data.hrStaff.filter(
    s =>
      !q ||
      s.full_name.toLowerCase().includes(q) ||
      s.staff_number.toLowerCase().includes(q) ||
      s.job_title.toLowerCase().includes(q) ||
      s.duty_station.toLowerCase().includes(q)
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white border border-[#DCE3DE] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold text-[#14532D] uppercase tracking-wider">
            {data.docket.abbreviation} · Workforce & Field Deployment
          </p>
          <h1 className="text-lg font-bold text-[#111C16] mt-0.5">Staff & Field Officers</h1>
          <p className="text-xs text-[#52665A] mt-0.5">
            Track authorized officers, engineers, field inspectors, and explicit project assignments for {data.docket.name}.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('cecm-users')}
            className="px-3.5 py-2 bg-[#14532D] hover:bg-[#0E3F22] text-white text-xs font-semibold rounded-lg transition-colors inline-flex items-center gap-1.5"
          >
            <UserCheck className="w-3.5 h-3.5 text-[#D4A72C]" />
            Manage Department Users
          </button>
          <button
            type="button"
            onClick={loadDirectory}
            className="p-2 border border-[#DCE3DE] rounded-lg hover:bg-[#F3F5F4] text-[#52665A]"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-white border border-[#DCE3DE] rounded-xl p-3.5">
          <p className="text-[11px] text-[#52665A]">Active System Accounts</p>
          <p className="text-xl font-bold text-[#111C16] tabular-nums mt-1">{data.summary.activeAccounts}</p>
        </div>
        <div className="bg-white border border-[#DCE3DE] rounded-xl p-3.5">
          <p className="text-[11px] text-[#52665A]">Field Officers / Inspectors</p>
          <p className="text-xl font-bold text-[#14532D] tabular-nums mt-1">{data.summary.fieldOfficersCount}</p>
        </div>
        <div className="bg-white border border-[#DCE3DE] rounded-xl p-3.5">
          <p className="text-[11px] text-[#52665A]">Engineers & Project Managers</p>
          <p className="text-xl font-bold text-[#14532D] tabular-nums mt-1">{data.summary.engineersCount}</p>
        </div>
        <div className="bg-white border border-[#DCE3DE] rounded-xl p-3.5">
          <p className="text-[11px] text-[#52665A]">Active Project Assignments</p>
          <p className="text-xl font-bold text-[#111C16] tabular-nums mt-1">{data.summary.activeAssignmentsCount}</p>
        </div>
        <div className="bg-white border border-[#DCE3DE] rounded-xl p-3.5">
          <p className="text-[11px] text-[#52665A]">HR Payroll Establishment</p>
          <p className="text-xl font-bold text-[#111C16] tabular-nums mt-1">{data.summary.hrPersonnelCount}</p>
        </div>
      </div>

      {/* Tabs & Search */}
      <div className="bg-white border border-[#DCE3DE] rounded-xl overflow-hidden">
        <div className="p-4 border-b border-[#EDF1EE] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'assignments', label: `Project Assignments (${data.projectAssignments.length})` },
              { id: 'accounts', label: `Authorized Officers (${data.systemAccounts.length})` },
              { id: 'hr', label: `HR Staff Roster (${data.hrStaff.length})` },
            ].map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as any)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  activeTab === tab.id
                    ? 'bg-[#14532D] text-white'
                    : 'bg-[#F3F5F4] text-[#24332B] hover:bg-[#E5EBE7]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-[#52665A] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search officer, code, project..."
              className="w-full pl-8 pr-3 py-1.5 text-xs border border-[#DCE3DE] rounded-lg focus:outline-hidden focus:border-[#14532D]"
            />
          </div>
        </div>

        {/* Tab 1: Project Assignments */}
        {activeTab === 'assignments' && (
          filteredAssignments.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#52665A] space-y-2">
              <Briefcase className="w-7 h-7 text-[#52665A]/50 mx-auto" />
              <p>No explicit Field Officer or Engineer project assignments found.</p>
              <button
                type="button"
                onClick={() => onNavigate('projects')}
                className="text-[#14532D] font-semibold hover:underline inline-flex items-center gap-1"
              >
                Assign officers in Projects Management <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F6F8F7] border-b border-[#E5EBE7] text-[10px] font-semibold uppercase tracking-wider text-[#52665A]">
                  <tr>
                    <th className="py-2.5 px-4">Officer</th>
                    <th className="py-2.5 px-4">Assignment Role</th>
                    <th className="py-2.5 px-4">Assigned Project</th>
                    <th className="py-2.5 px-4 text-center">Progress</th>
                    <th className="py-2.5 px-4">Project Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDF1EE]">
                  {filteredAssignments.map(a => (
                    <tr
                      key={a.id}
                      onClick={() => onNavigate('projects', { selectedId: a.project_id })}
                      className="hover:bg-[#F6F8F7] cursor-pointer"
                    >
                      <td className="py-2.5 px-4">
                        <p className="font-semibold text-[#111C16]">{a.officer_name}</p>
                        <p className="text-[11px] text-[#52665A]">{a.officer_designation}</p>
                      </td>
                      <td className="py-2.5 px-4 capitalize text-[#24332B] font-medium">
                        {a.assignment_role.replace(/_/g, ' ')}
                      </td>
                      <td className="py-2.5 px-4">
                        <p className="font-semibold text-[#14532D]">{a.project_title}</p>
                        <p className="text-[11px] text-[#52665A] tabular-nums">{a.project_code}</p>
                      </td>
                      <td className="py-2.5 px-4 text-center font-semibold text-[#111C16] tabular-nums">
                        {a.progress_percentage}%
                      </td>
                      <td className="py-2.5 px-4 capitalize text-[#24332B]">{a.project_status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}

        {/* Tab 2: Authorized System Accounts */}
        {activeTab === 'accounts' && (
          filteredAccounts.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#52665A]">
              No matching authorized officers found in this docket.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F6F8F7] border-b border-[#E5EBE7] text-[10px] font-semibold uppercase tracking-wider text-[#52665A]">
                  <tr>
                    <th className="py-2.5 px-4">Officer Name</th>
                    <th className="py-2.5 px-4">Role & Designation</th>
                    <th className="py-2.5 px-4">Location</th>
                    <th className="py-2.5 px-4">Primary Assigned Project</th>
                    <th className="py-2.5 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDF1EE]">
                  {filteredAccounts.map(acc => (
                    <tr key={acc.id} className="hover:bg-[#F6F8F7]">
                      <td className="py-2.5 px-4">
                        <p className="font-semibold text-[#111C16]">{acc.full_name}</p>
                        <p className="text-[11px] text-[#52665A]">{acc.email}</p>
                      </td>
                      <td className="py-2.5 px-4">
                        <p className="font-medium text-[#24332B]">{acc.designation}</p>
                        <p className="text-[11px] text-[#52665A] uppercase">{acc.role.replace(/_/g, ' ')}</p>
                      </td>
                      <td className="py-2.5 px-4 text-[#52665A]">
                        {acc.sub_county ? `${acc.sub_county}${acc.ward ? ` · ${acc.ward}` : ''}` : 'County HQ'}
                      </td>
                      <td className="py-2.5 px-4 text-[#24332B]">
                        {acc.assigned_project_title ? (
                          <span>
                            {acc.assigned_project_title}{' '}
                            <span className="text-[11px] text-[#52665A] tabular-nums">({acc.assigned_project_code})</span>
                          </span>
                        ) : (
                          <span className="text-[#52665A]">Department-wide / Unassigned</span>
                        )}
                      </td>
                      <td className="py-2.5 px-4">
                        <span className={`font-semibold ${acc.is_active === 1 ? 'text-emerald-700' : 'text-rose-700'}`}>
                          {acc.is_active === 1 ? 'Active' : 'Suspended'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}

        {/* Tab 3: HR Staff Roster */}
        {activeTab === 'hr' && (
          filteredHr.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#52665A]">
              No matching PSB staff records registered under {data.docket.abbreviation}.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F6F8F7] border-b border-[#E5EBE7] text-[10px] font-semibold uppercase tracking-wider text-[#52665A]">
                  <tr>
                    <th className="py-2.5 px-4">Staff No. & Name</th>
                    <th className="py-2.5 px-4">Designation & Job Group</th>
                    <th className="py-2.5 px-4">Duty Station</th>
                    <th className="py-2.5 px-4">Employment Terms</th>
                    <th className="py-2.5 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDF1EE]">
                  {filteredHr.map(st => (
                    <tr key={st.id} className="hover:bg-[#F6F8F7]">
                      <td className="py-2.5 px-4">
                        <p className="font-semibold text-[#111C16]">{st.full_name}</p>
                        <p className="text-[11px] text-[#52665A] tabular-nums">{st.staff_number} · {st.official_email}</p>
                      </td>
                      <td className="py-2.5 px-4">
                        <p className="font-medium text-[#24332B]">{st.job_title}</p>
                        <p className="text-[11px] text-[#52665A]">Job Group {st.job_group}</p>
                      </td>
                      <td className="py-2.5 px-4 text-[#24332B]">
                        <p>{st.duty_station}</p>
                        <p className="text-[11px] text-[#52665A]">{st.sub_county}{st.ward ? ` · ${st.ward}` : ''}</p>
                      </td>
                      <td className="py-2.5 px-4 capitalize text-[#52665A]">
                        {st.employment_type.replace(/_/g, ' ')}
                      </td>
                      <td className="py-2.5 px-4 capitalize font-semibold text-emerald-700">
                        {st.employment_status.replace(/_/g, ' ')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}
      </div>
    </div>
  );
};
