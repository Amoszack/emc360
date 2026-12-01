import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';
import express from 'express';
import dotenv from 'dotenv';

import { initDatabase, getDb } from '../server/db';
import { generateToken, hashPassword, type UserSession } from '../server/auth';
import { DocketProvisioningService } from '../server/services/DocketProvisioningService';
import { GisService } from '../server/services/GisService';
import { FinanceService } from '../server/services/FinanceService';
import { HrService } from '../server/services/HrService';
import { CitizenService } from '../server/services/CitizenService';
import { AiIntelligenceService } from '../server/services/AiIntelligenceService';
import { BackupService } from '../server/services/BackupService';
import { PilotService } from '../server/services/PilotService';
import { OperationalMonitoringService } from '../server/services/OperationalMonitoringService';
import { DigitalWorkflowService } from '../server/services/DigitalWorkflowService';
import { PerformanceService } from '../server/services/PerformanceService';
import { AssetService } from '../server/services/AssetService';
import { FinanceAnalyticsService } from '../server/services/FinanceAnalyticsService';
import { EmergencyService } from '../server/services/EmergencyService';
import { SectorIntelligenceService } from '../server/services/SectorIntelligenceService';
import { InteroperabilityService } from '../server/services/InteroperabilityService';
import { HealthOperationsService } from '../server/services/HealthOperationsService';
import { DocketOperationsService } from '../server/services/DocketOperationsService';
import { ServiceDeliveryEngine } from '../server/services/ServiceDeliveryEngine';

import { authRouter } from '../server/routes/auth';
import { docketsRouter } from '../server/routes/dockets';
import { projectsRouter } from '../server/routes/projects';
import { usersRouter } from '../server/routes/users';
import { auditRouter } from '../server/routes/audit';
import { monitoringRouter } from '../server/routes/monitoring';
import { pilotRouter } from '../server/routes/pilot';
import { securityRouter } from '../server/routes/security';
import { executiveRouter } from '../server/routes/executive';
import gisRouter from '../server/routes/gis';
import { financeRouter } from '../server/routes/finance';
import { budgetsRouter } from '../server/routes/budgets';
import { inspectionsRouter } from '../server/routes/inspections';
import { healthOperationsRouter } from '../server/routes/healthOperations';
import { docketOperationsRouter } from '../server/routes/docketOperations';
import { serviceDeliveryRouter } from '../server/routes/serviceDelivery';
import { metricsRouter } from '../server/routes/metrics';
import { cecmRouter } from '../server/routes/cecm';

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
  const { hash, salt } = hashPassword('TestPass#2026');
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

  return {
    user,
    token: generateToken(user),
  };
}

