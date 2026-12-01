import type {
  User,
  Docket,
  Project,
  ExecutiveMetrics,
  FeedEvent,
  ExecutiveDecision,
  BudgetVoteHead,
  Inspection,
  AuditLog,
  SpatialFeatureCollection,
  SpatialBoundaryCollection,
  GisDashboardSummary,
  FinancialYear,
  BudgetAllocation,
  BudgetRevision,
  ExpenditureRecord,
  ProcurementPlan,
  CountyContract,
  FinanceExecutiveMetrics,
  StaffRecord,
  EstablishmentRecord,
  RecruitmentRequisitionRecord,
  RecruitmentCandidateRecord,
  LeaveApplicationRecord,
  AttendanceLogRecord,
  PerformanceAppraisalRecord,
  TrainingProgrammeRecord,
  PayrollPeriodRecord,
  StaffDocumentRecord,
  OrganizationalUnitRecord,
  HrExecutiveMetrics,
  CitizenServiceRecord,
  CitizenServiceRequestRecord,
  CitizenRequestUpdateRecord,
  CitizenComplaintRecord,
  PublicConsultationRecord,
  ConsultationSubmissionRecord,
  CitizenNotificationLogRecord,
  CitizenExecutiveMetrics,
  CitizenProjectFeedbackRecord,
  SubcountyProjectRecord,
  PublicDocketSummary,
  AiExecutiveInsightRecord,
  AiProjectRiskAlertRecord,
  AiExecutiveReportRecord,
  AiActionItemRecord,
  AiKnowledgeDocumentRecord,
  AskEmc360AnswerPayload,
  SecurityTestCaseResult,
  SecurityTestRunRecord,
  DatabaseBackupRecord,
  ComplianceControlItem,
  TechnicalAuditReport,
  IctDashboardSummary,
  DepartmentalUsersResponse,
  InvitationValidationResponse,
  SeniorAccount,
  SeniorLeadershipRosterResponse,
  GeneralHrRequest,
  EmployeeSelfServiceProfileResponse,
  StaffServiceHistoryRecord,
  EmployeePaymentRecord,
  ProjectPhotoRecord,
  RevenueRecordItem,
  PayrollIntegrityExceptionRecord,
  PayrollRegistryEmployee,
  FinanceCommandCenterPayload,
  FinanceReportExport,
  ExecutiveCommandIntelligence,
  ElectronicDocumentRecord,
  DigitalCorrespondenceRecord,
  ProcurementWorkflowRecord,
  WorkflowApprovalStep,
  DocketKpiRecord,
  KpiScorecardsResponse,
  KpiPeriodicReport,
  DuplicateDetectionReport,
  PayrollReconciliationSummary,
  CountyAnnouncementRecord,
  CountySupplier,
  PaymentCertificateRecord,
  ContractExpiryAlert,
  RevenueCollectionCentre,
  RevenueIntelligencePayload,
  CountyAssetRecord,
  CountyAssetsSummary,
  CidpPriorityRecord,
  AnnualWorkPlanRecord,
  CountyRecordsSearchResponse,
  CountyRecordSearchItem,
  RecordAuditHistoryResponse,
  EmergencyIncidentRecord,
  EmergencyResourceRecord,
  EmergencyDispatchRecord,
  EmergencySummary,
  HealthFacilityRecord,
  HealthMonthlyReportRecord,
  HealthAnalyticsResponse,
  AgricultureProgrammeRecord,
  AgricultureFacilityRecord,
  AgricultureAnalyticsResponse,
  SlaPolicyRecord,
  SlaAnalyticsResponse,
  InteropConnectorRecord,
  InteropSyncLogRecord,
  InteropValidationResult,
  FieldSyncQueueItem,
  FieldSyncResultResponse,
  FieldSyncHistoryRecord,
  UnifiedNotificationCentrePayload,
  HealthFacilityOpsRecord,
  HealthMedicineInventoryRecord,
  MedicalStockMovementRecord,
  HealthInspectionRecord,
  HealthOpsAnalyticsResponse,
  HealthReconciliationReport,
  DocketRegisterCatalog,
  DocketFacilityRecord,
  DocketResourceRecord,
  DocketRegisterEntryRecord,
  DocketOperationalInspectionRecord,
  DocketPerformanceIntelligence,
  ServiceDeliveryRecord,
  ServiceDeliveryMetrics,
  ExecutiveDocketDrilldownResponse,
  CecmWorkspaceContext,
  CecmCommandCentrePayload,
  CecmFinancialOverviewPayload,
  CecmStaffDirectoryPayload,
  CecmGeneratedReport,
  ProjectCategoryConfig,
  ProjectDashboardAnalytics,
  ContractorSummary,
  ProjectFinancialsOverviewResponse,
  ProjectDocumentRecord,
  ProjectProgressUpdate,
  LiveOfficerMonitorResponse,
  GeofenceConfigRecord,
  FieldAssignmentRecord,
  LocationSharingSessionRecord,
  ProjectSiteVerificationPanelResponse,
} from '../types';

const TOKEN_KEY = 'emc360_auth_token';

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token);
}

export function removeStoredToken(): void {
  localStorage.removeItem(TOKEN_KEY);
}

export function getApiBaseUrl(): string {
  const raw = (import.meta.env.VITE_API_BASE_URL || '').trim();
  if (!raw) return '';
  return raw.replace(/\/+$/, '').replace(/\/api$/i, '');
}

