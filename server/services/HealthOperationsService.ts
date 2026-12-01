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

const PATIENT_PII_FIELDS = [
  'patient_name',
  'patientName',
  'patient_id',
  'patientId',
  'national_id',
  'nationalId',
  'phone',
  'patient_phone',
  'patientPhone',
  'diagnosis',
  'patient_diagnosis',
  'medical_record_no',
  'medicalRecordNo',
  'nhif_no',
  'sha_no',
  'date_of_birth',
  'dob',
];

export class ForbiddenOperationError extends Error {
  public statusCode = 403;
}

export class ValidationOperationError extends Error {
  public statusCode = 400;
}

export class NotFoundOperationError extends Error {
  public statusCode = 404;
}

export class HealthOperationsService {
  private static initialized = false;

  public static init(): void {
    if (this.initialized) return;
    const db = getDb();

    // Ensure base tables exist cleanly (never drop)
    db.exec(`
      CREATE TABLE IF NOT EXISTS health_facilities (
        id TEXT PRIMARY KEY,
        facility_code TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL,
        facility_level TEXT NOT NULL DEFAULT 'Level 2',
        ownership TEXT NOT NULL DEFAULT 'County Government',
        sub_county TEXT NOT NULL,
        ward TEXT NOT NULL,
        latitude REAL,
        longitude REAL,
        bed_capacity INTEGER NOT NULL DEFAULT 0,
        maternity_beds INTEGER NOT NULL DEFAULT 0,
        clinical_staff_count INTEGER NOT NULL DEFAULT 0,
        cold_chain_status TEXT NOT NULL DEFAULT 'operational',
        essential_drug_stock_pct REAL NOT NULL DEFAULT 0,
        operational_status TEXT NOT NULL DEFAULT 'operational',
        facility_in_charge TEXT,
        created_by TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS health_monthly_reports (
        id TEXT PRIMARY KEY,
        facility_id TEXT NOT NULL,
        report_month TEXT NOT NULL,
        outpatient_visits INTEGER NOT NULL DEFAULT 0,
        inpatient_admissions INTEGER NOT NULL DEFAULT 0,
        skilled_deliveries INTEGER NOT NULL DEFAULT 0,
        immunizations_given INTEGER NOT NULL DEFAULT 0,
        stockout_alerts TEXT,
        submitted_by TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (facility_id) REFERENCES health_facilities(id) ON DELETE CASCADE
      );
    `);

    // Safely extend health_facilities
    const hfCols = new Set((db.prepare('PRAGMA table_info(health_facilities)').all() as any[]).map(c => c.name));
    const hfAdditions: Array<[string, string]> = [
      ['docket_id', "TEXT NOT NULL DEFAULT 'health-services'"],
      ['facility_category', "TEXT NOT NULL DEFAULT 'Dispensary'"],
      ['location_details', 'TEXT'],
      ['available_departments', "TEXT NOT NULL DEFAULT '[]'"],
      ['medical_equipment', "TEXT NOT NULL DEFAULT '[]'"],
      ['staffing_summary', "TEXT NOT NULL DEFAULT '{}'"],
      ['updated_by', 'TEXT'],
    ];
    for (const [col, def] of hfAdditions) {
      if (!hfCols.has(col)) {
        db.exec(`ALTER TABLE health_facilities ADD COLUMN ${col} ${def}`);
      }
    }

    // Safely extend health_monthly_reports
    const hmrCols = new Set((db.prepare('PRAGMA table_info(health_monthly_reports)').all() as any[]).map(c => c.name));
    const hmrAdditions: Array<[string, string]> = [
      ['docket_id', "TEXT NOT NULL DEFAULT 'health-services'"],
      ['reporting_period', 'TEXT'],
      ['medical_outreach_sessions', 'INTEGER NOT NULL DEFAULT 0'],
      ['outreach_beneficiaries', 'INTEGER NOT NULL DEFAULT 0'],
      ['equipment_availability_pct', 'REAL NOT NULL DEFAULT 0'],
      ['medicine_availability_pct', 'REAL NOT NULL DEFAULT 0'],
      ['service_interruptions', 'INTEGER NOT NULL DEFAULT 0'],
      ['interruption_notes', 'TEXT'],
    ];
    for (const [col, def] of hmrAdditions) {
      if (!hmrCols.has(col)) {
        db.exec(`ALTER TABLE health_monthly_reports ADD COLUMN ${col} ${def}`);
      }
    }

    // Create normalized inventory, movement ledger, and inspection tables
    db.exec(`
      CREATE TABLE IF NOT EXISTS health_medicine_inventory (
        id TEXT PRIMARY KEY,
        docket_id TEXT NOT NULL DEFAULT 'health-services',
        item_code TEXT UNIQUE NOT NULL,
        item_name TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'Essential Medicines',
        unit_of_measure TEXT NOT NULL DEFAULT 'Packs',
        batch_number TEXT NOT NULL,
        expiry_date TEXT NOT NULL,
        supplier_name TEXT NOT NULL,
        delivery_date TEXT NOT NULL,
        facility_id TEXT NOT NULL,
        storage_location TEXT NOT NULL,
        reorder_threshold INTEGER NOT NULL DEFAULT 50,
        unit_cost_kes REAL NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'active',
        created_by TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (facility_id) REFERENCES health_facilities(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_hmi_fac ON health_medicine_inventory(facility_id);
      CREATE INDEX IF NOT EXISTS idx_hmi_exp ON health_medicine_inventory(expiry_date);

      CREATE TABLE IF NOT EXISTS medical_stock_movements (
        id TEXT PRIMARY KEY,
        docket_id TEXT NOT NULL DEFAULT 'health-services',
        inventory_id TEXT NOT NULL,
        facility_id TEXT NOT NULL,
        movement_type TEXT NOT NULL,
        quantity_delta INTEGER NOT NULL,
        balance_after INTEGER NOT NULL,
        reference_number TEXT NOT NULL,
        counterparty TEXT,
        notes TEXT,
        performed_by_id TEXT NOT NULL,
        performed_by_name TEXT NOT NULL,
        performed_by_role TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (inventory_id) REFERENCES health_medicine_inventory(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_msm_inv ON medical_stock_movements(inventory_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_msm_fac ON medical_stock_movements(facility_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS health_facility_inspections (
        id TEXT PRIMARY KEY,
        docket_id TEXT NOT NULL DEFAULT 'health-services',
        inspection_code TEXT UNIQUE NOT NULL,
        facility_id TEXT NOT NULL,
        inspection_date TEXT NOT NULL,
        inspector_id TEXT NOT NULL,
        inspector_name TEXT NOT NULL,
        compliance_score INTEGER NOT NULL DEFAULT 80,
        cold_chain_verified INTEGER NOT NULL DEFAULT 1,
        drug_store_verified INTEGER NOT NULL DEFAULT 1,
        sanitation_rating TEXT NOT NULL DEFAULT 'Satisfactory',
        findings TEXT NOT NULL,
        corrective_action TEXT,
        corrective_due_date TEXT,
        corrective_status TEXT NOT NULL DEFAULT 'none',
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (facility_id) REFERENCES health_facilities(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_hfi_fac ON health_facility_inspections(facility_id);
    `);

    this.seedBaselineData();
    this.initialized = true;
  }

