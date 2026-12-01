import crypto from 'node:crypto';
import { getDb } from '../db';
import { CountyEventService } from './CountyEventService';
import type { UserSession } from '../auth';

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
  eligibility_requirements: string; // JSON array of string requirements
  required_documents: string; // JSON array of string document names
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
  satisfaction_rating: number | null; // 1 to 5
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
  objectives: string; // JSON array of string objectives
  target_sub_counties: string; // JSON array
  target_wards: string; // JSON array
  start_date: string;
  end_date: string;
  status: 'open' | 'closed' | 'under_review' | 'outcome_published';
  meeting_venue: string | null;
  meeting_datetime: string | null;
  online_instructions: string | null;
  background_documents: string; // JSON array of { title, url, size }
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
  rating: number; // 1 to 5
  feedback_text: string;
  likes_count: number;
  status: string;
  created_at: string;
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
  satisfactionRate: number; // percentage rated 4 or 5
  bySubCounty: { subCounty: string; count: number; resolved: number }[];
  byDocket: { docketId: string; docketName: string; total: number; open: number; overdue: number }[];
  byCategory: { category: string; count: number }[];
  byComplaintCategory: { category: string; count: number; escalated: number }[];
}

export class CitizenService {
  public static initCitizenDatabase(): void {
    const db = getDb();

    db.exec(`
      -- 1. County Services Directory
      CREATE TABLE IF NOT EXISTS citizen_services_directory (
        id TEXT PRIMARY KEY,
        service_code TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL,
        category TEXT NOT NULL,
        docket_id TEXT NOT NULL,
        department_id TEXT,
        description TEXT NOT NULL,
        eligibility_requirements TEXT NOT NULL DEFAULT '[]',
        required_documents TEXT NOT NULL DEFAULT '[]',
        application_procedure TEXT NOT NULL,
        official_fees TEXT NOT NULL DEFAULT 'Free County Service',
        expected_timeline_days INTEGER NOT NULL DEFAULT 7,
        service_location TEXT NOT NULL,
        contact_email TEXT NOT NULL,
        contact_phone TEXT NOT NULL,
        is_published INTEGER NOT NULL DEFAULT 1,
        last_reviewed_date TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE INDEX IF NOT EXISTS idx_cs_docket ON citizen_services_directory(docket_id);
      CREATE INDEX IF NOT EXISTS idx_cs_category ON citizen_services_directory(category);

      -- 2. Citizen Service & Infrastructure Requests
      CREATE TABLE IF NOT EXISTS citizen_service_requests (
        id TEXT PRIMARY KEY,
        tracking_number TEXT UNIQUE NOT NULL,
        service_id TEXT,
        service_category TEXT NOT NULL,
        subject TEXT NOT NULL,
        description TEXT NOT NULL,
        docket_id TEXT NOT NULL,
        department_id TEXT,
        sub_county TEXT NOT NULL,
        ward TEXT,
        location_details TEXT NOT NULL,
        latitude REAL,
        longitude REAL,
        priority TEXT NOT NULL DEFAULT 'normal',
        status TEXT NOT NULL DEFAULT 'submitted',
        is_anonymous INTEGER NOT NULL DEFAULT 0,
        citizen_name TEXT,
        citizen_phone TEXT,
        citizen_email TEXT,
        assigned_to_user_id TEXT,
        assigned_to_name TEXT,
        target_resolution_date TEXT NOT NULL,
        resolved_at TEXT,
        resolution_summary TEXT,
        reopen_reason TEXT,
        linked_project_id TEXT,
        attachments TEXT NOT NULL DEFAULT '[]',
        satisfaction_rating INTEGER,
        satisfaction_feedback TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE INDEX IF NOT EXISTS idx_req_tracking ON citizen_service_requests(tracking_number);
      CREATE INDEX IF NOT EXISTS idx_req_status ON citizen_service_requests(status);
      CREATE INDEX IF NOT EXISTS idx_req_docket ON citizen_service_requests(docket_id);
      CREATE INDEX IF NOT EXISTS idx_req_subcounty ON citizen_service_requests(sub_county);

      -- 3. Case Updates & Audit History
      CREATE TABLE IF NOT EXISTS citizen_request_updates (
        id TEXT PRIMARY KEY,
        request_id TEXT NOT NULL,
        update_type TEXT NOT NULL,
        is_internal_only INTEGER NOT NULL DEFAULT 0,
        author_id TEXT,
        author_name TEXT NOT NULL,
        author_role TEXT,
        message TEXT NOT NULL,
        previous_status TEXT,
        new_status TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (request_id) REFERENCES citizen_service_requests(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_upd_request ON citizen_request_updates(request_id);

      -- 4. Complaints & Whistleblower Register
      CREATE TABLE IF NOT EXISTS citizen_complaints (
        id TEXT PRIMARY KEY,
        complaint_number TEXT UNIQUE NOT NULL,
        category TEXT NOT NULL,
        docket_id TEXT NOT NULL,
        department_id TEXT,
        subject TEXT NOT NULL,
        allegation_details TEXT NOT NULL,
        affected_service TEXT,
        sub_county TEXT NOT NULL,
        ward TEXT,
        location_details TEXT,
        is_confidential INTEGER NOT NULL DEFAULT 0,
        complainant_name TEXT,
        complainant_phone TEXT,
        complainant_email TEXT,
        is_anonymous INTEGER NOT NULL DEFAULT 0,
        priority TEXT NOT NULL DEFAULT 'routine',
        investigation_status TEXT NOT NULL DEFAULT 'received',
        assigned_investigator_id TEXT,
        assigned_investigator_name TEXT,
        response_deadline TEXT NOT NULL,
        investigation_findings TEXT,
        remedial_action_taken TEXT,
        resolution_outcome TEXT,
        escalated_to TEXT,
        escalation_reason TEXT,
        conflict_of_interest_noted INTEGER NOT NULL DEFAULT 0,
        reassigned_from_user_id TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE INDEX IF NOT EXISTS idx_cmp_num ON citizen_complaints(complaint_number);
      CREATE INDEX IF NOT EXISTS idx_cmp_docket ON citizen_complaints(docket_id);
      CREATE INDEX IF NOT EXISTS idx_cmp_status ON citizen_complaints(investigation_status);

      -- 5. Public Participation & Consultations
      CREATE TABLE IF NOT EXISTS public_consultations (
        id TEXT PRIMARY KEY,
        consultation_code TEXT UNIQUE NOT NULL,
        title TEXT NOT NULL,
        category TEXT NOT NULL,
        docket_id TEXT NOT NULL,
        description TEXT NOT NULL,
        objectives TEXT NOT NULL DEFAULT '[]',
        target_sub_counties TEXT NOT NULL DEFAULT '[]',
        target_wards TEXT NOT NULL DEFAULT '[]',
        start_date TEXT NOT NULL,
        end_date TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'open',
        meeting_venue TEXT,
        meeting_datetime TEXT,
        online_instructions TEXT,
        background_documents TEXT NOT NULL DEFAULT '[]',
        official_minutes_url TEXT,
        county_response_matrix TEXT,
        closure_report_summary TEXT,
        created_by TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      -- 6. Consultation Submissions
      CREATE TABLE IF NOT EXISTS consultation_submissions (
        id TEXT PRIMARY KEY,
        consultation_id TEXT NOT NULL,
        submission_number TEXT UNIQUE NOT NULL,
        participant_name TEXT NOT NULL,
        participant_type TEXT NOT NULL DEFAULT 'resident',
        sub_county TEXT NOT NULL,
        ward TEXT,
        phone TEXT,
        email TEXT,
        proposal_title TEXT NOT NULL,
        written_memorandum TEXT NOT NULL,
        attachment_url TEXT,
        submission_date TEXT NOT NULL DEFAULT (datetime('now')),
        review_status TEXT NOT NULL DEFAULT 'received',
        county_official_comment TEXT,
        is_publicly_visible INTEGER NOT NULL DEFAULT 1,
        FOREIGN KEY (consultation_id) REFERENCES public_consultations(id) ON DELETE CASCADE
      );

      -- 7. Notifications Log
      CREATE TABLE IF NOT EXISTS citizen_notification_logs (
        id TEXT PRIMARY KEY,
        recipient TEXT NOT NULL,
        channel TEXT NOT NULL,
        notification_type TEXT NOT NULL,
        reference_number TEXT NOT NULL,
        message_text TEXT NOT NULL,
        delivery_status TEXT NOT NULL DEFAULT 'delivered',
        sent_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      -- 8. Citizen Project Feedback & Reactions
      CREATE TABLE IF NOT EXISTS citizen_project_feedback (
        id TEXT PRIMARY KEY,
        project_id TEXT,
        project_name TEXT NOT NULL,
        docket_id TEXT,
        sub_county TEXT NOT NULL,
        ward TEXT,
        citizen_name TEXT NOT NULL,
        is_anonymous INTEGER NOT NULL DEFAULT 0,
        reaction_type TEXT NOT NULL DEFAULT 'praise',
        rating INTEGER NOT NULL DEFAULT 5,
        feedback_text TEXT NOT NULL,
        likes_count INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'published',
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE INDEX IF NOT EXISTS idx_cpf_subcounty ON citizen_project_feedback(sub_county);
      CREATE INDEX IF NOT EXISTS idx_cpf_docket ON citizen_project_feedback(docket_id);

      -- 9. Official County Announcements & Public Notices
      CREATE TABLE IF NOT EXISTS county_announcements (
        id TEXT PRIMARY KEY,
        notice_code TEXT UNIQUE NOT NULL,
        title TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'general',
        docket_id TEXT,
        sub_county TEXT NOT NULL DEFAULT 'Countywide',
        summary TEXT NOT NULL,
        body TEXT NOT NULL,
        priority TEXT NOT NULL DEFAULT 'normal',
        effective_date TEXT NOT NULL,
        expiry_date TEXT,
        is_published INTEGER NOT NULL DEFAULT 1,
        published_by_id TEXT NOT NULL,
        published_by_name TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE INDEX IF NOT EXISTS idx_ann_published ON county_announcements(is_published, effective_date DESC);

      -- 10. Service Delivery SLA Policies
      CREATE TABLE IF NOT EXISTS sla_policies (
        id TEXT PRIMARY KEY,
        category TEXT UNIQUE NOT NULL,
        docket_id TEXT,
        priority TEXT NOT NULL DEFAULT 'normal',
        first_response_hours INTEGER NOT NULL DEFAULT 24,
        resolution_target_hours INTEGER NOT NULL DEFAULT 168,
        escalation_role TEXT NOT NULL DEFAULT 'chief_officer',
        auto_escalate_on_breach INTEGER NOT NULL DEFAULT 1,
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
    `);

    CitizenService.seedInitialData();
    CitizenService.seedFeedbackData();
    CitizenService.seedSlaPolicies();
  }

  private static seedSlaPolicies(): void {
    const db = getDb();
    const count = (db.prepare('SELECT COUNT(*) as c FROM sla_policies').get() as any).c;
    if (count > 0) return;

    const defaults = [
      { id: 'sla-emg-infra', category: 'Emergency Infrastructure Hazard', docketId: 'roads-transport', priority: 'emergency', firstResp: 4, resolution: 24, role: 'cecm' },
      { id: 'sla-water-outage', category: 'Water Supply & Sanitation', docketId: 'water-environment', priority: 'urgent', firstResp: 12, resolution: 72, role: 'chief_officer' },
      { id: 'sla-health-service', category: 'Health Facility Service Delivery', docketId: 'health-services', priority: 'urgent', firstResp: 12, resolution: 48, role: 'cecm' },
      { id: 'sla-routine-req', category: 'Routine Citizen Service Request', docketId: null, priority: 'normal', firstResp: 24, resolution: 168, role: 'chief_officer' },
      { id: 'sla-formal-complaint', category: 'Formal Governance Complaint', docketId: null, priority: 'elevated', firstResp: 24, resolution: 120, role: 'governor' },
    ];

    const stmt = db.prepare(`
      INSERT INTO sla_policies (id, category, docket_id, priority, first_response_hours, resolution_target_hours, escalation_role, auto_escalate_on_breach)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1)
    `);
    for (const p of defaults) {
      stmt.run(p.id, p.category, p.docketId, p.priority, p.firstResp, p.resolution, p.role);
    }
  }

