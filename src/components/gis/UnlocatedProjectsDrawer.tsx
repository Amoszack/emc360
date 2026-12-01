import React, { useState, useEffect } from 'react';
import { api } from '../../lib/api';
import {
  MapPin,
  AlertTriangle,
  Search,
  Navigation,
  X,
  ExternalLink,
  ShieldAlert,
} from 'lucide-react';

interface UnlocatedProjectsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onPinProject: (project: any) => void;
}

export const UnlocatedProjectsDrawer: React.FC<UnlocatedProjectsDrawerProps> = ({
  isOpen,
  onClose,
  onPinProject,
}) => {
  const [projects, setProjects] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedSubCounty, setSelectedSubCounty] = useState('all');

  const fetchUnlocated = async () => {
    try {
      setLoading(true);
      const res = await api.getUnlocatedProjects({
        subCounty: selectedSubCounty !== 'all' ? selectedSubCounty : undefined,
      });
      setProjects(res.records || []);
    } catch (err) {
      console.error('Error fetching unlocated projects:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchUnlocated();
    }
  }, [isOpen, selectedSubCounty]);

  if (!isOpen) return null;

  const filtered = projects.filter(p => {
    if (!search.trim()) return true;
    const term = search.toLowerCase();
    return (
      p.title.toLowerCase().includes(term) ||
      p.project_code.toLowerCase().includes(term) ||
      p.ward.toLowerCase().includes(term)
    );
  });

  const formatKES = (val: number) => {
    if (val >= 1_000_000) return `KES ${(val / 1_000_000).toFixed(1)}M`;
    return `KES ${val.toLocaleString()}`;
  };

  return (
    <div className="fixed inset-y-0 right-0 z-50 w-full sm:w-96 bg-white shadow-2xl border-l border-slate-200 flex flex-col overflow-hidden text-xs">
      {/* Header */}
      <div className="p-4 bg-[#0F2444] text-white flex items-center justify-between">
        <div>
          <h3 className="font-bold text-sm flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 text-[#C5A059]" />
            <span>Unlocated Capital Projects</span>
          </h3>
          <p className="text-[11px] text-slate-300">
            {projects.length} project{projects.length === 1 ? '' : 's'} awaiting verified coordinates
          </p>
        </div>
        <button onClick={onClose} className="text-slate-300 hover:text-white p-1 rounded">
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Filter / Search Bar */}
      <div className="p-3 bg-slate-50 border-b border-slate-200 space-y-2">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
          <input
            type="text"
            placeholder="Search code, title, ward..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full pl-8 pr-2.5 py-1.5 border border-slate-300 rounded text-xs bg-white focus:outline-hidden"
          />
        </div>

        <select
          value={selectedSubCounty}
          onChange={e => setSelectedSubCounty(e.target.value)}
          className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs bg-white"
        >
          <option value="all">All Sub-Counties</option>
          <option value="Keiyo North">Keiyo North</option>
          <option value="Keiyo South">Keiyo South</option>
          <option value="Marakwet East">Marakwet East</option>
          <option value="Marakwet West">Marakwet West</option>
        </select>
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto divide-y divide-slate-100 p-3 space-y-2">
        {loading ? (
          <div className="text-center py-8 text-slate-400 animate-pulse">
            Inspecting spatial ledger...
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-12 text-slate-400">
            <ShieldAlert className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
            <p className="font-bold text-slate-700">All Projects Georeferenced</p>
            <p className="text-[11px] text-slate-400 mt-1">
              Zero unlocated capital investments match the active filter.
            </p>
          </div>
        ) : (
          filtered.map(p => (
            <div
              key={p.id}
              className="p-3 bg-white rounded-lg border border-slate-200 space-y-2 shadow-xs"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] font-bold text-slate-500">{p.project_code}</span>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 font-semibold">
                  Unlocated
                </span>
              </div>

              <div>
                <h4 className="font-semibold text-slate-800 text-xs">{p.title}</h4>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {p.sub_county} · {p.ward} Ward · <strong className="text-[#0F2444]">{p.docket_abbreviation}</strong>
                </p>
              </div>

              <div className="flex items-center justify-between text-[11px] text-slate-600 pt-1 border-t border-slate-100">
                <span className="font-mono font-semibold">{formatKES(p.budget_allocated)}</span>
                <button
                  onClick={() => onPinProject(p)}
                  className="flex items-center gap-1 px-2.5 py-1 bg-[#0F2444] hover:bg-[#183B70] text-white font-semibold rounded text-[11px] transition-colors"
                >
                  <MapPin className="w-3 h-3 text-[#C5A059]" />
                  <span>Pin GPS Coordinates</span>
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Footer Info */}
      <div className="p-3 bg-slate-50 border-t border-slate-200 text-[11px] text-slate-500">
        Coordinates captured in field are verified and audited in the county spatial database.
      </div>
    </div>
  );
};
