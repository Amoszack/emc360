import React from 'react';
import { useAuth } from '../../context/AuthContext';
import { useBrand } from '../../context/BrandContext';
import {
  ShieldAlert,
  Lock,
  ArrowRight,
  Layers,
  Coins,
  Users,
  ClipboardCheck,
  Settings,
  Briefcase,
  FileText,
  AlertOctagon,
} from 'lucide-react';

interface GovernorAccessDeniedProps {
  userRole?: string;
  userTitle?: string;
  onNavigate: (section: string, params?: any) => void;
}

export const GovernorAccessDenied: React.FC<GovernorAccessDeniedProps> = ({
  userRole,
  userTitle,
  onNavigate,
}) => {
  const { user } = useAuth();
  const { brand, activeCrestUrl } = useBrand();

  const currentRole = userRole || user?.role || 'authorized_officer';
  const currentTitle = userTitle || user?.designation || 'County Public Officer';

  // Determine appropriate fallback portal based on officer cadre
  const getFallbackTarget = () => {
    switch (currentRole) {
      case 'cecm':
      case 'chief_officer':
      case 'docket_admin':
        return {
          section: 'dockets',
          label: 'Go to Docket Management Workspace',
          icon: Layers,
          description: 'Access policy directives, departmental milestones, and docket projects.',
        };
      case 'finance_officer':
        return {
          section: 'budgets',
          label: 'Go to Budgets & Expenditure Portal',
          icon: Coins,
          description: 'Manage vote heads, expenditure reconciliations, and exchequer requisitions.',
        };
      case 'hr_director':
      case 'hr_officer':
        return {
          section: 'hr',
          label: 'Go to Human Resources (PSB) Portal',
          icon: Users,
          description: 'Manage County staff complement, payroll allocations, and deployment.',
        };
      case 'field_inspector':
        return {
          section: 'inspections',
          label: 'Go to Field Inspections & Snags',
          icon: ClipboardCheck,
          description: 'Conduct on-site inspections and record geo-tagged quality audits.',
        };
      case 'sys_admin':
        return {
          section: 'settings',
          label: 'Go to ICT & System Settings',
          icon: Settings,
          description: 'Manage CECM provisioning, system security, and branding assets.',
        };
      default:
        return {
          section: 'projects',
          label: 'Go to Development Projects Register',
          icon: Briefcase,
          description: 'Track capital projects across Keiyo North, Keiyo South, Marakwet East, and Marakwet West.',
        };
    }
  };

  const fallback = getFallbackTarget();
  const FallbackIcon = fallback.icon;

  return (
    <div className="max-w-4xl mx-auto py-8 px-4 w-full">
      <div className="bg-white rounded-xl border border-[#DCE3DE] shadow-xs overflow-hidden">
        {/* Official Security Header */}
        <div className="bg-[#14532D] text-white p-6 border-b border-[#0D3B1F]">
          <div className="flex items-center gap-4">
            <img
              src={activeCrestUrl}
              alt="Elgeyo-Marakwet County Government"
              className="w-14 h-14 object-contain shrink-0 drop-shadow-xs"
              referrerPolicy="no-referrer"
            />
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold text-[#D4A72C] uppercase tracking-wider">
                  Republic of Kenya · {brand.countyCode}
                </span>
                <span className="text-white/40">·</span>
                <span className="text-[10px] text-white/80 font-mono">
                  {brand.institutionName}
                </span>
              </div>
              <h1 className="text-lg font-bold text-white tracking-tight mt-0.5">
                Executive Access Control · Restriction Policy
              </h1>
              <p className="text-xs text-white/80 font-mono mt-0.5">
                {brand.platformTagline}
              </p>
            </div>
          </div>
        </div>

        {/* Security Warning Body */}
        <div className="p-6 md:p-8 space-y-6">
          <div className="flex items-start gap-4 p-4 bg-amber-50 border border-amber-200 rounded-lg">
            <div className="w-10 h-10 rounded-full bg-amber-100 flex items-center justify-center shrink-0 text-amber-700">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-200 text-amber-900 uppercase">
                  HTTP 403 Forbidden
                </span>
                <h2 className="text-sm font-bold text-amber-900">
                  Governor Dashboard Exclusivity Enforced
                </h2>
              </div>
              <p className="text-xs text-amber-800 leading-relaxed">
                Only an authenticated user explicitly assigned the <strong className="font-semibold text-amber-950">Governor</strong> role can access the Governor's Executive Dashboard. Non-executive personnel, including Deputy Governor, CECMs, Chief Officers, HR administrators, and departmental staff, are restricted by default under County Executive Order No. 1 and statutory data governance policies.
              </p>
            </div>
          </div>

          {/* Authenticated Session Diagnostics */}
          <div className="bg-[#F3F5F4] rounded-lg p-4 border border-[#DCE3DE] space-y-3">
            <h3 className="text-xs font-bold text-[#14532D] uppercase tracking-wider flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-[#D4A72C]" />
              Active Session Details
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="bg-white p-2.5 rounded border border-[#DCE3DE]">
                <p className="text-[10px] text-[#52665A] font-medium">Logged-in Officer</p>
                <p className="font-semibold text-[#24332B] truncate mt-0.5">{user?.full_name || 'Authorized Officer'}</p>
                <p className="text-[10px] text-[#52665A] font-mono truncate">{user?.email || 'N/A'}</p>
              </div>

              <div className="bg-white p-2.5 rounded border border-[#DCE3DE]">
                <p className="text-[10px] text-[#52665A] font-medium">Assigned Cadre / Role</p>
                <p className="font-semibold text-amber-800 font-mono mt-0.5 uppercase tracking-wide">{currentRole}</p>
                <p className="text-[10px] text-[#52665A] truncate">{currentTitle}</p>
              </div>

              <div className="bg-white p-2.5 rounded border border-[#DCE3DE]">
                <p className="text-[10px] text-[#52665A] font-medium">Authorization Status</p>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700 mt-0.5">
                  <AlertOctagon className="w-3.5 h-3.5" />
                  Unauthorized for Governor Desk
                </span>
                <p className="text-[10px] text-[#52665A]">Access logged in audit ledger</p>
              </div>
            </div>
          </div>

          {/* Recommended Resolution & Navigation */}
          <div className="space-y-3 pt-2">
            <h3 className="text-xs font-bold text-[#24332B]">
              Authorized Workspaces Available to Your Cadre:
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Primary Fallback */}
              <button
                onClick={() => onNavigate(fallback.section)}
                className="flex items-start gap-3 p-3.5 rounded-lg border-2 border-[#14532D] bg-[#F0FDF4] hover:bg-[#DCFCE7] text-left transition-colors group"
              >
                <div className="w-8 h-8 rounded-md bg-[#14532D] text-white flex items-center justify-center shrink-0 mt-0.5">
                  <FallbackIcon className="w-4 h-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-1">
                    <p className="text-xs font-bold text-[#14532D] group-hover:underline">
                      {fallback.label}
                    </p>
                    <ArrowRight className="w-3.5 h-3.5 text-[#14532D] shrink-0" />
                  </div>
                  <p className="text-[11px] text-[#52665A] mt-0.5 leading-tight">
                    {fallback.description}
                  </p>
                </div>
              </button>

              {/* Secondary Navigation */}
              <button
                onClick={() => onNavigate('projects')}
                className="flex items-start gap-3 p-3.5 rounded-lg border border-[#DCE3DE] bg-white hover:bg-slate-50 text-left transition-colors group"
              >
                <div className="w-8 h-8 rounded-md bg-[#F3F5F4] text-[#14532D] flex items-center justify-center shrink-0 mt-0.5 border border-[#DCE3DE]">
                  <Briefcase className="w-4 h-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-1">
                    <p className="text-xs font-bold text-[#24332B] group-hover:underline">
                      Development Projects
                    </p>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  </div>
                  <p className="text-[11px] text-[#52665A] mt-0.5 leading-tight">
                    View registered public works, contractors, and progress updates.
                  </p>
                </div>
              </button>
            </div>
          </div>

          {/* Institutional Assent Process Notice */}
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-600 flex items-start gap-3">
            <FileText className="w-4 h-4 text-[#14532D] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold text-slate-800">
                Need Executive Assent or Governor Review?
              </p>
              <p className="text-[11px] leading-relaxed">
                To submit policy items, budget requests, or project memos for H.E. The Governor's formal decision, draft an Executive Memo through the{' '}
                <button
                  onClick={() => onNavigate('decisions')}
                  className="text-[#14532D] font-semibold underline hover:text-[#166534]"
                >
                  Executive Decisions & Assent module
                </button>
                . Direct Governor Dashboard manipulation is restricted to protect executive data integrity.
              </p>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="bg-[#F3F5F4] px-6 py-3 border-t border-[#DCE3DE] flex items-center justify-between text-[11px] text-[#52665A]">
          <span>Security Ledger: Access Attempt Recorded</span>
          <span className="font-mono text-[#14532D] font-medium">{brand.countyMotto}</span>
        </div>
      </div>
    </div>
  );
};
