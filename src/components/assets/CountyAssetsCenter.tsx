import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import type {
  CountyAssetRecord,
  CountyAssetsSummary,
  CountyAssetClass,
  Docket,
} from '../../types';
import {
  Package,
  Plus,
  RefreshCw,
  Wrench,
  Archive,
  Search,
  AlertCircle,
  CheckCircle2,
  X,
  Building2,
  Truck,
  Cpu,
  Landmark,
  ShieldAlert,
} from 'lucide-react';

const ASSET_CLASSES: Array<{ value: CountyAssetClass; label: string }> = [
  { value: 'vehicle', label: 'County Vehicles & Fleet' },
  { value: 'machinery', label: 'Heavy Plant & Machinery' },
  { value: 'equipment', label: 'Medical & Field Equipment' },
  { value: 'building', label: 'County Buildings & Offices' },
  { value: 'land', label: 'Public Land & Reserves' },
  { value: 'ict_resource', label: 'ICT & Server Resources' },
  { value: 'infrastructure', label: 'Water & Civic Infrastructure' },
];

const SUB_COUNTIES = ['Countywide', 'Keiyo North', 'Keiyo South', 'Marakwet East', 'Marakwet West'];

const WARDS_BY_SC: Record<string, string[]> = {
  'Countywide': ['County Headquarters (Iten)'],
  'Keiyo North': ['Kamariny', 'Tambach', 'Kapchemutwa', 'Emsoo'],
  'Keiyo South': ['Kaptarakwa', 'Chepkorio', 'Soy North', 'Soy South', 'Kabiemit', 'Metkei'],
  'Marakwet East': ['Kapyego', 'Sambirir', 'Endo', 'Embobut/Embolot'],
  'Marakwet West': ['Lelan', 'Sengwer', "Cherang'any/Chebororwa", 'Moiben/Kuserwo', 'Kapsowar', 'Arror'],
};

const formatKES = (val: number) => {
  if (!val || isNaN(val)) return 'KES 0';
  if (val >= 1_000_000_000) return `KES ${(val / 1_000_000_000).toFixed(2)}B`;
  if (val >= 1_000_000) return `KES ${(val / 1_000_000).toFixed(2)}M`;
  return `KES ${val.toLocaleString()}`;
};

