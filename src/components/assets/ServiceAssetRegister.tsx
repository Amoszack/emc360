import React, { useState, useEffect } from 'react';
import { api } from '../../lib/api';
import type { ServiceInfrastructureAsset } from '../../types';
import { StatusBadge } from '../common/StatusBadge';
import {
  Building2,
  PlusCircle,
  MapPin,
  Wrench,
  CheckCircle2,
  AlertTriangle,
  X,
  History,
} from 'lucide-react';

interface ServiceAssetRegisterProps {
  docketId: string;
  docketName: string;
  isSuspended?: boolean;
}

export const ServiceAssetRegister: React.FC<ServiceAssetRegisterProps> = ({
  docketId,
  docketName,
  isSuspended = false,
}) => {
  const [assets, setAssets] = useState<ServiceInfrastructureAsset[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [showAddModal, setShowAddModal] = useState(false);
  const [activeAsset, setActiveAsset] = useState<ServiceInfrastructureAsset | null>(null);

  // Form fields
  const [name, setName] = useState('');
  const [category, setCategory] = useState('facility');
  const [description, setDescription] = useState('');
  const [subCounty, setSubCounty] = useState('Keiyo North');
  const [ward, setWard] = useState('Kamariny');
  const [conditionStatus, setConditionStatus] = useState<any>('good');
  const [operationalStatus, setOperationalStatus] = useState<any>('operational');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');

  // Maintenance log modal
  const [maintenanceNote, setMaintenanceNote] = useState('');
  const [newCondition, setNewCondition] = useState('good');
  const [isUpdating, setIsUpdating] = useState(false);

  const wardsBySubCounty: Record<string, string[]> = {
    'Keiyo North': ['Kamariny', 'Tambach', 'Kapchemutwa', 'Emsoo'],
    'Keiyo South': ['Kaptarakwa', 'Chepkorio', 'Soy North', 'Soy South', 'Kabiemit', 'Metkei'],
    'Marakwet East': ['Kapyego', 'Sambirir', 'Endo', 'Embobut/Embolot'],
    'Marakwet West': ['Lelan', 'Sengwer', "Cherang'any/Chebororwa", 'Moiben/Kuserwo', 'Kapsowar', 'Arror'],
  };

  const fetchAssets = async () => {
    try {
      setLoading(true);
      const data = await api.getDocketAssets(docketId);
      setAssets(data);
    } catch (err) {
      console.error('Error fetching assets:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAssets();
  }, [docketId]);

  const handleCreateAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !category) return;

    try {
      await api.createDocketAsset(docketId, {
        name,
        category,
        description,
        subCounty,
        ward,
        conditionStatus,
        operationalStatus,
        latitude: latitude ? Number(latitude) : null,
        longitude: longitude ? Number(longitude) : null,
      });
      setShowAddModal(false);
      setName('');
      setDescription('');
      setErrorMsg(null);
      await fetchAssets();
    } catch (err: any) {
      setErrorMsg(err.message || 'Error adding asset');
    }
  };

  const handleAddMaintenance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAsset || !maintenanceNote.trim()) return;

    try {
      setIsUpdating(true);
      await api.updateDocketAsset(activeAsset.id, {
        conditionStatus: newCondition,
        maintenanceEntry: maintenanceNote.trim(),
      });
      setActiveAsset(null);
      setMaintenanceNote('');
      setErrorMsg(null);
      await fetchAssets();
    } catch (err: any) {
      setErrorMsg(err.message || 'Error updating maintenance log');
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between pb-3 border-b border-slate-200">
        <div className="flex items-center gap-2">
          <Building2 className="w-4 h-4 text-[#0F2444]" />
          <h3 className="text-sm font-bold text-slate-900">Service and Infrastructure Asset Register</h3>
          <span className="text-xs text-slate-400 font-mono">({assets.length} Units Logged)</span>
        </div>

        {!isSuspended && (
          <button
            onClick={() => setShowAddModal(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0F2444] hover:bg-[#183B70] rounded shadow-xs"
          >
            <PlusCircle className="w-3.5 h-3.5" />
            <span>Register New Asset</span>
          </button>
        )}
      </div>

      {errorMsg && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 px-3.5 py-2.5 rounded-lg text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2"><AlertTriangle className="w-4 h-4 shrink-0" /><span>{errorMsg}</span></div>
          <button onClick={() => setErrorMsg(null)}><X className="w-4 h-4" /></button>
        </div>
      )}

      {loading ? (
        <div className="p-8 text-center text-xs text-slate-500 animate-pulse">Loading Assets Directory...</div>
      ) : assets.length === 0 ? (
        <div className="p-8 text-center bg-slate-50 border border-dashed border-slate-200 rounded-lg">
          <Building2 className="w-8 h-8 text-slate-400 mx-auto mb-2" />
          <p className="text-xs font-semibold text-slate-700">No Infrastructure Assets Registered for {docketName}</p>
          <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1">
            Register public facilities, water intakes, clinics, or plant assets to monitor operational conditions and service status.
          </p>
          {!isSuspended && (
            <button
              onClick={() => setShowAddModal(true)}
              className="mt-3 px-3.5 py-1.5 bg-[#0F2444] text-white rounded text-xs font-medium"
            >
              Log First Asset
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {assets.map(a => (
            <div key={a.id} className="bg-white rounded-lg border border-slate-200 p-4 shadow-xs space-y-3 text-xs">
              <div className="flex items-start justify-between">
                <div>
                  <span className="font-mono text-[10px] text-slate-400 font-bold uppercase">{a.asset_code}</span>
                  <h4 className="text-sm font-bold text-slate-900 mt-0.5">{a.name}</h4>
                  <p className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                    <MapPin className="w-3 h-3 text-[#0F2444]" />
                    <span>{a.sub_county} · {a.ward} Ward</span>
                  </p>
                </div>
                <div className="text-right">
                  <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase font-mono ${
                    a.operational_status === 'operational' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                  }`}>
                    {a.operational_status.replace(/_/g, ' ')}
                  </span>
                  <p className="text-[10px] text-slate-400 capitalize mt-1">Condition: {a.condition_status}</p>
                </div>
              </div>

              {a.description && (
                <p className="text-slate-600 bg-slate-50 p-2 rounded border border-slate-100">{a.description}</p>
              )}

              {/* Maintenance history */}
              {a.maintenance_history && a.maintenance_history.length > 0 && (
                <div className="text-[11px] space-y-1">
                  <span className="font-semibold text-slate-700 block">Recent Maintenance Log:</span>
                  <div className="space-y-1">
                    {a.maintenance_history.slice(-2).map((m, idx) => (
                      <div key={idx} className="p-1.5 bg-slate-50 rounded text-slate-600">
                        <span className="font-medium text-slate-800">{new Date(m.date).toLocaleDateString()}</span>: {m.notes}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px]">
                <span className="text-slate-400 capitalize">Category: {a.category.replace(/_/g, ' ')}</span>
                {!isSuspended && (
                  <button
                    onClick={() => {
                      setActiveAsset(a);
                      setNewCondition(a.condition_status);
                    }}
                    className="text-[#0F2444] font-semibold hover:underline flex items-center gap-1"
                  >
                    <Wrench className="w-3 h-3" />
                    <span>Log Maintenance</span>
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add Asset Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl border border-slate-200 w-full max-w-lg p-5 text-xs">
            <h3 className="text-sm font-bold text-slate-900 mb-3">Register Public Infrastructure Asset</h3>
            <form onSubmit={handleCreateAsset} className="space-y-3">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Asset Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Chepkorio Dairy Cold Storage Center"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Category</label>
                  <select
                    value={category}
                    onChange={e => setCategory(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white"
                  >
                    <option value="water_scheme">Water Scheme / Intake</option>
                    <option value="health_dispensary">Health Dispensary / Clinic</option>
                    <option value="road_corridor">Road Corridor / Bridge</option>
                    <option value="market_shed">Modern Market Shed</option>
                    <option value="training_center">Vocational / High Altitude Training</option>
                    <option value="facility">Other County Facility</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Operational State</label>
                  <select
                    value={operationalStatus}
                    onChange={e => setOperationalStatus(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white"
                  >
                    <option value="operational">Fully Operational</option>
                    <option value="partially_operational">Partially Operational</option>
                    <option value="under_maintenance">Under Maintenance</option>
                    <option value="non_functional">Non-Functional</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Sub-County</label>
                  <select
                    value={subCounty}
                    onChange={e => {
                      setSubCounty(e.target.value);
                      const wards = wardsBySubCounty[e.target.value] || [];
                      setWard(wards[0] || '');
                    }}
                    className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white"
                  >
                    <option value="Keiyo North">Keiyo North</option>
                    <option value="Keiyo South">Keiyo South</option>
                    <option value="Marakwet East">Marakwet East</option>
                    <option value="Marakwet West">Marakwet West</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Ward</label>
                  <select
                    value={ward}
                    onChange={e => setWard(e.target.value)}
                    className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white"
                  >
                    {(wardsBySubCounty[subCounty] || []).map(w => (
                      <option key={w} value={w}>{w}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Description</label>
                <textarea
                  rows={2}
                  placeholder="Facility specifications, capacity, beneficiaries..."
                  value={description}
                  onChange={e => setDescription(e.target.value)}
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-3 py-1.5 border border-slate-300 rounded font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 bg-[#0F2444] text-white rounded font-semibold"
                >
                  Register Asset
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Maintenance Modal */}
      {activeAsset && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl border border-slate-200 w-full max-w-md p-5 text-xs">
            <h3 className="text-sm font-bold text-slate-900 mb-1">Record Maintenance Activity</h3>
            <p className="text-slate-500 mb-3">{activeAsset.asset_code} — {activeAsset.name}</p>
            <form onSubmit={handleAddMaintenance} className="space-y-3">
              <div>
                <label className="block font-medium text-slate-700 mb-1">New Condition Status</label>
                <select
                  value={newCondition}
                  onChange={e => setNewCondition(e.target.value)}
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white"
                >
                  <option value="excellent">Excellent</option>
                  <option value="good">Good</option>
                  <option value="fair">Fair (Minor wear)</option>
                  <option value="critical">Critical (Immediate repair)</option>
                  <option value="decommissioned">Decommissioned</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Maintenance & Works Done *</label>
                <textarea
                  rows={3}
                  required
                  placeholder="Specify replacement parts, servicing, or contractor repairs..."
                  value={maintenanceNote}
                  onChange={e => setMaintenanceNote(e.target.value)}
                  className="w-full border border-slate-300 rounded p-2"
                />
              </div>
              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setActiveAsset(null)}
                  className="px-3 py-1.5 border border-slate-300 rounded font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isUpdating}
                  className="px-3.5 py-1.5 bg-[#0F2444] text-white rounded font-semibold"
                >
                  {isUpdating ? 'Saving...' : 'Commit Log'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