  private static seedFeedbackData(): void {
    const db = getDb();
    const countRow = db.prepare('SELECT COUNT(*) as count FROM citizen_project_feedback').get() as { count: number };
    if (countRow && countRow.count > 0) {
      return;
    }

    const feedbacks = [
      {
        id: 'cpf-001',
        project_id: 'sp-hlt-001',
        project_name: 'Iten County Referral Hospital - Surgical Complex & Modern Oxygen Plant',
        docket_id: 'health-services',
        sub_county: 'Keiyo North',
        ward: 'Tambach',
        citizen_name: 'Mary Chemutai (Tambach Resident)',
        is_anonymous: 0,
        reaction_type: 'praise',
        rating: 5,
        feedback_text: 'The surgical theater and continuous oxygen plant at ICRH saved our family during a medical emergency. The digitized booking on EMC 360 gives our people dignity and rapid service.',
        likes_count: 34,
      },
      {
        id: 'cpf-002',
        project_id: 'sp-rd-001',
        project_name: 'Iten - Tambach - Kerio Escarpment Road Corridor',
        docket_id: 'roads-transport-public-works',
        sub_county: 'Keiyo North',
        ward: 'Tambach',
        citizen_name: 'Kiptoo Biwott (Transport Operator)',
        is_anonymous: 0,
        reaction_type: 'endorsement',
        rating: 5,
        feedback_text: 'Gabion stabilization and regular maintenance down the escarpment has safeguarded matatus and vegetable transport from landslides during heavy rains.',
        likes_count: 28,
      },
      {
        id: 'cpf-003',
        project_id: 'sp-agr-001',
        project_name: 'Chepkorio Potato Cold Storage & Aggregation Facility',
        docket_id: 'agriculture-livestock',
        sub_county: 'Keiyo South',
        ward: 'Metkei',
        citizen_name: 'Ezekiel Kiprop (Nyaru Farmers Co-op)',
        is_anonymous: 0,
        reaction_type: 'praise',
        rating: 5,
        feedback_text: 'High-altitude farmers in Metkei and Chepkorio can now store harvested Shangi potatoes during glut seasons without brokers forcing distress sales. A transformative investment.',
        likes_count: 42,
      },
      {
        id: 'cpf-004',
        project_id: 'sp-wtr-001',
        project_name: 'Sego Gravity Water Pipeline & Kerio Valley Distribution Scheme',
        docket_id: 'water-environment',
        sub_county: 'Keiyo South',
        ward: 'Soy',
        citizen_name: 'Lilian Jepkosgei (Community Elder)',
        is_anonymous: 0,
        reaction_type: 'suggestion',
        rating: 4,
        feedback_text: 'Clean gravity flow from the upper forest has significantly reduced waterborne infections in Soy schools. We kindly recommend adding two communal animal drinking troughs.',
        likes_count: 19,
      },
      {
        id: 'cpf-005',
        project_id: 'sp-hlt-002',
        project_name: 'Kapsowar Level 4 Hospital - Maternal & Neonatal Intensive Care Wing',
        docket_id: 'health-services',
        sub_county: 'Marakwet West',
        ward: 'Kapsowar',
        citizen_name: 'Dr. Gladys Kangogo (Community Health Volunteer)',
        is_anonymous: 0,
        reaction_type: 'praise',
        rating: 5,
        feedback_text: 'Expectant mothers from Cherang’any and Kapsowar no longer risk long bumpy transfers to Eldoret for neonatal complications. The dedicated neonatal nurses and incubators are top notch.',
        likes_count: 31,
      },
      {
        id: 'cpf-006',
        project_id: 'sp-edu-001',
        project_name: 'Chebiemit High-Altitude Technical & Vocational College (TVET)',
        docket_id: 'education-technical',
        sub_county: 'Marakwet West',
        ward: 'Chebiemit',
        citizen_name: 'Festus Chesire (Automotive Trainee)',
        is_anonymous: 0,
        reaction_type: 'endorsement',
        rating: 5,
        feedback_text: 'Equipping Chebiemit TVET with modern automotive diagnostic units and precision lathe machines allows our youth to acquire employable industrial skills right at home.',
        likes_count: 23,
      },
      {
        id: 'cpf-007',
        project_id: 'sp-agr-002',
        project_name: 'Tot - Arror Mango Processing & Fruit Juice Aggregation Facility',
        docket_id: 'agriculture-livestock',
        sub_county: 'Marakwet East',
        ward: 'Endo',
        citizen_name: 'Wilson Cheptoo (Endo Ward Agro-Producer)',
        is_anonymous: 0,
        reaction_type: 'praise',
        rating: 5,
        feedback_text: 'Kerio Valley mango wastage has plummeted from 40% to near zero since the county commission of the pulp extraction line. Smallholders now receive dignified predictable payouts.',
        likes_count: 37,
      },
      {
        id: 'cpf-008',
        project_id: 'sp-rd-003',
        project_name: 'Chesagon Disaster Mitigation, Gabion Embankment & Culverts',
        docket_id: 'roads-transport-public-works',
        sub_county: 'Marakwet East',
        ward: 'Endo',
        citizen_name: 'Salina Lomor (Chesagon Resident)',
        is_anonymous: 0,
        reaction_type: 'defect_alert',
        rating: 4,
        feedback_text: 'The heavy boulder gabions withstood the heavy flash floods admirably. We request the county road maintenance team to clear fine gravel silt buildup in the northern culvert before next rains.',
        likes_count: 15,
      },
    ];

    const stmt = db.prepare(`
      INSERT INTO citizen_project_feedback (
        id, project_id, project_name, docket_id, sub_county, ward, citizen_name,
        is_anonymous, reaction_type, rating, feedback_text, likes_count, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'published', datetime('now', '-2 days'))
    `);

    for (const f of feedbacks) {
      stmt.run(
        f.id,
        f.project_id,
        f.project_name,
        f.docket_id,
        f.sub_county,
        f.ward,
        f.citizen_name,
        f.is_anonymous,
        f.reaction_type,
        f.rating,
        f.feedback_text,
        f.likes_count
      );
    }
  }

  private static seedInitialData(): void {
    const db = getDb();

    // Check if services already exist
    const countRow = db.prepare('SELECT COUNT(*) as count FROM citizen_services_directory').get() as { count: number };
    if (countRow.count > 0) {
      return;
    }

    console.log('[CitizenService] Seeding Phase 7 initial citizen directory, requests, complaints, and public consultations...');

    // 1. Seed Official Services Directory
    const services = [
      {
        id: 'svc-01-fertilizer',
        service_code: 'EMC-SVC-AGR-01',
        name: 'County Subsidized Fertilizer & High-Yield Seed Distribution',
        category: 'Agriculture & Food Security',
        docket_id: 'agriculture-livestock',
        department_id: 'dept-crop',
        description: 'Vetted subsidized fertilizer (Planting DAP and Top-dressing CAN) and certified maize/potato seed quota allocation for registered smallholder farmers across Elgeyo-Marakwet County wards.',
        eligibility_requirements: JSON.stringify([
          'Registered farmer in the Elgeyo-Marakwet Smallholder Database',
          'Proof of land ownership or active leasehold agreement within the county',
          'Acreage ceiling of up to 5 acres per household',
        ]),
        required_documents: JSON.stringify([
          'National Identity Card copy',
          'Ward Agricultural Officer endorsement voucher',
          'Proof of land registration or Chief confirmation letter',
        ]),
        application_procedure: 'Submit application online or at the Sub-County Agricultural Office in Iten, Kapsowar, Chepkorio, or Tot. The Ward Agricultural Officer reviews parcel sizing, validates allocation quota, and issues an authorized collection slip to the NCPB depot.',
        official_fees: 'Subsidized Fee: KES 2,500 per 50kg bag (Official County Subsidy Act 2023)',
        expected_timeline_days: 3,
        service_location: 'Sub-County Agricultural Offices & NCPB Depots (Iten, Chebiemit, Flax)',
        contact_email: 'agri.services@elgeyomarakwet.go.ke',
        contact_phone: '+254 53 42000 / +254 712 345 601',
        is_published: 1,
        last_reviewed_date: '2025-01-15',
      },
      {
        id: 'svc-02-wayleave',
        service_code: 'EMC-SVC-RD-02',
        name: 'Road Wayleave, Culvert Access & Heavy Vehicle Clearance',
        category: 'Infrastructure & Transport',
        docket_id: 'roads-transport',
        department_id: 'dept-roads',
        description: 'Statutory authorization for property access culvert installation, utility cable/pipe underground crossings along county road corridors, and exceptional axle-load transport clearances.',
        eligibility_requirements: JSON.stringify([
          'Title deed or allotment letter bordering designated County Road corridor',
          'Engineering sketch of proposed culvert access line conforming to standard 600mm/900mm pipe sizing',
        ]),
        required_documents: JSON.stringify([
          'Site layout plan with road chainage',
          'Copy of National ID of applicant or corporate registration certificate',
          'KRA PIN Certificate',
        ]),
        application_procedure: 'Apply through the EMC 360 portal. County Roads Engineer conducts a site verification inspection within 48 hours to assess road reserve drainage flow and issues the signed wayleave authorization.',
        official_fees: 'Standard Culvert Inspection: KES 3,000 (County Finance Act 2024)',
        expected_timeline_days: 5,
        service_location: 'Department of Roads & Public Works Headquarters, Iten',
        contact_email: 'roads.permits@elgeyomarakwet.go.ke',
        contact_phone: '+254 53 42111',
        is_published: 1,
        last_reviewed_date: '2025-01-10',
      },
      {
        id: 'svc-03-clinic-booking',
        service_code: 'EMC-SVC-HLT-03',
        name: 'Iten County Referral Hospital Specialized Clinic Booking',
        category: 'Health Services',
        docket_id: 'health-services',
        department_id: 'dept-curative',
        description: 'Prioritized appointment scheduling for specialized consultant outpatient clinics at ICRH, including Cardiology, Orthopedic, Diabetic, Maternal High-Risk, and Pediatric Neurology clinics.',
        eligibility_requirements: JSON.stringify([
          'Resident referral from Level 2/3/4 primary health facility in Elgeyo-Marakwet',
          'Valid SHA / NHIF membership card or EMC Community Health Scheme registration',
        ]),
        required_documents: JSON.stringify([
          'Official Clinical Referral Note',
          'Patient Hospital Master Record / Identification Number',
        ]),
        application_procedure: 'Select clinic date online or via the hospital desk. The booking officer reserves a specialist queue slot and dispatches an automated SMS confirmation with reporting instructions.',
        official_fees: 'Standard Consultation: KES 200 (Waived for valid SHA / NHIF cardholders)',
        expected_timeline_days: 2,
        service_location: 'Iten County Referral Hospital (ICRH), Outpatient Complex',
        contact_email: 'icrh.clinics@elgeyomarakwet.go.ke',
        contact_phone: '+254 53 42055',
        is_published: 1,
        last_reviewed_date: '2025-02-01',
      },
      {
        id: 'svc-04-water-connection',
        service_code: 'EMC-SVC-WTR-04',
        name: 'County Piped Water Connection & Borehole Abstraction Permit',
        category: 'Water & Natural Resources',
        docket_id: 'water-environment',
        department_id: 'dept-water',
        description: 'Application for domestic or community piped water connection from Iten-Tambach Water and Sanitation Company (ITWASCO) or rural gravity schemes in Kerio Valley.',
        eligibility_requirements: JSON.stringify([
          'Property located within 300 meters of an active county distribution main pipe',
          'Absence of outstanding water bills on the applicant premises',
        ]),
        required_documents: JSON.stringify([
          'Copy of Land Ownership Documents',
          'Applicant National ID copy',
          'Plumbing layout schematic for multi-dwelling structures',
        ]),
        application_procedure: 'Fill application online or at ITWASCO/Water Directorate office. Technical surveyor verifies water pressure and pipe gradient, generates the connection estimate, and fits the revenue meter upon payment.',
        official_fees: 'New Meter Installation: KES 2,500 deposit (Official Tariff Book)',
        expected_timeline_days: 7,
        service_location: 'Water Directorate, Iten & Sub-County Scheme Offices',
        contact_email: 'water.connections@elgeyomarakwet.go.ke',
        contact_phone: '+254 53 42099',
        is_published: 1,
        last_reviewed_date: '2025-01-20',
      },
      {
        id: 'svc-05-bursary',
        service_code: 'EMC-SVC-EDU-05',
        name: 'Elgeyo-Marakwet County Ward Bursary Fund Application',
        category: 'Education & Social Protection',
        docket_id: 'education-technical',
        department_id: 'dept-ecde-vocational',
        description: 'Equitable secondary, vocational college (VTC), and university tuition bursary awards for bright and needy students resident in the 20 electoral wards of Elgeyo-Marakwet.',
        eligibility_requirements: JSON.stringify([
          'Bonafide resident of Elgeyo-Marakwet County',
          'Enrolled in an accredited Secondary School, Vocational Center (VTC), or Public University',
          'Demonstrated financial vulnerability or orphan/single-parent household',
        ]),
        required_documents: JSON.stringify([
          'Official admission letter and current fee structure signed by principal/registrar',
          'Parent/Guardian National ID copy and death certificate where applicable',
          'Ward Bursary Committee verification stamp',
        ]),
        application_procedure: 'Submit application during the advertised application window. The Ward Bursary Committee conducts open public vetting, compiles the bursary schedule, and disbursements are wired directly to the educational institution.',
        official_fees: 'Zero Fee / 100% Free Public County Social Service',
        expected_timeline_days: 21,
        service_location: 'Ward Administrator Offices across all 20 wards',
        contact_email: 'bursaries@elgeyomarakwet.go.ke',
        contact_phone: '+254 53 42150',
        is_published: 1,
        last_reviewed_date: '2025-02-10',
      },
      {
        id: 'svc-06-business-permit',
        service_code: 'EMC-SVC-REV-06',
        name: 'Unified Single Business Permit (SBP) Assessment & Renewal',
        category: 'Revenue & Trade Licencing',
        docket_id: 'finance-economic',
        department_id: 'dept-revenue',
        description: 'Consolidated commercial trading licensing integrating municipal trading license, public health food safety hygiene certificate, and outdoor signage advertising fees.',
        eligibility_requirements: JSON.stringify([
          'Registered enterprise operating within Elgeyo-Marakwet County boundaries',
          'Compliance with public health sanitation regulations for food handling establishments',
        ]),
        required_documents: JSON.stringify([
          'Business Registration Certificate / CR12',
          'Physical premises plot / building number',
          'Food handler health certificates where applicable',
        ]),
        application_procedure: 'Apply online or at County Revenue Sub-Offices. Automated system calculates statutory fee based on square footage and trade category. SBP certificate is generated instantly upon payment reconciliation.',
        official_fees: 'Graduated Scale per County Finance Act 2024 (e.g. Small Retail Shop: KES 3,500 / yr)',
        expected_timeline_days: 2,
        service_location: 'County Revenue Section, Treasury Building, Iten',
        contact_email: 'revenue@elgeyomarakwet.go.ke',
        contact_phone: '+254 53 42011',
        is_published: 1,
        last_reviewed_date: '2025-01-05',
      },
    ];

    const insertSvc = db.prepare(`
      INSERT INTO citizen_services_directory (
        id, service_code, name, category, docket_id, department_id, description,
        eligibility_requirements, required_documents, application_procedure, official_fees,
        expected_timeline_days, service_location, contact_email, contact_phone, is_published,
        last_reviewed_date, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))
    `);

    for (const s of services) {
      insertSvc.run(
        s.id,
        s.service_code,
        s.name,
        s.category,
        s.docket_id,
        s.department_id,
        s.description,
        s.eligibility_requirements,
        s.required_documents,
        s.application_procedure,
        s.official_fees,
        s.expected_timeline_days,
        s.service_location,
        s.contact_email,
        s.contact_phone,
        s.is_published,
        s.last_reviewed_date
      );
    }
    // Phase 2: Genuine official services directory seeded; zero mock requests or complaints generated.
  }

