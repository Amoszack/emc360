import crypto from 'node:crypto';
import { getDb, runSqliteTransaction } from '../db';
import { logAudit, type UserSession } from '../auth';

const VALID_SUBCOUNTIES = ['Keiyo North', 'Keiyo South', 'Marakwet East', 'Marakwet West'];
const ADJUSTMENT_AUTHORIZED_ROLES = new Set([
  'sys_admin',
  'governor',
  'deputy_governor',
  'cecm',
  'chief_officer',
  'docket_admin',
  'auditor',
]);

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

export interface DocketCatalogDef {
  docketId: string;
  sectorLabel: string;
  facilityTypes: string[];
  resourceCategories: string[];
  registers: RegisterSchemaDef[];
}

export const DOCKET_REGISTER_CATALOG: Record<string, DocketCatalogDef> = {
  'water-environment': {
    docketId: 'water-environment',
    sectorLabel: 'Water, Environment & Climate Change',
    facilityTypes: ['Water Supply Scheme', 'Borehole Station', 'Irrigation Intake', 'Forest Conservation Block', 'Solid Waste Facility'],
    resourceCategories: ['Treatment Chemicals', 'Piping & Fittings', 'Pumps & Solar Arrays', 'Seedlings & Nursery Stock'],
    registers: [
      {
        key: 'water_schemes',
        title: 'Water Supply Schemes & Boreholes',
        description: 'Community water projects, gravity schemes, and borehole pumping capacity.',
        supportsGeo: true,
        fields: [
          { key: 'scheme_type', label: 'Scheme Type', type: 'select', options: ['Gravity Piped', 'Solar Borehole', 'Dam / Pan', 'Spring Protection'], required: true },
          { key: 'daily_yield_m3', label: 'Daily Yield (m3)', type: 'number', required: true },
          { key: 'households_served', label: 'Households Served', type: 'number', required: true },
          { key: 'water_committee', label: 'WRUA / Management Committee', type: 'text' },
        ],
      },
      {
        key: 'environmental_conservation',
        title: 'Catchment & Forest Conservation Log',
        description: 'Riparian rehabilitation, tree growing drives, and climate resilience interventions.',
        supportsGeo: true,
        fields: [
          { key: 'intervention_type', label: 'Intervention Type', type: 'select', options: ['Afforestation', 'Riparian Protection', 'Gabion / Soil Conservation', 'Climate Adaptation Grant'], required: true },
          { key: 'area_hectares', label: 'Area Covered (Ha)', type: 'number', required: true },
          { key: 'seedlings_planted', label: 'Seedlings Planted', type: 'number' },
          { key: 'survival_rate_pct', label: 'Survival Rate (%)', type: 'number' },
        ],
      },
      {
        key: 'water_distribution_log',
        title: 'Water Distribution & Tariff Continuity',
        description: 'Regional piped supply schedules, cubic-meter dispatch, and non-revenue water checks.',
        fields: [
          { key: 'scheme_name', label: 'Supply Scheme', type: 'text', required: true },
          { key: 'volume_dispatched_m3', label: 'Monthly Volume Dispatched (m3)', type: 'number', required: true },
          { key: 'service_hours_day', label: 'Average Supply Hours/Day', type: 'number' },
          { key: 'water_quality_pass', label: 'WHO/WASREB Quality Compliant', type: 'select', options: ['Compliant', 'Minor Turbidity', 'Action Required'], required: true },
        ],
      },
    ],
  },
  'health-services': {
    docketId: 'health-services',
    sectorLabel: 'Medical Services, Public Health & Sanitation',
    facilityTypes: ['County Referral Hospital', 'Sub-County Hospital', 'Health Centre', 'Dispensary'],
    resourceCategories: ['Essential Medicines', 'Maternal & Neonatal', 'Vaccines & Cold Chain', 'Medical Consumables'],
    registers: [
      {
        key: 'outreach_campaigns',
        title: 'Public Health & Immunization Campaigns',
        description: 'Community health worker outreach drives, screening camps, and vector control.',
        supportsGeo: true,
        fields: [
          { key: 'campaign_type', label: 'Campaign Type', type: 'select', options: ['Immunization Drive', 'Maternal Outreach', 'Malaria Vector Control', 'Sanitation Inspection'], required: true },
          { key: 'citizens_reached', label: 'Aggregate Citizens Reached', type: 'number', required: true },
          { key: 'chps_deployed', label: 'CHPs Deployed', type: 'number' },
        ],
      },
      {
        key: 'medical_equipment_inventory',
        title: 'Medical Equipment & Cold-Chain Asset Registry',
        description: 'Diagnostic, theatre, laboratory, and cold-chain biomedical devices across county hospitals.',
        supportsGeo: true,
        fields: [
          { key: 'equipment_name', label: 'Biomedical Equipment Name', type: 'text', required: true },
          { key: 'facility_name', label: 'Assigned Health Facility', type: 'text', required: true },
          { key: 'serial_number', label: 'Asset / Serial Tag', type: 'text', required: true },
          { key: 'operational_condition', label: 'Condition', type: 'select', options: ['Functional', 'Needs Calibration', 'Under Repair', 'Decommissioned'], required: true },
        ],
      },
      {
        key: 'healthcare_personnel_roster',
        title: 'Healthcare Personnel & Cadre Deployment Roster',
        description: 'Doctors, clinical officers, nurses, pharmacists, and lab specialists deployed per facility.',
        fields: [
          { key: 'facility_name', label: 'Duty Health Facility', type: 'text', required: true },
          { key: 'clinical_cadre', label: 'Clinical Cadre', type: 'select', options: ['Medical Officers / Specialists', 'Clinical Officers', 'Nursing Officers', 'Pharmacists & Techs', 'Lab Technologists', 'CHPs'], required: true },
          { key: 'deployed_headcount', label: 'Active Headcount', type: 'number', required: true },
          { key: 'shift_coverage', label: 'Coverage Status', type: 'select', options: ['24/7 Full Coverage', 'Day Shift + On-Call', 'Understaffed Gap'], required: true },
        ],
      },
    ],
  },
  'agriculture-livestock': {
    docketId: 'agriculture-livestock',
    sectorLabel: 'Agriculture, Livestock, Fisheries & Irrigation',
    facilityTypes: ['Milk Cooling Plant', 'Agro-Processing Facility', 'Cattle Dip', 'Veterinary Clinic', 'Grain Store'],
    resourceCategories: ['Certified Seeds', 'Subsidized Fertilizer', 'Animal Vaccines & AI', 'Irrigation Kits'],
    registers: [
      {
        key: 'subsidy_distributions',
        title: 'Farm Input & Subsidy Distribution',
        description: 'Seedling, fertilizer, and planting material allocations across wards.',
        fields: [
          { key: 'value_chain', label: 'Value Chain', type: 'select', options: ['Dairy', 'Irish Potato', 'Mango', 'Coffee', 'Maize', 'Pyrethrum'], required: true },
          { key: 'input_item', label: 'Input Distributed', type: 'text', required: true },
          { key: 'quantity_distributed', label: 'Units Distributed', type: 'number', required: true },
          { key: 'beneficiary_farmers', label: 'Registered Farmers Reached', type: 'number', required: true },
        ],
      },
      {
        key: 'livestock_vaccinations',
        title: 'Livestock Vaccination & Extension Services',
        description: 'Disease surveillance, vaccination campaigns, and farmer extension visits.',
        supportsGeo: true,
        fields: [
          { key: 'disease_target', label: 'Target Disease / Intervention', type: 'select', options: ['FMD', 'Lumpy Skin', 'Rift Valley Fever', 'AI Insemination', 'Tick Control'], required: true },
          { key: 'animals_treated', label: 'Livestock Vaccinated / Treated', type: 'number', required: true },
          { key: 'extension_officer', label: 'Lead Veterinary / Extension Officer', type: 'text', required: true },
        ],
      },
      {
        key: 'farmer_groups_registry',
        title: 'Registered Farmers & Agribusiness Groups',
        description: 'Farmer producer organizations, dairy societies, and value-chain groups.',
        fields: [
          { key: 'group_name', label: 'Farmer Group / Society', type: 'text', required: true },
          { key: 'value_chain', label: 'Primary Value Chain', type: 'select', options: ['Dairy', 'Irish Potato', 'Mango', 'Coffee', 'Pyrethrum', 'Poultry & Apiculture'], required: true },
          { key: 'member_count', label: 'Active Farmer Members', type: 'number', required: true },
          { key: 'extension_linked', label: 'Extension Officer Linked', type: 'text' },
        ],
      },
      {
        key: 'irrigation_schemes',
        title: 'County Irrigation & Canal Schemes',
        description: 'Smallholder irrigation furrows, drip schemes, and acreage under cultivation.',
        supportsGeo: true,
        fields: [
          { key: 'scheme_name', label: 'Irrigation Scheme Name', type: 'text', required: true },
          { key: 'command_area_acres', label: 'Command Area (Acres)', type: 'number', required: true },
          { key: 'active_farmers', label: 'Beneficiary Households', type: 'number', required: true },
          { key: 'water_flow_status', label: 'Canal Status', type: 'select', options: ['Optimal Flow', 'Desilting Required', 'Intake Expansion'], required: true },
        ],
      },
      {
        key: 'agricultural_markets',
        title: 'Agricultural Markets & Aggregation Centres',
        description: 'Fresh produce markets, cold stores, and county agricultural trading hubs.',
        supportsGeo: true,
        fields: [
          { key: 'market_name', label: 'Market / Aggregation Hub', type: 'text', required: true },
          { key: 'primary_commodity', label: 'Main Commodity Traded', type: 'text', required: true },
          { key: 'weekly_volume_tonnes', label: 'Weekly Throughput (MT)', type: 'number' },
        ],
      },
    ],
  },
  'roads-public-works': {
    docketId: 'roads-public-works',
    sectorLabel: 'Roads, Public Works & Transport',
    facilityTypes: ['County Road Corridor', 'Bridge / Box Culvert', 'Mechanical Yard', 'Bus Park / Transport Hub'],
    resourceCategories: ['Bitumen & Aggregate', 'Culverts & Gabions', 'Road Equipment Fuel & Spares', 'Safety Signage'],
    registers: [
      {
        key: 'road_maintenance_works',
        title: 'Road Grading, Murraming & Drainage Works',
        description: 'Track mechanical grading, gravelling, and stormwater drainage per corridor.',
        supportsGeo: true,
        fields: [
          { key: 'road_class', label: 'Road Class', type: 'select', options: ['County Trunk (C)', 'Feeder Road (D/E)', 'Urban Estate Street', 'Escarpment Access'], required: true },
          { key: 'length_km', label: 'Length Improved (km)', type: 'number', required: true },
          { key: 'surface_type', label: 'Surface Treatment', type: 'select', options: ['Tarmac', 'Cabro / Paving', 'Murram / Gravel', 'Earth Graded'], required: true },
          { key: 'equipment_deployed', label: 'Machinery Unit', type: 'text' },
        ],
      },
      {
        key: 'bridge_safety_audits',
        title: 'Bridges, Footbridges & Drift Audits',
        description: 'Structural safety assessments along Kerio River crossings and escarpment valleys.',
        supportsGeo: true,
        fields: [
          { key: 'structure_type', label: 'Structure Type', type: 'select', options: ['Bailey Bridge', 'Concrete Box Culvert', 'Suspension Footbridge', 'Vented Drift'], required: true },
          { key: 'structural_rating', label: 'Structural Condition', type: 'select', options: ['Sound', 'Minor Scour', 'Restricted Load', 'Critical'], required: true },
          { key: 'span_meters', label: 'Span Length (m)', type: 'number' },
        ],
      },
      {
        key: 'road_corridors_registry',
        title: 'County Road Inventory & Condition Index',
        description: 'Official county road classification, chainage condition ratings, and motorability status.',
        supportsGeo: true,
        fields: [
          { key: 'corridor_code', label: 'Road Corridor Code', type: 'text', required: true },
          { key: 'total_km', label: 'Corridor Length (km)', type: 'number', required: true },
          { key: 'condition_rating', label: 'Surface Condition', type: 'select', options: ['Good', 'Fair', 'Poor / Impassable', 'Under Construction'], required: true },
        ],
      },
      {
        key: 'contractor_performance_log',
        title: 'Civil Works Contractor Site Performance Log',
        description: 'Quality compliance, equipment mobilization, and schedule adherence on road/bridge contracts.',
        fields: [
          { key: 'contractor_name', label: 'Contractor Firm', type: 'text', required: true },
          { key: 'tender_ref', label: 'Tender / Contract Ref', type: 'text', required: true },
          { key: 'quality_score', label: 'Site Quality Rating (%)', type: 'number', required: true },
          { key: 'schedule_status', label: 'Schedule Status', type: 'select', options: ['On Schedule', 'Minor Slippage', 'Delayed / Notice Issued'], required: true },
        ],
      },
    ],
  },
  'education-training': {
    docketId: 'education-training',
    sectorLabel: 'Education & Technical Training',
    facilityTypes: ['ECDE Centre', 'Vocational Training Centre (VTC)', 'Resource Library'],
    resourceCategories: ['ECDE Learning Kits', 'VTC Workshop Equipment', 'Feeding Programme Rations'],
    registers: [
      {
        key: 'ecde_enrollment_monitoring',
        title: 'ECDE Enrollment & Capitation Tracking',
        description: 'Termly learner enrollment, teacher deployment, and classroom readiness.',
        supportsGeo: true,
        fields: [
          { key: 'learners_enrolled', label: 'Total Learners Enrolled', type: 'number', required: true },
          { key: 'teachers_assigned', label: 'ECDE Teachers Assigned', type: 'number', required: true },
          { key: 'classrooms_functional', label: 'Functional Classrooms', type: 'number' },
          { key: 'feeding_active', label: 'School Feeding Active', type: 'select', options: ['Yes', 'Partial', 'No'] },
        ],
      },
      {
        key: 'vtc_trainee_programs',
        title: 'Vocational Training Trade Enrolments',
        description: 'Youth artisan certification cohorts across masonry, ICT, tailoring, and mechanics.',
        fields: [
          { key: 'trade_course', label: 'Trade Course', type: 'select', options: ['Motor Mechanics', 'Electrical Installation', 'Masonry & Plumbing', 'ICT & Digital Skills', 'Fashion & Design'], required: true },
          { key: 'trainees_count', label: 'Active Trainees', type: 'number', required: true },
          { key: 'nita_certified', label: 'NITA Exam Candidates', type: 'number' },
        ],
      },
    ],
  },
  'lands-housing-urban': {
    docketId: 'lands-housing-urban',
    sectorLabel: 'Lands, Physical Planning, Housing & Urban Development',
    facilityTypes: ['Urban Market Precinct', 'County Housing Estate', 'Survey Control Station', 'Streetlight Corridor'],
    resourceCategories: ['Survey Beacons', 'Solar Streetlights', 'Urban Paving Materials'],
    registers: [
      {
        key: 'building_plan_approvals',
        title: 'Development Control & Building Plan Approvals',
        description: 'Physical planning approvals, zoning compliance, and municipal permits.',
        supportsGeo: true,
        fields: [
          { key: 'application_type', label: 'Application Category', type: 'select', options: ['Commercial Building', 'Residential Multi-Dwelling', 'Sub-Division', 'Change of User'], required: true },
          { key: 'parcel_ref', label: 'Parcel / Plot Reference', type: 'text', required: true },
          { key: 'approval_stage', label: 'Review Stage', type: 'select', options: ['Submitted', 'Technical Committee', 'Approved', 'Corrections Required'], required: true },
        ],
      },
      {
        key: 'urban_development_plans',
        title: 'Urban Lighting & Municipal Infrastructure',
        description: 'High-mast floodlights, drainage, and town beautification logs.',
        supportsGeo: true,
        fields: [
          { key: 'urban_centre', label: 'Urban Centre', type: 'text', required: true },
          { key: 'units_installed', label: 'Operational Units / Lamps', type: 'number', required: true },
          { key: 'operational_pct', label: 'Uptime (%)', type: 'number' },
        ],
      },
    ],
  },
  'cooperatives-trade': {
    docketId: 'cooperatives-trade',
    sectorLabel: 'Cooperatives, Trade, Industrialization & Tourism',
    facilityTypes: ['Modern Market', 'Cooperative Aggregation Centre', 'Weights & Measures Office', 'Tourism Viewpoint'],
    resourceCategories: ['Calibration Weights', 'Market Stalls Assets', 'Cooperative Audit Stationery'],
    registers: [
      {
        key: 'cooperative_societies',
        title: 'Registered Cooperative Societies',
        description: 'Dairy, coffee, SACCO, and potato farmer cooperatives under county supervision.',
        fields: [
          { key: 'coop_sector', label: 'Sector', type: 'select', options: ['Dairy Cooperative', 'Coffee / Crop Society', 'SACCO', 'Boda Boda / Artisans'], required: true },
          { key: 'active_members', label: 'Active Members', type: 'number', required: true },
          { key: 'annual_turnover_kes', label: 'Annual Turnover (KES)', type: 'number' },
          { key: 'audit_status', label: 'Statutory Audit Status', type: 'select', options: ['Current', 'Due', 'Under Inspection'], required: true },
        ],
      },
      {
        key: 'trade_licensing_inspections',
        title: 'Trade Premises & Weights Calibration',
        description: 'Fair-trade scale verification and market compliance audits.',
        supportsGeo: true,
        fields: [
          { key: 'market_centre', label: 'Market Centre', type: 'text', required: true },
          { key: 'scales_verified', label: 'Weighing Scales Verified', type: 'number', required: true },
          { key: 'non_compliant', label: 'Non-Compliant Units Flagged', type: 'number' },
        ],
      },
    ],
  },
  'sports-youth-culture': {
    docketId: 'sports-youth-culture',
    sectorLabel: 'Sports, Youth Affairs, Culture & Social Services',
    facilityTypes: ['County Stadium / Athletics Track', 'Youth Empowerment Centre', 'Cultural Heritage Centre', 'Social Protection Desk'],
    resourceCategories: ['Athletics & Sports Gear', 'Youth ICT Lab Equipment', 'Assistive Devices'],
    registers: [
      {
        key: 'sports_tournaments',
        title: 'Athletics & County Sports Programmes',
        description: 'High-altitude training camps, ward leagues, and talent development events.',
        supportsGeo: true,
        fields: [
          { key: 'discipline', label: 'Sporting Discipline', type: 'select', options: ['Track & Cross-Country', 'Football', 'Volleyball', 'Para-Sports'], required: true },
          { key: 'participants_count', label: 'Registered Athletes', type: 'number', required: true },
          { key: 'venue_name', label: 'Venue', type: 'text', required: true },
        ],
      },
      {
        key: 'beneficiary_records',
        title: 'Social Protection & Vulnerable Groups Register',
        description: 'Privacy-restricted youth empowerment, PWD assistive support, and social welfare beneficiaries.',
        privacyRestricted: true,
        fields: [
          { key: 'programme_name', label: 'Social Support Programme', type: 'select', options: ['PWD Assistive Devices', 'Youth Enterprise Support', 'Elderly Welfare', 'GBV Safe Shelter Support'], required: true },
          { key: 'beneficiary_group_size', label: 'Beneficiary Count', type: 'number', required: true },
          { key: 'support_value_kes', label: 'Disbursed Value (KES)', type: 'number' },
          { key: 'case_notes', label: 'Confidential Assessment Summary', type: 'text' },
        ],
      },
      {
        key: 'cultural_social_initiatives',
        title: 'Youth Empowerment & Cultural Heritage Programmes',
        description: 'Youth skills grants, cultural festivals, creative arts, and community development drives.',
        supportsGeo: true,
        fields: [
          { key: 'initiative_type', label: 'Programme Stream', type: 'select', options: ['Youth Innovation Grant', 'Cultural Heritage Festival', 'Community Hall Upgrade', 'Child Protection Advocacy'], required: true },
          { key: 'beneficiaries_reached', label: 'Participants Reached', type: 'number', required: true },
          { key: 'venue_or_ward', label: 'Primary Venue', type: 'text', required: true },
        ],
      },
    ],
  },
  'finance-planning': {
    docketId: 'finance-planning',
    sectorLabel: 'Finance & Economic Planning',
    facilityTypes: ['Sub-County Revenue Office', 'County Treasury Hub', 'CIDP Monitoring Desk'],
    resourceCategories: ['POS Revenue Terminals', 'Accountable Documents', 'Budget Workstation Kits'],
    registers: [
      {
        key: 'revenue_collection_audits',
        title: 'Collection Centre Reconciliation Audits',
        description: 'Daily POS vs bank deposit variance checks across markets and cess barriers.',
        fields: [
          { key: 'collection_centre', label: 'Collection Centre', type: 'text', required: true },
          { key: 'collected_kes', label: 'Amount Collected (KES)', type: 'number', required: true },
          { key: 'banked_kes', label: 'Amount Banked (KES)', type: 'number', required: true },
          { key: 'reconciliation_status', label: 'Status', type: 'select', options: ['Matched', 'Variance Under Review', 'Escalated'], required: true },
        ],
      },
      {
        key: 'cidp_sector_reviews',
        title: 'CIDP & ADP Implementation Reviews',
        description: 'Quarterly alignment checks between departmental budgets and CIDP strategic outcomes.',
        fields: [
          { key: 'sector_reviewed', label: 'Sector Portfolio', type: 'text', required: true },
          { key: 'target_achievement_pct', label: 'Target Achievement (%)', type: 'number', required: true },
          { key: 'quarter', label: 'Review Quarter', type: 'select', options: ['Q1', 'Q2', 'Q3', 'Q4'], required: true },
        ],
      },
    ],
  },
  'public-service-ict': {
    docketId: 'public-service-ict',
    sectorLabel: 'Public Service, Devolution, Administration & ICT',
    facilityTypes: ['County Data Centre', 'Sub-County Admin Complex', 'Ward Service Desk', 'Records Archive'],
    resourceCategories: ['Networking & Servers', 'Biometric Terminals', 'Office Computing Assets'],
    registers: [
      {
        key: 'ict_infrastructure_tickets',
        title: 'County Connectivity & System Uptime Log',
        description: 'Fiber link maintenance, sub-county WAN uptime, and workstation deployment.',
        supportsGeo: true,
        fields: [
          { key: 'site_name', label: 'County Site / Office', type: 'text', required: true },
          { key: 'system_component', label: 'Component', type: 'select', options: ['Fiber WAN Link', 'Biometric Clocking', 'IFMIS / Revenue Link', 'Server Rack'], required: true },
          { key: 'uptime_pct', label: 'Monthly Uptime (%)', type: 'number', required: true },
        ],
      },
      {
        key: 'records_archival_batches',
        title: 'Registry & Archival Indexing Batches',
        description: 'Digitization and retention classification of county administrative files.',
        fields: [
          { key: 'batch_category', label: 'Record Series', type: 'select', options: ['HR Personnel Files', 'Cabinet Memos', 'Procurement Dossiers', 'Land & Lease Deeds'], required: true },
          { key: 'files_indexed', label: 'Files Digitized / Indexed', type: 'number', required: true },
          { key: 'retention_years', label: 'Retention Schedule (Years)', type: 'number' },
        ],
      },
      {
        key: 'devolved_service_desks',
        title: 'Devolved Administrative & Citizen Service Desks',
        description: 'Sub-county and ward citizen helpdesks, service charter compliance, and administrative turnaround.',
        supportsGeo: true,
        fields: [
          { key: 'office_name', label: 'Sub-County / Ward Office', type: 'text', required: true },
          { key: 'monthly_walkins', label: 'Monthly Citizens Served', type: 'number', required: true },
          { key: 'charter_compliance_pct', label: 'Service Charter SLA (%)', type: 'number' },
        ],
      },
      {
        key: 'ict_assets_register',
        title: 'County ICT Hardware & Connectivity Inventory',
        description: 'Servers, firewalls, workstations, and sub-county WAN/radio links.',
        fields: [
          { key: 'asset_type', label: 'Asset Category', type: 'select', options: ['Core Server / Storage', 'Router / Firewall', 'Workstation / Laptop', 'Biometric Device'], required: true },
          { key: 'assigned_office', label: 'Assigned Department / Office', type: 'text', required: true },
          { key: 'units_active', label: 'Active Units', type: 'number', required: true },
        ],
      },
    ],
  },
};

