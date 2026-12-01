import React from 'react';
import {
  LayoutDashboard,
  MapPin,
  Briefcase,
  ShieldCheck,
  Coins,
  Users,
  Settings,
  ScrollText,
  Smartphone,
  ClipboardCheck,
  Bell,
  BarChart3,
  Layers,
  Menu,
  BrainCircuit,
  Activity,
  UserCheck,
  MessageSquareText,
} from 'lucide-react';
import type { CecmWorkspaceContext, User } from '../../types';

interface NavDestination {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  matchPrefixes?: string[];
}

interface MobileRoleBottomNavProps {
  user: User;
  activeSection: string;
  mobileSidebarOpen: boolean;
  onNavigate: (section: string) => void;
  onToggleMenu: () => void;
  cecmContext?: CecmWorkspaceContext | null;
}

function getRoleDestinations(role: string, cecmContext?: CecmWorkspaceContext | null): NavDestination[] {
  switch (role) {
    case 'governor':
      return [
        { id: 'command-centre', label: 'Command', icon: LayoutDashboard },
        { id: 'dashboard', label: 'GIS Twin', icon: MapPin, matchPrefixes: ['gis'] },
        { id: 'projects', label: 'Projects', icon: Briefcase, matchPrefixes: ['projects-'] },
        { id: 'field-verification', label: 'Field GPS', icon: ShieldCheck },
      ];
    case 'deputy_governor':
      return [
        { id: 'command-centre', label: 'Command', icon: LayoutDashboard },
        { id: 'gis', label: 'County GIS', icon: MapPin },
        { id: 'projects', label: 'Projects', icon: Briefcase, matchPrefixes: ['projects-'] },
        { id: 'field-verification', label: 'Field GPS', icon: ShieldCheck },
      ];
    case 'cecm': {
      const defaults: NavDestination[] = [
        { id: 'cecm-dashboard', label: 'Docket', icon: LayoutDashboard },
        { id: 'projects', label: 'Projects', icon: Briefcase, matchPrefixes: ['projects-'] },
        { id: 'gis', label: 'GIS', icon: MapPin },
        { id: 'field-verification', label: 'Field GPS', icon: ShieldCheck },
      ];
      if (cecmContext?.enabledNavKeys && cecmContext.enabledNavKeys.length > 0) {
        const filtered = defaults.filter(
          item =>
            cecmContext.enabledNavKeys!.includes(item.id) ||
            (item.id === 'field-verification' && cecmContext.enabledNavKeys!.includes('gis'))
        );
        if (filtered.length > 0) return filtered;
      }
      return defaults;
    }
    case 'chief_officer':
    case 'docket_admin':
      return [
        { id: 'dockets', label: 'Docket', icon: Layers },
        { id: 'projects', label: 'Projects', icon: Briefcase, matchPrefixes: ['projects-'] },
        { id: 'gis', label: 'GIS', icon: MapPin },
        { id: 'field-verification', label: 'Field GPS', icon: ShieldCheck },
      ];
    case 'engineer':
      return [
        { id: 'field-verification', label: 'Verify', icon: ShieldCheck },
        { id: 'field-ops', label: 'Field GPS', icon: Smartphone },
        { id: 'projects-all', label: 'Projects', icon: Briefcase, matchPrefixes: ['projects'] },
        { id: 'gis', label: 'GIS', icon: MapPin },
      ];
    case 'field_officer':
    case 'field_inspector':
      return [
        { id: 'field-ops', label: 'Field GPS', icon: Smartphone },
        { id: 'projects-all', label: 'Projects', icon: Briefcase, matchPrefixes: ['projects'] },
        { id: 'inspections', label: 'Inspect', icon: ClipboardCheck },
        { id: 'gis', label: 'GIS', icon: MapPin },
      ];
    case 'finance_officer':
      return [
        { id: 'budgets', label: 'Treasury', icon: Coins, matchPrefixes: ['finance'] },
        { id: 'projects', label: 'Projects', icon: Briefcase, matchPrefixes: ['projects-'] },
        { id: 'reports', label: 'Reports', icon: BarChart3 },
        { id: 'notifications', label: 'Alerts', icon: Bell },
      ];
    case 'hr_director':
      return [
        { id: 'hr', label: 'HR & PSB', icon: Users },
        { id: 'users', label: 'Roster', icon: UserCheck },
        { id: 'intelligence', label: 'Ask AI', icon: BrainCircuit },
        { id: 'notifications', label: 'Alerts', icon: Bell },
      ];
    case 'hr_officer':
      return [
        { id: 'hr', label: 'HR & PSB', icon: Users },
        { id: 'self-service', label: 'My Portal', icon: UserCheck },
        { id: 'notifications', label: 'Alerts', icon: Bell },
      ];
    case 'employee':
      return [
        { id: 'self-service', label: 'My Portal', icon: UserCheck },
        { id: 'notifications', label: 'Alerts', icon: Bell },
      ];
    case 'sys_admin':
      return [
        { id: 'settings', label: 'Settings', icon: Settings },
        { id: 'users', label: 'Users', icon: UserCheck },
        { id: 'security', label: 'Security', icon: ShieldCheck },
        { id: 'monitoring', label: 'Monitor', icon: Activity },
      ];
    case 'auditor':
      return [
        { id: 'audit', label: 'Audit', icon: ScrollText },
        { id: 'security', label: 'Security', icon: ShieldCheck },
        { id: 'projects', label: 'Projects', icon: Briefcase, matchPrefixes: ['projects-'] },
        { id: 'reports', label: 'Reports', icon: BarChart3 },
      ];
    case 'project_manager':
      return [
        { id: 'projects', label: 'Projects', icon: Briefcase, matchPrefixes: ['projects-'] },
        { id: 'field-ops', label: 'Field GPS', icon: Smartphone },
        { id: 'field-verification', label: 'Verify', icon: ShieldCheck },
        { id: 'gis', label: 'GIS', icon: MapPin },
      ];
    default:
      return [
        { id: 'projects', label: 'Projects', icon: Briefcase, matchPrefixes: ['projects-'] },
        { id: 'field-ops', label: 'Field GPS', icon: Smartphone },
        { id: 'citizen', label: 'Services', icon: MessageSquareText },
        { id: 'notifications', label: 'Alerts', icon: Bell },
      ];
  }
}

