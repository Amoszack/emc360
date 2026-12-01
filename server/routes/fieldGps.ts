import { Router } from 'express';
import crypto from 'node:crypto';
import { db } from '../db';
import {
  authenticate,
  AuthenticatedRequest,
  logAudit,
  enforceDocketScope,
  resolveScopedDocketId,
  isDocketIsolatedUser,
  isProjectAssignedUser,
  getAssignedProjectIdsForUser,
  enforceProjectAssignmentScope,
} from '../auth';
import {
  FieldGpsService,
  evaluateSiteGeofence,
  type LocationSourceType,
} from '../services/FieldGpsService';
import { CountyEventService } from '../services/CountyEventService';
import { ProjectTrackingService } from '../services/ProjectTrackingService';

export const fieldGpsRouter = Router();

const FIELD_VERIFIER_ROLES = [
  'engineer',
  'cecm',
  'chief_officer',
  'governor',
  'deputy_governor',
  'sys_admin',
];

const ASSIGNMENT_CREATOR_ROLES = [
  'sys_admin',
  'governor',
  'deputy_governor',
  'cecm',
  'chief_officer',
  'docket_admin',
  'project_manager',
  'engineer',
];

function isValidEmcCoords(lat: number, lng: number): boolean {
  return (
    !Number.isNaN(lat) &&
    !Number.isNaN(lng) &&
    lat >= 0.15 &&
    lat <= 1.45 &&
    lng >= 35.20 &&
    lng <= 35.85
  );
}

// =========================================================================
// 1. LIVE OFFICER MONITORING & MAP TELEMETRY FEED
// =========================================================================

fieldGpsRouter.get('/field-gps/live-officers', authenticate, (req: AuthenticatedRequest, res) => {
  try {
    const { docketId, projectId, freshness } = req.query as {
      docketId?: string;
      projectId?: string;
      freshness?: string;
    };

    const scoped = resolveScopedDocketId(req, res, docketId, 'FIELD_GPS_MONITOR');
    if (!scoped.ok) return;

    if (projectId && projectId !== 'all') {
      if (!enforceProjectAssignmentScope(req, res, projectId, 'FIELD_GPS_PROJECT', projectId)) {
        return;
      }
    }

    const result = FieldGpsService.getAuthorizedOfficerMonitorRows(req.user!, {
      docketId: scoped.docketId || docketId,
      projectId,
      freshness,
    });

    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to load live field officer telemetry.' });
  }
});

fieldGpsRouter.get('/field-gps/team-roster', authenticate, (req: AuthenticatedRequest, res) => {
  try {
    const allowed = new Set([...ASSIGNMENT_CREATOR_ROLES, ...FIELD_VERIFIER_ROLES, 'auditor']);
    if (!req.user || !allowed.has(req.user.role)) {
      return res.status(403).json({ error: 'Access Denied: Insufficient authority to inspect field team roster.' });
    }
    const docketId = req.query.docketId as string | undefined;
    const roster = FieldGpsService.getFieldTeamRoster(req.user, docketId);
    res.json(roster);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to load field team roster.' });
  }
});