export function getCatalogForDocket(docketId: string): DocketCatalogDef {
  if (DOCKET_REGISTER_CATALOG[docketId]) return DOCKET_REGISTER_CATALOG[docketId];
  return {
    docketId,
    sectorLabel: 'County Portfolio Operations',
    facilityTypes: ['Service Centre', 'Field Office', 'Operational Facility'],
    resourceCategories: ['Operational Supplies', 'Field Equipment', 'Consumables'],
    registers: [
      {
        key: 'operational_activities',
        title: 'Portfolio Operational Activities Register',
        description: 'Core operational deliverables, field interventions, and beneficiary outreach.',
        supportsGeo: true,
        fields: [
          { key: 'activity_category', label: 'Activity Category', type: 'select', options: ['Service Delivery', 'Facility Maintenance', 'Community Outreach', 'Compliance Audit'], required: true },
          { key: 'beneficiaries_count', label: 'Estimated Beneficiaries', type: 'number', required: true },
          { key: 'outcome_summary', label: 'Outcome Summary', type: 'text', required: true },
        ],
      },
    ],
  };
}

export class DocketOperationsService {
  private static initialized = false;

  public static init(): void {
    if (this.initialized) return;
    const db = getDb();

    db.exec(`
      CREATE TABLE IF NOT EXISTS docket_facilities (
        id TEXT PRIMARY KEY,
        docket_id TEXT NOT NULL,
        facility_code TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL,
        facility_type TEXT NOT NULL,
        sub_county TEXT NOT NULL,
        ward TEXT NOT NULL,
        latitude REAL,
        longitude REAL,
        capacity_label TEXT,
        operational_status TEXT NOT NULL DEFAULT 'operational',
        officer_in_charge TEXT,
        metadata_json TEXT NOT NULL DEFAULT '{}',
        created_by TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE INDEX IF NOT EXISTS idx_df_docket ON docket_facilities(docket_id);

      CREATE TABLE IF NOT EXISTS docket_resources (
        id TEXT PRIMARY KEY,
        docket_id TEXT NOT NULL,
        resource_code TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL,
        category TEXT NOT NULL,
        unit_of_measure TEXT NOT NULL DEFAULT 'Units',
        facility_id TEXT,
        location_label TEXT NOT NULL,
        reorder_threshold INTEGER NOT NULL DEFAULT 10,
        unit_value_kes REAL NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'active',
        created_by TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE INDEX IF NOT EXISTS idx_dr_docket ON docket_resources(docket_id);

      CREATE TABLE IF NOT EXISTS docket_resource_movements (
        id TEXT PRIMARY KEY,
        docket_id TEXT NOT NULL,
        resource_id TEXT NOT NULL,
        movement_type TEXT NOT NULL,
        quantity_delta INTEGER NOT NULL,
        balance_after INTEGER NOT NULL,
        reference_number TEXT NOT NULL,
        notes TEXT,
        performed_by_id TEXT NOT NULL,
        performed_by_name TEXT NOT NULL,
        performed_by_role TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (resource_id) REFERENCES docket_resources(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_drm_res ON docket_resource_movements(resource_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS docket_register_entries (
        id TEXT PRIMARY KEY,
        docket_id TEXT NOT NULL,
        register_key TEXT NOT NULL,
        entry_code TEXT UNIQUE NOT NULL,
        title TEXT NOT NULL,
        sub_county TEXT NOT NULL,
        ward TEXT,
        latitude REAL,
        longitude REAL,
        status TEXT NOT NULL DEFAULT 'active',
        recorded_date TEXT NOT NULL DEFAULT (date('now')),
        responsible_officer TEXT,
        is_confidential INTEGER NOT NULL DEFAULT 0,
        privacy_restricted INTEGER NOT NULL DEFAULT 0,
        data_json TEXT NOT NULL DEFAULT '{}',
        created_by_id TEXT NOT NULL,
        created_by_name TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE INDEX IF NOT EXISTS idx_dre_docket_reg ON docket_register_entries(docket_id, register_key);

      CREATE TABLE IF NOT EXISTS docket_operational_inspections (
        id TEXT PRIMARY KEY,
        docket_id TEXT NOT NULL,
        inspection_code TEXT UNIQUE NOT NULL,
        facility_id TEXT,
        facility_name TEXT,
        sub_county TEXT NOT NULL,
        inspection_date TEXT NOT NULL,
        inspector_id TEXT NOT NULL,
        inspector_name TEXT NOT NULL,
        compliance_score INTEGER NOT NULL DEFAULT 80,
        findings TEXT NOT NULL,
        corrective_action TEXT,
        corrective_due_date TEXT,
        corrective_status TEXT NOT NULL DEFAULT 'none',
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE INDEX IF NOT EXISTS idx_doi_docket ON docket_operational_inspections(docket_id);
    `);

    this.seedBaselineData();
    this.seedSupplementaryRegisterEntries();
    this.initialized = true;
  }

