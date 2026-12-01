import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { exportCecmReportToExcel, exportCecmReportToPdf } from '../../lib/cecmExports';
import type {
  CecmCommandCentrePayload,
  CecmGeneratedReport,
  DocketKpiRecord,
  CidpPriorityRecord,
  AnnualWorkPlanRecord,
} from '../../types';
import {
  BarChart3,
  FileBarChart2,
  Download,
  FileSpreadsheet,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Award,
  PlusCircle,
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
import { ChartCard, EmcTooltip } from '../charts';

interface CecmAnalyticsAndReportsProps {
  initialTab?: 'analytics' | 'reports';
}

const REPORT_TYPES = [
  { key: 'project_implementation', label: 'Project Implementation Report' },
  { key: 'budget_utilization', label: 'Budget Utilization & Absorption' },
  { key: 'service_delivery', label: 'Service Delivery & SLA Performance' },
  { key: 'workforce', label: 'Departmental Workforce & Field Officers' },
  { key: 'infrastructure', label: 'Facilities & Infrastructure Assets' },
  { key: 'monthly', label: 'Monthly Executive Briefing' },
  { key: 'quarterly', label: 'Quarterly Performance Report' },
  { key: 'annual', label: 'Annual CIDP & Delivery Report' },
];

export const CecmAnalyticsAndReports: React.FC<CecmAnalyticsAndReportsProps> = ({
  initialTab = 'analytics',
}) => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<'analytics' | 'reports'>(initialTab);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [commandData, setCommandData] = useState<CecmCommandCentrePayload | null>(null);
  const [kpis, setKpis] = useState<DocketKpiRecord[]>([]);
  const [cidpPriorities, setCidpPriorities] = useState<CidpPriorityRecord[]>([]);
  const [workPlans, setWorkPlans] = useState<AnnualWorkPlanRecord[]>([]);
  const [reports, setReports] = useState<CecmGeneratedReport[]>([]);
  const [selectedReport, setSelectedReport] = useState<CecmGeneratedReport | null>(null);

  // Report generation form
  const [reportType, setReportType] = useState('project_implementation');
  const [reportingPeriod, setReportingPeriod] = useState(() => new Date().toISOString().slice(0, 7));
  const [financialYear, setFinancialYear] = useState('2025/2026');
  const [generating, setGenerating] = useState(false);

  const docketId = user?.docket_id || undefined;

  const loadAll = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [cmdRes, kpiRes, cidpRes, wpRes, rptRes] = await Promise.all([
        api.getCecmCommandCentre(docketId),
        api.getPerformanceKpis({ docketId }).catch(() => []),
        api.getCidpPriorities({ docketId }).catch(() => []),
        api.getAnnualWorkPlans({ docketId }).catch(() => []),
        api.listCecmReports(docketId).catch(() => []),
      ]);
      setCommandData(cmdRes);
      setKpis(kpiRes || []);
      setCidpPriorities(cidpRes || []);
      setWorkPlans(wpRes || []);
      setReports(rptRes || []);
      if (rptRes && rptRes.length > 0 && !selectedReport) {
        setSelectedReport(rptRes[0]);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load departmental analytics and reports.');
    } finally {
      setLoading(false);
    }
  }, [docketId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleGenerateReport = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setGenerating(true);
      setError(null);
      setSuccessMsg(null);
      const generated = await api.generateCecmReport({
        docketId,
        reportType,
        reportingPeriod,
        financialYear,
      });
      setReports(prev => [generated, ...prev]);
      setSelectedReport(generated);
      setSuccessMsg(`Report ${generated.report_code} generated from live database records.`);
    } catch (err: any) {
      setError(err.message || 'Failed to generate report.');
    } finally {
      setGenerating(false);
    }
  };

  if (loading && !commandData) {
    return (
      <div className="bg-white border border-[#DCE3DE] rounded-xl p-8 text-center text-xs text-[#52665A]">
        Loading departmental analytics, CIDP scorecards, and reports...
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white border border-[#DCE3DE] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold text-[#14532D] uppercase tracking-wider">
            {commandData?.docket.abbreviation || 'DEPT'} · Performance & Official Reporting
          </p>
          <h1 className="text-lg font-bold text-[#111C16] mt-0.5">
            {activeTab === 'analytics' ? 'Performance & Analytics' : 'Departmental Reports & Exports'}
          </h1>
          <p className="text-xs text-[#52665A] mt-0.5">
            Track departmental KPIs, CIDP targets, annual work plans, and export verified PDF & Excel reports.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="flex gap-1 bg-[#F3F5F4] p-1 rounded-lg">
            <button
              type="button"
              onClick={() => setActiveTab('analytics')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors inline-flex items-center gap-1.5 ${
                activeTab === 'analytics' ? 'bg-[#14532D] text-white' : 'text-[#24332B] hover:bg-white'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              Analytics & KPIs
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('reports')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors inline-flex items-center gap-1.5 ${
                activeTab === 'reports' ? 'bg-[#14532D] text-white' : 'text-[#24332B] hover:bg-white'
              }`}
            >
              <FileBarChart2 className="w-3.5 h-3.5" />
              Reports & Exports
            </button>
          </div>
          <button
            type="button"
            onClick={loadAll}
            className="p-2 border border-[#DCE3DE] rounded-lg hover:bg-[#F3F5F4] text-[#52665A]"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-[#14532D]" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* TAB 1: ANALYTICS & KPIs */}
      {activeTab === 'analytics' && commandData && (
        <div className="space-y-5">
          {/* Interactive Recharts Visual Summary */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 min-w-0">
            <ChartCard
              title="Sub-County Project & GIS Delivery"
              subtitle="Registered, completed, delayed, and GIS-verified projects by sub-county."
              icon={<BarChart3 className="w-4 h-4 text-[#14532D]" />}
              exportFilename={`emc-${commandData.docket.abbreviation}-subcounty-analytics`}
              csvRows={commandData.subCountyBreakdown}
            >
              <div className="w-full h-[260px] min-w-0">
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <BarChart data={commandData.subCountyBreakdown} margin={{ top: 10, right: 12, left: -12, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8E4" vertical={false} />
                    <XAxis dataKey="subCounty" tick={{ fontSize: 11, fill: '#52665A', fontWeight: 600 }} axisLine={{ stroke: '#DCE3DE' }} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#52665A' }} axisLine={false} tickLine={false} />
                    <Tooltip content={<EmcTooltip formatter={(v) => `${v} projects`} />} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="projectCount" name="Total" fill="#14532D" radius={[4, 4, 0, 0]} maxBarSize={20} />
                    <Bar dataKey="completedCount" name="Completed" fill="#059669" radius={[4, 4, 0, 0]} maxBarSize={20} />
                    <Bar dataKey="delayedCount" name="Delayed" fill="#DC2626" radius={[4, 4, 0, 0]} maxBarSize={20} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>

            <ChartCard
              title="KPI Target Attainment & CIDP Progress"
              subtitle="Percentage attainment across registered departmental KPIs and CIDP priorities."
              icon={<Award className="w-4 h-4 text-[#D4A72C]" />}
              exportFilename={`emc-${commandData.docket.abbreviation}-kpi-attainment`}
              csvRows={kpis.map(k => ({
                code: k.kpi_code,
                indicator: k.indicator_name,
                actual: k.actual_value,
                target: k.target_value,
                attainmentPct: k.target_value > 0 ? Math.round((k.actual_value / k.target_value) * 100) : 0,
              }))}
            >
              {kpis.length === 0 && cidpPriorities.length === 0 ? (
                <div className="flex-1 flex items-center justify-center py-12 text-xs text-[#52665A]">
                  No KPI or CIDP metrics registered for this docket yet.
                </div>
              ) : (
                <div className="w-full h-[260px] min-w-0">
                  <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                    <BarChart
                      data={
                        kpis.length > 0
                          ? kpis.slice(0, 8).map(k => ({
                              label: k.kpi_code,
                              fullName: k.indicator_name,
                              pct: k.target_value > 0 ? Math.min(120, Math.round((k.actual_value / k.target_value) * 100)) : 0,
                            }))
                          : cidpPriorities.slice(0, 8).map(c => ({
                              label: c.priority_code,
                              fullName: c.programme_name,
                              pct: c.current_progress_pct,
                            }))
                      }
                      margin={{ top: 10, right: 12, left: -12, bottom: 8 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8E4" vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#52665A', fontWeight: 600 }} axisLine={{ stroke: '#DCE3DE' }} tickLine={false} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#52665A' }} axisLine={false} tickLine={false} tickFormatter={v => `${v}%`} />
                      <Tooltip content={<EmcTooltip formatter={(v) => `${v}%`} />} />
                      <Bar dataKey="pct" name="Attainment (%)" fill="#D4A72C" radius={[4, 4, 0, 0]} maxBarSize={28} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </ChartCard>
          </div>

          {/* Sub-county Scorecard Table */}
          <div className="bg-white border border-[#DCE3DE] rounded-xl overflow-hidden">
            <div className="p-4 border-b border-[#EDF1EE] flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#111C16]">Sub-County Delivery Comparison</h2>
              <span className="text-[11px] text-[#52665A] tabular-nums">
                Avg Physical Progress: <strong className="text-[#14532D]">{commandData.projectStats.avgPhysicalProgress}%</strong>
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F6F8F7] border-b border-[#E5EBE7] text-[10px] font-semibold uppercase tracking-wider text-[#52665A]">
                  <tr>
                    <th className="py-2.5 px-4">Sub-County</th>
                    <th className="py-2.5 px-4 text-center">Projects</th>
                    <th className="py-2.5 px-4 text-center">Completed</th>
                    <th className="py-2.5 px-4 text-center">Delayed</th>
                    <th className="py-2.5 px-4 text-center">GIS Verified</th>
                    <th className="py-2.5 px-4 text-right">Allocated Budget (KES)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDF1EE]">
                  {commandData.subCountyBreakdown.map(sc => (
                    <tr key={sc.subCounty} className="hover:bg-[#F6F8F7]">
                      <td className="py-2.5 px-4 font-semibold text-[#111C16]">{sc.subCounty}</td>
                      <td className="py-2.5 px-4 text-center tabular-nums">{sc.projectCount}</td>
                      <td className="py-2.5 px-4 text-center font-semibold text-emerald-700 tabular-nums">{sc.completedCount}</td>
                      <td className="py-2.5 px-4 text-center font-semibold text-rose-700 tabular-nums">{sc.delayedCount}</td>
                      <td className="py-2.5 px-4 text-center tabular-nums">{sc.mappedGisCount}</td>
                      <td className="py-2.5 px-4 text-right font-semibold tabular-nums">
                        {Math.round(sc.totalBudget).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Departmental KPI Scorecards */}
          <div className="bg-white border border-[#DCE3DE] rounded-xl overflow-hidden">
            <div className="p-4 border-b border-[#EDF1EE] flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#111C16] flex items-center gap-1.5">
                <Award className="w-4 h-4 text-[#D4A72C]" />
                Departmental Performance KPIs ({kpis.length})
              </h2>
            </div>
            {kpis.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#52665A]">
                No custom KPIs logged for this docket yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F6F8F7] border-b border-[#E5EBE7] text-[10px] font-semibold uppercase tracking-wider text-[#52665A]">
                    <tr>
                      <th className="py-2.5 px-4">Indicator</th>
                      <th className="py-2.5 px-4 text-right">Target</th>
                      <th className="py-2.5 px-4 text-right">Actual</th>
                      <th className="py-2.5 px-4 text-right">Attainment</th>
                      <th className="py-2.5 px-4">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EDF1EE]">
                    {kpis.map(k => {
                      const pct = k.target_value > 0 ? Math.round((k.actual_value / k.target_value) * 100) : 0;
                      return (
                        <tr key={k.id} className="hover:bg-[#F6F8F7]">
                          <td className="py-2.5 px-4">
                            <p className="font-semibold text-[#111C16]">{k.indicator_name}</p>
                            <p className="text-[11px] text-[#52665A]">{k.sub_county || 'County-wide'} · {k.financial_year}</p>
                          </td>
                          <td className="py-2.5 px-4 text-right tabular-nums">
                            {k.target_value} {k.unit}
                          </td>
                          <td className="py-2.5 px-4 text-right font-semibold tabular-nums">
                            {k.actual_value} {k.unit}
                          </td>
                          <td className="py-2.5 px-4 text-right font-semibold text-[#14532D] tabular-nums">{pct}%</td>
                          <td className="py-2.5 px-4 capitalize text-[#24332B]">{k.status.replace(/_/g, ' ')}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* CIDP & Annual Work Plans */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white border border-[#DCE3DE] rounded-xl p-4 space-y-3">
              <h3 className="text-sm font-semibold text-[#111C16]">CIDP Strategic Priorities ({cidpPriorities.length})</h3>
              {cidpPriorities.length === 0 ? (
                <p className="text-xs text-[#52665A] py-4 text-center">No CIDP priorities linked to this docket.</p>
              ) : (
                <div className="space-y-2.5">
                  {cidpPriorities.map(cp => (
                    <div key={cp.id} className="p-3 bg-[#F6F8F7] border border-[#E5EBE7] rounded-lg space-y-1.5">
                      <div className="flex justify-between items-start gap-2 text-xs">
                        <p className="font-semibold text-[#111C16]">{cp.programme_name}</p>
                        <span className="font-bold text-[#14532D] tabular-nums shrink-0">{cp.current_progress_pct}%</span>
                      </div>
                      <p className="text-[11px] text-[#52665A]">{cp.strategic_pillar} · Target: {cp.target_outcome}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white border border-[#DCE3DE] rounded-xl p-4 space-y-3">
              <h3 className="text-sm font-semibold text-[#111C16]">Annual Work Plans ({workPlans.length})</h3>
              {workPlans.length === 0 ? (
                <p className="text-xs text-[#52665A] py-4 text-center">No annual work plans registered under this docket.</p>
              ) : (
                <div className="space-y-2.5">
                  {workPlans.map(wp => (
                    <div key={wp.id} className="p-3 bg-[#F6F8F7] border border-[#E5EBE7] rounded-lg space-y-1">
                      <div className="flex justify-between items-start gap-2 text-xs">
                        <p className="font-semibold text-[#111C16]">{wp.activity_title}</p>
                        <span className="font-bold text-[#14532D] tabular-nums shrink-0">{wp.completion_pct}%</span>
                      </div>
                      <p className="text-[11px] text-[#52665A] capitalize">
                        {wp.quarter} · {wp.financial_year} · {wp.status.replace(/_/g, ' ')}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: REPORT GENERATOR & PDF/EXCEL EXPORTS */}
      {activeTab === 'reports' && (
        <div className="space-y-5">
          {/* Generator Form */}
          <form onSubmit={handleGenerateReport} className="bg-white border border-[#DCE3DE] rounded-xl p-5 space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-[#111C16]">Generate Official Departmental Report</h2>
              <p className="text-[11px] text-[#52665A]">
                Compiles live database records scoped strictly to {commandData?.docket.name} with downloadable PDF & Excel files.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end text-xs">
              <div className="sm:col-span-2">
                <label className="block font-semibold text-[#24332B] mb-1">Report Type</label>
                <select
                  value={reportType}
                  onChange={e => setReportType(e.target.value)}
                  className="w-full border border-[#DCE3DE] rounded-lg px-3 py-2 bg-white text-xs"
                >
                  {REPORT_TYPES.map(rt => (
                    <option key={rt.key} value={rt.key}>
                      {rt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Reporting Period</label>
                <input
                  type="text"
                  required
                  value={reportingPeriod}
                  onChange={e => setReportingPeriod(e.target.value)}
                  placeholder="e.g. 2026-04 or Q3"
                  className="w-full border border-[#DCE3DE] rounded-lg px-3 py-2 text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Financial Year</label>
                <select
                  value={financialYear}
                  onChange={e => setFinancialYear(e.target.value)}
                  className="w-full border border-[#DCE3DE] rounded-lg px-3 py-2 bg-white text-xs"
                >
                  <option value="2025/2026">FY 2025/2026</option>
                  <option value="2024/2025">FY 2024/2025</option>
                  <option value="2023/2024">FY 2023/2024</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={generating}
                className="px-4 py-2 bg-[#14532D] hover:bg-[#0E3F22] text-white text-xs font-semibold rounded-lg transition-colors inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                <PlusCircle className="w-3.5 h-3.5 text-[#D4A72C]" />
                {generating ? 'Compiling Report...' : 'Generate Report from Live DB'}
              </button>
            </div>
          </form>

          {/* Active Report Preview & Exports */}
          {selectedReport && (
            <div className="bg-white border border-[#DCE3DE] rounded-xl overflow-hidden">
              <div className="p-4 border-b border-[#EDF1EE] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] font-semibold text-[#14532D] tabular-nums">
                    {selectedReport.report_code} · {selectedReport.docket_name} ({selectedReport.docket_abbreviation})
                  </p>
                  <h3 className="text-sm font-bold text-[#111C16]">{selectedReport.title}</h3>
                  <p className="text-[11px] text-[#52665A] tabular-nums">
                    Period: {selectedReport.reporting_period} · FY {selectedReport.financial_year} · Generated by {selectedReport.generated_by_name} on{' '}
                    {new Date(selectedReport.created_at).toLocaleString()}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => exportCecmReportToPdf(selectedReport)}
                    className="px-3 py-1.5 bg-[#14532D] hover:bg-[#0E3F22] text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5 text-[#D4A72C]" />
                    Download PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => exportCecmReportToExcel(selectedReport)}
                    className="px-3 py-1.5 bg-white hover:bg-[#F3F5F4] text-[#14532D] border border-[#DCE3DE] text-xs font-semibold rounded-lg inline-flex items-center gap-1.5"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    Download Excel (.xlsx)
                  </button>
                </div>
              </div>

              {/* Summary Metrics Strip */}
              <div className="p-4 bg-[#F6F8F7] border-b border-[#EDF1EE] grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                {Object.entries(selectedReport.summary || {}).map(([k, v]) => (
                  <div key={k} className="bg-white border border-[#E5EBE7] rounded-lg p-2.5">
                    <p className="text-[10px] text-[#52665A] capitalize">
                      {k.replace(/([A-Z])/g, ' $1').trim()}
                    </p>
                    <p className="text-sm font-bold text-[#111C16] tabular-nums mt-0.5">
                      {typeof v === 'number' ? v.toLocaleString() : String(v ?? '-')}
                    </p>
                  </div>
                ))}
              </div>

              {/* Tabular Preview */}
              <div className="overflow-x-auto max-h-80">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F6F8F7] border-b border-[#E5EBE7] text-[10px] font-semibold uppercase tracking-wider text-[#52665A]">
                    <tr>
                      {selectedReport.columns.map(col => (
                        <th key={col} className="py-2.5 px-4 whitespace-nowrap">{col}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EDF1EE]">
                    {selectedReport.rows.length === 0 ? (
                      <tr>
                        <td colSpan={Math.max(1, selectedReport.columns.length)} className="py-6 text-center text-[#52665A]">
                          No records found in this reporting scope.
                        </td>
                      </tr>
                    ) : (
                      selectedReport.rows.map((row, idx) => (
                        <tr key={idx} className="hover:bg-[#F6F8F7]">
                          {selectedReport.columns.map(col => (
                            <td key={col} className="py-2 px-4 tabular-nums text-[#24332B]">
                              {typeof row[col] === 'number' ? row[col].toLocaleString() : String(row[col] ?? '-')}
                            </td>
                          ))}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Previously Generated Reports Archive */}
          <div className="bg-white border border-[#DCE3DE] rounded-xl overflow-hidden">
            <div className="p-4 border-b border-[#EDF1EE]">
              <h3 className="text-sm font-semibold text-[#111C16]">Departmental Report Archive ({reports.length})</h3>
            </div>
            {reports.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#52665A]">
                No departmental reports generated yet. Use the form above to compile your first PDF & Excel report.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F6F8F7] border-b border-[#E5EBE7] text-[10px] font-semibold uppercase tracking-wider text-[#52665A]">
                    <tr>
                      <th className="py-2.5 px-4">Code & Title</th>
                      <th className="py-2.5 px-4">Period & FY</th>
                      <th className="py-2.5 px-4">Generated By</th>
                      <th className="py-2.5 px-4 text-right">Exports</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EDF1EE]">
                    {reports.map(r => (
                      <tr
                        key={r.id}
                        onClick={() => setSelectedReport(r)}
                        className={`cursor-pointer hover:bg-[#F6F8F7] ${selectedReport?.id === r.id ? 'bg-[#F3F7F4]' : ''}`}
                      >
                        <td className="py-2.5 px-4">
                          <p className="font-semibold text-[#111C16]">{r.title}</p>
                          <p className="text-[11px] text-[#52665A] tabular-nums">{r.report_code} · {r.rows.length} rows</p>
                        </td>
                        <td className="py-2.5 px-4 tabular-nums text-[#24332B]">
                          {r.reporting_period} · FY {r.financial_year}
                        </td>
                        <td className="py-2.5 px-4 text-[#52665A] tabular-nums">
                          {r.generated_by_name} · {new Date(r.created_at).toLocaleDateString()}
                        </td>
                        <td className="py-2.5 px-4 text-right space-x-2 whitespace-nowrap" onClick={e => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() => exportCecmReportToPdf(r)}
                            className="px-2.5 py-1 bg-[#14532D] text-white rounded text-[11px] font-semibold hover:bg-[#0E3F22]"
                          >
                            PDF
                          </button>
                          <button
                            type="button"
                            onClick={() => exportCecmReportToExcel(r)}
                            className="px-2.5 py-1 border border-[#DCE3DE] text-[#14532D] rounded text-[11px] font-semibold hover:bg-[#F3F5F4]"
                          >
                            Excel
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
