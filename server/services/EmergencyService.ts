import crypto from 'node:crypto';
import { getDb } from '../db';
import { logAudit, type UserSession } from '../auth';
import { CountyEventService } from './CountyEventService';

const VALID_SUBCOUNTIES = ['Keiyo North', 'Keiyo South', 'Marakwet East', 'Marakwet West', 'Countywide'];

export class EmergencyService {
  public static initEmergencyDatabase(): void {
    const db = getDb();
    db.exec(`
      CREATE TABLE IF NOT EXISTS emergency_incidents (
        id TEXT PRIMARY KEY,
        incident_code TEXT UNIQUE NOT NULL,
        title TEXT NOT NULL,
        category TEXT NOT NULL, -- flood, landslide, drought, fire, disease_outbreak, road_collapse, water_contamination, other
        severity TEXT NOT NULL DEFAULT 'moderate', -- low, moderate, high, critical
        docket_id TEXT,
        sub_county TEXT NOT NULL,
        ward TEXT NOT NULL,
        location_name TEXT NOT NULL,
        latitude REAL,
        longitude REAL,
        affected_households INTEGER NOT NULL DEFAULT 0,
        immediate_needs TEXT,
        commander_name TEXT,
        commander_user_id TEXT,
        status TEXT NOT NULL DEFAULT 'reported', -- reported, dispatched, contained, resolved, closed
        resolution_notes TEXT,
        reported_by_id TEXT NOT NULL,
        reported_by_name TEXT NOT NULL,
        resolved_at TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE INDEX IF NOT EXISTS idx_emerg_status ON emergency_incidents(status);
      CREATE INDEX IF NOT EXISTS idx_emerg_severity ON emergency_incidents(severity);
      CREATE INDEX IF NOT EXISTS idx_emerg_sc ON emergency_incidents(sub_county);

      CREATE TABLE IF NOT EXISTS emergency_resources (
        id TEXT PRIMARY KEY,
        resource_code TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL,
        resource_type TEXT NOT NULL, -- ambulance, fire_engine, excavator, relief_food, medical_kit, water_bowser, shelter_tents, communication
        quantity_total REAL NOT NULL DEFAULT 1,
        quantity_available REAL NOT NULL DEFAULT 1,
        unit TEXT NOT NULL DEFAULT 'Units',
        depot_location TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'standby', -- standby, partially_deployed, deployed, maintenance
        last_checked_at TEXT NOT NULL DEFAULT (datetime('now')),
        created_by TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS emergency_dispatches (
        id TEXT PRIMARY KEY,
        incident_id TEXT NOT NULL,
        resource_id TEXT NOT NULL,
        quantity_allocated REAL NOT NULL DEFAULT 1,
        dispatched_to_officer TEXT NOT NULL,
        dispatched_at TEXT NOT NULL DEFAULT (datetime('now')),
        returned_at TEXT,
        status TEXT NOT NULL DEFAULT 'dispatched', -- dispatched, returned, consumed
        notes TEXT,
        dispatched_by TEXT NOT NULL,
        FOREIGN KEY (incident_id) REFERENCES emergency_incidents(id) ON DELETE CASCADE,
        FOREIGN KEY (resource_id) REFERENCES emergency_resources(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_edisp_incident ON emergency_dispatches(incident_id);
      CREATE INDEX IF NOT EXISTS idx_edisp_resource ON emergency_dispatches(resource_id);
    `);
  }

  private static validateEmcCoords(lat?: any, lng?: any): { lat: number | null; lng: number | null } {
    if (lat === undefined || lat === null || lat === '' || lng === undefined || lng === null || lng === '') {
      return { lat: null, lng: null };
    }
    const latNum = Number(lat);
    const lngNum = Number(lng);
    if (isNaN(latNum) || isNaN(lngNum)) {
      throw new Error('Emergency GPS coordinates must be valid numbers.');
    }
    if (latNum < 0.15 || latNum > 1.45 || lngNum < 35.20 || lngNum > 35.85) {
      throw new Error('Emergency GPS coordinates must lie within Elgeyo-Marakwet County bounds (Lat 0.15..1.45, Lng 35.20..35.85).');
    }
    return { lat: latNum, lng: lngNum };
  }