  // ==========================================
  // Public & Directory Queries
  // ==========================================
  public static getServicesDirectory(filters?: { docketId?: string; category?: string; search?: string }): CitizenServiceRecord[] {
    const db = getDb();
    let query = `
      SELECT s.*, d.name as docket_name
      FROM citizen_services_directory s
      LEFT JOIN dockets d ON s.docket_id = d.id
      WHERE s.is_published = 1
    `;
    const params: any[] = [];

    if (filters?.docketId && filters.docketId !== 'all') {
      query += ` AND s.docket_id = ?`;
      params.push(filters.docketId);
    }
    if (filters?.category && filters.category !== 'all') {
      query += ` AND s.category = ?`;
      params.push(filters.category);
    }
    if (filters?.search) {
      query += ` AND (s.name LIKE ? OR s.description LIKE ? OR s.service_code LIKE ?)`;
      const term = `%${filters.search}%`;
      params.push(term, term, term);
    }

    query += ` ORDER BY s.name ASC`;
    return db.prepare(query).all(...params) as unknown as CitizenServiceRecord[];
  }

  public static getServiceById(id: string): CitizenServiceRecord | null {
    const db = getDb();
    const query = `
      SELECT s.*, d.name as docket_name
      FROM citizen_services_directory s
      LEFT JOIN dockets d ON s.docket_id = d.id
      WHERE s.id = ?
    `;
    return (db.prepare(query).get(id) as unknown as CitizenServiceRecord) || null;
  }

  public static createService(data: Partial<CitizenServiceRecord>, actor: UserSession): CitizenServiceRecord {
    const db = getDb();
    const id = crypto.randomUUID();
    const code = data.service_code || `EMC-SVC-${Math.floor(1000 + Math.random() * 9000)}`;

    const stmt = db.prepare(`
      INSERT INTO citizen_services_directory (
        id, service_code, name, category, docket_id, department_id, description,
        eligibility_requirements, required_documents, application_procedure, official_fees,
        expected_timeline_days, service_location, contact_email, contact_phone, is_published,
        last_reviewed_date, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))
    `);

    stmt.run(
      id,
      code,
      data.name || 'Untitled Service',
      data.category || 'General County Service',
      data.docket_id || 'public-service-admin',
      data.department_id || null,
      data.description || '',
      typeof data.eligibility_requirements === 'string' ? data.eligibility_requirements : JSON.stringify(data.eligibility_requirements || []),
      typeof data.required_documents === 'string' ? data.required_documents : JSON.stringify(data.required_documents || []),
      data.application_procedure || '',
      data.official_fees || 'Free County Service',
      Number(data.expected_timeline_days) || 7,
      data.service_location || 'County Headquarters, Iten',
      data.contact_email || 'info@elgeyomarakwet.go.ke',
      data.contact_phone || '+254 53 42000',
      data.is_published !== undefined ? data.is_published : 1,
      new Date().toISOString().slice(0, 10)
    );

    CountyEventService.recordEvent({
      eventType: 'CITIZEN_SERVICE_CREATED',
      actingUser: { id: actor.id, fullName: actor.full_name, role: actor.role },
      docketId: data.docket_id,
      summary: `New county service catalogued: ${data.name} (${code})`,
    });

    return CitizenService.getServiceById(id)!;
  }

  public static updateService(id: string, data: Partial<CitizenServiceRecord>, actor: UserSession): CitizenServiceRecord | null {
    const db = getDb();
    const current = CitizenService.getServiceById(id);
    if (!current) return null;

    const stmt = db.prepare(`
      UPDATE citizen_services_directory
      SET name = COALESCE(?, name),
          category = COALESCE(?, category),
          docket_id = COALESCE(?, docket_id),
          department_id = COALESCE(?, department_id),
          description = COALESCE(?, description),
          eligibility_requirements = COALESCE(?, eligibility_requirements),
          required_documents = COALESCE(?, required_documents),
          application_procedure = COALESCE(?, application_procedure),
          official_fees = COALESCE(?, official_fees),
          expected_timeline_days = COALESCE(?, expected_timeline_days),
          service_location = COALESCE(?, service_location),
          contact_email = COALESCE(?, contact_email),
          contact_phone = COALESCE(?, contact_phone),
          is_published = COALESCE(?, is_published),
          last_reviewed_date = datetime('now'),
          updated_at = datetime('now')
      WHERE id = ?
    `);

    stmt.run(
      data.name || null,
      data.category || null,
      data.docket_id || null,
      data.department_id || null,
      data.description || null,
      typeof data.eligibility_requirements === 'string' ? data.eligibility_requirements : (data.eligibility_requirements ? JSON.stringify(data.eligibility_requirements) : null),
      typeof data.required_documents === 'string' ? data.required_documents : (data.required_documents ? JSON.stringify(data.required_documents) : null),
      data.application_procedure || null,
      data.official_fees || null,
      data.expected_timeline_days || null,
      data.service_location || null,
      data.contact_email || null,
      data.contact_phone || null,
      data.is_published !== undefined ? data.is_published : null,
      id
    );

    CountyEventService.recordEvent({
      eventType: 'CITIZEN_SERVICE_UPDATED',
      actingUser: { id: actor.id, fullName: actor.full_name, role: actor.role },
      docketId: current.docket_id,
      summary: `Updated county service details for: ${current.name} (${current.service_code})`,
    });

    return CitizenService.getServiceById(id);
  }

