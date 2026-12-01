import crypto from 'node:crypto';
import { getDb } from '../db';
import { logAudit, type UserSession } from '../auth';

const VALID_SUBCOUNTIES = ['Keiyo North', 'Keiyo South', 'Marakwet East', 'Marakwet West'];

export class SectorIntelligenceService {
  public static initSectorDatabase(): void {
    const db = getDb();
    db.exec(`
      CREATE TABLE IF NOT EXISTS health_facilities (
        id TEXT PRIMARY KEY,
        facility_code TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL,
        facility_level TEXT NOT NULL DEFAULT 'Level 2', -- Level 2, Level 3, Level 4, Level 5
        ownership TEXT NOT NULL DEFAULT 'County Government',
        sub_county TEXT NOT NULL,
        ward TEXT NOT NULL,
        latitude REAL,
        longitude REAL,
        bed_capacity INTEGER NOT NULL DEFAULT 0,
        maternity_beds INTEGER NOT NULL DEFAULT 0,
        clinical_staff_count INTEGER NOT NULL DEFAULT 0,
        cold_chain_status TEXT NOT NULL DEFAULT 'operational', -- operational, faulty, none
        essential_drug_stock_pct REAL NOT NULL DEFAULT 0,
        operational_status TEXT NOT NULL DEFAULT 'operational', -- operational, partial, closed
        facility_in_charge TEXT,
        created_by TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE INDEX IF NOT EXISTS idx_hf_sc ON health_facilities(sub_county);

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

      CREATE INDEX IF NOT EXISTS idx_hmr_fac ON health_monthly_reports(facility_id);

      CREATE TABLE IF NOT EXISTS agriculture_programmes (
        id TEXT PRIMARY KEY,
        prog_code TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL,
        value_chain TEXT NOT NULL, -- Dairy, Irish Potato, Mango, Coffee, Maize, Horticulture, Pyrethrum
        programme_type TEXT NOT NULL DEFAULT 'subsidy', -- subsidy, extension, irrigation, cold_storage, livestock, agro_processing
        sub_county TEXT NOT NULL,
        ward TEXT,
        target_beneficiaries INTEGER NOT NULL DEFAULT 0,
        reached_beneficiaries INTEGER NOT NULL DEFAULT 0,
        budget_allocated REAL NOT NULL DEFAULT 0,
        subsidy_units_distributed REAL NOT NULL DEFAULT 0,
        extension_visits INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'active', -- planned, active, completed, suspended
        officer_in_charge TEXT NOT NULL,
        created_by TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE INDEX IF NOT EXISTS idx_agp_sc ON agriculture_programmes(sub_county);

      CREATE TABLE IF NOT EXISTS agriculture_facilities (
        id TEXT PRIMARY KEY,
        asset_code TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL,
        facility_type TEXT NOT NULL, -- cold_storage, milk_cooler, irrigation_scheme, cattle_dip, agro_processing_plant, grain_store
        sub_county TEXT NOT NULL,
        ward TEXT NOT NULL,
        latitude REAL,
        longitude REAL,
        capacity_description TEXT,
        utilization_pct REAL NOT NULL DEFAULT 0,
        operational_status TEXT NOT NULL DEFAULT 'operational', -- operational, under_maintenance, non_functional
        created_by TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE INDEX IF NOT EXISTS idx_agf_sc ON agriculture_facilities(sub_county);
    `);
  }

  public static canAccessHealth(user: UserSession): boolean {
    if (['governor', 'deputy_governor', 'auditor', 'sys_admin'].includes(user.role)) return true;
    return user.docket_id === 'health-services';
  }

  public static canAccessAgriculture(user: UserSession): boolean {
    if (['governor', 'deputy_governor', 'auditor', 'sys_admin'].includes(user.role)) return true;
    return user.docket_id === 'agriculture-livestock';
  }

  private static validateCoords(lat?: any, lng?: any): { lat: number | null; lng: number | null } {
    if (lat === undefined || lat === null || lat === '' || lng === undefined || lng === null || lng === '') {
      return { lat: null, lng: null };
    }
    const latNum = Number(lat);
    const lngNum = Number(lng);
    if (isNaN(latNum) || isNaN(lngNum)) throw new Error('Coordinates must be numeric.');
    if (latNum < 0.15 || latNum > 1.45 || lngNum < 35.20 || lngNum > 35.85) {
      throw new Error('Facility coordinates must fall within Elgeyo-Marakwet County boundaries.');
    }
    return { lat: latNum, lng: lngNum };
  }

  // --- HEALTH ---

