import crypto from 'node:crypto';
import { getDb } from '../db';
import { logAudit, isDocketIsolatedUser, type UserSession } from '../auth';

const VALID_SUBCOUNTIES = ['Keiyo North', 'Keiyo South', 'Marakwet East', 'Marakwet West', 'County HQ - Iten'];
const VALID_ASSET_CLASSES = ['vehicle', 'equipment', 'building', 'land', 'machinery', 'ict_resource', 'infrastructure'];

export class AssetService {
  public static initAssetDatabase(): void {
    const db = getDb();

    db.exec(`
      CREATE TABLE IF NOT EXISTS county_asset_maintenance_logs (
        id TEXT PRIMARY KEY,
        asset_id TEXT NOT NULL,
        service_date TEXT NOT NULL,
        maintenance_type TEXT NOT NULL DEFAULT 'preventive',
        cost REAL NOT NULL DEFAULT 0,
        technician_or_vendor TEXT NOT NULL,
        next_due_date TEXT,
        condition_after TEXT NOT NULL DEFAULT 'good',
        notes TEXT,
        recorded_by TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (asset_id) REFERENCES service_infrastructure_assets(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_asset_maint_asset ON county_asset_maintenance_logs(asset_id);
    `);

    try {
      const cols = (db.prepare('PRAGMA table_info(service_infrastructure_assets)').all() as any[]).map(c => c.name);
      const migrations: Array<[string, string]> = [
        ['asset_class', "TEXT NOT NULL DEFAULT 'infrastructure'"],
        ['serial_or_reg_no', 'TEXT'],
        ['location_details', 'TEXT'],
        ['responsible_officer_id', 'TEXT'],
        ['responsible_officer_name', 'TEXT'],
        ['acquisition_date', 'TEXT'],
        ['acquisition_cost', 'REAL DEFAULT 0'],
        ['current_valuation', 'REAL DEFAULT 0'],
        ['useful_life_years', 'INTEGER DEFAULT 10'],
        ['maintenance_interval_days', 'INTEGER DEFAULT 180'],
        ['next_maintenance_date', 'TEXT'],
        ['disposal_status', "TEXT NOT NULL DEFAULT 'active'"],
        ['disposal_date', 'TEXT'],
        ['disposal_method', 'TEXT'],
        ['disposal_value', 'REAL DEFAULT 0'],
        ['disposal_notes', 'TEXT'],
      ];
      for (const [col, def] of migrations) {
        if (!cols.includes(col)) {
          db.exec(`ALTER TABLE service_infrastructure_assets ADD COLUMN ${col} ${def};`);
        }
      }
    } catch {}
  }

  private static validateCoords(lat?: any, lng?: any): { lat: number | null; lng: number | null } {
    if (lat === undefined || lat === null || lat === '' || lng === undefined || lng === null || lng === '') {
      return { lat: null, lng: null };
    }
    const latNum = Number(lat);
    const lngNum = Number(lng);
    if (isNaN(latNum) || isNaN(lngNum)) {
      throw new Error('Latitude and longitude must be valid numbers.');
    }
    if (latNum < 0.15 || latNum > 1.45 || lngNum < 35.20 || lngNum > 35.85) {
      throw new Error('Coordinates fall outside Elgeyo-Marakwet County geographical boundaries (Lat 0.15..1.45, Lng 35.20..35.85).');
    }
    return { lat: latNum, lng: lngNum };
  }