  private static seedBaselineData(): void {
    const db = getDb();

    const facCount = (db.prepare('SELECT COUNT(*) as c FROM health_facilities').get() as any)?.c || 0;
    if (facCount === 0) {
      const seedFacilities = [
        {
          id: 'hf-iten-crh',
          code: 'EMC/HLTH/001',
          name: 'Iten County Referral Hospital',
          level: 'Level 5',
          category: 'County Referral Hospital',
          subCounty: 'Keiyo North',
          ward: 'Kamariny',
          lat: 0.6725,
          lng: 35.5089,
          beds: 220,
          matBeds: 42,
          staff: 184,
          coldChain: 'operational',
          drugPct: 86,
          status: 'operational',
          inCharge: 'Dr. Kipchoge Kiplagat (Medical Superintendent)',
          depts: ['Outpatient', 'Emergency & Trauma', 'Maternity & NBU', 'Surgical Theatre', 'Laboratory', 'Radiology', 'Pharmacy', 'ICU/HDU'],
          equip: ['Digital X-Ray Unit', 'Haematology Analyzer', 'Cold Chain Walk-In Vaccine Store', 'Autoclave Sterilizer', 'Oxygen PSA Plant'],
          staffSummary: { doctors: 24, clinicalOfficers: 38, nurses: 92, pharmacists: 12, labTechs: 18 },
        },
        {
          id: 'hf-tambach-sch',
          code: 'EMC/HLTH/002',
          name: 'Tambach Sub-County Hospital',
          level: 'Level 4',
          category: 'Sub-County Hospital',
          subCounty: 'Keiyo North',
          ward: 'Tambach',
          lat: 0.6021,
          lng: 35.5342,
          beds: 72,
          matBeds: 18,
          staff: 64,
          coldChain: 'operational',
          drugPct: 78,
          status: 'operational',
          inCharge: 'Dr. Beatrice Chebet',
          depts: ['Outpatient', 'Maternity', 'Inpatient Wards', 'Laboratory', 'Pharmacy', 'Dental'],
          equip: ['Ultrasound Machine', 'Solar Vaccine Refrigerator', 'GeneXpert TB Analyzer'],
          staffSummary: { doctors: 5, clinicalOfficers: 14, nurses: 34, pharmacists: 4, labTechs: 7 },
        },
        {
          id: 'hf-tot-sch',
          code: 'EMC/HLTH/003',
          name: 'Tot Sub-County Hospital',
          level: 'Level 4',
          category: 'Sub-County Hospital',
          subCounty: 'Marakwet East',
          ward: 'Endo',
          lat: 1.1892,
          lng: 35.6641,
          beds: 64,
          matBeds: 16,
          staff: 52,
          coldChain: 'faulty',
          drugPct: 62,
          status: 'operational',
          inCharge: 'Dr. Evans Komen',
          depts: ['Outpatient', 'Emergency', 'Maternity', 'Inpatient', 'Laboratory', 'Pharmacy'],
          equip: ['Backup Generator 80kVA', 'Ultrasound Scanner', 'Cold Chain Freezer (Servicing)'],
          staffSummary: { doctors: 4, clinicalOfficers: 11, nurses: 28, pharmacists: 3, labTechs: 6 },
        },
        {
          id: 'hf-chebiemit-sch',
          code: 'EMC/HLTH/004',
          name: 'Chebiemit Sub-County Hospital',
          level: 'Level 4',
          category: 'Sub-County Hospital',
          subCounty: 'Marakwet West',
          ward: 'Moiben/Kuserwo',
          lat: 0.8794,
          lng: 35.4698,
          beds: 54,
          matBeds: 14,
          staff: 46,
          coldChain: 'operational',
          drugPct: 74,
          status: 'operational',
          inCharge: 'CO Moses Kandie',
          depts: ['Outpatient', 'Maternity', 'Laboratory', 'Pharmacy', 'MCH/Immunization'],
          equip: ['Solar Cold Chain Unit', 'Chemistry Analyzer', 'Delivery Beds (6)'],
          staffSummary: { doctors: 2, clinicalOfficers: 10, nurses: 26, pharmacists: 3, labTechs: 5 },
        },
        {
          id: 'hf-kapsowar-disp',
          code: 'EMC/HLTH/005',
          name: 'Kamwosor Health Centre',
          level: 'Level 3',
          category: 'Health Centre',
          subCounty: 'Keiyo South',
          ward: 'Metkei',
          lat: 0.3712,
          lng: 35.5425,
          beds: 22,
          matBeds: 8,
          staff: 24,
          coldChain: 'operational',
          drugPct: 48,
          status: 'operational',
          inCharge: 'NO Grace Jerop',
          depts: ['Outpatient', 'Maternity Wing', 'Immunization', 'Pharmacy'],
          equip: ['WHO PQS Vaccine Fridge', 'Microscopy Unit'],
          staffSummary: { doctors: 0, clinicalOfficers: 5, nurses: 14, pharmacists: 2, labTechs: 3 },
        },
      ];

      const insFac = db.prepare(`
        INSERT INTO health_facilities (
          id, docket_id, facility_code, name, facility_level, facility_category, ownership,
          sub_county, ward, latitude, longitude, bed_capacity, maternity_beds, clinical_staff_count,
          cold_chain_status, essential_drug_stock_pct, operational_status, facility_in_charge,
          available_departments, medical_equipment, staffing_summary, created_by
        ) VALUES (?, 'health-services', ?, ?, ?, ?, 'County Government', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'system-seed')
      `);
      for (const f of seedFacilities) {
        insFac.run(
          f.id, f.code, f.name, f.level, f.category, f.subCounty, f.ward,
          f.lat, f.lng, f.beds, f.matBeds, f.staff, f.coldChain, f.drugPct,
          f.status, f.inCharge, JSON.stringify(f.depts), JSON.stringify(f.equip), JSON.stringify(f.staffSummary)
        );
      }
    }

    const invCount = (db.prepare('SELECT COUNT(*) as c FROM health_medicine_inventory').get() as any)?.c || 0;
    if (invCount === 0) {
      const existingFacilities = db.prepare('SELECT id FROM health_facilities ORDER BY facility_code ASC').all() as any[];
      if (existingFacilities.length > 0) {
        const primaryId = existingFacilities[0].id;
        const secondaryId = existingFacilities[1]?.id || primaryId;
        const thirdId = existingFacilities[2]?.id || primaryId;

        const seedStock = [
          {
            id: 'hmi-amox-500',
            code: 'MED-001',
            name: 'Amoxicillin 500mg Capsules (1000s)',
            cat: 'Antibiotics',
            uom: 'Tins',
            batch: 'KEMSA-26-A104',
            expiry: '2027-08-31',
            supplier: 'KEMSA',
            delivery: '2026-01-14',
            facId: primaryId,
            loc: 'Central Bulk Pharmacy Store — Rack B2',
            thresh: 60,
            cost: 1450,
            qty: 420,
          },
          {
            id: 'hmi-alu-6x4',
            code: 'MED-002',
            name: 'Artemether-Lumefantrine 20/120mg (30s)',
            cat: 'Antimalarials',
            uom: 'Boxes',
            batch: 'KEMSA-26-M088',
            expiry: '2026-07-15',
            supplier: 'KEMSA',
            delivery: '2026-01-14',
            facId: thirdId,
            loc: 'Kerio Valley Malaria Buffer Store',
            thresh: 100,
            cost: 2800,
            qty: 85,
          },
          {
            id: 'hmi-oxy-10iu',
            code: 'MED-003',
            name: 'Oxytocin 10 IU/ml Injection (10s)',
            cat: 'Maternal & Neonatal',
            uom: 'Packs',
            batch: 'MEDS-26-OX41',
            expiry: '2026-12-30',
            supplier: 'MEDS Kenya',
            delivery: '2026-02-02',
            facId: primaryId,
            loc: 'Cold Chain Maternity Store — Fridge 1',
            thresh: 40,
            cost: 1850,
            qty: 165,
          },
          {
            id: 'hmi-ors-zinc',
            code: 'MED-004',
            name: 'ORS & Zinc Co-Pack Paediatric',
            cat: 'Paediatric Care',
            uom: 'Cartons',
            batch: 'KEMSA-26-PZ19',
            expiry: '2027-04-30',
            supplier: 'KEMSA',
            delivery: '2026-02-10',
            facId: secondaryId,
            loc: 'Tambach Dispensary Bulk Store',
            thresh: 50,
            cost: 1200,
            qty: 140,
          },
          {
            id: 'hmi-iv-ringer',
            code: 'MED-005',
            name: 'Ringers Lactate 500ml IV Infusion',
            cat: 'IV Fluids & Consumables',
            uom: 'Cartons (20s)',
            batch: 'REV-26-RL72',
            expiry: '2027-11-30',
            supplier: 'Revital Healthcare EPZ',
            delivery: '2026-02-18',
            facId: primaryId,
            loc: 'Emergency Trauma Pharmacy Bay',
            thresh: 80,
            cost: 2100,
            qty: 290,
          },
          {
            id: 'hmi-gloves-nitrile',
            code: 'SUP-006',
            name: 'Sterile Surgical Gloves Size 7.5 (50 Pairs)',
            cat: 'Medical Consumables',
            uom: 'Boxes',
            batch: 'MEDS-26-SG55',
            expiry: '2028-03-31',
            supplier: 'MEDS Kenya',
            delivery: '2026-02-20',
            facId: primaryId,
            loc: 'Theatre Consumables Store',
            thresh: 120,
            cost: 1600,
            qty: 95,
          },
        ];

        const insInv = db.prepare(`
          INSERT INTO health_medicine_inventory (
            id, docket_id, item_code, item_name, category, unit_of_measure, batch_number,
            expiry_date, supplier_name, delivery_date, facility_id, storage_location,
            reorder_threshold, unit_cost_kes, status, created_by
          ) VALUES (?, 'health-services', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', 'system-seed')
        `);
        const insMov = db.prepare(`
          INSERT INTO medical_stock_movements (
            id, docket_id, inventory_id, facility_id, movement_type, quantity_delta, balance_after,
            reference_number, counterparty, notes, performed_by_id, performed_by_name, performed_by_role
          ) VALUES (?, 'health-services', ?, ?, 'receipt', ?, ?, ?, ?, ?, 'system-seed', 'County Pharmacist (Seed)', 'chief_officer')
        `);

        for (const item of seedStock) {
          insInv.run(
            item.id, item.code, item.name, item.cat, item.uom, item.batch,
            item.expiry, item.supplier, item.delivery, item.facId, item.loc, item.thresh, item.cost
          );
          insMov.run(
            `msm-${crypto.randomUUID().slice(0, 8)}`,
            item.id,
            item.facId,
            item.qty,
            item.qty,
            `GRN-${item.code}-2026`,
            item.supplier,
            `Verified initial consignment delivery from ${item.supplier}`,
          );
        }
      }
    }

    const repCount = (db.prepare('SELECT COUNT(*) as c FROM health_monthly_reports').get() as any)?.c || 0;
    if (repCount === 0) {
      const facs = db.prepare('SELECT id, essential_drug_stock_pct FROM health_facilities LIMIT 5').all() as any[];
      const insRep = db.prepare(`
        INSERT INTO health_monthly_reports (
          id, docket_id, facility_id, report_month, reporting_period, outpatient_visits,
          inpatient_admissions, skilled_deliveries, immunizations_given, medical_outreach_sessions,
          outreach_beneficiaries, equipment_availability_pct, medicine_availability_pct,
          service_interruptions, interruption_notes, stockout_alerts, submitted_by
        ) VALUES (?, 'health-services', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const samples = [
        { opd: 6420, ipd: 890, del: 248, imm: 1120, out: 8, ben: 1340, eq: 94, int: 0, note: 'Full clinical schedule maintained' },
        { opd: 2940, ipd: 310, del: 94, imm: 580, out: 6, ben: 790, eq: 88, int: 0, note: 'Normal facility operations' },
        { opd: 2380, ipd: 245, del: 78, imm: 615, out: 10, ben: 1120, eq: 76, int: 1, note: 'Cold-chain freezer compressor scheduled for replacement' },
        { opd: 2150, ipd: 192, del: 68, imm: 495, out: 5, ben: 640, eq: 85, int: 0, note: 'All maternal and OPD units operational' },
        { opd: 1420, ipd: 58, del: 32, imm: 410, out: 4, ben: 520, eq: 82, int: 1, note: 'Temporary antimalarial reorder submitted' },
      ];
      facs.forEach((f, idx) => {
        const s = samples[idx % samples.length];
        insRep.run(
          `hmr-seed-${idx + 1}`,
          f.id,
          '2026-02',
          '2026-02',
          s.opd,
          s.ipd,
          s.del,
          s.imm,
          s.out,
          s.ben,
          s.eq,
          f.essential_drug_stock_pct || 75,
          s.int,
          s.note,
          s.int > 0 ? s.note : null,
          'Health Records Information Officer'
        );
      });
    }

    const inspCount = (db.prepare('SELECT COUNT(*) as c FROM health_facility_inspections').get() as any)?.c || 0;
    if (inspCount === 0) {
      const facs = db.prepare('SELECT id FROM health_facilities LIMIT 3').all() as any[];
      const insInsp = db.prepare(`
        INSERT INTO health_facility_inspections (
          id, docket_id, inspection_code, facility_id, inspection_date, inspector_id, inspector_name,
          compliance_score, cold_chain_verified, drug_store_verified, sanitation_rating, findings,
          corrective_action, corrective_due_date, corrective_status
        ) VALUES (?, 'health-services', ?, ?, ?, 'system-seed', ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      if (facs[0]) {
        insInsp.run(
          'hfi-seed-1', 'HFI-2026-001', facs[0].id, '2026-02-12', 'County Quality Assurance Team',
          92, 1, 1, 'Excellent',
          'ICU, theatre sterilization, and bulk pharmacy store comply with KMPDC standards. Minor bin-card lag on surgical gloves noted.',
          'Automate daily pharmacy bin-card reconciliation in EMC 360', '2026-03-15', 'in_progress'
        );
      }
      if (facs[2]) {
        insInsp.run(
          'hfi-seed-2', 'HFI-2026-002', facs[2].id, '2026-02-19', 'Sub-County Public Health Officer',
          71, 0, 1, 'Satisfactory',
          'Cold-chain solar compressor running above 8C threshold; vaccines shifted to secondary solar unit.',
          'Install replacement Danfoss compressor and temperature logger', '2026-03-05', 'pending'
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
    if (isNaN(latNum) || isNaN(lngNum)) {
      throw new ValidationOperationError('GPS coordinates must be numeric.');
    }
    if (latNum < 0.15 || latNum > 1.45 || lngNum < 35.20 || lngNum > 35.85) {
      throw new ValidationOperationError('Facility GPS coordinates must lie within Elgeyo-Marakwet County (0.15°N-1.45°N, 35.20°E-35.85°E).');
    }
    return { lat: latNum, lng: lngNum };
  }

  private static assertNoPatientPii(payload: Record<string, any>): void {
    if (!payload || typeof payload !== 'object') return;
    for (const key of Object.keys(payload)) {
      if (PATIENT_PII_FIELDS.includes(key) && payload[key] !== undefined && payload[key] !== null && payload[key] !== '') {
        throw new ValidationOperationError(
          `Confidentiality Violation: Patient-level PII field '${key}' is strictly prohibited in operational health aggregates.`
        );
      }
    }
  }

  private static enrichFacilityRow(row: any) {
    if (!row) return null;
    const parseJson = (val: any, fallback: any) => {
      try { return typeof val === 'string' ? JSON.parse(val) : (val ?? fallback); } catch { return fallback; }
    };
    return {
      ...row,
      available_departments: parseJson(row.available_departments, []),
      medical_equipment: parseJson(row.medical_equipment, []),
      staffing_summary: parseJson(row.staffing_summary, {}),
    };
  }

  public static listFacilities(filters?: { subCounty?: string; ward?: string; level?: string; category?: string; status?: string; search?: string }) {
    this.init();
    const db = getDb();
    const conds: string[] = ['1=1'];
    const params: any[] = [];
    if (filters?.subCounty && filters.subCounty !== 'all') {
      conds.push('sub_county = ?');
      params.push(filters.subCounty);
    }
    if (filters?.ward && filters.ward !== 'all') {
      conds.push('ward = ?');
      params.push(filters.ward);
    }
    if (filters?.level && filters.level !== 'all') {
      conds.push('facility_level = ?');
      params.push(filters.level);
    }
    if (filters?.category && filters.category !== 'all') {
      conds.push('facility_category = ?');
      params.push(filters.category);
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

    const rows = db.prepare(`SELECT * FROM health_facilities WHERE ${conds.join(' AND ')} ORDER BY facility_level DESC, name ASC`).all(...params) as any[];
    return rows.map(r => this.enrichFacilityRow(r));
  }

  public static getFacilityById(id: string) {
    this.init();
    const db = getDb();
    const row = db.prepare('SELECT * FROM health_facilities WHERE id = ?').get(id) as any;
    if (!row) return null;
    const inventory = this.listInventory({ facilityId: id });
    const reports = db.prepare('SELECT * FROM health_monthly_reports WHERE facility_id = ? ORDER BY report_month DESC').all(id);
    const inspections = db.prepare('SELECT * FROM health_facility_inspections WHERE facility_id = ? ORDER BY inspection_date DESC').all(id);
    return {
      ...this.enrichFacilityRow(row),
      inventory,
      reports,
      inspections,
    };
  }

  public static createFacility(data: any, user: UserSession) {
    this.init();
    const db = getDb();
    if (!data.name || !data.subCounty || !data.ward) {
      throw new ValidationOperationError('Facility name, subCounty, and ward are required.');
    }
    if (!VALID_SUBCOUNTIES.includes(data.subCounty)) {
      throw new ValidationOperationError(`Invalid sub-county '${data.subCounty}'.`);
    }
    const { lat, lng } = this.validateCoords(data.latitude, data.longitude);
    const id = `hf-${crypto.randomUUID().slice(0, 8)}`;
    const code = data.facilityCode?.trim() || `EMC/HLTH/${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

    const dup = db.prepare('SELECT id FROM health_facilities WHERE LOWER(facility_code) = LOWER(?)').get(code);
    if (dup) throw new ValidationOperationError(`Facility code '${code}' already exists.`);

    db.prepare(`
      INSERT INTO health_facilities (
        id, docket_id, facility_code, name, facility_level, facility_category, ownership,
        sub_county, ward, latitude, longitude, bed_capacity, maternity_beds, clinical_staff_count,
        cold_chain_status, essential_drug_stock_pct, operational_status, facility_in_charge,
        location_details, available_departments, medical_equipment, staffing_summary, created_by
      ) VALUES (?, 'health-services', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      code,
      data.name.trim(),
      data.facilityLevel || 'Level 2',
      data.facilityCategory || 'Dispensary',
      data.ownership || 'County Government',
      data.subCounty,
      data.ward.trim(),
      lat,
      lng,
      Number(data.bedCapacity) || 0,
      Number(data.maternityBeds) || 0,
      Number(data.clinicalStaffCount) || 0,
      data.coldChainStatus || 'operational',
      Number(data.essentialDrugStockPct) || 0,
      data.operationalStatus || 'operational',
      data.facilityInCharge || null,
      data.locationDetails || null,
      JSON.stringify(Array.isArray(data.availableDepartments) ? data.availableDepartments : []),
      JSON.stringify(Array.isArray(data.medicalEquipment) ? data.medicalEquipment : []),
      JSON.stringify(data.staffingSummary || {}),
      user.id
    );

    logAudit({
      userId: user.id,
      userName: user.full_name,
      userRole: user.role,
      action: 'HEALTH_FACILITY_CREATED',
      resourceType: 'HEALTH_FACILITY',
      resourceId: id,
      details: { code, name: data.name, subCounty: data.subCounty },
    });

    return this.enrichFacilityRow(db.prepare('SELECT * FROM health_facilities WHERE id = ?').get(id));
  }

  public static updateFacility(id: string, data: any, user: UserSession) {
    this.init();
    const db = getDb();
    const existing = db.prepare('SELECT * FROM health_facilities WHERE id = ?').get(id) as any;
    if (!existing) throw new NotFoundOperationError('Health facility not found.');

    const subCounty = data.subCounty || existing.sub_county;
    if (!VALID_SUBCOUNTIES.includes(subCounty)) {
      throw new ValidationOperationError(`Invalid sub-county '${subCounty}'.`);
    }
    const coords = (data.latitude !== undefined || data.longitude !== undefined)
      ? this.validateCoords(data.latitude ?? existing.latitude, data.longitude ?? existing.longitude)
      : { lat: existing.latitude, lng: existing.longitude };

    db.prepare(`
      UPDATE health_facilities SET
        name = ?, facility_level = ?, facility_category = ?, ownership = ?,
        sub_county = ?, ward = ?, latitude = ?, longitude = ?,
        bed_capacity = ?, maternity_beds = ?, clinical_staff_count = ?,
        cold_chain_status = ?, essential_drug_stock_pct = ?, operational_status = ?,
        facility_in_charge = ?, location_details = ?,
        available_departments = ?, medical_equipment = ?, staffing_summary = ?,
        updated_by = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(
      data.name?.trim() || existing.name,
      data.facilityLevel || existing.facility_level,
      data.facilityCategory || existing.facility_category,
      data.ownership || existing.ownership,
      subCounty,
      data.ward?.trim() || existing.ward,
      coords.lat,
      coords.lng,
      data.bedCapacity !== undefined ? Number(data.bedCapacity) : existing.bed_capacity,
      data.maternityBeds !== undefined ? Number(data.maternityBeds) : existing.maternity_beds,
      data.clinicalStaffCount !== undefined ? Number(data.clinicalStaffCount) : existing.clinical_staff_count,
      data.coldChainStatus || existing.cold_chain_status,
      data.essentialDrugStockPct !== undefined ? Number(data.essentialDrugStockPct) : existing.essential_drug_stock_pct,
      data.operationalStatus || existing.operational_status,
      data.facilityInCharge !== undefined ? data.facilityInCharge : existing.facility_in_charge,
      data.locationDetails !== undefined ? data.locationDetails : existing.location_details,
      data.availableDepartments ? JSON.stringify(data.availableDepartments) : existing.available_departments,
      data.medicalEquipment ? JSON.stringify(data.medicalEquipment) : existing.medical_equipment,
      data.staffingSummary ? JSON.stringify(data.staffingSummary) : existing.staffing_summary,
      user.id,
      id
    );

    logAudit({
      userId: user.id,
      userName: user.full_name,
      userRole: user.role,
      action: 'HEALTH_FACILITY_UPDATED',
      resourceType: 'HEALTH_FACILITY',
      resourceId: id,
      details: { operationalStatus: data.operationalStatus || existing.operational_status },
    });

    return this.enrichFacilityRow(db.prepare('SELECT * FROM health_facilities WHERE id = ?').get(id));
  }

  public static getFacilityDistribution() {
    this.init();
    const db = getDb();
    const bySubCounty = VALID_SUBCOUNTIES.map(sc => {
      const row = db.prepare(`
        SELECT COUNT(*) as facility_count,
               SUM(CASE WHEN operational_status = 'operational' THEN 1 ELSE 0 END) as operational_count,
               COALESCE(SUM(bed_capacity), 0) as total_beds,
               COALESCE(SUM(maternity_beds), 0) as maternity_beds,
               COALESCE(SUM(clinical_staff_count), 0) as clinical_staff,
               COALESCE(AVG(essential_drug_stock_pct), 0) as avg_drug_stock_pct
        FROM health_facilities WHERE sub_county = ?
      `).get(sc) as any;
      return {
        subCounty: sc,
        facilityCount: row?.facility_count || 0,
        operationalCount: row?.operational_count || 0,
        totalBeds: row?.total_beds || 0,
        maternityBeds: row?.maternity_beds || 0,
        clinicalStaff: row?.clinical_staff || 0,
        avgDrugStockPct: Math.round(row?.avg_drug_stock_pct || 0),
      };
    });

    const byCategory = db.prepare(`
      SELECT facility_category as category, facility_level as level, COUNT(*) as count
      FROM health_facilities
      GROUP BY facility_category, facility_level
      ORDER BY facility_level DESC
    `).all();

    return { bySubCounty, byCategory };
  }

  // --- MEDICINE & MEDICAL SUPPLIES INVENTORY ---

  public static listInventory(filters?: { facilityId?: string; category?: string; subCounty?: string; alertOnly?: boolean; search?: string }) {
    this.init();
    const db = getDb();
    const conds: string[] = ['1=1'];
    const params: any[] = [];
    if (filters?.facilityId && filters.facilityId !== 'all') {
      conds.push('i.facility_id = ?');
      params.push(filters.facilityId);
    }
    if (filters?.category && filters.category !== 'all') {
      conds.push('i.category = ?');
      params.push(filters.category);
    }
    if (filters?.subCounty && filters.subCounty !== 'all') {
      conds.push('f.sub_county = ?');
      params.push(filters.subCounty);
    }
    if (filters?.search?.trim()) {
      conds.push('(i.item_name LIKE ? OR i.item_code LIKE ? OR i.batch_number LIKE ? OR i.supplier_name LIKE ?)');
      const term = `%${filters.search.trim()}%`;
      params.push(term, term, term, term);
    }

    const rows = db.prepare(`
      SELECT i.*,
             f.name as facility_name,
             f.sub_county,
             f.ward,
             COALESCE((SELECT SUM(m.quantity_delta) FROM medical_stock_movements m WHERE m.inventory_id = i.id), 0) as current_quantity,
             COALESCE((SELECT COUNT(*) FROM medical_stock_movements m WHERE m.inventory_id = i.id), 0) as movement_count,
             CAST(julianday(i.expiry_date) - julianday('now') AS INTEGER) as days_to_expiry
      FROM health_medicine_inventory i
      JOIN health_facilities f ON i.facility_id = f.id
      WHERE ${conds.join(' AND ')}
      ORDER BY days_to_expiry ASC, i.item_name ASC
    `).all(...params) as any[];

    const enriched = rows.map(r => {
      const qty = Number(r.current_quantity) || 0;
      const isLowStock = qty <= Number(r.reorder_threshold);
      const isExpired = Number(r.days_to_expiry) < 0;
      const isExpiringSoon = !isExpired && Number(r.days_to_expiry) <= 90;
      return {
        ...r,
        current_quantity: qty,
        is_low_stock: isLowStock,
        is_expired: isExpired,
        is_expiring_soon: isExpiringSoon,
        stock_value_kes: qty * (Number(r.unit_cost_kes) || 0),
      };
    });

    if (filters?.alertOnly) {
      return enriched.filter(r => r.is_low_stock || r.is_expired || r.is_expiring_soon);
    }
    return enriched;
  }

  public static createInventoryItem(data: any, user: UserSession) {
    this.init();
    const db = getDb();

    if (data.current_quantity !== undefined || data.currentQuantity !== undefined || data.quantityOverride !== undefined) {
      throw new ValidationOperationError(
        'Direct static quantity assignment is prohibited. Provide initialReceiptQuantity to record an audited stock receipt movement.'
      );
    }

    if (!data.itemName || !data.batchNumber || !data.expiryDate || !data.supplierName || !data.facilityId) {
      throw new ValidationOperationError('itemName, batchNumber, expiryDate, supplierName, and facilityId are required.');
    }

    const fac = db.prepare('SELECT id, name FROM health_facilities WHERE id = ?').get(data.facilityId) as any;
    if (!fac) throw new NotFoundOperationError('Selected health facility not found.');

    const initialQty = Number(data.initialReceiptQuantity ?? data.initialQuantity ?? 0);
    if (isNaN(initialQty) || initialQty < 0) {
      throw new ValidationOperationError('Initial receipt quantity cannot be negative.');
    }

    const id = `hmi-${crypto.randomUUID().slice(0, 8)}`;
    const code = data.itemCode?.trim() || `MED-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

    const dup = db.prepare('SELECT id FROM health_medicine_inventory WHERE LOWER(item_code) = LOWER(?)').get(code);
    if (dup) throw new ValidationOperationError(`Inventory item code '${code}' already exists.`);

    runSqliteTransaction(() => {
      db.prepare(`
        INSERT INTO health_medicine_inventory (
          id, docket_id, item_code, item_name, category, unit_of_measure, batch_number,
          expiry_date, supplier_name, delivery_date, facility_id, storage_location,
          reorder_threshold, unit_cost_kes, status, created_by
        ) VALUES (?, 'health-services', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)
      `).run(
        id,
        code,
        data.itemName.trim(),
        data.category || 'Essential Medicines',
        data.unitOfMeasure || 'Packs',
        data.batchNumber.trim(),
        data.expiryDate,
        data.supplierName.trim(),
        data.deliveryDate || new Date().toISOString().slice(0, 10),
        data.facilityId,
        data.storageLocation || `${fac.name} Main Pharmacy`,
        Number(data.reorderThreshold) || 50,
        Number(data.unitCostKes) || 0,
        user.id
      );

      if (initialQty > 0) {
        db.prepare(`
          INSERT INTO medical_stock_movements (
            id, docket_id, inventory_id, facility_id, movement_type, quantity_delta,
            balance_after, reference_number, counterparty, notes,
            performed_by_id, performed_by_name, performed_by_role
          ) VALUES (?, 'health-services', ?, ?, 'receipt', ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          `msm-${crypto.randomUUID().slice(0, 8)}`,
          id,
          data.facilityId,
          initialQty,
          initialQty,
          data.referenceNumber || `GRN-${code}`,
          data.supplierName.trim(),
          data.notes || 'Initial stock receipt upon batch registration',
          user.id,
          user.full_name,
          user.role
        );
      }
    });

    logAudit({
      userId: user.id,
      userName: user.full_name,
      userRole: user.role,
      action: 'HEALTH_INVENTORY_REGISTERED',
      resourceType: 'HEALTH_MEDICINE_INVENTORY',
      resourceId: id,
      details: { code, itemName: data.itemName, initialQty, facilityId: data.facilityId },
    });

    return this.listInventory({ facilityId: data.facilityId }).find(i => i.id === id);
  }

  public static recordMovement(data: any, user: UserSession) {
    this.init();
    const db = getDb();

    if (data.quantityOverride !== undefined || data.current_quantity !== undefined || data.currentQuantity !== undefined) {
      throw new ValidationOperationError('Direct static quantity override is prohibited; submit a valid movement_type and quantity.');
    }

    const { inventoryId, movementType, quantity, referenceNumber, counterparty, notes } = data;
    const qtyNum = Number(quantity);
    if (!inventoryId || !movementType || isNaN(qtyNum) || qtyNum <= 0) {
      throw new ValidationOperationError('inventoryId, movementType, and a positive numeric quantity (> 0) are required.');
    }

    const validTypes = ['receipt', 'issue', 'adjustment_in', 'adjustment_out', 'expiry_writeoff'];
    if (!validTypes.includes(movementType)) {
      throw new ValidationOperationError(`Invalid movementType '${movementType}'. Allowed: ${validTypes.join(', ')}. Use /inventory/transfer for inter-facility transfers.`);
    }

    // Adjustment authorization check
    if (['adjustment_in', 'adjustment_out', 'expiry_writeoff'].includes(movementType)) {
      if (!ADJUSTMENT_AUTHORIZED_ROLES.has(user.role)) {
        logAudit({
          userId: user.id,
          userName: user.full_name,
          userRole: user.role,
          action: 'UNAUTHORIZED_STOCK_ADJUSTMENT_BLOCKED',
          resourceType: 'HEALTH_MEDICINE_INVENTORY',
          resourceId: inventoryId,
          details: { movementType, quantity: qtyNum },
        });
        throw new ForbiddenOperationError(
          `Access Denied: Stock adjustments and write-offs require senior pharmacy/docket authority (${user.role} not authorized).`
        );
      }
    }

    const item = db.prepare('SELECT * FROM health_medicine_inventory WHERE id = ?').get(inventoryId) as any;
    if (!item) throw new NotFoundOperationError('Inventory batch record not found.');

    const isOutflow = ['issue', 'adjustment_out', 'expiry_writeoff'].includes(movementType);
    const delta = isOutflow ? -Math.abs(Math.round(qtyNum)) : Math.abs(Math.round(qtyNum));

    let movementRow: any;
    runSqliteTransaction(() => {
      const balRow = db.prepare('SELECT COALESCE(SUM(quantity_delta), 0) as bal FROM medical_stock_movements WHERE inventory_id = ?').get(inventoryId) as any;
      const currentBal = Number(balRow?.bal) || 0;
      const nextBal = currentBal + delta;

      if (nextBal < 0) {
        throw new ValidationOperationError(
          `Insufficient stock balance for ${item.item_name} (Batch ${item.batch_number}): available ${currentBal}, requested ${Math.abs(delta)}. Negative stock is strictly blocked.`
        );
      }

      const movId = `msm-${crypto.randomUUID().slice(0, 8)}`;
      db.prepare(`
        INSERT INTO medical_stock_movements (
          id, docket_id, inventory_id, facility_id, movement_type, quantity_delta, balance_after,
          reference_number, counterparty, notes, performed_by_id, performed_by_name, performed_by_role
        ) VALUES (?, 'health-services', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        movId,
        inventoryId,
        item.facility_id,
        movementType,
        delta,
        nextBal,
        referenceNumber || `MOV-${Date.now().toString().slice(-6)}`,
        counterparty || null,
        notes || null,
        user.id,
        user.full_name,
        user.role
      );

      db.prepare("UPDATE health_medicine_inventory SET updated_at = datetime('now') WHERE id = ?").run(inventoryId);
      movementRow = db.prepare('SELECT * FROM medical_stock_movements WHERE id = ?').get(movId);
    });

    logAudit({
      userId: user.id,
      userName: user.full_name,
      userRole: user.role,
      action: `HEALTH_STOCK_${movementType.toUpperCase()}`,
      resourceType: 'HEALTH_MEDICINE_INVENTORY',
      resourceId: inventoryId,
      details: { delta, balanceAfter: movementRow.balance_after, referenceNumber: movementRow.reference_number },
    });

    return {
      movement: movementRow,
      current_quantity: movementRow.balance_after,
    };
  }

  public static transferStock(data: any, user: UserSession) {
    this.init();
    const db = getDb();

    const { sourceInventoryId, targetFacilityId, quantity, referenceNumber, notes } = data;
    const qtyNum = Math.round(Number(quantity));
    if (!sourceInventoryId || !targetFacilityId || isNaN(qtyNum) || qtyNum <= 0) {
      throw new ValidationOperationError('sourceInventoryId, targetFacilityId, and a positive quantity are required.');
    }

    const srcItem = db.prepare('SELECT * FROM health_medicine_inventory WHERE id = ?').get(sourceInventoryId) as any;
    if (!srcItem) throw new NotFoundOperationError('Source inventory batch not found.');

    const targetFac = db.prepare('SELECT * FROM health_facilities WHERE id = ?').get(targetFacilityId) as any;
    if (!targetFac) throw new NotFoundOperationError('Destination health facility not found.');

    if (srcItem.facility_id === targetFacilityId) {
      throw new ValidationOperationError('Destination facility must be different from the source facility.');
    }

    const refNo = referenceNumber || `TRF-${Date.now().toString().slice(-6)}`;
    let transferResult: any;

    runSqliteTransaction(() => {
      const srcBalRow = db.prepare('SELECT COALESCE(SUM(quantity_delta), 0) as bal FROM medical_stock_movements WHERE inventory_id = ?').get(sourceInventoryId) as any;
      const srcCurrent = Number(srcBalRow?.bal) || 0;
      const srcNext = srcCurrent - qtyNum;

      if (srcNext < 0) {
        throw new ValidationOperationError(
          `Insufficient stock for transfer from batch ${srcItem.batch_number}: available ${srcCurrent}, requested ${qtyNum}.`
        );
      }

      // 1. Deduct from source
      const outMovId = `msm-${crypto.randomUUID().slice(0, 8)}`;
      db.prepare(`
        INSERT INTO medical_stock_movements (
          id, docket_id, inventory_id, facility_id, movement_type, quantity_delta, balance_after,
          reference_number, counterparty, notes, performed_by_id, performed_by_name, performed_by_role
        ) VALUES (?, 'health-services', ?, ?, 'transfer_out', ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        outMovId,
        sourceInventoryId,
        srcItem.facility_id,
        -qtyNum,
        srcNext,
        refNo,
        targetFac.name,
        notes || `Inter-facility transfer to ${targetFac.name}`,
        user.id,
        user.full_name,
        user.role
      );

      // 2. Find or create matching destination inventory batch
      let destItem = db.prepare(`
        SELECT * FROM health_medicine_inventory
        WHERE facility_id = ? AND item_name = ? AND batch_number = ?
      `).get(targetFacilityId, srcItem.item_name, srcItem.batch_number) as any;

      let destInvId = destItem?.id;
      if (!destInvId) {
        destInvId = `hmi-${crypto.randomUUID().slice(0, 8)}`;
        const destCode = `${srcItem.item_code}-TR-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
        db.prepare(`
          INSERT INTO health_medicine_inventory (
            id, docket_id, item_code, item_name, category, unit_of_measure, batch_number,
            expiry_date, supplier_name, delivery_date, facility_id, storage_location,
            reorder_threshold, unit_cost_kes, status, created_by
          ) VALUES (?, 'health-services', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)
        `).run(
          destInvId,
          destCode,
          srcItem.item_name,
          srcItem.category,
          srcItem.unit_of_measure,
          srcItem.batch_number,
          srcItem.expiry_date,
          srcItem.supplier_name,
          new Date().toISOString().slice(0, 10),
          targetFacilityId,
          `${targetFac.name} Pharmacy Store`,
          srcItem.reorder_threshold,
          srcItem.unit_cost_kes,
          user.id
        );
      }

      const destBalRow = db.prepare('SELECT COALESCE(SUM(quantity_delta), 0) as bal FROM medical_stock_movements WHERE inventory_id = ?').get(destInvId) as any;
      const destNext = (Number(destBalRow?.bal) || 0) + qtyNum;

      const inMovId = `msm-${crypto.randomUUID().slice(0, 8)}`;
      db.prepare(`
        INSERT INTO medical_stock_movements (
          id, docket_id, inventory_id, facility_id, movement_type, quantity_delta, balance_after,
          reference_number, counterparty, notes, performed_by_id, performed_by_name, performed_by_role
        ) VALUES (?, 'health-services', ?, ?, 'transfer_in', ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        inMovId,
        destInvId,
        targetFacilityId,
        qtyNum,
        destNext,
        refNo,
        `Transfer from facility ${srcItem.facility_id}`,
        notes || `Inter-facility transfer received`,
        user.id,
        user.full_name,
        user.role
      );

      transferResult = {
        referenceNumber: refNo,
        sourceInventoryId,
        sourceBalanceAfter: srcNext,
        targetInventoryId: destInvId,
        targetFacilityId,
        targetBalanceAfter: destNext,
        quantityTransferred: qtyNum,
      };
    });

    logAudit({
      userId: user.id,
      userName: user.full_name,
      userRole: user.role,
      action: 'HEALTH_STOCK_TRANSFER',
      resourceType: 'HEALTH_MEDICINE_INVENTORY',
      resourceId: sourceInventoryId,
      details: transferResult,
    });

    return transferResult;
  }

  public static listMovements(filters?: { inventoryId?: string; facilityId?: string; movementType?: string; limit?: number }) {
    this.init();
    const db = getDb();
    const conds: string[] = ['1=1'];
    const params: any[] = [];
    if (filters?.inventoryId) {
      conds.push('m.inventory_id = ?');
      params.push(filters.inventoryId);
    }
    if (filters?.facilityId && filters.facilityId !== 'all') {
      conds.push('m.facility_id = ?');
      params.push(filters.facilityId);
    }
    if (filters?.movementType && filters.movementType !== 'all') {
      conds.push('m.movement_type = ?');
      params.push(filters.movementType);
    }
    const limit = Math.min(200, Number(filters?.limit) || 100);
    return db.prepare(`
      SELECT m.*, i.item_name, i.item_code, i.batch_number, i.unit_of_measure, f.name as facility_name
      FROM medical_stock_movements m
      JOIN health_medicine_inventory i ON m.inventory_id = i.id
      JOIN health_facilities f ON m.facility_id = f.id
      WHERE ${conds.join(' AND ')}
      ORDER BY m.created_at DESC, m.rowid DESC
      LIMIT ?
    `).all(...params, limit);
  }

  public static getReconciliationReport() {
    this.init();
    const db = getDb();
    const items = this.listInventory();
    const breakdownByFacility = db.prepare(`
      SELECT f.id as facility_id, f.name as facility_name, f.sub_county,
             COUNT(DISTINCT i.id) as sku_count,
             COALESCE(SUM(CASE WHEN m.movement_type = 'receipt' THEN m.quantity_delta ELSE 0 END), 0) as total_received,
             COALESCE(SUM(CASE WHEN m.movement_type = 'issue' THEN ABS(m.quantity_delta) ELSE 0 END), 0) as total_issued,
             COALESCE(SUM(CASE WHEN m.movement_type IN ('transfer_in', 'transfer_out') THEN m.quantity_delta ELSE 0 END), 0) as net_transfers,
             COALESCE(SUM(CASE WHEN m.movement_type IN ('adjustment_in', 'adjustment_out', 'expiry_writeoff') THEN m.quantity_delta ELSE 0 END), 0) as net_adjustments,
             COALESCE(SUM(m.quantity_delta), 0) as closing_balance
      FROM health_facilities f
      LEFT JOIN health_medicine_inventory i ON f.id = i.facility_id
      LEFT JOIN medical_stock_movements m ON i.id = m.inventory_id
      GROUP BY f.id, f.name, f.sub_county
      ORDER BY f.name ASC
    `).all();

    return {
      generatedAt: new Date().toISOString(),
      totalSkus: items.length,
      totalUnitsOnHand: items.reduce((s, i) => s + i.current_quantity, 0),
      totalValuationKes: items.reduce((s, i) => s + i.stock_value_kes, 0),
      lowStockItems: items.filter(i => i.is_low_stock),
      expiringSoonItems: items.filter(i => i.is_expiring_soon),
      expiredItems: items.filter(i => i.is_expired),
      facilityReconciliation: breakdownByFacility,
    };
  }

  // --- AGGREGATED HEALTH SERVICE DELIVERY (NO PATIENT PII) ---

  public static listServiceDeliveryStats(filters?: { facilityId?: string; subCounty?: string; reportingPeriod?: string }) {
    this.init();
    const db = getDb();
    const conds: string[] = ['1=1'];
    const params: any[] = [];
    if (filters?.facilityId && filters.facilityId !== 'all') {
      conds.push('r.facility_id = ?');
      params.push(filters.facilityId);
    }
    if (filters?.subCounty && filters.subCounty !== 'all') {
      conds.push('f.sub_county = ?');
      params.push(filters.subCounty);
    }
    if (filters?.reportingPeriod && filters.reportingPeriod !== 'all') {
      conds.push('COALESCE(r.reporting_period, r.report_month) = ?');
      params.push(filters.reportingPeriod);
    }

    return db.prepare(`
      SELECT r.*, COALESCE(r.reporting_period, r.report_month) as period,
             f.name as facility_name, f.facility_code, f.sub_county, f.ward
      FROM health_monthly_reports r
      JOIN health_facilities f ON r.facility_id = f.id
      WHERE ${conds.join(' AND ')}
      ORDER BY period DESC, r.created_at DESC
    `).all(...params);
  }

  public static submitServiceDeliveryStats(data: any, user: UserSession) {
    this.init();
    this.assertNoPatientPii(data);
    const db = getDb();

    if (!data.facilityId || (!data.reportMonth && !data.reportingPeriod)) {
      throw new ValidationOperationError('facilityId and reportMonth (YYYY-MM) are required.');
    }
    const fac = db.prepare('SELECT id FROM health_facilities WHERE id = ?').get(data.facilityId);
    if (!fac) throw new NotFoundOperationError('Health facility not found.');

    const period = (data.reportingPeriod || data.reportMonth).trim();
    const id = `hmr-${crypto.randomUUID().slice(0, 8)}`;

    db.prepare(`
      INSERT INTO health_monthly_reports (
        id, docket_id, facility_id, report_month, reporting_period,
        outpatient_visits, inpatient_admissions, skilled_deliveries, immunizations_given,
        medical_outreach_sessions, outreach_beneficiaries, equipment_availability_pct,
        medicine_availability_pct, service_interruptions, interruption_notes,
        stockout_alerts, submitted_by
      ) VALUES (?, 'health-services', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      data.facilityId,
      period,
      period,
      Number(data.outpatientVisits) || 0,
      Number(data.inpatientAdmissions) || 0,
      Number(data.skilledDeliveries) || 0,
      Number(data.immunizationsGiven) || 0,
      Number(data.medicalOutreachSessions) || 0,
      Number(data.outreachBeneficiaries) || 0,
      Number(data.equipmentAvailabilityPct) || 0,
      Number(data.medicineAvailabilityPct) || 0,
      Number(data.serviceInterruptions) || 0,
      data.interruptionNotes || null,
      data.stockoutAlerts || data.interruptionNotes || null,
      user.full_name
    );

    if (data.medicineAvailabilityPct !== undefined) {
      db.prepare("UPDATE health_facilities SET essential_drug_stock_pct = ?, updated_at = datetime('now') WHERE id = ?").run(
        Number(data.medicineAvailabilityPct) || 0,
        data.facilityId
      );
    }

    logAudit({
      userId: user.id,
      userName: user.full_name,
      userRole: user.role,
      action: 'HEALTH_AGGREGATE_STATS_SUBMITTED',
      resourceType: 'HEALTH_MONTHLY_REPORT',
      resourceId: id,
      details: { facilityId: data.facilityId, period },
    });

    return db.prepare(`
      SELECT r.*, f.name as facility_name, f.sub_county
      FROM health_monthly_reports r JOIN health_facilities f ON r.facility_id = f.id
      WHERE r.id = ?
    `).get(id);
  }

  // --- INSPECTIONS & CORRECTIVE ACTIONS ---

  public static listInspections(filters?: { facilityId?: string; correctiveStatus?: string }) {
    this.init();
    const db = getDb();
    const conds: string[] = ['1=1'];
    const params: any[] = [];
    if (filters?.facilityId && filters.facilityId !== 'all') {
      conds.push('ins.facility_id = ?');
      params.push(filters.facilityId);
    }
    if (filters?.correctiveStatus && filters.correctiveStatus !== 'all') {
      conds.push('ins.corrective_status = ?');
      params.push(filters.correctiveStatus);
    }

    return db.prepare(`
      SELECT ins.*, f.name as facility_name, f.sub_county, f.ward
      FROM health_facility_inspections ins
      JOIN health_facilities f ON ins.facility_id = f.id
      WHERE ${conds.join(' AND ')}
      ORDER BY ins.inspection_date DESC, ins.created_at DESC
    `).all(...params);
  }

  public static createInspection(data: any, user: UserSession) {
    this.init();
    const db = getDb();
    if (!data.facilityId || !data.findings) {
      throw new ValidationOperationError('facilityId and inspection findings are required.');
    }
    const fac = db.prepare('SELECT id FROM health_facilities WHERE id = ?').get(data.facilityId);
    if (!fac) throw new NotFoundOperationError('Health facility not found.');

    const id = `hfi-${crypto.randomUUID().slice(0, 8)}`;
    const code = `HFI-${new Date().getFullYear()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const hasCorrective = Boolean(data.correctiveAction?.trim());

    db.prepare(`
      INSERT INTO health_facility_inspections (
        id, docket_id, inspection_code, facility_id, inspection_date,
        inspector_id, inspector_name, compliance_score, cold_chain_verified,
        drug_store_verified, sanitation_rating, findings, corrective_action,
        corrective_due_date, corrective_status
      ) VALUES (?, 'health-services', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      code,
      data.facilityId,
      data.inspectionDate || new Date().toISOString().slice(0, 10),
      user.id,
      user.full_name,
      Math.max(0, Math.min(100, Number(data.complianceScore) || 80)),
      data.coldChainVerified === false ? 0 : 1,
      data.drugStoreVerified === false ? 0 : 1,
      data.sanitationRating || 'Satisfactory',
      data.findings.trim(),
      data.correctiveAction || null,
      data.correctiveDueDate || null,
      hasCorrective ? (data.correctiveStatus || 'pending') : 'none'
    );

    logAudit({
      userId: user.id,
      userName: user.full_name,
      userRole: user.role,
      action: 'HEALTH_INSPECTION_RECORDED',
      resourceType: 'HEALTH_FACILITY_INSPECTION',
      resourceId: id,
      details: { code, facilityId: data.facilityId, complianceScore: data.complianceScore },
    });

    return db.prepare(`
      SELECT ins.*, f.name as facility_name, f.sub_county
      FROM health_facility_inspections ins JOIN health_facilities f ON ins.facility_id = f.id
      WHERE ins.id = ?
    `).get(id);
  }

  public static updateInspection(id: string, data: any, user: UserSession) {
    this.init();
    const db = getDb();
    const existing = db.prepare('SELECT * FROM health_facility_inspections WHERE id = ?').get(id) as any;
    if (!existing) throw new NotFoundOperationError('Inspection record not found.');

    db.prepare(`
      UPDATE health_facility_inspections SET
        corrective_action = COALESCE(?, corrective_action),
        corrective_due_date = COALESCE(?, corrective_due_date),
        corrective_status = COALESCE(?, corrective_status),
        updated_at = datetime('now')
      WHERE id = ?
    `).run(
      data.correctiveAction ?? null,
      data.correctiveDueDate ?? null,
      data.correctiveStatus ?? null,
      id
    );

    logAudit({
      userId: user.id,
      userName: user.full_name,
      userRole: user.role,
      action: 'HEALTH_INSPECTION_UPDATED',
      resourceType: 'HEALTH_FACILITY_INSPECTION',
      resourceId: id,
      details: { correctiveStatus: data.correctiveStatus },
    });

    return db.prepare('SELECT * FROM health_facility_inspections WHERE id = ?').get(id);
  }

  public static getAnalytics(filters?: { subCounty?: string; reportingPeriod?: string }) {
    this.init();
    const facilities = this.listFacilities({ subCounty: filters?.subCounty });
    const inventory = this.listInventory({ subCounty: filters?.subCounty });
    const reports = this.listServiceDeliveryStats({ subCounty: filters?.subCounty, reportingPeriod: filters?.reportingPeriod }) as any[];
    const distribution = this.getFacilityDistribution();

    const totals = reports.reduce(
      (acc, r) => ({
        outpatientVisits: acc.outpatientVisits + (Number(r.outpatient_visits) || 0),
        inpatientAdmissions: acc.inpatientAdmissions + (Number(r.inpatient_admissions) || 0),
        skilledDeliveries: acc.skilledDeliveries + (Number(r.skilled_deliveries) || 0),
        immunizationsGiven: acc.immunizationsGiven + (Number(r.immunizations_given) || 0),
        outreachSessions: acc.outreachSessions + (Number(r.medical_outreach_sessions) || 0),
        outreachBeneficiaries: acc.outreachBeneficiaries + (Number(r.outreach_beneficiaries) || 0),
        serviceInterruptions: acc.serviceInterruptions + (Number(r.service_interruptions) || 0),
      }),
      {
        outpatientVisits: 0,
        inpatientAdmissions: 0,
        skilledDeliveries: 0,
        immunizationsGiven: 0,
        outreachSessions: 0,
        outreachBeneficiaries: 0,
        serviceInterruptions: 0,
      }
    );

    const lowStockCount = inventory.filter(i => i.is_low_stock).length;
    const expiringSoonCount = inventory.filter(i => i.is_expiring_soon || i.is_expired).length;

    return {
      facilitiesTotal: facilities.length,
      operationalFacilities: facilities.filter(f => f.operational_status === 'operational').length,
      totalBeds: facilities.reduce((s, f) => s + (Number(f.bed_capacity) || 0), 0),
      totalMaternityBeds: facilities.reduce((s, f) => s + (Number(f.maternity_beds) || 0), 0),
      totalClinicalStaff: facilities.reduce((s, f) => s + (Number(f.clinical_staff_count) || 0), 0),
      avgEssentialDrugStockPct: facilities.length > 0
        ? Math.round(facilities.reduce((s, f) => s + (Number(f.essential_drug_stock_pct) || 0), 0) / facilities.length)
        : 0,
      inventorySkus: inventory.length,
      totalStockUnits: inventory.reduce((s, i) => s + i.current_quantity, 0),
      totalInventoryValueKes: inventory.reduce((s, i) => s + i.stock_value_kes, 0),
      lowStockAlerts: lowStockCount,
      expiryAlerts: expiringSoonCount,
      serviceDeliveryTotals: totals,
      distribution,
    };
  }
}
