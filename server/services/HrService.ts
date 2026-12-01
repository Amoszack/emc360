import crypto from 'node:crypto';
import { getDb } from '../db';
import { CountyEventService } from './CountyEventService';
import type { UserSession } from '../auth';

// Types and Interfaces for Phase 6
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
  qualifications: string; // JSON array
  skills: string; // JSON array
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
  key_objectives: string; // JSON array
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
  participants_list: string; // JSON array of { staff_id, staff_name, staff_number, status, certificate_no }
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

export class HrService {
  /**
   * Initializes the Phase 6 SQLite tables and initial seed records
   */
  public static initHrDatabase(): void {
    const db = getDb();

    db.exec(`
      -- 1. Central Staff Records Table
      CREATE TABLE IF NOT EXISTS staff_records (
        id TEXT PRIMARY KEY,
        staff_number TEXT UNIQUE NOT NULL,
        national_id TEXT NOT NULL,
        first_name TEXT NOT NULL,
        last_name TEXT NOT NULL,
        full_name TEXT NOT NULL,
        gender TEXT NOT NULL,
        date_of_birth TEXT NOT NULL,
        official_email TEXT UNIQUE NOT NULL,
        phone_number TEXT NOT NULL,
        job_title TEXT NOT NULL,
        docket_id TEXT NOT NULL,
        department_id TEXT,
        directorate TEXT,
        unit TEXT,
        employment_type TEXT NOT NULL,
        employment_status TEXT NOT NULL DEFAULT 'active',
        job_group TEXT NOT NULL,
        salary_scale TEXT,
        sub_county TEXT NOT NULL,
        ward TEXT,
        duty_station TEXT NOT NULL,
        date_of_appointment TEXT NOT NULL,
        contract_start_date TEXT,
        contract_end_date TEXT,
        supervisor_id TEXT,
        supervisor_name TEXT,
        qualifications TEXT NOT NULL DEFAULT '[]',
        skills TEXT NOT NULL DEFAULT '[]',
        emergency_contact TEXT NOT NULL DEFAULT '{}',
        is_archived INTEGER NOT NULL DEFAULT 0,
        archive_reason TEXT,
        created_by TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE INDEX IF NOT EXISTS idx_staff_docket ON staff_records(docket_id);
      CREATE INDEX IF NOT EXISTS idx_staff_status ON staff_records(employment_status);
      CREATE INDEX IF NOT EXISTS idx_staff_subcounty ON staff_records(sub_county);
      CREATE INDEX IF NOT EXISTS idx_staff_number ON staff_records(staff_number);

      -- 2. Staff Establishment Control Table
      CREATE TABLE IF NOT EXISTS staff_establishment (
        id TEXT PRIMARY KEY,
        docket_id TEXT NOT NULL,
        department_id TEXT,
        position_title TEXT NOT NULL,
        job_group TEXT NOT NULL,
        approved_establishment INTEGER NOT NULL DEFAULT 1,
        filled_positions INTEGER NOT NULL DEFAULT 0,
        variance INTEGER NOT NULL DEFAULT 0,
        job_description TEXT,
        minimum_qualifications TEXT,
        status TEXT NOT NULL DEFAULT 'active',
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE INDEX IF NOT EXISTS idx_est_docket ON staff_establishment(docket_id);

      -- 3. Recruitment Requisitions Table
      CREATE TABLE IF NOT EXISTS recruitment_requisitions (
        id TEXT PRIMARY KEY,
        requisition_number TEXT UNIQUE NOT NULL,
        docket_id TEXT NOT NULL,
        department_id TEXT,
        position_title TEXT NOT NULL,
        job_group TEXT NOT NULL,
        number_of_vacancies INTEGER NOT NULL DEFAULT 1,
        employment_type TEXT NOT NULL,
        duty_station TEXT NOT NULL,
        justification TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'planned',
        cpsb_reference TEXT,
        advertisement_date TEXT,
        closing_date TEXT,
        applications_received INTEGER NOT NULL DEFAULT 0,
        shortlisted_count INTEGER NOT NULL DEFAULT 0,
        requested_by TEXT NOT NULL,
        requested_by_name TEXT NOT NULL,
        approved_by TEXT,
        approval_date TEXT,
        notes TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE INDEX IF NOT EXISTS idx_req_docket ON recruitment_requisitions(docket_id);
      CREATE INDEX IF NOT EXISTS idx_req_status ON recruitment_requisitions(status);

      -- 4. Recruitment Candidates Table
      CREATE TABLE IF NOT EXISTS recruitment_candidates (
        id TEXT PRIMARY KEY,
        requisition_id TEXT NOT NULL,
        candidate_name TEXT NOT NULL,
        national_id TEXT NOT NULL,
        gender TEXT NOT NULL,
        phone TEXT NOT NULL,
        email TEXT NOT NULL,
        sub_county TEXT NOT NULL,
        highest_qualification TEXT NOT NULL,
        experience_years INTEGER NOT NULL DEFAULT 0,
        shortlist_status TEXT NOT NULL DEFAULT 'applied',
        interview_score REAL,
        interview_remarks TEXT,
        cpsb_appointment_letter_ref TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE INDEX IF NOT EXISTS idx_cand_req ON recruitment_candidates(requisition_id);

      -- 5. Leave Applications Table
      CREATE TABLE IF NOT EXISTS leave_applications (
        id TEXT PRIMARY KEY,
        application_number TEXT UNIQUE NOT NULL,
        staff_id TEXT NOT NULL,
        staff_name TEXT NOT NULL,
        staff_number TEXT NOT NULL,
        docket_id TEXT NOT NULL,
        department_id TEXT,
        leave_type TEXT NOT NULL,
        start_date TEXT NOT NULL,
        end_date TEXT NOT NULL,
        total_days INTEGER NOT NULL,
        handover_to_staff_id TEXT,
        handover_to_staff_name TEXT,
        reason TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'submitted',
        supervisor_id TEXT,
        supervisor_name TEXT,
        supervisor_reviewed_at TEXT,
        supervisor_remarks TEXT,
        hr_reviewed_by TEXT,
        hr_reviewed_at TEXT,
        hr_remarks TEXT,
        resumption_date TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE INDEX IF NOT EXISTS idx_leave_staff ON leave_applications(staff_id);
      CREATE INDEX IF NOT EXISTS idx_leave_status ON leave_applications(status);
      CREATE INDEX IF NOT EXISTS idx_leave_docket ON leave_applications(docket_id);

      -- 6. Attendance Logs Table
      CREATE TABLE IF NOT EXISTS staff_attendance_logs (
        id TEXT PRIMARY KEY,
        staff_id TEXT NOT NULL,
        staff_number TEXT NOT NULL,
        staff_name TEXT NOT NULL,
        docket_id TEXT NOT NULL,
        duty_station TEXT NOT NULL,
        log_date TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'present',
        time_in TEXT,
        time_out TEXT,
        remarks TEXT,
        recorded_by TEXT NOT NULL,
        verification_status TEXT NOT NULL DEFAULT 'verified',
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE INDEX IF NOT EXISTS idx_att_date ON staff_attendance_logs(log_date);
      CREATE INDEX IF NOT EXISTS idx_att_staff ON staff_attendance_logs(staff_id);

      -- 7. Staff Performance Appraisals Table
      CREATE TABLE IF NOT EXISTS performance_appraisals (
        id TEXT PRIMARY KEY,
        appraisal_number TEXT UNIQUE NOT NULL,
        cycle_year TEXT NOT NULL,
        period TEXT NOT NULL,
        staff_id TEXT NOT NULL,
        staff_name TEXT NOT NULL,
        staff_number TEXT NOT NULL,
        docket_id TEXT NOT NULL,
        department_id TEXT,
        job_title TEXT NOT NULL,
        job_group TEXT NOT NULL,
        supervisor_id TEXT NOT NULL,
        supervisor_name TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'draft',
        key_objectives TEXT NOT NULL DEFAULT '[]',
        employee_self_score REAL,
        supervisor_score REAL,
        agreed_final_score REAL,
        performance_rating_grade TEXT,
        staff_comments TEXT,
        supervisor_comments TEXT,
        reviewer_cecm_comments TEXT,
        identified_training_needs TEXT,
        pip_required INTEGER NOT NULL DEFAULT 0,
        pip_details TEXT,
        completed_at TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE INDEX IF NOT EXISTS idx_pas_staff ON performance_appraisals(staff_id);
      CREATE INDEX IF NOT EXISTS idx_pas_cycle ON performance_appraisals(cycle_year);
      CREATE INDEX IF NOT EXISTS idx_pas_status ON performance_appraisals(status);

      -- 8. Staff Training and Capacity Development Table
      CREATE TABLE IF NOT EXISTS training_programmes (
        id TEXT PRIMARY KEY,
        training_code TEXT UNIQUE NOT NULL,
        title TEXT NOT NULL,
        description TEXT NOT NULL,
        institution_provider TEXT NOT NULL,
        category TEXT NOT NULL,
        start_date TEXT NOT NULL,
        end_date TEXT NOT NULL,
        duration_days INTEGER NOT NULL DEFAULT 1,
        target_docket_id TEXT,
        approved_budget_cost REAL NOT NULL DEFAULT 0,
        linked_vote_head TEXT,
        status TEXT NOT NULL DEFAULT 'scheduled',
        participants_list TEXT NOT NULL DEFAULT '[]',
        created_by TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE INDEX IF NOT EXISTS idx_training_status ON training_programmes(status);

      -- 9. Restricted Payroll Periods Table
      CREATE TABLE IF NOT EXISTS payroll_periods (
        id TEXT PRIMARY KEY,
        period_month TEXT UNIQUE NOT NULL,
        period_label TEXT NOT NULL,
        financial_year TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'draft',
        active_headcount INTEGER NOT NULL DEFAULT 0,
        total_gross_pay REAL NOT NULL DEFAULT 0,
        total_employer_contributions REAL NOT NULL DEFAULT 0,
        docket_breakdown TEXT NOT NULL DEFAULT '[]',
        exception_flags TEXT NOT NULL DEFAULT '[]',
        authorized_by TEXT,
        authorized_at TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      -- 10. Staff Document Registry Table
      CREATE TABLE IF NOT EXISTS staff_documents (
        id TEXT PRIMARY KEY,
        staff_id TEXT NOT NULL,
        document_title TEXT NOT NULL,
        document_type TEXT NOT NULL,
        document_reference TEXT,
        file_url TEXT NOT NULL,
        file_size_kb INTEGER NOT NULL DEFAULT 0,
        uploaded_by TEXT NOT NULL,
        uploaded_at TEXT NOT NULL DEFAULT (datetime('now')),
        access_level TEXT NOT NULL DEFAULT 'confidential_hr'
      );

      CREATE INDEX IF NOT EXISTS idx_doc_staff ON staff_documents(staff_id);

      -- 11. Organizational Units Hierarchy Table
      CREATE TABLE IF NOT EXISTS organizational_units (
        id TEXT PRIMARY KEY,
        unit_code TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL,
        parent_unit_id TEXT,
        level TEXT NOT NULL,
        docket_id TEXT,
        head_of_unit_user_id TEXT,
        head_of_unit_name TEXT,
        head_of_unit_title TEXT,
        description TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      -- 12. Staff Service History & Mobility
      CREATE TABLE IF NOT EXISTS staff_service_history (
        id TEXT PRIMARY KEY,
        staff_id TEXT NOT NULL,
        staff_number TEXT NOT NULL,
        event_type TEXT NOT NULL, -- appointment, position_change, promotion, transfer, training, appraisal, disciplinary, separation, salary_adjustment
        event_date TEXT NOT NULL,
        effective_date TEXT NOT NULL,
        title TEXT NOT NULL,
        description TEXT,
        previous_value TEXT,
        new_value TEXT,
        is_confidential INTEGER DEFAULT 0,
        recorded_by TEXT NOT NULL,
        recorder_name TEXT,
        reference_letter_number TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (staff_id) REFERENCES staff_records(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_hist_staff ON staff_service_history(staff_id, event_date DESC);

      -- 13. Employee Authoritative Payment Records
      CREATE TABLE IF NOT EXISTS employee_payment_records (
        id TEXT PRIMARY KEY,
        staff_id TEXT,
        staff_number TEXT NOT NULL,
        employee_name TEXT NOT NULL,
        docket_id TEXT NOT NULL,
        docket_name TEXT,
        department_id TEXT,
        department_name TEXT,
        payroll_period TEXT NOT NULL,
        payroll_period_id TEXT,
        payment_status TEXT NOT NULL, -- processed, pending, failed, requires_verification
        payroll_reference TEXT NOT NULL,
        payment_method TEXT DEFAULT 'EFT',
        bank_name TEXT,
        account_number_masked TEXT,
        net_amount REAL NOT NULL,
        payment_date TEXT,
        verification_status TEXT NOT NULL DEFAULT 'unverified', -- verified, provisional, unverified
        verified_by TEXT,
        verified_at TEXT,
        source TEXT NOT NULL DEFAULT 'Authoritative County Payroll System',
        exceptions_flag TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE INDEX IF NOT EXISTS idx_pay_rec_period ON employee_payment_records(payroll_period, payment_status);
      CREATE INDEX IF NOT EXISTS idx_pay_rec_staff ON employee_payment_records(staff_number);
    `);

    // Ensure staff_records has payroll reference and payment status columns
    try {
      const staffCols = (db.prepare('PRAGMA table_info(staff_records)').all() as any[]).map(c => c.name);
      if (!staffCols.includes('payroll_reference')) {
        db.exec("ALTER TABLE staff_records ADD COLUMN payroll_reference TEXT;");
      }
      if (!staffCols.includes('payment_status')) {
        db.exec("ALTER TABLE staff_records ADD COLUMN payment_status TEXT DEFAULT 'pending';");
      }
    } catch {}

    // Ensure HR roles exist in roles table
    HrService.seedHrRoles();

    // Phase 2: Genuine HR database initialization - no fake staff records or dummy operational records are seeded.
  }

  private static seedHrRoles(): void {
    const db = getDb();
    const existing = db.prepare("SELECT role_key FROM roles WHERE role_key = 'hr_director'").get();
    if (!existing) {
      db.prepare(`
        INSERT INTO roles (role_key, display_title, description, permissions, hierarchy_level)
        VALUES (
          'hr_director',
          'Director of Human Resource Management',
          'Head of County Public Service and HR Administration. Manages establishment control, recruitment, staff development, and payroll reconciliations.',
          ?,
          60
        )
      `).run(JSON.stringify([
        'view_all_staff',
        'manage_staff',
        'manage_establishment',
        'approve_recruitment',
        'approve_leave',
        'manage_appraisals',
        'manage_training',
        'view_payroll_aggregates',
        'export_hr_reports'
      ]));

      db.prepare(`
        INSERT INTO roles (role_key, display_title, description, permissions, hierarchy_level)
        VALUES (
          'hr_officer',
          'Principal HR Officer',
          'Operational HR specialist. Manages staff onboarding, leave processing, training logistics, and personnel file management.',
          ?,
          50
        )
      `).run(JSON.stringify([
        'view_all_staff',
        'edit_staff',
        'process_leave',
        'process_recruitment',
        'record_attendance',
        'view_appraisals',
        'manage_training',
        'export_hr_reports'
      ]));
    }
  }