  public static listIncidents(filters?: { status?: string; severity?: string; subCounty?: string }) {
    const db = getDb();
    const conditions: string[] = ['1=1'];
    const params: any[] = [];
    if (filters?.status && filters.status !== 'all') {
      conditions.push('ei.status = ?');
      params.push(filters.status);
    }
    if (filters?.severity && filters.severity !== 'all') {
      conditions.push('ei.severity = ?');
      params.push(filters.severity);
    }
    if (filters?.subCounty && filters.subCounty !== 'all') {
      conditions.push('ei.sub_county = ?');
      params.push(filters.subCounty);
    }
    return db.prepare(`
      SELECT ei.*, d.name as docket_name,
             (SELECT COUNT(*) FROM emergency_dispatches ed WHERE ed.incident_id = ei.id AND ed.status = 'dispatched') as active_dispatches_count
      FROM emergency_incidents ei
      LEFT JOIN dockets d ON ei.docket_id = d.id
      WHERE ${conditions.join(' AND ')}
      ORDER BY CASE ei.severity WHEN 'critical' THEN 1 WHEN 'high' THEN 2 WHEN 'moderate' THEN 3 ELSE 4 END, ei.created_at DESC
    `).all(...params);
  }

  public static reportIncident(data: any, user: UserSession) {
    const db = getDb();
    if (!data.title || !data.category || !data.subCounty || !data.ward || !data.locationName) {
      throw new Error('Title, category, sub-county, ward, and location name are required.');
    }
    if (!VALID_SUBCOUNTIES.includes(data.subCounty)) {
      throw new Error(`Invalid sub-county '${data.subCounty}'.`);
    }

    const { lat, lng } = EmergencyService.validateEmcCoords(data.latitude, data.longitude);
    const id = `emg-${crypto.randomUUID().slice(0, 8)}`;
    const code = `EMC/EMG/${new Date().getFullYear()}/${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const severity = ['low', 'moderate', 'high', 'critical'].includes(data.severity) ? data.severity : 'moderate';

    db.prepare(`
      INSERT INTO emergency_incidents (
        id, incident_code, title, category, severity, docket_id,
        sub_county, ward, location_name, latitude, longitude,
        affected_households, immediate_needs, commander_name,
        status, reported_by_id, reported_by_name
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'reported', ?, ?)
    `).run(
      id,
      code,
      data.title.trim(),
      data.category,
      severity,
      data.docketId || null,
      data.subCounty,
      data.ward.trim(),
      data.locationName.trim(),
      lat,
      lng,
      Number(data.affectedHouseholds) || 0,
      data.immediateNeeds || null,
      data.commanderName || null,
      user.id,
      user.full_name
    );

    CountyEventService.recordEvent({
      eventType: 'emergency_incident_reported',
      actingUser: { id: user.id, fullName: user.full_name, role: user.role },
      docketId: data.docketId || undefined,
      relatedRecordId: id,
      relatedRecordType: 'emergency_incident',
      summary: `[${severity.toUpperCase()}] Emergency ${code}: ${data.title.trim()} at ${data.locationName} (${data.subCounty})`,
      severity: severity === 'critical' || severity === 'high' ? 'critical' : 'warning',
      visibility: 'county_wide',
    });

    logAudit({
      userId: user.id,
      userName: user.full_name,
      userRole: user.role,
      action: 'EMERGENCY_INCIDENT_REPORTED',
      resourceType: 'EMERGENCY_INCIDENT',
      resourceId: id,
      details: { code, severity, subCounty: data.subCounty, latitude: lat, longitude: lng },
    });

    return db.prepare('SELECT * FROM emergency_incidents WHERE id = ?').get(id);
  }

  public static updateIncident(id: string, data: {
    status?: string;
    commanderName?: string;
    resolutionNotes?: string;
    severity?: string;
  }, user: UserSession) {
    const db = getDb();
    const existing = db.prepare('SELECT * FROM emergency_incidents WHERE id = ?').get(id) as any;
    if (!existing) throw new Error('Emergency incident not found.');

    const resolvedAt = (data.status === 'resolved' || data.status === 'closed') && !existing.resolved_at
      ? new Date().toISOString()
      : existing.resolved_at;

    db.prepare(`
      UPDATE emergency_incidents
      SET status = COALESCE(?, status),
          severity = COALESCE(?, severity),
          commander_name = COALESCE(?, commander_name),
          resolution_notes = COALESCE(?, resolution_notes),
          resolved_at = ?,
          updated_at = datetime('now')
      WHERE id = ?
    `).run(data.status || null, data.severity || null, data.commanderName || null, data.resolutionNotes || null, resolvedAt, id);

    logAudit({
      userId: user.id,
      userName: user.full_name,
      userRole: user.role,
      action: 'EMERGENCY_INCIDENT_UPDATED',
      resourceType: 'EMERGENCY_INCIDENT',
      resourceId: id,
      details: data,
    });

    return db.prepare('SELECT * FROM emergency_incidents WHERE id = ?').get(id);
  }

  public static listResources() {
    const db = getDb();
    return db.prepare('SELECT * FROM emergency_resources ORDER BY resource_type ASC, name ASC').all();
  }

  public static createResource(data: any, user: UserSession) {
    const db = getDb();
    if (!data.name || !data.resourceType || !data.depotLocation) {
      throw new Error('Resource name, type, and depot location are required.');
    }
    const qty = Number(data.quantityTotal) || 1;
    const id = `eres-${crypto.randomUUID().slice(0, 8)}`;
    const code = `EMC/RES/${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    db.prepare(`
      INSERT INTO emergency_resources (
        id, resource_code, name, resource_type, quantity_total, quantity_available,
        unit, depot_location, status, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'standby', ?)
    `).run(
      id,
      code,
      data.name.trim(),
      data.resourceType,
      qty,
      qty,
      data.unit || 'Units',
      data.depotLocation.trim(),
      user.id
    );
    return db.prepare('SELECT * FROM emergency_resources WHERE id = ?').get(id);
  }

  public static listDispatches(incidentId?: string) {
    const db = getDb();
    let sql = `
      SELECT ed.*, ei.incident_code, ei.title as incident_title,
             er.resource_code, er.name as resource_name, er.resource_type, er.unit
      FROM emergency_dispatches ed
      JOIN emergency_incidents ei ON ed.incident_id = ei.id
      JOIN emergency_resources er ON ed.resource_id = er.id
    `;
    const params: any[] = [];
    if (incidentId) {
      sql += ' WHERE ed.incident_id = ?';
      params.push(incidentId);
    }
    sql += ' ORDER BY ed.dispatched_at DESC';
    return db.prepare(sql).all(...params);
  }

  public static dispatchResource(data: {
    incidentId: string;
    resourceId: string;
    quantityAllocated: number;
    dispatchedToOfficer: string;
    notes?: string;
  }, user: UserSession) {
    const db = getDb();
    const incident = db.prepare('SELECT * FROM emergency_incidents WHERE id = ?').get(data.incidentId) as any;
    if (!incident) throw new Error('Emergency incident not found.');
    const resource = db.prepare('SELECT * FROM emergency_resources WHERE id = ?').get(data.resourceId) as any;
    if (!resource) throw new Error('Emergency resource not found.');

    const qty = Number(data.quantityAllocated) || 1;
    if (qty <= 0 || qty > resource.quantity_available) {
      throw new Error(`Insufficient stock: Requested ${qty} ${resource.unit}, but only ${resource.quantity_available} ${resource.unit} available.`);
    }

    const id = `edisp-${crypto.randomUUID().slice(0, 8)}`;
    db.prepare(`
      INSERT INTO emergency_dispatches (
        id, incident_id, resource_id, quantity_allocated, dispatched_to_officer, status, notes, dispatched_by
      ) VALUES (?, ?, ?, ?, ?, 'dispatched', ?, ?)
    `).run(id, data.incidentId, data.resourceId, qty, data.dispatchedToOfficer || user.full_name, data.notes || null, user.full_name);

    const newAvail = resource.quantity_available - qty;
    const newResStatus = newAvail === 0 ? 'deployed' : 'partially_deployed';
    db.prepare('UPDATE emergency_resources SET quantity_available = ?, status = ? WHERE id = ?').run(newAvail, newResStatus, data.resourceId);

    if (incident.status === 'reported') {
      db.prepare(`UPDATE emergency_incidents SET status = 'dispatched', updated_at = datetime('now') WHERE id = ?`).run(data.incidentId);
    }

    logAudit({
      userId: user.id,
      userName: user.full_name,
      userRole: user.role,
      action: 'EMERGENCY_RESOURCE_DISPATCHED',
      resourceType: 'EMERGENCY_DISPATCH',
      resourceId: id,
      details: { incidentId: data.incidentId, resourceId: data.resourceId, quantity: qty },
    });

    return db.prepare('SELECT * FROM emergency_dispatches WHERE id = ?').get(id);
  }

  public static returnDispatch(dispatchId: string, consumed: boolean, user: UserSession) {
    const db = getDb();
    const disp = db.prepare('SELECT * FROM emergency_dispatches WHERE id = ?').get(dispatchId) as any;
    if (!disp) throw new Error('Dispatch record not found.');
    if (disp.status !== 'dispatched') throw new Error('Dispatch has already been closed/returned.');

    const newDispStatus = consumed ? 'consumed' : 'returned';
    db.prepare(`UPDATE emergency_dispatches SET status = ?, returned_at = datetime('now') WHERE id = ?`).run(newDispStatus, dispatchId);

    if (!consumed) {
      const resource = db.prepare('SELECT * FROM emergency_resources WHERE id = ?').get(disp.resource_id) as any;
      if (resource) {
        const restored = Math.min(resource.quantity_total, resource.quantity_available + disp.quantity_allocated);
        const resStatus = restored >= resource.quantity_total ? 'standby' : 'partially_deployed';
        db.prepare('UPDATE emergency_resources SET quantity_available = ?, status = ? WHERE id = ?').run(restored, resStatus, resource.id);
      }
    }

    logAudit({
      userId: user.id,
      userName: user.full_name,
      userRole: user.role,
      action: consumed ? 'EMERGENCY_RESOURCE_CONSUMED' : 'EMERGENCY_RESOURCE_RETURNED',
      resourceType: 'EMERGENCY_DISPATCH',
      resourceId: dispatchId,
    });

    return db.prepare('SELECT * FROM emergency_dispatches WHERE id = ?').get(dispatchId);
  }

  public static getSummary() {
    const db = getDb();
    const incidents = db.prepare('SELECT * FROM emergency_incidents').all() as any[];
    const resources = db.prepare('SELECT * FROM emergency_resources').all() as any[];
    const openIncidents = incidents.filter(i => !['resolved', 'closed'].includes(i.status));
    const criticalActive = openIncidents.filter(i => i.severity === 'critical' || i.severity === 'high').length;
    const totalAffectedHouseholds = openIncidents.reduce((s, i) => s + (Number(i.affected_households) || 0), 0);

    return {
      totalIncidents: incidents.length,
      openIncidents: openIncidents.length,
      criticalActive,
      resolvedIncidents: incidents.filter(i => i.status === 'resolved' || i.status === 'closed').length,
      totalAffectedHouseholds,
      totalResources: resources.length,
      availableResourceUnits: resources.reduce((s, r) => s + (Number(r.quantity_available) || 0), 0),
    };
  }
}