  private static seedSupplementaryRegisterEntries(): void {
    const db = getDb();
    const supplementary: Array<{
      docketId: string;
      reg: string;
      code: string;
      title: string;
      sc: string;
      ward: string;
      lat?: number;
      lng?: number;
      status: string;
      data: Record<string, any>;
    }> = [
      {
        docketId: 'health-services',
        reg: 'medical_equipment_inventory',
        code: 'MEDEQ-2026-001',
        title: 'Iten CRH Digital X-Ray & Oxygen PSA Plant',
        sc: 'Keiyo North',
        ward: 'Kamariny',
        lat: 0.6725,
        lng: 35.5089,
        status: 'active',
        data: { equipment_name: 'Digital Radiography & PSA Oxygen Plant', facility_name: 'Iten County Referral Hospital', serial_number: 'EMC-BIOMED-CRH-01', operational_condition: 'Functional' },
      },
      {
        docketId: 'health-services',
        reg: 'healthcare_personnel_roster',
        code: 'HLTHP-2026-001',
        title: 'Iten County Referral Hospital Clinical Deployment',
        sc: 'Keiyo North',
        ward: 'Kamariny',
        status: 'active',
        data: { facility_name: 'Iten County Referral Hospital', clinical_cadre: 'Nursing Officers', deployed_headcount: 92, shift_coverage: '24/7 Full Coverage' },
      },
      {
        docketId: 'agriculture-livestock',
        reg: 'farmer_groups_registry',
        code: 'FGRP-2026-001',
        title: 'Metkei Highland Dairy & Potato Farmers Cooperative Group',
        sc: 'Keiyo South',
        ward: 'Metkei',
        status: 'active',
        data: { group_name: 'Metkei Highland Dairy Growers', value_chain: 'Dairy', member_count: 640, extension_linked: 'Dr. Collins Biwott' },
      },
      {
        docketId: 'agriculture-livestock',
        reg: 'irrigation_schemes',
        code: 'IRRIG-2026-001',
        title: 'Tot-Kolowa Kerio Valley Furrow Irrigation Scheme',
        sc: 'Marakwet East',
        ward: 'Endo',
        lat: 1.1892,
        lng: 35.6641,
        status: 'active',
        data: { scheme_name: 'Tot-Kolowa Furrow Scheme', command_area_acres: 1280, active_farmers: 780, water_flow_status: 'Optimal Flow' },
      },
      {
        docketId: 'agriculture-livestock',
        reg: 'agricultural_markets',
        code: 'AGMKT-2026-001',
        title: 'Cheptongei Agricultural Aggregation & Cold Market',
        sc: 'Marakwet West',
        ward: 'Cheptongei',
        lat: 0.8921,
        lng: 35.4892,
        status: 'active',
        data: { market_name: 'Cheptongei Modern Market', primary_commodity: 'Irish Potatoes & Fresh Produce', weekly_volume_tonnes: 115 },
      },
      {
        docketId: 'roads-public-works',
        reg: 'road_corridors_registry',
        code: 'RDCOR-2026-001',
        title: 'Iten-Bugar-Kapsowar Trunk & Feeder Network',
        sc: 'Keiyo North',
        ward: 'Kamariny',
        lat: 0.7214,
        lng: 35.5122,
        status: 'active',
        data: { corridor_code: 'EMC-RD-C52', total_km: 34.6, condition_rating: 'Good' },
      },
      {
        docketId: 'roads-public-works',
        reg: 'contractor_performance_log',
        code: 'CNTR-2026-001',
        title: 'Kerio Highland Civil Works — Kapsowar Grading Audit',
        sc: 'Marakwet West',
        ward: 'Kapsowar',
        status: 'active',
        data: { contractor_name: 'Kerio Highland Civil Contractors', tender_ref: 'EMC/RPWT/2026/04', quality_score: 88, schedule_status: 'On Schedule' },
      },
      {
        docketId: 'water-environment',
        reg: 'water_distribution_log',
        code: 'WDIST-2026-001',
        title: 'Iten-Tambach Gravity Distribution Zone Audit',
        sc: 'Keiyo North',
        ward: 'Tambach',
        status: 'active',
        data: { scheme_name: 'Iten Municipal Water Treatment Plant', volume_dispatched_m3: 84200, service_hours_day: 20, water_quality_pass: 'Compliant' },
      },
      {
        docketId: 'sports-youth-culture',
        reg: 'cultural_social_initiatives',
        code: 'CULTR-2026-001',
        title: 'Kerio Valley Youth Talent & Cultural Heritage Showcase',
        sc: 'Marakwet West',
        ward: 'Kapsowar',
        lat: 0.9762,
        lng: 35.5341,
        status: 'active',
        data: { initiative_type: 'Youth Innovation Grant', beneficiaries_reached: 420, venue_or_ward: 'Kapsowar Town Hall' },
      },
      {
        docketId: 'public-service-ict',
        reg: 'devolved_service_desks',
        code: 'DEVSD-2026-001',
        title: 'Chepkorio Sub-County Devolved Administration Desk',
        sc: 'Keiyo South',
        ward: 'Chepkorio',
        lat: 0.4222,
        lng: 35.5129,
        status: 'active',
        data: { office_name: 'Chepkorio Sub-County Office', monthly_walkins: 1140, charter_compliance_pct: 94 },
      },
      {
        docketId: 'public-service-ict',
        reg: 'ict_assets_register',
        code: 'ICTAR-2026-001',
        title: 'County Headquarters Core NOC Servers & WAN Firewall',
        sc: 'Keiyo North',
        ward: 'Kamariny',
        status: 'active',
        data: { asset_type: 'Core Server / Storage', assigned_office: 'Iten County Headquarters NOC', units_active: 14 },
      },
    ];

    const checkStmt = db.prepare('SELECT COUNT(*) as c FROM docket_register_entries WHERE docket_id = ? AND register_key = ?');
    const insReg = db.prepare(`
      INSERT INTO docket_register_entries (
        id, docket_id, register_key, entry_code, title, sub_county, ward,
        latitude, longitude, status, is_confidential, privacy_restricted,
        data_json, created_by_id, created_by_name
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, 'system-seed', 'Portfolio Operations Seed')
    `);

    for (const s of supplementary) {
      try {
        const count = (checkStmt.get(s.docketId, s.reg) as any)?.c || 0;
        if (count === 0) {
          insReg.run(
            `dre-${crypto.randomUUID().slice(0, 8)}`,
            s.docketId,
            s.reg,
            s.code,
            s.title,
            s.sc,
            s.ward,
            s.lat ?? null,
            s.lng ?? null,
            s.status,
            JSON.stringify(s.data)
          );
        }
      } catch {}
    }
  }

