/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { RealtimeProvider } from './context/RealtimeContext';
import { Header } from './components/Header';
import { Sidebar } from './components/Sidebar';
import { MobileRoleBottomNav } from './components/common/MobileRoleBottomNav';
import { GovernorDashboard } from './components/dashboard/GovernorDashboard';
import { ExecutiveCommandCentre } from './components/dashboard/ExecutiveCommandCentre';
import { DocketManagement } from './components/dockets/DocketManagement';
import { ProjectManagement } from './components/projects/ProjectManagement';
import { GisInfrastructure } from './components/gis/GisInfrastructure';
import { RoadsManagement } from './components/roads/RoadsManagement';
import { CountyIntelligence } from './components/ai/CountyIntelligence';
import { BudgetManagement } from './components/budgets/BudgetManagement';
import { FinanceCommandCenter } from './components/finance/FinanceCommandCenter';
import { HumanResourceManagement } from './components/hr/HumanResourceManagement';
import { EmployeeSelfServicePortal } from './components/hr/EmployeeSelfServicePortal';
import { CitizenServicesManagement } from './components/citizen/CitizenServicesManagement';
import { InspectionManagement } from './components/inspections/InspectionManagement';
import { ExecutiveDecisions } from './components/decisions/ExecutiveDecisions';
import { DigitalWorkflowsCenter } from './components/workflows/DigitalWorkflowsCenter';
import { PerformanceManagement } from './components/performance/PerformanceManagement';
import { ReportsAnalytics } from './components/reports/ReportsAnalytics';
import { NotificationsView } from './components/notifications/NotificationsView';
import { UserManagement } from './components/users/UserManagement';
import { AuditTrail } from './components/audit/AuditTrail';
import { SecurityComplianceCenter } from './components/security/SecurityComplianceCenter';
import { PilotManagementCenter } from './components/pilot/PilotManagementCenter';
import { OperationalMonitoringCenter } from './components/monitoring/OperationalMonitoringCenter';
import { SystemSettings } from './components/settings/SystemSettings';
import { BrandProvider, useBrand } from './context/BrandContext';
import { AuthScreen } from './components/auth/AuthScreen';
import { GovernorAccessDenied } from './components/auth/GovernorAccessDenied';
import { CountyAssetsCenter } from './components/assets/CountyAssetsCenter';
import { EmergencyManagementCenter } from './components/emergencies/EmergencyManagementCenter';
import { SectorIntelligenceCenter } from './components/sector/SectorIntelligenceCenter';
import { CecmDashboard } from './components/cecm/CecmDashboard';
import { CecmStaffAndOfficers } from './components/cecm/CecmStaffAndOfficers';
import { CecmFacilitiesWorkspace } from './components/cecm/CecmFacilitiesWorkspace';
import { CecmFinancialOverview } from './components/cecm/CecmFinancialOverview';
import { CecmAnalyticsAndReports } from './components/cecm/CecmAnalyticsAndReports';
import { CecmDocketSettings } from './components/cecm/CecmDocketSettings';
import { DepartmentalUserManagement } from './components/dockets/DepartmentalUserManagement';
import { DocketServiceDeliveryEngine } from './components/dockets/DocketServiceDeliveryEngine';
import { FieldOfficerWorkspace } from './components/field/FieldOfficerWorkspace';
import { EngineerVerificationDashboard } from './components/field/EngineerVerificationDashboard';
import { api } from './lib/api';
import type { CecmWorkspaceContext } from './types';