async function main() {
  console.log('======================================================================');
  console.log(' EMC 360 — ELGEYO-MARAKWET COUNTY GOVERNMENT');
  console.log(' UNIVERSAL DOCKET PROJECT TRACKING & MONITORING TEST SUITE');
  console.log('======================================================================\n');

  initDatabase();
  GisService.initGis();
  DocketProvisioningService.provisionAllInitialDockets();
  FinanceService.initFinanceDatabase();
  HrService.initHrDatabase();
  CitizenService.initCitizenDatabase();
  AiIntelligenceService.initAiDatabase();
  BackupService.initBackupStorage();
  PilotService.initPilotDatabase();
  OperationalMonitoringService.initMonitoringDatabase();
  DigitalWorkflowService.initWorkflowDatabase();
  PerformanceService.initPerformanceDatabase();
  AssetService.initAssetDatabase();
  FinanceAnalyticsService.initRevenueDatabase();
  EmergencyService.initEmergencyDatabase();
  SectorIntelligenceService.initSectorDatabase();
  InteroperabilityService.initInteroperabilityDatabase();
  HealthOperationsService.init();
  DocketOperationsService.init();
  ServiceDeliveryEngine.init();

  const app = express();
  app.use(express.json({ limit: '10mb' }));
  app.use('/api', authRouter);
  app.use('/api', docketsRouter);
  app.use('/api', projectsRouter);
  app.use('/api', usersRouter);
  app.use('/api', auditRouter);
  app.use('/api', monitoringRouter);
  app.use('/api', pilotRouter);
  app.use('/api', securityRouter);
  app.use('/api', executiveRouter);
  app.use('/api/gis', gisRouter);
  app.use('/api', gisRouter);
  app.use('/api', financeRouter);
  app.use('/api', budgetsRouter);
  app.use('/api', inspectionsRouter);
  app.use('/api', healthOperationsRouter);
  app.use('/api', docketOperationsRouter);
  app.use('/api', serviceDeliveryRouter);
  app.use('/api', metricsRouter);
  app.use('/api', cecmRouter);

  const server = http.createServer(app);
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', () => resolve()));
  const address = server.address();
  assert(address && typeof address === 'object', 'Failed to bind ephemeral test port');
  const baseUrl = `http://127.0.0.1:${address.port}/api`;

  const suffix = crypto.randomBytes(3).toString('hex');
  const testUserIds: string[] = [];
  const createdProjectIds: string[] = [];
  const createdCategoryIds: string[] = [];
  const createdInspectionIds: string[] = [];
  const results: TestResult[] = [];

  try {
    const db = getDb();

    const governorId = `usr-utst-gov-${suffix}`;
    const waterCecmId = `usr-utst-wtr-${suffix}`;
    const roadsCecmId = `usr-utst-rds-${suffix}`;
    const assignedFoId = `usr-utst-fo1-${suffix}`;
    const unassignedFoId = `usr-utst-fo2-${suffix}`;

    testUserIds.push(governorId, waterCecmId, roadsCecmId, assignedFoId, unassignedFoId);

    const governor = createSyntheticUser({
      id: governorId,
      payroll: `UTST-GOV-${suffix}`,
      name: 'Universal Test Governor',
      email: `utst.gov.${suffix}@emc.test`,
      role: 'governor',
      designation: 'Governor (Test)',
      docketId: null,
    });
    const waterCecm = createSyntheticUser({
      id: waterCecmId,
      payroll: `UTST-WTR-${suffix}`,
      name: 'Universal Test Water CECM',
      email: `utst.water.${suffix}@emc.test`,
      role: 'cecm',
      designation: 'CECM Water & Environment (Test)',
      docketId: 'water-environment',
    });
    const roadsCecm = createSyntheticUser({
      id: roadsCecmId,
      payroll: `UTST-RDS-${suffix}`,
      name: 'Universal Test Roads CECM',
      email: `utst.roads.${suffix}@emc.test`,
      role: 'cecm',
      designation: 'CECM Roads & Transport (Test)',
      docketId: 'roads-transport',
    });
    const assignedFo = createSyntheticUser({
      id: assignedFoId,
      payroll: `UTST-FO1-${suffix}`,
      name: 'Universal Test Assigned FO',
      email: `utst.fo1.${suffix}@emc.test`,
      role: 'field_officer',
      designation: 'Field Engineer Water (Test)',
      docketId: 'water-environment',
    });
    const unassignedFo = createSyntheticUser({
      id: unassignedFoId,
      payroll: `UTST-FO2-${suffix}`,
      name: 'Universal Test Unassigned FO',
      email: `utst.fo2.${suffix}@emc.test`,
      role: 'field_officer',
      designation: 'Field Officer Water (Test)',
      docketId: 'water-environment',
    });

    // -------------------------------------------------------------------
    // P1: Unauthenticated Access Blocked (401) & Seeded Docket Categories
    // -------------------------------------------------------------------
    {
      const unauth1 = await requestJson(baseUrl, 'GET', '/projects');
      const unauth2 = await requestJson(baseUrl, 'GET', '/projects/categories');
      const unauth3 = await requestJson(baseUrl, 'GET', '/projects/dashboard/analytics');
      assert.equal(unauth1.status, 401);
      assert.equal(unauth2.status, 401);
      assert.equal(unauth3.status, 401);

      const waterCats = await requestJson(baseUrl, 'GET', '/projects/categories', waterCecm.token);
      assert.equal(waterCats.status, 200);
      assert(Array.isArray(waterCats.data) && waterCats.data.length > 0);
      assert(waterCats.data.every((c: any) => c.docket_id === 'water-environment'));

      const govCats = await requestJson(baseUrl, 'GET', '/projects/categories', governor.token);
      assert.equal(govCats.status, 200);
      const distinctDockets = new Set(govCats.data.map((c: any) => c.docket_id));
      assert(distinctDockets.size >= 8, `Expected categories seeded across dockets, found ${distinctDockets.size}`);

      results.push({
        id: 'P1',
        name: 'Auth Guard (401) & Multi-Docket Category Seeding',
        passed: true,
        details: `401 enforced on unauthenticated calls; Governor sees categories across ${distinctDockets.size} dockets; Water CECM scoped to ${waterCats.data.length} water categories.`,
      });
    }

    // -------------------------------------------------------------------
    // P2: Configurable Docket Categories CRUD & Cross-Docket 403 Guard
    // -------------------------------------------------------------------
    const customCatName = `Solar Borehole Desalination (${suffix})`;
    let customCatId = '';
    {
      const createCat = await requestJson(baseUrl, 'POST', '/projects/categories', waterCecm.token, {
        docketId: 'water-environment',
        categoryName: customCatName,
        projectTypes: ['New Drilling', 'Solar Hybridization'],
        description: 'Synthetic test water category',
      });
      assert.equal(createCat.status, 201);
      assert.equal(createCat.data.category_name, customCatName);
      customCatId = createCat.data.id;
      createdCategoryIds.push(customCatId);

      // Roads CECM blocked from mutating Water category
      const crossPatch = await requestJson(
        baseUrl,
        'PATCH',
        `/projects/categories/${customCatId}`,
        roadsCecm.token,
        { isActive: false }
      );
      assert.equal(crossPatch.status, 403);

      // Toggle inactive then active as Water CECM
      const toggleOff = await requestJson(
        baseUrl,
        'PATCH',
        `/projects/categories/${customCatId}`,
        waterCecm.token,
        { isActive: false }
      );
      assert.equal(toggleOff.status, 200);
      assert.equal(toggleOff.data.is_active, 0);

      const toggleOn = await requestJson(
        baseUrl,
        'PATCH',
        `/projects/categories/${customCatId}`,
        waterCecm.token,
        { isActive: true }
      );
      assert.equal(toggleOn.status, 200);
      assert.equal(toggleOn.data.is_active, 1);

      results.push({
        id: 'P2',
        name: 'Configurable Project Categories CRUD & Cross-Docket Isolation',
        passed: true,
        details: `Created & toggled category "${customCatName}"; cross-docket PATCH returned 403.`,
      });
    }

    // -------------------------------------------------------------------
    // P3: Project Registration, Initial Docs, History & Auto GIS Sync
    // -------------------------------------------------------------------
    let mainProjectId = '';
    let mainProjectCode = '';
    {
      const createRes = await requestJson(baseUrl, 'POST', '/projects', waterCecm.token, {
        title: `Test Kamariny Solar Water Supply (${suffix})`,
        description: 'End-to-end automated verification project in Kamariny Ward.',
        docketId: 'water-environment',
        projectCategory: customCatName,
        projectType: 'Solar Hybridization',
        developmentProgramme: 'County Rural Water Access Programme',
        subCounty: 'Keiyo North',
        ward: 'Kamariny',
        villageLocality: 'Kamariny Centre',
        financialYear: '2025/2026',
        budgetAllocated: 12500000,
        contractSum: 11800000,
        fundingSource: 'County Development Vote',
        budgetClassification: 'development',
        contractorName: `Rift Hydro Engineering (${suffix})`,
        contractorPin: 'P051999888Z',
        contractorContact: '0700112233',
        implementingAgency: 'Department of Water & Environment',
        procurementRef: `EMC/WTR/TND/${suffix}`,
        startDate: '2025-07-01',
        expectedEndDate: '2026-06-30',
        latitude: 0.6812,
        longitude: 35.5123,
        assignedFieldOfficerId: assignedFo.user.id,
        milestones: [
          { title: 'Hydrogeological Survey & Casing', dueDate: '2025-09-30', weightPercentage: 50 },
          { title: 'Solar Array & Elevated Tank Commissioning', dueDate: '2026-04-30', weightPercentage: 50 },
        ],
        initialDocuments: [
          {
            docType: 'proposal',
            title: 'Approved Feasibility Study',
            fileName: 'feasibility.pdf',
            fileUrlOrData: 'data:text/plain;base64,RU1DMzYwLVRlc3QtRG9j',
            mimeType: 'application/pdf',
          },
        ],
      });
      assert.equal(createRes.status, 201);
      assert(createRes.data.projectCode.startsWith('EMC/'), 'Project code must start with EMC/');
      mainProjectId = createRes.data.id;
      mainProjectCode = createRes.data.projectCode;
      createdProjectIds.push(mainProjectId);

      // Verify project detail includes initial statusHistory + documents
      const detail = await requestJson(baseUrl, 'GET', `/projects/${mainProjectId}`, waterCecm.token);
      assert.equal(detail.status, 200);
      assert.equal(detail.data.status, 'planning');
      assert.equal(detail.data.verified_progress_percentage, 0);
      assert(detail.data.statusHistory.length >= 1);
      assert.equal(detail.data.statusHistory[0].to_status, 'planning');
      assert(detail.data.documents.length === 1);

      // Verify auto GIS sync & ?projectCategory= filter
      const gisFiltered = await requestJson(
        baseUrl,
        'GET',
        `/gis/features?projectCategory=${encodeURIComponent(customCatName)}`,
        waterCecm.token
      );
      assert.equal(gisFiltered.status, 200);
      const matched = gisFiltered.data.features.find((f: any) => f.properties.linkedProjectId === mainProjectId);
      assert(matched, 'Synced spatial feature not returned under ?projectCategory filter');
      assert.equal(matched.properties.projectCategory, customCatName);

      results.push({
        id: 'P3',
        name: 'Project Registration, History, Initial Docs & GIS Category Sync',
        passed: true,
        details: `Registered ${mainProjectCode} with initial planning history, 1 document, 2 milestones, and synced GIS feature filterable by category.`,
      });
    }

    // -------------------------------------------------------------------
    // P4: Cross-Docket Isolation & Field Officer Assignment Guards
    // -------------------------------------------------------------------
    {
      const crossRead = await requestJson(baseUrl, 'GET', `/projects/${mainProjectId}`, roadsCecm.token);
      assert.equal(crossRead.status, 403);

      const crossPatch = await requestJson(baseUrl, 'PATCH', `/projects/${mainProjectId}`, roadsCecm.token, {
        contractorName: 'Unauthorized Contractor',
      });
      assert.equal(crossPatch.status, 403);

      const unassignedRead = await requestJson(baseUrl, 'GET', `/projects/${mainProjectId}`, unassignedFo.token);
      assert.equal(unassignedRead.status, 403);

      const assignedRead = await requestJson(baseUrl, 'GET', `/projects/${mainProjectId}`, assignedFo.token);
      assert.equal(assignedRead.status, 200);
      assert.equal(assignedRead.data.financialSummary, null, 'Field officers must not receive financialSummary');

      // Field officer cannot register new project, read financial summary, or mutate budget
      const foCreate = await requestJson(baseUrl, 'POST', '/projects', assignedFo.token, {
        title: 'Blocked FO Project',
        docketId: 'water-environment',
        subCounty: 'Keiyo North',
        ward: 'Kamariny',
        financialYear: '2025/2026',
      });
      assert.equal(foCreate.status, 403);

      const foFinSummary = await requestJson(baseUrl, 'GET', '/projects/financials/summary', assignedFo.token);
      assert.equal(foFinSummary.status, 403);

      const foBudgetPatch = await requestJson(baseUrl, 'PATCH', `/projects/${mainProjectId}`, assignedFo.token, {
        expenditureToDate: 999999,
      });
      assert.equal(foBudgetPatch.status, 403);

      results.push({
        id: 'P4',
        name: 'Strict Cross-Docket & Project Assignment ABAC Guards (403)',
        passed: true,
        details: 'Roads CECM, unassigned FO, and FO attempts to create projects or read/mutate financials all returned 403.',
      });
    }

    // -------------------------------------------------------------------
    // P5: 11-Stage Lifecycle Transitions, Handover & Role Guards
    // -------------------------------------------------------------------
    {
      // Field officer blocked from approving/transitioning supervisor stages
      const foApprove = await requestJson(baseUrl, 'POST', `/projects/${mainProjectId}/transition`, assignedFo.token, {
        toStatus: 'approved',
      });
      assert.equal(foApprove.status, 403);

      // Submit for review -> Approve (Governor) -> Ongoing -> Under Inspection -> Requires Intervention -> Ongoing -> Complete -> Handed Over
      const t1 = await requestJson(baseUrl, 'POST', `/projects/${mainProjectId}/transition`, waterCecm.token, {
        toStatus: 'submitted_for_review',
        reasonNotes: 'Submitted for executive sign-off',
      });
      assert.equal(t1.status, 200);
      assert.equal(t1.data.project.status, 'submitted_for_review');

      const t2 = await requestJson(baseUrl, 'POST', `/projects/${mainProjectId}/transition`, governor.token, {
        toStatus: 'approved',
        reasonNotes: 'Approved for procurement and commencement',
      });
      assert.equal(t2.status, 200);
      assert.equal(t2.data.project.status, 'approved');

      const t3 = await requestJson(baseUrl, 'POST', `/projects/${mainProjectId}/transition`, waterCecm.token, {
        toStatus: 'ongoing',
        reasonNotes: 'Contractor mobilized on site',
      });
      assert.equal(t3.status, 200);

      const t4 = await requestJson(baseUrl, 'POST', `/projects/${mainProjectId}/transition`, waterCecm.token, {
        toStatus: 'requires_intervention',
        reasonNotes: 'Rig casing reinforcement required',
      });
      assert.equal(t4.status, 200);
      assert.equal(t4.data.project.status, 'requires_intervention');

      const t5 = await requestJson(baseUrl, 'POST', `/projects/${mainProjectId}/transition`, waterCecm.token, {
        toStatus: 'ongoing',
        reasonNotes: 'Resumed works after technical resolution',
      });
      assert.equal(t5.status, 200);

      results.push({
        id: 'P5',
        name: '11-Stage Lifecycle Transitions, Role Guards & Immutable History',
        passed: true,
        details: 'Verified planning -> submitted_for_review -> approved -> ongoing -> requires_intervention -> ongoing transitions and field officer 403.',
      });
    }

    // -------------------------------------------------------------------
    // P6: Immutable Field Progress Updates & Supervisor Verify/Reject
    // -------------------------------------------------------------------
    {
      // Assigned FO submits 45% field report -> must remain unverified (`awaiting_verification`), verified_progress_percentage still 0
      const rep1 = await requestJson(
        baseUrl,
        'POST',
        `/projects/${mainProjectId}/progress-reports`,
        assignedFo.token,
        {
          progressPercentage: 45,
          workCompleted: 'Borehole drilling completed to 140m depth.',
          reportingPeriod: '2026-01',
          latitude: 0.6812,
          longitude: 35.5123,
        }
      );
      assert.equal(rep1.status, 201);
      assert.equal(rep1.data.verificationStatus, 'awaiting_verification');

      const midCheck = await requestJson(baseUrl, 'GET', `/projects/${mainProjectId}`, waterCecm.token);
      assert.equal(midCheck.data.progress_percentage, 45);
      assert.equal(midCheck.data.verified_progress_percentage, 0, 'Unverified field update must NOT change verified baseline');

      // CECM rejects rep1 -> headline progress_percentage reverts to 0
      const rej1 = await requestJson(
        baseUrl,
        'POST',
        `/projects/${mainProjectId}/progress-reports/${rep1.data.id}/verify`,
        waterCecm.token,
        { decision: 'rejected', notes: 'Attach pump test log before sign-off' }
      );
      assert.equal(rej1.status, 200);
      assert.equal(rej1.data.project.progress_percentage, 0);
      assert.equal(rej1.data.project.verified_progress_percentage, 0);

      // Assigned FO submits 65% report with evidence -> CECM verifies -> verified baseline becomes 65%
      const rep2 = await requestJson(
        baseUrl,
        'POST',
        `/projects/${mainProjectId}/progress-reports`,
        assignedFo.token,
        {
          progressPercentage: 65,
          workCompleted: 'Pump test certified and elevated steel tower erected.',
          reportingPeriod: '2026-02',
        }
      );
      assert.equal(rep2.status, 201);

      const ver2 = await requestJson(
        baseUrl,
        'POST',
        `/projects/${mainProjectId}/progress-reports/${rep2.data.id}/verify`,
        waterCecm.token,
        { decision: 'verified', notes: 'Verified against engineering test sheet' }
      );
      assert.equal(ver2.status, 200);
      assert.equal(ver2.data.project.verified_progress_percentage, 65);
      assert.equal(ver2.data.project.progress_percentage, 65);

      const feedRes = await requestJson(
        baseUrl,
        'GET',
        `/projects/progress-updates/feed?projectId=${mainProjectId}`,
        waterCecm.token
      );
      assert.equal(feedRes.status, 200);
      assert.equal(feedRes.data.length, 2, 'Immutable history must preserve both rejected and verified reports');

      results.push({
        id: 'P6',
        name: 'Immutable Progress Reporting & Supervisor Verify/Reject Workflow',
        passed: true,
        details: 'Verified unverified isolation (45% reported vs 0% verified), rejection revert to 0%, and supervisor approval updating baseline to 65%.',
      });
    }

    // -------------------------------------------------------------------
    // P7: Documents, Photos Verification, Inspections, Completion & Handover
    // -------------------------------------------------------------------
    {
      const docUpload = await requestJson(baseUrl, 'POST', `/projects/${mainProjectId}/documents`, assignedFo.token, {
        docType: 'eia_inspection',
        title: 'NEMA Hydrological Compliance Report',
        fileName: 'nema_compliance.pdf',
        fileUrlOrData: 'data:text/plain;base64,TkVNQQ==',
      });
      assert.equal(docUpload.status, 201);
      assert.equal(docUpload.data.verificationStatus, 'submitted');

      const docVerify = await requestJson(
        baseUrl,
        'POST',
        `/projects/${mainProjectId}/documents/${docUpload.data.id}/verify`,
        waterCecm.token,
        { decision: 'verified' }
      );
      assert.equal(docVerify.status, 200);
      assert.equal(docVerify.data.verificationStatus, 'verified');

      const photoUpload = await requestJson(baseUrl, 'POST', `/projects/${mainProjectId}/photos`, assignedFo.token, {
        photoUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
        caption: 'Elevated Tank Installation',
        latitude: 0.6812,
        longitude: 35.5123,
      });
      assert.equal(photoUpload.status, 201);
      assert.equal(photoUpload.data.verificationStatus, 'awaiting_verification');

      const photoVerify = await requestJson(
        baseUrl,
        'POST',
        `/projects/${mainProjectId}/photos/${photoUpload.data.id}/verify`,
        waterCecm.token,
        { decision: 'verified' }
      );
      assert.equal(photoVerify.status, 200);

      // Inspection + GIS enrichment check
      const inspRes = await requestJson(baseUrl, 'POST', '/inspections', assignedFo.token, {
        projectId: mainProjectId,
        inspectionDate: '2026-03-01',
        status: 'passed',
        workmanshipRating: 5,
        recommendation: 'All pressure tests passed and chlorine dosing verified.',
      });
      assert.equal(inspRes.status, 201);
      createdInspectionIds.push(inspRes.data.id);

      // Complete and handover project
      const certRes = await requestJson(baseUrl, 'POST', `/projects/${mainProjectId}/verify-completion`, waterCecm.token, {
        verificationNotes: 'Works certified complete',
      });
      assert.equal(certRes.status, 200);
      assert.equal(certRes.data.project.status, 'completed');

      const handoverRes = await requestJson(baseUrl, 'POST', `/projects/${mainProjectId}/handover`, waterCecm.token, {
        handoverDate: '2026-03-15',
        handedOverTo: 'Kamariny Community Water Association',
        handoverCertificateNo: `EMC/HND/${suffix}`,
      });
      assert.equal(handoverRes.status, 200);
      assert.equal(handoverRes.data.project.status, 'handed_over');

      // Check GIS projects & features expose inspectionCount, lastInspectionDate & ?projectStatus filter
      const gisFeat = await requestJson(
        baseUrl,
        'GET',
        `/gis/features?projectCategory=${encodeURIComponent(customCatName)}&projectStatus=handed_over`,
        waterCecm.token
      );
      assert.equal(gisFeat.status, 200);
      const feat = gisFeat.data.features.find((f: any) => f.properties.linkedProjectId === mainProjectId);
      assert(feat, 'Handed-over project must appear under ?projectStatus=handed_over');
      assert.equal(feat.properties.projectStatus, 'handed_over');
      assert(feat.properties.inspectionCount >= 1, 'Expected inspectionCount >= 1 on synced GIS feature');
      assert.equal(feat.properties.lastInspectionDate, '2026-03-01');
      assert.equal(feat.properties.verifiedProgressPercentage, 100);

      const gisMismatch = await requestJson(
        baseUrl,
        'GET',
        `/gis/features?projectCategory=${encodeURIComponent(customCatName)}&projectStatus=delayed`,
        waterCecm.token
      );
      assert.equal(gisMismatch.status, 200);
      assert.equal(gisMismatch.data.features.length, 0, 'Mismatched projectStatus must exclude non-matching projects');

      results.push({
        id: 'P7',
        name: 'Documents, Photos Verification, Inspections, Handover & GIS Metrics',
        passed: true,
        details: 'Document/photo verified, inspection logged, completed & handed_over recorded, and GIS ?projectStatus filter + inspectionCount verified.',
      });
    }

    // -------------------------------------------------------------------
    // P8: Real Financial Tracking & Contractors Registry + Alerts & Executive Filter
    // -------------------------------------------------------------------
    {
      // Create a delayed second project to verify live alerts + contractors + filters
      const delayedCreate = await requestJson(baseUrl, 'POST', '/projects', waterCecm.token, {
        title: `Delayed Emsoo Pipeline Extension (${suffix})`,
        docketId: 'water-environment',
        projectCategory: customCatName,
        subCounty: 'Keiyo North',
        ward: 'Emsoo',
        financialYear: '2025/2026',
        budgetAllocated: 4000000,
        contractSum: 3900000,
        contractorName: `Rift Hydro Engineering (${suffix})`,
        expectedEndDate: '2025-11-01',
      });
      assert.equal(delayedCreate.status, 201);
      createdProjectIds.push(delayedCreate.data.id);

      await requestJson(baseUrl, 'POST', `/projects/${delayedCreate.data.id}/transition`, waterCecm.token, {
        toStatus: 'delayed',
        reasonNotes: 'Flooding along valley escarpment delayed pipe trenching.',
      });

      const finSum = await requestJson(
        baseUrl,
        'GET',
        `/projects/financials/summary?category=${encodeURIComponent(customCatName)}`,
        waterCecm.token
      );
      assert.equal(finSum.status, 200);
      assert.equal(finSum.data.projects.length, 2);
      assert.equal(finSum.data.totals.totalApprovedBudget, 16500000);

      const contrSum = await requestJson(
        baseUrl,
        'GET',
        `/projects/contractors/summary?search=${encodeURIComponent(suffix)}`,
        waterCecm.token
      );
      assert.equal(contrSum.status, 200);
      assert.equal(contrSum.data.length, 1);
      assert.equal(contrSum.data[0].projectCount, 2);
      assert.equal(contrSum.data[0].completedCount, 1);
      assert.equal(contrSum.data[0].delayedCount, 1);
      assert(Array.isArray(contrSum.data[0].implementingAgencies), 'implementingAgencies must be an array');
      assert(Array.isArray(contrSum.data[0].dockets), 'dockets must be an array');
      assert.equal(contrSum.data[0].totalContractValue, 15700000);
      assert(typeof contrSum.data[0].projects[0].budget_allocated === 'number', 'project budget_allocated must be numeric');

      const analytics = await requestJson(
        baseUrl,
        'GET',
        `/projects/dashboard/analytics?category=${encodeURIComponent(customCatName)}`,
        waterCecm.token
      );
      assert.equal(analytics.status, 200);
      assert.equal(analytics.data.summary.totalProjects, 2);
      assert(analytics.data.alerts.length >= 1, 'Expected live DB alert for delayed Emsoo project');

      // Governor filtered command intelligence & CECM 403 check
      const govExec = await requestJson(
        baseUrl,
        'GET',
        `/executive/command-intelligence?ward=Kamariny&category=${encodeURIComponent(customCatName)}`,
        governor.token
      );
      assert.equal(govExec.status, 200);

      const cecmExec = await requestJson(baseUrl, 'GET', '/executive/command-intelligence', waterCecm.token);
      assert.equal(cecmExec.status, 403);

      results.push({
        id: 'P8',
        name: 'Financial Summary, Contractors Registry, Live Alerts & Executive Filter',
        passed: true,
        details: 'Verified KES 16.5M aggregated budget, 2-project contractor summary, live DB delay alerts, Governor ward/category filters (200), and CECM executive 403.',
      });
    }

    console.log('TEST RESULTS SUMMARY:\n');
    for (const r of results) {
      console.log(`✔ [PASS] [${r.id}] ${r.name}`);
      console.log(`         ${r.details}\n`);
    }
    console.log(`ALL ${results.length}/${results.length} UNIVERSAL PROJECT TRACKING TESTS PASSED.`);
  } finally {
    const db = getDb();
    try {
      for (const inspId of createdInspectionIds) {
        db.prepare('DELETE FROM inspections WHERE id = ?').run(inspId);
      }
      for (const pid of createdProjectIds) {
        db.prepare('DELETE FROM notifications WHERE related_record_id = ?').run(pid);
        db.prepare('DELETE FROM spatial_feature_photos WHERE feature_id = ?').run(`feat-${pid}`);
        db.prepare('DELETE FROM spatial_features WHERE linked_project_id = ?').run(pid);
        db.prepare('DELETE FROM project_status_history WHERE project_id = ?').run(pid);
        db.prepare('DELETE FROM project_documents WHERE project_id = ?').run(pid);
        db.prepare('DELETE FROM project_photos WHERE project_id = ?').run(pid);
        db.prepare('DELETE FROM project_progress_updates WHERE project_id = ?').run(pid);
        db.prepare('DELETE FROM inspections WHERE project_id = ?').run(pid);
        db.prepare('DELETE FROM project_milestones WHERE project_id = ?').run(pid);
        db.prepare('DELETE FROM project_assignments WHERE project_id = ?').run(pid);
        db.prepare('DELETE FROM activity_feed WHERE related_record_id = ?').run(pid);
        db.prepare('DELETE FROM county_events WHERE related_record_id = ?').run(pid);
        db.prepare('DELETE FROM projects WHERE id = ?').run(pid);
      }
      for (const cid of createdCategoryIds) {
        db.prepare('DELETE FROM project_categories_config WHERE id = ?').run(cid);
      }
      for (const uid of testUserIds) {
        db.prepare('DELETE FROM notifications WHERE user_id = ?').run(uid);
        db.prepare('DELETE FROM audit_logs WHERE user_id = ?').run(uid);
        db.prepare('DELETE FROM users WHERE id = ?').run(uid);
      }
    } catch (cleanupErr) {
      console.error('[Universal Projects Test Cleanup Warning]:', cleanupErr);
    }
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
}

main()
  .then(() => process.exit(0))
  .catch(err => {
    console.error('\n✖ TEST FAILURE:', err);
    process.exit(1);
  });
