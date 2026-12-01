export type UserRole =
  | 'governor'
  | 'deputy_governor'
  | 'cecm'
  | 'chief_officer'
  | 'docket_admin'
  | 'dept_officer'
  | 'project_manager'
  | 'finance_officer'
  | 'field_inspector'
  | 'field_officer'
  | 'engineer'
  | 'sub_county_officer'
  | 'ward_officer'
  | 'hr_director'
  | 'hr_officer'
  | 'employee'
  | 'auditor'
  | 'sys_admin';

export interface User {
  id: string;
  national_id_or_payroll: string;
  full_name: string;
  email: string;
  role: UserRole;
  designation: string;
  docket_id: string | null;
  department_id: string | null;
  permissions: string[];
  phone?: string | null;
  is_active?: number;
  last_login_at?: string | null;
  docket_name?: string | null;
  docket_abbreviation?: string | null;
  sub_county?: string | null;
  ward?: string | null;
  assigned_project_id?: string | null;
  assigned_project_title?: string | null;
  assigned_project_code?: string | null;
  invitation_token?: string | null;
  invitation_token_hash?: string | null;
  invitation_expires_at?: string | null;
  invitation_status?: 'pending_setup' | 'active' | 'suspended' | 'revoked' | 'expired' | null;
  appointment_letter_ref?: string | null;
  hr_scope?: string | null;
  activated_at?: string | null;
  created_at?: string;
}

export interface SeniorAccount {
  id: string;
  national_id_or_payroll: string;
  full_name: string;
  email: string;
  phone?: string | null;
  role: string;
  designation: string;
  docket_id?: string | null;
  is_active: number;
  last_login_at?: string | null;
  created_at: string;
  activated_at?: string | null;
  invitation_status: string;
  invitation_expires_at?: string | null;
  appointment_letter_ref?: string | null;
  hr_scope?: string | null;
  created_by_user_id?: string | null;
  created_by_name?: string | null;
  docket_name?: string | null;
  docket_abbreviation?: string | null;
  role_title?: string | null;
  hierarchy_level?: number;
}

export interface SeniorLeadershipRosterResponse {
  stats: {
    total: number;
    active: number;
    pendingSetup: number;
    suspended: number;
    governorCount: number;
    deputyGovernorCount: number;
    cecmCount: number;
    hrAdminCount: number;
  };
  accounts: SeniorAccount[];
}

