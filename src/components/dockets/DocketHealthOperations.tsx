import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../lib/api';
import type {
  HealthFacilityOpsRecord,
  HealthMedicineInventoryRecord,
  MedicalStockMovementRecord,
  HealthInspectionRecord,
  HealthOpsAnalyticsResponse,
  HealthReconciliationReport,
  HealthMonthlyReportRecord,
} from '../../types';
import {
  Building2,
  Pill,
  Activity,
  ClipboardCheck,
  PlusCircle,
  ArrowLeftRight,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Search,
  FileSpreadsheet,
  X,
  ShieldAlert,
} from 'lucide-react';

interface DocketHealthOperationsProps {
  isSuspended?: boolean;
}

const SUBCOUNTIES = ['Keiyo North', 'Keiyo South', 'Marakwet East', 'Marakwet West'];
const FACILITY_LEVELS = ['Level 2', 'Level 3', 'Level 4', 'Level 5'];
const FACILITY_CATEGORIES = ['Dispensary', 'Health Centre', 'Sub-County Hospital', 'County Referral Hospital', 'Special Clinic'];
const MED_CATEGORIES = ['Essential Medicines', 'Maternal & Neonatal', 'Vaccines & Cold Chain', 'Medical Consumables', 'Laboratory Reagents'];

export const DocketHealthOperations: React.FC<DocketHealthOperationsProps> = ({ isSuspended = false }) => {
  const { user } = useAuth();
  const [subTab, setSubTab] = useState<'facilities' | 'inventory' | 'service_delivery' | 'inspections'>('facilities');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Data States
  const [analytics, setAnalytics] = useState<HealthOpsAnalyticsResponse | null>(null);
  const [facilities, setFacilities] = useState<HealthFacilityOpsRecord[]>([]);
  const [inventory, setInventory] = useState<HealthMedicineInventoryRecord[]>([]);
  const [movements, setMovements] = useState<MedicalStockMovementRecord[]>([]);
  const [reconciliation, setReconciliation] = useState<HealthReconciliationReport | null>(null);
  const [sdReports, setSdReports] = useState<HealthMonthlyReportRecord[]>([]);
  const [inspections, setInspections] = useState<HealthInspectionRecord[]>([]);

  // Filters
  const [subCountyFilter, setSubCountyFilter] = useState('all');
  const [facilityFilter, setFacilityFilter] = useState('all');
  const [alertOnly, setAlertOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showReconciliation, setShowReconciliation] = useState(false);

  // Modals
  const [showAddFacility, setShowAddFacility] = useState(false);
  const [newFac, setNewFac] = useState({
    name: '',
    facilityLevel: 'Level 2',
    facilityCategory: 'Dispensary',
    ownership: 'County Government',
    subCounty: 'Keiyo North',
    ward: 'Tambach',
    bedCapacity: '0',
    maternityBeds: '0',
    clinicalStaffCount: '4',
    coldChainStatus: 'operational',
    facilityInCharge: '',
    latitude: '',
    longitude: '',
  });

  const [showAddBatch, setShowAddBatch] = useState(false);
  const [newBatch, setNewBatch] = useState({
    itemName: '',
    category: 'Essential Medicines',
    unitOfMeasure: 'Packs',
    batchNumber: '',
    expiryDate: '2027-06-30',
    supplierName: 'KEMSA Regional Depot',
    facilityId: '',
    storageLocation: 'Main Pharmacy Store',
    reorderThreshold: '50',
    unitCostKes: '250',
    initialReceiptQuantity: '100',
    referenceNumber: '',
  });

  const [movementTarget, setMovementTarget] = useState<HealthMedicineInventoryRecord | null>(null);
  const [movementForm, setMovementForm] = useState({
    movementType: 'issue' as 'receipt' | 'issue' | 'adjustment_in' | 'adjustment_out' | 'expiry_writeoff',
    quantity: '10',
    referenceNumber: '',
    counterparty: '',
    notes: '',
  });

  const [transferSource, setTransferSource] = useState<HealthMedicineInventoryRecord | null>(null);
  const [transferForm, setTransferForm] = useState({
    targetFacilityId: '',
    quantity: '10',
    referenceNumber: '',
    notes: '',
  });

  const [showAddStats, setShowAddStats] = useState(false);
  const [newStats, setNewStats] = useState({
    facilityId: '',
    reportingPeriod: new Date().toISOString().slice(0, 7),
    outpatientVisits: '0',
    inpatientAdmissions: '0',
    skilledDeliveries: '0',
    immunizationsGiven: '0',
    medicalOutreachSessions: '0',
    outreachBeneficiaries: '0',
    equipmentAvailabilityPct: '92',
    medicineAvailabilityPct: '88',
    serviceInterruptions: '0',
    interruptionNotes: '',
  });

  const [showAddInspection, setShowAddInspection] = useState(false);
  const [newInsp, setNewInsp] = useState({
    facilityId: '',
    complianceScore: '85',
    coldChainVerified: true,
    drugStoreVerified: true,
    sanitationRating: 'Satisfactory',
    findings: '',
    correctiveAction: '',
    correctiveDueDate: '',
  });

  const [isSubmitting, setIsSubmitting] = useState(false);

  const canAdjustStock = ['sys_admin', 'governor', 'deputy_governor', 'cecm', 'chief_officer', 'docket_admin', 'auditor'].includes(user?.role || '');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [anaRes, facRes, invRes, movRes, recRes, sdRes, inspRes] = await Promise.all([
        api.getHealthOpsAnalytics({ subCounty: subCountyFilter }),
        api.getHealthOpsFacilities({ subCounty: subCountyFilter, search: searchQuery || undefined }),
        api.getHealthOpsInventory({
          facilityId: facilityFilter,
          subCounty: subCountyFilter,
          alertOnly,
          search: searchQuery || undefined,
        }),
        api.getHealthStockMovements({ facilityId: facilityFilter, limit: 40 }),
        api.getHealthStockReconciliation(),
        api.getHealthOpsServiceDelivery({ facilityId: facilityFilter, subCounty: subCountyFilter }),
        api.getHealthOpsInspections({ facilityId: facilityFilter }),
      ]);
      setAnalytics(anaRes);
      setFacilities(facRes);
      setInventory(invRes);
      setMovements(movRes);
      setReconciliation(recRes);
      setSdReports(sdRes);
      setInspections(inspRes);
      if (facRes.length > 0) {
        setNewBatch(prev => (prev.facilityId ? prev : { ...prev, facilityId: facRes[0].id }));
        setNewStats(prev => (prev.facilityId ? prev : { ...prev, facilityId: facRes[0].id }));
        setNewInsp(prev => (prev.facilityId ? prev : { ...prev, facilityId: facRes[0].id }));
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load Health Services operational data.');
    } finally {
      setLoading(false);
    }
  }, [subCountyFilter, facilityFilter, alertOnly, searchQuery]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCreateFacility = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSuspended) return;
    setIsSubmitting(true);
    setError(null);
    try {
      await api.createHealthOpsFacility({
        ...newFac,
        bedCapacity: Number(newFac.bedCapacity) || 0,
        maternityBeds: Number(newFac.maternityBeds) || 0,
        clinicalStaffCount: Number(newFac.clinicalStaffCount) || 0,
        latitude: newFac.latitude ? Number(newFac.latitude) : undefined,
        longitude: newFac.longitude ? Number(newFac.longitude) : undefined,
      });
      setSuccess(`Health facility '${newFac.name}' registered in county health directory.`);
      setShowAddFacility(false);
      setNewFac(prev => ({ ...prev, name: '', facilityInCharge: '', latitude: '', longitude: '' }));
      await loadAll();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleFacilityStatus = async (fac: HealthFacilityOpsRecord, nextStatus: string) => {
    if (isSuspended) return;
    setError(null);
    try {
      await api.updateHealthOpsFacility(fac.id, { operationalStatus: nextStatus });
      setSuccess(`${fac.name} operational status updated to '${nextStatus}'.`);
      await loadAll();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleCreateBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSuspended) return;
    setIsSubmitting(true);
    setError(null);
    try {
      await api.createHealthOpsInventoryItem({
        ...newBatch,
        reorderThreshold: Number(newBatch.reorderThreshold) || 50,
        unitCostKes: Number(newBatch.unitCostKes) || 0,
        initialReceiptQuantity: Number(newBatch.initialReceiptQuantity) || 0,
      });
      setSuccess(`Medicine batch '${newBatch.itemName}' (${newBatch.batchNumber}) registered with audited stock receipt.`);
      setShowAddBatch(false);
      setNewBatch(prev => ({ ...prev, itemName: '', batchNumber: '', referenceNumber: '' }));
      await loadAll();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRecordMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!movementTarget || isSuspended) return;
    setIsSubmitting(true);
    setError(null);
    try {
      const res = await api.recordHealthStockMovement({
        inventoryId: movementTarget.id,
        movementType: movementForm.movementType,
        quantity: Number(movementForm.quantity),
        referenceNumber: movementForm.referenceNumber || undefined,
        counterparty: movementForm.counterparty || undefined,
        notes: movementForm.notes || undefined,
      });
      setSuccess(`Stock movement recorded for ${movementTarget.item_name}. Updated computed balance: ${res.current_quantity}.`);
      setMovementTarget(null);
      await loadAll();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleTransferStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferSource || isSuspended) return;
    setIsSubmitting(true);
    setError(null);
    try {
      const res = await api.transferHealthStock({
        sourceInventoryId: transferSource.id,
        targetFacilityId: transferForm.targetFacilityId,
        quantity: Number(transferForm.quantity),
        referenceNumber: transferForm.referenceNumber || undefined,
        notes: transferForm.notes || undefined,
      });
      setSuccess(`Atomic inter-facility transfer completed (${res.referenceNumber}). Source remaining: ${res.sourceBalance}, Destination balance: ${res.targetBalance}.`);
      setTransferSource(null);
      await loadAll();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmitStats = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSuspended) return;
    setIsSubmitting(true);
    setError(null);
    try {
      await api.submitHealthOpsServiceDelivery({
        facilityId: newStats.facilityId,
        reportingPeriod: newStats.reportingPeriod,
        outpatientVisits: Number(newStats.outpatientVisits) || 0,
        inpatientAdmissions: Number(newStats.inpatientAdmissions) || 0,
        skilledDeliveries: Number(newStats.skilledDeliveries) || 0,
        immunizationsGiven: Number(newStats.immunizationsGiven) || 0,
        medicalOutreachSessions: Number(newStats.medicalOutreachSessions) || 0,
        outreachBeneficiaries: Number(newStats.outreachBeneficiaries) || 0,
        equipmentAvailabilityPct: Number(newStats.equipmentAvailabilityPct) || 0,
        medicineAvailabilityPct: Number(newStats.medicineAvailabilityPct) || 0,
        serviceInterruptions: Number(newStats.serviceInterruptions) || 0,
        interruptionNotes: newStats.interruptionNotes || undefined,
      });
      setSuccess('Aggregated facility service delivery report recorded (strictly anonymized statistics).');
      setShowAddStats(false);
      await loadAll();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCreateInspection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSuspended) return;
    setIsSubmitting(true);
    setError(null);
    try {
      await api.createHealthOpsInspection({
        facilityId: newInsp.facilityId,
        complianceScore: Number(newInsp.complianceScore) || 85,
        coldChainVerified: newInsp.coldChainVerified,
        drugStoreVerified: newInsp.drugStoreVerified,
        sanitationRating: newInsp.sanitationRating,
        findings: newInsp.findings,
        correctiveAction: newInsp.correctiveAction || undefined,
        correctiveDueDate: newInsp.correctiveDueDate || undefined,
      });
      setSuccess('Health facility quality inspection logged.');
      setShowAddInspection(false);
      setNewInsp(prev => ({ ...prev, findings: '', correctiveAction: '', correctiveDueDate: '' }));
      await loadAll();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpdateInspectionStatus = async (id: string, correctiveStatus: string) => {
    if (isSuspended) return;
    setError(null);
    try {
      await api.updateHealthOpsInspection(id, { correctiveStatus });
      setSuccess(`Inspection corrective action status updated to '${correctiveStatus}'.`);
      await loadAll();
    } catch (err: any) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-5">
      {error && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-md text-rose-800 text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
          <button type="button" onClick={() => setError(null)} className="text-rose-500 hover:text-rose-800">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {success && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-md text-emerald-900 text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" />
            <span>{success}</span>
          </div>
          <button type="button" onClick={() => setSuccess(null)} className="text-emerald-600 hover:text-emerald-900">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Health Command KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Health Facilities</span>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="text-xl font-bold text-[#14532D]">{analytics?.facilitiesTotal ?? facilities.length}</span>
            <span className="text-[11px] text-slate-500">{analytics?.operationalFacilities ?? 0} operational</span>
          </div>
          <p className="mt-2 text-[11px] text-slate-500">
            {analytics?.totalBeds ?? 0} beds · {analytics?.totalClinicalStaff ?? 0} clinical staff
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Medical Stock Ledger</span>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="text-xl font-bold text-[#14532D]">{(analytics?.totalStockUnits ?? 0).toLocaleString()}</span>
            <span className="text-[11px] text-slate-500">{analytics?.inventorySkus ?? 0} active batches</span>
          </div>
          <p className="mt-2 text-[11px] text-slate-500">
            Value: KES {Math.round(analytics?.totalInventoryValueKes ?? 0).toLocaleString()}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Stock &amp; Expiry Alerts</span>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className={`text-xl font-bold ${(analytics?.lowStockAlerts ?? 0) + (analytics?.expiryAlerts ?? 0) > 0 ? 'text-amber-700' : 'text-emerald-700'}`}>
              {(analytics?.lowStockAlerts ?? 0) + (analytics?.expiryAlerts ?? 0)}
            </span>
            <span className="text-[11px] text-slate-500">{analytics?.avgEssentialDrugStockPct ?? 0}% avg stock</span>
          </div>
          <p className="mt-2 text-[11px] text-slate-500">
            {analytics?.lowStockAlerts ?? 0} low stock · {analytics?.expiryAlerts ?? 0} expiry warnings
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Aggregated Care Volume</span>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="text-xl font-bold text-[#14532D]">
              {(analytics?.serviceDeliveryTotals.outpatientVisits ?? 0).toLocaleString()}
            </span>
            <span className="text-[11px] text-slate-500">OPD visits</span>
          </div>
          <p className="mt-2 text-[11px] text-slate-500">
            {analytics?.serviceDeliveryTotals.skilledDeliveries ?? 0} deliveries · {analytics?.serviceDeliveryTotals.immunizationsGiven ?? 0} immunizations
          </p>
        </div>
      </div>

      {/* Sub-navigation & Filters */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-1 overflow-x-auto border-b lg:border-b-0 border-slate-100 pb-2 lg:pb-0">
            {[
              { id: 'facilities', label: `Facilities (${facilities.length})`, icon: Building2 },
              { id: 'inventory', label: `Medicines & Supplies (${inventory.length})`, icon: Pill },
              { id: 'service_delivery', label: `Service Volume (${sdReports.length})`, icon: Activity },
              { id: 'inspections', label: `Facility Inspections (${inspections.length})`, icon: ClipboardCheck },
            ].map(tab => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSubTab(tab.id as any)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    subTab === tab.id
                      ? 'bg-[#14532D] text-white'
                      : 'bg-slate-100 text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search facility, drug, batch..."
                className="pl-8 pr-3 py-1.5 border border-slate-300 rounded-md text-xs w-44"
              />
            </div>
            <select
              value={subCountyFilter}
              onChange={e => setSubCountyFilter(e.target.value)}
              className="border border-slate-300 rounded-md px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="all">All Sub-Counties</option>
              {SUBCOUNTIES.map(sc => (
                <option key={sc} value={sc}>{sc}</option>
              ))}
            </select>
            <select
              value={facilityFilter}
              onChange={e => setFacilityFilter(e.target.value)}
              className="border border-slate-300 rounded-md px-2.5 py-1.5 text-xs bg-white max-w-[180px]"
            >
              <option value="all">All Facilities</option>
              {facilities.map(f => (
                <option key={f.id} value={f.id}>{f.name}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={loadAll}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-slate-300 rounded-md text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>
      </div>

      {/* TAB 1: HEALTH FACILITIES & DISTRIBUTION */}
      {subTab === 'facilities' && (
        <div className="space-y-4">
          {/* Sub-county facility distribution */}
          {analytics?.distribution?.bySubCounty && (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
              {analytics.distribution.bySubCounty.map(sc => (
                <div key={sc.subCounty} className="bg-white border border-slate-200 rounded-lg p-3.5 text-xs tabular-nums">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900">{sc.subCounty}</span>
                    <span className="font-mono text-[11px] font-semibold text-[#14532D]">{sc.facilityCount} facilities</span>
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                    <span>{sc.operationalCount} operational · {sc.totalBeds} beds</span>
                    <span className="font-semibold text-slate-700">{sc.avgDrugStockPct}% drugs</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Registered County Health Facilities</h3>
                <p className="text-xs text-slate-500">Hospitals, Health Centres, and Dispensaries across Elgeyo-Marakwet</p>
              </div>
              <button
                type="button"
                disabled={isSuspended}
                onClick={() => setShowAddFacility(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#14532D] hover:bg-emerald-900 text-white rounded-md text-xs font-semibold whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>Register Facility</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase">
                  <tr>
                    <th className="py-2.5 px-3">Code</th>
                    <th className="py-2.5 px-3">Facility Name</th>
                    <th className="py-2.5 px-3">Level &amp; Category</th>
                    <th className="py-2.5 px-3">Sub-County &amp; Ward</th>
                    <th className="py-2.5 px-3 text-right">Beds / Staff</th>
                    <th className="py-2.5 px-3 text-right">Drug Stock</th>
                    <th className="py-2.5 px-3">Cold Chain</th>
                    <th className="py-2.5 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {facilities.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-slate-400">No health facilities match the current filter.</td>
                    </tr>
                  ) : (
                    facilities.map(f => (
                      <tr key={f.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-3 font-mono font-semibold text-slate-700">{f.facility_code}</td>
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-slate-900">{f.name}</div>
                          <div className="text-[11px] text-slate-500">{f.facility_in_charge || f.ownership}</div>
                        </td>
                        <td className="py-2.5 px-3 text-slate-700">{f.facility_level} · {f.facility_category}</td>
                        <td className="py-2.5 px-3 text-slate-600">{f.sub_county} · {f.ward}</td>
                        <td className="py-2.5 px-3 text-right font-mono">{f.bed_capacity} / {f.clinical_staff_count}</td>
                        <td className="py-2.5 px-3 text-right font-mono font-semibold">{f.essential_drug_stock_pct}%</td>
                        <td className="py-2.5 px-3 capitalize text-slate-700">{f.cold_chain_status.replace(/_/g, ' ')}</td>
                        <td className="py-2.5 px-3">
                          <select
                            disabled={isSuspended}
                            value={f.operational_status}
                            onChange={e => handleToggleFacilityStatus(f, e.target.value)}
                            className="border border-slate-200 rounded px-2 py-1 text-[11px] bg-white font-medium"
                          >
                            <option value="operational">Operational</option>
                            <option value="partial">Partial</option>
                            <option value="under_maintenance">Maintenance</option>
                            <option value="non_functional">Non-Functional</option>
                          </select>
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

      {/* TAB 2: MEDICINES & MEDICAL SUPPLIES INVENTORY */}
      {subTab === 'inventory' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <label className="inline-flex items-center gap-1.5 font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={alertOnly}
                  onChange={e => setAlertOnly(e.target.checked)}
                  className="rounded text-[#14532D]"
                />
                <span>Show Low Stock &amp; Expiry Alerts Only</span>
              </label>
              <button
                type="button"
                onClick={() => setShowReconciliation(prev => !prev)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-slate-300 rounded-md text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>{showReconciliation ? 'Hide Stock Reconciliation' : 'Stock Reconciliation Report'}</span>
              </button>
            </div>

            <button
              type="button"
              disabled={isSuspended || facilities.length === 0}
              onClick={() => setShowAddBatch(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#14532D] hover:bg-emerald-900 text-white rounded-md text-xs font-semibold whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>Register Medicine Batch Receipt</span>
            </button>
          </div>

          {showReconciliation && reconciliation && (
            <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-bold text-slate-900">Medical Inventory Ledger Reconciliation</h4>
                  <p className="text-xs text-slate-500 tabular-nums">
                    Computed solely from audited stock movements · {reconciliation.totalSkus} SKUs · {reconciliation.totalUnitsOnHand.toLocaleString()} units on hand · Valuation KES {Math.round(reconciliation.totalValuationKes).toLocaleString()}
                  </p>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase">
                    <tr>
                      <th className="py-2 px-3">Facility</th>
                      <th className="py-2 px-3">Sub-County</th>
                      <th className="py-2 px-3 text-right">SKUs</th>
                      <th className="py-2 px-3 text-right">Received (+)</th>
                      <th className="py-2 px-3 text-right">Issued (-)</th>
                      <th className="py-2 px-3 text-right">Net Transfers</th>
                      <th className="py-2 px-3 text-right">Adjustments</th>
                      <th className="py-2 px-3 text-right">Closing Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {reconciliation.facilityReconciliation.map(r => (
                      <tr key={r.facility_id}>
                        <td className="py-2 px-3 font-semibold text-slate-800">{r.facility_name}</td>
                        <td className="py-2 px-3 text-slate-600">{r.sub_county}</td>
                        <td className="py-2 px-3 text-right font-mono">{r.sku_count}</td>
                        <td className="py-2 px-3 text-right font-mono text-emerald-700">{r.total_received}</td>
                        <td className="py-2 px-3 text-right font-mono text-amber-700">{r.total_issued}</td>
                        <td className="py-2 px-3 text-right font-mono">{r.net_transfers}</td>
                        <td className="py-2 px-3 text-right font-mono">{r.net_adjustments}</td>
                        <td className="py-2 px-3 text-right font-mono font-bold text-[#14532D]">{r.closing_balance}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Dynamic Medicine &amp; Medical Supplies Ledger</h3>
              <span className="text-[11px] font-mono text-slate-500">Balance = SUM(audited movements)</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase">
                  <tr>
                    <th className="py-2.5 px-3">Item &amp; Batch</th>
                    <th className="py-2.5 px-3">Facility</th>
                    <th className="py-2.5 px-3">Supplier</th>
                    <th className="py-2.5 px-3">Expiry</th>
                    <th className="py-2.5 px-3 text-right">Live Stock</th>
                    <th className="py-2.5 px-3 text-right">Reorder</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {inventory.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-slate-400">No medicine inventory batches match current filters.</td>
                    </tr>
                  ) : (
                    inventory.map(item => (
                      <tr key={item.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-slate-900">{item.item_name}</div>
                          <div className="text-[11px] font-mono text-slate-500">{item.item_code} · Batch {item.batch_number}</div>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-medium text-slate-800">{item.facility_name}</div>
                          <div className="text-[11px] text-slate-500">{item.storage_location}</div>
                        </td>
                        <td className="py-2.5 px-3 text-slate-600">{item.supplier_name}</td>
                        <td className="py-2.5 px-3 font-mono">
                          <span className={item.is_expired ? 'text-rose-700 font-bold' : item.is_expiring_soon ? 'text-amber-700 font-semibold' : 'text-slate-700'}>
                            {item.expiry_date}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-[#14532D]">
                          {item.current_quantity} {item.unit_of_measure}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-slate-500">{item.reorder_threshold}</td>
                        <td className="py-2.5 px-3 text-[11px] font-semibold">
                          {item.is_expired ? (
                            <span className="text-rose-700">Expired</span>
                          ) : item.is_low_stock ? (
                            <span className="text-amber-700">Low Stock</span>
                          ) : item.is_expiring_soon ? (
                            <span className="text-amber-700">Expiring &lt;90d</span>
                          ) : (
                            <span className="text-emerald-700">Healthy</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              disabled={isSuspended}
                              onClick={() => {
                                setMovementTarget(item);
                                setMovementForm({
                                  movementType: 'issue',
                                  quantity: '10',
                                  referenceNumber: '',
                                  counterparty: '',
                                  notes: '',
                                });
                              }}
                              className="px-2 py-1 border border-slate-300 rounded text-[11px] font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0"
                            >
                              Move / Adjust
                            </button>
                            <button
                              type="button"
                              disabled={isSuspended || facilities.length < 2}
                              onClick={() => {
                                const alt = facilities.find(f => f.id !== item.facility_id);
                                setTransferSource(item);
                                setTransferForm({
                                  targetFacilityId: alt?.id || '',
                                  quantity: '10',
                                  referenceNumber: '',
                                  notes: '',
                                });
                              }}
                              className="inline-flex items-center gap-1 px-2 py-1 border border-[#14532D]/30 bg-emerald-50/70 rounded text-[11px] font-semibold text-[#14532D] hover:bg-emerald-100 whitespace-nowrap shrink-0"
                            >
                              <ArrowLeftRight className="w-3 h-3" />
                              <span>Transfer</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Recent Audited Movements */}
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200">
              <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">Recent Audited Stock Movements ({movements.length})</h4>
            </div>
            <div className="overflow-x-auto max-h-72 overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-semibold text-slate-600 uppercase">
                  <tr>
                    <th className="py-2 px-3">Ref</th>
                    <th className="py-2 px-3">Item &amp; Batch</th>
                    <th className="py-2 px-3">Facility</th>
                    <th className="py-2 px-3">Type</th>
                    <th className="py-2 px-3 text-right">Delta</th>
                    <th className="py-2 px-3 text-right">Balance After</th>
                    <th className="py-2 px-3">Officer</th>
                    <th className="py-2 px-3">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {movements.map(m => (
                    <tr key={m.id}>
                      <td className="py-2 px-3 font-mono text-slate-700">{m.reference_number}</td>
                      <td className="py-2 px-3 font-medium text-slate-900">{m.item_name} ({m.batch_number})</td>
                      <td className="py-2 px-3 text-slate-600">{m.facility_name}</td>
                      <td className="py-2 px-3 capitalize text-slate-700">{m.movement_type.replace(/_/g, ' ')}</td>
                      <td className={`py-2 px-3 text-right font-mono font-bold ${m.quantity_delta >= 0 ? 'text-emerald-700' : 'text-amber-700'}`}>
                        {m.quantity_delta >= 0 ? `+${m.quantity_delta}` : m.quantity_delta}
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-semibold text-slate-900">{m.balance_after}</td>
                      <td className="py-2 px-3 text-slate-600">{m.performed_by_name}</td>
                      <td className="py-2 px-3 font-mono text-[11px] text-slate-500">{m.created_at}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: AGGREGATED SERVICE DELIVERY (NO PATIENT PII) */}
      {subTab === 'service_delivery' && (
        <div className="space-y-4">
          <div className="bg-emerald-50/70 border border-emerald-200 rounded-lg p-3.5 flex items-start gap-2.5 text-xs text-emerald-950">
            <ShieldAlert className="w-4 h-4 text-[#14532D] shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Patient Privacy &amp; Anonymization Safeguard Active</p>
              <p className="text-[11px] text-emerald-800 mt-0.5">
                Only aggregated facility service delivery statistics (OPD/IPD volumes, skilled deliveries, immunizations, outreach counts, and stock availability percentages) are stored. Individual patient PII fields are strictly rejected server-side.
              </p>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Aggregated Facility Service Delivery Reports</h3>
                <p className="text-xs text-slate-500">Monthly utilization, outreach reach, and essential equipment/medicine readiness</p>
              </div>
              <button
                type="button"
                disabled={isSuspended || facilities.length === 0}
                onClick={() => setShowAddStats(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#14532D] hover:bg-emerald-900 text-white rounded-md text-xs font-semibold whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>Submit Facility Period Stats</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase">
                  <tr>
                    <th className="py-2.5 px-3">Period</th>
                    <th className="py-2.5 px-3">Facility</th>
                    <th className="py-2.5 px-3 text-right">OPD</th>
                    <th className="py-2.5 px-3 text-right">IPD</th>
                    <th className="py-2.5 px-3 text-right">Deliveries</th>
                    <th className="py-2.5 px-3 text-right">Immunizations</th>
                    <th className="py-2.5 px-3 text-right">Outreach</th>
                    <th className="py-2.5 px-3 text-right">Med Avail.</th>
                    <th className="py-2.5 px-3">Submitted By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {sdReports.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-8 text-center text-slate-400">No facility service volume reports recorded yet.</td>
                    </tr>
                  ) : (
                    sdReports.map((r: any) => (
                      <tr key={r.id}>
                        <td className="py-2.5 px-3 font-mono font-semibold text-slate-800">{r.period || r.report_month}</td>
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-slate-900">{r.facility_name}</div>
                          <div className="text-[11px] text-slate-500">{r.sub_county}</div>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono">{(r.outpatient_visits || 0).toLocaleString()}</td>
                        <td className="py-2.5 px-3 text-right font-mono">{(r.inpatient_admissions || 0).toLocaleString()}</td>
                        <td className="py-2.5 px-3 text-right font-mono">{(r.skilled_deliveries || 0).toLocaleString()}</td>
                        <td className="py-2.5 px-3 text-right font-mono">{(r.immunizations_given || 0).toLocaleString()}</td>
                        <td className="py-2.5 px-3 text-right font-mono">{r.medical_outreach_sessions || 0} ({r.outreach_beneficiaries || 0})</td>
                        <td className="py-2.5 px-3 text-right font-mono font-semibold text-[#14532D]">{r.medicine_availability_pct || 0}%</td>
                        <td className="py-2.5 px-3 text-slate-600">{r.submitted_by}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: HEALTH FACILITY QUALITY INSPECTIONS */}
      {subTab === 'inspections' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Health Facility Quality &amp; Cold-Chain Inspections</h3>
              <p className="text-xs text-slate-500">Clinical compliance audits, pharmacy storage verification, and corrective actions</p>
            </div>
            <button
              type="button"
              disabled={isSuspended || facilities.length === 0}
              onClick={() => setShowAddInspection(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#14532D] hover:bg-emerald-900 text-white rounded-md text-xs font-semibold whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>Log Facility Inspection</span>
            </button>
          </div>

          <div className="divide-y divide-slate-100">
            {inspections.length === 0 ? (
              <p className="py-10 text-center text-xs text-slate-400">No health facility inspections recorded yet.</p>
            ) : (
              inspections.map(ins => (
                <div key={ins.id} className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-slate-500">
                      <span className="font-bold text-[#14532D]">{ins.inspection_code}</span>
                      <span>·</span>
                      <span>{ins.inspection_date}</span>
                      <span>·</span>
                      <span>{ins.facility_name} ({ins.sub_county})</span>
                    </div>
                    <p className="font-semibold text-slate-900">{ins.findings}</p>
                    <p className="text-[11px] text-slate-600">
                      Inspector: {ins.inspector_name} · Cold Chain: {ins.cold_chain_verified ? 'Verified' : 'Flagged'} · Drug Store: {ins.drug_store_verified ? 'Verified' : 'Flagged'} · Sanitation: {ins.sanitation_rating}
                    </p>
                    {ins.corrective_action && (
                      <p className="text-[11px] text-amber-800 bg-amber-50/70 border border-amber-200 rounded px-2.5 py-1 inline-block mt-1">
                        Corrective Action: {ins.corrective_action} {ins.corrective_due_date ? `(Due ${ins.corrective_due_date})` : ''}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-3 shrink-0 tabular-nums">
                    <div className="text-right">
                      <div className="text-sm font-bold font-mono text-[#14532D]">{ins.compliance_score}%</div>
                      <div className="text-[10px] text-slate-500">Compliance</div>
                    </div>
                    <select
                      disabled={isSuspended}
                      value={ins.corrective_status}
                      onChange={e => handleUpdateInspectionStatus(ins.id, e.target.value)}
                      className="border border-slate-300 rounded px-2 py-1 text-[11px] bg-white font-medium"
                    >
                      <option value="none">No Action Required</option>
                      <option value="pending">Pending Action</option>
                      <option value="in_progress">In Progress</option>
                      <option value="completed">Completed</option>
                      <option value="overdue">Overdue</option>
                    </select>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* MODAL: ADD HEALTH FACILITY */}
      {showAddFacility && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleCreateFacility} className="bg-white rounded-lg border border-slate-200 shadow-xl w-full max-w-lg p-5 text-xs space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="text-sm font-bold text-slate-900">Register County Health Facility</h3>
              <button type="button" onClick={() => setShowAddFacility(false)} className="text-slate-400 hover:text-slate-700"><X className="w-4 h-4" /></button>
            </div>
            <div>
              <label className="block font-semibold text-slate-800 mb-1">Facility Name *</label>
              <input type="text" required value={newFac.name} onChange={e => setNewFac({ ...newFac, name: e.target.value })} placeholder="e.g. Chepkorio Sub-County Health Centre" className="w-full border border-slate-300 rounded px-2.5 py-1.5" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-800 mb-1">KEPH Level</label>
                <select value={newFac.facilityLevel} onChange={e => setNewFac({ ...newFac, facilityLevel: e.target.value })} className="w-full border border-slate-300 rounded px-2 py-1.5 bg-white">
                  {FACILITY_LEVELS.map(l => <option key={l} value={l}>{l}</option>)}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Category</label>
                <select value={newFac.facilityCategory} onChange={e => setNewFac({ ...newFac, facilityCategory: e.target.value })} className="w-full border border-slate-300 rounded px-2 py-1.5 bg-white">
                  {FACILITY_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Sub-County</label>
                <select value={newFac.subCounty} onChange={e => setNewFac({ ...newFac, subCounty: e.target.value })} className="w-full border border-slate-300 rounded px-2 py-1.5 bg-white">
                  {SUBCOUNTIES.map(sc => <option key={sc} value={sc}>{sc}</option>)}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Ward *</label>
                <input type="text" required value={newFac.ward} onChange={e => setNewFac({ ...newFac, ward: e.target.value })} className="w-full border border-slate-300 rounded px-2.5 py-1.5" />
              </div>
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Bed Capacity</label>
                <input type="number" value={newFac.bedCapacity} onChange={e => setNewFac({ ...newFac, bedCapacity: e.target.value })} className="w-full border border-slate-300 rounded px-2.5 py-1.5 font-mono" />
              </div>
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Clinical Staff</label>
                <input type="number" value={newFac.clinicalStaffCount} onChange={e => setNewFac({ ...newFac, clinicalStaffCount: e.target.value })} className="w-full border border-slate-300 rounded px-2.5 py-1.5 font-mono" />
              </div>
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Latitude (optional)</label>
                <input type="number" step="0.0001" placeholder="0.6720" value={newFac.latitude} onChange={e => setNewFac({ ...newFac, latitude: e.target.value })} className="w-full border border-slate-300 rounded px-2.5 py-1.5 font-mono" />
              </div>
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Longitude (optional)</label>
                <input type="number" step="0.0001" placeholder="35.5080" value={newFac.longitude} onChange={e => setNewFac({ ...newFac, longitude: e.target.value })} className="w-full border border-slate-300 rounded px-2.5 py-1.5 font-mono" />
              </div>
            </div>
            <div>
              <label className="block font-semibold text-slate-800 mb-1">Facility In-Charge</label>
              <input type="text" value={newFac.facilityInCharge} onChange={e => setNewFac({ ...newFac, facilityInCharge: e.target.value })} placeholder="Medical Officer / Nursing Officer In-Charge" className="w-full border border-slate-300 rounded px-2.5 py-1.5" />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setShowAddFacility(false)} className="px-3 py-1.5 text-slate-600 font-semibold">Cancel</button>
              <button type="submit" disabled={isSubmitting} className="px-4 py-1.5 bg-[#14532D] text-white font-semibold rounded">{isSubmitting ? 'Saving...' : 'Register Facility'}</button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: ADD MEDICINE BATCH */}
      {showAddBatch && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleCreateBatch} className="bg-white rounded-lg border border-slate-200 shadow-xl w-full max-w-lg p-5 text-xs space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="text-sm font-bold text-slate-900">Register Medicine / Supply Batch Receipt</h3>
              <button type="button" onClick={() => setShowAddBatch(false)} className="text-slate-400 hover:text-slate-700"><X className="w-4 h-4" /></button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="block font-semibold text-slate-800 mb-1">Commodity / Medicine Name *</label>
                <input type="text" required value={newBatch.itemName} onChange={e => setNewBatch({ ...newBatch, itemName: e.target.value })} placeholder="e.g. Amoxicillin 250mg Dispersible Tabs" className="w-full border border-slate-300 rounded px-2.5 py-1.5" />
              </div>
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Facility *</label>
                <select required value={newBatch.facilityId} onChange={e => setNewBatch({ ...newBatch, facilityId: e.target.value })} className="w-full border border-slate-300 rounded px-2 py-1.5 bg-white">
                  {facilities.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Category</label>
                <select value={newBatch.category} onChange={e => setNewBatch({ ...newBatch, category: e.target.value })} className="w-full border border-slate-300 rounded px-2 py-1.5 bg-white">
                  {MED_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Batch Number *</label>
                <input type="text" required value={newBatch.batchNumber} onChange={e => setNewBatch({ ...newBatch, batchNumber: e.target.value })} placeholder="BCH-2026-01" className="w-full border border-slate-300 rounded px-2.5 py-1.5 font-mono" />
              </div>
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Expiry Date *</label>
                <input type="date" required value={newBatch.expiryDate} onChange={e => setNewBatch({ ...newBatch, expiryDate: e.target.value })} className="w-full border border-slate-300 rounded px-2.5 py-1.5 font-mono" />
              </div>
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Supplier *</label>
                <input type="text" required value={newBatch.supplierName} onChange={e => setNewBatch({ ...newBatch, supplierName: e.target.value })} className="w-full border border-slate-300 rounded px-2.5 py-1.5" />
              </div>
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Initial Receipt Qty *</label>
                <input type="number" min="0" required value={newBatch.initialReceiptQuantity} onChange={e => setNewBatch({ ...newBatch, initialReceiptQuantity: e.target.value })} className="w-full border border-slate-300 rounded px-2.5 py-1.5 font-mono" />
              </div>
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Unit Cost (KES)</label>
                <input type="number" min="0" value={newBatch.unitCostKes} onChange={e => setNewBatch({ ...newBatch, unitCostKes: e.target.value })} className="w-full border border-slate-300 rounded px-2.5 py-1.5 font-mono" />
              </div>
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Reorder Threshold</label>
                <input type="number" min="1" value={newBatch.reorderThreshold} onChange={e => setNewBatch({ ...newBatch, reorderThreshold: e.target.value })} className="w-full border border-slate-300 rounded px-2.5 py-1.5 font-mono" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setShowAddBatch(false)} className="px-3 py-1.5 text-slate-600 font-semibold">Cancel</button>
              <button type="submit" disabled={isSubmitting} className="px-4 py-1.5 bg-[#14532D] text-white font-semibold rounded">{isSubmitting ? 'Recording...' : 'Register Receipt'}</button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: RECORD STOCK MOVEMENT */}
      {movementTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleRecordMovement} className="bg-white rounded-lg border border-slate-200 shadow-xl w-full max-w-md p-5 text-xs space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="text-sm font-bold text-slate-900">Record Audited Stock Movement</h3>
              <button type="button" onClick={() => setMovementTarget(null)} className="text-slate-400 hover:text-slate-700"><X className="w-4 h-4" /></button>
            </div>
            <p className="text-slate-600">
              <strong>{movementTarget.item_name}</strong> (Batch {movementTarget.batch_number}) · Available: <strong className="font-mono text-[#14532D]">{movementTarget.current_quantity} {movementTarget.unit_of_measure}</strong>
            </p>
            <div>
              <label className="block font-semibold text-slate-800 mb-1">Movement Type *</label>
              <select value={movementForm.movementType} onChange={e => setMovementForm({ ...movementForm, movementType: e.target.value as any })} className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white">
                <option value="receipt">Stock Receipt (+)</option>
                <option value="issue">Ward / Dispensary Issue (-)</option>
                {canAdjustStock && <option value="adjustment_in">Authorized Adjustment In (+)</option>}
                {canAdjustStock && <option value="adjustment_out">Authorized Adjustment Out (-)</option>}
                {canAdjustStock && <option value="expiry_writeoff">Authorized Expiry Write-off (-)</option>}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Quantity *</label>
                <input type="number" min="1" required value={movementForm.quantity} onChange={e => setMovementForm({ ...movementForm, quantity: e.target.value })} className="w-full border border-slate-300 rounded px-2.5 py-1.5 font-mono" />
              </div>
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Reference / Voucher No.</label>
                <input type="text" value={movementForm.referenceNumber} onChange={e => setMovementForm({ ...movementForm, referenceNumber: e.target.value })} placeholder="S11 / GRN" className="w-full border border-slate-300 rounded px-2.5 py-1.5 font-mono" />
              </div>
            </div>
            <div>
              <label className="block font-semibold text-slate-800 mb-1">Notes / Justification</label>
              <textarea rows={2} value={movementForm.notes} onChange={e => setMovementForm({ ...movementForm, notes: e.target.value })} className="w-full border border-slate-300 rounded p-2" />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setMovementTarget(null)} className="px-3 py-1.5 text-slate-600 font-semibold">Cancel</button>
              <button type="submit" disabled={isSubmitting} className="px-4 py-1.5 bg-[#14532D] text-white font-semibold rounded">{isSubmitting ? 'Posting...' : 'Post Movement'}</button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: ATOMIC INTER-FACILITY TRANSFER */}
      {transferSource && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleTransferStock} className="bg-white rounded-lg border border-slate-200 shadow-xl w-full max-w-md p-5 text-xs space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="text-sm font-bold text-slate-900">Atomic Inter-Facility Stock Transfer</h3>
              <button type="button" onClick={() => setTransferSource(null)} className="text-slate-400 hover:text-slate-700"><X className="w-4 h-4" /></button>
            </div>
            <p className="text-slate-600">
              Transferring <strong>{transferSource.item_name}</strong> (Batch {transferSource.batch_number}) from <strong>{transferSource.facility_name}</strong>. Available: <strong className="font-mono text-[#14532D]">{transferSource.current_quantity}</strong>.
            </p>
            <div>
              <label className="block font-semibold text-slate-800 mb-1">Destination Health Facility *</label>
              <select required value={transferForm.targetFacilityId} onChange={e => setTransferForm({ ...transferForm, targetFacilityId: e.target.value })} className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white">
                {facilities.filter(f => f.id !== transferSource.facility_id).map(f => (
                  <option key={f.id} value={f.id}>{f.name} ({f.sub_county})</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Quantity *</label>
                <input type="number" min="1" max={transferSource.current_quantity} required value={transferForm.quantity} onChange={e => setTransferForm({ ...transferForm, quantity: e.target.value })} className="w-full border border-slate-300 rounded px-2.5 py-1.5 font-mono" />
              </div>
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Transfer Voucher Ref</label>
                <input type="text" value={transferForm.referenceNumber} onChange={e => setTransferForm({ ...transferForm, referenceNumber: e.target.value })} placeholder="TRF-2026-01" className="w-full border border-slate-300 rounded px-2.5 py-1.5 font-mono" />
              </div>
            </div>
            <div>
              <label className="block font-semibold text-slate-800 mb-1">Transfer Notes</label>
              <input type="text" value={transferForm.notes} onChange={e => setTransferForm({ ...transferForm, notes: e.target.value })} placeholder="Emergency stock rebalancing" className="w-full border border-slate-300 rounded px-2.5 py-1.5" />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setTransferSource(null)} className="px-3 py-1.5 text-slate-600 font-semibold">Cancel</button>
              <button type="submit" disabled={isSubmitting} className="px-4 py-1.5 bg-[#14532D] text-white font-semibold rounded">{isSubmitting ? 'Transferring...' : 'Execute Atomic Transfer'}</button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: SUBMIT AGGREGATED HEALTH SERVICE DELIVERY STATS */}
      {showAddStats && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleSubmitStats} className="bg-white rounded-lg border border-slate-200 shadow-xl w-full max-w-lg p-5 text-xs space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="text-sm font-bold text-slate-900">Submit Aggregated Facility Service Statistics</h3>
              <button type="button" onClick={() => setShowAddStats(false)} className="text-slate-400 hover:text-slate-700"><X className="w-4 h-4" /></button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Health Facility *</label>
                <select required value={newStats.facilityId} onChange={e => setNewStats({ ...newStats, facilityId: e.target.value })} className="w-full border border-slate-300 rounded px-2 py-1.5 bg-white">
                  {facilities.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Reporting Month *</label>
                <input type="month" required value={newStats.reportingPeriod} onChange={e => setNewStats({ ...newStats, reportingPeriod: e.target.value })} className="w-full border border-slate-300 rounded px-2.5 py-1.5 font-mono" />
              </div>
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Outpatient Visits</label>
                <input type="number" min="0" value={newStats.outpatientVisits} onChange={e => setNewStats({ ...newStats, outpatientVisits: e.target.value })} className="w-full border border-slate-300 rounded px-2.5 py-1.5 font-mono" />
              </div>
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Inpatient Admissions</label>
                <input type="number" min="0" value={newStats.inpatientAdmissions} onChange={e => setNewStats({ ...newStats, inpatientAdmissions: e.target.value })} className="w-full border border-slate-300 rounded px-2.5 py-1.5 font-mono" />
              </div>
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Skilled Deliveries</label>
                <input type="number" min="0" value={newStats.skilledDeliveries} onChange={e => setNewStats({ ...newStats, skilledDeliveries: e.target.value })} className="w-full border border-slate-300 rounded px-2.5 py-1.5 font-mono" />
              </div>
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Immunizations Given</label>
                <input type="number" min="0" value={newStats.immunizationsGiven} onChange={e => setNewStats({ ...newStats, immunizationsGiven: e.target.value })} className="w-full border border-slate-300 rounded px-2.5 py-1.5 font-mono" />
              </div>
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Outreach Sessions</label>
                <input type="number" min="0" value={newStats.medicalOutreachSessions} onChange={e => setNewStats({ ...newStats, medicalOutreachSessions: e.target.value })} className="w-full border border-slate-300 rounded px-2.5 py-1.5 font-mono" />
              </div>
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Outreach Beneficiaries</label>
                <input type="number" min="0" value={newStats.outreachBeneficiaries} onChange={e => setNewStats({ ...newStats, outreachBeneficiaries: e.target.value })} className="w-full border border-slate-300 rounded px-2.5 py-1.5 font-mono" />
              </div>
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Equipment Availability (%)</label>
                <input type="number" min="0" max="100" value={newStats.equipmentAvailabilityPct} onChange={e => setNewStats({ ...newStats, equipmentAvailabilityPct: e.target.value })} className="w-full border border-slate-300 rounded px-2.5 py-1.5 font-mono" />
              </div>
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Essential Medicine Availability (%)</label>
                <input type="number" min="0" max="100" value={newStats.medicineAvailabilityPct} onChange={e => setNewStats({ ...newStats, medicineAvailabilityPct: e.target.value })} className="w-full border border-slate-300 rounded px-2.5 py-1.5 font-mono" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setShowAddStats(false)} className="px-3 py-1.5 text-slate-600 font-semibold">Cancel</button>
              <button type="submit" disabled={isSubmitting} className="px-4 py-1.5 bg-[#14532D] text-white font-semibold rounded">{isSubmitting ? 'Submitting...' : 'Submit Aggregated Stats'}</button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: LOG FACILITY INSPECTION */}
      {showAddInspection && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleCreateInspection} className="bg-white rounded-lg border border-slate-200 shadow-xl w-full max-w-md p-5 text-xs space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="text-sm font-bold text-slate-900">Record Health Facility Inspection</h3>
              <button type="button" onClick={() => setShowAddInspection(false)} className="text-slate-400 hover:text-slate-700"><X className="w-4 h-4" /></button>
            </div>
            <div>
              <label className="block font-semibold text-slate-800 mb-1">Facility *</label>
              <select required value={newInsp.facilityId} onChange={e => setNewInsp({ ...newInsp, facilityId: e.target.value })} className="w-full border border-slate-300 rounded px-2 py-1.5 bg-white">
                {facilities.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Compliance Score (%)</label>
                <input type="number" min="0" max="100" required value={newInsp.complianceScore} onChange={e => setNewInsp({ ...newInsp, complianceScore: e.target.value })} className="w-full border border-slate-300 rounded px-2.5 py-1.5 font-mono" />
              </div>
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Sanitation Rating</label>
                <select value={newInsp.sanitationRating} onChange={e => setNewInsp({ ...newInsp, sanitationRating: e.target.value })} className="w-full border border-slate-300 rounded px-2 py-1.5 bg-white">
                  <option value="Excellent">Excellent</option>
                  <option value="Satisfactory">Satisfactory</option>
                  <option value="Needs Improvement">Needs Improvement</option>
                  <option value="Critical">Critical</option>
                </select>
              </div>
            </div>
            <div className="flex items-center gap-4">
              <label className="inline-flex items-center gap-1.5">
                <input type="checkbox" checked={newInsp.coldChainVerified} onChange={e => setNewInsp({ ...newInsp, coldChainVerified: e.target.checked })} />
                <span>Cold Chain Verified</span>
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input type="checkbox" checked={newInsp.drugStoreVerified} onChange={e => setNewInsp({ ...newInsp, drugStoreVerified: e.target.checked })} />
                <span>Drug Store Verified</span>
              </label>
            </div>
            <div>
              <label className="block font-semibold text-slate-800 mb-1">Inspection Findings *</label>
              <textarea rows={2} required value={newInsp.findings} onChange={e => setNewInsp({ ...newInsp, findings: e.target.value })} className="w-full border border-slate-300 rounded p-2" />
            </div>
            <div>
              <label className="block font-semibold text-slate-800 mb-1">Corrective Action (optional)</label>
              <input type="text" value={newInsp.correctiveAction} onChange={e => setNewInsp({ ...newInsp, correctiveAction: e.target.value })} className="w-full border border-slate-300 rounded px-2.5 py-1.5" />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setShowAddInspection(false)} className="px-3 py-1.5 text-slate-600 font-semibold">Cancel</button>
              <button type="submit" disabled={isSubmitting} className="px-4 py-1.5 bg-[#14532D] text-white font-semibold rounded">{isSubmitting ? 'Saving...' : 'Log Inspection'}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
