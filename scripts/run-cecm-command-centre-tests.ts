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
  console.log(' CECM DEPARTMENT COMMAND CENTRE & RBAC ISOLATION TEST SUITE');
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
  app.use(express.json());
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
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const address = server.address();
  assert(address && typeof address === 'object', 'Failed to bind ephemeral test port');
  const baseUrl = `http://127.0.0.1:${address.port}/api`;

  const suffix = crypto.randomBytes(3).toString('hex');
  const testUserIds: string[] = [];
  const createdProjectIds: string[] = [];
  const createdReportIds: string[] = [];
  const createdInspectionIds: string[] = [];
  const results: TestResult[] = [];

  try {
    const db = getDb();

    const sysAdminId = `usr-cecmtst-adm-${suffix}`;
    const governorId = `usr-cecmtst-gov-${suffix}`;
    const depGovId = `usr-cecmtst-dgov-${suffix}`;
    const healthCecmId = `usr-cecmtst-hlt-${suffix}`;
    const roadsCecmId = `usr-cecmtst-rds-${suffix}`;
    const healthFieldOfficerId = `usr-cecmtst-fo-${suffix}`;
    const healthEngineerId = `usr-cecmtst-eng-${suffix}`;

    testUserIds.push(
      sysAdminId,
      governorId,
      depGovId,
      healthCecmId,
      roadsCecmId,
      healthFieldOfficerId,
      healthEngineerId
    );

    const sysAdmin = createSyntheticUser({
      id: sysAdminId,
      payroll: `CTST-ADM-${suffix}`,
      name: 'CECM Test Sys Admin',
      email: `cecmtst.adm.${suffix}@emc.test`,
      role: 'sys_admin',
      designation: 'County ICT Administrator (Test)',
      docketId: null,
    });
    const governor = createSyntheticUser({
      id: governorId,
      payroll: `CTST-GOV-${suffix}`,
      name: 'CECM Test Governor',
      email: `cecmtst.gov.${suffix}@emc.test`,
      role: 'governor',
      designation: 'County Governor (Test)',
      docketId: null,
    });
    const deputyGovernor = createSyntheticUser({
      id: depGovId,
      payroll: `CTST-DGOV-${suffix}`,
      name: 'CECM Test Deputy Governor',
      email: `cecmtst.dgov.${suffix}@emc.test`,
      role: 'deputy_governor',
      designation: 'Deputy Governor (Test)',
      docketId: null,
    });
    const healthCecm = createSyntheticUser({
      id: healthCecmId,
      payroll: `CTST-HLT-${suffix}`,
      name: 'CECM Test Health',
      email: `cecmtst.health.${suffix}@emc.test`,
      role: 'cecm',
      designation: 'CECM Health Services (Test)',
      docketId: 'health-services',
    });
    const roadsCecm = createSyntheticUser({
      id: roadsCecmId,
      payroll: `CTST-RDS-${suffix}`,
      name: 'CECM Test Roads',
      email: `cecmtst.roads.${suffix}@emc.test`,
      role: 'cecm',
      designation: 'CECM Roads & Public Works (Test)',
      docketId: 'roads-public-works',
    });
    const healthFieldOfficer = createSyntheticUser({
      id: healthFieldOfficerId,
      payroll: `CTST-HFO-${suffix}`,
      name: 'CECM Test Health Field Officer',
      email: `cecmtst.fo.${suffix}@emc.test`,
      role: 'field_officer',
      designation: 'Health Field Officer (Test)',
      docketId: 'health-services',
    });
    const healthEngineer = createSyntheticUser({
      id: healthEngineerId,
      payroll: `CTST-HENG-${suffix}`,
      name: 'CECM Test Health Civil Engineer',
      email: `cecmtst.eng.${suffix}@emc.test`,
      role: 'engineer',
      designation: 'Health Works Engineer (Test)',
      docketId: 'health-services',
    });

    // -------------------------------------------------------------------
    // C1: Health CECM accesses Health Services Command Centre & Registers
    // -------------------------------------------------------------------
    {
      const ctx = await requestJson(baseUrl, 'GET', '/cecm/workspace-context', healthCecm.token);
      assert.equal(ctx.status, 200, `Expected 200 on workspace-context, got ${ctx.status}`);
      assert.equal(ctx.data.docket?.id, 'health-services');
      assert.equal(ctx.data.canSwitchDepartments, false);
      assert.equal(ctx.data.isReadOnlyTreasury, true);
      assert.equal(ctx.data.enabledNavKeys?.length, 12, `Expected 12 CECM nav keys, got ${ctx.data.enabledNavKeys?.length}`);

      const cmd = await requestJson(baseUrl, 'GET', '/cecm/command-centre', healthCecm.token);
      assert.equal(cmd.status, 200);
      assert.equal(cmd.data.docket?.id, 'health-services');
      assert(typeof cmd.data.projectStats?.total === 'number');
      assert(typeof cmd.data.budgetStats?.revisedBudget === 'number');

      const fin = await requestJson(baseUrl, 'GET', '/cecm/financial-overview', healthCecm.token);
      assert.equal(fin.status, 200);
      assert.equal(fin.data.isReadOnlyTreasury, true);

      const staff = await requestJson(baseUrl, 'GET', '/cecm/staff-directory', healthCecm.token);
      assert.equal(staff.status, 200);
      assert(Array.isArray(staff.data.systemAccounts));

      const fac = await requestJson(baseUrl, 'GET', '/health-ops/facilities', healthCecm.token);
      assert.equal(fac.status, 200);
      assert(Array.isArray(fac.data) && fac.data.length > 0);

      const equip = await requestJson(baseUrl, 'GET', '/dockets/health-services/registers/medical_equipment_inventory', healthCecm.token);
      assert.equal(equip.status, 200);

      const roster = await requestJson(baseUrl, 'GET', '/dockets/health-services/registers/healthcare_personnel_roster', healthCecm.token);
      assert.equal(roster.status, 200);

      results.push({
        id: 'C1',
        name: 'Health CECM Workspace Provisioning, Command Centre & Medical Registers',
        passed: true,
        details: `Verified 12-item nav provisioning, Command Centre aggregates, financial overview, staff directory, medical equipment & healthcare personnel registers.`,
      });
    }

    // -------------------------------------------------------------------
    // C2: Health CECM Blocked From Agriculture & Livestock Records
    // -------------------------------------------------------------------
    {
      const r1 = await requestJson(baseUrl, 'GET', '/dockets/agriculture-livestock/facilities', healthCecm.token);
      assert.equal(r1.status, 403);

      const r2 = await requestJson(baseUrl, 'GET', '/dockets/agriculture-livestock/registers/farmer_groups_registry', healthCecm.token);
      assert.equal(r2.status, 403);

      const r3 = await requestJson(baseUrl, 'GET', '/cecm/command-centre?docketId=agriculture-livestock', healthCecm.token);
      assert.equal(r3.status, 403);

      results.push({
        id: 'C2',
        name: 'Health CECM Blocked From Agriculture Docket Operations',
        passed: true,
        details: 'All cross-docket requests from Health CECM to agriculture-livestock returned HTTP 403.',
      });
    }

    // -------------------------------------------------------------------
    // C3: Roads CECM Blocked From Health Records
    // -------------------------------------------------------------------
    {
      const r1 = await requestJson(baseUrl, 'GET', '/health-ops/facilities', roadsCecm.token);
      assert.equal(r1.status, 403);

      const r2 = await requestJson(baseUrl, 'GET', '/dockets/health-services/facilities', roadsCecm.token);
      assert.equal(r2.status, 403);

      results.push({
        id: 'C3',
        name: 'Roads CECM Blocked From Health Services Records',
        passed: true,
        details: 'Roads CECM attempts to access Health Operations and Health Facilities returned HTTP 403.',
      });
    }

    // -------------------------------------------------------------------
    // C4: CECM Blocked From Super Admin Routes, Central Treasury Writes & Escalation
    // -------------------------------------------------------------------
    {
      const ictSummary = await requestJson(baseUrl, 'GET', '/ict/dashboard', healthCecm.token);
      assert.equal(ictSummary.status, 403);

      const secOverview = await requestJson(baseUrl, 'GET', '/security/audit-report', healthCecm.token);
      assert.equal(secOverview.status, 403);

      const monLogs = await requestJson(baseUrl, 'GET', '/monitoring/telemetry', healthCecm.token);
      assert.equal(monLogs.status, 403);

      const createDocket = await requestJson(baseUrl, 'POST', '/dockets', healthCecm.token, {
        name: 'Rogue Docket',
        abbreviation: 'RG',
        description: 'Unauthorized creation attempt',
      });
      assert.equal(createDocket.status, 403);

      const createAlloc = await requestJson(baseUrl, 'POST', '/finance/allocations', healthCecm.token, {
        financialYear: '2025/2026',
        docketId: 'health-services',
        voteHeadCode: '9999',
        voteHeadName: 'Unauthorized Allocation',
        classification: 'development',
        originalAmount: 1000000,
      });
      assert.equal(createAlloc.status, 403);

      const createBudget = await requestJson(baseUrl, 'POST', '/budgets', healthCecm.token, {
        docketId: 'health-services',
        financialYear: '2025/2026',
        voteHeadCode: '9999',
        voteHeadName: 'Unauthorized Vote Head',
        developmentAllocation: 1000000,
      });
      assert.equal(createBudget.status, 403);

      const privUserCecm = await requestJson(baseUrl, 'POST', '/cecm/departmental-users', healthCecm.token, {
        nationalId: `PRV-${suffix}`,
        fullName: 'Privilege Escalation Attempt',
        email: `priv.cecm.${suffix}@emc.test`,
        phone: '0700000001',
        role: 'cecm',
        designation: 'Rogue CECM',
      });
      assert.equal(privUserCecm.status, 403);

      const privUserAdmin = await requestJson(baseUrl, 'POST', '/cecm/departmental-users', healthCecm.token, {
        nationalId: `PRV2-${suffix}`,
        fullName: 'Sys Admin Escalation Attempt',
        email: `priv.adm.${suffix}@emc.test`,
        phone: '0700000002',
        role: 'sys_admin',
        designation: 'Rogue Admin',
      });
      assert.equal(privUserAdmin.status, 403);

      results.push({
        id: 'C4',
        name: 'CECM Super Admin Lockout, Central Treasury Guard & Privilege Escalation Block',
        passed: true,
        details: 'Verified HTTP 403 on ICT Admin, Security, Telemetry, Docket creation, Treasury mutations, and CECM/SysAdmin role escalation.',
      });
    }

    // -------------------------------------------------------------------
    // C5, C6, C7: Project Assignments, Executive & Public Sync, GIS Scope
    // -------------------------------------------------------------------
    let projectAId = '';
    let projectBId = '';
    let projectCId = '';

    {
      // Health CECM creates Project A (assigned to healthFieldOfficer & healthEngineer)
      const createARes = await requestJson(baseUrl, 'POST', '/projects', healthCecm.token, {
        title: `Test Iten Maternal Theatre Block (${suffix})`,
        description: 'Automated test capital health project assigned to field staff.',
        docketId: 'health-services',
        subCounty: 'Keiyo North',
        ward: 'Kamariny',
        financialYear: '2025/2026',
        budgetAllocated: 12500000,
        contractorName: 'Kerio Valley Builders Ltd',
        latitude: 0.6718,
        longitude: 35.5091,
        assignedFieldOfficerId: healthFieldOfficerId,
        assignedEngineerId: healthEngineerId,
        isConfidential: false,
      });
      assert.equal(createARes.status, 201, `Expected 201 creating Project A, got ${createARes.status}: ${JSON.stringify(createARes.data)}`);
      projectAId = createARes.data.id;
      createdProjectIds.push(projectAId);

      // Health CECM creates Project B (unassigned)
      const createBRes = await requestJson(baseUrl, 'POST', '/projects', healthCecm.token, {
        title: `Test Tambach Mortuary Cold Room (${suffix})`,
        description: 'Automated test unassigned health project.',
        docketId: 'health-services',
        subCounty: 'Keiyo North',
        ward: 'Tambach',
        financialYear: '2025/2026',
        budgetAllocated: 8000000,
        contractorName: 'Rift MedTech Contractors',
        isConfidential: false,
      });
      assert.equal(createBRes.status, 201);
      projectBId = createBRes.data.id;
      createdProjectIds.push(projectBId);

      // Health CECM creates Project C (confidential)
      const createCRes = await requestJson(baseUrl, 'POST', '/projects', healthCecm.token, {
        title: `Test Internal Security Isolation Ward (${suffix})`,
        description: 'Confidential internal project excluded from public portal.',
        docketId: 'health-services',
        subCounty: 'Keiyo South',
        ward: 'Chepkorio',
        financialYear: '2025/2026',
        budgetAllocated: 6000000,
        isConfidential: true,
      });
      assert.equal(createCRes.status, 201);
      projectCId = createCRes.data.id;
      createdProjectIds.push(projectCId);

      // C5 checks: Field Officer & Engineer list strictly returns assigned Project A, not B
      const foList = await requestJson(baseUrl, 'GET', '/projects', healthFieldOfficer.token);
      assert.equal(foList.status, 200);
      assert(foList.data.some((p: any) => p.id === projectAId), 'Field Officer must see assigned Project A');
      assert(!foList.data.some((p: any) => p.id === projectBId), 'Field Officer must NOT see unassigned Project B');

      const engList = await requestJson(baseUrl, 'GET', '/projects', healthEngineer.token);
      assert.equal(engList.status, 200);
      assert(engList.data.some((p: any) => p.id === projectAId), 'Engineer must see assigned Project A');
      assert(!engList.data.some((p: any) => p.id === projectBId), 'Engineer must NOT see unassigned Project B');

      // Blocked on Project B
      const getB = await requestJson(baseUrl, 'GET', `/projects/${projectBId}`, healthFieldOfficer.token);
      assert.equal(getB.status, 403);

      const patchB = await requestJson(baseUrl, 'PATCH', `/projects/${projectBId}`, healthEngineer.token, { status: 'ongoing' });
      assert.equal(patchB.status, 403);

      const locB = await requestJson(baseUrl, 'POST', `/gis/projects/${projectBId}/locate`, healthFieldOfficer.token, {
        latitude: 0.65,
        longitude: 35.51,
      });
      assert.equal(locB.status, 403);

      const inspB = await requestJson(baseUrl, 'POST', '/inspections', healthFieldOfficer.token, {
        projectId: projectBId,
        inspectionDate: '2026-03-10',
        recommendation: 'Unauthorized inspection attempt on unassigned project',
      });
      assert.equal(inspB.status, 403);

      // Allowed on Project A
      const getA = await requestJson(baseUrl, 'GET', `/projects/${projectAId}`, healthFieldOfficer.token);
      assert.equal(getA.status, 200);

      const progA = await requestJson(baseUrl, 'POST', `/projects/${projectAId}/progress-reports`, healthEngineer.token, {
        progressPercentage: 45,
        workCompleted: 'Foundation slab cured and structural columns cast.',
      });
      assert.equal(progA.status, 201);

      const locA = await requestJson(baseUrl, 'POST', `/gis/projects/${projectAId}/locate`, healthFieldOfficer.token, {
        latitude: 0.6721,
        longitude: 35.5094,
      });
      assert.equal(locA.status, 200);

      const inspA = await requestJson(baseUrl, 'POST', '/inspections', healthFieldOfficer.token, {
        projectId: projectAId,
        inspectionDate: '2026-03-12',
        workmanshipRating: 4,
        recommendation: 'Proceed to roofing trusses after curing check.',
        status: 'passed',
        latitude: 0.6721,
        longitude: 35.5094,
      });
      assert.equal(inspA.status, 201);
      if (inspA.data?.id) createdInspectionIds.push(inspA.data.id);

      // Field Officer blocked from creating projects, generating CECM reports, and mutating financial fields
      const foCreateProj = await requestJson(baseUrl, 'POST', '/projects', healthFieldOfficer.token, {
        title: 'Blocked FO Project',
        docketId: 'health-services',
        subCounty: 'Keiyo North',
        ward: 'Kamariny',
        financialYear: '2025/2026',
        budgetAllocated: 500000,
      });
      assert.equal(foCreateProj.status, 403);

      const foReport = await requestJson(baseUrl, 'POST', '/cecm/reports/generate', healthFieldOfficer.token, {
        reportType: 'project_implementation',
      });
      assert.equal(foReport.status, 403);

      const foFinPatch = await requestJson(baseUrl, 'PATCH', `/projects/${projectAId}`, healthFieldOfficer.token, {
        budgetAllocated: 99999999,
        expenditureToDate: 5000000,
      });
      assert.equal(foFinPatch.status, 403);

      results.push({
        id: 'C5',
        name: 'Field Officer & Engineer Project-Assignment ABAC & Financial Lock',
        passed: true,
        details: `Verified assigned Project A access (200/201), unassigned Project B lockout (403 across GET/PATCH/locate/inspect), and Field Officer financial/creation/report locks (403).`,
      });

      // C6: Governor Command Centre & Public Portal sync + confidential project exclusion
      const govCmd = await requestJson(baseUrl, 'GET', '/executive/command-intelligence?docketId=health-services', governor.token);
      assert.equal(govCmd.status, 200);
      assert((govCmd.data.overview?.totalProjects || 0) >= 3);

      const pubList = await requestJson(baseUrl, 'GET', `/projects/public?docketId=health-services&search=${encodeURIComponent(suffix)}&limit=20`);
      assert.equal(pubList.status, 200);
      const pubIds = (pubList.data.projects || []).map((p: any) => p.id);
      assert(pubIds.includes(projectAId), 'Public portal must include non-confidential Project A');
      assert(!pubIds.includes(projectCId), 'Public portal MUST exclude confidential Project C');

      const pubCDetail = await requestJson(baseUrl, 'GET', `/projects/public/${projectCId}`);
      assert.equal(pubCDetail.status, 404);

      results.push({
        id: 'C6',
        name: 'Executive Command Sync & Confidential Project Public Portal Exclusion',
        passed: true,
        details: 'Verified newly registered CECM project reflected in Governor intelligence and public portal while is_confidential=true record is hidden (404).',
      });

      // C7: GIS Spatial Layers Isolation & Assigned Project Visibility
      const foGisFeatures = await requestJson(baseUrl, 'GET', '/gis/features', healthFieldOfficer.token);
      assert.equal(foGisFeatures.status, 200);
      const foGisProjects = await requestJson(baseUrl, 'GET', '/gis/projects', healthFieldOfficer.token);
      assert.equal(foGisProjects.status, 200);
      assert(foGisProjects.data.some((p: any) => p.id === projectAId), 'GIS projects should include assigned Project A');
      assert(!foGisProjects.data.some((p: any) => p.id === projectBId), 'GIS projects must exclude unassigned Project B for Field Officer');

      const crossGis = await requestJson(baseUrl, 'GET', '/gis/features?docketId=agriculture-livestock', healthCecm.token);
      assert.equal(crossGis.status, 403);

      results.push({
        id: 'C7',
        name: 'GIS Spatial Layer Project-Assignment & Cross-Docket Isolation',
        passed: true,
        details: 'Verified Field Officer GIS project isolation (Project A visible, B excluded) and cross-docket GIS query lockout (403).',
      });
    }

    // -------------------------------------------------------------------
    // C8: Unauthenticated Requests Must Fail With HTTP 401
    // -------------------------------------------------------------------
    {
      const unauthEndpoints: Array<[string, string, any?]> = [
        ['GET', '/cecm/command-centre'],
        ['POST', '/cecm/reports/generate', { reportType: 'project_implementation' }],
        ['POST', `/gis/projects/${projectAId}/locate`, { latitude: 0.67, longitude: 35.51 }],
        ['GET', '/projects'],
      ];
      for (const [method, path, body] of unauthEndpoints) {
        const res = await requestJson(baseUrl, method, path, undefined, body);
        assert.equal(res.status, 401, `Expected 401 on unauthenticated ${method} ${path}, got ${res.status}`);
      }

      results.push({
        id: 'C8',
        name: 'Unauthenticated API Access Rejected With HTTP 401',
        passed: true,
        details: `All ${unauthEndpoints.length} protected endpoints rejected missing tokens with HTTP 401.`,
      });
    }

    // -------------------------------------------------------------------
    // C9: Real DB-Backed Departmental Report Generation & Persistence
    // -------------------------------------------------------------------
    {
      const projRep = await requestJson(baseUrl, 'POST', '/cecm/reports/generate', healthCecm.token, {
        reportType: 'project_implementation',
        reportingPeriod: '2026-03',
        financialYear: '2025/2026',
      });
      assert.equal(projRep.status, 201, `Expected 201 generating project report, got ${projRep.status}: ${JSON.stringify(projRep.data)}`);
      assert.equal(projRep.data.docket_id, 'health-services');
      assert(projRep.data.docket_name);
      assert(projRep.data.reporting_period === '2026-03');
      assert(projRep.data.created_at);
      assert(Array.isArray(projRep.data.columns) && projRep.data.columns.length > 0);
      assert(Array.isArray(projRep.data.rows) && projRep.data.rows.length > 0);
      createdReportIds.push(projRep.data.id);

      const budRep = await requestJson(baseUrl, 'POST', '/cecm/reports/generate', healthCecm.token, {
        reportType: 'budget_utilization',
        reportingPeriod: '2026-03',
        financialYear: '2025/2026',
      });
      assert.equal(budRep.status, 201);
      assert.equal(budRep.data.docket_id, 'health-services');
      assert(Array.isArray(budRep.data.columns) && budRep.data.columns.length > 0);
      createdReportIds.push(budRep.data.id);

      const listRep = await requestJson(baseUrl, 'GET', '/cecm/reports', healthCecm.token);
      assert.equal(listRep.status, 200);
      assert(listRep.data.some((r: any) => r.id === projRep.data.id));
      assert(listRep.data.some((r: any) => r.id === budRep.data.id));

      results.push({
        id: 'C9',
        name: 'Real DB-Backed Departmental Report Generation & Persistence',
        passed: true,
        details: `Generated & persisted project_implementation (${projRep.data.rows.length} rows) and budget_utilization (${budRep.data.rows.length} rows) reports for health-services.`,
      });
    }

    // -------------------------------------------------------------------
    // C10: Governor, Deputy Governor & Super Admin Workflows Intact
    // -------------------------------------------------------------------
    {
      const govRes = await requestJson(baseUrl, 'GET', '/executive/command-intelligence', governor.token);
      assert.equal(govRes.status, 200);

      const depGovRes = await requestJson(baseUrl, 'GET', '/executive/command-intelligence', deputyGovernor.token);
      assert.equal(depGovRes.status, 200);

      const adminDockets = await requestJson(baseUrl, 'GET', '/dockets', sysAdmin.token);
      assert.equal(adminDockets.status, 200);
      assert(Array.isArray(adminDockets.data) && adminDockets.data.length >= 10);

      const adminIct = await requestJson(baseUrl, 'GET', '/ict/dashboard', sysAdmin.token);
      assert.equal(adminIct.status, 200);

      results.push({
        id: 'C10',
        name: 'Governor, Deputy Governor & Super Admin Workflows Preserved',
        passed: true,
        details: `Governor, Deputy Governor Command Intelligence (200) and Super Admin Docket/ICT endpoints (200, ${adminDockets.data.length} dockets) fully operational.`,
      });
    }

    console.log('TEST RESULTS SUMMARY:\n');
    for (const r of results) {
      console.log(`✔ [PASS] [${r.id}] ${r.name}`);
      console.log(`         ${r.details}\n`);
    }
    console.log(`ALL ${results.length}/${results.length} CECM DEPARTMENT COMMAND CENTRE TESTS PASSED.`);
  } finally {
    const db = getDb();
    try {
      for (const inspId of createdInspectionIds) {
        db.prepare('DELETE FROM inspections WHERE id = ?').run(inspId);
      }
      for (const repId of createdReportIds) {
        db.prepare('DELETE FROM cecm_generated_reports WHERE id = ?').run(repId);
        db.prepare('DELETE FROM docket_reports WHERE id = ?').run(`dr-${repId.slice(0, 8)}`);
      }
      db.prepare('DELETE FROM docket_reports WHERE submitted_by IN (' + testUserIds.map(() => '?').join(',') + ')').run(...testUserIds);
      for (const pid of createdProjectIds) {
        db.prepare('DELETE FROM notifications WHERE related_record_id = ?').run(pid);
        db.prepare('DELETE FROM spatial_feature_photos WHERE feature_id = ?').run(`feat-${pid}`);
        db.prepare('DELETE FROM spatial_features WHERE linked_project_id = ?').run(pid);
        db.prepare('DELETE FROM project_photos WHERE project_id = ?').run(pid);
        db.prepare('DELETE FROM project_progress_updates WHERE project_id = ?').run(pid);
        db.prepare('DELETE FROM inspections WHERE project_id = ?').run(pid);
        db.prepare('DELETE FROM project_milestones WHERE project_id = ?').run(pid);
        db.prepare('DELETE FROM project_assignments WHERE project_id = ?').run(pid);
        db.prepare('DELETE FROM activity_feed WHERE related_record_id = ?').run(pid);
        db.prepare('DELETE FROM county_events WHERE related_record_id = ?').run(pid);
        db.prepare('DELETE FROM projects WHERE id = ?').run(pid);
      }
      for (const uid of testUserIds) {
        db.prepare('DELETE FROM notifications WHERE user_id = ?').run(uid);
        db.prepare('DELETE FROM audit_logs WHERE user_id = ?').run(uid);
        db.prepare('DELETE FROM users WHERE id = ?').run(uid);
      }
    } catch (cleanupErr) {
      console.error('[CECM Test Cleanup Warning]:', cleanupErr);
    }
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('\n✖ TEST FAILURE:', err);
    process.exit(1);
  });
