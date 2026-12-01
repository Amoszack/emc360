import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import type {
  HealthFacilityRecord,
  HealthMonthlyReportRecord,
  HealthAnalyticsResponse,
  AgricultureProgrammeRecord,
  AgricultureFacilityRecord,
  AgricultureAnalyticsResponse,
} from '../../types';
import {
  Stethoscope,
  Sprout,
  Plus,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  X,
  FilePlus2,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';

const SUB_COUNTIES = ['Keiyo North', 'Keiyo South', 'Marakwet East', 'Marakwet West'];
const WARDS_BY_SC: Record<string, string[]> = {
  'Keiyo North': ['Kamariny', 'Tambach', 'Kapchemutwa', 'Emsoo'],
  'Keiyo South': ['Kaptarakwa', 'Chepkorio', 'Soy North', 'Soy South', 'Kabiemit', 'Metkei'],
  'Marakwet East': ['Kapyego', 'Sambirir', 'Endo', 'Embobut/Embolot'],
  'Marakwet West': ['Lelan', 'Sengwer', "Cherang'any/Chebororwa", 'Moiben/Kuserwo', 'Kapsowar', 'Arror'],
};

export const SectorIntelligenceCenter: React.FC = () => {
  const { user } = useAuth();
  const role = user?.role || '';
  const isExecutiveOrAudit = ['governor', 'deputy_governor', 'auditor', 'sys_admin'].includes(role);
  const canHealth = isExecutiveOrAudit || user?.docket_id === 'health-services';
  const canAgri = isExecutiveOrAudit || user?.docket_id === 'agriculture-livestock';
  const canModify = role !== 'auditor';

  const [sector, setSector] = useState<'health' | 'agriculture'>(canHealth ? 'health' : 'agriculture');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Health State
  const [healthAnalytics, setHealthAnalytics] = useState<HealthAnalyticsResponse | null>(null);
  const [healthFacilities, setHealthFacilities] = useState<HealthFacilityRecord[]>([]);
  const [healthReports, setHealthReports] = useState<HealthMonthlyReportRecord[]>([]);
  const [showHealthFacModal, setShowHealthFacModal] = useState(false);
  const [reportTargetFac, setReportTargetFac] = useState<HealthFacilityRecord | null>(null);

  // Agriculture State
  const [agriAnalytics, setAgriAnalytics] = useState<AgricultureAnalyticsResponse | null>(null);
  const [agriProgrammes, setAgriProgrammes] = useState<AgricultureProgrammeRecord[]>([]);
  const [agriFacilities, setAgriFacilities] = useState<AgricultureFacilityRecord[]>([]);
  const [showAgriProgModal, setShowAgriProgModal] = useState(false);
  const [showAgriFacModal, setShowAgriFacModal] = useState(false);
  const [editProg, setEditProg] = useState<AgricultureProgrammeRecord | null>(null);

  // Forms
  const [healthFacForm, setHealthFacForm] = useState({
    name: '',
    facilityLevel: 'Level 3 Health Centre',
    ownership: 'County Government',
    subCounty: 'Keiyo North',
    ward: 'Kamariny',
    bedCapacity: '12',
    maternityBeds: '4',
    clinicalStaffCount: '8',
    coldChainStatus: 'functional',
    essentialDrugStockPct: '85',
    facilityInCharge: '',
  });

  const [healthReportForm, setHealthReportForm] = useState({
    reportMonth: new Date().toISOString().slice(0, 7),
    outpatientVisits: '0',
    inpatientAdmissions: '0',
    skilledDeliveries: '0',
    immunizationsGiven: '0',
    essentialDrugStockPct: '85',
    stockoutAlerts: '',
  });

  const [agriProgForm, setAgriProgForm] = useState({
    name: '',
    valueChain: 'dairy',
    programmeType: 'extension_service',
    subCounty: 'Keiyo South',
    ward: 'Chepkorio',
    targetBeneficiaries: '500',
    reachedBeneficiaries: '0',
    budgetAllocated: '0',
    officerInCharge: user?.full_name || '',
  });

  const [editProgForm, setEditProgForm] = useState({
    reachedBeneficiaries: '0',
    subsidyUnitsDistributed: '0',
    extensionVisits: '0',
    status: 'active',
  });

  const [agriFacForm, setAgriFacForm] = useState({
    name: '',
    facilityType: 'milk_cooler',
    subCounty: 'Keiyo South',
    ward: 'Chepkorio',
    capacityDescription: '',
    utilizationPct: '75',
    operationalStatus: 'operational',
  });

  const loadData = useCallback(async () => {
    if (!canHealth && !canAgri) return;
    setLoading(true);
    setError(null);
    try {
      if (sector === 'health' && canHealth) {
        const [ha, hf, hr] = await Promise.all([
          api.getHealthAnalytics(),
          api.getHealthFacilities(),
          api.getHealthReports(),
        ]);
        setHealthAnalytics(ha);
        setHealthFacilities(hf);
        setHealthReports(hr);
      } else if (sector === 'agriculture' && canAgri) {
        const [aa, ap, af] = await Promise.all([
          api.getAgricultureAnalytics(),
          api.getAgricultureProgrammes(),
          api.getAgricultureFacilities(),
        ]);
        setAgriAnalytics(aa);
        setAgriProgrammes(ap);
        setAgriFacilities(af);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load sector intelligence.');
    } finally {
      setLoading(false);
    }
  }, [sector, canHealth, canAgri]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (!canHealth && !canAgri) {
    return (
      <div className="bg-white border border-[#DCE3DE] rounded-xl p-10 text-center space-y-2">
        <ShieldAlert className="w-10 h-10 text-rose-600 mx-auto" />
        <h2 className="text-sm font-bold text-[#14532D]">Authorized Sector Access Restricted</h2>
        <p className="text-xs text-[#52665A] max-w-md mx-auto">
          Health &amp; Agriculture Intelligence is strictly restricted to Executive Leadership, Auditors, ICT Admin, and assigned Health Services or Agriculture &amp; Livestock docket officers.
        </p>
      </div>
    );
  }

  const handleCreateHealthFacility = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await api.createHealthFacility({
        ...healthFacForm,
        bedCapacity: Number(healthFacForm.bedCapacity) || 0,
        maternityBeds: Number(healthFacForm.maternityBeds) || 0,
        clinicalStaffCount: Number(healthFacForm.clinicalStaffCount) || 0,
        essentialDrugStockPct: Number(healthFacForm.essentialDrugStockPct) || 0,
      });
      setShowHealthFacModal(false);
      setNotice('Health facility registered in county sector intelligence.');
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to register health facility.');
    }
  };

  const handleSubmitHealthReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTargetFac) return;
    setError(null);
    try {
      await api.submitHealthReport(reportTargetFac.id, {
        ...healthReportForm,
        outpatientVisits: Number(healthReportForm.outpatientVisits) || 0,
        inpatientAdmissions: Number(healthReportForm.inpatientAdmissions) || 0,
        skilledDeliveries: Number(healthReportForm.skilledDeliveries) || 0,
        immunizationsGiven: Number(healthReportForm.immunizationsGiven) || 0,
        essentialDrugStockPct: Number(healthReportForm.essentialDrugStockPct) || 0,
      });
      setReportTargetFac(null);
      setNotice('Monthly facility service delivery report recorded.');
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to submit monthly health report.');
    }
  };

  const handleCreateAgriProg = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await api.createAgricultureProgramme({
        ...agriProgForm,
        targetBeneficiaries: Number(agriProgForm.targetBeneficiaries) || 0,
        reachedBeneficiaries: Number(agriProgForm.reachedBeneficiaries) || 0,
        budgetAllocated: Number(agriProgForm.budgetAllocated) || 0,
      });
      setShowAgriProgModal(false);
      setNotice('Agricultural value chain programme registered.');
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to register agriculture programme.');
    }
  };

  const handleUpdateAgriProg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editProg) return;
    setError(null);
    try {
      await api.updateAgricultureProgramme(editProg.id, {
        reachedBeneficiaries: Number(editProgForm.reachedBeneficiaries) || 0,
        subsidyUnitsDistributed: Number(editProgForm.subsidyUnitsDistributed) || 0,
        extensionVisits: Number(editProgForm.extensionVisits) || 0,
        status: editProgForm.status,
      });
      setEditProg(null);
      setNotice('Programme farmer reach and extension telemetry updated.');
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to update programme.');
    }
  };

  const handleCreateAgriFac = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await api.createAgricultureFacility({
        ...agriFacForm,
        utilizationPct: Number(agriFacForm.utilizationPct) || 0,
      });
      setShowAgriFacModal(false);
      setNotice('Agricultural infrastructure facility registered.');
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to register agriculture facility.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-[#DCE3DE] rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-bold text-[#14532D] flex items-center gap-2">
            {sector === 'health' ? <Stethoscope className="w-5 h-5 text-[#D4A72C]" /> : <Sprout className="w-5 h-5 text-[#D4A72C]" />}
            <span>Health &amp; Agriculture Sector Intelligence</span>
          </h1>
          <p className="text-xs text-[#52665A] mt-0.5">
            Authorized facility readiness, essential drug stock &amp; maternal care monitoring alongside agricultural value-chain reach and cold-chain/dip infrastructure.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canHealth && (
            <button
              onClick={() => setSector('health')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 ${
                sector === 'health' ? 'bg-[#14532D] text-white' : 'bg-[#F3F5F4] text-[#24332B] border border-[#DCE3DE]'
              }`}
            >
              <Stethoscope className="w-3.5 h-3.5" /> Health Services
            </button>
          )}
          {canAgri && (
            <button
              onClick={() => setSector('agriculture')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 ${
                sector === 'agriculture' ? 'bg-[#14532D] text-white' : 'bg-[#F3F5F4] text-[#24332B] border border-[#DCE3DE]'
              }`}
            >
              <Sprout className="w-3.5 h-3.5" /> Agriculture &amp; Livestock
            </button>
          )}
          <button onClick={loadData} className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#F3F5F4] border border-[#DCE3DE] rounded-md text-xs font-semibold text-[#24332B]">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 px-4 py-3 rounded-lg text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2"><AlertCircle className="w-4 h-4 shrink-0" /><span>{error}</span></div>
          <button onClick={() => setError(null)}><X className="w-4 h-4" /></button>
        </div>
      )}
      {notice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 px-4 py-3 rounded-lg text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" /><span>{notice}</span></div>
          <button onClick={() => setNotice(null)}><X className="w-4 h-4" /></button>
        </div>
      )}

      {/* HEALTH INTELLIGENCE WORKSPACE */}
      {sector === 'health' && canHealth && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="bg-white border border-[#DCE3DE] rounded-xl p-4">
              <p className="text-[11px] font-bold text-[#52665A] uppercase">Health Facilities</p>
              <p className="text-2xl font-bold text-[#14532D] mt-1 font-mono tabular-nums">{healthAnalytics?.summary.totalFacilities ?? 0}</p>
              <p className="text-[11px] text-[#52665A] mt-0.5">{healthAnalytics?.summary.operationalFacilities ?? 0} operational</p>
            </div>
            <div className="bg-white border border-[#DCE3DE] rounded-xl p-4">
              <p className="text-[11px] font-bold text-[#52665A] uppercase">Bed &amp; Maternity Capacity</p>
              <p className="text-2xl font-bold text-[#14532D] mt-1 font-mono tabular-nums">{healthAnalytics?.summary.totalBeds ?? 0}</p>
              <p className="text-[11px] text-[#52665A] mt-0.5">{healthAnalytics?.summary.totalMaternityBeds ?? 0} maternity beds</p>
            </div>
            <div className="bg-white border border-[#DCE3DE] rounded-xl p-4">
              <p className="text-[11px] font-bold text-[#52665A] uppercase">Avg Drug Stock</p>
              <p className="text-2xl font-bold text-[#14532D] mt-1 font-mono tabular-nums">{healthAnalytics?.summary.avgDrugStockPct ?? 0}%</p>
              <p className="text-[11px] text-[#52665A] mt-0.5">{healthAnalytics?.summary.coldChainIssues ?? 0} cold-chain alerts</p>
            </div>
            <div className="bg-white border border-[#DCE3DE] rounded-xl p-4">
              <p className="text-[11px] font-bold text-[#52665A] uppercase">Outpatient Visits</p>
              <p className="text-2xl font-bold text-[#14532D] mt-1 font-mono tabular-nums">{(healthAnalytics?.summary.totalOutpatientVisits ?? 0).toLocaleString()}</p>
              <p className="text-[11px] text-[#52665A] mt-0.5">{healthAnalytics?.summary.totalClinicalStaff ?? 0} clinical staff</p>
            </div>
            <div className="bg-white border border-[#DCE3DE] rounded-xl p-4">
              <p className="text-[11px] font-bold text-[#52665A] uppercase">Deliveries &amp; Vaccines</p>
              <p className="text-2xl font-bold text-emerald-700 mt-1 font-mono tabular-nums">{(healthAnalytics?.summary.totalSkilledDeliveries ?? 0).toLocaleString()}</p>
              <p className="text-[11px] text-[#52665A] mt-0.5">{(healthAnalytics?.summary.totalImmunizations ?? 0).toLocaleString()} immunizations</p>
            </div>
          </div>

          <div className="bg-white border border-[#DCE3DE] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#DCE3DE] flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-[#14532D]">County Health Facilities Directory</h2>
                <p className="text-xs text-[#52665A]">Real-time bed capacity, cold chain reliability, and essential medical supply levels</p>
              </div>
              {canModify && (
                <button onClick={() => setShowHealthFacModal(true)} className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#14532D] text-white rounded-md text-xs font-semibold whitespace-nowrap shrink-0">
                  <Plus className="w-3.5 h-3.5" /> Register Facility
                </button>
              )}
            </div>
            {healthFacilities.length === 0 ? (
              <div className="p-10 text-center text-xs text-[#52665A]">No health facilities registered yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#F3F5F4] border-b border-[#DCE3DE] text-[11px] font-bold text-[#52665A] uppercase">
                      <th className="py-2.5 px-4">Code &amp; Facility</th>
                      <th className="py-2.5 px-4">Sub-County / Ward</th>
                      <th className="py-2.5 px-4 text-right">Beds / Staff</th>
                      <th className="py-2.5 px-4 text-right">Drug Stock / Cold Chain</th>
                      <th className="py-2.5 px-4 text-right">Report</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {healthFacilities.map(f => (
                      <tr key={f.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4">
                          <div className="font-mono font-bold text-[#14532D]">{f.facility_code}</div>
                          <div className="font-semibold text-[#24332B]">{f.name}</div>
                          <div className="text-[11px] text-[#52665A]">{f.facility_level} · {f.ownership}</div>
                        </td>
                        <td className="py-3 px-4 text-[#52665A]">{f.sub_county} · {f.ward}</td>
                        <td className="py-3 px-4 text-right font-mono">
                          <div>{f.bed_capacity} beds ({f.maternity_beds} mat)</div>
                          <div className="text-[11px] text-[#52665A]">{f.clinical_staff_count} clinicians</div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono">
                          <div className={`font-bold ${f.essential_drug_stock_pct < 60 ? 'text-rose-700' : 'text-emerald-700'}`}>{f.essential_drug_stock_pct}% stock</div>
                          <div className={`text-[11px] uppercase ${f.cold_chain_status === 'functional' ? 'text-[#52665A]' : 'text-rose-700 font-bold'}`}>
                            Cold chain: {f.cold_chain_status}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right">
                          {canModify && (
                            <button
                              onClick={() => {
                                setReportTargetFac(f);
                                setHealthReportForm(prev => ({ ...prev, essentialDrugStockPct: String(f.essential_drug_stock_pct) }));
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#F3F5F4] hover:bg-emerald-50 border border-[#DCE3DE] rounded text-[11px] font-semibold text-[#14532D] whitespace-nowrap"
                            >
                              <FilePlus2 className="w-3 h-3" /> Monthly Report
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {healthReports.length > 0 && (
            <div className="bg-white border border-[#DCE3DE] rounded-xl overflow-hidden">
              <div className="px-5 py-3 border-b border-[#DCE3DE] text-xs font-bold text-[#14532D] uppercase">
                Submitted Monthly Facility Service Reports ({healthReports.length})
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#F3F5F4] border-b border-[#DCE3DE] text-[11px] font-bold text-[#52665A] uppercase">
                      <th className="py-2 px-4">Month</th>
                      <th className="py-2 px-4">Facility</th>
                      <th className="py-2 px-4 text-right">Outpatient</th>
                      <th className="py-2 px-4 text-right">Deliveries</th>
                      <th className="py-2 px-4 text-right">Immunizations</th>
                      <th className="py-2 px-4">Stockout Alerts</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums font-mono">
                    {healthReports.slice(0, 10).map(r => (
                      <tr key={r.id}>
                        <td className="py-2 px-4">{r.report_month}</td>
                        <td className="py-2 px-4 font-sans font-semibold text-[#24332B]">{r.facility_name}</td>
                        <td className="py-2 px-4 text-right">{r.outpatient_visits.toLocaleString()}</td>
                        <td className="py-2 px-4 text-right">{r.skilled_deliveries}</td>
                        <td className="py-2 px-4 text-right">{r.immunizations_given}</td>
                        <td className="py-2 px-4 font-sans text-[#52665A]">{r.stockout_alerts || 'None'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* AGRICULTURE INTELLIGENCE WORKSPACE */}
      {sector === 'agriculture' && canAgri && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="bg-white border border-[#DCE3DE] rounded-xl p-4">
              <p className="text-[11px] font-bold text-[#52665A] uppercase">Active Programmes</p>
              <p className="text-2xl font-bold text-[#14532D] mt-1 font-mono tabular-nums">{agriAnalytics?.summary.activeProgrammes ?? 0}</p>
              <p className="text-[11px] text-[#52665A] mt-0.5">{agriAnalytics?.summary.totalProgrammes ?? 0} total value-chain</p>
            </div>
            <div className="bg-white border border-[#DCE3DE] rounded-xl p-4">
              <p className="text-[11px] font-bold text-[#52665A] uppercase">Farmers Reached</p>
              <p className="text-2xl font-bold text-[#14532D] mt-1 font-mono tabular-nums">{(agriAnalytics?.summary.reachedBeneficiaries ?? 0).toLocaleString()}</p>
              <p className="text-[11px] text-[#52665A] mt-0.5">{agriAnalytics?.summary.reachRatePct ?? 0}% of {(agriAnalytics?.summary.targetBeneficiaries ?? 0).toLocaleString()} target</p>
            </div>
            <div className="bg-white border border-[#DCE3DE] rounded-xl p-4">
              <p className="text-[11px] font-bold text-[#52665A] uppercase">Subsidy Units Issued</p>
              <p className="text-2xl font-bold text-[#14532D] mt-1 font-mono tabular-nums">{(agriAnalytics?.summary.totalSubsidyUnits ?? 0).toLocaleString()}</p>
              <p className="text-[11px] text-[#52665A] mt-0.5">Inputs, seedlings &amp; AI doses</p>
            </div>
            <div className="bg-white border border-[#DCE3DE] rounded-xl p-4">
              <p className="text-[11px] font-bold text-[#52665A] uppercase">Extension Field Visits</p>
              <p className="text-2xl font-bold text-[#14532D] mt-1 font-mono tabular-nums">{(agriAnalytics?.summary.totalExtensionVisits ?? 0).toLocaleString()}</p>
              <p className="text-[11px] text-[#52665A] mt-0.5">Ward agronomist outreach</p>
            </div>
            <div className="bg-white border border-[#DCE3DE] rounded-xl p-4">
              <p className="text-[11px] font-bold text-[#52665A] uppercase">Agri Infrastructure</p>
              <p className="text-2xl font-bold text-[#14532D] mt-1 font-mono tabular-nums">{agriAnalytics?.summary.totalFacilities ?? 0}</p>
              <p className="text-[11px] text-[#52665A] mt-0.5">{agriAnalytics?.summary.operationalFacilities ?? 0} operational</p>
            </div>
          </div>

          <div className="bg-white border border-[#DCE3DE] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#DCE3DE] flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-[#14532D]">Agricultural Value-Chain Programmes</h2>
                <p className="text-xs text-[#52665A]">Dairy, Irish potato, avocado, coffee, irrigation schemes, and farmer extension outreach</p>
              </div>
              {canModify && (
                <button onClick={() => setShowAgriProgModal(true)} className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#14532D] text-white rounded-md text-xs font-semibold whitespace-nowrap shrink-0">
                  <Plus className="w-3.5 h-3.5" /> Register Programme
                </button>
              )}
            </div>
            {agriProgrammes.length === 0 ? (
              <div className="p-10 text-center text-xs text-[#52665A]">No agricultural programmes registered yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#F3F5F4] border-b border-[#DCE3DE] text-[11px] font-bold text-[#52665A] uppercase">
                      <th className="py-2.5 px-4">Code &amp; Programme</th>
                      <th className="py-2.5 px-4">Value Chain &amp; Area</th>
                      <th className="py-2.5 px-4 text-right">Beneficiary Reach</th>
                      <th className="py-2.5 px-4 text-right">Subsidies / Visits</th>
                      <th className="py-2.5 px-4 text-right">Update</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {agriProgrammes.map(p => (
                      <tr key={p.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4">
                          <div className="font-mono font-bold text-[#14532D]">{p.programme_code}</div>
                          <div className="font-semibold text-[#24332B]">{p.name}</div>
                        </td>
                        <td className="py-3 px-4 text-[#52665A] capitalize">
                          <div>{p.value_chain.replace(/_/g, ' ')} · {p.programme_type.replace(/_/g, ' ')}</div>
                          <div className="text-[11px]">{p.sub_county}{p.ward ? ` · ${p.ward}` : ''}</div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono">
                          <div className="font-bold text-[#14532D]">{p.reached_beneficiaries.toLocaleString()} / {p.target_beneficiaries.toLocaleString()}</div>
                          <div className="text-[11px] uppercase text-[#52665A]">{p.status}</div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono">
                          <div>{p.subsidy_units_distributed.toLocaleString()} units</div>
                          <div className="text-[11px] text-[#52665A]">{p.extension_visits} visits</div>
                        </td>
                        <td className="py-3 px-4 text-right">
                          {canModify && (
                            <button
                              onClick={() => {
                                setEditProg(p);
                                setEditProgForm({
                                  reachedBeneficiaries: String(p.reached_beneficiaries),
                                  subsidyUnitsDistributed: String(p.subsidy_units_distributed),
                                  extensionVisits: String(p.extension_visits),
                                  status: p.status,
                                });
                              }}
                              className="px-2.5 py-1 bg-[#F3F5F4] hover:bg-emerald-50 border border-[#DCE3DE] rounded text-[11px] font-semibold text-[#14532D]"
                            >
                              Update Reach
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="bg-white border border-[#DCE3DE] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#DCE3DE] flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-[#14532D]">Milk Coolers, Cattle Dips &amp; Value-Addition Facilities</h2>
                <p className="text-xs text-[#52665A]">County agricultural infrastructure utilization and operational readiness</p>
              </div>
              {canModify && (
                <button onClick={() => setShowAgriFacModal(true)} className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#14532D] text-white rounded-md text-xs font-semibold whitespace-nowrap shrink-0">
                  <Plus className="w-3.5 h-3.5" /> Register Facility
                </button>
              )}
            </div>
            {agriFacilities.length === 0 ? (
              <div className="p-10 text-center text-xs text-[#52665A]">No agricultural facilities registered yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#F3F5F4] border-b border-[#DCE3DE] text-[11px] font-bold text-[#52665A] uppercase">
                      <th className="py-2.5 px-4">Code &amp; Facility</th>
                      <th className="py-2.5 px-4">Type</th>
                      <th className="py-2.5 px-4">Sub-County / Ward</th>
                      <th className="py-2.5 px-4 text-right">Utilization</th>
                      <th className="py-2.5 px-4">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {agriFacilities.map(af => (
                      <tr key={af.id}>
                        <td className="py-3 px-4">
                          <div className="font-mono font-bold text-[#14532D]">{af.facility_code}</div>
                          <div className="font-semibold text-[#24332B]">{af.name}</div>
                        </td>
                        <td className="py-3 px-4 capitalize text-[#52665A]">{af.facility_type.replace(/_/g, ' ')}</td>
                        <td className="py-3 px-4 text-[#52665A]">{af.sub_county} · {af.ward}</td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-[#14532D]">{af.utilization_pct}%</td>
                        <td className="py-3 px-4 font-mono text-[11px] uppercase font-bold text-emerald-700">{af.operational_status.replace(/_/g, ' ')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Health Modals */}
      {showHealthFacModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleCreateHealthFacility} className="bg-white rounded-xl border border-[#DCE3DE] max-w-lg w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-[#14532D]">Register Health Facility</h3>
              <button type="button" onClick={() => setShowHealthFacModal(false)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="col-span-2">
                <label className="block font-semibold text-[#24332B] mb-1">Facility Name *</label>
                <input required value={healthFacForm.name} onChange={e => setHealthFacForm({ ...healthFacForm, name: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md" placeholder="e.g. Tot Sub-County Hospital" />
              </div>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">KEPH Level</label>
                <select value={healthFacForm.facilityLevel} onChange={e => setHealthFacForm({ ...healthFacForm, facilityLevel: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md">
                  <option value="Level 2 Dispensary">Level 2 Dispensary</option>
                  <option value="Level 3 Health Centre">Level 3 Health Centre</option>
                  <option value="Level 4 Sub-County Hospital">Level 4 Sub-County Hospital</option>
                  <option value="Level 5 County Referral">Level 5 County Referral</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Ownership</label>
                <select value={healthFacForm.ownership} onChange={e => setHealthFacForm({ ...healthFacForm, ownership: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md">
                  <option value="County Government">County Government</option>
                  <option value="FBO">FBO / Mission</option>
                  <option value="Private">Private</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Sub-County</label>
                <select
                  value={healthFacForm.subCounty}
                  onChange={e => setHealthFacForm({ ...healthFacForm, subCounty: e.target.value, ward: (WARDS_BY_SC[e.target.value] || ['Kamariny'])[0] })}
                  className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md"
                >
                  {SUB_COUNTIES.map(sc => <option key={sc} value={sc}>{sc}</option>)}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Ward</label>
                <select value={healthFacForm.ward} onChange={e => setHealthFacForm({ ...healthFacForm, ward: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md">
                  {(WARDS_BY_SC[healthFacForm.subCounty] || ['Kamariny']).map(w => <option key={w} value={w}>{w}</option>)}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Total Beds / Maternity</label>
                <div className="flex gap-1.5">
                  <input type="number" min="0" value={healthFacForm.bedCapacity} onChange={e => setHealthFacForm({ ...healthFacForm, bedCapacity: e.target.value })} className="w-1/2 px-2.5 py-2 border border-[#DCE3DE] rounded-md font-mono" placeholder="Beds" />
                  <input type="number" min="0" value={healthFacForm.maternityBeds} onChange={e => setHealthFacForm({ ...healthFacForm, maternityBeds: e.target.value })} className="w-1/2 px-2.5 py-2 border border-[#DCE3DE] rounded-md font-mono" placeholder="Mat" />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Clinical Staff / Drug Stock %</label>
                <div className="flex gap-1.5">
                  <input type="number" min="0" value={healthFacForm.clinicalStaffCount} onChange={e => setHealthFacForm({ ...healthFacForm, clinicalStaffCount: e.target.value })} className="w-1/2 px-2.5 py-2 border border-[#DCE3DE] rounded-md font-mono" placeholder="Staff" />
                  <input type="number" min="0" max="100" value={healthFacForm.essentialDrugStockPct} onChange={e => setHealthFacForm({ ...healthFacForm, essentialDrugStockPct: e.target.value })} className="w-1/2 px-2.5 py-2 border border-[#DCE3DE] rounded-md font-mono" placeholder="%" />
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setShowHealthFacModal(false)} className="px-3 py-1.5 text-xs font-semibold text-slate-600">Cancel</button>
              <button type="submit" className="px-4 py-1.5 bg-[#14532D] text-white rounded-md text-xs font-semibold">Save Facility</button>
            </div>
          </form>
        </div>
      )}

      {reportTargetFac && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleSubmitHealthReport} className="bg-white rounded-xl border border-[#DCE3DE] max-w-md w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-[#14532D]">Monthly Health Report: {reportTargetFac.name}</h3>
              <button type="button" onClick={() => setReportTargetFac(null)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Reporting Month *</label>
                <input type="month" required value={healthReportForm.reportMonth} onChange={e => setHealthReportForm({ ...healthReportForm, reportMonth: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md font-mono" />
              </div>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Essential Drug Stock (%)</label>
                <input type="number" min="0" max="100" required value={healthReportForm.essentialDrugStockPct} onChange={e => setHealthReportForm({ ...healthReportForm, essentialDrugStockPct: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md font-mono" />
              </div>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Outpatient Visits</label>
                <input type="number" min="0" required value={healthReportForm.outpatientVisits} onChange={e => setHealthReportForm({ ...healthReportForm, outpatientVisits: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md font-mono" />
              </div>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Inpatient Admissions</label>
                <input type="number" min="0" value={healthReportForm.inpatientAdmissions} onChange={e => setHealthReportForm({ ...healthReportForm, inpatientAdmissions: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md font-mono" />
              </div>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Skilled Deliveries</label>
                <input type="number" min="0" value={healthReportForm.skilledDeliveries} onChange={e => setHealthReportForm({ ...healthReportForm, skilledDeliveries: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md font-mono" />
              </div>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Immunizations Given</label>
                <input type="number" min="0" value={healthReportForm.immunizationsGiven} onChange={e => setHealthReportForm({ ...healthReportForm, immunizationsGiven: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md font-mono" />
              </div>
              <div className="col-span-2">
                <label className="block font-semibold text-[#24332B] mb-1">Commodity / Stockout Alerts</label>
                <input value={healthReportForm.stockoutAlerts} onChange={e => setHealthReportForm({ ...healthReportForm, stockoutAlerts: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md" placeholder="Optional urgent supply requests" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setReportTargetFac(null)} className="px-3 py-1.5 text-xs font-semibold text-slate-600">Cancel</button>
              <button type="submit" className="px-4 py-1.5 bg-[#14532D] text-white rounded-md text-xs font-semibold">Submit Report</button>
            </div>
          </form>
        </div>
      )}

      {/* Agriculture Modals */}
      {showAgriProgModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleCreateAgriProg} className="bg-white rounded-xl border border-[#DCE3DE] max-w-lg w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-[#14532D]">Register Agriculture Programme</h3>
              <button type="button" onClick={() => setShowAgriProgModal(false)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="col-span-2">
                <label className="block font-semibold text-[#24332B] mb-1">Programme Name *</label>
                <input required value={agriProgForm.name} onChange={e => setAgriProgForm({ ...agriProgForm, name: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md" placeholder="e.g. Highlands Dairy Breed Improvement & AI" />
              </div>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Value Chain *</label>
                <select value={agriProgForm.valueChain} onChange={e => setAgriProgForm({ ...agriProgForm, valueChain: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md">
                  <option value="dairy">Dairy</option>
                  <option value="irish_potato">Irish Potato</option>
                  <option value="avocado">Hass Avocado</option>
                  <option value="coffee">Coffee</option>
                  <option value="maize">Maize &amp; Cereals</option>
                  <option value="livestock">Livestock</option>
                  <option value="irrigation">Irrigation</option>
                  <option value="soil_conservation">Soil Conservation</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Programme Type</label>
                <select value={agriProgForm.programmeType} onChange={e => setAgriProgForm({ ...agriProgForm, programmeType: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md">
                  <option value="extension_service">Extension Service</option>
                  <option value="input_subsidy">Input Subsidy</option>
                  <option value="breeding">Breeding / AI</option>
                  <option value="market_linkage">Market Linkage</option>
                  <option value="irrigation_scheme">Irrigation Scheme</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Sub-County *</label>
                <select
                  value={agriProgForm.subCounty}
                  onChange={e => setAgriProgForm({ ...agriProgForm, subCounty: e.target.value, ward: (WARDS_BY_SC[e.target.value] || ['Chepkorio'])[0] })}
                  className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md"
                >
                  {SUB_COUNTIES.map(sc => <option key={sc} value={sc}>{sc}</option>)}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Target Farmers *</label>
                <input type="number" min="1" required value={agriProgForm.targetBeneficiaries} onChange={e => setAgriProgForm({ ...agriProgForm, targetBeneficiaries: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md font-mono" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setShowAgriProgModal(false)} className="px-3 py-1.5 text-xs font-semibold text-slate-600">Cancel</button>
              <button type="submit" className="px-4 py-1.5 bg-[#14532D] text-white rounded-md text-xs font-semibold">Save Programme</button>
            </div>
          </form>
        </div>
      )}

      {editProg && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleUpdateAgriProg} className="bg-white rounded-xl border border-[#DCE3DE] max-w-md w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-[#14532D]">Update Programme: {editProg.programme_code}</h3>
              <button type="button" onClick={() => setEditProg(null)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Farmers Reached</label>
                <input type="number" min="0" value={editProgForm.reachedBeneficiaries} onChange={e => setEditProgForm({ ...editProgForm, reachedBeneficiaries: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md font-mono" />
              </div>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Subsidy Units Issued</label>
                <input type="number" min="0" value={editProgForm.subsidyUnitsDistributed} onChange={e => setEditProgForm({ ...editProgForm, subsidyUnitsDistributed: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md font-mono" />
              </div>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Extension Visits</label>
                <input type="number" min="0" value={editProgForm.extensionVisits} onChange={e => setEditProgForm({ ...editProgForm, extensionVisits: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md font-mono" />
              </div>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Status</label>
                <select value={editProgForm.status} onChange={e => setEditProgForm({ ...editProgForm, status: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md">
                  <option value="planned">Planned</option>
                  <option value="active">Active</option>
                  <option value="completed">Completed</option>
                  <option value="suspended">Suspended</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setEditProg(null)} className="px-3 py-1.5 text-xs font-semibold text-slate-600">Cancel</button>
              <button type="submit" className="px-4 py-1.5 bg-[#14532D] text-white rounded-md text-xs font-semibold">Save Update</button>
            </div>
          </form>
        </div>
      )}

      {showAgriFacModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleCreateAgriFac} className="bg-white rounded-xl border border-[#DCE3DE] max-w-md w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-[#14532D]">Register Agriculture Facility</h3>
              <button type="button" onClick={() => setShowAgriFacModal(false)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Facility Name *</label>
                <input required value={agriFacForm.name} onChange={e => setAgriFacForm({ ...agriFacForm, name: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md" placeholder="e.g. Chepkorio Dairy Milk Cooler" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#24332B] mb-1">Facility Type *</label>
                  <select value={agriFacForm.facilityType} onChange={e => setAgriFacForm({ ...agriFacForm, facilityType: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md">
                    <option value="milk_cooler">Milk Cooler</option>
                    <option value="cattle_dip">Cattle Dip</option>
                    <option value="packhouse">Packhouse / Cold Store</option>
                    <option value="grain_store">NCPB / Grain Store</option>
                    <option value="soil_lab">Soil Testing Lab</option>
                    <option value="irrigation_intake">Irrigation Intake</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#24332B] mb-1">Utilization (%)</label>
                  <input type="number" min="0" max="100" value={agriFacForm.utilizationPct} onChange={e => setAgriFacForm({ ...agriFacForm, utilizationPct: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md font-mono" />
                </div>
                <div>
                  <label className="block font-semibold text-[#24332B] mb-1">Sub-County</label>
                  <select
                    value={agriFacForm.subCounty}
                    onChange={e => setAgriFacForm({ ...agriFacForm, subCounty: e.target.value, ward: (WARDS_BY_SC[e.target.value] || ['Chepkorio'])[0] })}
                    className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md"
                  >
                    {SUB_COUNTIES.map(sc => <option key={sc} value={sc}>{sc}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#24332B] mb-1">Ward</label>
                  <select value={agriFacForm.ward} onChange={e => setAgriFacForm({ ...agriFacForm, ward: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md">
                    {(WARDS_BY_SC[agriFacForm.subCounty] || ['Chepkorio']).map(w => <option key={w} value={w}>{w}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Capacity Description</label>
                <input value={agriFacForm.capacityDescription} onChange={e => setAgriFacForm({ ...agriFacForm, capacityDescription: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md" placeholder="e.g. 5,000 litres daily chilling capacity" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setShowAgriFacModal(false)} className="px-3 py-1.5 text-xs font-semibold text-slate-600">Cancel</button>
              <button type="submit" className="px-4 py-1.5 bg-[#14532D] text-white rounded-md text-xs font-semibold">Save Facility</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