function MainApp() {
  const { user, loading } = useAuth();
  const { brand, activeCrestUrl } = useBrand();
  const [activeSection, setActiveSection] = useState('command-centre');
  const [navigationParams, setNavigationParams] = useState<any>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(true);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [cecmContext, setCecmContext] = useState<CecmWorkspaceContext | null>(null);

  // Load dynamic workspace context for CECM / Docket leadership
  useEffect(() => {
    if (user && ['cecm', 'chief_officer', 'docket_admin'].includes(user.role) && user.docket_id) {
      api
        .getCecmWorkspaceContext(user.docket_id)
        .then(ctx => setCecmContext(ctx))
        .catch(() => setCecmContext(null));
    } else {
      setCecmContext(null);
    }
  }, [user?.id, user?.role, user?.docket_id]);

  // Keyboard shortcut Ctrl+B or Cmd+B to toggle sidebar collapse
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        setSidebarCollapsed(prev => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Trigger map & canvas resize recalculation smoothly after sidebar state transitions
  useEffect(() => {
    const raf = requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
    const t1 = setTimeout(() => window.dispatchEvent(new Event('resize')), 120);
    const t2 = setTimeout(() => window.dispatchEvent(new Event('resize')), 250);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [sidebarCollapsed, mobileSidebarOpen, activeSection]);

  // Ensure left navigation starts collapsed on every account sign-in or cadre switch
  useEffect(() => {
    if (user?.id) {
      setSidebarCollapsed(true);
      setMobileSidebarOpen(false);
    }
  }, [user?.id]);

  // Set default view based on user role when logged in
  useEffect(() => {
    if (user) {
      if (user.role === 'governor' || user.role === 'deputy_governor') {
        setActiveSection('command-centre');
      } else {
        // Automatically route non-governor roles away from governor/executive dashboards
        if (
          activeSection === 'dashboard' ||
          activeSection === 'command-centre' ||
          activeSection === 'access-denied-governor' ||
          user.role === 'cecm' ||
          user.role === 'field_officer' ||
          user.role === 'engineer'
        ) {
          if (user.role === 'cecm') {
            if (
              !activeSection.startsWith('cecm-') &&
              activeSection !== 'projects' &&
              !activeSection.startsWith('projects-') &&
              !['gis', 'field-verification', 'notifications'].includes(activeSection)
            ) {
              setActiveSection('cecm-dashboard');
            }
          } else if (['chief_officer', 'docket_admin'].includes(user.role)) {
            setActiveSection('dockets');
          } else if (user.role === 'finance_officer') {
            setActiveSection('budgets');
          } else if (['hr_director', 'hr_officer'].includes(user.role)) {
            setActiveSection('hr');
          } else if (user.role === 'employee') {
            setActiveSection('self-service');
          } else if (user.role === 'field_inspector') {
            if (!['field-ops', 'inspections', 'gis', 'projects', 'notifications'].includes(activeSection) && !activeSection.startsWith('projects-')) {
              setActiveSection('field-ops');
            }
          } else if (['field_officer', 'engineer'].includes(user.role)) {
            if (
              activeSection !== 'projects' &&
              !activeSection.startsWith('projects-') &&
              !['gis', 'inspections', 'notifications', 'field-ops', 'field-verification'].includes(activeSection)
            ) {
              setActiveSection(user.role === 'engineer' ? 'field-verification' : 'field-ops');
            }
          } else if (user.role === 'sys_admin') {
            setActiveSection('settings');
          } else if (user.role === 'auditor') {
            setActiveSection('audit');
          } else {
            setActiveSection('projects');
          }
        }
      }
    }
  }, [user?.id, user?.role]);

  // Direct URL Hash Guard
  useEffect(() => {
    const handleHashChange = () => {
      const hash = window.location.hash.replace('#', '').trim();
      if (hash === 'dashboard' && user && user.role !== 'governor') {
        setActiveSection('access-denied-governor');
      } else if (hash && hash !== activeSection) {
        if (hash === 'dashboard') {
          if (user?.role === 'governor') {
            setActiveSection('dashboard');
          } else if (user) {
            setActiveSection('access-denied-governor');
          }
        }
      }
    };

    window.addEventListener('hashchange', handleHashChange);
    handleHashChange();
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, [user?.role, activeSection]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#052E16] flex items-center justify-center text-white text-xs">
        <div className="flex flex-col items-center gap-4 text-center px-4">
          <img
            src={activeCrestUrl}
            alt="Elgeyo-Marakwet County Government"
            className="w-16 h-16 rounded-full border-2 border-[#D4A72C] shadow-lg animate-pulse"
            referrerPolicy="no-referrer"
          />
          <div>
            <h1 className="text-sm font-bold text-white tracking-wider">EMC 360</h1>
            <p className="text-[10px] text-[#D4A72C] font-mono mt-0.5">{brand.institutionName}</p>
          </div>
          <div className="w-6 h-6 border-2 border-[#D4A72C] border-t-transparent rounded-full animate-spin" />
          <p className="font-mono text-slate-300 text-[11px]">{brand.platformTagline}</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthScreen />;
  }

  const isAdminOnlyBlockedForUser = (section: string) => {
    const adminSystemSections = ['users', 'settings', 'pilot', 'security', 'audit', 'monitoring'];
    if (adminSystemSections.includes(section)) {
      if (section === 'users') {
        return !['sys_admin', 'governor', 'deputy_governor', 'hr_director'].includes(user.role);
      }
      if (section === 'settings') {
        return !['sys_admin', 'governor'].includes(user.role);
      }
      return !['sys_admin', 'governor', 'deputy_governor', 'auditor'].includes(user.role);
    }
    // Block Field Officers and Field Inspectors from engineer/CECM verification or executive/financial/registration sections
    if (['field_officer', 'field_inspector'].includes(user.role) && section === 'field-verification') {
      return true;
    }
    // Block Field Officers and Engineers from department-wide executive/reports/financial/registration sections
    if (['field_officer', 'field_inspector', 'engineer'].includes(user.role)) {
      if (
        section.startsWith('cecm-') ||
        [
          'dockets',
          'budgets',
          'finance',
          'hr',
          'decisions',
          'reports',
          'projects-register',
          'projects-financials',
          'projects-contractors',
          'projects-reports',
        ].includes(section)
      ) {
        return true;
      }
    }
    return false;
  };

  const handleNavigate = (section: string, params?: any) => {
    // Intercept unauthorized attempts to navigate directly to Governor Dashboard
    if (section === 'dashboard' && user.role !== 'governor') {
      setActiveSection('access-denied-governor');
      setNavigationParams(params || null);
      return;
    }
    // Route CECM treasury navigation to docket-scoped read-only financial oversight
    if (user.role === 'cecm' && (section === 'budgets' || section === 'finance')) {
      setActiveSection('cecm-budget');
      setNavigationParams(params || null);
      return;
    }
    // Intercept unauthorized attempts by CECMs / docket-isolated roles to access Super Admin modules
    if (isAdminOnlyBlockedForUser(section)) {
      setActiveSection(
        user.role === 'cecm'
          ? 'cecm-dashboard'
          : ['chief_officer', 'docket_admin'].includes(user.role)
          ? 'dockets'
          : 'projects'
      );
      setNavigationParams(null);
      return;
    }
    setActiveSection(section);
    setNavigationParams(params || null);
  };

  const isImmersiveGis =
    activeSection === 'gis' ||
    (activeSection === 'dashboard' && user.role === 'governor');

  return (
    <div className="app-layout h-screen max-h-screen overflow-hidden flex flex-col bg-[#F3F5F4] text-[#24332B] font-sans selection:bg-[#D4A72C]/25 selection:text-[#14532D] w-full">
      {/* Top Bar Header */}
      <Header
        activeSection={activeSection}
        onNavigate={handleNavigate}
        onToggleSidebar={() => {
          if (typeof window !== 'undefined' && window.innerWidth <= 768) {
            setMobileSidebarOpen(prev => !prev);
          } else {
            setSidebarCollapsed(prev => !prev);
          }
        }}
        isSidebarCollapsed={sidebarCollapsed}
      />

      {/* Main Workspace Frame */}
      <div className="workspace-frame flex-1 min-h-0 flex overflow-hidden w-full min-w-0 relative">
        {/* Left Navigation Sidebar */}
        <Sidebar
          activeSection={activeSection}
          onNavigate={(sec) => {
            handleNavigate(sec);
            setMobileSidebarOpen(false);
          }}
          collapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed(!sidebarCollapsed)}
          mobileOpen={mobileSidebarOpen}
          onCloseMobile={() => setMobileSidebarOpen(false)}
          cecmContext={cecmContext}
        />

        {/* Viewport Main Container */}
        <main
          className={`main-content flex-1 min-h-0 w-full min-w-0 ${
            isImmersiveGis
              ? 'main-content-immersive overflow-hidden p-0 flex flex-col'
              : 'overflow-y-auto px-3 sm:px-6 lg:px-8 py-3 sm:py-6'
          }`}
        >
          <div className={isImmersiveGis ? 'w-full h-full flex-1 min-h-0 flex flex-col min-w-0' : 'w-full min-w-0'}>
            {activeSection === 'dashboard' && (
              user.role === 'governor' ? (
                <GovernorDashboard onNavigate={handleNavigate} />
              ) : (
                <GovernorAccessDenied
                  userRole={user.role}
                  userTitle={user.designation}
                  onNavigate={handleNavigate}
                />
              )
            )}

            {activeSection === 'access-denied-governor' && (
              <GovernorAccessDenied
                userRole={user.role}
                userTitle={user.designation}
                onNavigate={handleNavigate}
              />
            )}

            {activeSection === 'intelligence' && (
              <CountyIntelligence onNavigate={handleNavigate} />
            )}

            {activeSection === 'cecm-dashboard' && (
              <CecmDashboard onNavigate={handleNavigate} workspaceContext={cecmContext} />
            )}

            {activeSection === 'cecm-staff' && (
              <CecmStaffAndOfficers onNavigate={handleNavigate} />
            )}

            {activeSection === 'cecm-facilities' && (
              <CecmFacilitiesWorkspace
                docketId={user.docket_id || cecmContext?.docket?.id}
                docketName={cecmContext?.docket?.name || user.docket_name || undefined}
                isSuspended={cecmContext?.docket?.status === 'suspended'}
              />
            )}

            {activeSection === 'cecm-service-delivery' && (
              <DocketServiceDeliveryEngine
                docketId={user.docket_id || cecmContext?.docket?.id || 'health-services'}
                docketName={cecmContext?.docket?.name || user.docket_name || 'Assigned Docket'}
                isSuspended={cecmContext?.docket?.status === 'suspended'}
              />
            )}

            {activeSection === 'cecm-budget' && (
              <CecmFinancialOverview onNavigate={handleNavigate} />
            )}

            {activeSection === 'cecm-analytics' && (
              <CecmAnalyticsAndReports initialTab="analytics" />
            )}

            {activeSection === 'cecm-reports' && (
              <CecmAnalyticsAndReports initialTab="reports" />
            )}

            {activeSection === 'cecm-users' && (
              <DepartmentalUserManagement docketId={user.docket_id || undefined} />
            )}

            {activeSection === 'cecm-settings' && <CecmDocketSettings />}

            {activeSection === 'dockets' && (
              <DocketManagement
                onSelectProject={(projectId) => handleNavigate('projects', { selectedId: projectId })}
              />
            )}

            {(activeSection === 'projects' || activeSection.startsWith('projects-')) && (
              <ProjectManagement
                initialCreate={navigationParams?.create}
                selectedProjectId={navigationParams?.selectedId}
                initialView={
                  activeSection.startsWith('projects-')
                    ? (activeSection.replace('projects-', '') as any)
                    : 'dashboard'
                }
                onViewChange={(view) =>
                  handleNavigate(view === 'dashboard' ? 'projects-dashboard' : `projects-${view}`)
                }
              />
            )}

            {activeSection === 'gis' && (
              <GisInfrastructure
                onNavigateToProject={(projectId) => handleNavigate('projects', { selectedId: projectId })}
                onOpenSiteVerification={(projectId) => handleNavigate('field-verification', { projectId })}
                initialFilterDocket={navigationParams?.docketId || 'all'}
                initialFilterSubCounty={navigationParams?.subCounty || 'all'}
              />
            )}

            {activeSection === 'field-ops' && (
              <FieldOfficerWorkspace initialProjectId={navigationParams?.projectId} />
            )}

            {activeSection === 'field-verification' && !isAdminOnlyBlockedForUser('field-verification') && (
              <EngineerVerificationDashboard
                initialProjectId={navigationParams?.projectId}
                onNavigateToProject={(projectId) => handleNavigate('projects', { selectedId: projectId })}
              />
            )}

            {activeSection === 'roads' && <RoadsManagement />}

            {(activeSection === 'budgets' || activeSection === 'finance') && <FinanceCommandCenter />}

            {activeSection === 'hr' && <HumanResourceManagement />}

            {activeSection === 'self-service' && <EmployeeSelfServicePortal />}

            {activeSection === 'citizen' && <CitizenServicesManagement />}

            {activeSection === 'inspections' && <InspectionManagement />}

            {activeSection === 'assets' && <CountyAssetsCenter />}

            {activeSection === 'emergencies' && <EmergencyManagementCenter />}

            {activeSection === 'sector-intelligence' && <SectorIntelligenceCenter />}

            {activeSection === 'decisions' && <ExecutiveDecisions />}

            {activeSection === 'command-centre' && (
              user.role === 'governor' || user.role === 'deputy_governor' ? (
                <ExecutiveCommandCentre onNavigate={handleNavigate} />
              ) : (
                <GovernorAccessDenied
                  userRole={user.role}
                  userTitle={user.designation}
                  onNavigate={handleNavigate}
                />
              )
            )}

            {activeSection === 'workflows' && <DigitalWorkflowsCenter />}

            {activeSection === 'performance' && <PerformanceManagement />}

            {activeSection === 'reports' && <ReportsAnalytics />}

            {activeSection === 'notifications' && <NotificationsView onNavigate={handleNavigate} />}

            {activeSection === 'users' && !isAdminOnlyBlockedForUser('users') && <UserManagement />}

            {activeSection === 'pilot' && !isAdminOnlyBlockedForUser('pilot') && <PilotManagementCenter />}

            {activeSection === 'security' && !isAdminOnlyBlockedForUser('security') && <SecurityComplianceCenter />}

            {activeSection === 'audit' && !isAdminOnlyBlockedForUser('audit') && <AuditTrail />}

            {activeSection === 'monitoring' && !isAdminOnlyBlockedForUser('monitoring') && <OperationalMonitoringCenter />}

            {activeSection === 'settings' && !isAdminOnlyBlockedForUser('settings') && <SystemSettings />}
          </div>
        </main>
      </div>

      {/* Compact Mobile & Tablet Role-Adaptive Quick Navigation (<= 768px only) */}
      <MobileRoleBottomNav
        user={user}
        activeSection={activeSection}
        mobileSidebarOpen={mobileSidebarOpen}
        onNavigate={(sec) => {
          setMobileSidebarOpen(false);
          handleNavigate(sec);
        }}
        onToggleMenu={() => setMobileSidebarOpen(prev => !prev)}
        cecmContext={cecmContext}
      />
    </div>
  );
}

export default function App() {
  return (
    <BrandProvider>
      <AuthProvider>
        <RealtimeProvider>
          <MainApp />
        </RealtimeProvider>
      </AuthProvider>
    </BrandProvider>
  );
}
