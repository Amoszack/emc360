import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import type { CecmWorkspaceContext } from '../../types';
import {
  Settings,
  ShieldCheck,
  Building2,
  Users,
  Layers,
  RefreshCw,
  AlertTriangle,
} from 'lucide-react';

export const CecmDocketSettings: React.FC = () => {
  const { user } = useAuth();
  const [ctx, setCtx] = useState<CecmWorkspaceContext | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadContext = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await api.getCecmWorkspaceContext(user?.docket_id || undefined);
      setCtx(res);
    } catch (err: any) {
      setError(err.message || 'Failed to load docket configuration.');
    } finally {
      setLoading(false);
    }
  }, [user?.docket_id]);

  useEffect(() => {
    loadContext();
  }, [loadContext]);

  if (loading && !ctx) {
    return (
      <div className="bg-white border border-[#DCE3DE] rounded-xl p-8 text-center text-xs text-[#52665A]">
        Loading provisioned docket configuration...
      </div>
    );
  }

  if (error && !ctx) {
    return (
      <div className="bg-white border border-rose-200 rounded-xl p-6 text-center space-y-3">
        <AlertTriangle className="w-7 h-7 text-rose-600 mx-auto" />
        <p className="text-xs text-rose-800">{error}</p>
        <button
          type="button"
          onClick={loadContext}
          className="px-3.5 py-1.5 bg-[#14532D] text-white text-xs font-semibold rounded-lg"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!ctx) return null;

  const { docket, departments, reportingStructure, operationalModules, permissions } = ctx;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white border border-[#DCE3DE] rounded-xl p-5 flex items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold text-[#14532D] uppercase tracking-wider">
            {docket.abbreviation} · Provisioned Workspace Configuration
          </p>
          <h1 className="text-lg font-bold text-[#111C16] mt-0.5">Docket Settings & Mandate</h1>
          <p className="text-xs text-[#52665A] mt-0.5">
            Dynamic configuration provisioned by County ICT Super Admin for {docket.name}. Department switching is disabled by RBAC policy.
          </p>
        </div>
        <button
          type="button"
          onClick={loadContext}
          className="p-2 border border-[#DCE3DE] rounded-lg hover:bg-[#F3F5F4] text-[#52665A]"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Mandate & Governance Structure */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-[#DCE3DE] rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-[#111C16] flex items-center gap-2">
            <Building2 className="w-4 h-4 text-[#14532D]" />
            Docket Identity & Reporting Mandate
          </h2>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between py-1.5 border-b border-[#EDF1EE]">
              <span className="text-[#52665A]">Official Docket Name</span>
              <span className="font-semibold text-[#111C16]">{docket.name}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-[#EDF1EE]">
              <span className="text-[#52665A]">Docket Code / ID</span>
              <span className="font-semibold text-[#14532D] tabular-nums">{docket.abbreviation} · {docket.id}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-[#EDF1EE]">
              <span className="text-[#52665A]">Operational Status</span>
              <span className="font-semibold text-emerald-700 capitalize">{docket.status}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-[#EDF1EE]">
              <span className="text-[#52665A]">Reporting Frequency</span>
              <span className="font-medium text-[#24332B]">
                {docket.reporting_requirements?.frequency || 'Monthly'}
              </span>
            </div>
            <div className="pt-1">
              <p className="text-[#52665A] mb-1">Mandate Description</p>
              <p className="text-[#24332B] leading-relaxed bg-[#F6F8F7] p-3 rounded-lg border border-[#E5EBE7]">
                {docket.description}
              </p>
            </div>
          </div>
        </div>

        {/* Reporting Hierarchy */}
        <div className="bg-white border border-[#DCE3DE] rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-[#111C16] flex items-center gap-2">
            <Users className="w-4 h-4 text-[#14532D]" />
            Departmental Reporting Structure
          </h2>
          <div className="space-y-2.5 text-xs">
            <div className="p-3 bg-[#F6F8F7] rounded-lg border border-[#E5EBE7]">
              <p className="text-[10px] uppercase tracking-wider text-[#52665A] font-semibold">County Executive Oversight</p>
              <p className="font-semibold text-[#111C16] mt-0.5">{reportingStructure.countyExecutive.join(' · ')}</p>
            </div>
            <div className="p-3 bg-[#F6F8F7] rounded-lg border border-[#E5EBE7]">
              <p className="text-[10px] uppercase tracking-wider text-[#52665A] font-semibold">CECM (Departmental Executive)</p>
              <p className="font-semibold text-[#14532D] mt-0.5">
                {reportingStructure.cecm ? `${reportingStructure.cecm.name} · ${reportingStructure.cecm.email}` : ctx.user.fullName}
              </p>
            </div>
            <div className="p-3 bg-[#F6F8F7] rounded-lg border border-[#E5EBE7]">
              <p className="text-[10px] uppercase tracking-wider text-[#52665A] font-semibold">Chief Officer (Accounting Officer)</p>
              <p className="font-semibold text-[#111C16] mt-0.5">
                {reportingStructure.chiefOfficer
                  ? `${reportingStructure.chiefOfficer.name} · ${reportingStructure.chiefOfficer.email}`
                  : 'Vacant / Direct CECM Oversight'}
              </p>
            </div>
            <div className="grid grid-cols-1 min-[360px]:grid-cols-3 gap-2 pt-1 tabular-nums">
              <div className="p-2.5 border border-[#DCE3DE] rounded-lg text-center">
                <p className="text-[10px] text-[#52665A]">Directors</p>
                <p className="text-base font-bold text-[#111C16]">{reportingStructure.directorsCount}</p>
              </div>
              <div className="p-2.5 border border-[#DCE3DE] rounded-lg text-center">
                <p className="text-[10px] text-[#52665A]">Engineers / PMs</p>
                <p className="text-base font-bold text-[#111C16]">{reportingStructure.technicalManagersCount}</p>
              </div>
              <div className="p-2.5 border border-[#DCE3DE] rounded-lg text-center">
                <p className="text-[10px] text-[#52665A]">Field Officers</p>
                <p className="text-base font-bold text-[#111C16]">{reportingStructure.fieldStaffCount}</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Sub-Departments & Operational Modules */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-[#DCE3DE] rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-[#111C16] flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#14532D]" />
            Registered Sub-Departments & Directorates ({departments.length})
          </h2>
          {departments.length === 0 ? (
            <p className="text-xs text-[#52665A]">No sub-departments registered under this docket.</p>
          ) : (
            <div className="divide-y divide-[#EDF1EE] text-xs">
              {departments.map(dept => (
                <div key={dept.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-[#111C16]">{dept.name}</p>
                    <p className="text-[11px] text-[#52665A] tabular-nums">Code: {dept.code}</p>
                  </div>
                  <span className="text-[11px] text-[#24332B]">
                    {dept.director_name || 'Director Assigned'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-[#DCE3DE] rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-[#111C16] flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#14532D]" />
            Provisioned Modules & Active Role Permissions
          </h2>
          <div className="space-y-3 text-xs">
            <div>
              <p className="text-[11px] font-semibold text-[#52665A] mb-1">Active Operational Modules</p>
              <p className="text-[#111C16] bg-[#F6F8F7] p-3 rounded-lg border border-[#E5EBE7] leading-relaxed">
                {operationalModules.length > 0
                  ? operationalModules.map(m => m.replace(/_/g, ' ')).join(' · ')
                  : 'Core Command Centre · Projects · GIS · Service Delivery · Reporting'}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-semibold text-[#52665A] mb-1">Approval Workflow Stages</p>
              <p className="text-[#24332B] bg-[#F6F8F7] p-3 rounded-lg border border-[#E5EBE7]">
                {(docket.approval_workflow?.stages || ['Officer Drafting', 'Chief Officer Concurrence', 'CECM Endorsement', 'Governor Assent']).join(' → ')}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-semibold text-[#52665A] mb-1">Authorized Role Permissions ({permissions.length})</p>
              <p className="text-[11px] text-[#52665A] leading-relaxed">
                {permissions.join(' · ')}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