  public static listAssets(user: UserSession, filters?: {
    docketId?: string;
    assetClass?: string;
    subCounty?: string;
    condition?: string;
    disposalStatus?: string;
    dueMaintenance?: boolean;
    search?: string;
  }) {
    const db = getDb();
    const conditions: string[] = ['1=1'];
    const params: any[] = [];

    if (isDocketIsolatedUser(user) && user.docket_id) {
      conditions.push('a.docket_id = ?');
      params.push(user.docket_id);
    } else if (filters?.docketId && filters.docketId !== 'all') {
      conditions.push('a.docket_id = ?');
      params.push(filters.docketId);
    }

    if (filters?.assetClass && filters.assetClass !== 'all') {
      conditions.push('a.asset_class = ?');
      params.push(filters.assetClass);
    }
    if (filters?.subCounty && filters.subCounty !== 'all') {
      conditions.push('a.sub_county = ?');
      params.push(filters.subCounty);
    }
    if (filters?.condition && filters.condition !== 'all') {
      conditions.push('a.condition_status = ?');
      params.push(filters.condition);
    }
    if (filters?.disposalStatus && filters.disposalStatus !== 'all') {
      conditions.push('a.disposal_status = ?');
      params.push(filters.disposalStatus);
    }
    if (filters?.dueMaintenance) {
      conditions.push("a.next_maintenance_date IS NOT NULL AND date(a.next_maintenance_date) <= date('now', '+30 days') AND a.disposal_status = 'active'");
    }
    if (filters?.search && filters.search.trim()) {
      const term = `%${filters.search.trim()}%`;
      conditions.push("(a.name LIKE ? OR a.asset_code LIKE ? OR COALESCE(a.serial_or_reg_no, '') LIKE ? OR COALESCE(a.responsible_officer_name, '') LIKE ?)");
      params.push(term, term, term, term);
    }

    const rows = db.prepare(`
      SELECT a.*, d.name as docket_name, d.abbreviation as docket_abbreviation
      FROM service_infrastructure_assets a
      LEFT JOIN dockets d ON a.docket_id = d.id
      WHERE ${conditions.join(' AND ')}
      ORDER BY a.created_at DESC
    `).all(...params) as any[];

    return rows.map(r => ({
      ...r,
      maintenance_history: (() => {
        try { return JSON.parse(r.maintenance_history || '[]'); } catch { return []; }
      })(),
    }));
  }

