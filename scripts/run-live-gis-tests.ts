import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';
import express from 'express';
import dotenv from 'dotenv';

import { initDatabase, getDb } from '../server/db';
import { generateToken, hashPassword, type UserSession } from '../server/auth';
import {
  FieldGpsService,
  computeDistanceMeters,
  evaluateSiteGeofence,
  classifyFreshnessState,
} from '../server/services/FieldGpsService';
import { DocketProvisioningService } from '../server/services/DocketProvisioningService';
import { GisService } from '../server/services/GisService';
import { authRouter } from '../server/routes/auth';
import { docketsRouter } from '../server/routes/dockets';
import { projectsRouter } from '../server/routes/projects';
import { inspectionsRouter } from '../server/routes/inspections';
import { fieldGpsRouter } from '../server/routes/fieldGps';
import gisRouter from '../server/routes/gis';

dotenv.config();

interface TestResult {
  id: string;
  name: string;
  passed: boolean;
  details: string;
}

async function requestJson(
  baseUrl: string,
  method: string,
  path: string,
  token?: string,
  body?: any
): Promise<{ status: number; data: any }> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { status: res.status, data };
}

function createSyntheticUser(params: {
  id: string;
  payroll: string;
  name: string;
  email: string;
  role: string;
  designation: string;
  docketId: string | null;
}): { user: UserSession; token: string } {
  const db = getDb();
  const { hash, salt } = hashPassword('LiveGisTest#2026');
  const roleRow = db.prepare('SELECT permissions FROM roles WHERE role_key = ?').get(params.role) as any;
  const permissions: string[] = roleRow ? JSON.parse(roleRow.permissions || '[]') : [];

  db.prepare(`
    INSERT OR REPLACE INTO users (
      id, national_id_or_payroll, full_name, email, password_hash, salt,
      role, designation, docket_id, department_id, is_active, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 1, datetime('now'))
  `).run(
    params.id,
    params.payroll,
    params.name,
    params.email,
    hash,
    salt,
    params.role,
    params.designation,
    params.docketId
  );

  const user: UserSession = {
    id: params.id,
    national_id_or_payroll: params.payroll,
    full_name: params.name,
    email: params.email,
    role: params.role,
    designation: params.designation,
    docket_id: params.docketId,
    department_id: null,
    permissions,
  };

  const token = generateToken(user);
  return { user, token };
}