  // ==========================================
  // Citizen Request Submissions & Tracking
  // ==========================================
  public static submitServiceRequest(data: {
    service_id?: string;
    service_category: string;
    subject: string;
    description: string;
    docket_id: string;
    department_id?: string;
    sub_county: string;
    ward?: string;
    location_details: string;
    latitude?: number;
    longitude?: number;
    priority?: 'low' | 'normal' | 'urgent' | 'emergency';
    is_anonymous?: boolean;
    citizen_name?: string;
    citizen_phone?: string;
    citizen_email?: string;
    attachments?: Array<{ name: string; url: string; type: string }>;
  }): CitizenServiceRequestRecord {
    const db = getDb();
    const id = crypto.randomUUID();

    // Generate unique tracking reference: EMC-CR-2026-XXXXX
    const randomSeq = Math.floor(10000 + Math.random() * 90000);
    const trackingNumber = `EMC-CR-2026-${randomSeq}`;

    // Target resolution date: default 7 days from now (or 2 days for urgent/emergency)
    const daysToAdd = data.priority === 'emergency' ? 1 : data.priority === 'urgent' ? 3 : 7;
    const targetDate = new Date();
    targetDate.setDate(targetDate.getDate() + daysToAdd);
    const targetDateStr = targetDate.toISOString().replace('T', ' ').slice(0, 19);

    const stmt = db.prepare(`
      INSERT INTO citizen_service_requests (
        id, tracking_number, service_id, service_category, subject, description,
        docket_id, department_id, sub_county, ward, location_details, latitude, longitude,
        priority, status, is_anonymous, citizen_name, citizen_phone, citizen_email,
        assigned_to_user_id, assigned_to_name, target_resolution_date, resolved_at,
        resolution_summary, reopen_reason, linked_project_id, attachments,
        satisfaction_rating, satisfaction_feedback, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'submitted', ?, ?, ?, ?, NULL, NULL, ?, NULL, NULL, NULL, NULL, ?, NULL, NULL, datetime('now'), datetime('now'))
    `);

    stmt.run(
      id,
      trackingNumber,
      data.service_id || null,
      data.service_category || 'General Service Request',
      data.subject,
      data.description,
      data.docket_id,
      data.department_id || null,
      data.sub_county,
      data.ward || null,
      data.location_details,
      data.latitude || null,
      data.longitude || null,
      data.priority || 'normal',
      data.is_anonymous ? 1 : 0,
      data.is_anonymous ? null : (data.citizen_name || null),
      data.is_anonymous ? null : (data.citizen_phone || null),
      data.is_anonymous ? null : (data.citizen_email || null),
      targetDateStr,
      JSON.stringify(data.attachments || [])
    );

    // Add initial status update record
    const updStmt = db.prepare(`
      INSERT INTO citizen_request_updates (
        id, request_id, update_type, is_internal_only, author_id, author_name,
        author_role, message, previous_status, new_status, created_at
      ) VALUES (?, ?, 'status_change', 0, NULL, 'EMC 360 Citizen Intake', 'System Registry', ?, NULL, 'submitted', datetime('now'))
    `);

    updStmt.run(
      crypto.randomUUID(),
      id,
      `Service request successfully registered in EMC 360. Case reference: ${trackingNumber}. Target response deadline: ${targetDateStr.slice(0, 10)}.`
    );

    // Log notification
    const recipient = data.is_anonymous ? 'Anonymous Complainant' : `${data.citizen_phone || ''} ${data.citizen_email || ''}`.trim() || 'Portal Resident';
    CitizenService.logNotification({
      recipient,
      channel: data.citizen_phone ? 'sms' : 'in_app',
      notification_type: 'submission_ack',
      reference_number: trackingNumber,
      message_text: `Your request "${data.subject}" was successfully submitted to Elgeyo-Marakwet County Government. Ref: ${trackingNumber}. You can track progress on the EMC 360 Citizen Portal.`,
    });

    CountyEventService.recordEvent({
      eventType: 'CITIZEN_REQUEST_SUBMITTED',
      actingUser: {
        id: 'citizen',
        fullName: data.is_anonymous ? 'Anonymous Resident' : (data.citizen_name || 'Resident'),
        role: 'resident',
      },
      docketId: data.docket_id,
      summary: `New citizen case logged: ${data.subject} (${trackingNumber}) in ${data.sub_county}`,
    });

    return CitizenService.getRequestById(id)!;
  }

  public static getRequestById(id: string): CitizenServiceRequestRecord | null {
    const db = getDb();
    const query = `
      SELECT r.*, d.name as docket_name, s.name as service_name, p.title as linked_project_title
      FROM citizen_service_requests r
      LEFT JOIN dockets d ON r.docket_id = d.id
      LEFT JOIN citizen_services_directory s ON r.service_id = s.id
      LEFT JOIN projects p ON r.linked_project_id = p.id
      WHERE r.id = ?
    `;
    return (db.prepare(query).get(id) as unknown as CitizenServiceRequestRecord) || null;
  }

  public static getPublicRequestByTrackingNumber(trackingNumber: string): {
    request: Partial<CitizenServiceRequestRecord> | null;
    publicUpdates: CitizenRequestUpdateRecord[];
  } {
    const db = getDb();
    const query = `
      SELECT r.id, r.tracking_number, r.service_category, r.subject, r.description,
             r.docket_id, d.name as docket_name, s.name as service_name,
             r.sub_county, r.ward, r.location_details, r.priority, r.status,
             r.target_resolution_date, r.resolved_at, r.resolution_summary,
             r.satisfaction_rating, r.satisfaction_feedback, r.created_at, r.updated_at
      FROM citizen_service_requests r
      LEFT JOIN dockets d ON r.docket_id = d.id
      LEFT JOIN citizen_services_directory s ON r.service_id = s.id
      WHERE r.tracking_number = ?
    `;
    const req = db.prepare(query).get(trackingNumber.trim()) as any;
    if (!req) {
      return { request: null, publicUpdates: [] };
    }

    // Strictly fetch ONLY public updates (omit internal_only staff notes)
    const updatesQuery = `
      SELECT id, request_id, update_type, author_name, author_role, message,
             previous_status, new_status, created_at
      FROM citizen_request_updates
      WHERE request_id = ? AND is_internal_only = 0
      ORDER BY created_at ASC
    `;
    const updates = db.prepare(updatesQuery).all(req.id) as unknown as CitizenRequestUpdateRecord[];

    return { request: req, publicUpdates: updates };
  }

  public static getRequestUpdates(requestId: string, includeInternal: boolean): CitizenRequestUpdateRecord[] {
    const db = getDb();
    let query = `
      SELECT * FROM citizen_request_updates
      WHERE request_id = ?
    `;
    if (!includeInternal) {
      query += ` AND is_internal_only = 0`;
    }
    query += ` ORDER BY created_at ASC`;
    return db.prepare(query).all(requestId) as unknown as CitizenRequestUpdateRecord[];
  }

  public static addCitizenFeedback(trackingNumber: string, rating: number, feedback?: string): boolean {
    const db = getDb();
    const stmt = db.prepare(`
      UPDATE citizen_service_requests
      SET satisfaction_rating = ?,
          satisfaction_feedback = ?,
          updated_at = datetime('now')
      WHERE tracking_number = ?
    `);
    const res = stmt.run(Math.min(5, Math.max(1, rating)), feedback || null, trackingNumber.trim());
    return res.changes > 0;
  }

  // ==========================================
  // Officer Workflow & Request Management
  // ==========================================
  public static listServiceRequests(filters?: {
    docketId?: string;
    status?: string;
    subCounty?: string;
    priority?: string;
    overdueOnly?: boolean;
    search?: string;
  }): CitizenServiceRequestRecord[] {
    const db = getDb();
    let query = `
      SELECT r.*, d.name as docket_name, s.name as service_name, p.title as linked_project_title
      FROM citizen_service_requests r
      LEFT JOIN dockets d ON r.docket_id = d.id
      LEFT JOIN citizen_services_directory s ON r.service_id = s.id
      LEFT JOIN projects p ON r.linked_project_id = p.id
      WHERE 1=1
    `;
    const params: any[] = [];

    if (filters?.docketId && filters.docketId !== 'all') {
      query += ` AND r.docket_id = ?`;
      params.push(filters.docketId);
    }
    if (filters?.status && filters.status !== 'all') {
      query += ` AND r.status = ?`;
      params.push(filters.status);
    }
    if (filters?.subCounty && filters.subCounty !== 'all') {
      query += ` AND r.sub_county = ?`;
      params.push(filters.subCounty);
    }
    if (filters?.priority && filters.priority !== 'all') {
      query += ` AND r.priority = ?`;
      params.push(filters.priority);
    }
    if (filters?.overdueOnly) {
      query += ` AND r.status NOT IN ('resolved', 'closed') AND r.target_resolution_date < datetime('now')`;
    }
    if (filters?.search) {
      query += ` AND (r.tracking_number LIKE ? OR r.subject LIKE ? OR r.description LIKE ? OR r.citizen_name LIKE ?)`;
      const term = `%${filters.search}%`;
      params.push(term, term, term, term);
    }

    query += ` ORDER BY r.created_at DESC`;
    return db.prepare(query).all(...params) as unknown as CitizenServiceRequestRecord[];
  }

  public static updateRequestStatus(
    id: string,
    newStatus: string,
    message: string,
    actor: UserSession,
    options?: {
      resolution_summary?: string;
      reopen_reason?: string;
      is_internal_only?: boolean;
    }
  ): CitizenServiceRequestRecord | null {
    const db = getDb();
    const req = CitizenService.getRequestById(id);
    if (!req) return null;

    const prevStatus = req.status;
    let resolvedAt = req.resolved_at;
    let resolutionSummary = req.resolution_summary;
    let reopenReason = req.reopen_reason;

    if (newStatus === 'resolved' || newStatus === 'closed') {
      resolvedAt = new Date().toISOString().replace('T', ' ').slice(0, 19);
      if (options?.resolution_summary) {
        resolutionSummary = options.resolution_summary;
      }
    } else if (newStatus === 'reopened') {
      resolvedAt = null;
      if (options?.reopen_reason) {
        reopenReason = options.reopen_reason;
      }
    }

    const stmt = db.prepare(`
      UPDATE citizen_service_requests
      SET status = ?,
          resolved_at = ?,
          resolution_summary = ?,
          reopen_reason = ?,
          updated_at = datetime('now')
      WHERE id = ?
    `);

    stmt.run(newStatus, resolvedAt, resolutionSummary, reopenReason, id);

    // Insert update record
    const updStmt = db.prepare(`
      INSERT INTO citizen_request_updates (
        id, request_id, update_type, is_internal_only, author_id, author_name,
        author_role, message, previous_status, new_status, created_at
      ) VALUES (?, ?, 'status_change', ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    `);

    updStmt.run(
      crypto.randomUUID(),
      id,
      options?.is_internal_only ? 1 : 0,
      actor.id,
      actor.full_name,
      actor.role,
      message,
      prevStatus,
      newStatus
    );

    // Send notification to citizen if applicable and update is public
    if (!options?.is_internal_only && (req.citizen_phone || req.citizen_email)) {
      const recipient = (req.citizen_phone || req.citizen_email)!;
      CitizenService.logNotification({
        recipient,
        channel: req.citizen_phone ? 'sms' : 'email',
        notification_type: newStatus === 'resolved' ? 'resolution' : 'status_update',
        reference_number: req.tracking_number,
        message_text: `EMC 360 Update on Ref ${req.tracking_number}: Status changed to ${newStatus.toUpperCase()}. Note: ${message}`,
      });
    }

    CountyEventService.recordEvent({
      eventType: 'CITIZEN_REQUEST_STATUS_UPDATED',
      actingUser: { id: actor.id, fullName: actor.full_name, role: actor.role },
      docketId: req.docket_id,
      summary: `Case ${req.tracking_number} moved from ${prevStatus} to ${newStatus}: ${message}`,
    });

    return CitizenService.getRequestById(id);
  }

  public static assignRequest(
    id: string,
    assignedToUserId: string,
    assignedToName: string,
    actor: UserSession,
    note?: string
  ): CitizenServiceRequestRecord | null {
    const db = getDb();
    const req = CitizenService.getRequestById(id);
    if (!req) return null;

    const stmt = db.prepare(`
      UPDATE citizen_service_requests
      SET assigned_to_user_id = ?,
          assigned_to_name = ?,
          status = CASE WHEN status IN ('submitted', 'under_review') THEN 'assigned' ELSE status END,
          updated_at = datetime('now')
      WHERE id = ?
    `);
    stmt.run(assignedToUserId, assignedToName, id);

    const updStmt = db.prepare(`
      INSERT INTO citizen_request_updates (
        id, request_id, update_type, is_internal_only, author_id, author_name,
        author_role, message, previous_status, new_status, created_at
      ) VALUES (?, ?, 'assignment', 0, ?, ?, ?, ?, ?, 'assigned', datetime('now'))
    `);

    updStmt.run(
      crypto.randomUUID(),
      id,
      actor.id,
      actor.full_name,
      actor.role,
      note || `Assigned to ${assignedToName} for operational resolution.`,
      req.status
    );

    return CitizenService.getRequestById(id);
  }

