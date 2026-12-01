import React, { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import type { Project } from '../../types';
import {
  X,
  ExternalLink,
  MapPin,
  Calendar,
  DollarSign,
  TrendingUp,
  AlertTriangle,
  CheckCircle2,
  Clock,
  ShieldCheck,
  Building,
  UserCheck,
  Compass
} from 'lucide-react';

interface ProjectInvestigationModalProps {
  projectId: string | null;
  onClose: () => void;
  onNavigateToProject?: (projectId: string) => void;
}

export const ProjectInvestigationModal: React.FC<ProjectInvestigationModalProps> = ({
  projectId,
  onClose,
  onNavigateToProject,
}) => {
  const [project, setProject] = useState<any | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!projectId) {
      setProject(null);
      return;
    }

    const fetchProjectDetails = async () => {
      try {
        setLoading(true);
        setError(null);
        const data = await api.getProject(projectId);
        setProject(data);
      } catch (err: any) {
        console.error('Error fetching project details:', err);
        setError(err.message || 'Failed to load project dossier.');
      } finally {
        setLoading(false);
      }
    };

    fetchProjectDetails();
  }, [projectId]);

  if (!projectId) return null;

  const formatKES = (val: number) => {
    if (!val) return 'KES 0';
    return `KES ${val.toLocaleString()}`;
  };

  const statusBadges: Record<string, { label: string; bg: string; text: string }> = {
    planning: { label: 'Planning', bg: 'bg-slate-100', text: 'text-slate-700' },
    procurement: { label: 'Procurement', bg: 'bg-amber-100', text: 'text-amber-800' },
    ongoing: { label: 'Active Implementation', bg: 'bg-sky-100', text: 'text-sky-800' },
    completed: { label: 'Completed', bg: 'bg-emerald-100', text: 'text-emerald-800' },
    delayed: { label: 'Delayed / Behind Schedule', bg: 'bg-rose-100', text: 'text-rose-800' },
    suspended: { label: 'Suspended', bg: 'bg-slate-200', text: 'text-slate-800' },
  };

  const badge = project ? statusBadges[project.status] || { label: project.status, bg: 'bg-slate-100', text: 'text-slate-700' } : null;

  const absorptionPct = project && project.budget_allocated > 0
    ? Math.round((project.expenditure_to_date / project.budget_allocated) * 100)
    : 0;

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fadeIn">
      <div className="relative w-full max-w-3xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-slate-900 text-white border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-600/30 border border-emerald-500/40 flex items-center justify-center">
              <Compass className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <span className="text-[10px] font-mono uppercase tracking-widest text-emerald-400 font-bold block">
                Executive Project Dossier
              </span>
              <h3 className="text-base font-bold text-white line-clamp-1">
                {project?.title || 'Loading Project...'}
              </h3>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {project && onNavigateToProject && (
              <button
                onClick={() => onNavigateToProject(project.id)}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-all flex items-center gap-1.5"
              >
                <span>Open Project Workspace</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          {loading && (
            <div className="py-16 text-center text-slate-400">
              <div className="w-8 h-8 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
              <p className="text-xs font-medium">Retrieving verified project records from county registry...</p>
            </div>
          )}

          {error && (
            <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
              <p className="font-bold">Error loading project:</p>
              <p className="mt-0.5">{error}</p>
            </div>
          )}

          {project && !loading && (
            <>
              {/* Identity & Status Ribbon */}
              <div className="flex flex-wrap items-center justify-between gap-3 p-4 bg-slate-50 rounded-xl border border-slate-200">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono font-bold px-2 py-1 rounded bg-slate-200 text-slate-800">
                    {project.project_code}
                  </span>
                  {badge && (
                    <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${badge.bg} ${badge.text}`}>
                      {badge.label}
                    </span>
                  )}
                  {project.location_verified === 1 && (
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-200 flex items-center gap-1">
                      <ShieldCheck className="w-3 h-3 text-emerald-600" />
                      GPS Verified
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 text-xs font-medium text-slate-600">
                  <Building className="w-3.5 h-3.5 text-slate-400" />
                  <span>{project.docket_name || project.docket_id}</span>
                </div>
              </div>

              {/* Geographic & Progress Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Location Card */}
                <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-900 border-b border-slate-100 pb-2">
                    <MapPin className="w-4 h-4 text-emerald-600" />
                    <span>Geographic Deployment</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="text-slate-400 block text-[11px]">Sub-County</span>
                      <span className="font-semibold text-slate-800">{project.sub_county || 'Unspecified'}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px]">Ward</span>
                      <span className="font-semibold text-slate-800">{project.ward || 'Unspecified'}</span>
                    </div>
                  </div>
                  {project.latitude && project.longitude ? (
                    <div className="p-2.5 bg-slate-50 rounded-lg text-xs font-mono flex items-center justify-between text-slate-600">
                      <span>GPS: {project.latitude.toFixed(4)}°N, {project.longitude.toFixed(4)}°E</span>
                      {project.elevation_asl && (
                        <span className="text-emerald-700 font-bold">{project.elevation_asl}m ASL</span>
                      )}
                    </div>
                  ) : (
                    <p className="text-[11px] text-amber-700 bg-amber-50 p-2 rounded-lg">
                      Pending geo-spatial coordinates verification by field inspector.
                    </p>
                  )}
                </div>

                {/* Fiscal & Implementation Card */}
                <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-900 border-b border-slate-100 pb-2">
                    <DollarSign className="w-4 h-4 text-emerald-600" />
                    <span>Fiscal Appropriation</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                    <div>
                      <span className="text-slate-400 block text-[11px] font-sans">Approved Budget</span>
                      <span className="font-bold text-slate-900">{formatKES(project.budget_allocated)}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px] font-sans">Expenditure to Date</span>
                      <span className="font-bold text-emerald-700">{formatKES(project.expenditure_to_date)}</span>
                    </div>
                  </div>
                  <div className="pt-1">
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="text-slate-500 font-medium">Fiscal Absorption</span>
                      <span className="font-mono font-bold text-emerald-700">{absorptionPct}%</span>
                    </div>
                    <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                      <div style={{ width: `${Math.min(absorptionPct, 100)}%` }} className="h-full bg-emerald-600 rounded-full" />
                    </div>
                  </div>
                </div>
              </div>

              {/* Physical Progress Timeline Bar */}
              <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 font-bold text-slate-900">
                    <TrendingUp className="w-4 h-4 text-sky-600" />
                    <span>Physical Milestone Progress</span>
                  </div>
                  <span className="font-mono font-bold text-sky-700 text-sm">
                    {project.progress_percentage || 0}% Complete
                  </span>
                </div>
                <div className="h-3 w-full bg-slate-100 rounded-full overflow-hidden">
                  <div
                    style={{ width: `${Math.min(project.progress_percentage || 0, 100)}%` }}
                    className="h-full bg-gradient-to-r from-sky-500 to-teal-500 rounded-full transition-all duration-500"
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1 font-mono">
                  <span>Start: {project.start_date || 'Pending'}</span>
                  <span>Expected Completion: {project.expected_end_date || 'Pending'}</span>
                </div>
              </div>

              {/* Description */}
              {project.description && (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                  <h5 className="text-xs font-bold text-slate-900 mb-1">Project Scope & Strategic Purpose</h5>
                  <p className="text-xs text-slate-600 leading-relaxed">{project.description}</p>
                </div>
              )}
            </>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
          <span>Official County Executive Record</span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold transition-colors"
          >
            Close Dossier
          </button>
        </div>
      </div>
    </div>
  );
};