  private static seedBaselineData(): void {
    const db = getDb();
    const existingCount = (db.prepare('SELECT COUNT(*) as c FROM docket_facilities').get() as any)?.c || 0;
    if (existingCount > 0) return;

    const seeds: Array<{
      docketId: string;
      facs: Array<{ code: string; name: string; type: string; sc: string; ward: string; lat: number; lng: number; cap: string; status: string; oic: string }>;
      resources: Array<{ code: string; name: string; cat: string; uom: string; loc: string; thresh: number; cost: number; qty: number }>;
      entries: Array<{ reg: string; code: string; title: string; sc: string; ward: string; lat?: number; lng?: number; status: string; privacy?: number; data: Record<string, any> }>;
      inspections: Array<{ code: string; facName: string; sc: string; score: number; findings: string; action?: string; due?: string; status: string }>;
    }> = [
      {
        docketId: 'water-environment',
        facs: [
          { code: 'WECC-FAC-001', name: 'Kaptagat Forest & Water Intake Scheme', type: 'Water Supply Scheme', sc: 'Keiyo South', ward: 'Kabiemit', lat: 0.4312, lng: 35.4892, cap: '4,200 m3/day', status: 'operational', oic: 'Eng. Samuel Kiprop' },
          { code: 'WECC-FAC-002', name: 'Arror River Irrigation Intake', type: 'Irrigation Intake', sc: 'Marakwet West', ward: 'Arror', lat: 0.9642, lng: 35.6128, cap: '1,450 Acres', status: 'operational', oic: 'Eng. Leah Cheserek' },
          { code: 'WECC-FAC-003', name: 'Iten Municipal Water Treatment Plant', type: 'Water Supply Scheme', sc: 'Keiyo North', ward: 'Kamariny', lat: 0.6789, lng: 35.5012, cap: '3,600 m3/day', status: 'operational', oic: 'Eng. Brian Koech' },
        ],
        resources: [
          { code: 'WECC-RES-001', name: 'Calcium Hypochlorite Chlorine Drums (45kg)', cat: 'Treatment Chemicals', uom: 'Drums', loc: 'Iten Water Treatment Store', thresh: 15, cost: 18500, qty: 48 },
          { code: 'WECC-RES-002', name: 'HDPE PN10 Distribution Pipes (110mm x 6m)', cat: 'Piping & Fittings', uom: 'Lengths', loc: 'Kaptagat Central Yard', thresh: 80, cost: 4200, qty: 240 },
        ],
        entries: [
          { reg: 'water_schemes', code: 'WSC-2026-001', title: 'Cheptebo Gravity Water Extension Phase II', sc: 'Keiyo South', ward: 'Soy South', lat: 0.5015, lng: 35.5964, status: 'operational', data: { scheme_type: 'Gravity Piped', daily_yield_m3: 1850, households_served: 1420, water_committee: 'Cheptebo WRUA' } },
          { reg: 'environmental_conservation', code: 'ENV-2026-001', title: 'Emboghut Escarpment Catchment Restoration', sc: 'Marakwet East', ward: 'Embobut/Embulot', lat: 1.0785, lng: 35.5621, status: 'active', data: { intervention_type: 'Afforestation', area_hectares: 145, seedlings_planted: 64000, survival_rate_pct: 84 } },
        ],
        inspections: [
          { code: 'WECC-INSP-001', facName: 'Iten Municipal Water Treatment Plant', sc: 'Keiyo North', score: 91, findings: 'Chlorine residual within NEMA/WHO drinking water standards (0.45 mg/L). Rapid sand filter backwash optimal.', status: 'none' },
        ],
      },
      {
        docketId: 'roads-public-works',
        facs: [
          { code: 'RPWT-FAC-001', name: 'Iten County Mechanical & Grader Yard', type: 'Mechanical Yard', sc: 'Keiyo North', ward: 'Kamariny', lat: 0.6694, lng: 35.5121, cap: '14 Heavy Machines', status: 'operational', oic: 'Eng. Peter Lagat' },
          { code: 'RPWT-FAC-002', name: 'Chesoi-Chesongoch Escarpment Corridor', type: 'County Road Corridor', sc: 'Marakwet East', ward: 'Sambirir', lat: 1.0452, lng: 35.5944, cap: '28.4 km Gravel', status: 'maintenance_required', oic: 'Eng. Mercy Cherono' },
        ],
        resources: [
          { code: 'RPWT-RES-001', name: 'Reinforced Concrete Culvert Rings (900mm)', cat: 'Culverts & Gabions', uom: 'Rings', loc: 'Iten Mechanical Yard', thresh: 30, cost: 7800, qty: 112 },
          { code: 'RPWT-RES-002', name: 'Galvanized Gabion Wire Boxes (2x1x1m)', cat: 'Culverts & Gabions', uom: 'Boxes', loc: 'Chesoi Field Depot', thresh: 40, cost: 5400, qty: 95 },
        ],
        entries: [
          { reg: 'road_maintenance_works', code: 'RMW-2026-001', title: 'Kapsowar-Cheptongei-Chebiemit Feeder Grading', sc: 'Marakwet West', ward: 'Kapsowar', lat: 0.9718, lng: 35.5411, status: 'completed', data: { road_class: 'Feeder Road (D/E)', length_km: 18.5, surface_type: 'Murram / Gravel', equipment_deployed: 'Cat 140K Grader + 2 Tippers' } },
          { reg: 'bridge_safety_audits', code: 'BSA-2026-001', title: 'Tot-Ketut River Bailey Bridge Deck Inspection', sc: 'Marakwet East', ward: 'Endo', lat: 1.1821, lng: 35.6588, status: 'active', data: { structure_type: 'Bailey Bridge', structural_rating: 'Minor Scour', span_meters: 24 } },
        ],
        inspections: [
          { code: 'RPWT-INSP-001', facName: 'Chesoi-Chesongoch Escarpment Corridor', sc: 'Marakwet East', score: 74, findings: 'Heavy seasonal runoff eroded two side-mitre drains at Chainage 14+200.', action: 'Deploy gabion crew and clear culvert inlets', due: '2026-03-18', status: 'pending' },
        ],
      },
      {
        docketId: 'agriculture-livestock',
        facs: [
          { code: 'ALFI-FAC-001', name: 'Kapyego Irish Potato Cold Storage Hub', type: 'Agro-Processing Facility', sc: 'Marakwet East', ward: 'Kapyego', lat: 1.0744, lng: 35.4892, cap: '120 Metric Tonnes', status: 'operational', oic: 'Agnes Chesang' },
          { code: 'ALFI-FAC-002', name: 'Bugar Dairy Cooperative Milk Cooling Plant', type: 'Milk Cooling Plant', sc: 'Keiyo North', ward: 'Kamariny', lat: 0.6911, lng: 35.4822, cap: '5,000 Litres/Day', status: 'operational', oic: 'Dr. Collins Biwott' },
        ],
        resources: [
          { code: 'ALFI-RES-001', name: 'Certified Shangi Potato Seed Tubers (50kg)', cat: 'Certified Seeds', uom: 'Bags', loc: 'Kapyego Cold Store', thresh: 100, cost: 3400, qty: 460 },
          { code: 'ALFI-RES-002', name: 'FMD Bivalent Livestock Vaccine Doses', cat: 'Animal Vaccines & AI', uom: 'Vials (100d)', loc: 'Iten Central Vet Lab', thresh: 50, cost: 4200, qty: 185 },
        ],
        entries: [
          { reg: 'subsidy_distributions', code: 'SUB-2026-001', title: 'Highland Dairy & Potato Input Rollout', sc: 'Marakwet West', ward: 'Lelan', lat: 0.8924, lng: 35.4512, status: 'active', data: { value_chain: 'Irish Potato', input_item: 'Certified Shangi Tubers', quantity_distributed: 620, beneficiary_farmers: 410 } },
          { reg: 'livestock_vaccinations', code: 'VET-2026-001', title: 'Kerio Valley Ring Vaccination Exercise', sc: 'Keiyo South', ward: 'Soy North', lat: 0.4812, lng: 35.6122, status: 'completed', data: { disease_target: 'FMD', animals_treated: 8450, extension_officer: 'Dr. Gideon Tarus' } },
        ],
        inspections: [
          { code: 'ALFI-INSP-001', facName: 'Kapyego Irish Potato Cold Storage Hub', sc: 'Marakwet East', score: 94, findings: 'Cold room thermostat calibrated at 4.0°C; grading & packaging conveyor operational.', status: 'none' },
        ],
      },
      {
        docketId: 'education-training',
        facs: [
          { code: 'ETT-FAC-001', name: 'Iten Vocational Training Centre (VTC)', type: 'Vocational Training Centre (VTC)', sc: 'Keiyo North', ward: 'Kamariny', lat: 0.6748, lng: 35.5024, cap: '480 Trainees', status: 'operational', oic: 'Principal David Kiptoo' },
          { code: 'ETT-FAC-002', name: 'Chepkorio Model ECDE Centre', type: 'ECDE Centre', sc: 'Keiyo South', ward: 'Chepkorio', lat: 0.4222, lng: 35.5129, cap: '140 Learners', status: 'operational', oic: 'Madam Joan Kipchumba' },
        ],
        resources: [
          { code: 'ETT-RES-001', name: 'ECDE Numeracy & Literacy Play Kits', cat: 'ECDE Learning Kits', uom: 'Sets', loc: 'County Education Store Iten', thresh: 40, cost: 2900, qty: 195 },
          { code: 'ETT-RES-002', name: 'VTC Arc Welding & Electrical Toolboxes', cat: 'VTC Workshop Equipment', uom: 'Kits', loc: 'Iten VTC Central Workshop', thresh: 15, cost: 16500, qty: 42 },
        ],
        entries: [
          { reg: 'ecde_enrollment_monitoring', code: 'ECDE-2026-001', title: 'Keiyo South Term 1 ECDE Enrollment Census', sc: 'Keiyo South', ward: 'Chepkorio', status: 'active', data: { learners_enrolled: 4820, teachers_assigned: 162, classrooms_functional: 138, feeding_active: 'Yes' } },
          { reg: 'vtc_trainee_programs', code: 'VTC-2026-001', title: 'Iten VTC NITA Grade III Cohort 2026', sc: 'Keiyo North', ward: 'Kamariny', status: 'active', data: { trade_course: 'Electrical Installation', trainees_count: 148, nita_certified: 132 } },
        ],
        inspections: [
          { code: 'ETT-INSP-001', facName: 'Iten Vocational Training Centre (VTC)', sc: 'Keiyo North', score: 89, findings: 'Workshops well ventilated; fire extinguishers serviced. Recommend updating solar lab benches.', status: 'none' },
        ],
      },
      {
        docketId: 'lands-housing-urban',
        facs: [
          { code: 'LPPHUD-FAC-001', name: 'Iten Municipality Urban Service Precinct', type: 'Urban Market Precinct', sc: 'Keiyo North', ward: 'Kamariny', lat: 0.6712, lng: 35.5078, cap: 'Municipal HQ', status: 'operational', oic: 'Planner Esther Kandie' },
        ],
        resources: [
          { code: 'LPPHUD-RES-001', name: 'Concrete Cadastral Survey Beacons', cat: 'Survey Beacons', uom: 'Units', loc: 'Iten Survey Store', thresh: 100, cost: 650, qty: 420 },
          { code: 'LPPHUD-RES-002', name: 'Integrated 120W Solar Streetlight Assemblies', cat: 'Solar Streetlights', uom: 'Units', loc: 'Municipality Works Yard', thresh: 20, cost: 28000, qty: 64 },
        ],
        entries: [
          { reg: 'building_plan_approvals', code: 'BPA-2026-001', title: 'Iten CBD Commercial Mixed-Use Complex', sc: 'Keiyo North', ward: 'Kamariny', lat: 0.6731, lng: 35.5091, status: 'approved', data: { application_type: 'Commercial Building', parcel_ref: 'ITEN/BLOCK-2/148', approval_stage: 'Approved' } },
        ],
        inspections: [
          { code: 'LPPHUD-INSP-001', facName: 'Iten Municipality Urban Service Precinct', sc: 'Keiyo North', score: 86, findings: '84 of 90 CBD solar masts operational; 6 batteries flagged for warranty replacement.', action: 'Replace 6 solar mast battery banks', due: '2026-03-20', status: 'in_progress' },
        ],
      },
      {
        docketId: 'cooperatives-trade',
        facs: [
          { code: 'CTITW-FAC-001', name: 'Cheptongei Modern Agricultural Market', type: 'Modern Market', sc: 'Marakwet West', ward: 'Cheptongei', lat: 0.8921, lng: 35.4892, cap: '380 Trader Stalls', status: 'operational', oic: 'Market Master Paul Rotich' },
        ],
        resources: [
          { code: 'CTITW-RES-001', name: 'Verified 20kg Class III Calibration Weights', cat: 'Calibration Weights', uom: 'Units', loc: 'Weights & Measures Lab Iten', thresh: 10, cost: 9500, qty: 32 },
        ],
        entries: [
          { reg: 'cooperative_societies', code: 'COOP-2026-001', title: 'Chepkorio Highland Dairy Farmers Co-op', sc: 'Keiyo South', ward: 'Chepkorio', status: 'active', data: { coop_sector: 'Dairy Cooperative', active_members: 1840, annual_turnover_kes: 94500000, audit_status: 'Current' } },
        ],
        inspections: [
          { code: 'CTITW-INSP-001', facName: 'Cheptongei Modern Agricultural Market', sc: 'Marakwet West', score: 88, findings: '96% of trader scales calibrated and stamped for 2026.', status: 'none' },
        ],
      },
      {
        docketId: 'sports-youth-culture',
        facs: [
          { code: 'SYAC-FAC-001', name: 'Kamariny Stadium High-Altitude Athletics Track', type: 'County Stadium / Athletics Track', sc: 'Keiyo North', ward: 'Kamariny', lat: 0.6652, lng: 35.5142, cap: '15,000 Capacity', status: 'operational', oic: 'Director Kipruto Maiyo' },
        ],
        resources: [
          { code: 'SYAC-RES-001', name: 'County Athletics Track & Field Training Kits', cat: 'Athletics & Sports Gear', uom: 'Sets', loc: 'Kamariny Sports Store', thresh: 25, cost: 6800, qty: 110 },
        ],
        entries: [
          { reg: 'sports_tournaments', code: 'SPT-2026-001', title: 'Home of Champions High-Altitude Trials', sc: 'Keiyo North', ward: 'Kamariny', lat: 0.6652, lng: 35.5142, status: 'active', data: { discipline: 'Track & Cross-Country', participants_count: 640, venue_name: 'Kamariny Stadium' } },
          { reg: 'beneficiary_records', code: 'BEN-2026-001', title: 'Keiyo South PWD Assistive Wheelchairs & Crutches Cohort', sc: 'Keiyo South', ward: 'Soy North', status: 'active', privacy: 1, data: { programme_name: 'PWD Assistive Devices', beneficiary_group_size: 48, support_value_kes: 1440000, case_notes: 'Restricted social protection disbursement verified by Sub-County Social Welfare Officer.' } },
        ],
        inspections: [
          { code: 'SYAC-INSP-001', facName: 'Kamariny Stadium High-Altitude Athletics Track', sc: 'Keiyo North', score: 85, findings: 'Track surface perimeter secure; changing room plumbing maintenance completed.', status: 'none' },
        ],
      },
      {
        docketId: 'finance-planning',
        facs: [
          { code: 'FEP-FAC-001', name: 'Iten County Revenue & Treasury Operations Hub', type: 'Sub-County Revenue Office', sc: 'Keiyo North', ward: 'Kamariny', lat: 0.6721, lng: 35.5071, cap: 'Central Treasury', status: 'operational', oic: 'CPA Miriam Kiptanui' },
        ],
        resources: [
          { code: 'FEP-RES-001', name: 'Android POS Revenue Collection Handhelds', cat: 'POS Revenue Terminals', uom: 'Devices', loc: 'Treasury Revenue Vault', thresh: 10, cost: 24000, qty: 82 },
        ],
        entries: [
          { reg: 'revenue_collection_audits', code: 'RCA-2026-001', title: 'Iten & Cheptongei Cess Collection Daily Audit', sc: 'Keiyo North', ward: 'Kamariny', status: 'active', data: { collection_centre: 'Iten Main Market & Cess', collected_kes: 842500, banked_kes: 842500, reconciliation_status: 'Matched' } },
        ],
        inspections: [
          { code: 'FEP-INSP-001', facName: 'Iten County Revenue & Treasury Operations Hub', sc: 'Keiyo North', score: 96, findings: 'Zero POS-to-CBK sweeping discrepancy over 30-day rolling audit window.', status: 'none' },
        ],
      },
      {
        docketId: 'public-service-ict',
        facs: [
          { code: 'PSDA-FAC-001', name: 'County Headquarters Server & ICT NOC', type: 'County Data Centre', sc: 'Keiyo North', ward: 'Kamariny', lat: 0.6728, lng: 35.5076, cap: 'Tier-2 County NOC', status: 'operational', oic: 'ICT Director Victor Kimosop' },
        ],
        resources: [
          { code: 'PSDA-RES-001', name: 'Biometric Attendance Terminals (Sub-County Desks)', cat: 'Biometric Terminals', uom: 'Units', loc: 'County ICT Store', thresh: 5, cost: 38000, qty: 18 },
        ],
        entries: [
          { reg: 'ict_infrastructure_tickets', code: 'ICT-2026-001', title: 'Kapsowar & Tot Sub-County Fiber WAN Redundancy', sc: 'Marakwet West', ward: 'Kapsowar', lat: 0.9762, lng: 35.5341, status: 'operational', data: { site_name: 'Kapsowar Sub-County Complex', system_component: 'Fiber WAN Link', uptime_pct: 99.4 } },
        ],
        inspections: [
          { code: 'PSDA-INSP-001', facName: 'County Headquarters Server & ICT NOC', sc: 'Keiyo North', score: 95, findings: 'UPS battery runtime 4.5 hours tested; automated encrypted SQLite/Postgres off-site snapshots verified.', status: 'none' },
        ],
      },
    ];

    const insFac = db.prepare(`
      INSERT INTO docket_facilities (
        id, docket_id, facility_code, name, facility_type, sub_county, ward,
        latitude, longitude, capacity_label, operational_status, officer_in_charge, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'system-seed')
    `);
    const insRes = db.prepare(`
      INSERT INTO docket_resources (
        id, docket_id, resource_code, name, category, unit_of_measure,
        location_label, reorder_threshold, unit_value_kes, status, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', 'system-seed')
    `);
    const insMov = db.prepare(`
      INSERT INTO docket_resource_movements (
        id, docket_id, resource_id, movement_type, quantity_delta, balance_after,
        reference_number, notes, performed_by_id, performed_by_name, performed_by_role
      ) VALUES (?, ?, ?, 'receipt', ?, ?, ?, 'Baseline audited stock receipt', 'system-seed', 'County Stores Officer', 'docket_admin')
    `);
    const insReg = db.prepare(`
      INSERT INTO docket_register_entries (
        id, docket_id, register_key, entry_code, title, sub_county, ward,
        latitude, longitude, status, is_confidential, privacy_restricted,
        data_json, created_by_id, created_by_name
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'system-seed', 'Portfolio Operations Seed')
    `);
    const insInsp = db.prepare(`
      INSERT INTO docket_operational_inspections (
        id, docket_id, inspection_code, facility_name, sub_county, inspection_date,
        inspector_id, inspector_name, compliance_score, findings, corrective_action,
        corrective_due_date, corrective_status
      ) VALUES (?, ?, ?, ?, ?, date('now', '-7 days'), 'system-seed', 'Docket Quality Inspector', ?, ?, ?, ?, ?)
    `);

    for (const s of seeds) {
      for (const f of s.facs) {
        insFac.run(`df-${crypto.randomUUID().slice(0, 8)}`, s.docketId, f.code, f.name, f.type, f.sc, f.ward, f.lat, f.lng, f.cap, f.status, f.oic);
      }
      for (const r of s.resources) {
        const resId = `dr-${crypto.randomUUID().slice(0, 8)}`;
        insRes.run(resId, s.docketId, r.code, r.name, r.cat, r.uom, r.loc, r.thresh, r.cost);
        insMov.run(`drm-${crypto.randomUUID().slice(0, 8)}`, s.docketId, resId, r.qty, r.qty, `GRN-${r.code}`);
      }
      for (const e of s.entries) {
        insReg.run(
          `dre-${crypto.randomUUID().slice(0, 8)}`, s.docketId, e.reg, e.code, e.title,
          e.sc, e.ward, e.lat ?? null, e.lng ?? null, e.status,
          e.privacy ? 1 : 0, e.privacy ? 1 : 0, JSON.stringify(e.data)
        );
      }
      for (const ins of s.inspections) {
        insInsp.run(
          `doi-${crypto.randomUUID().slice(0, 8)}`, s.docketId, ins.code, ins.facName, ins.sc,
          ins.score, ins.findings, ins.action ?? null, ins.due ?? null, ins.status
        );
      }
    }
  }