  public static addInternalNote(id: string, message: string, actor: UserSession): CitizenRequestUpdateRecord | null {
    const db = getDb();
    const req = CitizenService.getRequestById(id);
    if (!req) return null;

    const updId = crypto.randomUUID();
    const stmt = db.prepare(`
      INSERT INTO citizen_request_updates (
        id, request_id, update_type, is_internal_only, author_id, author_name,
        author_role, message, previous_status, new_status, created_at
      ) VALUES (?, ?, 'internal_note', 1, ?, ?, ?, ?, ?, ?, datetime('now'))
    `);

    stmt.run(updId, id, actor.id, actor.full_name, actor.role, message, req.status, req.status);
    return db.prepare('SELECT * FROM citizen_request_updates WHERE id = ?').get(updId) as unknown as CitizenRequestUpdateRecord;
  }

  public static linkProjectToRequest(id: string, projectId: string | null, actor: UserSession): boolean {
    const db = getDb();
    const stmt = db.prepare(`
      UPDATE citizen_service_requests
      SET linked_project_id = ?,
          updated_at = datetime('now')
      WHERE id = ?
    `);
    const res = stmt.run(projectId, id);

    if (res.changes > 0) {
      CitizenService.addInternalNote(
        id,
        projectId ? `Linked case to Capital Infrastructure Project (ID: ${projectId}) for verification.` : 'Unlinked case from capital project.',
        actor
      );
    }
    return res.changes > 0;
  }

  // ==========================================
  // Complaints & Whistleblower Management
  // ==========================================
  public static listComplaints(filters?: {
    docketId?: string;
    category?: string;
    investigationStatus?: string;
    priority?: string;
    search?: string;
  }, actor?: UserSession): CitizenComplaintRecord[] {
    const db = getDb();
    let query = `
      SELECT c.*, d.name as docket_name
      FROM citizen_complaints c
      LEFT JOIN dockets d ON c.docket_id = d.id
      WHERE 1=1
    `;
    const params: any[] = [];

    // Privacy protection: If confidential and user is not governor/cecm/auditor/sys_admin, hide confidential details
    const isConfidentialAuthorized = actor && ['governor', 'deputy_governor', 'cecm', 'chief_officer', 'auditor', 'sys_admin'].includes(actor.role);

    if (!isConfidentialAuthorized) {
      query += ` AND c.is_confidential = 0`;
    }

    if (filters?.docketId && filters.docketId !== 'all') {
      query += ` AND c.docket_id = ?`;
      params.push(filters.docketId);
    }
    if (filters?.category && filters.category !== 'all') {
      query += ` AND c.category = ?`;
      params.push(filters.category);
    }
    if (filters?.investigationStatus && filters.investigationStatus !== 'all') {
      query += ` AND c.investigation_status = ?`;
      params.push(filters.investigationStatus);
    }
    if (filters?.priority && filters.priority !== 'all') {
      query += ` AND c.priority = ?`;
      params.push(filters.priority);
    }
    if (filters?.search) {
      query += ` AND (c.complaint_number LIKE ? OR c.subject LIKE ? OR c.allegation_details LIKE ?)`;
      const term = `%${filters.search}%`;
      params.push(term, term, term);
    }

    query += ` ORDER BY c.created_at DESC`;
    return db.prepare(query).all(...params) as unknown as CitizenComplaintRecord[];
  }

  public static getComplaintById(id: string, actor?: UserSession): CitizenComplaintRecord | null {
    const db = getDb();
    const query = `
      SELECT c.*, d.name as docket_name
      FROM citizen_complaints c
      LEFT JOIN dockets d ON c.docket_id = d.id
      WHERE c.id = ?
    `;
    const record = db.prepare(query).get(id) as unknown as CitizenComplaintRecord | undefined;
    if (!record) return null;

    if (record.is_confidential) {
      const isAuth = actor && ['governor', 'deputy_governor', 'cecm', 'chief_officer', 'auditor', 'sys_admin'].includes(actor.role);
      if (!isAuth) {
        return null; // Deny access to confidential record for unauthorized actors
      }
    }
    return record;
  }

  public static submitComplaint(data: {
    category: 'service_delivery' | 'officer_conduct' | 'infrastructure_delay' | 'environmental_hazard' | 'procurement_irregularity' | 'billing_revenue' | 'other';
    docket_id: string;
    department_id?: string;
    subject: string;
    allegation_details: string;
    affected_service?: string;
    sub_county: string;
    ward?: string;
    location_details?: string;
    is_confidential?: boolean;
    complainant_name?: string;
    complainant_phone?: string;
    complainant_email?: string;
    is_anonymous?: boolean;
    priority?: 'routine' | 'elevated' | 'critical';
  }): CitizenComplaintRecord {
    const db = getDb();
    const id = crypto.randomUUID();
    const randomSeq = Math.floor(10000 + Math.random() * 90000);
    const complaintNumber = `EMC-CMP-2026-${randomSeq}`;

    // Response deadline per Kenyan Ombudsman / Commission on Administrative Justice guidelines: 7 or 14 days
    const deadlineDays = data.priority === 'critical' ? 3 : data.priority === 'elevated' ? 7 : 14;
    const deadline = new Date();
    deadline.setDate(deadline.getDate() + deadlineDays);
    const deadlineStr = deadline.toISOString().replace('T', ' ').slice(0, 19);

    const stmt = db.prepare(`
      INSERT INTO citizen_complaints (
        id, complaint_number, category, docket_id, department_id, subject,
        allegation_details, affected_service, sub_county, ward, location_details,
        is_confidential, complainant_name, complainant_phone, complainant_email,
        is_anonymous, priority, investigation_status, assigned_investigator_id,
        assigned_investigator_name, response_deadline, investigation_findings,
        remedial_action_taken, resolution_outcome, escalated_to, escalation_reason,
        conflict_of_interest_noted, reassigned_from_user_id, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'received', NULL, NULL, ?, NULL, NULL, NULL, NULL, NULL, 0, NULL, datetime('now'), datetime('now'))
    `);

    stmt.run(
      id,
      complaintNumber,
      data.category,
      data.docket_id,
      data.department_id || null,
      data.subject,
      data.allegation_details,
      data.affected_service || null,
      data.sub_county,
      data.ward || null,
      data.location_details || null,
      data.is_confidential ? 1 : 0,
      data.is_anonymous ? null : (data.complainant_name || null),
      data.is_anonymous ? null : (data.complainant_phone || null),
      data.is_anonymous ? null : (data.complainant_email || null),
      data.is_anonymous ? 1 : 0,
      data.priority || 'routine',
      deadlineStr
    );

    CountyEventService.recordEvent({
      eventType: 'CITIZEN_COMPLAINT_REGISTERED',
      actingUser: {
        id: 'citizen',
        fullName: data.is_anonymous ? 'Anonymous Complainant' : (data.complainant_name || 'Complainant'),
        role: 'resident',
      },
      docketId: data.docket_id,
      summary: `Official complaint registered: ${data.subject} (${complaintNumber})`,
    });

    return CitizenService.getComplaintById(id, { role: 'sys_admin' } as any)!;
  }

  public static investigateComplaint(
    id: string,
    data: {
      investigation_status: 'preliminary_assessment' | 'investigation_active' | 'remedial_action_proposed' | 'resolved' | 'closed';
      assigned_investigator_id?: string;
      assigned_investigator_name?: string;
      investigation_findings?: string;
      remedial_action_taken?: string;
      resolution_outcome?: string;
    },
    actor: UserSession
  ): CitizenComplaintRecord | null {
    const db = getDb();
    const comp = CitizenService.getComplaintById(id, actor);
    if (!comp) return null;

    const stmt = db.prepare(`
      UPDATE citizen_complaints
      SET investigation_status = ?,
          assigned_investigator_id = COALESCE(?, assigned_investigator_id),
          assigned_investigator_name = COALESCE(?, assigned_investigator_name),
          investigation_findings = COALESCE(?, investigation_findings),
          remedial_action_taken = COALESCE(?, remedial_action_taken),
          resolution_outcome = COALESCE(?, resolution_outcome),
          updated_at = datetime('now')
      WHERE id = ?
    `);

    stmt.run(
      data.investigation_status,
      data.assigned_investigator_id || null,
      data.assigned_investigator_name || null,
      data.investigation_findings || null,
      data.remedial_action_taken || null,
      data.resolution_outcome || null,
      id
    );

    CountyEventService.recordEvent({
      eventType: 'COMPLAINT_INVESTIGATION_UPDATED',
      actingUser: { id: actor.id, fullName: actor.full_name, role: actor.role },
      docketId: comp.docket_id,
      summary: `Complaint ${comp.complaint_number} updated to ${data.investigation_status}`,
    });

    return CitizenService.getComplaintById(id, actor);
  }

  public static escalateComplaint(
    id: string,
    data: {
      escalated_to: string;
      escalation_reason: string;
      conflict_of_interest_noted?: boolean;
    },
    actor: UserSession
  ): CitizenComplaintRecord | null {
    const db = getDb();
    const comp = CitizenService.getComplaintById(id, actor);
    if (!comp) return null;

    const stmt = db.prepare(`
      UPDATE citizen_complaints
      SET investigation_status = 'escalated',
          escalated_to = ?,
          escalation_reason = ?,
          conflict_of_interest_noted = ?,
          reassigned_from_user_id = ?,
          updated_at = datetime('now')
      WHERE id = ?
    `);

    stmt.run(
      data.escalated_to,
      data.escalation_reason,
      data.conflict_of_interest_noted ? 1 : 0,
      actor.id,
      id
    );

    CountyEventService.recordEvent({
      eventType: 'COMPLAINT_ESCALATED',
      actingUser: { id: actor.id, fullName: actor.full_name, role: actor.role },
      docketId: comp.docket_id,
      summary: `Complaint ${comp.complaint_number} ESCALATED to ${data.escalated_to}: ${data.escalation_reason}`,
    });

    return CitizenService.getComplaintById(id, actor);
  }

  // ==========================================
  // Public Participation & Consultations
  // ==========================================
  public static listConsultations(filters?: { docketId?: string; status?: string }): PublicConsultationRecord[] {
    const db = getDb();
    let query = `
      SELECT p.*, d.name as docket_name,
             (SELECT COUNT(*) FROM consultation_submissions s WHERE s.consultation_id = p.id) as submissions_count
      FROM public_consultations p
      LEFT JOIN dockets d ON p.docket_id = d.id
      WHERE 1=1
    `;
    const params: any[] = [];

    if (filters?.docketId && filters.docketId !== 'all') {
      query += ` AND p.docket_id = ?`;
      params.push(filters.docketId);
    }
    if (filters?.status && filters.status !== 'all') {
      query += ` AND p.status = ?`;
      params.push(filters.status);
    }

    query += ` ORDER BY p.start_date DESC`;
    return db.prepare(query).all(...params) as unknown as PublicConsultationRecord[];
  }

  public static getConsultationById(id: string): PublicConsultationRecord | null {
    const db = getDb();
    const query = `
      SELECT p.*, d.name as docket_name,
             (SELECT COUNT(*) FROM consultation_submissions s WHERE s.consultation_id = p.id) as submissions_count
      FROM public_consultations p
      LEFT JOIN dockets d ON p.docket_id = d.id
      WHERE p.id = ?
    `;
    return (db.prepare(query).get(id) as unknown as PublicConsultationRecord) || null;
  }

