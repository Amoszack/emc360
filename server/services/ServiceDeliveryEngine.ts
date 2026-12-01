import crypto from 'node:crypto';
import { getDb, runSqliteTransaction } from '../db';
import { logAudit, type UserSession } from '../auth';

const VALID_SUBCOUNTIES = ['Keiyo North', 'Keiyo South', 'Marakwet East', 'Marakwet West'];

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

const ALLOWED_TRANSITIONS: Record<ServiceDeliveryStatus, ServiceDeliveryStatus[]> = {
  registered: ['assigned', 'under_assessment', 'approved', 'in_progress', 'rejected', 'cancelled', 'escalated'],
  assigned: ['under_assessment', 'approved', 'in_progress', 'verification', 'rejected', 'cancelled', 'escalated'],
  under_assessment: ['assigned', 'approved', 'in_progress', 'verification', 'rejected', 'cancelled', 'escalated'],
  approved: ['assigned', 'in_progress', 'verification', 'cancelled', 'escalated'],
  in_progress: ['verification', 'escalated', 'cancelled'],
  verification: ['resolved', 'in_progress', 'reopened', 'escalated'],
  resolved: ['closed', 'reopened'],
  closed: ['reopened'],
  rejected: ['reopened'],
  cancelled: ['reopened'],
  reopened: ['assigned', 'under_assessment', 'approved', 'in_progress', 'verification', 'escalated'],
  escalated: ['assigned', 'under_assessment', 'approved', 'in_progress', 'verification', 'resolved', 'cancelled'],
};

const DEFAULT_SLA_HOURS: Record<string, number> = {
  critical: 12,
  high: 24,
  normal: 48,
  low: 96,
};

export class ServiceDeliveryError extends Error {
  public statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
  }
}

export class ServiceDeliveryEngine {
  private static initialized = false;

  public static init(): void {
    if (this.initialized) return;
    const db = getDb();

    db.exec(`
      CREATE TABLE IF NOT EXISTS service_delivery_records (
        id TEXT PRIMARY KEY,
        case_code TEXT UNIQUE NOT NULL,
        docket_id TEXT NOT NULL,
        service_category TEXT NOT NULL,
        title TEXT NOT NULL,
        description TEXT NOT NULL,
        sub_county TEXT NOT NULL,
        ward TEXT,
        facility_id TEXT,
        facility_name TEXT,
        latitude REAL,
        longitude REAL,
        is_gis_eligible INTEGER NOT NULL DEFAULT 0,
        priority TEXT NOT NULL DEFAULT 'normal',
        status TEXT NOT NULL DEFAULT 'registered',
        sla_hours INTEGER NOT NULL DEFAULT 48,
        sla_due_at TEXT,
        escalation_level INTEGER NOT NULL DEFAULT 0,
        escalation_reason TEXT,
        escalated_at TEXT,
        created_by_id TEXT NOT NULL,
        created_by_name TEXT NOT NULL,
        responsible_officer_id TEXT,
        responsible_officer_name TEXT,
        performed_by_id TEXT,
        performed_by_name TEXT,
        approved_by_id TEXT,
        approved_by_name TEXT,
        verified_by_id TEXT,
        verified_by_name TEXT,
        registered_at TEXT NOT NULL DEFAULT (datetime('now')),
        assigned_at TEXT,
        started_at TEXT,
        verified_at TEXT,
        resolved_at TEXT,
        closed_at TEXT,
        reopened_count INTEGER NOT NULL DEFAULT 0,
        response_time_hours REAL,
        resolution_time_hours REAL,
        supporting_documents_json TEXT NOT NULL DEFAULT '[]',
        photos_json TEXT NOT NULL DEFAULT '[]',
        outcome_notes TEXT,
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE INDEX IF NOT EXISTS idx_sdr_docket_status ON service_delivery_records(docket_id, status);
      CREATE INDEX IF NOT EXISTS idx_sdr_sc ON service_delivery_records(sub_county);

      CREATE TABLE IF NOT EXISTS service_delivery_history (
        id TEXT PRIMARY KEY,
        record_id TEXT NOT NULL,
        docket_id TEXT NOT NULL,
        action TEXT NOT NULL,
        from_status TEXT,
        to_status TEXT NOT NULL,
        actor_id TEXT NOT NULL,
        actor_name TEXT NOT NULL,
        actor_role TEXT NOT NULL,
        notes TEXT,
        attachments_json TEXT NOT NULL DEFAULT '[]',
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (record_id) REFERENCES service_delivery_records(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_sdh_record ON service_delivery_history(record_id, created_at ASC);
    `);

    this.seedBaselineRecords();
    this.initialized = true;
  }