async function main() {
  initDatabase();
  GisService.initGis();
  FieldGpsService.initFieldGpsDatabase();
  DocketProvisioningService.provisionAllInitialDockets();

  const app = express();
  app.use(express.json({ limit: '15mb' }));
  app.use('/api/auth', authRouter);
  app.use('/api', docketsRouter);
  app.use('/api', projectsRouter);
  app.use('/api', inspectionsRouter);
  app.use('/api', fieldGpsRouter);
  app.use('/api/gis', gisRouter);

  const server = http.createServer(app);
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const address = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${address.port}/api`;

  const suffix = crypto.randomBytes(3).toString('hex');
  const results: TestResult[] = [];
  const createdUserIds: string[] = [];
  const createdProjectIds: string[] = [];
  const createdAssignmentIds: string[] = [];
  const createdSessionIds: string[] = [];
  const createdInspectionIds: string[] = [];
  const createdProgressIds: string[] = [];
  const createdPhotoIds: string[] = [];
  const createdSyncClientIds: string[] = [];

  try {
    const waterCecm = createSyntheticUser({
      id: `test-cecm-water-${suffix}`,
      payroll: `9101-${suffix}`,
      name: `Test Water CECM (${suffix})`,
      email: `test.cecm.water.${suffix}@elgeyomarakwet.go.ke`,
      role: 'cecm',
      designation: 'CECM Water & Environment',
      docketId: 'water-environment',
    });
    const roadsCecm = createSyntheticUser({
      id: `test-cecm-roads-${suffix}`,
      payroll: `9102-${suffix}`,
      name: `Test Roads CECM (${suffix})`,
      email: `test.cecm.roads.${suffix}@elgeyomarakwet.go.ke`,
      role: 'cecm',
      designation: 'CECM Roads & Public Works',
      docketId: 'roads-transport',
    });
    const waterEngineer = createSyntheticUser({
      id: `test-eng-water-${suffix}`,
      payroll: `9103-${suffix}`,
      name: `Test County Engineer (${suffix})`,
      email: `test.eng.water.${suffix}@elgeyomarakwet.go.ke`,
      role: 'engineer',
      designation: 'Project Civil Engineer',
      docketId: 'water-environment',
    });
    const waterOfficer = createSyntheticUser({
      id: `test-off-water-${suffix}`,
      payroll: `9104-${suffix}`,
      name: `Test Field Officer (${suffix})`,
      email: `test.off.water.${suffix}@elgeyomarakwet.go.ke`,
      role: 'field_officer',
      designation: 'Ward Field Officer',
      docketId: 'water-environment',
    });
    const unassignedOfficer = createSyntheticUser({
      id: `test-off-unassigned-${suffix}`,
      payroll: `9105-${suffix}`,
      name: `Unassigned Field Officer (${suffix})`,
      email: `test.off.unassigned.${suffix}@elgeyomarakwet.go.ke`,
      role: 'field_officer',
      designation: 'Other Ward Field Officer',
      docketId: 'water-environment',
    });

    createdUserIds.push(
      waterCecm.user.id,
      roadsCecm.user.id,
      waterEngineer.user.id,
      waterOfficer.user.id,
      unassignedOfficer.user.id
    );

    // -------------------------------------------------------------------
    // G1: Pure Math, Geofence Evaluation & Freshness Classification
    // -------------------------------------------------------------------
    {
      const siteLat = 0.6712;
      const siteLng = 35.5082;
      const zeroDist = computeDistanceMeters(siteLat, siteLng, siteLat, siteLng);
      assert.equal(Math.round(zeroDist), 0);

      const insideEval = evaluateSiteGeofence({
        siteLat,
        siteLng,
        radiusMeters: 150,
        requiredAccuracyMeters: 50,
        officerLat: 0.6715,
        officerLng: 35.5083,
        accuracyMeters: 12,
      });
      assert.equal(insideEval.geofenceOutcome, 'within_site_radius');
      assert.equal(insideEval.withinRadius, true);
      assert(insideEval.distanceMeters !== null && insideEval.distanceMeters < 150);

      const outsideEval = evaluateSiteGeofence({
        siteLat,
        siteLng,
        radiusMeters: 150,
        requiredAccuracyMeters: 50,
        officerLat: 0.6800,
        officerLng: 35.5150,
        accuracyMeters: 15,
      });
      assert.equal(outsideEval.geofenceOutcome, 'outside_site_radius');
      assert.equal(outsideEval.withinRadius, false);

      const lowAccEval = evaluateSiteGeofence({
        siteLat,
        siteLng,
        radiusMeters: 150,
        requiredAccuracyMeters: 50,
        officerLat: 0.6713,
        officerLng: 35.5082,
        accuracyMeters: 140,
      });
      assert.equal(lowAccEval.geofenceOutcome, 'low_accuracy');

      const missingEval = evaluateSiteGeofence({
        siteLat,
        siteLng,
        officerLat: null,
        officerLng: null,
      });
      assert.equal(missingEval.geofenceOutcome, 'location_unavailable');

      const nowMs = Date.now();
      assert.equal(
        classifyFreshnessState({
          sessionStatus: 'active',
          deviceCapturedAt: new Date(nowMs - 10_000).toISOString(),
          accuracyMeters: 14,
          isOfflineCapture: false,
          nowMs,
        }).state,
        'LIVE'
      );
      assert.equal(
        classifyFreshnessState({
          sessionStatus: 'active',
          deviceCapturedAt: new Date(nowMs - 10_000).toISOString(),
          accuracyMeters: 95,
          isOfflineCapture: false,
          nowMs,
        }).state,
        'LOW ACCURACY'
      );
      assert.equal(
        classifyFreshnessState({
          sessionStatus: 'active',
          deviceCapturedAt: new Date(nowMs - 240_000).toISOString(),
          accuracyMeters: 10,
          isOfflineCapture: false,
          nowMs,
        }).state,
        'STALE'
      );
      assert.equal(
        classifyFreshnessState({
          sessionStatus: 'stopped',
          deviceCapturedAt: new Date(nowMs - 5_000).toISOString(),
          accuracyMeters: 10,
          nowMs,
        }).state,
        'OFFLINE'
      );
      assert.equal(
        classifyFreshnessState({
          sessionStatus: 'permission_denied',
          nowMs,
        }).state,
        'LOCATION PERMISSION DENIED'
      );
      // Critical invariant: offline-captured synced point must NEVER show as LIVE
      const offlineFreshness = classifyFreshnessState({
        sessionStatus: 'active',
        deviceCapturedAt: new Date(nowMs - 5_000).toISOString(),
        accuracyMeters: 8,
        isOfflineCapture: true,
        nowMs,
      }).state;
      assert.notEqual(offlineFreshness, 'LIVE');
      assert.equal(offlineFreshness, 'STALE');

      results.push({
        id: 'G1',
        name: 'Haversine Geofence & 5-State Freshness Classification',
        passed: true,
        details: 'Verified Haversine math, 4 geofence outcomes, and all 5 freshness states including offline-never-LIVE guarantee.',
      });
    }

    // Create a Water project in Keiyo North for live GPS & verification testing
    const projRes = await requestJson(baseUrl, 'POST', '/projects', waterCecm.token, {
      title: `Chebara Intake Rehabilitation (${suffix})`,
      description: 'Live GPS test project',
      docketId: 'water-environment',
      projectCategory: 'Water Supply & Pipelines',
      subCounty: 'Keiyo North',
      ward: 'Kamariny',
      financialYear: '2025/2026',
      budgetAllocated: 8500000,
      latitude: 0.6712,
      longitude: 35.5082,
      assignedEngineerId: waterEngineer.user.id,
      assignedFieldOfficerId: waterOfficer.user.id,
    });
    assert.equal(projRes.status, 201);
    const projectId = projRes.data.id;
    createdProjectIds.push(projectId);

    // Move project to 'ongoing' so progress & verification tests operate cleanly
    const db = getDb();
    db.prepare("UPDATE projects SET status = 'ongoing', approval_status = 'approved' WHERE id = ?").run(projectId);

    // -------------------------------------------------------------------
    // G2: Consent Enforcement, Assignment & Live Session Lifecycle
    // -------------------------------------------------------------------
    {
      // 1. Reject session start without explicit consent
      const noConsentRes = await requestJson(baseUrl, 'POST', '/field-gps/sessions/start', waterOfficer.token, {
        projectId,
        consentGranted: false,
      });
      assert.equal(noConsentRes.status, 400);

      // 2. Issue formal field assignment
      const assignRes = await requestJson(baseUrl, 'POST', '/field-gps/assignments', waterEngineer.token, {
        projectId,
        officerUserId: waterOfficer.user.id,
        engineerUserId: waterEngineer.user.id,
        assignmentTitle: 'Intake Weir Concrete Pour Inspection',
      });
      assert.equal(assignRes.status, 201);
      const assignmentId = assignRes.data.assignment.id;
      createdAssignmentIds.push(assignmentId);

      // 3. Start consent-based live session
      const startRes = await requestJson(baseUrl, 'POST', '/field-gps/sessions/start', waterOfficer.token, {
        projectId,
        assignmentId,
        consentGranted: true,
        consentStatement: 'Explicit test work-assignment consent granted.',
      });
      assert.equal(startRes.status, 201);
      const sessionId = startRes.data.session.id;
      createdSessionIds.push(sessionId);

      // 4. Send valid within-geofence GPS ping
      const pingRes = await requestJson(baseUrl, 'POST', '/field-gps/locations/ping', waterOfficer.token, {
        sessionId,
        projectId,
        assignmentId,
        latitude: 0.6714,
        longitude: 35.5083,
        accuracyMeters: 11,
        deviceCapturedAt: new Date().toISOString(),
      });
      assert.equal(pingRes.status, 201);
      assert.equal(pingRes.data.snapshot.geofenceOutcome, 'within_site_radius');

      const liveList = await requestJson(baseUrl, 'GET', `/field-gps/live-officers?projectId=${projectId}`, waterEngineer.token);
      assert.equal(liveList.status, 200);
      const officerRow = liveList.data.officers.find((o: any) => o.officerId === waterOfficer.user.id);
      assert(officerRow, 'Officer should appear in live monitor');
      assert.equal(officerRow.freshnessState, 'LIVE');
      assert.equal(officerRow.geofenceOutcome, 'within_site_radius');

      // 5. Low accuracy ping -> LOW ACCURACY
      await requestJson(baseUrl, 'POST', '/field-gps/locations/ping', waterOfficer.token, {
        sessionId,
        projectId,
        assignmentId,
        latitude: 0.6714,
        longitude: 35.5083,
        accuracyMeters: 115,
        deviceCapturedAt: new Date().toISOString(),
      });
      const lowAccList = await requestJson(baseUrl, 'GET', `/field-gps/live-officers?projectId=${projectId}`, waterEngineer.token);
      assert.equal(
        lowAccList.data.officers.find((o: any) => o.officerId === waterOfficer.user.id)?.freshnessState,
        'LOW ACCURACY'
      );

      // 6. Stop session -> OFFLINE
      const stopRes = await requestJson(baseUrl, 'POST', `/field-gps/sessions/${sessionId}/stop`, waterOfficer.token, {
        reason: 'Work shift complete',
      });
      assert.equal(stopRes.status, 200);
      const stoppedList = await requestJson(baseUrl, 'GET', `/field-gps/live-officers?projectId=${projectId}`, waterEngineer.token);
      assert.equal(
        stoppedList.data.officers.find((o: any) => o.officerId === waterOfficer.user.id)?.freshnessState,
        'OFFLINE'
      );

      // 7. Permission denied -> LOCATION PERMISSION DENIED
      const deniedRes = await requestJson(baseUrl, 'POST', '/field-gps/sessions/permission-denied', waterOfficer.token, {
        projectId,
        assignmentId,
        errorMessage: 'User denied Geolocation',
      });
      assert.equal(deniedRes.status, 200);
      if (deniedRes.data.sessionId) createdSessionIds.push(deniedRes.data.sessionId);

      const deniedList = await requestJson(baseUrl, 'GET', `/field-gps/live-officers?projectId=${projectId}`, waterEngineer.token);
      assert.equal(
        deniedList.data.officers.find((o: any) => o.officerId === waterOfficer.user.id)?.freshnessState,
        'LOCATION PERMISSION DENIED'
      );

      results.push({
        id: 'G2',
        name: 'Consent Gate, Live Pings, Low Accuracy, Stop & Permission Denied States',
        passed: true,
        details: 'Verified 400 on missing consent, LIVE ping within radius, LOW ACCURACY fallback, OFFLINE on stop, and LOCATION PERMISSION DENIED state.',
      });
    }

    // -------------------------------------------------------------------
    // G3: Geofence Configuration & Strict RBAC Scoping
    // -------------------------------------------------------------------
    {
      // Engineer updates geofence for corridor project
      const cfgOk = await requestJson(baseUrl, 'PUT', `/field-gps/geofence-config/${projectId}`, waterEngineer.token, {
        geofenceRadiusMeters: 600,
        requiredAccuracyMeters: 40,
        staleAfterSeconds: 180,
        offlineAfterSeconds: 600,
      });
      assert.equal(cfgOk.status, 200);
      assert.equal(cfgOk.data.config.geofence_radius_meters, 600);

      // Field Officer cannot modify geofence policy -> 403
      const cfgFieldDeny = await requestJson(baseUrl, 'PUT', `/field-gps/geofence-config/${projectId}`, waterOfficer.token, {
        geofenceRadiusMeters: 5000,
      });
      assert.equal(cfgFieldDeny.status, 403);

      // Cross-docket Roads CECM cannot modify Water geofence -> 403
      const cfgCrossDeny = await requestJson(baseUrl, 'PUT', `/field-gps/geofence-config/${projectId}`, roadsCecm.token, {
        geofenceRadiusMeters: 500,
      });
      assert.equal(cfgCrossDeny.status, 403);

      // Unassigned field officer cannot view verification panel -> 403
      const panelDeny = await requestJson(
        baseUrl,
        'GET',
        `/field-gps/projects/${projectId}/verification-panel`,
        unassignedOfficer.token
      );
      assert.equal(panelDeny.status, 403);

      results.push({
        id: 'G3',
        name: 'Configurable Geofence Policy & Strict RBAC Isolation',
        passed: true,
        details: 'Verified Engineer geofence update (200), Field Officer 403, Cross-Docket CECM 403, and Unassigned Officer 403.',
      });
    }

    // -------------------------------------------------------------------
    // G4: Submissions, Offline Timestamped Sync & Non-Auto-Completion
    // -------------------------------------------------------------------
    let inspId = '';
    let progId = '';
    {
      // 1. Inspection outside 600m radius
      const inspRes = await requestJson(baseUrl, 'POST', '/inspections', waterOfficer.token, {
        projectId,
        inspectionDate: new Date().toISOString().slice(0, 10),
        snagsIdentified: 'Formwork bracing check pending',
        workmanshipRating: 4,
        recommendation: 'Verify shuttering bolts before pour',
        status: 'conditional',
        latitude: 0.6820,
        longitude: 35.5190,
        accuracyMeters: 15,
      });
      assert.equal(inspRes.status, 201);
      assert.equal(inspRes.data.verificationStatus, 'awaiting_verification');
      assert.equal(inspRes.data.geofence.geofenceOutcome, 'outside_site_radius');
      inspId = inspRes.data.id;
      createdInspectionIds.push(inspId);

      // 2. Progress report at 100% must remain awaiting_verification and NOT auto-complete project
      const progRes = await requestJson(baseUrl, 'POST', `/projects/${projectId}/progress-reports`, waterOfficer.token, {
        progressPercentage: 100,
        workCompleted: 'Main intake concrete pour reported complete by field team.',
        latitude: 0.6713,
        longitude: 35.5082,
        accuracyMeters: 12,
      });
      assert.equal(progRes.status, 201);
      assert.equal(progRes.data.verificationStatus, 'awaiting_verification');
      progId = progRes.data.id;
      createdProgressIds.push(progId);

      const projCheck = db.prepare('SELECT status, verified_progress_percentage FROM projects WHERE id = ?').get(projectId) as any;
      assert.equal(projCheck.status, 'ongoing', 'GPS/progress submission must NEVER auto-complete project');
      assert.equal(Number(projCheck.verified_progress_percentage), 0);

      // 3. Offline batch sync preserving original capturedAt timestamp + idempotency check
      const historicalTs = new Date(Date.now() - 45 * 60 * 1000).toISOString();
      const clientIdInsp = `offline-insp-${suffix}`;
      const clientIdPhoto = `offline-photo-${suffix}`;
      createdSyncClientIds.push(clientIdInsp, clientIdPhoto);

      const syncPayload = {
        items: [
          {
            clientCaptureId: clientIdInsp,
            captureType: 'inspection',
            capturedAt: historicalTs,
            payload: {
              projectId,
              inspectionDate: historicalTs.slice(0, 10),
              workmanshipRating: 5,
              recommendation: 'Offline queued morning check',
              status: 'passed',
              latitude: 0.6712,
              longitude: 35.5082,
              accuracyMeters: 14,
            },
          },
          {
            clientCaptureId: clientIdPhoto,
            captureType: 'project_photo',
            capturedAt: historicalTs,
            payload: {
              projectId,
              caption: 'Offline Geotagged Valve Chamber',
              photoDataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
              latitude: 0.6712,
              longitude: 35.5082,
              accuracyMeters: 16,
            },
          },
        ],
      };

      const sync1 = await requestJson(baseUrl, 'POST', '/field/sync', waterOfficer.token, syncPayload);
      assert.equal(sync1.status, 200);
      assert.equal(sync1.data.syncedCount, 2);
      const syncedInspId = sync1.data.results[0].recordId;
      const syncedPhotoId = sync1.data.results[1].recordId;
      createdInspectionIds.push(syncedInspId);
      createdPhotoIds.push(syncedPhotoId);

      const syncedInspRow = db.prepare('SELECT offline_captured_at, is_offline_submission FROM inspections WHERE id = ?').get(syncedInspId) as any;
      assert.equal(syncedInspRow.is_offline_submission, 1);
      assert.equal(syncedInspRow.offline_captured_at, historicalTs);

      // Replay same batch -> duplicate_skipped
      const sync2 = await requestJson(baseUrl, 'POST', '/field/sync', waterOfficer.token, syncPayload);
      assert.equal(sync2.status, 200);
      assert.equal(sync2.data.duplicateSkippedCount, 2);

      results.push({
        id: 'G4',
        name: 'Geofenced Submissions, Offline Historical Sync & Idempotency',
        passed: true,
        details: 'Verified awaiting_verification state, preserved offline_captured_at timestamp, idempotent replay skip, and no project auto-completion.',
      });
    }

    // -------------------------------------------------------------------
    // G5: Engineer Verification Decisions & Supervisor Feedback
    // -------------------------------------------------------------------
    {
      // Field officer cannot verify -> 403
      const fieldVerifyDeny = await requestJson(
        baseUrl,
        'POST',
        `/field-gps/submissions/inspection/${inspId}/verify`,
        waterOfficer.token,
        { decision: 'verified', notes: 'Self-approval attempt' }
      );
      assert.equal(fieldVerifyDeny.status, 403);

      // Engineer verifies progress -> updates verified_progress_percentage, still NEVER auto-completes project!
      const engVerifyProg = await requestJson(
        baseUrl,
        'POST',
        `/field-gps/submissions/progress/${progId}/verify`,
        waterEngineer.token,
        { decision: 'verified', notes: 'Confirmed concrete pour quality on site.' }
      );
      assert.equal(engVerifyProg.status, 200);
      assert.equal(engVerifyProg.data.project.status, 'ongoing', 'Engineer verifying 100% progress must NOT bypass handover/completion transition');
      assert.equal(Number(engVerifyProg.data.project.verified_progress_percentage), 100);

      // Rejection / evidence_requested requires notes -> 400 if empty
      const missingNotes = await requestJson(
        baseUrl,
        'POST',
        `/field-gps/submissions/inspection/${inspId}/verify`,
        waterEngineer.token,
        { decision: 'evidence_requested', notes: '' }
      );
      assert.equal(missingNotes.status, 400);

      // Engineer requests additional evidence with notes -> 200
      const reqEvid = await requestJson(
        baseUrl,
        'POST',
        `/field-gps/submissions/inspection/${inspId}/verify`,
        waterEngineer.token,
        { decision: 'evidence_requested', notes: 'Please retake photo inside 150m weir radius with clear rebar view.' }
      );
      assert.equal(reqEvid.status, 200);

      // Engineer rejects offline photo with clear reason -> 200
      const rejPhoto = await requestJson(
        baseUrl,
        'POST',
        `/field-gps/submissions/photo/${createdPhotoIds[0]}/verify`,
        waterEngineer.token,
        { decision: 'rejected', notes: 'Blurry lens capture — submit daylight photo.' }
      );
      assert.equal(rejPhoto.status, 200);

      // Verification panel returns complete history
      const panelRes = await requestJson(
        baseUrl,
        'GET',
        `/field-gps/projects/${projectId}/verification-panel`,
        waterEngineer.token
      );
      assert.equal(panelRes.status, 200);
      assert(panelRes.data.inspections.some((i: any) => i.id === inspId && i.verification_status === 'evidence_requested'));
      assert(panelRes.data.progressUpdates.some((u: any) => u.id === progId && u.verification_status === 'verified'));
      assert(panelRes.data.photos.some((ph: any) => ph.id === createdPhotoIds[0] && ph.verification_status === 'rejected'));

      results.push({
        id: 'G5',
        name: 'Engineer Verification Workflow (Verify / Reject / Request Evidence)',
        passed: true,
        details: 'Verified 403 self-verify guard, required notes enforcement, verified/evidence_requested/rejected persistence, and project status protection.',
      });
    }

    console.log('\nEMC 360 — LIVE GIS & FIELD VERIFICATION TEST SUMMARY\n');
    for (const r of results) {
      console.log(`✔ [PASS] [${r.id}] ${r.name}`);
      console.log(`         ${r.details}\n`);
    }
    console.log(`ALL ${results.length}/${results.length} LIVE GIS & FIELD GPS TESTS PASSED.`);
  } finally {
    const db = getDb();
    try {
      for (const cid of createdSyncClientIds) {
        db.prepare('DELETE FROM field_sync_batches WHERE client_capture_id = ?').run(cid);
      }
      for (const sid of createdSessionIds) {
        db.prepare('DELETE FROM field_officer_locations WHERE session_id = ?').run(sid);
        db.prepare('DELETE FROM location_sharing_sessions WHERE id = ?').run(sid);
      }
      for (const aid of createdAssignmentIds) {
        db.prepare('DELETE FROM field_assignments WHERE id = ?').run(aid);
      }
      for (const phId of createdPhotoIds) {
        db.prepare('DELETE FROM project_photos WHERE id = ?').run(phId);
      }
      for (const prId of createdProgressIds) {
        db.prepare('DELETE FROM project_progress_updates WHERE id = ?').run(prId);
      }
      for (const inId of createdInspectionIds) {
        db.prepare('DELETE FROM inspections WHERE id = ?').run(inId);
      }
      for (const pid of createdProjectIds) {
        db.prepare('DELETE FROM geofence_configurations WHERE scope_type = ? AND scope_id = ?').run('project', pid);
        db.prepare('DELETE FROM field_officer_locations WHERE project_id = ?').run(pid);
        db.prepare('DELETE FROM location_sharing_sessions WHERE project_id = ?').run(pid);
        db.prepare('DELETE FROM field_assignments WHERE project_id = ?').run(pid);
        db.prepare('DELETE FROM project_photos WHERE project_id = ?').run(pid);
        db.prepare('DELETE FROM project_progress_updates WHERE project_id = ?').run(pid);
        db.prepare('DELETE FROM inspections WHERE project_id = ?').run(pid);
        db.prepare('DELETE FROM project_assignments WHERE project_id = ?').run(pid);
        db.prepare('DELETE FROM spatial_features WHERE linked_project_id = ?').run(pid);
        db.prepare('DELETE FROM notifications WHERE related_record_id = ?').run(pid);
        db.prepare('DELETE FROM activity_feed WHERE related_record_id = ?').run(pid);
        db.prepare('DELETE FROM county_events WHERE related_record_id = ?').run(pid);
        db.prepare('DELETE FROM projects WHERE id = ?').run(pid);
      }
      for (const uid of createdUserIds) {
        db.prepare('DELETE FROM field_officer_locations WHERE user_id = ?').run(uid);
        db.prepare('DELETE FROM location_sharing_sessions WHERE user_id = ?').run(uid);
        db.prepare('DELETE FROM field_assignments WHERE officer_user_id = ? OR engineer_user_id = ?').run(uid, uid);
        db.prepare('DELETE FROM notifications WHERE user_id = ?').run(uid);
        db.prepare('DELETE FROM audit_logs WHERE user_id = ?').run(uid);
        db.prepare('DELETE FROM users WHERE id = ?').run(uid);
      }
    } catch (cleanupErr) {
      console.error('[Live GIS Test Cleanup Warning]:', cleanupErr);
    }
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
}

main()
  .then(() => process.exit(0))
  .catch(err => {
    console.error('\n✖ LIVE GIS TEST FAILURE:', err);
    process.exit(1);
  });