  private static seedInitialOrgUnits(): void {
    const db = getDb();
    const count = (db.prepare('SELECT COUNT(*) as count FROM organizational_units').get() as { count: number }).count;
    if (count > 0) return;

    const units = [
      {
        id: 'org-gov',
        unit_code: 'ORG/GOV/01',
        name: "Office of the Governor & Deputy Governor",
        parent_unit_id: null,
        level: 'governors_office',
        docket_id: null,
        head_of_unit_user_id: 'usr-gov-001',
        head_of_unit_name: 'H.E. Wisley Rotich',
        head_of_unit_title: 'Governor, Elgeyo-Marakwet County',
        description: 'Executive county leadership, policy direction, devolution governance, and intergovernmental relations.'
      },
      {
        id: 'org-psa-cecm',
        unit_code: 'ORG/PSA/02',
        name: 'Public Service, Devolution, Administration & ICT',
        parent_unit_id: 'org-gov',
        level: 'cecm_office',
        docket_id: 'public-service-admin',
        head_of_unit_user_id: 'usr-cecm-psa',
        head_of_unit_name: 'Dr. Stella Rutto',
        head_of_unit_title: 'CECM — Public Service & Devolution',
        description: 'County executive portfolio for human resources, administrative field coordination, citizen services, and digital economy.'
      },
      {
        id: 'org-psa-co',
        unit_code: 'ORG/PSA/03',
        name: 'Office of the Chief Officer — Public Service & Administration',
        parent_unit_id: 'org-psa-cecm',
        level: 'chief_officer_office',
        docket_id: 'public-service-admin',
        head_of_unit_user_id: 'usr-co-psa',
        head_of_unit_name: 'Mary Chemutai',
        head_of_unit_title: 'Chief Officer — Public Service & Devolution',
        description: 'Accounting officer for county establishment, staff deployment, and decentralized administrative governance.'
      },
      {
        id: 'org-hrm-dir',
        unit_code: 'ORG/HRM/04',
        name: 'Directorate of Human Resource Management & Development',
        parent_unit_id: 'org-psa-co',
        level: 'directorate',
        docket_id: 'public-service-admin',
        head_of_unit_user_id: 'usr-hr-director',
        head_of_unit_name: 'Jane Chesire',
        head_of_unit_title: 'Director of Human Resource Management',
        description: 'Responsible for county-wide establishment control, career progression, training programmes, and staff wellness.'
      },
      {
        id: 'org-wecc-cecm',
        unit_code: 'ORG/WECC/01',
        name: 'Water, Environment & Climate Change Portfolio',
        parent_unit_id: 'org-gov',
        level: 'cecm_office',
        docket_id: 'water-environment',
        head_of_unit_user_id: 'usr-cecm-water',
        head_of_unit_name: 'Jason Lagat',
        head_of_unit_title: 'CECM — Water, Environment & Climate Change',
        description: 'Water infrastructure schemes, river basin conservation, Cherangany water tower preservation, and climate resilience.'
      },
      {
        id: 'org-roads-cecm',
        unit_code: 'ORG/ROADS/01',
        name: 'Roads, Public Works & Transport Portfolio',
        parent_unit_id: 'org-gov',
        level: 'cecm_office',
        docket_id: 'roads-public-works',
        head_of_unit_user_id: 'usr-cecm-roads',
        head_of_unit_name: 'Edwin Seroney',
        head_of_unit_title: 'CECM — Roads, Public Works & Transport',
        description: 'County road network opening, escarpment grading, bridge engineering, and mechanical transport services.'
      },
      {
        id: 'org-health-cecm',
        unit_code: 'ORG/HLT/01',
        name: 'Health Services Portfolio',
        parent_unit_id: 'org-gov',
        level: 'cecm_office',
        docket_id: 'health-services',
        head_of_unit_user_id: 'usr-cecm-health',
        head_of_unit_name: 'Dr. Michael Kiprono',
        head_of_unit_title: 'CECM — Health Services',
        description: 'Curative, preventive, and rehabilitative healthcare operations across Iten Referral Hospital and sub-county facilities.'
      },
      {
        id: 'org-fin-cecm',
        unit_code: 'ORG/FIN/01',
        name: 'Finance & Economic Planning Portfolio',
        parent_unit_id: 'org-gov',
        level: 'cecm_office',
        docket_id: 'finance-planning',
        head_of_unit_user_id: 'usr-cecm-finance',
        head_of_unit_name: 'Alpha K. Mayayo',
        head_of_unit_title: 'CECM — Finance & Economic Planning',
        description: 'Public financial management, budget allocations, revenue generation, and economic policy oversight.'
      }
    ];

    const stmt = db.prepare(`
      INSERT INTO organizational_units (
        id, unit_code, name, parent_unit_id, level, docket_id,
        head_of_unit_user_id, head_of_unit_name, head_of_unit_title, description
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const u of units) {
      stmt.run(u.id, u.unit_code, u.name, u.parent_unit_id, u.level, u.docket_id, u.head_of_unit_user_id, u.head_of_unit_name, u.head_of_unit_title, u.description);
    }
  }

  private static seedInitialEstablishment(): void {
    const db = getDb();
    const count = (db.prepare('SELECT COUNT(*) as count FROM staff_establishment').get() as { count: number }).count;
    if (count > 0) return;

    const positions = [
      {
        id: 'est-wecc-01',
        docket_id: 'water-environment',
        department_id: 'dept-water',
        position_title: 'Principal Water Engineer',
        job_group: 'CPSB 06',
        approved: 4,
        filled: 3,
        description: 'Design and supervise rural piped water networks and gravity intake weir schemes.',
        quals: 'BSc Civil/Water Engineering, registered with Engineers Board of Kenya (EBK).'
      },
      {
        id: 'est-wecc-02',
        docket_id: 'water-environment',
        department_id: 'dept-env',
        position_title: 'Forestry & Conservation Officer',
        job_group: 'CPSB 08',
        approved: 8,
        filled: 6,
        description: 'Lead tree planting initiatives and riparian buffer protection along escarpment watersheds.',
        quals: 'BSc Forestry, Environmental Science or Natural Resource Management.'
      },
      {
        id: 'est-roads-01',
        docket_id: 'roads-public-works',
        department_id: 'dept-roads',
        position_title: 'Senior Civil Engineer (Highways)',
        job_group: 'CPSB 07',
        approved: 6,
        filled: 4,
        description: 'Site reconnaissance, design and structural quality inspection of county gravel & bituminized roads.',
        quals: 'BSc Civil Engineering, registered with EBK.'
      },
      {
        id: 'est-roads-02',
        docket_id: 'roads-public-works',
        department_id: 'dept-roads',
        position_title: 'Roads Inspector / Supervisor',
        job_group: 'CPSB 09',
        approved: 12,
        filled: 9,
        description: 'Field inspection of culvert installations, spot grading, and heavy earthworks contractors.',
        quals: 'Diploma in Civil Engineering or Building Construction.'
      },
      {
        id: 'est-health-01',
        docket_id: 'health-services',
        department_id: 'dept-med',
        position_title: 'Medical Officer (Surgery & ICU)',
        job_group: 'CPSB 05',
        approved: 10,
        filled: 8,
        description: 'Provide inpatient surgical care and intensive care management at Iten County Referral Hospital.',
        quals: 'MBChB from recognized university, valid Kenya Medical Practitioners & Dentists Board license.'
      },
      {
        id: 'est-health-02',
        docket_id: 'health-services',
        department_id: 'dept-med',
        position_title: 'Registered Clinical Officer (Specialized)',
        job_group: 'CPSB 08',
        approved: 25,
        filled: 21,
        description: 'Clinical consultation and emergency triage in sub-county level-4 and level-3 health centers.',
        quals: 'Diploma/BSc in Clinical Medicine and Surgery, registered with Clinical Officers Council.'
      },
      {
        id: 'est-health-03',
        docket_id: 'health-services',
        department_id: 'dept-public-health',
        position_title: 'Public Health Officer (Sanitation)',
        job_group: 'CPSB 09',
        approved: 16,
        filled: 12,
        description: 'Disease surveillance, water quality chlorination verification, and Community Led Total Sanitation.',
        quals: 'Diploma or Degree in Environmental Health or Public Health.'
      },
      {
        id: 'est-fin-01',
        docket_id: 'finance-planning',
        department_id: 'dept-budget',
        position_title: 'Senior Economist / Budget Officer',
        job_group: 'CPSB 07',
        approved: 6,
        filled: 5,
        description: 'Formulate CIDP annual development priorities, MTEF budget ceilings and vote head allocations.',
        quals: 'BSc Economics, Finance or Statistics.'
      },
      {
        id: 'est-fin-02',
        docket_id: 'finance-planning',
        department_id: 'dept-accounting',
        position_title: 'Accountant I (Treasury Operations)',
        job_group: 'CPSB 08',
        approved: 8,
        filled: 7,
        description: 'Expenditure voucher verification, ledger reconciliation, and exchequer requisitions.',
        quals: 'BCom Accounting, CPA(K) qualification and ICPAK membership.'
      },
      {
        id: 'est-psa-01',
        docket_id: 'public-service-admin',
        department_id: 'dept-hrm',
        position_title: 'Human Resource Management Officer',
        job_group: 'CPSB 08',
        approved: 6,
        filled: 5,
        description: 'Administer staff records, leave applications, recruitment logistics, and retirement transitions.',
        quals: 'Degree in Human Resource Management or CHRP qualification, IHRM membership.'
      },
      {
        id: 'est-psa-02',
        docket_id: 'public-service-admin',
        department_id: 'dept-admin',
        position_title: 'Ward Administrator',
        job_group: 'CPSB 07',
        approved: 20,
        filled: 20,
        description: 'Coordinate county decentralized public services and citizen participation in the 20 electoral wards.',
        quals: 'Degree in Public Administration, Social Sciences, or Management.'
      },
      {
        id: 'est-agri-01',
        docket_id: 'agriculture-livestock',
        department_id: 'dept-crops',
        position_title: 'Agricultural Extension Officer',
        job_group: 'CPSB 09',
        approved: 24,
        filled: 18,
        description: 'Farmer group advisory, high-value pyrethrum and avocado seedling distribution, soil testing.',
        quals: 'Diploma or Degree in Agriculture or Agribusiness.'
      }
    ];

    const stmt = db.prepare(`
      INSERT INTO staff_establishment (
        id, docket_id, department_id, position_title, job_group,
        approved_establishment, filled_positions, variance, job_description, minimum_qualifications
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const p of positions) {
      const variance = p.approved - p.filled;
      stmt.run(p.id, p.docket_id, p.department_id, p.position_title, p.job_group, p.approved, p.filled, variance, p.description, p.quals);
    }
  }

  public static getOfficialCountyRoster(): any[] {
    return [
      // EXECUTIVE LEADERSHIP
      {
        id: 'stf-exec-001',
        staff_number: 'EMC/EXEC/001',
        national_id: '12894021',
        first_name: 'Wisley',
        last_name: 'Rotich',
        full_name: 'H.E. Wisley Rotich',
        gender: 'male',
        date_of_birth: '1978-03-24',
        official_email: 'governor@elgeyomarakwet.go.ke',
        phone_number: '+254 700 000 001',
        job_title: 'Governor, Elgeyo-Marakwet County',
        docket_id: 'public-service-ict',
        department_id: 'dept-exec',
        directorate: 'Executive County Leadership',
        unit: 'Office of the Governor',
        employment_type: 'contractual',
        employment_status: 'active',
        job_group: 'CPSB 01',
        salary_scale: 'Scale E4',
        sub_county: 'County HQ - Iten',
        ward: 'Iten Ward',
        duty_station: 'County Headquarters, Governor’s Pavilion, Iten',
        date_of_appointment: '2022-08-25',
        basic_salary: 550000,
        house_allowance: 120000,
        commuter_allowance: 40000,
        gross_salary: 924000,
        net_salary: 620000,
        bank_name: 'Kenya Commercial Bank (KCB)',
        bank_account_masked: '****-****-1001',
        qualifications: JSON.stringify(['Master of Public Administration', 'Bachelor of Commerce', 'Executive Leadership Cert']),
        skills: JSON.stringify(['County Executive Governance', 'Devolution Leadership', 'Public Finance Strategy']),
        emergency_contact: JSON.stringify({ name: 'County Chief of Staff', relation: 'Official Aide', phone: '+254 700 000 002' })
      },
      {
        id: 'stf-exec-002',
        staff_number: 'EMC/EXEC/002',
        national_id: '14981034',
        first_name: 'Grace',
        last_name: 'Cheserek',
        full_name: 'H.E. Prof. Grace Cheserek',
        gender: 'female',
        date_of_birth: '1973-07-16',
        official_email: 'deputy.governor@elgeyomarakwet.go.ke',
        phone_number: '+254 700 000 003',
        job_title: 'Deputy Governor, Elgeyo-Marakwet County',
        docket_id: 'public-service-ict',
        department_id: 'dept-exec',
        directorate: 'Executive County Leadership',
        unit: 'Office of the Deputy Governor',
        employment_type: 'contractual',
        employment_status: 'active',
        job_group: 'CPSB 01',
        salary_scale: 'Scale E3',
        sub_county: 'County HQ - Iten',
        ward: 'Iten Ward',
        duty_station: 'County Headquarters, Deputy Governor Wing, Iten',
        date_of_appointment: '2022-08-25',
        basic_salary: 450000,
        house_allowance: 100000,
        commuter_allowance: 35000,
        gross_salary: 760000,
        net_salary: 510000,
        bank_name: 'Equity Bank Kenya',
        bank_account_masked: '****-****-1002',
        qualifications: JSON.stringify(['PhD in Applied Geosciences & Planning', 'MSc Environmental Science', 'BSc Natural Resources']),
        skills: JSON.stringify(['Regional Planning', 'Intergovernmental Coordination', 'Higher Education Mentorship']),
        emergency_contact: JSON.stringify({ name: 'Office Administrator', relation: 'Official Aide', phone: '+254 700 000 004' })
      },
      // 1. PUBLIC SERVICE, DEVOLUTION, ADMINISTRATION & ICT
      {
        id: 'stf-hrm-001',
        staff_number: 'EMC/HRM/001',
        national_id: '24891023',
        first_name: 'Jane',
        last_name: 'Chesire',
        full_name: 'Jane Chesire',
        gender: 'female',
        date_of_birth: '1976-04-18',
        official_email: 'hr.director@elgeyomarakwet.go.ke',
        phone_number: '+254 711 028 001',
        job_title: 'Director of Human Resource Management',
        docket_id: 'public-service-ict',
        department_id: 'dept-hrm',
        directorate: 'Human Resource Management & Development',
        unit: 'Executive HR Directorate',
        employment_type: 'permanent_pensionable',
        employment_status: 'active',
        job_group: 'CPSB 03',
        salary_scale: 'Scale D3',
        sub_county: 'County HQ - Iten',
        ward: 'Iten Ward',
        duty_station: 'County Headquarters, Governor’s Block, Iten',
        date_of_appointment: '2018-09-01',
        basic_salary: 220000,
        house_allowance: 55000,
        commuter_allowance: 25000,
        gross_salary: 300000,
        net_salary: 204000,
        bank_name: 'Kenya Commercial Bank (KCB)',
        bank_account_masked: '****-****-4891',
        qualifications: JSON.stringify(['MSc Human Resource Management (Moi University)', 'Bachelor of Arts (Kenyatta University)', 'Certified Human Resource Professional (CHRP-K)', 'Member IHRM']),
        skills: JSON.stringify(['Establishment Control', 'Public Service Board Liaison', 'Labor Relations', 'Succession Planning']),
        emergency_contact: JSON.stringify({ name: 'Sammy Chesire', relation: 'Spouse', phone: '+254 722 987 654' })
      },
      {
        id: 'stf-hrm-015',
        staff_number: 'EMC/HRM/015',
        national_id: '28401928',
        first_name: 'Festus',
        last_name: 'Kiprop',
        full_name: 'Festus Kiprop',
        gender: 'male',
        date_of_birth: '1984-11-25',
        official_email: 'hr.officer@elgeyomarakwet.go.ke',
        phone_number: '+254 722 028 015',
        job_title: 'Principal Human Resource Officer',
        docket_id: 'public-service-ict',
        department_id: 'dept-hrm',
        directorate: 'Human Resource Management & Development',
        unit: 'Records & Employee Relations',
        employment_type: 'permanent_pensionable',
        employment_status: 'active',
        job_group: 'CPSB 06',
        salary_scale: 'Scale D1',
        sub_county: 'County HQ - Iten',
        ward: 'Iten Ward',
        duty_station: 'County Headquarters, HR Registry, Iten',
        date_of_appointment: '2020-02-15',
        basic_salary: 125000,
        house_allowance: 32000,
        commuter_allowance: 15000,
        gross_salary: 172000,
        net_salary: 118000,
        bank_name: 'Co-operative Bank of Kenya',
        bank_account_masked: '****-****-8401',
        qualifications: JSON.stringify(['BBA Human Resources (University of Eldoret)', 'Diploma in Personnel Management (KNEC)', 'Associate Member IHRM']),
        skills: JSON.stringify(['Leave Administration', 'Staff Onboarding', 'Attendance Auditing', 'Disciplinary Hearings']),
        emergency_contact: JSON.stringify({ name: 'Gladys Kiprop', relation: 'Spouse', phone: '+254 721 345 678' })
      },
      {
        id: 'stf-ict-007',
        staff_number: 'EMC/ICT/007',
        national_id: '29871204',
        first_name: 'Kipchumba',
        last_name: 'Tanui',
        full_name: 'Kipchumba Tanui',
        gender: 'male',
        date_of_birth: '1987-05-19',
        official_email: 'admin.ict@elgeyomarakwet.go.ke',
        phone_number: '+254 722 028 007',
        job_title: 'County ICT Administrator & Systems Architect',
        docket_id: 'public-service-ict',
        department_id: 'dept-ict',
        directorate: 'Directorate of ICT & e-Government',
        unit: 'Infrastructure & Cybersecurity Unit',
        employment_type: 'permanent_pensionable',
        employment_status: 'active',
        job_group: 'CPSB 07',
        salary_scale: 'Scale C3',
        sub_county: 'County HQ - Iten',
        ward: 'Iten Ward',
        duty_station: 'County Headquarters, ICT Server Room, Iten',
        date_of_appointment: '2019-06-01',
        basic_salary: 95000,
        house_allowance: 24000,
        commuter_allowance: 12000,
        gross_salary: 131000,
        net_salary: 92000,
        bank_name: 'Kenya Commercial Bank (KCB)',
        bank_account_masked: '****-****-9871',
        qualifications: JSON.stringify(['BSc Computer Science (Moi University)', 'CCNA / CCNP Certified', 'CISA']),
        skills: JSON.stringify(['Network Architecture', 'Database Administration', 'DevOps & Cloud Systems', 'Data Protection Act']),
        emergency_contact: JSON.stringify({ name: 'Mercy Tanui', relation: 'Spouse', phone: '+254 720 123 456' })
      },
      {
        id: 'stf-psa-002',
        staff_number: 'EMC/PSA/002',
        national_id: '23984120',
        first_name: 'Mary',
        last_name: 'Chemutai',
        full_name: 'Mary Chemutai',
        gender: 'female',
        date_of_birth: '1979-10-12',
        official_email: 'co.psa@elgeyomarakwet.go.ke',
        phone_number: '+254 700 028 002',
        job_title: 'Chief Officer — Public Service & Devolution',
        docket_id: 'public-service-ict',
        department_id: 'dept-admin',
        directorate: 'Devolution & Administrative Decentralization',
        unit: 'County Accounting Unit',
        employment_type: 'contractual',
        employment_status: 'active',
        job_group: 'CPSB 03',
        salary_scale: 'Scale D3',
        sub_county: 'County HQ - Iten',
        ward: 'Iten Ward',
        duty_station: 'County Headquarters, 1st Floor, Iten',
        date_of_appointment: '2022-11-01',
        basic_salary: 220000,
        house_allowance: 55000,
        commuter_allowance: 25000,
        gross_salary: 300000,
        net_salary: 204000,
        bank_name: 'Absa Bank Kenya',
        bank_account_masked: '****-****-3984',
        qualifications: JSON.stringify(['Master of Public Policy', 'BA Social Sciences']),
        skills: JSON.stringify(['Decentralized Service Delivery', 'Inter-agency Liaison', 'Public Service Compliance']),
        emergency_contact: JSON.stringify({ name: 'Alfred Chemutai', relation: 'Spouse', phone: '+254 722 888 111' })
      },
      {
        id: 'stf-adm-019',
        staff_number: 'EMC/ADM/019',
        national_id: '30451298',
        first_name: 'Gladys',
        last_name: 'Chesang',
        full_name: 'Gladys Chesang',
        gender: 'female',
        date_of_birth: '1988-02-14',
        official_email: 'adm.chesang@elgeyomarakwet.go.ke',
        phone_number: '+254 723 028 019',
        job_title: 'Senior Ward Administrator',
        docket_id: 'public-service-ict',
        department_id: 'dept-admin',
        directorate: 'Field Administration',
        unit: 'Keiyo North Electoral Wards',
        employment_type: 'permanent_pensionable',
        employment_status: 'active',
        job_group: 'CPSB 07',
        salary_scale: 'Scale C3',
        sub_county: 'Keiyo North',
        ward: 'Kamariny',
        duty_station: 'Kamariny Ward Administration Office, Iten',
        date_of_appointment: '2020-08-01',
        basic_salary: 95000,
        house_allowance: 24000,
        commuter_allowance: 12000,
        gross_salary: 131000,
        net_salary: 92000,
        bank_name: 'Kenya Commercial Bank (KCB)',
        bank_account_masked: '****-****-4512',
        qualifications: JSON.stringify(['BA Public Administration (Moi University)']),
        skills: JSON.stringify(['Civic Engagement', 'Conflict Mediation', 'Baraza Coordination']),
        emergency_contact: JSON.stringify({ name: 'Ezekiel Chesang', relation: 'Brother', phone: '+254 711 222 333' })
      },
      {
        id: 'stf-adm-022',
        staff_number: 'EMC/ADM/022',
        national_id: '31289045',
        first_name: 'Peter',
        last_name: 'Kipkemoi',
        full_name: 'Peter Kipkemoi',
        gender: 'male',
        date_of_birth: '1990-09-03',
        official_email: 'adm.kipkemoi@elgeyomarakwet.go.ke',
        phone_number: '+254 725 028 022',
        job_title: 'Ward Administrator',
        docket_id: 'public-service-ict',
        department_id: 'dept-admin',
        directorate: 'Field Administration',
        unit: 'Marakwet West Electoral Wards',
        employment_type: 'permanent_pensionable',
        employment_status: 'active',
        job_group: 'CPSB 08',
        salary_scale: 'Scale C2',
        sub_county: 'Marakwet West',
        ward: 'Sengwer',
        duty_station: 'Sengwer Ward Civic Office, Chebiemit',
        date_of_appointment: '2021-04-15',
        basic_salary: 75000,
        house_allowance: 19000,
        commuter_allowance: 10000,
        gross_salary: 104000,
        net_salary: 74000,
        bank_name: 'Equity Bank Kenya',
        bank_account_masked: '****-****-2890',
        qualifications: JSON.stringify(['Diploma in Community Development', 'Cert in Public Governance']),
        skills: JSON.stringify(['Ward Project Monitoring', 'Public Participation', 'Disaster Relief Distribution']),
        emergency_contact: JSON.stringify({ name: 'Sarah Kipkemoi', relation: 'Spouse', phone: '+254 729 444 777' })
      },
      // 2. WATER, ENVIRONMENT & CLIMATE CHANGE
      {
        id: 'stf-wecc-001',
        staff_number: 'EMC/WECC/001',
        national_id: '21094821',
        first_name: 'Jason',
        last_name: 'Lagat',
        full_name: 'Jason Lagat',
        gender: 'male',
        date_of_birth: '1972-08-12',
        official_email: 'cecm.water@elgeyomarakwet.go.ke',
        phone_number: '+254 700 028 014',
        job_title: 'CECM — Water, Environment & Climate Change',
        docket_id: 'water-environment',
        department_id: 'dept-water',
        directorate: 'Executive Committee',
        unit: 'Ministerial Cabinet',
        employment_type: 'contractual',
        employment_status: 'active',
        job_group: 'CPSB 02',
        salary_scale: 'Scale E2',
        sub_county: 'Keiyo North',
        ward: 'Kamariny',
        duty_station: 'County Headquarters, Water Pavilion, Iten',
        date_of_appointment: '2022-10-01',
        basic_salary: 280000,
        house_allowance: 70000,
        commuter_allowance: 30000,
        gross_salary: 380000,
        net_salary: 258000,
        bank_name: 'Kenya Commercial Bank (KCB)',
        bank_account_masked: '****-****-0948',
        qualifications: JSON.stringify(['MSc Environmental Planning', 'BSc Natural Resources']),
        skills: JSON.stringify(['Water Sector Governance', 'Riparian Law', 'Climate Negotiations']),
        emergency_contact: JSON.stringify({ name: 'Eunice Lagat', relation: 'Spouse', phone: '+254 722 111 222' })
      },
      {
        id: 'stf-wecc-012',
        staff_number: 'EMC/WECC/012',
        national_id: '25678912',
        first_name: 'Timothy',
        last_name: 'Kiprono',
        full_name: 'Eng. Timothy Kiprono',
        gender: 'male',
        date_of_birth: '1979-03-20',
        official_email: 'co.water@elgeyomarakwet.go.ke',
        phone_number: '+254 700 028 033',
        job_title: 'Chief Officer — Water Resources & Infrastructure',
        docket_id: 'water-environment',
        department_id: 'dept-water',
        directorate: 'Directorate of Water Resources',
        unit: 'Accounting & Engineering Operations',
        employment_type: 'contractual',
        employment_status: 'active',
        job_group: 'CPSB 03',
        salary_scale: 'Scale D3',
        sub_county: 'Marakwet West',
        ward: 'Sengwer',
        duty_station: 'County Water Registry, Iten',
        date_of_appointment: '2022-11-15',
        basic_salary: 220000,
        house_allowance: 55000,
        commuter_allowance: 25000,
        gross_salary: 300000,
        net_salary: 204000,
        bank_name: 'Stanbic Bank Kenya',
        bank_account_masked: '****-****-6789',
        qualifications: JSON.stringify(['MSc Water Resources Engineering', 'BSc Civil Engineering (UoN)', 'EBK Consulting Engineer']),
        skills: JSON.stringify(['Gravity Network Hydraulics', 'Intake Weir Structural Engineering', 'Procurement Management']),
        emergency_contact: JSON.stringify({ name: 'Faith Kiprono', relation: 'Spouse', phone: '+254 723 444 555' })
      },
      {
        id: 'stf-wecc-034',
        staff_number: 'EMC/WECC/034',
        national_id: '33456789',
        first_name: 'Mercy',
        last_name: 'Kipchumba',
        full_name: 'Mercy Kipchumba',
        gender: 'female',
        date_of_birth: '1995-09-17',
        official_email: 'water.kipchumba@elgeyomarakwet.go.ke',
        phone_number: '+254 728 028 067',
        job_title: 'Rural Water Schemes Engineer',
        docket_id: 'water-environment',
        department_id: 'dept-water',
        directorate: 'Rural Water Supplies',
        unit: 'Keiyo Escarpment Gravity Lines',
        employment_type: 'permanent_pensionable',
        employment_status: 'active',
        job_group: 'CPSB 07',
        salary_scale: 'Scale C3',
        sub_county: 'Keiyo South',
        ward: 'Kaptarakwa',
        duty_station: 'Kaptarakwa Sub-County Water Depot',
        date_of_appointment: '2022-07-01',
        basic_salary: 95000,
        house_allowance: 24000,
        commuter_allowance: 12000,
        gross_salary: 131000,
        net_salary: 92000,
        bank_name: 'Kenya Commercial Bank (KCB)',
        bank_account_masked: '****-****-4567',
        qualifications: JSON.stringify(['BSc Agricultural & Biosystems Engineering (JKUAT)', 'Graduate Engineer EBK']),
        skills: JSON.stringify(['HDPE Pipe Butt Fusion', 'Air Release Valve Servicing', 'Pressure Testing']),
        emergency_contact: JSON.stringify({ name: 'David Kipchumba', relation: 'Brother', phone: '+254 729 111 333' })
      },
      {
        id: 'stf-wecc-056',
        staff_number: 'EMC/WECC/056',
        national_id: '32109485',
        first_name: 'David',
        last_name: 'Cheruiyot',
        full_name: 'David Cheruiyot',
        gender: 'male',
        date_of_birth: '1991-11-04',
        official_email: 'water.cheruiyot@elgeyomarakwet.go.ke',
        phone_number: '+254 726 028 056',
        job_title: 'Water Quality & Chlorination Analyst',
        docket_id: 'water-environment',
        department_id: 'dept-water',
        directorate: 'Quality Assurance & Standards',
        unit: 'Kerio Valley Field Lab',
        employment_type: 'permanent_pensionable',
        employment_status: 'active',
        job_group: 'CPSB 08',
        salary_scale: 'Scale C2',
        sub_county: 'Marakwet East',
        ward: 'Endo',
        duty_station: 'Tot Rural Scheme Quality Testing Unit',
        date_of_appointment: '2021-03-10',
        basic_salary: 75000,
        house_allowance: 19000,
        commuter_allowance: 10000,
        gross_salary: 104000,
        net_salary: 74000,
        bank_name: 'National Bank of Kenya',
        bank_account_masked: '****-****-0948',
        qualifications: JSON.stringify(['BSc Analytical Chemistry (Moi University)']),
        skills: JSON.stringify(['Turbidity Testing', 'Bacterial Culture Testing', 'Dosing Chlorination']),
        emergency_contact: JSON.stringify({ name: 'Hellen Cheruiyot', relation: 'Spouse', phone: '+254 724 555 888' })
      },
      {
        id: 'stf-env-041',
        staff_number: 'EMC/ENV/041',
        national_id: '30987654',
        first_name: 'Sylvia',
        last_name: 'Jepchirchir',
        full_name: 'Sylvia Jepchirchir',
        gender: 'female',
        date_of_birth: '1993-06-28',
        official_email: 'env.jepchirchir@elgeyomarakwet.go.ke',
        phone_number: '+254 727 028 041',
        job_title: 'Forestry & Riparian Conservationist',
        docket_id: 'water-environment',
        department_id: 'dept-env',
        directorate: 'Environment & Climate Change',
        unit: 'Cherang’any Water Tower Watch',
        employment_type: 'permanent_pensionable',
        employment_status: 'active',
        job_group: 'CPSB 09',
        salary_scale: 'Scale C1',
        sub_county: 'Marakwet West',
        ward: 'Lelan',
        duty_station: 'Chebiemit Forest Guard Station',
        date_of_appointment: '2022-01-15',
        basic_salary: 55000,
        house_allowance: 14000,
        commuter_allowance: 8000,
        gross_salary: 77000,
        net_salary: 56000,
        bank_name: 'Equity Bank Kenya',
        bank_account_masked: '****-****-9876',
        qualifications: JSON.stringify(['BSc Forestry & Agroforestry (Egerton University)']),
        skills: JSON.stringify(['Tree Nursery Management', 'Soil Erosion Riparian Buffering', 'Carbon Credit Monitoring']),
        emergency_contact: JSON.stringify({ name: 'James Jepchirchir', relation: 'Father', phone: '+254 721 333 999' })
      },
      // 3. HEALTH SERVICES
      {
        id: 'stf-med-001',
        staff_number: 'EMC/MED/001',
        national_id: '27891234',
        first_name: 'Michael',
        last_name: 'Kiprono',
        full_name: 'Dr. Michael Kiprono',
        gender: 'male',
        date_of_birth: '1977-09-08',
        official_email: 'cecm.health@elgeyomarakwet.go.ke',
        phone_number: '+254 711 028 012',
        job_title: 'CECM — Health Services',
        docket_id: 'health-services',
        department_id: 'dept-med',
        directorate: 'Executive Committee',
        unit: 'Ministerial Cabinet',
        employment_type: 'contractual',
        employment_status: 'active',
        job_group: 'CPSB 02',
        salary_scale: 'Scale E2',
        sub_county: 'Keiyo North',
        ward: 'Tambach',
        duty_station: 'Iten County Referral Hospital Executive Wing',
        date_of_appointment: '2022-10-01',
        basic_salary: 280000,
        house_allowance: 70000,
        commuter_allowance: 30000,
        gross_salary: 380000,
        net_salary: 258000,
        bank_name: 'Kenya Commercial Bank (KCB)',
        bank_account_masked: '****-****-8912',
        qualifications: JSON.stringify(['Master of Medicine (General Surgery, UoN)', 'MBChB (Moi University)', 'Fellow of COSECSA']),
        skills: JSON.stringify(['Hospital Administration', 'Clinical Governance', 'Emergency Medical Logistics']),
        emergency_contact: JSON.stringify({ name: 'Dr. Sheila Kiprono', relation: 'Spouse', phone: '+254 722 999 000' })
      },
      {
        id: 'stf-med-008',
        staff_number: 'EMC/MED/008',
        national_id: '26451298',
        first_name: 'Patrick',
        last_name: 'Bett',
        full_name: 'Dr. Patrick Bett',
        gender: 'male',
        date_of_birth: '1982-12-04',
        official_email: 'med.bett@elgeyomarakwet.go.ke',
        phone_number: '+254 720 028 008',
        job_title: 'Medical Superintendent / Senior Surgeon',
        docket_id: 'health-services',
        department_id: 'dept-med',
        directorate: 'Curative Health Directorate',
        unit: 'Iten Referral Surgical Complex',
        employment_type: 'permanent_pensionable',
        employment_status: 'active',
        job_group: 'CPSB 04',
        salary_scale: 'Scale D2',
        sub_county: 'County HQ - Iten',
        ward: 'Iten Ward',
        duty_station: 'Iten County Referral Hospital, Main Theatre',
        date_of_appointment: '2019-03-01',
        basic_salary: 160000,
        house_allowance: 40000,
        commuter_allowance: 20000,
        gross_salary: 220000,
        net_salary: 152000,
        bank_name: 'Co-operative Bank of Kenya',
        bank_account_masked: '****-****-4512',
        qualifications: JSON.stringify(['MMed General Surgery (UoN)', 'MBChB', 'Advanced Trauma Life Support (ATLS)']),
        skills: JSON.stringify(['Laparoscopic Surgery', 'ICU Care Supervision', 'Clinical Audit']),
        emergency_contact: JSON.stringify({ name: 'Rose Bett', relation: 'Spouse', phone: '+254 723 111 444' })
      },
      {
        id: 'stf-nur-023',
        staff_number: 'EMC/NUR/023',
        national_id: '31876543',
        first_name: 'Ruth',
        last_name: 'Jerotich',
        full_name: 'Sister Ruth Jerotich',
        gender: 'female',
        date_of_birth: '1986-08-19',
        official_email: 'nur.jerotich@elgeyomarakwet.go.ke',
        phone_number: '+254 722 028 023',
        job_title: 'ICU & Critical Care Nurse Matron',
        docket_id: 'health-services',
        department_id: 'dept-nursing',
        directorate: 'Nursing Services',
        unit: 'Critical Care & Neonatal Unit',
        employment_type: 'permanent_pensionable',
        employment_status: 'active',
        job_group: 'CPSB 07',
        salary_scale: 'Scale C3',
        sub_county: 'County HQ - Iten',
        ward: 'Iten Ward',
        duty_station: 'Iten County Referral Hospital, ICU Block',
        date_of_appointment: '2020-05-10',
        basic_salary: 95000,
        house_allowance: 24000,
        commuter_allowance: 12000,
        gross_salary: 131000,
        net_salary: 92000,
        bank_name: 'Equity Bank Kenya',
        bank_account_masked: '****-****-8765',
        qualifications: JSON.stringify(['BSc Nursing (Baraton University)', 'Higher Diploma in Critical Care Nursing (KMTC)']),
        skills: JSON.stringify(['Mechanical Ventilation', 'Infection Prevention Control', 'Shift Roster Management']),
        emergency_contact: JSON.stringify({ name: 'Philemon Jerotich', relation: 'Spouse', phone: '+254 721 555 777' })
      },
      {
        id: 'stf-clin-045',
        staff_number: 'EMC/CLIN/045',
        national_id: '32789120',
        first_name: 'Kenneth',
        last_name: 'Komen',
        full_name: 'Kenneth Komen',
        gender: 'male',
        date_of_birth: '1992-04-11',
        official_email: 'clin.komen@elgeyomarakwet.go.ke',
        phone_number: '+254 724 028 045',
        job_title: 'Clinical Officer In-Charge',
        docket_id: 'health-services',
        department_id: 'dept-clinical',
        directorate: 'Sub-County Health Services',
        unit: 'Chebiemit Outpatient & Emergency Unit',
        employment_type: 'permanent_pensionable',
        employment_status: 'active',
        job_group: 'CPSB 08',
        salary_scale: 'Scale C2',
        sub_county: 'Marakwet West',
        ward: 'Chebiemit',
        duty_station: 'Chebiemit Sub-County Hospital',
        date_of_appointment: '2021-08-01',
        basic_salary: 75000,
        house_allowance: 19000,
        commuter_allowance: 10000,
        gross_salary: 104000,
        net_salary: 74000,
        bank_name: 'Kenya Commercial Bank (KCB)',
        bank_account_masked: '****-****-7891',
        qualifications: JSON.stringify(['BSc Clinical Medicine (Mount Kenya University)', 'Clinical Officers Council Registered']),
        skills: JSON.stringify(['Emergency Triage', 'Minor Surgery', 'Pharmacovigilance']),
        emergency_contact: JSON.stringify({ name: 'Dorothy Komen', relation: 'Spouse', phone: '+254 728 222 666' })
      },
      {
        id: 'stf-pho-062',
        staff_number: 'EMC/PHO/062',
        national_id: '33129845',
        first_name: 'Beatrice',
        last_name: 'Cherop',
        full_name: 'Beatrice Cherop',
        gender: 'female',
        date_of_birth: '1994-01-20',
        official_email: 'pho.cherop@elgeyomarakwet.go.ke',
        phone_number: '+254 729 028 062',
        job_title: 'Public Health Epidemiologist & Disease Surveillance Officer',
        docket_id: 'health-services',
        department_id: 'dept-public-health',
        directorate: 'Preventive & Promotive Health',
        unit: 'Kerio Valley Disease Control',
        employment_type: 'permanent_pensionable',
        employment_status: 'active',
        job_group: 'CPSB 08',
        salary_scale: 'Scale C2',
        sub_county: 'Marakwet East',
        ward: 'Endo',
        duty_station: 'Tot Sub-County Health Centre, Kerio Valley',
        date_of_appointment: '2022-03-15',
        basic_salary: 75000,
        house_allowance: 19000,
        commuter_allowance: 10000,
        gross_salary: 104000,
        net_salary: 74000,
        bank_name: 'Equity Bank Kenya',
        bank_account_masked: '****-****-1298',
        qualifications: JSON.stringify(['BSc Environmental Health (Kenyatta University)', 'Public Health Officers Council Licentiate']),
        skills: JSON.stringify(['Outbreak Investigation', 'Malaria Vector Control', 'Community Health Unit Supervision']),
        emergency_contact: JSON.stringify({ name: 'Jonathan Cherop', relation: 'Brother', phone: '+254 712 999 444' })
      },
      // 4. FINANCE & ECONOMIC PLANNING
      {
        id: 'stf-fin-001',
        staff_number: 'EMC/FIN/001',
        national_id: '22334455',
        first_name: 'Alpha',
        last_name: 'Mayayo',
        full_name: 'Alpha K. Mayayo',
        gender: 'male',
        date_of_birth: '1975-02-28',
        official_email: 'cecm.finance@elgeyomarakwet.go.ke',
        phone_number: '+254 700 028 011',
        job_title: 'CECM — Finance & Economic Planning',
        docket_id: 'finance-planning',
        department_id: 'dept-budget',
        directorate: 'Executive Committee',
        unit: 'Ministerial Cabinet',
        employment_type: 'contractual',
        employment_status: 'active',
        job_group: 'CPSB 02',
        salary_scale: 'Scale E2',
        sub_county: 'Keiyo North',
        ward: 'Iten Ward',
        duty_station: 'County Treasury, Ground Floor, Iten',
        date_of_appointment: '2022-10-01',
        basic_salary: 280000,
        house_allowance: 70000,
        commuter_allowance: 30000,
        gross_salary: 380000,
        net_salary: 258000,
        bank_name: 'Kenya Commercial Bank (KCB)',
        bank_account_masked: '****-****-3344',
        qualifications: JSON.stringify(['MSc Finance', 'BCom Accounting', 'CPA(K)']),
        skills: JSON.stringify(['Fiscal Policy', 'PFM Act Compliance', 'Budgetary Negotiations']),
        emergency_contact: JSON.stringify({ name: 'Judith Mayayo', relation: 'Spouse', phone: '+254 722 555 666' })
      },
      {
        id: 'stf-fin-014',
        staff_number: 'EMC/FIN/014',
        national_id: '27182930',
        first_name: 'Kipkemoi',
        last_name: 'Biwott',
        full_name: 'Kipkemoi Biwott',
        gender: 'male',
        date_of_birth: '1983-05-17',
        official_email: 'finance.officer@elgeyomarakwet.go.ke',
        phone_number: '+254 722 028 014',
        job_title: 'Senior Budget & Treasury Officer',
        docket_id: 'finance-planning',
        department_id: 'dept-budget',
        directorate: 'Budget & Economic Planning',
        unit: 'Vote Heads Allocation Unit',
        employment_type: 'permanent_pensionable',
        employment_status: 'active',
        job_group: 'CPSB 06',
        salary_scale: 'Scale D1',
        sub_county: 'County HQ - Iten',
        ward: 'Iten Ward',
        duty_station: 'County Treasury, Budget Desk, Iten',
        date_of_appointment: '2019-07-01',
        basic_salary: 125000,
        house_allowance: 32000,
        commuter_allowance: 15000,
        gross_salary: 172000,
        net_salary: 118000,
        bank_name: 'Co-operative Bank of Kenya',
        bank_account_masked: '****-****-1829',
        qualifications: JSON.stringify(['BCom Finance (UoN)', 'CPA(K)', 'ICPAK Member']),
        skills: JSON.stringify(['MTEF Budget Formulation', 'IFMIS Operations', 'Appropriation Act Audits']),
        emergency_contact: JSON.stringify({ name: 'Eileen Biwott', relation: 'Spouse', phone: '+254 721 444 333' })
      },
      {
        id: 'stf-aud-009',
        staff_number: 'EMC/AUD/009',
        national_id: '29876541',
        first_name: 'Mercy',
        last_name: 'Jebet',
        full_name: 'Mercy Jebet',
        gender: 'female',
        date_of_birth: '1987-10-30',
        official_email: 'internal.audit@elgeyomarakwet.go.ke',
        phone_number: '+254 723 028 009',
        job_title: 'Internal Auditor & Expenditure Reviewer',
        docket_id: 'finance-planning',
        department_id: 'dept-audit',
        directorate: 'Internal Audit Directorate',
        unit: 'Voucher Verification Desk',
        employment_type: 'permanent_pensionable',
        employment_status: 'active',
        job_group: 'CPSB 07',
        salary_scale: 'Scale C3',
        sub_county: 'County HQ - Iten',
        ward: 'Iten Ward',
        duty_station: 'County Treasury, Audit Wing, Iten',
        date_of_appointment: '2020-01-15',
        basic_salary: 95000,
        house_allowance: 24000,
        commuter_allowance: 12000,
        gross_salary: 131000,
        net_salary: 92000,
        bank_name: 'Kenya Commercial Bank (KCB)',
        bank_account_masked: '****-****-8765',
        qualifications: JSON.stringify(['BSc Applied Statistics with Computing', 'CPA(K)', 'Certified Internal Auditor (CIA)']),
        skills: JSON.stringify(['Forensic Auditing', 'PFM Voucher Cross-matching', 'Internal Controls Testing']),
        emergency_contact: JSON.stringify({ name: 'Daniel Jebet', relation: 'Spouse', phone: '+254 722 333 777' })
      },
      {
        id: 'stf-rev-031',
        staff_number: 'EMC/REV/031',
        national_id: '31987452',
        first_name: 'Cornelius',
        last_name: 'Kiprop',
        full_name: 'Cornelius Kiprop',
        gender: 'male',
        date_of_birth: '1990-12-08',
        official_email: 'rev.kiprop@elgeyomarakwet.go.ke',
        phone_number: '+254 725 028 031',
        job_title: 'County Revenue Mobilization Officer',
        docket_id: 'finance-planning',
        department_id: 'dept-revenue',
        directorate: 'Revenue Directorate',
        unit: 'Keiyo South Sub-County Collections',
        employment_type: 'permanent_pensionable',
        employment_status: 'active',
        job_group: 'CPSB 08',
        salary_scale: 'Scale C2',
        sub_county: 'Keiyo South',
        ward: 'Metkei',
        duty_station: 'Flax Revenue Collection Centre',
        date_of_appointment: '2021-06-01',
        basic_salary: 75000,
        house_allowance: 19000,
        commuter_allowance: 10000,
        gross_salary: 104000,
        net_salary: 74000,
        bank_name: 'Equity Bank Kenya',
        bank_account_masked: '****-****-9874',
        qualifications: JSON.stringify(['BCom Taxation & Finance', 'Diploma in Tax Administration (KESRA)']),
        skills: JSON.stringify(['POS Device Auditing', 'Cess Collection Automation', 'Business Permit Inspection']),
        emergency_contact: JSON.stringify({ name: 'Nancy Kiprop', relation: 'Spouse', phone: '+254 720 888 222' })
      },
      // 5. ROADS, PUBLIC WORKS & TRANSPORT
      {
        id: 'stf-rpwt-001',
        staff_number: 'EMC/RPWT/001',
        national_id: '23456789',
        first_name: 'Edwin',
        last_name: 'Seroney',
        full_name: 'Edwin Seroney',
        gender: 'male',
        date_of_birth: '1974-06-14',
        official_email: 'cecm.roads@elgeyomarakwet.go.ke',
        phone_number: '+254 700 028 020',
        job_title: 'CECM — Roads, Public Works & Transport',
        docket_id: 'roads-public-works',
        department_id: 'dept-roads',
        directorate: 'Executive Committee',
        unit: 'Ministerial Cabinet',
        employment_type: 'contractual',
        employment_status: 'active',
        job_group: 'CPSB 02',
        salary_scale: 'Scale E2',
        sub_county: 'Keiyo South',
        ward: 'Metkei',
        duty_station: 'Public Works Mechanical Depot, Iten',
        date_of_appointment: '2022-10-01',
        basic_salary: 280000,
        house_allowance: 70000,
        commuter_allowance: 30000,
        gross_salary: 380000,
        net_salary: 258000,
        bank_name: 'Kenya Commercial Bank (KCB)',
        bank_account_masked: '****-****-5678',
        qualifications: JSON.stringify(['MSc Infrastructure Planning', 'BSc Civil & Structural Engineering']),
        skills: JSON.stringify(['Escarpment Highway Engineering', 'Public Works Contracts', 'Fleet Coordination']),
        emergency_contact: JSON.stringify({ name: 'Caroline Seroney', relation: 'Spouse', phone: '+254 720 777 888' })
      },
      {
        id: 'stf-eng-005',
        staff_number: 'EMC/ENG/005',
        national_id: '30123456',
        first_name: 'Brenda',
        last_name: 'Cherono',
        full_name: 'Eng. Brenda Cherono',
        gender: 'female',
        date_of_birth: '1989-12-05',
        official_email: 'pm.cherono@elgeyomarakwet.go.ke',
        phone_number: '+254 700 028 045',
        job_title: 'Senior Civil Engineer (Keiyo Escarpment & Roads)',
        docket_id: 'roads-public-works',
        department_id: 'dept-roads',
        directorate: 'Directorate of Roads & Infrastructure',
        unit: 'Capital Projects Unit',
        employment_type: 'permanent_pensionable',
        employment_status: 'active',
        job_group: 'CPSB 05',
        salary_scale: 'Scale D2',
        sub_county: 'Keiyo South',
        ward: 'Soy South',
        duty_station: 'Chepkorio Sub-County Public Works Yard',
        date_of_appointment: '2019-04-01',
        basic_salary: 160000,
        house_allowance: 40000,
        commuter_allowance: 20000,
        gross_salary: 220000,
        net_salary: 152000,
        bank_name: 'Co-operative Bank of Kenya',
        bank_account_masked: '****-****-1234',
        qualifications: JSON.stringify(['BSc Civil Engineering (JKUAT)', 'Professional Engineer (EBK)']),
        skills: JSON.stringify(['Asphalt Paving Inspection', 'Gabion Wall Engineering', 'FIDIC Contracts']),
        emergency_contact: JSON.stringify({ name: 'Felix Cherono', relation: 'Brother', phone: '+254 712 333 444' })
      },
      {
        id: 'stf-insp-018',
        staff_number: 'EMC/INSP/018',
        national_id: '29871034',
        first_name: 'Kipruto',
        last_name: 'Komen',
        full_name: 'Kipruto Komen',
        gender: 'male',
        date_of_birth: '1985-04-12',
        official_email: 'inspector.komen@elgeyomarakwet.go.ke',
        phone_number: '+254 722 028 018',
        job_title: 'Lead Escarpment Road Inspector',
        docket_id: 'roads-public-works',
        department_id: 'dept-roads',
        directorate: 'Field Quality Assurance Directorate',
        unit: 'Roads & Bridges Inspection Unit',
        employment_type: 'permanent_pensionable',
        employment_status: 'active',
        job_group: 'CPSB 08',
        salary_scale: 'Scale C2',
        sub_county: 'Keiyo North',
        ward: 'Kamariny',
        duty_station: 'Iten Escarpment Engineering Camp',
        date_of_appointment: '2020-03-01',
        basic_salary: 75000,
        house_allowance: 19000,
        commuter_allowance: 10000,
        gross_salary: 104000,
        net_salary: 74000,
        bank_name: 'Kenya Commercial Bank (KCB)',
        bank_account_masked: '****-****-8710',
        qualifications: JSON.stringify(['Higher National Diploma in Civil Engineering (Kenya Poly)', 'Certified Inspector of Works']),
        skills: JSON.stringify(['Culvert Structural Slump Testing', 'Road Alignment Verification', 'Snag List Logging']),
        emergency_contact: JSON.stringify({ name: 'Nancy Komen', relation: 'Spouse', phone: '+254 713 555 444' })
      },
      {
        id: 'stf-mech-029',
        staff_number: 'EMC/MECH/029',
        national_id: '30456781',
        first_name: 'Samson',
        last_name: 'Korir',
        full_name: 'Samson Korir',
        gender: 'male',
        date_of_birth: '1987-11-21',
        official_email: 'mech.korir@elgeyomarakwet.go.ke',
        phone_number: '+254 726 028 029',
        job_title: 'Mechanical Plant & Earthmoving Supervisor',
        docket_id: 'roads-public-works',
        department_id: 'dept-transport',
        directorate: 'Mechanical Transport Fund',
        unit: 'Heavy Plant Maintenance Depot',
        employment_type: 'permanent_pensionable',
        employment_status: 'active',
        job_group: 'CPSB 09',
        salary_scale: 'Scale C1',
        sub_county: 'Marakwet East',
        ward: 'Endo',
        duty_station: 'Tot Heavy Equipment Yard, Kerio Valley',
        date_of_appointment: '2021-02-15',
        basic_salary: 55000,
        house_allowance: 14000,
        commuter_allowance: 8000,
        gross_salary: 77000,
        net_salary: 56000,
        bank_name: 'Equity Bank Kenya',
        bank_account_masked: '****-****-4567',
        qualifications: JSON.stringify(['Diploma in Automotive & Plant Engineering (Rift Valley TTI)']),
        skills: JSON.stringify(['Motor Grader Hydraulics', 'Caterpillar Diesel Diagnostics', 'Preventive Overhauls']),
        emergency_contact: JSON.stringify({ name: 'Naomi Korir', relation: 'Spouse', phone: '+254 725 333 222' })
      },
      // 6. AGRICULTURE, LIVESTOCK, FISHERIES & IRRIGATION
      {
        id: 'stf-agri-002',
        staff_number: 'EMC/AGRI/002',
        national_id: '25412980',
        first_name: 'Abraham',
        last_name: 'Tanui',
        full_name: 'Dr. Abraham Tanui',
        gender: 'male',
        date_of_birth: '1976-08-30',
        official_email: 'dir.agri@elgeyomarakwet.go.ke',
        phone_number: '+254 700 028 050',
        job_title: 'Director of Agriculture & Agribusiness',
        docket_id: 'agriculture-livestock',
        department_id: 'dept-crops',
        directorate: 'Directorate of Agriculture',
        unit: 'Value Chain Development Unit',
        employment_type: 'permanent_pensionable',
        employment_status: 'active',
        job_group: 'CPSB 04',
        salary_scale: 'Scale D2',
        sub_county: 'County HQ - Iten',
        ward: 'Iten Ward',
        duty_station: 'County Agricultural Office, Iten',
        date_of_appointment: '2019-11-01',
        basic_salary: 160000,
        house_allowance: 40000,
        commuter_allowance: 20000,
        gross_salary: 220000,
        net_salary: 152000,
        bank_name: 'Kenya Commercial Bank (KCB)',
        bank_account_masked: '****-****-4129',
        qualifications: JSON.stringify(['PhD Agronomy (Egerton University)', 'BSc Agriculture']),
        skills: JSON.stringify(['Highland Crop Agronomy', 'Pyrethrum Revival Policy', 'Cooperative Aggregation']),
        emergency_contact: JSON.stringify({ name: 'Salome Tanui', relation: 'Spouse', phone: '+254 722 777 333' })
      },
      {
        id: 'stf-agri-024',
        staff_number: 'EMC/AGRI/024',
        national_id: '31234567',
        first_name: 'Emmanuel',
        last_name: 'Kiptoo',
        full_name: 'Emmanuel Kiptoo',
        gender: 'male',
        date_of_birth: '1991-01-22',
        official_email: 'agri.kiptoo@elgeyomarakwet.go.ke',
        phone_number: '+254 724 028 034',
        job_title: 'High-Value Crops & Pyrethrum Agronomist',
        docket_id: 'agriculture-livestock',
        department_id: 'dept-crops',
        directorate: 'Crops Production & Irrigation',
        unit: 'Highland Cash Crops Unit',
        employment_type: 'permanent_pensionable',
        employment_status: 'active',
        job_group: 'CPSB 08',
        salary_scale: 'Scale C2',
        sub_county: 'Keiyo South',
        ward: 'Kaptarakwa',
        duty_station: 'Kaptarakwa Farmers Resource Centre',
        date_of_appointment: '2021-01-15',
        basic_salary: 75000,
        house_allowance: 19000,
        commuter_allowance: 10000,
        gross_salary: 104000,
        net_salary: 74000,
        bank_name: 'Co-operative Bank of Kenya',
        bank_account_masked: '****-****-2345',
        qualifications: JSON.stringify(['BSc Horticulture (Egerton University)']),
        skills: JSON.stringify(['Nursery Management', 'Soil Acid Neutralization', 'Avocado Grafting Standards']),
        emergency_contact: JSON.stringify({ name: 'Priscah Kiptoo', relation: 'Mother', phone: '+254 722 000 111' })
      },
      {
        id: 'stf-vet-037',
        staff_number: 'EMC/VET/037',
        national_id: '32456789',
        first_name: 'Sharon',
        last_name: 'Jelagat',
        full_name: 'Dr. Sharon Jelagat',
        gender: 'female',
        date_of_birth: '1993-07-15',
        official_email: 'vet.jelagat@elgeyomarakwet.go.ke',
        phone_number: '+254 727 028 037',
        job_title: 'Veterinary Disease Control Officer',
        docket_id: 'agriculture-livestock',
        department_id: 'dept-livestock',
        directorate: 'Veterinary Services',
        unit: 'Dairy Herd Insemination & Biosecurity Unit',
        employment_type: 'permanent_pensionable',
        employment_status: 'active',
        job_group: 'CPSB 08',
        salary_scale: 'Scale C2',
        sub_county: 'Marakwet East',
        ward: 'Chesoi',
        duty_station: 'Chesoi Sub-County Veterinary Clinic',
        date_of_appointment: '2021-08-01',
        basic_salary: 75000,
        house_allowance: 19000,
        commuter_allowance: 10000,
        gross_salary: 104000,
        net_salary: 74000,
        bank_name: 'Equity Bank Kenya',
        bank_account_masked: '****-****-6789',
        qualifications: JSON.stringify(['Bachelor of Veterinary Medicine (BVM, UoN)', 'Registered with Kenya Veterinary Board (KVB)']),
        skills: JSON.stringify(['Foot and Mouth Disease Quarantine', 'Artificial Insemination (AI) Roster', 'Rabies Campaign Management']),
        emergency_contact: JSON.stringify({ name: 'Luka Jelagat', relation: 'Father', phone: '+254 723 888 111' })
      },
      {
        id: 'stf-irr-051',
        staff_number: 'EMC/IRR/051',
        national_id: '33789012',
        first_name: 'Collins',
        last_name: 'Kiptanui',
        full_name: 'Collins Kiptanui',
        gender: 'male',
        date_of_birth: '1994-04-18',
        official_email: 'irr.kiptanui@elgeyomarakwet.go.ke',
        phone_number: '+254 729 028 051',
        job_title: 'Irrigation & Water Harvesting Specialist',
        docket_id: 'agriculture-livestock',
        department_id: 'dept-irrigation',
        directorate: 'Irrigation & Land Reclamation',
        unit: 'Arror Furrow Scheme Supervisory Unit',
        employment_type: 'permanent_pensionable',
        employment_status: 'active',
        job_group: 'CPSB 09',
        salary_scale: 'Scale C1',
        sub_county: 'Marakwet West',
        ward: 'Arror',
        duty_station: 'Arror Furrow Scheme Field Office',
        date_of_appointment: '2022-04-01',
        basic_salary: 55000,
        house_allowance: 14000,
        commuter_allowance: 8000,
        gross_salary: 77000,
        net_salary: 56000,
        bank_name: 'Kenya Commercial Bank (KCB)',
        bank_account_masked: '****-****-8901',
        qualifications: JSON.stringify(['BSc Agricultural Engineering (Egerton University)']),
        skills: JSON.stringify(['Canal Desilting Engineering', 'Water User Association (WUA) Mediation', 'Drip System Installation']),
        emergency_contact: JSON.stringify({ name: 'Edna Kiptanui', relation: 'Spouse', phone: '+254 721 777 444' })
      },
      // 7. EDUCATION AND TECHNICAL TRAINING
      {
        id: 'stf-edu-003',
        staff_number: 'EMC/EDU/003',
        national_id: '24129845',
        first_name: 'Priscah',
        last_name: 'Chemutai',
        full_name: 'Priscah Chemutai',
        gender: 'female',
        date_of_birth: '1978-11-19',
        official_email: 'dir.edu@elgeyomarakwet.go.ke',
        phone_number: '+254 700 028 060',
        job_title: 'Director of Vocational Training & TVET',
        docket_id: 'education-training',
        department_id: 'dept-tvet',
        directorate: 'Directorate of Vocational Education',
        unit: 'Curriculum & Accreditation Unit',
        employment_type: 'permanent_pensionable',
        employment_status: 'active',
        job_group: 'CPSB 04',
        salary_scale: 'Scale D2',
        sub_county: 'County HQ - Iten',
        ward: 'Iten Ward',
        duty_station: 'County Education Offices, Iten',
        date_of_appointment: '2019-09-01',
        basic_salary: 160000,
        house_allowance: 40000,
        commuter_allowance: 20000,
        gross_salary: 220000,
        net_salary: 152000,
        bank_name: 'Kenya Commercial Bank (KCB)',
        bank_account_masked: '****-****-2984',
        qualifications: JSON.stringify(['MEd Educational Administration', 'BEd Technology Education']),
        skills: JSON.stringify(['TVET Curriculum Harmonization', 'VTC Tooling Grants', 'National Apprenticeship Liaison']),
        emergency_contact: JSON.stringify({ name: 'Paul Chemutai', relation: 'Spouse', phone: '+254 722 444 888' })
      },
      {
        id: 'stf-vtc-016',
        staff_number: 'EMC/VTC/016',
        national_id: '29874512',
        first_name: 'John',
        last_name: 'Kipkechem',
        full_name: 'John Kipkechem',
        gender: 'male',
        date_of_birth: '1986-06-25',
        official_email: 'vtc.kipkechem@elgeyomarakwet.go.ke',
        phone_number: '+254 723 028 016',
        job_title: 'Principal Instructor — Cheptabach VTC',
        docket_id: 'education-training',
        department_id: 'dept-tvet',
        directorate: 'Vocational Training Centers',
        unit: 'Mechanical & Electrical Trades',
        employment_type: 'permanent_pensionable',
        employment_status: 'active',
        job_group: 'CPSB 08',
        salary_scale: 'Scale C2',
        sub_county: 'Keiyo South',
        ward: 'Chepkorio',
        duty_station: 'Cheptabach Vocational Training Centre',
        date_of_appointment: '2020-04-01',
        basic_salary: 75000,
        house_allowance: 19000,
        commuter_allowance: 10000,
        gross_salary: 104000,
        net_salary: 74000,
        bank_name: 'Co-operative Bank of Kenya',
        bank_account_masked: '****-****-7451',
        qualifications: JSON.stringify(['Higher Diploma in Mechanical Engineering (KTTC)', 'NITA Grade 1 Certificate']),
        skills: JSON.stringify(['Arc Welding Instruction', 'Machine Lathe Operation', 'Apprenticeship Placement']),
        emergency_contact: JSON.stringify({ name: 'Mercy Kipkechem', relation: 'Spouse', phone: '+254 721 999 111' })
      },
      {
        id: 'stf-ecde-042',
        staff_number: 'EMC/ECDE/042',
        national_id: '32104567',
        first_name: 'Joan',
        last_name: 'Jerono',
        full_name: 'Joan Jerono',
        gender: 'female',
        date_of_birth: '1992-09-14',
        official_email: 'ecde.jerono@elgeyomarakwet.go.ke',
        phone_number: '+254 728 028 042',
        job_title: 'Early Childhood Development Coordinator',
        docket_id: 'education-training',
        department_id: 'dept-ecde',
        directorate: 'Basic & Early Years Education',
        unit: 'Marakwet West ECDE Supervision',
        employment_type: 'permanent_pensionable',
        employment_status: 'active',
        job_group: 'CPSB 09',
        salary_scale: 'Scale C1',
        sub_county: 'Marakwet West',
        ward: 'Kapsowar',
        duty_station: 'Kapsowar Sub-County Education Desk',
        date_of_appointment: '2021-09-01',
        basic_salary: 55000,
        house_allowance: 14000,
        commuter_allowance: 8000,
        gross_salary: 77000,
        net_salary: 56000,
        bank_name: 'Equity Bank Kenya',
        bank_account_masked: '****-****-0456',
        qualifications: JSON.stringify(['Diploma in Early Childhood Development Education (KMTC/Moi Uni)']),
        skills: JSON.stringify(['CBC Foundational Pedagogy', 'Nutritional Porridge Logistics', 'ECD Center Accreditation']),
        emergency_contact: JSON.stringify({ name: 'Timothy Jerono', relation: 'Brother', phone: '+254 724 666 333' })
      },
      // 8. CO-OPERATIVES, TRADE, INDUSTRIALIZATION, TOURISM & WILDLIFE
      {
        id: 'stf-coop-007',
        staff_number: 'EMC/COOP/007',
        national_id: '27654123',
        first_name: 'Daniel',
        last_name: 'Kibet',
        full_name: 'Daniel Kibet',
        gender: 'male',
        date_of_birth: '1984-03-12',
        official_email: 'coop.kibet@elgeyomarakwet.go.ke',
        phone_number: '+254 722 028 077',
        job_title: 'Cooperative Auditor & Credit Development Officer',
        docket_id: 'cooperatives-trade',
        department_id: 'dept-coop',
        directorate: 'Directorate of Cooperatives',
        unit: 'Sacco Governance & Audits',
        employment_type: 'permanent_pensionable',
        employment_status: 'active',
        job_group: 'CPSB 07',
        salary_scale: 'Scale C3',
        sub_county: 'County HQ - Iten',
        ward: 'Iten Ward',
        duty_station: 'County Cooperative Office, Iten',
        date_of_appointment: '2020-02-01',
        basic_salary: 95000,
        house_allowance: 24000,
        commuter_allowance: 12000,
        gross_salary: 131000,
        net_salary: 92000,
        bank_name: 'Co-operative Bank of Kenya',
        bank_account_masked: '****-****-5412',
        qualifications: JSON.stringify(['Bachelor of Co-operative Management (Co-operative University)', 'CPA(II)']),
        skills: JSON.stringify(['SACCO By-law Verification', 'Statutory Audit Reviews', 'Milk Marketing Societies Advisory']),
        emergency_contact: JSON.stringify({ name: 'Beatrice Kibet', relation: 'Spouse', phone: '+254 720 111 888' })
      },
      {
        id: 'stf-trd-019',
        staff_number: 'EMC/TRD/019',
        national_id: '31456782',
        first_name: 'Vivian',
        last_name: 'Chepkoech',
        full_name: 'Vivian Chepkoech',
        gender: 'female',
        date_of_birth: '1991-08-27',
        official_email: 'trd.chepkoech@elgeyomarakwet.go.ke',
        phone_number: '+254 725 028 019',
        job_title: 'Weights, Measures & Enterprise Inspector',
        docket_id: 'cooperatives-trade',
        department_id: 'dept-trade',
        directorate: 'Directorate of Trade & Markets',
        unit: 'Fair Trade & Consumer Protection Unit',
        employment_type: 'permanent_pensionable',
        employment_status: 'active',
        job_group: 'CPSB 08',
        salary_scale: 'Scale C2',
        sub_county: 'Keiyo North',
        ward: 'Tambach',
        duty_station: 'Tambach Market Administrative Unit',
        date_of_appointment: '2021-07-15',
        basic_salary: 75000,
        house_allowance: 19000,
        commuter_allowance: 10000,
        gross_salary: 104000,
        net_salary: 74000,
        bank_name: 'Kenya Commercial Bank (KCB)',
        bank_account_masked: '****-****-4567',
        qualifications: JSON.stringify(['BSc Physics with Electronics', 'Weights and Measures Inspector Certificate (KIBT)']),
        skills: JSON.stringify(['Weighbridge Verification', 'Fuel Pump Calibration', 'Trader Licensing Enforcement']),
        emergency_contact: JSON.stringify({ name: 'Geoffrey Chepkoech', relation: 'Spouse', phone: '+254 723 555 111' })
      },
      // 9. LANDS, PHYSICAL PLANNING, HOUSING & URBAN DEVELOPMENT
      {
        id: 'stf-lnd-004',
        staff_number: 'EMC/LND/004',
        national_id: '26987451',
        first_name: 'Hillary',
        last_name: 'Kimosop',
        full_name: 'Hillary Kimosop',
        gender: 'male',
        date_of_birth: '1981-10-05',
        official_email: 'lnd.kimosop@elgeyomarakwet.go.ke',
        phone_number: '+254 721 028 004',
        job_title: 'County Physical Planner & Cadastral Surveyor',
        docket_id: 'lands-housing-urban',
        department_id: 'dept-planning',
        directorate: 'Physical Planning & Survey',
        unit: 'GIS Cadastre Mapping Desk',
        employment_type: 'permanent_pensionable',
        employment_status: 'active',
        job_group: 'CPSB 06',
        salary_scale: 'Scale D1',
        sub_county: 'County HQ - Iten',
        ward: 'Iten Ward',
        duty_station: 'Ardhi House, Ground Floor, Iten',
        date_of_appointment: '2019-02-15',
        basic_salary: 125000,
        house_allowance: 32000,
        commuter_allowance: 15000,
        gross_salary: 172000,
        net_salary: 118000,
        bank_name: 'Kenya Commercial Bank (KCB)',
        bank_account_masked: '****-****-8745',
        qualifications: JSON.stringify(['BSc Geospatial Information Science (JKUAT)', 'Registered Physical Planner (KIP)', 'Licensed Surveyor']),
        skills: JSON.stringify(['Cadastral Boundary Resolution', 'Spatial Plan Formulation', 'Title Deed Processing']),
        emergency_contact: JSON.stringify({ name: 'Emily Kimosop', relation: 'Spouse', phone: '+254 722 666 444' })
      },
      {
        id: 'stf-urb-018',
        staff_number: 'EMC/URB/018',
        national_id: '30789123',
        first_name: 'Caroline',
        last_name: 'Jepkemboi',
        full_name: 'Caroline Jepkemboi',
        gender: 'female',
        date_of_birth: '1989-05-18',
        official_email: 'urb.jepkemboi@elgeyomarakwet.go.ke',
        phone_number: '+254 726 028 018',
        job_title: 'Urban Infrastructure & Valuation Officer',
        docket_id: 'lands-housing-urban',
        department_id: 'dept-urban',
        directorate: 'Iten Municipality Board',
        unit: 'Urban Works & Solid Waste Unit',
        employment_type: 'permanent_pensionable',
        employment_status: 'active',
        job_group: 'CPSB 08',
        salary_scale: 'Scale C2',
        sub_county: 'County HQ - Iten',
        ward: 'Iten Ward',
        duty_station: 'Iten Municipal Town Hall',
        date_of_appointment: '2020-11-01',
        basic_salary: 75000,
        house_allowance: 19000,
        commuter_allowance: 10000,
        gross_salary: 104000,
        net_salary: 74000,
        bank_name: 'Equity Bank Kenya',
        bank_account_masked: '****-****-8912',
        qualifications: JSON.stringify(['BA Urban & Regional Planning (UoN)', 'Valuation Surveyor Licentiate']),
        skills: JSON.stringify(['Urban Beautification Drainage', 'Land Rate Valuation Rolls', 'Municipal Traffic Zoning']),
        emergency_contact: JSON.stringify({ name: 'Brian Jepkemboi', relation: 'Spouse', phone: '+254 728 111 555' })
      },
      // 10. SPORTS, YOUTH AFFAIRS, CULTURE, CHILDREN & SOCIAL SERVICES
      {
        id: 'stf-spt-003',
        staff_number: 'EMC/SPT/003',
        national_id: '22894512',
        first_name: 'Moses',
        last_name: 'Kiptanui',
        full_name: 'Moses Kiptanui',
        gender: 'male',
        date_of_birth: '1974-04-09',
        official_email: 'dir.sports@elgeyomarakwet.go.ke',
        phone_number: '+254 700 028 080',
        job_title: 'Director of High Altitude Sports & Athletics Development',
        docket_id: 'sports-youth-culture',
        department_id: 'dept-sports',
        directorate: 'Directorate of Sports & Athletics Excellence',
        unit: 'Elite Athletes Academy & Infrastructure',
        employment_type: 'permanent_pensionable',
        employment_status: 'active',
        job_group: 'CPSB 05',
        salary_scale: 'Scale D2',
        sub_county: 'Keiyo North',
        ward: 'Kamariny',
        duty_station: 'Kamariny Stadium High Altitude Training Pavilion, Iten',
        date_of_appointment: '2019-05-15',
        basic_salary: 160000,
        house_allowance: 40000,
        commuter_allowance: 20000,
        gross_salary: 220000,
        net_salary: 152000,
        bank_name: 'Kenya Commercial Bank (KCB)',
        bank_account_masked: '****-****-4512',
        qualifications: JSON.stringify(['MSc Sports Science (Kenyatta University)', 'World Athletics Level III Coaching License']),
        skills: JSON.stringify(['High Altitude Physiological Training', 'Athletic Talent Camps', 'Anti-Doping Compliance Education']),
        emergency_contact: JSON.stringify({ name: 'Rael Kiptanui', relation: 'Spouse', phone: '+254 722 888 444' })
      },
      {
        id: 'stf-yth-014',
        staff_number: 'EMC/YTH/014',
        national_id: '32890124',
        first_name: 'Faith',
        last_name: 'Chelimo',
        full_name: 'Faith Chelimo',
        gender: 'female',
        date_of_birth: '1993-02-18',
        official_email: 'yth.chelimo@elgeyomarakwet.go.ke',
        phone_number: '+254 727 028 014',
        job_title: 'Youth Empowerment & Creative Arts Officer',
        docket_id: 'sports-youth-culture',
        department_id: 'dept-youth',
        directorate: 'Directorate of Youth Affairs & Social Development',
        unit: 'Innovation & Youth Grants Desk',
        employment_type: 'permanent_pensionable',
        employment_status: 'active',
        job_group: 'CPSB 08',
        salary_scale: 'Scale C2',
        sub_county: 'Keiyo North',
        ward: 'Iten Ward',
        duty_station: 'Iten Youth Empowerment & Digital Hub',
        date_of_appointment: '2021-05-01',
        basic_salary: 75000,
        house_allowance: 19000,
        commuter_allowance: 10000,
        gross_salary: 104000,
        net_salary: 74000,
        bank_name: 'Equity Bank Kenya',
        bank_account_masked: '****-****-0124',
        qualifications: JSON.stringify(['BA Community Development (Egerton University)']),
        skills: JSON.stringify(['Youth Enterprise Fund Administration', 'Creative Arts Workshops', 'Gender Based Violence Sensitization']),
        emergency_contact: JSON.stringify({ name: 'Silas Chelimo', relation: 'Father', phone: '+254 724 111 999' })
      }
    ];
  }

  private static seedInitialStaffRecords(): void {
    const db = getDb();
    const count = (db.prepare('SELECT COUNT(*) as count FROM staff_records').get() as { count: number }).count;
    if (count > 0) return;

    const staffList = [
      {
        id: 'stf-001',
        staff_number: 'EMC/HRM/001',
        national_id: '24891023',
        first_name: 'Jane',
        last_name: 'Chesire',
        full_name: 'Jane Chesire',
        gender: 'female',
        date_of_birth: '1976-04-18', // ~48 yrs
        official_email: 'hr.director@elgeyomarakwet.go.ke',
        phone_number: '+254 711 028 001',
        job_title: 'Director of Human Resource Management',
        docket_id: 'public-service-admin',
        department_id: 'dept-hrm',
        directorate: 'Human Resource Management & Development',
        unit: 'Executive HR',
        employment_type: 'permanent_pensionable',
        employment_status: 'active',
        job_group: 'CPSB 03',
        salary_scale: 'Scale D3',
        sub_county: 'County HQ - Iten',
        ward: 'Iten Ward',
        duty_station: 'County Headquarters, Governor’s Block, Iten',
        date_of_appointment: '2018-09-01',
        contract_start_date: null,
        contract_end_date: null,
        supervisor_id: 'usr-co-psa',
        supervisor_name: 'Mary Chemutai (Chief Officer)',
        qualifications: JSON.stringify(['MSc Human Resource Management (Moi University)', 'Bachelor of Arts (Kenyatta University)', 'Certified Human Resource Professional (CHRP-K)', 'Member IHRM']),
        skills: JSON.stringify(['Establishment Control', 'Public Service Board Liaison', 'Labor Relations', 'Succession Planning']),
        emergency_contact: JSON.stringify({ name: 'Sammy Chesire', relation: 'Spouse', phone: '+254 722 987 654' })
      },
      {
        id: 'stf-002',
        staff_number: 'EMC/HRM/015',
        national_id: '28401928',
        first_name: 'Festus',
        last_name: 'Kiprop',
        full_name: 'Festus Kiprop',
        gender: 'male',
        date_of_birth: '1984-11-25', // ~40 yrs
        official_email: 'hr.officer@elgeyomarakwet.go.ke',
        phone_number: '+254 722 028 015',
        job_title: 'Principal Human Resource Officer',
        docket_id: 'public-service-admin',
        department_id: 'dept-hrm',
        directorate: 'Human Resource Management & Development',
        unit: 'Records & Employee Relations',
        employment_type: 'permanent_pensionable',
        employment_status: 'active',
        job_group: 'CPSB 06',
        salary_scale: 'Scale D1',
        sub_county: 'County HQ - Iten',
        ward: 'Iten Ward',
        duty_station: 'County Headquarters, HR Registry, Iten',
        date_of_appointment: '2020-02-15',
        contract_start_date: null,
        contract_end_date: null,
        supervisor_id: 'stf-001',
        supervisor_name: 'Jane Chesire',
        qualifications: JSON.stringify(['BBA Human Resources (University of Eldoret)', 'Diploma in Personnel Management (KNEC)', 'Associate Member IHRM']),
        skills: JSON.stringify(['Leave Administration', 'Staff Onboarding', 'Attendance Auditing', 'Disciplinary Hearings']),
        emergency_contact: JSON.stringify({ name: 'Gladys Kiprop', relation: 'Spouse', phone: '+254 721 345 678' })
      },
      {
        id: 'stf-003',
        staff_number: 'EMC/WECC/014',
        national_id: '21094821',
        first_name: 'Jason',
        last_name: 'Lagat',
        full_name: 'Jason Lagat',
        gender: 'male',
        date_of_birth: '1972-08-12', // ~52 yrs
        official_email: 'cecm.water@elgeyomarakwet.go.ke',
        phone_number: '+254 700 028 014',
        job_title: 'CECM — Water, Environment & Climate Change',
        docket_id: 'water-environment',
        department_id: 'dept-water',
        directorate: 'Executive Committee',
        unit: 'Ministerial Cabinet',
        employment_type: 'contractual',
        employment_status: 'active',
        job_group: 'CPSB 02',
        salary_scale: 'Scale E2',
        sub_county: 'Keiyo North',
        ward: 'Kamariny',
        duty_station: 'County Headquarters, Water Pavilion, Iten',
        date_of_appointment: '2022-10-01',
        contract_start_date: '2022-10-01',
        contract_end_date: '2027-08-31',
        supervisor_id: 'usr-gov-001',
        supervisor_name: 'H.E. Wisley Rotich',
        qualifications: JSON.stringify(['MSc Environmental Planning', 'BSc Natural Resources']),
        skills: JSON.stringify(['Water Sector Governance', 'Riparian Law', 'Climate Negotiations']),
        emergency_contact: JSON.stringify({ name: 'Eunice Lagat', relation: 'Spouse', phone: '+254 722 111 222' })
      },
      {
        id: 'stf-004',
        staff_number: 'EMC/WECC/033',
        national_id: '25678912',
        first_name: 'Eng. Timothy',
        last_name: 'Kiprono',
        full_name: 'Eng. Timothy Kiprono',
        gender: 'male',
        date_of_birth: '1979-03-20', // ~45 yrs
        official_email: 'co.water@elgeyomarakwet.go.ke',
        phone_number: '+254 700 028 033',
        job_title: 'Chief Officer — Water & Natural Resources',
        docket_id: 'water-environment',
        department_id: 'dept-water',
        directorate: 'Directorate of Water Resources',
        unit: 'Accounting & Engineering Operations',
        employment_type: 'contractual',
        employment_status: 'active',
        job_group: 'CPSB 03',
        salary_scale: 'Scale D3',
        sub_county: 'Marakwet West',
        ward: 'Sengwer',
        duty_station: 'County Water Registry, Iten',
        date_of_appointment: '2022-11-15',
        contract_start_date: '2022-11-15',
        contract_end_date: '2027-08-31',
        supervisor_id: 'stf-003',
        supervisor_name: 'Jason Lagat (CECM)',
        qualifications: JSON.stringify(['MSc Water Resources Engineering', 'BSc Civil Engineering (UoN)', 'EBK Consulting Engineer']),
        skills: JSON.stringify(['Gravity Network Hydraulics', 'Intake Weir Structural Engineering', 'Procurement Management']),
        emergency_contact: JSON.stringify({ name: 'Faith Kiprono', relation: 'Spouse', phone: '+254 723 444 555' })
      },
      {
        id: 'stf-005',
        staff_number: 'EMC/ROADS/020',
        national_id: '23456789',
        first_name: 'Edwin',
        last_name: 'Seroney',
        full_name: 'Edwin Seroney',
        gender: 'male',
        date_of_birth: '1974-06-14', // ~50 yrs
        official_email: 'cecm.roads@elgeyomarakwet.go.ke',
        phone_number: '+254 700 028 020',
        job_title: 'CECM — Roads, Public Works & Transport',
        docket_id: 'roads-public-works',
        department_id: 'dept-roads',
        directorate: 'Executive Committee',
        unit: 'Ministerial Cabinet',
        employment_type: 'contractual',
        employment_status: 'active',
        job_group: 'CPSB 02',
        salary_scale: 'Scale E2',
        sub_county: 'Keiyo South',
        ward: 'Metkei',
        duty_station: 'Public Works Mechanical Depot, Iten',
        date_of_appointment: '2022-10-01',
        contract_start_date: '2022-10-01',
        contract_end_date: '2027-08-31',
        supervisor_id: 'usr-gov-001',
        supervisor_name: 'H.E. Wisley Rotich',
        qualifications: JSON.stringify(['MSc Infrastructure Planning', 'BSc Civil & Structural Engineering']),
        skills: JSON.stringify(['Escarpment Highway Engineering', 'Public Works Contracts', 'Fleet Coordination']),
        emergency_contact: JSON.stringify({ name: 'Caroline Seroney', relation: 'Spouse', phone: '+254 720 777 888' })
      },
      {
        id: 'stf-006',
        staff_number: 'EMC/ROADS/045',
        national_id: '30123456',
        first_name: 'Brenda',
        last_name: 'Cherono',
        full_name: 'Brenda Cherono',
        gender: 'female',
        date_of_birth: '1989-12-05', // ~35 yrs
        official_email: 'pm.cherono@elgeyomarakwet.go.ke',
        phone_number: '+254 700 028 045',
        job_title: 'Senior Civil Engineer (Keiyo Escarpment)',
        docket_id: 'roads-public-works',
        department_id: 'dept-roads',
        directorate: 'Directorate of Roads & Infrastructure',
        unit: 'Capital Projects Unit',
        employment_type: 'permanent_pensionable',
        employment_status: 'active',
        job_group: 'CPSB 07',
        salary_scale: 'Scale C3',
        sub_county: 'Keiyo South',
        ward: 'Soy South',
        duty_station: 'Chepkorio Sub-County Public Works Yard',
        date_of_appointment: '2019-04-01',
        contract_start_date: null,
        contract_end_date: null,
        supervisor_id: 'stf-005',
        supervisor_name: 'Edwin Seroney (CECM)',
        qualifications: JSON.stringify(['BSc Civil Engineering (JKUAT)', 'Professional Engineer (EBK)']),
        skills: JSON.stringify(['Asphalt Paving Inspection', 'Gabion Wall Engineering', 'FIDIC Contracts']),
        emergency_contact: JSON.stringify({ name: 'Felix Cherono', relation: 'Brother', phone: '+254 712 333 444' })
      },
      {
        id: 'stf-007',
        staff_number: 'EMC/MED/012',
        national_id: '27891234',
        first_name: 'Dr. Michael',
        last_name: 'Kiprono',
        full_name: 'Dr. Michael Kiprono',
        gender: 'male',
        date_of_birth: '1977-09-08', // ~47 yrs
        official_email: 'cecm.health@elgeyomarakwet.go.ke',
        phone_number: '+254 711 028 012',
        job_title: 'CECM — Health Services',
        docket_id: 'health-services',
        department_id: 'dept-med',
        directorate: 'Executive Committee',
        unit: 'Ministerial Cabinet',
        employment_type: 'contractual',
        employment_status: 'active',
        job_group: 'CPSB 02',
        salary_scale: 'Scale E2',
        sub_county: 'Keiyo North',
        ward: 'Tambach',
        duty_station: 'Iten County Referral Hospital Executive Wing',
        date_of_appointment: '2022-10-01',
        contract_start_date: '2022-10-01',
        contract_end_date: '2027-08-31',
        supervisor_id: 'usr-gov-001',
        supervisor_name: 'H.E. Wisley Rotich',
        qualifications: JSON.stringify(['Master of Medicine (General Surgery, UoN)', 'MBChB (Moi University)', 'Fellow of COSECSA']),
        skills: JSON.stringify(['Hospital Administration', 'Clinical Governance', 'Emergency Medical Logistics']),
        emergency_contact: JSON.stringify({ name: 'Dr. Sheila Kiprono', relation: 'Spouse', phone: '+254 722 999 000' })
      },
      {
        id: 'stf-008',
        staff_number: 'EMC/MED/088',
        national_id: '32145678',
        first_name: 'Dr. Sharon',
        last_name: 'Jeptoo',
        full_name: 'Dr. Sharon Jeptoo',
        gender: 'female',
        date_of_birth: '1992-05-14', // ~32 yrs
        official_email: 'dr.jeptoo@elgeyomarakwet.go.ke',
        phone_number: '+254 720 028 088',
        job_title: 'Senior Medical Officer (Obstetrics & Gynaecology)',
        docket_id: 'health-services',
        department_id: 'dept-med',
        directorate: 'Medical Services',
        unit: 'Maternal & Child Health Department',
        employment_type: 'permanent_pensionable',
        employment_status: 'active',
        job_group: 'CPSB 06',
        salary_scale: 'Scale D1',
        sub_county: 'Keiyo North',
        ward: 'Tambach',
        duty_station: 'Iten County Referral Hospital, Maternity Wing',
        date_of_appointment: '2021-01-10',
        contract_start_date: null,
        contract_end_date: null,
        supervisor_id: 'stf-007',
        supervisor_name: 'Dr. Michael Kiprono',
        qualifications: JSON.stringify(['MBChB (UoN)', 'Diploma in Reproductive Health (KMTC)', 'KMPDC Registered']),
        skills: JSON.stringify(['Emergency Obstetric Surgery', 'Neonatal Triage', 'Clinical Mentorship']),
        emergency_contact: JSON.stringify({ name: 'Peter Jeptoo', relation: 'Father', phone: '+254 721 888 777' })
      },
      {
        id: 'stf-009',
        staff_number: 'EMC/FIN/011',
        national_id: '22334455',
        first_name: 'Alpha',
        last_name: 'Mayayo',
        full_name: 'Alpha K. Mayayo',
        gender: 'male',
        date_of_birth: '1975-02-28', // ~49 yrs
        official_email: 'cecm.finance@elgeyomarakwet.go.ke',
        phone_number: '+254 700 028 011',
        job_title: 'CECM — Finance & Economic Planning',
        docket_id: 'finance-planning',
        department_id: 'dept-budget',
        directorate: 'Executive Committee',
        unit: 'Ministerial Cabinet',
        employment_type: 'contractual',
        employment_status: 'active',
        job_group: 'CPSB 02',
        salary_scale: 'Scale E2',
        sub_county: 'Keiyo North',
        ward: 'Iten Ward',
        duty_station: 'County Treasury, Ground Floor, Iten',
        date_of_appointment: '2022-10-01',
        contract_start_date: '2022-10-01',
        contract_end_date: '2027-08-31',
        supervisor_id: 'usr-gov-001',
        supervisor_name: 'H.E. Wisley Rotich',
        qualifications: JSON.stringify(['MSc Finance', 'BCom Accounting', 'CPA(K)']),
        skills: JSON.stringify(['Fiscal Policy', 'PFM Act Compliance', 'Budgetary Negotiations']),
        emergency_contact: JSON.stringify({ name: 'Judith Mayayo', relation: 'Spouse', phone: '+254 722 555 666' })
      },
      {
        id: 'stf-010',
        staff_number: 'EMC/FIN/021',
        national_id: '26789012',
        first_name: 'CPA Robert',
        last_name: 'Chelimo',
        full_name: 'CPA Robert Chelimo',
        gender: 'male',
        date_of_birth: '1981-07-19', // ~43 yrs
        official_email: 'co.finance@elgeyomarakwet.go.ke',
        phone_number: '+254 700 028 021',
        job_title: 'Chief Officer — Finance & Economic Planning',
        docket_id: 'finance-planning',
        department_id: 'dept-budget',
        directorate: 'County Treasury',
        unit: 'Financial Management Directorate',
        employment_type: 'contractual',
        employment_status: 'active',
        job_group: 'CPSB 03',
        salary_scale: 'Scale D3',
        sub_county: 'Keiyo South',
        ward: 'Kabiemit',
        duty_station: 'County Treasury, Accounting Block, Iten',
        date_of_appointment: '2022-11-15',
        contract_start_date: '2022-11-15',
        contract_end_date: '2027-08-31',
        supervisor_id: 'stf-009',
        supervisor_name: 'Alpha K. Mayayo (CECM)',
        qualifications: JSON.stringify(['MBA Financial Management (Moi University)', 'BCom Accounting (Strathmore)', 'Fellow ICPAK']),
        skills: JSON.stringify(['Exchequer Requisitions', 'IFMIS Oversight', 'Public Audit Defense']),
        emergency_contact: JSON.stringify({ name: 'Grace Chelimo', relation: 'Spouse', phone: '+254 723 666 777' })
      },
      {
        id: 'stf-011',
        staff_number: 'EMC/FIN/012',
        national_id: '28901234',
        first_name: 'Kipkemoi',
        last_name: 'Biwott',
        full_name: 'Kipkemoi Biwott',
        gender: 'male',
        date_of_birth: '1986-10-10', // ~38 yrs
        official_email: 'finance.officer@elgeyomarakwet.go.ke',
        phone_number: '+254 700 028 012',
        job_title: 'Principal County Finance Officer',
        docket_id: 'finance-planning',
        department_id: 'dept-accounting',
        directorate: 'County Treasury',
        unit: 'Vote Head & Expenditure Reconciliation',
        employment_type: 'permanent_pensionable',
        employment_status: 'active',
        job_group: 'CPSB 06',
        salary_scale: 'Scale D1',
        sub_county: 'Keiyo North',
        ward: 'Emsoo',
        duty_station: 'County Treasury, Voucher Processing Office, Iten',
        date_of_appointment: '2019-08-01',
        contract_start_date: null,
        contract_end_date: null,
        supervisor_id: 'stf-010',
        supervisor_name: 'CPA Robert Chelimo',
        qualifications: JSON.stringify(['BCom Finance (UoN)', 'CPA(K) Finalist', 'Member ICPAK']),
        skills: JSON.stringify(['Vote Head Ledger Balancing', 'Bank Reconciliations', 'Statutory Returns']),
        emergency_contact: JSON.stringify({ name: 'Hellen Biwott', relation: 'Spouse', phone: '+254 720 444 333' })
      },
      {
        id: 'stf-012',
        staff_number: 'EMC/ADM/007',
        national_id: '18901234',
        first_name: 'Kipkoech',
        last_name: 'Rutto',
        full_name: 'Kipkoech Rutto',
        gender: 'male',
        date_of_birth: '1965-03-12', // ~59.5 yrs -> near retirement (within 6 months!)
        official_email: 'ward.admin.kapsowar@elgeyomarakwet.go.ke',
        phone_number: '+254 721 028 007',
        job_title: 'Senior Ward Administrator (Kapsowar Ward)',
        docket_id: 'public-service-admin',
        department_id: 'dept-admin',
        directorate: 'Decentralized Administration',
        unit: 'Marakwet West Field Administration',
        employment_type: 'permanent_pensionable',
        employment_status: 'active',
        job_group: 'CPSB 07',
        salary_scale: 'Scale C3',
        sub_county: 'Marakwet West',
        ward: 'Kapsowar',
        duty_station: 'Kapsowar Ward Civic Office, Marakwet West',
        date_of_appointment: '2014-06-01',
        contract_start_date: null,
        contract_end_date: null,
        supervisor_id: 'stf-001',
        supervisor_name: 'Jane Chesire',
        qualifications: JSON.stringify(['BA Social Sciences (Egerton)', 'Certificate in Public Administration (KIA)']),
        skills: JSON.stringify(['Grassroots Dispute Mediation', 'Public Barazas', 'Disaster Relief Logistics']),
        emergency_contact: JSON.stringify({ name: 'Margaret Rutto', relation: 'Spouse', phone: '+254 721 999 111' })
      },
      {
        id: 'stf-013',
        staff_number: 'EMC/INSP/078',
        national_id: '29876543',
        first_name: 'Kipruto',
        last_name: 'Komen',
        full_name: 'Kipruto Komen',
        gender: 'male',
        date_of_birth: '1987-04-05',
        official_email: 'inspector.komen@elgeyomarakwet.go.ke',
        phone_number: '+254 700 028 078',
        job_title: 'Senior County Field Quality Inspector',
        docket_id: 'roads-public-works',
        department_id: 'dept-roads',
        directorate: 'Field Quality Assurance Directorate',
        unit: 'M&E Quality Control Unit',
        employment_type: 'permanent_pensionable',
        employment_status: 'active',
        job_group: 'CPSB 08',
        salary_scale: 'Scale C2',
        sub_county: 'Marakwet East',
        ward: 'Endo',
        duty_station: 'Tot Sub-County Coordination Depot, Kerio Valley',
        date_of_appointment: '2020-03-01',
        contract_start_date: null,
        contract_end_date: null,
        supervisor_id: 'stf-006',
        supervisor_name: 'Brenda Cherono',
        qualifications: JSON.stringify(['Higher National Diploma in Civil Engineering (Kenya Poly)', 'Certified Inspector of Works']),
        skills: JSON.stringify(['Concrete Slump Testing', 'Road Alignment Verification', 'Snag List Logging']),
        emergency_contact: JSON.stringify({ name: 'Nancy Komen', relation: 'Spouse', phone: '+254 713 555 444' })
      },
      {
        id: 'stf-014',
        staff_number: 'EMC/AGRI/034',
        national_id: '31234567',
        first_name: 'Emmanuel',
        last_name: 'Kiptoo',
        full_name: 'Emmanuel Kiptoo',
        gender: 'male',
        date_of_birth: '1991-01-22',
        official_email: 'agri.kiptoo@elgeyomarakwet.go.ke',
        phone_number: '+254 724 028 034',
        job_title: 'Agricultural Officer (Pyrethrum & High Value Crops)',
        docket_id: 'agriculture-livestock',
        department_id: 'dept-crops',
        directorate: 'Crops Production & Irrigation',
        unit: 'Highland Cash Crops Unit',
        employment_type: 'contractual',
        employment_status: 'active',
        job_group: 'CPSB 09',
        salary_scale: 'Scale C1',
        sub_county: 'Keiyo South',
        ward: 'Kaptarakwa',
        duty_station: 'Kaptarakwa Farmers Resource Centre',
        date_of_appointment: '2023-01-15',
        contract_start_date: '2023-01-15',
        // Expiring in ~45 days to showcase upcoming contract expirations!
        contract_end_date: '2026-11-30',
        supervisor_id: 'stf-001',
        supervisor_name: 'Jane Chesire',
        qualifications: JSON.stringify(['BSc Horticulture (Egerton University)']),
        skills: JSON.stringify(['Nursery Management', 'Soil Acid Neutralization', 'Cooperative Aggregation']),
        emergency_contact: JSON.stringify({ name: 'Priscah Kiptoo', relation: 'Mother', phone: '+254 722 000 111' })
      },
      {
        id: 'stf-015',
        staff_number: 'EMC/WECC/067',
        national_id: '33456789',
        first_name: 'Mercy',
        last_name: 'Kipchumba',
        full_name: 'Mercy Kipchumba',
        gender: 'female',
        date_of_birth: '1995-09-17',
        official_email: 'water.kipchumba@elgeyomarakwet.go.ke',
        phone_number: '+254 728 028 067',
        job_title: 'Assistant Water Technician (Rural Schemes)',
        docket_id: 'water-environment',
        department_id: 'dept-water',
        directorate: 'Rural Water Supplies',
        unit: 'Keiyo Escarpment Gravity Lines',
        employment_type: 'contractual',
        employment_status: 'on_leave', // Currently on approved annual leave
        job_group: 'CPSB 10',
        salary_scale: 'Scale B3',
        sub_county: 'Keiyo North',
        ward: 'Kamariny',
        duty_station: 'Sing’ore Water Distribution Depot',
        date_of_appointment: '2022-07-01',
        contract_start_date: '2022-07-01',
        contract_end_date: '2027-06-30',
        supervisor_id: 'stf-004',
        supervisor_name: 'Eng. Timothy Kiprono',
        qualifications: JSON.stringify(['Diploma in Water Technology (Kenya Water Institute - KEWI)']),
        skills: JSON.stringify(['HDPE Pipe Butt Fusion', 'Air Release Valve Servicing', 'Pressure Testing']),
        emergency_contact: JSON.stringify({ name: 'David Kipchumba', relation: 'Brother', phone: '+254 729 111 333' })
      }
    ];

    const stmt = db.prepare(`
      INSERT INTO staff_records (
        id, staff_number, national_id, first_name, last_name, full_name,
        gender, date_of_birth, official_email, phone_number, job_title,
        docket_id, department_id, directorate, unit, employment_type,
        employment_status, job_group, salary_scale, sub_county, ward,
        duty_station, date_of_appointment, contract_start_date, contract_end_date,
        supervisor_id, supervisor_name, qualifications, skills, emergency_contact,
        is_archived, created_by
      ) VALUES (
        ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?,
        ?, ?, ?, ?,
        ?, ?, ?, ?, ?,
        0, 'system'
      )
    `);

    for (const s of staffList) {
      stmt.run(
        s.id, s.staff_number, s.national_id, s.first_name, s.last_name, s.full_name,
        s.gender, s.date_of_birth, s.official_email, s.phone_number, s.job_title,
        s.docket_id, s.department_id, s.directorate, s.unit, s.employment_type,
        s.employment_status, s.job_group, s.salary_scale, s.sub_county, s.ward,
        s.duty_station, s.date_of_appointment, s.contract_start_date, s.contract_end_date,
        s.supervisor_id, s.supervisor_name, s.qualifications, s.skills, s.emergency_contact
      );
    }
  }

  private static seedInitialOperationalHrRecords(): void {
    const db = getDb();

    // 1. Requisitions
    const reqCount = (db.prepare('SELECT COUNT(*) as count FROM recruitment_requisitions').get() as { count: number }).count;
    if (reqCount === 0) {
      const requisitions = [
        {
          id: 'req-001',
          requisition_number: 'REQ/EMC/2024/001',
          docket_id: 'water-environment',
          department_id: 'dept-water',
          position_title: 'Water Piping & Pipeline Inspector',
          job_group: 'CPSB 09',
          number_of_vacancies: 2,
          employment_type: 'permanent_pensionable',
          duty_station: 'Tot & Chepkorio Rural Schemes',
          justification: 'Accelerated expansion of the Cherang’any and Endo water schemes requires dedicated pipeline inspection officers.',
          status: 'forwarded_to_cpsb',
          cpsb_reference: 'CPSB/ADV/2024/09',
          advertisement_date: '2024-09-15',
          closing_date: '2024-10-30',
          applications_received: 48,
          shortlisted_count: 8,
          requested_by: 'usr-co-water',
          requested_by_name: 'Eng. Timothy Kiprono',
          approved_by: 'usr-cecm-water',
          approval_date: '2024-09-10',
          notes: 'Statutory approval granted by County Public Service Board for publication.'
        },
        {
          id: 'req-002',
          requisition_number: 'REQ/EMC/2024/002',
          docket_id: 'health-services',
          department_id: 'dept-med',
          position_title: 'Specialized ICU Critical Care Nurse',
          job_group: 'CPSB 08',
          number_of_vacancies: 4,
          employment_type: 'permanent_pensionable',
          duty_station: 'Iten County Referral Hospital Modern Surgical Wing',
          justification: 'Commissioning of the newly constructed 6-bed ICU facility demands certified critical care nurses.',
          status: 'interviewing',
          cpsb_reference: 'CPSB/ADV/2024/11',
          advertisement_date: '2024-08-01',
          closing_date: '2024-09-01',
          applications_received: 34,
          shortlisted_count: 12,
          requested_by: 'stf-007',
          requested_by_name: 'Dr. Michael Kiprono',
          approved_by: 'usr-gov-001',
          approval_date: '2024-07-25',
          notes: 'Oral and practical clinical assessments scheduled at Iten KMTC campus.'
        }
      ];

      const stmtReq = db.prepare(`
        INSERT INTO recruitment_requisitions (
          id, requisition_number, docket_id, department_id, position_title,
          job_group, number_of_vacancies, employment_type, duty_station,
          justification, status, cpsb_reference, advertisement_date, closing_date,
          applications_received, shortlisted_count, requested_by, requested_by_name,
          approved_by, approval_date, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      for (const r of requisitions) {
        stmtReq.run(
          r.id, r.requisition_number, r.docket_id, r.department_id, r.position_title,
          r.job_group, r.number_of_vacancies, r.employment_type, r.duty_station,
          r.justification, r.status, r.cpsb_reference, r.advertisement_date, r.closing_date,
          r.applications_received, r.shortlisted_count, r.requested_by, r.requested_by_name,
          r.approved_by, r.approval_date, r.notes
        );
      }

      // Candidate samples
      const stmtCand = db.prepare(`
        INSERT INTO recruitment_candidates (
          id, requisition_id, candidate_name, national_id, gender, phone, email,
          sub_county, highest_qualification, experience_years, shortlist_status,
          interview_score, interview_remarks, cpsb_appointment_letter_ref
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      stmtCand.run(
        'cand-001', 'req-002', 'Faith Chepkoech', '31289123', 'female', '+254 712 888 111',
        'faith.chepkoech@gmail.com', 'Keiyo North', 'BSc Nursing & Critical Care Cert (UoN)', 4,
        'selected', 88.5, 'Outstanding ICU clinical simulation and ACLS certification.', 'CPSB/APT/2024/45'
      );
      stmtCand.run(
        'cand-002', 'req-002', 'Kipchumba Victor', '29988776', 'male', '+254 722 444 888',
        'victor.k@gmail.com', 'Marakwet West', 'Higher Diploma Critical Care Nursing (KMTC)', 5,
        'interviewed', 79.0, 'Very competent ventilator management skills.', null
      );
    }

    // 2. Leaves
    const leaveCount = (db.prepare('SELECT COUNT(*) as count FROM leave_applications').get() as { count: number }).count;
    if (leaveCount === 0) {
      const leaves = [
        {
          id: 'lv-001',
          application_number: 'LV/EMC/2024/001',
          staff_id: 'stf-015',
          staff_name: 'Mercy Kipchumba',
          staff_number: 'EMC/WECC/067',
          docket_id: 'water-environment',
          department_id: 'dept-water',
          leave_type: 'annual',
          start_date: '2026-10-05',
          end_date: '2026-10-19',
          total_days: 10,
          handover_to_staff_id: 'stf-004',
          handover_to_staff_name: 'Eng. Timothy Kiprono',
          reason: 'Annual leave entitlement for 2024/2025 cycle.',
          status: 'hr_approved',
          supervisor_id: 'stf-004',
          supervisor_name: 'Eng. Timothy Kiprono',
          supervisor_reviewed_at: '2026-10-02 10:00:00',
          supervisor_remarks: 'Recommended. Work handover successfully made to Singore team.',
          hr_reviewed_by: 'Jane Chesire',
          hr_reviewed_at: '2026-10-03 14:30:00',
          hr_remarks: 'Approved. Annual balance decremented by 10 days.',
          resumption_date: '2026-10-20'
        },
        {
          id: 'lv-002',
          application_number: 'LV/EMC/2024/002',
          staff_id: 'stf-008',
          staff_name: 'Dr. Sharon Jeptoo',
          staff_number: 'EMC/MED/088',
          docket_id: 'health-services',
          department_id: 'dept-med',
          leave_type: 'study',
          start_date: '2026-11-01',
          end_date: '2026-11-07',
          total_days: 5,
          handover_to_staff_id: 'stf-007',
          handover_to_staff_name: 'Dr. Michael Kiprono',
          reason: 'Attendance of the 52nd Annual Kenya Obstetrical & Gynaecological Society (KOGS) Scientific Congress in Mombasa.',
          status: 'supervisor_recommended',
          supervisor_id: 'stf-007',
          supervisor_name: 'Dr. Michael Kiprono',
          supervisor_reviewed_at: '2026-10-10 11:15:00',
          supervisor_remarks: 'Recommended with locum coverage organized at maternity theatre.',
          hr_reviewed_by: null,
          hr_reviewed_at: null,
          hr_remarks: null,
          resumption_date: '2026-11-08'
        }
      ];

      const stmtLv = db.prepare(`
        INSERT INTO leave_applications (
          id, application_number, staff_id, staff_name, staff_number,
          docket_id, department_id, leave_type, start_date, end_date, total_days,
          handover_to_staff_id, handover_to_staff_name, reason, status,
          supervisor_id, supervisor_name, supervisor_reviewed_at, supervisor_remarks,
          hr_reviewed_by, hr_reviewed_at, hr_remarks, resumption_date
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      for (const l of leaves) {
        stmtLv.run(
          l.id, l.application_number, l.staff_id, l.staff_name, l.staff_number,
          l.docket_id, l.department_id, l.leave_type, l.start_date, l.end_date, l.total_days,
          l.handover_to_staff_id, l.handover_to_staff_name, l.reason, l.status,
          l.supervisor_id, l.supervisor_name, l.supervisor_reviewed_at, l.supervisor_remarks,
          l.hr_reviewed_by, l.hr_reviewed_at, l.hr_remarks, l.resumption_date
        );
      }
    }

    // 3. Appraisals
    const pasCount = (db.prepare('SELECT COUNT(*) as count FROM performance_appraisals').get() as { count: number }).count;
    if (pasCount === 0) {
      const appraisals = [
        {
          id: 'pas-001',
          appraisal_number: 'PAS/EMC/2024/001',
          cycle_year: 'FY 2024/2025',
          period: 'annual',
          staff_id: 'stf-006',
          staff_name: 'Brenda Cherono',
          staff_number: 'EMC/ROADS/045',
          docket_id: 'roads-public-works',
          department_id: 'dept-roads',
          job_title: 'Senior Civil Engineer (Keiyo Escarpment)',
          job_group: 'CPSB 07',
          supervisor_id: 'stf-005',
          supervisor_name: 'Edwin Seroney (CECM)',
          status: 'hr_finalized',
          key_objectives: JSON.stringify([
            { objective: 'Complete 24.5 km of rural road bituminization and spot grading in Keiyo South', target: '24.5 Km', weight: 40, employee_rating: 4.5, supervisor_rating: 4.5, score: 36 },
            { objective: 'Supervise Chepkorio-Metkei escarpment retaining gabions and cross culverts', target: '100% QA pass', weight: 30, employee_rating: 4.0, supervisor_rating: 4.2, score: 25.2 },
            { objective: 'Submit weekly technical site snag logs and contractor certificates on time', target: '52 weekly reports', weight: 30, employee_rating: 4.8, supervisor_rating: 4.6, score: 27.6 }
          ]),
          employee_self_score: 89.0,
          supervisor_score: 88.8,
          agreed_final_score: 88.8,
          performance_rating_grade: 'Very Good (80-100%)',
          staff_comments: 'Successfully achieved all road supervision targets despite unseasonal heavy rains.',
          supervisor_comments: 'Demonstrated high diligence in contractor oversight and structural testing.',
          reviewer_cecm_comments: 'Commended for excellent supervision of the Metkei escarpment corridor.',
          identified_training_needs: 'Advanced FIDIC Contract Dispute Resolution (KSG)',
          pip_required: 0,
          pip_details: null,
          completed_at: '2024-09-28 16:00:00'
        },
        {
          id: 'pas-002',
          appraisal_number: 'PAS/EMC/2024/002',
          cycle_year: 'FY 2024/2025',
          period: 'annual',
          staff_id: 'stf-011',
          staff_name: 'Kipkemoi Biwott',
          staff_number: 'EMC/FIN/012',
          docket_id: 'finance-planning',
          department_id: 'dept-accounting',
          job_title: 'Principal County Finance Officer',
          job_group: 'CPSB 06',
          supervisor_id: 'stf-010',
          supervisor_name: 'CPA Robert Chelimo',
          status: 'supervisor_reviewed',
          key_objectives: JSON.stringify([
            { objective: 'Process development expenditure vouchers within 48 hours of inspection approval', target: '<48h SLA', weight: 40, employee_rating: 4.2, supervisor_rating: 4.0, score: 32 },
            { objective: 'Reconcile 10 docket vote head balances against CBK exchequer disbursements', target: 'Monthly 100%', weight: 40, employee_rating: 4.6, supervisor_rating: 4.5, score: 36 },
            { objective: 'Facilitate timely external Office of the Auditor General record reviews', target: 'Zero audit queries', weight: 20, employee_rating: 4.0, supervisor_rating: 4.0, score: 16 }
          ]),
          employee_self_score: 85.0,
          supervisor_score: 84.0,
          agreed_final_score: 84.0,
          performance_rating_grade: 'Very Good (80-100%)',
          staff_comments: 'All 10 docket votes balanced monthly with zero reconciliation drift.',
          supervisor_comments: 'Consistent accounting discipline maintained throughout the financial year.',
          reviewer_cecm_comments: null,
          identified_training_needs: 'IPSAS Accrual Accounting Certification (ICPAK)',
          pip_required: 0,
          pip_details: null,
          completed_at: null
        }
      ];

      const stmtPas = db.prepare(`
        INSERT INTO performance_appraisals (
          id, appraisal_number, cycle_year, period, staff_id, staff_name, staff_number,
          docket_id, department_id, job_title, job_group, supervisor_id, supervisor_name,
          status, key_objectives, employee_self_score, supervisor_score, agreed_final_score,
          performance_rating_grade, staff_comments, supervisor_comments, reviewer_cecm_comments,
          identified_training_needs, pip_required, pip_details, completed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      for (const p of appraisals) {
        stmtPas.run(
          p.id, p.appraisal_number, p.cycle_year, p.period, p.staff_id, p.staff_name, p.staff_number,
          p.docket_id, p.department_id, p.job_title, p.job_group, p.supervisor_id, p.supervisor_name,
          p.status, p.key_objectives, p.employee_self_score, p.supervisor_score, p.agreed_final_score,
          p.performance_rating_grade, p.staff_comments, p.supervisor_comments, p.reviewer_cecm_comments,
          p.identified_training_needs, p.pip_required, p.pip_details, p.completed_at
        );
      }
    }

    // 4. Training
    const trnCount = (db.prepare('SELECT COUNT(*) as count FROM training_programmes').get() as { count: number }).count;
    if (trnCount === 0) {
      const trainings = [
        {
          id: 'trn-001',
          training_code: 'TRN/EMC/2024/001',
          title: 'Senior Public Leadership & Strategic Devolved Governance',
          description: 'Intensive executive leadership module for County Executive Committee Members and Chief Officers covering PFM Act, County Governments Act, and devolution jurisprudence.',
          institution_provider: 'Kenya School of Government (KSG) - Baringo Campus',
          category: 'leadership_governance',
          start_date: '2024-11-18',
          end_date: '2024-11-22',
          duration_days: 5,
          target_docket_id: 'public-service-admin',
          approved_budget_cost: 2450000,
          linked_vote_head: '2640101 - Staff Development & KSG Training',
          status: 'scheduled',
          participants_list: JSON.stringify([
            { staff_id: 'stf-003', staff_name: 'Jason Lagat', staff_number: 'EMC/WECC/014', status: 'confirmed', certificate_no: null },
            { staff_id: 'stf-005', staff_name: 'Edwin Seroney', staff_number: 'EMC/ROADS/020', status: 'confirmed', certificate_no: null },
            { staff_id: 'stf-009', staff_name: 'Alpha K. Mayayo', staff_number: 'EMC/FIN/011', status: 'confirmed', certificate_no: null }
          ]),
          created_by: 'Jane Chesire'
        },
        {
          id: 'trn-002',
          training_code: 'TRN/EMC/2024/002',
          title: 'Advanced Public Financial Management, E-Procurement & Audit Defense',
          description: 'Hands-on workshop for County accountants, internal auditors, and supply chain managers on PFM regulations 2015, commitment controls, and statutory asset reporting.',
          institution_provider: 'Institute of Certified Public Accountants of Kenya (ICPAK)',
          category: 'financial_management',
          start_date: '2024-09-02',
          end_date: '2024-09-06',
          duration_days: 5,
          target_docket_id: 'finance-planning',
          approved_budget_cost: 1800000,
          linked_vote_head: '2640102 - Treasury Capacity Building',
          status: 'completed',
          participants_list: JSON.stringify([
            { staff_id: 'stf-010', staff_name: 'CPA Robert Chelimo', staff_number: 'EMC/FIN/021', status: 'completed', certificate_no: 'ICPAK/CPD/2024/9021' },
            { staff_id: 'stf-011', staff_name: 'Kipkemoi Biwott', staff_number: 'EMC/FIN/012', status: 'completed', certificate_no: 'ICPAK/CPD/2024/9022' }
          ]),
          created_by: 'Jane Chesire'
        }
      ];

      const stmtTrn = db.prepare(`
        INSERT INTO training_programmes (
          id, training_code, title, description, institution_provider,
          category, start_date, end_date, duration_days, target_docket_id,
          approved_budget_cost, linked_vote_head, status, participants_list, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      for (const t of trainings) {
        stmtTrn.run(
          t.id, t.training_code, t.title, t.description, t.institution_provider,
          t.category, t.start_date, t.end_date, t.duration_days, t.target_docket_id,
          t.approved_budget_cost, t.linked_vote_head, t.status, t.participants_list, t.created_by
        );
      }
    }

    // 5. Payroll Periods (Restricted aggregates)
    const payCount = (db.prepare('SELECT COUNT(*) as count FROM payroll_periods').get() as { count: number }).count;
    if (payCount === 0) {
      const payrolls = [
        {
          id: 'pay-2024-09',
          period_month: '2024-09',
          period_label: 'September 2024 Payroll',
          financial_year: '2024/2025',
          status: 'authorized',
          active_headcount: 2480,
          total_gross_pay: 142500000,
          total_employer_contributions: 19800000,
          docket_breakdown: JSON.stringify([
            { docket_id: 'health-services', docket_name: 'Health Services', staff_count: 1120, total_cost: 68400000 },
            { docket_id: 'roads-public-works', docket_name: 'Roads, Public Works & Transport', staff_count: 215, total_cost: 14500000 },
            { docket_id: 'water-environment', docket_name: 'Water, Environment & Climate Change', staff_count: 185, total_cost: 11800000 },
            { docket_id: 'finance-planning', docket_name: 'Finance & Economic Planning', staff_count: 160, total_cost: 12400000 },
            { docket_id: 'public-service-admin', docket_name: 'Public Service & Administration', staff_count: 320, total_cost: 16900000 },
            { docket_id: 'agriculture-livestock', docket_name: 'Agriculture, Livestock & Fisheries', staff_count: 240, total_cost: 12200000 },
            { docket_id: 'education-training', docket_name: 'Education and Technical Training', staff_count: 140, total_cost: 6300000 },
            { docket_id: 'cooperatives-trade', docket_name: 'Co-operatives, Trade & Tourism', staff_count: 50, total_cost: 2800000 },
            { docket_id: 'lands-housing-urban', docket_name: 'Lands, Physical Planning & Urban', staff_count: 50, total_cost: 3200000 }
          ]),
          exception_flags: JSON.stringify([
            { flag_type: 'new_appointments', count: 14, description: '14 new healthcare workers posted following CPSB appointment.' },
            { flag_type: 'retirements_due', count: 6, description: '6 officers reaching 60 years statutory age in current fiscal quarter.' },
            { flag_type: 'unpaid_leave', count: 2, description: '2 officers on unauthorized leave of absence suspended from payroll.' }
          ]),
          authorized_by: 'CPA Robert Chelimo',
          authorized_at: '2024-09-24 15:00:00'
        },
        {
          id: 'pay-2024-10',
          period_month: '2024-10',
          period_label: 'October 2024 Payroll',
          financial_year: '2024/2025',
          status: 'under_verification',
          active_headcount: 2486,
          total_gross_pay: 143100000,
          total_employer_contributions: 19890000,
          docket_breakdown: JSON.stringify([
            { docket_id: 'health-services', docket_name: 'Health Services', staff_count: 1124, total_cost: 68700000 },
            { docket_id: 'roads-public-works', docket_name: 'Roads, Public Works & Transport', staff_count: 215, total_cost: 14500000 },
            { docket_id: 'water-environment', docket_name: 'Water, Environment & Climate Change', staff_count: 185, total_cost: 11800000 },
            { docket_id: 'finance-planning', docket_name: 'Finance & Economic Planning', staff_count: 161, total_cost: 12450000 },
            { docket_id: 'public-service-admin', docket_name: 'Public Service & Administration', staff_count: 321, total_cost: 16950000 },
            { docket_id: 'agriculture-livestock', docket_name: 'Agriculture, Livestock & Fisheries', staff_count: 240, total_cost: 12200000 },
            { docket_id: 'education-training', docket_name: 'Education and Technical Training', staff_count: 140, total_cost: 6300000 },
            { docket_id: 'cooperatives-trade', docket_name: 'Co-operatives, Trade & Tourism', staff_count: 50, total_cost: 2800000 },
            { docket_id: 'lands-housing-urban', docket_name: 'Lands, Physical Planning & Urban', staff_count: 50, total_cost: 3200000 }
          ]),
          exception_flags: JSON.stringify([
            { flag_type: 'new_appointments', count: 6, description: '6 newly deployed officers incorporated into computerized payroll.' }
          ]),
          authorized_by: null,
          authorized_at: null
        }
      ];

      const stmtPay = db.prepare(`
        INSERT INTO payroll_periods (
          id, period_month, period_label, financial_year, status,
          active_headcount, total_gross_pay, total_employer_contributions,
          docket_breakdown, exception_flags, authorized_by, authorized_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      for (const p of payrolls) {
        stmtPay.run(
          p.id, p.period_month, p.period_label, p.financial_year, p.status,
          p.active_headcount, p.total_gross_pay, p.total_employer_contributions,
          p.docket_breakdown, p.exception_flags, p.authorized_by, p.authorized_at
        );
      }
    }

    // 6. Documents
    const docCount = (db.prepare('SELECT COUNT(*) as count FROM staff_documents').get() as { count: number }).count;
    if (docCount === 0) {
      const docs = [
        {
          id: 'doc-001',
          staff_id: 'stf-001',
          document_title: 'Official County Appointment Letter — Director HRM',
          document_type: 'appointment_letter',
          document_reference: 'CPSB/APT/2018/089',
          file_url: '/documents/hr/Jane_Chesire_Appointment_Letter.pdf',
          file_size_kb: 420,
          uploaded_by: 'system',
          access_level: 'confidential_hr'
        },
        {
          id: 'doc-002',
          staff_id: 'stf-006',
          document_title: 'Engineers Board of Kenya (EBK) Professional Practicing License',
          document_type: 'academic_certificate',
          document_reference: 'EBK/PE/2021/4491',
          file_url: '/documents/hr/Brenda_Cherono_EBK_License.pdf',
          file_size_kb: 310,
          uploaded_by: 'Brenda Cherono',
          access_level: 'public_dept'
        },
        {
          id: 'doc-003',
          staff_id: 'stf-011',
          document_title: 'FY 2023/2024 Annual Performance Appraisal Endorsement Form',
          document_type: 'appraisal_doc',
          document_reference: 'PAS/2024/002/FINAL',
          file_url: '/documents/hr/Kipkemoi_Biwott_PAS_2024.pdf',
          file_size_kb: 550,
          uploaded_by: 'Festus Kiprop',
          access_level: 'supervisor_only'
        }
      ];

      const stmtDoc = db.prepare(`
        INSERT INTO staff_documents (
          id, staff_id, document_title, document_type, document_reference,
          file_url, file_size_kb, uploaded_by, access_level
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      for (const d of docs) {
        stmtDoc.run(
          d.id, d.staff_id, d.document_title, d.document_type, d.document_reference,
          d.file_url, d.file_size_kb, d.uploaded_by, d.access_level
        );
      }
    }
  }

  // =========================================================================
  // STAFF RECORD MANAGEMENT METHODS
  // =========================================================================

  public static getStaffList(filters?: {
    docket_id?: string;
    department_id?: string;
    sub_county?: string;
    employment_type?: string;
    employment_status?: string;
    search?: string;
    include_archived?: boolean;
    limit?: number;
    offset?: number;
  }): { records: StaffRecord[]; total: number } {
    const db = getDb();
    let whereClause = filters?.include_archived ? '1=1' : 's.is_archived = 0';
    const params: any[] = [];

    if (filters?.docket_id && filters.docket_id !== 'all') {
      whereClause += ' AND s.docket_id = ?';
      params.push(filters.docket_id);
    }
    if (filters?.department_id && filters.department_id !== 'all') {
      whereClause += ' AND s.department_id = ?';
      params.push(filters.department_id);
    }
    if (filters?.sub_county && filters.sub_county !== 'all') {
      whereClause += ' AND s.sub_county = ?';
      params.push(filters.sub_county);
    }
    if (filters?.employment_type && filters.employment_type !== 'all') {
      whereClause += ' AND s.employment_type = ?';
      params.push(filters.employment_type);
    }
    if (filters?.employment_status && filters.employment_status !== 'all') {
      whereClause += ' AND s.employment_status = ?';
      params.push(filters.employment_status);
    }
    if (filters?.search && filters.search.trim() !== '') {
      const q = `%${filters.search.trim()}%`;
      whereClause += ' AND (s.staff_number LIKE ? OR s.full_name LIKE ? OR s.official_email LIKE ? OR s.job_title LIKE ? OR s.duty_station LIKE ?)';
      params.push(q, q, q, q, q);
    }

    const countQuery = `SELECT COUNT(*) as total FROM staff_records s WHERE ${whereClause}`;
    const total = (db.prepare(countQuery).get(...params) as { total: number }).total;

    const limit = filters?.limit || 100;
    const offset = filters?.offset || 0;

    const dataQuery = `
      SELECT
        s.*,
        d.name as docket_name
      FROM staff_records s
      LEFT JOIN dockets d ON s.docket_id = d.id
      WHERE ${whereClause}
      ORDER BY s.full_name ASC
      LIMIT ? OFFSET ?
    `;

    const records = db.prepare(dataQuery).all(...params, limit, offset) as unknown as StaffRecord[];
    return { records, total };
  }

  public static getStaffById(id: string): StaffRecord | null {
    const db = getDb();
    const query = `
      SELECT
        s.*,
        d.name as docket_name
      FROM staff_records s
      LEFT JOIN dockets d ON s.docket_id = d.id
      WHERE s.id = ?
    `;
    const record = db.prepare(query).get(id) as unknown as StaffRecord | undefined;
    return record || null;
  }

  public static getDefaultBasicSalary(jobGroup: string): number {
    switch (jobGroup) {
      case 'CPSB 01':
      case 'CPSB 02':
        return 280000;
      case 'CPSB 03':
        return 220000;
      case 'CPSB 04':
      case 'CPSB 05':
        return 160000;
      case 'CPSB 06':
        return 125000;
      case 'CPSB 07':
        return 95000;
      case 'CPSB 08':
        return 75000;
      case 'CPSB 09':
        return 55000;
      case 'CPSB 10':
        return 42000;
      default:
        return 35000;
    }
  }

  public static createStaffRecord(
    data: Omit<StaffRecord, 'id' | 'is_archived' | 'created_at' | 'updated_at'> & {
      basic_salary?: number;
      house_allowance?: number;
      commuter_allowance?: number;
      gross_salary?: number;
      net_salary?: number;
      bank_name?: string;
      bank_account_masked?: string;
      verification_status?: string;
    },
    user: UserSession
  ): StaffRecord {
    const db = getDb();

    // 1. Check duplicate staff number
    const staffNumber = data.staff_number.trim();
    const existingNum = db.prepare('SELECT id FROM staff_records WHERE staff_number = ?').get(staffNumber);
    if (existingNum) {
      throw new Error(`Staff record with number "${staffNumber}" already exists in Elgeyo-Marakwet County Government registry.`);
    }

    // 2. Check duplicate email
    const email = data.official_email.trim();
    const existingEmail = db.prepare('SELECT id FROM staff_records WHERE official_email = ?').get(email);
    if (existingEmail) {
      throw new Error(`Staff record with official email "${email}" already registered.`);
    }

    // Normalize docket ID (public-service-admin -> public-service-ict)
    let docketId = data.docket_id;
    if (docketId === 'public-service-admin') {
      docketId = 'public-service-ict';
    }

    const id = `stf-${crypto.randomUUID().slice(0, 8)}`;
    const fullName = `${data.first_name.trim()} ${data.last_name.trim()}`;

    // Auto-calculate standard allowances if not provided
    const basicSalary = data.basic_salary || HrService.getDefaultBasicSalary(data.job_group);
    const houseAllowance = data.house_allowance || Math.round(basicSalary * 0.25);
    const commuterAllowance = data.commuter_allowance || Math.round(basicSalary * 0.12);
    const grossSalary = data.gross_salary || (basicSalary + houseAllowance + commuterAllowance);
    const netSalary = data.net_salary || Math.round(grossSalary * 0.68);
    const bankName = data.bank_name || 'Kenya Commercial Bank (KCB)';
    const bankAccount = data.bank_account_masked || `****-****-${Math.floor(1000 + Math.random() * 9000)}`;

    const stmt = db.prepare(`
      INSERT INTO staff_records (
        id, staff_number, national_id, first_name, last_name, full_name,
        gender, date_of_birth, official_email, phone_number, job_title,
        docket_id, department_id, directorate, unit, employment_type,
        employment_status, job_group, salary_scale, sub_county, ward,
        duty_station, date_of_appointment, contract_start_date, contract_end_date,
        supervisor_id, supervisor_name, qualifications, skills, emergency_contact,
        basic_salary, house_allowance, commuter_allowance, gross_salary, net_salary,
        bank_name, bank_account_masked, verification_status,
        is_archived, created_by, created_at, updated_at
      ) VALUES (
        ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?,
        ?, ?, ?, ?,
        ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?,
        ?, ?, 'verified',
        0, ?, datetime('now'), datetime('now')
      )
    `);

    stmt.run(
      id,
      staffNumber,
      data.national_id.trim(),
      data.first_name.trim(),
      data.last_name.trim(),
      fullName,
      data.gender,
      data.date_of_birth,
      email,
      data.phone_number.trim(),
      data.job_title.trim(),
      docketId,
      data.department_id || null,
      data.directorate || null,
      data.unit || null,
      data.employment_type,
      data.employment_status || 'active',
      data.job_group,
      data.salary_scale || null,
      data.sub_county,
      data.ward || null,
      data.duty_station.trim(),
      data.date_of_appointment,
      data.contract_start_date || null,
      data.contract_end_date || null,
      data.supervisor_id || null,
      data.supervisor_name || null,
      typeof data.qualifications === 'string' ? data.qualifications : JSON.stringify(data.qualifications || []),
      typeof data.skills === 'string' ? data.skills : JSON.stringify(data.skills || []),
      typeof data.emergency_contact === 'string' ? data.emergency_contact : JSON.stringify(data.emergency_contact || {}),
      basicSalary,
      houseAllowance,
      commuterAllowance,
      grossSalary,
      netSalary,
      bankName,
      bankAccount,
      user.full_name
    );

    // Record initial appointment history
    try {
      db.prepare(`
        INSERT INTO staff_service_history (
          id, staff_id, staff_number, event_type, event_date, effective_date,
          title, description, previous_value, new_value, is_confidential, recorded_by, recorder_name
        ) VALUES (?, ?, ?, 'appointment', date('now'), ?, 'Initial County Service Appointment', ?, NULL, ?, 0, ?, ?)
      `).run(
        `ssh-${crypto.randomUUID().slice(0, 8)}`,
        id,
        staffNumber,
        data.date_of_appointment || new Date().toISOString().split('T')[0],
        `Appointed to County Public Service as ${data.job_title.trim()} (${data.job_group}) in ${docketId}.`,
        data.job_title.trim(),
        user.id,
        user.full_name
      );
    } catch {}

    // Update establishment filled position count if applicable
    HrService.recalculateEstablishmentVariance(docketId);

    CountyEventService.recordEvent({
      eventType: 'staff_registered',
      actingUser: {
        id: user.id,
        fullName: user.full_name,
        role: user.role,
      },
      docketId: docketId,
      relatedRecordId: id,
      relatedRecordType: 'staff_record',
      summary: `Staff member ${fullName} (${staffNumber}) was registered as ${data.job_title.trim()} by HR.`,
      details: { staff_number: staffNumber, job_title: data.job_title.trim(), docket_id: docketId }
    });

    return HrService.getStaffById(id)!;
  }

  public static bulkRegisterStaff(
    workers: any[],
    user: UserSession
  ): { registered: number; updated: number; skipped: number; total: number; errors: string[] } {
    const db = getDb();
    let registered = 0;
    let updated = 0;
    let skipped = 0;
    const errors: string[] = [];

    const actorName = (user as any).full_name ||
      `${(user as any).first_name || ''} ${(user as any).last_name || ''}`.trim() ||
      user.email ||
      'Jane Chesire (Director HR)';

    const insertStaffStmt = db.prepare(`
      INSERT INTO staff_records (
        id, staff_number, national_id, first_name, last_name, full_name,
        gender, date_of_birth, official_email, phone_number, job_title,
        docket_id, department_id, directorate, unit, employment_type,
        employment_status, job_group, salary_scale, sub_county, ward,
        duty_station, date_of_appointment, contract_start_date, contract_end_date,
        supervisor_id, supervisor_name, qualifications, skills, emergency_contact,
        basic_salary, house_allowance, commuter_allowance, gross_salary, net_salary,
        bank_name, bank_account_masked, verification_status,
        is_archived, created_by, created_at, updated_at
      ) VALUES (
        ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?,
        ?, ?, ?, ?,
        ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?,
        ?, ?, 'verified',
        0, ?, datetime('now'), datetime('now')
      )
    `);

    const updateStaffStmt = db.prepare(`
      UPDATE staff_records SET
        national_id = ?,
        first_name = ?,
        last_name = ?,
        full_name = ?,
        gender = ?,
        date_of_birth = ?,
        official_email = ?,
        phone_number = ?,
        job_title = ?,
        docket_id = ?,
        department_id = COALESCE(?, department_id),
        directorate = COALESCE(?, directorate),
        unit = COALESCE(?, unit),
        employment_type = ?,
        employment_status = ?,
        job_group = ?,
        salary_scale = COALESCE(?, salary_scale),
        sub_county = ?,
        ward = COALESCE(?, ward),
        duty_station = ?,
        date_of_appointment = ?,
        basic_salary = COALESCE(?, basic_salary),
        house_allowance = COALESCE(?, house_allowance),
        commuter_allowance = COALESCE(?, commuter_allowance),
        gross_salary = COALESCE(?, gross_salary),
        net_salary = COALESCE(?, net_salary),
        bank_name = COALESCE(?, bank_name),
        bank_account_masked = COALESCE(?, bank_account_masked),
        updated_at = datetime('now')
      WHERE id = ?
    `);

    const checkStmt = db.prepare('SELECT id, staff_number, official_email FROM staff_records WHERE staff_number = ? OR official_email = ?');

    const affectedDockets = new Set<string>();

    db.exec('BEGIN TRANSACTION');
    try {
      for (let i = 0; i < workers.length; i++) {
        const item = workers[i];
        try {
          if (!item.first_name || !item.last_name) {
            errors.push(`Row ${i + 1}: Missing first or last name`);
            skipped++;
            continue;
          }

          let docketId = item.docket_id || 'public-service-ict';
          if (docketId === 'public-service-admin') {
            docketId = 'public-service-ict';
          }
          affectedDockets.add(docketId);

          const cleanFirst = String(item.first_name).trim();
          const cleanLast = String(item.last_name).trim();
          const fullName = item.full_name?.trim() || `${cleanFirst} ${cleanLast}`;
          const docketAbbr = docketId.replace(/-/g, '').slice(0, 4).toUpperCase();
          const staffNumber = (item.staff_number || `EMC/${docketAbbr}/${Math.floor(100 + Math.random() * 900)}`).trim();
          const email = (item.official_email || `${cleanFirst.toLowerCase()}.${cleanLast.toLowerCase()}@elgeyomarakwet.go.ke`).trim();
          const nationalId = (item.national_id || `${Math.floor(20000000 + Math.random() * 15000000)}`).trim();
          const jobGroup = item.job_group || 'CPSB 08';
          const jobTitle = (item.job_title || 'County Administrative Officer').trim();
          const subCounty = item.sub_county || 'County HQ - Iten';
          const dutyStation = (item.duty_station || 'County Headquarters, Iten').trim();
          const employmentType = item.employment_type || 'permanent_pensionable';
          const employmentStatus = item.employment_status || 'active';
          const gender = item.gender || 'male';
          const dob = item.date_of_birth || '1985-06-15';
          const phone = (item.phone_number || '+254 700 000 000').trim();
          const apptDate = item.date_of_appointment || '2022-10-01';

          const basicSalary = item.basic_salary || HrService.getDefaultBasicSalary(jobGroup);
          const houseAllowance = item.house_allowance || Math.round(basicSalary * 0.25);
          const commuterAllowance = item.commuter_allowance || Math.round(basicSalary * 0.12);
          const grossSalary = item.gross_salary || (basicSalary + houseAllowance + commuterAllowance);
          const netSalary = item.net_salary || Math.round(grossSalary * 0.68);
          const bankName = item.bank_name || 'Kenya Commercial Bank (KCB)';
          const bankAccount = item.bank_account_masked || `****-****-${Math.floor(1000 + Math.random() * 9000)}`;

          const existing = checkStmt.get(staffNumber, email) as any;

          if (existing) {
            updateStaffStmt.run(
              nationalId,
              cleanFirst,
              cleanLast,
              fullName,
              gender,
              dob,
              email,
              phone,
              jobTitle,
              docketId,
              item.department_id || null,
              item.directorate || null,
              item.unit || null,
              employmentType,
              employmentStatus,
              jobGroup,
              item.salary_scale || null,
              subCounty,
              item.ward || null,
              dutyStation,
              apptDate,
              basicSalary,
              houseAllowance,
              commuterAllowance,
              grossSalary,
              netSalary,
              bankName,
              bankAccount,
              existing.id
            );
            updated++;
          } else {
            const id = item.id || `stf-${crypto.randomUUID().slice(0, 8)}`;
            insertStaffStmt.run(
              id,
              staffNumber,
              nationalId,
              cleanFirst,
              cleanLast,
              fullName,
              gender,
              dob,
              email,
              phone,
              jobTitle,
              docketId,
              item.department_id || null,
              item.directorate || null,
              item.unit || null,
              employmentType,
              employmentStatus,
              jobGroup,
              item.salary_scale || null,
              subCounty,
              item.ward || null,
              dutyStation,
              apptDate,
              item.contract_start_date || null,
              item.contract_end_date || null,
              item.supervisor_id || null,
              item.supervisor_name || null,
              typeof item.qualifications === 'string' ? item.qualifications : JSON.stringify(item.qualifications || []),
              typeof item.skills === 'string' ? item.skills : JSON.stringify(item.skills || []),
              typeof item.emergency_contact === 'string' ? item.emergency_contact : JSON.stringify(item.emergency_contact || {}),
              basicSalary,
              houseAllowance,
              commuterAllowance,
              grossSalary,
              netSalary,
              bankName,
              bankAccount,
              actorName
            );
            registered++;
          }
        } catch (err: any) {
          errors.push(`Row ${i + 1} (${item.first_name} ${item.last_name}): ${err.message}`);
          skipped++;
        }
      }
      db.exec('COMMIT');
    } catch (txErr: any) {
      try { db.exec('ROLLBACK'); } catch {}
      throw txErr;
    }

    for (const d of affectedDockets) {
      HrService.recalculateEstablishmentVariance(d);
    }

    CountyEventService.recordEvent({
      eventType: 'staff_bulk_registered',
      actingUser: {
        id: user.id,
        fullName: actorName,
        role: user.role,
      },
      docketId: 'public-service-ict',
      relatedRecordId: user.id,
      relatedRecordType: 'staff_roster',
      summary: `HR workforce onboarding completed by ${actorName}: ${registered} workers registered, ${updated} updated across county dockets.`,
      details: { registered, updated, skipped, total: workers.length }
    });

    return {
      registered,
      updated,
      skipped,
      total: workers.length,
      errors
    };
  }

  public static onboardCountyRoster(user: UserSession): {
    success: boolean;
    registered: number;
    updated: number;
    skipped: number;
    total: number;
    message: string;
  } {
    const roster = HrService.getOfficialCountyRoster();
    const result = HrService.bulkRegisterStaff(roster, user);
    return {
      success: true,
      registered: result.registered,
      updated: result.updated,
      skipped: result.skipped,
      total: result.total,
      message: `Successfully onboarded official Elgeyo-Marakwet workforce roster: ${result.registered} new staff registered, ${result.updated} verified across all 10 county dockets.`
    };
  }

  public static updateStaffRecord(
    id: string,
    data: Partial<StaffRecord>,
    user: UserSession
  ): StaffRecord {
    const db = getDb();
    const existing = HrService.getStaffById(id);
    if (!existing) {
      throw new Error(`Staff record with id "${id}" not found.`);
    }

    if (data.staff_number && data.staff_number !== existing.staff_number) {
      const dup = db.prepare('SELECT id FROM staff_records WHERE staff_number = ? AND id != ?').get(data.staff_number, id);
      if (dup) throw new Error(`Staff number "${data.staff_number}" already in use by another record.`);
    }

    const firstName = data.first_name || existing.first_name;
    const lastName = data.last_name || existing.last_name;
    const fullName = `${firstName} ${lastName}`;

    const stmt = db.prepare(`
      UPDATE staff_records SET
        staff_number = COALESCE(?, staff_number),
        national_id = COALESCE(?, national_id),
        first_name = ?,
        last_name = ?,
        full_name = ?,
        gender = COALESCE(?, gender),
        date_of_birth = COALESCE(?, date_of_birth),
        official_email = COALESCE(?, official_email),
        phone_number = COALESCE(?, phone_number),
        job_title = COALESCE(?, job_title),
        docket_id = COALESCE(?, docket_id),
        department_id = COALESCE(?, department_id),
        directorate = COALESCE(?, directorate),
        unit = COALESCE(?, unit),
        employment_type = COALESCE(?, employment_type),
        employment_status = COALESCE(?, employment_status),
        job_group = COALESCE(?, job_group),
        salary_scale = COALESCE(?, salary_scale),
        sub_county = COALESCE(?, sub_county),
        ward = COALESCE(?, ward),
        duty_station = COALESCE(?, duty_station),
        date_of_appointment = COALESCE(?, date_of_appointment),
        contract_start_date = COALESCE(?, contract_start_date),
        contract_end_date = COALESCE(?, contract_end_date),
        supervisor_id = COALESCE(?, supervisor_id),
        supervisor_name = COALESCE(?, supervisor_name),
        qualifications = COALESCE(?, qualifications),
        skills = COALESCE(?, skills),
        emergency_contact = COALESCE(?, emergency_contact),
        updated_at = datetime('now')
      WHERE id = ?
    `);

    stmt.run(
      data.staff_number || null,
      data.national_id || null,
      firstName,
      lastName,
      fullName,
      data.gender || null,
      data.date_of_birth || null,
      data.official_email || null,
      data.phone_number || null,
      data.job_title || null,
      data.docket_id || null,
      data.department_id !== undefined ? data.department_id : null,
      data.directorate !== undefined ? data.directorate : null,
      data.unit !== undefined ? data.unit : null,
      data.employment_type || null,
      data.employment_status || null,
      data.job_group || null,
      data.salary_scale !== undefined ? data.salary_scale : null,
      data.sub_county || null,
      data.ward !== undefined ? data.ward : null,
      data.duty_station || null,
      data.date_of_appointment || null,
      data.contract_start_date !== undefined ? data.contract_start_date : null,
      data.contract_end_date !== undefined ? data.contract_end_date : null,
      data.supervisor_id !== undefined ? data.supervisor_id : null,
      data.supervisor_name !== undefined ? data.supervisor_name : null,
      data.qualifications ? (typeof data.qualifications === 'string' ? data.qualifications : JSON.stringify(data.qualifications)) : null,
      data.skills ? (typeof data.skills === 'string' ? data.skills : JSON.stringify(data.skills)) : null,
      data.emergency_contact ? (typeof data.emergency_contact === 'string' ? data.emergency_contact : JSON.stringify(data.emergency_contact)) : null,
      id
    );

    HrService.recalculateEstablishmentVariance(data.docket_id || existing.docket_id);

    return HrService.getStaffById(id)!;
  }

  public static archiveStaffRecord(id: string, reason: string, user: UserSession): boolean {
    const db = getDb();
    const existing = HrService.getStaffById(id);
    if (!existing) throw new Error('Staff record not found');

    db.prepare(`
      UPDATE staff_records SET
        is_archived = 1,
        archive_reason = ?,
        employment_status = 'retired',
        updated_at = datetime('now')
      WHERE id = ?
    `).run(reason, id);

    HrService.recalculateEstablishmentVariance(existing.docket_id);
    return true;
  }

  private static recalculateEstablishmentVariance(docketId?: string): void {
    const db = getDb();
    try {
      // Update filled positions count for each establishment entry based on active staff
      const establishments = db.prepare('SELECT id, position_title, docket_id, approved_establishment FROM staff_establishment').all() as any[];
      for (const est of establishments) {
        const count = (db.prepare(`
          SELECT COUNT(*) as count FROM staff_records
          WHERE docket_id = ? AND job_title = ? AND is_archived = 0 AND employment_status = 'active'
        `).get(est.docket_id, est.position_title) as { count: number }).count;

        const variance = est.approved_establishment - count;
        db.prepare(`
          UPDATE staff_establishment SET
            filled_positions = ?,
            variance = ?,
            updated_at = datetime('now')
          WHERE id = ?
        `).run(count, variance, est.id);
      }
    } catch (err) {
      console.error('Error recalculating establishment variance:', err);
    }
  }

  // =========================================================================
  // ESTABLISHMENT & ORG STRUCTURE
  // =========================================================================

  public static getEstablishment(docketId?: string): EstablishmentRecord[] {
    const db = getDb();
    let query = `
      SELECT e.*, d.name as docket_name
      FROM staff_establishment e
      LEFT JOIN dockets d ON e.docket_id = d.id
    `;
    const params: any[] = [];
    if (docketId && docketId !== 'all') {
      query += ' WHERE e.docket_id = ?';
      params.push(docketId);
    }
    query += ' ORDER BY e.job_group ASC, e.position_title ASC';

    return db.prepare(query).all(...params) as unknown as EstablishmentRecord[];
  }

  public static createEstablishmentPosition(data: any, user: UserSession): EstablishmentRecord {
    const db = getDb();
    const id = `est-${crypto.randomUUID().slice(0, 8)}`;
    const approved = parseInt(data.approved_establishment, 10) || 1;
    const filled = parseInt(data.filled_positions, 10) || 0;
    const variance = approved - filled;

    db.prepare(`
      INSERT INTO staff_establishment (
        id, docket_id, department_id, position_title, job_group,
        approved_establishment, filled_positions, variance, job_description, minimum_qualifications
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, data.docket_id, data.department_id || null, data.position_title,
      data.job_group, approved, filled, variance, data.job_description || null, data.minimum_qualifications || null
    );

    return db.prepare('SELECT e.*, d.name as docket_name FROM staff_establishment e LEFT JOIN dockets d ON e.docket_id = d.id WHERE e.id = ?').get(id) as unknown as EstablishmentRecord;
  }

  public static getOrganizationalUnits(): OrganizationalUnitRecord[] {
    const db = getDb();
    return db.prepare('SELECT * FROM organizational_units ORDER BY level ASC, name ASC').all() as unknown as OrganizationalUnitRecord[];
  }

  // =========================================================================
  // RECRUITMENT & CPSB PIPELINE
  // =========================================================================

  public static getRecruitmentRequisitions(docketId?: string): RecruitmentRequisitionRecord[] {
    const db = getDb();
    let query = `
      SELECT r.*, d.name as docket_name
      FROM recruitment_requisitions r
      LEFT JOIN dockets d ON r.docket_id = d.id
    `;
    const params: any[] = [];
    if (docketId && docketId !== 'all') {
      query += ' WHERE r.docket_id = ?';
      params.push(docketId);
    }
    query += ' ORDER BY r.created_at DESC';

    return db.prepare(query).all(...params) as unknown as RecruitmentRequisitionRecord[];
  }

  public static createRecruitmentRequisition(data: any, user: UserSession): RecruitmentRequisitionRecord {
    const db = getDb();
    const year = new Date().getFullYear();
    const count = (db.prepare('SELECT COUNT(*) as count FROM recruitment_requisitions').get() as { count: number }).count + 1;
    const reqNum = `REQ/EMC/${year}/${String(count).padStart(3, '0')}`;
    const id = `req-${crypto.randomUUID().slice(0, 8)}`;

    db.prepare(`
      INSERT INTO recruitment_requisitions (
        id, requisition_number, docket_id, department_id, position_title,
        job_group, number_of_vacancies, employment_type, duty_station,
        justification, status, requested_by, requested_by_name, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'requisitioned', ?, ?, ?)
    `).run(
      id, reqNum, data.docket_id, data.department_id || null, data.position_title,
      data.job_group, parseInt(data.number_of_vacancies, 10) || 1, data.employment_type || 'permanent_pensionable',
      data.duty_station, data.justification, user.id, user.full_name, data.notes || null
    );

    return db.prepare('SELECT r.*, d.name as docket_name FROM recruitment_requisitions r LEFT JOIN dockets d ON r.docket_id = d.id WHERE r.id = ?').get(id) as unknown as RecruitmentRequisitionRecord;
  }

  public static updateRecruitmentStatus(
    id: string,
    status: RecruitmentRequisitionRecord['status'],
    cpsbRef: string | null,
    user: UserSession
  ): RecruitmentRequisitionRecord {
    const db = getDb();
    db.prepare(`
      UPDATE recruitment_requisitions SET
        status = ?,
        cpsb_reference = COALESCE(?, cpsb_reference),
        approved_by = CASE WHEN ? IN ('approved_by_co', 'approved_by_cecm', 'forwarded_to_cpsb') THEN ? ELSE approved_by END,
        approval_date = CASE WHEN ? IN ('approved_by_co', 'approved_by_cecm', 'forwarded_to_cpsb') THEN date('now') ELSE approval_date END,
        updated_at = datetime('now')
      WHERE id = ?
    `).run(status, cpsbRef, status, user.full_name, status, id);

    return db.prepare('SELECT r.*, d.name as docket_name FROM recruitment_requisitions r LEFT JOIN dockets d ON r.docket_id = d.id WHERE r.id = ?').get(id) as unknown as RecruitmentRequisitionRecord;
  }

  public static getCandidatesByRequisition(requisitionId: string): RecruitmentCandidateRecord[] {
    const db = getDb();
    return db.prepare('SELECT * FROM recruitment_candidates WHERE requisition_id = ? ORDER BY interview_score DESC, candidate_name ASC').all(requisitionId) as unknown as RecruitmentCandidateRecord[];
  }

  // =========================================================================
  // LEAVE & ATTENDANCE MANAGEMENT
  // =========================================================================

  public static getLeaveApplications(filters?: {
    staff_id?: string;
    docket_id?: string;
    status?: string;
    limit?: number;
  }): LeaveApplicationRecord[] {
    const db = getDb();
    let query = 'SELECT * FROM leave_applications WHERE 1=1';
    const params: any[] = [];

    if (filters?.staff_id) {
      query += ' AND staff_id = ?';
      params.push(filters.staff_id);
    }
    if (filters?.docket_id && filters.docket_id !== 'all') {
      query += ' AND docket_id = ?';
      params.push(filters.docket_id);
    }
    if (filters?.status && filters.status !== 'all') {
      query += ' AND status = ?';
      params.push(filters.status);
    }

    query += ' ORDER BY created_at DESC LIMIT ?';
    params.push(filters?.limit || 100);

    return db.prepare(query).all(...params) as unknown as LeaveApplicationRecord[];
  }

  public static submitLeaveApplication(
    data: {
      staff_id: string;
      leave_type: LeaveApplicationRecord['leave_type'];
      start_date: string;
      end_date: string;
      reason: string;
      handover_to_staff_id?: string;
      handover_to_staff_name?: string;
    },
    user: UserSession
  ): LeaveApplicationRecord {
    const db = getDb();
    let staff: any = HrService.getStaffById(data.staff_id);
    if (!staff) {
      staff = db.prepare(`
        SELECT s.*, d.name as docket_name
        FROM staff_records s
        LEFT JOIN dockets d ON s.docket_id = d.id
        WHERE s.official_email = ? OR s.national_id = ? OR s.staff_number = ? OR s.id = ?
      `).get(user.email, user.national_id_or_payroll, user.national_id_or_payroll, data.staff_id) as any;
    }

    if (!staff) {
      // Fallback virtual employee profile based on UserSession
      staff = {
        id: data.staff_id || user.id,
        staff_number: user.national_id_or_payroll || 'EMC/STAFF/AUTO',
        national_id: user.national_id_or_payroll || 'N/A',
        first_name: user.full_name.split(' ')[0] || user.full_name,
        last_name: user.full_name.split(' ').slice(1).join(' ') || '',
        full_name: user.full_name,
        gender: 'male',
        date_of_birth: '1985-01-01',
        official_email: user.email,
        phone_number: '+254 700 000 000',
        job_title: user.designation || 'County Public Officer',
        docket_id: user.docket_id || 'public-service-ict',
        docket_name: 'Public Service, Devolution, Administration & ICT',
        department_id: user.department_id || null,
        employment_type: 'permanent_pensionable',
        employment_status: 'active',
        job_group: 'Job Group N',
        duty_station: 'County Headquarters, Iten',
        sub_county: 'Keiyo North',
        ward: 'Iten Ward',
        date_of_appointment: '2023-01-01',
        is_archived: 0
      };
    }

    // Conflict detection: check overlapping leaves in same department or for same staff
    const conflict = db.prepare(`
      SELECT id, staff_name, start_date, end_date FROM leave_applications
      WHERE (staff_id = ? OR staff_id = ?)
        AND status IN ('submitted', 'supervisor_recommended', 'hr_approved')
        AND (
          (start_date <= ? AND end_date >= ?) OR
          (start_date <= ? AND end_date >= ?) OR
          (start_date >= ? AND end_date <= ?)
        )
    `).get(
      data.staff_id, staff.id,
      data.start_date, data.start_date,
      data.end_date, data.end_date,
      data.start_date, data.end_date
    );

    if (conflict) {
      throw new Error(`Conflict detected: Staff member already has an active leave application from ${(conflict as any).start_date} to ${(conflict as any).end_date}.`);
    }

    const start = new Date(data.start_date);
    const end = new Date(data.end_date);
    const diffTime = Math.abs(end.getTime() - start.getTime());
    const totalDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;

    const year = new Date().getFullYear();
    const count = (db.prepare('SELECT COUNT(*) as count FROM leave_applications').get() as { count: number }).count + 1;
    const appNum = `LV/EMC/${year}/${String(count).padStart(3, '0')}`;
    const id = `lv-${crypto.randomUUID().slice(0, 8)}`;

    db.prepare(`
      INSERT INTO leave_applications (
        id, application_number, staff_id, staff_name, staff_number,
        docket_id, department_id, leave_type, start_date, end_date, total_days,
        handover_to_staff_id, handover_to_staff_name, reason, status,
        supervisor_id, supervisor_name
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'submitted', ?, ?)
    `).run(
      id, appNum, staff.id, staff.full_name, staff.staff_number,
      staff.docket_id, staff.department_id, data.leave_type, data.start_date, data.end_date, totalDays,
      data.handover_to_staff_id || null, data.handover_to_staff_name || null, data.reason,
      staff.supervisor_id || null, staff.supervisor_name || null
    );

    return db.prepare('SELECT * FROM leave_applications WHERE id = ?').get(id) as unknown as LeaveApplicationRecord;
  }

  public static processLeaveApplication(
    id: string,
    action: 'supervisor_recommend' | 'supervisor_reject' | 'hr_approve' | 'hr_reject' | 'approve' | 'reject',
    remarks: string,
    user: UserSession
  ): LeaveApplicationRecord {
    const db = getDb();
    const leave = db.prepare('SELECT * FROM leave_applications WHERE id = ?').get(id) as LeaveApplicationRecord | undefined;
    if (!leave) throw new Error('Leave application not found');

    // Rule: User cannot approve their own leave request (Separation of duties)
    if (leave.staff_id === user.id) {
      throw new Error('Separation of duties violation: You cannot review or approve your own leave application.');
    }

    if (action === 'supervisor_recommend') {
      db.prepare(`
        UPDATE leave_applications SET
          status = 'supervisor_recommended',
          supervisor_reviewed_at = datetime('now'),
          supervisor_remarks = ?,
          updated_at = datetime('now')
        WHERE id = ?
      `).run(remarks, id);
    } else if (action === 'supervisor_reject') {
      db.prepare(`
        UPDATE leave_applications SET
          status = 'supervisor_rejected',
          supervisor_reviewed_at = datetime('now'),
          supervisor_remarks = ?,
          updated_at = datetime('now')
        WHERE id = ?
      `).run(remarks, id);
    } else if (action === 'hr_approve' || (action as string) === 'approve') {
      db.prepare(`
        UPDATE leave_applications SET
          status = 'hr_approved',
          hr_reviewed_by = ?,
          hr_reviewed_at = datetime('now'),
          hr_remarks = ?,
          updated_at = datetime('now')
        WHERE id = ?
      `).run(user.full_name, remarks, id);

      // Update staff status to on_leave if current date is within leave period
      const today = new Date().toISOString().split('T')[0];
      if (today >= leave.start_date && today <= leave.end_date) {
        db.prepare("UPDATE staff_records SET employment_status = 'on_leave' WHERE id = ?").run(leave.staff_id);
      }
    } else if (action === 'hr_reject' || (action as string) === 'reject') {
      db.prepare(`
        UPDATE leave_applications SET
          status = 'hr_rejected',
          hr_reviewed_by = ?,
          hr_reviewed_at = datetime('now'),
          hr_remarks = ?,
          updated_at = datetime('now')
        WHERE id = ?
      `).run(user.full_name, remarks, id);
    }

    return db.prepare('SELECT * FROM leave_applications WHERE id = ?').get(id) as unknown as LeaveApplicationRecord;
  }

  public static getAttendanceLogs(filters?: { date?: string; docket_id?: string }): AttendanceLogRecord[] {
    const db = getDb();
    const date = filters?.date || new Date().toISOString().split('T')[0];
    let query = 'SELECT * FROM staff_attendance_logs WHERE log_date = ?';
    const params: any[] = [date];

    if (filters?.docket_id && filters.docket_id !== 'all') {
      query += ' AND docket_id = ?';
      params.push(filters.docket_id);
    }

    query += ' ORDER BY staff_name ASC';
    return db.prepare(query).all(...params) as unknown as AttendanceLogRecord[];
  }

  public static logAttendanceRecord(data: any, user: UserSession): AttendanceLogRecord {
    const db = getDb();
    const id = `att-${crypto.randomUUID().slice(0, 8)}`;
    const staff = HrService.getStaffById(data.staff_id);
    if (!staff) throw new Error('Staff record not found');

    db.prepare(`
      INSERT INTO staff_attendance_logs (
        id, staff_id, staff_number, staff_name, docket_id, duty_station,
        log_date, status, time_in, time_out, remarks, recorded_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, staff.id, staff.staff_number, staff.full_name, staff.docket_id, staff.duty_station,
      data.log_date || new Date().toISOString().split('T')[0], data.status || 'present',
      data.time_in || '08:00', data.time_out || null, data.remarks || null, user.full_name
    );

    return db.prepare('SELECT * FROM staff_attendance_logs WHERE id = ?').get(id) as unknown as AttendanceLogRecord;
  }

  // =========================================================================
  // PERFORMANCE APPRAISALS
  // =========================================================================

  public static getAppraisals(filters?: { staff_id?: string; docket_id?: string; cycle_year?: string }): PerformanceAppraisalRecord[] {
    const db = getDb();
    let query = 'SELECT * FROM performance_appraisals WHERE 1=1';
    const params: any[] = [];

    if (filters?.staff_id) {
      query += ' AND staff_id = ?';
      params.push(filters.staff_id);
    }
    if (filters?.docket_id && filters.docket_id !== 'all') {
      query += ' AND docket_id = ?';
      params.push(filters.docket_id);
    }
    if (filters?.cycle_year && filters.cycle_year !== 'all') {
      query += ' AND cycle_year = ?';
      params.push(filters.cycle_year);
    }

    query += ' ORDER BY created_at DESC';
    return db.prepare(query).all(...params) as unknown as PerformanceAppraisalRecord[];
  }

  public static submitAppraisal(data: any, user: UserSession): PerformanceAppraisalRecord {
    const db = getDb();
    const staff = HrService.getStaffById(data.staff_id);
    if (!staff) throw new Error('Staff member not found');

    const year = new Date().getFullYear();
    const count = (db.prepare('SELECT COUNT(*) as count FROM performance_appraisals').get() as { count: number }).count + 1;
    const appNum = `PAS/EMC/${year}/${String(count).padStart(3, '0')}`;
    const id = `pas-${crypto.randomUUID().slice(0, 8)}`;

    const objectivesStr = typeof data.key_objectives === 'string' ? data.key_objectives : JSON.stringify(data.key_objectives || []);

    db.prepare(`
      INSERT INTO performance_appraisals (
        id, appraisal_number, cycle_year, period, staff_id, staff_name, staff_number,
        docket_id, department_id, job_title, job_group, supervisor_id, supervisor_name,
        status, key_objectives, employee_self_score, staff_comments
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'submitted_by_staff', ?, ?, ?)
    `).run(
      id, appNum, data.cycle_year || 'FY 2024/2025', data.period || 'annual',
      staff.id, staff.full_name, staff.staff_number, staff.docket_id, staff.department_id,
      staff.job_title, staff.job_group, staff.supervisor_id || 'unassigned', staff.supervisor_name || 'Department Supervisor',
      objectivesStr, parseFloat(data.employee_self_score) || null, data.staff_comments || null
    );

    return db.prepare('SELECT * FROM performance_appraisals WHERE id = ?').get(id) as unknown as PerformanceAppraisalRecord;
  }

  public static reviewAppraisalBySupervisor(
    id: string,
    supervisorScore: number,
    supervisorComments: string,
    trainingNeeds: string,
    user: UserSession
  ): PerformanceAppraisalRecord {
    const db = getDb();
    const appraisal = db.prepare('SELECT * FROM performance_appraisals WHERE id = ?').get(id) as unknown as PerformanceAppraisalRecord | undefined;
    if (!appraisal) throw new Error('Appraisal record not found');

    // Rule: User cannot approve their own appraisal (Separation of duties)
    if (appraisal.staff_id === user.id) {
      throw new Error('Separation of duties violation: You cannot appraise your own performance.');
    }

    const self = appraisal.employee_self_score || supervisorScore;
    const agreed = Math.round(((self + supervisorScore) / 2) * 10) / 10;

    let grade = 'Good (60-79%)';
    if (agreed >= 90) grade = 'Excellent (101%+)';
    else if (agreed >= 80) grade = 'Very Good (80-100%)';
    else if (agreed >= 60) grade = 'Good (60-79%)';
    else if (agreed >= 40) grade = 'Fair (40-59%)';
    else grade = 'Poor (<40%)';

    db.prepare(`
      UPDATE performance_appraisals SET
        supervisor_score = ?,
        agreed_final_score = ?,
        performance_rating_grade = ?,
        supervisor_comments = ?,
        identified_training_needs = ?,
        status = 'supervisor_reviewed',
        updated_at = datetime('now')
      WHERE id = ?
    `).run(supervisorScore, agreed, grade, supervisorComments, trainingNeeds, id);

    return db.prepare('SELECT * FROM performance_appraisals WHERE id = ?').get(id) as unknown as PerformanceAppraisalRecord;
  }

  public static finalizeAppraisalByHr(id: string, cecmRemarks: string, user: UserSession): PerformanceAppraisalRecord {
    const db = getDb();
    db.prepare(`
      UPDATE performance_appraisals SET
        reviewer_cecm_comments = ?,
        status = 'hr_finalized',
        completed_at = datetime('now'),
        updated_at = datetime('now')
      WHERE id = ?
    `).run(cecmRemarks, id);

    return db.prepare('SELECT * FROM performance_appraisals WHERE id = ?').get(id) as unknown as PerformanceAppraisalRecord;
  }

  // =========================================================================
  // TRAINING & PROFESSIONAL DEVELOPMENT
  // =========================================================================

  public static getTrainingProgrammes(docketId?: string): TrainingProgrammeRecord[] {
    const db = getDb();
    let query = 'SELECT * FROM training_programmes WHERE 1=1';
    const params: any[] = [];
    if (docketId && docketId !== 'all') {
      query += ' AND (target_docket_id = ? OR target_docket_id IS NULL)';
      params.push(docketId);
    }
    query += ' ORDER BY start_date DESC';
    return db.prepare(query).all(...params) as unknown as TrainingProgrammeRecord[];
  }

  public static createTrainingProgramme(data: any, user: UserSession): TrainingProgrammeRecord {
    const db = getDb();
    const year = new Date().getFullYear();
    const count = (db.prepare('SELECT COUNT(*) as count FROM training_programmes').get() as { count: number }).count + 1;
    const code = `TRN/EMC/${year}/${String(count).padStart(3, '0')}`;
    const id = `trn-${crypto.randomUUID().slice(0, 8)}`;

    db.prepare(`
      INSERT INTO training_programmes (
        id, training_code, title, description, institution_provider,
        category, start_date, end_date, duration_days, target_docket_id,
        approved_budget_cost, linked_vote_head, status, participants_list, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'scheduled', ?, ?)
    `).run(
      id, code, data.title, data.description, data.institution_provider,
      data.category, data.start_date, data.end_date, parseInt(data.duration_days, 10) || 1,
      data.target_docket_id || null, parseFloat(data.approved_budget_cost) || 0,
      data.linked_vote_head || null, typeof data.participants_list === 'string' ? data.participants_list : JSON.stringify(data.participants_list || []),
      user.full_name
    );

    return db.prepare('SELECT * FROM training_programmes WHERE id = ?').get(id) as unknown as TrainingProgrammeRecord;
  }

  // =========================================================================
  // PAYROLL & RECONCILIATION (RESTRICTED)
  // =========================================================================

  public static getPayrollPeriods(): PayrollPeriodRecord[] {
    const db = getDb();
    return db.prepare('SELECT * FROM payroll_periods ORDER BY period_month DESC').all() as unknown as PayrollPeriodRecord[];
  }

  public static authorizePayrollPeriod(id: string, user: UserSession): PayrollPeriodRecord {
    const db = getDb();
    db.prepare(`
      UPDATE payroll_periods SET
        status = 'authorized',
        authorized_by = ?,
        authorized_at = datetime('now'),
        updated_at = datetime('now')
      WHERE id = ?
    `).run(user.full_name, id);

    return db.prepare('SELECT * FROM payroll_periods WHERE id = ?').get(id) as unknown as PayrollPeriodRecord;
  }

  // =========================================================================
  // DOCUMENTS
  // =========================================================================

  public static getDocumentsByStaff(staffId: string): StaffDocumentRecord[] {
    const db = getDb();
    return db.prepare('SELECT * FROM staff_documents WHERE staff_id = ? ORDER BY uploaded_at DESC').all(staffId) as unknown as StaffDocumentRecord[];
  }

  public static addStaffDocument(data: any, user: UserSession): StaffDocumentRecord {
    const db = getDb();
    const id = `doc-${crypto.randomUUID().slice(0, 8)}`;
    db.prepare(`
      INSERT INTO staff_documents (
        id, staff_id, document_title, document_type, document_reference,
        file_url, file_size_kb, uploaded_by, access_level
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, data.staff_id, data.document_title, data.document_type || 'other',
      data.document_reference || null, data.file_url || '/documents/sample.pdf',
      parseInt(data.file_size_kb, 10) || 100, user.full_name, data.access_level || 'confidential_hr'
    );

    return db.prepare('SELECT * FROM staff_documents WHERE id = ?').get(id) as unknown as StaffDocumentRecord;
  }

  // =========================================================================
  // SERVICE HISTORY & CAREER MOBILITY
  // =========================================================================

  public static getStaffServiceHistory(staffId: string, canViewConfidential = false): any[] {
    const db = getDb();
    let query = 'SELECT * FROM staff_service_history WHERE staff_id = ?';
    if (!canViewConfidential) {
      query += ' AND is_confidential = 0';
    }
    query += ' ORDER BY event_date DESC, created_at DESC';
    return db.prepare(query).all(staffId) as any[];
  }

  public static recordStaffServiceEvent(data: any, user: UserSession): any {
    const db = getDb();
    const id = `sh-${crypto.randomUUID().slice(0, 8)}`;
    const staff = db.prepare('SELECT staff_number, full_name, docket_id FROM staff_records WHERE id = ?').get(data.staff_id) as any;
    if (!staff) throw new Error('Staff record not found');

    db.prepare(`
      INSERT INTO staff_service_history (
        id, staff_id, staff_number, event_type, event_date, effective_date,
        title, description, previous_value, new_value, is_confidential,
        recorded_by, recorder_name, reference_letter_number
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      data.staff_id,
      staff.staff_number,
      data.event_type || 'appointment',
      data.event_date || new Date().toISOString().split('T')[0],
      data.effective_date || data.event_date || new Date().toISOString().split('T')[0],
      data.title,
      data.description || null,
      data.previous_value || null,
      data.new_value || null,
      data.is_confidential ? 1 : 0,
      user.id,
      user.full_name,
      data.reference_letter_number || null
    );

    return db.prepare('SELECT * FROM staff_service_history WHERE id = ?').get(id);
  }

  // =========================================================================
  // AUTHORITATIVE EMPLOYEE PAYMENT RECORDS
  // =========================================================================

  public static getEmployeePaymentRecords(filters: {
    payroll_period?: string;
    payment_status?: string;
    docket_id?: string;
    verification_status?: string;
    search?: string;
  }): any[] {
    const db = getDb();
    const conditions: string[] = ['1=1'];
    const params: any[] = [];

    if (filters.payroll_period && filters.payroll_period !== 'all') {
      conditions.push('p.payroll_period = ?');
      params.push(filters.payroll_period);
    }
    if (filters.payment_status && filters.payment_status !== 'all') {
      conditions.push('p.payment_status = ?');
      params.push(filters.payment_status);
    }
    if (filters.docket_id && filters.docket_id !== 'all') {
      conditions.push('p.docket_id = ?');
      params.push(filters.docket_id);
    }
    if (filters.verification_status && filters.verification_status !== 'all') {
      conditions.push('p.verification_status = ?');
      params.push(filters.verification_status);
    }
    if (filters.search && filters.search.trim()) {
      conditions.push('(p.employee_name LIKE ? OR p.staff_number LIKE ? OR p.payroll_reference LIKE ?)');
      const term = `%${filters.search.trim()}%`;
      params.push(term, term, term);
    }

    const query = `
      SELECT p.*, d.name as docket_name_resolved, d.abbreviation as docket_abbr
      FROM employee_payment_records p
      LEFT JOIN dockets d ON p.docket_id = d.id
      WHERE ${conditions.join(' AND ')}
      ORDER BY p.payment_date DESC, p.created_at DESC
    `;

    return db.prepare(query).all(...params) as any[];
  }

  public static recordEmployeePayment(data: any, user: UserSession): any {
    const db = getDb();
    const id = `pay-rec-${crypto.randomUUID().slice(0, 8)}`;

    const docket = db.prepare('SELECT name FROM dockets WHERE id = ?').get(data.docket_id) as any;
    const docketName = docket?.name || data.docket_name || 'County Department';

    db.prepare(`
      INSERT INTO employee_payment_records (
        id, staff_id, staff_number, employee_name, docket_id, docket_name,
        department_id, department_name, payroll_period, payroll_period_id,
        payment_status, payroll_reference, payment_method, bank_name,
        account_number_masked, net_amount, payment_date, verification_status,
        verified_by, verified_at, source, exceptions_flag
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      data.staff_id || null,
      data.staff_number.trim(),
      data.employee_name.trim(),
      data.docket_id,
      docketName,
      data.department_id || null,
      data.department_name || null,
      data.payroll_period,
      data.payroll_period_id || null,
      data.payment_status || 'pending',
      data.payroll_reference.trim(),
      data.payment_method || 'EFT',
      data.bank_name || null,
      data.account_number_masked || null,
      Number(data.net_amount) || 0,
      data.payment_date || new Date().toISOString().split('T')[0],
      data.verification_status || 'unverified',
      data.verification_status === 'verified' ? user.full_name : null,
      data.verification_status === 'verified' ? new Date().toISOString() : null,
      data.source || 'Authoritative County Payroll System',
      data.exceptions_flag || null
    );

    return db.prepare('SELECT * FROM employee_payment_records WHERE id = ?').get(id);
  }

  public static verifyEmployeePayment(id: string, user: UserSession, notes?: string): any {
    const db = getDb();
    const now = new Date().toISOString();
    db.prepare(`
      UPDATE employee_payment_records
      SET verification_status = 'verified',
          verified_by = ?,
          verified_at = ?,
          exceptions_flag = CASE WHEN ? IS NOT NULL THEN ? ELSE exceptions_flag END,
          updated_at = ?
      WHERE id = ?
    `).run(user.full_name, now, notes || null, notes || null, now, id);

    return db.prepare('SELECT * FROM employee_payment_records WHERE id = ?').get(id);
  }

  // =========================================================================
  // EXECUTIVE HR METRICS FOR GOVERNOR DASHBOARD & HR WORKSPACE
  // =========================================================================

  public static getHrExecutiveMetrics(): HrExecutiveMetrics {
    const db = getDb();

    // 1. Staff totals
    const totalStaff = (db.prepare('SELECT COUNT(*) as count FROM staff_records WHERE is_archived = 0').get() as { count: number }).count;
    const activeStaff = (db.prepare("SELECT COUNT(*) as count FROM staff_records WHERE is_archived = 0 AND employment_status = 'active'").get() as { count: number }).count;
    const staffOnLeave = (db.prepare("SELECT COUNT(*) as count FROM staff_records WHERE is_archived = 0 AND employment_status = 'on_leave'").get() as { count: number }).count;

    // 2. Establishment totals
    const estSum = db.prepare('SELECT SUM(approved_establishment) as approved, SUM(filled_positions) as filled, SUM(variance) as vacancies FROM staff_establishment').get() as any;
    const approvedEstablishment = estSum?.approved || 0;
    const filledPositions = estSum?.filled || 0;
    const vacantPositions = estSum?.vacancies || 0;
    const establishmentAbsorptionRate = approvedEstablishment > 0 ? Math.round((filledPositions / approvedEstablishment) * 1000) / 10 : 0;

    // 3. Staff by Employment Type
    const typeRows = db.prepare(`
      SELECT employment_type, COUNT(*) as count
      FROM staff_records
      WHERE is_archived = 0
      GROUP BY employment_type
    `).all() as { employment_type: string; count: number }[];

    const typeLabels: Record<string, string> = {
      permanent_pensionable: 'Permanent & Pensionable (P&P)',
      contractual: 'Contractual',
      casual: 'Casual Staff',
      intern_attache: 'Intern / Attaché',
      seconded: 'Seconded from National Govt'
    };

    const staffByEmploymentType = typeRows.map(r => ({
      type: r.employment_type,
      label: typeLabels[r.employment_type] || r.employment_type,
      count: r.count,
      percentage: totalStaff > 0 ? Math.round((r.count / totalStaff) * 100) : 0
    }));

    // 4. Staff by Docket
    const docketRows = db.prepare(`
      SELECT
        d.id as docket_id,
        d.name as docket_name,
        d.abbreviation,
        COUNT(s.id) as count
      FROM dockets d
      LEFT JOIN staff_records s ON s.docket_id = d.id AND s.is_archived = 0
      GROUP BY d.id
      ORDER BY count DESC
    `).all() as any[];

    const staffByDocket = docketRows.map(d => ({
      docketId: d.docket_id,
      docketName: d.docket_name,
      abbreviation: d.abbreviation,
      count: d.count,
      budgetPercentage: totalStaff > 0 ? Math.round((d.count / totalStaff) * 100) : 0
    }));

    // 5. Staff by Sub-County
    const subCountyRows = db.prepare(`
      SELECT sub_county, COUNT(*) as count
      FROM staff_records
      WHERE is_archived = 0
      GROUP BY sub_county
      ORDER BY count DESC
    `).all() as { sub_county: string; count: number }[];

    const staffBySubCounty = subCountyRows.map(s => ({
      subCounty: s.sub_county,
      count: s.count
    }));

    // 6. Upcoming Contract Expirations (< 90 days)
    const today = new Date().toISOString().split('T')[0];
    const in90Days = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

    const expirationRows = db.prepare(`
      SELECT s.id, s.staff_number, s.full_name, s.job_title, d.name as docket_name, s.contract_end_date
      FROM staff_records s
      LEFT JOIN dockets d ON s.docket_id = d.id
      WHERE s.is_archived = 0
        AND s.employment_type = 'contractual'
        AND s.contract_end_date IS NOT NULL
        AND s.contract_end_date >= ?
        AND s.contract_end_date <= ?
      ORDER BY s.contract_end_date ASC
    `).all(today, in90Days) as any[];

    const upcomingExpirations = expirationRows.map(r => {
      const diff = Math.ceil((new Date(r.contract_end_date).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24));
      return {
        id: r.id,
        staff_number: r.staff_number,
        full_name: r.full_name,
        job_title: r.job_title,
        docket_name: r.docket_name,
        contract_end_date: r.contract_end_date,
        days_remaining: diff
      };
    });

    // 7. Approaching Retirements (Age >= 59 years / within 12 months of 60)
    // Kenyan Public Service mandatory retirement age is 60 years
    const allStaffBirth = db.prepare(`
      SELECT s.id, s.staff_number, s.full_name, s.job_title, d.name as docket_name, s.date_of_birth
      FROM staff_records s
      LEFT JOIN dockets d ON s.docket_id = d.id
      WHERE s.is_archived = 0 AND s.date_of_birth IS NOT NULL
    `).all() as any[];

    const approachingRetirements: any[] = [];
    for (const st of allStaffBirth) {
      const birth = new Date(st.date_of_birth);
      const ageYears = (Date.now() - birth.getTime()) / (365.25 * 24 * 60 * 60 * 1000);
      if (ageYears >= 58.5) {
        approachingRetirements.push({
          id: st.id,
          staff_number: st.staff_number,
          full_name: st.full_name,
          job_title: st.job_title,
          docket_name: st.docket_name,
          date_of_birth: st.date_of_birth,
          age: Math.floor(ageYears)
        });
      }
    }

    // 8. Other Indicators
    const activeRecruitmentsCount = (db.prepare("SELECT COUNT(*) as count FROM recruitment_requisitions WHERE status NOT IN ('closed', 'cancelled')").get() as { count: number }).count;
    const activeTrainingCount = (db.prepare("SELECT COUNT(*) as count FROM training_programmes WHERE status IN ('scheduled', 'ongoing')").get() as { count: number }).count;
    const openLeaveApplicationsCount = (db.prepare("SELECT COUNT(*) as count FROM leave_applications WHERE status IN ('submitted', 'supervisor_recommended')").get() as { count: number }).count;

    // Appraisal completion rate
    const pasTotal = (db.prepare("SELECT COUNT(*) as count FROM performance_appraisals WHERE cycle_year = 'FY 2024/2025'").get() as { count: number }).count;
    const pasDone = (db.prepare("SELECT COUNT(*) as count FROM performance_appraisals WHERE cycle_year = 'FY 2024/2025' AND status = 'hr_finalized'").get() as { count: number }).count;
    const appraisalCompletionRate = pasTotal > 0 ? Math.round((pasDone / pasTotal) * 100) : 0;

    // Latest payroll cost
    const latestPayroll = db.prepare('SELECT total_gross_pay FROM payroll_periods ORDER BY period_month DESC LIMIT 1').get() as { total_gross_pay: number } | undefined;
    const monthlyPayrollTotalGross = latestPayroll?.total_gross_pay || 0;

    // Recent staff
    const recentStaff = db.prepare(`
      SELECT s.*, d.name as docket_name
      FROM staff_records s
      LEFT JOIN dockets d ON s.docket_id = d.id
      WHERE s.is_archived = 0
      ORDER BY s.created_at DESC
      LIMIT 5
    `).all() as unknown as StaffRecord[];

    return {
      totalStaff,
      activeStaff,
      staffOnLeave,
      approvedEstablishment,
      filledPositions,
      vacantPositions,
      establishmentAbsorptionRate,
      staffByEmploymentType,
      staffByDocket,
      staffBySubCounty,
      upcomingContractExpirationsCount: upcomingExpirations.length,
      upcomingRetirementsCount: approachingRetirements.length,
      activeRecruitmentsCount,
      appraisalCompletionRate,
      activeTrainingCount,
      monthlyPayrollTotalGross,
      openLeaveApplicationsCount,
      recentStaff,
      upcomingExpirations,
      approachingRetirements
    };
  }

  // =========================================================================
  // SECTION 13: GENERAL HR REQUESTS & EMPLOYEE SELF-SERVICE WORKFLOWS
  // =========================================================================

  /**
   * Submits a general HR service request (employment letters, record changes, transfers, etc.)
   */
  public static submitGeneralHrRequest(
    data: {
      staff_id?: string;
      staff_name?: string;
      docket_id?: string;
      department_id?: string;
      request_type: string;
      subject: string;
      description: string;
      urgency?: 'low' | 'normal' | 'high' | 'urgent';
      attachment_url?: string;
    },
    user: UserSession
  ): any {
    const db = getDb();
    const id = crypto.randomUUID();
    const year = new Date().getFullYear();
    const randomHex = crypto.randomBytes(2).toString('hex').toUpperCase();
    const requestNumber = `EMC/HR-REQ/${year}/${randomHex}`;

    // Resolve staff info if available
    let staffId = data.staff_id || user.id;
    let staffName = data.staff_name || user.full_name;
    let docketId = data.docket_id || user.docket_id || 'public-service-ict';
    let nationalId = user.national_id_or_payroll;

    const existingStaff = db.prepare(`
      SELECT id, full_name, docket_id, department_id, national_id
      FROM staff_records
      WHERE id = ? OR official_email = ? OR national_id = ?
    `).get(staffId, user.email, user.national_id_or_payroll) as any;

    if (existingStaff) {
      staffId = existingStaff.id;
      staffName = existingStaff.full_name;
      docketId = existingStaff.docket_id || docketId;
      nationalId = existingStaff.national_id || nationalId;
    }

    db.prepare(`
      INSERT INTO hr_requests (
        id, request_number, staff_id, staff_name, national_id, docket_id, department_id,
        request_type, subject, description, urgency, status, attachment_url,
        created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, datetime('now'), datetime('now'))
    `).run(
      id,
      requestNumber,
      staffId,
      staffName,
      nationalId,
      docketId,
      data.department_id || null,
      data.request_type,
      data.subject.trim(),
      data.description.trim(),
      data.urgency || 'normal',
      data.attachment_url || null,
      user.id
    );

    return db.prepare('SELECT * FROM hr_requests WHERE id = ?').get(id);
  }

  /**
   * Retrieves general HR requests with optional filters.
   */
  public static getGeneralHrRequests(filters?: {
    staff_id?: string;
    docket_id?: string;
    status?: string;
    request_type?: string;
  }): any[] {
    const db = getDb();
    let query = `
      SELECT r.*, d.name as docket_name, dept.name as department_name
      FROM hr_requests r
      LEFT JOIN dockets d ON r.docket_id = d.id
      LEFT JOIN departments dept ON r.department_id = dept.id
      WHERE 1=1
    `;
    const params: any[] = [];

    if (filters?.staff_id) {
      query += ` AND (r.staff_id = ? OR r.created_by = ?)`;
      params.push(filters.staff_id, filters.staff_id);
    }
    if (filters?.docket_id && filters.docket_id !== 'all') {
      query += ` AND r.docket_id = ?`;
      params.push(filters.docket_id);
    }
    if (filters?.status && filters.status !== 'all') {
      query += ` AND r.status = ?`;
      params.push(filters.status);
    }
    if (filters?.request_type && filters.request_type !== 'all') {
      query += ` AND r.request_type = ?`;
      params.push(filters.request_type);
    }

    query += ` ORDER BY r.created_at DESC`;
    return db.prepare(query).all(...params) as any[];
  }

  /**
   * Reviews, approves, or rejects general HR service requests.
   */
  public static processGeneralHrRequest(
    id: string,
    action: 'under_review' | 'approved' | 'rejected' | 'completed',
    remarks: string,
    reviewer: UserSession
  ): any {
    const db = getDb();
    const existing = db.prepare('SELECT * FROM hr_requests WHERE id = ?').get(id) as any;
    if (!existing) {
      throw new Error(`HR Request '${id}' not found.`);
    }

    db.prepare(`
      UPDATE hr_requests
      SET status = ?,
          reviewer_id = ?,
          reviewer_name = ?,
          decision_date = datetime('now'),
          remarks = ?,
          updated_at = datetime('now')
      WHERE id = ?
    `).run(
      action,
      reviewer.id,
      reviewer.full_name,
      remarks?.trim() || null,
      id
    );

    return db.prepare('SELECT * FROM hr_requests WHERE id = ?').get(id);
  }

  /**
   * Retrieves or builds the Employee Self-Service profile for an authenticated county employee.
   */
  public static getSelfServiceProfile(user: UserSession): any {
    const db = getDb();
    let staff = db.prepare(`
      SELECT s.*, d.name as docket_name, dept.name as department_name
      FROM staff_records s
      LEFT JOIN dockets d ON s.docket_id = d.id
      LEFT JOIN departments dept ON s.department_id = dept.id
      WHERE s.official_email = ? OR s.national_id = ? OR s.staff_number = ?
    `).get(user.email, user.national_id_or_payroll, user.national_id_or_payroll) as any;

    if (!staff) {
      // Fallback virtual employee profile based on UserSession
      staff = {
        id: user.id,
        staff_number: user.national_id_or_payroll || 'EMC/STAFF/AUTO',
        national_id: user.national_id_or_payroll || 'N/A',
        first_name: user.full_name.split(' ')[0] || user.full_name,
        last_name: user.full_name.split(' ').slice(1).join(' ') || '',
        full_name: user.full_name,
        gender: 'male',
        date_of_birth: '1985-01-01',
        official_email: user.email,
        phone_number: '+254 700 000 000',
        job_title: user.designation || 'County Public Officer',
        docket_id: user.docket_id || 'public-service-ict',
        docket_name: 'Public Service, Devolution, Administration & ICT',
        department_id: user.department_id || null,
        employment_type: 'permanent_pensionable',
        employment_status: 'active',
        job_group: 'Job Group N',
        duty_station: 'County Headquarters, Iten',
        sub_county: 'Keiyo North',
        ward: 'Iten Ward',
        date_of_appointment: '2023-01-01',
        is_archived: 0
      };
    }

    // Calculate actual leave days taken this year
    const approvedLeaves = db.prepare(`
      SELECT SUM(total_days) as used_days
      FROM leave_applications
      WHERE staff_id = ?
        AND status IN ('hr_approved', 'completed')
        AND strftime('%Y', start_date) = strftime('%Y', 'now')
    `).get(staff.id) as any;

    const annualEntitlement = 30;
    const daysUsed = approvedLeaves?.used_days || 0;
    const leaveBalance = Math.max(0, annualEntitlement - daysUsed);

    // Recent leave requests
    const leaves = db.prepare(`
      SELECT * FROM leave_applications
      WHERE staff_id = ?
      ORDER BY created_at DESC
      LIMIT 10
    `).all(staff.id) as any[];

    // Recent general HR requests
    const generalRequests = db.prepare(`
      SELECT * FROM hr_requests
      WHERE staff_id = ? OR created_by = ?
      ORDER BY created_at DESC
      LIMIT 10
    `).all(staff.id, user.id) as any[];

    return {
      staff,
      leaveSummary: {
        annualEntitlement,
        daysUsed,
        leaveBalance,
        sickLeaveAvailable: 15,
        compassionateLeaveAvailable: 10,
        maternityPaternityAvailable: 90
      },
      leaves,
      generalRequests
    };
  }

  // =========================================================================
  // SECTION 14: DUPLICATE EMPLOYEE DETECTION & PAYROLL RECONCILIATION
  // =========================================================================

  public static detectDuplicateEmployees() {
    const db = getDb();
    const staff = db.prepare(`
      SELECT s.id, s.staff_number, s.national_id, s.full_name, s.date_of_birth,
             s.official_email, s.phone_number, s.docket_id, s.job_title,
             s.employment_status, s.net_salary, s.gross_salary,
             d.name as docket_name
      FROM staff_records s
      LEFT JOIN dockets d ON s.docket_id = d.id
      WHERE s.is_archived = 0
      ORDER BY s.full_name ASC
    `).all() as any[];

    const groups: Array<{
      id: string;
      matchType: 'national_id' | 'staff_number' | 'phone_number' | 'official_email' | 'name_and_dob';
      matchValue: string;
      severity: 'critical' | 'high' | 'medium';
      records: any[];
    }> = [];

    const groupBy = (keyFn: (r: any) => string | null, matchType: any, severity: 'critical' | 'high' | 'medium') => {
      const map = new Map<string, any[]>();
      for (const r of staff) {
        const k = keyFn(r);
        if (!k) continue;
        if (!map.has(k)) map.set(k, []);
        map.get(k)!.push(r);
      }
      for (const [val, recs] of map.entries()) {
        if (recs.length > 1) {
          groups.push({
            id: `dup-${matchType}-${Buffer.from(val).toString('hex').slice(0, 8)}`,
            matchType,
            matchValue: val,
            severity,
            records: recs,
          });
        }
      }
    };

    groupBy(r => (r.national_id || '').trim().toUpperCase() || null, 'national_id', 'critical');
    groupBy(r => (r.staff_number || '').trim().toUpperCase() || null, 'staff_number', 'critical');
    groupBy(r => (r.phone_number || '').replace(/\s+/g, '') || null, 'phone_number', 'high');
    groupBy(r => (r.official_email || '').trim().toLowerCase() || null, 'official_email', 'high');
    groupBy(
      r => (r.full_name && r.date_of_birth ? `${r.full_name.trim().toLowerCase()}|${r.date_of_birth.trim()}` : null),
      'name_and_dob',
      'medium'
    );

    return {
      scannedAt: new Date().toISOString(),
      totalActiveStaffScanned: staff.length,
      duplicateGroupsCount: groups.length,
      criticalMatchesCount: groups.filter(g => g.severity === 'critical').length,
      groups,
    };
  }

  public static getPayrollReconciliationSummary() {
    const db = getDb();
    const activeStaffCount = (db.prepare(`SELECT COUNT(*) as c FROM staff_records WHERE is_archived = 0 AND employment_status IN ('active', 'on_leave')`).get() as any).c;
    const totalPayments = (db.prepare(`
      SELECT COUNT(*) as c,
             COALESCE(SUM(p.net_amount), 0) as totalNet,
             COALESCE(SUM(COALESCE(s.gross_salary, p.net_amount)), 0) as totalGross
      FROM employee_payment_records p
      LEFT JOIN staff_records s ON s.id = p.staff_id
    `).get() as any);
    const verifiedPayments = (db.prepare(`SELECT COUNT(*) as c, COALESCE(SUM(net_amount), 0) as totalNet FROM employee_payment_records WHERE verification_status = 'verified'`).get() as any);
    const unverifiedPayments = (db.prepare(`SELECT COUNT(*) as c, COALESCE(SUM(net_amount), 0) as totalNet FROM employee_payment_records WHERE verification_status != 'verified' OR verification_status IS NULL`).get() as any);
    const openExceptions = (db.prepare(`SELECT COUNT(*) as c, COALESCE(SUM(affected_amount), 0) as totalRisk FROM payroll_integrity_exceptions WHERE investigation_status NOT IN ('resolved', 'verified')`).get() as any);
    const duplicates = HrService.detectDuplicateEmployees();

    return {
      reconciledAt: new Date().toISOString(),
      activeStaffCount,
      totalPaymentRecords: totalPayments?.c || 0,
      totalGrossAmount: totalPayments?.totalGross || 0,
      totalNetAmount: totalPayments?.totalNet || 0,
      verifiedCount: verifiedPayments?.c || 0,
      verifiedNetAmount: verifiedPayments?.totalNet || 0,
      unverifiedCount: unverifiedPayments?.c || 0,
      unverifiedNetAmount: unverifiedPayments?.totalNet || 0,
      openIntegrityExceptions: openExceptions?.c || 0,
      openRiskAmount: openExceptions?.totalRisk || 0,
      duplicateGroupsCount: duplicates.duplicateGroupsCount,
    };
  }
}

