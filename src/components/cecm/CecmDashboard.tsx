import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import type { CecmCommandCentrePayload, CecmWorkspaceContext } from '../../types';
import {
  Briefcase,
  Coins,
  Users,
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  MapPin,
  RefreshCw,
  ArrowRight,
  FileBarChart2,
  Building2,
  ShieldCheck,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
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

interface CecmDashboardProps {
  onNavigate: (section: string, params?: any) => void;
  workspaceContext?: CecmWorkspaceContext | null;
}

function formatKes(amount: number): string {
  if (Math.abs(amount) >= 1_000_000_000) return `KES ${(amount / 1_000_000_000).toFixed(2)}B`;
  if (Math.abs(amount) >= 1_000_000) return `KES ${(amount / 1_000_000).toFixed(1)}M`;
  if (Math.abs(amount) >= 1_000) return `KES ${(amount / 1_000).toFixed(0)}K`;
  return `KES ${Math.round(amount).toLocaleString()}`;
}

export const CecmDashboard: React.FC<CecmDashboardProps> = ({ onNavigate, workspaceContext }) => {
  const { user } = useAuth();
  const [data, setData] = useState<CecmCommandCentrePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await api.getCecmCommandCentre(user?.docket_id || undefined);
      setData(res);
    } catch (err: any) {
      setError(err.message || 'Unable to load departmental Command Centre metrics.');
    } finally {
      setLoading(false);
    }
  }, [user?.docket_id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (loading && !data) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-24 bg-white border border-[#DCE3DE] rounded-xl" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map(i => (
            <div key={i} className="h-28 bg-white border border-[#DCE3DE] rounded-xl" />
          ))}
        </div>
        <div className="h-72 bg-white border border-[#DCE3DE] rounded-xl" />
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="bg-white border border-rose-200 rounded-xl p-6 text-center space-y-3">
        <AlertTriangle className="w-8 h-8 text-rose-600 mx-auto" />
        <h2 className="text-sm font-bold text-[#24332B]">Failed to Load Department Command Centre</h2>
        <p className="text-xs text-[#52665A] max-w-md mx-auto">{error}</p>
        <button
          type="button"
          onClick={loadData}
          className="px-4 py-2 bg-[#14532D] text-white text-xs font-semibold rounded-lg hover:bg-[#0F3D21] transition-colors inline-flex items-center gap-1.5"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Retry Load
        </button>
      </div>
    );
  }

  if (!data) return null;

  const { docket, projectStats, budgetStats, workforceStats, serviceDeliveryStats, pendingActions, recentProjects, recentActivities, subCountyBreakdown, alerts } = data;
  const totalPendingCount =
    pendingActions.pendingApprovalsCount +
    pendingActions.overdueMilestonesCount +
    pendingActions.openCorrectiveActionsCount +
    pendingActions.pendingReportsCount;

  return (
    <div className="space-y-6">
      {/* Department Identity & Executive Header */}
      <div className="bg-white border border-[#DCE3DE] rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium text-[#52665A]">
            <span className="font-semibold text-[#14532D] uppercase tracking-wider">
              {docket.abbreviation}
            </span>
            <span>·</span>
            <span>Department Command Centre</span>
            <span>·</span>
            <span className="tabular-nums">Updated {new Date(data.generatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#111C16] tracking-tight truncate">
            {docket.name}
          </h1>
          <p className="text-xs text-[#52665A] flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>
              <strong className="font-semibold text-[#24332B]">CECM:</strong>{' '}
              {docket.cecm_name || user?.full_name || 'Assigned Executive'}
            </span>
            {docket.chief_officer_name && (
              <>
                <span>·</span>
                <span>
                  <strong className="font-semibold text-[#24332B]">Chief Officer:</strong>{' '}
                  {docket.chief_officer_name}
                </span>
              </>
            )}
            {workspaceContext && (
              <>
                <span>·</span>
                <span className="tabular-nums">
                  {workspaceContext.departments.length} Sub-Department{workspaceContext.departments.length === 1 ? '' : 's'}
                </span>
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('projects', { create: true })}
            className="px-3.5 py-2 bg-[#14532D] hover:bg-[#0E3F22] text-white text-xs font-semibold rounded-lg transition-colors inline-flex items-center gap-1.5"
          >
            <Briefcase className="w-3.5 h-3.5 text-[#D4A72C]" />
            Manage Projects
          </button>
          <button
            type="button"
            onClick={() => onNavigate('cecm-reports')}
            className="px-3.5 py-2 bg-white hover:bg-[#F3F5F4] text-[#24332B] border border-[#DCE3DE] text-xs font-semibold rounded-lg transition-colors inline-flex items-center gap-1.5"
          >
            <FileBarChart2 className="w-3.5 h-3.5 text-[#14532D]" />
            Generate Report
          </button>
          <button
            type="button"
            onClick={loadData}
            title="Refresh departmental command metrics"
            className="p-2 bg-white hover:bg-[#F3F5F4] text-[#52665A] border border-[#DCE3DE] rounded-lg transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Card 1: Projects Portfolio */}
        <div
          onClick={() => onNavigate('projects')}
          className="bg-white border border-[#DCE3DE] hover:border-[#14532D]/40 rounded-xl p-4 cursor-pointer transition-colors"
        >
          <div className="flex items-center justify-between text-xs text-[#52665A] mb-2">
            <span className="font-medium">Department Projects</span>
            <Briefcase className="w-4 h-4 text-[#14532D]" />
          </div>
          <p className="text-2xl font-bold text-[#111C16] tabular-nums">{projectStats.total}</p>
          <div className="mt-2 pt-2 border-t border-[#EDF1EE] flex items-center justify-between text-[11px] text-[#52665A] tabular-nums">
            <span>{projectStats.ongoing} Ongoing · {projectStats.completed} Done</span>
            <span className={projectStats.delayed > 0 ? 'font-semibold text-rose-700' : 'text-[#52665A]'}>
              {projectStats.delayed} Delayed
            </span>
          </div>
        </div>

        {/* Card 2: Budget & Utilization */}
        <div
          onClick={() => onNavigate('cecm-budget')}
          className="bg-white border border-[#DCE3DE] hover:border-[#14532D]/40 rounded-xl p-4 cursor-pointer transition-colors"
        >
          <div className="flex items-center justify-between text-xs text-[#52665A] mb-2">
            <span className="font-medium">Revised Budget & Absorption</span>
            <Coins className="w-4 h-4 text-[#D4A72C]" />
          </div>
          <p className="text-2xl font-bold text-[#111C16] tabular-nums">
            {formatKes(budgetStats.revisedBudget)}
          </p>
          <div className="mt-2 pt-2 border-t border-[#EDF1EE] flex items-center justify-between text-[11px] text-[#52665A] tabular-nums">
            <span>Spent: {formatKes(budgetStats.actualExpenditure)}</span>
            <span className="font-semibold text-[#14532D]">{budgetStats.utilizationPct}% Utilized</span>
          </div>
        </div>

        {/* Card 3: Departmental Workforce */}
        <div
          onClick={() => onNavigate('cecm-staff')}
          className="bg-white border border-[#DCE3DE] hover:border-[#14532D]/40 rounded-xl p-4 cursor-pointer transition-colors"
        >
          <div className="flex items-center justify-between text-xs text-[#52665A] mb-2">
            <span className="font-medium">Staff & Field Officers</span>
            <Users className="w-4 h-4 text-[#14532D]" />
          </div>
          <p className="text-2xl font-bold text-[#111C16] tabular-nums">
            {workforceStats.totalStaff > 0 ? workforceStats.totalStaff : workforceStats.authorizedAccountsCount}
          </p>
          <div className="mt-2 pt-2 border-t border-[#EDF1EE] flex items-center justify-between text-[11px] text-[#52665A] tabular-nums">
            <span>{workforceStats.fieldOfficersCount} Field Officers · {workforceStats.engineersCount} Engineers</span>
            <span className="font-medium text-[#14532D]">{workforceStats.authorizedAccountsCount} Active Logins</span>
          </div>
        </div>

        {/* Card 4: Service Delivery & Pending Actions */}
        <div
          onClick={() => onNavigate('cecm-service-delivery')}
          className="bg-white border border-[#DCE3DE] hover:border-[#14532D]/40 rounded-xl p-4 cursor-pointer transition-colors"
        >
          <div className="flex items-center justify-between text-xs text-[#52665A] mb-2">
            <span className="font-medium">Service Delivery & Actions</span>
            <Activity className="w-4 h-4 text-[#14532D]" />
          </div>
          <p className="text-2xl font-bold text-[#111C16] tabular-nums">
            {serviceDeliveryStats.slaCompliancePct}%
          </p>
          <div className="mt-2 pt-2 border-t border-[#EDF1EE] flex items-center justify-between text-[11px] text-[#52665A] tabular-nums">
            <span>{serviceDeliveryStats.openCases} Open Cases · {serviceDeliveryStats.resolvedCases} Resolved</span>
            <span className={totalPendingCount > 0 ? 'font-semibold text-amber-700' : 'text-[#52665A]'}>
              {totalPendingCount} Pending
            </span>
          </div>
        </div>
      </div>

      {/* Live Departmental Alerts */}
      {alerts.length > 0 && (
        <div className="bg-white border border-[#DCE3DE] rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#111C16] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-[#D4A72C]" />
              Departmental Operational Alerts ({alerts.length})
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('notifications')}
              className="text-xs font-semibold text-[#14532D] hover:underline inline-flex items-center gap-1"
            >
              Open Alerts Centre <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {alerts.map(alert => (
              <div
                key={alert.id}
                onClick={() => onNavigate(alert.linkSection)}
                className={`p-3 rounded-lg border cursor-pointer transition-colors flex items-start justify-between gap-3 ${
                  alert.severity === 'critical'
                    ? 'bg-rose-50/70 border-rose-200 hover:bg-rose-50'
                    : alert.severity === 'warning'
                    ? 'bg-amber-50/70 border-amber-200 hover:bg-amber-50'
                    : 'bg-[#F6F8F7] border-[#DCE3DE] hover:bg-[#EDF1EE]'
                }`}
              >
                <div className="space-y-0.5 min-w-0">
                  <p className="text-xs font-semibold text-[#111C16]">{alert.title}</p>
                  <p className="text-[11px] text-[#52665A] leading-relaxed">{alert.message}</p>
                </div>
                <ArrowRight className="w-3.5 h-3.5 text-[#52665A] shrink-0 mt-0.5" />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Middle Analytics Row: Sub-County Distribution & Budget Utilization */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 min-w-0">
        <ChartCard
          className="lg:col-span-2"
          title="Sub-County Project & GIS Footprint"
          subtitle="Total projects, completed deliverables, and GIS-verified coordinates across all 4 sub-counties."
          icon={<MapPin className="w-4 h-4 text-[#14532D]" />}
          exportFilename={`emc-${docket.abbreviation}-subcounties`}
          csvRows={subCountyBreakdown}
          rightControls={
            <button
              type="button"
              onClick={() => onNavigate('gis')}
              className="text-xs font-semibold text-[#14532D] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <MapPin className="w-3.5 h-3.5" />
              Department GIS Map
            </button>
          }
        >
          <div className="w-full h-[270px] min-w-0">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart
                data={subCountyBreakdown}
                margin={{ top: 10, right: 12, left: -12, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8E4" vertical={false} />
                <XAxis dataKey="subCounty" tick={{ fontSize: 11, fill: '#52665A', fontWeight: 600 }} axisLine={{ stroke: '#DCE3DE' }} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#52665A' }} axisLine={false} tickLine={false} />
                <Tooltip content={<EmcTooltip formatter={(v) => `${v} projects`} />} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="projectCount" name="Total Projects" fill="#14532D" radius={[4, 4, 0, 0]} maxBarSize={24} />
                <Bar dataKey="completedCount" name="Completed" fill="#059669" radius={[4, 4, 0, 0]} maxBarSize={24} />
                <Bar dataKey="mappedGisCount" name="GIS Mapped" fill="#D4A72C" radius={[4, 4, 0, 0]} maxBarSize={24} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        {/* Financial & Pending Actions Summary Panel */}
        <div className="bg-white border border-[#DCE3DE] rounded-xl p-5 flex flex-col justify-between space-y-4 min-w-0">
          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-[#111C16]">Budget Execution Snapshot</h2>
            <CircularProgressGauge
              value={budgetStats.utilizationPct}
              label="Vote Absorption"
              sublabel={`${formatKes(budgetStats.actualExpenditure)} of ${formatKes(budgetStats.revisedBudget)}`}
              statusLabel={budgetStats.utilizationPct >= 60 ? 'On Target' : 'Executing'}
              tone="gold"
            />
            <div className="space-y-2 text-xs pt-1">
              <div className="flex justify-between items-center">
                <span className="text-[#52665A]">Approved Allocation</span>
                <span className="font-semibold text-[#111C16] tabular-nums">{formatKes(budgetStats.approvedBudget)}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-[#52665A]">Active Commitments</span>
                <span className="font-semibold text-[#24332B] tabular-nums">{formatKes(budgetStats.commitments)}</span>
              </div>
              <div className="pt-2 border-t border-[#EDF1EE] flex justify-between items-center">
                <span className="font-medium text-[#24332B]">Remaining Balance</span>
                <span className="font-bold text-[#14532D] tabular-nums">{formatKes(budgetStats.availableBalance)}</span>
              </div>
            </div>

            <div className="pt-1">
              <div className="flex justify-between text-[11px] mb-1 tabular-nums">
                <span className="text-[#52665A]">Average Physical Progress</span>
                <span className="font-semibold text-[#111C16]">{projectStats.avgPhysicalProgress}%</span>
              </div>
              <div className="w-full h-2 bg-[#EDF1EE] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#14532D] rounded-full transition-all"
                  style={{ width: `${Math.min(100, projectStats.avgPhysicalProgress)}%` }}
                />
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-[#EDF1EE] space-y-2">
            <p className="text-[11px] font-semibold text-[#52665A] uppercase tracking-wider">
              Pending Departmental Actions
            </p>
            <div className="grid grid-cols-2 gap-2 text-xs tabular-nums">
              <div className="p-2.5 bg-[#F6F8F7] rounded-lg border border-[#E5EBE7]">
                <p className="text-[10px] text-[#52665A]">Awaiting Assent</p>
                <p className="font-bold text-[#111C16]">{pendingActions.pendingApprovalsCount}</p>
              </div>
              <div className="p-2.5 bg-[#F6F8F7] rounded-lg border border-[#E5EBE7]">
                <p className="text-[10px] text-[#52665A]">Overdue Milestones</p>
                <p className="font-bold text-[#111C16]">{pendingActions.overdueMilestonesCount}</p>
              </div>
              <div className="p-2.5 bg-[#F6F8F7] rounded-lg border border-[#E5EBE7]">
                <p className="text-[10px] text-[#52665A]">Open Snags</p>
                <p className="font-bold text-[#111C16]">{pendingActions.openCorrectiveActionsCount}</p>
              </div>
              <div className="p-2.5 bg-[#F6F8F7] rounded-lg border border-[#E5EBE7]">
                <p className="text-[10px] text-[#52665A]">Draft Reports</p>
                <p className="font-bold text-[#111C16]">{pendingActions.pendingReportsCount}</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Row: Recent Departmental Projects & Activity Feed */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-white border border-[#DCE3DE] rounded-xl overflow-hidden">
          <div className="p-4 border-b border-[#EDF1EE] flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#111C16]">Departmental Projects Portfolio</h2>
              <p className="text-[11px] text-[#52665A]">Latest active and completed projects registered under {docket.abbreviation}</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('projects')}
              className="text-xs font-semibold text-[#14532D] hover:underline inline-flex items-center gap-1"
            >
              View All <ArrowRight className="w-3 h-3" />
            </button>
          </div>

          {recentProjects.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#52665A]">
              No projects registered in this docket yet. Register your first project in Projects Management.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F6F8F7] border-b border-[#E5EBE7] text-[10px] font-semibold uppercase tracking-wider text-[#52665A]">
                  <tr>
                    <th className="py-2.5 px-4">Project</th>
                    <th className="py-2.5 px-4">Location</th>
                    <th className="py-2.5 px-4 text-right">Budget</th>
                    <th className="py-2.5 px-4 text-center">Progress</th>
                    <th className="py-2.5 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDF1EE]">
                  {recentProjects.map(proj => (
                    <tr
                      key={proj.id}
                      onClick={() => onNavigate('projects', { selectedId: proj.id })}
                      className="hover:bg-[#F6F8F7] cursor-pointer transition-colors"
                    >
                      <td className="py-2.5 px-4">
                        <p className="font-semibold text-[#111C16] truncate max-w-[230px]">{proj.title}</p>
                        <p className="text-[11px] text-[#52665A] tabular-nums">
                          {proj.project_code}
                          {proj.assigned_field_officer_name ? ` · FO: ${proj.assigned_field_officer_name}` : ''}
                        </p>
                      </td>
                      <td className="py-2.5 px-4 text-[#24332B]">
                        <p className="font-medium">{proj.sub_county}</p>
                        <p className="text-[11px] text-[#52665A]">{proj.ward} Ward</p>
                      </td>
                      <td className="py-2.5 px-4 text-right font-semibold text-[#111C16] tabular-nums">
                        {formatKes(proj.budget_allocated)}
                      </td>
                      <td className="py-2.5 px-4 text-center tabular-nums">
                        <span className="font-semibold text-[#14532D]">{proj.progress_percentage}%</span>
                      </td>
                      <td className="py-2.5 px-4">
                        <span
                          className={`text-[11px] font-semibold capitalize ${
                            proj.status === 'completed'
                              ? 'text-emerald-700'
                              : proj.status === 'delayed'
                              ? 'text-rose-700'
                              : 'text-[#24332B]'
                          }`}
                        >
                          {proj.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Recent Departmental Activities */}
        <div className="bg-white border border-[#DCE3DE] rounded-xl flex flex-col">
          <div className="p-4 border-b border-[#EDF1EE] flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#111C16]">Recent Departmental Activity</h2>
            <ShieldCheck className="w-4 h-4 text-[#14532D]" />
          </div>
          <div className="p-4 space-y-3 flex-1 overflow-y-auto max-h-80">
            {recentActivities.length === 0 ? (
              <p className="text-xs text-[#52665A] text-center py-6">
                No recent activity events logged for {docket.abbreviation}.
              </p>
            ) : (
              recentActivities.map(act => (
                <div key={act.id} className="pb-3 border-b border-[#EDF1EE] last:border-b-0 last:pb-0">
                  <p className="text-xs font-medium text-[#111C16] leading-snug">{act.summary}</p>
                  <p className="text-[11px] text-[#52665A] mt-1 tabular-nums">
                    {act.user_name} · {new Date(act.created_at).toLocaleDateString()}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