  public static listHealthFacilities(filters?: { subCounty?: string; level?: string }) {
    const db = getDb();
    const conditions: string[] = ['1=1'];
    const params: any[] = [];
    if (filters?.subCounty && filters.subCounty !== 'all') {
      conditions.push('sub_county = ?');
      params.push(filters.subCounty);
    }
    if (filters?.level && filters.level !== 'all') {
      conditions.push('facility_level = ?');
      params.push(filters.level);
    }
    return db.prepare(`SELECT * FROM health_facilities WHERE ${conditions.join(' AND ')} ORDER BY name ASC`).all(...params);
  }

  public static createHealthFacility(data: any, user: UserSession) {
    const db = getDb();
    if (!data.name || !data.subCounty || !data.ward) {
      throw new Error('Facility name, sub-county, and ward are required.');
    }
    if (!VALID_SUBCOUNTIES.includes(data.subCounty)) {
      throw new Error(`Invalid sub-county '${data.subCounty}'.`);
    }
    const { lat, lng } = SectorIntelligenceService.validateCoords(data.latitude, data.longitude);
    const id = `hf-${crypto.randomUUID().slice(0, 8)}`;
    const code = data.facilityCode?.trim() || `EMC/HLTH/${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

    const dup = db.prepare('SELECT id FROM health_facilities WHERE LOWER(facility_code) = LOWER(?)').get(code);
    if (dup) throw new Error(`Facility code '${code}' already exists.`);

    db.prepare(`
      INSERT INTO health_facilities (
        id, facility_code, name, facility_level, ownership, sub_county, ward,
        latitude, longitude, bed_capacity, maternity_beds, clinical_staff_count,
        cold_chain_status, essential_drug_stock_pct, operational_status,
        facility_in_charge, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      code,
      data.name.trim(),
      data.facilityLevel || 'Level 2',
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
      user.id
    );

    logAudit({
      userId: user.id,
      userName: user.full_name,
      userRole: user.role,
      action: 'HEALTH_FACILITY_REGISTERED',
      resourceType: 'HEALTH_FACILITY',
      resourceId: id,
      details: { code, name: data.name, subCounty: data.subCounty },
    });

    return db.prepare('SELECT * FROM health_facilities WHERE id = ?').get(id);
  }