export const MobileRoleBottomNav: React.FC<MobileRoleBottomNavProps> = ({
  user,
  activeSection,
  mobileSidebarOpen,
  onNavigate,
  onToggleMenu,
  cecmContext = null,
}) => {
  const destinations = getRoleDestinations(user.role, cecmContext);
  const colCount = destinations.length + 1;
  const gridColsClass =
    colCount === 3
      ? 'grid-cols-3'
      : colCount === 4
      ? 'grid-cols-4'
      : 'grid-cols-5';

  return (
    <nav
      aria-label="Mobile Quick Navigation"
      className={`min-[769px]:hidden grid ${gridColsClass} bg-[#071E10] border-t border-[#14532D] px-1 py-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] shrink-0 z-30 print:hidden`}
    >
      {destinations.map(item => {
        const Icon = item.icon;
        const isActive =
          activeSection === item.id ||
          (item.matchPrefixes || []).some(prefix =>
            prefix.endsWith('-') ? activeSection.startsWith(prefix) : activeSection === prefix || activeSection.startsWith(`${prefix}-`)
          );
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onNavigate(item.id)}
            className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] px-1 rounded-lg transition-colors cursor-pointer ${
              isActive
                ? 'bg-[#14532D] text-[#D4A72C]'
                : 'text-emerald-100/80 hover:text-white hover:bg-[#0C2B17]'
            }`}
          >
            <Icon className="w-4 h-4 shrink-0" />
            <span className="text-[10px] font-semibold leading-tight truncate max-w-full">
              {item.label}
            </span>
          </button>
        );
      })}
      <button
        type="button"
        onClick={onToggleMenu}
        aria-label="Open full navigation menu"
        className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] px-1 rounded-lg transition-colors cursor-pointer ${
          mobileSidebarOpen
            ? 'bg-[#14532D] text-[#D4A72C]'
            : 'text-emerald-100/80 hover:text-white hover:bg-[#0C2B17]'
        }`}
      >
        <Menu className="w-4 h-4 shrink-0" />
        <span className="text-[10px] font-semibold leading-tight">Menu</span>
      </button>
    </nav>
  );
};