  private static seedBaselineRecords(): void {
    const db = getDb();
    const count = (db.prepare('SELECT COUNT(*) as c FROM service_delivery_records').get() as any)?.c || 0;
    if (count > 0) return;

    const seeds = [
      {
        id: 'sd-seed-1',
        code: 'SD-2026-0101',
        docketId: 'health-services',
        cat: 'Cold Chain & Vaccine Logistics',
        title: 'Tot Sub-County Hospital Cold-Chain Compressor Overhaul',
        desc: 'Replace failing vaccine freezer compressor and install continuous temperature telemetry logger.',
        sc: 'Marakwet East',
        ward: 'Endo',
        facId: 'hf-tot-sch',
        facName: 'Tot Sub-County Hospital',
        lat: 1.1892,
        lng: 35.6641,
        priority: 'high',
        status: 'verification',
        slaHours: 24,
        slaOffset: '+14 hours',
        regOffset: '-18 hours',
        respId: 'seed-biomed-eng',
        respName: 'Biomedical Engineer Hillary Kipsang',
        perfId: 'seed-biomed-eng',
        perfName: 'Biomedical Engineer Hillary Kipsang',
        respHours: 2.5,
      },
      {
        id: 'sd-seed-2',
        code: 'SD-2026-0102',
        docketId: 'water-environment',
        cat: 'Water Main Burst & Supply Restoration',
        title: 'Cheptebo 110mm Gravity Main Pressure Valve Repair',
        desc: 'Burst gate valve along Soy South trunk main affecting 320 households; excavation and flange replacement underway.',
        sc: 'Keiyo South',
        ward: 'Soy South',
        facId: null,
        facName: 'Cheptebo Gravity Water Extension',
        lat: 0.5015,
        lng: 35.5964,
        priority: 'critical',
        status: 'in_progress',
        slaHours: 12,
        slaOffset: '-4 hours',
        regOffset: '-16 hours',
        respId: 'seed-water-tech',
        respName: 'Eng. Brian Koech',
        perfId: 'seed-water-tech',
        perfName: 'Eng. Brian Koech',
        respHours: 1.8,
      },
      {
        id: 'sd-seed-3',
        code: 'SD-2026-0103',
        docketId: 'roads-public-works',
        cat: 'Stormwater Drainage & Culvert Clearance',
        title: 'Chesoi-Chesongoch Chainage 14+200 Culvert Unblocking',
        desc: 'Desilt blocked 900mm culvert and stabilize escarpment shoulder with gabion wingwall.',
        sc: 'Marakwet East',
        ward: 'Sambirir',
        facId: null,
        facName: 'Chesoi-Chesongoch Corridor',
        lat: 1.0452,
        lng: 35.5944,
        priority: 'high',
        status: 'assigned',
        slaHours: 24,
        slaOffset: '+18 hours',
        regOffset: '-6 hours',
        respId: 'seed-roads-foreman',
        respName: 'Eng. Mercy Cherono',
        perfId: null,
        perfName: null,
        respHours: 1.2,
      },
      {
        id: 'sd-seed-4',
        code: 'SD-2026-0104',
        docketId: 'agriculture-livestock',
        cat: 'Livestock Disease Containment',
        title: 'Lelan Ward Emergency Foot-and-Mouth Ring Vaccination',
        desc: 'Rapid veterinary ring vaccination of 2,400 dairy cattle following neighbouring county alert.',
        sc: 'Marakwet West',
        ward: 'Lelan',
        facId: null,
        facName: 'Lelan Livestock Holding Ground',
        lat: 0.8924,
        lng: 35.4512,
        priority: 'high',
        status: 'resolved',
        slaHours: 24,
        slaOffset: '+4 hours',
        regOffset: '-20 hours',
        respId: 'seed-vet-off',
        respName: 'Dr. Gideon Tarus',
        perfId: 'seed-vet-off',
        perfName: 'Dr. Gideon Tarus',
        respHours: 1.5,
        resHours: 16.4,
      },
      {
        id: 'sd-seed-5',
        code: 'SD-2026-0105',
        docketId: 'education-training',
        cat: 'ECDE Facility Sanitation & Furniture',
        title: 'Chepkorio Model ECDE Classroom Desk Delivery',
        desc: 'Deliver and inspect 45 child-ergonomic ECDE tables and 90 chairs.',
        sc: 'Keiyo South',
        ward: 'Chepkorio',
        facId: null,
        facName: 'Chepkorio Model ECDE Centre',
        lat: 0.4222,
        lng: 35.5129,
        priority: 'normal',
        status: 'closed',
        slaHours: 48,
        slaOffset: '+24 hours',
        regOffset: '-36 hours',
        respId: 'seed-edu-off',
        respName: 'Joan Kipchumba',
        perfId: 'seed-edu-off',
        perfName: 'Joan Kipchumba',
        respHours: 4.0,
        resHours: 22.5,
      },
    ];

    const insRec = db.prepare(`
      INSERT INTO service_delivery_records (
        id, case_code, docket_id, service_category, title, description, sub_county, ward,
        facility_id, facility_name, latitude, longitude, is_gis_eligible, priority, status,
        sla_hours, sla_due_at, created_by_id, created_by_name, responsible_officer_id,
        responsible_officer_name, performed_by_id, performed_by_name, verified_by_id, verified_by_name,
        registered_at, response_time_hours, resolution_time_hours, outcome_notes
      ) VALUES (
        ?, ?, ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, 1, ?, ?,
        ?, datetime('now', ?), 'system-seed', 'County Operations Desk', ?,
        ?, ?, ?, ?, ?,
        datetime('now', ?), ?, ?, ?
      )
    `);

    const insHist = db.prepare(`
      INSERT INTO service_delivery_history (
        id, record_id, docket_id, action, from_status, to_status,
        actor_id, actor_name, actor_role, notes
      ) VALUES (?, ?, ?, ?, ?, ?, 'system-seed', 'County Operations Desk', 'docket_admin', ?)
    `);

    for (const s of seeds) {
      const verifiedId = ['resolved', 'closed'].includes(s.status) ? 'seed-independent-qa' : null;
      const verifiedName = ['resolved', 'closed'].includes(s.status) ? 'Independent QA Officer' : null;
      insRec.run(
        s.id, s.code, s.docketId, s.cat, s.title, s.desc, s.sc, s.ward,
        s.facId, s.facName, s.lat, s.lng, s.priority, s.status,
        s.slaHours, s.slaOffset, s.respId, s.respName, s.perfId, s.perfName,
        verifiedId, verifiedName, s.regOffset, s.respHours, s.resHours ?? null,
        ['resolved', 'closed'].includes(s.status) ? 'Independently verified and closed within county service charter.' : null
      );
      insHist.run(
        `sdh-${crypto.randomUUID().slice(0, 8)}`,
        s.id,
        s.docketId,
        'register_case',
        null,
        'registered',
        `Case registered under ${s.cat}`
      );
      if (s.status !== 'registered') {
        insHist.run(
          `sdh-${crypto.randomUUID().slice(0, 8)}`,
          s.id,
          s.docketId,
          'workflow_advance',
          'registered',
          s.status,
          `Operational status progressed to ${s.status}`
        );
      }
    }
  }

