import React, { useState, useEffect } from 'react';
import { api } from '../../lib/api';
import type { Project } from '../../types';
import { StatusBadge } from '../common/StatusBadge';
import { EmptyState } from '../common/EmptyState';
import { Truck, Navigation, Hammer, Wrench, ShieldCheck, CheckCircle2 } from 'lucide-react';

export const RoadsManagement: React.FC = () => {
  const [roadProjects, setRoadProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.getProjects({ docketId: 'roads-public-works' }).then(data => {
      setRoadProjects(data);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, []);

  const machineryFleet = [
    { model: 'CAT 140K Motor Grader #01', plate: '28 CG 014A', status: 'Active (Keiyo South Routine Maintenance)', operator: 'David Kimutai' },
    { model: 'CAT 140K Motor Grader #02', plate: '28 CG 015A', status: 'Active (Marakwet Escarpment Clearing)', operator: 'Ezekiel Cheruiyot' },
    { model: 'Komatsu D65 Crawler Dozer', plate: '28 CG 022B', status: 'Deployed (Opening New Escarpment Track)', operator: 'Sammy Kiprop' },
    { model: 'Hamm 3411 Vibratory Soil Compactor', plate: '28 CG 031A', status: 'Active (Tambach Drainage Sub-base)', operator: 'Patrick Koech' },
    { model: 'Isuzu FVR 15-Ton Tipper Fleet (x4)', plate: '28 CG 041-044', status: 'Active (Gravel Haulage)', operator: 'Transport Pool' },
  ];

  const formatKES = (val: number) => `KES ${Number(val || 0).toLocaleString()}`;

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-lg border border-slate-200 p-5 shadow-xs">
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-bold text-[#C5A059] uppercase tracking-wider">
            Infrastructure Engineering
          </span>
          <span className="text-slate-300">·</span>
          <span className="text-xs text-slate-500 font-mono">Roads & Public Works Docket</span>
        </div>
        <h1 className="text-xl font-bold text-[#0F2444] tracking-tight mt-0.5">
          Roads & Public Works Directorate
        </h1>
        <p className="text-xs text-slate-500 mt-1 max-w-2xl leading-relaxed">
          Escarpment cut-off corridors, grading and gravelling schedules, culvert drainage networks, pedestrian footbridges, and county mechanical plant inventory.
        </p>
      </div>

      {/* Heavy Machinery Fleet */}
      <div className="bg-white rounded-lg border border-slate-200 p-5 shadow-xs space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <Truck className="w-4 h-4 text-[#0F2444]" />
            <h3 className="text-sm font-bold text-slate-900">County Plant & Machinery Fleet Register</h3>
          </div>
          <span className="text-xs text-slate-500 font-mono">5 Operational Heavy Units</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
          {machineryFleet.map((m, idx) => (
            <div key={idx} className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <span className="font-bold text-slate-900 min-w-0 flex-1">{m.model}</span>
                <span className="font-mono text-[11px] bg-slate-200 px-1.5 py-0.5 rounded text-slate-700 shrink-0">
                  {m.plate}
                </span>
              </div>
              <p className="text-[11px] text-emerald-700 flex items-start gap-1 font-medium">
                <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0 mt-0.5" />
                <span>{m.status}</span>
              </p>
              <p className="text-[10px] text-slate-400">Assigned Operator: {m.operator}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Roads Projects in Registry */}
      <div className="bg-white rounded-lg border border-slate-200 p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <h3 className="text-sm font-bold text-slate-900">Road Infrastructure Projects</h3>
          <span className="text-xs text-slate-500 font-mono">{roadProjects.length} Projects</span>
        </div>

        {loading ? (
          <div className="p-8 text-center text-xs text-slate-500 animate-pulse">Loading Road Works...</div>
        ) : roadProjects.length === 0 ? (
          <EmptyState
            title="No Road Works Registered"
            description="No road engineering or public works projects are recorded in the system yet. Register projects under the Development Projects module."
            icon={Truck}
          />
        ) : (
          <div className="divide-y divide-slate-100">
            {roadProjects.map(p => (
              <div key={p.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="min-w-0 flex-1">
                  <span className="font-mono text-[10px] text-slate-500 font-bold">{p.project_code}</span>
                  <p className="font-bold text-slate-900 mt-0.5 break-words">{p.title}</p>
                  <p className="text-[11px] text-slate-500">{p.sub_county} · {p.ward} Ward</p>
                </div>
                <div className="text-left sm:text-right shrink-0">
                  <p className="font-mono font-bold text-slate-900">{formatKES(p.budget_allocated)}</p>
                  <div className="mt-1">
                    <StatusBadge status={p.status} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