  private static validateCoords(lat?: any, lng?: any): { lat: number | null; lng: number | null } {
    if (lat === undefined || lat === null || lat === '' || lng === undefined || lng === null || lng === '') {
      return { lat: null, lng: null };
    }
    const latNum = Number(lat);
    const lngNum = Number(lng);
    if (isNaN(latNum) || isNaN(lngNum)) throw new Error('Coordinates must be valid numbers.');
    if (latNum < 0.15 || latNum > 1.45 || lngNum < 35.20 || lngNum > 35.85) {
      throw new Error('Coordinates must fall within Elgeyo-Marakwet County boundaries (0.15°N-1.45°N, 35.20°E-35.85°E).');
    }
    return { lat: latNum, lng: lngNum };
  }

  // --- FACILITIES ---

  public static listFacilities(docketId: string, filters?: { subCounty?: string; status?: string; search?: string }) {
    this.init();
    const db = getDb();
    const conds: string[] = ['docket_id = ?'];
    const params: any[] = [docketId];
    if (filters?.subCounty && filters.subCounty !== 'all') {
      conds.push('sub_county = ?');
      params.push(filters.subCounty);
    }
    if (filters?.status && filters.status !== 'all') {
      conds.push('operational_status = ?');
      params.push(filters.status);
    }
    if (filters?.search?.trim()) {
      conds.push('(name LIKE ? OR facility_code LIKE ? OR ward LIKE ?)');
      const term = `%${filters.search.trim()}%`;
      params.push(term, term, term);
    }
    return db.prepare(`SELECT * FROM docket_facilities WHERE ${conds.join(' AND ')} ORDER BY name ASC`).all(...params);
  }