fieldGpsRouter.get('/field-gps/live-map-feed', authenticate, (req: AuthenticatedRequest, res) => {
  try {
    const { docketId, projectId } = req.query as { docketId?: string; projectId?: string };
    const scoped = resolveScopedDocketId(req, res, docketId, 'FIELD_GPS_MAP_FEED');
    if (!scoped.ok) return;

    const monitor = FieldGpsService.getAuthorizedOfficerMonitorRows(req.user!, {
      docketId: scoped.docketId || docketId,
      projectId,
    });

    // Summarize project verification status for map symbology
    const projConds: string[] = ['p.latitude IS NOT NULL', 'p.longitude IS NOT NULL'];
    const projParams: any[] = [];
    if (scoped.docketId) {
      projConds.push('p.docket_id = ?');
      projParams.push(scoped.docketId);
    }
    if (isProjectAssignedUser(req.user)) {
      const assignedIds = getAssignedProjectIdsForUser(req.user!.id);
      if (assignedIds.length === 0) {
        return res.json({
          generatedAt: monitor.generatedAt,
          summary: monitor.summary,
          officers: monitor.officers,
          projectVerificationBadges: [],
        });
      }
      projConds.push(`p.id IN (${assignedIds.map(() => '?').join(', ')})`);
      projParams.push(...assignedIds);
    }

    const projectBadges = db
      .prepare(`
        SELECT p.id, p.project_code, p.status, p.geofence_radius_meters, p.required_gps_accuracy_meters,
               (SELECT COUNT(*) FROM inspections i WHERE i.project_id = p.id AND i.verification_status = 'verified') as verified_inspections,
               (SELECT COUNT(*) FROM inspections i WHERE i.project_id = p.id AND i.verification_status IN ('awaiting_verification', 'evidence_requested')) as pending_inspections,
               (SELECT COUNT(*) FROM project_progress_updates u WHERE u.project_id = p.id AND u.verification_status IN ('submitted', 'awaiting_verification', 'evidence_requested')) as pending_progress,
               (SELECT COUNT(*) FROM project_photos ph WHERE ph.project_id = p.id AND ph.verification_status IN ('submitted', 'awaiting_verification', 'evidence_requested')) as pending_photos
        FROM projects p
        WHERE ${projConds.join(' AND ')}
      `)
      .all(...projParams);

    res.json({
      generatedAt: monitor.generatedAt,
      summary: monitor.summary,
      officers: monitor.officers,
      projectVerificationBadges: projectBadges,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to load live GIS feed.' });
  }
});

// =========================================================================
// 2. GEOFENCE & GPS ACCURACY POLICY CONFIGURATION
// =========================================================================

fieldGpsRouter.get('/field-gps/geofence-config', authenticate, (req: AuthenticatedRequest, res) => {
  try {
    const projectId = req.query.projectId as string | undefined;
    if (projectId && projectId !== 'all') {
      if (!enforceProjectAssignmentScope(req, res, projectId, 'GEOFENCE_CONFIG', projectId)) return;
      const cfg = FieldGpsService.getEffectiveGeofenceConfig(projectId);
      return res.json({ effective: cfg });
    }

    const countyDefault = FieldGpsService.getEffectiveGeofenceConfig();
    const docketConfigs = isDocketIsolatedUser(req.user) && req.user?.docket_id
      ? db.prepare("SELECT * FROM geofence_configurations WHERE scope_type = 'docket' AND scope_id = ?").all(req.user.docket_id)
      : db.prepare("SELECT * FROM geofence_configurations WHERE scope_type = 'docket'").all();

    res.json({ countyDefault, docketConfigs });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to read geofence configuration.' });
  }
});

fieldGpsRouter.put('/field-gps/geofence-config/:projectId', authenticate, (req: AuthenticatedRequest, res) => {
  try {
    if (!req.user || !FIELD_VERIFIER_ROLES.includes(req.user.role)) {
      return res.status(403).json({
        error: 'Access Denied: Only Engineers, CECMs, Chief Officers, or County Administrators may modify geofence tolerances.',
      });
    }

    const { projectId } = req.params;
    const project = db.prepare('SELECT id, docket_id, title, project_code FROM projects WHERE id = ?').get(projectId) as any;
    if (!project) {
      return res.status(404).json({ error: 'Project not found.' });
    }

    if (!enforceProjectAssignmentScope(req, res, projectId, 'GEOFENCE_CONFIG_UPDATE', projectId)) return;

    const {
      geofenceRadiusMeters,
      requiredAccuracyMeters,
      staleAfterSeconds,
      offlineAfterSeconds,
    } = req.body;

    const radius = Math.max(25, Math.min(25000, Number(geofenceRadiusMeters) || 150));
    const accuracy = Math.max(5, Math.min(500, Number(requiredAccuracyMeters) || 50));
    const staleSec = Math.max(30, Math.min(3600, Number(staleAfterSeconds) || 180));
    const offlineSec = Math.max(staleSec + 60, Math.min(7200, Number(offlineAfterSeconds) || 600));
    const now = new Date().toISOString();

    db.prepare(`
      UPDATE projects
      SET geofence_radius_meters = ?, required_gps_accuracy_meters = ?, updated_at = ?
      WHERE id = ?
    `).run(radius, accuracy, now, projectId);

    const cfgId = `gfc-proj-${projectId}`;
    db.prepare(`
      INSERT INTO geofence_configurations (
        id, scope_type, scope_id, geofence_radius_meters, corridor_radius_meters,
        required_accuracy_meters, stale_after_seconds, offline_after_seconds,
        updated_by_id, updated_by_name, updated_at
      ) VALUES (?, 'project', ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(scope_type, scope_id) DO UPDATE SET
        geofence_radius_meters = excluded.geofence_radius_meters,
        corridor_radius_meters = excluded.corridor_radius_meters,
        required_accuracy_meters = excluded.required_accuracy_meters,
        stale_after_seconds = excluded.stale_after_seconds,
        offline_after_seconds = excluded.offline_after_seconds,
        updated_by_id = excluded.updated_by_id,
        updated_by_name = excluded.updated_by_name,
        updated_at = excluded.updated_at
    `).run(
      cfgId,
      projectId,
      radius,
      Math.max(radius, 500),
      accuracy,
      staleSec,
      offlineSec,
      req.user.id,
      req.user.full_name,
      now
    );

    logAudit({
      userId: req.user.id,
      userName: req.user.full_name,
      userRole: req.user.role,
      action: 'PROJECT_GEOFENCE_CONFIGURED',
      resourceType: 'GEOFENCE_CONFIG',
      resourceId: projectId,
      ipAddress: req.ip,
      details: {
        projectId,
        projectCode: project.project_code,
        geofenceRadiusMeters: radius,
        requiredAccuracyMeters: accuracy,
        staleAfterSeconds: staleSec,
        offlineAfterSeconds: offlineSec,
      },
    });

    res.json({
      message: `Geofence verification settings updated for ${project.project_code}.`,
      config: FieldGpsService.getEffectiveGeofenceConfig(projectId, project.docket_id),
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to update geofence configuration.' });
  }
});

// =========================================================================
// 3. FIELD ASSIGNMENTS (OFFICER <-> PROJECT WORK SCOPING)
// =========================================================================

fieldGpsRouter.get('/field-gps/assignments', authenticate, (req: AuthenticatedRequest, res) => {
  try {
    const { projectId, docketId, status, officerUserId } = req.query as {
      projectId?: string;
      docketId?: string;
      status?: string;
      officerUserId?: string;
    };

    const scoped = resolveScopedDocketId(req, res, docketId, 'FIELD_ASSIGNMENT');
    if (!scoped.ok) return;

    const conds: string[] = ['1=1'];
    const params: any[] = [];

    if (['field_officer', 'field_inspector'].includes(req.user!.role)) {
      conds.push('fa.officer_user_id = ?');
      params.push(req.user!.id);
    } else if (req.user!.role === 'engineer') {
      const assignedIds = getAssignedProjectIdsForUser(req.user!.id);
      if (assignedIds.length > 0) {
        conds.push(`(fa.engineer_user_id = ? OR fa.officer_user_id = ? OR fa.project_id IN (${assignedIds.map(() => '?').join(', ')}))`);
        params.push(req.user!.id, req.user!.id, ...assignedIds);
      } else {
        conds.push('(fa.engineer_user_id = ? OR fa.officer_user_id = ?)');
        params.push(req.user!.id, req.user!.id);
      }
    }

    if (scoped.docketId) {
      conds.push('fa.docket_id = ?');
      params.push(scoped.docketId);
    }
    if (projectId && projectId !== 'all') {
      if (!enforceProjectAssignmentScope(req, res, projectId, 'FIELD_ASSIGNMENT', projectId)) return;
      conds.push('fa.project_id = ?');
      params.push(projectId);
    }
    if (officerUserId && officerUserId !== 'all') {
      conds.push('fa.officer_user_id = ?');
      params.push(officerUserId);
    }
    if (status && status !== 'all') {
      conds.push('fa.status = ?');
      params.push(status);
    }

    const rows = db
      .prepare(`
        SELECT fa.*,
               p.project_code, p.title as project_title, p.sub_county, p.ward,
               p.latitude as project_lat, p.longitude as project_lng,
               p.status as project_status, p.progress_percentage, p.verified_progress_percentage,
               d.name as docket_name, d.abbreviation as docket_abbreviation,
               off.full_name as officer_name, off.role as officer_role, off.designation as officer_designation,
               eng.full_name as engineer_name
        FROM field_assignments fa
        JOIN projects p ON fa.project_id = p.id
        LEFT JOIN dockets d ON fa.docket_id = d.id
        LEFT JOIN users off ON fa.officer_user_id = off.id
        LEFT JOIN users eng ON fa.engineer_user_id = eng.id
        WHERE ${conds.join(' AND ')}
        ORDER BY CASE fa.status WHEN 'active' THEN 1 WHEN 'assigned' THEN 2 WHEN 'paused' THEN 3 ELSE 4 END, datetime(fa.updated_at) DESC
      `)
      .all(...params);

    res.json(rows);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to load field assignments.' });
  }
});

fieldGpsRouter.post('/field-gps/assignments', authenticate, (req: AuthenticatedRequest, res) => {
  try {
    if (!req.user || !ASSIGNMENT_CREATOR_ROLES.includes(req.user.role)) {
      return res.status(403).json({
        error: 'Access Denied: Insufficient authority to create field assignments.',
      });
    }

    const {
      projectId,
      officerUserId,
      engineerUserId,
      assignmentTitle,
      assignmentNotes,
      geofenceRadiusMeters,
      requiredAccuracyMeters,
      scheduledDate,
    } = req.body;

    if (!projectId || !officerUserId || !assignmentTitle?.trim()) {
      return res.status(400).json({ error: 'projectId, officerUserId, and assignmentTitle are required.' });
    }

    const project = db.prepare('SELECT id, docket_id, project_code, title, geofence_radius_meters, required_gps_accuracy_meters FROM projects WHERE id = ?').get(projectId) as any;
    if (!project) return res.status(404).json({ error: 'Project not found.' });

    if (!enforceProjectAssignmentScope(req, res, projectId, 'FIELD_ASSIGNMENT_CREATE', projectId)) return;

    const officer = db.prepare('SELECT id, full_name, role, docket_id FROM users WHERE id = ? AND is_active = 1').get(officerUserId) as any;
    if (!officer) return res.status(404).json({ error: 'Target field officer not found or inactive.' });

    if (officer.docket_id && officer.docket_id !== project.docket_id && !['governor', 'deputy_governor', 'sys_admin'].includes(req.user.role)) {
      return res.status(403).json({ error: 'Cross-docket officer assignment is prohibited.' });
    }

    const effectiveEngineerId = engineerUserId || (req.user.role === 'engineer' ? req.user.id : null);
    const id = `fa-${crypto.randomUUID().slice(0, 10)}`;
    const code = `FA-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const now = new Date().toISOString();
    const radius = Math.max(25, Number(geofenceRadiusMeters) || Number(project.geofence_radius_meters) || 150);
    const reqAcc = Math.max(5, Number(requiredAccuracyMeters) || Number(project.required_gps_accuracy_meters) || 50);

    db.prepare(`
      INSERT INTO field_assignments (
        id, assignment_code, project_id, docket_id, officer_user_id, engineer_user_id,
        assignment_title, assignment_notes, geofence_radius_meters, required_accuracy_meters,
        status, scheduled_date, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'assigned', ?, ?, ?, ?)
    `).run(
      id,
      code,
      projectId,
      project.docket_id,
      officerUserId,
      effectiveEngineerId,
      assignmentTitle.trim(),
      assignmentNotes?.trim() || null,
      radius,
      reqAcc,
      scheduledDate || now.slice(0, 10),
      req.user.id,
      now,
      now
    );

    // Mirror assignment into project_assignments so RBAC & SSE scoping stays unified
    db.prepare(`
      INSERT OR IGNORE INTO project_assignments (id, project_id, user_id, assignment_role, assigned_by)
      VALUES (?, ?, ?, 'field_officer', ?)
    `).run(`pa-${crypto.randomUUID().slice(0, 10)}`, projectId, officerUserId, req.user.id);

    if (effectiveEngineerId) {
      db.prepare(`
        INSERT OR IGNORE INTO project_assignments (id, project_id, user_id, assignment_role, assigned_by)
        VALUES (?, ?, ?, 'engineer', ?)
      `).run(`pa-${crypto.randomUUID().slice(0, 10)}`, projectId, effectiveEngineerId, req.user.id);
    }

    CountyEventService.recordEvent({
      eventType: 'field_assignment_created',
      actingUser: {
        id: req.user.id,
        fullName: req.user.full_name,
        role: req.user.role,
      },
      docketId: project.docket_id,
      relatedRecordId: projectId,
      relatedRecordType: 'project',
      summary: `Field assignment ${code} issued to ${officer.full_name} for ${project.title} (${project.project_code}).`,
      details: { assignmentId: id, assignmentCode: code, assignedOfficerId: officerUserId, projectId },
      severity: 'info',
    });

    logAudit({
      userId: req.user.id,
      userName: req.user.full_name,
      userRole: req.user.role,
      action: 'FIELD_ASSIGNMENT_CREATED',
      resourceType: 'FIELD_ASSIGNMENT',
      resourceId: id,
      ipAddress: req.ip,
      details: { projectId, officerUserId, engineerUserId: effectiveEngineerId, assignmentTitle },
    });

    const created = db.prepare('SELECT * FROM field_assignments WHERE id = ?').get(id);
    res.status(201).json({ message: 'Field assignment created.', assignment: created });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to create field assignment.' });
  }
});

fieldGpsRouter.patch('/field-gps/assignments/:id/status', authenticate, (req: AuthenticatedRequest, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    const allowedStatuses = ['assigned', 'active', 'paused', 'completed', 'cancelled'];
    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({ error: 'Invalid field assignment status.' });
    }

    const assignment = db.prepare('SELECT * FROM field_assignments WHERE id = ?').get(id) as any;
    if (!assignment) return res.status(404).json({ error: 'Field assignment not found.' });

    const isOwner = assignment.officer_user_id === req.user!.id || assignment.engineer_user_id === req.user!.id;
    const isSupervisor = FIELD_VERIFIER_ROLES.includes(req.user!.role);
    if (!isOwner && !isSupervisor) {
      return res.status(403).json({ error: 'Access Denied: You cannot modify this field assignment.' });
    }
    if (!enforceDocketScope(req, res, assignment.docket_id, 'FIELD_ASSIGNMENT_STATUS', id)) return;

    const now = new Date().toISOString();
    const startedAt = status === 'active' && !assignment.started_at ? now : assignment.started_at;
    const endedAt = ['completed', 'cancelled'].includes(status) ? now : assignment.ended_at;

    db.prepare(`
      UPDATE field_assignments
      SET status = ?, started_at = ?, ended_at = ?, updated_at = ?
      WHERE id = ?
    `).run(status, startedAt, endedAt, now, id);

    // If officer ends or completes assignment, stop any active location sharing session for this assignment
    if (['completed', 'cancelled'].includes(status)) {
      const openSession = db
        .prepare("SELECT id FROM location_sharing_sessions WHERE assignment_id = ? AND user_id = ? AND status = 'active'")
        .get(id, assignment.officer_user_id) as any;
      if (openSession) {
        FieldGpsService.stopLocationSession({
          user: req.user!,
          sessionId: openSession.id,
          reason: `Field assignment ${status}`,
          ipAddress: req.ip,
        });
      }
    }

    logAudit({
      userId: req.user!.id,
      userName: req.user!.full_name,
      userRole: req.user!.role,
      action: 'FIELD_ASSIGNMENT_STATUS_UPDATED',
      resourceType: 'FIELD_ASSIGNMENT',
      resourceId: id,
      ipAddress: req.ip,
      details: { previousStatus: assignment.status, newStatus: status },
    });

    res.json({
      message: `Field assignment marked as ${status}.`,
      assignment: db.prepare('SELECT * FROM field_assignments WHERE id = ?').get(id),
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to update assignment status.' });
  }
});

// =========================================================================
// 4. CONSENT-BASED LOCATION SHARING SESSIONS & TELEMETRY PINGS
// =========================================================================

fieldGpsRouter.get('/field-gps/sessions/active', authenticate, (req: AuthenticatedRequest, res) => {
  try {
    const session = db
      .prepare(`
        SELECT * FROM location_sharing_sessions
        WHERE user_id = ?
        ORDER BY datetime(started_at) DESC, datetime(created_at) DESC
        LIMIT 1
      `)
      .get(req.user!.id) as any;

    const recentPoints = db
      .prepare(`
        SELECT * FROM field_officer_locations
        WHERE user_id = ?
        ORDER BY datetime(server_received_at) DESC
        LIMIT 25
      `)
      .all(req.user!.id);

    res.json({ session: session || null, recentPoints });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to inspect active sharing session.' });
  }
});

fieldGpsRouter.post('/field-gps/sessions/start', authenticate, (req: AuthenticatedRequest, res) => {
  try {
    const { projectId, assignmentId, consentGranted, consentStatement, deviceInfo } = req.body;
    if (!consentGranted) {
      return res.status(400).json({
        error: 'Explicit user consent is required before activating live work-assignment location sharing.',
      });
    }

    if (projectId) {
      if (!enforceProjectAssignmentScope(req, res, projectId, 'LOCATION_SESSION_START', projectId)) return;
    }

    const session = FieldGpsService.startLocationSession({
      user: req.user!,
      projectId: projectId || null,
      assignmentId: assignmentId || null,
      consentGranted: true,
      consentStatement,
      deviceInfo,
      ipAddress: req.ip,
    });

    res.status(201).json({
      message: 'Live work-assignment location sharing started with explicit consent.',
      session,
    });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to start location sharing session.' });
  }
});

fieldGpsRouter.post('/field-gps/sessions/:id/stop', authenticate, (req: AuthenticatedRequest, res) => {
  try {
    const result = FieldGpsService.stopLocationSession({
      user: req.user!,
      sessionId: req.params.id,
      reason: req.body?.reason,
      ipAddress: req.ip,
    });
    res.json({ message: 'Live location sharing stopped.', ...result });
  } catch (err: any) {
    const status = err.message?.includes('Only the session owner') ? 403 : 400;
    res.status(status).json({ error: err.message || 'Failed to stop location sharing session.' });
  }
});

fieldGpsRouter.post('/field-gps/sessions/permission-denied', authenticate, (req: AuthenticatedRequest, res) => {
  try {
    const { sessionId, projectId, assignmentId, errorMessage } = req.body;
    const result = FieldGpsService.recordPermissionDenied({
      user: req.user!,
      sessionId,
      projectId,
      assignmentId,
      errorMessage,
      ipAddress: req.ip,
    });
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to record geolocation permission status.' });
  }
});

fieldGpsRouter.post('/field-gps/locations/ping', authenticate, (req: AuthenticatedRequest, res) => {
  try {
    const {
      sessionId,
      latitude,
      longitude,
      accuracyMeters,
      altitudeMeters,
      heading,
      speedMps,
      deviceCapturedAt,
      isOfflineCapture,
      projectId,
      assignmentId,
    } = req.body;

    if (!sessionId || latitude === undefined || longitude === undefined) {
      return res.status(400).json({ error: 'sessionId, latitude, and longitude are required.' });
    }

    const latNum = Number(latitude);
    const lngNum = Number(longitude);
    if (!isValidEmcCoords(latNum, lngNum)) {
      return res.status(400).json({
        error: 'Submitted GPS coordinates fall outside Elgeyo-Marakwet County operational bounds (0.15..1.45°N, 35.20..35.85°E).',
      });
    }

    const snapshot = FieldGpsService.recordLocationPing({
      user: req.user!,
      sessionId,
      latitude: latNum,
      longitude: lngNum,
      accuracyMeters: accuracyMeters !== undefined && accuracyMeters !== null ? Number(accuracyMeters) : null,
      altitudeMeters: altitudeMeters !== undefined && altitudeMeters !== null ? Number(altitudeMeters) : null,
      heading: heading !== undefined && heading !== null ? Number(heading) : null,
      speedMps: speedMps !== undefined && speedMps !== null ? Number(speedMps) : null,
      deviceCapturedAt: deviceCapturedAt || new Date().toISOString(),
      isOfflineCapture: Boolean(isOfflineCapture),
      projectId: projectId || null,
      assignmentId: assignmentId || null,
    });

    res.status(201).json({ message: 'Location telemetry recorded.', snapshot });
  } catch (err: any) {
    const status = err.message?.includes('only publish GPS') ? 403 : 400;
    res.status(status).json({ error: err.message || 'Failed to record location ping.' });
  }
});

// =========================================================================
// 5. PROJECT SITE VERIFICATION PANEL & ENGINEER APPROVAL WORKFLOW
// =========================================================================

fieldGpsRouter.get('/field-gps/projects/:projectId/verification-panel', authenticate, (req: AuthenticatedRequest, res) => {
  try {
    const { projectId } = req.params;
    const project = db
      .prepare(`
        SELECT p.*, d.name as docket_name, d.abbreviation as docket_abbreviation,
               eng.full_name as assigned_engineer_name,
               off.full_name as assigned_field_officer_name
        FROM projects p
        LEFT JOIN dockets d ON p.docket_id = d.id
        LEFT JOIN users eng ON p.assigned_engineer_id = eng.id
        LEFT JOIN users off ON p.assigned_field_officer_id = off.id
        WHERE p.id = ?
      `)
      .get(projectId) as any;

    if (!project) return res.status(404).json({ error: 'Project not found.' });
    if (!enforceProjectAssignmentScope(req, res, projectId, 'SITE_VERIFICATION_PANEL', projectId)) return;

    const geofenceConfig = FieldGpsService.getEffectiveGeofenceConfig(projectId, project.docket_id);
    const liveMonitor = FieldGpsService.getAuthorizedOfficerMonitorRows(req.user!, { projectId });

    const inspections = db
      .prepare(`
        SELECT i.*, u.full_name as inspector_name, u.role as inspector_role
        FROM inspections i
        LEFT JOIN users u ON i.inspector_user_id = u.id
        WHERE i.project_id = ?
        ORDER BY datetime(i.created_at) DESC
      `)
      .all(projectId);

    const progressUpdates = db
      .prepare(`
        SELECT u.*, m.title as milestone_title
        FROM project_progress_updates u
        LEFT JOIN project_milestones m ON u.milestone_id = m.id
        WHERE u.project_id = ?
        ORDER BY datetime(u.created_at) DESC
      `)
      .all(projectId)
      .map((u: any) => ({
        ...u,
        evidence_urls: (() => {
          try {
            return JSON.parse(u.evidence_urls || '[]');
          } catch {
            return [];
          }
        })(),
      }));

    const photos = db
      .prepare(`
        SELECT * FROM project_photos
        WHERE project_id = ?
        ORDER BY datetime(captured_at) DESC, datetime(created_at) DESC
      `)
      .all(projectId);

    const correctiveActions = db
      .prepare(`
        SELECT ca.*, u.full_name as assigned_to_name
        FROM corrective_actions ca
        LEFT JOIN users u ON ca.assigned_to_user_id = u.id
        WHERE ca.project_id = ?
        ORDER BY datetime(ca.created_at) DESC
      `)
      .all(projectId);

    const assignments = db
      .prepare(`
        SELECT fa.*, u.full_name as officer_name, u.role as officer_role
        FROM field_assignments fa
        LEFT JOIN users u ON fa.officer_user_id = u.id
        WHERE fa.project_id = ?
        ORDER BY datetime(fa.updated_at) DESC
      `)
      .all(projectId);

    const milestones = db
      .prepare(`
        SELECT * FROM project_milestones
        WHERE project_id = ?
        ORDER BY due_date ASC
      `)
      .all(projectId);

    const recentCheckins = db
      .prepare(`
        SELECT * FROM project_site_checkins
        WHERE project_id = ?
        ORDER BY datetime(server_received_at) DESC
        LIMIT 30
      `)
      .all(projectId);

    res.json({
      project,
      geofenceConfig,
      officersOnProject: liveMonitor.officers,
      inspections,
      progressUpdates,
      photos,
      correctiveActions,
      assignments,
      milestones,
      recentCheckins,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to load site verification panel.' });
  }
});

fieldGpsRouter.post('/field-gps/submissions/:submissionType/:id/verify', authenticate, (req: AuthenticatedRequest, res) => {
  try {
    if (!req.user || !FIELD_VERIFIER_ROLES.includes(req.user.role)) {
      return res.status(403).json({
        error: 'Access Denied: Only authorized Engineers, CECMs, Chief Officers, or Executive Supervisors may verify field submissions.',
      });
    }

    const { submissionType, id } = req.params;
    const {
      decision,
      notes,
      engineerObservations,
      createCorrectiveAction,
      defectFinding,
      actionRequired,
      correctiveDueDate,
      assignedToUserId,
    } = req.body;
    if (!['verified', 'rejected', 'evidence_requested'].includes(decision)) {
      return res.status(400).json({
        error: 'Decision must be "verified", "rejected", or "evidence_requested".',
      });
    }

    if (['rejected', 'evidence_requested'].includes(decision) && (!notes || !String(notes).trim())) {
      return res.status(400).json({
        error: 'Verification notes explaining the rejection or requested evidence are required.',
      });
    }

    const now = new Date().toISOString();
    let projectId = '';
    let linkedInspectionId: string | null = null;
    let defaultAssigneeId = req.user.id;

    if (submissionType === 'inspection') {
      const insp = db.prepare('SELECT * FROM inspections WHERE id = ?').get(id) as any;
      if (!insp) return res.status(404).json({ error: 'Inspection record not found.' });
      projectId = insp.project_id;
      linkedInspectionId = insp.id;
      defaultAssigneeId = insp.inspector_user_id || req.user.id;
      if (!enforceProjectAssignmentScope(req, res, projectId, 'INSPECTION_VERIFY', id)) return;

      db.prepare(`
        UPDATE inspections
        SET verification_status = ?,
            verified_by_id = ?,
            verified_by_name = ?,
            verified_at = ?,
            verification_notes = ?,
            engineer_observations = COALESCE(?, engineer_observations),
            engineer_signoff_by_id = ?,
            engineer_signoff_name = ?,
            engineer_signoff_at = ?
        WHERE id = ?
      `).run(
        decision,
        req.user.id,
        req.user.full_name,
        now,
        notes?.trim() || null,
        engineerObservations?.trim() || notes?.trim() || null,
        req.user.id,
        req.user.full_name,
        now,
        id
      );
    } else if (submissionType === 'progress') {
      const upd = db.prepare('SELECT * FROM project_progress_updates WHERE id = ?').get(id) as any;
      if (!upd) return res.status(404).json({ error: 'Progress update record not found.' });
      projectId = upd.project_id;
      defaultAssigneeId = upd.reported_by_id || req.user.id;
      if (!enforceProjectAssignmentScope(req, res, projectId, 'PROGRESS_VERIFY', id)) return;

      db.prepare(`
        UPDATE project_progress_updates
        SET verification_status = ?, verified_by_id = ?, verified_by_name = ?, verified_at = ?, verification_notes = ?
        WHERE id = ?
      `).run(decision, req.user.id, req.user.full_name, now, notes?.trim() || null, id);

      if (decision === 'verified') {
        // Update verified progress percentage ONLY — NEVER auto-complete the project!
        db.prepare(`
          UPDATE projects
          SET verified_progress_percentage = ?, progress_percentage = ?, updated_at = ?
          WHERE id = ?
        `).run(Number(upd.progress_percentage) || 0, Number(upd.progress_percentage) || 0, now, projectId);
      } else if (decision === 'rejected') {
        const projRow = db.prepare('SELECT verified_progress_percentage FROM projects WHERE id = ?').get(projectId) as any;
        db.prepare(`
          UPDATE projects SET progress_percentage = ?, updated_at = ? WHERE id = ?
        `).run(Number(projRow?.verified_progress_percentage) || 0, now, projectId);
      }
    } else if (submissionType === 'photo') {
      const photo = db.prepare('SELECT * FROM project_photos WHERE id = ?').get(id) as any;
      if (!photo) return res.status(404).json({ error: 'Project photograph not found.' });
      projectId = photo.project_id;
      defaultAssigneeId = photo.submitted_by_id || req.user.id;
      if (!enforceProjectAssignmentScope(req, res, projectId, 'PHOTO_VERIFY', id)) return;

      const approvalStatus = decision === 'verified' ? 'approved' : decision === 'rejected' ? 'rejected' : 'pending_review';
      db.prepare(`
        UPDATE project_photos
        SET verification_status = ?, approval_status = ?, reviewed_by = ?, verified_by_id = ?, reviewed_at = ?
        WHERE id = ?
      `).run(decision, approvalStatus, req.user.full_name, req.user.id, now, id);
    } else if (submissionType === 'milestone') {
      const ms = db.prepare('SELECT * FROM project_milestones WHERE id = ?').get(id) as any;
      if (!ms) return res.status(404).json({ error: 'Project milestone not found.' });
      projectId = ms.project_id;
      if (!enforceProjectAssignmentScope(req, res, projectId, 'MILESTONE_VERIFY', id)) return;

      const nextStatus = decision === 'verified' ? 'completed' : decision === 'rejected' ? 'in_progress' : ms.status;
      db.prepare(`
        UPDATE project_milestones
        SET status = ?,
            completion_date = ?,
            verification_status = ?,
            verified_by_id = ?,
            verified_by_name = ?,
            verified_at = ?,
            verification_notes = ?
        WHERE id = ?
      `).run(
        nextStatus,
        decision === 'verified' ? ms.completion_date || now.slice(0, 10) : null,
        decision,
        req.user.id,
        req.user.full_name,
        now,
        notes?.trim() || null,
        id
      );

      // Recalculate project verified progress from verified completed milestones (never auto-completes project)
      const allMs = db.prepare('SELECT * FROM project_milestones WHERE project_id = ?').all(projectId) as any[];
      const totalWeight = allMs.reduce((s, m) => s + (Number(m.weight_percentage) || 1), 0);
      const verifiedWeight = allMs
        .filter(m => m.status === 'completed' && m.verification_status === 'verified')
        .reduce((s, m) => s + (Number(m.weight_percentage) || 1), 0);
      const verifiedPct = totalWeight > 0 ? Math.min(100, Math.round((verifiedWeight / totalWeight) * 100)) : 0;

      db.prepare(`
        UPDATE projects
        SET verified_progress_percentage = ?, progress_percentage = MAX(progress_percentage, ?), updated_at = ?
        WHERE id = ?
      `).run(verifiedPct, verifiedPct, now, projectId);
    } else {
      return res.status(400).json({ error: 'submissionType must be inspection, progress, photo, or milestone.' });
    }

    const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(projectId) as any;
    let createdCorrectiveActionId: string | null = null;

    const caObj =
      createCorrectiveAction && typeof createCorrectiveAction === 'object'
        ? createCorrectiveAction
        : null;
    const effectiveFinding = caObj?.finding ?? defectFinding;
    const effectiveActionRequired = caObj?.actionRequired ?? actionRequired;
    const effectiveDueDate = caObj?.dueDate ?? correctiveDueDate;
    const effectiveAssignee = caObj?.assignedToUserId ?? assignedToUserId;

    if (project && createCorrectiveAction && effectiveFinding && String(effectiveFinding).trim()) {
      const caId = `ca-${crypto.randomUUID().slice(0, 10)}`;
      let inspRefId = linkedInspectionId;
      if (!inspRefId) {
        const latestInsp = db
          .prepare('SELECT id FROM inspections WHERE project_id = ? ORDER BY datetime(created_at) DESC LIMIT 1')
          .get(projectId) as any;
        inspRefId = latestInsp?.id || null;
      }
      // corrective_actions references inspections(id); create a verification audit inspection stub only if none exists
      if (!inspRefId) {
        inspRefId = crypto.randomUUID();
        db.prepare(`
          INSERT INTO inspections (
            id, project_id, inspector_user_id, inspection_date, workmanship_rating,
            recommendation, status, verification_status, verified_by_id, verified_by_name, verified_at
          ) VALUES (?, ?, ?, ?, 2, ?, 'conditional', 'verified', ?, ?, ?)
        `).run(
          inspRefId,
          projectId,
          req.user.id,
          now.slice(0, 10),
          String(effectiveActionRequired || effectiveFinding).trim(),
          req.user.id,
          req.user.full_name,
          now
        );
      }

      const assigneeId = effectiveAssignee || project.assigned_field_officer_id || defaultAssigneeId;
      const assigneeUser = db.prepare('SELECT full_name FROM users WHERE id = ?').get(assigneeId) as any;
      const dueDate = effectiveDueDate || new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

      db.prepare(`
        INSERT INTO corrective_actions (
          id, inspection_id, project_id, docket_id, finding, action_required,
          assigned_to_user_id, assigned_to_name, due_date, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')
      `).run(
        caId,
        inspRefId,
        projectId,
        project.docket_id,
        String(effectiveFinding).trim(),
        String(effectiveActionRequired || notes || effectiveFinding).trim(),
        assigneeId,
        assigneeUser?.full_name || 'Assigned Field Officer',
        dueDate
      );
      createdCorrectiveActionId = caId;
    }

    if (project) {
      ProjectTrackingService.syncProjectToSpatialFeatures(project, req.user);

      CountyEventService.broadcastFieldGpsEvent('inspection_verification_updated', {
        docketId: project.docket_id,
        projectId,
        data: {
          submissionType,
          submissionId: id,
          projectId,
          projectCode: project.project_code,
          decision,
          verifiedByName: req.user.full_name,
          verifiedAt: now,
          notes: notes?.trim() || null,
          createdCorrectiveActionId,
        },
      });

      CountyEventService.recordEvent({
        eventType: `field_${submissionType}_${decision}`,
        actingUser: {
          id: req.user.id,
          fullName: req.user.full_name,
          role: req.user.role,
        },
        docketId: project.docket_id,
        relatedRecordId: projectId,
        relatedRecordType: 'project',
        summary: `${submissionType.toUpperCase()} submission for ${project.project_code} marked ${decision} by ${req.user.full_name}.`,
        details: { submissionType, submissionId: id, decision, notes: notes?.trim() || null, createdCorrectiveActionId },
        severity: decision === 'verified' ? 'success' : 'warning',
      });
    }

    logAudit({
      userId: req.user.id,
      userName: req.user.full_name,
      userRole: req.user.role,
      action: 'FIELD_SUBMISSION_VERIFIED',
      resourceType: submissionType.toUpperCase(),
      resourceId: id,
      ipAddress: req.ip,
      details: {
        projectId,
        decision,
        notes: notes?.trim() || null,
        engineerObservations: engineerObservations?.trim() || null,
        createdCorrectiveActionId,
      },
    });

    res.json({
      message: `Submission marked as ${decision}.`,
      submissionType,
      submissionId: id,
      verificationStatus: decision,
      createdCorrectiveActionId,
      project,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to verify submission.' });
  }
});

// Capture or verify project geolocation coordinates from field smartphone / supervisor GPS
// Strictly enforces non-substitution between device-captured GPS and manual entry
fieldGpsRouter.post('/field-gps/projects/:projectId/capture-location', authenticate, (req: AuthenticatedRequest, res) => {
  try {
    const { projectId } = req.params;
    const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(projectId) as any;
    if (!project) return res.status(404).json({ error: 'Project not found.' });

    if (!enforceProjectAssignmentScope(req, res, projectId, 'PROJECT_CAPTURE_LOCATION', projectId)) return;

    const {
      latitude,
      longitude,
      accuracyMeters,
      updateProjectCoordinates,
      capturedAt,
      notes,
      locationSourceType,
      siteBoundaryGeojson,
    } = req.body;

    const latNum = Number(latitude);
    const lngNum = Number(longitude);
    if (!isValidEmcCoords(latNum, lngNum)) {
      return res.status(400).json({
        error: 'Captured GPS coordinates fall outside Elgeyo-Marakwet County limits.',
      });
    }

    const requestedSource: LocationSourceType =
      locationSourceType === 'manual_entry'
        ? 'manual_entry'
        : locationSourceType === 'device_gps' || locationSourceType === undefined
        ? 'device_gps'
        : 'manual_entry';

    const accNum =
      accuracyMeters !== undefined && accuracyMeters !== null && accuracyMeters !== '' && !Number.isNaN(Number(accuracyMeters))
        ? Number(accuracyMeters)
        : null;

    // Non-substitution check: device_gps MUST supply valid sensor accuracyMeters & capture timestamp
    if (requestedSource === 'device_gps' && (accNum === null || !capturedAt)) {
      return res.status(400).json({
        error: 'Device-captured GPS location requires sensor accuracyMeters and device capturedAt timestamp. Manually entered coordinates must be tagged as manual_entry.',
      });
    }

    let parsedBoundary: any = null;
    if (siteBoundaryGeojson) {
      try {
        const candidate = typeof siteBoundaryGeojson === 'string' ? JSON.parse(siteBoundaryGeojson) : siteBoundaryGeojson;
        if (
          candidate &&
          ['Polygon', 'LineString'].includes(candidate.type) &&
          Array.isArray(candidate.coordinates)
        ) {
          parsedBoundary = candidate;
        } else {
          return res.status(400).json({ error: 'siteBoundaryGeojson must be a valid GeoJSON Polygon or LineString.' });
        }
      } catch {
        return res.status(400).json({ error: 'Invalid siteBoundaryGeojson format.' });
      }
    }

    const cfg = FieldGpsService.getEffectiveGeofenceConfig(projectId, project.docket_id);
    const geofence = evaluateSiteGeofence({
      siteLat: project.latitude ?? null,
      siteLng: project.longitude ?? null,
      radiusMeters: cfg.geofence_radius_meters,
      requiredAccuracyMeters: cfg.required_accuracy_meters,
      officerLat: latNum,
      officerLng: lngNum,
      accuracyMeters: accNum,
    });

    const canSetPin =
      Boolean(updateProjectCoordinates) &&
      (FIELD_VERIFIER_ROLES.includes(req.user!.role) || project.latitude == null || project.longitude == null);

    const now = new Date().toISOString();
    const effectiveCapturedAt = capturedAt || now;
    if (canSetPin) {
      const nextGeomType = parsedBoundary ? parsedBoundary.type : project.geometry_type || 'Point';
      const nextGeomJson = parsedBoundary
        ? JSON.stringify(parsedBoundary)
        : JSON.stringify({ type: 'Point', coordinates: [lngNum, latNum] });
      const nextVerifStatus =
        requestedSource === 'device_gps' ? 'device_captured' : 'manual_entry';
      const nextVerifSource =
        requestedSource === 'device_gps'
          ? `Device GPS Sensor (±${accNum ?? '?'}m)`
          : `Authorized Manual Coordinate Entry (${req.user!.full_name})`;

      db.prepare(`
        UPDATE projects
        SET latitude = ?,
            longitude = ?,
            geometry_type = ?,
            geojson_geometry = ?,
            location_source_type = ?,
            location_captured_at = ?,
            location_accuracy_meters = ?,
            location_captured_by_id = ?,
            location_captured_by_name = ?,
            verification_status = ?,
            verification_source = ?,
            location_verified = ?,
            updated_at = ?
        WHERE id = ?
      `).run(
        latNum,
        lngNum,
        nextGeomType,
        nextGeomJson,
        requestedSource,
        effectiveCapturedAt,
        accNum,
        req.user!.id,
        req.user!.full_name,
        nextVerifStatus,
        nextVerifSource,
        requestedSource === 'device_gps' ? 1 : 0,
        now,
        projectId
      );
    }

    const updatedProj = db.prepare('SELECT * FROM projects WHERE id = ?').get(projectId) as any;
    if (canSetPin && updatedProj) {
      ProjectTrackingService.syncProjectToSpatialFeatures(updatedProj, req.user);
    }

    logAudit({
      userId: req.user!.id,
      userName: req.user!.full_name,
      userRole: req.user!.role,
      action: canSetPin ? 'PROJECT_SITE_COORDINATES_CAPTURED' : 'FIELD_LOCATION_CHECKPOINT_CAPTURED',
      resourceType: 'PROJECT',
      resourceId: projectId,
      ipAddress: req.ip,
      details: {
        latitude: latNum,
        longitude: lngNum,
        accuracyMeters: accNum,
        locationSourceType: requestedSource,
        hasSiteBoundary: Boolean(parsedBoundary),
        capturedAt: effectiveCapturedAt,
        pinUpdated: canSetPin,
        distanceToExistingPinMeters: geofence.distanceMeters,
        geofenceOutcome: geofence.geofenceOutcome,
        notes: notes || null,
      },
    });

    res.json({
      message: canSetPin
        ? `Project site ${parsedBoundary ? 'boundary & ' : ''}coordinates saved (${requestedSource === 'device_gps' ? 'Device GPS' : 'Manual Entry'}) for ${project.project_code}.`
        : `Field GPS checkpoint verified (${geofence.distanceMeters !== null ? `${geofence.distanceMeters}m from site pin` : 'recorded'}).`,
      pinUpdated: canSetPin,
      locationSourceType: requestedSource,
      geofence,
      project: updatedProj,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to capture project location.' });
  }
});

// =========================================================================
// 6. FIELD OFFICER SITE CHECK-IN & CHECK-OUT WORKFLOW
// =========================================================================

fieldGpsRouter.get('/field-gps/check-ins', authenticate, (req: AuthenticatedRequest, res) => {
  try {
    const { projectId, docketId, officerUserId, verificationStatus, limit } = req.query as Record<string, string>;
    const scoped = resolveScopedDocketId(req, res, docketId, 'SITE_CHECKIN_LIST');
    if (!scoped.ok) return;

    if (projectId && projectId !== 'all') {
      if (!enforceProjectAssignmentScope(req, res, projectId, 'SITE_CHECKIN_LIST', projectId)) return;
    }

    const rows = FieldGpsService.getSiteCheckIns(req.user!, {
      projectId,
      docketId: scoped.docketId || docketId,
      officerUserId,
      verificationStatus,
      limit: limit ? Number(limit) : undefined,
    });
    res.json(rows);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to load site check-ins.' });
  }
});

const handleSiteCheckEvent = (checkinType: 'check_in' | 'check_out') => (req: AuthenticatedRequest, res: any) => {
  try {
    const {
      projectId,
      assignmentId,
      linkedCheckinId,
      checkInId,
      latitude,
      longitude,
      accuracyMeters,
      permissionStatus,
      permissionGranted,
      deviceCapturedAt,
      capturedAt,
      notes,
      isOfflineSubmission,
      isOfflineCapture,
      clientCaptureId,
    } = req.body;

    if (!projectId) {
      return res.status(400).json({ error: 'projectId is required for site check-in/out.' });
    }
    if (!enforceProjectAssignmentScope(req, res, projectId, 'SITE_CHECKIN', projectId)) return;

    const effPermissionStatus: 'granted' | 'denied' | 'unavailable' =
      permissionStatus === 'granted' || permissionStatus === 'denied' || permissionStatus === 'unavailable'
        ? permissionStatus
        : permissionGranted === false
        ? 'denied'
        : latitude !== undefined && latitude !== null && latitude !== '' && longitude !== undefined && longitude !== null && longitude !== ''
        ? 'granted'
        : 'unavailable';

    const result = FieldGpsService.recordSiteCheckIn({
      user: req.user!,
      projectId,
      assignmentId,
      checkinType,
      linkedCheckinId: linkedCheckinId || checkInId,
      latitude: latitude !== undefined && latitude !== null && latitude !== '' ? Number(latitude) : null,
      longitude: longitude !== undefined && longitude !== null && longitude !== '' ? Number(longitude) : null,
      accuracyMeters: accuracyMeters !== undefined && accuracyMeters !== null && accuracyMeters !== '' ? Number(accuracyMeters) : null,
      permissionStatus: effPermissionStatus,
      deviceCapturedAt: deviceCapturedAt || capturedAt,
      notes,
      isOfflineSubmission: Boolean(isOfflineSubmission || isOfflineCapture),
      clientCaptureId,
      ipAddress: req.ip,
    });

    res.status(result.duplicate ? 200 : 201).json({
      message: result.duplicate
        ? 'Duplicate check-in skipped (idempotent replay).'
        : `Site ${checkinType === 'check_out' ? 'check-out' : 'check-in'} recorded: ${result.checkin.verification_status}.`,
      ...result,
      checkIn: result.checkin,
    });
  } catch (err: any) {
    res.status(400).json({ error: err.message || `Failed to record site ${checkinType}.` });
  }
};

fieldGpsRouter.post('/field-gps/check-in', authenticate, handleSiteCheckEvent('check_in'));
fieldGpsRouter.post('/field-gps/check-out', authenticate, handleSiteCheckEvent('check_out'));

// =========================================================================
// 7. CONFIGURABLE PROJECT MONITORING RULES, 5-RULE ALERTS & GOVERNOR VIEW
// =========================================================================

fieldGpsRouter.get('/field-gps/monitoring/rules', authenticate, (_req, res) => {
  try {
    res.json(FieldGpsService.getMonitoringRules());
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to load monitoring rules.' });
  }
});

fieldGpsRouter.put('/field-gps/monitoring/rules', authenticate, (req: AuthenticatedRequest, res) => {
  try {
    if (!req.user || !['governor', 'deputy_governor', 'sys_admin', 'cecm', 'chief_officer'].includes(req.user.role)) {
      return res.status(403).json({
        error: 'Access Denied: Only Executive or Senior Technical Supervisors may configure monitoring thresholds.',
      });
    }
    const updated = FieldGpsService.updateMonitoringRules(req.user, req.body || {});
    res.json({ message: 'Monitoring alert thresholds & retention rules updated.', rules: updated });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to update monitoring rules.' });
  }
});

fieldGpsRouter.get('/field-gps/monitoring/alerts', authenticate, (req: AuthenticatedRequest, res) => {
  try {
    const { docketId, projectId, status, ruleType, evaluate } = req.query as Record<string, string>;
    const scoped = resolveScopedDocketId(req, res, docketId, 'MONITORING_ALERTS');
    if (!scoped.ok) return;

    if (evaluate === 'true') {
      FieldGpsService.evaluateMonitoringAlerts({ notify: false, docketId: scoped.docketId || docketId });
    }
    const alerts = FieldGpsService.getMonitoringAlerts(req.user!, {
      docketId: scoped.docketId || docketId,
      projectId,
      status,
      ruleType,
    });
    res.json({ rules: FieldGpsService.getMonitoringRules(), alerts });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to load monitoring alerts.' });
  }
});

fieldGpsRouter.post('/field-gps/monitoring/alerts/evaluate', authenticate, (req: AuthenticatedRequest, res) => {
  try {
    if (!req.user || !FIELD_VERIFIER_ROLES.includes(req.user.role)) {
      return res.status(403).json({ error: 'Access Denied: Supervisor clearance required.' });
    }
    const { notify = true, docketId } = req.body || {};
    const scoped = resolveScopedDocketId(req, res, docketId, 'MONITORING_ALERTS_EVALUATE');
    if (!scoped.ok) return;

    const result = FieldGpsService.evaluateMonitoringAlerts({
      notify: Boolean(notify),
      docketId: scoped.docketId || docketId,
    });
    const alerts = FieldGpsService.getMonitoringAlerts(req.user, {
      docketId: scoped.docketId || docketId,
    });
    res.json({ ...result, alerts });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to evaluate monitoring alerts.' });
  }
});

fieldGpsRouter.patch('/field-gps/monitoring/alerts/:id/review', authenticate, (req: AuthenticatedRequest, res) => {
  try {
    if (!req.user || !FIELD_VERIFIER_ROLES.includes(req.user.role)) {
      return res.status(403).json({ error: 'Access Denied: Supervisor clearance required.' });
    }
    const { id } = req.params;
    const { status, reviewNotes } = req.body || {};
    if (!['acknowledged', 'under_review', 'resolved', 'dismissed'].includes(status)) {
      return res.status(400).json({ error: 'status must be acknowledged, under_review, resolved, or dismissed.' });
    }
    const alert = db.prepare('SELECT docket_id, project_id FROM monitoring_alerts WHERE id = ?').get(id) as any;
    if (!alert) return res.status(404).json({ error: 'Monitoring alert not found.' });
    if (!enforceDocketScope(req, res, alert.docket_id, 'MONITORING_ALERT_REVIEW', id)) return;

    const updated = FieldGpsService.reviewMonitoringAlert(req.user, id, { status, reviewNotes });
    res.json({ message: `Alert marked as ${status}.`, alert: updated });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to update monitoring alert.' });
  }
});

fieldGpsRouter.get('/field-gps/executive-field-monitoring', authenticate, (req: AuthenticatedRequest, res) => {
  try {
    const allowed = ['governor', 'deputy_governor', 'auditor', 'sys_admin', 'cecm', 'chief_officer'];
    if (!req.user || !allowed.includes(req.user.role)) {
      return res.status(403).json({
        error: 'Access Denied: Consolidated field monitoring requires executive or docket leadership clearance.',
      });
    }
    const { docketId, subCounty, verificationStatus } = req.query as Record<string, string>;
    const scoped = resolveScopedDocketId(req, res, docketId, 'EXECUTIVE_FIELD_MONITORING');
    if (!scoped.ok) return;

    const summary = FieldGpsService.getGovernorFieldMonitoringSummary(req.user, {
      docketId: scoped.docketId || docketId,
      subCounty,
      verificationStatus,
    });
    res.json(summary);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to load executive field monitoring summary.' });
  }
});
