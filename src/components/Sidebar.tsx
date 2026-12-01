import React from 'react';
import { useAuth } from '../context/AuthContext';
import { useRealtime } from '../context/RealtimeContext';
import { useBrand } from '../context/BrandContext';
import {
  LayoutDashboard,
  BrainCircuit,
  Layers,
  Briefcase,
  MapPin,
  Truck,
  Coins,
  ClipboardCheck,
  FileCheck2,
  BarChart3,
  Bell,
  Users,
  UserCheck,
  MessageSquareText,
  ScrollText,
  ShieldCheck,
  Settings,
  Rocket,
  Activity,
  Award,
  Package,
  AlertTriangle,
  Stethoscope,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  X,
  Building2,
  FileBarChart2,
  Smartphone,
} from 'lucide-react';
import type { CecmWorkspaceContext } from '../types';

interface SidebarProps {
  activeSection: string;
  onNavigate: (section: string) => void;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
  cecmContext?: CecmWorkspaceContext | null;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeSection,
  onNavigate,
  collapsed = false,
  onToggleCollapse,
  mobileOpen = false,
  onCloseMobile,
  cecmContext = null,
}) => {
  const { user } = useAuth();
  const { unreadCount } = useRealtime();
  const { brand, activeFlagUrl, activeCrestUrl } = useBrand();
  const role = user?.role || 'dept_officer';

  const isExecutive = role === 'governor' || role === 'deputy_governor';
  const isCecm = role === 'cecm';
  const isFieldOnly = ['field_officer', 'field_inspector', 'engineer'].includes(role);
  const effectiveCollapsed = mobileOpen ? false : collapsed;
  const [projectsExpanded, setProjectsExpanded] = React.useState(false);

  const projectSubNavItems = React.useMemo(() => {
    const allSubs = [
      { id: 'projects-dashboard', label: 'Project Dashboard' },
      { id: 'projects-register', label: 'Register New Project', hideForField: true },
      { id: 'projects-all', label: isFieldOnly ? 'All Assigned Projects' : 'All Projects', fieldAllowed: true },
      { id: 'projects-ongoing', label: 'Ongoing Projects' },
      { id: 'projects-completed', label: 'Completed Projects' },
      { id: 'projects-delayed', label: 'Delayed Projects' },
      { id: 'projects-inspections', label: 'Project Inspections', fieldAllowed: true },
      { id: 'projects-progress', label: 'Field Progress Updates', fieldAllowed: true },
      { id: 'projects-documents', label: 'Documents & Photographs', fieldAllowed: true },
      { id: 'projects-contractors', label: 'Contractors & Agencies', hideForField: true },
      { id: 'projects-financials', label: 'Financial Tracking', hideForField: true },
      { id: 'projects-reports', label: 'Project Reports', hideForField: true },
    ];
    if (isFieldOnly) {
      return allSubs.filter(s => s.fieldAllowed);
    }
    return allSubs;
  }, [isFieldOnly]);

  const cecmNavItems = [
    { id: 'cecm-dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'projects', label: 'Projects Management', icon: Briefcase },
    { id: 'gis', label: 'GIS & Infrastructure', icon: MapPin },
    { id: 'field-verification', label: 'Field Verification & GPS', icon: ShieldCheck },
    { id: 'cecm-staff', label: 'Staff & Field Officers', icon: Users },
    { id: 'cecm-facilities', label: 'Facilities & Assets', icon: Building2 },
    { id: 'cecm-service-delivery', label: 'Service Delivery', icon: Activity },
    { id: 'cecm-budget', label: 'Budget & Expenditure', icon: Coins },
    { id: 'cecm-analytics', label: 'Performance & Analytics', icon: BarChart3 },
    { id: 'cecm-reports', label: 'Reports', icon: FileBarChart2 },
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'cecm-users', label: 'Department Users', icon: UserCheck },
    { id: 'cecm-settings', label: 'Docket Settings', icon: Settings },
  ];

  const executiveNavItems = [
    {
      id: 'command-centre',
      label: 'Executive Command Centre',
      icon: LayoutDashboard,
    },
    {
      id: 'projects',
      label: 'Development Projects',
      icon: Briefcase,
    },
    {
      id: role === 'governor' ? 'dashboard' : 'gis',
      label: 'County GIS & Infrastructure',
      icon: MapPin,
    },
    {
      id: 'field-verification',
      label: 'Field Verification & GPS',
      icon: ShieldCheck,
    },
    {
      id: 'decisions',
      label: 'Executive Decisions',
      icon: FileCheck2,
    },
    {
      id: 'reports',
      label: 'County Performance & Reports',
      icon: BarChart3,
    },
    {
      id: 'intelligence',
      label: 'Ask EMC 360',
      icon: BrainCircuit,
    },
  ];

  const navItems = [
    // 0. Executive Command Centre (Governor & Deputy Governor)
    {
      id: 'command-centre',
      label: 'Executive Command Centre',
      icon: LayoutDashboard,
      roles: ['governor', 'deputy_governor'],
    },
    // 1. Development Projects
    {
      id: 'projects',
      label: 'Development Projects',
      icon: Briefcase,
      roles: ['governor', 'deputy_governor', 'cecm', 'chief_officer', 'docket_admin', 'dept_officer', 'project_manager', 'finance_officer', 'field_inspector', 'field_officer', 'engineer', 'sub_county_officer', 'ward_officer', 'auditor', 'sys_admin'],
    },
    // 2. GIS And Infrastructure
    {
      id: role === 'governor' ? 'dashboard' : 'gis',
      label: 'GIS And Infrastructure',
      icon: MapPin,
      roles: ['governor', 'deputy_governor', 'cecm', 'chief_officer', 'docket_admin', 'project_manager', 'field_inspector', 'field_officer', 'engineer', 'sub_county_officer', 'ward_officer', 'auditor', 'sys_admin'],
    },
    // 2b. Mobile Field GPS Workspace (Field Officers, Engineers & Inspectors)
    {
      id: 'field-ops',
      label: 'Mobile Field GPS',
      icon: Smartphone,
      roles: ['field_officer', 'field_inspector', 'engineer', 'sub_county_officer', 'ward_officer', 'dept_officer', 'project_manager'],
    },
    // 2c. Engineer & Supervisor Field Verification + Live Team Monitor
    {
      id: 'field-verification',
      label: 'Field Verification & GPS',
      icon: ShieldCheck,
      roles: ['governor', 'deputy_governor', 'cecm', 'chief_officer', 'docket_admin', 'project_manager', 'engineer', 'auditor', 'sys_admin'],
    },
    // 3. Executive And Decisions
    {
      id: 'decisions',
      label: 'Executive And Decisions',
      icon: FileCheck2,
      roles: ['governor', 'deputy_governor', 'cecm', 'chief_officer', 'auditor', 'sys_admin'],
    },
    // 4. Digital Government Workflows
    {
      id: 'workflows',
      label: 'Digital Workflows',
      icon: Layers,
      roles: ['governor', 'deputy_governor', 'cecm', 'chief_officer', 'docket_admin', 'dept_officer', 'finance_officer', 'auditor', 'sys_admin'],
    },
    // 5. Performance Management & KPIs
    {
      id: 'performance',
      label: 'Performance & KPIs',
      icon: Award,
      roles: ['governor', 'deputy_governor', 'cecm', 'chief_officer', 'docket_admin', 'sub_county_officer', 'auditor', 'sys_admin'],
    },
    // 6. Reports and Analysis
    {
      id: 'reports',
      label: 'Reports and Analysis',
      icon: BarChart3,
      roles: ['governor', 'deputy_governor', 'cecm', 'chief_officer', 'finance_officer', 'auditor', 'sys_admin'],
    },
    // 7. Ai County Intelligence
    {
      id: 'intelligence',
      label: 'Ai County Intelligence',
      icon: BrainCircuit,
      roles: ['governor', 'deputy_governor', 'cecm', 'chief_officer', 'finance_officer', 'hr_director', 'project_manager', 'auditor', 'sys_admin'],
    },
    // 8. User Management
    {
      id: 'users',
      label: 'User Management',
      icon: UserCheck,
      roles: ['sys_admin', 'governor', 'deputy_governor', 'hr_director'],
    },
    // Then others follow: Docket Management & Operational Modules
    {
      id: 'dockets',
      label: ['cecm', 'chief_officer', 'docket_admin'].includes(role) ? 'My Docket Workspace' : 'Docket Management',
      icon: Layers,
      roles: ['governor', 'deputy_governor', 'cecm', 'chief_officer', 'docket_admin', 'sys_admin'],
    },
    {
      id: 'roads',
      label: 'Roads & Public Works',
      icon: Truck,
      roles: ['governor', 'deputy_governor', 'cecm', 'chief_officer', 'dept_officer', 'project_manager', 'field_inspector', 'sub_county_officer', 'ward_officer', 'auditor', 'sys_admin'],
    },
    {
      id: 'budgets',
      label: 'Finance & County Payroll',
      icon: Coins,
      roles: ['governor', 'deputy_governor', 'cecm', 'chief_officer', 'finance_officer', 'auditor', 'sys_admin'],
    },
    {
      id: 'hr',
      label: 'Human Resources (PSB)',
      icon: Users,
      roles: ['governor', 'deputy_governor', 'hr_director', 'hr_officer', 'auditor', 'sys_admin'],
    },
    {
      id: 'self-service',
      label: 'Employee Self-Service',
      icon: UserCheck,
      roles: ['employee', 'dept_officer', 'project_manager', 'field_inspector', 'sub_county_officer', 'ward_officer', 'finance_officer', 'hr_officer', 'hr_director', 'docket_admin'],
    },
    {
      id: 'citizen',
      label: 'Citizen Services',
      icon: MessageSquareText,
      roles: ['governor', 'deputy_governor', 'cecm', 'chief_officer', 'docket_admin', 'dept_officer', 'sub_county_officer', 'ward_officer', 'auditor', 'sys_admin'],
    },
    {
      id: 'inspections',
      label: 'Field Inspections',
      icon: ClipboardCheck,
      roles: ['field_inspector', 'field_officer', 'engineer', 'project_manager', 'cecm', 'chief_officer', 'sub_county_officer', 'ward_officer', 'auditor', 'sys_admin'],
    },
    {
      id: 'assets',
      label: 'County Asset Register',
      icon: Package,
      roles: ['governor', 'deputy_governor', 'cecm', 'chief_officer', 'docket_admin', 'finance_officer', 'project_manager', 'field_inspector', 'auditor', 'sys_admin'],
    },
    {
      id: 'emergencies',
      label: 'Disaster & Emergencies',
      icon: AlertTriangle,
      roles: ['governor', 'deputy_governor', 'cecm', 'chief_officer', 'docket_admin', 'dept_officer', 'project_manager', 'field_inspector', 'sub_county_officer', 'ward_officer', 'auditor', 'sys_admin'],
    },
    {
      id: 'sector-intelligence',
      label: 'Health & Agri Intelligence',
      icon: Stethoscope,
      roles: ['governor', 'deputy_governor', 'cecm', 'chief_officer', 'docket_admin', 'dept_officer', 'sub_county_officer', 'ward_officer', 'auditor', 'sys_admin'],
      requiresSectorDocket: true,
    },
    // Additional administrative governance and compliance tools follow
    {
      id: 'notifications',
      label: 'Notifications',
      icon: Bell,
      roles: ['governor', 'deputy_governor', 'cecm', 'chief_officer', 'docket_admin', 'dept_officer', 'project_manager', 'finance_officer', 'hr_director', 'hr_officer', 'field_inspector', 'field_officer', 'engineer', 'sub_county_officer', 'ward_officer', 'auditor', 'sys_admin'],
    },
    {
      id: 'pilot',
      label: 'Pilot Readiness',
      icon: Rocket,
      roles: ['sys_admin', 'governor', 'deputy_governor', 'auditor'],
    },
    {
      id: 'security',
      label: 'Security & Assurance',
      icon: ShieldCheck,
      roles: ['sys_admin', 'governor', 'deputy_governor', 'auditor'],
    },
    {
      id: 'audit',
      label: 'Audit Trail',
      icon: ScrollText,
      roles: ['sys_admin', 'governor', 'deputy_governor', 'auditor'],
    },
    {
      id: 'monitoring',
      label: 'Operational Monitoring',
      icon: Activity,
      roles: ['sys_admin', 'governor', 'deputy_governor', 'auditor'],
    },
    {
      id: 'settings',
      label: 'System & Branding',
      icon: Settings,
      roles: ['sys_admin', 'governor'],
    },
  ];

  const allowedItems = isExecutive
    ? executiveNavItems
    : isCecm
    ? cecmNavItems.filter(item => {
        if (cecmContext?.enabledNavKeys && cecmContext.enabledNavKeys.length > 0) {
          return (
            cecmContext.enabledNavKeys.includes(item.id) ||
            (item.id === 'field-verification' && cecmContext.enabledNavKeys.includes('gis'))
          );
        }
        return true;
      })
    : navItems.filter(item => {
        if (!item.roles.includes(role)) return false;
        if ((item as any).requiresSectorDocket) {
          if (['auditor', 'sys_admin'].includes(role)) return true;
          return user?.docket_id === 'health-services' || user?.docket_id === 'agriculture-livestock';
        }
        return true;
      });

  const handleItemClick = (id: string) => {
    onNavigate(id);
    if (onCloseMobile) onCloseMobile();
  };

  return (
    <>
      {/* Mobile & Tablet Backdrop Overlay (<= 768px) */}
      {mobileOpen && (
        <div
          onClick={onCloseMobile}
          className="fixed inset-0 bg-black/60 z-40 min-[769px]:hidden backdrop-blur-xs transition-opacity"
          aria-hidden="true"
        />
      )}

      <aside
        className={`sidebar-container ${
          mobileOpen ? 'fixed inset-y-0 left-0 z-50 flex shadow-2xl max-w-[85vw]' : 'hidden min-[769px]:flex'
        } ${
          effectiveCollapsed ? 'w-16' : 'w-64'
        } bg-[#071E10] border-r border-[#0F331C] flex-col shrink-0 select-none text-slate-200 transition-all duration-200 ease-in-out h-full max-h-full min-h-0 overflow-hidden min-[769px]:sticky min-[769px]:top-0`}
      >
        {/* County Banner Header with Official Coat of Arms */}
        <div className={`p-3.5 border-b border-[#0F331C] bg-[#05180D] flex items-center shrink-0 ${effectiveCollapsed ? 'justify-center' : 'justify-between gap-3'}`}>
          <div className="flex items-center gap-3 overflow-hidden">
            <img
              src={activeCrestUrl}
              alt="County Coat of Arms"
              className={`${effectiveCollapsed ? 'h-8' : 'h-10'} w-auto object-contain shrink-0 drop-shadow-xs transition-all`}
              referrerPolicy="no-referrer"
            />
            {!effectiveCollapsed && (
              <div className="overflow-hidden">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] font-bold text-[#D4A72C] uppercase tracking-wider font-mono">
                    COUNTY GOV
                  </span>
                  <span className="text-[9px] text-emerald-300 font-mono">028</span>
                </div>
                <p className="text-xs text-white font-semibold truncate leading-tight mt-0.5">
                  {brand.countyMotto}
                </p>
              </div>
            )}
          </div>

          {/* Close button on mobile & tablet */}
          {mobileOpen && (
            <button
              onClick={onCloseMobile}
              className="p-2 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-[#0C2B17] min-[769px]:hidden"
              aria-label="Close navigation"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Navigation List with Independent Scrolling */}
        <nav className="sidebar-nav flex-1 px-2.5 py-3 space-y-1 overflow-y-auto min-h-0">
          {isExecutive && !effectiveCollapsed && (
            <div className="px-3 pb-1.5 pt-0.5 text-[10px] font-mono font-bold uppercase tracking-wider text-emerald-300/80">
              {role === 'governor' ? 'Governor Command' : 'Deputy Governor Desk'}
            </div>
          )}
          {isCecm && !effectiveCollapsed && (
            <div className="px-3 pb-2 pt-0.5 border-b border-[#0F331C] mb-1.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#D4A72C]">
                CECM Command Desk
              </p>
              <p className="text-[11px] font-semibold text-white truncate mt-0.5">
                {cecmContext?.docket?.name || user?.docket_name || user?.docket_abbreviation || 'Assigned Docket'}
              </p>
            </div>
          )}
          {allowedItems.map(item => {
            const Icon = item.icon;
            const isProjectsRoot = !isExecutive && item.id === 'projects';
            const isProjectsActive =
              isProjectsRoot &&
              (activeSection === 'projects' || activeSection.startsWith('projects-'));
            const isActive =
              activeSection === item.id ||
              (isExecutive && item.id === 'reports' && activeSection === 'performance') ||
              (isProjectsActive && !projectsExpanded);

            return (
              <div key={item.id} className="space-y-0.5">
                <button
                  onClick={() => {
                    if (isProjectsRoot && !effectiveCollapsed) {
                      setProjectsExpanded(prev => !prev);
                      if (!activeSection.startsWith('projects')) {
                        handleItemClick(isFieldOnly ? 'projects-all' : 'projects-dashboard');
                      }
                    } else {
                      handleItemClick(item.id);
                    }
                  }}
                  title={effectiveCollapsed ? item.label : undefined}
                  className={`w-full flex items-center rounded-md text-xs font-medium transition-all text-left relative group ${
                    effectiveCollapsed ? 'justify-center p-2.5' : 'gap-3 px-3 py-3 min-[769px]:py-2.5'
                  } ${
                    isActive || isProjectsActive
                      ? 'bg-[#14532D] text-white shadow-xs border border-[#1E6B3B]'
                      : 'text-emerald-100/80 hover:bg-[#0C2B17] hover:text-white border border-transparent'
                  }`}
                >
                  <div className="relative shrink-0 flex items-center justify-center">
                    <Icon
                      className={`w-4 h-4 transition-colors ${
                        isActive || isProjectsActive ? 'text-[#D4A72C]' : 'text-emerald-400/80'
                      }`}
                    />
                    {effectiveCollapsed && item.id === 'notifications' && unreadCount > 0 && (
                      <span className="absolute -top-1.5 -right-1.5 w-2.5 h-2.5 bg-[#D4A72C] rounded-full ring-2 ring-[#071E10]" />
                    )}
                  </div>

                  {!effectiveCollapsed && (
                    <>
                      <span className="truncate flex-1 font-medium">{item.label}</span>
                      {isProjectsRoot && (
                        projectsExpanded ? (
                          <ChevronUp className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                        )
                      )}
                      {item.id === 'notifications' && unreadCount > 0 && (
                        <span className="px-1.5 py-0.2 bg-[#D4A72C] text-[#14532D] rounded-full text-[10px] font-semibold tabular-nums shrink-0">
                          {unreadCount > 99 ? '99+' : unreadCount}
                        </span>
                      )}
                    </>
                  )}

                  {/* Tooltip on collapsed desktop view */}
                  {effectiveCollapsed && (
                    <div className="absolute left-full ml-2 px-2.5 py-1 bg-slate-900 text-white text-[11px] font-medium rounded shadow-lg opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity z-50 whitespace-nowrap">
                      {item.label}
                    </div>
                  )}
                </button>

                {/* Collapsible 12-item Universal Project Sub-Navigation for CECM & Departmental Users */}
                {isProjectsRoot && projectsExpanded && !effectiveCollapsed && (
                  <div className="ml-4 pl-2.5 border-l border-[#1E6B3B]/60 space-y-0.5 py-1">
                    {projectSubNavItems.map(sub => {
                      const isSubActive =
                        activeSection === sub.id ||
                        (activeSection === 'projects' &&
                          sub.id === (isFieldOnly ? 'projects-all' : 'projects-dashboard'));
                      return (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() => handleItemClick(sub.id)}
                          className={`w-full text-left px-2.5 py-1.5 rounded text-[11px] font-medium transition-colors truncate cursor-pointer ${
                            isSubActive
                              ? 'bg-[#0C3B1E] text-[#D4A72C] font-semibold'
                              : 'text-emerald-100/75 hover:bg-[#0C2B17] hover:text-white'
                          }`}
                        >
                          {sub.label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}

          {isExecutive && !effectiveCollapsed && (
            <div className="mt-4 mx-1 p-3 rounded-lg bg-[#05180D] border border-[#0F331C] text-[11px] text-emerald-200/75 leading-relaxed">
              <p className="font-semibold text-[#D4A72C] text-[10px] font-mono uppercase tracking-wider mb-1">
                Unified Oversight
              </p>
              All 10 county dockets, treasury, payroll, citizen SLAs, and CIDP priorities are consolidated inside the Executive Command Centre.
            </div>
          )}
        </nav>

        {/* Institutional Flag & Governance Footer */}
        <div className="p-3 border-t border-[#0F331C] bg-[#05180D] text-xs shrink-0">
          {!effectiveCollapsed ? (
            <>
              <div className="flex items-center gap-2.5 mb-2">
                <div className="w-8 h-5 rounded overflow-hidden border border-[#DCE3DE]/30 shrink-0 shadow-xs">
                  <img
                    src={activeFlagUrl}
                    alt="Flag"
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                </div>
                <div className="truncate">
                  <p className="font-semibold text-white text-[11px] leading-tight">Elgeyo-Marakwet</p>
                  <p className="text-[10px] text-emerald-300 leading-tight">Republic of Kenya</p>
                </div>
              </div>
              <div className="pt-2 border-t border-[#0F331C] flex items-center justify-between text-[10px] text-slate-400 font-mono mb-2">
                <span>Devolution Act</span>
                <span className="text-emerald-400 font-semibold flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  Online
                </span>
              </div>
            </>
          ) : (
            <div className="flex justify-center mb-2">
              <div className="w-7 h-4 rounded overflow-hidden border border-[#DCE3DE]/30 shadow-xs" title="Elgeyo-Marakwet County, Republic of Kenya">
                <img
                  src={activeFlagUrl}
                  alt="Flag"
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
              </div>
            </div>
          )}

          {/* Mobile Drawer Collapse Button */}
          {mobileOpen && onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Collapse navigation menu"
              className="flex min-[769px]:hidden items-center justify-between w-full py-2 px-2.5 rounded-md bg-[#0C2B17]/80 hover:bg-[#14532D] text-emerald-200 hover:text-white transition-colors text-xs font-medium border border-[#0F331C] cursor-pointer"
            >
              <span className="font-mono">Collapse Menu</span>
              <ChevronLeft className="w-4 h-4 text-emerald-300" />
            </button>
          )}

          {/* Desktop Collapse / Expand Toggle Button */}
          {onToggleCollapse && (
            <button
              type="button"
              onClick={onToggleCollapse}
              title={effectiveCollapsed ? 'Expand navigation sidebar (Ctrl+B)' : 'Collapse navigation sidebar (Ctrl+B)'}
              aria-label={effectiveCollapsed ? 'Expand navigation sidebar' : 'Collapse navigation sidebar'}
              className={`hidden min-[769px]:flex items-center justify-center w-full py-1.5 px-2 rounded-md bg-[#0C2B17]/60 hover:bg-[#14532D] text-emerald-200 hover:text-white transition-colors text-[11px] font-medium border border-[#0F331C] cursor-pointer ${
                effectiveCollapsed ? 'justify-center' : 'justify-between'
              }`}
            >
              {!effectiveCollapsed ? (
                <>
                  <span className="text-[11px] text-emerald-200 font-mono">Collapse Sidebar</span>
                  <ChevronLeft className="w-4 h-4 text-emerald-300" />
                </>
              ) : (
                <ChevronRight className="w-4 h-4 text-emerald-300" />
              )}
            </button>
          )}
        </div>
      </aside>
    </>
  );
};
