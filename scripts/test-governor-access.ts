import dotenv from 'dotenv';
import { initDatabase, db } from '../server/db';
import { generateToken, type UserSession, getUserById } from '../server/auth';
import express from 'express';
import { metricsRouter } from '../server/routes/metrics';
import http from 'http';

dotenv.config();

async function runScenarioTests() {
  console.log('===============================================================');
  console.log(' EMC 360 — ELGEYO-MARAKWET COUNTY GOVERNMENT');
  console.log(' PHASE 1: GOVERNOR DASHBOARD EXCLUSIVITY & ACCESS CONTROL TESTS');
  console.log('===============================================================\n');

  initDatabase();

  // Ensure cadre accounts are seeded in database
  const govUser = getUserById('usr-gov-001') || {
    id: 'usr-gov-001',
    national_id_or_payroll: 'EMC/EXEC/001',
    full_name: 'H.E. Wisley Rotich',
    email: 'governor@elgeyomarakwet.go.ke',
    role: 'governor',
    designation: 'Governor, Elgeyo-Marakwet County',
    docket_id: null,
    department_id: null,
    permissions: ['view_governor_dashboard', 'manage_dockets', 'approve_projects'],
  };

  const depGovUser = getUserById('usr-depgov-002') || {
    id: 'usr-depgov-002',
    national_id_or_payroll: 'EMC/EXEC/002',
    full_name: 'H.E. Prof. Grace Cheserek',
    email: 'deputy.governor@elgeyomarakwet.go.ke',
    role: 'deputy_governor',
    designation: 'Deputy Governor, Elgeyo-Marakwet County',
    docket_id: null,
    department_id: null,
    permissions: ['view_all_projects', 'view_all_budgets'],
  };

  const cecmUser = getUserById('usr-cecm-water') || {
    id: 'usr-cecm-water',
    national_id_or_payroll: 'EMC/CECM/014',
    full_name: 'Jason Lagat',
    email: 'cecm.water@elgeyomarakwet.go.ke',
    role: 'cecm',
    designation: 'CECM — Water, Environment & Climate Change',
    docket_id: 'water-environment',
    department_id: null,
    permissions: ['view_docket_workspace', 'manage_docket_projects'],
  };

  const hrUser = getUserById('usr-hr-director') || {
    id: 'usr-hr-director',
    national_id_or_payroll: 'EMC/HRM/001',
    full_name: 'Jane Chesire',
    email: 'hr.director@elgeyomarakwet.go.ke',
    role: 'hr_director',
    designation: 'Director of Human Resource Management',
    docket_id: 'public-service-admin',
    department_id: null,
    permissions: ['manage_staff', 'view_hr_dashboard'],
  };

  const deptStaffUser = getUserById('usr-inspector-01') || {
    id: 'usr-inspector-01',
    national_id_or_payroll: 'EMC/INSP/078',
    full_name: 'Kipruto Komen',
    email: 'inspector.komen@elgeyomarakwet.go.ke',
    role: 'field_inspector',
    designation: 'Senior County Field Quality Inspector',
    docket_id: null,
    department_id: null,
    permissions: ['view_assigned_projects', 'create_inspections'],
  };

  // Start temporary test express server
  const testApp = express();
  testApp.use(express.json());
  testApp.use('/api', metricsRouter);

  const server = http.createServer(testApp);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const port = (server.address() as any).port;
  const baseUrl = `http://127.0.0.1:${port}/api/metrics/executive-summary`;

  let passedScenarios = 0;
  const totalScenarios = 8;

  async function makeRequest(token?: string) {
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const res = await fetch(baseUrl, { method: 'GET', headers });
    let body: any = null;
    try {
      body = await res.json();
    } catch {}
    return { status: res.status, body };
  }

  try {
    // Scenario 1: Authenticated Governor can access Governor Dashboard endpoint
    console.log('Testing Scenario 1: Authenticated Governor can access the Governor Dashboard...');
    const govToken = generateToken(govUser as UserSession);
    const s1 = await makeRequest(govToken);
    if (s1.status === 200 && s1.body && s1.body.kpis) {
      console.log('✔ [PASS] Scenario 1: HTTP 200 OK — Governor granted access to executive KPIs.');
      passedScenarios++;
    } else {
      console.error(`✖ [FAIL] Scenario 1: Expected 200, got ${s1.status}`, s1.body);
    }

    // Scenario 2: CECM cannot access Governor Dashboard
    console.log('\nTesting Scenario 2: CECM cannot access the Governor Dashboard...');
    const cecmToken = generateToken(cecmUser as UserSession);
    const s2 = await makeRequest(cecmToken);
    if (s2.status === 403 && s2.body?.error?.includes('Access Denied')) {
      console.log('✔ [PASS] Scenario 2: HTTP 403 Forbidden — CECM access strictly denied.');
      passedScenarios++;
    } else {
      console.error(`✖ [FAIL] Scenario 2: Expected 403, got ${s2.status}`, s2.body);
    }

    // Scenario 3: Deputy Governor cannot access it by default
    console.log('\nTesting Scenario 3: Deputy Governor cannot access the Governor Dashboard by default...');
    const depGovToken = generateToken(depGovUser as UserSession);
    const s3 = await makeRequest(depGovToken);
    if (s3.status === 403 && s3.body?.error?.includes('Access Denied')) {
      console.log('✔ [PASS] Scenario 3: HTTP 403 Forbidden — Deputy Governor restricted by default.');
      passedScenarios++;
    } else {
      console.error(`✖ [FAIL] Scenario 3: Expected 403, got ${s3.status}`, s3.body);
    }

    // Scenario 4: HR personnel cannot access it by default
    console.log('\nTesting Scenario 4: HR personnel cannot access it by default...');
    const hrToken = generateToken(hrUser as UserSession);
    const s4 = await makeRequest(hrToken);
    if (s4.status === 403 && s4.body?.error?.includes('Access Denied')) {
      console.log('✔ [PASS] Scenario 4: HTTP 403 Forbidden — HR Director restricted from executive dashboard.');
      passedScenarios++;
    } else {
      console.error(`✖ [FAIL] Scenario 4: Expected 403, got ${s4.status}`, s4.body);
    }

    // Scenario 5: Departmental staff cannot access it by default
    console.log('\nTesting Scenario 5: Departmental staff cannot access it by default...');
    const deptToken = generateToken(deptStaffUser as UserSession);
    const s5 = await makeRequest(deptToken);
    if (s5.status === 403 && s5.body?.error?.includes('Access Denied')) {
      console.log('✔ [PASS] Scenario 5: HTTP 403 Forbidden — Field Inspector / Staff restricted from executive dashboard.');
      passedScenarios++;
    } else {
      console.error(`✖ [FAIL] Scenario 5: Expected 403, got ${s5.status}`, s5.body);
    }

    // Scenario 6: Unauthenticated users cannot access protected dashboard endpoints
    console.log('\nTesting Scenario 6: Unauthenticated users cannot access protected dashboard endpoints...');
    const s6 = await makeRequest(undefined);
    if (s6.status === 401 && s6.body?.error?.includes('Authentication required')) {
      console.log('✔ [PASS] Scenario 6: HTTP 401 Unauthorized — Unauthenticated requests rejected.');
      passedScenarios++;
    } else {
      console.error(`✖ [FAIL] Scenario 6: Expected 401, got ${s6.status}`, s6.body);
    }

    // Scenario 7: Direct URL access does not bypass authorization
    console.log('\nTesting Scenario 7: Direct URL access with forged / invalid authorization token...');
    const s7 = await makeRequest('invalid-or-forged-token-abc');
    if (s7.status === 401) {
      console.log('✔ [PASS] Scenario 7: HTTP 401 Unauthorized — Forged/tampered tokens cannot bypass authorization.');
      passedScenarios++;
    } else {
      console.error(`✖ [FAIL] Scenario 7: Expected 401, got ${s7.status}`, s7.body);
    }

    // Scenario 8: Protected API endpoints return 403 to non-governor roles & log audit
    console.log('\nTesting Scenario 8: Non-governor role access audit logging...');
    const auditStmt = db.prepare(`
      SELECT * FROM audit_logs
      WHERE action = 'UNAUTHORIZED_ACCESS_ATTEMPT'
      ORDER BY timestamp DESC
      LIMIT 1
    `);
    const latestAudit = auditStmt.get() as any;
    if (latestAudit && latestAudit.action === 'UNAUTHORIZED_ACCESS_ATTEMPT') {
      console.log(`✔ [PASS] Scenario 8: Unauthorized access attempt successfully audited in immutable log (User: ${latestAudit.user_name || latestAudit.user_role}).`);
      passedScenarios++;
    } else {
      console.error('✖ [FAIL] Scenario 8: Audit log not recorded for unauthorized access attempt.');
    }

    console.log('\n===============================================================');
    console.log(` SUMMARY: ${passedScenarios}/${totalScenarios} SCENARIOS PASSED`);
    console.log('===============================================================');

    if (passedScenarios === totalScenarios) {
      console.log('\n✔ PHASE 1: ALL 8 GOVERNOR EXCLUSIVITY & ACCESS CONTROL SCENARIOS VERIFIED.');
    } else {
      console.error(`\n❌ ${totalScenarios - passedScenarios} scenarios failed.`);
      process.exit(1);
    }
  } finally {
    server.close();
  }
}

runScenarioTests().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