export const CountyAssetsCenter: React.FC = () => {
  const { user } = useAuth();
  const [summary, setSummary] = useState<CountyAssetsSummary | null>(null);
  const [assets, setAssets] = useState<CountyAssetRecord[]>([]);
  const [dockets, setDockets] = useState<Docket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Filters
  const [filterDocket, setFilterDocket] = useState('all');
  const [filterClass, setFilterClass] = useState('all');
  const [filterSubCounty, setFilterSubCounty] = useState('all');
  const [filterCondition, setFilterCondition] = useState('all');
  const [dueOnly, setDueOnly] = useState(false);
  const [search, setSearch] = useState('');

  // Modals
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [maintenanceAsset, setMaintenanceAsset] = useState<CountyAssetRecord | null>(null);
  const [disposeAsset, setDisposeAsset] = useState<CountyAssetRecord | null>(null);

  // Forms
  const [createForm, setCreateForm] = useState({
    docketId: user?.docket_id || '',
    name: '',
    assetClass: 'vehicle' as CountyAssetClass,
    category: 'operational_asset',
    serialOrRegNo: '',
    subCounty: 'Keiyo North',
    ward: 'Kamariny',
    locationDetails: '',
    responsibleOfficerName: '',
    acquisitionDate: new Date().toISOString().split('T')[0],
    acquisitionCost: '',
    currentValuation: '',
    usefulLifeYears: '10',
    maintenanceIntervalDays: '180',
    nextMaintenanceDate: '',
    conditionStatus: 'good',
    description: '',
  });

  const [maintForm, setMaintForm] = useState({
    serviceDate: new Date().toISOString().split('T')[0],
    maintenanceType: 'preventive',
    cost: '',
    technicianOrVendor: '',
    nextDueDate: '',
    conditionAfter: 'good',
    notes: '',
  });

  const [disposeForm, setDisposeForm] = useState({
    disposalMethod: 'public_auction',
    disposalDate: new Date().toISOString().split('T')[0],
    disposalValue: '',
    disposalNotes: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [sum, list, dList] = await Promise.all([
        api.getCountyAssetsSummary(),
        api.getCountyAssets({
          docketId: filterDocket,
          assetClass: filterClass,
          subCounty: filterSubCounty,
          condition: filterCondition,
          dueMaintenance: dueOnly,
          search: search.trim() || undefined,
        }),
        api.getDockets().catch(() => []),
      ]);
      setSummary(sum);
      setAssets(list);
      setDockets(dList);
    } catch (err: any) {
      setError(err.message || 'Failed to load county asset register.');
    } finally {
      setLoading(false);
    }
  }, [filterDocket, filterClass, filterSubCounty, filterCondition, dueOnly, search]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const canModify = user?.role !== 'auditor';

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await api.createCountyAsset({
        ...createForm,
        acquisitionCost: Number(createForm.acquisitionCost) || 0,
        currentValuation: Number(createForm.currentValuation || createForm.acquisitionCost) || 0,
        usefulLifeYears: Number(createForm.usefulLifeYears) || 10,
        maintenanceIntervalDays: Number(createForm.maintenanceIntervalDays) || 180,
      });
      setShowCreateModal(false);
      setCreateForm({
        docketId: user?.docket_id || '',
        name: '',
        assetClass: 'vehicle',
        category: 'operational_asset',
        serialOrRegNo: '',
        subCounty: 'Keiyo North',
        ward: 'Kamariny',
        locationDetails: '',
        responsibleOfficerName: '',
        acquisitionDate: new Date().toISOString().split('T')[0],
        acquisitionCost: '',
        currentValuation: '',
        usefulLifeYears: '10',
        maintenanceIntervalDays: '180',
        nextMaintenanceDate: '',
        conditionStatus: 'good',
        description: '',
      });
      setNotice('County asset registered with unique tracking identifier.');
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to register asset.');
    }
  };

  const handleLogMaintenance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!maintenanceAsset) return;
    setError(null);
    try {
      await api.logAssetMaintenance(maintenanceAsset.id, {
        ...maintForm,
        cost: Number(maintForm.cost) || 0,
      });
      setMaintenanceAsset(null);
      setMaintForm({
        serviceDate: new Date().toISOString().split('T')[0],
        maintenanceType: 'preventive',
        cost: '',
        technicianOrVendor: '',
        nextDueDate: '',
        conditionAfter: 'good',
        notes: '',
      });
      setNotice('Asset maintenance & inspection service record logged.');
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to log maintenance.');
    }
  };

  const handleDispose = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!disposeAsset) return;
    setError(null);
    try {
      await api.disposeCountyAsset(disposeAsset.id, {
        disposalMethod: disposeForm.disposalMethod,
        disposalDate: disposeForm.disposalDate,
        disposalValue: Number(disposeForm.disposalValue) || 0,
        disposalNotes: disposeForm.disposalNotes,
      });
      setDisposeAsset(null);
      setNotice('Asset disposal recorded in immutable county asset register.');
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to dispose asset.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-[#DCE3DE] rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-bold text-[#14532D] flex items-center gap-2">
            <Package className="w-5 h-5 text-[#D4A72C]" />
            <span>Centralized County Asset Register</span>
          </h1>
          <p className="text-xs text-[#52665A] mt-0.5">
            Elgeyo-Marakwet County vehicles, plant &amp; machinery, buildings, public land, equipment &amp; ICT resources with valuation and lifecycle maintenance.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={loadData}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#F3F5F4] hover:bg-slate-200 border border-[#DCE3DE] rounded-md text-xs font-semibold text-[#24332B] whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          {canModify && (
            <button
              onClick={() => setShowCreateModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#14532D] hover:bg-emerald-900 text-white rounded-md text-xs font-semibold whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Register County Asset</span>
            </button>
          )}
        </div>
      </div>

      {/* Banners */}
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

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white border border-[#DCE3DE] rounded-xl p-4">
          <p className="text-[11px] font-bold text-[#52665A] uppercase">Registered Assets</p>
          <p className="text-2xl font-bold text-[#14532D] mt-1 font-mono tabular-nums">{summary?.totalAssets ?? 0}</p>
          <p className="text-[11px] text-[#52665A] mt-0.5 tabular-nums">{summary?.activeAssets ?? 0} active · {summary?.disposedAssets ?? 0} disposed</p>
        </div>
        <div className="bg-white border border-[#DCE3DE] rounded-xl p-4">
          <p className="text-[11px] font-bold text-[#52665A] uppercase">Net Asset Valuation</p>
          <p className="text-xl font-bold text-[#14532D] mt-1 font-mono tabular-nums">{formatKES(summary?.totalCurrentValuation ?? 0)}</p>
          <p className="text-[11px] text-[#52665A] mt-0.5 tabular-nums">Acq: {formatKES(summary?.totalAcquisitionCost ?? 0)}</p>
        </div>
        <div className="bg-white border border-[#DCE3DE] rounded-xl p-4">
          <p className="text-[11px] font-bold text-[#52665A] uppercase">Maintenance Due</p>
          <p className={`text-2xl font-bold mt-1 font-mono tabular-nums ${(summary?.maintenanceDueCount ?? 0) > 0 ? 'text-amber-700' : 'text-[#14532D]'}`}>
            {summary?.maintenanceDueCount ?? 0}
          </p>
          <p className="text-[11px] text-[#52665A] mt-0.5">Scheduled service past due</p>
        </div>
        <div className="bg-white border border-[#DCE3DE] rounded-xl p-4">
          <p className="text-[11px] font-bold text-[#52665A] uppercase">Critical Condition</p>
          <p className={`text-2xl font-bold mt-1 font-mono tabular-nums ${(summary?.criticalCount ?? 0) > 0 ? 'text-rose-700' : 'text-slate-600'}`}>
            {summary?.criticalCount ?? 0}
          </p>
          <p className="text-[11px] text-[#52665A] mt-0.5">Require urgent repair/board survey</p>
        </div>
        <div className="bg-white border border-[#DCE3DE] rounded-xl p-4">
          <p className="text-[11px] font-bold text-[#52665A] uppercase">Tracked Asset Classes</p>
          <p className="text-2xl font-bold text-[#14532D] mt-1 font-mono tabular-nums">{summary?.byClass?.length ?? 0}</p>
          <p className="text-[11px] text-[#52665A] mt-0.5">IPSAS / PFM classified categories</p>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="bg-white border border-[#DCE3DE] rounded-xl p-4 flex flex-wrap items-center gap-3 text-xs">
        <div className="relative w-full sm:flex-1 sm:min-w-[200px] min-w-0">
          <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-[#52665A]" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search by code, name, serial/registration no., or custodian..."
            className="w-full pl-8 pr-3 py-1.5 bg-[#F3F5F4] border border-[#DCE3DE] rounded-md text-[#24332B]"
          />
        </div>

        <select value={filterClass} onChange={e => setFilterClass(e.target.value)} className="w-full sm:w-auto max-w-full min-w-0 px-2.5 py-1.5 bg-[#F3F5F4] border border-[#DCE3DE] rounded-md">
          <option value="all">All Asset Classes</option>
          {ASSET_CLASSES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>

        <select value={filterDocket} onChange={e => setFilterDocket(e.target.value)} className="w-full sm:w-auto max-w-full min-w-0 px-2.5 py-1.5 bg-[#F3F5F4] border border-[#DCE3DE] rounded-md">
          <option value="all">All Dockets</option>
          {dockets.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>

        <select value={filterSubCounty} onChange={e => setFilterSubCounty(e.target.value)} className="w-full sm:w-auto max-w-full min-w-0 px-2.5 py-1.5 bg-[#F3F5F4] border border-[#DCE3DE] rounded-md">
          <option value="all">All Sub-Counties</option>
          {SUB_COUNTIES.map(sc => <option key={sc} value={sc}>{sc}</option>)}
        </select>

        <select value={filterCondition} onChange={e => setFilterCondition(e.target.value)} className="w-full sm:w-auto max-w-full min-w-0 px-2.5 py-1.5 bg-[#F3F5F4] border border-[#DCE3DE] rounded-md">
          <option value="all">Any Condition</option>
          <option value="good">Good</option>
          <option value="fair">Fair</option>
          <option value="poor">Poor</option>
          <option value="critical">Critical</option>
        </select>

        <label className="inline-flex items-center gap-1.5 font-medium text-[#24332B] cursor-pointer">
          <input type="checkbox" checked={dueOnly} onChange={e => setDueOnly(e.target.checked)} />
          <span>Service Due Only</span>
        </label>
      </div>

      {/* Asset Table */}
      <div className="bg-white border border-[#DCE3DE] rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-xs text-[#52665A]">Loading County Asset Register...</div>
        ) : assets.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <Building2 className="w-9 h-9 text-slate-300 mx-auto" />
            <p className="text-sm font-semibold text-[#14532D]">No County Assets Matching Criteria</p>
            <p className="text-xs text-[#52665A] max-w-md mx-auto">
              Register vehicles, equipment, land parcels, buildings, machinery, and ICT assets to maintain valuation, custodian accountability, and scheduled servicing.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#F3F5F4] border-b border-[#DCE3DE] text-[11px] font-bold text-[#52665A] uppercase">
                  <th className="py-3 px-4">Asset ID &amp; Class</th>
                  <th className="py-3 px-4">Asset Description &amp; Serial</th>
                  <th className="py-3 px-4">Docket &amp; Location</th>
                  <th className="py-3 px-4">Custodian</th>
                  <th className="py-3 px-4 text-right">Valuation</th>
                  <th className="py-3 px-4">Condition / Next Service</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {assets.map(a => {
                  const isDisposed = a.disposal_status === 'disposed';
                  const overdueMaint = !isDisposed && a.next_maintenance_date && a.next_maintenance_date <= new Date().toISOString().split('T')[0];
                  return (
                    <tr key={a.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-mono">
                        <div className="font-bold text-[#14532D]">{a.asset_code || a.id.slice(0, 8)}</div>
                        <div className="text-[10px] text-[#52665A] uppercase">{(a.asset_class || a.category).replace(/_/g, ' ')}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[#24332B]">{a.name}</div>
                        <div className="text-[11px] text-[#52665A] font-mono">
                          {a.serial_or_reg_no ? `Reg/SN: ${a.serial_or_reg_no}` : a.description || 'No serial recorded'}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-[#52665A]">
                        <div className="font-medium text-[#24332B]">{a.docket_name || a.docket_id}</div>
                        <div className="text-[11px]">{a.sub_county} · {a.ward}</div>
                      </td>
                      <td className="py-3 px-4 text-[#24332B]">
                        {a.responsible_officer_name || <span className="text-slate-400">Unassigned</span>}
                      </td>
                      <td className="py-3 px-4 text-right font-mono">
                        <div className="font-bold text-[#14532D]">{formatKES(a.current_valuation || 0)}</div>
                        {a.acquisition_date && <div className="text-[10px] text-[#52665A]">Acq {a.acquisition_date}</div>}
                      </td>
                      <td className="py-3 px-4 font-mono">
                        <div className={`text-[11px] font-bold uppercase ${
                          isDisposed
                            ? 'text-slate-500'
                            : a.condition_status === 'critical'
                            ? 'text-rose-700'
                            : a.condition_status === 'fair'
                            ? 'text-amber-700'
                            : 'text-emerald-700'
                        }`}>
                          {isDisposed ? `DISPOSED (${a.disposal_method})` : a.condition_status}
                        </div>
                        {a.next_maintenance_date && !isDisposed && (
                          <div className={`text-[10px] ${overdueMaint ? 'text-rose-700 font-bold' : 'text-[#52665A]'}`}>
                            Service: {a.next_maintenance_date}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {canModify && !isDisposed ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              onClick={() => {
                                setMaintenanceAsset(a);
                                setMaintForm(prev => ({ ...prev, conditionAfter: a.condition_status || 'good' }));
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#F3F5F4] hover:bg-emerald-50 border border-[#DCE3DE] rounded text-[11px] font-semibold text-[#14532D] whitespace-nowrap shrink-0"
                            >
                              <Wrench className="w-3 h-3" /> Service
                            </button>
                            <button
                              onClick={() => setDisposeAsset(a)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded text-[11px] font-semibold text-rose-700 whitespace-nowrap shrink-0"
                            >
                              <Archive className="w-3 h-3" /> Dispose
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400 font-mono">{isDisposed ? 'Archived' : 'Read-only'}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal: Register Asset */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleCreate} className="bg-white rounded-xl border border-[#DCE3DE] max-w-2xl w-full p-5 space-y-4 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-[#14532D]">Register County Asset</h3>
              <button type="button" onClick={() => setShowCreateModal(false)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Asset Name *</label>
                <input required value={createForm.name} onChange={e => setCreateForm({ ...createForm, name: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md" placeholder="e.g. EMC Grader CAT 140K" />
              </div>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Asset Class *</label>
                <select value={createForm.assetClass} onChange={e => setCreateForm({ ...createForm, assetClass: e.target.value as CountyAssetClass })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md">
                  {ASSET_CLASSES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Docket / Department *</label>
                <select required value={createForm.docketId} onChange={e => setCreateForm({ ...createForm, docketId: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md">
                  <option value="">Select Docket</option>
                  {dockets.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Reg Plate / Title Deed / Serial No.</label>
                <input value={createForm.serialOrRegNo} onChange={e => setCreateForm({ ...createForm, serialOrRegNo: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md font-mono" placeholder="e.g. 28CG-001A or LR-ITEN-409" />
              </div>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Sub-County *</label>
                <select
                  value={createForm.subCounty}
                  onChange={e => {
                    const sc = e.target.value;
                    setCreateForm({ ...createForm, subCounty: sc, ward: (WARDS_BY_SC[sc] || ['Kamariny'])[0] });
                  }}
                  className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md"
                >
                  {SUB_COUNTIES.map(sc => <option key={sc} value={sc}>{sc}</option>)}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Ward / Station *</label>
                <select value={createForm.ward} onChange={e => setCreateForm({ ...createForm, ward: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md">
                  {(WARDS_BY_SC[createForm.subCounty] || ['Kamariny']).map(w => <option key={w} value={w}>{w}</option>)}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Responsible Custodian Officer</label>
                <input value={createForm.responsibleOfficerName} onChange={e => setCreateForm({ ...createForm, responsibleOfficerName: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md" placeholder="Officer Full Name" />
              </div>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Condition Status</label>
                <select value={createForm.conditionStatus} onChange={e => setCreateForm({ ...createForm, conditionStatus: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md">
                  <option value="good">Good</option>
                  <option value="fair">Fair</option>
                  <option value="poor">Poor</option>
                  <option value="critical">Critical</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Acquisition Cost (KES)</label>
                <input type="number" min="0" value={createForm.acquisitionCost} onChange={e => setCreateForm({ ...createForm, acquisitionCost: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md font-mono" />
              </div>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Current Valuation (KES)</label>
                <input type="number" min="0" value={createForm.currentValuation} onChange={e => setCreateForm({ ...createForm, currentValuation: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md font-mono" placeholder="Defaults to acquisition cost" />
              </div>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Acquisition Date</label>
                <input type="date" value={createForm.acquisitionDate} onChange={e => setCreateForm({ ...createForm, acquisitionDate: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md" />
              </div>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Next Scheduled Maintenance Date</label>
                <input type="date" value={createForm.nextMaintenanceDate} onChange={e => setCreateForm({ ...createForm, nextMaintenanceDate: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md" />
              </div>
              <div className="md:col-span-2">
                <label className="block font-semibold text-[#24332B] mb-1">Exact Location &amp; Technical Specifications</label>
                <textarea rows={2} value={createForm.description} onChange={e => setCreateForm({ ...createForm, description: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setShowCreateModal(false)} className="px-3 py-1.5 text-xs font-semibold text-slate-600">Cancel</button>
              <button type="submit" className="px-4 py-1.5 bg-[#14532D] text-white rounded-md text-xs font-semibold">Save Asset</button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Log Maintenance */}
      {maintenanceAsset && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleLogMaintenance} className="bg-white rounded-xl border border-[#DCE3DE] max-w-md w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-[#14532D]">Log Maintenance: {maintenanceAsset.asset_code}</h3>
              <button type="button" onClick={() => setMaintenanceAsset(null)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <div className="space-y-3 text-xs">
              <p className="font-semibold text-[#24332B]">{maintenanceAsset.name}</p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#24332B] mb-1">Service Date</label>
                  <input type="date" required value={maintForm.serviceDate} onChange={e => setMaintForm({ ...maintForm, serviceDate: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md" />
                </div>
                <div>
                  <label className="block font-semibold text-[#24332B] mb-1">Maintenance Type</label>
                  <select value={maintForm.maintenanceType} onChange={e => setMaintForm({ ...maintForm, maintenanceType: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md">
                    <option value="preventive">Preventive Servicing</option>
                    <option value="corrective">Corrective Repair</option>
                    <option value="inspection">Statutory Inspection</option>
                    <option value="overhaul">Major Overhaul</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#24332B] mb-1">Cost (KES)</label>
                  <input type="number" min="0" value={maintForm.cost} onChange={e => setMaintForm({ ...maintForm, cost: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md font-mono" />
                </div>
                <div>
                  <label className="block font-semibold text-[#24332B] mb-1">Condition After Service</label>
                  <select value={maintForm.conditionAfter} onChange={e => setMaintForm({ ...maintForm, conditionAfter: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md">
                    <option value="good">Good</option>
                    <option value="fair">Fair</option>
                    <option value="poor">Poor</option>
                    <option value="critical">Critical</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Technician / Authorized Garage *</label>
                <input required value={maintForm.technicianOrVendor} onChange={e => setMaintForm({ ...maintForm, technicianOrVendor: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md" />
              </div>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Next Service Due Date</label>
                <input type="date" value={maintForm.nextDueDate} onChange={e => setMaintForm({ ...maintForm, nextDueDate: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md" />
              </div>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Work Performed &amp; Parts Replaced *</label>
                <textarea required rows={2} value={maintForm.notes} onChange={e => setMaintForm({ ...maintForm, notes: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setMaintenanceAsset(null)} className="px-3 py-1.5 text-xs font-semibold text-slate-600">Cancel</button>
              <button type="submit" className="px-4 py-1.5 bg-[#14532D] text-white rounded-md text-xs font-semibold">Record Service</button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Dispose Asset */}
      {disposeAsset && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleDispose} className="bg-white rounded-xl border border-[#DCE3DE] max-w-md w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-rose-800">Record Asset Disposal ({disposeAsset.asset_code})</h3>
              <button type="button" onClick={() => setDisposeAsset(null)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <div className="space-y-3 text-xs">
              <p className="font-semibold text-[#24332B]">{disposeAsset.name}</p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#24332B] mb-1">Disposal Method *</label>
                  <select value={disposeForm.disposalMethod} onChange={e => setDisposeForm({ ...disposeForm, disposalMethod: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md">
                    <option value="public_auction">Public Auction</option>
                    <option value="tender_sale">Sealed Tender Sale</option>
                    <option value="trade_in">Trade-In</option>
                    <option value="transfer">Inter-Entity Transfer</option>
                    <option value="write_off">Board of Survey Write-Off</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#24332B] mb-1">Disposal Value (KES)</label>
                  <input type="number" min="0" value={disposeForm.disposalValue} onChange={e => setDisposeForm({ ...disposeForm, disposalValue: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md font-mono" />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Disposal Date *</label>
                <input type="date" required value={disposeForm.disposalDate} onChange={e => setDisposeForm({ ...disposeForm, disposalDate: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md" />
              </div>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Board Approval Ref &amp; Notes *</label>
                <textarea required rows={2} value={disposeForm.disposalNotes} onChange={e => setDisposeForm({ ...disposeForm, disposalNotes: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md" placeholder="Board of Survey minute number & buyer details" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setDisposeAsset(null)} className="px-3 py-1.5 text-xs font-semibold text-slate-600">Cancel</button>
              <button type="submit" className="px-4 py-1.5 bg-rose-700 hover:bg-rose-800 text-white rounded-md text-xs font-semibold">Confirm Disposal</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
