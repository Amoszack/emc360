import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useRealtime } from '../context/RealtimeContext';
import { useBrand } from '../context/BrandContext';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { PWAInstallButton } from './common/PWAInstallButton';
import { LogOut, ChevronDown, Check, ShieldCheck, UserCheck, Bell, Sparkles, Award, Menu, WifiOff } from 'lucide-react';

interface HeaderProps {
  activeSection: string;
  onNavigate: (section: string) => void;
  onToggleSidebar?: () => void;
  isSidebarCollapsed?: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  activeSection,
  onNavigate,
  onToggleSidebar,
  isSidebarCollapsed = false,
}) => {
  const { user, logout, switchCadre } = useAuth();
  const { isConnected, unreadCount } = useRealtime();
  const { brand, activeCrestUrl } = useBrand();
  const isOnline = useOnlineStatus();
  const [dropdownOpen, setDropdownOpen] = useState(false);

  // Cadre switch presets for authorized evaluation of RBAC
  const cadres = [
    { name: 'H.E. Wisley Rotich', role: 'Governor', email: 'governor@elgeyomarakwet.go.ke' },
    { name: 'H.E. Prof. Grace Cheserek', role: 'Deputy Governor', email: 'deputy.governor@elgeyomarakwet.go.ke' },
    { name: 'Jason Lagat', role: 'CECM — Water & Env', email: 'cecm.water@elgeyomarakwet.go.ke' },
    { name: 'Edwin Seroney', role: 'CECM — Roads & Transport', email: 'cecm.roads@elgeyomarakwet.go.ke' },
    { name: 'Eng. Timothy Kiprono', role: 'Chief Officer — Water', email: 'co.water@elgeyomarakwet.go.ke' },
    { name: 'Brenda Cherono', role: 'Project Manager (Keiyo)', email: 'pm.cherono@elgeyomarakwet.go.ke' },
    { name: 'Kipkemoi Biwott', role: 'Finance Officer', email: 'finance.officer@elgeyomarakwet.go.ke' },
    { name: 'Kipruto Komen', role: 'Field Inspector', email: 'inspector.komen@elgeyomarakwet.go.ke' },
    { name: 'Mercy Jebet', role: 'Auditor / Reviewer', email: 'internal.audit@elgeyomarakwet.go.ke' },
    { name: 'Jane Chesire', role: 'Director of Human Resources', email: 'hr.director@elgeyomarakwet.go.ke' },
    { name: 'Kipchumba Tanui', role: 'County ICT Administrator', email: 'admin.ict@elgeyomarakwet.go.ke' },
  ];

  const sectionTitles: Record<string, string> = {
    'command-centre': 'Executive Command Centre',
    'cecm-dashboard': 'Department Command Centre',
    'cecm-staff': 'Staff & Field Officers',
    'cecm-facilities': 'Facilities & Assets',
    'cecm-service-delivery': 'Service Delivery',
    'cecm-budget': 'Budget & Expenditure',
    'cecm-analytics': 'Performance & Analytics',
    'cecm-reports': 'Departmental Reports',
    'cecm-users': 'Department Users',
    'cecm-settings': 'Docket Settings',
    projects: 'Development Projects',
    'projects-dashboard': 'Project Dashboard',
    'projects-register': 'Register New Project',
    'projects-all': 'All Development Projects',
    'projects-ongoing': 'Ongoing Projects',
    'projects-completed': 'Completed Projects',
    'projects-delayed': 'Delayed & Intervention Projects',
    'projects-inspections': 'Project Inspections',
    'projects-progress': 'Field Progress Updates',
    'projects-documents': 'Project Documents & Photographs',
    'projects-contractors': 'Contractors & Implementing Agencies',
    'projects-financials': 'Project Financial Tracking',
    'projects-reports': 'Project Reports',
    dashboard: 'County GIS & Infrastructure — Governor Command',
    decisions: 'Executive Decisions',
    workflows: 'Digital Government Workflows & EDMS',
    performance: 'Performance Management & KPI Scorecards',
    reports: 'County Performance & Reports',
    intelligence: 'Ask EMC 360',
    dockets: 'Docket Management',
    gis: 'County GIS & Infrastructure',
    roads: 'Roads & Public Works',
    budgets: 'Finance & County Payroll',
    finance: 'Finance & County Payroll',
    hr: 'Human Resources & Staff (PSB)',
    'self-service': 'Employee Self-Service',
    citizen: 'Citizen Services & Complaints Portal',
    inspections: 'Field Inspections & Snag Reports',
    assets: 'County Asset Register',
    emergencies: 'Disaster & Emergency Operations',
    'sector-intelligence': 'Health & Agriculture Intelligence',
    notifications: 'Notifications',
    users: 'User Management & PSB Roster',
    pilot: 'Pilot Readiness',
    security: 'Security, Compliance & Production Assurance',
    audit: 'Immutable Audit Trail',
    monitoring: 'Operational Monitoring',
    settings: 'System Configuration & County Branding',
    'field-ops': 'Mobile Field GPS Operations',
    'field-verification': 'Field Verification & Live GPS',
  };

  return (
    <header className="sticky top-0 z-30 flex items-center justify-between gap-2 sm:gap-4 md:gap-6 px-2.5 sm:px-6 py-2 sm:py-3 bg-[#14532D] border-b border-[#0D3B1F] text-white shadow-xs shrink-0 w-full min-w-0">
      {/* Zone 1: Single text wordmark, toggle & official crest */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1 sm:flex-initial">
        {onToggleSidebar && (
          <button
            type="button"
            onClick={onToggleSidebar}
            title={isSidebarCollapsed ? 'Expand navigation sidebar (Ctrl+B)' : 'Collapse navigation sidebar for full-screen workspace'}
            aria-label="Toggle navigation sidebar"
            className="p-2 sm:p-1.5 min-w-[40px] min-h-[40px] sm:min-w-0 sm:min-h-0 flex items-center justify-center rounded-lg hover:bg-emerald-800/80 text-emerald-100 hover:text-white transition-colors focus:outline-hidden shrink-0 cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>
        )}
        <img
          src={activeCrestUrl}
          alt="Elgeyo-Marakwet County Coat of Arms"
          className="h-8 sm:h-10 w-auto object-contain shrink-0 drop-shadow-xs"
          referrerPolicy="no-referrer"
        />
        <div className="flex flex-col min-w-0">
          <span className="text-sm sm:text-base font-bold tracking-tight text-white flex items-center gap-1.5 leading-tight truncate">
            <span className="shrink-0">EMC 360</span>
            <span className="hidden sm:inline text-[#D4A72C] font-semibold text-xs truncate">· Elgeyo-Marakwet</span>
          </span>
          <span className="sm:hidden text-[10px] text-[#D4A72C] font-semibold tracking-wide truncate leading-tight">
            Elgeyo-Marakwet County
          </span>
          <span className="hidden sm:flex text-[10px] text-emerald-100 tracking-wider whitespace-nowrap items-center gap-1 font-medium">
            <span>{brand.platformTagline}</span>
            <span className="hidden xl:inline text-[#D4A72C] font-bold">· {brand.countyMotto}</span>
          </span>
        </div>
      </div>

      {/* Zone 2: Contextual Navigation Breadcrumb */}
      <nav className="hidden lg:flex items-center gap-2 text-xs font-medium text-emerald-100 truncate min-w-0">
        <span className="text-emerald-200 font-medium whitespace-nowrap">
          {user?.role === 'governor' || user?.role === 'deputy_governor'
            ? 'County Executive'
            : user?.docket_name || user?.docket_abbreviation || 'Department Command'}
        </span>
        <span className="text-emerald-400">/</span>
        <span className="text-[#D4A72C] font-medium truncate">
          {sectionTitles[activeSection] || 'Executive Workspace'}
        </span>
      </nav>

      {/* Zone 3: User Role & Actions */}
      <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0 relative">
        {/* PWA Install & Offline/SSE Indicator */}
        <PWAInstallButton compact />
        {!isOnline && (
          <span
            title="Device is currently offline — field captures will queue locally"
            className="flex items-center gap-1 px-2 py-1 bg-amber-950/90 border border-amber-400/60 text-amber-200 text-[10px] rounded-full font-mono font-bold tracking-wider whitespace-nowrap shrink-0"
          >
            <WifiOff className="w-3 h-3" />
            <span className="hidden sm:inline">OFFLINE</span>
          </span>
        )}
        <div className="hidden sm:flex items-center shrink-0">
          {isConnected ? (
            <span
              title="Real-Time Server-Sent Events operational stream active"
              className="flex items-center gap-1.5 px-2.5 py-1 bg-emerald-950/70 border border-emerald-500/40 text-emerald-200 text-[10px] rounded-full font-mono font-bold tracking-wider whitespace-nowrap shrink-0"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              LIVE OPS
            </span>
          ) : (
            <span
              title="Reconnecting to real-time operations stream..."
              className="flex items-center gap-1.5 px-2.5 py-1 bg-[#0A2615] border border-[#164426] text-emerald-300 text-[10px] rounded-full font-mono font-medium whitespace-nowrap shrink-0"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
              POLLING
            </span>
          )}
        </div>

        {/* Notification Bell with Real-Time Badge */}
        <button
          onClick={() => onNavigate('notifications')}
          title="Notifications & Operational Alerts"
          aria-label="Notifications"
          className={`relative p-2 min-w-[40px] min-h-[40px] sm:min-w-0 sm:min-h-0 flex items-center justify-center border rounded-md transition-colors shrink-0 cursor-pointer ${
            activeSection === 'notifications'
              ? 'bg-[#D4A72C] text-[#071E10] border-[#D4A72C]'
              : 'bg-[#0E3E21] hover:bg-[#16532D] border-[#1B5E20] text-emerald-100 hover:text-white'
          }`}
        >
          <Bell className="w-4 h-4" />
          {unreadCount > 0 && (
            <span className="absolute -top-1 -right-1 px-1.5 py-0.5 min-w-[18px] bg-[#D4A72C] text-[#14532D] rounded-full text-[9px] font-semibold tabular-nums flex items-center justify-center shadow-xs ring-1 ring-[#14532D]">
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )}
        </button>

        {/* Quick Launch Ask EMC 360 Assistant */}
        <button
          onClick={() => onNavigate('intelligence')}
          title="Ask EMC 360 AI Assistant & Intelligence Centre"
          aria-label="Ask EMC 360"
          className={`flex items-center justify-center gap-1.5 px-2 sm:px-2.5 py-1.5 min-w-[40px] min-h-[40px] sm:min-w-0 sm:min-h-0 border rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeSection === 'intelligence'
              ? 'bg-[#D4A72C] text-[#071E10] border-[#D4A72C]'
              : 'bg-[#0E3E21] hover:bg-[#16532D] border-[#D4A72C]/50 text-[#D4A72C] hover:text-amber-200'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span className="hidden md:inline">Ask EMC 360</span>
        </button>

        <div className="relative shrink-0">
          <button
            onClick={() => setDropdownOpen(!dropdownOpen)}
            aria-label="Executive Profile Menu"
            className="flex items-center gap-1 sm:gap-2.5 px-2 sm:px-3 py-1.5 min-h-[40px] sm:min-h-0 bg-[#0E3E21] hover:bg-[#16532D] border border-[#1B5E20] rounded-md text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <div className="w-6 h-6 rounded bg-[#D4A72C] text-[#14532D] font-bold text-[11px] flex items-center justify-center shrink-0">
              {user?.full_name?.charAt(0) || 'U'}
            </div>
            <div className="text-left hidden sm:block max-w-[170px] truncate">
              <p className="font-semibold text-white leading-tight truncate">{user?.full_name}</p>
              <p className="text-[10px] text-[#D4A72C] leading-tight truncate font-medium">
                {user?.designation || user?.role}
              </p>
            </div>
            <ChevronDown className="w-3.5 h-3.5 text-emerald-200" />
          </button>

          {dropdownOpen && (
            <div className="absolute right-0 mt-2 w-72 max-w-[calc(100vw-1rem)] bg-white text-[#24332B] rounded-lg shadow-xl border border-[#DCE3DE] p-2 z-50 text-xs">
              <div className="p-2 border-b border-slate-100 mb-1">
                <p className="font-bold text-[#14532D] text-sm truncate">{user?.full_name}</p>
                <p className="text-[11px] text-slate-500 truncate">{user?.email}</p>
                <div className="mt-1 flex items-center gap-1.5 text-[11px] text-[#52665A]">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#14532D]" />
                  <span className="font-semibold text-[#14532D] uppercase">{user?.role}</span>
                </div>
              </div>

              {/* Role switcher for evaluation testing */}
              <div className="py-1">
                <p className="px-2 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                  <UserCheck className="w-3 h-3 text-[#D4A72C]" />
                  Switch Cadre (Evaluation):
                </p>
                <div className="max-h-48 overflow-y-auto space-y-0.5">
                  {cadres.map(c => {
                    const isCurrent = user?.email === c.email;
                    return (
                      <button
                        key={c.email}
                        onClick={async () => {
                          setDropdownOpen(false);
                          await switchCadre(c.email);
                        }}
                        className={`w-full text-left px-2 py-1.5 rounded flex items-center justify-between text-xs transition-colors ${
                          isCurrent ? 'bg-[#14532D]/10 text-[#14532D] font-semibold' : 'hover:bg-slate-100 text-slate-700'
                        }`}
                      >
                        <div className="truncate pr-2">
                          <p className="truncate leading-tight font-medium">{c.name}</p>
                          <p className="text-[10px] text-slate-500 leading-tight">{c.role}</p>
                        </div>
                        {isCurrent && <Check className="w-3.5 h-3.5 text-[#14532D] shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 mt-1">
                <button
                  onClick={() => {
                    setDropdownOpen(false);
                    logout();
                  }}
                  className="w-full text-left px-2 py-1.5 text-xs text-rose-600 hover:bg-rose-50 rounded flex items-center gap-2 font-medium"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Log Out of EMC 360</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
