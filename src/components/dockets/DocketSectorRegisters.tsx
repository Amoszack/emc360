import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../lib/api';
import type {
  DocketRegisterCatalog,
  DocketFacilityRecord,
  DocketResourceRecord,
  DocketRegisterEntryRecord,
  DocketOperationalInspectionRecord,
  RegisterSchemaDef,
} from '../../types';
import {
  Building2,
  Package,
  BookOpen,
  ClipboardCheck,
  PlusCircle,
  Search,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Lock,
  X,
} from 'lucide-react';

interface DocketSectorRegistersProps {
  docketId: string;
  isSuspended?: boolean;
}

const SUBCOUNTIES = ['Keiyo North', 'Keiyo South', 'Marakwet East', 'Marakwet West'];

export const DocketSectorRegisters: React.FC<DocketSectorRegistersProps> = ({ docketId, isSuspended = false }) => {
  const { user } = useAuth();
  const [subTab, setSubTab] = useState<'registers' | 'facilities' | 'resources' | 'inspections'>('registers');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [catalog, setCatalog] = useState<DocketRegisterCatalog | null>(null);
  const [activeRegisterKey, setActiveRegisterKey] = useState<string>('');
  const [registerEntries, setRegisterEntries] = useState<DocketRegisterEntryRecord[]>([]);
  const [facilities, setFacilities] = useState<DocketFacilityRecord[]>([]);
  const [resources, setResources] = useState<DocketResourceRecord[]>([]);
  const [inspections, setInspections] = useState<DocketOperationalInspectionRecord[]>([]);

  const [subCountyFilter, setSubCountyFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Modals
  const [showAddFacility, setShowAddFacility] = useState(false);
  const [newFac, setNewFac] = useState({
    name: '',
    facilityType: '',
    subCounty: 'Keiyo North',
    ward: 'Tambach',
    capacityLabel: '',
    officerInCharge: '',
    latitude: '',
    longitude: '',
  });

  const [showAddResource, setShowAddResource] = useState(false);
  const [newRes, setNewRes] = useState({
    name: '',
    category: '',
    unitOfMeasure: 'Units',
    locationLabel: 'County Headquarters Store',
    reorderThreshold: '10',
    unitValueKes: '1000',
    initialQuantity: '25',
  });

  const [movResource, setMovResource] = useState<DocketResourceRecord | null>(null);
  const [movForm, setMovForm] = useState({
    movementType: 'issue' as 'receipt' | 'issue' | 'adjustment_in' | 'adjustment_out',
    quantity: '5',
    referenceNumber: '',
    notes: '',
  });

  const [showAddEntry, setShowAddEntry] = useState(false);
  const [newEntry, setNewEntry] = useState<{
    title: string;
    subCounty: string;
    ward: string;
    status: string;
    responsibleOfficer: string;
    latitude: string;
    longitude: string;
    data: Record<string, any>;
  }>({
    title: '',
    subCounty: 'Keiyo North',
    ward: 'Tambach',
    status: 'active',
    responsibleOfficer: '',
    latitude: '',
    longitude: '',
    data: {},
  });

  const [showAddInspection, setShowAddInspection] = useState(false);
  const [newInsp, setNewInsp] = useState({
    facilityId: '',
    subCounty: 'Keiyo North',
    complianceScore: '85',
    findings: '',
    correctiveAction: '',
    correctiveDueDate: '',
  });

  const canAdjustStock = ['sys_admin', 'governor', 'deputy_governor', 'cecm', 'chief_officer', 'docket_admin', 'auditor'].includes(user?.role || '');

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [cat, facs, resList, insps] = await Promise.all([
        api.getDocketOperationsCatalog(docketId),
        api.getDocketFacilities(docketId, { subCounty: subCountyFilter, search: searchQuery || undefined }),
        api.getDocketResources(docketId, { search: searchQuery || undefined }),
        api.getDocketOperationalInspections(docketId),
      ]);
      setCatalog(cat);
      setFacilities(facs);
      setResources(resList);
      setInspections(insps);

      const firstKey = cat.registers[0]?.key || '';
      const targetKey = activeRegisterKey && cat.registers.some(r => r.key === activeRegisterKey) ? activeRegisterKey : firstKey;
      setActiveRegisterKey(targetKey);

      if (targetKey) {
        const entries = await api.getDocketRegisterEntries(docketId, targetKey, {
          subCounty: subCountyFilter,
          search: searchQuery || undefined,
        });
        setRegisterEntries(entries);
      } else {
        setRegisterEntries([]);
      }

      if (cat.facilityTypes.length > 0) {
        setNewFac(prev => (prev.facilityType ? prev : { ...prev, facilityType: cat.facilityTypes[0] }));
      }
      if (cat.resourceCategories.length > 0) {
        setNewRes(prev => (prev.category ? prev : { ...prev, category: cat.resourceCategories[0] }));
      }
      if (facs.length > 0) {
        setNewInsp(prev => (prev.facilityId ? prev : { ...prev, facilityId: facs[0].id }));
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load sector operational registers.');
    } finally {
      setLoading(false);
    }
  }, [docketId, subCountyFilter, searchQuery, activeRegisterKey]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const activeSchema: RegisterSchemaDef | undefined = catalog?.registers.find(r => r.key === activeRegisterKey);

  const handleSelectRegister = async (regKey: string) => {
    setActiveRegisterKey(regKey);
    try {
      const entries = await api.getDocketRegisterEntries(docketId, regKey, {
        subCounty: subCountyFilter,
        search: searchQuery || undefined,
      });
      setRegisterEntries(entries);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleCreateFacility = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSuspended) return;
    setIsSubmitting(true);
    setError(null);
    try {
      await api.createDocketFacility(docketId, {
        ...newFac,
        latitude: newFac.latitude ? Number(newFac.latitude) : undefined,
        longitude: newFac.longitude ? Number(newFac.longitude) : undefined,
      });
      setSuccess(`Sector facility '${newFac.name}' registered.`);
      setShowAddFacility(false);
      setNewFac(prev => ({ ...prev, name: '', capacityLabel: '', latitude: '', longitude: '' }));
      await loadWorkspace();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpdateFacilityStatus = async (id: string, operationalStatus: string) => {
    if (isSuspended) return;
    setError(null);
    try {
      await api.updateDocketFacility(docketId, id, { operationalStatus });
      setSuccess(`Facility status updated to '${operationalStatus}'.`);
      await loadWorkspace();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleCreateResource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSuspended) return;
    setIsSubmitting(true);
    setError(null);
    try {
      await api.createDocketResource(docketId, {
        ...newRes,
        reorderThreshold: Number(newRes.reorderThreshold) || 10,
        unitValueKes: Number(newRes.unitValueKes) || 0,
        initialQuantity: Number(newRes.initialQuantity) || 0,
      });
      setSuccess(`Operational resource '${newRes.name}' registered with audited initial receipt.`);
      setShowAddResource(false);
      setNewRes(prev => ({ ...prev, name: '' }));
      await loadWorkspace();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResourceMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!movResource || isSuspended) return;
    setIsSubmitting(true);
    setError(null);
    try {
      const res = await api.recordDocketResourceMovement(docketId, movResource.id, {
        movementType: movForm.movementType,
        quantity: Number(movForm.quantity),
        referenceNumber: movForm.referenceNumber || undefined,
        notes: movForm.notes || undefined,
      });
      setSuccess(`Resource movement posted. Live balance: ${res.current_quantity} ${movResource.unit_of_measure}.`);
      setMovResource(null);
      await loadWorkspace();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCreateEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRegisterKey || isSuspended) return;
    setIsSubmitting(true);
    setError(null);
    try {
      await api.createDocketRegisterEntry(docketId, activeRegisterKey, {
        ...newEntry,
        latitude: newEntry.latitude ? Number(newEntry.latitude) : undefined,
        longitude: newEntry.longitude ? Number(newEntry.longitude) : undefined,
      });
      setSuccess(`Entry recorded in '${activeSchema?.title}'.`);
      setShowAddEntry(false);
      setNewEntry({
        title: '',
        subCounty: 'Keiyo North',
        ward: 'Tambach',
        status: 'active',
        responsibleOfficer: '',
        latitude: '',
        longitude: '',
        data: {},
      });
      await handleSelectRegister(activeRegisterKey);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpdateEntryStatus = async (entryId: string, status: string) => {
    if (!activeRegisterKey || isSuspended) return;
    setError(null);
    try {
      await api.updateDocketRegisterEntry(docketId, activeRegisterKey, entryId, { status });
      setSuccess(`Register entry status updated to '${status}'.`);
      await handleSelectRegister(activeRegisterKey);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleCreateInspection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSuspended) return;
    setIsSubmitting(true);
    setError(null);
    try {
      await api.createDocketOperationalInspection(docketId, {
        ...newInsp,
        complianceScore: Number(newInsp.complianceScore) || 85,
      });
      setSuccess('Operational inspection logged.');
      setShowAddInspection(false);
      setNewInsp(prev => ({ ...prev, findings: '', correctiveAction: '', correctiveDueDate: '' }));
      await loadWorkspace();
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
      await api.updateDocketOperationalInspection(docketId, id, { correctiveStatus });
      setSuccess(`Inspection corrective action status updated to '${correctiveStatus}'.`);
      await loadWorkspace();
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
          <button type="button" onClick={() => setError(null)} className="text-rose-500 hover:text-rose-800"><X className="w-4 h-4" /></button>
        </div>
      )}

      {success && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-md text-emerald-900 text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" />
            <span>{success}</span>
          </div>
          <button type="button" onClick={() => setSuccess(null)} className="text-emerald-600 hover:text-emerald-900"><X className="w-4 h-4" /></button>
        </div>
      )}

      {/* Sector Navigation & Filters */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1 overflow-x-auto pb-1 lg:pb-0">
          {[
            { id: 'registers', label: `Sector Registers (${catalog?.registers.length ?? 0})`, icon: BookOpen },
            { id: 'facilities', label: `Facilities & Schemes (${facilities.length})`, icon: Building2 },
            { id: 'resources', label: `Resources & Stock (${resources.length})`, icon: Package },
            { id: 'inspections', label: `Compliance Audits (${inspections.length})`, icon: ClipboardCheck },
          ].map(tab => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id as any)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  subTab === tab.id ? 'bg-[#0F2444] text-white' : 'bg-slate-100 text-slate-600 hover:text-slate-900'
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
              placeholder="Search register, facility..."
              className="pl-8 pr-3 py-1.5 border border-slate-300 rounded-md text-xs w-44"
            />
          </div>
          <select
            value={subCountyFilter}
            onChange={e => setSubCountyFilter(e.target.value)}
            className="border border-slate-300 rounded-md px-2.5 py-1.5 text-xs bg-white"
          >
            <option value="all">All Sub-Counties</option>
            {SUBCOUNTIES.map(sc => <option key={sc} value={sc}>{sc}</option>)}
          </select>
          <button
            type="button"
            onClick={loadWorkspace}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-slate-300 rounded-md text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* TAB 1: MANDATE-SPECIFIC REGISTERS */}
      {subTab === 'registers' && catalog && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {catalog.registers.map(reg => (
              <button
                key={reg.key}
                type="button"
                onClick={() => handleSelectRegister(reg.key)}
                className={`px-3 py-2 rounded-md border text-xs font-semibold text-left transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeRegisterKey === reg.key
                    ? 'bg-emerald-50 border-[#14532D] text-[#14532D]'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {reg.title}
              </button>
            ))}
          </div>

          {activeSchema && (
            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">{activeSchema.title}</h3>
                  <p className="text-xs text-slate-500">{activeSchema.description}</p>
                </div>
                <button
                  type="button"
                  disabled={isSuspended}
                  onClick={() => setShowAddEntry(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0F2444] hover:bg-[#183B70] text-white rounded-md text-xs font-semibold whitespace-nowrap shrink-0 disabled:opacity-50"
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  <span>Add Register Entry</span>
                </button>
              </div>

              {activeSchema.privacyRestricted && (
                <div className="px-4 py-2.5 bg-amber-50/70 border-b border-amber-200 flex items-center gap-2 text-[11px] text-amber-900">
                  <Lock className="w-3.5 h-3.5 shrink-0 text-amber-700" />
                  <span>Privacy-restricted register: confidential case notes and cohort personal identifiers are automatically masked for cross-docket executive viewers.</span>
                </div>
              )}

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase">
                    <tr>
                      <th className="py-2.5 px-3">Code</th>
                      <th className="py-2.5 px-3">Title &amp; Sub-County</th>
                      {activeSchema.fields.slice(0, 3).map(f => (
                        <th key={f.key} className="py-2.5 px-3">{f.label}</th>
                      ))}
                      <th className="py-2.5 px-3">Officer</th>
                      <th className="py-2.5 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {registerEntries.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-slate-400">No entries recorded in this register yet.</td>
                      </tr>
                    ) : (
                      registerEntries.map(entry => (
                        <tr key={entry.id} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-3 font-mono font-semibold text-[#0F2444]">{entry.entry_code}</td>
                          <td className="py-2.5 px-3">
                            <div className="font-semibold text-slate-900">{entry.title}</div>
                            <div className="text-[11px] text-slate-500">{entry.sub_county}{entry.ward ? ` · ${entry.ward}` : ''} · {entry.recorded_date}</div>
                          </td>
                          {activeSchema.fields.slice(0, 3).map(f => (
                            <td key={f.key} className="py-2.5 px-3 text-slate-700">
                              {entry.data?.[f.key] !== undefined && entry.data?.[f.key] !== null ? String(entry.data[f.key]) : '—'}
                            </td>
                          ))}
                          <td className="py-2.5 px-3 text-slate-600">{entry.responsible_officer || entry.created_by_name}</td>
                          <td className="py-2.5 px-3">
                            <select
                              disabled={isSuspended}
                              value={entry.status}
                              onChange={e => handleUpdateEntryStatus(entry.id, e.target.value)}
                              className="border border-slate-200 rounded px-2 py-1 text-[11px] bg-white font-medium"
                            >
                              <option value="active">Active</option>
                              <option value="under_review">Under Review</option>
                              <option value="completed">Completed</option>
                              <option value="flagged">Flagged</option>
                            </select>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: SECTOR FACILITIES */}
      {subTab === 'facilities' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Registered Sector Facilities &amp; Infrastructure</h3>
              <p className="text-xs text-slate-500">{catalog?.sectorLabel}</p>
            </div>
            <button
              type="button"
              disabled={isSuspended}
              onClick={() => setShowAddFacility(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0F2444] hover:bg-[#183B70] text-white rounded-md text-xs font-semibold whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>Register Sector Facility</span>
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase">
                <tr>
                  <th className="py-2.5 px-3">Code</th>
                  <th className="py-2.5 px-3">Facility Name</th>
                  <th className="py-2.5 px-3">Type</th>
                  <th className="py-2.5 px-3">Sub-County &amp; Ward</th>
                  <th className="py-2.5 px-3">Capacity</th>
                  <th className="py-2.5 px-3">Officer In-Charge</th>
                  <th className="py-2.5 px-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {facilities.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400">No sector facilities registered yet.</td>
                  </tr>
                ) : (
                  facilities.map(f => (
                    <tr key={f.id}>
                      <td className="py-2.5 px-3 font-mono font-semibold text-[#0F2444]">{f.facility_code}</td>
                      <td className="py-2.5 px-3 font-semibold text-slate-900">{f.name}</td>
                      <td className="py-2.5 px-3 text-slate-700">{f.facility_type}</td>
                      <td className="py-2.5 px-3 text-slate-600">{f.sub_county} · {f.ward}</td>
                      <td className="py-2.5 px-3 text-slate-700">{f.capacity_label || '—'}</td>
                      <td className="py-2.5 px-3 text-slate-600">{f.officer_in_charge || 'Unassigned'}</td>
                      <td className="py-2.5 px-3">
                        <select
                          disabled={isSuspended}
                          value={f.operational_status}
                          onChange={e => handleUpdateFacilityStatus(f.id, e.target.value)}
                          className="border border-slate-200 rounded px-2 py-1 text-[11px] bg-white font-medium"
                        >
                          <option value="operational">Operational</option>
                          <option value="partial">Partial</option>
                          <option value="under_maintenance">Under Maintenance</option>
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
      )}

      {/* TAB 3: OPERATIONAL RESOURCES & STOCK LEDGER */}
      {subTab === 'resources' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Sector Resource &amp; Inventory Ledger</h3>
              <p className="text-xs text-slate-500">Quantities calculated dynamically from audited receipts, issues, and authorized adjustments</p>
            </div>
            <button
              type="button"
              disabled={isSuspended}
              onClick={() => setShowAddResource(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0F2444] hover:bg-[#183B70] text-white rounded-md text-xs font-semibold whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>Register Resource Stock</span>
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase">
                <tr>
                  <th className="py-2.5 px-3">Code</th>
                  <th className="py-2.5 px-3">Resource Item</th>
                  <th className="py-2.5 px-3">Category</th>
                  <th className="py-2.5 px-3">Location</th>
                  <th className="py-2.5 px-3 text-right">Live Stock</th>
                  <th className="py-2.5 px-3 text-right">Valuation (KES)</th>
                  <th className="py-2.5 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {resources.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400">No sector resources registered yet.</td>
                  </tr>
                ) : (
                  resources.map(r => (
                    <tr key={r.id}>
                      <td className="py-2.5 px-3 font-mono font-semibold text-[#0F2444]">{r.resource_code}</td>
                      <td className="py-2.5 px-3 font-semibold text-slate-900">
                        {r.name}
                        {r.is_low_stock && <span className="ml-2 text-[10px] font-semibold text-amber-700">Low Stock</span>}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">{r.category}</td>
                      <td className="py-2.5 px-3 text-slate-600">{r.location_label}</td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-[#14532D]">{r.current_quantity} {r.unit_of_measure}</td>
                      <td className="py-2.5 px-3 text-right font-mono">KES {Math.round(r.total_value_kes).toLocaleString()}</td>
                      <td className="py-2.5 px-3 text-right">
                        <button
                          type="button"
                          disabled={isSuspended}
                          onClick={() => {
                            setMovResource(r);
                            setMovForm({ movementType: 'issue', quantity: '5', referenceNumber: '', notes: '' });
                          }}
                          className="px-2.5 py-1 border border-slate-300 rounded text-[11px] font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0"
                        >
                          Record Movement
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: OPERATIONAL COMPLIANCE INSPECTIONS */}
      {subTab === 'inspections' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Operational Compliance &amp; Quality Audits</h3>
              <p className="text-xs text-slate-500">Field verification findings, compliance scoring, and corrective action follow-up</p>
            </div>
            <button
              type="button"
              disabled={isSuspended}
              onClick={() => setShowAddInspection(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0F2444] hover:bg-[#183B70] text-white rounded-md text-xs font-semibold whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>Log Inspection</span>
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {inspections.length === 0 ? (
              <p className="py-10 text-center text-xs text-slate-400">No operational inspections logged yet.</p>
            ) : (
              inspections.map(ins => (
                <div key={ins.id} className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-slate-500">
                      <span className="font-bold text-[#0F2444]">{ins.inspection_code}</span>
                      <span>·</span>
                      <span>{ins.inspection_date}</span>
                      <span>·</span>
                      <span>{ins.facility_name || ins.sub_county}</span>
                    </div>
                    <p className="font-semibold text-slate-900">{ins.findings}</p>
                    <p className="text-[11px] text-slate-500">Inspector: {ins.inspector_name}</p>
                    {ins.corrective_action && (
                      <p className="text-[11px] text-amber-800 bg-amber-50/70 border border-amber-200 rounded px-2.5 py-1 inline-block mt-1">
                        Corrective Action: {ins.corrective_action}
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

      {/* MODAL: ADD REGISTER ENTRY */}
      {showAddEntry && activeSchema && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleCreateEntry} className="bg-white rounded-lg border border-slate-200 shadow-xl w-full max-w-lg p-5 text-xs space-y-3 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="text-sm font-bold text-slate-900">New Entry: {activeSchema.title}</h3>
              <button type="button" onClick={() => setShowAddEntry(false)} className="text-slate-400 hover:text-slate-700"><X className="w-4 h-4" /></button>
            </div>
            <div>
              <label className="block font-semibold text-slate-800 mb-1">Entry Title / Subject *</label>
              <input type="text" required value={newEntry.title} onChange={e => setNewEntry({ ...newEntry, title: e.target.value })} className="w-full border border-slate-300 rounded px-2.5 py-1.5" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Sub-County *</label>
                <select value={newEntry.subCounty} onChange={e => setNewEntry({ ...newEntry, subCounty: e.target.value })} className="w-full border border-slate-300 rounded px-2 py-1.5 bg-white">
                  {SUBCOUNTIES.map(sc => <option key={sc} value={sc}>{sc}</option>)}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Ward</label>
                <input type="text" value={newEntry.ward} onChange={e => setNewEntry({ ...newEntry, ward: e.target.value })} className="w-full border border-slate-300 rounded px-2.5 py-1.5" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {activeSchema.fields.map(field => (
                <div key={field.key} className={field.type === 'text' ? 'col-span-2' : ''}>
                  <label className="block font-semibold text-slate-800 mb-1">
                    {field.label} {field.required && '*'}
                  </label>
                  {field.type === 'select' ? (
                    <select
                      required={field.required}
                      value={newEntry.data[field.key] || ''}
                      onChange={e => setNewEntry({ ...newEntry, data: { ...newEntry.data, [field.key]: e.target.value } })}
                      className="w-full border border-slate-300 rounded px-2 py-1.5 bg-white"
                    >
                      <option value="">Select...</option>
                      {(field.options || []).map(opt => <option key={opt} value={opt}>{opt}</option>)}
                    </select>
                  ) : (
                    <input
                      type={field.type === 'number' ? 'number' : field.type === 'date' ? 'date' : 'text'}
                      required={field.required}
                      value={newEntry.data[field.key] || ''}
                      onChange={e => setNewEntry({
                        ...newEntry,
                        data: { ...newEntry.data, [field.key]: field.type === 'number' ? Number(e.target.value) : e.target.value },
                      })}
                      className="w-full border border-slate-300 rounded px-2.5 py-1.5"
                    />
                  )}
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setShowAddEntry(false)} className="px-3 py-1.5 text-slate-600 font-semibold">Cancel</button>
              <button type="submit" disabled={isSubmitting} className="px-4 py-1.5 bg-[#0F2444] text-white font-semibold rounded">{isSubmitting ? 'Saving...' : 'Save Entry'}</button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: ADD SECTOR FACILITY */}
      {showAddFacility && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleCreateFacility} className="bg-white rounded-lg border border-slate-200 shadow-xl w-full max-w-md p-5 text-xs space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="text-sm font-bold text-slate-900">Register Sector Facility</h3>
              <button type="button" onClick={() => setShowAddFacility(false)} className="text-slate-400 hover:text-slate-700"><X className="w-4 h-4" /></button>
            </div>
            <div>
              <label className="block font-semibold text-slate-800 mb-1">Facility Name *</label>
              <input type="text" required value={newFac.name} onChange={e => setNewFac({ ...newFac, name: e.target.value })} className="w-full border border-slate-300 rounded px-2.5 py-1.5" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Facility Type</label>
                <select value={newFac.facilityType} onChange={e => setNewFac({ ...newFac, facilityType: e.target.value })} className="w-full border border-slate-300 rounded px-2 py-1.5 bg-white">
                  {(catalog?.facilityTypes || ['Sector Facility']).map(t => <option key={t} value={t}>{t}</option>)}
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
                <label className="block font-semibold text-slate-800 mb-1">Capacity / Scale</label>
                <input type="text" value={newFac.capacityLabel} onChange={e => setNewFac({ ...newFac, capacityLabel: e.target.value })} placeholder="e.g. 500 households" className="w-full border border-slate-300 rounded px-2.5 py-1.5" />
              </div>
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Latitude (optional)</label>
                <input type="number" step="0.0001" value={newFac.latitude} onChange={e => setNewFac({ ...newFac, latitude: e.target.value })} className="w-full border border-slate-300 rounded px-2.5 py-1.5 font-mono" />
              </div>
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Longitude (optional)</label>
                <input type="number" step="0.0001" value={newFac.longitude} onChange={e => setNewFac({ ...newFac, longitude: e.target.value })} className="w-full border border-slate-300 rounded px-2.5 py-1.5 font-mono" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setShowAddFacility(false)} className="px-3 py-1.5 text-slate-600 font-semibold">Cancel</button>
              <button type="submit" disabled={isSubmitting} className="px-4 py-1.5 bg-[#0F2444] text-white font-semibold rounded">{isSubmitting ? 'Saving...' : 'Register Facility'}</button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: ADD RESOURCE */}
      {showAddResource && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleCreateResource} className="bg-white rounded-lg border border-slate-200 shadow-xl w-full max-w-md p-5 text-xs space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="text-sm font-bold text-slate-900">Register Operational Resource Stock</h3>
              <button type="button" onClick={() => setShowAddResource(false)} className="text-slate-400 hover:text-slate-700"><X className="w-4 h-4" /></button>
            </div>
            <div>
              <label className="block font-semibold text-slate-800 mb-1">Resource Name *</label>
              <input type="text" required value={newRes.name} onChange={e => setNewRes({ ...newRes, name: e.target.value })} className="w-full border border-slate-300 rounded px-2.5 py-1.5" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Category</label>
                <select value={newRes.category} onChange={e => setNewRes({ ...newRes, category: e.target.value })} className="w-full border border-slate-300 rounded px-2 py-1.5 bg-white">
                  {(catalog?.resourceCategories || ['Operational Stock']).map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Unit of Measure</label>
                <input type="text" required value={newRes.unitOfMeasure} onChange={e => setNewRes({ ...newRes, unitOfMeasure: e.target.value })} className="w-full border border-slate-300 rounded px-2.5 py-1.5" />
              </div>
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Initial Receipt Qty *</label>
                <input type="number" min="0" required value={newRes.initialQuantity} onChange={e => setNewRes({ ...newRes, initialQuantity: e.target.value })} className="w-full border border-slate-300 rounded px-2.5 py-1.5 font-mono" />
              </div>
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Unit Value (KES)</label>
                <input type="number" min="0" value={newRes.unitValueKes} onChange={e => setNewRes({ ...newRes, unitValueKes: e.target.value })} className="w-full border border-slate-300 rounded px-2.5 py-1.5 font-mono" />
              </div>
            </div>
            <div>
              <label className="block font-semibold text-slate-800 mb-1">Storage Location *</label>
              <input type="text" required value={newRes.locationLabel} onChange={e => setNewRes({ ...newRes, locationLabel: e.target.value })} className="w-full border border-slate-300 rounded px-2.5 py-1.5" />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setShowAddResource(false)} className="px-3 py-1.5 text-slate-600 font-semibold">Cancel</button>
              <button type="submit" disabled={isSubmitting} className="px-4 py-1.5 bg-[#0F2444] text-white font-semibold rounded">{isSubmitting ? 'Saving...' : 'Register Stock'}</button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: RESOURCE MOVEMENT */}
      {movResource && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleResourceMovement} className="bg-white rounded-lg border border-slate-200 shadow-xl w-full max-w-md p-5 text-xs space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="text-sm font-bold text-slate-900">Record Resource Stock Movement</h3>
              <button type="button" onClick={() => setMovResource(null)} className="text-slate-400 hover:text-slate-700"><X className="w-4 h-4" /></button>
            </div>
            <p className="text-slate-600">
              <strong>{movResource.name}</strong> · Available: <strong className="font-mono text-[#14532D]">{movResource.current_quantity} {movResource.unit_of_measure}</strong>
            </p>
            <div>
              <label className="block font-semibold text-slate-800 mb-1">Movement Type *</label>
              <select value={movForm.movementType} onChange={e => setMovForm({ ...movForm, movementType: e.target.value as any })} className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white">
                <option value="receipt">Receipt (+)</option>
                <option value="issue">Issue / Dispatch (-)</option>
                {canAdjustStock && <option value="adjustment_in">Authorized Adjustment In (+)</option>}
                {canAdjustStock && <option value="adjustment_out">Authorized Adjustment Out (-)</option>}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Quantity *</label>
                <input type="number" min="1" required value={movForm.quantity} onChange={e => setMovForm({ ...movForm, quantity: e.target.value })} className="w-full border border-slate-300 rounded px-2.5 py-1.5 font-mono" />
              </div>
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Reference</label>
                <input type="text" value={movForm.referenceNumber} onChange={e => setMovForm({ ...movForm, referenceNumber: e.target.value })} className="w-full border border-slate-300 rounded px-2.5 py-1.5 font-mono" />
              </div>
            </div>
            <div>
              <label className="block font-semibold text-slate-800 mb-1">Notes</label>
              <input type="text" value={movForm.notes} onChange={e => setMovForm({ ...movForm, notes: e.target.value })} className="w-full border border-slate-300 rounded px-2.5 py-1.5" />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setMovResource(null)} className="px-3 py-1.5 text-slate-600 font-semibold">Cancel</button>
              <button type="submit" disabled={isSubmitting} className="px-4 py-1.5 bg-[#0F2444] text-white font-semibold rounded">{isSubmitting ? 'Posting...' : 'Post Movement'}</button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: LOG INSPECTION */}
      {showAddInspection && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleCreateInspection} className="bg-white rounded-lg border border-slate-200 shadow-xl w-full max-w-md p-5 text-xs space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="text-sm font-bold text-slate-900">Log Operational Compliance Inspection</h3>
              <button type="button" onClick={() => setShowAddInspection(false)} className="text-slate-400 hover:text-slate-700"><X className="w-4 h-4" /></button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Sub-County *</label>
                <select value={newInsp.subCounty} onChange={e => setNewInsp({ ...newInsp, subCounty: e.target.value })} className="w-full border border-slate-300 rounded px-2 py-1.5 bg-white">
                  {SUBCOUNTIES.map(sc => <option key={sc} value={sc}>{sc}</option>)}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Compliance Score (%)</label>
                <input type="number" min="0" max="100" required value={newInsp.complianceScore} onChange={e => setNewInsp({ ...newInsp, complianceScore: e.target.value })} className="w-full border border-slate-300 rounded px-2.5 py-1.5 font-mono" />
              </div>
            </div>
            <div>
              <label className="block font-semibold text-slate-800 mb-1">Facility (optional)</label>
              <select value={newInsp.facilityId} onChange={e => setNewInsp({ ...newInsp, facilityId: e.target.value })} className="w-full border border-slate-300 rounded px-2 py-1.5 bg-white">
                <option value="">General Sub-County Audit</option>
                {facilities.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-800 mb-1">Inspection Findings *</label>
              <textarea rows={2} required value={newInsp.findings} onChange={e => setNewInsp({ ...newInsp, findings: e.target.value })} className="w-full border border-slate-300 rounded p-2" />
            </div>
            <div>
              <label className="block font-semibold text-slate-800 mb-1">Corrective Action</label>
              <input type="text" value={newInsp.correctiveAction} onChange={e => setNewInsp({ ...newInsp, correctiveAction: e.target.value })} className="w-full border border-slate-300 rounded px-2.5 py-1.5" />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setShowAddInspection(false)} className="px-3 py-1.5 text-slate-600 font-semibold">Cancel</button>
              <button type="submit" disabled={isSubmitting} className="px-4 py-1.5 bg-[#0F2444] text-white font-semibold rounded">{isSubmitting ? 'Saving...' : 'Log Inspection'}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