  private static enrichRecord(row: any) {
    if (!row) return null;
    const parseArr = (v: any) => {
      try { return typeof v === 'string' ? JSON.parse(v) : (v || []); } catch { return []; }
    };
    const isTerminal = ['resolved', 'closed', 'rejected', 'cancelled'].includes(row.status);
    const isOverdue = !isTerminal && row.sla_due_at && new Date(row.sla_due_at.replace(' ', 'T') + 'Z').getTime() < Date.now();
    return {
      ...row,
      is_sla_breached: Boolean(isOverdue),
      supporting_documents: parseArr(row.supporting_documents_json),
      photos: parseArr(row.photos_json),
    };
  }

  public static listRecords(filters?: {
    docketId?: string;
    subCounty?: string;
    facilityId?: string;
    serviceCategory?: string;
    status?: string;
    priority?: string;
    search?: string;
  }) {
    this.init();
    const db = getDb();
    const conds: string[] = ['1=1'];
    const params: any[] = [];

    if (filters?.docketId && filters.docketId !== 'all') {
      conds.push('r.docket_id = ?');
      params.push(filters.docketId);
    }
    if (filters?.subCounty && filters.subCounty !== 'all') {
      conds.push('r.sub_county = ?');
      params.push(filters.subCounty);
    }
    if (filters?.facilityId && filters.facilityId !== 'all') {
      conds.push('r.facility_id = ?');
      params.push(filters.facilityId);
    }
    if (filters?.serviceCategory && filters.serviceCategory !== 'all') {
      conds.push('r.service_category = ?');
      params.push(filters.serviceCategory);
    }
    if (filters?.status && filters.status !== 'all') {
      conds.push('r.status = ?');
      params.push(filters.status);
    }
    if (filters?.priority && filters.priority !== 'all') {
      conds.push('r.priority = ?');
      params.push(filters.priority);
    }
    if (filters?.search?.trim()) {
      conds.push('(r.title LIKE ? OR r.case_code LIKE ? OR r.facility_name LIKE ? OR r.service_category LIKE ?)');
      const term = `%${filters.search.trim()}%`;
      params.push(term, term, term, term);
    }

    const rows = db.prepare(`
      SELECT r.*, d.name as docket_name, d.abbreviation as docket_abbreviation
      FROM service_delivery_records r
      LEFT JOIN dockets d ON r.docket_id = d.id
      WHERE ${conds.join(' AND ')}
      ORDER BY CASE r.priority WHEN 'critical' THEN 1 WHEN 'high' THEN 2 WHEN 'normal' THEN 3 ELSE 4 END,
               r.registered_at DESC
    `).all(...params) as any[];

    return rows.map(r => this.enrichRecord(r));
  }

