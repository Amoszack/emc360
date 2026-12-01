import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { autoPickCountyLocation } from '../../lib/locationAutoPick';
import type {
  EmergencyIncidentRecord,
  EmergencyResourceRecord,
  EmergencyDispatchRecord,
  EmergencySummary,
} from '../../types';
import {
  AlertTriangle,
  Plus,
  RefreshCw,
  MapPin,
  Package,
  Truck,
  CheckCircle2,
  AlertCircle,
  X,
  Compass,
} from 'lucide-react';

const SUB_COUNTIES = ['Keiyo North', 'Keiyo South', 'Marakwet East', 'Marakwet West'];
const WARDS_BY_SC: Record<string, string[]> = {
  'Keiyo North': ['Kamariny', 'Tambach', 'Kapchemutwa', 'Emsoo'],
  'Keiyo South': ['Kaptarakwa', 'Chepkorio', 'Soy North', 'Soy South', 'Kabiemit', 'Metkei'],
  'Marakwet East': ['Kapyego', 'Sambirir', 'Endo', 'Embobut/Embolot'],
  'Marakwet West': ['Lelan', 'Sengwer', "Cherang'any/Chebororwa", 'Moiben/Kuserwo', 'Kapsowar', 'Arror'],
};

export const EmergencyManagementCenter: React.FC = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<'incidents' | 'resources' | 'dispatches'>('incidents');
  const [summary, setSummary] = useState<EmergencySummary | null>(null);
  const [incidents, setIncidents] = useState<EmergencyIncidentRecord[]>([]);
  const [resources, setResources] = useState<EmergencyResourceRecord[]>([]);
  const [dispatches, setDispatches] = useState<EmergencyDispatchRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Filters
  const [filterStatus, setFilterStatus] = useState('all');
  const [filterSeverity, setFilterSeverity] = useState('all');
  const [filterSubCounty, setFilterSubCounty] = useState('all');

  // Modals
  const [showIncidentModal, setShowIncidentModal] = useState(false);
  const [showResourceModal, setShowResourceModal] = useState(false);
  const [dispatchTargetIncident, setDispatchTargetIncident] = useState<EmergencyIncidentRecord | null>(null);
  const [updateTargetIncident, setUpdateTargetIncident] = useState<EmergencyIncidentRecord | null>(null);

  // Forms
  const [incidentForm, setIncidentForm] = useState({
    title: '',
    category: 'landslide',
    severity: 'high',
    subCounty: 'Marakwet East',
    ward: 'Embobut/Embolot',
    locationName: '',
    latitude: '',
    longitude: '',
    affectedHouseholds: '0',
    immediateNeeds: '',
    commanderName: user?.full_name || '',
  });

  const [resourceForm, setResourceForm] = useState({
    name: '',
    resourceType: 'ambulance',
    quantityTotal: '1',
    unit: 'units',
    depotLocation: 'Iten County Referral Depot',
  });

  const [dispatchForm, setDispatchForm] = useState({
    resourceId: '',
    quantityAllocated: '1',
    dispatchedToOfficer: '',
    notes: '',
  });

  const [updateForm, setUpdateForm] = useState({
    status: 'responding',
    severity: 'high',
    commanderName: '',
    resolutionNotes: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [sum, incList, resList, dispList] = await Promise.all([
        api.getEmergencySummary(),
        api.getEmergencyIncidents({
          status: filterStatus,
          severity: filterSeverity,
          subCounty: filterSubCounty,
        }),
        api.getEmergencyResources(),
        api.getEmergencyDispatches(),
      ]);
      setSummary(sum);
      setIncidents(incList);
      setResources(resList);
      setDispatches(dispList);
    } catch (err: any) {
      setError(err.message || 'Failed to load disaster and emergency command data.');
    } finally {
      setLoading(false);
    }
  }, [filterStatus, filterSeverity, filterSubCounty]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const canModify = user?.role !== 'auditor';

  const captureBrowserGps = async () => {
    setError(null);
    const picked = await autoPickCountyLocation({
      preferredSubCounty: incidentForm.subCounty,
      preferredWard: incidentForm.ward,
    });
    setIncidentForm(prev => ({
      ...prev,
      latitude: picked.lat.toFixed(6),
      longitude: picked.lng.toFixed(6),
      subCounty: picked.usedFallback ? prev.subCounty : picked.subCounty,
      ward: picked.usedFallback ? prev.ward : picked.ward,
      locationName: prev.locationName.trim() ? prev.locationName : picked.amenityName,
    }));
    setNotice(picked.notice);
  };

  const handleReportIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await api.createEmergencyIncident({
        ...incidentForm,
        latitude: incidentForm.latitude ? Number(incidentForm.latitude) : undefined,
        longitude: incidentForm.longitude ? Number(incidentForm.longitude) : undefined,
        affectedHouseholds: Number(incidentForm.affectedHouseholds) || 0,
      });
      setShowIncidentModal(false);
      setIncidentForm({
        title: '',
        category: 'landslide',
        severity: 'high',
        subCounty: 'Marakwet East',
        ward: 'Embobut/Embolot',
        locationName: '',
        latitude: '',
        longitude: '',
        affectedHouseholds: '0',
        immediateNeeds: '',
        commanderName: user?.full_name || '',
      });
      setNotice('Emergency incident logged and response commanders notified.');
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to report emergency incident.');
    }
  };

  const handleCreateResource = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await api.createEmergencyResource({
        ...resourceForm,
        quantityTotal: Number(resourceForm.quantityTotal) || 1,
      });
      setShowResourceModal(false);
      setResourceForm({
        name: '',
        resourceType: 'ambulance',
        quantityTotal: '1',
        unit: 'units',
        depotLocation: 'Iten County Referral Depot',
      });
      setNotice('Emergency response resource added to county inventory.');
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to register emergency resource.');
    }
  };

  const handleDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dispatchTargetIncident || !dispatchForm.resourceId) return;
    setError(null);
    try {
      await api.dispatchEmergencyResource({
        incidentId: dispatchTargetIncident.id,
        resourceId: dispatchForm.resourceId,
        quantityAllocated: Number(dispatchForm.quantityAllocated) || 1,
        dispatchedToOfficer: dispatchForm.dispatchedToOfficer,
        notes: dispatchForm.notes || undefined,
      });
      setDispatchTargetIncident(null);
      setDispatchForm({ resourceId: '', quantityAllocated: '1', dispatchedToOfficer: '', notes: '' });
      setNotice('Emergency resource dispatched and stock updated.');
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to dispatch resource.');
    }
  };

  const handleUpdateIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!updateTargetIncident) return;
    setError(null);
    try {
      await api.updateEmergencyIncident(updateTargetIncident.id, updateForm);
      setUpdateTargetIncident(null);
      setNotice('Incident command status updated.');
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to update incident status.');
    }
  };

  const handleReturnDispatch = async (dispatchId: string, consumed: boolean) => {
    setError(null);
    try {
      await api.returnEmergencyResource(dispatchId, consumed);
      setNotice(consumed ? 'Dispatch marked consumed.' : 'Resource returned to county depot stock.');
      await loadData();
    } catch (err: any) {
      setError(err.message || 'Failed to update dispatch return status.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-[#DCE3DE] rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-bold text-[#14532D] flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-[#D4A72C]" />
            <span>Disaster &amp; Emergency Operations Command</span>
          </h1>
          <p className="text-xs text-[#52665A] mt-0.5">
            Incident reporting, Kerio Valley &amp; highlands hazard GPS mapping, resource depot inventory, and response dispatch tracking.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button onClick={loadData} className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#F3F5F4] hover:bg-slate-200 border border-[#DCE3DE] rounded-md text-xs font-semibold text-[#24332B] whitespace-nowrap shrink-0">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          {canModify && (
            <>
              <button onClick={() => setShowResourceModal(true)} className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-50 border border-[#DCE3DE] text-[#14532D] rounded-md text-xs font-semibold whitespace-nowrap shrink-0">
                <Package className="w-3.5 h-3.5" />
                <span>Add Depot Resource</span>
              </button>
              <button onClick={() => setShowIncidentModal(true)} className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-rose-700 hover:bg-rose-800 text-white rounded-md text-xs font-semibold whitespace-nowrap shrink-0">
                <Plus className="w-3.5 h-3.5" />
                <span>Report Emergency Incident</span>
              </button>
            </>
          )}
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

      {/* KPIs */}
      <div className="grid grid-cols-1 min-[380px]:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white border border-[#DCE3DE] rounded-xl p-4">
          <p className="text-[11px] font-bold text-[#52665A] uppercase">Open Incidents</p>
          <p className={`text-2xl font-bold mt-1 font-mono tabular-nums ${(summary?.openIncidents ?? 0) > 0 ? 'text-rose-700' : 'text-[#14532D]'}`}>{summary?.openIncidents ?? 0}</p>
          <p className="text-[11px] text-[#52665A] mt-0.5">{summary?.totalIncidents ?? 0} total logged</p>
        </div>
        <div className="bg-white border border-[#DCE3DE] rounded-xl p-4">
          <p className="text-[11px] font-bold text-[#52665A] uppercase">Critical Active</p>
          <p className={`text-2xl font-bold mt-1 font-mono tabular-nums ${(summary?.criticalActive ?? 0) > 0 ? 'text-rose-700' : 'text-slate-600'}`}>{summary?.criticalActive ?? 0}</p>
          <p className="text-[11px] text-[#52665A] mt-0.5">Immediate command alert</p>
        </div>
        <div className="bg-white border border-[#DCE3DE] rounded-xl p-4">
          <p className="text-[11px] font-bold text-[#52665A] uppercase">Affected Households</p>
          <p className="text-2xl font-bold text-[#14532D] mt-1 font-mono tabular-nums">{(summary?.totalAffectedHouseholds ?? 0).toLocaleString()}</p>
          <p className="text-[11px] text-[#52665A] mt-0.5">Active humanitarian count</p>
        </div>
        <div className="bg-white border border-[#DCE3DE] rounded-xl p-4">
          <p className="text-[11px] font-bold text-[#52665A] uppercase">Resolved Cases</p>
          <p className="text-2xl font-bold text-emerald-700 mt-1 font-mono tabular-nums">{summary?.resolvedIncidents ?? 0}</p>
          <p className="text-[11px] text-[#52665A] mt-0.5">Verified incident closures</p>
        </div>
        <div className="bg-white border border-[#DCE3DE] rounded-xl p-4">
          <p className="text-[11px] font-bold text-[#52665A] uppercase">Available Resource Units</p>
          <p className="text-2xl font-bold text-[#14532D] mt-1 font-mono tabular-nums">{summary?.availableResourceUnits ?? 0}</p>
          <p className="text-[11px] text-[#52665A] mt-0.5">Across {summary?.totalResources ?? 0} depot assets</p>
        </div>
      </div>

      {/* Main Workspace Tabs */}
      <div className="bg-white border border-[#DCE3DE] rounded-xl overflow-hidden">
        <div className="border-b border-[#DCE3DE] bg-[#F3F5F4] px-3 sm:px-4 flex flex-wrap gap-1">
          {[
            { id: 'incidents', label: `Active Incident Command (${incidents.length})`, icon: AlertTriangle },
            { id: 'resources', label: `County Emergency Resources (${resources.length})`, icon: Package },
            { id: 'dispatches', label: `Field Dispatches (${dispatches.length})`, icon: Truck },
          ].map(t => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setActiveTab(t.id as any)}
                className={`inline-flex items-center gap-2 px-3 sm:px-4 py-2.5 sm:py-3 text-xs font-semibold border-b-2 transition-colors max-w-full whitespace-normal text-left sm:whitespace-nowrap ${
                  active ? 'border-[#14532D] text-[#14532D] bg-white' : 'border-transparent text-[#52665A] hover:text-[#14532D]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <div className="p-5">
          {activeTab === 'incidents' && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2 text-xs">
                <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)} className="px-2.5 py-1.5 bg-[#F3F5F4] border border-[#DCE3DE] rounded-md">
                  <option value="all">All Statuses</option>
                  <option value="reported">Reported</option>
                  <option value="responding">Responding</option>
                  <option value="contained">Contained</option>
                  <option value="resolved">Resolved</option>
                  <option value="closed">Closed</option>
                </select>
                <select value={filterSeverity} onChange={e => setFilterSeverity(e.target.value)} className="px-2.5 py-1.5 bg-[#F3F5F4] border border-[#DCE3DE] rounded-md">
                  <option value="all">All Severities</option>
                  <option value="critical">Critical</option>
                  <option value="high">High</option>
                  <option value="moderate">Moderate</option>
                  <option value="low">Low</option>
                </select>
                <select value={filterSubCounty} onChange={e => setFilterSubCounty(e.target.value)} className="px-2.5 py-1.5 bg-[#F3F5F4] border border-[#DCE3DE] rounded-md">
                  <option value="all">All Sub-Counties</option>
                  {SUB_COUNTIES.map(sc => <option key={sc} value={sc}>{sc}</option>)}
                </select>
              </div>

              {incidents.length === 0 ? (
                <div className="py-12 text-center space-y-2">
                  <AlertTriangle className="w-9 h-9 text-slate-300 mx-auto" />
                  <p className="text-sm font-semibold text-[#14532D]">No Emergency Incidents Recorded</p>
                  <p className="text-xs text-[#52665A]">Report flooding, landslides, road collapses, or disease outbreaks with exact ward and GPS coordinates.</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-[11px] font-bold text-[#52665A] uppercase">
                        <th className="py-2.5 px-3">Ref &amp; Category</th>
                        <th className="py-2.5 px-3">Incident &amp; Location</th>
                        <th className="py-2.5 px-3">GPS / Households</th>
                        <th className="py-2.5 px-3">Commander &amp; Status</th>
                        <th className="py-2.5 px-3 text-right">Response Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 tabular-nums">
                      {incidents.map(inc => (
                        <tr key={inc.id} className="hover:bg-slate-50">
                          <td className="py-3 px-3 font-mono">
                            <div className="font-bold text-[#14532D]">{inc.incident_code}</div>
                            <div className="text-[10px] uppercase text-[#52665A]">{inc.category.replace(/_/g, ' ')}</div>
                          </td>
                          <td className="py-3 px-3">
                            <div className="font-semibold text-[#24332B]">{inc.title}</div>
                            <div className="text-[11px] text-[#52665A]">
                              {inc.location_name} · {inc.ward}, {inc.sub_county}
                            </div>
                            {inc.immediate_needs && (
                              <div className="text-[11px] text-amber-800 mt-0.5">Needs: {inc.immediate_needs}</div>
                            )}
                          </td>
                          <td className="py-3 px-3 font-mono text-[11px]">
                            <div>
                              {inc.latitude !== null && inc.longitude !== null
                                ? `${inc.latitude.toFixed(4)}, ${inc.longitude.toFixed(4)}`
                                : 'No GPS pin'}
                            </div>
                            <div className="text-[#52665A]">{inc.affected_households} households</div>
                          </td>
                          <td className="py-3 px-3">
                            <div className={`font-mono text-[11px] font-bold uppercase ${
                              inc.severity === 'critical' ? 'text-rose-700' : inc.severity === 'high' ? 'text-amber-700' : 'text-[#14532D]'
                            }`}>
                              {inc.severity} · {inc.status}
                            </div>
                            <div className="text-[11px] text-[#52665A]">IC: {inc.commander_name || 'Unassigned'}</div>
                          </td>
                          <td className="py-3 px-3 text-right">
                            {canModify && (
                              <div className="inline-flex items-center gap-1.5">
                                {inc.status !== 'closed' && inc.status !== 'resolved' && (
                                  <button
                                    onClick={() => {
                                      setDispatchTargetIncident(inc);
                                      setDispatchForm({
                                        resourceId: resources.find(r => r.quantity_available > 0)?.id || '',
                                        quantityAllocated: '1',
                                        dispatchedToOfficer: inc.commander_name || '',
                                        notes: '',
                                      });
                                    }}
                                    className="px-2.5 py-1 bg-[#14532D] hover:bg-emerald-900 text-white rounded text-[11px] font-semibold whitespace-nowrap shrink-0"
                                  >
                                    Dispatch Resource
                                  </button>
                                )}
                                <button
                                  onClick={() => {
                                    setUpdateTargetIncident(inc);
                                    setUpdateForm({
                                      status: inc.status,
                                      severity: inc.severity,
                                      commanderName: inc.commander_name || '',
                                      resolutionNotes: inc.resolution_notes || '',
                                    });
                                  }}
                                  className="px-2.5 py-1 bg-[#F3F5F4] hover:bg-slate-200 border border-[#DCE3DE] rounded text-[11px] font-semibold text-[#24332B] whitespace-nowrap shrink-0"
                                >
                                  Command Update
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {activeTab === 'resources' && (
            resources.length === 0 ? (
              <div className="py-12 text-center text-xs text-[#52665A]">
                No emergency response resources registered in county depots yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] font-bold text-[#52665A] uppercase">
                      <th className="py-2.5 px-3">Code</th>
                      <th className="py-2.5 px-3">Resource &amp; Type</th>
                      <th className="py-2.5 px-3">Depot Location</th>
                      <th className="py-2.5 px-3 text-right">Available / Total</th>
                      <th className="py-2.5 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {resources.map(r => (
                      <tr key={r.id} className="hover:bg-slate-50">
                        <td className="py-3 px-3 font-mono font-bold text-[#14532D]">{r.resource_code}</td>
                        <td className="py-3 px-3">
                          <div className="font-semibold text-[#24332B]">{r.name}</div>
                          <div className="text-[11px] text-[#52665A] uppercase">{r.resource_type.replace(/_/g, ' ')}</div>
                        </td>
                        <td className="py-3 px-3 text-[#52665A]">{r.depot_location}</td>
                        <td className="py-3 px-3 text-right font-mono font-bold text-[#14532D]">
                          {r.quantity_available} / {r.quantity_total} {r.unit}
                        </td>
                        <td className="py-3 px-3 font-mono text-[11px] uppercase font-bold text-emerald-700">{r.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          )}

          {activeTab === 'dispatches' && (
            dispatches.length === 0 ? (
              <div className="py-12 text-center text-xs text-[#52665A]">
                No emergency resource dispatches recorded yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] font-bold text-[#52665A] uppercase">
                      <th className="py-2.5 px-3">Incident</th>
                      <th className="py-2.5 px-3">Resource Dispatched</th>
                      <th className="py-2.5 px-3 text-right">Qty</th>
                      <th className="py-2.5 px-3">Field Officer</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {dispatches.map(d => (
                      <tr key={d.id} className="hover:bg-slate-50">
                        <td className="py-3 px-3">
                          <div className="font-mono font-bold text-[#14532D]">{d.incident_code || d.incident_id}</div>
                          <div className="text-[11px] text-[#52665A]">{d.incident_title}</div>
                        </td>
                        <td className="py-3 px-3 font-semibold text-[#24332B]">{d.resource_name || d.resource_id}</td>
                        <td className="py-3 px-3 text-right font-mono font-bold">{d.quantity_allocated}</td>
                        <td className="py-3 px-3 text-[#52665A]">{d.dispatched_to_officer}</td>
                        <td className="py-3 px-3 font-mono text-[11px] uppercase font-bold text-[#14532D]">{d.status}</td>
                        <td className="py-3 px-3 text-right">
                          {canModify && !['returned', 'consumed'].includes(d.status) && (
                            <div className="inline-flex gap-1.5">
                              <button onClick={() => handleReturnDispatch(d.id, false)} className="px-2 py-1 bg-[#F3F5F4] hover:bg-emerald-50 border border-[#DCE3DE] rounded text-[11px] font-semibold text-[#14532D]">
                                Return to Depot
                              </button>
                              <button onClick={() => handleReturnDispatch(d.id, true)} className="px-2 py-1 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded text-[11px] font-semibold text-amber-800">
                                Mark Consumed
                              </button>
                            </div>
                          )}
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

      {/* Modal: Report Emergency Incident */}
      {showIncidentModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleReportIncident} className="bg-white rounded-xl border border-[#DCE3DE] max-w-xl w-full p-5 space-y-4 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-rose-800">Report County Emergency Incident</h3>
              <button type="button" onClick={() => setShowIncidentModal(false)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="md:col-span-2">
                <label className="block font-semibold text-[#24332B] mb-1">Incident Title *</label>
                <input required value={incidentForm.title} onChange={e => setIncidentForm({ ...incidentForm, title: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md" placeholder="e.g. Chesongoch Escarpment Mudslide Road Blockage" />
              </div>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Hazard Category *</label>
                <select value={incidentForm.category} onChange={e => setIncidentForm({ ...incidentForm, category: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md">
                  <option value="landslide">Landslide / Mudslide</option>
                  <option value="flooding">Flash Flooding</option>
                  <option value="road_collapse">Road / Bridge Collapse</option>
                  <option value="drought">Drought / Water Stress</option>
                  <option value="disease_outbreak">Disease Outbreak</option>
                  <option value="fire">Fire Outbreak</option>
                  <option value="other">Other Emergency</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Severity Level *</label>
                <select value={incidentForm.severity} onChange={e => setIncidentForm({ ...incidentForm, severity: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md">
                  <option value="critical">Critical</option>
                  <option value="high">High</option>
                  <option value="moderate">Moderate</option>
                  <option value="low">Low</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Sub-County *</label>
                <select
                  value={incidentForm.subCounty}
                  onChange={e => {
                    const sc = e.target.value;
                    setIncidentForm({ ...incidentForm, subCounty: sc, ward: (WARDS_BY_SC[sc] || ['Kamariny'])[0] });
                  }}
                  className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md"
                >
                  {SUB_COUNTIES.map(sc => <option key={sc} value={sc}>{sc}</option>)}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Ward *</label>
                <select value={incidentForm.ward} onChange={e => setIncidentForm({ ...incidentForm, ward: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md">
                  {(WARDS_BY_SC[incidentForm.subCounty] || ['Kamariny']).map(w => <option key={w} value={w}>{w}</option>)}
                </select>
              </div>
              <div className="md:col-span-2">
                <label className="block font-semibold text-[#24332B] mb-1">Specific Location / Village / Landmark *</label>
                <input required value={incidentForm.locationName} onChange={e => setIncidentForm({ ...incidentForm, locationName: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md" />
              </div>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Latitude (EMC: 0.15 .. 1.45)</label>
                <input type="number" step="any" value={incidentForm.latitude} onChange={e => setIncidentForm({ ...incidentForm, latitude: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md font-mono" placeholder="e.g. 0.6720" />
              </div>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Longitude (EMC: 35.20 .. 35.85)</label>
                <div className="flex gap-1.5">
                  <input type="number" step="any" value={incidentForm.longitude} onChange={e => setIncidentForm({ ...incidentForm, longitude: e.target.value })} className="flex-1 px-3 py-2 border border-[#DCE3DE] rounded-md font-mono" placeholder="e.g. 35.5080" />
                  <button type="button" onClick={captureBrowserGps} className="px-2.5 py-2 bg-[#F3F5F4] border border-[#DCE3DE] rounded-md text-[#14532D] font-semibold flex items-center gap-1 whitespace-nowrap">
                    <Compass className="w-3.5 h-3.5" /> GPS
                  </button>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Affected Households</label>
                <input type="number" min="0" value={incidentForm.affectedHouseholds} onChange={e => setIncidentForm({ ...incidentForm, affectedHouseholds: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md font-mono" />
              </div>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Incident Commander</label>
                <input value={incidentForm.commanderName} onChange={e => setIncidentForm({ ...incidentForm, commanderName: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md" />
              </div>
              <div className="md:col-span-2">
                <label className="block font-semibold text-[#24332B] mb-1">Immediate Relief &amp; Engineering Needs</label>
                <textarea rows={2} value={incidentForm.immediateNeeds} onChange={e => setIncidentForm({ ...incidentForm, immediateNeeds: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setShowIncidentModal(false)} className="px-3 py-1.5 text-xs font-semibold text-slate-600">Cancel</button>
              <button type="submit" className="px-4 py-1.5 bg-rose-700 text-white rounded-md text-xs font-semibold">Log Incident</button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Add Emergency Resource */}
      {showResourceModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleCreateResource} className="bg-white rounded-xl border border-[#DCE3DE] max-w-md w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-[#14532D]">Add Emergency Depot Resource</h3>
              <button type="button" onClick={() => setShowResourceModal(false)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Resource Name *</label>
                <input required value={resourceForm.name} onChange={e => setResourceForm({ ...resourceForm, name: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md" placeholder="e.g. Iten ALS Ambulance 01" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#24332B] mb-1">Resource Type *</label>
                  <select value={resourceForm.resourceType} onChange={e => setResourceForm({ ...resourceForm, resourceType: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md">
                    <option value="ambulance">Ambulance</option>
                    <option value="fire_engine">Fire Engine</option>
                    <option value="excavator">Excavator / Loader</option>
                    <option value="water_bowser">Water Bowser</option>
                    <option value="medical_kit">Emergency Medical Kits</option>
                    <option value="relief_food">Relief Food Stock</option>
                    <option value="tent">Shelter Tents</option>
                    <option value="personnel_team">Rapid Response Team</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#24332B] mb-1">Quantity &amp; Unit</label>
                  <div className="flex gap-1.5">
                    <input type="number" min="1" required value={resourceForm.quantityTotal} onChange={e => setResourceForm({ ...resourceForm, quantityTotal: e.target.value })} className="w-20 px-2.5 py-2 border border-[#DCE3DE] rounded-md font-mono" />
                    <input value={resourceForm.unit} onChange={e => setResourceForm({ ...resourceForm, unit: e.target.value })} className="flex-1 px-2.5 py-2 border border-[#DCE3DE] rounded-md" />
                  </div>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Depot Location *</label>
                <input required value={resourceForm.depotLocation} onChange={e => setResourceForm({ ...resourceForm, depotLocation: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setShowResourceModal(false)} className="px-3 py-1.5 text-xs font-semibold text-slate-600">Cancel</button>
              <button type="submit" className="px-4 py-1.5 bg-[#14532D] text-white rounded-md text-xs font-semibold">Add Resource</button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Dispatch Resource */}
      {dispatchTargetIncident && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleDispatch} className="bg-white rounded-xl border border-[#DCE3DE] max-w-md w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-[#14532D]">Dispatch Resource to {dispatchTargetIncident.incident_code}</h3>
              <button type="button" onClick={() => setDispatchTargetIncident(null)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Select Depot Resource *</label>
                <select required value={dispatchForm.resourceId} onChange={e => setDispatchForm({ ...dispatchForm, resourceId: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md">
                  <option value="">Select Resource</option>
                  {resources.filter(r => r.quantity_available > 0).map(r => (
                    <option key={r.id} value={r.id}>{r.name} ({r.quantity_available} {r.unit} available)</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#24332B] mb-1">Quantity Allocated *</label>
                  <input type="number" min="1" required value={dispatchForm.quantityAllocated} onChange={e => setDispatchForm({ ...dispatchForm, quantityAllocated: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md font-mono" />
                </div>
                <div>
                  <label className="block font-semibold text-[#24332B] mb-1">Receiving Officer *</label>
                  <input required value={dispatchForm.dispatchedToOfficer} onChange={e => setDispatchForm({ ...dispatchForm, dispatchedToOfficer: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md" />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Dispatch Instructions</label>
                <textarea rows={2} value={dispatchForm.notes} onChange={e => setDispatchForm({ ...dispatchForm, notes: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setDispatchTargetIncident(null)} className="px-3 py-1.5 text-xs font-semibold text-slate-600">Cancel</button>
              <button type="submit" className="px-4 py-1.5 bg-[#14532D] text-white rounded-md text-xs font-semibold">Confirm Dispatch</button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Command Update */}
      {updateTargetIncident && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleUpdateIncident} className="bg-white rounded-xl border border-[#DCE3DE] max-w-md w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-[#14532D]">Update Incident {updateTargetIncident.incident_code}</h3>
              <button type="button" onClick={() => setUpdateTargetIncident(null)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#24332B] mb-1">Response Status</label>
                  <select value={updateForm.status} onChange={e => setUpdateForm({ ...updateForm, status: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md">
                    <option value="reported">Reported</option>
                    <option value="responding">Responding</option>
                    <option value="contained">Contained</option>
                    <option value="resolved">Resolved</option>
                    <option value="closed">Closed</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#24332B] mb-1">Severity</label>
                  <select value={updateForm.severity} onChange={e => setUpdateForm({ ...updateForm, severity: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md">
                    <option value="critical">Critical</option>
                    <option value="high">High</option>
                    <option value="moderate">Moderate</option>
                    <option value="low">Low</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Incident Commander</label>
                <input value={updateForm.commanderName} onChange={e => setUpdateForm({ ...updateForm, commanderName: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md" />
              </div>
              <div>
                <label className="block font-semibold text-[#24332B] mb-1">Situation Report / Resolution Notes</label>
                <textarea rows={3} value={updateForm.resolutionNotes} onChange={e => setUpdateForm({ ...updateForm, resolutionNotes: e.target.value })} className="w-full px-3 py-2 border border-[#DCE3DE] rounded-md" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setUpdateTargetIncident(null)} className="px-3 py-1.5 text-xs font-semibold text-slate-600">Cancel</button>
              <button type="submit" className="px-4 py-1.5 bg-[#14532D] text-white rounded-md text-xs font-semibold">Save Update</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