export interface GeneralHrRequest {
  id: string;
  request_number: string;
  staff_id: string;
  staff_name: string;
  national_id?: string;
  docket_id: string;
  docket_name?: string;
  department_id?: string;
  department_name?: string;
  request_type: string;
  subject: string;
  description: string;
  urgency: 'low' | 'normal' | 'high' | 'urgent';
  status: 'pending' | 'under_review' | 'approved' | 'rejected' | 'completed';
  reviewer_id?: string;
  reviewer_name?: string;
  decision_date?: string;
  remarks?: string;
  attachment_url?: string;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface EmployeeSelfServiceProfileResponse {
  staff: any;
  leaveSummary: {
    annualEntitlement: number;
    daysUsed: number;
    leaveBalance: number;
    sickLeaveAvailable: number;
    compassionateLeaveAvailable: number;
    maternityPaternityAvailable: number;
  };
  leaves: any[];
  generalRequests: GeneralHrRequest[];
}

export interface IctDashboardSummary {
  stats: {
    totalDockets: number;
    assignedDockets: number;
    vacantDockets: number;
    totalCecms: number;
    activeCecms: number;
    suspendedCecms: number;
    pendingInvites: number;
    deptStaffCount: number;
  };
  dockets: any[];
  cecms: any[];
  recentAuditLogs: any[];
}

export interface DepartmentalUsersResponse {
  docket: Docket;
  stats: {
    totalStaff: number;
    activeStaff: number;
    suspendedStaff: number;
    fieldInspectors: number;
    projectManagers: number;
    technicalOfficers: number;
    subCountyWardOfficers: number;
  };
  staff: User[];
  projects: any[];
}

export interface InvitationValidationResponse {
  valid: boolean;
  user: {
    id: string;
    fullName: string;
    email: string;
    role: string;
    roleTitle: string;
    designation: string;
    docketName?: string;
    docketAbbreviation?: string;
    invitationStatus?: string;
  };
}

export interface Department {
  id: string;
  name: string;
  code: string;
  director_name?: string;
}

export interface PerformanceIndicator {
  name: string;
  target: string;
  frequency: string;
  current_actual?: string;
}

export interface Docket {
  id: string;
  name: string;
  abbreviation: string;
  description: string;
  cecm_user_id: string | null;
  chief_officer_user_id: string | null;
  docket_admin_user_id: string | null;
  cecm_name?: string | null;
  cecm_email?: string | null;
  chief_officer_name?: string | null;
  chief_officer_email?: string | null;
  docket_admin_name?: string | null;
  departments: Department[] | string[];
  operational_modules: string[];
  project_categories: string[];
  performance_indicators: PerformanceIndicator[];
  reporting_requirements: {
    frequency?: string;
    mandate?: string;
  };
  approval_workflow: {
    stages?: string[];
  };
  notification_rules?: any[];
  status: 'draft' | 'active' | 'suspended';
  is_provisioned?: number;
  provisioned_at?: string | null;
  projectCount?: number;
  totalBudget?: number;
  totalExpenditure?: number;
  formsCount?: number;
  assetsCount?: number;
  workspace?: DocketWorkspace | null;
  moduleInstances?: DocketModuleInstance[];
  customForms?: CustomForm[];
  auditHistory?: DocketAuditHistoryEntry[];
}

export interface ModuleTemplate {
  id: string;
  name: string;
  description: string;
  category: 'core' | 'operational' | 'compliance' | 'services';
  icon: string;
  default_config: Record<string, any>;
  supported_features: string[];
  display_order: number;
}

export interface DocketModuleInstance {
  id: string;
  docket_id: string;
  module_template_id: string;
  custom_title: string;
  is_enabled: number;
  configuration: Record<string, any>;
  provisioning_status: 'active' | 'suspended' | 'error';
  display_order: number;
  template_name?: string;
  template_description?: string;
  template_icon?: string;
  template_category?: string;
}

export interface DocketWorkspace {
  id: string;
  docket_id: string;
  layout_config: Record<string, any>;
  notification_rules: any[];
  approval_chain: any[];
  provisioned_version: number;
  last_provisioned_at: string;
  status: 'active' | 'suspended' | 'maintenance';
}

export type FormFieldType =
  | 'text'
  | 'textarea'
  | 'number'
  | 'currency'
  | 'date'
  | 'datetime'
  | 'dropdown'
  | 'multiselect'
  | 'checkbox'
  | 'file'
  | 'image'
  | 'location';

export interface FormFieldDefinition {
  key: string;
  label: string;
  type: FormFieldType;
  helpText?: string;
  required?: boolean;
  validation?: {
    min?: number;
    max?: number;
    pattern?: string;
  };
  defaultValue?: any;
  options?: string[];
  displayOrder: number;
  active: boolean;
}

export interface CustomForm {
  id: string;
  docket_id: string;
  form_key: string;
  title: string;
  description?: string | null;
  category: string;
  is_published: number;
  current_version: number;
  created_by: string;
  creator_name?: string;
  created_at: string;
  updated_at: string;
  schema?: FormFieldDefinition[];
  submission_count?: number;
}

export interface FormSubmission {
  id: string;
  form_id: string;
  form_version_id: string;
  docket_id: string;
  submitted_by: string;
  submitter_name?: string;
  submitter_role?: string;
  submission_data: Record<string, any>;
  status: 'submitted' | 'under_review' | 'verified' | 'rejected';
  review_comment?: string | null;
  submitted_at: string;
  version_number?: number;
}

export interface ServiceInfrastructureAsset {
  id: string;
  docket_id: string;
  asset_code: string;
  name: string;
  category: string;
  description?: string | null;
  department_id?: string | null;
  sub_county: string;
  ward: string;
  latitude?: number | null;
  longitude?: number | null;
  condition_status: 'excellent' | 'good' | 'fair' | 'critical' | 'decommissioned';
  operational_status: 'operational' | 'partially_operational' | 'non_functional' | 'under_maintenance';
  maintenance_history: {
    date: string;
    officer: string;
    notes: string;
    newCondition: string;
  }[];
  created_by?: string;
  creator_name?: string;
  created_at: string;
}

export interface DocketReport {
  id: string;
  docket_id: string;
  report_title: string;
  reporting_period: string;
  financial_year: string;
  content: any;
  status: 'draft' | 'submitted' | 'endorsed_by_cecm' | 'approved_by_governor';
  submitted_by: string;
  submitter_name?: string;
  submitted_at: string;
}

export interface DocketAuditHistoryEntry {
  id: string;
  docket_id: string;
  changed_by: string;
  changer_name?: string;
  changer_role?: string;
  change_type: string;
  before_state: any;
  after_state: any;
  reason: string;
  timestamp: string;
}

export interface ProjectMilestone {
  id: string;
  project_id: string;
  title: string;
  description?: string;
  due_date: string;
  completion_date?: string | null;
  weight_percentage: number;
  status: 'pending' | 'in_progress' | 'completed' | 'overdue';
  verification_status?: 'pending' | 'verified' | 'rejected' | 'evidence_requested' | string | null;
  verified_by_id?: string | null;
  verified_by_name?: string | null;
  verified_at?: string | null;
  verification_notes?: string | null;
}

export type ProjectLifecycleStatus =
  | 'planning'
  | 'submitted_for_review'
  | 'approved'
  | 'ongoing'
  | 'under_inspection'
  | 'completed'
  | 'handed_over'
  | 'delayed'
  | 'suspended'
  | 'cancelled'
  | 'requires_intervention'
  | 'procurement';

export interface Project {
  id: string;
  project_code: string;
  title: string;
  description?: string | null;
  docket_id: string;
  docket_name?: string;
  docket_abbreviation?: string;
  department_id?: string | null;
  project_category?: string | null;
  project_type?: string | null;
  development_programme?: string | null;
  village_locality?: string | null;
  sub_county: 'Keiyo North' | 'Keiyo South' | 'Marakwet East' | 'Marakwet West';
  ward: string;
  financial_year: string;
  budget_allocated: number;
  budget_classification?: 'development' | 'recurrent' | string | null;
  expenditure_to_date: number;
  status: ProjectLifecycleStatus | string;
  progress_percentage: number;
  verified_progress_percentage?: number | null;
  plannedProgressPct?: number | null;
  financial_progress_percentage?: number;
  contractor_name?: string | null;
  contractor_pin?: string | null;
  contractor_contact?: string | null;
  implementing_agency?: string | null;
  procurement_ref?: string | null;
  funding_source?: string | null;
  contract_sum?: number | null;
  start_date?: string | null;
  expected_end_date?: string | null;
  actual_end_date?: string | null;
  handover_date?: string | null;
  handed_over_to?: string | null;
  handover_certificate_no?: string | null;
  completion_certificate_no?: string | null;
  completion_verified_by?: string | null;
  completion_verified_at?: string | null;
  created_by: string;
  creator_name?: string;
  approver_name?: string;
  project_manager_id?: string | null;
  project_manager_name?: string | null;
  approval_status: 'draft' | 'pending_approval' | 'approved' | 'rejected' | string;
  approved_by?: string | null;
  approval_date?: string | null;
  created_at: string;
  updated_at?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  elevation_asl?: number | null;
  location_verified?: number | null;
  verification_status?: string | null;
  location_source_type?: LocationSourceType | string | null;
  location_captured_at?: string | null;
  location_accuracy_meters?: number | null;
  location_captured_by_id?: string | null;
  location_captured_by_name?: string | null;
  geojson_geometry?: string | null;
  assigned_field_officer_id?: string | null;
  assigned_engineer_id?: string | null;
  assigned_field_officer_name?: string | null;
  assigned_engineer_name?: string | null;
  is_confidential?: number | boolean | null;
  challenges?: string | null;
  corrective_actions?: string | null;
  photo_count?: number;
  document_count?: number;
  unverified_updates_count?: number;
  last_update_at?: string | null;
  last_inspection_date?: string | null;
  geofence_radius_meters?: number;
  required_gps_accuracy_meters?: number;
  gps_verification_required?: number;
  milestones?: ProjectMilestone[];
  inspections?: Inspection[];
  photos?: ProjectPhotoRecord[];
  progressUpdates?: ProjectProgressUpdate[];
  documents?: ProjectDocumentRecord[];
  statusHistory?: ProjectStatusHistoryEntry[];
  financialSummary?: ProjectFinancialSummary | null;
  chronologicalTimeline?: ProjectTimelineEvent[];
}

export interface Inspection {
  id: string;
  project_id: string;
  project_title?: string;
  project_code?: string;
  docket_name?: string;
  sub_county?: string;
  ward?: string;
  inspector_user_id: string;
  inspector_name?: string;
  inspection_date: string;
  snags_identified?: string | null;
  workmanship_rating: number; // 1 to 5
  recommendation: string;
  status: 'passed' | 'conditional' | 'failed';
  latitude?: number | null;
  longitude?: number | null;
  location_name?: string | null;
  assignment_id?: string | null;
  gps_accuracy_meters?: number | null;
  gps_captured_at?: string | null;
  distance_from_site_meters?: number | null;
  configured_radius_meters?: number | null;
  geofence_outcome?: GeofenceOutcome | string | null;
  verification_status?: SubmissionVerificationStatus | string;
  verified_by_id?: string | null;
  verified_by_name?: string | null;
  verified_at?: string | null;
  verification_notes?: string | null;
  is_offline_submission?: number | boolean;
  offline_captured_at?: string | null;
  project_site_lat?: number | null;
  project_site_lng?: number | null;
  geofence_radius_meters?: number | null;
  implementation_stage?: string | null;
  work_completed?: string | null;
  work_remaining?: string | null;
  progress_observations?: string | null;
  quality_assessment?: string | null;
  safety_compliance_observations?: string | null;
  identified_challenges?: string | null;
  corrective_actions_text?: string | null;
  recommended_interventions?: string | null;
  expected_resolution_date?: string | null;
  milestone_id?: string | null;
  engineer_observations?: string | null;
  engineer_signoff_by_id?: string | null;
  engineer_signoff_name?: string | null;
  engineer_signoff_at?: string | null;
  client_capture_id?: string | null;
  progress_assessed_percentage?: number | null;
  inspection_status?: string | null;
  findings?: string | null;
  created_at: string;
}

export interface ExecutiveDecision {
  id: string;
  decision_number: string;
  title: string;
  docket_id: string;
  docket_name?: string;
  docket_abbreviation?: string;
  category: 'budget_approval' | 'project_variation' | 'policy_directive' | 'taskforce_appointment' | 'emergency_intervention';
  priority: 'routine' | 'medium' | 'high' | 'urgent';
  summary: string;
  financial_implication: number;
  status: 'pending_governor' | 'under_review' | 'approved_by_governor' | 'declined';
  requested_by_id: string;
  requested_by_name?: string;
  requested_by_role?: string;
  action_officer_id?: string | null;
  governor_comment?: string | null;
  decision_date?: string | null;
  created_at: string;
}

export interface BudgetVoteHead {
  id: string;
  docket_id: string;
  docket_name?: string;
  financial_year: string;
  vote_head_code: string;
  vote_head_name: string;
  recurrent_allocation: number;
  development_allocation: number;
  total_allocation: number;
  expenditure_recorded: number;
  created_at: string;
}

export interface FeedEvent {
  id: string;
  event_type: 'project_update' | 'inspection_filed' | 'executive_decision' | 'delay_alert' | 'approval_granted' | 'budget_updated';
  docket_id: string | null;
  docket_name?: string | null;
  docket_abbreviation?: string | null;
  user_id: string;
  user_name: string;
  user_role: string;
  related_record_id: string | null;
  related_record_type: string | null;
  summary: string;
  details?: string | null;
  severity: 'info' | 'success' | 'warning' | 'critical';
  created_at: string;
}

export interface AuditLog {
  id: string;
  user_id: string | null;
  user_name: string | null;
  user_role: string | null;
  action: string;
  resource_type: string;
  resource_id: string | null;
  ip_address: string | null;
  details: any;
  timestamp: string;
}

export interface ExecutiveMetrics {
  kpis: {
    totalProjects: number;
    ongoingProjects: number;
    completedProjects: number;
    delayedProjects: number;
    awaitingApproval: number;
    totalBudget: number;
    totalExpenditure: number;
    pendingDecisions: number;
    openInfrastructureIssues?: number;
    pendingExecutiveActions?: number;
    unresolvedCorrectiveActions?: number;
    totalInspections?: number;
    absorptionRate?: number;
  };
  statusDistribution: { status: string; count: number }[];
  docketDistribution: {
    docket_id: string;
    name: string;
    abbreviation: string;
    project_count: number;
    total_budget: number;
    total_expenditure: number;
  }[];
  docketPerformance?: {
    docket_id: string;
    name: string;
    abbreviation: string;
    project_count: number;
    total_budget: number;
    total_expenditure: number;
    absorptionRate: number;
    activeCount: number;
  }[];
  financialYearDistribution: {
    financial_year: string;
    project_count: number;
    budget: number;
    expenditure: number;
  }[];
  subCountyDistribution: {
    sub_county: string;
    ward: string;
    count: number;
    budget: number;
  }[];
  overdueMilestones: {
    id: string;
    milestone_title: string;
    due_date: string;
    status: string;
    project_id: string;
    project_title: string;
    project_code: string;
    docket_name: string;
    docket_abbreviation: string;
  }[];
  delayedProjects?: {
    id: string;
    project_code: string;
    title: string;
    docket_id: string;
    sub_county: string;
    ward: string;
    budget_allocated: number;
    expenditure_to_date: number;
    status: string;
    progress_percentage: number;
    expected_end_date: string;
    docket_name: string;
  }[];
  gisProjects?: {
    id: string;
    project_code: string;
    title: string;
    docket_id: string;
    sub_county: string;
    ward: string;
    budget_allocated: number;
    expenditure_to_date: number;
    status: string;
    progress_percentage: number;
    latitude: number;
    longitude: number;
    elevation_asl?: number;
    location_verified: number;
    docket_name: string;
    docket_abbreviation: string;
  }[];
  timeSeriesTrends?: {
    month: string;
    reports_count: number;
    avg_progress: number;
    total_expenditure: number;
  }[];
  sankeyData?: {
    nodes: { id: string; name: string; category: string }[];
    links: { source: string; target: string; value: number }[];
  };
  departmentalBudgetUtilization6M?: DepartmentalBudgetUtilization6Months;
  multiGranularityTrends?: MultiGranularityTrendsPayload;
  previousPeriodComparison?: PreviousPeriodComparison;
  performanceHeatmaps?: PerformanceHeatmapsPayload;
  docketStatusStack?: DocketStatusStackRow[];
  hasData: boolean;
}

export type TrendGranularity = 'daily' | 'monthly' | 'quarterly' | 'annual';

export interface GranularityTrendPoint {
  key: string;
  label: string;
  projectCount: number;
  completedProjects: number;
  completionRate: number;
  avgProgress: number;
  budgetAllocated: number;
  expenditureRecorded: number;
  absorptionRate: number;
  progressUpdatesCount: number;
  operationalEventsCount: number;
}

export interface PreviousPeriodComparison {
  periodLabel: string;
  previousLabel: string;
  hasPreviousBaseline: boolean;
  projectsCurrent: number;
  projectsPrevious: number;
  projectsDelta: number;
  projectsDeltaPct: number | null;
  completedCurrent: number;
  completedPrevious: number;
  completedDelta: number;
  expenditureCurrent: number;
  expenditurePrevious: number;
  expenditureDelta: number;
  expenditureDeltaPct: number | null;
  avgProgressCurrent: number;
  avgProgressPrevious: number;
  avgProgressDelta: number;
}

export interface MultiGranularityTrendsPayload {
  granularity: TrendGranularity;
  daily: GranularityTrendPoint[];
  monthly: GranularityTrendPoint[];
  quarterly: GranularityTrendPoint[];
  annual: GranularityTrendPoint[];
  previousPeriodComparison: PreviousPeriodComparison;
}

export interface HeatmapCell {
  subCounty: string;
  projectCount: number;
  completedCount: number;
  delayedCount: number;
  avgProgress: number;
  budgetAllocated: number;
  expenditureRecorded: number;
  facilitiesCount: number;
  serviceDeliveryCount: number;
  score: number;
}

export interface DepartmentSubCountyHeatmapRow {
  docketId: string;
  docketName: string;
  abbreviation: string;
  totalProjects: number;
  totalBudget: number;
  cells: HeatmapCell[];
}

export interface WardPerformanceRow {
  subCounty: string;
  ward: string;
  projectCount: number;
  completedCount: number;
  delayedCount: number;
  avgProgress: number;
  budgetAllocated: number;
  facilitiesCount: number;
  spatialFeaturesCount: number;
}

export interface DocketStatusStackRow {
  docketId: string;
  abbreviation: string;
  docketName: string;
  completed: number;
  ongoing: number;
  planningProcurement: number;
  delayedIntervention: number;
  total: number;
}

export interface PerformanceHeatmapsPayload {
  subCounties: string[];
  departmentSubCounty: DepartmentSubCountyHeatmapRow[];
  subCountyWard: WardPerformanceRow[];
  docketStatusStack: DocketStatusStackRow[];
}

export interface DepartmentalBudgetUtilization6Months {
  months: Array<{
    month: string;
    label: string;
    totalMonthlySpend: number;
    totalCumulativeSpend: number;
    totalBudget: number;
    countyMonthlyUtilizationPct: number;
    countyCumulativeUtilizationPct: number;
    departments: Record<
      string,
      {
        abbreviation: string;
        docketName: string;
        budgetAllocated: number;
        monthlySpend: number;
        cumulativeSpend: number;
        monthlyUtilizationPct: number;
        cumulativeUtilizationPct: number;
      }
    >;
  }>;
  dockets: Array<{
    docketId: string;
    abbreviation: string;
    docketName: string;
    budgetAllocated: number;
    total6MonthSpend: number;
    latestCumulativePct: number;
  }>;
  hasPostedSpending: boolean;
  total6MonthSpend: number;
  startDate?: string;
  endDate?: string;
  peakMonth: {
    month: string;
    label: string;
    spend: number;
    utilizationPct: number;
  } | null;
}

// =============================================================================
// PHASE 3: LIVE COUNTY OPERATIONS TYPES
// =============================================================================

export interface CountyEvent {
  id: string;
  event_type: string;
  acting_user_id: string;
  acting_user_name: string;
  acting_user_role: string;
  docket_id: string | null;
  docket_name?: string | null;
  docket_abbreviation?: string | null;
  department_id?: string | null;
  related_record_id?: string | null;
  related_record_type?: string | null;
  summary: string;
  details?: any;
  previous_status?: string | null;
  new_status?: string | null;
  severity: 'info' | 'success' | 'warning' | 'critical';
  visibility: 'county_wide' | 'docket_only' | 'executive_only' | 'restricted';
  sensitivity: 'normal' | 'sensitive' | 'restricted';
  correlation_id?: string | null;
  timestamp: string;
}

export interface NotificationItem {
  id: string;
  user_id: string;
  event_id?: string | null;
  title: string;
  message: string;
  type: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  is_read: number;
  related_docket_id?: string | null;
  related_record_id?: string | null;
  related_record_type?: string | null;
  action_link?: string | null;
  delivery_channel?: string | null;
  created_at: string;
  read_at?: string | null;
}

export interface NotificationRule {
  id: string;
  rule_name: string;
  event_type: string;
  docket_id?: string | null;
  trigger_condition: string;
  recipient_strategy: string;
  specific_role?: string | null;
  title_template: string;
  message_template: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  delivery_channels: string[];
  is_active: number;
  created_at: string;
}

export interface NotificationPreference {
  user_id: string;
  in_app_enabled: number;
  email_enabled: number;
  sms_enabled: number;
  priority_threshold: 'low' | 'medium' | 'high' | 'urgent';
  muted_event_types: string[];
}

export interface WorkflowTransition {
  id: string;
  record_id: string;
  record_type: string;
  docket_id?: string | null;
  from_status: string;
  to_status: string;
  action_name: string;
  performed_by_id: string;
  performed_by_name: string;
  performed_by_role: string;
  comments?: string | null;
  timestamp: string;
}

export interface ProjectProgressUpdate {
  id: string;
  project_id: string;
  project_title?: string;
  project_code?: string;
  project_category?: string | null;
  current_project_status?: string | null;
  verified_progress_percentage?: number | null;
  milestone_title?: string;
  docket_id: string;
  docket_name?: string;
  docket_abbreviation?: string;
  sub_county?: string;
  ward?: string;
  reported_by_id: string;
  reported_by_name: string;
  reported_by_role?: string;
  reporting_period: string;
  previous_progress_percentage?: number | null;
  progress_percentage: number;
  work_completed: string;
  milestone_id?: string | null;
  challenges?: string | null;
  risks?: string | null;
  required_intervention?: string | null;
  recommendations?: string | null;
  inspection_date?: string | null;
  evidence_urls: string[] | string;
  document_ids?: string[] | string | null;
  verified_location?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  status_at_update: string;
  verification_status?: SubmissionVerificationStatus | string;
  verified_by_id?: string | null;
  verified_by_name?: string | null;
  verified_at?: string | null;
  verification_notes?: string | null;
  assignment_id?: string | null;
  gps_accuracy_meters?: number | null;
  gps_captured_at?: string | null;
  distance_from_site_meters?: number | null;
  configured_radius_meters?: number | null;
  geofence_outcome?: GeofenceOutcome | string | null;
  is_offline_submission?: number | boolean;
  offline_captured_at?: string | null;
  created_at: string;
}

export interface CorrectiveAction {
  id: string;
  inspection_id: string;
  project_id: string;
  project_title?: string;
  project_code?: string;
  docket_id: string;
  docket_name?: string;
  docket_abbreviation?: string;
  finding: string;
  action_required: string;
  assigned_to_user_id: string;
  assigned_to_name?: string;
  due_date: string;
  status: 'pending' | 'in_progress' | 'resolved' | 'overdue';
  resolution_notes?: string | null;
  resolved_at?: string | null;
  created_at: string;
}

export interface InfrastructureIssue {
  id: string;
  issue_code: string;
  docket_id: string;
  docket_name?: string;
  docket_abbreviation?: string;
  title: string;
  category: string;
  description: string;
  affected_project_id?: string | null;
  affected_asset_id?: string | null;
  sub_county: string;
  ward: string;
  latitude?: number | null;
  longitude?: number | null;
  priority: 'routine' | 'medium' | 'high' | 'emergency';
  status: 'reported' | 'under_investigation' | 'work_in_progress' | 'resolved' | 'closed';
  reported_by_id: string;
  reported_by_name: string;
  assigned_officer_id?: string | null;
  assigned_officer_name?: string | null;
  resolution_notes?: string | null;
  resolution_date?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ExecutiveAction {
  id: string;
  action_code: string;
  decision_id?: string | null;
  title: string;
  description: string;
  responsible_office: string;
  assigned_officer_id: string;
  assigned_officer_name: string;
  docket_id: string;
  docket_name?: string;
  docket_abbreviation?: string;
  due_date: string;
  priority: 'routine' | 'medium' | 'high' | 'urgent';
  status: 'pending' | 'in_progress' | 'awaiting_verification' | 'completed' | 'overdue';
  progress_percentage: number;
  progress_notes?: string | null;
  evidence_notes?: string | null;
  reviewer_comments?: string | null;
  verified_by?: string | null;
  completion_date?: string | null;
  created_at: string;
  updated_at: string;
}

export interface GeoJSONGeometry {
  type: string;
  coordinates: any;
}

export interface SpatialFeatureProperty {
  id: string;
  featureCode: string;
  name: string;
  category: string;
  subCategory?: string;
  docketId: string;
  docketName?: string;
  docketAbbreviation?: string;
  subCounty: string;
  ward: string;
  elevationAsl?: number | null;
  verificationStatus: 'unverified' | 'device_captured' | 'field_verified' | 'survey_grade' | 'independently_verified';
  verificationSource?: string;
  verificationAccuracyM?: number | null;
  verifiedByName?: string | null;
  verifiedAt?: string | null;
  updatedAt?: string | null;
  linkedProjectId?: string | null;
  projectTitle?: string | null;
  projectCode?: string | null;
  projectStatus?: string | null;
  projectCategory?: string | null;
  projectType?: string | null;
  financialYear?: string | null;
  fundingSource?: string | null;
  startDate?: string | null;
  expectedEndDate?: string | null;
  actualEndDate?: string | null;
  responsibleOfficerName?: string | null;
  budgetAllocated?: number | null;
  expenditureToDate?: number | null;
  progressPercentage?: number | null;
  verifiedProgressPercentage?: number | null;
  financialProgressPercentage?: number | null;
  contractorName?: string | null;
  inspectionCount?: number;
  lastInspectionDate?: string | null;
  locationSourceType?: LocationSourceType | string | null;
  locationAccuracyMeters?: number | null;
  locationCapturedAt?: string | null;
  inspectionVerificationStatus?: string | null;
  latestInspectionStatus?: string | null;
  unresolvedDefectsCount?: number;
  overdueMilestonesCount?: number;
  siteCheckinsCount?: number;
  dataOrigin?: 'verified_live_project' | 'verified_live_registry' | 'verified_live_service' | 'static_reference';
  dataOriginLabel?: string;
  photos?: any[];
  photosCount?: number;
  status: string;
  condition?: string;
  length_km?: number;
  surface_type?: string;
  capacity?: string | number;
  [key: string]: any;
}

export interface SpatialFeature {
  type: 'Feature';
  id: string;
  geometry: GeoJSONGeometry;
  properties: SpatialFeatureProperty;
}

export interface SpatialFeatureCollection {
  type: 'FeatureCollection';
  features: SpatialFeature[];
  count: number;
}

export interface SpatialBoundaryProperty {
  id: string;
  name: string;
  boundaryType: 'county' | 'sub_county' | 'ward';
  subCounty?: string | null;
  ward?: string | null;
  code: string;
  areaSqKm: number;
  sourceAttribution: string;
  isVerified: boolean;
}

export interface SpatialBoundaryFeature {
  type: 'Feature';
  id: string;
  geometry: GeoJSONGeometry;
  properties: SpatialBoundaryProperty;
}

export interface SpatialBoundaryCollection {
  type: 'FeatureCollection';
  features: SpatialBoundaryFeature[];
  count: number;
}

export interface GisDashboardSummary {
  totalProjects: number;
  mappedProjects: number;
  unlocatedProjects: number;
  totalFeatures: number;
  roadFeatures: number;
  waterFeatures: number;
  healthFeatures: number;
  delayedOnMap: number;
  openIncidents: number;
  subCountyDistribution: { sub_county: string; count: number }[];
  coverageDenominatorKnown: boolean;
  mappedPercentage: number;
}

export interface GisWardAnalyticsRow {
  ward: string;
  subCounty: string;
  centroidLat: number | null;
  centroidLng: number | null;
  totalProjects: number;
  mappedProjects: number;
  completedCount: number;
  ongoingCount: number;
  delayedCount: number;
  pendingCount: number;
  cancelledCount: number;
  budgetAllocated: number;
  expenditureToDate: number;
  avgCompletionPct: number;
  spatialAssetsCount: number;
  facilitiesCount: number;
  openIncidentsCount: number;
  categoriesBreakdown: Record<string, number>;
  serviceCasesTotal: number;
  serviceCasesResolved: number;
  serviceResolutionRate: number | null;
}

export interface GisSubCountyAnalyticsRow {
  subCounty: string;
  wardsCount: number;
  wardsWithProjects: number;
  totalProjects: number;
  mappedProjects: number;
  completedCount: number;
  ongoingCount: number;
  delayedCount: number;
  pendingCount: number;
  cancelledCount: number;
  budgetAllocated: number;
  expenditureToDate: number;
  avgCompletionPct: number;
  spatialAssetsCount: number;
  facilitiesCount: number;
  openIncidentsCount: number;
  serviceCasesTotal: number;
  serviceCasesResolved: number;
  serviceResolutionRate: number | null;
}

export interface GisIntelligenceResponse {
  kpis: {
    totalProjects: number;
    mappedProjects: number;
    unlocatedProjects: number;
    completedProjects: number;
    ongoingProjects: number;
    delayedProjects: number;
    pendingProjects: number;
    cancelledProjects: number;
    totalBudgetAllocated: number;
    totalExpenditure: number;
    budgetAbsorptionPct: number;
    averageCompletionPct: number;
    wardsWithProjects: number;
    totalOfficialWards: number;
    totalSpatialAssets: number;
    totalFacilitiesMapped: number;
    openIncidents: number;
  };
  filterOptions: {
    financialYears: string[];
    fundingSources: string[];
    categories: string[];
  };
  byWard: GisWardAnalyticsRow[];
  bySubCounty: GisSubCountyAnalyticsRow[];
  byCategory: Array<{
    category: string;
    count: number;
    budgetAllocated: number;
    expenditureToDate: number;
    avgCompletionPct: number;
  }>;
  departmentLocationMatrix: Array<{
    docketId: string;
    docketName: string;
    abbreviation: string;
    totalProjects: number;
    totalSpatialAssets: number;
    totalBudget: number;
    cells: Array<{
      subCounty: string;
      projectCount: number;
      spatialAssetsCount: number;
      budgetAllocated: number;
    }>;
  }>;
  underservedAreas: Array<{
    ward: string;
    subCounty: string;
    totalProjects: number;
    budgetAllocated: number;
    facilitiesCount: number;
    spatialAssetsCount: number;
    gapReason: string;
  }>;
  recentActivities: Array<{
    id: string;
    type: 'inspection' | 'progress' | 'incident';
    title: string;
    description: string;
    projectId?: string;
    projectTitle?: string;
    subCounty: string;
    ward: string;
    actorName?: string | null;
    timestamp: string;
  }>;
  projects: any[];
  facilities: Array<{
    id: string;
    code: string;
    name: string;
    type: string;
    subCounty: string;
    ward: string;
    status: string;
    latitude: number | null;
    longitude: number | null;
  }>;
}

// =========================================================================
// PHASE 5: COUNTY FINANCE, BUDGET, PROCUREMENT & EXPENDITURE TYPES
// =========================================================================

export interface FinancialYear {
  id: string;
  name: string;
  start_date: string;
  end_date: string;
  status: 'planning' | 'active' | 'closed' | 'archived';
  is_current: number;
  total_proposed_budget: number;
  total_approved_budget: number;
  total_revised_budget: number;
  appropriation_act_ref: string | null;
  gazette_notice_ref: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface BudgetAllocation {
  id: string;
  allocation_ref: string;
  financial_year: string;
  docket_id: string;
  docket_name?: string;
  docket_abbreviation?: string;
  department_id: string | null;
  vote_head_code: string;
  vote_head_name: string;
  programme_name: string;
  project_id: string | null;
  project_title?: string;
  classification: 'recurrent' | 'development';
  economic_classification: string;
  funding_source: string;
  original_amount: number;
  approved_adjustments: number;
  current_amount: number;
  status: 'draft' | 'submitted' | 'under_review' | 'approved' | 'revised' | 'frozen';
  approval_ref: string | null;
  approval_date: string | null;
  approved_by: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  expenditure_posted?: number;
  commitments_total?: number;
  available_balance?: number;
  utilization_percentage?: number;
}

export interface BudgetRevision {
  id: string;
  revision_ref: string;
  allocation_id: string;
  vote_head_code?: string;
  vote_head_name?: string;
  revision_type: 'supplementary_budget' | 'virement' | 'reallocation' | 'reduction' | 'grant_adjustment';
  previous_amount: number;
  adjustment_amount: number;
  new_amount: number;
  justification: string;
  supplementary_version: string;
  legal_authority_ref: string | null;
  status: 'draft' | 'submitted' | 'under_review' | 'approved' | 'rejected';
  requested_by_id: string;
  requested_by_name: string;
  reviewed_by_id: string | null;
  reviewed_by_name: string | null;
  approved_by_id: string | null;
  approved_by_name: string | null;
  approved_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ExpenditureRecord {
  id: string;
  expenditure_ref: string;
  allocation_id: string;
  vote_head_code?: string;
  vote_head_name?: string;
  project_id: string | null;
  project_title?: string;
  docket_id: string;
  docket_name?: string;
  department_id: string | null;
  financial_year: string;
  transaction_date: string;
  description: string;
  category: string;
  amount: number;
  currency: string;
  supplier_name: string | null;
  supplier_pin_reg: string | null;
  supporting_doc_ref: string | null;
  external_system_ref: string | null;
  status: 'submitted' | 'under_review' | 'approved' | 'posted' | 'rejected' | 'reversed';
  reversal_ref: string | null;
  reversal_reason: string | null;
  reversed_by: string | null;
  reversed_at: string | null;
  recorded_by_id: string;
  recorded_by_name: string;
  reviewed_by_id: string | null;
  reviewed_by_name: string | null;
  approved_by_id: string | null;
  approved_by_name: string | null;
  created_at: string;
  updated_at: string;
}

export interface CommitmentRecord {
  id: string;
  commitment_ref: string;
  allocation_id: string;
  project_id: string | null;
  contract_id: string | null;
  docket_id: string;
  financial_year: string;
  vendor_name: string;
  description: string;
  commitment_amount: number;
  liquidated_amount: number;
  status: 'active' | 'partially_liquidated' | 'fully_liquidated' | 'cancelled';
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface ProcurementPlan {
  id: string;
  procurement_ref: string;
  financial_year: string;
  procuring_department: string;
  docket_id: string;
  docket_name?: string;
  project_id: string | null;
  project_title?: string;
  allocation_id: string | null;
  vote_head_code?: string;
  title: string;
  description: string | null;
  category: 'Works' | 'Goods' | 'Non-Consultancy Services' | 'Consultancy Services';
  procurement_method: 'Open National Tender' | 'Request for Quotations' | 'Restricted Tendering' | 'Direct Procurement' | 'Framework Agreement' | 'Two-Stage Tendering';
  estimated_budget: number;
  agpo_target: 'Open' | 'Youth' | 'Women' | 'PWD';
  tender_reference: string | null;
  planned_start_date: string | null;
  planned_end_date: string | null;
  status: 'planned' | 'submitted' | 'approved' | 'tender_published' | 'evaluation' | 'award_pending' | 'awarded' | 'contract_signed' | 'in_progress' | 'completed' | 'cancelled';
  responsible_officer: string;
  approved_by: string | null;
  supporting_doc_ref: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface CountyContract {
  id: string;
  contract_ref: string;
  procurement_id: string | null;
  project_id: string | null;
  project_title?: string;
  docket_id: string;
  docket_name?: string;
  contract_title: string;
  contractor_name: string;
  contractor_pin: string | null;
  contractor_bank: string | null;
  contract_amount: number;
  original_amount: number;
  variations_total: number;
  start_date: string;
  expected_completion_date: string;
  actual_completion_date: string | null;
  performance_bond_ref: string | null;
  status: 'draft' | 'active' | 'in_progress' | 'substantially_completed' | 'completed' | 'terminated' | 'in_dispute';
  retention_percentage: number;
  signed_date: string | null;
  signed_by_county: string | null;
  signed_by_contractor: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  milestones?: ContractMilestone[];
  variations?: ContractVariation[];
}

export interface ContractMilestone {
  id: string;
  contract_id: string;
  milestone_name: string;
  deliverable_description: string | null;
  weight_percentage: number;
  target_amount: number;
  due_date: string;
  completion_date: string | null;
  status: 'pending' | 'in_progress' | 'submitted_for_inspection' | 'verified' | 'certified_for_payment' | 'paid';
  inspection_cert_ref: string | null;
  created_at: string;
}

export interface ContractVariation {
  id: string;
  contract_id: string;
  variation_number: number;
  variation_ref: string;
  previous_amount: number;
  variation_amount: number;
  new_contract_amount: number;
  justification: string;
  approval_ref: string;
  approved_by_id: string;
  approved_by_name: string;
  approved_at: string;
  created_at: string;
}

export interface FinanceExecutiveMetrics {
  financialYear: string;
  totalApprovedBudget: number;
  recordedExpenditure: number;
  availableBalance: number;
  overallAbsorptionRate: number;
  totalCommitments: number;
  recurrentBudget: number;
  recurrentExpenditure: number;
  developmentBudget: number;
  developmentExpenditure: number;
  docketBreakdown: Array<{
    docket_id: string;
    docket_name: string;
    docket_abbreviation: string;
    approved_budget: number;
    expenditure: number;
    commitments: number;
    available: number;
    absorption_rate: number;
  }>;
  procurementPipeline: {
    planned: number;
    in_tender: number;
    evaluation_award: number;
    contract_signed: number;
    completed: number;
    total: number;
  };
  delayedMilestonesCount: number;
  pendingRevisionsCount: number;
  pendingExpendituresCount: number;
  financialAlerts: Array<{
    id: string;
    severity: 'warning' | 'critical' | 'info';
    title: string;
    description: string;
    docketId?: string;
  }>;
}

// =========================================================================
// PHASE 6: HUMAN RESOURCE MANAGEMENT & COUNTY STAFF ADMINISTRATION TYPES
// =========================================================================

export interface StaffRecord {
  id: string;
  staff_number: string;
  national_id: string;
  first_name: string;
  last_name: string;
  full_name: string;
  gender: 'male' | 'female' | 'other';
  date_of_birth: string;
  official_email: string;
  phone_number: string;
  job_title: string;
  docket_id: string;
  docket_name?: string;
  department_id: string | null;
  department_name?: string;
  directorate: string | null;
  unit: string | null;
  employment_type: 'permanent_pensionable' | 'contractual' | 'casual' | 'intern_attache' | 'seconded';
  employment_status: 'active' | 'on_leave' | 'seconded' | 'suspended' | 'retired' | 'terminated';
  job_group: string;
  salary_scale: string | null;
  sub_county: string;
  ward: string | null;
  duty_station: string;
  date_of_appointment: string;
  contract_start_date: string | null;
  contract_end_date: string | null;
  supervisor_id: string | null;
  supervisor_name: string | null;
  qualifications: string; // JSON
  skills: string; // JSON
  emergency_contact: string; // JSON
  is_archived: number;
  archive_reason: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface EstablishmentRecord {
  id: string;
  docket_id: string;
  docket_name?: string;
  department_id: string | null;
  department_name?: string;
  position_title: string;
  job_group: string;
  approved_establishment: number;
  filled_positions: number;
  variance: number;
  job_description: string | null;
  minimum_qualifications: string | null;
  status: string;
  created_at: string;
  updated_at: string;
}

export interface RecruitmentRequisitionRecord {
  id: string;
  requisition_number: string;
  docket_id: string;
  docket_name?: string;
  department_id: string | null;
  position_title: string;
  job_group: string;
  number_of_vacancies: number;
  employment_type: string;
  duty_station: string;
  justification: string;
  status: 'planned' | 'requisitioned' | 'approved_by_co' | 'approved_by_cecm' | 'forwarded_to_cpsb' | 'advertised' | 'shortlisting' | 'interviewing' | 'selection_complete' | 'closed' | 'cancelled';
  cpsb_reference: string | null;
  advertisement_date: string | null;
  closing_date: string | null;
  applications_received: number;
  shortlisted_count: number;
  requested_by: string;
  requested_by_name: string;
  approved_by: string | null;
  approval_date: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface RecruitmentCandidateRecord {
  id: string;
  requisition_id: string;
  candidate_name: string;
  national_id: string;
  gender: string;
  phone: string;
  email: string;
  sub_county: string;
  highest_qualification: string;
  experience_years: number;
  shortlist_status: 'applied' | 'shortlisted' | 'rejected' | 'interviewed' | 'selected' | 'appointed';
  interview_score: number | null;
  interview_remarks: string | null;
  cpsb_appointment_letter_ref: string | null;
  created_at: string;
  updated_at: string;
}

export interface LeaveApplicationRecord {
  id: string;
  application_number: string;
  staff_id: string;
  staff_name: string;
  staff_number: string;
  docket_id: string;
  department_id: string | null;
  leave_type: 'annual' | 'sick' | 'maternity' | 'paternity' | 'compassionate' | 'study' | 'unpaid';
  start_date: string;
  end_date: string;
  total_days: number;
  handover_to_staff_id: string | null;
  handover_to_staff_name: string | null;
  reason: string;
  status: 'submitted' | 'supervisor_recommended' | 'supervisor_rejected' | 'hr_approved' | 'hr_rejected' | 'completed' | 'cancelled';
  supervisor_id: string | null;
  supervisor_name: string | null;
  supervisor_reviewed_at: string | null;
  supervisor_remarks: string | null;
  hr_reviewed_by: string | null;
  hr_reviewed_at: string | null;
  hr_remarks: string | null;
  resumption_date: string | null;
  created_at: string;
  updated_at: string;
}

export interface AttendanceLogRecord {
  id: string;
  staff_id: string;
  staff_number: string;
  staff_name: string;
  docket_id: string;
  duty_station: string;
  log_date: string;
  status: 'present' | 'field_duty' | 'on_leave' | 'sick_leave' | 'absent' | 'official_duty_travel';
  time_in: string | null;
  time_out: string | null;
  remarks: string | null;
  recorded_by: string;
  verification_status: 'pending' | 'verified' | 'flagged';
  created_at: string;
}

export interface PerformanceAppraisalRecord {
  id: string;
  appraisal_number: string;
  cycle_year: string;
  period: 'annual' | 'mid_year';
  staff_id: string;
  staff_name: string;
  staff_number: string;
  docket_id: string;
  department_id: string | null;
  job_title: string;
  job_group: string;
  supervisor_id: string;
  supervisor_name: string;
  status: 'draft' | 'submitted_by_staff' | 'supervisor_reviewed' | 'cecm_endorsed' | 'hr_finalized';
  key_objectives: string; // JSON
  employee_self_score: number | null;
  supervisor_score: number | null;
  agreed_final_score: number | null;
  performance_rating_grade: string | null;
  staff_comments: string | null;
  supervisor_comments: string | null;
  reviewer_cecm_comments: string | null;
  identified_training_needs: string | null;
  pip_required: number;
  pip_details: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface TrainingProgrammeRecord {
  id: string;
  training_code: string;
  title: string;
  description: string;
  institution_provider: string;
  category: 'leadership_governance' | 'financial_management' | 'technical_engineering' | 'health_clinical' | 'ict_digitization' | 'records_compliance';
  start_date: string;
  end_date: string;
  duration_days: number;
  target_docket_id: string | null;
  approved_budget_cost: number;
  linked_vote_head: string | null;
  status: 'planned' | 'scheduled' | 'ongoing' | 'completed' | 'cancelled';
  participants_list: string; // JSON
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface PayrollPeriodRecord {
  id: string;
  period_month: string;
  period_label: string;
  financial_year: string;
  status: 'draft' | 'under_verification' | 'authorized' | 'disbursed' | 'closed';
  active_headcount: number;
  total_gross_pay: number;
  total_employer_contributions: number;
  docket_breakdown: string; // JSON
  exception_flags: string; // JSON
  authorized_by: string | null;
  authorized_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface StaffDocumentRecord {
  id: string;
  staff_id: string;
  document_title: string;
  document_type: 'appointment_letter' | 'contract' | 'academic_certificate' | 'appraisal_doc' | 'training_certificate' | 'leave_slip' | 'other';
  document_reference: string | null;
  file_url: string;
  file_size_kb: number;
  uploaded_by: string;
  uploaded_at: string;
  access_level: 'public_dept' | 'confidential_hr' | 'supervisor_only';
}

export interface OrganizationalUnitRecord {
  id: string;
  unit_code: string;
  name: string;
  parent_unit_id: string | null;
  level: 'governors_office' | 'cecm_office' | 'chief_officer_office' | 'directorate' | 'department' | 'unit';
  docket_id: string | null;
  head_of_unit_user_id: string | null;
  head_of_unit_name: string | null;
  head_of_unit_title: string | null;
  description: string | null;
  created_at: string;
  updated_at: string;
}

export interface HrExecutiveMetrics {
  totalStaff: number;
  activeStaff: number;
  staffOnLeave: number;
  approvedEstablishment: number;
  filledPositions: number;
  vacantPositions: number;
  establishmentAbsorptionRate: number;
  staffByEmploymentType: { type: string; label: string; count: number; percentage: number }[];
  staffByDocket: { docketId: string; docketName: string; abbreviation: string; count: number; budgetPercentage: number }[];
  staffBySubCounty: { subCounty: string; count: number }[];
  upcomingContractExpirationsCount: number;
  upcomingRetirementsCount: number;
  activeRecruitmentsCount: number;
  appraisalCompletionRate: number;
  activeTrainingCount: number;
  monthlyPayrollTotalGross: number;
  openLeaveApplicationsCount: number;
  recentStaff: StaffRecord[];
  upcomingExpirations: { id: string; staff_number: string; full_name: string; job_title: string; docket_name: string; contract_end_date: string; days_remaining: number }[];
  approachingRetirements: { id: string; staff_number: string; full_name: string; job_title: string; docket_name: string; date_of_birth: string; age: number }[];
}

// ==========================================
// Phase 7: Citizen Services & Participation Types
// ==========================================
export interface CitizenServiceRecord {
  id: string;
  service_code: string;
  name: string;
  category: string;
  docket_id: string;
  docket_name?: string;
  department_id: string | null;
  department_name?: string;
  description: string;
  eligibility_requirements: string; // JSON array string
  required_documents: string; // JSON array string
  application_procedure: string;
  official_fees: string;
  expected_timeline_days: number;
  service_location: string;
  contact_email: string;
  contact_phone: string;
  is_published: number;
  last_reviewed_date: string;
  created_at: string;
  updated_at: string;
}

export interface CitizenServiceRequestRecord {
  id: string;
  tracking_number: string;
  service_id: string | null;
  service_name?: string;
  service_category: string;
  subject: string;
  description: string;
  docket_id: string;
  docket_name?: string;
  department_id: string | null;
  sub_county: string;
  ward: string | null;
  location_details: string;
  latitude: number | null;
  longitude: number | null;
  priority: 'low' | 'normal' | 'urgent' | 'emergency';
  status: 'submitted' | 'acknowledged' | 'under_review' | 'assigned' | 'in_progress' | 'awaiting_info' | 'resolved' | 'closed' | 'reopened';
  is_anonymous: number;
  citizen_name: string | null;
  citizen_phone: string | null;
  citizen_email: string | null;
  assigned_to_user_id: string | null;
  assigned_to_name: string | null;
  target_resolution_date: string;
  resolved_at: string | null;
  resolution_summary: string | null;
  reopen_reason: string | null;
  linked_project_id: string | null;
  linked_project_title?: string;
  attachments: string; // JSON array of { name, url, type }
  satisfaction_rating: number | null;
  satisfaction_feedback: string | null;
  created_at: string;
  updated_at: string;
}

export interface CitizenRequestUpdateRecord {
  id: string;
  request_id: string;
  update_type: 'status_change' | 'citizen_update' | 'internal_note' | 'assignment';
  is_internal_only: number;
  author_id: string | null;
  author_name: string;
  author_role: string | null;
  message: string;
  previous_status: string | null;
  new_status: string | null;
  created_at: string;
}

export interface CitizenComplaintRecord {
  id: string;
  complaint_number: string;
  category: 'service_delivery' | 'officer_conduct' | 'infrastructure_delay' | 'environmental_hazard' | 'procurement_irregularity' | 'billing_revenue' | 'other';
  docket_id: string;
  docket_name?: string;
  department_id: string | null;
  subject: string;
  allegation_details: string;
  affected_service: string | null;
  sub_county: string;
  ward: string | null;
  location_details: string | null;
  is_confidential: number;
  complainant_name: string | null;
  complainant_phone: string | null;
  complainant_email: string | null;
  is_anonymous: number;
  priority: 'routine' | 'elevated' | 'critical';
  investigation_status: 'received' | 'preliminary_assessment' | 'investigation_active' | 'remedial_action_proposed' | 'resolved' | 'closed' | 'escalated';
  assigned_investigator_id: string | null;
  assigned_investigator_name: string | null;
  response_deadline: string;
  investigation_findings: string | null;
  remedial_action_taken: string | null;
  resolution_outcome: string | null;
  escalated_to: string | null;
  escalation_reason: string | null;
  conflict_of_interest_noted: number;
  reassigned_from_user_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface PublicConsultationRecord {
  id: string;
  consultation_code: string;
  title: string;
  category: 'cidp_review' | 'annual_budget' | 'fiscal_strategy' | 'ward_projects' | 'environmental_policy' | 'bylaws';
  docket_id: string;
  docket_name?: string;
  description: string;
  objectives: string; // JSON array
  target_sub_counties: string; // JSON array
  target_wards: string; // JSON array
  start_date: string;
  end_date: string;
  status: 'open' | 'closed' | 'under_review' | 'outcome_published';
  meeting_venue: string | null;
  meeting_datetime: string | null;
  online_instructions: string | null;
  background_documents: string; // JSON array
  official_minutes_url: string | null;
  county_response_matrix: string | null;
  closure_report_summary: string | null;
  submissions_count?: number;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface ConsultationSubmissionRecord {
  id: string;
  consultation_id: string;
  submission_number: string;
  participant_name: string;
  participant_type: 'resident' | 'community_group' | 'cbo_ngo' | 'business_association' | 'ward_committee';
  sub_county: string;
  ward: string | null;
  phone: string | null;
  email: string | null;
  proposal_title: string;
  written_memorandum: string;
  attachment_url: string | null;
  submission_date: string;
  review_status: 'received' | 'reviewed' | 'incorporated' | 'noted_with_response' | 'referred';
  county_official_comment: string | null;
  is_publicly_visible: number;
}

export interface CitizenNotificationLogRecord {
  id: string;
  recipient: string;
  channel: 'in_app' | 'sms' | 'email';
  notification_type: 'submission_ack' | 'status_update' | 'assignment' | 'escalation' | 'resolution';
  reference_number: string;
  message_text: string;
  delivery_status: 'delivered' | 'queued' | 'provider_logged';
  sent_at: string;
}

export interface CitizenExecutiveMetrics {
  totalRequests: number;
  newUnassigned: number;
  underReview: number;
  assignedInProgress: number;
  awaitingFeedback: number;
  resolvedClosed: number;
  overdueCount: number;
  avgResolutionTimeDays: number;
  complaintsTotal: number;
  complaintsActive: number;
  complaintsOverdue: number;
  activeConsultations: number;
  totalConsultationSubmissions: number;
  satisfactionAverage: number;
  satisfactionRatedCount: number;
  satisfactionRate: number;
  bySubCounty: { subCounty: string; count: number; resolved: number }[];
  byDocket: { docketId: string; docketName: string; total: number; open: number; overdue: number }[];
  byCategory: { category: string; count: number }[];
  byComplaintCategory: { category: string; count: number; escalated: number }[];
}

// ==========================================
// Phase 8: AI Intelligence & Decision Support Types
// ==========================================

export interface AiExecutiveInsightRecord {
  id: string;
  insight_type: 'project_risk' | 'budget_variance' | 'workforce_gap' | 'service_delivery' | 'procurement_milestone' | 'governance_alert';
  title: string;
  docket_id: string;
  docket_name: string;
  project_id: string | null;
  project_title: string | null;
  reporting_period: string;
  finding_explanation: string;
  operational_impact: string;
  recommended_action: string;
  confidence_score: number;
  evidence_sources: string; // JSON array of { type, id, title, metric, recorded_value }
  data_quality_notes: string | null;
  status: 'active' | 'acknowledged' | 'action_created' | 'dismissed';
  acknowledged_by: string | null;
  acknowledged_at: string | null;
  created_at: string;
}

export interface AiProjectRiskAlertRecord {
  id: string;
  project_id: string;
  project_code: string;
  project_title: string;
  docket_id: string;
  docket_name?: string;
  risk_category: 'milestone_delay' | 'cost_overrun' | 'inspection_snag' | 'contractor_inactivity' | 'procurement_delay' | 'data_stagnation';
  severity: 'low' | 'medium' | 'high' | 'critical';
  expected_position: string;
  recorded_position: string;
  supporting_records: string; // JSON array
  reason_for_warning: string;
  suggested_followup: string;
  review_status: 'unreviewed' | 'acknowledged' | 'investigating' | 'action_assigned' | 'resolved' | 'dismissed';
  reviewed_by: string | null;
  review_notes: string | null;
  reviewed_at: string | null;
  created_at: string;
}

export interface AiExecutiveReportRecord {
  id: string;
  report_number: string;
  title: string;
  report_type: 'daily_ops' | 'weekly_progress' | 'monthly_county' | 'quarterly_departmental' | 'annual_development' | 'budget_performance' | 'infrastructure_progress' | 'citizen_delivery';
  reporting_period: string;
  docket_id: string | null;
  docket_name?: string | null;
  project_id: string | null;
  executive_summary: string;
  kpi_metrics: string; // JSON
  verified_achievements: string; // JSON
  outstanding_activities: string; // JSON
  budget_expenditure_summary: string | null;
  delayed_projects_summary: string | null;
  citizen_delivery_indicators: string | null;
  identified_risks: string; // JSON
  recommended_actions: string; // JSON
  source_records_and_limitations: string;
  distinction_facts_vs_ai: string;
  approval_status: 'draft' | 'under_review' | 'approved' | 'published';
  approved_by: string | null;
  approved_at: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface AiActionItemRecord {
  id: string;
  action_code: string;
  title: string;
  description: string;
  source_insight_id: string | null;
  source_type: 'ai_recommendation' | 'executive_report' | 'risk_alert' | 'manual';
  supporting_evidence: string;
  responsible_officer_id: string | null;
  responsible_officer_name: string;
  responsible_docket_id: string;
  responsible_docket_name?: string;
  priority: 'low' | 'medium' | 'high' | 'critical';
  due_date: string;
  status: 'proposed' | 'approved' | 'rejected' | 'in_progress' | 'completed' | 'overdue';
  related_project_id: string | null;
  related_project_title: string | null;
  human_approval_required: number;
  approved_by_user_id: string | null;
  approved_by_user_name: string | null;
  approval_history: string;
  completion_notes: string | null;
  completed_at: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface AiKnowledgeDocumentRecord {
  id: string;
  document_code: string;
  title: string;
  category: 'development_plan' | 'budget_policy' | 'department_report' | 'procurement' | 'service_charter' | 'audit_report' | 'statutory_act';
  docket_id: string | null;
  file_url: string;
  summary: string;
  extracted_text: string;
  key_entities: string;
  access_roles: string;
  indexing_status: 'indexed' | 'processing' | 'failed';
  uploaded_by: string;
  created_at: string;
}

export interface AskEmc360AnswerPayload {
  answer: string;
  sourcesCited: Array<{ type: string; id: string; title: string; link?: string }>;
  dataSourcesAccessed: string[];
  reportingPeriodCovered: string;
  missingDataDisclosed: string | null;
  clarificationPrompt?: string | null;
  executionDurationMs: number;
}

// ==========================================
// Phase 9: Security, Compliance & Testing Types
// ==========================================

export interface SecurityTestCaseResult {
  id: string;
  category: 'authentication' | 'authorization' | 'data_integrity' | 'injection_defense' | 'ai_security' | 'disaster_recovery';
  name: string;
  description: string;
  status: 'passed' | 'failed' | 'warning';
  assertionsEvaluated: number;
  durationMs: number;
  evidence: string;
  remediation?: string;
}

export interface SecurityTestRunRecord {
  id: string;
  executed_by: string;
  total_tests: number;
  passed_tests: number;
  failed_tests: number;
  test_results: SecurityTestCaseResult[];
  duration_ms: number;
  created_at: string;
}

export interface DatabaseBackupRecord {
  id: string;
  filename: string;
  filepath: string;
  size_bytes: number;
  integrity_status: string;
  created_by: string;
  created_at: string;
}

export interface ComplianceControlItem {
  statute: string;
  section: string;
  technicalControl: string;
  responsibleOfficer: string;
  evidenceRequired: string;
  status: string;
}

export interface TechnicalAuditReport {
  reportDate: string;
  system: string;
  county: string;
  securityPostureScore: number;
  activeDefenses: Array<{ name: string; status: 'active' | 'warning'; detail: string }>;
  verifiedCapabilities: string[];
  vulnerabilitiesAudited: Array<{
    cveOrCategory: string;
    description: string;
    riskLevel: 'critical' | 'high' | 'medium' | 'low';
    mitigationStatus: 'mitigated' | 'remediated' | 'monitoring';
    implementedControl: string;
  }>;
  complianceOverview: {
    kenyaDataProtectionAct2019: string;
    publicFinanceManagementAct2012: string;
    publicProcurementAct2015: string;
  };
  latestTestSummary?: {
    runId: string;
    total: number;
    passed: number;
    failed: number;
    executedAt: string;
  };
}

// --- PHASE 11: GOVERNMENT PILOT READINESS & UAT TYPES ---

export interface PilotSettings {
  id: string;
  pilot_name: string;
  start_date: string;
  target_completion_date: string;
  status: 'planning' | 'configuration' | 'ready_for_testing' | 'testing_in_progress' | 'blocked' | 'completed';
  participating_departments: string[];
  participating_dockets: string[];
  assigned_coordinators: Array<{
    user_id: string;
    name: string;
    role_title: string;
    department: string;
    email: string;
    phone: string;
  }>;
  executive_sponsor: string;
  scope_summary: string;
  readiness_checklist: Array<{
    id: string;
    category: string;
    item: string;
    status: 'pending' | 'in_progress' | 'verified' | 'blocked';
    owner: string;
    notes?: string;
  }>;
  updated_at: string;
}

export interface UatTestCase {
  id: string;
  test_case_code: string;
  category: string;
  module: string;
  objective: string;
  preconditions: string;
  steps: string[];
  expected_result: string;
  actual_result?: string;
  status: 'not_run' | 'pass' | 'fail' | 'blocked' | 'retest_required';
  severity: 'critical' | 'high' | 'medium' | 'low';
  priority: 'p1' | 'p2' | 'p3' | 'p4';
  assigned_tester_id?: string;
  assigned_tester_name?: string;
  execution_date?: string;
  evidence_attachment_ref?: string;
  comments?: string;
  history: Array<{
    date: string;
    tester_name: string;
    status: string;
    notes: string;
  }>;
  created_at: string;
  updated_at: string;
}

export interface DefectItem {
  id: string;
  issue_number: string;
  title: string;
  description: string;
  affected_module: string;
  steps_to_reproduce: string;
  expected_behavior: string;
  actual_behavior: string;
  severity: 'critical' | 'high' | 'medium' | 'low';
  priority: 'immediate' | 'high' | 'medium' | 'low';
  status: 'open' | 'assigned' | 'in_progress' | 'fixed' | 'ready_for_retest' | 'retested_verified' | 'closed';
  linked_test_case_id?: string;
  linked_test_case_code?: string;
  assigned_developer?: string;
  reporter_name: string;
  reporter_role: string;
  resolution_notes?: string;
  resolution_date?: string;
  created_at: string;
  updated_at: string;
}

export interface TrainingTrack {
  id: string;
  track_code: string;
  role_group: string;
  title: string;
  description: string;
  target_audience: string;
  duration_hours: number;
  modules: Array<{
    module_id: string;
    title: string;
    topics: string[];
    hands_on_exercises: string[];
    materials_url?: string;
  }>;
  learning_objectives: string[];
  assessment_criteria: string[];
}

export interface TrainingCohort {
  id: string;
  cohort_name: string;
  track_id: string;
  track_title: string;
  venue_or_link: string;
  start_date: string;
  end_date: string;
  instructor_name: string;
  status: 'scheduled' | 'in_progress' | 'completed' | 'cancelled';
  enrolled_participants: Array<{
    user_id: string;
    full_name: string;
    designation: string;
    docket_name: string;
    attendance_status: 'present' | 'absent' | 'excused';
    assessment_score?: number;
    certified: boolean;
  }>;
  created_at: string;
}

export interface FeedbackSubmission {
  id: string;
  feedback_number: string;
  user_id: string;
  user_name: string;
  role_title: string;
  department: string;
  category: 'workflow_usability' | 'system_performance' | 'feature_gap' | 'data_accuracy' | 'user_interface';
  rating: number;
  narrative: string;
  recommendation: string;
  sentiment: 'positive' | 'neutral' | 'concern' | 'critical';
  reviewed_by_admin: boolean;
  admin_response?: string;
  created_at: string;
}

export interface PilotAssessmentReport {
  report_generated_at: string;
  county: string;
  pilot_name: string;
  pilot_status: string;
  executive_sponsor: string;
  timeline: {
    start_date: string;
    target_completion_date: string;
  };
  uat_metrics: {
    total_test_cases: number;
    passed: number;
    failed: number;
    blocked: number;
    retest_required: number;
    pass_rate_percentage: number;
  };
  defect_metrics: {
    total_reported: number;
    critical_open: number;
    high_open: number;
    fixed_or_verified: number;
  };
  training_metrics: {
    total_cohorts: number;
    total_enrolled: number;
    certified_participants: number;
    certification_rate: number;
  };
  checklist_metrics: {
    total_items: number;
    verified: number;
    pending_or_in_progress: number;
  };
  user_feedback_summary: {
    total_submissions: number;
    average_rating: string;
    positive_sentiment_count: number;
  };
  decision_verdict: 'READY_FOR_EXPANDED_ROLLOUT' | 'CONDITIONAL_PILOT_PROGRESS' | 'BLOCKED_BY_DEFECTS';
  recommendations: string[];
}

// =============================================================================
// PHASE 12: OPERATIONAL MONITORING, MAINTENANCE & CONTINUOUS IMPROVEMENT TYPES
// =============================================================================

export interface TelemetrySummary {
  processUptimeSeconds: number;
  processStartTime: string;
  memoryUsageMb: {
    rss: number;
    heapTotal: number;
    heapUsed: number;
    external: number;
  };
  nodeVersion: string;
  platform: string;
  architecture: string;
  totalRequestsHandled: number;
  requestsPerMinute: number;
  statusBreakdown: {
    s2xx: number;
    s3xx: number;
    s4xx: number;
    s5xx: number;
  };
  errorRatePercentage: number;
  latencyMs: {
    avg: number;
    median: number;
    p95: number;
    p99: number;
    min: number;
    max: number;
  };
  slowestRequests: Array<{
    timestamp: number;
    method: string;
    route: string;
    statusCode: number;
    durationMs: number;
    error?: boolean;
  }>;
  measuredVsCloudIndicators: {
    measured: string[];
    unavailableCloudServices: string[];
  };
}

export interface StorageFootprint {
  dbSizeBytes: number;
  dbSizeFormatted: string;
  walSizeBytes: number;
  walSizeFormatted: string;
  shmSizeBytes: number;
  backupsSizeBytes: number;
  backupsSizeFormatted: string;
  backupsCount: number;
  walJournalMode: string;
}

export interface TableStatistic {
  tableName: string;
  rowCount: number;
  description: string;
}

export interface SystemLogEntry {
  id: string;
  timestamp: string;
  correlation_id: string;
  level: 'DEBUG' | 'INFO' | 'WARNING' | 'ERROR' | 'CRITICAL';
  module: string;
  error_code: string | null;
  message: string;
  context_json: string;
  user_id: string | null;
  ip_address: string | null;
}

export interface IncidentRecord {
  id: string;
  incident_number: string;
  title: string;
  description: string;
  affected_module: string;
  severity: 'critical' | 'high' | 'medium' | 'low';
  priority: 'P1' | 'P2' | 'P3' | 'P4';
  detected_at: string;
  reported_at: string;
  assigned_officer: string;
  status: 'open' | 'acknowledged' | 'under_investigation' | 'mitigated' | 'resolved' | 'closed';
  investigation_notes: string;
  resolution_details: string;
  root_cause_analysis: string;
  preventive_actions: string;
  related_audit_events: string[];
  related_defects: string[];
  sla_target_hours: number;
  resolved_at: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface IncidentTimelineEvent {
  id: string;
  incident_id: string;
  timestamp: string;
  author_name: string;
  action: string;
  notes: string;
}

export interface ReleaseRecord {
  id: string;
  version: string;
  build_number: string;
  release_date: string;
  release_type: 'major' | 'minor' | 'patch' | 'hotfix';
  environment: 'Development' | 'Staging / Pilot' | 'Production';
  summary: string;
  changes: Array<{
    category: string;
    description: string;
    ticket_ref?: string;
  }>;
  rollback_plan: string;
  migration_status: string;
  status: 'deployed' | 'staged' | 'scheduled' | 'rolled_back';
  verified_by: string;
  verification_checklist: Array<{
    id: string;
    item: string;
    category: string;
    verified: boolean;
    verified_at?: string;
    verified_by?: string;
  }>;
}

export interface ImprovementProposal {
  id: string;
  proposal_code: string;
  title: string;
  category: 'pilot_feedback' | 'incident_rca' | 'performance' | 'security' | 'feature';
  priority: 'critical' | 'high' | 'medium' | 'low';
  status: 'proposed' | 'approved' | 'in_progress' | 'deployed' | 'deferred';
  target_version: string;
  estimated_effort: string;
  description: string;
  business_value: string;
  origin_reference: string;
  submitted_by: string;
  created_at: string;
  updated_at: string;
}

export interface MaintenanceConfig {
  maintenanceMode: boolean;
  maintenanceMessage: string;
}

export interface IntegrityCheckResult {
  ok: boolean;
  integrityMessage: string;
  foreignKeyViolations: any[];
  checkedAt: string;
  durationMs: number;
}

export interface OrphanScanResult {
  orphanedProjectsCount: number;
  orphanedUsersCount: number;
  orphanedComplaintsCount: number;
  orphanedBudgetsCount: number;
  details: Array<{ entity: string; issue: string; count: number }>;
}

export interface StaffServiceHistoryRecord {
  id: string;
  staff_id: string;
  staff_number?: string;
  event_type: 'appointment' | 'transfer' | 'promotion' | 'disciplinary' | 'separation' | 'salary_review';
  event_date: string;
  effective_date: string;
  title: string;
  description?: string | null;
  previous_value?: string | null;
  new_value?: string | null;
  is_confidential: number;
  recorded_by?: string;
  recorder_name?: string;
  reference_letter_number?: string | null;
  created_at: string;
}

export interface EmployeePaymentRecord {
  id: string;
  staff_id?: string | null;
  staff_number: string;
  employee_name: string;
  docket_id: string;
  docket_name?: string;
  docket_name_resolved?: string;
  docket_abbr?: string;
  department_id?: string | null;
  department_name?: string | null;
  payroll_period: string;
  payroll_period_id?: string | null;
  payment_status: 'processed' | 'pending' | 'failed' | 'requires_verification';
  payroll_reference: string;
  payment_method: string;
  bank_name?: string | null;
  account_number_masked?: string | null;
  net_amount: number;
  payment_date: string;
  verification_status: 'verified' | 'unverified';
  verified_by?: string | null;
  verified_at?: string | null;
  source: string;
  exceptions_flag?: string | null;
  created_at: string;
}

export interface ProjectPhotoRecord {
  id: string;
  project_id: string;
  project_code?: string;
  project_title?: string;
  sub_county?: string;
  ward?: string;
  docket_id?: string;
  docket_name?: string;
  docket_abbreviation?: string;
  photo_url: string;
  caption: string;
  description?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  elevation?: number | null;
  accuracy_meters?: number | null;
  captured_at: string;
  submitted_by_id?: string;
  submitter_name?: string;
  submitter_role?: string;
  milestone_id?: string | null;
  inspection_id?: string | null;
  approval_status: string;
  verification_status?: SubmissionVerificationStatus | string;
  exif_metadata_json?: string | null;
  source_type?: string | null;
  photo_category?: PhotoEvidenceCategory | string | null;
  original_file_name?: string | null;
  original_mime_type?: string | null;
  original_file_size_bytes?: number | null;
  device_metadata_json?: string | null;
  system_metadata_json?: string | null;
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  distance_from_site_meters?: number | null;
  geofence_outcome?: GeofenceOutcome | string | null;
  is_offline_submission?: number | boolean;
  created_at: string;
}

export interface RevenueRecordItem {
  id: string;
  revenue_ref: string;
  financial_year: string;
  period_month: string;
  revenue_stream: string;
  category: 'own_source_revenue' | 'national_transfer' | 'conditional_grant';
  target_amount: number;
  collected_amount: number;
  variance_amount: number;
  sub_county: string | null;
  collection_point: string | null;
  bank_slip_ref: string | null;
  status: 'pending' | 'collected' | 'reconciled' | 'banked';
  recorded_by: string | null;
  created_at: string;
}

export interface PayrollIntegrityExceptionRecord {
  id: string;
  employee_ref: string;
  staff_id: string | null;
  employee_name: string;
  docket_id: string | null;
  docket_name: string | null;
  department_id: string | null;
  department_name: string | null;
  anomaly_type: string;
  risk_level: 'critical' | 'high' | 'medium' | 'low';
  affected_amount: number;
  evidence_reason: string;
  assigned_reviewer_id: string | null;
  assigned_reviewer_name: string | null;
  investigation_status: 'pending_review' | 'under_investigation' | 'verified' | 'correction_required' | 'escalated' | 'resolved';
  review_notes: string | null;
  resolution_summary: string | null;
  resolved_by: string | null;
  resolved_at: string | null;
  flagged_at: string;
  updated_at: string;
}

export interface PayrollRegistryEmployee {
  id: string;
  staff_number: string;
  first_name: string;
  last_name: string;
  full_name: string;
  gender: string;
  date_of_birth: string;
  official_email: string;
  phone_number: string;
  job_title: string;
  docket_id: string;
  department_id?: string | null;
  employment_type: string;
  employment_status: string;
  job_group: string;
  salary_scale?: string | null;
  sub_county: string;
  ward?: string | null;
  duty_station: string;
  date_of_appointment: string;
  contract_end_date?: string | null;
  supervisor_name?: string | null;
  payroll_reference?: string | null;
  payment_status?: string | null;
  basic_salary: number;
  house_allowance: number;
  commuter_allowance: number;
  other_allowances: number;
  gross_salary: number;
  net_salary: number;
  statutory_deductions: number;
  verification_status: 'verified' | 'pending_verification' | 'flagged_review';
  verified_at?: string | null;
  verified_by?: string | null;
  bank_name?: string | null;
  bank_account_masked?: string | null;
  national_id_masked: string;
  docket_name?: string | null;
  department_name?: string | null;
}

export interface FinanceCommandCenterPayload {
  kpis: {
    totalApprovedBudget: number;
    totalExpenditure: number;
    remainingBudget: number;
    absorptionRate: number;
    totalRevenueTarget: number;
    totalRevenueCollected: number;
    revenueCollectionRate: number;
    totalPayrollExpected: number;
    totalPayrollDisbursed: number;
    payrollDiscrepancy: number;
    totalStaffEstablishment: number;
    totalFilledPositions: number;
    totalVacantPositions: number;
    verifiedStaffCount: number;
    activeGhostExceptionsCount: number;
    fundsAtRiskAmount: number;
  };
  budgetAnalysis: {
    approved: number;
    expenditure: number;
    commitments: number;
    remaining: number;
    absorptionRate: number;
    byClassification: Array<{ name: string; approved: number; expenditure: number; balance: number }>;
  };
  revenuePerformance: {
    totalTarget: number;
    totalCollected: number;
    collectionRate: number;
    streams: Array<{
      stream: string;
      category: string;
      target: number;
      collected: number;
      variance: number;
      rate: number;
    }>;
  };
  expenditureAnalysis: {
    byCategory: Array<{ category: string; amount: number; percentage: number }>;
    byDocket: Array<{ docketName: string; docketAbbr: string; approved: number; expenditure: number; rate: number }>;
    byEconomicClass: Array<{ name: string; amount: number }>;
  };
  payrollExpenditure: {
    byMonth: Array<{ month: string; gross: number; net: number; deductions: number; headcount: number }>;
    byDepartment: Array<{ departmentName: string; docketName: string; amount: number; headcount: number }>;
    byEmploymentCategory: Array<{ category: string; amount: number; headcount: number }>;
    bySalaryGrade: Array<{ grade: string; amount: number; headcount: number }>;
  };
  salaryDistribution: {
    byDepartment: Array<{ name: string; value: number }>;
    byEmploymentType: Array<{ name: string; value: number }>;
  };
  budgetAllocation: Array<{
    docketName: string;
    docketAbbr: string;
    recurrent: number;
    development: number;
    total: number;
  }>;
  monthlyTrends: Array<{
    month: string;
    revenue: number;
    expenditure: number;
    payroll: number;
  }>;
  budgetAbsorption: Array<{
    docketName: string;
    docketAbbr: string;
    approved: number;
    expenditure: number;
    rate: number;
  }>;
  payrollReconciliation: {
    expectedTotal: number;
    verifiedTotal: number;
    discrepancyTotal: number;
    matchingCount: number;
    unmatchedCount: number;
    pendingCount: number;
    failedCount: number;
    periods: Array<{
      period: string;
      periodLabel: string;
      expectedGross: number;
      actualDisbursed: number;
      discrepancy: number;
      status: string;
      headcount: number;
    }>;
  };
  employeeEstablishment: {
    approvedPositions: number;
    filledPositions: number;
    vacantPositions: number;
    awaitingVerification: number;
    verifiedPositions: number;
    byDocket: Array<{ docketName: string; approved: number; filled: number; vacant: number }>;
  };
  payrollExceptionsSummary: {
    totalOpen: number;
    byRisk: { critical: number; high: number; medium: number; low: number };
    byAnomalyType: Array<{ type: string; count: number; affectedAmount: number }>;
    affectedAmount: number;
  };
  projectFinance: {
    totalProjects: number;
    totalApprovedBudget: number;
    totalExpenditure: number;
    totalCommitments: number;
    avgProgress: number;
    projects: Array<{
      id: string;
      code: string;
      title: string;
      docketName: string;
      budget: number;
      expenditure: number;
      progress: number;
      status: string;
    }>;
  };
  hasData: boolean;
}

export interface FinanceReportExport {
  reportTitle: string;
  reportType: string;
  financialYear: string;
  generationDate: string;
  generatedBy: string;
  authoritativeSource: string;
  recordsCount: number;
  records: any[];
}

export interface CitizenProjectFeedbackRecord {
  id: string;
  project_id: string | null;
  project_name: string;
  docket_id: string | null;
  docket_name?: string;
  sub_county: string;
  ward: string | null;
  citizen_name: string;
  is_anonymous: number;
  reaction_type: 'endorsement' | 'praise' | 'suggestion' | 'defect_alert' | 'inquiry';
  rating: number;
  feedback_text: string;
  likes_count: number;
  status: string;
  created_at: string;
}

export interface ProjectGalleryPhoto {
  id: string;
  photoUrl: string;
  caption: string;
  stage?: string;
  capturedAt?: string;
  inspectorName?: string;
  credit?: string;
}

export interface SubcountyProjectRecord {
  id: string;
  ref: string;
  name: string;
  category: string;
  subCategory: string;
  docketId: string;
  docketName: string;
  subCounty: string;
  ward: string | null;
  lat: number;
  lng: number;
  status: string;
  condition?: string;
  verificationStatus?: string;
  verificationSource?: string;
  metadata?: any;
  feedbackCount?: number;
  avgRating?: number;
  photos?: ProjectGalleryPhoto[];
}

export interface PublicDocketSummary {
  id: string;
  name: string;
  abbreviation: string;
  description?: string;
  color_code?: string;
  icon_name?: string;
  status?: string;
}

// =========================================================================
// NEXT-GENERATION INTELLIGENT COUNTY OS TYPES
// =========================================================================

export interface ExecutiveCommandIntelligence {
  generatedAt: string;
  actor: {
    name: string;
    role: string;
    designation: string;
  };
  overview: {
    totalProjects: number;
    ongoingProjects: number;
    completedProjects: number;
    delayedProjects: number;
    pendingProjectApprovals: number;
    avgPhysicalProgress: number;
    avgFinancialProgress: number;
    approvedBudget: number;
    postedExpenditure: number;
    activeCommitments: number;
    revenueCollected: number;
    revenueTarget: number;
    absorptionRate: number;
    activeStaffCount: number;
    openPayrollExceptions: number;
    citizenOpenRequests: number;
    citizenOverdueRequests: number;
    activeComplaints: number;
    mappedSpatialFeatures: number;
    pendingExecutiveDecisions: number;
    pendingWorkflowDocuments: number;
    overdueKpis: number;
    requiresInterventionProjects?: number;
  };
  docketComparisons: Array<{
    docketId: string;
    docketName: string;
    abbreviation: string;
    status: string;
    projectCount: number;
    completedProjects: number;
    delayedProjects: number;
    avgProjectProgress: number;
    budgetAllocated: number;
    expenditureRecorded: number;
    absorptionRate: number;
    staffCount: number;
    kpiCount: number;
    kpiAchievementPct: number;
    openCitizenCases: number;
  }>;
  criticalAlerts: Array<{
    id: string;
    severity: 'critical' | 'high' | 'medium';
    category: string;
    title: string;
    detail: string;
    targetView: string;
  }>;
  statusBreakdown?: Array<{
    status: string;
    count: number;
  }>;
  financialYearTrends?: Array<{
    financialYear: string;
    projectCount: number;
    completedProjects: number;
    completionRate: number;
    avgProgress: number;
    budgetAllocated: number;
    expenditureRecorded: number;
    absorptionRate: number;
  }>;
  monthlyTrends?: Array<{
    month: string;
    projectCount: number;
    completedProjects: number;
    completionRate: number;
    avgProgress: number;
    budgetAllocated: number;
    expenditureRecorded: number;
    absorptionRate: number;
  }>;
  departmentalBudgetUtilization6M?: DepartmentalBudgetUtilization6Months;
  multiGranularityTrends?: MultiGranularityTrendsPayload;
  previousPeriodComparison?: PreviousPeriodComparison;
  performanceHeatmaps?: PerformanceHeatmapsPayload;
  docketStatusStack?: DocketStatusStackRow[];
  operationalIntelligence?: ExecutiveOperationalIntelligence;
}

export interface ElectronicDocumentRecord {
  id: string;
  doc_number: string;
  title: string;
  doc_type: 'cabinet_memo' | 'policy_brief' | 'engineering_design' | 'contract_agreement' | 'inspection_certificate' | 'circular' | 'audit_response';
  docket_id: string | null;
  docket_name?: string | null;
  classification: 'public' | 'internal' | 'confidential' | 'restricted';
  version: number;
  checksum: string;
  file_url: string;
  summary: string;
  related_project_id: string | null;
  approval_stage: 'draft' | 'co_review' | 'cecm_endorsement' | 'executive_assent' | 'approved' | 'rejected' | 'archived';
  current_approver_role: string | null;
  uploaded_by_id: string;
  uploaded_by_name: string;
  created_at: string;
  updated_at: string;
}

export interface DigitalCorrespondenceRecord {
  id: string;
  ref_number: string;
  direction: 'incoming' | 'outgoing' | 'internal_memo';
  subject: string;
  body_summary: string;
  sender_name: string;
  sender_office: string;
  recipient_docket_id: string | null;
  recipient_docket_name?: string | null;
  recipient_role: string | null;
  priority: 'routine' | 'urgent' | 'immediate';
  due_date: string | null;
  status: 'received' | 'routed' | 'action_in_progress' | 'responded' | 'closed' | 'overdue';
  action_officer_name: string | null;
  response_notes: string | null;
  linked_document_id: string | null;
  created_by_id: string;
  created_by_name: string;
  created_at: string;
  updated_at: string;
}

export interface ProcurementWorkflowRecord {
  id: string;
  tender_number: string;
  title: string;
  docket_id: string;
  docket_name?: string | null;
  project_id: string | null;
  procurement_method: 'open_tender' | 'restricted_tender' | 'rfq' | 'direct_procurement' | 'framework';
  estimated_cost: number;
  awarded_amount: number | null;
  vendor_name: string | null;
  vendor_pin: string | null;
  stage: 'requisition' | 'tender_advertised' | 'evaluation' | 'award_recommendation' | 'award_approved' | 'contract_signed' | 'rejected';
  approval_status: 'pending' | 'approved' | 'rejected';
  closing_date: string | null;
  initiated_by_id: string;
  initiated_by_name: string;
  created_at: string;
  updated_at: string;
}

export interface WorkflowApprovalStep {
  id: string;
  entity_type: string;
  entity_id: string;
  entity_ref: string;
  stage_name: string;
  decision: string;
  actor_id: string;
  actor_name: string;
  actor_role: string;
  comments: string | null;
  created_at: string;
}

export interface DocketKpiRecord {
  id: string;
  kpi_code: string;
  docket_id: string;
  docket_name?: string | null;
  docket_abbreviation?: string | null;
  sub_county: string;
  financial_year: string;
  indicator_name: string;
  unit: string;
  baseline_value: number;
  target_value: number;
  actual_value: number;
  achievement_pct: number;
  due_date: string;
  frequency: 'Monthly' | 'Quarterly' | 'Bi-Annual' | 'Annual';
  status: 'on_track' | 'at_risk' | 'overdue' | 'achieved' | 'not_started';
  owner_name: string;
  notes: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface KpiScorecardsResponse {
  summary: {
    totalKpis: number;
    achievedCount: number;
    onTrackCount: number;
    atRiskCount: number;
    overdueCount: number;
    overallAchievementPct: number;
  };
  docketScorecards: Array<{
    docketId: string;
    docketName: string;
    abbreviation: string;
    kpiCount: number;
    achievedCount: number;
    overdueCount: number;
    avgAchievementPct: number;
    projectCount: number;
    avgProjectProgress: number;
  }>;
  subCountyScorecards: Array<{
    subCounty: string;
    kpiCount: number;
    achievedCount: number;
    overdueCount: number;
    avgAchievementPct: number;
    projectsCount: number;
  }>;
  overdueAlerts: DocketKpiRecord[];
}

export interface KpiPeriodicReport {
  id: string;
  report_code: string;
  title: string;
  reporting_period: string;
  docket_id: string | null;
  total_kpis: number;
  achieved_count: number;
  on_track_count: number;
  overdue_count: number;
  average_achievement_pct: number;
  summary_json: string;
  generated_by_id: string;
  generated_by_name: string;
  created_at: string;
}

export interface DuplicateDetectionReport {
  scannedAt: string;
  totalActiveStaffScanned: number;
  duplicateGroupsCount: number;
  criticalMatchesCount: number;
  groups: Array<{
    id: string;
    matchType: 'national_id' | 'staff_number' | 'phone_number' | 'official_email' | 'name_and_dob';
    matchValue: string;
    severity: 'critical' | 'high' | 'medium';
    records: Array<{
      id: string;
      staff_number: string;
      national_id: string;
      full_name: string;
      date_of_birth: string;
      official_email: string;
      phone_number: string;
      docket_id: string;
      docket_name?: string;
      job_title: string;
      employment_status: string;
      net_salary: number;
      gross_salary: number;
    }>;
  }>;
}

export interface PayrollReconciliationSummary {
  reconciledAt: string;
  activeStaffCount: number;
  totalPaymentRecords: number;
  totalGrossAmount: number;
  totalNetAmount: number;
  verifiedCount: number;
  verifiedNetAmount: number;
  unverifiedCount: number;
  unverifiedNetAmount: number;
  openIntegrityExceptions: number;
  openRiskAmount: number;
  duplicateGroupsCount: number;
}

export interface CountyAnnouncementRecord {
  id: string;
  notice_code: string;
  title: string;
  category: 'service_notice' | 'tender_notice' | 'public_participation' | 'health_advisory' | 'emergency_alert' | 'executive_statement';
  docket_id: string | null;
  docket_name?: string | null;
  sub_county: string;
  summary: string;
  body: string;
  priority: 'normal' | 'high' | 'urgent';
  effective_date: string;
  expiry_date: string | null;
  is_published: number;
  published_by_id: string;
  published_by_name: string;
  created_at: string;
  updated_at: string;
}

// ---------------------------------------------------------------------------
// ADVANCED COUNTY OPERATIONS & INSTITUTIONAL INTELLIGENCE TYPES
// ---------------------------------------------------------------------------

export interface CountySupplier {
  id: string;
  supplier_code: string;
  company_name: string;
  kra_pin: string;
  business_reg_no: string | null;
  category: string;
  agpo_category: string;
  bank_name: string | null;
  bank_branch: string | null;
  contact_person: string | null;
  phone: string | null;
  email: string | null;
  tax_compliance_expiry: string | null;
  status: 'active' | 'suspended' | 'blacklisted';
  performance_score: number | null;
  created_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface PaymentCertificateRecord {
  id: string;
  cert_number: string;
  contract_id: string;
  contract_ref?: string;
  contract_title?: string;
  contractor_name?: string;
  milestone_id: string | null;
  milestone_name?: string | null;
  gross_amount: number;
  retention_deducted: number;
  net_payable: number;
  work_verified_by: string | null;
  status: 'submitted' | 'verified' | 'approved' | 'paid' | 'rejected';
  submitted_by_id: string;
  submitted_by_name: string;
  verified_by_id?: string | null;
  verified_by_name?: string | null;
  approved_by_id?: string | null;
  approved_by_name?: string | null;
  paid_at?: string | null;
  approval_notes?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ContractExpiryAlert {
  id: string;
  contract_ref: string;
  contract_title: string;
  contractor_name: string;
  docket_id: string;
  docket_name?: string | null;
  contract_amount: number;
  expected_completion_date: string;
  daysRemaining: number;
  status: string;
}

export interface RevenueCollectionCentre {
  id: string;
  centre_code: string;
  name: string;
  sub_county: string;
  ward: string | null;
  stream_category: string;
  collector_officer_name: string | null;
  daily_target: number;
  status: 'active' | 'inactive';
  created_at: string;
}

export interface RevenueIntelligencePayload {
  summary: {
    totalTarget: number;
    totalCollected: number;
    totalArrears: number;
    reconciledAmount: number;
    unreconciledCount: number;
    collectionRate: number;
    activeCentresCount: number;
    recordsCount: number;
  };
  bySubCounty: Array<{ subCounty: string; target: number; collected: number; arrears: number; records: number }>;
  byStream: Array<{ stream: string; target: number; collected: number; arrears: number; attainmentPct: number }>;
  byChannel: Array<{ channel: string; collected: number; count: number }>;
  dailyTrend: Array<{ date: string; collected: number; count: number }>;
  centres: RevenueCollectionCentre[];
}

export type CountyAssetClass =
  | 'vehicle'
  | 'equipment'
  | 'building'
  | 'land'
  | 'machinery'
  | 'ict_resource'
  | 'infrastructure';

export interface AssetMaintenanceLogRecord {
  id: string;
  asset_id: string;
  service_date: string;
  maintenance_type: string;
  cost: number;
  technician_or_vendor: string;
  next_due_date: string | null;
  condition_after: string;
  notes: string;
  logged_by_id?: string | null;
  logged_by_name: string;
  created_at: string;
}

export interface CountyAssetRecord extends ServiceInfrastructureAsset {
  asset_class?: CountyAssetClass;
  serial_or_reg_no?: string | null;
  department_id?: string | null;
  location_details?: string | null;
  responsible_officer_id?: string | null;
  responsible_officer_name?: string | null;
  acquisition_date?: string | null;
  acquisition_cost?: number;
  current_valuation?: number;
  useful_life_years?: number;
  maintenance_interval_days?: number;
  next_maintenance_date?: string | null;
  disposal_status?: 'active' | 'pending_disposal' | 'disposed';
  disposal_date?: string | null;
  disposal_method?: string | null;
  disposal_value?: number | null;
  disposal_notes?: string | null;
  docket_name?: string | null;
  maintenanceHistory?: AssetMaintenanceLogRecord[];
}

export interface CountyAssetsSummary {
  totalAssets: number;
  activeAssets: number;
  disposedAssets: number;
  totalAcquisitionCost: number;
  totalCurrentValuation: number;
  maintenanceDueCount: number;
  criticalCount: number;
  byClass: Array<{ assetClass: string; count: number; valuation: number }>;
}

export interface CidpPriorityRecord {
  id: string;
  priority_code: string;
  cidp_cycle: string;
  strategic_pillar: string;
  programme_name: string;
  docket_id: string;
  docket_name?: string | null;
  linked_budget_allocation_id: string | null;
  target_outcome: string;
  baseline_pct: number;
  target_pct: number;
  current_progress_pct: number;
  financial_year: string;
  status: 'on_track' | 'at_risk' | 'delayed' | 'achieved';
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface AnnualWorkPlanRecord {
  id: string;
  awp_code: string;
  cidp_priority_id: string | null;
  programme_name?: string | null;
  strategic_pillar?: string | null;
  docket_id: string;
  docket_name?: string | null;
  project_id: string | null;
  project_title?: string | null;
  kpi_id: string | null;
  financial_year: string;
  activity_title: string;
  quarter: 'Q1' | 'Q2' | 'Q3' | 'Q4' | 'Annual';
  allocated_budget: number;
  planned_output: string;
  actual_output: string | null;
  completion_pct: number;
  responsible_officer: string | null;
  status: 'planned' | 'in_progress' | 'completed' | 'delayed';
  created_at: string;
  updated_at: string;
}

export interface CountyRecordSearchItem extends ElectronicDocumentRecord {
  retention_category?: string;
  retention_years?: number;
  archive_box_ref?: string | null;
  legal_hold?: number;
  disposition_status?: 'active' | 'pending_disposal' | 'archived' | 'disposed';
}

export interface CountyRecordsSearchResponse {
  documents: CountyRecordSearchItem[];
  correspondence: DigitalCorrespondenceRecord[];
}

export interface RecordAuditHistoryResponse {
  workflowSteps: WorkflowApprovalStep[];
  auditLogs: Array<{
    id: string;
    stage_name: string;
    decision: string;
    actor_name: string | null;
    actor_role: string | null;
    comments: string | null;
    created_at: string;
    source: string;
  }>;
}

export interface EmergencyIncidentRecord {
  id: string;
  incident_code: string;
  title: string;
  category: 'flooding' | 'landslide' | 'drought' | 'disease_outbreak' | 'fire' | 'road_collapse' | 'other';
  severity: 'low' | 'moderate' | 'high' | 'critical';
  docket_id: string | null;
  docket_name?: string | null;
  sub_county: string;
  ward: string;
  location_name: string;
  latitude: number | null;
  longitude: number | null;
  affected_households: number;
  immediate_needs: string | null;
  commander_name: string | null;
  status: 'reported' | 'responding' | 'contained' | 'resolved' | 'closed';
  resolution_notes: string | null;
  reported_by_id: string;
  reported_by_name: string;
  reported_at: string;
  resolved_at: string | null;
  updated_at: string;
}

export interface EmergencyResourceRecord {
  id: string;
  resource_code: string;
  name: string;
  resource_type: 'ambulance' | 'fire_engine' | 'excavator' | 'water_bowser' | 'medical_kit' | 'relief_food' | 'tent' | 'personnel_team';
  quantity_total: number;
  quantity_available: number;
  unit: string;
  depot_location: string;
  status: 'ready' | 'deployed' | 'maintenance';
  created_at: string;
}

export interface EmergencyDispatchRecord {
  id: string;
  incident_id: string;
  incident_code?: string;
  incident_title?: string;
  resource_id: string;
  resource_name?: string;
  resource_type?: string;
  quantity_allocated: number;
  dispatched_to_officer: string;
  dispatched_by_id: string;
  dispatched_by_name: string;
  dispatched_at: string;
  returned_at: string | null;
  status: 'dispatched' | 'on_site' | 'returned' | 'consumed';
  notes: string | null;
}

export interface EmergencySummary {
  totalIncidents: number;
  openIncidents: number;
  criticalActive: number;
  resolvedIncidents: number;
  totalAffectedHouseholds: number;
  totalResources: number;
  availableResourceUnits: number;
}

export interface HealthFacilityRecord {
  id: string;
  facility_code: string;
  name: string;
  facility_level: 'Level 2 Dispensary' | 'Level 3 Health Centre' | 'Level 4 Sub-County Hospital' | 'Level 5 County Referral';
  ownership: 'County Government' | 'FBO' | 'Private';
  sub_county: string;
  ward: string;
  latitude: number | null;
  longitude: number | null;
  bed_capacity: number;
  maternity_beds: number;
  clinical_staff_count: number;
  cold_chain_status: 'functional' | 'degraded' | 'offline';
  essential_drug_stock_pct: number;
  operational_status: 'operational' | 'partial' | 'closed';
  facility_in_charge: string | null;
  created_at: string;
  updated_at: string;
}

export interface HealthMonthlyReportRecord {
  id: string;
  facility_id: string;
  facility_name?: string;
  sub_county?: string;
  report_month: string;
  outpatient_visits: number;
  inpatient_admissions: number;
  skilled_deliveries: number;
  immunizations_given: number;
  stockout_alerts: string | null;
  essential_drug_stock_pct: number;
  submitted_by_id: string;
  submitted_by_name: string;
  created_at: string;
}

export interface HealthAnalyticsResponse {
  summary: {
    totalFacilities: number;
    operationalFacilities: number;
    totalBeds: number;
    totalMaternityBeds: number;
    totalClinicalStaff: number;
    avgDrugStockPct: number;
    coldChainIssues: number;
    totalOutpatientVisits: number;
    totalSkilledDeliveries: number;
    totalImmunizations: number;
  };
  bySubCounty: Array<{ subCounty: string; facilities: number; beds: number; staff: number; avgDrugPct: number }>;
}

export interface AgricultureProgrammeRecord {
  id: string;
  programme_code: string;
  name: string;
  value_chain: 'dairy' | 'irish_potato' | 'avocado' | 'maize' | 'coffee' | 'livestock' | 'irrigation' | 'soil_conservation';
  programme_type: 'input_subsidy' | 'extension_service' | 'breeding' | 'market_linkage' | 'irrigation_scheme';
  sub_county: string;
  ward: string | null;
  target_beneficiaries: number;
  reached_beneficiaries: number;
  budget_allocated: number;
  subsidy_units_distributed: number;
  extension_visits: number;
  status: 'planned' | 'active' | 'completed' | 'suspended';
  officer_in_charge: string | null;
  created_at: string;
  updated_at: string;
}

export interface AgricultureFacilityRecord {
  id: string;
  facility_code: string;
  name: string;
  facility_type: 'cattle_dip' | 'milk_cooler' | 'packhouse' | 'grain_store' | 'soil_lab' | 'irrigation_intake';
  sub_county: string;
  ward: string;
  latitude: number | null;
  longitude: number | null;
  capacity_description: string | null;
  utilization_pct: number;
  operational_status: 'operational' | 'needs_repair' | 'non_functional';
  created_at: string;
}

export interface AgricultureAnalyticsResponse {
  summary: {
    totalProgrammes: number;
    activeProgrammes: number;
    targetBeneficiaries: number;
    reachedBeneficiaries: number;
    reachRatePct: number;
    totalSubsidyUnits: number;
    totalExtensionVisits: number;
    totalFacilities: number;
    operationalFacilities: number;
  };
  byValueChain: Array<{ valueChain: string; programmes: number; reached: number; target: number }>;
}

export interface SlaPolicyRecord {
  id: string;
  policy_code: string;
  docket_id: string | null;
  docket_name?: string | null;
  case_type: 'service_request' | 'complaint';
  priority: 'low' | 'normal' | 'high' | 'urgent';
  first_response_hours: number;
  resolution_target_hours: number;
  escalation_role: string;
  auto_escalate_on_breach: number;
  created_at: string;
  updated_at: string;
}

export interface SlaAnalyticsResponse {
  summary: {
    totalTrackedCases: number;
    openCases: number;
    breachedCases: number;
    approachingBreach24h: number;
    slaCompliancePct: number;
    avgResolutionHours: number;
  };
  byDocket: Array<{
    docketName: string;
    total: number;
    breached: number;
    resolvedOnTime: number;
    compliancePct: number;
  }>;
  breachedItems: Array<{
    id: string;
    type: 'service_request' | 'complaint';
    refNumber: string;
    subject: string;
    docketName: string;
    priority: string;
    status: string;
    dueAt: string;
    hoursOverdue: number;
  }>;
}

export interface InteropConnectorRecord {
  id: string;
  connector_code: string;
  system_name: string;
  category: 'pfm_treasury' | 'procurement' | 'hr_payroll' | 'tax_revenue' | 'payments' | 'transport_lands';
  protocol: string;
  endpoint_spec_url: string;
  auth_mechanism: string;
  required_env_vars: string[];
  requiredEnvVars?: string[];
  integration_status: 'not_connected' | 'configured' | 'active';
  is_enabled: number;
  last_sync_attempt_at: string | null;
  last_sync_result: string | null;
  payload_schema_summary: string;
  updated_at: string;
}

export interface InteropSyncLogRecord {
  id: string;
  connector_id: string;
  connector_code?: string;
  system_name?: string;
  direction: string;
  action_type: string;
  payload_count: number;
  validation_status: string;
  transmission_status: string;
  details: string | null;
  correlation_id: string;
  initiated_by_id: string;
  initiated_by_name: string;
  created_at: string;
}

export interface InteropValidationResult {
  connectorCode: string;
  integrationStatus: string;
  validationStatus: 'passed' | 'warnings';
  recordsInspected: number;
  validRecords: number;
  validationErrorsCount: number;
  note: string;
  correlationId: string;
  externalTransmissionAttempted: boolean;
}

export interface FieldSyncQueueItem {
  clientCaptureId: string;
  captureType: 'inspection' | 'project_progress' | 'project_photo' | 'site_checkin';
  capturedAt?: string;
  payload: any;
}

export interface FieldSyncResultResponse {
  processed: number;
  syncedCount: number;
  duplicateSkippedCount: number;
  errorCount: number;
  results: Array<{
    clientCaptureId: string;
    status: 'synced' | 'duplicate_skipped' | 'error';
    serverEntityId?: string;
    error?: string;
  }>;
}

export interface FieldSyncHistoryRecord {
  id: string;
  client_capture_id: string;
  capture_type: string;
  server_entity_id: string | null;
  sync_status: string;
  captured_at: string | null;
  synced_at: string;
  device_user_id: string;
  device_user_name: string;
}

export interface UnifiedNotificationCentrePayload {
  summary: {
    unreadNotificationsCount: number;
    pendingApprovalsCount: number;
    operationalAlertsCount: number;
    announcementsCount: number;
    totalActionableItems: number;
  };
  unreadNotifications: NotificationItem[];
  pendingApprovals: Array<{
    id: string;
    entityType: string;
    ref: string;
    title: string;
    stage: string;
    docketName: string;
    createdAt: string;
    targetView: string;
  }>;
  operationalAlerts: Array<{
    id: string;
    category: 'contract_expiry' | 'sla_breach' | 'emergency' | 'kpi_overdue';
    severity: string;
    title: string;
    detail: string;
    dueDate: string;
    targetView: string;
  }>;
  announcements: CountyAnnouncementRecord[];
}

// =========================================================================
// DOCKET-BASED OPERATIONAL MANAGEMENT, RESOURCE REGISTRY & SERVICE DELIVERY
// =========================================================================

export interface ExecutiveOperationalIntelligence {
  totalFacilities: number;
  operationalFacilities: number;
  overdueCorrectiveActions: number;
  lowStockResourcesTotal: number;
  healthFacilityDistribution?: Array<{
    subCounty: string;
    facilityCount: number;
    operationalCount: number;
    totalBeds: number;
    maternityBeds: number;
    clinicalStaff: number;
    avgDrugStockPct: number;
  }>;
  medicineAvailabilitySummary?: {
    avgEssentialDrugStockPct: number;
    inventorySkus: number;
    totalStockUnits: number;
    lowStockAlerts: number;
    expiryAlerts: number;
    totalInventoryValueKes: number;
  };
  countyServiceDeliveryTotals?: ServiceDeliveryMetrics;
  serviceDeliveryByDocket?: Array<{
    docketId: string;
    docketName: string;
    abbreviation: string;
    facilitiesTotal: number;
    facilitiesOperational: number;
    serviceDeliveryTotal: number;
    serviceDeliveryResolved: number;
    serviceDeliveryOverdue: number;
    serviceDeliveryEscalated: number;
    slaCompliancePct: number;
    avgComplianceScore: number;
    openCorrectiveActions: number;
    lowStockResources: number;
  }>;
}

export interface HealthFacilityOpsRecord {
  id: string;
  docket_id: string;
  facility_code: string;
  name: string;
  facility_level: string;
  facility_category: string;
  ownership: string;
  sub_county: string;
  ward: string;
  latitude: number | null;
  longitude: number | null;
  bed_capacity: number;
  maternity_beds: number;
  clinical_staff_count: number;
  cold_chain_status: string;
  essential_drug_stock_pct: number;
  operational_status: string;
  facility_in_charge: string | null;
  location_details: string | null;
  available_departments: string[];
  medical_equipment: string[];
  staffing_summary: Record<string, number>;
  created_at: string;
  updated_at: string;
}

export interface HealthMedicineInventoryRecord {
  id: string;
  docket_id: string;
  item_code: string;
  item_name: string;
  category: string;
  unit_of_measure: string;
  batch_number: string;
  expiry_date: string;
  supplier_name: string;
  delivery_date: string;
  facility_id: string;
  facility_name: string;
  sub_county: string;
  ward: string;
  storage_location: string;
  reorder_threshold: number;
  unit_cost_kes: number;
  status: string;
  current_quantity: number;
  movement_count: number;
  days_to_expiry: number;
  is_low_stock: boolean;
  is_expired: boolean;
  is_expiring_soon: boolean;
  stock_value_kes: number;
}

export interface MedicalStockMovementRecord {
  id: string;
  docket_id: string;
  inventory_id: string;
  facility_id: string;
  facility_name?: string;
  item_code?: string;
  item_name?: string;
  batch_number?: string;
  movement_type: 'receipt' | 'issue' | 'transfer_out' | 'transfer_in' | 'adjustment_in' | 'adjustment_out' | 'expiry_writeoff';
  quantity_delta: number;
  balance_after: number;
  reference_number: string;
  counterparty: string | null;
  notes: string | null;
  performed_by_id: string;
  performed_by_name: string;
  performed_by_role: string;
  created_at: string;
}

export interface HealthInspectionRecord {
  id: string;
  docket_id: string;
  inspection_code: string;
  facility_id: string;
  facility_name?: string;
  sub_county?: string;
  ward?: string;
  inspection_date: string;
  inspector_id: string;
  inspector_name: string;
  compliance_score: number;
  cold_chain_verified: number;
  drug_store_verified: number;
  sanitation_rating: string;
  findings: string;
  corrective_action: string | null;
  corrective_due_date: string | null;
  corrective_status: 'none' | 'pending' | 'in_progress' | 'completed' | 'overdue';
  created_at: string;
}

export interface HealthOpsAnalyticsResponse {
  facilitiesTotal: number;
  operationalFacilities: number;
  totalBeds: number;
  totalMaternityBeds: number;
  totalClinicalStaff: number;
  avgEssentialDrugStockPct: number;
  inventorySkus: number;
  totalStockUnits: number;
  totalInventoryValueKes: number;
  lowStockAlerts: number;
  expiryAlerts: number;
  serviceDeliveryTotals: {
    outpatientVisits: number;
    inpatientAdmissions: number;
    skilledDeliveries: number;
    immunizationsGiven: number;
    outreachSessions: number;
    outreachBeneficiaries: number;
    serviceInterruptions: number;
  };
  distribution: {
    bySubCounty: Array<{
      subCounty: string;
      facilityCount: number;
      operationalCount: number;
      totalBeds: number;
      maternityBeds: number;
      clinicalStaff: number;
      avgDrugStockPct: number;
    }>;
    byCategory: Array<{ category: string; level: string; count: number }>;
  };
}

export interface HealthReconciliationReport {
  generatedAt: string;
  totalSkus: number;
  totalUnitsOnHand: number;
  totalValuationKes: number;
  lowStockItems: HealthMedicineInventoryRecord[];
  expiringSoonItems: HealthMedicineInventoryRecord[];
  expiredItems: HealthMedicineInventoryRecord[];
  facilityReconciliation: Array<{
    facility_id: string;
    facility_name: string;
    sub_county: string;
    sku_count: number;
    total_received: number;
    total_issued: number;
    net_transfers: number;
    net_adjustments: number;
    closing_balance: number;
  }>;
}

export interface RegisterFieldDef {
  key: string;
  label: string;
  type: 'text' | 'number' | 'date' | 'select';
  options?: string[];
  required?: boolean;
}

export interface RegisterSchemaDef {
  key: string;
  title: string;
  description: string;
  privacyRestricted?: boolean;
  supportsGeo?: boolean;
  fields: RegisterFieldDef[];
}

export interface DocketRegisterCatalog {
  docketId: string;
  sectorLabel: string;
  facilityTypes: string[];
  resourceCategories: string[];
  registers: RegisterSchemaDef[];
}

export interface DocketFacilityRecord {
  id: string;
  docket_id: string;
  facility_code: string;
  name: string;
  facility_type: string;
  sub_county: string;
  ward: string;
  latitude: number | null;
  longitude: number | null;
  operational_status: 'operational' | 'partial' | 'under_maintenance' | 'non_functional';
  capacity_label: string | null;
  officer_in_charge: string | null;
  metadata?: Record<string, any>;
  created_at: string;
  updated_at: string;
}

export interface DocketResourceRecord {
  id: string;
  docket_id: string;
  resource_code: string;
  name: string;
  category: string;
  unit_of_measure: string;
  facility_id: string | null;
  location_label: string;
  reorder_threshold: number;
  unit_value_kes: number;
  status: string;
  current_quantity: number;
  movement_count: number;
  is_low_stock: boolean;
  total_value_kes: number;
}

export interface DocketRegisterEntryRecord {
  id: string;
  docket_id: string;
  register_key: string;
  entry_code: string;
  title: string;
  sub_county: string;
  ward: string | null;
  latitude: number | null;
  longitude: number | null;
  status: string;
  recorded_date: string;
  responsible_officer: string | null;
  is_confidential: number;
  privacy_restricted: number;
  data: Record<string, any>;
  created_by_name: string;
  created_at: string;
}

export interface DocketOperationalInspectionRecord {
  id: string;
  docket_id: string;
  inspection_code: string;
  facility_id: string | null;
  facility_name: string | null;
  sub_county: string;
  inspection_date: string;
  inspector_id: string;
  inspector_name: string;
  compliance_score: number;
  findings: string;
  corrective_action: string | null;
  corrective_due_date: string | null;
  corrective_status: 'none' | 'pending' | 'in_progress' | 'completed' | 'overdue';
}

export interface DocketPerformanceIntelligence {
  docketId: string;
  generatedAt: string;
  projectsTotal: number;
  projectsCompleted: number;
  projectsOngoing: number;
  projectsDelayed: number;
  avgProjectProgressPct: number;
  approvedBudget: number;
  postedExpenditure: number;
  budgetAbsorptionPct: number;
  facilitiesTotal: number;
  facilitiesOperational: number;
  serviceDeliveryTotal: number;
  serviceDeliveryResolved: number;
  serviceDeliveryOverdue: number;
  serviceDeliveryEscalated: number;
  avgResolutionHours: number;
  slaCompliancePct: number;
  avgComplianceScore: number;
  openCorrectiveActions: number;
  lowStockResources: number;
  activeStaff: number;
  kpiAttainmentPct: number;
}

export type ServiceDeliveryStatus =
  | 'registered'
  | 'assigned'
  | 'under_assessment'
  | 'approved'
  | 'in_progress'
  | 'verification'
  | 'resolved'
  | 'closed'
  | 'rejected'
  | 'cancelled'
  | 'reopened'
  | 'escalated';

export interface ServiceDeliveryHistoryEntry {
  id: string;
  record_id: string;
  docket_id: string;
  action: string;
  from_status: string | null;
  to_status: string;
  actor_id: string;
  actor_name: string;
  actor_role: string;
  notes: string | null;
  attachments: string[];
  created_at: string;
}

export interface ServiceDeliveryRecord {
  id: string;
  case_code: string;
  docket_id: string;
  docket_name?: string;
  docket_abbreviation?: string;
  service_category: string;
  title: string;
  description: string;
  sub_county: string;
  ward: string | null;
  facility_id: string | null;
  facility_name: string | null;
  latitude: number | null;
  longitude: number | null;
  is_gis_eligible: number;
  priority: 'low' | 'normal' | 'high' | 'critical';
  status: ServiceDeliveryStatus;
  sla_hours: number;
  sla_due_at: string | null;
  is_sla_breached: boolean;
  escalation_level: number;
  escalation_reason: string | null;
  escalated_at: string | null;
  created_by_id: string;
  created_by_name: string;
  responsible_officer_id: string | null;
  responsible_officer_name: string | null;
  performed_by_id: string | null;
  performed_by_name: string | null;
  approved_by_id: string | null;
  approved_by_name: string | null;
  verified_by_id: string | null;
  verified_by_name: string | null;
  registered_at: string;
  assigned_at: string | null;
  started_at: string | null;
  verified_at: string | null;
  resolved_at: string | null;
  closed_at: string | null;
  reopened_count: number;
  response_time_hours: number | null;
  resolution_time_hours: number | null;
  supporting_documents: string[];
  photos: string[];
  outcome_notes: string | null;
  updated_at: string;
  history?: ServiceDeliveryHistoryEntry[];
}

export interface ServiceDeliveryMetrics {
  total: number;
  active: number;
  resolved: number;
  pendingVerification: number;
  escalated: number;
  slaBreached: number;
  slaCompliancePct: number;
  avgResponseHours: number;
  avgResolutionHours: number;
}

export interface ExecutiveDocketDrilldownResponse {
  generatedAt: string;
  privacyNotice: string;
  docket: {
    id: string;
    name: string;
    abbreviation: string;
    description: string;
    status: string;
  };
  performance: DocketPerformanceIntelligence;
  facilities: Array<HealthFacilityOpsRecord | DocketFacilityRecord>;
  resourcesSummary: {
    totalItems: number;
    totalUnits: number;
    lowStockCount: number;
    expiryAlertCount: number;
    totalValueKes: number;
    topAlerts: any[];
  };
  registerSummaries: Array<{
    registerKey: string;
    title: string;
    privacyRestricted: boolean;
    entryCount: number;
    recentEntries: DocketRegisterEntryRecord[];
  }>;
  inspections: any[];
  serviceDeliveryMetrics: ServiceDeliveryMetrics;
  serviceDelivery: ServiceDeliveryRecord[];
  healthAggregateStats: HealthOpsAnalyticsResponse | null;
}

// =========================================================================
// CECM DEPARTMENT COMMAND CENTRE TYPES
// =========================================================================

export interface CecmWorkspaceContext {
  user: {
    id: string;
    fullName: string;
    email: string;
    role: string;
    designation: string;
    docketId: string | null;
    departmentId: string | null;
  };
  docket: Docket;
  departments: Array<{
    id: string;
    docket_id: string;
    name: string;
    code: string;
    director_name?: string | null;
    created_at?: string;
  }>;
  permissions: string[];
  authorizedUsersCount: number;
  authorizedUsers: User[];
  reportingStructure: {
    countyExecutive: string[];
    cecm: { id: string; name: string; email: string; title: string } | null;
    chiefOfficer: { id: string; name: string; email: string; title: string } | null;
    docketAdmin: { id: string; name: string; title: string } | null;
    directorsCount: number;
    technicalManagersCount: number;
    fieldStaffCount: number;
  };
  operationalModules: string[];
  moduleInstances: DocketModuleInstance[];
  workspace: DocketWorkspace | null;
  enabledNavKeys: string[];
  canSwitchDepartments: boolean;
  isReadOnlyTreasury: boolean;
}

export interface CecmAlertItem {
  id: string;
  category: string;
  severity: 'critical' | 'warning' | 'info';
  title: string;
  message: string;
  linkSection: string;
}

export interface CecmCommandCentrePayload {
  generatedAt: string;
  docket: Docket;
  projectStats: {
    total: number;
    ongoing: number;
    completed: number;
    delayed: number;
    planning: number;
    pendingApproval: number;
    avgPhysicalProgress: number;
    projectBudgetTotal: number;
    projectExpenditureTotal: number;
  };
  budgetStats: {
    approvedBudget: number;
    revisedBudget: number;
    actualExpenditure: number;
    commitments: number;
    availableBalance: number;
    utilizationPct: number;
    developmentBudget: number;
    developmentExpenditure: number;
    recurrentBudget: number;
    recurrentExpenditure: number;
  };
  workforceStats: {
    totalStaff: number;
    activeStaff: number;
    authorizedAccountsCount: number;
    fieldOfficersCount: number;
    engineersCount: number;
    assignedOfficersCount: number;
  };
  serviceDeliveryStats: {
    totalCases: number;
    openCases: number;
    resolvedCases: number;
    overdueCases: number;
    slaCompliancePct: number;
    avgTurnaroundHours: number;
  };
  pendingActions: {
    pendingApprovalsCount: number;
    overdueMilestonesCount: number;
    openCorrectiveActionsCount: number;
    pendingReportsCount: number;
    overdueMilestones: Array<{
      id: string;
      title: string;
      due_date: string;
      project_id: string;
      project_title: string;
      project_code: string;
    }>;
    openCorrectiveActions: Array<{
      id: string;
      finding: string;
      due_date: string;
      status: string;
      project_title?: string | null;
    }>;
  };
  recentProjects: Project[];
  recentActivities: Array<{
    id: string;
    event_type: string;
    user_name: string;
    user_role: string;
    related_record_id: string | null;
    related_record_type: string | null;
    summary: string;
    severity: string;
    created_at: string;
  }>;
  subCountyBreakdown: Array<{
    subCounty: string;
    projectCount: number;
    completedCount: number;
    delayedCount: number;
    mappedGisCount: number;
    totalBudget: number;
    totalExpenditure: number;
  }>;
  alerts: CecmAlertItem[];
}

export interface CecmFinancialOverviewPayload {
  docket: { id: string; name: string; abbreviation: string };
  isReadOnlyTreasury: boolean;
  summary: {
    approvedBudget: number;
    revisedBudget: number;
    actualExpenditure: number;
    commitments: number;
    availableBalance: number;
    utilizationPct: number;
    developmentBudget: number;
    recurrentBudget: number;
  };
  allocations: BudgetAllocation[];
  legacyBudgets: BudgetVoteHead[];
  expenditures: ExpenditureRecord[];
  procurementPlans: ProcurementPlan[];
}

export interface CecmStaffDirectoryPayload {
  docket: { id: string; name: string; abbreviation: string };
  summary: {
    totalAccounts: number;
    activeAccounts: number;
    hrPersonnelCount: number;
    fieldOfficersCount: number;
    engineersCount: number;
    activeAssignmentsCount: number;
  };
  systemAccounts: User[];
  hrStaff: Array<{
    id: string;
    staff_number: string;
    full_name: string;
    job_title: string;
    job_group: string;
    employment_type: string;
    employment_status: string;
    sub_county: string;
    ward: string | null;
    duty_station: string;
    official_email: string;
    phone_number: string;
  }>;
  projectAssignments: Array<{
    id: string;
    project_id: string;
    user_id: string;
    assignment_role: string;
    created_at: string;
    project_code: string;
    project_title: string;
    project_status: string;
    progress_percentage: number;
    officer_name: string;
    officer_role: string;
    officer_designation: string;
  }>;
}

export interface CecmGeneratedReport {
  id: string;
  report_code: string;
  docket_id: string;
  docket_name: string;
  docket_abbreviation: string;
  report_type: string;
  title: string;
  reporting_period: string;
  financial_year: string;
  generated_by_id: string;
  generated_by_name: string;
  generated_by_role: string;
  created_at: string;
  summary: Record<string, any>;
  columns: string[];
  rows: Array<Record<string, any>>;
}

// =========================================================================
// UNIVERSAL DOCKET PROJECT TRACKING & MONITORING ENGINE TYPES
// =========================================================================

export interface ProjectCategoryConfig {
  id: string;
  docket_id: string;
  docket_name?: string;
  docket_abbreviation?: string;
  category_name: string;
  project_types: string[];
  description?: string | null;
  display_order: number;
  is_active: number;
  created_by?: string | null;
  created_at?: string;
}

export interface ProjectDocumentRecord {
  id: string;
  project_id: string;
  project_code?: string;
  project_title?: string;
  sub_county?: string;
  ward?: string;
  docket_id: string;
  docket_name?: string;
  docket_abbreviation?: string;
  doc_type: 'proposal' | 'approved_budget' | 'contract' | 'eia_inspection' | 'completion_handover' | 'supporting_evidence' | string;
  title: string;
  file_name: string;
  file_url_or_data: string;
  mime_type?: string | null;
  file_size_bytes?: number;
  uploaded_by_id: string;
  uploaded_by_name: string;
  uploaded_by_role: string;
  verification_status: 'submitted' | 'verified' | 'rejected' | string;
  verified_by?: string | null;
  verified_at?: string | null;
  notes?: string | null;
  created_at: string;
}

export interface ProjectStatusHistoryEntry {
  id: string;
  project_id: string;
  docket_id: string;
  from_status: string;
  to_status: string;
  action_type: string;
  reason_notes?: string | null;
  performed_by_id: string;
  performed_by_name: string;
  performed_by_role: string;
  created_at: string;
}

export interface ProjectFinancialSummary {
  projectId: string;
  projectCode: string;
  approvedBudget: number;
  contractSum: number;
  budgetClassification: string;
  fundingSource: string;
  actualExpenditure: number;
  certifiedPayments: number;
  activeCommitments: number;
  remainingBalance: number;
  utilizationPct: number;
  expenditures: any[];
  contracts: any[];
  paymentCertificates: any[];
}

export interface ProjectTimelineEvent {
  id: string;
  eventCategory: 'lifecycle' | 'progress' | 'inspection' | 'photo' | 'document' | string;
  title: string;
  summary: string;
  actor: string;
  actorRole?: string;
  verificationStatus?: string;
  timestamp: string;
}

export interface ProjectAlertItem {
  id: string;
  projectId: string;
  projectCode: string;
  projectTitle: string;
  docketId: string;
  docketAbbreviation: string;
  severity: 'critical' | 'warning' | 'info';
  alertType: string;
  title: string;
  detail: string;
}

export interface ProjectDashboardAnalytics {
  summary: {
    totalProjects: number;
    ongoingCount: number;
    underInspectionCount: number;
    completedCount: number;
    handedOverCount: number;
    delayedCount: number;
    requiresInterventionCount: number;
    planningCount: number;
    submittedForReviewCount: number;
    approvedCount: number;
    suspendedCount: number;
    cancelledCount: number;
    totalBudget: number;
    totalActualExpenditure: number;
    utilizationPct: number;
    avgReportedProgress: number;
    avgVerifiedProgress: number;
    geolocatedCount: number;
    unlocatedCount: number;
    unverifiedSubmissionsCount: number;
  };
  byStatus: Array<{ status: string; count: number; totalBudget: number }>;
  byCategory: Array<{ category: string; count: number; totalBudget: number; avgProgress: number }>;
  bySubCounty: Array<{ subCounty: string; count: number; completedCount: number; delayedCount: number; totalBudget: number; avgProgress: number }>;
  byWard: Array<{ ward: string; subCounty: string; count: number; totalBudget: number; avgProgress: number }>;
  byDocket: Array<{ docketId: string; docketName: string; abbreviation: string; count: number; totalBudget: number; totalExpenditure: number; completedCount: number; delayedCount: number; avgProgress: number }>;
  alerts: ProjectAlertItem[];
  alertCounts: {
    total: number;
    critical: number;
    warning: number;
  };
}

export interface ContractorSummary {
  contractorName: string;
  contractorPin: string | null;
  contractorContact: string | null;
  implementingAgencies: string[];
  projectCount: number;
  completedCount: number;
  ongoingCount: number;
  delayedCount: number;
  totalContractValue: number;
  totalActualExpenditure: number;
  avgVerifiedProgress: number;
  dockets: string[];
  projects: Array<{
    id: string;
    project_code: string;
    title: string;
    status: string;
    docket_abbreviation?: string;
    sub_county: string;
    ward: string;
    budget_allocated: number;
    verified_progress_percentage: number;
    expected_end_date?: string | null;
  }>;
}

export interface ProjectFinancialLedgerRow {
  projectId: string;
  projectCode: string;
  title: string;
  docketId: string;
  docketName?: string;
  docketAbbreviation?: string;
  subCounty: string;
  ward: string;
  financialYear: string;
  projectCategory?: string | null;
  status: string;
  verifiedProgressPercentage: number;
  approvedBudget: number;
  contractSum: number;
  budgetClassification: string;
  fundingSource: string;
  actualExpenditure: number;
  certifiedPayments: number;
  activeCommitments: number;
  remainingBalance: number;
  utilizationPct: number;
  expenditureVoucherCount: number;
}

export interface ProjectFinancialsOverviewResponse {
  totals: {
    totalApprovedBudget: number;
    totalContractSum: number;
    totalActualExpenditure: number;
    totalCertifiedPayments: number;
    totalCommitments: number;
    totalRemainingBalance: number;
    overallUtilizationPct: number;
  };
  projects: ProjectFinancialLedgerRow[];
}// =========================================================================
// LIVE GIS, MOBILE GPS CONNECTIVITY & FIELD VERIFICATION TYPES
// =========================================================================

export type LocationFreshnessState =
  | 'LIVE'
  | 'STALE'
  | 'OFFLINE'
  | 'LOCATION PERMISSION DENIED'
  | 'LOW ACCURACY';

export type GeofenceOutcome =
  | 'within_site_radius'
  | 'outside_site_radius'
  | 'low_accuracy'
  | 'location_unavailable'
  | 'awaiting_verification';

export type SubmissionVerificationStatus =
  | 'awaiting_verification'
  | 'submitted'
  | 'verified'
  | 'rejected'
  | 'evidence_requested';

export interface GeofenceConfigRecord {
  id: string;
  scope_type: 'county' | 'docket' | 'project';
  scope_id: string;
  geofence_radius_meters: number;
  corridor_radius_meters: number;
  required_accuracy_meters: number;
  stale_after_seconds: number;
  offline_after_seconds: number;
  updated_by_id?: string | null;
  updated_by_name?: string | null;
  updated_at?: string;
}

export interface FieldAssignmentRecord {
  id: string;
  assignment_code: string;
  project_id: string;
  docket_id: string;
  officer_user_id: string;
  engineer_user_id?: string | null;
  assignment_title: string;
  assignment_notes?: string | null;
  geofence_radius_meters: number;
  required_accuracy_meters: number;
  status: 'assigned' | 'active' | 'paused' | 'completed' | 'cancelled';
  scheduled_date?: string | null;
  started_at?: string | null;
  ended_at?: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  project_code?: string;
  project_title?: string;
  sub_county?: string;
  ward?: string;
  project_lat?: number | null;
  project_lng?: number | null;
  project_status?: string;
  progress_percentage?: number;
  verified_progress_percentage?: number;
  docket_name?: string;
  docket_abbreviation?: string;
  officer_name?: string;
  officer_role?: string;
  officer_designation?: string;
  engineer_name?: string;
}

export interface LocationSharingSessionRecord {
  id: string;
  assignment_id?: string | null;
  project_id?: string | null;
  docket_id?: string | null;
  user_id: string;
  consent_granted: number | boolean;
  consent_statement?: string | null;
  status: 'active' | 'paused' | 'stopped' | 'permission_denied' | 'expired';
  started_at: string;
  stopped_at?: string | null;
  last_ping_at?: string | null;
  last_permission_error?: string | null;
  created_at: string;
}

export interface LiveOfficerMonitorRow {
  officerId: string;
  officerName: string;
  officerRole: string;
  designation?: string | null;
  docketId: string | null;
  docketName?: string | null;
  docketAbbreviation?: string | null;
  projectId: string | null;
  projectCode?: string | null;
  projectTitle?: string | null;
  projectSubCounty?: string | null;
  projectWard?: string | null;
  projectSiteLat?: number | null;
  projectSiteLng?: number | null;
  configuredRadiusMeters: number;
  requiredAccuracyMeters: number;
  assignmentId?: string | null;
  assignmentCode?: string | null;
  assignmentTitle?: string | null;
  assignmentStatus?: string | null;
  sessionId?: string | null;
  sessionStatus: 'active' | 'paused' | 'stopped' | 'permission_denied' | 'expired' | string;
  consentGranted: boolean;
  sharingStartedAt?: string | null;
  sharingStoppedAt?: string | null;
  permissionError?: string | null;
  latestLat: number | null;
  latestLng: number | null;
  accuracyMeters: number | null;
  altitudeMeters?: number | null;
  heading?: number | null;
  speedMps?: number | null;
  isOfflineCapture: boolean;
  deviceCapturedAt?: string | null;
  serverReceivedAt?: string | null;
  ageSeconds: number | null;
  freshnessState: LocationFreshnessState;
  distanceToSiteMeters: number | null;
  distanceLabel: string;
  withinGeofence: boolean;
  geofenceOutcome: GeofenceOutcome;
  latestInspection?: {
    id: string;
    project_id: string;
    inspection_date: string;
    status: string;
    verification_status: string;
    geofence_outcome?: string | null;
    distance_from_site_meters?: number | null;
    gps_accuracy_meters?: number | null;
    created_at: string;
  } | null;
  verificationStatus: SubmissionVerificationStatus | string;
}

export interface LiveOfficerMonitorResponse {
  generatedAt: string;
  policy: GeofenceConfigRecord;
  summary: {
    totalOfficers: number;
    liveCount: number;
    staleCount: number;
    offlineCount: number;
    lowAccuracyCount: number;
    permissionDeniedCount: number;
    withinSiteRadiusCount: number;
  };
  officers: LiveOfficerMonitorRow[];
}

export type SiteCheckInVerificationStatus =
  | 'Verified On-Site'
  | 'Outside Project Location'
  | 'GPS Accuracy Insufficient'
  | 'Location Permission Denied'
  | 'Verification Pending';

export type LocationSourceType = 'device_gps' | 'manual_entry';

export type PhotoEvidenceCategory =
  | 'before_project'
  | 'during_implementation'
  | 'after_completion'
  | 'inspection'
  | 'defect';

export type MonitoringAlertRuleType =
  | 'overdue_completion'
  | 'overdue_milestone'
  | 'missing_recent_inspection'
  | 'unresolved_corrective_action'
  | 'progress_discrepancy';

export interface MonitoringAlertRulesConfig {
  id: string;
  overdue_inspection_days: number;
  progress_discrepancy_pct: number;
  upcoming_deadline_days: number;
  evidence_retention_days: number;
  location_retention_days: number;
  require_human_review_for_stalled: number | boolean;
  updated_by_id?: string | null;
  updated_by_name?: string | null;
  updated_at?: string | null;
}

export interface SiteCheckInRecord {
  id: string;
  project_id: string;
  project_code?: string;
  project_title?: string;
  sub_county?: string;
  ward?: string;
  docket_id: string;
  docket_name?: string;
  docket_abbreviation?: string;
  assignment_id?: string | null;
  officer_user_id: string;
  officer_name: string;
  officer_role: string;
  checkin_type: 'check_in' | 'check_out';
  linked_checkin_id?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  accuracy_meters?: number | null;
  distance_to_site_meters?: number | null;
  configured_radius_meters: number;
  required_accuracy_meters: number;
  verification_status: SiteCheckInVerificationStatus;
  geofence_outcome?: GeofenceOutcome | string | null;
  permission_status: 'granted' | 'denied' | 'unavailable';
  device_captured_at?: string | null;
  server_received_at: string;
  notes?: string | null;
  is_offline_submission?: number | boolean;
  client_capture_id?: string | null;
}

export interface MonitoringAlertRecord {
  id: string;
  alert_key: string;
  project_id: string;
  project_code?: string;
  project_title?: string;
  sub_county?: string;
  ward?: string;
  project_status?: string;
  progress_percentage?: number;
  verified_progress_percentage?: number;
  expected_end_date?: string | null;
  docket_id: string;
  docket_name?: string;
  docket_abbreviation?: string;
  rule_type: MonitoringAlertRuleType;
  severity: 'medium' | 'high' | 'critical';
  title: string;
  detail: string;
  metric_value?: string | null;
  status: 'open' | 'acknowledged' | 'under_review' | 'resolved' | 'dismissed';
  reviewed_by_id?: string | null;
  reviewed_by_name?: string | null;
  review_notes?: string | null;
  reviewed_at?: string | null;
  last_notified_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface GovernorFieldMonitoringSummary {
  generatedAt: string;
  rules: MonitoringAlertRulesConfig;
  kpis: {
    totalProjects: number;
    geolocatedProjects: number;
    deviceGpsProjects: number;
    manualLocationProjects: number;
    recentInspectionsCount: number;
    projectsAwaitingVerificationCount: number;
    pendingSubmissionsCount: number;
    overdueMilestonesCount: number;
    unresolvedDefectsCount: number;
    recentCheckinsCount: number;
    verifiedOnSiteCheckinsCount: number;
    outsideOrFlaggedCheckinsCount: number;
    avgReportedProgress: number;
    avgVerifiedProgress: number;
    progressVerificationGapPct: number;
    openMonitoringAlertsCount: number;
  };
  docketBreakdown: Array<{
    docketId: string;
    docketName: string;
    docketAbbreviation: string;
    totalProjects: number;
    geolocatedProjects: number;
    deviceGpsProjects: number;
    awaitingVerificationCount: number;
    overdueMilestonesCount: number;
    unresolvedDefectsCount: number;
    avgReportedPct: number;
    avgVerifiedPct: number;
  }>;
  awaitingVerificationProjects: Array<{
    id: string;
    project_code: string;
    title: string;
    docket_abbreviation?: string;
    sub_county: string;
    ward: string;
    progress_percentage: number;
    verified_progress_percentage: number;
    pending_inspections: number;
    pending_progress: number;
    pending_photos: number;
  }>;
  recentInspections: Inspection[];
  recentCheckins: SiteCheckInRecord[];
  overdueMilestones: Array<ProjectMilestone & { project_code: string; project_title: string; docket_abbreviation?: string; sub_county: string; ward?: string }>;
  unresolvedCorrectiveActions: Array<CorrectiveAction & { project_code?: string; project_title?: string; docket_abbreviation?: string }>;
  monitoringAlerts: MonitoringAlertRecord[];
  mappedProjects: Array<Project & {
    inspection_count?: number;
    pending_inspections?: number;
    pending_progress?: number;
    pending_photos?: number;
    overdue_milestones_count?: number;
    unresolved_defects_count?: number;
    last_inspection_at?: string | null;
  }>;
}

export interface ProjectSiteVerificationPanelResponse {
  project: Project;
  geofenceConfig: GeofenceConfigRecord;
  officersOnProject: LiveOfficerMonitorRow[];
  inspections: Inspection[];
  progressUpdates: ProjectProgressUpdate[];
  photos: ProjectPhotoRecord[];
  correctiveActions: CorrectiveAction[];
  assignments: FieldAssignmentRecord[];
  milestones?: ProjectMilestone[];
  recentCheckins?: SiteCheckInRecord[];
}