  public static getRecordById(id: string) {
    this.init();
    const db = getDb();
    const row = db.prepare(`
      SELECT r.*, d.name as docket_name, d.abbreviation as docket_abbreviation
      FROM service_delivery_records r
      LEFT JOIN dockets d ON r.docket_id = d.id
      WHERE r.id = ?
    `).get(id) as any;
    if (!row) return null;

    const history = db.prepare(`
      SELECT * FROM service_delivery_history
      WHERE record_id = ?
      ORDER BY created_at ASC, rowid ASC
    `).all(id) as any[];

    return {
      ...this.enrichRecord(row),
      history: history.map(h => ({
        ...h,
        attachments: (() => { try { return JSON.parse(h.attachments_json || '[]'); } catch { return []; } })(),
      })),
    };
  }

  public static createRecord(data: any, user: UserSession) {
    this.init();
    const db = getDb();

    const docketId = data.docketId || user.docket_id;
    if (!docketId) {
      throw new ServiceDeliveryError('docketId is required.', 400);
    }
    if (!data.title || !data.description || !data.serviceCategory || !data.subCounty) {
      throw new ServiceDeliveryError('title, description, serviceCategory, and subCounty are required.', 400);
    }
    if (!VALID_SUBCOUNTIES.includes(data.subCounty)) {
      throw new ServiceDeliveryError(`Invalid sub-county '${data.subCounty}'.`, 400);
    }

    let lat: number | null = null;
    let lng: number | null = null;
    if (data.latitude !== undefined && data.latitude !== null && data.latitude !== '') {
      lat = Number(data.latitude);
      lng = Number(data.longitude);
      if (isNaN(lat) || isNaN(lng) || lat < 0.15 || lat > 1.45 || lng < 35.20 || lng > 35.85) {
        throw new ServiceDeliveryError('GIS coordinates must fall within Elgeyo-Marakwet County.', 400);
      }
    }

    const priority = ['low', 'normal', 'high', 'critical'].includes(data.priority) ? data.priority : 'normal';
    const slaHours = Number(data.slaHours) || DEFAULT_SLA_HOURS[priority] || 48;
    const id = `sd-${crypto.randomUUID().slice(0, 8)}`;
    const code = `SD-${new Date().getFullYear()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

    const initialStatus: ServiceDeliveryStatus = data.responsibleOfficerId ? 'assigned' : 'registered';
    const docsJson = JSON.stringify(Array.isArray(data.supportingDocuments) ? data.supportingDocuments : []);
    const photosJson = JSON.stringify(Array.isArray(data.photos) ? data.photos : []);

    runSqliteTransaction(() => {
      db.prepare(`
        INSERT INTO service_delivery_records (
          id, case_code, docket_id, service_category, title, description, sub_county, ward,
          facility_id, facility_name, latitude, longitude, is_gis_eligible, priority, status,
          sla_hours, sla_due_at, created_by_id, created_by_name,
          responsible_officer_id, responsible_officer_name, assigned_at,
          supporting_documents_json, photos_json
        ) VALUES (
          ?, ?, ?, ?, ?, ?, ?, ?,
          ?, ?, ?, ?, ?, ?, ?,
          ?, datetime('now', '+' || ? || ' hours'), ?, ?,
          ?, ?, ?,
          ?, ?
        )
      `).run(
        id,
        code,
        docketId,
        data.serviceCategory.trim(),
        data.title.trim(),
        data.description.trim(),
        data.subCounty,
        data.ward || null,
        data.facilityId || null,
        data.facilityName || null,
        lat,
        lng,
        lat !== null && lng !== null && data.isGisEligible !== false ? 1 : 0,
        priority,
        initialStatus,
        slaHours,
        slaHours,
        user.id,
        user.full_name,
        data.responsibleOfficerId || null,
        data.responsibleOfficerName || null,
        data.responsibleOfficerId ? new Date().toISOString().replace('T', ' ').slice(0, 19) : null,
        docsJson,
        photosJson
      );

      db.prepare(`
        INSERT INTO service_delivery_history (
          id, record_id, docket_id, action, from_status, to_status,
          actor_id, actor_name, actor_role, notes
        ) VALUES (?, ?, ?, 'register', NULL, ?, ?, ?, ?, ?)
      `).run(
        `sdh-${crypto.randomUUID().slice(0, 8)}`,
        id,
        docketId,
        initialStatus,
        user.id,
        user.full_name,
        user.role,
        data.notes || `Service delivery case registered (${priority} priority, ${slaHours}h SLA)`
      );
    });

    logAudit({
      userId: user.id,
      userName: user.full_name,
      userRole: user.role,
      action: 'SERVICE_DELIVERY_REGISTERED',
      resourceType: 'SERVICE_DELIVERY_RECORD',
      resourceId: id,
      details: { code, docketId, priority, slaHours },
    });

    return this.getRecordById(id);
  }

  public static transitionRecord(
    id: string,
    payload: {
      toStatus: ServiceDeliveryStatus;
      notes?: string;
      responsibleOfficerId?: string;
      responsibleOfficerName?: string;
      performedById?: string;
      performedByName?: string;
      supportingDocuments?: any[];
      photos?: any[];
      outcomeNotes?: string;
    },
    user: UserSession
  ) {
    this.init();
    const db = getDb();
    const rec = db.prepare('SELECT * FROM service_delivery_records WHERE id = ?').get(id) as any;
    if (!rec) throw new ServiceDeliveryError('Service delivery record not found.', 404);

    const currentStatus = rec.status as ServiceDeliveryStatus;
    const toStatus = payload.toStatus;
    const allowed = ALLOWED_TRANSITIONS[currentStatus] || [];
    if (!allowed.includes(toStatus)) {
      throw new ServiceDeliveryError(
        `Invalid workflow transition from '${currentStatus}' to '${toStatus}'. Allowed: ${allowed.join(', ')}.`,
        400
      );
    }

    // SEPARATION OF DUTIES ENFORCEMENT:
    // The officer who performed the work or is the assigned responsible officer CANNOT verify/resolve/close their own work.
    if (['resolved', 'closed'].includes(toStatus)) {
      const isPerformer = Boolean(rec.performed_by_id && rec.performed_by_id === user.id);
      const isAssigned = Boolean(rec.responsible_officer_id && rec.responsible_officer_id === user.id);
      if (isPerformer || isAssigned) {
        logAudit({
          userId: user.id,
          userName: user.full_name,
          userRole: user.role,
          action: 'SERVICE_DELIVERY_SEPARATION_OF_DUTIES_BLOCKED',
          resourceType: 'SERVICE_DELIVERY_RECORD',
          resourceId: id,
          details: {
            caseCode: rec.case_code,
            fromStatus: currentStatus,
            attemptedToStatus: toStatus,
            performedById: rec.performed_by_id,
            responsibleOfficerId: rec.responsible_officer_id,
          },
        });
        throw new ServiceDeliveryError(
          'Separation of Duties Violation: You cannot verify or resolve service delivery work that you performed or were assigned to execute. An independent verifier must sign off.',
          403
        );
      }
    }

    const nowSql = new Date().toISOString().replace('T', ' ').slice(0, 19);
    const regMs = new Date(rec.registered_at.replace(' ', 'T') + 'Z').getTime();
    const hoursElapsed = Math.max(0.1, Math.round(((Date.now() - regMs) / 3600000) * 10) / 10);

    let nextRespTime = rec.response_time_hours;
    if (nextRespTime === null && ['assigned', 'under_assessment', 'approved', 'in_progress'].includes(toStatus)) {
      nextRespTime = hoursElapsed;
    }

    let nextResTime = rec.resolution_time_hours;
    if (['resolved', 'closed'].includes(toStatus)) {
      nextResTime = hoursElapsed;
    }

    const existingDocs = (() => { try { return JSON.parse(rec.supporting_documents_json || '[]'); } catch { return []; } })();
    const existingPhotos = (() => { try { return JSON.parse(rec.photos_json || '[]'); } catch { return []; } })();
    const mergedDocs = Array.isArray(payload.supportingDocuments) ? [...existingDocs, ...payload.supportingDocuments] : existingDocs;
    const mergedPhotos = Array.isArray(payload.photos) ? [...existingPhotos, ...payload.photos] : existingPhotos;

    const nextPerfId =
      payload.performedById ||
      (['in_progress', 'verification'].includes(toStatus) ? user.id : rec.performed_by_id);
    const nextPerfName =
      payload.performedByName ||
      (['in_progress', 'verification'].includes(toStatus) ? user.full_name : rec.performed_by_name);

    runSqliteTransaction(() => {
      db.prepare(`
        UPDATE service_delivery_records SET
          status = ?,
          responsible_officer_id = COALESCE(?, responsible_officer_id),
          responsible_officer_name = COALESCE(?, responsible_officer_name),
          performed_by_id = ?,
          performed_by_name = ?,
          approved_by_id = CASE WHEN ? = 'approved' THEN ? ELSE approved_by_id END,
          approved_by_name = CASE WHEN ? = 'approved' THEN ? ELSE approved_by_name END,
          verified_by_id = CASE WHEN ? IN ('resolved', 'closed') THEN ? ELSE verified_by_id END,
          verified_by_name = CASE WHEN ? IN ('resolved', 'closed') THEN ? ELSE verified_by_name END,
          assigned_at = CASE WHEN ? = 'assigned' AND assigned_at IS NULL THEN ? ELSE assigned_at END,
          started_at = CASE WHEN ? = 'in_progress' AND started_at IS NULL THEN ? ELSE started_at END,
          verified_at = CASE WHEN ? IN ('resolved', 'closed') THEN ? ELSE verified_at END,
          resolved_at = CASE WHEN ? = 'resolved' THEN ? ELSE resolved_at END,
          closed_at = CASE WHEN ? = 'closed' THEN ? ELSE closed_at END,
          response_time_hours = ?,
          resolution_time_hours = ?,
          supporting_documents_json = ?,
          photos_json = ?,
          outcome_notes = COALESCE(?, outcome_notes),
          updated_at = datetime('now')
        WHERE id = ?
      `).run(
        toStatus,
        payload.responsibleOfficerId || null,
        payload.responsibleOfficerName || null,
        nextPerfId,
        nextPerfName,
        toStatus, user.id,
        toStatus, user.full_name,
        toStatus, user.id,
        toStatus, user.full_name,
        toStatus, nowSql,
        toStatus, nowSql,
        toStatus, nowSql,
        toStatus, nowSql,
        toStatus, nowSql,
        nextRespTime,
        nextResTime,
        JSON.stringify(mergedDocs),
        JSON.stringify(mergedPhotos),
        payload.outcomeNotes || null,
        id
      );

      db.prepare(`
        INSERT INTO service_delivery_history (
          id, record_id, docket_id, action, from_status, to_status,
          actor_id, actor_name, actor_role, notes, attachments_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        `sdh-${crypto.randomUUID().slice(0, 8)}`,
        id,
        rec.docket_id,
        `transition_to_${toStatus}`,
        currentStatus,
        toStatus,
        user.id,
        user.full_name,
        user.role,
        payload.notes || `Status transitioned from ${currentStatus} to ${toStatus}`,
        JSON.stringify([...(payload.supportingDocuments || []), ...(payload.photos || [])])
      );
    });

    logAudit({
      userId: user.id,
      userName: user.full_name,
      userRole: user.role,
      action: `SERVICE_DELIVERY_${toStatus.toUpperCase()}`,
      resourceType: 'SERVICE_DELIVERY_RECORD',
      resourceId: id,
      details: { caseCode: rec.case_code, fromStatus: currentStatus, toStatus },
    });

    return this.getRecordById(id);
  }

  public static escalateRecord(id: string, reason: string, user: UserSession) {
    this.init();
    const db = getDb();
    const rec = db.prepare('SELECT * FROM service_delivery_records WHERE id = ?').get(id) as any;
    if (!rec) throw new ServiceDeliveryError('Service delivery record not found.', 404);
    if (!reason || reason.trim().length < 5) {
      throw new ServiceDeliveryError('A clear escalation reason is required.', 400);
    }

    runSqliteTransaction(() => {
      db.prepare(`
        UPDATE service_delivery_records SET
          status = 'escalated',
          escalation_level = escalation_level + 1,
          escalation_reason = ?,
          escalated_at = datetime('now'),
          updated_at = datetime('now')
        WHERE id = ?
      `).run(reason.trim(), id);

      db.prepare(`
        INSERT INTO service_delivery_history (
          id, record_id, docket_id, action, from_status, to_status,
          actor_id, actor_name, actor_role, notes
        ) VALUES (?, ?, ?, 'escalate', ?, 'escalated', ?, ?, ?, ?)
      `).run(
        `sdh-${crypto.randomUUID().slice(0, 8)}`,
        id,
        rec.docket_id,
        rec.status,
        user.id,
        user.full_name,
        user.role,
        `Escalated (Level ${Number(rec.escalation_level) + 1}): ${reason.trim()}`
      );
    });

    logAudit({
      userId: user.id,
      userName: user.full_name,
      userRole: user.role,
      action: 'SERVICE_DELIVERY_ESCALATED',
      resourceType: 'SERVICE_DELIVERY_RECORD',
      resourceId: id,
      details: { caseCode: rec.case_code, reason },
    });

    return this.getRecordById(id);
  }

  public static reopenRecord(id: string, reason: string, user: UserSession) {
    this.init();
    const db = getDb();
    const rec = db.prepare('SELECT * FROM service_delivery_records WHERE id = ?').get(id) as any;
    if (!rec) throw new ServiceDeliveryError('Service delivery record not found.', 404);
    if (!['resolved', 'closed', 'rejected', 'cancelled'].includes(rec.status)) {
      throw new ServiceDeliveryError('Only resolved, closed, rejected, or cancelled cases can be reopened.', 400);
    }
    if (!reason || reason.trim().length < 5) {
      throw new ServiceDeliveryError('A reason is required to reopen a closed or resolved service delivery case.', 400);
    }

    runSqliteTransaction(() => {
      db.prepare(`
        UPDATE service_delivery_records SET
          status = 'reopened',
          reopened_count = reopened_count + 1,
          verified_by_id = NULL,
          verified_by_name = NULL,
          verified_at = NULL,
          resolved_at = NULL,
          closed_at = NULL,
          resolution_time_hours = NULL,
          updated_at = datetime('now')
        WHERE id = ?
      `).run(id);

      db.prepare(`
        INSERT INTO service_delivery_history (
          id, record_id, docket_id, action, from_status, to_status,
          actor_id, actor_name, actor_role, notes
        ) VALUES (?, ?, ?, 'reopen', ?, 'reopened', ?, ?, ?, ?)
      `).run(
        `sdh-${crypto.randomUUID().slice(0, 8)}`,
        id,
        rec.docket_id,
        rec.status,
        user.id,
        user.full_name,
        user.role,
        `Case reopened: ${reason.trim()}`
      );
    });

    logAudit({
      userId: user.id,
      userName: user.full_name,
      userRole: user.role,
      action: 'SERVICE_DELIVERY_REOPENED',
      resourceType: 'SERVICE_DELIVERY_RECORD',
      resourceId: id,
      details: { caseCode: rec.case_code, reason },
    });

    return this.getRecordById(id);
  }

  public static getMetrics(docketId?: string) {
    this.init();
    const db = getDb();
    const cond = docketId && docketId !== 'all' ? 'WHERE docket_id = ?' : '';
    const params = docketId && docketId !== 'all' ? [docketId] : [];

    const row = db.prepare(`
      SELECT COUNT(*) as total,
             SUM(CASE WHEN status IN ('registered', 'assigned', 'under_assessment', 'approved', 'in_progress', 'verification', 'reopened') THEN 1 ELSE 0 END) as active,
             SUM(CASE WHEN status IN ('resolved', 'closed') THEN 1 ELSE 0 END) as resolved,
             SUM(CASE WHEN status = 'verification' THEN 1 ELSE 0 END) as pending_verification,
             SUM(CASE WHEN status = 'escalated' OR escalation_level > 0 THEN 1 ELSE 0 END) as escalated,
             SUM(CASE WHEN status NOT IN ('resolved', 'closed', 'rejected', 'cancelled') AND sla_due_at IS NOT NULL AND datetime(sla_due_at) < datetime('now') THEN 1 ELSE 0 END) as sla_breached,
             COALESCE(AVG(response_time_hours), 0) as avg_response_hours,
             COALESCE(AVG(resolution_time_hours), 0) as avg_resolution_hours
      FROM service_delivery_records ${cond}
    `).get(...params) as any;

    const total = row?.total || 0;
    const breached = row?.sla_breached || 0;
    return {
      total,
      active: row?.active || 0,
      resolved: row?.resolved || 0,
      pendingVerification: row?.pending_verification || 0,
      escalated: row?.escalated || 0,
      slaBreached: breached,
      slaCompliancePct: total > 0 ? Math.round(((total - breached) / total) * 100) : 100,
      avgResponseHours: Math.round((row?.avg_response_hours || 0) * 10) / 10,
      avgResolutionHours: Math.round((row?.avg_resolution_hours || 0) * 10) / 10,
    };
  }
}
