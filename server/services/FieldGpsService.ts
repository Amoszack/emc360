import crypto from 'node:crypto';
import { db } from '../db';
import {
  getAssignedProjectIdsForUser,
  isDocketIsolatedUser,
  isProjectAssignedUser,
  logAudit,
  type UserSession,
} from '../auth';
import { CountyEventService } from './CountyEventService';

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
  | 'verified'
  | 'rejected'
  | 'evidence_requested';

export type SiteCheckInVerificationStatus =
  | 'Verified On-Site'
  | 'Outside Project Location'
  | 'GPS Accuracy Insufficient'
  | 'Location Permission Denied'
  | 'Verification Pending';

export type LocationSourceType = 'device_gps' | 'manual_entry' | 'registry_import';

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

export interface MonitoringAlertRulesConfig {
  id: string;
  overdue_inspection_days: number;
  progress_discrepancy_pct: number;
  upcoming_deadline_days: number;
  evidence_retention_days: number;
  location_retention_days: number;
  require_human_review_for_stalled: number;
  updated_by_id?: string | null;
  updated_by_name?: string | null;
  updated_at?: string;
}

const EARTH_RADIUS_METERS = 6371000;

export function computeDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_METERS * c;
}

export function formatDistanceLabel(meters: number | null | undefined): string {
  if (meters === null || meters === undefined || Number.isNaN(meters)) return 'Unknown';
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(2)} km`;
}

export function evaluateSiteGeofence(params: {
  siteLat?: number | null;
  siteLng?: number | null;
  radiusMeters?: number | null;
  requiredAccuracyMeters?: number | null;
  officerLat?: number | null;
  officerLng?: number | null;
  accuracyMeters?: number | null;
}): {
  distanceMeters: number | null;
  configuredRadiusMeters: number;
  requiredAccuracyMeters: number;
  geofenceOutcome: GeofenceOutcome;
  withinRadius: boolean;
} {
  const configuredRadiusMeters = Math.max(10, Number(params.radiusMeters) || 150);
  const requiredAccuracyMeters = Math.max(5, Number(params.requiredAccuracyMeters) || 50);

  const hasOfficerCoords =
    params.officerLat !== null &&
    params.officerLat !== undefined &&
    params.officerLng !== null &&
    params.officerLng !== undefined &&
    !Number.isNaN(Number(params.officerLat)) &&
    !Number.isNaN(Number(params.officerLng));

  if (!hasOfficerCoords) {
    return {
      distanceMeters: null,
      configuredRadiusMeters,
      requiredAccuracyMeters,
      geofenceOutcome: 'location_unavailable',
      withinRadius: false,
    };
  }

  const hasSiteCoords =
    params.siteLat !== null &&
    params.siteLat !== undefined &&
    params.siteLng !== null &&
    params.siteLng !== undefined &&
    !Number.isNaN(Number(params.siteLat)) &&
    !Number.isNaN(Number(params.siteLng));

  if (!hasSiteCoords) {
    return {
      distanceMeters: null,
      configuredRadiusMeters,
      requiredAccuracyMeters,
      geofenceOutcome: 'awaiting_verification',
      withinRadius: false,
    };
  }

  const distanceMeters = Math.round(
    computeDistanceMeters(
      Number(params.officerLat),
      Number(params.officerLng),
      Number(params.siteLat),
      Number(params.siteLng)
    )
  );

  const acc =
    params.accuracyMeters !== null &&
    params.accuracyMeters !== undefined &&
    !Number.isNaN(Number(params.accuracyMeters))
      ? Number(params.accuracyMeters)
      : null;

  const withinRadius = distanceMeters <= configuredRadiusMeters;

  if (acc !== null && acc > requiredAccuracyMeters) {
    return {
      distanceMeters,
      configuredRadiusMeters,
      requiredAccuracyMeters,
      geofenceOutcome: 'low_accuracy',
      withinRadius,
    };
  }

  return {
    distanceMeters,
    configuredRadiusMeters,
    requiredAccuracyMeters,
    geofenceOutcome: withinRadius ? 'within_site_radius' : 'outside_site_radius',
    withinRadius,
  };
}

export function evaluateSiteCheckInStatus(params: {
  siteLat?: number | null;
  siteLng?: number | null;
  radiusMeters?: number | null;
  requiredAccuracyMeters?: number | null;
  officerLat?: number | null;
  officerLng?: number | null;
  accuracyMeters?: number | null;
  permissionStatus?: 'granted' | 'denied' | 'unavailable' | string | null;
}): {
  verificationStatus: SiteCheckInVerificationStatus;
  distanceMeters: number | null;
  configuredRadiusMeters: number;
  requiredAccuracyMeters: number;
  geofenceOutcome: GeofenceOutcome;
  withinRadius: boolean;
} {
  const configuredRadiusMeters = Math.max(10, Number(params.radiusMeters) || 150);
  const requiredAccuracyMeters = Math.max(5, Number(params.requiredAccuracyMeters) || 50);

  if (params.permissionStatus === 'denied') {
    return {
      verificationStatus: 'Location Permission Denied',
      distanceMeters: null,
      configuredRadiusMeters,
      requiredAccuracyMeters,
      geofenceOutcome: 'location_unavailable',
      withinRadius: false,
    };
  }

  const evalRes = evaluateSiteGeofence({
    siteLat: params.siteLat,
    siteLng: params.siteLng,
    radiusMeters: configuredRadiusMeters,
    requiredAccuracyMeters,
    officerLat: params.officerLat,
    officerLng: params.officerLng,
    accuracyMeters: params.accuracyMeters,
  });

  if (evalRes.geofenceOutcome === 'location_unavailable' || evalRes.geofenceOutcome === 'awaiting_verification') {
    return {
      verificationStatus: 'Verification Pending',
      ...evalRes,
    };
  }
  if (evalRes.geofenceOutcome === 'low_accuracy') {
    return {
      verificationStatus: 'GPS Accuracy Insufficient',
      ...evalRes,
    };
  }
  if (evalRes.geofenceOutcome === 'within_site_radius') {
    return {
      verificationStatus: 'Verified On-Site',
      ...evalRes,
    };
  }
  return {
    verificationStatus: 'Outside Project Location',
    ...evalRes,
  };
}

export function classifyFreshnessState(params: {
  sessionStatus?: string | null;
  deviceCapturedAt?: string | null;
  serverReceivedAt?: string | null;
  accuracyMeters?: number | null;
  isOfflineCapture?: number | boolean | null;
  requiredAccuracyMeters?: number;
  staleAfterSeconds?: number;
  offlineAfterSeconds?: number;
  nowMs?: number;
}): {
  state: LocationFreshnessState;
  ageSeconds: number | null;
} {
  if (params.sessionStatus === 'permission_denied') {
    return { state: 'LOCATION PERMISSION DENIED', ageSeconds: null };
  }

  const timestampStr = params.deviceCapturedAt || params.serverReceivedAt;
  if (!timestampStr) {
    return { state: 'OFFLINE', ageSeconds: null };
  }

  const capturedMs = new Date(timestampStr).getTime();
  const nowMs = params.nowMs ?? Date.now();
  const ageSeconds = Number.isNaN(capturedMs) ? null : Math.max(0, Math.round((nowMs - capturedMs) / 1000));

  const staleAfter = Math.max(30, params.staleAfterSeconds ?? 180);
  const offlineAfter = Math.max(staleAfter + 60, params.offlineAfterSeconds ?? 600);
  const reqAcc = Math.max(5, params.requiredAccuracyMeters ?? 50);

  if (params.sessionStatus === 'stopped' || params.sessionStatus === 'expired') {
    return { state: 'OFFLINE', ageSeconds };
  }

  // Offline queued captures synced later must NEVER appear as LIVE
  if (params.isOfflineCapture) {
    if (ageSeconds !== null && ageSeconds > offlineAfter) {
      return { state: 'OFFLINE', ageSeconds };
    }
    return { state: 'STALE', ageSeconds };
  }

  if (ageSeconds === null || ageSeconds > offlineAfter) {
    return { state: 'OFFLINE', ageSeconds };
  }

  if (params.sessionStatus === 'paused' || ageSeconds > staleAfter) {
    return { state: 'STALE', ageSeconds };
  }

  if (
    params.accuracyMeters !== null &&
    params.accuracyMeters !== undefined &&
    Number(params.accuracyMeters) > reqAcc
  ) {
    return { state: 'LOW ACCURACY', ageSeconds };
  }

  return { state: 'LIVE', ageSeconds };
}

export class FieldGpsService {
  static initFieldGpsDatabase(): void {
    try {
      // 1. Additive migrations on projects table
      const projCols = (db.prepare('PRAGMA table_info(projects)').all() as any[]).map(c => c.name);
      const projAdds: Array<[string, string]> = [
        ['geofence_radius_meters', 'REAL NOT NULL DEFAULT 150'],
        ['required_gps_accuracy_meters', 'REAL NOT NULL DEFAULT 50'],
        ['gps_verification_required', 'INTEGER NOT NULL DEFAULT 1'],
        ['location_source_type', "TEXT NOT NULL DEFAULT 'registry_import'"],
        ['location_captured_at', 'TEXT'],
        ['location_accuracy_meters', 'REAL'],
        ['location_captured_by_id', 'TEXT'],
        ['location_captured_by_name', 'TEXT'],
      ];
      for (const [col, def] of projAdds) {
        if (!projCols.includes(col)) {
          db.exec(`ALTER TABLE projects ADD COLUMN ${col} ${def};`);
        }
      }

      // 2. Additive migrations on inspections table
      const inspCols = (db.prepare('PRAGMA table_info(inspections)').all() as any[]).map(c => c.name);
      const inspAdds: Array<[string, string]> = [
        ['assignment_id', 'TEXT'],
        ['gps_accuracy_meters', 'REAL'],
        ['gps_captured_at', 'TEXT'],
        ['distance_from_site_meters', 'REAL'],
        ['configured_radius_meters', 'REAL'],
        ['geofence_outcome', "TEXT DEFAULT 'awaiting_verification'"],
        ['verification_status', "TEXT NOT NULL DEFAULT 'awaiting_verification'"],
        ['verified_by_id', 'TEXT'],
        ['verified_by_name', 'TEXT'],
        ['verified_at', 'TEXT'],
        ['verification_notes', 'TEXT'],
        ['is_offline_submission', 'INTEGER NOT NULL DEFAULT 0'],
        ['offline_captured_at', 'TEXT'],
        ['implementation_stage', 'TEXT'],
        ['work_completed', 'TEXT'],
        ['work_remaining', 'TEXT'],
        ['progress_observations', 'TEXT'],
        ['quality_assessment', 'TEXT'],
        ['safety_compliance_observations', 'TEXT'],
        ['identified_challenges', 'TEXT'],
        ['corrective_actions_text', 'TEXT'],
        ['recommended_interventions', 'TEXT'],
        ['expected_resolution_date', 'TEXT'],
        ['milestone_id', 'TEXT'],
        ['engineer_observations', 'TEXT'],
        ['engineer_signoff_by_id', 'TEXT'],
        ['engineer_signoff_name', 'TEXT'],
        ['engineer_signoff_at', 'TEXT'],
        ['client_capture_id', 'TEXT'],
      ];
      for (const [col, def] of inspAdds) {
        if (!inspCols.includes(col)) {
          db.exec(`ALTER TABLE inspections ADD COLUMN ${col} ${def};`);
        }
      }

      // 3. Additive migrations on project_progress_updates table
      const ppuCols = (db.prepare('PRAGMA table_info(project_progress_updates)').all() as any[]).map(c => c.name);
      if (ppuCols.length > 0) {
        const ppuAdds: Array<[string, string]> = [
          ['assignment_id', 'TEXT'],
          ['gps_accuracy_meters', 'REAL'],
          ['gps_captured_at', 'TEXT'],
          ['distance_from_site_meters', 'REAL'],
          ['configured_radius_meters', 'REAL'],
          ['geofence_outcome', "TEXT DEFAULT 'awaiting_verification'"],
          ['is_offline_submission', 'INTEGER NOT NULL DEFAULT 0'],
          ['offline_captured_at', 'TEXT'],
        ];
        for (const [col, def] of ppuAdds) {
          if (!ppuCols.includes(col)) {
            db.exec(`ALTER TABLE project_progress_updates ADD COLUMN ${col} ${def};`);
          }
        }
      }

      // 4. Additive migrations on project_photos table
      const photoCols = (db.prepare('PRAGMA table_info(project_photos)').all() as any[]).map(c => c.name);
      if (photoCols.length > 0) {
        const photoAdds: Array<[string, string]> = [
          ['distance_from_site_meters', 'REAL'],
          ['geofence_outcome', 'TEXT'],
          ['is_offline_submission', 'INTEGER NOT NULL DEFAULT 0'],
          ['verified_by_id', 'TEXT'],
          ['photo_category', "TEXT NOT NULL DEFAULT 'during_implementation'"],
          ['original_file_name', 'TEXT'],
          ['original_mime_type', 'TEXT'],
          ['original_file_size_bytes', 'INTEGER'],
          ['device_metadata_json', 'TEXT'],
          ['system_metadata_json', 'TEXT'],
        ];
        for (const [col, def] of photoAdds) {
          if (!photoCols.includes(col)) {
            db.exec(`ALTER TABLE project_photos ADD COLUMN ${col} ${def};`);
          }
        }
      }

      // 4b. Additive migrations on project_milestones table
      const msCols = (db.prepare('PRAGMA table_info(project_milestones)').all() as any[]).map(c => c.name);
      if (msCols.length > 0) {
        const msAdds: Array<[string, string]> = [
          ['verification_status', "TEXT NOT NULL DEFAULT 'pending'"],
          ['verified_by_id', 'TEXT'],
          ['verified_by_name', 'TEXT'],
          ['verified_at', 'TEXT'],
          ['verification_notes', 'TEXT'],
        ];
        for (const [col, def] of msAdds) {
          if (!msCols.includes(col)) {
            db.exec(`ALTER TABLE project_milestones ADD COLUMN ${col} ${def};`);
          }
        }
      }

      // 5. Core Field GPS, Assignment, Session, Site Check-In, Monitoring & Geofence tables
      db.exec(`
        CREATE TABLE IF NOT EXISTS geofence_configurations (
          id TEXT PRIMARY KEY,
          scope_type TEXT NOT NULL, -- county | docket | project
          scope_id TEXT NOT NULL,
          geofence_radius_meters REAL NOT NULL DEFAULT 150,
          corridor_radius_meters REAL NOT NULL DEFAULT 500,
          required_accuracy_meters REAL NOT NULL DEFAULT 50,
          stale_after_seconds INTEGER NOT NULL DEFAULT 180,
          offline_after_seconds INTEGER NOT NULL DEFAULT 600,
          updated_by_id TEXT,
          updated_by_name TEXT,
          updated_at TEXT NOT NULL DEFAULT (datetime('now')),
          UNIQUE(scope_type, scope_id)
        );

        CREATE TABLE IF NOT EXISTS field_assignments (
          id TEXT PRIMARY KEY,
          assignment_code TEXT UNIQUE NOT NULL,
          project_id TEXT NOT NULL,
          docket_id TEXT NOT NULL,
          officer_user_id TEXT NOT NULL,
          engineer_user_id TEXT,
          assignment_title TEXT NOT NULL,
          assignment_notes TEXT,
          geofence_radius_meters REAL NOT NULL DEFAULT 150,
          required_accuracy_meters REAL NOT NULL DEFAULT 50,
          status TEXT NOT NULL DEFAULT 'assigned', -- assigned | active | paused | completed | cancelled
          scheduled_date TEXT,
          started_at TEXT,
          ended_at TEXT,
          created_by TEXT NOT NULL,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now')),
          FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
          FOREIGN KEY (officer_user_id) REFERENCES users(id) ON DELETE CASCADE
        );
        CREATE INDEX IF NOT EXISTS idx_fa_officer ON field_assignments(officer_user_id, status);
        CREATE INDEX IF NOT EXISTS idx_fa_project ON field_assignments(project_id, status);
        CREATE INDEX IF NOT EXISTS idx_fa_docket ON field_assignments(docket_id, status);

        CREATE TABLE IF NOT EXISTS location_sharing_sessions (
          id TEXT PRIMARY KEY,
          assignment_id TEXT,
          project_id TEXT,
          docket_id TEXT,
          user_id TEXT NOT NULL,
          consent_granted INTEGER NOT NULL DEFAULT 0,
          consent_statement TEXT,
          status TEXT NOT NULL DEFAULT 'stopped', -- active | paused | stopped | permission_denied | expired
          started_at TEXT NOT NULL DEFAULT (datetime('now')),
          stopped_at TEXT,
          last_ping_at TEXT,
          last_permission_error TEXT,
          device_info_json TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        );
        CREATE INDEX IF NOT EXISTS idx_lss_user ON location_sharing_sessions(user_id, status);
        CREATE INDEX IF NOT EXISTS idx_lss_project ON location_sharing_sessions(project_id, status);

        CREATE TABLE IF NOT EXISTS field_officer_locations (
          id TEXT PRIMARY KEY,
          session_id TEXT NOT NULL,
          assignment_id TEXT,
          project_id TEXT,
          docket_id TEXT,
          user_id TEXT NOT NULL,
          latitude REAL NOT NULL,
          longitude REAL NOT NULL,
          accuracy_meters REAL,
          altitude_meters REAL,
          heading REAL,
          speed_mps REAL,
          location_status TEXT NOT NULL DEFAULT 'live', -- live | low_accuracy | permission_denied | offline_sync
          is_offline_capture INTEGER NOT NULL DEFAULT 0,
          device_captured_at TEXT NOT NULL,
          server_received_at TEXT NOT NULL DEFAULT (datetime('now')),
          distance_to_site_meters REAL,
          within_geofence INTEGER NOT NULL DEFAULT 0,
          FOREIGN KEY (session_id) REFERENCES location_sharing_sessions(id) ON DELETE CASCADE,
          FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        );
        CREATE INDEX IF NOT EXISTS idx_fol_user_time ON field_officer_locations(user_id, server_received_at DESC);
        CREATE INDEX IF NOT EXISTS idx_fol_project_time ON field_officer_locations(project_id, server_received_at DESC);
        CREATE INDEX IF NOT EXISTS idx_fol_session ON field_officer_locations(session_id, server_received_at DESC);

        CREATE TABLE IF NOT EXISTS project_site_checkins (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL,
          docket_id TEXT NOT NULL,
          assignment_id TEXT,
          officer_user_id TEXT NOT NULL,
          officer_name TEXT NOT NULL,
          officer_role TEXT NOT NULL,
          checkin_type TEXT NOT NULL DEFAULT 'check_in', -- check_in | check_out
          linked_checkin_id TEXT,
          latitude REAL,
          longitude REAL,
          accuracy_meters REAL,
          distance_to_site_meters REAL,
          configured_radius_meters REAL NOT NULL DEFAULT 150,
          required_accuracy_meters REAL NOT NULL DEFAULT 50,
          verification_status TEXT NOT NULL,
          geofence_outcome TEXT NOT NULL,
          permission_status TEXT NOT NULL DEFAULT 'granted',
          device_captured_at TEXT,
          server_received_at TEXT NOT NULL DEFAULT (datetime('now')),
          notes TEXT,
          is_offline_submission INTEGER NOT NULL DEFAULT 0,
          client_capture_id TEXT UNIQUE,
          FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
          FOREIGN KEY (officer_user_id) REFERENCES users(id) ON DELETE CASCADE
        );
        CREATE INDEX IF NOT EXISTS idx_psc_project ON project_site_checkins(project_id, server_received_at DESC);
        CREATE INDEX IF NOT EXISTS idx_psc_officer ON project_site_checkins(officer_user_id, server_received_at DESC);

        CREATE TABLE IF NOT EXISTS monitoring_alert_rules (
          id TEXT PRIMARY KEY,
          overdue_inspection_days INTEGER NOT NULL DEFAULT 30,
          progress_discrepancy_pct REAL NOT NULL DEFAULT 15,
          upcoming_deadline_days INTEGER NOT NULL DEFAULT 14,
          evidence_retention_days INTEGER NOT NULL DEFAULT 365,
          location_retention_days INTEGER NOT NULL DEFAULT 180,
          require_human_review_for_stalled INTEGER NOT NULL DEFAULT 1,
          updated_by_id TEXT,
          updated_by_name TEXT,
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS monitoring_alerts (
          id TEXT PRIMARY KEY,
          alert_key TEXT UNIQUE NOT NULL,
          project_id TEXT NOT NULL,
          docket_id TEXT NOT NULL,
          rule_type TEXT NOT NULL,
          severity TEXT NOT NULL DEFAULT 'high',
          title TEXT NOT NULL,
          detail TEXT NOT NULL,
          metric_value TEXT,
          status TEXT NOT NULL DEFAULT 'open', -- open | acknowledged | under_review | resolved | dismissed
          reviewed_by_id TEXT,
          reviewed_by_name TEXT,
          review_notes TEXT,
          reviewed_at TEXT,
          last_notified_at TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        CREATE INDEX IF NOT EXISTS idx_ma_project ON monitoring_alerts(project_id, status);
        CREATE INDEX IF NOT EXISTS idx_ma_docket ON monitoring_alerts(docket_id, status);
      `);

      // Seed county-level geofence defaults and monitoring rules (never fake GPS points)
      db.prepare(`
        INSERT OR IGNORE INTO geofence_configurations (
          id, scope_type, scope_id, geofence_radius_meters, corridor_radius_meters,
          required_accuracy_meters, stale_after_seconds, offline_after_seconds, updated_by_name
        ) VALUES ('county-default', 'county', 'elgeyo-marakwet', 150, 500, 50, 180, 600, 'System Policy Default')
      `).run();

      db.prepare(`
        INSERT OR IGNORE INTO monitoring_alert_rules (
          id, overdue_inspection_days, progress_discrepancy_pct, upcoming_deadline_days,
          evidence_retention_days, location_retention_days, require_human_review_for_stalled, updated_by_name
        ) VALUES ('county-default', 30, 15, 14, 365, 180, 1, 'System Policy Default')
      `).run();

      // Ensure county field inspector & project-assigned officers have real work assignments when empty
      const faCount = (db.prepare('SELECT COUNT(*) as c FROM field_assignments').get() as any)?.c || 0;
      if (faCount === 0) {
        const primaryProj = db
          .prepare(`
            SELECT id, docket_id, project_code, title, assigned_engineer_id, assigned_field_officer_id
            FROM projects
            WHERE latitude IS NOT NULL AND longitude IS NOT NULL
            ORDER BY datetime(created_at) DESC
            LIMIT 1
          `)
          .get() as any || (db.prepare('SELECT id, docket_id, project_code, title, assigned_engineer_id, assigned_field_officer_id FROM projects LIMIT 1').get() as any);

        if (primaryProj) {
          const now = new Date().toISOString();
          const inspector = db.prepare("SELECT id FROM users WHERE id = 'usr-inspector-01' AND is_active = 1").get() as any;
          if (inspector) {
            db.prepare(`
              INSERT OR IGNORE INTO field_assignments (
                id, assignment_code, project_id, docket_id, officer_user_id, engineer_user_id,
                assignment_title, assignment_notes, geofence_radius_meters, required_accuracy_meters,
                status, scheduled_date, created_by, created_at, updated_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 150, 50, 'assigned', ?, 'system-init', ?, ?)
            `).run(
              'fa-seed-inspector-01',
              'FA-2026-0001',
              primaryProj.id,
              primaryProj.docket_id,
              inspector.id,
              primaryProj.assigned_engineer_id || null,
              `County Quality Inspection — ${primaryProj.title}`,
              'Scheduled site verification & GPS geofence compliance inspection.',
              now.slice(0, 10),
              now,
              now
            );
            db.prepare(`
              INSERT OR IGNORE INTO project_assignments (id, project_id, user_id, assignment_role, assigned_by)
              VALUES (?, ?, ?, 'field_inspector', 'system-init')
            `).run(`pa-seed-insp-01`, primaryProj.id, inspector.id);
          }

          if (primaryProj.assigned_field_officer_id) {
            db.prepare(`
              INSERT OR IGNORE INTO field_assignments (
                id, assignment_code, project_id, docket_id, officer_user_id, engineer_user_id,
                assignment_title, assignment_notes, geofence_radius_meters, required_accuracy_meters,
                status, scheduled_date, created_by, created_at, updated_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 150, 50, 'assigned', ?, 'system-init', ?, ?)
            `).run(
              'fa-seed-fo-01',
              'FA-2026-0002',
              primaryProj.id,
              primaryProj.docket_id,
              primaryProj.assigned_field_officer_id,
              primaryProj.assigned_engineer_id || null,
              `Resident Site Supervision — ${primaryProj.title}`,
              'Ongoing site progress capture and GPS verification.',
              now.slice(0, 10),
              now,
              now
            );
          }
        }
      }
    } catch (err) {
      console.error('[FieldGpsService] Init database failed:', err);
    }
  }

  static getFieldTeamRoster(user: UserSession, docketId?: string) {
    const isCountyWide = ['governor', 'deputy_governor', 'sys_admin', 'auditor'].includes(user.role);
    const effectiveDocket =
      isDocketIsolatedUser(user) && user.docket_id
        ? user.docket_id
        : docketId && docketId !== 'all'
        ? docketId
        : !isCountyWide && user.docket_id
        ? user.docket_id
        : null;

    const conds: string[] = [
      'u.is_active = 1',
      "u.role IN ('field_officer', 'field_inspector', 'engineer', 'project_manager')",
    ];
    const params: any[] = [];

    if (effectiveDocket) {
      // Include docket-matched officers AND county-wide field inspectors (docket_id IS NULL)
      conds.push('(u.docket_id = ? OR u.docket_id IS NULL)');
      params.push(effectiveDocket);
    }

    return db
      .prepare(`
        SELECT u.id, u.full_name, u.email, u.role, u.designation, u.docket_id,
               u.sub_county, u.ward, d.name as docket_name, d.abbreviation as docket_abbreviation
        FROM users u
        LEFT JOIN dockets d ON u.docket_id = d.id
        WHERE ${conds.join(' AND ')}
        ORDER BY u.full_name ASC
      `)
      .all(...params);
  }

  static getEffectiveGeofenceConfig(projectId?: string | null, docketId?: string | null): GeofenceConfigRecord {
    const countyDefault = db
      .prepare("SELECT * FROM geofence_configurations WHERE scope_type = 'county' AND scope_id = 'elgeyo-marakwet' LIMIT 1")
      .get() as GeofenceConfigRecord | undefined;

    const base: GeofenceConfigRecord = countyDefault || {
      id: 'county-default',
      scope_type: 'county',
      scope_id: 'elgeyo-marakwet',
      geofence_radius_meters: 150,
      corridor_radius_meters: 500,
      required_accuracy_meters: 50,
      stale_after_seconds: 180,
      offline_after_seconds: 600,
    };

    let effectiveDocketId = docketId || null;
    let projectRow: any = null;
    if (projectId) {
      projectRow = db
        .prepare('SELECT id, docket_id, project_category, geofence_radius_meters, required_gps_accuracy_meters FROM projects WHERE id = ?')
        .get(projectId) as any;
      if (projectRow?.docket_id && !effectiveDocketId) {
        effectiveDocketId = projectRow.docket_id;
      }
    }

    if (effectiveDocketId) {
      const docketCfg = db
        .prepare("SELECT * FROM geofence_configurations WHERE scope_type = 'docket' AND scope_id = ? LIMIT 1")
        .get(effectiveDocketId) as GeofenceConfigRecord | undefined;
      if (docketCfg) {
        base.geofence_radius_meters = docketCfg.geofence_radius_meters;
        base.corridor_radius_meters = docketCfg.corridor_radius_meters;
        base.required_accuracy_meters = docketCfg.required_accuracy_meters;
        base.stale_after_seconds = docketCfg.stale_after_seconds;
        base.offline_after_seconds = docketCfg.offline_after_seconds;
      }
    }

    if (projectId) {
      const projCfg = db
        .prepare("SELECT * FROM geofence_configurations WHERE scope_type = 'project' AND scope_id = ? LIMIT 1")
        .get(projectId) as GeofenceConfigRecord | undefined;
      if (projCfg) {
        return projCfg;
      }
      if (projectRow) {
        return {
          ...base,
          scope_type: 'project',
          scope_id: projectId,
          geofence_radius_meters: Number(projectRow.geofence_radius_meters) || base.geofence_radius_meters,
          required_accuracy_meters: Number(projectRow.required_gps_accuracy_meters) || base.required_accuracy_meters,
        };
      }
    }

    return base;
  }

  static getAuthorizedOfficerMonitorRows(user: UserSession, filters: {
    docketId?: string;
    projectId?: string;
    freshness?: string;
  } = {}) {
    const countyCfg = this.getEffectiveGeofenceConfig();
    const isCountyWide = ['governor', 'deputy_governor', 'sys_admin', 'auditor'].includes(user.role);
    const isFieldSelf = ['field_officer', 'field_inspector'].includes(user.role);
    const isEngineer = user.role === 'engineer';

    const assignedProjectIds = isProjectAssignedUser(user) ? getAssignedProjectIdsForUser(user.id) : [];

    // Fetch active/assigned field_assignments + project_assignments + direct project officer links
    const conds: string[] = ["u.is_active = 1", "u.role IN ('field_officer', 'field_inspector', 'engineer')"];
    const params: any[] = [];

    if (isFieldSelf) {
      conds.push('u.id = ?');
      params.push(user.id);
    } else if (isDocketIsolatedUser(user) && user.docket_id) {
      conds.push('u.docket_id = ?');
      params.push(user.docket_id);
    } else if (!isCountyWide && user.docket_id) {
      conds.push('u.docket_id = ?');
      params.push(user.docket_id);
    }

    if (filters.docketId && filters.docketId !== 'all' && isCountyWide) {
      conds.push('u.docket_id = ?');
      params.push(filters.docketId);
    }

    const officers = db
      .prepare(`
        SELECT u.id, u.full_name, u.email, u.role, u.designation, u.docket_id,
               u.assigned_project_id, u.sub_county, u.ward,
               d.name as docket_name, d.abbreviation as docket_abbreviation
        FROM users u
        LEFT JOIN dockets d ON u.docket_id = d.id
        WHERE ${conds.join(' AND ')}
        ORDER BY u.full_name ASC
      `)
      .all(...params) as any[];

    const nowMs = Date.now();
    const rows: any[] = [];

    for (const officer of officers) {
      // Latest location sharing session for officer
      const session = db
        .prepare(`
          SELECT * FROM location_sharing_sessions
          WHERE user_id = ?
          ORDER BY datetime(started_at) DESC, datetime(created_at) DESC
          LIMIT 1
        `)
        .get(officer.id) as any;

      // Latest GPS point
      const latestLoc = db
        .prepare(`
          SELECT * FROM field_officer_locations
          WHERE user_id = ?
          ORDER BY datetime(server_received_at) DESC, datetime(device_captured_at) DESC
          LIMIT 1
        `)
        .get(officer.id) as any;

      // Active or most recent field assignment
      const assignment = db
        .prepare(`
          SELECT fa.*, p.title as project_title, p.project_code, p.latitude as site_lat, p.longitude as site_lng,
                 p.geofence_radius_meters as proj_radius, p.required_gps_accuracy_meters as proj_req_acc,
                 p.sub_county as project_sub_county, p.ward as project_ward, p.status as project_status
          FROM field_assignments fa
          JOIN projects p ON fa.project_id = p.id
          WHERE fa.officer_user_id = ? AND fa.status IN ('active', 'assigned', 'paused')
          ORDER BY CASE fa.status WHEN 'active' THEN 1 WHEN 'paused' THEN 2 ELSE 3 END, datetime(fa.updated_at) DESC
          LIMIT 1
        `)
        .get(officer.id) as any;

      // Fallback project resolution if no formal field_assignments row yet
      const targetProjectId =
        session?.project_id ||
        assignment?.project_id ||
        latestLoc?.project_id ||
        officer.assigned_project_id ||
        (db.prepare('SELECT id FROM projects WHERE assigned_field_officer_id = ? OR assigned_engineer_id = ? LIMIT 1').get(officer.id, officer.id) as any)?.id ||
        null;

      // Engineers only monitor themselves or officers assigned to the engineer's projects
      if (isEngineer && officer.id !== user.id) {
        const sharesProject =
          (targetProjectId && assignedProjectIds.includes(targetProjectId)) ||
          (assignment?.engineer_user_id && assignment.engineer_user_id === user.id);
        if (!sharesProject) continue;
      }

      if (filters.projectId && filters.projectId !== 'all' && targetProjectId !== filters.projectId) {
        continue;
      }

      const project = targetProjectId
        ? (db.prepare('SELECT id, project_code, title, docket_id, latitude, longitude, geofence_radius_meters, required_gps_accuracy_meters, sub_county, ward, status FROM projects WHERE id = ?').get(targetProjectId) as any)
        : null;

      const projConfig = this.getEffectiveGeofenceConfig(targetProjectId, officer.docket_id);
      const freshness = classifyFreshnessState({
        sessionStatus: session?.status || null,
        deviceCapturedAt: latestLoc?.device_captured_at || null,
        serverReceivedAt: latestLoc?.server_received_at || null,
        accuracyMeters: latestLoc?.accuracy_meters ?? null,
        isOfflineCapture: latestLoc?.is_offline_capture ?? 0,
        requiredAccuracyMeters: projConfig.required_accuracy_meters,
        staleAfterSeconds: projConfig.stale_after_seconds,
        offlineAfterSeconds: projConfig.offline_after_seconds,
        nowMs,
      });

      if (filters.freshness && filters.freshness !== 'all' && freshness.state !== filters.freshness) {
        continue;
      }

      const siteGeofence = evaluateSiteGeofence({
        siteLat: project?.latitude ?? null,
        siteLng: project?.longitude ?? null,
        radiusMeters: assignment?.geofence_radius_meters ?? projConfig.geofence_radius_meters,
        requiredAccuracyMeters: assignment?.required_accuracy_meters ?? projConfig.required_accuracy_meters,
        officerLat: latestLoc?.latitude ?? null,
        officerLng: latestLoc?.longitude ?? null,
        accuracyMeters: latestLoc?.accuracy_meters ?? null,
      });

      // Latest inspection submitted by this officer (for verification column)
      const latestInspection = db
        .prepare(`
          SELECT id, project_id, inspection_date, status, verification_status, geofence_outcome,
                 distance_from_site_meters, gps_accuracy_meters, created_at
          FROM inspections
          WHERE inspector_user_id = ?
          ORDER BY datetime(created_at) DESC
          LIMIT 1
        `)
        .get(officer.id) as any;

      const resolvedDocketId = officer.docket_id || project?.docket_id || assignment?.docket_id || null;
      const resolvedDocketRow = !officer.docket_name && resolvedDocketId
        ? (db.prepare('SELECT name, abbreviation FROM dockets WHERE id = ?').get(resolvedDocketId) as any)
        : null;

      rows.push({
        officerId: officer.id,
        officerName: officer.full_name,
        officerRole: officer.role,
        designation: officer.designation,
        docketId: resolvedDocketId,
        docketName: officer.docket_name || resolvedDocketRow?.name || null,
        docketAbbreviation: officer.docket_abbreviation || resolvedDocketRow?.abbreviation || null,
        projectId: project?.id || null,
        projectCode: project?.project_code || null,
        projectTitle: project?.title || null,
        projectSubCounty: project?.sub_county || officer.sub_county || null,
        projectWard: project?.ward || officer.ward || null,
        projectSiteLat: project?.latitude ?? null,
        projectSiteLng: project?.longitude ?? null,
        configuredRadiusMeters: siteGeofence.configuredRadiusMeters,
        requiredAccuracyMeters: siteGeofence.requiredAccuracyMeters,
        assignmentId: assignment?.id || session?.assignment_id || null,
        assignmentCode: assignment?.assignment_code || null,
        assignmentTitle: assignment?.assignment_title || null,
        assignmentStatus: assignment?.status || null,
        sessionId: session?.id || null,
        sessionStatus: session?.status || 'stopped',
        consentGranted: Boolean(session?.consent_granted),
        sharingStartedAt: session?.started_at || null,
        sharingStoppedAt: session?.stopped_at || null,
        permissionError: session?.last_permission_error || null,
        latestLat: latestLoc?.latitude ?? null,
        latestLng: latestLoc?.longitude ?? null,
        accuracyMeters: latestLoc?.accuracy_meters ?? null,
        altitudeMeters: latestLoc?.altitude_meters ?? null,
        heading: latestLoc?.heading ?? null,
        speedMps: latestLoc?.speed_mps ?? null,
        isOfflineCapture: Boolean(latestLoc?.is_offline_capture),
        deviceCapturedAt: latestLoc?.device_captured_at || null,
        serverReceivedAt: latestLoc?.server_received_at || null,
        ageSeconds: freshness.ageSeconds,
        freshnessState: freshness.state,
        distanceToSiteMeters: siteGeofence.distanceMeters,
        distanceLabel: formatDistanceLabel(siteGeofence.distanceMeters),
        withinGeofence: siteGeofence.withinRadius,
        geofenceOutcome: latestLoc ? siteGeofence.geofenceOutcome : 'location_unavailable',
        latestInspection: latestInspection || null,
        verificationStatus: latestInspection?.verification_status || 'awaiting_verification',
      });
    }

    return {
      generatedAt: new Date(nowMs).toISOString(),
      policy: countyCfg,
      summary: {
        totalOfficers: rows.length,
        liveCount: rows.filter(r => r.freshnessState === 'LIVE').length,
        staleCount: rows.filter(r => r.freshnessState === 'STALE').length,
        offlineCount: rows.filter(r => r.freshnessState === 'OFFLINE').length,
        lowAccuracyCount: rows.filter(r => r.freshnessState === 'LOW ACCURACY').length,
        permissionDeniedCount: rows.filter(r => r.freshnessState === 'LOCATION PERMISSION DENIED').length,
        withinSiteRadiusCount: rows.filter(r => r.withinGeofence).length,
      },
      officers: rows,
    };
  }

  static startLocationSession(params: {
    user: UserSession;
    projectId?: string | null;
    assignmentId?: string | null;
    consentGranted: boolean;
    consentStatement?: string;
    deviceInfo?: Record<string, any>;
    ipAddress?: string;
  }) {
    if (!params.consentGranted) {
      throw new Error('Explicit user consent is required before activating work-assignment location sharing.');
    }

    const project = params.projectId
      ? (db.prepare('SELECT id, docket_id, title FROM projects WHERE id = ?').get(params.projectId) as any)
      : null;

    if (params.projectId && !project) {
      throw new Error('Referenced project not found.');
    }

    const docketId = project?.docket_id || params.user.docket_id || null;
    const now = new Date().toISOString();

    // Stop any previous open session for this user so only one active session exists
    db.prepare(`
      UPDATE location_sharing_sessions
      SET status = 'stopped', stopped_at = ?
      WHERE user_id = ? AND status IN ('active', 'paused', 'permission_denied')
    `).run(now, params.user.id);

    const sessionId = `lss-${crypto.randomUUID().slice(0, 12)}`;
    const statement =
      params.consentStatement?.trim() ||
      'Field officer explicitly consented to live work-assignment location sharing for county site verification.';

    db.prepare(`
      INSERT INTO location_sharing_sessions (
        id, assignment_id, project_id, docket_id, user_id, consent_granted,
        consent_statement, status, started_at, last_ping_at, device_info_json, created_at
      ) VALUES (?, ?, ?, ?, ?, 1, ?, 'active', ?, ?, ?, ?)
    `).run(
      sessionId,
      params.assignmentId || null,
      params.projectId || null,
      docketId,
      params.user.id,
      statement,
      now,
      now,
      params.deviceInfo ? JSON.stringify(params.deviceInfo) : null,
      now
    );

    if (params.assignmentId) {
      db.prepare(`
        UPDATE field_assignments
        SET status = 'active', started_at = COALESCE(started_at, ?), updated_at = ?
        WHERE id = ? AND officer_user_id = ?
      `).run(now, now, params.assignmentId, params.user.id);
    }

    logAudit({
      userId: params.user.id,
      userName: params.user.full_name,
      userRole: params.user.role,
      action: 'LOCATION_SHARING_STARTED',
      resourceType: 'LOCATION_SESSION',
      resourceId: sessionId,
      ipAddress: params.ipAddress,
      details: { projectId: params.projectId, assignmentId: params.assignmentId, consentGranted: true },
    });

    CountyEventService.broadcastFieldGpsEvent('field_location_updated', {
      docketId,
      projectId: params.projectId || null,
      officerUserId: params.user.id,
      data: {
        officerId: params.user.id,
        officerName: params.user.full_name,
        officerRole: params.user.role,
        docketId,
        projectId: params.projectId || null,
        sessionId,
        sessionStatus: 'active',
        updatedAt: now,
      },
    });

    return db.prepare('SELECT * FROM location_sharing_sessions WHERE id = ?').get(sessionId);
  }

  static stopLocationSession(params: {
    user: UserSession;
    sessionId: string;
    reason?: string;
    ipAddress?: string;
  }) {
    const session = db.prepare('SELECT * FROM location_sharing_sessions WHERE id = ?').get(params.sessionId) as any;
    if (!session) throw new Error('Location sharing session not found.');
    if (session.user_id !== params.user.id && !['sys_admin', 'governor'].includes(params.user.role)) {
      throw new Error('Only the session owner or administrator can stop this sharing session.');
    }

    const now = new Date().toISOString();
    db.prepare(`
      UPDATE location_sharing_sessions
      SET status = 'stopped', stopped_at = ?
      WHERE id = ?
    `).run(now, params.sessionId);

    logAudit({
      userId: params.user.id,
      userName: params.user.full_name,
      userRole: params.user.role,
      action: 'LOCATION_SHARING_STOPPED',
      resourceType: 'LOCATION_SESSION',
      resourceId: params.sessionId,
      ipAddress: params.ipAddress,
      details: { reason: params.reason || 'User stopped location sharing' },
    });

    CountyEventService.broadcastFieldGpsEvent('field_location_updated', {
      docketId: session.docket_id,
      projectId: session.project_id,
      officerUserId: session.user_id,
      data: {
        officerId: session.user_id,
        sessionId: session.id,
        sessionStatus: 'stopped',
        freshnessState: 'OFFLINE',
        updatedAt: now,
      },
    });

    return { sessionId: params.sessionId, status: 'stopped', stoppedAt: now };
  }

  static recordPermissionDenied(params: {
    user: UserSession;
    sessionId?: string | null;
    projectId?: string | null;
    assignmentId?: string | null;
    errorMessage?: string;
    ipAddress?: string;
  }) {
    const now = new Date().toISOString();
    let session: any = null;
    if (params.sessionId) {
      session = db.prepare('SELECT * FROM location_sharing_sessions WHERE id = ? AND user_id = ?').get(params.sessionId, params.user.id);
    }

    const msg = params.errorMessage || 'Device geolocation permission denied or unavailable.';
    let targetSessionId = session?.id;
    let docketId = session?.docket_id || params.user.docket_id || null;
    const projectId = session?.project_id || params.projectId || null;

    if (session) {
      db.prepare(`
        UPDATE location_sharing_sessions
        SET status = 'permission_denied', last_permission_error = ?, last_ping_at = ?
        WHERE id = ?
      `).run(msg, now, session.id);
    } else {
      targetSessionId = `lss-${crypto.randomUUID().slice(0, 12)}`;
      db.prepare(`
        INSERT INTO location_sharing_sessions (
          id, assignment_id, project_id, docket_id, user_id, consent_granted,
          consent_statement, status, started_at, last_ping_at, last_permission_error, created_at
        ) VALUES (?, ?, ?, ?, ?, 0, 'Permission denied on device', 'permission_denied', ?, ?, ?, ?)
      `).run(targetSessionId, params.assignmentId || null, projectId, docketId, params.user.id, now, now, msg, now);
    }

    CountyEventService.broadcastFieldGpsEvent('field_location_updated', {
      docketId,
      projectId,
      officerUserId: params.user.id,
      data: {
        officerId: params.user.id,
        sessionId: targetSessionId,
        sessionStatus: 'permission_denied',
        freshnessState: 'LOCATION PERMISSION DENIED',
        permissionError: msg,
        updatedAt: now,
      },
    });

    return {
      sessionId: targetSessionId,
      status: 'permission_denied',
      freshnessState: 'LOCATION PERMISSION DENIED' as LocationFreshnessState,
      errorMessage: msg,
    };
  }

  static recordLocationPing(params: {
    user: UserSession;
    sessionId: string;
    latitude: number;
    longitude: number;
    accuracyMeters?: number | null;
    altitudeMeters?: number | null;
    heading?: number | null;
    speedMps?: number | null;
    deviceCapturedAt?: string | null;
    isOfflineCapture?: boolean;
    projectId?: string | null;
    assignmentId?: string | null;
  }) {
    const session = db.prepare('SELECT * FROM location_sharing_sessions WHERE id = ?').get(params.sessionId) as any;
    if (!session) throw new Error('Location sharing session not found.');
    if (session.user_id !== params.user.id) {
      throw new Error('You may only publish GPS updates to your own location session.');
    }
    if (!session.consent_granted) {
      throw new Error('Location sharing consent was not granted for this session.');
    }
    if (session.status === 'stopped' || session.status === 'expired') {
      throw new Error('Cannot record location ping on a stopped session.');
    }

    const latNum = Number(params.latitude);
    const lngNum = Number(params.longitude);
    if (Number.isNaN(latNum) || Number.isNaN(lngNum) || latNum < -90 || latNum > 90 || lngNum < -180 || lngNum > 180) {
      throw new Error('Valid WGS84 latitude and longitude coordinates are required.');
    }

    const effectiveProjectId = params.projectId || session.project_id || null;
    const project = effectiveProjectId
      ? (db.prepare('SELECT id, docket_id, latitude, longitude, geofence_radius_meters, required_gps_accuracy_meters FROM projects WHERE id = ?').get(effectiveProjectId) as any)
      : null;

    const effectiveDocketId = project?.docket_id || session.docket_id || params.user.docket_id || null;
    const cfg = this.getEffectiveGeofenceConfig(effectiveProjectId, effectiveDocketId);
    const accNum =
      params.accuracyMeters !== null && params.accuracyMeters !== undefined && !Number.isNaN(Number(params.accuracyMeters))
        ? Number(params.accuracyMeters)
        : null;

    const geofence = evaluateSiteGeofence({
      siteLat: project?.latitude ?? null,
      siteLng: project?.longitude ?? null,
      radiusMeters: cfg.geofence_radius_meters,
      requiredAccuracyMeters: cfg.required_accuracy_meters,
      officerLat: latNum,
      officerLng: lngNum,
      accuracyMeters: accNum,
    });

    const serverNow = new Date().toISOString();
    const capturedAt = params.deviceCapturedAt || serverNow;
    const isOffline = Boolean(params.isOfflineCapture);

    const freshness = classifyFreshnessState({
      sessionStatus: 'active',
      deviceCapturedAt: capturedAt,
      serverReceivedAt: serverNow,
      accuracyMeters: accNum,
      isOfflineCapture: isOffline,
      requiredAccuracyMeters: cfg.required_accuracy_meters,
      staleAfterSeconds: cfg.stale_after_seconds,
      offlineAfterSeconds: cfg.offline_after_seconds,
    });

    const locStatus = isOffline
      ? 'offline_sync'
      : freshness.state === 'LOW ACCURACY'
      ? 'low_accuracy'
      : 'live';

    const locId = `loc-${crypto.randomUUID().slice(0, 12)}`;
    db.prepare(`
      INSERT INTO field_officer_locations (
        id, session_id, assignment_id, project_id, docket_id, user_id,
        latitude, longitude, accuracy_meters, altitude_meters, heading, speed_mps,
        location_status, is_offline_capture, device_captured_at, server_received_at,
        distance_to_site_meters, within_geofence
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      locId,
      session.id,
      params.assignmentId || session.assignment_id || null,
      effectiveProjectId,
      effectiveDocketId,
      params.user.id,
      latNum,
      lngNum,
      accNum,
      params.altitudeMeters !== undefined && params.altitudeMeters !== null ? Number(params.altitudeMeters) : null,
      params.heading !== undefined && params.heading !== null ? Number(params.heading) : null,
      params.speedMps !== undefined && params.speedMps !== null ? Number(params.speedMps) : null,
      locStatus,
      isOffline ? 1 : 0,
      capturedAt,
      serverNow,
      geofence.distanceMeters,
      geofence.withinRadius ? 1 : 0
    );

    db.prepare(`
      UPDATE location_sharing_sessions
      SET status = 'active', last_ping_at = ?, last_permission_error = NULL,
          project_id = COALESCE(?, project_id), assignment_id = COALESCE(?, assignment_id)
      WHERE id = ?
    `).run(serverNow, effectiveProjectId, params.assignmentId || null, session.id);

    const monitorSnapshot = {
      locationId: locId,
      officerId: params.user.id,
      officerName: params.user.full_name,
      officerRole: params.user.role,
      docketId: effectiveDocketId,
      projectId: effectiveProjectId,
      sessionId: session.id,
      sessionStatus: 'active',
      latitude: latNum,
      longitude: lngNum,
      accuracyMeters: accNum,
      deviceCapturedAt: capturedAt,
      serverReceivedAt: serverNow,
      isOfflineCapture: isOffline,
      freshnessState: freshness.state,
      distanceToSiteMeters: geofence.distanceMeters,
      distanceLabel: formatDistanceLabel(geofence.distanceMeters),
      withinGeofence: geofence.withinRadius,
      geofenceOutcome: geofence.geofenceOutcome,
    };

    CountyEventService.broadcastFieldGpsEvent('field_location_updated', {
      docketId: effectiveDocketId,
      projectId: effectiveProjectId,
      officerUserId: params.user.id,
      data: monitorSnapshot,
    });

    return monitorSnapshot;
  }

  // =========================================================================
  // SITE CHECK-IN & CHECK-OUT WORKFLOW (EXPLICIT PERMISSION & DISTANCE)
  // =========================================================================

  static recordSiteCheckIn(params: {
    user: UserSession;
    projectId: string;
    assignmentId?: string | null;
    checkinType: 'check_in' | 'check_out';
    linkedCheckinId?: string | null;
    latitude?: number | null;
    longitude?: number | null;
    accuracyMeters?: number | null;
    permissionStatus?: 'granted' | 'denied' | 'unavailable';
    deviceCapturedAt?: string | null;
    notes?: string | null;
    isOfflineSubmission?: boolean;
    clientCaptureId?: string | null;
    ipAddress?: string;
  }) {
    const project = db
      .prepare('SELECT * FROM projects WHERE id = ?')
      .get(params.projectId) as any;
    if (!project) {
      throw new Error('Project not found.');
    }

    if (params.clientCaptureId) {
      const existing = db
        .prepare('SELECT * FROM project_site_checkins WHERE client_capture_id = ?')
        .get(params.clientCaptureId) as any;
      if (existing) {
        return { duplicate: true, checkin: existing };
      }
    }

    const cfg = this.getEffectiveGeofenceConfig(params.projectId, project.docket_id);
    const latNum =
      params.latitude !== undefined && params.latitude !== null && !Number.isNaN(Number(params.latitude))
        ? Number(params.latitude)
        : null;
    const lngNum =
      params.longitude !== undefined && params.longitude !== null && !Number.isNaN(Number(params.longitude))
        ? Number(params.longitude)
        : null;
    const accNum =
      params.accuracyMeters !== undefined && params.accuracyMeters !== null && !Number.isNaN(Number(params.accuracyMeters))
        ? Number(params.accuracyMeters)
        : null;

    if (latNum !== null && lngNum !== null) {
      if (latNum < 0.15 || latNum > 1.45 || lngNum < 35.20 || lngNum > 35.85) {
        throw new Error('Check-in GPS coordinates fall outside Elgeyo-Marakwet County operational bounds.');
      }
    }

    const permStatus = params.permissionStatus || (latNum !== null && lngNum !== null ? 'granted' : 'unavailable');
    const evalResult = evaluateSiteCheckInStatus({
      siteLat: project.latitude ?? null,
      siteLng: project.longitude ?? null,
      radiusMeters: cfg.geofence_radius_meters,
      requiredAccuracyMeters: cfg.required_accuracy_meters,
      officerLat: latNum,
      officerLng: lngNum,
      accuracyMeters: accNum,
      permissionStatus: permStatus,
    });

    const serverNow = new Date().toISOString();
    const deviceCapturedAt = params.deviceCapturedAt || (latNum !== null ? serverNow : null);
    const id = `chk-${crypto.randomUUID().slice(0, 12)}`;

    let linkedId = params.linkedCheckinId || null;
    if (params.checkinType === 'check_out' && !linkedId) {
      const lastOpenIn = db
        .prepare(`
          SELECT id FROM project_site_checkins
          WHERE project_id = ? AND officer_user_id = ? AND checkin_type = 'check_in'
          ORDER BY datetime(server_received_at) DESC
          LIMIT 1
        `)
        .get(params.projectId, params.user.id) as any;
      linkedId = lastOpenIn?.id || null;
    }

    db.prepare(`
      INSERT INTO project_site_checkins (
        id, project_id, docket_id, assignment_id, officer_user_id, officer_name, officer_role,
        checkin_type, linked_checkin_id, latitude, longitude, accuracy_meters,
        distance_to_site_meters, configured_radius_meters, required_accuracy_meters,
        verification_status, geofence_outcome, permission_status,
        device_captured_at, server_received_at, notes, is_offline_submission, client_capture_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      params.projectId,
      project.docket_id,
      params.assignmentId || null,
      params.user.id,
      params.user.full_name,
      params.user.role,
      params.checkinType,
      linkedId,
      latNum,
      lngNum,
      accNum,
      evalResult.distanceMeters,
      evalResult.configuredRadiusMeters,
      evalResult.requiredAccuracyMeters,
      evalResult.verificationStatus,
      evalResult.geofenceOutcome,
      permStatus,
      deviceCapturedAt,
      serverNow,
      params.notes?.trim() || null,
      params.isOfflineSubmission ? 1 : 0,
      params.clientCaptureId || null
    );

    const record = db
      .prepare(`
        SELECT c.*, p.project_code, p.title as project_title, p.sub_county, p.ward,
               p.latitude as project_site_lat, p.longitude as project_site_lng
        FROM project_site_checkins c
        JOIN projects p ON c.project_id = p.id
        WHERE c.id = ?
      `)
      .get(id) as any;

    // IMPORTANT: A site check-in/out NEVER auto-completes physical progress or milestones!
    logAudit({
      userId: params.user.id,
      userName: params.user.full_name,
      userRole: params.user.role,
      action: params.checkinType === 'check_out' ? 'PROJECT_SITE_CHECKOUT' : 'PROJECT_SITE_CHECKIN',
      resourceType: 'SITE_CHECKIN',
      resourceId: id,
      ipAddress: params.ipAddress,
      details: {
        projectId: params.projectId,
        projectCode: project.project_code,
        checkinType: params.checkinType,
        verificationStatus: evalResult.verificationStatus,
        distanceMeters: evalResult.distanceMeters,
        configuredRadiusMeters: evalResult.configuredRadiusMeters,
        accuracyMeters: accNum,
        permissionStatus: permStatus,
        isOfflineSubmission: Boolean(params.isOfflineSubmission),
      },
    });

    CountyEventService.recordEvent({
      eventType: params.checkinType === 'check_out' ? 'field_site_checkout' : 'field_site_checkin',
      actingUser: {
        id: params.user.id,
        fullName: params.user.full_name,
        role: params.user.role,
      },
      docketId: project.docket_id,
      relatedRecordId: params.projectId,
      relatedRecordType: 'project',
      summary: `${params.user.full_name} recorded site ${params.checkinType === 'check_out' ? 'check-out' : 'check-in'} at ${project.project_code}: ${evalResult.verificationStatus}${evalResult.distanceMeters !== null ? ` (${formatDistanceLabel(evalResult.distanceMeters)} from site)` : ''}.`,
      details: {
        checkinId: id,
        verificationStatus: evalResult.verificationStatus,
        distanceMeters: evalResult.distanceMeters,
      },
      severity: evalResult.verificationStatus === 'Verified On-Site' ? 'success' : 'warning',
    });

    CountyEventService.broadcastFieldGpsEvent('field_location_updated', {
      docketId: project.docket_id,
      projectId: params.projectId,
      officerUserId: params.user.id,
      data: {
        officerId: params.user.id,
        officerName: params.user.full_name,
        projectId: params.projectId,
        checkinId: id,
        checkinType: params.checkinType,
        verificationStatus: evalResult.verificationStatus,
        distanceToSiteMeters: evalResult.distanceMeters,
        latitude: latNum,
        longitude: lngNum,
        accuracyMeters: accNum,
        updatedAt: serverNow,
      },
    });

    return { duplicate: false, checkin: record, evaluation: evalResult };
  }

  static getSiteCheckIns(
    user: UserSession,
    filters: { projectId?: string; docketId?: string; officerUserId?: string; verificationStatus?: string; limit?: number } = {}
  ) {
    const conds: string[] = ['1=1'];
    const params: any[] = [];

    if (['field_officer', 'field_inspector'].includes(user.role)) {
      conds.push('c.officer_user_id = ?');
      params.push(user.id);
    } else if (isProjectAssignedUser(user)) {
      const assignedIds = getAssignedProjectIdsForUser(user.id);
      if (assignedIds.length === 0) return [];
      conds.push(`c.project_id IN (${assignedIds.map(() => '?').join(', ')})`);
      params.push(...assignedIds);
    } else if (isDocketIsolatedUser(user) && user.docket_id) {
      conds.push('c.docket_id = ?');
      params.push(user.docket_id);
    }

    if (filters.docketId && filters.docketId !== 'all') {
      conds.push('c.docket_id = ?');
      params.push(filters.docketId);
    }
    if (filters.projectId && filters.projectId !== 'all') {
      conds.push('c.project_id = ?');
      params.push(filters.projectId);
    }
    if (filters.officerUserId && filters.officerUserId !== 'all') {
      conds.push('c.officer_user_id = ?');
      params.push(filters.officerUserId);
    }
    if (filters.verificationStatus && filters.verificationStatus !== 'all') {
      conds.push('c.verification_status = ?');
      params.push(filters.verificationStatus);
    }

    const limit = Math.max(1, Math.min(200, Number(filters.limit) || 60));
    return db
      .prepare(`
        SELECT c.*, p.project_code, p.title as project_title, p.sub_county, p.ward,
               p.latitude as project_site_lat, p.longitude as project_site_lng,
               d.name as docket_name, d.abbreviation as docket_abbreviation
        FROM project_site_checkins c
        JOIN projects p ON c.project_id = p.id
        LEFT JOIN dockets d ON c.docket_id = d.id
        WHERE ${conds.join(' AND ')}
        ORDER BY datetime(c.server_received_at) DESC
        LIMIT ?
      `)
      .all(...params, limit);
  }

  // =========================================================================
  // CONFIGURABLE MONITORING RULES & 5-RULE AUTOMATED ALERT ENGINE
  // =========================================================================

  static getMonitoringRules(): MonitoringAlertRulesConfig {
    const row = db
      .prepare("SELECT * FROM monitoring_alert_rules WHERE id = 'county-default' LIMIT 1")
      .get() as MonitoringAlertRulesConfig | undefined;
    return (
      row || {
        id: 'county-default',
        overdue_inspection_days: 30,
        progress_discrepancy_pct: 15,
        upcoming_deadline_days: 14,
        evidence_retention_days: 365,
        location_retention_days: 180,
        require_human_review_for_stalled: 1,
      }
    );
  }

  static updateMonitoringRules(
    user: UserSession,
    data: {
      overdueInspectionDays?: number;
      progressDiscrepancyPct?: number;
      upcomingDeadlineDays?: number;
      evidenceRetentionDays?: number;
      locationRetentionDays?: number;
      requireHumanReviewForStalled?: boolean;
    }
  ): MonitoringAlertRulesConfig {
    const current = this.getMonitoringRules();
    const nextOverdueDays = Math.max(3, Math.min(180, Number(data.overdueInspectionDays ?? current.overdue_inspection_days)));
    const nextDiscrepancyPct = Math.max(1, Math.min(100, Number(data.progressDiscrepancyPct ?? current.progress_discrepancy_pct)));
    const nextUpcomingDays = Math.max(3, Math.min(90, Number(data.upcomingDeadlineDays ?? current.upcoming_deadline_days)));
    const nextEvidenceRetention = Math.max(30, Math.min(3650, Number(data.evidenceRetentionDays ?? current.evidence_retention_days)));
    const nextLocationRetention = Math.max(30, Math.min(1825, Number(data.locationRetentionDays ?? current.location_retention_days)));
    const nextHumanReview =
      data.requireHumanReviewForStalled !== undefined
        ? data.requireHumanReviewForStalled
          ? 1
          : 0
        : current.require_human_review_for_stalled;
    const now = new Date().toISOString();

    db.prepare(`
      UPDATE monitoring_alert_rules
      SET overdue_inspection_days = ?,
          progress_discrepancy_pct = ?,
          upcoming_deadline_days = ?,
          evidence_retention_days = ?,
          location_retention_days = ?,
          require_human_review_for_stalled = ?,
          updated_by_id = ?,
          updated_by_name = ?,
          updated_at = ?
      WHERE id = 'county-default'
    `).run(
      nextOverdueDays,
      nextDiscrepancyPct,
      nextUpcomingDays,
      nextEvidenceRetention,
      nextLocationRetention,
      nextHumanReview,
      user.id,
      user.full_name,
      now
    );

    logAudit({
      userId: user.id,
      userName: user.full_name,
      userRole: user.role,
      action: 'MONITORING_RULES_UPDATED',
      resourceType: 'MONITORING_POLICY',
      resourceId: 'county-default',
      details: {
        overdueInspectionDays: nextOverdueDays,
        progressDiscrepancyPct: nextDiscrepancyPct,
        upcomingDeadlineDays: nextUpcomingDays,
        evidenceRetentionDays: nextEvidenceRetention,
        locationRetentionDays: nextLocationRetention,
      },
    });

    return this.getMonitoringRules();
  }

  static evaluateMonitoringAlerts(options: { notify?: boolean; docketId?: string } = {}) {
    const rules = this.getMonitoringRules();
    const nowIso = new Date().toISOString();
    const todayIso = nowIso.slice(0, 10);

    const conds: string[] = ['1=1'];
    const params: any[] = [];
    if (options.docketId && options.docketId !== 'all') {
      conds.push('p.docket_id = ?');
      params.push(options.docketId);
    }

    const projects = db
      .prepare(`
        SELECT p.*, d.name as docket_name, d.abbreviation as docket_abbreviation,
               d.cecm_user_id, d.chief_officer_user_id
        FROM projects p
        LEFT JOIN dockets d ON p.docket_id = d.id
        WHERE ${conds.join(' AND ')}
      `)
      .all(...params) as any[];

    const detectedKeys = new Set<string>();
    const notificationsSent: Array<{ userId: string; alertKey: string }> = [];

    const upsertAlert = (payload: {
      alertKey: string;
      project: any;
      ruleType: MonitoringAlertRuleType;
      severity: 'critical' | 'high' | 'medium';
      title: string;
      detail: string;
      metricValue: string;
    }) => {
      detectedKeys.add(payload.alertKey);
      const existing = db
        .prepare('SELECT * FROM monitoring_alerts WHERE alert_key = ?')
        .get(payload.alertKey) as any;

      if (existing) {
        const nextStatus = existing.status === 'resolved' ? 'open' : existing.status;
        db.prepare(`
          UPDATE monitoring_alerts
          SET severity = ?, title = ?, detail = ?, metric_value = ?, status = ?, updated_at = ?
          WHERE id = ?
        `).run(payload.severity, payload.title, payload.detail, payload.metricValue, nextStatus, nowIso, existing.id);
      } else {
        db.prepare(`
          INSERT INTO monitoring_alerts (
            id, alert_key, project_id, docket_id, rule_type, severity,
            title, detail, metric_value, status, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?, ?)
        `).run(
          `malt-${crypto.randomUUID().slice(0, 10)}`,
          payload.alertKey,
          payload.project.id,
          payload.project.docket_id,
          payload.ruleType,
          payload.severity,
          payload.title,
          payload.detail,
          payload.metricValue,
          nowIso,
          nowIso
        );
      }

      if (options.notify) {
        const currentAlert = db.prepare('SELECT * FROM monitoring_alerts WHERE alert_key = ?').get(payload.alertKey) as any;
        const lastNotifMs = currentAlert?.last_notified_at ? new Date(currentAlert.last_notified_at).getTime() : 0;
        const hoursSinceNotif = (Date.now() - lastNotifMs) / (1000 * 60 * 60);
        if (!currentAlert?.last_notified_at || hoursSinceNotif >= 24) {
          const recipientIds = new Set<string>();
          if (payload.project.assigned_field_officer_id) recipientIds.add(payload.project.assigned_field_officer_id);
          if (payload.project.assigned_engineer_id) recipientIds.add(payload.project.assigned_engineer_id);
          if (payload.project.cecm_user_id) recipientIds.add(payload.project.cecm_user_id);
          if (payload.project.chief_officer_user_id) recipientIds.add(payload.project.chief_officer_user_id);
          const govRows = db
            .prepare("SELECT id FROM users WHERE role IN ('governor', 'deputy_governor') AND is_active = 1")
            .all() as Array<{ id: string }>;
          govRows.forEach(g => recipientIds.add(g.id));

          const insertNotif = db.prepare(`
            INSERT INTO notifications (id, user_id, title, message, type, is_read, link, created_at)
            VALUES (?, ?, ?, ?, ?, 0, ?, datetime('now'))
          `);
          for (const uid of recipientIds) {
            insertNotif.run(
              `notif-${crypto.randomUUID().slice(0, 10)}`,
              uid,
              payload.title,
              payload.detail,
              payload.severity === 'critical' ? 'alert' : 'warning',
              'field-verification'
            );
            notificationsSent.push({ userId: uid, alertKey: payload.alertKey });
          }

          db.prepare('UPDATE monitoring_alerts SET last_notified_at = ? WHERE id = ?').run(nowIso, currentAlert.id);
        }
      }
    };

    for (const p of projects) {
      const isTerminal = ['completed', 'handed_over', 'cancelled'].includes(String(p.status || '').toLowerCase());

      // Rule 1: Expected completion date exceeded (does NOT rely on missed check-in alone)
      if (!isTerminal && p.expected_end_date && String(p.expected_end_date).slice(0, 10) < todayIso) {
        const daysPast = Math.max(
          1,
          Math.round((Date.now() - new Date(p.expected_end_date).getTime()) / (1000 * 60 * 60 * 24))
        );
        upsertAlert({
          alertKey: `overdue_completion:${p.id}`,
          project: p,
          ruleType: 'overdue_completion',
          severity: daysPast > 30 ? 'critical' : 'high',
          title: `Completion Overdue — ${p.project_code}`,
          detail: `"${p.title}" passed expected completion date (${p.expected_end_date}) by ${daysPast} day(s) at ${p.verified_progress_percentage ?? p.progress_percentage ?? 0}% verified completion. Requires supervisor/engineer review.`,
          metricValue: `${daysPast} days overdue`,
        });
      }

      // Rule 2: Overdue milestones
      const overdueMilestones = db
        .prepare(`
          SELECT id, title, due_date FROM project_milestones
          WHERE project_id = ? AND status != 'completed' AND date(due_date) < date(?)
          ORDER BY date(due_date) ASC
        `)
        .all(p.id, todayIso) as any[];
      if (!isTerminal && overdueMilestones.length > 0) {
        upsertAlert({
          alertKey: `overdue_milestone:${p.id}`,
          project: p,
          ruleType: 'overdue_milestone',
          severity: 'high',
          title: `${overdueMilestones.length} Overdue Milestone(s) — ${p.project_code}`,
          detail: `"${p.title}" has ${overdueMilestones.length} overdue milestone(s), earliest due ${overdueMilestones[0].due_date} ("${overdueMilestones[0].title}").`,
          metricValue: `${overdueMilestones.length} milestone(s)`,
        });
      }

      // Rule 3: Missing recent inspection record (NEVER classify as stalled solely from missed check-in)
      const isActiveImpl = ['ongoing', 'under_inspection', 'delayed', 'requires_intervention'].includes(String(p.status || '').toLowerCase());
      if (isActiveImpl) {
        const latestInsp = db
          .prepare(`
            SELECT MAX(date(COALESCE(inspection_date, created_at))) as last_date, COUNT(*) as cnt
            FROM inspections WHERE project_id = ?
          `)
          .get(p.id) as any;
        const lastDate = latestInsp?.last_date || null;
        const daysSinceInsp = lastDate
          ? Math.round((Date.now() - new Date(lastDate).getTime()) / (1000 * 60 * 60 * 24))
          : null;
        if (!lastDate || (daysSinceInsp !== null && daysSinceInsp > rules.overdue_inspection_days)) {
          upsertAlert({
            alertKey: `missing_recent_inspection:${p.id}`,
            project: p,
            ruleType: 'missing_recent_inspection',
            severity: 'medium',
            title: `Inspection Due — ${p.project_code}`,
            detail: lastDate
              ? `"${p.title}" last received a field inspection ${daysSinceInsp} day(s) ago (${lastDate}), exceeding the ${rules.overdue_inspection_days}-day threshold. Note: project status is NOT marked stalled automatically; human review required.`
              : `"${p.title}" is active without a recorded field inspection yet (threshold ${rules.overdue_inspection_days} days). Human inspection review recommended.`,
            metricValue: lastDate ? `${daysSinceInsp} days since inspection` : 'No inspection recorded',
          });
        }
      }

      // Rule 4: Unresolved corrective actions
      const openActions = db
        .prepare(`
          SELECT COUNT(*) as cnt, MIN(due_date) as earliest_due
          FROM corrective_actions
          WHERE project_id = ? AND status NOT IN ('resolved', 'closed', 'verified')
        `)
        .get(p.id) as any;
      if ((openActions?.cnt || 0) > 0) {
        const hasOverdueAction = openActions.earliest_due && String(openActions.earliest_due).slice(0, 10) < todayIso;
        upsertAlert({
          alertKey: `unresolved_corrective_action:${p.id}`,
          project: p,
          ruleType: 'unresolved_corrective_action',
          severity: hasOverdueAction ? 'critical' : 'high',
          title: `${openActions.cnt} Unresolved Corrective Action(s) — ${p.project_code}`,
          detail: `"${p.title}" has ${openActions.cnt} open corrective action(s) awaiting remediation${openActions.earliest_due ? ` (earliest due ${openActions.earliest_due})` : ''}.`,
          metricValue: `${openActions.cnt} open`,
        });
      }

      // Rule 5: Progress discrepancy between field-reported and engineer-verified progress
      const latestReportedUpdate = db
        .prepare(`
          SELECT progress_percentage, verification_status
          FROM project_progress_updates
          WHERE project_id = ? AND verification_status IN ('submitted', 'awaiting_verification', 'evidence_requested')
          ORDER BY datetime(created_at) DESC
          LIMIT 1
        `)
        .get(p.id) as any;

      const reportedPct = Number(
        latestReportedUpdate?.progress_percentage ?? p.progress_percentage ?? 0
      );
      const verifiedPct = Number(
        p.verified_progress_percentage ?? p.progress_percentage ?? 0
      );
      const discrepancy = Math.abs(reportedPct - verifiedPct);
      if (discrepancy >= rules.progress_discrepancy_pct) {
        upsertAlert({
          alertKey: `progress_discrepancy:${p.id}`,
          project: p,
          ruleType: 'progress_discrepancy',
          severity: discrepancy >= 25 ? 'critical' : 'high',
          title: `Progress Discrepancy (${Math.round(discrepancy)}%) — ${p.project_code}`,
          detail: `"${p.title}" shows field-reported progress of ${reportedPct}% vs engineer-verified progress of ${verifiedPct}% (${Math.round(discrepancy)}% variance, threshold ${rules.progress_discrepancy_pct}%).`,
          metricValue: `${reportedPct}% vs ${verifiedPct}%`,
        });
      }
    }

    // Auto-resolve previously open alerts whose condition cleared
    const openAlerts = db
      .prepare(`
        SELECT id, alert_key, docket_id FROM monitoring_alerts
        WHERE status IN ('open', 'acknowledged', 'under_review')
        ${options.docketId && options.docketId !== 'all' ? 'AND docket_id = ?' : ''}
      `)
      .all(...(options.docketId && options.docketId !== 'all' ? [options.docketId] : [])) as any[];

    for (const oa of openAlerts) {
      if (!detectedKeys.has(oa.alert_key)) {
        db.prepare(`
          UPDATE monitoring_alerts
          SET status = 'resolved', review_notes = COALESCE(review_notes, 'Condition cleared in database'), updated_at = ?
          WHERE id = ?
        `).run(nowIso, oa.id);
      }
    }

    return {
      evaluatedAt: nowIso,
      rules,
      activeAlertCount: detectedKeys.size,
      notificationsDispatched: notificationsSent.length,
    };
  }

  static getMonitoringAlerts(
    user: UserSession,
    filters: { docketId?: string; projectId?: string; status?: string; ruleType?: string } = {}
  ) {
    const conds: string[] = ['1=1'];
    const params: any[] = [];

    if (isProjectAssignedUser(user)) {
      const assignedIds = getAssignedProjectIdsForUser(user.id);
      if (assignedIds.length === 0) return [];
      conds.push(`ma.project_id IN (${assignedIds.map(() => '?').join(', ')})`);
      params.push(...assignedIds);
    } else if (isDocketIsolatedUser(user) && user.docket_id) {
      conds.push('ma.docket_id = ?');
      params.push(user.docket_id);
    }

    if (filters.docketId && filters.docketId !== 'all') {
      conds.push('ma.docket_id = ?');
      params.push(filters.docketId);
    }
    if (filters.projectId && filters.projectId !== 'all') {
      conds.push('ma.project_id = ?');
      params.push(filters.projectId);
    }
    if (filters.status && filters.status !== 'all') {
      conds.push('ma.status = ?');
      params.push(filters.status);
    } else {
      conds.push("ma.status != 'resolved'");
    }
    if (filters.ruleType && filters.ruleType !== 'all') {
      conds.push('ma.rule_type = ?');
      params.push(filters.ruleType);
    }

    return db
      .prepare(`
        SELECT ma.*, p.project_code, p.title as project_title, p.sub_county, p.ward,
               p.status as project_status, p.progress_percentage, p.verified_progress_percentage,
               p.expected_end_date,
               d.name as docket_name, d.abbreviation as docket_abbreviation
        FROM monitoring_alerts ma
        JOIN projects p ON ma.project_id = p.id
        LEFT JOIN dockets d ON ma.docket_id = d.id
        WHERE ${conds.join(' AND ')}
        ORDER BY CASE ma.severity WHEN 'critical' THEN 0 WHEN 'high' THEN 1 ELSE 2 END, datetime(ma.updated_at) DESC
      `)
      .all(...params);
  }

  static reviewMonitoringAlert(
    user: UserSession,
    alertId: string,
    data: { status: 'acknowledged' | 'under_review' | 'resolved' | 'dismissed'; reviewNotes?: string }
  ) {
    const alert = db.prepare('SELECT * FROM monitoring_alerts WHERE id = ?').get(alertId) as any;
    if (!alert) throw new Error('Monitoring alert not found.');
    const now = new Date().toISOString();
    db.prepare(`
      UPDATE monitoring_alerts
      SET status = ?, reviewed_by_id = ?, reviewed_by_name = ?, review_notes = ?, reviewed_at = ?, updated_at = ?
      WHERE id = ?
    `).run(data.status, user.id, user.full_name, data.reviewNotes?.trim() || null, now, now, alertId);

    logAudit({
      userId: user.id,
      userName: user.full_name,
      userRole: user.role,
      action: 'MONITORING_ALERT_REVIEWED',
      resourceType: 'MONITORING_ALERT',
      resourceId: alertId,
      details: { projectId: alert.project_id, ruleType: alert.rule_type, status: data.status, reviewNotes: data.reviewNotes },
    });

    return db.prepare('SELECT * FROM monitoring_alerts WHERE id = ?').get(alertId);
  }

  // =========================================================================
  // GOVERNOR CONSOLIDATED FIELD MONITORING SUMMARY
  // =========================================================================

  static getGovernorFieldMonitoringSummary(
    user: UserSession,
    filters: { docketId?: string; subCounty?: string; verificationStatus?: string } = {}
  ) {
    this.evaluateMonitoringAlerts({ notify: false, docketId: filters.docketId });

    const conds: string[] = ['1=1'];
    const params: any[] = [];
    if (filters.docketId && filters.docketId !== 'all') {
      conds.push('p.docket_id = ?');
      params.push(filters.docketId);
    }
    if (filters.subCounty && filters.subCounty !== 'all') {
      conds.push('p.sub_county = ?');
      params.push(filters.subCounty);
    }
    const projWhere = conds.join(' AND ');

    const mappedProjects = db
      .prepare(`
        SELECT p.id, p.project_code, p.title, p.docket_id, p.sub_county, p.ward,
               p.status, p.progress_percentage, p.verified_progress_percentage,
               p.latitude, p.longitude, p.location_source_type, p.location_accuracy_meters,
               p.location_captured_at, p.expected_end_date, p.budget_allocated, p.expenditure_to_date,
               d.name as docket_name, d.abbreviation as docket_abbreviation,
               (SELECT COUNT(*) FROM inspections i WHERE i.project_id = p.id) as inspection_count,
               (SELECT COUNT(*) FROM inspections i WHERE i.project_id = p.id AND i.verification_status IN ('awaiting_verification', 'evidence_requested')) as pending_inspections,
               (SELECT COUNT(*) FROM project_progress_updates u WHERE u.project_id = p.id AND u.verification_status IN ('submitted', 'awaiting_verification', 'evidence_requested')) as pending_progress,
               (SELECT COUNT(*) FROM project_photos ph WHERE ph.project_id = p.id AND ph.verification_status IN ('submitted', 'awaiting_verification', 'evidence_requested')) as pending_photos,
               (SELECT COUNT(*) FROM project_milestones m WHERE m.project_id = p.id AND m.status != 'completed' AND date(m.due_date) < date('now')) as overdue_milestones_count,
               (SELECT COUNT(*) FROM corrective_actions ca WHERE ca.project_id = p.id AND ca.status NOT IN ('resolved', 'closed', 'verified')) as unresolved_defects_count,
               (SELECT MAX(COALESCE(inspection_date, created_at)) FROM inspections i WHERE i.project_id = p.id) as last_inspection_at
        FROM projects p
        LEFT JOIN dockets d ON p.docket_id = d.id
        WHERE ${projWhere}
        ORDER BY datetime(p.updated_at) DESC
      `)
      .all(...params) as any[];

    const recentInspections = db
      .prepare(`
        SELECT i.*, p.project_code, p.title as project_title, p.sub_county, p.ward,
               d.name as docket_name, d.abbreviation as docket_abbreviation,
               u.full_name as inspector_name, u.role as inspector_role
        FROM inspections i
        JOIN projects p ON i.project_id = p.id
        LEFT JOIN dockets d ON p.docket_id = d.id
        LEFT JOIN users u ON i.inspector_user_id = u.id
        WHERE ${projWhere}
        ORDER BY datetime(i.created_at) DESC
        LIMIT 25
      `)
      .all(...params) as any[];

    const recentCheckins = db
      .prepare(`
        SELECT c.*, p.project_code, p.title as project_title, p.sub_county, p.ward,
               d.name as docket_name, d.abbreviation as docket_abbreviation
        FROM project_site_checkins c
        JOIN projects p ON c.project_id = p.id
        LEFT JOIN dockets d ON p.docket_id = d.id
        WHERE ${projWhere}
        ORDER BY datetime(c.server_received_at) DESC
        LIMIT 30
      `)
      .all(...params) as any[];

    const overdueMilestones = db
      .prepare(`
        SELECT m.*, p.project_code, p.title as project_title, p.sub_county, p.ward,
               d.name as docket_name, d.abbreviation as docket_abbreviation
        FROM project_milestones m
        JOIN projects p ON m.project_id = p.id
        LEFT JOIN dockets d ON p.docket_id = d.id
        WHERE ${projWhere} AND m.status != 'completed' AND date(m.due_date) < date('now')
        ORDER BY date(m.due_date) ASC
        LIMIT 25
      `)
      .all(...params) as any[];

    const unresolvedCorrectiveActions = db
      .prepare(`
        SELECT ca.*, p.project_code, p.title as project_title, p.sub_county, p.ward,
               d.name as docket_name, d.abbreviation as docket_abbreviation
        FROM corrective_actions ca
        JOIN projects p ON ca.project_id = p.id
        LEFT JOIN dockets d ON p.docket_id = d.id
        WHERE ${projWhere} AND ca.status NOT IN ('resolved', 'closed', 'verified')
        ORDER BY date(ca.due_date) ASC
        LIMIT 25
      `)
      .all(...params) as any[];

    const awaitingVerificationProjects = mappedProjects.filter(
      p => Number(p.pending_inspections || 0) + Number(p.pending_progress || 0) + Number(p.pending_photos || 0) > 0
    );

    const docketMap = new Map<string, any>();
    for (const p of mappedProjects) {
      const key = p.docket_id || 'unassigned';
      if (!docketMap.has(key)) {
        docketMap.set(key, {
          docketId: key,
          docketName: p.docket_name || key,
          docketAbbreviation: p.docket_abbreviation || key,
          totalProjects: 0,
          geolocatedProjects: 0,
          deviceGpsProjects: 0,
          awaitingVerificationCount: 0,
          overdueMilestonesCount: 0,
          unresolvedDefectsCount: 0,
          avgReportedPct: 0,
          avgVerifiedPct: 0,
          _sumRep: 0,
          _sumVer: 0,
        });
      }
      const entry = docketMap.get(key);
      entry.totalProjects += 1;
      if (p.latitude != null && p.longitude != null) entry.geolocatedProjects += 1;
      if (p.location_source_type === 'device_gps') entry.deviceGpsProjects += 1;
      entry.awaitingVerificationCount +=
        Number(p.pending_inspections || 0) + Number(p.pending_progress || 0) + Number(p.pending_photos || 0);
      entry.overdueMilestonesCount += Number(p.overdue_milestones_count || 0);
      entry.unresolvedDefectsCount += Number(p.unresolved_defects_count || 0);
      entry._sumRep += Number(p.progress_percentage || 0);
      entry._sumVer += Number(p.verified_progress_percentage ?? p.progress_percentage ?? 0);
    }

    const docketBreakdown = Array.from(docketMap.values()).map(d => ({
      docketId: d.docketId,
      docketName: d.docketName,
      docketAbbreviation: d.docketAbbreviation,
      totalProjects: d.totalProjects,
      geolocatedProjects: d.geolocatedProjects,
      deviceGpsProjects: d.deviceGpsProjects,
      awaitingVerificationCount: d.awaitingVerificationCount,
      overdueMilestonesCount: d.overdueMilestonesCount,
      unresolvedDefectsCount: d.unresolvedDefectsCount,
      avgReportedPct: d.totalProjects > 0 ? Math.round(d._sumRep / d.totalProjects) : 0,
      avgVerifiedPct: d.totalProjects > 0 ? Math.round(d._sumVer / d.totalProjects) : 0,
    }));

    const monitoringAlerts = this.getMonitoringAlerts(user, { docketId: filters.docketId });
    const rules = this.getMonitoringRules();

    const avgReportedProgress =
      mappedProjects.length > 0
        ? Math.round(mappedProjects.reduce((s, p) => s + Number(p.progress_percentage || 0), 0) / mappedProjects.length)
        : 0;
    const avgVerifiedProgress =
      mappedProjects.length > 0
        ? Math.round(
            mappedProjects.reduce((s, p) => s + Number(p.verified_progress_percentage ?? p.progress_percentage ?? 0), 0) /
              mappedProjects.length
          )
        : 0;

    return {
      generatedAt: new Date().toISOString(),
      rules,
      kpis: {
        totalProjects: mappedProjects.length,
        geolocatedProjects: mappedProjects.filter(p => p.latitude != null && p.longitude != null).length,
        deviceGpsProjects: mappedProjects.filter(p => p.location_source_type === 'device_gps').length,
        manualLocationProjects: mappedProjects.filter(p => p.latitude != null && p.location_source_type === 'manual_entry').length,
        recentInspectionsCount: recentInspections.length,
        projectsAwaitingVerificationCount: awaitingVerificationProjects.length,
        pendingSubmissionsCount: awaitingVerificationProjects.reduce(
          (s, p) => s + Number(p.pending_inspections || 0) + Number(p.pending_progress || 0) + Number(p.pending_photos || 0),
          0
        ),
        overdueMilestonesCount: overdueMilestones.length,
        unresolvedDefectsCount: unresolvedCorrectiveActions.length,
        recentCheckinsCount: recentCheckins.length,
        verifiedOnSiteCheckinsCount: recentCheckins.filter(c => c.verification_status === 'Verified On-Site').length,
        outsideOrFlaggedCheckinsCount: recentCheckins.filter(c => c.verification_status !== 'Verified On-Site').length,
        avgReportedProgress,
        avgVerifiedProgress,
        progressVerificationGapPct: Math.abs(avgReportedProgress - avgVerifiedProgress),
        openMonitoringAlertsCount: monitoringAlerts.length,
      },
      docketBreakdown,
      awaitingVerificationProjects,
      recentInspections,
      recentCheckins,
      overdueMilestones,
      unresolvedCorrectiveActions,
      monitoringAlerts,
      mappedProjects: mappedProjects.filter(p => p.latitude != null && p.longitude != null),
    };
  }
}