export function resolveApiUrl(endpoint: string): string {
  if (/^https?:\/\//i.test(endpoint)) {
    return endpoint;
  }
  const normalizedPath = endpoint.startsWith('/api')
    ? endpoint
    : `/api${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;
  const base = getApiBaseUrl();
  return base ? `${base}${normalizedPath}` : normalizedPath;
}

const MAX_CONCURRENT_REQUESTS = 4;
let activeRequestCount = 0;
const requestQueue: Array<() => void> = [];
const inflightGetRequests = new Map<string, Promise<any>>();

function acquireRequestSlot(): Promise<void> {
  if (activeRequestCount < MAX_CONCURRENT_REQUESTS) {
    activeRequestCount += 1;
    return Promise.resolve();
  }
  return new Promise(resolve => {
    requestQueue.push(() => {
      activeRequestCount += 1;
      resolve();
    });
  });
}

function releaseRequestSlot(): void {
  activeRequestCount = Math.max(0, activeRequestCount - 1);
  const next = requestQueue.shift();
  if (next) next();
}

function computeRetryDelayMs(response: Response | null, attempt: number): number {
  if (response) {
    const retryAfter = response.headers.get('retry-after');
    if (retryAfter) {
      const parsedSeconds = Number(retryAfter);
      if (!Number.isNaN(parsedSeconds) && parsedSeconds > 0) {
        return Math.min(parsedSeconds * 1000, 6000);
      }
    }
  }
  const base = 450 * Math.pow(2, attempt);
  const jitter = Math.floor(Math.random() * 200);
  return Math.min(base + jitter, 5000);
}

async function executeRequest<T>(url: string, endpoint: string, options: RequestInit, headers: Record<string, string>): Promise<T> {
  const maxRetries = 3;
  let lastError: any = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    await acquireRequestSlot();
    let response: Response | null = null;
    try {
      response = await fetch(url, {
        ...options,
        headers,
      });
    } catch (err: any) {
      releaseRequestSlot();
      lastError = err;
      if (attempt < maxRetries) {
        await new Promise(res => setTimeout(res, computeRetryDelayMs(null, attempt)));
        continue;
      }
      throw err;
    }
    releaseRequestSlot();

    // Retry transient rate-limit (429) or gateway overload (502/503/504)
    if ((response.status === 429 || response.status === 502 || response.status === 503 || response.status === 504) && attempt < maxRetries) {
      await new Promise(res => setTimeout(res, computeRetryDelayMs(response, attempt)));
      continue;
    }

    if (!response.ok) {
      let errorMsg = `Server error (${response.status})`;
      try {
        const contentType = response.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          const errData = await response.json();
          errorMsg = errData.error || errData.message || errorMsg;
        } else {
          errorMsg = `Server returned status ${response.status} for ${endpoint}`;
        }
      } catch {
        // ignore
      }
      throw new Error(errorMsg);
    }

    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      const text = await response.text();
      try {
        return JSON.parse(text);
      } catch {
        throw new Error(`Endpoint ${endpoint} returned non-JSON response.`);
      }
    }

    return response.json();
  }

  throw lastError || new Error(`Failed request to ${endpoint}`);
}

async function request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string> || {}),
  };

  // Only set Content-Type if request includes a payload body
  if (options.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const url = resolveApiUrl(endpoint);
  const method = (options.method || 'GET').toUpperCase();

  if (method === 'GET' && !options.signal) {
    const cacheKey = `${url}::${token ? token.slice(-12) : 'anon'}`;
    const existing = inflightGetRequests.get(cacheKey);
    if (existing) {
      return existing as Promise<T>;
    }
    const promise = executeRequest<T>(url, endpoint, options, headers).finally(() => {
      inflightGetRequests.delete(cacheKey);
    });
    inflightGetRequests.set(cacheKey, promise);
    return promise;
  }

  return executeRequest<T>(url, endpoint, options, headers);
}

export const api = {
  // System & Auth
  getSystemStatus: () => request<{
    initialized: boolean;
    totalUsers: number;
    county: string;
    countyCode: string;
    headquarters: string;
    docketsConfigured: number;
    storageEngine: string;
    databaseLocation: string;
  }>('/system/status'),

  setupAdmin: (data: {
    nationalId: string;
    fullName: string;
    email: string;
    password: string;
    designation?: string;
    phone?: string;
  }) => request<{ message: string; token: string; user: User }>('/auth/setup-admin', {
    method: 'POST',
    body: JSON.stringify(data),
  }),

  login: (identifier: string, password: string) =>
    request<{ token: string; user: User }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password }),
    }),

  getMe: () => request<{ user: User }>('/auth/me'),

  seedCadres: () =>
    request<{ message: string; accounts: any[]; note: string }>('/auth/seed-cadres', {
      method: 'POST',
    }),

  getRoles: () =>
    request<{ role_key: string; display_title: string; description: string; hierarchy_level: number }[]>('/auth/roles'),

  // Module Templates
  getModuleTemplates: () => request<any[]>('/module-templates'),

  // Dockets
  getDockets: (params?: { search?: string; status?: string }) => {
    const query = new URLSearchParams();
    if (params?.search) query.set('search', params.search);
    if (params?.status) query.set('status', params.status);
    return request<Docket[]>(`/dockets${query.toString() ? `?${query.toString()}` : ''}`);
  },
  getDocket: (id: string) => request<Docket & { projectList: Project[]; departmentList: any[] }>(`/dockets/${id}`),
  validateDocket: (data: any) =>
    request<{ valid: boolean; errors?: string[]; preview?: any }>('/dockets/validate', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  createDocket: (data: any) =>
    request<{ message: string; id: string }>('/dockets', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  activateDocket: (id: string) =>
    request<{ message: string; result: any }>(`/dockets/${id}/activate`, {
      method: 'POST',
    }),
  suspendDocket: (id: string, reason: string) =>
    request<{ message: string; success: boolean }>(`/dockets/${id}/suspend`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),
  retryProvisioning: (id: string) =>
    request<{ message: string; result: any }>(`/dockets/${id}/retry-provisioning`, {
      method: 'POST',
    }),
  reconfigureModules: (id: string, operationalModules: string[]) =>
    request<{ message: string }>(`/dockets/${id}/reconfigure-modules`, {
      method: 'POST',
      body: JSON.stringify({ operationalModules }),
    }),
  getDocketAuditHistory: (id: string) =>
    request<any[]>(`/dockets/${id}/audit-history`),

  // Custom Forms Engine
  getCustomForms: (docketId: string) =>
    request<any[]>(`/dockets/${docketId}/forms`),
  getCustomForm: (formId: string) =>
    request<any>(`/forms/${formId}`),
  createCustomForm: (docketId: string, data: any) =>
    request<{ message: string; id: string }>(`/dockets/${docketId}/forms`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  publishCustomForm: (formId: string, data: any) =>
    request<{ message: string; version: number }>(`/forms/${formId}/publish`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  getFormSubmissions: (formId: string) =>
    request<any[]>(`/forms/${formId}/submissions`),
  submitCustomForm: (formId: string, responses: Record<string, any>) =>
    request<{ message: string; submissionId: string }>(`/forms/${formId}/submissions`, {
      method: 'POST',
      body: JSON.stringify({ responses }),
    }),

  // Service & Infrastructure Asset Register
  getDocketAssets: (docketId: string) =>
    request<any[]>(`/dockets/${docketId}/assets`),
  createDocketAsset: (docketId: string, data: any) =>
    request<{ message: string; id: string; assetCode: string }>(`/dockets/${docketId}/assets`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateDocketAsset: (assetId: string, data: any) =>
    request<{ message: string }>(`/assets/${assetId}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  // Periodic Reports
  getDocketReports: (docketId: string) =>
    request<any[]>(`/dockets/${docketId}/reports`),
  submitDocketReport: (docketId: string, data: any) =>
    request<{ message: string; id: string }>(`/dockets/${docketId}/reports`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateDocket: (id: string, data: any) =>
    request<{ message: string }>(`/dockets/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  // Metrics (Governor's Dashboard)
  getExecutiveMetrics: (filters: {
    docketId?: string;
    financialYear?: string;
    status?: string;
    subCounty?: string;
    startDate?: string;
    endDate?: string;
    granularity?: string;
  }) => {
    const params = new URLSearchParams();
    if (filters.docketId) params.set('docketId', filters.docketId);
    if (filters.financialYear) params.set('financialYear', filters.financialYear);
    if (filters.status) params.set('status', filters.status);
    if (filters.subCounty) params.set('subCounty', filters.subCounty);
    if (filters.startDate) params.set('startDate', filters.startDate);
    if (filters.endDate) params.set('endDate', filters.endDate);
    if (filters.granularity) params.set('granularity', filters.granularity);
    return request<ExecutiveMetrics>(`/metrics/executive-summary?${params.toString()}`);
  },

  // Projects
  getProjects: (filters?: {
    docketId?: string;
    status?: string;
    subCounty?: string;
    ward?: string;
    category?: string;
    projectType?: string;
    developmentProgramme?: string;
    financialYear?: string;
    search?: string;
  }) => {
    const params = new URLSearchParams();
    if (filters?.docketId) params.set('docketId', filters.docketId);
    if (filters?.status) params.set('status', filters.status);
    if (filters?.subCounty) params.set('subCounty', filters.subCounty);
    if (filters?.ward) params.set('ward', filters.ward);
    if (filters?.category && filters.category !== 'all') params.set('category', filters.category);
    if (filters?.projectType && filters.projectType !== 'all') params.set('projectType', filters.projectType);
    if (filters?.developmentProgramme && filters.developmentProgramme !== 'all') params.set('developmentProgramme', filters.developmentProgramme);
    if (filters?.financialYear) params.set('financialYear', filters.financialYear);
    if (filters?.search) params.set('search', filters.search);
    return request<Project[]>(`/projects?${params.toString()}`);
  },

  getProject: (id: string) => request<Project>(`/projects/${id}`),

  createProject: (data: any) =>
    request<{ message: string; id: string; projectCode: string }>('/projects', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  approveProject: (id: string) =>
    request<{ message: string }>(`/projects/${id}/approve`, {
      method: 'POST',
    }),

  addMilestone: (projectId: string, data: { title: string; dueDate: string; weightPercentage?: number }) =>
    request<{ message: string; id: string }>(`/projects/${projectId}/milestones`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateMilestone: (milestoneId: string, data: { status: string; completionDate?: string }) =>
    request<{ message: string; progress: number }>(`/projects/milestones/${milestoneId}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  // County Executive Live Feed
  getLiveFeed: (filters: { docketId?: string; severity?: string; limit?: number }) => {
    const params = new URLSearchParams();
    if (filters.docketId) params.set('docketId', filters.docketId);
    if (filters.severity) params.set('severity', filters.severity);
    if (filters.limit) params.set('limit', String(filters.limit));
    return request<{ connected: boolean; feedSource: string; count: number; items: FeedEvent[] }>(
      `/feed?${params.toString()}`
    );
  },

  // Executive Decisions
  getDecisions: (filters: { status?: string; docketId?: string }) => {
    const params = new URLSearchParams();
    if (filters.status) params.set('status', filters.status);
    if (filters.docketId) params.set('docketId', filters.docketId);
    return request<ExecutiveDecision[]>(`/decisions?${params.toString()}`);
  },

  createDecision: (data: any) =>
    request<{ message: string; id: string; decisionNumber: string }>('/decisions', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  actionDecision: (id: string, action: 'approved_by_governor' | 'declined', comment?: string) =>
    request<{ message: string }>(`/decisions/${id}/action`, {
      method: 'POST',
      body: JSON.stringify({ action, comment }),
    }),

  // Budgets
  getBudgets: (filters: { docketId?: string; financialYear?: string }) => {
    const params = new URLSearchParams();
    if (filters.docketId) params.set('docketId', filters.docketId);
    if (filters.financialYear) params.set('financialYear', filters.financialYear);
    return request<BudgetVoteHead[]>(`/budgets?${params.toString()}`);
  },

  createBudget: (data: any) =>
    request<{ message: string; id: string }>('/budgets', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  recordExpenditure: (budgetId: string, amount: number, description: string) =>
    request<{ message: string; currentExpenditure: number }>(`/budgets/${budgetId}/expenditure`, {
      method: 'POST',
      body: JSON.stringify({ amount, description }),
    }),

  // Inspections
  getInspections: (filters: { projectId?: string; docketId?: string; status?: string }) => {
    const params = new URLSearchParams();
    if (filters.projectId) params.set('projectId', filters.projectId);
    if (filters.docketId) params.set('docketId', filters.docketId);
    if (filters.status) params.set('status', filters.status);
    return request<Inspection[]>(`/inspections?${params.toString()}`);
  },

  createInspection: (data: any) =>
    request<{
      message: string;
      id: string;
      verificationStatus?: string;
      geofence?: {
        distanceMeters: number | null;
        configuredRadiusMeters: number;
        requiredAccuracyMeters: number;
        geofenceOutcome: string;
        withinRadius: boolean;
      };
    }>('/inspections', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  // Users
  getUsers: () => request<User[]>('/users'),
  provisionUser: (data: any) =>
    request<{ message: string; id: string }>('/users', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  toggleUserStatus: (id: string) =>
    request<{ message: string; is_active: number }>(`/users/${id}/toggle-status`, {
      method: 'POST',
    }),

  // County ICT Administrator — CECM Provisioning Authority
  getIctDashboardSummary: () =>
    request<IctDashboardSummary>('/ict/dashboard'),
  provisionCecm: (data: {
    nationalId: string;
    fullName: string;
    email: string;
    phone: string;
    docketId: string;
    designation?: string;
    appointmentLetterRef?: string;
    initialPassword?: string;
  }) =>
    request<{ message: string; cecm: any }>('/ict/cecms', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateCecm: (id: string, data: {
    fullName?: string;
    phone?: string;
    designation?: string;
    docketId?: string;
    appointmentLetterRef?: string;
  }) =>
    request<{ message: string }>(`/ict/cecms/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  toggleCecmStatus: (id: string) =>
    request<{ message: string; isActive: boolean }>(`/ict/cecms/${id}/toggle-status`, {
      method: 'POST',
    }),
  resendCecmInvite: (id: string) =>
    request<{ message: string; setupUrl: string; invitationToken: string; expiresAt: string }>(
      `/ict/cecms/${id}/resend-invite`,
      { method: 'POST' }
    ),

  // Senior Leadership & HR Administrator Provisioning (Governor, Deputy Governor, CECMs, HR Admins)
  getSeniorAccounts: () =>
    request<SeniorLeadershipRosterResponse>('/ict/senior-accounts'),

  provisionSeniorAccount: (data: {
    category: 'governor' | 'deputy_governor' | 'cecm' | 'hr_admin';
    role?: 'governor' | 'deputy_governor' | 'cecm' | 'hr_director' | 'hr_officer';
    nationalId: string;
    fullName: string;
    email: string;
    phone: string;
    designation?: string;
    docketId?: string;
    hrScope?: string;
    appointmentLetterRef?: string;
    initialPassword?: string;
  }) =>
    request<{ message: string; user: any }>('/ict/senior-accounts', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateSeniorAccount: (id: string, data: {
    fullName?: string;
    phone?: string;
    designation?: string;
    docketId?: string;
    hrScope?: string;
    appointmentLetterRef?: string;
  }) =>
    request<{ message: string }>(`/ict/senior-accounts/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  toggleSeniorAccountStatus: (id: string) =>
    request<{ message: string; isActive: boolean }>(`/ict/senior-accounts/${id}/toggle-status`, {
      method: 'POST',
    }),

  resendSeniorAccountInvite: (id: string) =>
    request<{ message: string; setupUrl: string; invitationToken: string; expiresAt: string }>(
      `/ict/senior-accounts/${id}/resend-invite`,
      { method: 'POST' }
    ),

  // Employee Self-Service & General HR Requests
  getSelfServiceProfile: () =>
    request<EmployeeSelfServiceProfileResponse>('/hr/self-service/profile'),

  getSelfServiceLeaves: () =>
    request<any[]>('/hr/self-service/leave-requests'),

  submitSelfServiceLeave: (data: {
    leave_type: string;
    start_date: string;
    end_date: string;
    reason: string;
    handover_to_staff_id?: string;
    handover_to_staff_name?: string;
  }) =>
    request<any>('/hr/self-service/leave-requests', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  getSelfServiceGeneralRequests: () =>
    request<GeneralHrRequest[]>('/hr/self-service/general-requests'),

  submitSelfServiceGeneralRequest: (data: {
    request_type: string;
    subject: string;
    description: string;
    urgency?: string;
    attachment_url?: string;
    docket_id?: string;
    department_id?: string;
  }) =>
    request<GeneralHrRequest>('/hr/self-service/general-requests', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  getGeneralHrRequests: (params?: { docket_id?: string; status?: string; request_type?: string }) => {
    const q = new URLSearchParams();
    if (params?.docket_id) q.set('docket_id', params.docket_id);
    if (params?.status) q.set('status', params.status);
    if (params?.request_type) q.set('request_type', params.request_type);
    return request<GeneralHrRequest[]>(`/hr/general-requests?${q.toString()}`);
  },

  processGeneralHrRequest: (id: string, data: { action: string; remarks?: string }) =>
    request<GeneralHrRequest>(`/hr/general-requests/${id}/process`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  // CECM Departmental User Registration & Oversight
  getDepartmentalUsers: (docketId?: string) =>
    request<DepartmentalUsersResponse>(
      `/cecm/departmental-users${docketId ? `?docketId=${docketId}` : ''}`
    ),
  provisionDepartmentalUser: (data: {
    nationalId: string;
    fullName: string;
    email: string;
    phone?: string;
    role: string;
    designation: string;
    subCounty?: string;
    ward?: string;
    assignedProjectId?: string;
    initialPassword?: string;
    docketId?: string;
  }) =>
    request<{ message: string; user: any }>('/cecm/departmental-users', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateDepartmentalUser: (id: string, data: {
    role?: string;
    designation?: string;
    phone?: string;
    subCounty?: string;
    ward?: string;
    assignedProjectId?: string;
  }) =>
    request<{ message: string }>(`/cecm/departmental-users/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  toggleDepartmentalUserStatus: (id: string) =>
    request<{ message: string; isActive: boolean }>(
      `/cecm/departmental-users/${id}/toggle-status`,
      { method: 'POST' }
    ),

  // Invitation Token Redemption
  validateInvitationToken: (token: string) =>
    request<InvitationValidationResponse>(`/auth/invitation/${token}`),
  completeInvitationSetup: (token: string, password: string) =>
    request<{ message: string; user: User; token: string }>(
      `/auth/invitation/${token}/complete-setup`,
      {
        method: 'POST',
        body: JSON.stringify({ password }),
      }
    ),

  // Audit Logs
  getAuditLogs: (filters: { resourceType?: string; action?: string; limit?: number }) => {
    const params = new URLSearchParams();
    if (filters.resourceType) params.set('resourceType', filters.resourceType);
    if (filters.action) params.set('action', filters.action);
    if (filters.limit) params.set('limit', String(filters.limit));
    return request<{ logs: AuditLog[] }>(`/audit-logs?${params.toString()}`);
  },

  // ===========================================================================
  // PHASE 3: LIVE COUNTY OPERATIONS & REAL-TIME EVENT APIS
  // ===========================================================================

  // Events Feed
  getEvents: (filters: {
    since?: string;
    docketId?: string;
    eventType?: string;
    severity?: string;
    search?: string;
    limit?: number;
  }) => {
    const params = new URLSearchParams();
    if (filters.since) params.set('since', filters.since);
    if (filters.docketId) params.set('docketId', filters.docketId);
    if (filters.eventType) params.set('eventType', filters.eventType);
    if (filters.severity) params.set('severity', filters.severity);
    if (filters.search) params.set('search', filters.search);
    if (filters.limit) params.set('limit', String(filters.limit));
    return request<{ count: number; events: any[] }>(`/events?${params.toString()}`);
  },

  // Project Progress Updates
  getProjectUpdates: (projectId: string) =>
    request<any[]>(`/projects/${projectId}/updates`),

  submitProjectUpdate: (projectId: string, data: any) =>
    request<{ message: string; updateId: string; progress: number; eventId: string }>(
      `/projects/${projectId}/updates`,
      {
        method: 'POST',
        body: JSON.stringify(data),
      }
    ),

  // Corrective Actions
  getCorrectiveActions: (filters: { docketId?: string; status?: string }) => {
    const params = new URLSearchParams();
    if (filters.docketId) params.set('docketId', filters.docketId);
    if (filters.status) params.set('status', filters.status);
    return request<any[]>(`/corrective-actions?${params.toString()}`);
  },

  createCorrectiveAction: (data: any) =>
    request<{ message: string; id: string }>('/corrective-actions', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  resolveCorrectiveAction: (id: string, resolutionNotes: string) =>
    request<{ message: string }>(`/corrective-actions/${id}/resolve`, {
      method: 'PUT',
      body: JSON.stringify({ resolutionNotes }),
    }),

  // Infrastructure Issues
  getInfrastructureIssues: (filters: { docketId?: string; status?: string; priority?: string }) => {
    const params = new URLSearchParams();
    if (filters.docketId) params.set('docketId', filters.docketId);
    if (filters.status) params.set('status', filters.status);
    if (filters.priority) params.set('priority', filters.priority);
    return request<any[]>(`/infrastructure-issues?${params.toString()}`);
  },

  createInfrastructureIssue: (data: any) =>
    request<{ message: string; id: string; issueCode: string }>('/infrastructure-issues', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateInfrastructureIssue: (id: string, data: any) =>
    request<{ message: string }>(`/infrastructure-issues/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  // Executive Actions Tracker
  getExecutiveActions: (filters: { docketId?: string; status?: string; priority?: string }) => {
    const params = new URLSearchParams();
    if (filters.docketId) params.set('docketId', filters.docketId);
    if (filters.status) params.set('status', filters.status);
    if (filters.priority) params.set('priority', filters.priority);
    return request<any[]>(`/executive-actions?${params.toString()}`);
  },

  createExecutiveAction: (data: any) =>
    request<{ message: string; id: string; actionCode: string }>('/executive-actions', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateExecutiveActionProgress: (id: string, data: any) =>
    request<{ message: string; newStatus: string; progress: number }>(
      `/executive-actions/${id}/progress`,
      {
        method: 'PUT',
        body: JSON.stringify(data),
      }
    ),

  verifyExecutiveAction: (id: string, reviewerComments?: string) =>
    request<{ message: string }>(`/executive-actions/${id}/verify`, {
      method: 'PUT',
      body: JSON.stringify({ reviewerComments }),
    }),

  // Notifications Centre
  getNotifications: (filters?: { unreadOnly?: boolean; priority?: string; limit?: number }) => {
    const params = new URLSearchParams();
    if (filters?.unreadOnly) params.set('unreadOnly', 'true');
    if (filters?.priority) params.set('priority', filters.priority);
    if (filters?.limit) params.set('limit', String(filters.limit));
    return request<{ unreadCount: number; notifications: any[] }>(
      `/notifications?${params.toString()}`
    );
  },

  markNotificationRead: (id: string) =>
    request<{ message: string }>(`/notifications/${id}/read`, {
      method: 'PUT',
    }),

  markAllNotificationsRead: () =>
    request<{ message: string }>('/notifications/read-all', {
      method: 'POST',
    }),

  getNotificationRules: () =>
    request<any[]>('/notification-rules'),

  toggleNotificationRule: (id: string) =>
    request<{ message: string; isActive: number }>(`/notification-rules/${id}/toggle`, {
      method: 'PUT',
    }),

  getNotificationPreferences: () =>
    request<any>('/notifications/preferences'),

  updateNotificationPreferences: (data: any) =>
    request<{ message: string }>('/notifications/preferences', {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  // Reusable Workflow Transitions
  transitionWorkflow: (data: {
    recordId: string;
    recordType: string;
    action: string;
    comments?: string;
    docketId?: string;
  }) =>
    request<{
      success: boolean;
      fromStatus: string;
      toStatus: string;
      recordId: string;
      message: string;
    }>('/workflow/transition', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  getWorkflowHistory: (recordId: string) =>
    request<any[]>(`/workflow/${recordId}/history`),

  // GIS & Spatial Intelligence
  getGisMetrics: () =>
    request<any>('/gis/metrics'),

  getGisDashboardSummary: () =>
    request<GisDashboardSummary>('/gis/dashboard-summary'),

  getGisFeatures: (filters?: {
    docketId?: string;
    docket_id?: string;
    category?: string;
    projectCategory?: string;
    projectStatus?: string;
    subCounty?: string;
    sub_county?: string;
    ward?: string;
    status?: string;
    financialYear?: string;
    fundingSource?: string;
    minBudget?: number | string;
    maxBudget?: number | string;
    minCompletion?: number | string;
    maxCompletion?: number | string;
    verificationStatus?: string;
    verification_status?: string;
    inspectionStatus?: string;
    search?: string;
    limit?: number;
  }) => {
    const params = new URLSearchParams();
    if (filters?.category && filters.category !== 'all') params.set('category', filters.category);
    if (filters?.projectCategory && filters.projectCategory !== 'all') params.set('projectCategory', filters.projectCategory);
    if (filters?.projectStatus && filters.projectStatus !== 'all') params.set('projectStatus', filters.projectStatus);
    if (filters?.docket_id || filters?.docketId) params.set('docket_id', (filters.docket_id || filters.docketId)!);
    if (filters?.sub_county || filters?.subCounty) params.set('sub_county', (filters.sub_county || filters.subCounty)!);
    if (filters?.ward && filters.ward !== 'all') params.set('ward', filters.ward);
    if (filters?.status && filters.status !== 'all') params.set('status', filters.status);
    if (filters?.financialYear && filters.financialYear !== 'all') params.set('financialYear', filters.financialYear);
    if (filters?.fundingSource && filters.fundingSource !== 'all') params.set('fundingSource', filters.fundingSource);
    if (filters?.minBudget !== undefined && filters.minBudget !== '') params.set('minBudget', String(filters.minBudget));
    if (filters?.maxBudget !== undefined && filters.maxBudget !== '') params.set('maxBudget', String(filters.maxBudget));
    if (filters?.minCompletion !== undefined && filters.minCompletion !== '') params.set('minCompletion', String(filters.minCompletion));
    if (filters?.maxCompletion !== undefined && filters.maxCompletion !== '') params.set('maxCompletion', String(filters.maxCompletion));
    if (filters?.verification_status || filters?.verificationStatus) params.set('verification_status', (filters.verification_status || filters.verificationStatus)!);
    if (filters?.inspectionStatus && filters.inspectionStatus !== 'all') params.set('inspectionStatus', filters.inspectionStatus);
    if (filters?.search) params.set('search', filters.search);
    if (filters?.limit) params.set('limit', String(filters.limit));
    return request<SpatialFeatureCollection>(`/gis/features?${params.toString()}`);
  },

  getGisIntelligence: (filters?: {
    docketId?: string;
    subCounty?: string;
    ward?: string;
    projectCategory?: string;
    status?: string;
    financialYear?: string;
    fundingSource?: string;
    minBudget?: number | string;
    maxBudget?: number | string;
    minCompletion?: number | string;
    maxCompletion?: number | string;
    inspectionStatus?: string;
    search?: string;
  }) => {
    const params = new URLSearchParams();
    if (filters?.docketId && filters.docketId !== 'all') params.set('docketId', filters.docketId);
    if (filters?.subCounty && filters.subCounty !== 'all') params.set('subCounty', filters.subCounty);
    if (filters?.ward && filters.ward !== 'all') params.set('ward', filters.ward);
    if (filters?.projectCategory && filters.projectCategory !== 'all') params.set('projectCategory', filters.projectCategory);
    if (filters?.status && filters.status !== 'all') params.set('status', filters.status);
    if (filters?.financialYear && filters.financialYear !== 'all') params.set('financialYear', filters.financialYear);
    if (filters?.fundingSource && filters.fundingSource !== 'all') params.set('fundingSource', filters.fundingSource);
    if (filters?.minBudget !== undefined && filters.minBudget !== '') params.set('minBudget', String(filters.minBudget));
    if (filters?.maxBudget !== undefined && filters.maxBudget !== '') params.set('maxBudget', String(filters.maxBudget));
    if (filters?.minCompletion !== undefined && filters.minCompletion !== '') params.set('minCompletion', String(filters.minCompletion));
    if (filters?.maxCompletion !== undefined && filters.maxCompletion !== '') params.set('maxCompletion', String(filters.maxCompletion));
    if (filters?.inspectionStatus && filters.inspectionStatus !== 'all') params.set('inspectionStatus', filters.inspectionStatus);
    if (filters?.search) params.set('search', filters.search);
    return request<import('../types').GisIntelligenceResponse>(`/gis/intelligence?${params.toString()}`);
  },

  getGisFeature: (id: string) =>
    request<any>(`/gis/features/${id}`),

  createGisFeature: (data: any) =>
    request<{ message: string; id: string; featureCode: string }>('/gis/features', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  getGisBoundaries: (boundaryType?: string, subCounty?: string) => {
    const params = new URLSearchParams();
    if (boundaryType) params.set('boundaryType', boundaryType);
    if (subCounty) params.set('subCounty', subCounty);
    return request<SpatialBoundaryCollection>(`/gis/boundaries?${params.toString()}`);
  },

  syncInfrastructure: (options?: { force?: boolean }) =>
    request<{
      success: boolean;
      totalDiscovered: number;
      imported: number;
      updated: number;
      quarantined: number;
      timestamp: string;
      sourcesCount: number;
    }>('/gis/sync', {
      method: 'POST',
      body: JSON.stringify(options || {}),
    }),

  getInfrastructureSyncStatus: () =>
    request<{
      lastSyncTimestamp: string | null;
      totalFeatures: number;
      countsByCategory: Record<string, number>;
      sources: Array<{
        sourceId: string;
        sourceName: string;
        custodian: string;
        category: string;
        updateFrequency: string;
        accessStatus: string;
        featureCount: number;
        lastChecked: string;
        licensing: string;
      }>;
      quarantinedCount: number;
      boundaryVerified: boolean;
    }>('/gis/sync-status'),

  getGisProjects: (filters?: {
    sub_county?: string;
    ward?: string;
    category?: string;
    docket_id?: string;
    status?: string;
    financial_year?: string;
    has_coords?: string;
  }) => {
    const params = new URLSearchParams();
    if (filters?.sub_county) params.set('sub_county', filters.sub_county);
    if (filters?.ward && filters.ward !== 'all') params.set('ward', filters.ward);
    if (filters?.category && filters.category !== 'all') params.set('category', filters.category);
    if (filters?.docket_id) params.set('docket_id', filters.docket_id);
    if (filters?.status) params.set('status', filters.status);
    if (filters?.financial_year) params.set('financial_year', filters.financial_year);
    if (filters?.has_coords) params.set('has_coords', filters.has_coords);
    return request<any[]>(`/gis/projects?${params.toString()}`);
  },

  getUnlocatedProjects: (filters?: { docketId?: string; subCounty?: string }) => {
    const params = new URLSearchParams();
    if (filters?.docketId) params.set('docket_id', filters.docketId);
    if (filters?.subCounty) params.set('sub_county', filters.subCounty);
    return request<{ count: number; records: any[] }>(`/gis/unlocated?${params.toString()}`);
  },

  locateProject: (projectId: string, data: {
    latitude: number;
    longitude: number;
    elevationAsl?: number;
    verificationStatus?: string;
    accuracyMeters?: number;
    featureCategory?: string;
    verificationSource?: string;
    verifiedByName?: string;
  }) =>
    request<{
      message: string;
      success: boolean;
      latitude: number;
      longitude: number;
      verificationStatus: string;
    }>(`/gis/projects/${projectId}/locate`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateProjectLocation: (projectId: string, data: {
    latitude: number;
    longitude: number;
    sub_county?: string;
    ward?: string;
    verification_status?: string;
    verification_source?: string;
    verified_by?: string;
  }) =>
    request<any>(`/gis/projects/${projectId}/location`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  validateGisImport: (content: string, fileType: 'geojson' | 'csv' = 'geojson') =>
    request<any>('/gis/import/validate', {
      method: 'POST',
      body: JSON.stringify({ content, fileType }),
    }),

  commitGisImport: (data: {
    records: any[];
    filename?: string;
    fileType?: string;
    conflictResolution?: 'skip' | 'overwrite';
  }) =>
    request<{ message: string; committedCount: number }>('/gis/import/commit', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  getGisImportLogs: () =>
    request<any[]>('/gis/import/logs'),

  importGeoJson: (data: {
    geojson: any;
    imported_by?: string;
    conflict_strategy?: 'skip' | 'replace' | 'append';
  }) =>
    request<{ success: boolean; logId: string; total: number; valid: number; invalid: number; message: string }>('/gis/import', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  // =========================================================================
  // Phase 5: Finance, Budget, Procurement & Expenditure
  // =========================================================================

  getFinancialYears: () =>
    request<FinancialYear[]>('/finance/years'),

  createFinancialYear: (data: Partial<FinancialYear> & { name: string; startDate: string; endDate: string }) =>
    request<FinancialYear>('/finance/years', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  getBudgetAllocations: (filters?: {
    financialYear?: string;
    docketId?: string;
    classification?: string;
    status?: string;
    search?: string;
  }) => {
    const params = new URLSearchParams();
    if (filters?.financialYear) params.append('financialYear', filters.financialYear);
    if (filters?.docketId) params.append('docketId', filters.docketId);
    if (filters?.classification) params.append('classification', filters.classification);
    if (filters?.status) params.append('status', filters.status);
    if (filters?.search) params.append('search', filters.search);
    return request<BudgetAllocation[]>(`/finance/allocations?${params.toString()}`);
  },

  getBudgetAllocation: (id: string) =>
    request<BudgetAllocation>(`/finance/allocations/${id}`),

  createBudgetAllocation: (data: any) =>
    request<BudgetAllocation>('/finance/allocations', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  getBudgetRevisions: (allocationId?: string) => {
    const params = allocationId ? `?allocationId=${allocationId}` : '';
    return request<BudgetRevision[]>(`/finance/revisions${params}`);
  },

  createBudgetRevision: (data: any) =>
    request<BudgetRevision>('/finance/revisions', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  approveBudgetRevision: (revisionId: string) =>
    request<BudgetRevision>(`/finance/revisions/${revisionId}/approve`, {
      method: 'POST',
    }),

  getExpenditures: (filters?: {
    financialYear?: string;
    docketId?: string;
    status?: string;
    allocationId?: string;
    projectId?: string;
    search?: string;
  }) => {
    const params = new URLSearchParams();
    if (filters?.financialYear) params.append('financialYear', filters.financialYear);
    if (filters?.docketId) params.append('docketId', filters.docketId);
    if (filters?.status) params.append('status', filters.status);
    if (filters?.allocationId) params.append('allocationId', filters.allocationId);
    if (filters?.projectId) params.append('projectId', filters.projectId);
    if (filters?.search) params.append('search', filters.search);
    return request<ExpenditureRecord[]>(`/finance/expenditures?${params.toString()}`);
  },

  recordExpenditureVoucher: (data: any) =>
    request<ExpenditureRecord>('/finance/expenditures', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  reviewExpenditure: (id: string) =>
    request<ExpenditureRecord>(`/finance/expenditures/${id}/review`, {
      method: 'POST',
    }),

  approveExpenditure: (id: string) =>
    request<ExpenditureRecord>(`/finance/expenditures/${id}/approve`, {
      method: 'POST',
    }),

  postExpenditureToLedger: (id: string, externalRef?: string) =>
    request<ExpenditureRecord>(`/finance/expenditures/${id}/post`, {
      method: 'POST',
      body: JSON.stringify({ externalRef }),
    }),

  reverseExpenditure: (id: string, reason: string) =>
    request<ExpenditureRecord>(`/finance/expenditures/${id}/reverse`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),

  getProcurementPlans: (filters?: {
    financialYear?: string;
    docketId?: string;
    status?: string;
    category?: string;
    agpoTarget?: string;
  }) => {
    const params = new URLSearchParams();
    if (filters?.financialYear) params.append('financialYear', filters.financialYear);
    if (filters?.docketId) params.append('docketId', filters.docketId);
    if (filters?.status) params.append('status', filters.status);
    if (filters?.category) params.append('category', filters.category);
    if (filters?.agpoTarget) params.append('agpoTarget', filters.agpoTarget);
    return request<ProcurementPlan[]>(`/finance/procurement?${params.toString()}`);
  },

  createProcurementPlan: (data: any) =>
    request<ProcurementPlan>('/finance/procurement', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateProcurementStatus: (id: string, status: string) =>
    request<ProcurementPlan>(`/finance/procurement/${id}/status`, {
      method: 'POST',
      body: JSON.stringify({ status }),
    }),

  getContracts: (filters?: { docketId?: string; status?: string; projectId?: string }) => {
    const params = new URLSearchParams();
    if (filters?.docketId) params.append('docketId', filters.docketId);
    if (filters?.status) params.append('status', filters.status);
    if (filters?.projectId) params.append('projectId', filters.projectId);
    return request<CountyContract[]>(`/finance/contracts?${params.toString()}`);
  },

  getContract: (id: string) =>
    request<CountyContract>(`/finance/contracts/${id}`),

  recordContractVariation: (contractId: string, data: { variationAmount: number; justification: string; approvalRef: string }) =>
    request<CountyContract>(`/finance/contracts/${contractId}/variations`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  getFinanceMetrics: (financialYear?: string, docketId?: string) => {
    const params = new URLSearchParams();
    if (financialYear) params.append('financialYear', financialYear);
    if (docketId) params.append('docketId', docketId);
    return request<FinanceExecutiveMetrics>(`/finance/metrics?${params.toString()}`);
  },

  // =========================================================================
  // PHASE 6: HUMAN RESOURCE MANAGEMENT API CLIENT METHODS
  // =========================================================================

  getHrMetrics: () => request<HrExecutiveMetrics>('/hr/metrics'),

  getStaffList: (filters?: {
    docket_id?: string;
    department_id?: string;
    sub_county?: string;
    employment_type?: string;
    employment_status?: string;
    search?: string;
    include_archived?: boolean;
    limit?: number;
    offset?: number;
  }) => {
    const params = new URLSearchParams();
    if (filters?.docket_id) params.append('docket_id', filters.docket_id);
    if (filters?.department_id) params.append('department_id', filters.department_id);
    if (filters?.sub_county) params.append('sub_county', filters.sub_county);
    if (filters?.employment_type) params.append('employment_type', filters.employment_type);
    if (filters?.employment_status) params.append('employment_status', filters.employment_status);
    if (filters?.search) params.append('search', filters.search);
    if (filters?.include_archived) params.append('include_archived', 'true');
    if (filters?.limit) params.append('limit', String(filters.limit));
    if (filters?.offset) params.append('offset', String(filters.offset));
    return request<{ records: StaffRecord[]; total: number }>(`/hr/staff?${params.toString()}`);
  },

  getStaffById: (id: string) => request<StaffRecord>(`/hr/staff/${id}`),

  createStaffRecord: (data: any) =>
    request<StaffRecord>('/hr/staff', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  bulkRegisterStaff: (workers: any[]) =>
    request<{ registered: number; updated: number; skipped: number; total: number; errors: string[] }>('/hr/staff/bulk', {
      method: 'POST',
      body: JSON.stringify({ workers }),
    }),

  onboardCountyRoster: () =>
    request<{ success: boolean; registered: number; updated: number; skipped: number; total: number; message: string }>('/hr/staff/onboard-roster', {
      method: 'POST',
      body: JSON.stringify({}),
    }),

  getRosterTemplate: () => request<any[]>('/hr/staff/roster-template'),

  updateStaffRecord: (id: string, data: any) =>
    request<StaffRecord>(`/hr/staff/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  archiveStaffRecord: (id: string, reason: string) =>
    request<{ success: boolean; message: string }>(`/hr/staff/${id}`, {
      method: 'DELETE',
      body: JSON.stringify({ reason }),
    }),

  getEstablishment: (docketId?: string) => {
    const params = new URLSearchParams();
    if (docketId) params.append('docket_id', docketId);
    return request<EstablishmentRecord[]>(`/hr/establishment?${params.toString()}`);
  },

  createEstablishmentPosition: (data: any) =>
    request<EstablishmentRecord>('/hr/establishment', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  getOrganizationalUnits: () => request<OrganizationalUnitRecord[]>('/hr/org-units'),

  getRecruitmentRequisitions: (docketId?: string) => {
    const params = new URLSearchParams();
    if (docketId) params.append('docket_id', docketId);
    return request<RecruitmentRequisitionRecord[]>(`/hr/requisitions?${params.toString()}`);
  },

  createRecruitmentRequisition: (data: any) =>
    request<RecruitmentRequisitionRecord>('/hr/requisitions', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateRecruitmentStatus: (id: string, status: string, cpsb_reference?: string | null) =>
    request<RecruitmentRequisitionRecord>(`/hr/requisitions/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, cpsb_reference }),
    }),

  getCandidatesByRequisition: (requisitionId: string) =>
    request<RecruitmentCandidateRecord[]>(`/hr/requisitions/${requisitionId}/candidates`),

  getLeaveApplications: (filters?: { staff_id?: string; docket_id?: string; status?: string }) => {
    const params = new URLSearchParams();
    if (filters?.staff_id) params.append('staff_id', filters.staff_id);
    if (filters?.docket_id) params.append('docket_id', filters.docket_id);
    if (filters?.status) params.append('status', filters.status);
    return request<LeaveApplicationRecord[]>(`/hr/leaves?${params.toString()}`);
  },

  submitLeaveApplication: (data: any) =>
    request<LeaveApplicationRecord>('/hr/leaves', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  processLeaveApplication: (id: string, action: string, remarks?: string) =>
    request<LeaveApplicationRecord>(`/hr/leaves/${id}/process`, {
      method: 'PATCH',
      body: JSON.stringify({ action, remarks }),
    }),

  getAttendanceLogs: (filters?: { date?: string; docket_id?: string }) => {
    const params = new URLSearchParams();
    if (filters?.date) params.append('date', filters.date);
    if (filters?.docket_id) params.append('docket_id', filters.docket_id);
    return request<AttendanceLogRecord[]>(`/hr/attendance?${params.toString()}`);
  },

  logAttendance: (data: any) =>
    request<AttendanceLogRecord>('/hr/attendance', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  getAppraisals: (filters?: { staff_id?: string; docket_id?: string; cycle_year?: string }) => {
    const params = new URLSearchParams();
    if (filters?.staff_id) params.append('staff_id', filters.staff_id);
    if (filters?.docket_id) params.append('docket_id', filters.docket_id);
    if (filters?.cycle_year) params.append('cycle_year', filters.cycle_year);
    return request<PerformanceAppraisalRecord[]>(`/hr/appraisals?${params.toString()}`);
  },

  submitAppraisal: (data: any) =>
    request<PerformanceAppraisalRecord>('/hr/appraisals', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  reviewAppraisalBySupervisor: (id: string, data: { supervisor_score: number; supervisor_comments: string; identified_training_needs: string }) =>
    request<PerformanceAppraisalRecord>(`/hr/appraisals/${id}/supervisor-review`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  finalizeAppraisalByHr: (id: string, reviewer_cecm_comments: string) =>
    request<PerformanceAppraisalRecord>(`/hr/appraisals/${id}/finalize`, {
      method: 'PATCH',
      body: JSON.stringify({ reviewer_cecm_comments }),
    }),

  getTrainingProgrammes: (docketId?: string) => {
    const params = new URLSearchParams();
    if (docketId) params.append('docket_id', docketId);
    return request<TrainingProgrammeRecord[]>(`/hr/training?${params.toString()}`);
  },

  createTrainingProgramme: (data: any) =>
    request<TrainingProgrammeRecord>('/hr/training', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  getPayrollPeriods: () => request<PayrollPeriodRecord[]>('/hr/payroll'),

  authorizePayrollPeriod: (id: string) =>
    request<PayrollPeriodRecord>(`/hr/payroll/${id}/authorize`, {
      method: 'PATCH',
    }),

  getStaffDocuments: (staffId: string) => request<StaffDocumentRecord[]>(`/hr/staff/${staffId}/documents`),

  addStaffDocument: (staffId: string, data: any) =>
    request<StaffDocumentRecord>(`/hr/staff/${staffId}/documents`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  // ==========================================
  // Phase 7: Citizen Services & Public Participation API
  // ==========================================
  getCitizenServices: (filters?: { docketId?: string; category?: string; search?: string }) => {
    const params = new URLSearchParams();
    if (filters?.docketId && filters.docketId !== 'all') params.append('docketId', filters.docketId);
    if (filters?.category && filters.category !== 'all') params.append('category', filters.category);
    if (filters?.search) params.append('search', filters.search);
    return request<CitizenServiceRecord[]>(`/citizen/directory?${params.toString()}`);
  },

  getCitizenServiceById: (id: string) => request<CitizenServiceRecord>(`/citizen/directory/${id}`),

  createCitizenService: (data: any) =>
    request<CitizenServiceRecord>('/citizen/directory', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateCitizenService: (id: string, data: any) =>
    request<CitizenServiceRecord>(`/citizen/directory/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  submitCitizenRequest: (data: any) =>
    request<CitizenServiceRequestRecord>('/citizen/requests', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  trackCitizenRequest: (trackingNumber: string) =>
    request<{ request: Partial<CitizenServiceRequestRecord> | null; publicUpdates: CitizenRequestUpdateRecord[] }>(
      `/citizen/requests/track/${encodeURIComponent(trackingNumber)}`
    ),

  submitCitizenFeedback: (trackingNumber: string, rating: number, feedback?: string) =>
    request<{ success: boolean; message: string }>(
      `/citizen/requests/track/${encodeURIComponent(trackingNumber)}/feedback`,
      {
        method: 'POST',
        body: JSON.stringify({ rating, feedback }),
      }
    ),

  getCitizenMetrics: (filters?: { docketId?: string; subCounty?: string }) => {
    const params = new URLSearchParams();
    if (filters?.docketId && filters.docketId !== 'all') params.append('docketId', filters.docketId);
    if (filters?.subCounty && filters.subCounty !== 'all') params.append('subCounty', filters.subCounty);
    return request<CitizenExecutiveMetrics>(`/citizen/metrics?${params.toString()}`);
  },

  getCitizenRequests: (filters?: {
    docketId?: string;
    status?: string;
    subCounty?: string;
    priority?: string;
    overdueOnly?: boolean;
    search?: string;
  }) => {
    const params = new URLSearchParams();
    if (filters?.docketId && filters.docketId !== 'all') params.append('docketId', filters.docketId);
    if (filters?.status && filters.status !== 'all') params.append('status', filters.status);
    if (filters?.subCounty && filters.subCounty !== 'all') params.append('subCounty', filters.subCounty);
    if (filters?.priority && filters.priority !== 'all') params.append('priority', filters.priority);
    if (filters?.overdueOnly) params.append('overdueOnly', 'true');
    if (filters?.search) params.append('search', filters.search);
    return request<CitizenServiceRequestRecord[]>(`/citizen/requests?${params.toString()}`);
  },

  getCitizenRequestDetail: (id: string) =>
    request<{ request: CitizenServiceRequestRecord; updates: CitizenRequestUpdateRecord[] }>(`/citizen/requests/${id}`),

  updateCitizenRequestStatus: (
    id: string,
    data: {
      newStatus: string;
      message: string;
      resolution_summary?: string;
      reopen_reason?: string;
      is_internal_only?: boolean;
    }
  ) =>
    request<CitizenServiceRequestRecord>(`/citizen/requests/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  assignCitizenRequest: (id: string, data: { assignedToUserId: string; assignedToName: string; note?: string }) =>
    request<CitizenServiceRequestRecord>(`/citizen/requests/${id}/assign`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  addCitizenInternalNote: (id: string, message: string) =>
    request<CitizenRequestUpdateRecord>(`/citizen/requests/${id}/internal-notes`, {
      method: 'POST',
      body: JSON.stringify({ message }),
    }),

  linkCitizenRequestProject: (id: string, projectId: string | null) =>
    request<{ success: boolean; message: string }>(`/citizen/requests/${id}/link-project`, {
      method: 'PATCH',
      body: JSON.stringify({ projectId }),
    }),

  getCitizenComplaints: (filters?: {
    docketId?: string;
    category?: string;
    investigationStatus?: string;
    priority?: string;
    search?: string;
  }) => {
    const params = new URLSearchParams();
    if (filters?.docketId && filters.docketId !== 'all') params.append('docketId', filters.docketId);
    if (filters?.category && filters.category !== 'all') params.append('category', filters.category);
    if (filters?.investigationStatus && filters.investigationStatus !== 'all')
      params.append('investigationStatus', filters.investigationStatus);
    if (filters?.priority && filters.priority !== 'all') params.append('priority', filters.priority);
    if (filters?.search) params.append('search', filters.search);
    return request<CitizenComplaintRecord[]>(`/citizen/complaints?${params.toString()}`);
  },

  getCitizenComplaintDetail: (id: string) => request<CitizenComplaintRecord>(`/citizen/complaints/${id}`),

  submitCitizenComplaint: (data: any) =>
    request<CitizenComplaintRecord>('/citizen/complaints', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  investigateCitizenComplaint: (id: string, data: any) =>
    request<CitizenComplaintRecord>(`/citizen/complaints/${id}/investigate`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  escalateCitizenComplaint: (
    id: string,
    data: { escalated_to: string; escalation_reason: string; conflict_of_interest_noted?: boolean }
  ) =>
    request<CitizenComplaintRecord>(`/citizen/complaints/${id}/escalate`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  getCitizenConsultations: (filters?: { docketId?: string; status?: string }) => {
    const params = new URLSearchParams();
    if (filters?.docketId && filters.docketId !== 'all') params.append('docketId', filters.docketId);
    if (filters?.status && filters.status !== 'all') params.append('status', filters.status);
    return request<PublicConsultationRecord[]>(`/citizen/consultations?${params.toString()}`);
  },

  getCitizenConsultationDetail: (id: string) => request<PublicConsultationRecord>(`/citizen/consultations/${id}`),

  submitConsultationMemorandum: (consultationId: string, data: any) =>
    request<ConsultationSubmissionRecord>(`/citizen/consultations/${consultationId}/submit`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  getConsultationSubmissions: (consultationId: string) =>
    request<ConsultationSubmissionRecord[]>(`/citizen/consultations/${consultationId}/submissions`),

  createCitizenConsultation: (data: any) =>
    request<PublicConsultationRecord>('/citizen/consultations', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  publishConsultationOutcomes: (id: string, data: any) =>
    request<PublicConsultationRecord>(`/citizen/consultations/${id}/publish-outcomes`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  getCitizenMapReports: () =>
    request<
      Array<{
        id: string;
        tracking_number: string;
        service_category: string;
        subject: string;
        docket_id: string;
        sub_county: string;
        ward: string | null;
        latitude: number;
        longitude: number;
        priority: string;
        status: string;
        created_at: string;
      }>
    >('/citizen/map-reports'),

  getCitizenNotificationLogs: (limit?: number) =>
    request<CitizenNotificationLogRecord[]>(`/citizen/notifications${limit ? `?limit=${limit}` : ''}`),

  getCitizenSubcountyProjects: (filters?: { subCounty?: string; docketId?: string; search?: string }) => {
    const params = new URLSearchParams();
    if (filters?.subCounty && filters.subCounty !== 'all') params.append('subCounty', filters.subCounty);
    if (filters?.docketId && filters.docketId !== 'all') params.append('docketId', filters.docketId);
    if (filters?.search) params.append('search', filters.search);
    return request<SubcountyProjectRecord[]>(`/citizen/subcounty-projects?${params.toString()}`);
  },

  getCitizenDockets: () =>
    request<PublicDocketSummary[]>('/citizen/dockets'),

  getCitizenProjectFeedback: (filters?: { subCounty?: string; docketId?: string; projectId?: string; search?: string; limit?: number }) => {
    const params = new URLSearchParams();
    if (filters?.subCounty && filters.subCounty !== 'all') params.append('subCounty', filters.subCounty);
    if (filters?.docketId && filters.docketId !== 'all') params.append('docketId', filters.docketId);
    if (filters?.projectId) params.append('projectId', filters.projectId);
    if (filters?.search) params.append('search', filters.search);
    if (filters?.limit) params.append('limit', String(filters.limit));
    return request<CitizenProjectFeedbackRecord[]>(`/citizen/project-feedback?${params.toString()}`);
  },

  submitCitizenProjectFeedback: (data: {
    projectId?: string;
    projectName: string;
    docketId?: string;
    subCounty: string;
    ward?: string;
    citizenName?: string;
    isAnonymous?: boolean;
    reactionType?: string;
    rating?: number;
    feedbackText: string;
  }) =>
    request<CitizenProjectFeedbackRecord>('/citizen/project-feedback', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  likeCitizenProjectFeedback: (id: string) =>
    request<{ success: boolean; likes_count: number }>(`/citizen/project-feedback/${id}/like`, {
      method: 'POST',
    }),

  // Phase 8: AI Intelligence & Executive Decision Support
  getAiStatus: () =>
    request<{
      configured: boolean;
      model: string;
      reasoningModel: string;
      provider: string;
      capabilities: string[];
      notice: string;
    }>('/ai/status'),

  getAiInsights: (filters?: { docketId?: string; status?: string }) => {
    const params = new URLSearchParams();
    if (filters?.docketId && filters.docketId !== 'all') params.append('docketId', filters.docketId);
    if (filters?.status && filters.status !== 'all') params.append('status', filters.status);
    return request<AiExecutiveInsightRecord[]>(`/ai/insights?${params.toString()}`);
  },

  acknowledgeAiInsight: (id: string) =>
    request<{ success: boolean; message: string }>(`/ai/insights/${id}/acknowledge`, {
      method: 'PATCH',
    }),

  getAiRiskAlerts: (filters?: { docketId?: string; severity?: string; reviewStatus?: string }) => {
    const params = new URLSearchParams();
    if (filters?.docketId && filters.docketId !== 'all') params.append('docketId', filters.docketId);
    if (filters?.severity && filters.severity !== 'all') params.append('severity', filters.severity);
    if (filters?.reviewStatus && filters.reviewStatus !== 'all') params.append('reviewStatus', filters.reviewStatus);
    return request<AiProjectRiskAlertRecord[]>(`/ai/risk-alerts?${params.toString()}`);
  },

  reviewAiRiskAlert: (id: string, data: { review_status: string; review_notes?: string }) =>
    request<{ success: boolean; message: string }>(`/ai/risk-alerts/${id}/review`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  getAiActionItems: (filters?: { docketId?: string; status?: string; priority?: string }) => {
    const params = new URLSearchParams();
    if (filters?.docketId && filters.docketId !== 'all') params.append('docketId', filters.docketId);
    if (filters?.status && filters.status !== 'all') params.append('status', filters.status);
    if (filters?.priority && filters.priority !== 'all') params.append('priority', filters.priority);
    return request<AiActionItemRecord[]>(`/ai/actions?${params.toString()}`);
  },

  createAiActionItem: (data: {
    title: string;
    description: string;
    source_insight_id?: string;
    supporting_evidence?: string;
    responsible_officer_name: string;
    responsible_docket_id: string;
    priority?: string;
    due_date: string;
    related_project_id?: string;
    related_project_title?: string;
  }) =>
    request<AiActionItemRecord>('/ai/actions', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateAiActionStatus: (id: string, data: { status: string; completion_notes?: string }) =>
    request<{ success: boolean; message: string }>(`/ai/actions/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  getAiReports: (filters?: { reportType?: string; docketId?: string }) => {
    const params = new URLSearchParams();
    if (filters?.reportType && filters.reportType !== 'all') params.append('reportType', filters.reportType);
    if (filters?.docketId && filters.docketId !== 'all') params.append('docketId', filters.docketId);
    return request<AiExecutiveReportRecord[]>(`/ai/reports?${params.toString()}`);
  },

  generateAiReport: (data: {
    title?: string;
    report_type: string;
    reporting_period: string;
    docket_id?: string;
    project_id?: string;
  }) =>
    request<AiExecutiveReportRecord>('/ai/reports/generate', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  approveAiReport: (id: string) =>
    request<{ success: boolean; message: string }>(`/ai/reports/${id}/approve`, {
      method: 'PATCH',
    }),

  askEmc360: (query: string) =>
    request<AskEmc360AnswerPayload>('/ai/ask', {
      method: 'POST',
      body: JSON.stringify({ query }),
    }),

  getAiKnowledgeDocuments: () => request<AiKnowledgeDocumentRecord[]>('/ai/knowledge'),

  // Phase 9: Security, Compliance, Testing & Disaster Recovery
  getTechnicalAuditReport: () => request<TechnicalAuditReport>('/security/audit-report'),

  runSecurityTests: () =>
    request<{
      runId: string;
      totalTests: number;
      passedTests: number;
      failedTests: number;
      durationMs: number;
      tests: SecurityTestCaseResult[];
    }>('/security/run-tests', {
      method: 'POST',
    }),

  getSecurityTestRuns: () => request<SecurityTestRunRecord[]>('/security/test-runs'),

  getComplianceMatrix: () => request<ComplianceControlItem[]>('/security/compliance-matrix'),

  createDatabaseBackup: () =>
    request<DatabaseBackupRecord>('/system/backup', {
      method: 'POST',
    }),

  getDatabaseBackups: () => request<DatabaseBackupRecord[]>('/system/backups'),

  verifyDatabaseIntegrity: () =>
    request<{
      ok: boolean;
      integrityMessage: string;
      foreignKeyViolations: number;
      walMode: string;
      timestamp: string;
    }>('/system/verify-integrity', {
      method: 'POST',
    }),

  testRestoreSnapshot: (id: string) =>
    request<{
      success: boolean;
      backupId: string;
      filename: string;
      integrityResult: string;
      verifiedTables: Record<string, number>;
      restorationLatencyMs: number;
      message: string;
    }>(`/system/restore-test/${id}`, {
      method: 'POST',
    }),

  logoutUser: () =>
    request<{ success: boolean; message: string }>('/auth/logout', {
      method: 'POST',
    }),

  changePassword: (data: { currentPassword: string; newPassword: string }) =>
    request<{ success: boolean; message: string; token?: string }>('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  // Project Geolocation & Photos
  geolocateProject: (
    id: string,
    data: {
      geometryType: string;
      coordinates: any;
      elevationAsl?: number;
      verificationStatus?: string;
      verificationSource?: string;
      locationSourceType?: 'device_gps' | 'manual_entry';
      accuracyMeters?: number | null;
      capturedAt?: string | null;
    }
  ) =>
    request<{ message: string; geometryType: string; latitude: number; longitude: number; locationSourceType?: string; geojson: any }>(`/projects/${id}/geolocation`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  getProjectPhotos: (projectId: string) =>
    request<ProjectPhotoRecord[]>(`/projects/${projectId}/photos`),

  uploadProjectPhoto: (projectId: string, data: any) =>
    request<{ message: string; id: string }>(`/projects/${projectId}/photos`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  getFeaturePhotos: (featureId: string) =>
    request<any[]>(`/gis/features/${featureId}/photos`),

  uploadFeaturePhoto: (featureId: string, data: any) =>
    request<{ message: string; success: boolean; id: string; photo: any }>(`/gis/features/${featureId}/photos`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  submitProjectProgressReport: (projectId: string, data: any) =>
    request<{ message: string; id: string }>(`/projects/${projectId}/progress-reports`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  // HR Service History & Employee Payment Records
  getStaffServiceHistory: (staffId: string) =>
    request<StaffServiceHistoryRecord[]>(`/hr/staff/${staffId}/service-history`),

  recordStaffServiceEvent: (staffId: string, data: any) =>
    request<StaffServiceHistoryRecord>(`/hr/staff/${staffId}/service-history`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  getEmployeePaymentRecords: (params?: { payroll_period?: string; payment_status?: string; docket_id?: string; verification_status?: string; search?: string }) => {
    const q = new URLSearchParams();
    if (params?.payroll_period) q.set('payroll_period', params.payroll_period);
    if (params?.payment_status) q.set('payment_status', params.payment_status);
    if (params?.docket_id) q.set('docket_id', params.docket_id);
    if (params?.verification_status) q.set('verification_status', params.verification_status);
    if (params?.search) q.set('search', params.search);
    const qs = q.toString() ? `?${q.toString()}` : '';
    return request<EmployeePaymentRecord[]>(`/hr/payments${qs}`);
  },

  recordEmployeePayment: (data: any) =>
    request<EmployeePaymentRecord>('/hr/payments', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  verifyEmployeePayment: (id: string, notes?: string) =>
    request<EmployeePaymentRecord>(`/hr/payments/${id}/verify`, {
      method: 'POST',
      body: JSON.stringify({ notes }),
    }),

  // Comprehensive Finance & Payroll Command Centre
  getFinanceCommandCenter: (params?: { financialYear?: string; docketId?: string; periodMonth?: string }) => {
    const q = new URLSearchParams();
    if (params?.financialYear) q.set('financialYear', params.financialYear);
    if (params?.docketId) q.set('docketId', params.docketId);
    if (params?.periodMonth) q.set('periodMonth', params.periodMonth);
    const qs = q.toString() ? `?${q.toString()}` : '';
    return request<FinanceCommandCenterPayload>(`/finance/command-center${qs}`);
  },

  getRevenues: (params?: { financialYear?: string; category?: string; stream?: string }) => {
    const q = new URLSearchParams();
    if (params?.financialYear) q.set('financialYear', params.financialYear);
    if (params?.category) q.set('category', params.category);
    if (params?.stream) q.set('stream', params.stream);
    const qs = q.toString() ? `?${q.toString()}` : '';
    return request<RevenueRecordItem[]>(`/finance/revenue${qs}`);
  },

  recordRevenue: (data: any) =>
    request<RevenueRecordItem>('/finance/revenue', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  getPayrollRegistry: (params?: { search?: string; docketId?: string; employmentStatus?: string; jobGroup?: string; verificationStatus?: string }) => {
    const q = new URLSearchParams();
    if (params?.search) q.set('search', params.search);
    if (params?.docketId) q.set('docketId', params.docketId);
    if (params?.employmentStatus) q.set('employmentStatus', params.employmentStatus);
    if (params?.jobGroup) q.set('jobGroup', params.jobGroup);
    if (params?.verificationStatus) q.set('verificationStatus', params.verificationStatus);
    const qs = q.toString() ? `?${q.toString()}` : '';
    return request<PayrollRegistryEmployee[]>(`/finance/payroll-registry${qs}`);
  },

  updateEmployeeCompensation: (data: {
    staffId: string;
    basicSalary: number;
    houseAllowance?: number;
    commuterAllowance?: number;
    otherAllowances?: number;
    salaryScale?: string;
    bankName?: string;
    bankAccountMasked?: string;
    justification: string;
    authorizationRef: string;
  }) =>
    request<{ message: string; employee: any }>('/finance/payroll-registry/salary', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  getPayrollIntegrityExceptions: (params?: { status?: string; riskLevel?: string; anomalyType?: string; docketId?: string; search?: string }) => {
    const q = new URLSearchParams();
    if (params?.status) q.set('status', params.status);
    if (params?.riskLevel) q.set('riskLevel', params.riskLevel);
    if (params?.anomalyType) q.set('anomalyType', params.anomalyType);
    if (params?.docketId) q.set('docketId', params.docketId);
    if (params?.search) q.set('search', params.search);
    const qs = q.toString() ? `?${q.toString()}` : '';
    return request<{
      exceptions: PayrollIntegrityExceptionRecord[];
      summary: {
        totalExceptions: number;
        openExceptions: number;
        criticalCount: number;
        highCount: number;
        mediumCount: number;
        lowCount: number;
        affectedFundsAtRisk: number;
        verifiedStaffCount: number;
        totalStaffCount: number;
        verificationRate: number;
      };
    }>(`/finance/payroll/exceptions${qs}`);
  },

  runPayrollAnomalyScan: () =>
    request<{
      totalScanned: number;
      newlyFlagged: number;
      totalOpenExceptions: number;
      exceptions: PayrollIntegrityExceptionRecord[];
    }>('/finance/payroll/exceptions/scan', {
      method: 'POST',
    }),

  updatePayrollException: (id: string, data: {
    investigationStatus?: string;
    reviewNotes?: string;
    resolutionSummary?: string;
    assignedReviewerId?: string;
    assignedReviewerName?: string;
  }) =>
    request<PayrollIntegrityExceptionRecord>(`/finance/payroll/exceptions/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  verifyEmployee: (data: {
    staffId: string;
    evidenceType: string;
    evidenceRef: string;
    notes?: string;
    nextReviewDate?: string;
  }) =>
    request<{ message: string; employee: any }>('/finance/payroll/verify-employee', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  exportFinanceReport: (params: { reportType: string; financialYear?: string; docketId?: string }) => {
    const q = new URLSearchParams();
    q.set('reportType', params.reportType);
    if (params.financialYear) q.set('financialYear', params.financialYear);
    if (params.docketId) q.set('docketId', params.docketId);
    return request<FinanceReportExport>(`/finance/reports/export?${q.toString()}`);
  },

  // =========================================================================
  // NEXT-GENERATION INTELLIGENT COUNTY OS ENDPOINTS
  // =========================================================================

  getExecutiveCommandIntelligence: (filters?: { docketId?: string; subCounty?: string; ward?: string; category?: string; status?: string; financialYear?: string; startDate?: string; endDate?: string; granularity?: string }) => {
    const q = new URLSearchParams();
    if (filters?.docketId && filters.docketId !== 'all') q.set('docketId', filters.docketId);
    if (filters?.subCounty && filters.subCounty !== 'all') q.set('subCounty', filters.subCounty);
    if (filters?.ward && filters.ward !== 'all') q.set('ward', filters.ward);
    if (filters?.category && filters.category !== 'all') q.set('category', filters.category);
    if (filters?.status && filters.status !== 'all') q.set('status', filters.status);
    if (filters?.financialYear && filters.financialYear !== 'all') q.set('financialYear', filters.financialYear);
    if (filters?.startDate) q.set('startDate', filters.startDate);
    if (filters?.endDate) q.set('endDate', filters.endDate);
    if (filters?.granularity) q.set('granularity', filters.granularity);
    const qs = q.toString() ? `?${q.toString()}` : '';
    return request<ExecutiveCommandIntelligence>(`/executive/command-intelligence${qs}`);
  },

  updateProject: (id: string, data: any) =>
    request<Project>(`/projects/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  verifyProjectCompletion: (id: string, data: { completionCertificateNo?: string; actualEndDate?: string; verificationNotes?: string }) =>
    request<{ message: string; certificateNo: string; project: Project }>(`/projects/${id}/verify-completion`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  getWorkflowSummary: () =>
    request<{
      totalDocs: number;
      pendingDocs: number;
      totalCorrespondence: number;
      overdueCorrespondence: number;
      totalProcurement: number;
      activeProcurement: number;
    }>('/workflows/summary'),

  getElectronicDocuments: (filters?: { docketId?: string; stage?: string; docType?: string }) => {
    const q = new URLSearchParams();
    if (filters?.docketId && filters.docketId !== 'all') q.set('docketId', filters.docketId);
    if (filters?.stage && filters.stage !== 'all') q.set('stage', filters.stage);
    if (filters?.docType && filters.docType !== 'all') q.set('docType', filters.docType);
    const qs = q.toString() ? `?${q.toString()}` : '';
    return request<ElectronicDocumentRecord[]>(`/workflows/documents${qs}`);
  },

  createElectronicDocument: (data: any) =>
    request<ElectronicDocumentRecord>('/workflows/documents', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  routeElectronicDocument: (id: string, action: 'advance' | 'approve' | 'reject' | 'archive', comments?: string) =>
    request<ElectronicDocumentRecord>(`/workflows/documents/${id}/route`, {
      method: 'PATCH',
      body: JSON.stringify({ action, comments }),
    }),

  getDigitalCorrespondence: (filters?: { docketId?: string; status?: string }) => {
    const q = new URLSearchParams();
    if (filters?.docketId && filters.docketId !== 'all') q.set('docketId', filters.docketId);
    if (filters?.status && filters.status !== 'all') q.set('status', filters.status);
    const qs = q.toString() ? `?${q.toString()}` : '';
    return request<DigitalCorrespondenceRecord[]>(`/workflows/correspondence${qs}`);
  },

  createDigitalCorrespondence: (data: any) =>
    request<DigitalCorrespondenceRecord>('/workflows/correspondence', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateDigitalCorrespondence: (id: string, data: { status: string; response_notes?: string; action_officer_name?: string }) =>
    request<DigitalCorrespondenceRecord>(`/workflows/correspondence/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  getProcurementWorkflows: (filters?: { docketId?: string; stage?: string }) => {
    const q = new URLSearchParams();
    if (filters?.docketId && filters.docketId !== 'all') q.set('docketId', filters.docketId);
    if (filters?.stage && filters.stage !== 'all') q.set('stage', filters.stage);
    const qs = q.toString() ? `?${q.toString()}` : '';
    return request<ProcurementWorkflowRecord[]>(`/workflows/procurement${qs}`);
  },

  createProcurementWorkflow: (data: any) =>
    request<ProcurementWorkflowRecord>('/workflows/procurement', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  advanceProcurementWorkflow: (id: string, data: { stage: string; vendor_name?: string; vendor_pin?: string; awarded_amount?: number; comments?: string }) =>
    request<ProcurementWorkflowRecord>(`/workflows/procurement/${id}/stage`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  getDigitalWorkflowHistory: (entityType?: string, entityId?: string) => {
    const q = new URLSearchParams();
    if (entityType) q.set('entityType', entityType);
    if (entityId) q.set('entityId', entityId);
    const qs = q.toString() ? `?${q.toString()}` : '';
    return request<WorkflowApprovalStep[]>(`/workflows/history${qs}`);
  },

  getPerformanceKpis: (filters?: { docketId?: string; subCounty?: string; status?: string; financialYear?: string }) => {
    const q = new URLSearchParams();
    if (filters?.docketId && filters.docketId !== 'all') q.set('docketId', filters.docketId);
    if (filters?.subCounty && filters.subCounty !== 'all') q.set('subCounty', filters.subCounty);
    if (filters?.status && filters.status !== 'all') q.set('status', filters.status);
    if (filters?.financialYear && filters.financialYear !== 'all') q.set('financialYear', filters.financialYear);
    const qs = q.toString() ? `?${q.toString()}` : '';
    return request<DocketKpiRecord[]>(`/performance/kpis${qs}`);
  },

  createPerformanceKpi: (data: any) =>
    request<DocketKpiRecord>('/performance/kpis', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updatePerformanceKpi: (id: string, data: { actual_value: number; notes?: string }) =>
    request<DocketKpiRecord>(`/performance/kpis/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  getPerformanceScorecards: () =>
    request<KpiScorecardsResponse>('/performance/scorecards'),

  getPerformanceReports: () =>
    request<KpiPeriodicReport[]>('/performance/reports'),

  generatePerformanceReport: (data: { reporting_period: string; docket_id?: string }) =>
    request<KpiPeriodicReport>('/performance/reports/generate', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  getDuplicateEmployees: () =>
    request<DuplicateDetectionReport>('/hr/duplicate-detection'),

  getPayrollReconciliation: () =>
    request<PayrollReconciliationSummary>('/hr/payroll-reconciliation'),

  getPublicAnnouncements: (docketId?: string) => {
    const q = new URLSearchParams();
    if (docketId && docketId !== 'all') q.set('docketId', docketId);
    const qs = q.toString() ? `?${q.toString()}` : '';
    return request<CountyAnnouncementRecord[]>(`/citizen/announcements${qs}`);
  },

  getAdminAnnouncements: (docketId?: string) => {
    const q = new URLSearchParams();
    if (docketId && docketId !== 'all') q.set('docketId', docketId);
    const qs = q.toString() ? `?${q.toString()}` : '';
    return request<CountyAnnouncementRecord[]>(`/citizen/announcements/admin${qs}`);
  },

  createAnnouncement: (data: any) =>
    request<CountyAnnouncementRecord>('/citizen/announcements', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  toggleAnnouncementPublish: (id: string, isPublished: boolean) =>
    request<CountyAnnouncementRecord>(`/citizen/announcements/${id}/publish`, {
      method: 'PATCH',
      body: JSON.stringify({ is_published: isPublished }),
    }),

  trackPublicComplaint: (complaintNumber: string) =>
    request<{
      complaint_number: string;
      category: string;
      docket_name?: string;
      sub_county: string;
      subject: string;
      investigation_status: string;
      priority: string;
      remedial_action_taken?: string | null;
      resolution_outcome?: string | null;
      created_at: string;
      updated_at: string;
    }>(`/citizen/complaints/track/${encodeURIComponent(complaintNumber)}`),

  refreshAiIntelligence: () =>
    request<{ insightsCount: number; risksCount: number; timestamp: string }>('/ai/insights/refresh', {
      method: 'POST',
    }),

  // =========================================================================
  // ADVANCED COUNTY OPERATIONS & INSTITUTIONAL INTELLIGENCE ENDPOINTS
  // =========================================================================

  // 1. Procurement, Suppliers, Contract Milestones, IPCs & Expiry Alerts
  getSuppliers: (filters?: { status?: string; category?: string; search?: string }) => {
    const q = new URLSearchParams();
    if (filters?.status && filters.status !== 'all') q.set('status', filters.status);
    if (filters?.category && filters.category !== 'all') q.set('category', filters.category);
    if (filters?.search) q.set('search', filters.search);
    const qs = q.toString() ? `?${q.toString()}` : '';
    return request<CountySupplier[]>(`/finance/suppliers${qs}`);
  },

  createSupplier: (data: any) =>
    request<CountySupplier>('/finance/suppliers', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateSupplierStatus: (id: string, status: 'active' | 'suspended' | 'blacklisted') =>
    request<CountySupplier>(`/finance/suppliers/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  createContract: (data: any) =>
    request<CountyContract>('/finance/contracts', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  getContractExpiryAlerts: (days = 60, docketId?: string) => {
    const q = new URLSearchParams();
    q.set('days', String(days));
    if (docketId && docketId !== 'all') q.set('docketId', docketId);
    return request<ContractExpiryAlert[]>(`/finance/contracts/expiry-alerts?${q.toString()}`);
  },

  getAllPaymentCertificates: () =>
    request<PaymentCertificateRecord[]>('/finance/contracts/certificates'),

  getContractCertificates: (contractId: string) =>
    request<PaymentCertificateRecord[]>(`/finance/contracts/${contractId}/certificates`),

  addContractMilestone: (contractId: string, data: any) =>
    request<any>(`/finance/contracts/${contractId}/milestones`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateContractMilestone: (contractId: string, milestoneId: string, data: { status: string; inspectionCertRef?: string }) =>
    request<any>(`/finance/contracts/${contractId}/milestones/${milestoneId}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  submitPaymentCertificate: (contractId: string, data: { milestoneId?: string; grossAmount: number; workVerifiedBy?: string; approvalNotes?: string }) =>
    request<PaymentCertificateRecord>(`/finance/contracts/${contractId}/certificates`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updatePaymentCertificateStatus: (certId: string, status: 'verified' | 'approved' | 'paid' | 'rejected', notes?: string) =>
    request<PaymentCertificateRecord>(`/finance/contracts/certificates/${certId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, notes }),
    }),

  evaluateContractor: (contractId: string, data: { ratingQuality: number; ratingTimeliness: number; ratingCompliance: number; remarks?: string }) =>
    request<any>(`/finance/contracts/${contractId}/evaluate`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  // 2. Centralized County Asset Management
  getCountyAssetsSummary: () =>
    request<CountyAssetsSummary>('/assets/summary'),

  getCountyAssets: (filters?: {
    docketId?: string;
    assetClass?: string;
    subCounty?: string;
    condition?: string;
    disposalStatus?: string;
    dueMaintenance?: boolean;
    search?: string;
  }) => {
    const q = new URLSearchParams();
    if (filters?.docketId && filters.docketId !== 'all') q.set('docketId', filters.docketId);
    if (filters?.assetClass && filters.assetClass !== 'all') q.set('assetClass', filters.assetClass);
    if (filters?.subCounty && filters.subCounty !== 'all') q.set('subCounty', filters.subCounty);
    if (filters?.condition && filters.condition !== 'all') q.set('condition', filters.condition);
    if (filters?.disposalStatus && filters.disposalStatus !== 'all') q.set('disposalStatus', filters.disposalStatus);
    if (filters?.dueMaintenance) q.set('dueMaintenance', 'true');
    if (filters?.search) q.set('search', filters.search);
    const qs = q.toString() ? `?${q.toString()}` : '';
    return request<CountyAssetRecord[]>(`/assets${qs}`);
  },

  createCountyAsset: (data: any) =>
    request<CountyAssetRecord>('/assets', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateCountyAsset: (id: string, data: any) =>
    request<CountyAssetRecord>(`/assets/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  logAssetMaintenance: (id: string, data: any) =>
    request<CountyAssetRecord>(`/assets/${id}/maintenance`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  disposeCountyAsset: (id: string, data: { disposalMethod: string; disposalDate?: string; disposalValue?: number; disposalNotes: string }) =>
    request<CountyAssetRecord>(`/assets/${id}/dispose`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  // 3. Revenue Intelligence & Collection Centres
  getRevenueIntelligence: (financialYear?: string) => {
    const q = new URLSearchParams();
    if (financialYear) q.set('financialYear', financialYear);
    const qs = q.toString() ? `?${q.toString()}` : '';
    return request<RevenueIntelligencePayload>(`/finance/revenue/intelligence${qs}`);
  },

  getCollectionCentres: () =>
    request<RevenueCollectionCentre[]>('/finance/revenue/centres'),

  createCollectionCentre: (data: any) =>
    request<RevenueCollectionCentre>('/finance/revenue/centres', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  reconcileRevenue: (id: string, status: 'reconciled' | 'banked' | 'pending', notes?: string) =>
    request<RevenueRecordItem>(`/finance/revenue/${id}/reconcile`, {
      method: 'PATCH',
      body: JSON.stringify({ status, notes }),
    }),

  // 4. CIDP & Annual Work Plans
  getCidpPriorities: (filters?: { docketId?: string; financialYear?: string }) => {
    const q = new URLSearchParams();
    if (filters?.docketId && filters.docketId !== 'all') q.set('docketId', filters.docketId);
    if (filters?.financialYear && filters.financialYear !== 'all') q.set('financialYear', filters.financialYear);
    const qs = q.toString() ? `?${q.toString()}` : '';
    return request<CidpPriorityRecord[]>(`/performance/cidp${qs}`);
  },

  createCidpPriority: (data: any) =>
    request<CidpPriorityRecord>('/performance/cidp', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateCidpPriority: (id: string, data: { current_progress_pct?: number; status?: string }) =>
    request<CidpPriorityRecord>(`/performance/cidp/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  getAnnualWorkPlans: (filters?: { docketId?: string; cidpPriorityId?: string; financialYear?: string }) => {
    const q = new URLSearchParams();
    if (filters?.docketId && filters.docketId !== 'all') q.set('docketId', filters.docketId);
    if (filters?.cidpPriorityId) q.set('cidpPriorityId', filters.cidpPriorityId);
    if (filters?.financialYear && filters.financialYear !== 'all') q.set('financialYear', filters.financialYear);
    const qs = q.toString() ? `?${q.toString()}` : '';
    return request<AnnualWorkPlanRecord[]>(`/performance/workplans${qs}`);
  },

  createAnnualWorkPlan: (data: any) =>
    request<AnnualWorkPlanRecord>('/performance/workplans', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateAnnualWorkPlan: (id: string, data: { completion_pct?: number; actual_output?: string; status?: string }) =>
    request<AnnualWorkPlanRecord>(`/performance/workplans/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  // 5. Electronic Records Management (ERMS)
  searchCountyRecords: (filters?: { q?: string; classification?: string; docketId?: string; archivedOnly?: boolean }) => {
    const params = new URLSearchParams();
    if (filters?.q) params.set('q', filters.q);
    if (filters?.classification && filters.classification !== 'all') params.set('classification', filters.classification);
    if (filters?.docketId && filters.docketId !== 'all') params.set('docketId', filters.docketId);
    if (filters?.archivedOnly) params.set('archivedOnly', 'true');
    const qs = params.toString() ? `?${params.toString()}` : '';
    return request<CountyRecordsSearchResponse>(`/workflows/records/search${qs}`);
  },

  updateDocumentRetention: (
    id: string,
    data: {
      retentionCategory?: string;
      retentionYears?: number;
      archiveBoxRef?: string;
      legalHold?: boolean;
      dispositionStatus?: 'active' | 'pending_disposal' | 'archived' | 'disposed';
    }
  ) =>
    request<CountyRecordSearchItem>(`/workflows/documents/${id}/retention`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  getRecordAuditHistory: (entityType: string, id: string) =>
    request<RecordAuditHistoryResponse>(`/workflows/records/${encodeURIComponent(entityType)}/${encodeURIComponent(id)}/audit`),

  // 6. Disaster & Emergency Management
  getEmergencySummary: () =>
    request<EmergencySummary>('/emergencies/summary'),

  getEmergencyIncidents: (filters?: { status?: string; severity?: string; subCounty?: string }) => {
    const q = new URLSearchParams();
    if (filters?.status && filters.status !== 'all') q.set('status', filters.status);
    if (filters?.severity && filters.severity !== 'all') q.set('severity', filters.severity);
    if (filters?.subCounty && filters.subCounty !== 'all') q.set('subCounty', filters.subCounty);
    const qs = q.toString() ? `?${q.toString()}` : '';
    return request<EmergencyIncidentRecord[]>(`/emergencies/incidents${qs}`);
  },

  createEmergencyIncident: (data: any) =>
    request<EmergencyIncidentRecord>('/emergencies/incidents', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateEmergencyIncident: (id: string, data: { status?: string; severity?: string; commanderName?: string; resolutionNotes?: string }) =>
    request<EmergencyIncidentRecord>(`/emergencies/incidents/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  getEmergencyResources: () =>
    request<EmergencyResourceRecord[]>('/emergencies/resources'),

  createEmergencyResource: (data: any) =>
    request<EmergencyResourceRecord>('/emergencies/resources', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  getEmergencyDispatches: (incidentId?: string) => {
    const q = new URLSearchParams();
    if (incidentId) q.set('incidentId', incidentId);
    const qs = q.toString() ? `?${q.toString()}` : '';
    return request<EmergencyDispatchRecord[]>(`/emergencies/dispatches${qs}`);
  },

  dispatchEmergencyResource: (data: { incidentId: string; resourceId: string; quantityAllocated: number; dispatchedToOfficer: string; notes?: string }) =>
    request<EmergencyDispatchRecord>('/emergencies/dispatches', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  returnEmergencyResource: (dispatchId: string, consumed = false) =>
    request<EmergencyDispatchRecord>(`/emergencies/dispatches/${dispatchId}/return`, {
      method: 'PATCH',
      body: JSON.stringify({ consumed }),
    }),

  // 7. Health & Agriculture Sector Intelligence
  getHealthAnalytics: () =>
    request<HealthAnalyticsResponse>('/sector/health/analytics'),

  getHealthFacilities: (filters?: { subCounty?: string; level?: string }) => {
    const q = new URLSearchParams();
    if (filters?.subCounty && filters.subCounty !== 'all') q.set('subCounty', filters.subCounty);
    if (filters?.level && filters.level !== 'all') q.set('level', filters.level);
    const qs = q.toString() ? `?${q.toString()}` : '';
    return request<HealthFacilityRecord[]>(`/sector/health/facilities${qs}`);
  },

  createHealthFacility: (data: any) =>
    request<HealthFacilityRecord>('/sector/health/facilities', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  getHealthReports: (facilityId?: string) => {
    const q = new URLSearchParams();
    if (facilityId && facilityId !== 'all') q.set('facilityId', facilityId);
    const qs = q.toString() ? `?${q.toString()}` : '';
    return request<HealthMonthlyReportRecord[]>(`/sector/health/reports${qs}`);
  },

  submitHealthReport: (facilityId: string, data: any) =>
    request<HealthMonthlyReportRecord>(`/sector/health/facilities/${facilityId}/reports`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  getAgricultureAnalytics: () =>
    request<AgricultureAnalyticsResponse>('/sector/agriculture/analytics'),

  getAgricultureProgrammes: (filters?: { subCounty?: string; valueChain?: string }) => {
    const q = new URLSearchParams();
    if (filters?.subCounty && filters.subCounty !== 'all') q.set('subCounty', filters.subCounty);
    if (filters?.valueChain && filters.valueChain !== 'all') q.set('valueChain', filters.valueChain);
    const qs = q.toString() ? `?${q.toString()}` : '';
    return request<AgricultureProgrammeRecord[]>(`/sector/agriculture/programmes${qs}`);
  },

  createAgricultureProgramme: (data: any) =>
    request<AgricultureProgrammeRecord>('/sector/agriculture/programmes', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateAgricultureProgramme: (id: string, data: { reachedBeneficiaries?: number; subsidyUnitsDistributed?: number; extensionVisits?: number; status?: string }) =>
    request<AgricultureProgrammeRecord>(`/sector/agriculture/programmes/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  getAgricultureFacilities: () =>
    request<AgricultureFacilityRecord[]>('/sector/agriculture/facilities'),

  createAgricultureFacility: (data: any) =>
    request<AgricultureFacilityRecord>('/sector/agriculture/facilities', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  // 8. Service Delivery SLA Monitoring
  getSlaPolicies: () =>
    request<SlaPolicyRecord[]>('/citizen/sla/policies'),

  updateSlaPolicy: (id: string, data: { firstResponseHours?: number; resolutionTargetHours?: number; escalationRole?: string; autoEscalateOnBreach?: boolean }) =>
    request<SlaPolicyRecord>(`/citizen/sla/policies/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  getSlaAnalytics: () =>
    request<SlaAnalyticsResponse>('/citizen/sla/analytics'),

  evaluateSlaEscalations: () =>
    request<{
      evaluatedAt: string;
      escalatedComplaintsCount: number;
      flaggedRequestsCount: number;
      totalEscalationsTriggered: number;
    }>('/citizen/sla/evaluate-escalations', {
      method: 'POST',
    }),

  // 9. Government System Interoperability
  getInteroperabilityConnectors: () =>
    request<InteropConnectorRecord[]>('/interoperability/connectors'),

  updateInteroperabilityConnector: (id: string, data: { isEnabled?: boolean; endpointSpecUrl?: string }) =>
    request<InteropConnectorRecord>(`/interoperability/connectors/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  validateInteroperabilityPayload: (id: string) =>
    request<InteropValidationResult>(`/interoperability/connectors/${id}/validate-payload`, {
      method: 'POST',
    }),

  getInteroperabilityLogs: (connectorId?: string) => {
    const q = new URLSearchParams();
    if (connectorId && connectorId !== 'all') q.set('connectorId', connectorId);
    const qs = q.toString() ? `?${q.toString()}` : '';
    return request<InteropSyncLogRecord[]>(`/interoperability/logs${qs}`);
  },

  // 10. Mobile Field Operations Offline Sync
  syncFieldOperations: (items: FieldSyncQueueItem[]) =>
    request<FieldSyncResultResponse>('/field/sync', {
      method: 'POST',
      body: JSON.stringify({ items }),
    }),

  getFieldSyncHistory: () =>
    request<FieldSyncHistoryRecord[]>('/field/sync-history'),

  // 11. Unified Notification Centre
  getUnifiedNotificationCentre: () =>
    request<UnifiedNotificationCentrePayload>('/notifications/unified-centre'),

  // 12. Executive Sanitized Cross-Docket Operational Drilldown
  getExecutiveDocketDrilldown: (docketId: string) =>
    request<ExecutiveDocketDrilldownResponse>(`/executive/docket-drilldown/${encodeURIComponent(docketId)}`),

  // 13. Health Services Operational Management
  getHealthOpsAnalytics: (filters?: { subCounty?: string; reportingPeriod?: string }) => {
    const q = new URLSearchParams();
    if (filters?.subCounty && filters.subCounty !== 'all') q.set('subCounty', filters.subCounty);
    if (filters?.reportingPeriod && filters.reportingPeriod !== 'all') q.set('reportingPeriod', filters.reportingPeriod);
    const qs = q.toString() ? `?${q.toString()}` : '';
    return request<HealthOpsAnalyticsResponse>(`/health-ops/analytics${qs}`);
  },

  getHealthOpsFacilities: (filters?: { subCounty?: string; ward?: string; level?: string; category?: string; status?: string; search?: string }) => {
    const q = new URLSearchParams();
    if (filters?.subCounty && filters.subCounty !== 'all') q.set('subCounty', filters.subCounty);
    if (filters?.ward && filters.ward !== 'all') q.set('ward', filters.ward);
    if (filters?.level && filters.level !== 'all') q.set('level', filters.level);
    if (filters?.category && filters.category !== 'all') q.set('category', filters.category);
    if (filters?.status && filters.status !== 'all') q.set('status', filters.status);
    if (filters?.search) q.set('search', filters.search);
    const qs = q.toString() ? `?${q.toString()}` : '';
    return request<HealthFacilityOpsRecord[]>(`/health-ops/facilities${qs}`);
  },

  getHealthOpsFacilityDistribution: () =>
    request<HealthOpsAnalyticsResponse['distribution']>('/health-ops/facilities/distribution'),

  getHealthOpsFacilityById: (id: string) =>
    request<HealthFacilityOpsRecord>(`/health-ops/facilities/${encodeURIComponent(id)}`),

  createHealthOpsFacility: (data: any) =>
    request<HealthFacilityOpsRecord>('/health-ops/facilities', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateHealthOpsFacility: (id: string, data: any) =>
    request<HealthFacilityOpsRecord>(`/health-ops/facilities/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  getHealthOpsInventory: (filters?: { facilityId?: string; category?: string; subCounty?: string; alertOnly?: boolean; search?: string }) => {
    const q = new URLSearchParams();
    if (filters?.facilityId && filters.facilityId !== 'all') q.set('facilityId', filters.facilityId);
    if (filters?.category && filters.category !== 'all') q.set('category', filters.category);
    if (filters?.subCounty && filters.subCounty !== 'all') q.set('subCounty', filters.subCounty);
    if (filters?.alertOnly) q.set('alertOnly', 'true');
    if (filters?.search) q.set('search', filters.search);
    const qs = q.toString() ? `?${q.toString()}` : '';
    return request<HealthMedicineInventoryRecord[]>(`/health-ops/inventory${qs}`);
  },

  createHealthOpsInventoryItem: (data: any) =>
    request<HealthMedicineInventoryRecord>('/health-ops/inventory', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  recordHealthStockMovement: (data: {
    inventoryId: string;
    movementType: 'receipt' | 'issue' | 'adjustment_in' | 'adjustment_out' | 'expiry_writeoff';
    quantity: number;
    referenceNumber?: string;
    counterparty?: string;
    notes?: string;
  }) =>
    request<{ movement: MedicalStockMovementRecord; current_quantity: number }>('/health-ops/inventory/movements', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  transferHealthStock: (data: {
    sourceInventoryId: string;
    targetFacilityId: string;
    quantity: number;
    referenceNumber?: string;
    notes?: string;
  }) =>
    request<{ sourceBalance: number; targetBalance: number; referenceNumber: string }>('/health-ops/inventory/transfer', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  getHealthStockMovements: (filters?: { inventoryId?: string; facilityId?: string; movementType?: string; limit?: number }) => {
    const q = new URLSearchParams();
    if (filters?.inventoryId && filters.inventoryId !== 'all') q.set('inventoryId', filters.inventoryId);
    if (filters?.facilityId && filters.facilityId !== 'all') q.set('facilityId', filters.facilityId);
    if (filters?.movementType && filters.movementType !== 'all') q.set('movementType', filters.movementType);
    if (filters?.limit) q.set('limit', String(filters.limit));
    const qs = q.toString() ? `?${q.toString()}` : '';
    return request<MedicalStockMovementRecord[]>(`/health-ops/inventory/movements${qs}`);
  },

  getHealthStockReconciliation: () =>
    request<HealthReconciliationReport>('/health-ops/inventory/reconciliation'),

  getHealthOpsServiceDelivery: (filters?: { facilityId?: string; subCounty?: string; reportingPeriod?: string }) => {
    const q = new URLSearchParams();
    if (filters?.facilityId && filters.facilityId !== 'all') q.set('facilityId', filters.facilityId);
    if (filters?.subCounty && filters.subCounty !== 'all') q.set('subCounty', filters.subCounty);
    if (filters?.reportingPeriod && filters.reportingPeriod !== 'all') q.set('reportingPeriod', filters.reportingPeriod);
    const qs = q.toString() ? `?${q.toString()}` : '';
    return request<HealthMonthlyReportRecord[]>(`/health-ops/service-delivery${qs}`);
  },

  submitHealthOpsServiceDelivery: (data: any) =>
    request<HealthMonthlyReportRecord>('/health-ops/service-delivery', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  getHealthOpsInspections: (filters?: { facilityId?: string; correctiveStatus?: string }) => {
    const q = new URLSearchParams();
    if (filters?.facilityId && filters.facilityId !== 'all') q.set('facilityId', filters.facilityId);
    if (filters?.correctiveStatus && filters.correctiveStatus !== 'all') q.set('correctiveStatus', filters.correctiveStatus);
    const qs = q.toString() ? `?${q.toString()}` : '';
    return request<HealthInspectionRecord[]>(`/health-ops/inspections${qs}`);
  },

  createHealthOpsInspection: (data: any) =>
    request<HealthInspectionRecord>('/health-ops/inspections', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateHealthOpsInspection: (id: string, data: { correctiveAction?: string; correctiveDueDate?: string; correctiveStatus?: string }) =>
    request<HealthInspectionRecord>(`/health-ops/inspections/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  // 14. Mandate-Specific Docket Operational Registers & Performance Intelligence
  getDocketOperationsCatalog: (docketId: string) =>
    request<DocketRegisterCatalog>(`/dockets/${encodeURIComponent(docketId)}/operations/catalog`),

  getDocketPerformanceIntelligence: (
    docketId: string,
    filters?: { financialYear?: string; reportingPeriod?: string; subCounty?: string; facilityId?: string; serviceCategory?: string; status?: string }
  ) => {
    const q = new URLSearchParams();
    if (filters?.financialYear && filters.financialYear !== 'all') q.set('financialYear', filters.financialYear);
    if (filters?.reportingPeriod && filters.reportingPeriod !== 'all') q.set('reportingPeriod', filters.reportingPeriod);
    if (filters?.subCounty && filters.subCounty !== 'all') q.set('subCounty', filters.subCounty);
    if (filters?.facilityId && filters.facilityId !== 'all') q.set('facilityId', filters.facilityId);
    if (filters?.serviceCategory && filters.serviceCategory !== 'all') q.set('serviceCategory', filters.serviceCategory);
    if (filters?.status && filters.status !== 'all') q.set('status', filters.status);
    const qs = q.toString() ? `?${q.toString()}` : '';
    return request<DocketPerformanceIntelligence>(`/dockets/${encodeURIComponent(docketId)}/operations/performance${qs}`);
  },

  getDocketFacilities: (docketId: string, filters?: { subCounty?: string; status?: string; search?: string }) => {
    const q = new URLSearchParams();
    if (filters?.subCounty && filters.subCounty !== 'all') q.set('subCounty', filters.subCounty);
    if (filters?.status && filters.status !== 'all') q.set('status', filters.status);
    if (filters?.search) q.set('search', filters.search);
    const qs = q.toString() ? `?${q.toString()}` : '';
    return request<DocketFacilityRecord[]>(`/dockets/${encodeURIComponent(docketId)}/facilities${qs}`);
  },

  createDocketFacility: (docketId: string, data: any) =>
    request<DocketFacilityRecord>(`/dockets/${encodeURIComponent(docketId)}/facilities`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateDocketFacility: (docketId: string, id: string, data: any) =>
    request<DocketFacilityRecord>(`/dockets/${encodeURIComponent(docketId)}/facilities/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  getDocketResources: (docketId: string, filters?: { category?: string; search?: string }) => {
    const q = new URLSearchParams();
    if (filters?.category && filters.category !== 'all') q.set('category', filters.category);
    if (filters?.search) q.set('search', filters.search);
    const qs = q.toString() ? `?${q.toString()}` : '';
    return request<DocketResourceRecord[]>(`/dockets/${encodeURIComponent(docketId)}/resources${qs}`);
  },

  createDocketResource: (docketId: string, data: any) =>
    request<DocketResourceRecord>(`/dockets/${encodeURIComponent(docketId)}/resources`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  recordDocketResourceMovement: (
    docketId: string,
    resourceId: string,
    data: { movementType: 'receipt' | 'issue' | 'adjustment_in' | 'adjustment_out'; quantity: number; referenceNumber?: string; notes?: string }
  ) =>
    request<{ movement: any; current_quantity: number }>(`/dockets/${encodeURIComponent(docketId)}/resources/${encodeURIComponent(resourceId)}/movements`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  getDocketRegisterEntries: (docketId: string, registerKey: string, filters?: { subCounty?: string; status?: string; search?: string }) => {
    const q = new URLSearchParams();
    if (filters?.subCounty && filters.subCounty !== 'all') q.set('subCounty', filters.subCounty);
    if (filters?.status && filters.status !== 'all') q.set('status', filters.status);
    if (filters?.search) q.set('search', filters.search);
    const qs = q.toString() ? `?${q.toString()}` : '';
    return request<DocketRegisterEntryRecord[]>(`/dockets/${encodeURIComponent(docketId)}/registers/${encodeURIComponent(registerKey)}${qs}`);
  },

  createDocketRegisterEntry: (docketId: string, registerKey: string, data: any) =>
    request<DocketRegisterEntryRecord>(`/dockets/${encodeURIComponent(docketId)}/registers/${encodeURIComponent(registerKey)}`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateDocketRegisterEntry: (docketId: string, registerKey: string, id: string, data: any) =>
    request<DocketRegisterEntryRecord>(`/dockets/${encodeURIComponent(docketId)}/registers/${encodeURIComponent(registerKey)}/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  getDocketOperationalInspections: (docketId: string, filters?: { correctiveStatus?: string }) => {
    const q = new URLSearchParams();
    if (filters?.correctiveStatus && filters.correctiveStatus !== 'all') q.set('correctiveStatus', filters.correctiveStatus);
    const qs = q.toString() ? `?${q.toString()}` : '';
    return request<DocketOperationalInspectionRecord[]>(`/dockets/${encodeURIComponent(docketId)}/operational-inspections${qs}`);
  },

  createDocketOperationalInspection: (docketId: string, data: any) =>
    request<DocketOperationalInspectionRecord>(`/dockets/${encodeURIComponent(docketId)}/operational-inspections`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateDocketOperationalInspection: (docketId: string, id: string, data: { correctiveAction?: string; correctiveDueDate?: string; correctiveStatus?: string }) =>
    request<DocketOperationalInspectionRecord>(`/dockets/${encodeURIComponent(docketId)}/operational-inspections/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  // 15. Unified Deep Service Delivery Tracking Engine
  getServiceDeliveryRecords: (filters?: {
    docketId?: string;
    subCounty?: string;
    facilityId?: string;
    serviceCategory?: string;
    status?: string;
    priority?: string;
    search?: string;
  }) => {
    const q = new URLSearchParams();
    if (filters?.docketId && filters.docketId !== 'all') q.set('docketId', filters.docketId);
    if (filters?.subCounty && filters.subCounty !== 'all') q.set('subCounty', filters.subCounty);
    if (filters?.facilityId && filters.facilityId !== 'all') q.set('facilityId', filters.facilityId);
    if (filters?.serviceCategory && filters.serviceCategory !== 'all') q.set('serviceCategory', filters.serviceCategory);
    if (filters?.status && filters.status !== 'all') q.set('status', filters.status);
    if (filters?.priority && filters.priority !== 'all') q.set('priority', filters.priority);
    if (filters?.search) q.set('search', filters.search);
    const qs = q.toString() ? `?${q.toString()}` : '';
    return request<ServiceDeliveryRecord[]>(`/service-delivery${qs}`);
  },

  getServiceDeliveryMetrics: (docketId?: string) => {
    const qs = docketId && docketId !== 'all' ? `?docketId=${encodeURIComponent(docketId)}` : '';
    return request<ServiceDeliveryMetrics>(`/service-delivery/metrics${qs}`);
  },

  getServiceDeliveryRecord: (id: string) =>
    request<ServiceDeliveryRecord>(`/service-delivery/${encodeURIComponent(id)}`),

  createServiceDeliveryRecord: (data: any) =>
    request<ServiceDeliveryRecord>('/service-delivery', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  transitionServiceDeliveryRecord: (
    id: string,
    data: {
      toStatus: string;
      notes?: string;
      outcomeNotes?: string;
      responsibleOfficerId?: string;
      responsibleOfficerName?: string;
      performedById?: string;
      performedByName?: string;
      supportingDocuments?: string[];
      photos?: string[];
    }
  ) =>
    request<ServiceDeliveryRecord>(`/service-delivery/${encodeURIComponent(id)}/transition`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  escalateServiceDeliveryRecord: (id: string, reason: string) =>
    request<ServiceDeliveryRecord>(`/service-delivery/${encodeURIComponent(id)}/escalate`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),

  reopenServiceDeliveryRecord: (id: string, reason: string) =>
    request<ServiceDeliveryRecord>(`/service-delivery/${encodeURIComponent(id)}/reopen`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),

  // 16. CECM Department Command Centre
  getCecmWorkspaceContext: (docketId?: string) => {
    const qs = docketId ? `?docketId=${encodeURIComponent(docketId)}` : '';
    return request<CecmWorkspaceContext>(`/cecm/workspace-context${qs}`);
  },

  getCecmCommandCentre: (docketId?: string) => {
    const qs = docketId ? `?docketId=${encodeURIComponent(docketId)}` : '';
    return request<CecmCommandCentrePayload>(`/cecm/command-centre${qs}`);
  },

  getCecmFinancialOverview: (docketId?: string) => {
    const qs = docketId ? `?docketId=${encodeURIComponent(docketId)}` : '';
    return request<CecmFinancialOverviewPayload>(`/cecm/financial-overview${qs}`);
  },

  getCecmStaffDirectory: (docketId?: string) => {
    const qs = docketId ? `?docketId=${encodeURIComponent(docketId)}` : '';
    return request<CecmStaffDirectoryPayload>(`/cecm/staff-directory${qs}`);
  },

  listCecmReports: (docketId?: string) => {
    const qs = docketId ? `?docketId=${encodeURIComponent(docketId)}` : '';
    return request<CecmGeneratedReport[]>(`/cecm/reports${qs}`);
  },

  generateCecmReport: (data: {
    docketId?: string;
    reportType: string;
    reportingPeriod: string;
    financialYear?: string;
  }) =>
    request<CecmGeneratedReport>('/cecm/reports/generate', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  // 17. Universal Docket Project Tracking & Monitoring Engine
  getProjectCategories: (docketId?: string, includeInactive = false) => {
    const q = new URLSearchParams();
    if (docketId && docketId !== 'all') q.set('docketId', docketId);
    if (includeInactive) q.set('includeInactive', 'true');
    const qs = q.toString() ? `?${q.toString()}` : '';
    return request<ProjectCategoryConfig[]>(`/projects/categories${qs}`);
  },

  createProjectCategory: (data: {
    docketId: string;
    categoryName: string;
    projectTypes?: string[];
    description?: string;
    displayOrder?: number;
  }) =>
    request<ProjectCategoryConfig>('/projects/categories', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateProjectCategory: (
    categoryId: string,
    data: {
      categoryName?: string;
      projectTypes?: string[];
      description?: string;
      displayOrder?: number;
      isActive?: boolean;
    }
  ) =>
    request<ProjectCategoryConfig>(`/projects/categories/${encodeURIComponent(categoryId)}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  getProjectDashboardAnalytics: (filters?: {
    docketId?: string;
    status?: string;
    subCounty?: string;
    ward?: string;
    category?: string;
    financialYear?: string;
    search?: string;
  }) => {
    const q = new URLSearchParams();
    if (filters?.docketId && filters.docketId !== 'all') q.set('docketId', filters.docketId);
    if (filters?.status && filters.status !== 'all') q.set('status', filters.status);
    if (filters?.subCounty && filters.subCounty !== 'all') q.set('subCounty', filters.subCounty);
    if (filters?.ward && filters.ward !== 'all') q.set('ward', filters.ward);
    if (filters?.category && filters.category !== 'all') q.set('category', filters.category);
    if (filters?.financialYear && filters.financialYear !== 'all') q.set('financialYear', filters.financialYear);
    if (filters?.search) q.set('search', filters.search);
    const qs = q.toString() ? `?${q.toString()}` : '';
    return request<ProjectDashboardAnalytics>(`/projects/dashboard/analytics${qs}`);
  },

  getProjectContractorsSummary: (filters?: { docketId?: string; subCounty?: string; search?: string }) => {
    const q = new URLSearchParams();
    if (filters?.docketId && filters.docketId !== 'all') q.set('docketId', filters.docketId);
    if (filters?.subCounty && filters.subCounty !== 'all') q.set('subCounty', filters.subCounty);
    if (filters?.search) q.set('search', filters.search);
    const qs = q.toString() ? `?${q.toString()}` : '';
    return request<ContractorSummary[]>(`/projects/contractors/summary${qs}`);
  },

  getProjectFinancialsSummary: (filters?: {
    docketId?: string;
    subCounty?: string;
    ward?: string;
    category?: string;
    financialYear?: string;
  }) => {
    const q = new URLSearchParams();
    if (filters?.docketId && filters.docketId !== 'all') q.set('docketId', filters.docketId);
    if (filters?.subCounty && filters.subCounty !== 'all') q.set('subCounty', filters.subCounty);
    if (filters?.ward && filters.ward !== 'all') q.set('ward', filters.ward);
    if (filters?.category && filters.category !== 'all') q.set('category', filters.category);
    if (filters?.financialYear && filters.financialYear !== 'all') q.set('financialYear', filters.financialYear);
    const qs = q.toString() ? `?${q.toString()}` : '';
    return request<ProjectFinancialsOverviewResponse>(`/projects/financials/summary${qs}`);
  },

  getProjectDocumentsIndex: (filters?: { docketId?: string; projectId?: string; docType?: string }) => {
    const q = new URLSearchParams();
    if (filters?.docketId && filters.docketId !== 'all') q.set('docketId', filters.docketId);
    if (filters?.projectId && filters.projectId !== 'all') q.set('projectId', filters.projectId);
    if (filters?.docType && filters.docType !== 'all') q.set('docType', filters.docType);
    const qs = q.toString() ? `?${q.toString()}` : '';
    return request<ProjectDocumentRecord[]>(`/projects/documents/index${qs}`);
  },

  getProjectPhotosIndex: (filters?: { docketId?: string; projectId?: string; verificationStatus?: string }) => {
    const q = new URLSearchParams();
    if (filters?.docketId && filters.docketId !== 'all') q.set('docketId', filters.docketId);
    if (filters?.projectId && filters.projectId !== 'all') q.set('projectId', filters.projectId);
    if (filters?.verificationStatus && filters.verificationStatus !== 'all') q.set('verificationStatus', filters.verificationStatus);
    const qs = q.toString() ? `?${q.toString()}` : '';
    return request<ProjectPhotoRecord[]>(`/projects/photos/index${qs}`);
  },

  getProjectProgressFeed: (filters?: { docketId?: string; projectId?: string; verificationStatus?: string }) => {
    const q = new URLSearchParams();
    if (filters?.docketId && filters.docketId !== 'all') q.set('docketId', filters.docketId);
    if (filters?.projectId && filters.projectId !== 'all') q.set('projectId', filters.projectId);
    if (filters?.verificationStatus && filters.verificationStatus !== 'all') q.set('verificationStatus', filters.verificationStatus);
    const qs = q.toString() ? `?${q.toString()}` : '';
    return request<ProjectProgressUpdate[]>(`/projects/progress-updates/feed${qs}`);
  },

  transitionProjectLifecycle: (
    projectId: string,
    data: {
      toStatus: string;
      actionType?: string;
      reasonNotes?: string;
      handoverDate?: string;
      handedOverTo?: string;
      handoverCertificateNo?: string;
    }
  ) =>
    request<{ message: string; project: Project }>(`/projects/${encodeURIComponent(projectId)}/transition`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  recordProjectHandover: (
    projectId: string,
    data: {
      handoverDate?: string;
      handedOverTo?: string;
      handoverCertificateNo?: string;
      notes?: string;
    }
  ) =>
    request<{ message: string; project: Project }>(`/projects/${encodeURIComponent(projectId)}/handover`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  verifyProjectProgressUpdate: (
    projectId: string,
    updateId: string,
    decision: 'verified' | 'rejected' | 'evidence_requested',
    notes?: string
  ) =>
    request<{ message: string; verificationStatus: string; project: Project }>(
      `/projects/${encodeURIComponent(projectId)}/progress-reports/${encodeURIComponent(updateId)}/verify`,
      {
        method: 'POST',
        body: JSON.stringify({ decision, notes }),
      }
    ),

  verifyProjectPhoto: (
    projectId: string,
    photoId: string,
    decision: 'verified' | 'rejected' | 'evidence_requested'
  ) =>
    request<{ message: string; verificationStatus: string }>(
      `/projects/${encodeURIComponent(projectId)}/photos/${encodeURIComponent(photoId)}/verify`,
      {
        method: 'POST',
        body: JSON.stringify({ decision }),
      }
    ),

  getProjectDocuments: (projectId: string) =>
    request<ProjectDocumentRecord[]>(`/projects/${encodeURIComponent(projectId)}/documents`),

  uploadProjectDocument: (
    projectId: string,
    data: {
      docType: string;
      title: string;
      fileName?: string;
      fileUrlOrData: string;
      mimeType?: string;
      fileSizeBytes?: number;
      notes?: string;
    }
  ) =>
    request<{ message: string; id: string; verificationStatus: string }>(
      `/projects/${encodeURIComponent(projectId)}/documents`,
      {
        method: 'POST',
        body: JSON.stringify(data),
      }
    ),

  verifyProjectDocument: (
    projectId: string,
    docId: string,
    decision: 'verified' | 'rejected'
  ) =>
    request<{ message: string; verificationStatus: string }>(
      `/projects/${encodeURIComponent(projectId)}/documents/${encodeURIComponent(docId)}/verify`,
      {
        method: 'POST',
        body: JSON.stringify({ decision }),
      }
    ),

  // =========================================================================
  // 16. LIVE GIS, MOBILE GPS CONNECTIVITY & FIELD VERIFICATION
  // =========================================================================

  getLiveFieldOfficers: (filters?: { docketId?: string; projectId?: string; freshness?: string }) => {
    const q = new URLSearchParams();
    if (filters?.docketId && filters.docketId !== 'all') q.set('docketId', filters.docketId);
    if (filters?.projectId && filters.projectId !== 'all') q.set('projectId', filters.projectId);
    if (filters?.freshness && filters.freshness !== 'all') q.set('freshness', filters.freshness);
    const qs = q.toString() ? `?${q.toString()}` : '';
    return request<LiveOfficerMonitorResponse>(`/field-gps/live-officers${qs}`);
  },

  getFieldTeamRoster: (docketId?: string) => {
    const qs = docketId && docketId !== 'all' ? `?docketId=${encodeURIComponent(docketId)}` : '';
    return request<User[]>(`/field-gps/team-roster${qs}`);
  },

  getLiveMapFeed: (filters?: { docketId?: string; projectId?: string }) => {
    const q = new URLSearchParams();
    if (filters?.docketId && filters.docketId !== 'all') q.set('docketId', filters.docketId);
    if (filters?.projectId && filters.projectId !== 'all') q.set('projectId', filters.projectId);
    const qs = q.toString() ? `?${q.toString()}` : '';
    return request<any>(`/field-gps/live-map-feed${qs}`);
  },

  getGeofenceConfig: (projectId?: string) => {
    const qs = projectId ? `?projectId=${encodeURIComponent(projectId)}` : '';
    return request<{ countyDefault?: GeofenceConfigRecord; docketConfigs?: GeofenceConfigRecord[]; effective?: GeofenceConfigRecord }>(
      `/field-gps/geofence-config${qs}`
    );
  },

  updateProjectGeofenceConfig: (
    projectId: string,
    data: {
      geofenceRadiusMeters: number;
      requiredAccuracyMeters: number;
      staleAfterSeconds?: number;
      offlineAfterSeconds?: number;
    }
  ) =>
    request<{ message: string; config: GeofenceConfigRecord }>(
      `/field-gps/geofence-config/${encodeURIComponent(projectId)}`,
      {
        method: 'PUT',
        body: JSON.stringify(data),
      }
    ),

  getFieldAssignments: (filters?: { projectId?: string; docketId?: string; status?: string; officerUserId?: string }) => {
    const q = new URLSearchParams();
    if (filters?.projectId && filters.projectId !== 'all') q.set('projectId', filters.projectId);
    if (filters?.docketId && filters.docketId !== 'all') q.set('docketId', filters.docketId);
    if (filters?.status && filters.status !== 'all') q.set('status', filters.status);
    if (filters?.officerUserId && filters.officerUserId !== 'all') q.set('officerUserId', filters.officerUserId);
    const qs = q.toString() ? `?${q.toString()}` : '';
    return request<FieldAssignmentRecord[]>(`/field-gps/assignments${qs}`);
  },

  createFieldAssignment: (data: {
    projectId: string;
    officerUserId: string;
    engineerUserId?: string;
    assignmentTitle: string;
    assignmentNotes?: string;
    geofenceRadiusMeters?: number;
    requiredAccuracyMeters?: number;
    scheduledDate?: string;
  }) =>
    request<{ message: string; assignment: FieldAssignmentRecord }>('/field-gps/assignments', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateFieldAssignmentStatus: (id: string, status: 'assigned' | 'active' | 'paused' | 'completed' | 'cancelled') =>
    request<{ message: string; assignment: FieldAssignmentRecord }>(
      `/field-gps/assignments/${encodeURIComponent(id)}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }
    ),

  getActiveLocationSession: () =>
    request<{ session: LocationSharingSessionRecord | null; recentPoints: any[] }>('/field-gps/sessions/active'),

  startLocationSharingSession: (data: {
    projectId?: string | null;
    assignmentId?: string | null;
    consentGranted: boolean;
    consentStatement?: string;
    deviceInfo?: Record<string, any>;
  }) =>
    request<{ message: string; session: LocationSharingSessionRecord }>('/field-gps/sessions/start', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  stopLocationSharingSession: (sessionId: string, reason?: string) =>
    request<{ message: string; sessionId: string; status: string; stoppedAt: string }>(
      `/field-gps/sessions/${encodeURIComponent(sessionId)}/stop`,
      {
        method: 'POST',
        body: JSON.stringify({ reason }),
      }
    ),

  reportLocationPermissionDenied: (data: {
    sessionId?: string | null;
    projectId?: string | null;
    assignmentId?: string | null;
    errorMessage?: string;
  }) =>
    request<{ sessionId: string; status: string; freshnessState: string; errorMessage: string }>(
      '/field-gps/sessions/permission-denied',
      {
        method: 'POST',
        body: JSON.stringify(data),
      }
    ),

  sendFieldLocationPing: (data: {
    sessionId: string;
    latitude: number;
    longitude: number;
    accuracyMeters?: number | null;
    altitudeMeters?: number | null;
    heading?: number | null;
    speedMps?: number | null;
    deviceCapturedAt?: string;
    isOfflineCapture?: boolean;
    projectId?: string | null;
    assignmentId?: string | null;
  }) =>
    request<{ message: string; snapshot: any }>('/field-gps/locations/ping', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  getProjectSiteVerificationPanel: (projectId: string) =>
    request<ProjectSiteVerificationPanelResponse>(
      `/field-gps/projects/${encodeURIComponent(projectId)}/verification-panel`
    ),

  verifyFieldSubmission: (
    submissionType: 'inspection' | 'progress' | 'photo' | 'milestone',
    id: string,
    decision: 'verified' | 'rejected' | 'evidence_requested',
    notes?: string,
    options?: {
      engineerObservations?: string;
      createCorrectiveAction?: {
        finding: string;
        actionRequired: string;
        dueDate: string;
        assignedToUserId?: string;
      };
    }
  ) =>
    request<{ message: string; submissionType: string; submissionId: string; verificationStatus: string; project?: Project }>(
      `/field-gps/submissions/${encodeURIComponent(submissionType)}/${encodeURIComponent(id)}/verify`,
      {
        method: 'POST',
        body: JSON.stringify({
          decision,
          notes,
          engineerObservations: options?.engineerObservations,
          createCorrectiveAction: options?.createCorrectiveAction,
        }),
      }
    ),

  captureProjectFieldLocation: (
    projectId: string,
    data: {
      latitude: number;
      longitude: number;
      accuracyMeters?: number | null;
      locationSourceType?: 'device_gps' | 'manual_entry';
      updateProjectCoordinates?: boolean;
      siteBoundaryGeojson?: any;
      capturedAt?: string;
      notes?: string;
    }
  ) =>
    request<{ message: string; pinUpdated: boolean; locationSourceType?: string; geofence: any; project: Project }>(
      `/field-gps/projects/${encodeURIComponent(projectId)}/capture-location`,
      {
        method: 'POST',
        body: JSON.stringify(data),
      }
    ),

  getSiteCheckIns: (filters?: { projectId?: string; docketId?: string; verificationStatus?: string; limit?: number }) => {
    const q = new URLSearchParams();
    if (filters?.projectId && filters.projectId !== 'all') q.set('projectId', filters.projectId);
    if (filters?.docketId && filters.docketId !== 'all') q.set('docketId', filters.docketId);
    if (filters?.verificationStatus && filters.verificationStatus !== 'all') q.set('verificationStatus', filters.verificationStatus);
    if (filters?.limit) q.set('limit', String(filters.limit));
    const qs = q.toString() ? `?${q.toString()}` : '';
    return request<import('../types').SiteCheckInRecord[]>(`/field-gps/check-ins${qs}`);
  },

  recordSiteCheckIn: (data: {
    projectId: string;
    assignmentId?: string | null;
    latitude?: number | null;
    longitude?: number | null;
    accuracyMeters?: number | null;
    permissionGranted?: boolean;
    permissionStatus?: 'granted' | 'denied' | 'unavailable';
    capturedAt?: string;
    deviceCapturedAt?: string;
    notes?: string;
    isOfflineCapture?: boolean;
    isOfflineSubmission?: boolean;
    clientCaptureId?: string;
  }) =>
    request<{ message: string; duplicate?: boolean; checkIn: import('../types').SiteCheckInRecord; checkin: import('../types').SiteCheckInRecord }>('/field-gps/check-in', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  recordSiteCheckOut: (data: {
    checkInId?: string;
    linkedCheckinId?: string;
    projectId?: string;
    latitude?: number | null;
    longitude?: number | null;
    accuracyMeters?: number | null;
    notes?: string;
  }) =>
    request<{ message: string; checkIn: import('../types').SiteCheckInRecord; checkin: import('../types').SiteCheckInRecord }>('/field-gps/check-out', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  getMonitoringRules: () =>
    request<import('../types').MonitoringAlertRulesConfig>('/field-gps/monitoring/rules'),

  updateMonitoringRules: (data: {
    overdueInspectionDays?: number;
    progressDiscrepancyPct?: number;
    upcomingDeadlineDays?: number;
    evidenceRetentionDays?: number;
    locationRetentionDays?: number;
    requireHumanReviewForStalled?: boolean;
  }) =>
    request<{ message: string; rules: import('../types').MonitoringAlertRulesConfig }>('/field-gps/monitoring/rules', {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  getMonitoringAlerts: (filters?: { docketId?: string; projectId?: string; status?: string; ruleType?: string; evaluate?: boolean }) => {
    const q = new URLSearchParams();
    if (filters?.docketId && filters.docketId !== 'all') q.set('docketId', filters.docketId);
    if (filters?.projectId && filters.projectId !== 'all') q.set('projectId', filters.projectId);
    if (filters?.status && filters.status !== 'all') q.set('status', filters.status);
    if (filters?.ruleType && filters.ruleType !== 'all') q.set('ruleType', filters.ruleType);
    if (filters?.evaluate) q.set('evaluate', 'true');
    const qs = q.toString() ? `?${q.toString()}` : '';
    return request<{ rules: import('../types').MonitoringAlertRulesConfig; alerts: import('../types').MonitoringAlertRecord[] }>(`/field-gps/monitoring/alerts${qs}`);
  },

  evaluateMonitoringAlerts: (options?: { notify?: boolean; docketId?: string }) =>
    request<{ evaluatedAt: string; rules: import('../types').MonitoringAlertRulesConfig; activeAlertCount: number; notificationsDispatched: number; alerts: import('../types').MonitoringAlertRecord[] }>(
      '/field-gps/monitoring/alerts/evaluate',
      {
        method: 'POST',
        body: JSON.stringify(options || { notify: true }),
      }
    ),

  reviewMonitoringAlert: (id: string, status: 'acknowledged' | 'under_review' | 'resolved' | 'dismissed', reviewNotes?: string) =>
    request<{ message: string; alert: import('../types').MonitoringAlertRecord }>(
      `/field-gps/monitoring/alerts/${encodeURIComponent(id)}/review`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status, reviewNotes }),
      }
    ),

  getGovernorFieldMonitoringSummary: (filters?: { docketId?: string; subCounty?: string }) => {
    const q = new URLSearchParams();
    if (filters?.docketId && filters.docketId !== 'all') q.set('docketId', filters.docketId);
    if (filters?.subCounty && filters.subCounty !== 'all') q.set('subCounty', filters.subCounty);
    const qs = q.toString() ? `?${q.toString()}` : '';
    return request<import('../types').GovernorFieldMonitoringSummary>(`/field-gps/executive-field-monitoring${qs}`);
  },
};