  public static submitHealthReport(facilityId: string, data: any, user: UserSession) {
    const db = getDb();
    const fac = db.prepare('SELECT id FROM health_facilities WHERE id = ?').get(facilityId);
    if (!fac) throw new Error('Health facility not found.');
    if (!data.reportMonth) throw new Error('Report month (YYYY-MM) is required.');

    const id = `hmr-${crypto.randomUUID().slice(0, 8)}`;
    db.prepare(`
      INSERT INTO health_monthly_reports (
        id, facility_id, report_month, outpatient_visits, inpatient_admissions,
        skilled_deliveries, immunizations_given, stockout_alerts, submitted_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      facilityId,
      data.reportMonth,
      Number(data.outpatientVisits) || 0,
      Number(data.inpatientAdmissions) || 0,
      Number(data.skilledDeliveries) || 0,
      Number(data.immunizationsGiven) || 0,
      data.stockoutAlerts || null,
      user.full_name
    );

    if (data.essentialDrugStockPct !== undefined) {
      db.prepare(`UPDATE health_facilities SET essential_drug_stock_pct = ?, updated_at = datetime('now') WHERE id = ?`).run(
        Number(data.essentialDrugStockPct) || 0,
        facilityId
      );
    }

    return db.prepare('SELECT * FROM health_monthly_reports WHERE id = ?').get(id);
  }

  public static listHealthReports(facilityId?: string) {
    const db = getDb();
    let sql = `
      SELECT r.*, f.name as facility_name, f.facility_code, f.sub_county
      FROM health_monthly_reports r
      JOIN health_facilities f ON r.facility_id = f.id
    `;
    const params: any[] = [];
    if (facilityId) {
      sql += ' WHERE r.facility_id = ?';
      params.push(facilityId);
    }
    sql += ' ORDER BY r.report_month DESC, r.created_at DESC';
    return db.prepare(sql).all(...params);
  }

  public static getHealthAnalytics() {
    const db = getDb();
    const facilities = db.prepare('SELECT * FROM health_facilities').all() as any[];
    const reports = db.prepare('SELECT * FROM health_monthly_reports').all() as any[];

    const totalBeds = facilities.reduce((s, f) => s + (Number(f.bed_capacity) || 0), 0);
    const totalMaternityBeds = facilities.reduce((s, f) => s + (Number(f.maternity_beds) || 0), 0);
    const totalStaff = facilities.reduce((s, f) => s + (Number(f.clinical_staff_count) || 0), 0);
    const avgDrugStock = facilities.length > 0
      ? Math.round(facilities.reduce((s, f) => s + (Number(f.essential_drug_stock_pct) || 0), 0) / facilities.length)
      : 0;
    const lowStockFacilities = facilities.filter(f => Number(f.essential_drug_stock_pct) < 50).length;
    const faultyColdChain = facilities.filter(f => f.cold_chain_status === 'faulty').length;

    const totalOutpatient = reports.reduce((s, r) => s + (Number(r.outpatient_visits) || 0), 0);
    const totalDeliveries = reports.reduce((s, r) => s + (Number(r.skilled_deliveries) || 0), 0);

    const bySubCountyMap: Record<string, { subCounty: string; facilities: number; beds: number; staff: number }> = {};
    for (const f of facilities) {
      if (!bySubCountyMap[f.sub_county]) bySubCountyMap[f.sub_county] = { subCounty: f.sub_county, facilities: 0, beds: 0, staff: 0 };
      bySubCountyMap[f.sub_county].facilities += 1;
      bySubCountyMap[f.sub_county].beds += Number(f.bed_capacity) || 0;
      bySubCountyMap[f.sub_county].staff += Number(f.clinical_staff_count) || 0;
    }

    return {
      summary: {
        totalFacilities: facilities.length,
        operationalFacilities: facilities.filter(f => f.operational_status === 'operational').length,
        totalBeds,
        totalMaternityBeds,
        totalStaff,
        avgDrugStockPct: avgDrugStock,
        lowStockFacilities,
        faultyColdChain,
        totalOutpatientVisits: totalOutpatient,
        totalSkilledDeliveries: totalDeliveries,
      },
      bySubCounty: Object.values(bySubCountyMap),
      geoPoints: facilities.filter(f => f.latitude !== null && f.longitude !== null),
    };
  }

  // --- AGRICULTURE ---

  public static listAgricultureProgrammes(filters?: { subCounty?: string; valueChain?: string }) {
    const db = getDb();
    const conditions: string[] = ['1=1'];
    const params: any[] = [];
    if (filters?.subCounty && filters.subCounty !== 'all') {
      conditions.push('sub_county = ?');
      params.push(filters.subCounty);
    }
    if (filters?.valueChain && filters.valueChain !== 'all') {
      conditions.push('value_chain = ?');
      params.push(filters.valueChain);
    }
    return db.prepare(`SELECT * FROM agriculture_programmes WHERE ${conditions.join(' AND ')} ORDER BY created_at DESC`).all(...params);
  }

  public static createAgricultureProgramme(data: any, user: UserSession) {
    const db = getDb();
    if (!data.name || !data.valueChain || !data.subCounty) {
      throw new Error('Programme name, value chain, and sub-county are required.');
    }
    const id = `agp-${crypto.randomUUID().slice(0, 8)}`;
    const code = `EMC/AGRI/${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    db.prepare(`
      INSERT INTO agriculture_programmes (
        id, prog_code, name, value_chain, programme_type, sub_county, ward,
        target_beneficiaries, reached_beneficiaries, budget_allocated,
        subsidy_units_distributed, extension_visits, status, officer_in_charge, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      code,
      data.name.trim(),
      data.valueChain,
      data.programmeType || 'subsidy',
      data.subCounty,
      data.ward || null,
      Number(data.targetBeneficiaries) || 0,
      Number(data.reachedBeneficiaries) || 0,
      Number(data.budgetAllocated) || 0,
      Number(data.subsidyUnitsDistributed) || 0,
      Number(data.extensionVisits) || 0,
      data.status || 'active',
      data.officerInCharge || user.full_name,
      user.id
    );

    logAudit({
      userId: user.id,
      userName: user.full_name,
      userRole: user.role,
      action: 'AGRICULTURE_PROGRAMME_CREATED',
      resourceType: 'AGRICULTURE_PROGRAMME',
      resourceId: id,
      details: { code, valueChain: data.valueChain, subCounty: data.subCounty },
    });

    return db.prepare('SELECT * FROM agriculture_programmes WHERE id = ?').get(id);
  }

  public static updateAgricultureProgramme(id: string, data: any, user: UserSession) {
    const db = getDb();
    const existing = db.prepare('SELECT * FROM agriculture_programmes WHERE id = ?').get(id);
    if (!existing) throw new Error('Agriculture programme not found.');
    db.prepare(`
      UPDATE agriculture_programmes
      SET reached_beneficiaries = COALESCE(?, reached_beneficiaries),
          subsidy_units_distributed = COALESCE(?, subsidy_units_distributed),
          extension_visits = COALESCE(?, extension_visits),
          status = COALESCE(?, status),
          updated_at = datetime('now')
      WHERE id = ?
    `).run(
      data.reachedBeneficiaries !== undefined ? Number(data.reachedBeneficiaries) : null,
      data.subsidyUnitsDistributed !== undefined ? Number(data.subsidyUnitsDistributed) : null,
      data.extensionVisits !== undefined ? Number(data.extensionVisits) : null,
      data.status || null,
      id
    );
    logAudit({
      userId: user.id,
      userName: user.full_name,
      userRole: user.role,
      action: 'AGRICULTURE_PROGRAMME_UPDATED',
      resourceType: 'AGRICULTURE_PROGRAMME',
      resourceId: id,
      details: data,
    });
    return db.prepare('SELECT * FROM agriculture_programmes WHERE id = ?').get(id);
  }

  public static listAgricultureFacilities(subCounty?: string) {
    const db = getDb();
    if (subCounty && subCounty !== 'all') {
      return db.prepare('SELECT * FROM agriculture_facilities WHERE sub_county = ? ORDER BY name ASC').all(subCounty);
    }
    return db.prepare('SELECT * FROM agriculture_facilities ORDER BY name ASC').all();
  }

  public static createAgricultureFacility(data: any, user: UserSession) {
    const db = getDb();
    if (!data.name || !data.facilityType || !data.subCounty || !data.ward) {
      throw new Error('Facility name, type, sub-county, and ward are required.');
    }
    const { lat, lng } = SectorIntelligenceService.validateCoords(data.latitude, data.longitude);
    const id = `agf-${crypto.randomUUID().slice(0, 8)}`;
    const code = `EMC/AGF/${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

    db.prepare(`
      INSERT INTO agriculture_facilities (
        id, asset_code, name, facility_type, sub_county, ward,
        latitude, longitude, capacity_description, utilization_pct, operational_status, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      code,
      data.name.trim(),
      data.facilityType,
      data.subCounty,
      data.ward.trim(),
      lat,
      lng,
      data.capacityDescription || null,
      Number(data.utilizationPct) || 0,
      data.operationalStatus || 'operational',
      user.id
    );

    logAudit({
      userId: user.id,
      userName: user.full_name,
      userRole: user.role,
      action: 'AGRICULTURE_FACILITY_REGISTERED',
      resourceType: 'AGRICULTURE_FACILITY',
      resourceId: id,
      details: { code, facilityType: data.facilityType, subCounty: data.subCounty },
    });

    return db.prepare('SELECT * FROM agriculture_facilities WHERE id = ?').get(id);
  }

  public static getAgricultureAnalytics() {
    const db = getDb();
    const programmes = db.prepare('SELECT * FROM agriculture_programmes').all() as any[];
    const facilities = db.prepare('SELECT * FROM agriculture_facilities').all() as any[];

    const targetBeneficiaries = programmes.reduce((s, p) => s + (Number(p.target_beneficiaries) || 0), 0);
    const reachedBeneficiaries = programmes.reduce((s, p) => s + (Number(p.reached_beneficiaries) || 0), 0);
    const totalBudget = programmes.reduce((s, p) => s + (Number(p.budget_allocated) || 0), 0);
    const totalExtensionVisits = programmes.reduce((s, p) => s + (Number(p.extension_visits) || 0), 0);

    const bySubCountyMap: Record<string, { subCounty: string; programmes: number; reached: number; facilities: number }> = {};
    for (const p of programmes) {
      if (!bySubCountyMap[p.sub_county]) bySubCountyMap[p.sub_county] = { subCounty: p.sub_county, programmes: 0, reached: 0, facilities: 0 };
      bySubCountyMap[p.sub_county].programmes += 1;
      bySubCountyMap[p.sub_county].reached += Number(p.reached_beneficiaries) || 0;
    }
    for (const f of facilities) {
      if (!bySubCountyMap[f.sub_county]) bySubCountyMap[f.sub_county] = { subCounty: f.sub_county, programmes: 0, reached: 0, facilities: 0 };
      bySubCountyMap[f.sub_county].facilities += 1;
    }

    return {
      summary: {
        totalProgrammes: programmes.length,
        activeProgrammes: programmes.filter(p => p.status === 'active').length,
        targetBeneficiaries,
        reachedBeneficiaries,
        reachRatePct: targetBeneficiaries > 0 ? Math.round((reachedBeneficiaries / targetBeneficiaries) * 100) : 0,
        totalBudget,
        totalExtensionVisits,
        totalFacilities: facilities.length,
        operationalFacilities: facilities.filter(f => f.operational_status === 'operational').length,
      },
      bySubCounty: Object.values(bySubCountyMap),
      geoPoints: facilities.filter(f => f.latitude !== null && f.longitude !== null),
    };
  }
}