  public static createFacility(docketId: string, data: any, user: UserSession) {
    this.init();
    const db = getDb();
    if (!data.name || !data.subCounty || !data.ward) {
      throw new Error('Facility name, subCounty, and ward are required.');
    }
    if (!VALID_SUBCOUNTIES.includes(data.subCounty)) {
      throw new Error(`Invalid sub-county '${data.subCounty}'.`);
    }
    const { lat, lng } = this.validateCoords(data.latitude, data.longitude);
    const id = `df-${crypto.randomUUID().slice(0, 8)}`;
    const code = data.facilityCode?.trim() || `${docketId.slice(0, 4).toUpperCase()}-FAC-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

    db.prepare(`
      INSERT INTO docket_facilities (
        id, docket_id, facility_code, name, facility_type, sub_county, ward,
        latitude, longitude, capacity_label, operational_status, officer_in_charge,
        metadata_json, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      docketId,
      code,
      data.name.trim(),
      data.facilityType || getCatalogForDocket(docketId).facilityTypes[0] || 'Operational Facility',
      data.subCounty,
      data.ward.trim(),
      lat,
      lng,
      data.capacityLabel || null,
      data.operationalStatus || 'operational',
      data.officerInCharge || null,
      JSON.stringify(data.metadata || {}),
      user.id
    );

    logAudit({
      userId: user.id,
      userName: user.full_name,
      userRole: user.role,
      action: 'DOCKET_FACILITY_CREATED',
      resourceType: 'DOCKET_FACILITY',
      resourceId: id,
      details: { docketId, code, name: data.name },
    });

    return db.prepare('SELECT * FROM docket_facilities WHERE id = ?').get(id);
  }

  public static updateFacility(docketId: string, facilityId: string, data: any, user: UserSession) {
    this.init();
    const db = getDb();
    const existing = db.prepare('SELECT * FROM docket_facilities WHERE id = ? AND docket_id = ?').get(facilityId, docketId) as any;
    if (!existing) return null;

    const coords = (data.latitude !== undefined || data.longitude !== undefined)
      ? this.validateCoords(data.latitude ?? existing.latitude, data.longitude ?? existing.longitude)
      : { lat: existing.latitude, lng: existing.longitude };

    db.prepare(`
      UPDATE docket_facilities SET
        name = COALESCE(?, name),
        facility_type = COALESCE(?, facility_type),
        sub_county = COALESCE(?, sub_county),
        ward = COALESCE(?, ward),
        latitude = ?,
        longitude = ?,
        capacity_label = COALESCE(?, capacity_label),
        operational_status = COALESCE(?, operational_status),
        officer_in_charge = COALESCE(?, officer_in_charge),
        updated_at = datetime('now')
      WHERE id = ? AND docket_id = ?
    `).run(
      data.name || null,
      data.facilityType || null,
      data.subCounty || null,
      data.ward || null,
      coords.lat,
      coords.lng,
      data.capacityLabel || null,
      data.operationalStatus || null,
      data.officerInCharge || null,
      facilityId,
      docketId
    );

    logAudit({
      userId: user.id,
      userName: user.full_name,
      userRole: user.role,
      action: 'DOCKET_FACILITY_UPDATED',
      resourceType: 'DOCKET_FACILITY',
      resourceId: facilityId,
      details: { docketId, operationalStatus: data.operationalStatus },
    });

    return db.prepare('SELECT * FROM docket_facilities WHERE id = ?').get(facilityId);
  }

  // --- RESOURCES & DYNAMIC MOVEMENTS ---

  public static listResources(docketId: string, filters?: { category?: string; search?: string }) {
    this.init();
    const db = getDb();
    const conds: string[] = ['r.docket_id = ?'];
    const params: any[] = [docketId];
    if (filters?.category && filters.category !== 'all') {
      conds.push('r.category = ?');
      params.push(filters.category);
    }
    if (filters?.search?.trim()) {
      conds.push('(r.name LIKE ? OR r.resource_code LIKE ? OR r.location_label LIKE ?)');
      const term = `%${filters.search.trim()}%`;
      params.push(term, term, term);
    }

    const rows = db.prepare(`
      SELECT r.*,
             COALESCE((SELECT SUM(m.quantity_delta) FROM docket_resource_movements m WHERE m.resource_id = r.id), 0) as current_quantity,
             COALESCE((SELECT COUNT(*) FROM docket_resource_movements m WHERE m.resource_id = r.id), 0) as movement_count
      FROM docket_resources r
      WHERE ${conds.join(' AND ')}
      ORDER BY r.name ASC
    `).all(...params) as any[];

    return rows.map(r => {
      const qty = Number(r.current_quantity) || 0;
      return {
        ...r,
        current_quantity: qty,
        is_low_stock: qty <= Number(r.reorder_threshold),
        total_value_kes: qty * (Number(r.unit_value_kes) || 0),
      };
    });
  }