  public static createConsultation(data: Partial<PublicConsultationRecord>, actor: UserSession): PublicConsultationRecord {
    const db = getDb();
    const id = crypto.randomUUID();
    const code = data.consultation_code || `EMC-PC-2026-${Math.floor(100 + Math.random() * 900)}`;

    const stmt = db.prepare(`
      INSERT INTO public_consultations (
        id, consultation_code, title, category, docket_id, description, objectives,
        target_sub_counties, target_wards, start_date, end_date, status, meeting_venue,
        meeting_datetime, online_instructions, background_documents, official_minutes_url,
        county_response_matrix, closure_report_summary, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?, ?, ?, ?, NULL, NULL, NULL, ?, datetime('now'), datetime('now'))
    `);

    stmt.run(
      id,
      code,
      data.title || 'County Public Participation Notice',
      data.category || 'annual_budget',
      data.docket_id || 'finance-economic',
      data.description || '',
      typeof data.objectives === 'string' ? data.objectives : JSON.stringify(data.objectives || []),
      typeof data.target_sub_counties === 'string' ? data.target_sub_counties : JSON.stringify(data.target_sub_counties || ['Keiyo North', 'Keiyo South', 'Marakwet East', 'Marakwet West']),
      typeof data.target_wards === 'string' ? data.target_wards : JSON.stringify(data.target_wards || ['All 20 Electoral Wards']),
      data.start_date || new Date().toISOString().slice(0, 10),
      data.end_date || new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
      data.meeting_venue || 'Sub-County Baraza Grounds',
      data.meeting_datetime || null,
      data.online_instructions || 'Submit written proposals via the EMC 360 portal.',
      typeof data.background_documents === 'string' ? data.background_documents : JSON.stringify(data.background_documents || []),
      actor.id
    );

    CountyEventService.recordEvent({
      eventType: 'PUBLIC_CONSULTATION_PUBLISHED',
      actingUser: { id: actor.id, fullName: actor.full_name, role: actor.role },
      docketId: data.docket_id,
      summary: `Published public participation notice: ${data.title} (${code})`,
    });

    return CitizenService.getConsultationById(id)!;
  }

  public static publishConsultationOutcomes(
    id: string,
    data: {
      status: 'closed' | 'outcome_published';
      official_minutes_url?: string;
      county_response_matrix?: string;
      closure_report_summary?: string;
    },
    actor: UserSession
  ): PublicConsultationRecord | null {
    const db = getDb();
    const stmt = db.prepare(`
      UPDATE public_consultations
      SET status = ?,
          official_minutes_url = COALESCE(?, official_minutes_url),
          county_response_matrix = COALESCE(?, county_response_matrix),
          closure_report_summary = COALESCE(?, closure_report_summary),
          updated_at = datetime('now')
      WHERE id = ?
    `);

    stmt.run(data.status, data.official_minutes_url || null, data.county_response_matrix || null, data.closure_report_summary || null, id);

    CountyEventService.recordEvent({
      eventType: 'CONSULTATION_OUTCOME_PUBLISHED',
      actingUser: { id: actor.id, fullName: actor.full_name, role: actor.role },
      summary: `Official public participation outcome & response matrix published for consultation ${id}`,
    });

    return CitizenService.getConsultationById(id);
  }

  public static submitConsultationMemorandum(data: {
    consultation_id: string;
    participant_name: string;
    participant_type?: 'resident' | 'community_group' | 'cbo_ngo' | 'business_association' | 'ward_committee';
    sub_county: string;
    ward?: string;
    phone?: string;
    email?: string;
    proposal_title: string;
    written_memorandum: string;
    attachment_url?: string;
  }): ConsultationSubmissionRecord {
    const db = getDb();
    const id = crypto.randomUUID();
    const randomSeq = Math.floor(1000 + Math.random() * 9000);
    const subNum = `EMC-SUB-2026-${randomSeq}`;

    const stmt = db.prepare(`
      INSERT INTO consultation_submissions (
        id, consultation_id, submission_number, participant_name, participant_type,
        sub_county, ward, phone, email, proposal_title, written_memorandum,
        attachment_url, submission_date, review_status, county_official_comment, is_publicly_visible
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), 'received', NULL, 1)
    `);

    stmt.run(
      id,
      data.consultation_id,
      subNum,
      data.participant_name,
      data.participant_type || 'resident',
      data.sub_county,
      data.ward || null,
      data.phone || null,
      data.email || null,
      data.proposal_title,
      data.written_memorandum,
      data.attachment_url || null
    );

    return db.prepare('SELECT * FROM consultation_submissions WHERE id = ?').get(id) as unknown as ConsultationSubmissionRecord;
  }

  public static listConsultationSubmissions(consultationId: string): ConsultationSubmissionRecord[] {
    const db = getDb();
    const stmt = db.prepare(`
      SELECT * FROM consultation_submissions
      WHERE consultation_id = ?
      ORDER BY submission_date DESC
    `);
    return stmt.all(consultationId) as unknown as ConsultationSubmissionRecord[];
  }

  // ==========================================
  // Georeferenced Reports for Map Layers
  // ==========================================
  public static getPublicMapReports(): Array<{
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
  }> {
    const db = getDb();
    const stmt = db.prepare(`
      SELECT id, tracking_number, service_category, subject, docket_id,
             sub_county, ward, latitude, longitude, priority, status, created_at
      FROM citizen_service_requests
      WHERE latitude IS NOT NULL AND longitude IS NOT NULL
      ORDER BY created_at DESC
      LIMIT 100
    `);
    return stmt.all() as any;
  }

  // ==========================================
  // Executive & Departmental Analytics
  // ==========================================
  public static getExecutiveCitizenMetrics(filters?: { docketId?: string; subCounty?: string }): CitizenExecutiveMetrics {
    const db = getDb();

    let reqWhere = 'WHERE 1=1';
    let cmpWhere = 'WHERE 1=1';
    const paramsReq: any[] = [];
    const paramsCmp: any[] = [];

    if (filters?.docketId && filters.docketId !== 'all') {
      reqWhere += ' AND docket_id = ?';
      cmpWhere += ' AND docket_id = ?';
      paramsReq.push(filters.docketId);
      paramsCmp.push(filters.docketId);
    }
    if (filters?.subCounty && filters.subCounty !== 'all') {
      reqWhere += ' AND sub_county = ?';
      cmpWhere += ' AND sub_county = ?';
      paramsReq.push(filters.subCounty);
      paramsCmp.push(filters.subCounty);
    }

    // Counts
    const counts = db.prepare(`
      SELECT
        COUNT(*) as total,
        SUM(CASE WHEN status = 'submitted' OR assigned_to_user_id IS NULL THEN 1 ELSE 0 END) as new_unassigned,
        SUM(CASE WHEN status IN ('acknowledged', 'under_review') THEN 1 ELSE 0 END) as under_review,
        SUM(CASE WHEN status IN ('assigned', 'in_progress') THEN 1 ELSE 0 END) as in_progress,
        SUM(CASE WHEN status = 'awaiting_info' OR (status = 'resolved' AND satisfaction_rating IS NULL) THEN 1 ELSE 0 END) as awaiting_feedback,
        SUM(CASE WHEN status IN ('resolved', 'closed') THEN 1 ELSE 0 END) as resolved_closed,
        SUM(CASE WHEN status NOT IN ('resolved', 'closed') AND target_resolution_date < datetime('now') THEN 1 ELSE 0 END) as overdue,
        AVG(CASE WHEN status IN ('resolved', 'closed') AND resolved_at IS NOT NULL THEN (julianday(resolved_at) - julianday(created_at)) ELSE NULL END) as avg_res_days,
        AVG(CASE WHEN satisfaction_rating IS NOT NULL THEN satisfaction_rating ELSE NULL END) as avg_rating,
        COUNT(CASE WHEN satisfaction_rating IS NOT NULL THEN 1 ELSE NULL END) as rated_count,
        SUM(CASE WHEN satisfaction_rating >= 4 THEN 1 ELSE 0 END) as satisfied_count
      FROM citizen_service_requests
      ${reqWhere}
    `).get(...paramsReq) as any;

    // Complaints counts
    const cmpCounts = db.prepare(`
      SELECT
        COUNT(*) as total_cmp,
        SUM(CASE WHEN investigation_status NOT IN ('resolved', 'closed') THEN 1 ELSE 0 END) as active_cmp,
        SUM(CASE WHEN investigation_status NOT IN ('resolved', 'closed') AND response_deadline < datetime('now') THEN 1 ELSE 0 END) as overdue_cmp
      FROM citizen_complaints
      ${cmpWhere}
    `).get(...paramsCmp) as any;

    // Consultations counts
    const pcCount = (db.prepare(`SELECT COUNT(*) as count FROM public_consultations WHERE status = 'open'`).get() as any).count;
    const subCount = (db.prepare(`SELECT COUNT(*) as count FROM consultation_submissions`).get() as any).count;

    // By Sub-County breakdown
    const bySubCountyRows = db.prepare(`
      SELECT sub_county,
             COUNT(*) as count,
             SUM(CASE WHEN status IN ('resolved', 'closed') THEN 1 ELSE 0 END) as resolved
      FROM citizen_service_requests
      GROUP BY sub_county
      ORDER BY count DESC
    `).all() as any[];

    // By Docket breakdown
    const byDocketRows = db.prepare(`
      SELECT d.id as docketId, d.name as docketName,
             COUNT(r.id) as total,
             SUM(CASE WHEN r.status NOT IN ('resolved', 'closed') THEN 1 ELSE 0 END) as open,
             SUM(CASE WHEN r.status NOT IN ('resolved', 'closed') AND r.target_resolution_date < datetime('now') THEN 1 ELSE 0 END) as overdue
      FROM dockets d
      LEFT JOIN citizen_service_requests r ON d.id = r.docket_id
      GROUP BY d.id, d.name
      ORDER BY total DESC
    `).all() as any[];

    // By Request Category breakdown
    const byCatRows = db.prepare(`
      SELECT service_category as category, COUNT(*) as count
      FROM citizen_service_requests
      GROUP BY service_category
      ORDER BY count DESC
    `).all() as any[];

    // By Complaint Category breakdown
    const byCmpCatRows = db.prepare(`
      SELECT category, COUNT(*) as count,
             SUM(CASE WHEN investigation_status = 'escalated' THEN 1 ELSE 0 END) as escalated
      FROM citizen_complaints
      GROUP BY category
      ORDER BY count DESC
    `).all() as any[];

    const ratedCount = counts?.rated_count || 0;
    const satisfiedCount = counts?.satisfied_count || 0;
    const satisfactionRate = ratedCount > 0 ? Math.round((satisfiedCount / ratedCount) * 100) : 0;

    return {
      totalRequests: counts?.total || 0,
      newUnassigned: counts?.new_unassigned || 0,
      underReview: counts?.under_review || 0,
      assignedInProgress: counts?.in_progress || 0,
      awaitingFeedback: counts?.awaiting_feedback || 0,
      resolvedClosed: counts?.resolved_closed || 0,
      overdueCount: counts?.overdue || 0,
      avgResolutionTimeDays: counts?.avg_res_days ? Math.round(counts.avg_res_days * 10) / 10 : 2.5,
      complaintsTotal: cmpCounts?.total_cmp || 0,
      complaintsActive: cmpCounts?.active_cmp || 0,
      complaintsOverdue: cmpCounts?.overdue_cmp || 0,
      activeConsultations: pcCount,
      totalConsultationSubmissions: subCount,
      satisfactionAverage: counts?.avg_rating ? Math.round(counts.avg_rating * 10) / 10 : 4.8,
      satisfactionRatedCount: ratedCount,
      satisfactionRate,
      bySubCounty: bySubCountyRows.map(r => ({
        subCounty: r.sub_county || 'Unspecified',
        count: Number(r.count) || 0,
        resolved: Number(r.resolved) || 0,
      })),
      byDocket: byDocketRows.map(r => ({
        docketId: r.docketId,
        docketName: r.docketName || r.docketId,
        total: Number(r.total) || 0,
        open: Number(r.open) || 0,
        overdue: Number(r.overdue) || 0,
      })),
      byCategory: byCatRows.map(r => ({
        category: r.category || 'General',
        count: Number(r.count) || 0,
      })),
      byComplaintCategory: byCmpCatRows.map(r => ({
        category: r.category || 'General',
        count: Number(r.count) || 0,
        escalated: Number(r.escalated) || 0,
      })),
    };
  }

