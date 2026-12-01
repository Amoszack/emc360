import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../../lib/api';
import type { GovernorFieldMonitoringSummary } from '../../types';
import {
  AlertTriangle,
  ArrowUpRight,
  Bell,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Wrench,
} from 'lucide-react';

interface GovernorFieldMonitoringPanelProps {
  docketId?: string;
  subCounty?: string;
  onNavigate?: (section: string, params?: any) => void;
  compact?: boolean;
}

export const GovernorFieldMonitoringPanel: React.FC<GovernorFieldMonitoringPanelProps> = ({
  docketId,
  subCounty,
  onNavigate,
  compact = false,
}) => {
  const [summary, setSummary] = useState<GovernorFieldMonitoringSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [evaluating, setEvaluating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadSummary = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await api.getGovernorFieldMonitoringSummary({
        docketId: docketId && docketId !== 'all' ? docketId : undefined,
        subCounty: subCounty && subCounty !== 'all' ? subCounty : undefined,
      });
      setSummary(res);
    } catch (err: any) {
      setError(err.message || 'Unable to load countywide field monitoring summary.');
    } finally {
      setLoading(false);
    }
  }, [docketId, subCounty]);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  const handleEvaluateRules = async () => {
    try {
      setEvaluating(true);
      const res = await api.evaluateMonitoringAlerts();
      setNotice(
        `Evaluated 5 monitoring rules: ${res.activeAlertCount} active alerts (${res.notificationsDispatched} notifications dispatched). Missed check-ins never auto-classify projects as stalled.`
      );
      await loadSummary();
    } catch (err: any) {
      setError(err.message || 'Failed to evaluate monitoring rules.');
    } finally {
      setEvaluating(false);
    }
  };

  const handleReviewAlert = async (alertId: string, status: 'acknowledged' | 'resolved') => {
    try {
      await api.reviewMonitoringAlert(alertId, status);
      await loadSummary();
    } catch (err: any) {
      setError(err.message || 'Failed to update alert status.');
    }
  };

  if (loading && !summary) {
    return (
      <div className="bg-white border border-[#DCE3DE] rounded-xl p-8 text-center text-xs text-[#52665A]">
        Loading countywide GPS field monitoring, site check-ins, and verification intelligence...
      </div>
    );
  }

  if (error && !summary) {
    return (
      <div className="bg-white border border-rose-200 rounded-xl p-6 text-xs space-y-2">
        <div className="font-bold text-rose-900">Field Monitoring Summary Unavailable</div>
        <p className="text-rose-700">{error}</p>
        <button
          type="button"
          onClick={loadSummary}
          className="px-3 py-1.5 bg-[#14532D] text-white rounded-md font-semibold cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!summary) return null;

  const { kpis } = summary;
  const geoPct = kpis.totalProjects > 0 ? Math.round((kpis.geolocatedProjects / kpis.totalProjects) * 100) : 0;

  return (
    <div className="space-y-5 text-xs">
      {/* Header Toolbar */}
      <div className="bg-white border border-[#DCE3DE] rounded-xl p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-[#14532D]">
            <ShieldCheck className="w-4 h-4 text-[#D4A72C] shrink-0" />
            <span>Countywide Field GPS &amp; Engineer Verification Oversight</span>
          </div>
          <p className="text-[11px] text-[#52665A] mt-0.5 tabular-nums">
            Last compiled {new Date(summary.generatedAt).toLocaleString()} · Verification gap: {kpis.progressVerificationGapPct}% · Human review required before stalled status
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            disabled={evaluating}
            onClick={handleEvaluateRules}
            className="px-3 py-2 sm:py-1.5 rounded-lg bg-[#14532D] hover:bg-[#166534] text-white font-semibold cursor-pointer disabled:opacity-50"
          >
            {evaluating ? 'Evaluating Rules...' : 'Run Alert Rules'}
          </button>
          <button
            type="button"
            onClick={loadSummary}
            className="px-3 py-2 sm:py-1.5 rounded-lg bg-[#F3F5F4] hover:bg-emerald-50 border border-[#DCE3DE] text-[#14532D] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          {onNavigate && (
            <>
              <button
                type="button"
                onClick={() => onNavigate('field-verification')}
                className="px-3 py-2 sm:py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[#14532D] font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Engineer Desk</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('gis')}
                className="px-3 py-2 sm:py-1.5 rounded-lg bg-[#071E10] text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Compass className="w-3.5 h-3.5 text-[#D4A72C]" />
                <span>County GIS Map</span>
              </button>
            </>
          )}
        </div>
      </div>

      {notice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <span className="min-w-0 flex-1">{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="font-bold underline cursor-pointer shrink-0">
            Dismiss
          </button>
        </div>
      )}

      {/* Executive KPI Grid */}
      <div className={`grid grid-cols-2 ${compact ? 'md:grid-cols-3' : 'md:grid-cols-5'} gap-2.5 sm:gap-3`}>
        <div className="bg-white border border-[#DCE3DE] rounded-xl p-3 sm:p-3.5 space-y-1 min-w-0">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#52665A]">Geolocated Sites</div>
          <div className="text-base sm:text-xl font-bold text-[#14532D] tabular-nums">
            {kpis.geolocatedProjects}/{kpis.totalProjects} ({geoPct}%)
          </div>
          <div className="text-[11px] text-[#52665A] tabular-nums">
            {kpis.deviceGpsProjects} Device GPS · {kpis.manualLocationProjects} Manual
          </div>
        </div>

        <div className="bg-white border border-[#DCE3DE] rounded-xl p-3 sm:p-3.5 space-y-1 min-w-0">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#52665A]">Site Check-Ins</div>
          <div className="text-base sm:text-xl font-bold text-emerald-700 tabular-nums">
            {kpis.verifiedOnSiteCheckinsCount}/{kpis.recentCheckinsCount} Verified
          </div>
          <div className="text-[11px] text-amber-700 tabular-nums">
            {kpis.outsideOrFlaggedCheckinsCount} Outside / Flagged
          </div>
        </div>

        <div className="bg-white border border-[#DCE3DE] rounded-xl p-3 sm:p-3.5 space-y-1 min-w-0">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#52665A]">Reported vs Verified</div>
          <div className="text-base sm:text-xl font-bold text-[#14532D] tabular-nums">
            {kpis.avgVerifiedProgress}% Verified
          </div>
          <div className="text-[11px] text-[#52665A] tabular-nums">
            {kpis.avgReportedProgress}% Field Reported · {kpis.progressVerificationGapPct}% Gap
          </div>
        </div>

        <div className="bg-white border border-[#DCE3DE] rounded-xl p-3 sm:p-3.5 space-y-1 min-w-0">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#52665A]">Verification Queue</div>
          <div className="text-base sm:text-xl font-bold text-amber-700 tabular-nums">
            {kpis.pendingSubmissionsCount} Pending
          </div>
          <div className="text-[11px] text-[#52665A] tabular-nums">
            Across {kpis.projectsAwaitingVerificationCount} projects · {kpis.recentInspectionsCount} recent inspections
          </div>
        </div>

        <div className="col-span-2 md:col-span-1 bg-white border border-[#DCE3DE] rounded-xl p-3 sm:p-3.5 space-y-1 min-w-0">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#52665A]">Risks &amp; Alerts</div>
          <div className="text-base sm:text-xl font-bold text-rose-700 tabular-nums">
            {kpis.openMonitoringAlertsCount} Open Alerts
          </div>
          <div className="text-[11px] text-[#52665A] tabular-nums">
            {kpis.unresolvedDefectsCount} Defects · {kpis.overdueMilestonesCount} Overdue Milestones
          </div>
        </div>
      </div>

      {/* Monitoring Alerts & Verification Queue */}
      <div className={`grid grid-cols-1 ${compact ? '' : 'lg:grid-cols-2'} gap-4`}>
        {/* Open Monitoring Alerts */}
        <div className="bg-white border border-[#DCE3DE] rounded-xl p-3.5 sm:p-4 space-y-3 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
            <h3 className="text-sm font-bold text-[#14532D] flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#D4A72C] shrink-0" />
              <span>Monitoring Alerts ({summary.monitoringAlerts.length})</span>
            </h3>
            <span className="text-[11px] text-[#52665A]">Thresholds: {summary.rules.overdue_inspection_days}d / {summary.rules.progress_discrepancy_pct}% gap</span>
          </div>

          {summary.monitoringAlerts.length === 0 ? (
            <p className="text-[#52665A] py-6 text-center">No active monitoring alerts in scope.</p>
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {summary.monitoringAlerts.slice(0, 12).map(alert => (
                <div key={alert.id} className="p-2.5 rounded-lg border border-slate-200 bg-[#F8FAF9] space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">
                      <span className={alert.severity === 'critical' ? 'text-rose-700' : 'text-amber-700'}>
                        [{alert.severity.toUpperCase()}]
                      </span>{' '}
                      {alert.title}
                    </span>
                    <span className="text-[10px] font-mono uppercase text-slate-600">
                      {alert.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600">{alert.detail}</p>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[11px]">
                    <span className="text-slate-500">
                      {alert.project_code} · {alert.sub_county}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {onNavigate && (
                        <button
                          type="button"
                          onClick={() => onNavigate('field-verification', { projectId: alert.project_id })}
                          className="px-2 py-0.5 bg-white border border-slate-300 text-[#14532D] rounded font-semibold cursor-pointer"
                        >
                          Inspect
                        </button>
                      )}
                      {alert.status === 'open' && (
                        <button
                          type="button"
                          onClick={() => handleReviewAlert(alert.id, 'acknowledged')}
                          className="px-2 py-0.5 bg-slate-700 text-white rounded font-semibold cursor-pointer"
                        >
                          Acknowledge
                        </button>
                      )}
                      {alert.status !== 'resolved' && (
                        <button
                          type="button"
                          onClick={() => handleReviewAlert(alert.id, 'resolved')}
                          className="px-2 py-0.5 bg-emerald-700 text-white rounded font-semibold cursor-pointer"
                        >
                          Resolve
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Projects Awaiting Engineer Verification */}
        <div className="bg-white border border-[#DCE3DE] rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <h3 className="text-sm font-bold text-[#14532D] flex items-center gap-2">
              <ClipboardCheck className="w-4 h-4 text-[#D4A72C]" />
              <span>Projects Awaiting Engineer Verification ({summary.awaitingVerificationProjects.length})</span>
            </h3>
          </div>

          {summary.awaitingVerificationProjects.length === 0 ? (
            <p className="text-[#52665A] py-6 text-center">All field submissions have been reviewed.</p>
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {summary.awaitingVerificationProjects.slice(0, 12).map(proj => (
                <div key={proj.id} className="p-2.5 rounded-lg border border-slate-200 bg-[#F8FAF9] flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900 truncate">
                      {proj.project_code} · {proj.title}
                    </div>
                    <div className="text-[11px] text-[#52665A] tabular-nums">
                      {proj.sub_county} · {proj.ward} Ward · Reported {proj.progress_percentage}% vs Verified {proj.verified_progress_percentage}%
                    </div>
                    <div className="text-[10px] text-amber-800 font-semibold tabular-nums mt-0.5">
                      Pending: {proj.pending_inspections} inspections · {proj.pending_progress} progress updates · {proj.pending_photos} photos
                    </div>
                  </div>
                  {onNavigate && (
                    <button
                      type="button"
                      onClick={() => onNavigate('field-verification', { projectId: proj.id })}
                      className="px-2.5 py-1.5 bg-[#14532D] hover:bg-[#166534] text-white rounded-lg font-bold shrink-0 cursor-pointer"
                    >
                      Review
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Overdue Milestones & Unresolved Corrective Actions */}
      <div className={`grid grid-cols-1 ${compact ? '' : 'lg:grid-cols-2'} gap-4`}>
        <div className="bg-white border border-[#DCE3DE] rounded-xl p-4 space-y-3">
          <h3 className="text-sm font-bold text-[#14532D] flex items-center gap-2 border-b border-slate-100 pb-2">
            <AlertTriangle className="w-4 h-4 text-amber-600" />
            <span>Overdue Project Milestones ({summary.overdueMilestones.length})</span>
          </h3>
          {summary.overdueMilestones.length === 0 ? (
            <p className="text-[#52665A] py-4 text-center">No overdue milestones in current scope.</p>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {summary.overdueMilestones.slice(0, 10).map(ms => (
                <div key={ms.id} className="p-2.5 rounded-lg border border-slate-200 bg-[#F8FAF9] flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900 truncate">{ms.title}</div>
                    <div className="text-[11px] text-slate-600 truncate">
                      {ms.project_code} · {ms.project_title} ({ms.sub_county})
                    </div>
                  </div>
                  <div className="text-right shrink-0 tabular-nums">
                    <div className="font-bold text-rose-700">Due {ms.due_date}</div>
                    <div className="text-[10px] uppercase text-slate-500">{ms.status.replace(/_/g, ' ')}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-[#DCE3DE] rounded-xl p-4 space-y-3">
          <h3 className="text-sm font-bold text-[#14532D] flex items-center gap-2 border-b border-slate-100 pb-2">
            <Wrench className="w-4 h-4 text-rose-600" />
            <span>Unresolved Corrective Actions &amp; Defects ({summary.unresolvedCorrectiveActions.length})</span>
          </h3>
          {summary.unresolvedCorrectiveActions.length === 0 ? (
            <p className="text-[#52665A] py-4 text-center">No unresolved field corrective actions.</p>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {summary.unresolvedCorrectiveActions.slice(0, 10).map(ca => (
                <div key={ca.id} className="p-2.5 rounded-lg border border-slate-200 bg-[#F8FAF9] space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">{ca.finding}</span>
                    <span className="text-[10px] uppercase font-bold text-rose-700">
                      {String(ca.status || 'pending').replace(/_/g, ' ')}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-700">{ca.action_required}</p>
                  <div className="text-[10px] text-slate-500 tabular-nums">
                    {ca.project_code} · {ca.project_title}
                    {ca.due_date ? ` · Due ${ca.due_date}` : ''}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Docket Field Monitoring Breakdown & Recent Site Check-Ins */}
      <div className="bg-white border border-[#DCE3DE] rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#14532D] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#D4A72C]" />
            <span>Docket Field Monitoring &amp; Location Source Compliance</span>
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F8FAF9] border-b border-[#DCE3DE] text-[10px] uppercase font-bold text-[#52665A]">
              <tr>
                <th className="p-3">Docket</th>
                <th className="p-3 text-right">Projects</th>
                <th className="p-3 text-right">Geolocated</th>
                <th className="p-3 text-right">Device GPS</th>
                <th className="p-3 text-right">Reported Avg</th>
                <th className="p-3 text-right">Verified Avg</th>
                <th className="p-3 text-right">Pending Reviews</th>
                <th className="p-3 text-right">Defects / Overdue</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {summary.docketBreakdown.map(row => (
                <tr key={row.docketId} className="hover:bg-emerald-50/30">
                  <td className="p-3 font-semibold text-slate-900">
                    {row.docketAbbreviation || row.docketName}
                  </td>
                  <td className="p-3 text-right">{row.totalProjects}</td>
                  <td className="p-3 text-right">{row.geolocatedProjects}</td>
                  <td className="p-3 text-right text-emerald-700 font-semibold">{row.deviceGpsProjects}</td>
                  <td className="p-3 text-right">{row.avgReportedPct}%</td>
                  <td className="p-3 text-right font-bold text-[#14532D]">{row.avgVerifiedPct}%</td>
                  <td className="p-3 text-right text-amber-700 font-semibold">{row.awaitingVerificationCount}</td>
                  <td className="p-3 text-right text-rose-700">
                    {row.unresolvedDefectsCount} / {row.overdueMilestonesCount}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent Field Officer Site Check-Ins */}
      <div className="bg-white border border-[#DCE3DE] rounded-xl p-4 space-y-3">
        <h3 className="text-sm font-bold text-[#14532D] flex items-center gap-2 border-b border-slate-100 pb-2">
          <MapPin className="w-4 h-4 text-[#D4A72C]" />
          <span>Recent Site Check-Ins &amp; Verification Outcomes ({summary.recentCheckins.length})</span>
        </h3>
        {summary.recentCheckins.length === 0 ? (
          <p className="text-[#52665A] py-4 text-center">No project site check-ins recorded yet.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-72 overflow-y-auto">
            {summary.recentCheckins.slice(0, 14).map(chk => (
              <div key={chk.id} className="p-2.5 rounded-lg border border-slate-200 bg-[#F8FAF9] space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-900">
                    {chk.officer_name} · {chk.checkin_type === 'check_out' ? 'Check-Out' : 'Check-In'}
                  </span>
                  <span
                    className={`font-bold text-[11px] ${
                      chk.verification_status === 'Verified On-Site'
                        ? 'text-emerald-700'
                        : chk.verification_status === 'Verification Pending'
                        ? 'text-amber-700'
                        : 'text-rose-700'
                    }`}
                  >
                    {chk.verification_status}
                  </span>
                </div>
                <div className="text-[11px] text-slate-700 truncate">
                  {chk.project_code} · {chk.project_title}
                </div>
                <div className="text-[10px] text-slate-500 tabular-nums">
                  {new Date(chk.device_captured_at || chk.server_received_at).toLocaleString()}
                  {chk.distance_to_site_meters != null ? ` · ${Math.round(chk.distance_to_site_meters)}m from pin` : ''}
                  {chk.accuracy_meters != null ? ` · ±${Math.round(chk.accuracy_meters)}m` : ''}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