  public static createResource(docketId: string, data: any, user: UserSession) {
    this.init();
    const db = getDb();
    if (data.current_quantity !== undefined || data.currentQuantity !== undefined) {
      throw new Error('Direct static quantity override is prohibited. Provide initialQuantity to log an audited stock receipt.');
    }
    if (!data.name || !data.category || !data.locationLabel) {
      throw new Error('Resource name, category, and locationLabel are required.');
    }

    const initQty = Number(data.initialQuantity ?? 0);
    if (isNaN(initQty) || initQty < 0) {
      throw new Error('Initial stock quantity cannot be negative.');
    }

    const id = `dr-${crypto.randomUUID().slice(0, 8)}`;
    const code = data.resourceCode?.trim() || `${docketId.slice(0, 4).toUpperCase()}-RES-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

    runSqliteTransaction(() => {
      db.prepare(`
        INSERT INTO docket_resources (
          id, docket_id, resource_code, name, category, unit_of_measure,
          facility_id, location_label, reorder_threshold, unit_value_kes, status, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)
      `).run(
        id,
        docketId,
        code,
        data.name.trim(),
        data.category.trim(),
        data.unitOfMeasure || 'Units',
        data.facilityId || null,
        data.locationLabel.trim(),
        Number(data.reorderThreshold) || 10,
        Number(data.unitValueKes) || 0,
        user.id
      );

      if (initQty > 0) {
        db.prepare(`
          INSERT INTO docket_resource_movements (
            id, docket_id, resource_id, movement_type, quantity_delta, balance_after,
            reference_number, notes, performed_by_id, performed_by_name, performed_by_role
          ) VALUES (?, ?, ?, 'receipt', ?, ?, ?, 'Initial resource registration receipt', ?, ?, ?)
        `).run(
          `drm-${crypto.randomUUID().slice(0, 8)}`,
          docketId,
          id,
          initQty,
          initQty,
          data.referenceNumber || `GRN-${code}`,
          user.id,
          user.full_name,
          user.role
        );
      }
    });

    return this.listResources(docketId).find(r => r.id === id);
  }

  public static recordResourceMovement(docketId: string, resourceId: string, data: any, user: UserSession) {
    this.init();
    const db = getDb();
    const { movementType, quantity, referenceNumber, notes } = data;
    const qtyNum = Math.round(Number(quantity));
    if (!movementType || isNaN(qtyNum) || qtyNum <= 0) {
      throw Object.assign(new Error('movementType and positive quantity are required.'), { statusCode: 400 });
    }
    const validTypes = ['receipt', 'issue', 'adjustment_in', 'adjustment_out'];
    if (!validTypes.includes(movementType)) {
      throw Object.assign(new Error(`Invalid movementType '${movementType}'.`), { statusCode: 400 });
    }
    if (['adjustment_in', 'adjustment_out'].includes(movementType) && !ADJUSTMENT_AUTHORIZED_ROLES.has(user.role)) {
      throw Object.assign(new Error('Access Denied: Stock adjustments require senior docket authority.'), { statusCode: 403 });
    }

    const resource = db.prepare('SELECT * FROM docket_resources WHERE id = ? AND docket_id = ?').get(resourceId, docketId) as any;
    if (!resource) {
      throw Object.assign(new Error('Docket resource not found.'), { statusCode: 404 });
    }

    const delta = ['issue', 'adjustment_out'].includes(movementType) ? -qtyNum : qtyNum;
    let movRow: any;

    runSqliteTransaction(() => {
      const bal = (db.prepare('SELECT COALESCE(SUM(quantity_delta), 0) as b FROM docket_resource_movements WHERE resource_id = ?').get(resourceId) as any)?.b || 0;
      const nextBal = Number(bal) + delta;
      if (nextBal < 0) {
        throw Object.assign(new Error(`Insufficient resource stock: available ${bal}, requested ${qtyNum}.`), { statusCode: 400 });
      }
      const movId = `drm-${crypto.randomUUID().slice(0, 8)}`;
      db.prepare(`
        INSERT INTO docket_resource_movements (
          id, docket_id, resource_id, movement_type, quantity_delta, balance_after,
          reference_number, notes, performed_by_id, performed_by_name, performed_by_role
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        movId,
        docketId,
        resourceId,
        movementType,
        delta,
        nextBal,
        referenceNumber || `MOV-${Date.now().toString().slice(-6)}`,
        notes || null,
        user.id,
        user.full_name,
        user.role
      );
      movRow = db.prepare('SELECT * FROM docket_resource_movements WHERE id = ?').get(movId);
    });

    logAudit({
      userId: user.id,
      userName: user.full_name,
      userRole: user.role,
      action: `DOCKET_RESOURCE_${movementType.toUpperCase()}`,
      resourceType: 'DOCKET_RESOURCE',
      resourceId,
      details: { docketId, delta, balanceAfter: movRow.balance_after },
    });

    return { movement: movRow, current_quantity: movRow.balance_after };
  }

  // --- MANDATE-SPECIFIC REGISTERS ---

  public static listRegisterEntries(
    docketId: string,
    registerKey: string,
    filters?: { subCounty?: string; status?: string; search?: string; maskPrivacy?: boolean }
  ) {
    this.init();
    const db = getDb();
    const conds: string[] = ['docket_id = ?', 'register_key = ?'];
    const params: any[] = [docketId, registerKey];
    if (filters?.subCounty && filters.subCounty !== 'all') {
      conds.push('sub_county = ?');
      params.push(filters.subCounty);
    }
    if (filters?.status && filters.status !== 'all') {
      conds.push('status = ?');
      params.push(filters.status);
    }
    if (filters?.search?.trim()) {
      conds.push('(title LIKE ? OR entry_code LIKE ?)');
      const term = `%${filters.search.trim()}%`;
      params.push(term, term);
    }

    const rows = db.prepare(`SELECT * FROM docket_register_entries WHERE ${conds.join(' AND ')} ORDER BY recorded_date DESC, created_at DESC`).all(...params) as any[];
    return rows.map(r => {
      const parsedData = (() => {
        try { return JSON.parse(r.data_json || '{}'); } catch { return {}; }
      })();
      if (filters?.maskPrivacy && r.privacy_restricted === 1) {
        return {
          ...r,
          title: `[Protected Social Cohort — ${r.entry_code}]`,
          data: {
            programme_name: parsedData.programme_name || 'Protected Social Welfare Cohort',
            beneficiary_group_size: parsedData.beneficiary_group_size ?? null,
            support_value_kes: parsedData.support_value_kes ?? null,
            case_notes: 'Redacted (confidential social welfare record)',
          },
        };
      }
      return {
        ...r,
        data: parsedData,
      };
    });
  }

  public static createRegisterEntry(docketId: string, registerKey: string, body: any, user: UserSession) {
    this.init();
    const db = getDb();
    const catalog = getCatalogForDocket(docketId);
    const schema = catalog.registers.find(r => r.key === registerKey);
    if (!schema) {
      throw new Error(`Register '${registerKey}' is not configured for docket '${docketId}'.`);
    }
    if (!body.title || !body.subCounty) {
      throw new Error('Entry title and subCounty are required.');
    }
    if (!VALID_SUBCOUNTIES.includes(body.subCounty)) {
      throw new Error(`Invalid sub-county '${body.subCounty}'.`);
    }
    const { lat, lng } = this.validateCoords(body.latitude, body.longitude);

    const id = `dre-${crypto.randomUUID().slice(0, 8)}`;
    const code = body.entryCode?.trim() || `${registerKey.slice(0, 3).toUpperCase()}-${new Date().getFullYear()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

    const isRestricted = schema.privacyRestricted ? 1 : (body.privacyRestricted ? 1 : 0);

    db.prepare(`
      INSERT INTO docket_register_entries (
        id, docket_id, register_key, entry_code, title, sub_county, ward,
        latitude, longitude, status, recorded_date, responsible_officer,
        is_confidential, privacy_restricted, data_json, created_by_id, created_by_name
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      docketId,
      registerKey,
      code,
      body.title.trim(),
      body.subCounty,
      body.ward || null,
      lat,
      lng,
      body.status || 'active',
      body.recordedDate || new Date().toISOString().slice(0, 10),
      body.responsibleOfficer || user.full_name,
      isRestricted,
      isRestricted,
      JSON.stringify(body.data || {}),
      user.id,
      user.full_name
    );

    logAudit({
      userId: user.id,
      userName: user.full_name,
      userRole: user.role,
      action: 'DOCKET_REGISTER_ENTRY_CREATED',
      resourceType: 'DOCKET_REGISTER_ENTRY',
      resourceId: id,
      details: { docketId, registerKey, code },
    });

    const created = db.prepare('SELECT * FROM docket_register_entries WHERE id = ?').get(id) as any;
    return { ...created, data: JSON.parse(created.data_json || '{}') };
  }

  public static updateRegisterEntry(docketId: string, registerKey: string, id: string, body: any, user: UserSession) {
    this.init();
    const db = getDb();
    const existing = db.prepare('SELECT * FROM docket_register_entries WHERE id = ? AND docket_id = ? AND register_key = ?').get(id, docketId, registerKey) as any;
    if (!existing) return null;

    const existingData = (() => {
      try { return JSON.parse(existing.data_json || '{}'); } catch { return {}; }
    })();
    const mergedData = body.data ? { ...existingData, ...body.data } : existingData;

    db.prepare(`
      UPDATE docket_register_entries SET
        title = COALESCE(?, title),
        status = COALESCE(?, status),
        responsible_officer = COALESCE(?, responsible_officer),
        data_json = ?,
        updated_at = datetime('now')
      WHERE id = ?
    `).run(body.title || null, body.status || null, body.responsibleOfficer || null, JSON.stringify(mergedData), id);

    logAudit({
      userId: user.id,
      userName: user.full_name,
      userRole: user.role,
      action: 'DOCKET_REGISTER_ENTRY_UPDATED',
      resourceType: 'DOCKET_REGISTER_ENTRY',
      resourceId: id,
      details: { docketId, registerKey, status: body.status },
    });

    const updated = db.prepare('SELECT * FROM docket_register_entries WHERE id = ?').get(id) as any;
    return { ...updated, data: JSON.parse(updated.data_json || '{}') };
  }

  // --- OPERATIONAL INSPECTIONS ---

  public static listOperationalInspections(docketId: string, filters?: { correctiveStatus?: string }) {
    this.init();
    const db = getDb();
    const conds: string[] = ['docket_id = ?'];
    const params: any[] = [docketId];
    if (filters?.correctiveStatus && filters.correctiveStatus !== 'all') {
      conds.push('corrective_status = ?');
      params.push(filters.correctiveStatus);
    }
    return db.prepare(`SELECT * FROM docket_operational_inspections WHERE ${conds.join(' AND ')} ORDER BY inspection_date DESC, created_at DESC`).all(...params);
  }

  public static createOperationalInspection(docketId: string, data: any, user: UserSession) {
    this.init();
    const db = getDb();
    if (!data.subCounty || !data.findings) {
      throw new Error('subCounty and inspection findings are required.');
    }
    if (!VALID_SUBCOUNTIES.includes(data.subCounty)) {
      throw new Error(`Invalid sub-county '${data.subCounty}'.`);
    }

    let facName = data.facilityName || null;
    if (data.facilityId && !facName) {
      const f = db.prepare('SELECT name FROM docket_facilities WHERE id = ? AND docket_id = ?').get(data.facilityId, docketId) as any;
      facName = f?.name || null;
    }

    const id = `doi-${crypto.randomUUID().slice(0, 8)}`;
    const code = `${docketId.slice(0, 4).toUpperCase()}-INSP-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const hasAction = Boolean(data.correctiveAction?.trim());

    db.prepare(`
      INSERT INTO docket_operational_inspections (
        id, docket_id, inspection_code, facility_id, facility_name, sub_county,
        inspection_date, inspector_id, inspector_name, compliance_score, findings,
        corrective_action, corrective_due_date, corrective_status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      docketId,
      code,
      data.facilityId || null,
      facName,
      data.subCounty,
      data.inspectionDate || new Date().toISOString().slice(0, 10),
      user.id,
      user.full_name,
      Math.max(0, Math.min(100, Number(data.complianceScore) || 80)),
      data.findings.trim(),
      data.correctiveAction || null,
      data.correctiveDueDate || null,
      hasAction ? (data.correctiveStatus || 'pending') : 'none'
    );

    logAudit({
      userId: user.id,
      userName: user.full_name,
      userRole: user.role,
      action: 'DOCKET_OPERATIONAL_INSPECTION_RECORDED',
      resourceType: 'DOCKET_OPERATIONAL_INSPECTION',
      resourceId: id,
      details: { docketId, code, complianceScore: data.complianceScore },
    });

    return db.prepare('SELECT * FROM docket_operational_inspections WHERE id = ?').get(id);
  }

  public static updateOperationalInspection(docketId: string, id: string, data: any, user: UserSession) {
    this.init();
    const db = getDb();
    const existing = db.prepare('SELECT * FROM docket_operational_inspections WHERE id = ? AND docket_id = ?').get(id, docketId) as any;
    if (!existing) return null;

    db.prepare(`
      UPDATE docket_operational_inspections SET
        corrective_action = COALESCE(?, corrective_action),
        corrective_due_date = COALESCE(?, corrective_due_date),
        corrective_status = COALESCE(?, corrective_status),
        updated_at = datetime('now')
      WHERE id = ?
    `).run(data.correctiveAction ?? null, data.correctiveDueDate ?? null, data.correctiveStatus ?? null, id);

    logAudit({
      userId: user.id,
      userName: user.full_name,
      userRole: user.role,
      action: 'DOCKET_OPERATIONAL_INSPECTION_UPDATED',
      resourceType: 'DOCKET_OPERATIONAL_INSPECTION',
      resourceId: id,
      details: { docketId, correctiveStatus: data.correctiveStatus },
    });

    return db.prepare('SELECT * FROM docket_operational_inspections WHERE id = ?').get(id);
  }

  // --- DOCKET PERFORMANCE INTELLIGENCE (REAL DATABASE AGGREGATES) ---

  public static getDocketPerformanceIntelligence(
    docketId: string,
    filters?: { financialYear?: string; reportingPeriod?: string; subCounty?: string; facilityId?: string; serviceCategory?: string; status?: string }
  ) {
    this.init();
    const db = getDb();

    // Projects
    const projConds: string[] = ['docket_id = ?'];
    const projParams: any[] = [docketId];
    if (filters?.financialYear && filters.financialYear !== 'all') {
      projConds.push('financial_year = ?');
      projParams.push(filters.financialYear);
    }
    if (filters?.subCounty && filters.subCounty !== 'all') {
      projConds.push('sub_county = ?');
      projParams.push(filters.subCounty);
    }
    if (filters?.status && filters.status !== 'all') {
      projConds.push('status = ?');
      projParams.push(filters.status);
    }

    const projStats = db.prepare(`
      SELECT COUNT(*) as total,
             SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed,
             SUM(CASE WHEN status = 'ongoing' THEN 1 ELSE 0 END) as ongoing,
             SUM(CASE WHEN status = 'delayed' THEN 1 ELSE 0 END) as delayed,
             COALESCE(AVG(progress_percentage), 0) as avg_progress,
             COALESCE(SUM(budget_allocated), 0) as project_budget,
             COALESCE(SUM(expenditure_to_date), 0) as project_expenditure
      FROM projects WHERE ${projConds.join(' AND ')}
    `).get(...projParams) as any;

    // Treasury Budget & Expenditure
    let approvedBudget = 0;
    let postedExpenditure = 0;
    try {
      const fyFilter = filters?.financialYear && filters.financialYear !== 'all' ? ' AND financial_year = ?' : '';
      const fyParams = filters?.financialYear && filters.financialYear !== 'all' ? [docketId, filters.financialYear] : [docketId];
      approvedBudget = (db.prepare(`SELECT COALESCE(SUM(current_amount), 0) as t FROM budget_allocations WHERE docket_id = ? AND status IN ('approved', 'revised')${fyFilter}`).get(...fyParams) as any)?.t || 0;
      postedExpenditure = (db.prepare(`SELECT COALESCE(SUM(amount), 0) as t FROM expenditures WHERE docket_id = ? AND status IN ('approved', 'posted')${fyFilter}`).get(...fyParams) as any)?.t || 0;
    } catch {}
    const effectiveBudget = approvedBudget > 0 ? approvedBudget : (projStats?.project_budget || 0);
    const effectiveExp = postedExpenditure > 0 ? postedExpenditure : (projStats?.project_expenditure || 0);
    const budgetAbsorptionPct = effectiveBudget > 0 ? Math.round((effectiveExp / effectiveBudget) * 100) : 0;

    // Facilities (combine health_facilities for health-services + docket_facilities)
    let facilitiesTotal = 0;
    let facilitiesOperational = 0;
    if (docketId === 'health-services') {
      const scCond = filters?.subCounty && filters.subCounty !== 'all' ? ' AND sub_county = ?' : '';
      const scParams = filters?.subCounty && filters.subCounty !== 'all' ? [filters.subCounty] : [];
      const hfRow = db.prepare(`
        SELECT COUNT(*) as total, SUM(CASE WHEN operational_status = 'operational' THEN 1 ELSE 0 END) as op
        FROM health_facilities WHERE 1=1${scCond}
      `).get(...scParams) as any;
      facilitiesTotal += hfRow?.total || 0;
      facilitiesOperational += hfRow?.op || 0;
    }
    const dfConds = ['docket_id = ?'];
    const dfParams: any[] = [docketId];
    if (filters?.subCounty && filters.subCounty !== 'all') {
      dfConds.push('sub_county = ?');
      dfParams.push(filters.subCounty);
    }
    const dfRow = db.prepare(`
      SELECT COUNT(*) as total, SUM(CASE WHEN operational_status = 'operational' THEN 1 ELSE 0 END) as op
      FROM docket_facilities WHERE ${dfConds.join(' AND ')}
    `).get(...dfParams) as any;
    facilitiesTotal += dfRow?.total || 0;
    facilitiesOperational += dfRow?.op || 0;

    // Service Delivery Records (new unified engine)
    let sdStats = { total: 0, resolved: 0, overdue: 0, escalated: 0, avg_resolution_hours: 0 };
    try {
      const sdConds: string[] = ['docket_id = ?'];
      const sdParams: any[] = [docketId];
      if (filters?.subCounty && filters.subCounty !== 'all') {
        sdConds.push('sub_county = ?');
        sdParams.push(filters.subCounty);
      }
      if (filters?.facilityId && filters.facilityId !== 'all') {
        sdConds.push('facility_id = ?');
        sdParams.push(filters.facilityId);
      }
      if (filters?.serviceCategory && filters.serviceCategory !== 'all') {
        sdConds.push('service_category = ?');
        sdParams.push(filters.serviceCategory);
      }
      if (filters?.status && filters.status !== 'all') {
        sdConds.push('status = ?');
        sdParams.push(filters.status);
      }
      sdStats = db.prepare(`
        SELECT COUNT(*) as total,
               SUM(CASE WHEN status IN ('resolved', 'closed') THEN 1 ELSE 0 END) as resolved,
               SUM(CASE WHEN status NOT IN ('resolved', 'closed', 'rejected', 'cancelled') AND sla_due_at IS NOT NULL AND datetime(sla_due_at) < datetime('now') THEN 1 ELSE 0 END) as overdue,
               SUM(CASE WHEN status = 'escalated' OR escalation_level > 0 THEN 1 ELSE 0 END) as escalated,
               COALESCE(AVG(resolution_time_hours), 0) as avg_resolution_hours
        FROM service_delivery_records WHERE ${sdConds.join(' AND ')}
      `).get(...sdParams) as any;
    } catch {}

    // Inspections & Corrective Actions
    let openCorrectiveActions = 0;
    let avgComplianceScore = 0;
    try {
      const doi = db.prepare(`
        SELECT COALESCE(AVG(compliance_score), 0) as avg_score,
               SUM(CASE WHEN corrective_status IN ('pending', 'in_progress', 'overdue') THEN 1 ELSE 0 END) as open_actions
        FROM docket_operational_inspections WHERE docket_id = ?
      `).get(docketId) as any;
      avgComplianceScore = Math.round(doi?.avg_score || 0);
      openCorrectiveActions = doi?.open_actions || 0;
      if (docketId === 'health-services') {
        const hfi = db.prepare(`
          SELECT COALESCE(AVG(compliance_score), 0) as avg_score,
                 SUM(CASE WHEN corrective_status IN ('pending', 'in_progress', 'overdue') THEN 1 ELSE 0 END) as open_actions
          FROM health_facility_inspections
        `).get() as any;
        if (hfi?.avg_score) avgComplianceScore = Math.round(hfi.avg_score);
        openCorrectiveActions += hfi?.open_actions || 0;
      }
    } catch {}

    // Staff & KPIs
    let activeStaff = 0;
    let kpiAttainmentPct = 0;
    try {
      activeStaff = (db.prepare(`SELECT COUNT(*) as c FROM staff_records WHERE docket_id = ? AND is_archived = 0`).get(docketId) as any)?.c || 0;
      const kpis = db.prepare(`SELECT actual_value, target_value FROM docket_kpis WHERE docket_id = ?`).all(docketId) as any[];
      if (kpis.length > 0) {
        kpiAttainmentPct = Math.round(
          kpis.reduce((s, k) => s + (k.target_value > 0 ? Math.min(100, (k.actual_value / k.target_value) * 100) : 0), 0) / kpis.length
        );
      }
    } catch {}

    // Low stock alerts
    let lowStockResources = this.listResources(docketId).filter(r => r.is_low_stock).length;
    if (docketId === 'health-services') {
      const healthLow = (db.prepare(`
        SELECT COUNT(*) as c FROM (
          SELECT i.id, i.reorder_threshold,
                 COALESCE((SELECT SUM(m.quantity_delta) FROM medical_stock_movements m WHERE m.inventory_id = i.id), 0) as qty
          FROM health_medicine_inventory i
        ) WHERE qty <= reorder_threshold
      `).get() as any)?.c || 0;
      lowStockResources += healthLow;
    }

    const slaCompliancePct = (sdStats?.total || 0) > 0
      ? Math.round((((sdStats.total || 0) - (sdStats.overdue || 0)) / sdStats.total) * 100)
      : 100;

    return {
      docketId,
      generatedAt: new Date().toISOString(),
      projectsTotal: projStats?.total || 0,
      projectsCompleted: projStats?.completed || 0,
      projectsOngoing: projStats?.ongoing || 0,
      projectsDelayed: projStats?.delayed || 0,
      avgProjectProgressPct: Math.round(projStats?.avg_progress || 0),
      approvedBudget: effectiveBudget,
      postedExpenditure: effectiveExp,
      budgetAbsorptionPct,
      facilitiesTotal,
      facilitiesOperational,
      serviceDeliveryTotal: sdStats?.total || 0,
      serviceDeliveryResolved: sdStats?.resolved || 0,
      serviceDeliveryOverdue: sdStats?.overdue || 0,
      serviceDeliveryEscalated: sdStats?.escalated || 0,
      avgResolutionHours: Math.round((sdStats?.avg_resolution_hours || 0) * 10) / 10,
      slaCompliancePct,
      avgComplianceScore,
      openCorrectiveActions,
      lowStockResources,
      activeStaff,
      kpiAttainmentPct,
    };
  }
}
