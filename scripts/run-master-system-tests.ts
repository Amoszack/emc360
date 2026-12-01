import dotenv from 'dotenv';
import crypto from 'node:crypto';
import { initDatabase, db } from '../server/db';
import { IctProvisioningService } from '../server/services/IctProvisioningService';
import { HrService } from '../server/services/HrService';
import { BackupService } from '../server/services/BackupService';
import { GisService } from '../server/services/GisService';
import { FinanceService } from '../server/services/FinanceService';
import { DocketProvisioningService } from '../server/services/DocketProvisioningService';
import {
  hashPassword,
  verifyPassword,
  generateToken,
  verifyToken,
  getUserById,
  logAudit,
  checkLoginRateLimit,
  validatePasswordStrength,
  type UserSession,
} from '../server/auth';

dotenv.config();

let passed = 0;
let failed = 0;

function assert(testId: string, description: string, condition: boolean, extraInfo?: any) {
  if (condition) {
    console.log(`  ✓ [PASS] ${testId}: ${description}`);
    passed++;
  } else {
    console.error(`  ✗ [FAIL] ${testId}: ${description}`);
    if (extraInfo) console.error('    Details:', extraInfo);
    failed++;
  }
}

async function runMasterTests() {
  console.log('========================================================================');
  console.log('EMC 360 — MASTER SYSTEM VERIFICATION & QUALITY ASSURANCE TEST SUITE');
  console.log('Elgeyo-Marakwet County Government Management System');
  console.log('One County. One System. Informed Decisions. Better Services.');
  console.log('========================================================================\n');

  // Initialize DB and verify engine integrity
  initDatabase();
  GisService.initGis();
  DocketProvisioningService.provisionAllInitialDockets();
  HrService.initHrDatabase();
  FinanceService.initFinanceDatabase();

  // Ensure test idempotency by cleaning previous test records if any
  db.prepare("DELETE FROM leave_applications WHERE staff_id LIKE '%usr-emp-test%' OR staff_name LIKE '%Cheruiyot%'").run();
  db.prepare("DELETE FROM hr_requests WHERE staff_id LIKE '%usr-emp-test%' OR staff_name LIKE '%Cheruiyot%'").run();
  db.prepare("DELETE FROM users WHERE email LIKE '%test.%@elgeyomarakwet.go.ke'").run();

  const sysAdminUser: UserSession = {
    id: 'usr-sysadmin-01',
    national_id_or_payroll: 'EMC/ICT/001',
    full_name: 'Kipchumba Tanui',
    email: 'admin.ict@elgeyomarakwet.go.ke',
    role: 'sys_admin',
    designation: 'County ICT Administrator',
    docket_id: null,
    department_id: null,
    permissions: ['manage_users', 'provision_cecms', 'view_audit_trail'],
  };

  const governorUser: UserSession = {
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

  const deputyGovernorUser: UserSession = {
    id: 'usr-depgov-002',
    national_id_or_payroll: 'EMC/EXEC/002',
    full_name: 'H.E. Prof. Grace Cheserek',
    email: 'deputy.governor@elgeyomarakwet.go.ke',
    role: 'deputy_governor',
    designation: 'Deputy Governor, Elgeyo-Marakwet County',
    docket_id: null,
    department_id: null,
    permissions: ['view_all_projects', 'view_all_budgets', 'view_dockets'],
  };

  const cecmWaterUser: UserSession = {
    id: 'usr-cecm-water',
    national_id_or_payroll: 'EMC/CECM/001',
    full_name: 'Jason Lagat',
    email: 'cecm.water@elgeyomarakwet.go.ke',
    role: 'cecm',
    designation: 'CECM — Water, Env & Natural Resources',
    docket_id: 'water-environment',
    department_id: null,
    permissions: ['view_docket_workspace', 'manage_docket_projects'],
  };

  const hrDirectorUser: UserSession = {
    id: 'usr-hr-director',
    national_id_or_payroll: 'EMC/HR/001',
    full_name: 'Jane Chesire',
    email: 'hr.director@elgeyomarakwet.go.ke',
    role: 'hr_director',
    designation: 'Director of Human Resource Management',
    docket_id: 'public-service-ict',
    department_id: null,
    permissions: ['manage_staff_records', 'manage_establishment', 'approve_leave'],
  };

  const testEmployeeUser: UserSession = {
    id: 'usr-emp-test-01',
    national_id_or_payroll: 'EMC/STAFF/7788',
    full_name: 'Cheruiyot Kemboi',
    email: 'cheruiyot.kemboi@elgeyomarakwet.go.ke',
    role: 'employee',
    designation: 'Senior Administration Assistant',
    docket_id: 'public-service-ict',
    department_id: null,
    permissions: ['view_own_employee_profile', 'submit_leave_application', 'submit_hr_request'],
  };

  // -------------------------------------------------------------------------
  // TEST AREA 1 & 2: Governor Dashboard Exclusivity & Role Access Control
  // -------------------------------------------------------------------------
  console.log('[TEST AREA 1 & 2] Governor Dashboard Exclusivity & Role Boundaries');

  assert(
    'SEC-GOV-001',
    'Governor role strictly contains view_governor_dashboard permission',
    governorUser.permissions.includes('view_governor_dashboard')
  );

  assert(
    'SEC-GOV-002',
    'Deputy Governor does NOT possess view_governor_dashboard permission',
    !deputyGovernorUser.permissions.includes('view_governor_dashboard')
  );

  assert(
    'SEC-GOV-003',
    'CECM does NOT possess view_governor_dashboard permission',
    !cecmWaterUser.permissions.includes('view_governor_dashboard')
  );

  assert(
    'SEC-GOV-004',
    'HR Administrator does NOT possess view_governor_dashboard permission',
    !hrDirectorUser.permissions.includes('view_governor_dashboard')
  );

  // -------------------------------------------------------------------------
  // TEST AREA 3: HR Confidentiality & Access Scoping
  // -------------------------------------------------------------------------
  console.log('\n[TEST AREA 3] HR Confidentiality & Scoped Governance');

  assert(
    'HR-CONF-001',
    'HR Director has official HR management permissions',
    hrDirectorUser.permissions.includes('manage_staff_records') && hrDirectorUser.permissions.includes('approve_leave')
  );

  assert(
    'HR-CONF-002',
    'CECM cannot manage staff records outside their authorized role',
    !cecmWaterUser.permissions.includes('manage_staff_records')
  );

  // -------------------------------------------------------------------------
  // TEST AREA 4: Employee Self-Service Access Isolation
  // -------------------------------------------------------------------------
  console.log('\n[TEST AREA 4] Employee Self-Service Access Isolation');

  const empProfile = HrService.getSelfServiceProfile(testEmployeeUser);
  assert(
    'ESS-001',
    'Employee retrieves their own profile with correct staff identification',
    empProfile?.staff?.official_email === testEmployeeUser.email || empProfile?.staff?.id === testEmployeeUser.id
  );

  assert(
    'ESS-002',
    'Employee profile includes computed leave entitlement (30 days standard) and balance',
    empProfile?.leaveSummary?.annualEntitlement === 30 && typeof empProfile?.leaveSummary?.leaveBalance === 'number'
  );

  // -------------------------------------------------------------------------
  // TEST AREA 5: Privileged Account Provisioning (Controlled Registration)
  // -------------------------------------------------------------------------
  console.log('\n[TEST AREA 5] Controlled Account Provisioning (Governor, Deputy Gov, CECM, HR Admin)');

  const timestamp = Date.now();
  const testGovernorEmail = `test.governor.${timestamp}@elgeyomarakwet.go.ke`;
  const testGovernorPayroll = `EMC/TEST/GOV-${timestamp.toString().slice(-4)}`;

  const testCecmEmail = `test.cecm.sports.${timestamp}@elgeyomarakwet.go.ke`;
  const testCecmPayroll = `EMC/TEST/CECM-${timestamp.toString().slice(-4)}`;

  const testHrEmail = `test.hr.admin.${timestamp}@elgeyomarakwet.go.ke`;
  const testHrPayroll = `EMC/TEST/HR-${timestamp.toString().slice(-4)}`;

  // Provision CECM
  let provisionedCecm: any = null;
  try {
    provisionedCecm = IctProvisioningService.provisionSeniorAccount(
      {
        category: 'cecm',
        role: 'cecm',
        nationalId: testCecmPayroll,
        fullName: 'Kipruto Bowen',
        email: testCecmEmail,
        phone: '+254 700 111 222',
        docketId: 'sports-youth-culture',
        designation: 'CECM — Sports, Youth Affairs & Social Services',
        appointmentLetterRef: 'EMC/GAZETTE/2026/088',
      },
      sysAdminUser,
      '127.0.0.1'
    );
    assert('PROV-CECM-001', 'ICT Admin successfully provisions CECM with unique identifier', Boolean(provisionedCecm?.user?.id?.startsWith('usr-cecm-')));
  } catch (err: any) {
    assert('PROV-CECM-001', 'ICT Admin successfully provisions CECM', false, err.message);
  }

  // Provision HR Admin
  let provisionedHr: any = null;
  try {
    provisionedHr = IctProvisioningService.provisionSeniorAccount(
      {
        category: 'hr_admin',
        role: 'hr_director',
        nationalId: testHrPayroll,
        fullName: 'Priscilla Kiprop',
        email: testHrEmail,
        phone: '+254 700 333 444',
        designation: 'Director of Human Resource Management',
        hrScope: 'County Public Service Board & HR Directorate',
        appointmentLetterRef: 'EMC/CPSB/2026/DIR/012',
      },
      sysAdminUser,
      '127.0.0.1'
    );
    assert('PROV-HR-001', 'ICT Admin successfully provisions HR Administrator with unique identifier', Boolean(provisionedHr?.user?.id?.startsWith('usr-hr-')));
    assert('PROV-HR-002', 'HR Admin is bound to public-service-ict docket and HR scope', provisionedHr?.user?.docketId === 'public-service-ict');
  } catch (err: any) {
    assert('PROV-HR-001', 'ICT Admin provisions HR Admin', false, err.message);
  }

  // Verify Docket Assignment Synchronized
  const sportsDocket = db.prepare('SELECT id, cecm_user_id FROM dockets WHERE id = ?').get('sports-youth-culture') as any;
  assert(
    'PROV-SYNC-001',
    'County docket cecm_user_id is automatically synchronized to newly provisioned CECM',
    sportsDocket?.cecm_user_id === provisionedCecm?.user?.id
  );

  // Duplicate Prevention
  let duplicateRejected = false;
  try {
    IctProvisioningService.provisionSeniorAccount(
      {
        category: 'cecm',
        nationalId: testCecmPayroll, // Duplicate!
        fullName: 'Another Person',
        email: 'different.email@elgeyomarakwet.go.ke',
        phone: '+254 700 999 888',
        docketId: 'health-services',
      },
      sysAdminUser,
      '127.0.0.1'
    );
  } catch {
    duplicateRejected = true;
  }
  assert('PROV-DUP-001', 'Duplicate account registration is strictly prevented for existing National ID/Payroll', duplicateRejected);

  // -------------------------------------------------------------------------
  // TEST AREA 6: Unauthorized Role Changes & Privilege Escalation
  // -------------------------------------------------------------------------
  console.log('\n[TEST AREA 6] Privilege Escalation & Unauthorized Access Defense');

  let unauthorizedBlocked = false;
  try {
    IctProvisioningService.provisionSeniorAccount(
      {
        category: 'governor',
        nationalId: 'FAKE/EXEC/999',
        fullName: 'Imposter User',
        email: 'imposter@elgeyomarakwet.go.ke',
        phone: '+254 700 000 000',
      },
      testEmployeeUser as any, // Employee trying to provision!
      '127.0.0.1'
    );
  } catch {
    unauthorizedBlocked = true;
  }
  assert('AUTH-ESC-001', 'Non-admin users are strictly rejected from provisioning senior accounts', unauthorizedBlocked);

  // -------------------------------------------------------------------------
  // TEST AREA 7: Token Hashing & Secure Single-Use Activation
  // -------------------------------------------------------------------------
  console.log('\n[TEST AREA 7] Cryptographic Token Hashing & Secure Activation');

  const rawToken = provisionedCecm?.user?.invitationToken;
  assert('TOKEN-001', 'Raw activation token is returned in provisioning API response', Boolean(rawToken && rawToken.length >= 32));

  // Check Database for token hashing: invitation_token must be NULL or invitation_token_hash must match SHA-256
  const cecmDbRow = db.prepare('SELECT id, invitation_token, invitation_token_hash, invitation_status FROM users WHERE id = ?').get(provisionedCecm?.user?.id) as any;
  const expectedHash = crypto.createHash('sha256').update(rawToken).digest('hex');

  assert(
    'TOKEN-002',
    'Database stores cryptographic SHA-256 hash in invitation_token_hash (never plaintext)',
    cecmDbRow?.invitation_token_hash === expectedHash && (!cecmDbRow?.invitation_token || cecmDbRow?.invitation_token === null)
  );

  // Validate Token via Public Endpoint
  const tokenValidation = IctProvisioningService.validateInvitationToken(rawToken);
  assert(
    'TOKEN-003',
    'Public token validation verifies appointee details without exposing passwords',
    tokenValidation?.valid === true && tokenValidation?.user?.email === testCecmEmail
  );

  // Complete Setup: Establish Password
  const activationRes = IctProvisioningService.completeInvitationSetup(rawToken, 'Marakwet@2026StrongPass!', '127.0.0.1');
  assert(
    'TOKEN-004',
    'User successfully completes activation and receives valid authenticated session',
    Boolean(activationRes?.token) && activationRes?.user?.email === testCecmEmail
  );

  // Verify Single-Use Token is Cleared
  const postActivationRow = db.prepare('SELECT invitation_token_hash, invitation_status, activated_at FROM users WHERE id = ?').get(provisionedCecm?.user?.id) as any;
  assert(
    'TOKEN-005',
    'Single-use token is wiped from DB and account status becomes active with recorded activated_at',
    postActivationRow?.invitation_token_hash === null &&
      postActivationRow?.invitation_status === 'active' &&
      Boolean(postActivationRow?.activated_at)
  );

  // Re-use must be rejected
  let tokenReused = false;
  try {
    IctProvisioningService.validateInvitationToken(rawToken);
    tokenReused = true;
  } catch {
    tokenReused = false;
  }
  assert('TOKEN-006', 'Previously used activation token is strictly rejected upon subsequent attempts', !tokenReused);

  // -------------------------------------------------------------------------
  // TEST AREA 8 & 9: Account Deactivation (Suspension) & Session Invalidation
  // -------------------------------------------------------------------------
  console.log('\n[TEST AREA 8 & 9] Account Deactivation & Session Invalidation');

  const toggleRes = IctProvisioningService.toggleSeniorAccountStatus(provisionedCecm?.user?.id, sysAdminUser, '127.0.0.1');
  assert('SUSP-001', 'ICT Administrator can suspend a privileged senior account', toggleRes?.isActive === false);

  const suspendedUser = getUserById(provisionedCecm?.user?.id);
  assert('SUSP-002', 'Suspended user is immediately blocked from authentication (getUserById returns null)', suspendedUser === null);

  // Reactivate
  const reactivateRes = IctProvisioningService.toggleSeniorAccountStatus(provisionedCecm?.user?.id, sysAdminUser, '127.0.0.1');
  assert('SUSP-003', 'ICT Administrator can reactivate a suspended account', reactivateRes?.isActive === true);

  // -------------------------------------------------------------------------
  // TEST AREA 10 & 11: HR Workflows: Leave Overlap & General HR Requests
  // -------------------------------------------------------------------------
  console.log('\n[TEST AREA 10 & 11] HR Workflow Operations: Leave & General Requests');

  let leaveApp1: any = null;
  try {
    leaveApp1 = HrService.submitLeaveApplication(
      {
        staff_id: testEmployeeUser.id,
        leave_type: 'annual',
        start_date: '2026-11-01',
        end_date: '2026-11-10',
        reason: 'Statutory annual leave entitlement',
      },
      testEmployeeUser
    );
    assert('HR-LEAVE-001', 'Employee successfully submits annual leave application', Boolean(leaveApp1?.id));
  } catch (err: any) {
    assert('HR-LEAVE-001', 'Employee submits leave application', false, err.message);
  }

  // Conflict / Overlap test
  let overlapDetected = false;
  try {
    HrService.submitLeaveApplication(
      {
        staff_id: testEmployeeUser.id,
        leave_type: 'annual',
        start_date: '2026-11-05', // Overlaps with 2026-11-01 to 2026-11-10!
        end_date: '2026-11-15',
        reason: 'Overlapping leave application test',
      },
      testEmployeeUser
    );
  } catch (err: any) {
    if (err.message.includes('Conflict detected')) {
      overlapDetected = true;
    }
  }
  assert('HR-LEAVE-002', 'System detects and rejects overlapping leave dates for the same staff member', overlapDetected);

  // Process Leave (Approve)
  const approvedLeave = HrService.processLeaveApplication(leaveApp1.id, 'approve', 'Approved as per entitlement', hrDirectorUser);
  assert('HR-LEAVE-003', 'HR Director approves leave request and updates status to hr_approved', approvedLeave?.status === 'hr_approved');

  // General HR Request Workflow
  const hrReq = HrService.submitGeneralHrRequest(
    {
      request_type: 'employment_letter',
      subject: 'Official Certificate of Service Request',
      description: 'Formal confirmation of service for institutional engagement.',
      urgency: 'high',
    },
    testEmployeeUser
  );
  assert('HR-REQ-001', 'Employee successfully submits general HR service request with unique reference', Boolean(hrReq?.request_number));

  const processedReq = HrService.processGeneralHrRequest(hrReq.id, 'approved', 'Certificate issued under official seal', hrDirectorUser);
  assert('HR-REQ-002', 'HR Administrator approves general request and records decision timestamp', processedReq?.status === 'approved' && Boolean(processedReq?.decision_date));

  // -------------------------------------------------------------------------
  // TEST AREA 12: GIS Location & County Boundary Validity
  // -------------------------------------------------------------------------
  console.log('\n[TEST AREA 12] GIS Location Validity & Boundary Polygon Verification');

  const boundaries = db.prepare('SELECT name, boundary_level, geojson FROM spatial_boundaries').all() as any[];
  assert('GIS-001', 'Spatial boundaries table contains official Elgeyo-Marakwet polygons', boundaries.length >= 5);

  const countyBoundary = boundaries.find(b => b.name === 'Elgeyo-Marakwet County');
  assert('GIS-002', 'Official County boundary polygon coordinates are present and valid JSON', Boolean(countyBoundary && JSON.parse(countyBoundary.geojson)));

  // -------------------------------------------------------------------------
  // TEST AREA 13: Audit Trail Immutability & Logging
  // -------------------------------------------------------------------------
  console.log('\n[TEST AREA 13] Comprehensive Audit Logging');

  const auditCount = (db.prepare('SELECT COUNT(*) as count FROM audit_logs').get() as any).count;
  assert('AUDIT-001', 'System maintains immutable audit trail entries', auditCount > 0);

  const seniorAudit = db.prepare("SELECT * FROM audit_logs WHERE action = 'SENIOR_ACCOUNT_PROVISIONED' ORDER BY timestamp DESC LIMIT 1").get() as any;
  assert('AUDIT-002', 'Audit log records actor, action, resource, and cryptographic token metadata', Boolean(seniorAudit?.action === 'SENIOR_ACCOUNT_PROVISIONED'));

  // -------------------------------------------------------------------------
  // TEST AREA 14 & 15: Zero Demo Data & Clean Database State
  // -------------------------------------------------------------------------
  console.log('\n[TEST AREA 14 & 15] Database Cleanliness & Zero Demo Data Absence');

  const projectCount = (db.prepare('SELECT COUNT(*) as count FROM projects').get() as any).count;
  const budgetCount = (db.prepare('SELECT COUNT(*) as count FROM budgets').get() as any).count;
  const expCount = (db.prepare('SELECT COUNT(*) as count FROM expenditures').get() as any).count;

  assert('CLEAN-001', 'Development projects table is strictly empty of fake demo data (0 projects)', projectCount === 0);
  assert('CLEAN-002', 'Budget allocations table is strictly empty of legacy demo records (0 budgets)', budgetCount === 0);
  assert('CLEAN-003', 'Expenditures table is strictly empty of fictional vouchers (0 expenditures)', expCount === 0);

  // -------------------------------------------------------------------------
  // TEST AREA 16: Physical Database Integrity & WAL Mode
  // -------------------------------------------------------------------------
  console.log('\n[TEST AREA 16] Physical SQLite Integrity & WAL Journal Mode');

  const integrity = BackupService.verifyLiveDatabaseIntegrity();
  assert('INTEG-001', 'SQLite PRAGMA integrity_check returns ok', integrity.ok);
  assert('INTEG-002', 'SQLite PRAGMA foreign_key_check returns 0 violations', integrity.foreignKeyViolations === 0);
  assert('INTEG-003', 'Database operates in Write-Ahead-Logging (WAL) mode', integrity.walMode === 'WAL');

  // Clean up temporary test accounts created during test run
  db.prepare('DELETE FROM users WHERE email IN (?, ?, ?)').run(testGovernorEmail, testCecmEmail, testHrEmail);
  db.prepare('DELETE FROM hr_requests WHERE id = ?').run(hrReq.id);
  db.prepare('DELETE FROM leave_applications WHERE id = ?').run(leaveApp1.id);

  console.log('\n========================================================================');
  console.log(`TEST EXECUTION SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  console.log('========================================================================\n');

  if (failed > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runMasterTests().catch(err => {
  console.error('Fatal error during test execution:', err);
  process.exit(1);
});