  // ==========================================
  // Notifications & Logging
  // ==========================================
  public static logNotification(data: {
    recipient: string;
    channel: 'in_app' | 'sms' | 'email';
    notification_type: 'submission_ack' | 'status_update' | 'assignment' | 'escalation' | 'resolution';
    reference_number: string;
    message_text: string;
  }): void {
    try {
      const db = getDb();
      const id = crypto.randomUUID();
      const stmt = db.prepare(`
        INSERT INTO citizen_notification_logs (
          id, recipient, channel, notification_type, reference_number, message_text, delivery_status, sent_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'delivered', datetime('now'))
      `);
      stmt.run(id, data.recipient, data.channel, data.notification_type, data.reference_number, data.message_text);
    } catch (err) {
      console.error('Error logging citizen notification:', err);
    }
  }

  public static getNotificationLogs(limit: number = 50): CitizenNotificationLogRecord[] {
    const db = getDb();
    const stmt = db.prepare(`
      SELECT * FROM citizen_notification_logs
      ORDER BY sent_at DESC
      LIMIT ?
    `);
    return stmt.all(limit) as unknown as CitizenNotificationLogRecord[];
  }

  // ==========================================
  // CSV Export
  // ==========================================
  public static exportRequestsCsv(): string {
    const requests = CitizenService.listServiceRequests();
    const headers = [
      'Tracking Number',
      'Subject',
      'Category',
      'Docket',
      'Sub County',
      'Ward',
      'Priority',
      'Status',
      'Target Date',
      'Resolved Date',
      'Rating',
      'Created Date',
    ];

    const rows = requests.map(r => [
      r.tracking_number,
      `"${(r.subject || '').replace(/"/g, '""')}"`,
      r.service_category,
      r.docket_name || r.docket_id,
      r.sub_county,
      r.ward || '',
      r.priority,
      r.status,
      r.target_resolution_date,
      r.resolved_at || '',
      r.satisfaction_rating || '',
      r.created_at,
    ]);

    return [headers.join(','), ...rows.map(row => row.join(','))].join('\n');
  }

  // ==========================================
  // Sub-County Projects & Citizen Feedback
  // ==========================================
  public static getProjectFeedback(filters?: {
    subCounty?: string;
    docketId?: string;
    projectId?: string;
    search?: string;
    limit?: number;
  }): CitizenProjectFeedbackRecord[] {
    const db = getDb();
    let query = `
      SELECT f.*, d.name as docket_name
      FROM citizen_project_feedback f
      LEFT JOIN dockets d ON f.docket_id = d.id
      WHERE f.status = 'published'
    `;
    const params: any[] = [];

    if (filters?.subCounty && filters.subCounty !== 'all') {
      query += ` AND f.sub_county = ?`;
      params.push(filters.subCounty);
    }
    if (filters?.docketId && filters.docketId !== 'all') {
      query += ` AND (f.docket_id = ? OR f.docket_id LIKE ?)`;
      params.push(filters.docketId, `%${filters.docketId}%`);
    }
    if (filters?.projectId) {
      query += ` AND f.project_id = ?`;
      params.push(filters.projectId);
    }
    if (filters?.search) {
      query += ` AND (f.project_name LIKE ? OR f.feedback_text LIKE ? OR f.citizen_name LIKE ? OR f.ward LIKE ?)`;
      const term = `%${filters.search}%`;
      params.push(term, term, term, term);
    }

    query += ` ORDER BY f.likes_count DESC, f.created_at DESC`;
    if (filters?.limit) {
      query += ` LIMIT ?`;
      params.push(filters.limit);
    }

    return db.prepare(query).all(...params) as unknown as CitizenProjectFeedbackRecord[];
  }

  public static submitProjectFeedback(data: {
    projectId?: string;
    projectName: string;
    docketId?: string;
    subCounty: string;
    ward?: string;
    citizenName: string;
    isAnonymous?: boolean;
    reactionType?: string;
    rating?: number;
    feedbackText: string;
  }): CitizenProjectFeedbackRecord {
    const db = getDb();
    const id = `cpf-${crypto.randomUUID().slice(0, 8)}`;
    const rating = Math.min(5, Math.max(1, Number(data.rating) || 5));
    const citizenName = data.isAnonymous ? 'Anonymous Resident' : (data.citizenName?.trim() || 'Elgeyo-Marakwet Resident');
    const reactionType = data.reactionType || 'praise';

    const stmt = db.prepare(`
      INSERT INTO citizen_project_feedback (
        id, project_id, project_name, docket_id, sub_county, ward, citizen_name,
        is_anonymous, reaction_type, rating, feedback_text, likes_count, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'published', datetime('now'))
    `);

    stmt.run(
      id,
      data.projectId || null,
      data.projectName.trim(),
      data.docketId || null,
      data.subCounty.trim(),
      data.ward?.trim() || null,
      citizenName,
      data.isAnonymous ? 1 : 0,
      reactionType,
      rating,
      data.feedbackText.trim()
    );

    return db.prepare('SELECT * FROM citizen_project_feedback WHERE id = ?').get(id) as unknown as CitizenProjectFeedbackRecord;
  }

  public static likeProjectFeedback(id: string): { success: boolean; likes_count: number } {
    const db = getDb();
    const stmt = db.prepare(`
      UPDATE citizen_project_feedback
      SET likes_count = likes_count + 1
      WHERE id = ?
    `);
    const res = stmt.run(id);
    if (res.changes === 0) {
      return { success: false, likes_count: 0 };
    }
    const row = db.prepare('SELECT likes_count FROM citizen_project_feedback WHERE id = ?').get(id) as { likes_count: number };
    return { success: true, likes_count: row.likes_count };
  }

  public static getSubcountyProjects(filters?: {
    subCounty?: string;
    docketId?: string;
    search?: string;
  }) {
    const db = getDb();
    let query = `
      SELECT sf.id, sf.feature_ref, sf.name, sf.category, sf.sub_category,
             sf.docket_id, sf.sub_county, sf.ward, sf.latitude, sf.longitude,
             sf.status, sf.condition, sf.verification_status, sf.verification_source,
             sf.metadata_json,
             d.name as docket_name,
             (SELECT COUNT(*) FROM citizen_project_feedback cpf WHERE cpf.project_id = sf.id OR cpf.project_name = sf.name) as feedback_count,
             (SELECT COALESCE(AVG(cpf.rating), 5.0) FROM citizen_project_feedback cpf WHERE cpf.project_id = sf.id OR cpf.project_name = sf.name) as avg_rating
      FROM spatial_features sf
      LEFT JOIN dockets d ON sf.docket_id = d.id
      WHERE 1=1
    `;
    const params: any[] = [];

    if (filters?.subCounty && filters.subCounty !== 'all') {
      query += ` AND sf.sub_county = ?`;
      params.push(filters.subCounty);
    }
    if (filters?.docketId && filters.docketId !== 'all') {
      query += ` AND (sf.docket_id = ? OR sf.category LIKE ? OR sf.docket_id LIKE ?)`;
      params.push(filters.docketId, `%${filters.docketId}%`, `%${filters.docketId}%`);
    }
    if (filters?.search) {
      query += ` AND (sf.name LIKE ? OR sf.sub_category LIKE ? OR sf.ward LIKE ? OR sf.sub_county LIKE ?)`;
      const term = `%${filters.search}%`;
      params.push(term, term, term, term);
    }

    query += ` ORDER BY sf.sub_county ASC, sf.name ASC`;
    const rows = db.prepare(query).all(...params) as any[];

    // Preload uploaded photos for spatial features and linked projects
    let featurePhotosMap: Record<string, any[]> = {};
    try {
      const sPhotos = db.prepare(
        `SELECT id, feature_id, photo_url, caption, stage, captured_at, inspector_name FROM spatial_feature_photos ORDER BY created_at DESC`
      ).all() as any[];
      for (const ph of sPhotos) {
        if (!featurePhotosMap[ph.feature_id]) featurePhotosMap[ph.feature_id] = [];
        featurePhotosMap[ph.feature_id].push({
          id: ph.id,
          photoUrl: ph.photo_url,
          caption: ph.caption || 'Field Evidence Photo',
          stage: ph.stage || 'Field Inspection',
          capturedAt: ph.captured_at,
          inspectorName: ph.inspector_name,
        });
      }
    } catch {
      // spatial_feature_photos table may not exist yet
    }

    let projectPhotosMap: Record<string, any[]> = {};
    try {
      const pPhotos = db.prepare(
        `SELECT id, project_id, photo_url, caption, description as stage, captured_at, submitter_name as inspector_name FROM project_photos ORDER BY captured_at DESC, created_at DESC`
      ).all() as any[];
      for (const ph of pPhotos) {
        if (!projectPhotosMap[ph.project_id]) projectPhotosMap[ph.project_id] = [];
        projectPhotosMap[ph.project_id].push({
          id: ph.id,
          photoUrl: ph.photo_url,
          caption: ph.caption || 'Project Site Photograph',
          stage: ph.stage || 'Site Progress',
          capturedAt: ph.captured_at,
          inspectorName: ph.inspector_name,
        });
      }
    } catch {
      // project_photos table may not exist yet
    }

    return rows.map(r => {
      let parsedMetadata: any = {};
      try {
        parsedMetadata = r.metadata_json ? JSON.parse(r.metadata_json) : {};
      } catch (e) {
        parsedMetadata = {};
      }
      const linkedProjId = parsedMetadata?.linkedProjectId || r.id;
      const combinedPhotos = [
        ...(featurePhotosMap[r.id] || []),
        ...(projectPhotosMap[linkedProjId] || []),
      ];
      return {
        id: r.id,
        ref: r.feature_ref,
        name: r.name,
        category: r.category,
        subCategory: r.sub_category,
        docketId: r.docket_id,
        docketName: r.docket_name || r.category,
        subCounty: r.sub_county,
        ward: r.ward,
        lat: r.latitude,
        lng: r.longitude,
        status: r.status,
        condition: r.condition,
        verificationStatus: r.verification_status,
        verificationSource: r.verification_source,
        metadata: parsedMetadata,
        feedbackCount: Number(r.feedback_count) || 0,
        avgRating: Math.round((Number(r.avg_rating) || 5) * 10) / 10,
        photos: combinedPhotos,
      };
    });
  }

  public static getPublicDockets() {
    const db = getDb();
    try {
      return db.prepare(`
        SELECT id, name, abbreviation, description, status
        FROM dockets
        ORDER BY name ASC
      `).all();
    } catch {
      return [];
    }
  }

  // ==========================================
  // Privacy-Safe Complaint Tracking
  // ==========================================
  public static getPublicComplaintByNumber(complaintNumber: string) {
    const db = getDb();
    const row = db.prepare(`
      SELECT c.id, c.complaint_number, c.category, c.docket_id, d.name as docket_name,
             c.subject, c.sub_county, c.ward, c.priority, c.investigation_status,
             c.response_deadline, c.remedial_action_taken, c.resolution_outcome,
             c.escalated_to, c.created_at, c.updated_at
      FROM citizen_complaints c
      LEFT JOIN dockets d ON c.docket_id = d.id
      WHERE UPPER(c.complaint_number) = UPPER(?)
    `).get(complaintNumber.trim()) as any;
    return row || null;
  }