  public static createAsset(data: any, user: UserSession) {
    const db = getDb();
    const docketId = isDocketIsolatedUser(user) && user.docket_id ? user.docket_id : data.docketId;
    if (!docketId || !data.name || !data.subCounty || !data.ward) {
      throw new Error('Asset name, docket, sub-county, and ward are required.');
    }
    if (!VALID_SUBCOUNTIES.includes(data.subCounty)) {
      throw new Error(`Invalid sub-county '${data.subCounty}'.`);
    }

    const assetClass = VALID_ASSET_CLASSES.includes(data.assetClass) ? data.assetClass : 'equipment';
    const { lat, lng } = AssetService.validateCoords(data.latitude, data.longitude);

    const serial = data.serialOrRegNo?.trim() || null;
    if (serial) {
      const dupSerial = db.prepare('SELECT id, asset_code FROM service_infrastructure_assets WHERE LOWER(serial_or_reg_no) = LOWER(?)').get(serial) as any;
      if (dupSerial) {
        throw new Error(`Duplicate asset blocked: Serial/Registration number '${serial}' already registered under ${dupSerial.asset_code}.`);
      }
    }

    const docket = db.prepare('SELECT abbreviation FROM dockets WHERE id = ?').get(docketId) as any;
    const abbr = docket?.abbreviation || 'AST';
    const id = `ast-${crypto.randomUUID().slice(0, 8)}`;
    const code = data.assetCode?.trim() || `EMC/AST/${abbr}/${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

    const dupCode = db.prepare('SELECT id FROM service_infrastructure_assets WHERE LOWER(asset_code) = LOWER(?)').get(code);
    if (dupCode) {
      throw new Error(`Duplicate asset code '${code}' already exists.`);
    }

    const acqCost = Number(data.acquisitionCost) || 0;
    const curVal = data.currentValuation !== undefined ? Number(data.currentValuation) : acqCost;

    db.prepare(`
      INSERT INTO service_infrastructure_assets (
        id, docket_id, asset_code, name, category, asset_class, serial_or_reg_no,
        description, department_id, sub_county, ward, location_details,
        latitude, longitude, condition_status, operational_status,
        responsible_officer_id, responsible_officer_name, acquisition_date,
        acquisition_cost, current_valuation, useful_life_years,
        maintenance_interval_days, next_maintenance_date, disposal_status,
        maintenance_history, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', '[]', ?)
    `).run(
      id,
      docketId,
      code,
      data.name.trim(),
      data.category || assetClass,
      assetClass,
      serial,
      data.description || null,
      data.departmentId || null,
      data.subCounty,
      data.ward.trim(),
      data.locationDetails || null,
      lat,
      lng,
      data.conditionStatus || 'good',
      data.operationalStatus || 'operational',
      data.responsibleOfficerId || null,
      data.responsibleOfficerName || user.full_name,
      data.acquisitionDate || new Date().toISOString().split('T')[0],
      acqCost,
      curVal,
      Number(data.usefulLifeYears) || 10,
      Number(data.maintenanceIntervalDays) || 180,
      data.nextMaintenanceDate || null,
      user.id
    );

    logAudit({
      userId: user.id,
      userName: user.full_name,
      userRole: user.role,
      action: 'COUNTY_ASSET_REGISTERED',
      resourceType: 'COUNTY_ASSET',
      resourceId: id,
      details: { assetCode: code, assetClass, docketId, acquisitionCost: acqCost },
    });

    return db.prepare('SELECT * FROM service_infrastructure_assets WHERE id = ?').get(id);
  }

  public static updateAsset(id: string, data: any, user: UserSession) {
    const db = getDb();
    const asset = db.prepare('SELECT * FROM service_infrastructure_assets WHERE id = ?').get(id) as any;
    if (!asset) throw new Error('Asset record not found.');
    if (isDocketIsolatedUser(user) && user.docket_id && asset.docket_id !== user.docket_id) {
      throw new Error('Access denied: CECMs may only update assets within their assigned docket.');
    }

    db.prepare(`
      UPDATE service_infrastructure_assets
      SET condition_status = COALESCE(?, condition_status),
          operational_status = COALESCE(?, operational_status),
          responsible_officer_name = COALESCE(?, responsible_officer_name),
          current_valuation = COALESCE(?, current_valuation),
          next_maintenance_date = COALESCE(?, next_maintenance_date),
          location_details = COALESCE(?, location_details),
          updated_at = datetime('now')
      WHERE id = ?
    `).run(
      data.conditionStatus || null,
      data.operationalStatus || null,
      data.responsibleOfficerName || null,
      data.currentValuation !== undefined ? Number(data.currentValuation) : null,
      data.nextMaintenanceDate || null,
      data.locationDetails || null,
      id
    );

    logAudit({
      userId: user.id,
      userName: user.full_name,
      userRole: user.role,
      action: 'COUNTY_ASSET_UPDATED',
      resourceType: 'COUNTY_ASSET',
      resourceId: id,
      details: data,
    });

    return db.prepare('SELECT * FROM service_infrastructure_assets WHERE id = ?').get(id);
  }

  public static recordMaintenance(assetId: string, data: {
    serviceDate?: string;
    maintenanceType?: string;
    cost?: number;
    technicianOrVendor: string;
    nextDueDate?: string;
    conditionAfter?: string;
    notes: string;
  }, user: UserSession) {
    const db = getDb();
    const asset = db.prepare('SELECT * FROM service_infrastructure_assets WHERE id = ?').get(assetId) as any;
    if (!asset) throw new Error('Asset not found.');
    if (isDocketIsolatedUser(user) && user.docket_id && asset.docket_id !== user.docket_id) {
      throw new Error('Access denied: Cross-docket asset maintenance update prohibited.');
    }

    const logId = `am-${crypto.randomUUID().slice(0, 8)}`;
    const serviceDate = data.serviceDate || new Date().toISOString().split('T')[0];
    const conditionAfter = data.conditionAfter || asset.condition_status || 'good';

    db.prepare(`
      INSERT INTO county_asset_maintenance_logs (
        id, asset_id, service_date, maintenance_type, cost,
        technician_or_vendor, next_due_date, condition_after, notes, recorded_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      logId,
      assetId,
      serviceDate,
      data.maintenanceType || 'preventive',
      Number(data.cost) || 0,
      data.technicianOrVendor || user.full_name,
      data.nextDueDate || null,
      conditionAfter,
      data.notes,
      user.full_name
    );

    let history: any[] = [];
    try { history = JSON.parse(asset.maintenance_history || '[]'); } catch {}
    history.unshift({
      date: serviceDate,
      officer: data.technicianOrVendor || user.full_name,
      notes: data.notes,
      newCondition: conditionAfter,
      cost: Number(data.cost) || 0,
      type: data.maintenanceType || 'preventive',
    });

    db.prepare(`
      UPDATE service_infrastructure_assets
      SET maintenance_history = ?,
          condition_status = ?,
          operational_status = 'operational',
          next_maintenance_date = COALESCE(?, next_maintenance_date),
          updated_at = datetime('now')
      WHERE id = ?
    `).run(JSON.stringify(history), conditionAfter, data.nextDueDate || null, assetId);

    logAudit({
      userId: user.id,
      userName: user.full_name,
      userRole: user.role,
      action: 'COUNTY_ASSET_MAINTENANCE_LOGGED',
      resourceType: 'COUNTY_ASSET',
      resourceId: assetId,
      details: { serviceDate, cost: data.cost, conditionAfter },
    });

    return db.prepare('SELECT * FROM service_infrastructure_assets WHERE id = ?').get(assetId);
  }

  public static disposeAsset(assetId: string, data: {
    disposalMethod: string;
    disposalDate?: string;
    disposalValue?: number;
    disposalNotes: string;
  }, user: UserSession) {
    const db = getDb();
    const asset = db.prepare('SELECT * FROM service_infrastructure_assets WHERE id = ?').get(assetId) as any;
    if (!asset) throw new Error('Asset not found.');
    if (isDocketIsolatedUser(user) && user.docket_id && asset.docket_id !== user.docket_id) {
      throw new Error('Access denied: Cross-docket asset disposal prohibited.');
    }
    if (asset.disposal_status === 'disposed') {
      throw new Error('Asset has already been disposed.');
    }

    const dispDate = data.disposalDate || new Date().toISOString().split('T')[0];
    db.prepare(`
      UPDATE service_infrastructure_assets
      SET disposal_status = 'disposed',
          disposal_date = ?,
          disposal_method = ?,
          disposal_value = ?,
          disposal_notes = ?,
          condition_status = 'decommissioned',
          operational_status = 'non_functional',
          updated_at = datetime('now')
      WHERE id = ?
    `).run(dispDate, data.disposalMethod, Number(data.disposalValue) || 0, data.disposalNotes || null, assetId);

    logAudit({
      userId: user.id,
      userName: user.full_name,
      userRole: user.role,
      action: 'COUNTY_ASSET_DISPOSED',
      resourceType: 'COUNTY_ASSET',
      resourceId: assetId,
      details: { disposalMethod: data.disposalMethod, disposalValue: data.disposalValue, dispDate },
    });

    return db.prepare('SELECT * FROM service_infrastructure_assets WHERE id = ?').get(assetId);
  }

  public static getAssetSummary(user: UserSession) {
    const assets = AssetService.listAssets(user);
    const active = assets.filter(a => a.disposal_status !== 'disposed');
    const totalAcquisitionCost = active.reduce((s, a) => s + (Number(a.acquisition_cost) || 0), 0);
    const totalCurrentValuation = active.reduce((s, a) => s + (Number(a.current_valuation) || 0), 0);
    const today = new Date().toISOString().split('T')[0];
    const maintenanceDueCount = active.filter(a => a.next_maintenance_date && a.next_maintenance_date <= today).length;
    const criticalCount = active.filter(a => a.condition_status === 'critical').length;

    const byClassMap: Record<string, { assetClass: string; count: number; valuation: number }> = {};
    for (const a of active) {
      const cls = a.asset_class || 'infrastructure';
      if (!byClassMap[cls]) byClassMap[cls] = { assetClass: cls, count: 0, valuation: 0 };
      byClassMap[cls].count += 1;
      byClassMap[cls].valuation += Number(a.current_valuation) || 0;
    }

    return {
      totalAssets: assets.length,
      activeAssets: active.length,
      disposedAssets: assets.length - active.length,
      totalAcquisitionCost,
      totalCurrentValuation,
      maintenanceDueCount,
      criticalCount,
      byClass: Object.values(byClassMap),
    };
  }
}
