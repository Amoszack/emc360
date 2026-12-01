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
import { healthOperationsRouter } from '../server/routes/healthOperations';
import { docketOperationsRouter } from '../server/routes/docketOperations';
import { serviceDeliveryRouter } from '../server/routes/serviceDelivery';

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
  console.log(' AUTOMATED DOCKET ISOLATION, OPERATIONS & SERVICE DELIVERY SUITE');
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
  app.use('/api', healthOperationsRouter);
  app.use('/api', docketOperationsRouter);
  app.use('/api', serviceDeliveryRouter);

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const address = server.address();
  assert(address && typeof address === 'object', 'Failed to bind ephemeral test port');
  const baseUrl = `http://127.0.0.1:${address.port}/api`;

  const suffix = crypto.randomBytes(3).toString('hex');
  const testUserIds: string[] = [];
  const createdDocketIds: string[] = [];
  const createdInventoryIds: string[] = [];
  const createdHealthReportIds: string[] = [];
  const createdServiceIds: string[] = [];
  const results: TestResult[] = [];

  try {
    const db = getDb();

    // Provision ephemeral test identities
    const sysAdminId = `usr-test-admin-${suffix}`;
    const governorId = `usr-test-gov-${suffix}`;
    const tstDocketCecmId = `usr-test-cecm-tst-${suffix}`;
    const cecmWaterId = `usr-test-cecm-water-${suffix}`;
    const cecmHealthId = `usr-test-cecm-health-${suffix}`;
    const healthOfficerId = `usr-test-off-health-${suffix}`;
    const waterPerformerId = `usr-test-perf-water-${suffix}`;
    const waterVerifierId = `usr-test-ver-water-${suffix}`;
    testUserIds.push(
      sysAdminId,
      governorId,
      tstDocketCecmId,
      cecmWaterId,
      cecmHealthId,
      healthOfficerId,
      waterPerformerId,
      waterVerifierId
    );

    const sysAdmin = createSyntheticUser({
      id: sysAdminId,
      payroll: `TST-ADM-${suffix}`,
      name: 'Test Super Admin',
      email: `test.admin.${suffix}@emc.test`,
      role: 'sys_admin',
      designation: 'County ICT Administrator (Test)',
      docketId: null,
    });
    const governor = createSyntheticUser({
      id: governorId,
      payroll: `TST-GOV-${suffix}`,
      name: 'Test Governor',
      email: `test.gov.${suffix}@emc.test`,
      role: 'governor',
      designation: 'County Governor (Test)',
      docketId: null,
    });
    createSyntheticUser({
      id: tstDocketCecmId,
      payroll: `TST-CECM-${suffix}`,
      name: 'Test Ephemeral Docket CECM',
      email: `test.cecm.tst.${suffix}@emc.test`,
      role: 'cecm',
      designation: 'CECM Test Docket (Test)',
      docketId: null,
    });
    const cecmWater = createSyntheticUser({
      id: cecmWaterId,
      payroll: `TST-WAT-${suffix}`,
      name: 'Test CECM Water',
      email: `test.cecm.water.${suffix}@emc.test`,
      role: 'cecm',
      designation: 'CECM Water & Environment (Test)',
      docketId: 'water-environment',
    });
    const cecmHealth = createSyntheticUser({
      id: cecmHealthId,
      payroll: `TST-HLT-${suffix}`,
      name: 'Test CECM Health',
      email: `test.cecm.health.${suffix}@emc.test`,
      role: 'cecm',
      designation: 'CECM Health Services (Test)',
      docketId: 'health-services',
    });
    const healthOfficer = createSyntheticUser({
      id: healthOfficerId,
      payroll: `TST-HOF-${suffix}`,
      name: 'Test Junior Health Officer',
      email: `test.health.officer.${suffix}@emc.test`,
      role: 'dept_officer',
      designation: 'Facility Pharmacist Officer (Test)',
      docketId: 'health-services',
    });
    const waterPerformer = createSyntheticUser({
      id: waterPerformerId,
      payroll: `TST-WPR-${suffix}`,
      name: 'Test Water Field Engineer',
      email: `test.water.perf.${suffix}@emc.test`,
      role: 'dept_officer',
      designation: 'Sub-County Water Engineer (Test)',
      docketId: 'water-environment',
    });
    const waterVerifier = createSyntheticUser({
      id: waterVerifierId,
      payroll: `TST-WVR-${suffix}`,
      name: 'Test Water Chief Officer Verifier',
      email: `test.water.ver.${suffix}@emc.test`,
      role: 'chief_officer',
      designation: 'Chief Officer Water (Test)',
      docketId: 'water-environment',
    });

    // Ensure at least one privacy-restricted entry exists for T4 test verification (idempotent)
    const existingSportsPrivacy = db
      .prepare("SELECT COUNT(*) as c FROM docket_register_entries WHERE docket_id = 'sports-youth-culture' AND privacy_restricted = 1")
      .get() as any;
    assert((existingSportsPrivacy?.c || 0) > 0, 'Expected seeded privacy_restricted records under sports-youth-culture');

    // -------------------------------------------------------------------
    // T1: Super Admin docket creation + auto-provisioning
    // -------------------------------------------------------------------
    {
      const abbr = `TST${suffix.slice(0, 3).toUpperCase()}`;
      const createRes = await requestJson(baseUrl, 'POST', '/dockets', sysAdmin.token, {
        name: `Test County Docket ${suffix}`,
        abbreviation: abbr,
        description: 'Automated test docket validating dynamic workspace provisioning.',
        cecmUserId: tstDocketCecmId,
        departments: ['Automated Operations Unit'],
        operationalModules: ['projects', 'budget_expenditure', 'inspections'],
      });
      assert.equal(createRes.status, 201, `Expected 201 creating docket, got ${createRes.status}: ${JSON.stringify(createRes.data)}`);
      const docketId = createRes.data.id;
      createdDocketIds.push(docketId);

      const docketRow = db.prepare('SELECT status, is_provisioned FROM dockets WHERE id = ?').get(docketId) as any;
      const wsRow = db.prepare('SELECT id, status FROM docket_workspaces WHERE docket_id = ?').get(docketId) as any;
      assert.equal(docketRow?.status, 'active', 'Expected auto-provisioned docket to be active');
      assert.equal(docketRow?.is_provisioned, 1, 'Expected is_provisioned = 1');
      assert(wsRow?.id, 'Expected docket_workspaces row to be created automatically');

      results.push({
        id: 'T1',
        name: 'Auto-Provisioning on Super Admin Docket Creation',
        passed: true,
        details: `Docket ${docketId} provisioned automatically (workspace ${wsRow.id}, status=${docketRow.status}).`,
      });
    }

    // -------------------------------------------------------------------
    // T2: Strict CECM Docket Isolation + Cross-Docket Audit Logging
    // -------------------------------------------------------------------
    {
      const r1 = await requestJson(baseUrl, 'GET', '/dockets/health-services', cecmWater.token);
      assert.equal(r1.status, 403, `Expected 403 on cross-docket workspace read, got ${r1.status}`);

      const r2 = await requestJson(baseUrl, 'GET', '/health-ops/facilities', cecmWater.token);
      assert.equal(r2.status, 403, `Expected 403 on cross-docket health ops read, got ${r2.status}`);

      const r3 = await requestJson(baseUrl, 'GET', '/dockets/health-services/registers/outreach_campaigns', cecmWater.token);
      assert.equal(r3.status, 403, `Expected 403 on cross-docket register read, got ${r3.status}`);

      const r4 = await requestJson(baseUrl, 'GET', '/service-delivery?docketId=health-services', cecmWater.token);
      assert.equal(r4.status, 403, `Expected 403 on cross-docket service-delivery query, got ${r4.status}`);

      const r5 = await requestJson(baseUrl, 'GET', '/projects?docketId=health-services', cecmWater.token);
      assert.equal(r5.status, 403, `Expected 403 on cross-docket projects query, got ${r5.status}`);

      const r6 = await requestJson(baseUrl, 'POST', '/dockets/health-services/facilities', cecmWater.token, {
        name: 'Unauthorized Cross-Docket Facility',
        facilityType: 'Health Centre',
        subCounty: 'Keiyo North',
      });
      assert.equal(r6.status, 403, `Expected 403 on cross-docket write, got ${r6.status}`);

      const auditHits = db
        .prepare("SELECT COUNT(*) as c FROM audit_logs WHERE user_id = ? AND action = 'UNAUTHORIZED_CROSS_DOCKET_ACCESS_BLOCKED'")
        .get(cecmWaterId) as any;
      assert((auditHits?.c || 0) >= 6, `Expected >= 6 UNAUTHORIZED_CROSS_DOCKET_ACCESS_BLOCKED entries, got ${auditHits?.c}`);

      results.push({
        id: 'T2',
        name: 'Strict Cross-Docket Isolation & Audit Trail Enforcement',
        passed: true,
        details: `All 6 cross-docket read/write vectors returned 403 with ${auditHits.c} UNAUTHORIZED_CROSS_DOCKET_ACCESS_BLOCKED audit records.`,
      });
    }

    // -------------------------------------------------------------------
    // T3: Super Admin Route Lockout for CECMs
    // -------------------------------------------------------------------
    {
      const blockedRoutes: Array<[string, string, any?]> = [
        ['GET', '/audit-logs'],
        ['GET', '/monitoring/telemetry'],
        ['GET', '/pilot/settings'],
        ['GET', '/security/audit-report'],
        ['POST', '/dockets', { name: 'Blocked', abbreviation: 'BLK', description: 'Blocked creation by CECM' }],
        ['POST', '/ict/senior-accounts', { fullName: 'Blocked', email: 'blk@emc.test', role: 'cecm' }],
      ];
      for (const [method, path, body] of blockedRoutes) {
        const resp = await requestJson(baseUrl, method, path, cecmWater.token, body);
        assert.equal(resp.status, 403, `Expected 403 for CECM on ${method} ${path}, got ${resp.status}`);
      }

      results.push({
        id: 'T3',
        name: 'Super Admin & County Governance Route Lockout for CECMs',
        passed: true,
        details: `All ${blockedRoutes.length} admin-only routes strictly blocked with HTTP 403.`,
      });
    }

    // -------------------------------------------------------------------
    // T4: Executive Consolidated Intelligence & Sanitized Drilldown (No PII)
    // -------------------------------------------------------------------
    {
      const cmdRes = await requestJson(baseUrl, 'GET', '/executive/command-intelligence', governor.token);
      assert.equal(cmdRes.status, 200, `Expected 200 on executive command intelligence, got ${cmdRes.status}`);
      assert(cmdRes.data.operationalIntelligence, 'Expected operationalIntelligence section in command intelligence');
      assert(
        typeof cmdRes.data.operationalIntelligence.countyServiceDeliveryTotals?.slaCompliancePct === 'number',
        'Expected countyServiceDeliveryTotals.slaCompliancePct'
      );

      const drillRes = await requestJson(baseUrl, 'GET', '/executive/docket-drilldown/sports-youth-culture', governor.token);
      assert.equal(drillRes.status, 200, `Expected 200 on executive docket drilldown, got ${drillRes.status}`);
      const serialized = JSON.stringify(drillRes.data);
      assert(
        serialized.includes('Protected Social Cohort') || serialized.includes('Redacted (confidential social welfare record)'),
        'Expected privacy masking in sports-youth-culture drilldown'
      );
      assert(!serialized.includes('patient_name') && !serialized.includes('national_id'), 'Expected zero patient PII keys in executive drilldown');

      const healthDrillRes = await requestJson(baseUrl, 'GET', '/executive/docket-drilldown/health-services', governor.token);
      assert.equal(healthDrillRes.status, 200, `Expected 200 on health docket drilldown, got ${healthDrillRes.status}`);
      assert(healthDrillRes.data.healthAggregateStats, 'Expected healthAggregateStats in health docket drilldown');
      const healthSerialized = JSON.stringify(healthDrillRes.data);
      assert(!healthSerialized.includes('patient_name') && !healthSerialized.includes('diagnosis'), 'Expected zero patient-level PII in health drilldown');

      results.push({
        id: 'T4',
        name: 'Executive Consolidated Operations & Privacy-Masked Drilldown',
        passed: true,
        details: 'Governor drilldown returned live SLA/inventory totals with privacy-restricted masking and zero patient PII.',
      });
    }

    // -------------------------------------------------------------------
    // T5: Health Inventory Movement Ledger, Transfers, Adjustments & Non-PII
    // -------------------------------------------------------------------
    {
      const facRes = await requestJson(baseUrl, 'GET', '/health-ops/facilities', cecmHealth.token);
      assert.equal(facRes.status, 200);
      assert(Array.isArray(facRes.data) && facRes.data.length >= 2, 'Expected at least 2 seeded health facilities');
      const srcFacId = facRes.data[0].id;
      const dstFacId = facRes.data[1].id;

      // Reject direct static quantity assignment
      const staticCreateRes = await requestJson(baseUrl, 'POST', '/health-ops/inventory', cecmHealth.token, {
        itemName: 'Test Static Block',
        batchNumber: `BLK-${suffix}`,
        expiryDate: '2027-12-31',
        supplierName: 'KEMSA',
        facilityId: srcFacId,
        current_quantity: 50,
      });
      assert.equal(staticCreateRes.status, 400, `Expected 400 rejecting direct current_quantity, got ${staticCreateRes.status}`);

      // Create valid batch with initial receipt = 100
      const itemCode = `TST-MED-${suffix.toUpperCase()}`;
      const createInvRes = await requestJson(baseUrl, 'POST', '/health-ops/inventory', cecmHealth.token, {
        itemCode,
        itemName: `Test Paracetamol 500mg (${suffix})`,
        category: 'Analgesics',
        unitOfMeasure: 'Tins',
        batchNumber: `B-${suffix}`,
        expiryDate: '2027-12-31',
        supplierName: 'KEMSA',
        facilityId: srcFacId,
        reorderThreshold: 20,
        unitCostKes: 500,
        initialReceiptQuantity: 100,
      });
      assert.equal(createInvRes.status, 201, `Expected 201 creating inventory item, got ${createInvRes.status}: ${JSON.stringify(createInvRes.data)}`);
      const invId = createInvRes.data.id;
      createdInventoryIds.push(invId);
      assert.equal(createInvRes.data.current_quantity, 100, 'Expected computed current_quantity === 100');

      // Receipt +50 -> 150
      const recRes = await requestJson(baseUrl, 'POST', '/health-ops/inventory/movements', healthOfficer.token, {
        inventoryId: invId,
        movementType: 'receipt',
        quantity: 50,
        referenceNumber: `GRN-TST-${suffix}`,
        counterparty: 'KEMSA Supplemental',
      });
      assert.equal(recRes.status, 201);
      assert.equal(recRes.data.current_quantity, 150);

      // Issue -30 -> 120
      const issRes = await requestJson(baseUrl, 'POST', '/health-ops/inventory/movements', healthOfficer.token, {
        inventoryId: invId,
        movementType: 'issue',
        quantity: 30,
        referenceNumber: `ISS-TST-${suffix}`,
        counterparty: 'OPD Pharmacy Dispensing',
      });
      assert.equal(issRes.status, 201);
      assert.equal(issRes.data.current_quantity, 120);

      // Reject negative stock (issue 500 > 120)
      const negRes = await requestJson(baseUrl, 'POST', '/health-ops/inventory/movements', healthOfficer.token, {
        inventoryId: invId,
        movementType: 'issue',
        quantity: 500,
      });
      assert.equal(negRes.status, 400, `Expected 400 blocking negative stock, got ${negRes.status}`);

      // Reject direct quantityOverride
      const ovrRes = await requestJson(baseUrl, 'POST', '/health-ops/inventory/movements', cecmHealth.token, {
        inventoryId: invId,
        movementType: 'receipt',
        quantity: 10,
        quantityOverride: 999,
      });
      assert.equal(ovrRes.status, 400, `Expected 400 blocking quantityOverride, got ${ovrRes.status}`);

      // Reject stock adjustment by junior dept_officer
      const juniorAdjRes = await requestJson(baseUrl, 'POST', '/health-ops/inventory/movements', healthOfficer.token, {
        inventoryId: invId,
        movementType: 'adjustment_out',
        quantity: 5,
      });
      assert.equal(juniorAdjRes.status, 403, `Expected 403 blocking adjustment by dept_officer, got ${juniorAdjRes.status}`);

      // Allow stock adjustment by authorized CECM (-10 -> 110)
      const cecmAdjRes = await requestJson(baseUrl, 'POST', '/health-ops/inventory/movements', cecmHealth.token, {
        inventoryId: invId,
        movementType: 'adjustment_out',
        quantity: 10,
        referenceNumber: `ADJ-TST-${suffix}`,
        notes: 'Physical count variance write-off',
      });
      assert.equal(cecmAdjRes.status, 201);
      assert.equal(cecmAdjRes.data.current_quantity, 110);

      // Atomic inter-facility transfer of 40 -> source=70, target=40
      const trfRes = await requestJson(baseUrl, 'POST', '/health-ops/inventory/transfer', cecmHealth.token, {
        sourceInventoryId: invId,
        targetFacilityId: dstFacId,
        quantity: 40,
        referenceNumber: `TRF-TST-${suffix}`,
        notes: 'Emergency sub-county buffer redistribution',
      });
      assert.equal(trfRes.status, 201, `Expected 201 on transfer, got ${trfRes.status}: ${JSON.stringify(trfRes.data)}`);
      assert.equal(trfRes.data.sourceBalanceAfter, 70);
      assert.equal(trfRes.data.targetBalanceAfter, 40);
      createdInventoryIds.push(trfRes.data.targetInventoryId);

      // Reconciliation report check
      const reconRes = await requestJson(baseUrl, 'GET', '/health-ops/inventory/reconciliation', cecmHealth.token);
      assert.equal(reconRes.status, 200);
      assert(typeof reconRes.data.totalUnitsOnHand === 'number' && reconRes.data.totalUnitsOnHand >= 110);

      // Reject patient PII in health service delivery stats
      const piiRejectRes = await requestJson(baseUrl, 'POST', '/health-ops/service-delivery', healthOfficer.token, {
        facilityId: srcFacId,
        reportMonth: '2026-03',
        outpatientVisits: 120,
        patient_name: 'Jane Doe Confidential',
      });
      assert.equal(piiRejectRes.status, 400, `Expected 400 rejecting patient_name PII, got ${piiRejectRes.status}`);

      // Valid aggregated report
      const okStatRes = await requestJson(baseUrl, 'POST', '/health-ops/service-delivery', healthOfficer.token, {
        facilityId: srcFacId,
        reportMonth: '2026-03',
        outpatientVisits: 120,
        inpatientAdmissions: 14,
        skilledDeliveries: 9,
        immunizationsGiven: 45,
        equipmentAvailabilityPct: 92,
        medicineAvailabilityPct: 84,
      });
      assert.equal(okStatRes.status, 201);
      createdHealthReportIds.push(okStatRes.data.id);

      results.push({
        id: 'T5',
        name: 'Health Inventory Dynamic Ledger, Atomic Transfers & Non-PII Stats',
        passed: true,
        details: 'Verified SUM(quantity_delta) balance (100->150->120->110->70+40), negative/override/junior-adjustment guards, and patient PII rejection.',
      });
    }

    // -------------------------------------------------------------------
    // T6: Service Delivery Engine Lifecycle & Separation of Duties
    // -------------------------------------------------------------------
    {
      const createSdRes = await requestJson(baseUrl, 'POST', '/service-delivery', waterPerformer.token, {
        docketId: 'water-environment',
        serviceCategory: 'Water Main Burst & Supply Restoration',
        title: `Test Escarpment Valve Failure (${suffix})`,
        description: 'Automated test case verifying workflow transitions, SLA tracking, and separation of duties.',
        subCounty: 'Keiyo North',
        ward: 'Kamariny',
        latitude: 0.6712,
        longitude: 35.5081,
        priority: 'high',
        responsibleOfficerId: waterPerformerId,
        responsibleOfficerName: 'Test Water Field Engineer',
      });
      assert.equal(createSdRes.status, 201, `Expected 201 creating SD case, got ${createSdRes.status}: ${JSON.stringify(createSdRes.data)}`);
      const sdId = createSdRes.data.id;
      createdServiceIds.push(sdId);
      assert.equal(createSdRes.data.status, 'assigned');

      // Advance to in_progress by performer
      const progRes = await requestJson(baseUrl, 'POST', `/service-delivery/${sdId}/transition`, waterPerformer.token, {
        toStatus: 'in_progress',
        notes: 'Field crew mobilized with spare gate valve',
      });
      assert.equal(progRes.status, 200);
      assert.equal(progRes.data.status, 'in_progress');

      // Advance to verification by performer
      const verQueueRes = await requestJson(baseUrl, 'POST', `/service-delivery/${sdId}/transition`, waterPerformer.token, {
        toStatus: 'verification',
        notes: 'Valve replaced and pressure tested; ready for independent QA sign-off',
      });
      assert.equal(verQueueRes.status, 200);
      assert.equal(verQueueRes.data.status, 'verification');

      // Separation of Duties check: performer tries to resolve own work -> MUST return 403
      const sodRes = await requestJson(baseUrl, 'POST', `/service-delivery/${sdId}/transition`, waterPerformer.token, {
        toStatus: 'resolved',
        notes: 'Attempting unauthorized self-verification',
      });
      assert.equal(sodRes.status, 403, `Expected 403 on Separation of Duties violation, got ${sodRes.status}`);

      const sodAudit = db
        .prepare("SELECT COUNT(*) as c FROM audit_logs WHERE user_id = ? AND action = 'SERVICE_DELIVERY_SEPARATION_OF_DUTIES_BLOCKED'")
        .get(waterPerformerId) as any;
      assert((sodAudit?.c || 0) >= 1, 'Expected SERVICE_DELIVERY_SEPARATION_OF_DUTIES_BLOCKED audit log');

      // Independent verifier resolves -> MUST succeed 200
      const resolvedRes = await requestJson(baseUrl, 'POST', `/service-delivery/${sdId}/transition`, waterVerifier.token, {
        toStatus: 'resolved',
        notes: 'Independently inspected line pressure and confirmed restoration',
        outcomeNotes: 'Normal supply restored to 180 households',
      });
      assert.equal(resolvedRes.status, 200, `Expected 200 for independent verifier, got ${resolvedRes.status}`);
      assert.equal(resolvedRes.data.status, 'resolved');
      assert.equal(resolvedRes.data.verified_by_id, waterVerifierId);

      // Reopen case -> MUST succeed 200 and increment reopened_count
      const reopenRes = await requestJson(baseUrl, 'POST', `/service-delivery/${sdId}/reopen`, waterVerifier.token, {
        reason: 'Follow-up inspection flagged minor flange seepage requiring tightening',
      });
      assert.equal(reopenRes.status, 200);
      assert.equal(reopenRes.data.status, 'reopened');
      assert.equal(reopenRes.data.reopened_count, 1);
      assert(Array.isArray(reopenRes.data.history) && reopenRes.data.history.length >= 5, 'Expected full chronological history entries');

      results.push({
        id: 'T6',
        name: 'Service Delivery Workflow, SLA, Reopen & Separation of Duties',
        passed: true,
        details: `Verified assigned->in_progress->verification->403 self-verify blocked->200 independent verify->reopened (history=${reopenRes.data.history.length} events).`,
      });
    }

    // -------------------------------------------------------------------
    // T7: GIS Docket Isolation vs Governor Full Operational Overlay
    // -------------------------------------------------------------------
    {
      const waterGisRes = await requestJson(baseUrl, 'GET', '/gis/features', cecmWater.token);
      assert.equal(waterGisRes.status, 200);
      const waterFeatures: any[] = waterGisRes.data?.features || [];
      const foreignDocketFeature = waterFeatures.find(
        (f) => f.properties?.docketId && f.properties.docketId !== 'water-environment'
      );
      assert(!foreignDocketFeature, `Expected zero foreign docket features for Water CECM, found docketId=${foreignDocketFeature?.properties?.docketId}`);

      const govGisRes = await requestJson(baseUrl, 'GET', '/gis/features', governor.token);
      assert.equal(govGisRes.status, 200);
      const govFeatures: any[] = govGisRes.data?.features || [];
      const hasLiveRegistry = govFeatures.some((f) => f.properties?.dataOrigin === 'verified_live_registry');
      const hasLiveService = govFeatures.some((f) => f.properties?.dataOrigin === 'verified_live_service');
      assert(hasLiveRegistry, 'Expected verified_live_registry facilities on Governor GIS map');
      assert(hasLiveService, 'Expected verified_live_service records on Governor GIS map');

      results.push({
        id: 'T7',
        name: 'GIS Live Operational Overlay & CECM Map Isolation',
        passed: true,
        details: `Water CECM GIS returned ${waterFeatures.length} scoped features with 0 leaks; Governor GIS included live verified registry & service layers (${govFeatures.length} total).`,
      });
    }

    console.log('TEST RESULTS SUMMARY:\n');
    for (const r of results) {
      console.log(`✔ [PASS] [${r.id}] ${r.name}`);
      console.log(`         ${r.details}\n`);
    }
    console.log(`ALL ${results.length}/${results.length} DOCKET ISOLATION & OPERATIONAL VERIFICATION TESTS PASSED.`);
  } finally {
    const db = getDb();
    try {
      // Clean up synthetic records so data/emc360.db remains spotless
      for (const sdId of createdServiceIds) {
        db.prepare('DELETE FROM service_delivery_history WHERE record_id = ?').run(sdId);
        db.prepare('DELETE FROM service_delivery_records WHERE id = ?').run(sdId);
      }
      for (const repId of createdHealthReportIds) {
        db.prepare('DELETE FROM health_monthly_reports WHERE id = ?').run(repId);
      }
      for (const invId of createdInventoryIds) {
        db.prepare('DELETE FROM medical_stock_movements WHERE inventory_id = ?').run(invId);
        db.prepare('DELETE FROM health_medicine_inventory WHERE id = ?').run(invId);
      }
      const cleanDocketChildren = (did: string) => {
        db.prepare('UPDATE users SET docket_id = NULL WHERE docket_id = ?').run(did);
        db.prepare('DELETE FROM activity_feed WHERE docket_id = ?').run(did);
        db.prepare('DELETE FROM provisioning_jobs WHERE docket_id = ?').run(did);
        db.prepare('DELETE FROM county_events WHERE docket_id = ?').run(did);
        db.prepare('DELETE FROM form_versions WHERE form_id IN (SELECT id FROM custom_forms WHERE docket_id = ?)').run(did);
        db.prepare('DELETE FROM custom_forms WHERE docket_id = ?').run(did);
        db.prepare('DELETE FROM docket_module_instances WHERE docket_id = ?').run(did);
        db.prepare('DELETE FROM docket_workspaces WHERE docket_id = ?').run(did);
        db.prepare('DELETE FROM docket_audit_history WHERE docket_id = ?').run(did);
        db.prepare('DELETE FROM departments WHERE docket_id = ?').run(did);
        db.prepare('DELETE FROM dockets WHERE id = ?').run(did);
      };
      for (const did of createdDocketIds) {
        cleanDocketChildren(did);
      }
      // Clean any orphaned tst* test dockets from earlier interrupted runs
      const oldTestDockets = db.prepare("SELECT id FROM dockets WHERE id LIKE 'tst%'").all() as any[];
      for (const td of oldTestDockets) {
        cleanDocketChildren(td.id);
      }
      for (const uid of testUserIds) {
        db.prepare('DELETE FROM notifications WHERE user_id = ?').run(uid);
        db.prepare('DELETE FROM docket_audit_history WHERE changed_by = ?').run(uid);
        db.prepare('DELETE FROM provisioning_jobs WHERE initiated_by = ?').run(uid);
        db.prepare('DELETE FROM audit_logs WHERE user_id = ?').run(uid);
        db.prepare('DELETE FROM users WHERE id = ?').run(uid);
      }
      // Clean any orphaned usr-test-* users from earlier interrupted runs
      const oldTestUsers = db.prepare("SELECT id FROM users WHERE id LIKE 'usr-test-%'").all() as any[];
      for (const tu of oldTestUsers) {
        db.prepare('DELETE FROM notifications WHERE user_id = ?').run(tu.id);
        db.prepare('DELETE FROM docket_audit_history WHERE changed_by = ?').run(tu.id);
        db.prepare('DELETE FROM provisioning_jobs WHERE initiated_by = ?').run(tu.id);
        db.prepare('DELETE FROM audit_logs WHERE user_id = ?').run(tu.id);
        db.prepare('DELETE FROM users WHERE id = ?').run(tu.id);
      }
    } catch (cleanupErr) {
      console.error('[Test Cleanup Warning]:', cleanupErr);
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