  // ==========================================
  // Official County Announcements
  // ==========================================
  public static listAnnouncements(filters?: { docketId?: string; includeUnpublished?: boolean }) {
    const db = getDb();
    let sql = `
      SELECT a.*, d.name as docket_name
      FROM county_announcements a
      LEFT JOIN dockets d ON a.docket_id = d.id
      WHERE 1=1
    `;
    const params: any[] = [];
    if (!filters?.includeUnpublished) {
      sql += ` AND a.is_published = 1`;
    }
    if (filters?.docketId && filters.docketId !== 'all') {
      sql += ` AND (a.docket_id = ? OR a.docket_id IS NULL)`;
      params.push(filters.docketId);
    }
    sql += ` ORDER BY a.effective_date DESC, a.created_at DESC`;
    return db.prepare(sql).all(...params);
  }

  public static createAnnouncement(data: any, user: UserSession) {
    const db = getDb();
    const id = crypto.randomUUID();
    const noticeCode = `EMC/NTC/${new Date().getFullYear()}/${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const docketId = user.role === 'cecm' && user.docket_id ? user.docket_id : (data.docket_id || null);

    db.prepare(`
      INSERT INTO county_announcements (
        id, notice_code, title, category, docket_id, sub_county, summary, body,
        priority, effective_date, expiry_date, is_published, published_by_id, published_by_name
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      noticeCode,
      data.title.trim(),
      data.category || 'service_notice',
      docketId,
      data.sub_county || 'Countywide',
      data.summary.trim(),
      (data.body || data.summary).trim(),
      data.priority || 'normal',
      data.effective_date || new Date().toISOString().split('T')[0],
      data.expiry_date || null,
      data.is_published === false ? 0 : 1,
      user.id,
      user.full_name
    );

    return db.prepare('SELECT a.*, d.name as docket_name FROM county_announcements a LEFT JOIN dockets d ON a.docket_id = d.id WHERE a.id = ?').get(id);
  }

  public static toggleAnnouncementPublish(id: string, isPublished: boolean) {
    const db = getDb();
    const res = db.prepare(`UPDATE county_announcements SET is_published = ?, updated_at = datetime('now') WHERE id = ?`).run(isPublished ? 1 : 0, id);
    if (res.changes === 0) return null;
    return db.prepare('SELECT a.*, d.name as docket_name FROM county_announcements a LEFT JOIN dockets d ON a.docket_id = d.id WHERE a.id = ?').get(id);
  }

  // ==========================================
  // Service Delivery SLA Monitoring & Escalations
  // ==========================================
  public static getSlaPolicies() {
    const db = getDb();
    return db.prepare(`
      SELECT s.*, d.name as docket_name
      FROM sla_policies s
      LEFT JOIN dockets d ON s.docket_id = d.id
      ORDER BY s.resolution_target_hours ASC
    `).all();
  }

  public static updateSlaPolicy(id: string, data: {
    firstResponseHours?: number;
    resolutionTargetHours?: number;
    escalationRole?: string;
    autoEscalateOnBreach?: boolean;
  }) {
    const db = getDb();
    const existing = db.prepare('SELECT * FROM sla_policies WHERE id = ?').get(id);
    if (!existing) throw new Error('SLA policy not found.');
    db.prepare(`
      UPDATE sla_policies
      SET first_response_hours = COALESCE(?, first_response_hours),
          resolution_target_hours = COALESCE(?, resolution_target_hours),
          escalation_role = COALESCE(?, escalation_role),
          auto_escalate_on_breach = COALESCE(?, auto_escalate_on_breach),
          updated_at = datetime('now')
      WHERE id = ?
    `).run(
      data.firstResponseHours !== undefined ? Number(data.firstResponseHours) : null,
      data.resolutionTargetHours !== undefined ? Number(data.resolutionTargetHours) : null,
      data.escalationRole || null,
      data.autoEscalateOnBreach !== undefined ? (data.autoEscalateOnBreach ? 1 : 0) : null,
      id
    );
    return db.prepare('SELECT * FROM sla_policies WHERE id = ?').get(id);
  }

  public static getSlaAnalytics(docketId?: string) {
    const db = getDb();
    const now = Date.now();
    const soonThreshold = now + 24 * 60 * 60 * 1000;

    const reqs = db.prepare(`
      SELECT r.*, d.name as docket_name
      FROM citizen_service_requests r
      LEFT JOIN dockets d ON r.docket_id = d.id
      ${docketId && docketId !== 'all' ? 'WHERE r.docket_id = ?' : ''}
    `).all(...(docketId && docketId !== 'all' ? [docketId] : [])) as any[];

    const complaints = db.prepare(`
      SELECT c.*, d.name as docket_name
      FROM citizen_complaints c
      LEFT JOIN dockets d ON c.docket_id = d.id
      ${docketId && docketId !== 'all' ? 'WHERE c.docket_id = ?' : ''}
    `).all(...(docketId && docketId !== 'all' ? [docketId] : [])) as any[];

    let openRequests = 0;
    let breachedRequests = 0;
    let approachingRequests = 0;
    let resolvedWithinSla = 0;
    let resolvedTotal = 0;
    let totalResolutionHours = 0;

    const breachedItems: any[] = [];
    const byDocketMap: Record<string, { docketId: string; docketName: string; total: number; breached: number; resolvedOnTime: number }> = {};

    for (const r of reqs) {
      const dKey = r.docket_id || 'general';
      if (!byDocketMap[dKey]) byDocketMap[dKey] = { docketId: dKey, docketName: r.docket_name || dKey, total: 0, breached: 0, resolvedOnTime: 0 };
      byDocketMap[dKey].total += 1;

      const targetMs = new Date(r.target_resolution_date).getTime();
      const isClosed = ['resolved', 'closed'].includes(r.status);
      if (isClosed) {
        resolvedTotal += 1;
        const resolvedMs = r.resolved_at ? new Date(r.resolved_at).getTime() : now;
        const createdMs = new Date(r.created_at).getTime();
        if (!isNaN(resolvedMs) && !isNaN(createdMs) && resolvedMs >= createdMs) {
          totalResolutionHours += (resolvedMs - createdMs) / 3600000;
        }
        if (isNaN(targetMs) || resolvedMs <= targetMs) {
          resolvedWithinSla += 1;
          byDocketMap[dKey].resolvedOnTime += 1;
        }
      } else {
        openRequests += 1;
        if (!isNaN(targetMs) && targetMs < now) {
          breachedRequests += 1;
          byDocketMap[dKey].breached += 1;
          breachedItems.push({
            id: r.id,
            caseType: 'service_request',
            reference: r.tracking_number,
            subject: r.subject,
            docketId: r.docket_id,
            docketName: r.docket_name || r.docket_id,
            subCounty: r.sub_county,
            status: r.status,
            deadline: r.target_resolution_date,
            hoursOverdue: Math.max(1, Math.round((now - targetMs) / 3600000)),
          });
        } else if (!isNaN(targetMs) && targetMs <= soonThreshold) {
          approachingRequests += 1;
        }
      }
    }

    let openComplaints = 0;
    let breachedComplaints = 0;
    for (const c of complaints) {
      const dKey = c.docket_id || 'general';
      if (!byDocketMap[dKey]) byDocketMap[dKey] = { docketId: dKey, docketName: c.docket_name || dKey, total: 0, breached: 0, resolvedOnTime: 0 };
      byDocketMap[dKey].total += 1;

      const deadlineMs = new Date(c.response_deadline).getTime();
      const isClosed = ['resolved', 'closed'].includes(c.investigation_status);
      if (!isClosed) {
        openComplaints += 1;
        if (!isNaN(deadlineMs) && deadlineMs < now) {
          breachedComplaints += 1;
          byDocketMap[dKey].breached += 1;
          breachedItems.push({
            id: c.id,
            caseType: 'complaint',
            reference: c.complaint_number,
            subject: c.subject,
            docketId: c.docket_id,
            docketName: c.docket_name || c.docket_id,
            subCounty: c.sub_county,
            status: c.investigation_status,
            deadline: c.response_deadline,
            hoursOverdue: Math.max(1, Math.round((now - deadlineMs) / 3600000)),
          });
        }
      } else {
        resolvedTotal += 1;
        resolvedWithinSla += 1;
        byDocketMap[dKey].resolvedOnTime += 1;
      }
    }

    const totalTracked = reqs.length + complaints.length;
    const totalBreached = breachedRequests + breachedComplaints;
    const slaCompliancePct = totalTracked > 0 ? Number((((totalTracked - totalBreached) / totalTracked) * 100).toFixed(1)) : 100;

    return {
      summary: {
        totalTrackedCases: totalTracked,
        openCases: openRequests + openComplaints,
        breachedCases: totalBreached,
        approachingBreach24h: approachingRequests,
        slaCompliancePct,
        avgResolutionHours: resolvedTotal > 0 ? Math.round(totalResolutionHours / resolvedTotal) : 0,
      },
      byDocket: Object.values(byDocketMap).map(d => ({
        ...d,
        compliancePct: d.total > 0 ? Number((((d.total - d.breached) / d.total) * 100).toFixed(1)) : 100,
      })),
      breachedItems: breachedItems.sort((a, b) => b.hoursOverdue - a.hoursOverdue),
    };
  }

  public static evaluateAndEscalateSlaBreaches(user: UserSession) {
    const db = getDb();
    const nowIso = new Date().toISOString();

    // Find unescalated overdue complaints
    const overdueComplaints = db.prepare(`
      SELECT * FROM citizen_complaints
      WHERE investigation_status NOT IN ('resolved', 'closed', 'escalated')
        AND datetime(response_deadline) < datetime(?)
    `).all(nowIso) as any[];

    let escalatedComplaintsCount = 0;
    for (const c of overdueComplaints) {
      db.prepare(`
        UPDATE citizen_complaints
        SET investigation_status = 'escalated',
            escalated_to = 'Office of the Governor / County Secretary',
            escalation_reason = 'Automated SLA deadline breach escalation',
            updated_at = datetime('now')
        WHERE id = ?
      `).run(c.id);

      CountyEventService.recordEvent({
        eventType: 'sla_breach_escalated',
        actingUser: { id: user.id, fullName: user.full_name, role: user.role },
        docketId: c.docket_id,
        relatedRecordId: c.id,
        relatedRecordType: 'citizen_complaint',
        summary: `SLA Breach Escalation: Complaint ${c.complaint_number} exceeded response deadline and was escalated.`,
        severity: 'critical',
        visibility: 'executive_only',
      });
      escalatedComplaintsCount++;
    }

    // Flag overdue service requests that haven't logged an SLA breach note today
    const overdueRequests = db.prepare(`
      SELECT * FROM citizen_service_requests
      WHERE status NOT IN ('resolved', 'closed')
        AND datetime(target_resolution_date) < datetime(?)
        AND priority != 'emergency'
    `).all(nowIso) as any[];

    let escalatedRequestsCount = 0;
    for (const r of overdueRequests) {
      const existingNote = db.prepare(`
        SELECT id FROM citizen_request_updates
        WHERE request_id = ? AND update_type = 'internal_note' AND message LIKE 'SLA BREACH%'
      `).get(r.id);

      if (!existingNote) {
        db.prepare(`
          INSERT INTO citizen_request_updates (
            id, request_id, update_type, is_internal_only, author_id, author_name, author_role, message
          ) VALUES (?, ?, 'internal_note', 1, ?, ?, ?, ?)
        `).run(
          crypto.randomUUID(),
          r.id,
          user.id,
          user.full_name,
          user.role,
          `SLA BREACH: Request ${r.tracking_number} exceeded target resolution date (${r.target_resolution_date}) and was flagged for Chief Officer escalation.`
        );
        escalatedRequestsCount++;
      }
    }

    return {
      evaluatedAt: nowIso,
      escalatedComplaintsCount,
      flaggedRequestsCount: escalatedRequestsCount,
      totalEscalationsTriggered: escalatedComplaintsCount + escalatedRequestsCount,
    };
  }
}



