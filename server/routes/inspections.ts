import { Router } from 'express';
import crypto from 'node:crypto';
import { db } from '../db';
import {
  authenticate,
  AuthenticatedRequest,
  requireRole,
  logAudit,
  enforceDocketScope,
  resolveScopedDocketId,
  isDocketIsolatedUser,
  isProjectAssignedUser,
  getAssignedProjectIdsForUser,
  isProjectAssignedToUser,
  enforceProjectAssignmentScope,
} from '../auth';
import { checkDocketNotSuspended } from './dockets';
import { CountyEventService } from '../services/CountyEventService';
import { FieldGpsService, evaluateSiteGeofence } from '../services/FieldGpsService';

export const inspectionsRouter = Router();

// Ensure field_sync_batches table exists for offline mobile synchronization
try {
  db.exec(`
    CREATE TABLE IF NOT EXISTS field_sync_batches (
      id TEXT PRIMARY KEY,
      client_capture_id TEXT UNIQUE NOT NULL,
      capture_type TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      synced_record_id TEXT,
      gps_lat REAL,
      gps_lng REAL,
      photo_attached INTEGER NOT NULL DEFAULT 0,
      submitted_by_id TEXT NOT NULL,
      synced_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
} catch (e) {
  console.error('[Inspections] Failed to ensure field_sync_batches table:', e);
}

// List field inspections
inspectionsRouter.get('/inspections', authenticate, (req: AuthenticatedRequest, res) => {
  const { projectId, docketId, status } = req.query as { projectId?: string; docketId?: string; status?: string };

  const conditions: string[] = ['1=1'];
  const params: any[] = [];

  const scoped = resolveScopedDocketId(req, res, docketId, 'INSPECTION');
  if (!scoped.ok) return;

  if (projectId && projectId !== 'all') {
    const proj = db.prepare('SELECT docket_id FROM projects WHERE id = ?').get(projectId) as any;
    if (proj && !enforceProjectAssignmentScope(req, res, projectId, 'INSPECTION_PROJECT', projectId)) return;
    conditions.push('i.project_id = ?');
    params.push(projectId);
  }

  if (isProjectAssignedUser(req.user)) {
    const assignedIds = getAssignedProjectIdsForUser(req.user!.id);
    if (assignedIds.length === 0) {
      return res.json([]);
    }
    conditions.push(`i.project_id IN (${assignedIds.map(() => '?').join(', ')})`);
    params.push(...assignedIds);
  }

  if (scoped.docketId) {
    conditions.push('p.docket_id = ?');
    params.push(scoped.docketId);
  }

  if (status && status !== 'all') {
    conditions.push('i.status = ?');
    params.push(status);
  }

  const rows = db.prepare(`
    SELECT i.*, p.title as project_title, p.project_code, p.sub_county, p.ward,
           p.latitude as project_site_lat, p.longitude as project_site_lng,
           p.geofence_radius_meters,
           d.name as docket_name, d.abbreviation as docket_abbreviation,
           u.full_name as inspector_name
    FROM inspections i
    JOIN projects p ON i.project_id = p.id
    JOIN dockets d ON p.docket_id = d.id
    JOIN users u ON i.inspector_user_id = u.id
    WHERE ${conditions.join(' AND ')}
    ORDER BY i.inspection_date DESC, datetime(i.created_at) DESC
  `).all(...params);

  res.json(rows);
});

// File on-site field inspection (with GPS coordinates and optional evidence photo)
inspectionsRouter.post('/inspections', authenticate, requireRole('field_inspector', 'field_officer', 'engineer', 'project_manager', 'chief_officer', 'cecm', 'governor', 'sys_admin'), (req: AuthenticatedRequest, res) => {
  const {
    projectId,
    inspectionDate,
    snagsIdentified,
    workmanshipRating,
    recommendation,
    status,
    latitude,
    longitude,
    accuracyMeters,
    assignmentId,
    capturedAt,
    isOfflineSubmission,
    locationName,
    photoDataUrl,
    photoCaption,
    photoCategory,
    implementationStage,
    workCompleted,
    workRemaining,
    progressObservations,
    qualityAssessment,
    safetyComplianceObservations,
    identifiedChallenges,
    correctiveActionsText,
    recommendedInterventions,
    expectedResolutionDate,
    milestoneId,
    originalFileName,
    originalMimeType,
    originalFileSizeBytes,
    deviceMetadata,
    clientCaptureId,
  } = req.body;

  if (!projectId || !inspectionDate || !recommendation) {
    return res.status(400).json({ error: 'Project, inspection date, and recommendation are required.' });
  }

  if (clientCaptureId) {
    const existingInsp = db.prepare('SELECT id, verification_status FROM inspections WHERE client_capture_id = ?').get(String(clientCaptureId)) as any;
    if (existingInsp) {
      return res.status(200).json({
        message: 'Duplicate inspection submission ignored (idempotent capture ID).',
        id: existingInsp.id,
        duplicate: true,
        verificationStatus: existingInsp.verification_status,
      });
    }
  }

  const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(projectId) as any;
  if (!project) {
    return res.status(404).json({ error: 'Project not found.' });
  }
  if (!enforceProjectAssignmentScope(req, res, projectId, 'INSPECTION', projectId)) return;

  const docketCheck = checkDocketNotSuspended(project.docket_id);
  if (!docketCheck.ok) return res.status(403).json({ error: docketCheck.error });

  const latNum = latitude !== undefined && latitude !== null && latitude !== '' ? Number(latitude) : null;
  const lngNum = longitude !== undefined && longitude !== null && longitude !== '' ? Number(longitude) : null;
  const accNum = accuracyMeters !== undefined && accuracyMeters !== null && accuracyMeters !== '' ? Number(accuracyMeters) : null;
  if (latNum !== null && lngNum !== null) {
    if (isNaN(latNum) || isNaN(lngNum) || latNum < 0.15 || latNum > 1.45 || lngNum < 35.20 || lngNum > 35.85) {
      return res.status(400).json({ error: 'GPS coordinates must fall within Elgeyo-Marakwet County limits.' });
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

  const isFieldSubmitter = ['field_officer', 'field_inspector'].includes(req.user?.role || '');
  const verificationStatus = isFieldSubmitter ? 'awaiting_verification' : 'verified';
  const now = new Date().toISOString();
  const gpsCapturedAt = capturedAt || now;
  const id = crypto.randomUUID();

  db.prepare(`
    INSERT INTO inspections (
      id, project_id, inspector_user_id, inspection_date, snags_identified,
      workmanship_rating, recommendation, status, latitude, longitude, location_name,
      assignment_id, gps_accuracy_meters, gps_captured_at, distance_from_site_meters,
      configured_radius_meters, geofence_outcome, verification_status,
      verified_by_id, verified_by_name, verified_at,
      is_offline_submission, offline_captured_at,
      implementation_stage, work_completed, work_remaining, progress_observations,
      quality_assessment, safety_compliance_observations, identified_challenges,
      corrective_actions_text, recommended_interventions, expected_resolution_date,
      milestone_id, client_capture_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    projectId,
    req.user?.id ?? 'system',
    inspectionDate,
    snagsIdentified || identifiedChallenges || null,
    Number(workmanshipRating) || 3,
    recommendation.trim(),
    status || 'conditional',
    latNum,
    lngNum,
    locationName || `${project.sub_county}, ${project.ward}`,
    assignmentId || null,
    accNum,
    gpsCapturedAt,
    geofence.distanceMeters,
    geofence.configuredRadiusMeters,
    geofence.geofenceOutcome,
    verificationStatus,
    isFieldSubmitter ? null : (req.user?.id ?? null),
    isFieldSubmitter ? null : (req.user?.full_name ?? null),
    isFieldSubmitter ? null : now,
    isOfflineSubmission ? 1 : 0,
    isOfflineSubmission ? gpsCapturedAt : null,
    implementationStage || null,
    workCompleted || null,
    workRemaining || null,
    progressObservations || null,
    qualityAssessment || null,
    safetyComplianceObservations || null,
    identifiedChallenges || snagsIdentified || null,
    correctiveActionsText || null,
    recommendedInterventions || recommendation.trim(),
    expectedResolutionDate || null,
    milestoneId || null,
    clientCaptureId ? String(clientCaptureId) : null
  );

  // Attach evidence photo if provided
  if (photoDataUrl && typeof photoDataUrl === 'string' && photoDataUrl.trim()) {
    try {
      const photoId = `photo-${crypto.randomUUID().slice(0, 8)}`;
      const safeCat = ['before_project', 'during_implementation', 'after_completion', 'inspection', 'defect'].includes(photoCategory)
        ? photoCategory
        : 'inspection';
      const devMeta = JSON.stringify({
        reportedCapturedAt: gpsCapturedAt,
        deviceLatitude: latNum,
        deviceLongitude: lngNum,
        deviceAccuracyMeters: accNum,
        originalFileName: originalFileName || null,
        originalMimeType: originalMimeType || null,
        originalFileSizeBytes: originalFileSizeBytes ? Number(originalFileSizeBytes) : null,
        ...(deviceMetadata && typeof deviceMetadata === 'object' ? deviceMetadata : {}),
      });
      const sysMeta = JSON.stringify({
        serverReceivedAt: now,
        submittedById: req.user?.id,
        submittedByName: req.user?.full_name,
        submittedByRole: req.user?.role,
        distanceFromSiteMeters: geofence.distanceMeters,
        configuredRadiusMeters: geofence.configuredRadiusMeters,
        geofenceOutcome: geofence.geofenceOutcome,
        verificationNotice: isFieldSubmitter
          ? 'Uploaded photo — not independently verified until Engineer review'
          : 'Supervisor-submitted site inspection evidence',
      });
      db.prepare(`
        INSERT INTO project_photos (
          id, project_id, photo_url, caption, description, latitude, longitude, accuracy_meters,
          captured_at, submitted_by_id, submitter_name, submitter_role, inspection_id, milestone_id,
          approval_status, verification_status, distance_from_site_meters, geofence_outcome,
          is_offline_submission, photo_category, original_file_name, original_mime_type,
          original_file_size_bytes, device_metadata_json, system_metadata_json, source_type
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        photoId,
        projectId,
        photoDataUrl.trim(),
        photoCaption || `Inspection Evidence (${inspectionDate})`,
        recommendation.trim(),
        latNum,
        lngNum,
        accNum,
        gpsCapturedAt,
        req.user?.id || 'inspector',
        req.user?.full_name || 'Field Inspector',
        req.user?.role || 'field_inspector',
        id,
        milestoneId || null,
        isFieldSubmitter ? 'pending_review' : 'approved',
        isFieldSubmitter ? 'awaiting_verification' : 'verified',
        geofence.distanceMeters,
        geofence.geofenceOutcome,
        isOfflineSubmission ? 1 : 0,
        safeCat,
        originalFileName || null,
        originalMimeType || null,
        originalFileSizeBytes ? Number(originalFileSizeBytes) : null,
        devMeta,
        sysMeta,
        isOfflineSubmission ? 'offline_sync' : 'uploaded_evidence'
      );
    } catch {}
  }

  // If inspection status is failed, mark project as delayed / snagged (never auto-complete on passed)
  if (status === 'failed') {
    db.prepare("UPDATE projects SET status = 'delayed', updated_at = datetime('now') WHERE id = ?").run(projectId);
  }

  CountyEventService.broadcastFieldGpsEvent('inspection_verification_updated', {
    docketId: project.docket_id,
    projectId,
    officerUserId: req.user?.id,
    data: {
      submissionType: 'inspection',
      submissionId: id,
      projectId,
      projectCode: project.project_code,
      verificationStatus,
      geofenceOutcome: geofence.geofenceOutcome,
      distanceMeters: geofence.distanceMeters,
      submittedAt: now,
    },
  });

  // Central County Event & Live Notification
  CountyEventService.recordEvent({
    eventType: status === 'failed' ? 'inspection_failed' : 'inspection_submitted',
    actingUser: {
      id: req.user?.id ?? 'system',
      fullName: req.user?.full_name ?? 'Field Inspector',
      role: req.user?.role ?? 'field_inspector',
    },
    docketId: project.docket_id,
    relatedRecordId: id,
    relatedRecordType: 'inspection',
    summary: `Field Inspection: ${project.title} (${project.project_code}) rated ${workmanshipRating}/5 stars (${status}, ${geofence.geofenceOutcome}).`,
    details: { projectId, snagsIdentified, workmanshipRating, recommendation, geofence },
    severity: status === 'failed' ? 'critical' : status === 'conditional' ? 'warning' : 'success',
  });

  logAudit({
    userId: req.user?.id,
    userName: req.user?.full_name,
    userRole: req.user?.role,
    action: 'INSPECTION_SUBMITTED',
    resourceType: 'INSPECTION',
    resourceId: id,
    ipAddress: req.ip,
    details: { projectId, status, rating: workmanshipRating, hasGps: Boolean(latNum && lngNum), hasPhoto: Boolean(photoDataUrl), geofence },
  });

  res.status(201).json({
    message: 'Field inspection recorded successfully.',
    id,
    verificationStatus,
    geofence,
  });
});

// Mobile Field Operations: Batch Idempotent Offline Sync Endpoint
inspectionsRouter.post(
  '/field/sync',
  authenticate,
  requireRole('field_inspector', 'field_officer', 'engineer', 'project_manager', 'sub_county_officer', 'ward_officer', 'dept_officer', 'chief_officer', 'cecm', 'governor', 'sys_admin'),
  (req: AuthenticatedRequest, res) => {
    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    if (items.length === 0) {
      return res.status(400).json({ error: 'Sync payload must include a non-empty items array.' });
    }

    const results: Array<{ clientCaptureId: string; status: 'synced' | 'duplicate_skipped' | 'error'; recordId?: string; error?: string }> = [];

    for (const item of items) {
      const clientCaptureId = String(item.clientCaptureId || '').trim();
      const captureType = String(item.captureType || 'inspection');
      const payload = item.payload || {};

      if (!clientCaptureId) {
        results.push({ clientCaptureId: 'missing', status: 'error', error: 'clientCaptureId is required for idempotency.' });
        continue;
      }

      const existing = db.prepare('SELECT synced_record_id FROM field_sync_batches WHERE client_capture_id = ?').get(clientCaptureId) as any;
      if (existing) {
        results.push({ clientCaptureId, status: 'duplicate_skipped', recordId: existing.synced_record_id });
        continue;
      }

      try {
        const lat = payload.latitude !== undefined && payload.latitude !== null && payload.latitude !== '' ? Number(payload.latitude) : null;
        const lng = payload.longitude !== undefined && payload.longitude !== null && payload.longitude !== '' ? Number(payload.longitude) : null;
        if (lat !== null && lng !== null && (isNaN(lat) || isNaN(lng) || lat < 0.15 || lat > 1.45 || lng < 35.20 || lng > 35.85)) {
          throw new Error('Offline GPS coordinates fall outside Elgeyo-Marakwet County.');
        }

        let recordId = '';
        const acc = payload.accuracyMeters !== undefined && payload.accuracyMeters !== null && payload.accuracyMeters !== '' ? Number(payload.accuracyMeters) : null;
        const offlineCapturedAt = item.capturedAt || payload.capturedAt || new Date().toISOString();

        if (captureType === 'inspection') {
          if (!payload.projectId || !payload.recommendation) {
            throw new Error('projectId and recommendation are required for inspection sync.');
          }
          const inspProj = db.prepare('SELECT docket_id, latitude, longitude FROM projects WHERE id = ?').get(payload.projectId) as any;
          if (!inspProj) throw new Error('Referenced project not found.');
          if (isDocketIsolatedUser(req.user) && req.user?.docket_id && inspProj.docket_id !== req.user.docket_id) {
            throw new Error('Cross-docket inspection sync prohibited.');
          }
          if (isProjectAssignedUser(req.user) && !isProjectAssignedToUser(req.user!.id, payload.projectId)) {
            throw new Error('Access denied: Field Officers and Engineers can only sync inspections for assigned projects.');
          }

          const cfg = FieldGpsService.getEffectiveGeofenceConfig(payload.projectId, inspProj.docket_id);
          const geofence = evaluateSiteGeofence({
            siteLat: inspProj.latitude ?? null,
            siteLng: inspProj.longitude ?? null,
            radiusMeters: cfg.geofence_radius_meters,
            requiredAccuracyMeters: cfg.required_accuracy_meters,
            officerLat: lat,
            officerLng: lng,
            accuracyMeters: acc,
          });

          recordId = crypto.randomUUID();
          const inspDate = payload.inspectionDate || (offlineCapturedAt ? String(offlineCapturedAt).split('T')[0] : new Date().toISOString().split('T')[0]);
          db.prepare(`
            INSERT INTO inspections (
              id, project_id, inspector_user_id, inspection_date, snags_identified,
              workmanship_rating, recommendation, status, latitude, longitude, location_name,
              assignment_id, gps_accuracy_meters, gps_captured_at, distance_from_site_meters,
              configured_radius_meters, geofence_outcome, verification_status,
              is_offline_submission, offline_captured_at,
              implementation_stage, work_completed, work_remaining, progress_observations,
              quality_assessment, safety_compliance_observations, identified_challenges,
              corrective_actions_text, recommended_interventions, expected_resolution_date,
              milestone_id, client_capture_id
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'awaiting_verification', 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).run(
            recordId,
            payload.projectId,
            req.user!.id,
            inspDate,
            payload.snagsIdentified || payload.identifiedChallenges || null,
            Number(payload.workmanshipRating) || 3,
            String(payload.recommendation).trim(),
            payload.status || 'conditional',
            lat,
            lng,
            payload.locationName || 'Field Mobile Offline Capture',
            payload.assignmentId || null,
            acc,
            offlineCapturedAt,
            geofence.distanceMeters,
            geofence.configuredRadiusMeters,
            geofence.geofenceOutcome,
            offlineCapturedAt,
            payload.implementationStage || null,
            payload.workCompleted || null,
            payload.workRemaining || null,
            payload.progressObservations || null,
            payload.qualityAssessment || null,
            payload.safetyComplianceObservations || null,
            payload.identifiedChallenges || payload.snagsIdentified || null,
            payload.correctiveActionsText || null,
            payload.recommendedInterventions || String(payload.recommendation).trim(),
            payload.expectedResolutionDate || null,
            payload.milestoneId || null,
            clientCaptureId
          );

          if (payload.photoDataUrl) {
            const safeCat = ['before_project', 'during_implementation', 'after_completion', 'inspection', 'defect'].includes(payload.photoCategory)
              ? payload.photoCategory
              : 'inspection';
            db.prepare(`
              INSERT INTO project_photos (
                id, project_id, photo_url, caption, description, latitude, longitude, accuracy_meters,
                captured_at, submitted_by_id, submitter_name, submitter_role, inspection_id, milestone_id,
                approval_status, verification_status, distance_from_site_meters, geofence_outcome,
                is_offline_submission, photo_category, original_file_name, original_mime_type,
                original_file_size_bytes, device_metadata_json, system_metadata_json, source_type
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_review', 'awaiting_verification', ?, ?, 1, ?, ?, ?, ?, ?, ?, 'offline_sync')
            `).run(
              `photo-${crypto.randomUUID().slice(0, 8)}`,
              payload.projectId,
              payload.photoDataUrl,
              payload.photoCaption || `Offline Field Photo (${inspDate})`,
              String(payload.recommendation).trim(),
              lat,
              lng,
              acc,
              offlineCapturedAt,
              req.user!.id,
              req.user!.full_name,
              req.user!.role,
              recordId,
              payload.milestoneId || null,
              geofence.distanceMeters,
              geofence.geofenceOutcome,
              safeCat,
              payload.originalFileName || null,
              payload.originalMimeType || null,
              payload.originalFileSizeBytes ? Number(payload.originalFileSizeBytes) : null,
              JSON.stringify({
                reportedCapturedAt: offlineCapturedAt,
                deviceLatitude: lat,
                deviceLongitude: lng,
                deviceAccuracyMeters: acc,
                originalFileName: payload.originalFileName || null,
              }),
              JSON.stringify({
                serverReceivedAt: new Date().toISOString(),
                syncedOffline: true,
                distanceFromSiteMeters: geofence.distanceMeters,
                geofenceOutcome: geofence.geofenceOutcome,
                verificationNotice: 'Uploaded photo — not independently verified until Engineer review',
              })
            );
          }
        } else if (captureType === 'project_progress') {
          if (!payload.projectId || !payload.workCompleted) {
            throw new Error('projectId and workCompleted are required for progress sync.');
          }
          const proj = db.prepare('SELECT docket_id, latitude, longitude, progress_percentage, status FROM projects WHERE id = ?').get(payload.projectId) as any;
          if (!proj) throw new Error('Referenced project not found.');
          if (isDocketIsolatedUser(req.user) && req.user?.docket_id && proj.docket_id !== req.user.docket_id) {
            throw new Error('Cross-docket progress sync prohibited.');
          }
          if (isProjectAssignedUser(req.user) && !isProjectAssignedToUser(req.user!.id, payload.projectId)) {
            throw new Error('Access denied: Field Officers and Engineers can only sync progress for assigned projects.');
          }

          const cfg = FieldGpsService.getEffectiveGeofenceConfig(payload.projectId, proj.docket_id);
          const geofence = evaluateSiteGeofence({
            siteLat: proj.latitude ?? null,
            siteLng: proj.longitude ?? null,
            radiusMeters: cfg.geofence_radius_meters,
            requiredAccuracyMeters: cfg.required_accuracy_meters,
            officerLat: lat,
            officerLng: lng,
            accuracyMeters: acc,
          });

          recordId = `upd-${crypto.randomUUID().slice(0, 8)}`;
          db.prepare(`
            INSERT INTO project_progress_updates (
              id, project_id, docket_id, reported_by_id, reported_by_name, reported_by_role,
              reporting_period, previous_progress_percentage, progress_percentage, work_completed,
              challenges, recommendations, verified_location, latitude, longitude,
              status_at_update, verification_status, assignment_id, gps_accuracy_meters,
              gps_captured_at, distance_from_site_meters, configured_radius_meters,
              geofence_outcome, is_offline_submission, offline_captured_at, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'submitted', ?, ?, ?, ?, ?, ?, 1, ?, datetime('now'))
          `).run(
            recordId,
            payload.projectId,
            proj.docket_id,
            req.user!.id,
            req.user!.full_name,
            req.user!.role,
            String(offlineCapturedAt).slice(0, 7),
            Number(proj.progress_percentage) || 0,
            Math.max(0, Math.min(100, Number(payload.progressPercentage) || 0)),
            String(payload.workCompleted).trim(),
            payload.challenges || null,
            payload.recommendations || null,
            payload.locationName || (lat && lng ? `${lat}, ${lng}` : null),
            lat,
            lng,
            proj.status || 'ongoing',
            payload.assignmentId || null,
            acc,
            offlineCapturedAt,
            geofence.distanceMeters,
            geofence.configuredRadiusMeters,
            geofence.geofenceOutcome,
            offlineCapturedAt
          );
        } else if (captureType === 'project_photo') {
          const resolvedPhotoUrl = payload.photoUrl || payload.photoDataUrl;
          if (!payload.projectId || !resolvedPhotoUrl) {
            throw new Error('projectId and photoUrl are required for offline photo sync.');
          }
          const photoProj = db.prepare('SELECT docket_id, latitude, longitude FROM projects WHERE id = ?').get(payload.projectId) as any;
          if (!photoProj) throw new Error('Referenced project not found.');
          if (isDocketIsolatedUser(req.user) && req.user?.docket_id && photoProj.docket_id !== req.user.docket_id) {
            throw new Error('Cross-docket photo sync prohibited.');
          }
          if (isProjectAssignedUser(req.user) && !isProjectAssignedToUser(req.user!.id, payload.projectId)) {
            throw new Error('Access denied: Field Officers and Engineers can only sync photos for assigned projects.');
          }
          const cfg = FieldGpsService.getEffectiveGeofenceConfig(payload.projectId, photoProj.docket_id);
          const geofence = evaluateSiteGeofence({
            siteLat: photoProj.latitude ?? null,
            siteLng: photoProj.longitude ?? null,
            radiusMeters: cfg.geofence_radius_meters,
            requiredAccuracyMeters: cfg.required_accuracy_meters,
            officerLat: lat,
            officerLng: lng,
            accuracyMeters: acc,
          });
          const safeCat = ['before_project', 'during_implementation', 'after_completion', 'inspection', 'defect'].includes(payload.photoCategory)
            ? payload.photoCategory
            : 'during_implementation';
          recordId = `photo-${crypto.randomUUID().slice(0, 8)}`;
          db.prepare(`
            INSERT INTO project_photos (
              id, project_id, photo_url, caption, description, latitude, longitude, accuracy_meters,
              captured_at, submitted_by_id, submitter_name, submitter_role,
              approval_status, verification_status, source_type, distance_from_site_meters,
              geofence_outcome, is_offline_submission, photo_category,
              original_file_name, original_mime_type, original_file_size_bytes,
              device_metadata_json, system_metadata_json
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_review', 'awaiting_verification', 'offline_sync', ?, ?, 1, ?, ?, ?, ?, ?, ?)
          `).run(
            recordId,
            payload.projectId,
            resolvedPhotoUrl,
            payload.caption || 'Offline Site Evidence Photograph',
            payload.description || null,
            lat,
            lng,
            acc,
            offlineCapturedAt,
            req.user!.id,
            req.user!.full_name,
            req.user!.role,
            geofence.distanceMeters,
            geofence.geofenceOutcome,
            safeCat,
            payload.originalFileName || null,
            payload.originalMimeType || null,
            payload.originalFileSizeBytes ? Number(payload.originalFileSizeBytes) : null,
            JSON.stringify({
              reportedCapturedAt: offlineCapturedAt,
              deviceLatitude: lat,
              deviceLongitude: lng,
              deviceAccuracyMeters: acc,
              originalFileName: payload.originalFileName || null,
              ...(payload.deviceMetadata && typeof payload.deviceMetadata === 'object' ? payload.deviceMetadata : {}),
            }),
            JSON.stringify({
              serverReceivedAt: new Date().toISOString(),
              syncedOffline: true,
              distanceFromSiteMeters: geofence.distanceMeters,
              geofenceOutcome: geofence.geofenceOutcome,
              verificationNotice: 'Uploaded photo — not independently verified until Engineer review',
            })
          );
        } else if (captureType === 'site_checkin') {
          if (!payload.projectId) {
            throw new Error('projectId is required for offline site_checkin sync.');
          }
          if (isProjectAssignedUser(req.user) && !isProjectAssignedToUser(req.user!.id, payload.projectId)) {
            throw new Error('Access denied: Field Officers and Engineers can only sync check-ins for assigned projects.');
          }
          const effPermStatus =
            payload.permissionStatus === 'granted' || payload.permissionStatus === 'denied' || payload.permissionStatus === 'unavailable'
              ? payload.permissionStatus
              : payload.permissionGranted === false
              ? 'denied'
              : lat !== null
              ? 'granted'
              : 'unavailable';
          const chkRes = FieldGpsService.recordSiteCheckIn({
            user: req.user!,
            projectId: payload.projectId,
            assignmentId: payload.assignmentId || null,
            checkinType: payload.checkinType === 'check_out' ? 'check_out' : 'check_in',
            linkedCheckinId: payload.linkedCheckinId || payload.checkInId || null,
            latitude: lat,
            longitude: lng,
            accuracyMeters: acc,
            permissionStatus: effPermStatus,
            deviceCapturedAt: offlineCapturedAt || payload.deviceCapturedAt || payload.capturedAt,
            notes: payload.notes || null,
            isOfflineSubmission: true,
            clientCaptureId,
            ipAddress: req.ip,
          });
          recordId = chkRes.checkin.id;
        } else {
          throw new Error(`Unsupported offline capture type: ${captureType}`);
        }

        db.prepare(`
          INSERT INTO field_sync_batches (
            id, client_capture_id, capture_type, payload_json, synced_record_id,
            gps_lat, gps_lng, photo_attached, submitted_by_id
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          `fsb-${crypto.randomUUID().slice(0, 8)}`,
          clientCaptureId,
          captureType,
          JSON.stringify(payload),
          recordId,
          lat,
          lng,
          payload.photoDataUrl || payload.photoUrl ? 1 : 0,
          req.user!.id
        );

        logAudit({
          userId: req.user?.id,
          userName: req.user?.full_name,
          userRole: req.user?.role,
          action: 'MOBILE_FIELD_SYNC_ITEM',
          resourceType: 'FIELD_SYNC',
          resourceId: recordId,
          details: { clientCaptureId, captureType, hasGps: Boolean(lat && lng), offlineCapturedAt },
        });

        results.push({ clientCaptureId, status: 'synced', recordId });
      } catch (err: any) {
        results.push({ clientCaptureId, status: 'error', error: err.message });
      }
    }

    res.json({
      processed: results.length,
      syncedCount: results.filter(r => r.status === 'synced').length,
      duplicateSkippedCount: results.filter(r => r.status === 'duplicate_skipped').length,
      errorCount: results.filter(r => r.status === 'error').length,
      results,
    });
  }
);

inspectionsRouter.get('/field/sync-history', authenticate, (req: AuthenticatedRequest, res) => {
  const isExec = ['governor', 'deputy_governor', 'sys_admin', 'auditor'].includes(req.user!.role);
  const rows = isExec
    ? db.prepare('SELECT id, client_capture_id, capture_type, synced_record_id, gps_lat, gps_lng, photo_attached, submitted_by_id, synced_at FROM field_sync_batches ORDER BY synced_at DESC LIMIT 50').all()
    : db.prepare('SELECT id, client_capture_id, capture_type, synced_record_id, gps_lat, gps_lng, photo_attached, submitted_by_id, synced_at FROM field_sync_batches WHERE submitted_by_id = ? ORDER BY synced_at DESC LIMIT 50').all(req.user!.id);
  res.json(rows);
});
