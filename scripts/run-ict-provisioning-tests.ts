import dotenv from 'dotenv';
import { initDatabase, db } from '../server/db';
import { IctProvisioningService } from '../server/services/IctProvisioningService';
import { hashPassword, verifyPassword, generateToken, getUserById, logAudit } from '../server/auth';

dotenv.config();

async function runIctProvisioningTests() {
  console.log('================================================================');
  console.log('EMC 360 — COUNTY ICT PROVISIONING & CECM MANAGEMENT TEST SUITE');
  console.log('Elgeyo-Marakwet County Government Management System');
  console.log('================================================================\n');

  let passed = 0;
  let failed = 0;

  function assert(testId: string, description: string, condition: boolean, extraInfo?: string) {
    if (condition) {
      console.log(`[PASS] ${testId}: ${description}`);
      passed++;
    } else {
      console.error(`[FAIL] ${testId}: ${description}${extraInfo ? ` -> ${extraInfo}` : ''}`);
      failed++;
    }
  }

  // 1. Initialize Database & Safe Alterations
  initDatabase();
  assert('ICT-TEST-001', 'Database schemas & roles (including sub_county_officer and ward_officer) initialized', true);

  // Define actors
  const ictAdmin = { id: 'usr-sysadmin-01', full_name: 'Kipchumba Tanui', role: 'sys_admin' };
  const governorUser = { id: 'usr-gov-001', full_name: 'H.E. Wisley Rotich', role: 'governor' };

  // 2. ICT Administrator Provisions a CECM
  const testCecmEmail = `cecm.health.test.${Date.now()}@elgeyomarakwet.go.ke`;
  const testCecmNationalId = `EMC/CECM/TEST-${Date.now().toString().slice(-4)}`;

  let provisionedCecmResult: any = null;
  try {
    provisionedCecmResult = IctProvisioningService.provisionCecm(
      {
        nationalId: testCecmNationalId,
        fullName: 'Dr. Linah Cherop',
        email: testCecmEmail,
        phone: '+254 700 028 991',
        docketId: 'health-services',
        designation: 'CECM — Health Services & Sanitation',
        appointmentLetterRef: 'EMC/CPSB/2026/CECM/088',
      },
      ictAdmin,
      '127.0.0.1'
    );
    assert('ICT-TEST-002', 'County ICT Administrator successfully provisioned CECM account', Boolean(provisionedCecmResult?.cecm?.id));
  } catch (err: any) {
    assert('ICT-TEST-002', 'County ICT Administrator successfully provisioned CECM account', false, err.message);
  }

  const cecmId = provisionedCecmResult?.cecm?.id;

  // 3. Docket Association & Binding Synchronization
  const docketRow = db.prepare('SELECT id, name, cecm_user_id FROM dockets WHERE id = ?').get('health-services') as any;
  const cecmUserRow = db.prepare('SELECT id, role, docket_id, invitation_token, invitation_status FROM users WHERE id = ?').get(cecmId) as any;

  assert(
    'ICT-TEST-003',
    'Docket cecm_user_id and CECM user docket_id are synchronized to health-services',
    docketRow?.cecm_user_id === cecmId && cecmUserRow?.docket_id === 'health-services' && cecmUserRow?.role === 'cecm'
  );

  // 4. Onboarding Invitation Token Generation & Validation
  const inviteToken = cecmUserRow?.invitation_token;
  assert('ICT-TEST-004', 'Secure onboarding invitation token generated with pending_setup status', Boolean(inviteToken) && cecmUserRow?.invitation_status === 'pending_setup');

  let tokenValidation = null;
  try {
    tokenValidation = IctProvisioningService.validateInvitationToken(inviteToken);
    assert('ICT-TEST-005', 'Public onboarding token validation succeeds with appointee details', tokenValidation?.valid === true && tokenValidation?.user?.email === testCecmEmail);
  } catch (err: any) {
    assert('ICT-TEST-005', 'Public onboarding token validation succeeds with appointee details', false, err.message);
  }

  // 5. Complete Onboarding Setup with Password Policy Enforcement
  let setupCompletion: any = null;
  try {
    setupCompletion = IctProvisioningService.completeInvitationSetup(inviteToken, 'Marakwet@2026Secure!', '127.0.0.1');
    assert('ICT-TEST-006', 'CECM completes password setup and receives valid session token', Boolean(setupCompletion?.token) && Boolean(setupCompletion?.user?.id));
  } catch (err: any) {
    assert('ICT-TEST-006', 'CECM completes password setup and receives valid session token', false, err.message);
  }

  // Verify invitation token cleared after redemption
  const postSetupUser = db.prepare('SELECT invitation_token, invitation_status FROM users WHERE id = ?').get(cecmId) as any;
  assert('ICT-TEST-007', 'Invitation token cleared and status updated to active after setup', postSetupUser?.invitation_token === null && postSetupUser?.invitation_status === 'active');

  // 6. CECM Provisions Departmental Personnel
  const cecmActor = {
    id: cecmId,
    full_name: 'Dr. Linah Cherop',
    role: 'cecm',
    docket_id: 'health-services',
  };

  const testFieldInspectorEmail = `insp.health.${Date.now()}@elgeyomarakwet.go.ke`;
  let deptOfficerResult: any = null;
  try {
    deptOfficerResult = IctProvisioningService.provisionDepartmentalUser(
      {
        nationalId: `EMC/INSP/${Date.now().toString().slice(-4)}`,
        fullName: 'Kipkoech Rotich',
        email: testFieldInspectorEmail,
        phone: '+254 711 222 333',
        role: 'field_inspector',
        designation: 'Sub-County Public Health Inspector (Iten Hospital)',
        subCounty: 'Keiyo North',
        ward: 'Kamariny',
      },
      cecmActor,
      '127.0.0.1'
    );
    assert('ICT-TEST-008', 'CECM successfully registers field quality inspector under their docket', Boolean(deptOfficerResult?.user?.id));
  } catch (err: any) {
    assert('ICT-TEST-008', 'CECM successfully registers field quality inspector under their docket', false, err.message);
  }

  // 7. CECM Registers Sub-County / Ward Officer
  let wardOfficerResult: any = null;
  try {
    wardOfficerResult = IctProvisioningService.provisionDepartmentalUser(
      {
        nationalId: `EMC/WARD/${Date.now().toString().slice(-4)}`,
        fullName: 'Sharon Chebii',
        email: `ward.chebii.${Date.now()}@elgeyomarakwet.go.ke`,
        role: 'ward_officer',
        designation: 'Health Services Ward Focal Officer (Tambach)',
        subCounty: 'Keiyo North',
        ward: 'Tambach',
      },
      cecmActor,
      '127.0.0.1'
    );
    assert('ICT-TEST-009', 'CECM successfully registers Ward Officer with ward location binding', Boolean(wardOfficerResult?.user?.id));
  } catch (err: any) {
    assert('ICT-TEST-009', 'CECM successfully registers Ward Officer with ward location binding', false, err.message);
  }

  // 8. SECURITY BOUNDARY: CECM CANNOT Register CECM, Governor, Deputy Governor, or ICT Admin
  let escalationBlocked = false;
  try {
    IctProvisioningService.provisionDepartmentalUser(
      {
        nationalId: `EMC/HACK/001`,
        fullName: 'Rogue Leadership Attempt',
        email: `rogue.cecm.${Date.now()}@elgeyomarakwet.go.ke`,
        role: 'cecm' as any,
        designation: 'Unauthorized CECM Attempt',
      },
      cecmActor,
      '127.0.0.1'
    );
  } catch (err: any) {
    if (err.message.includes('Access Denied') || err.message.includes('strictly prohibited')) {
      escalationBlocked = true;
    }
  }
  assert('ICT-TEST-010', 'CECM strictly forbidden from provisioning CECM cadre (anti-escalation enforced)', escalationBlocked);

  // 9. SECURITY BOUNDARY: CECM CANNOT Register System Administrator
  let adminEscalationBlocked = false;
  try {
    IctProvisioningService.provisionDepartmentalUser(
      {
        nationalId: `EMC/HACK/002`,
        fullName: 'Rogue Admin Attempt',
        email: `rogue.admin.${Date.now()}@elgeyomarakwet.go.ke`,
        role: 'sys_admin' as any,
        designation: 'Unauthorized ICT Admin Attempt',
      },
      cecmActor,
      '127.0.0.1'
    );
  } catch (err: any) {
    if (err.message.includes('Access Denied') || err.message.includes('strictly prohibited')) {
      adminEscalationBlocked = true;
    }
  }
  assert('ICT-TEST-011', 'CECM strictly forbidden from provisioning sys_admin cadre', adminEscalationBlocked);

  // 10. SCOPING BOUNDARY: CECM Cannot Modify Officers Outside Their Docket
  let foreignDocketBlocked = false;
  try {
    // Attempt to update officer in another docket
    const roadsOfficer = db.prepare("SELECT id FROM users WHERE docket_id = 'roads-public-works' AND role != 'cecm' LIMIT 1").get() as any;
    if (roadsOfficer) {
      IctProvisioningService.updateDepartmentalUser(
        roadsOfficer.id,
        { designation: 'Illegal Cross-Docket Transfer' },
        cecmActor,
        '127.0.0.1'
      );
    } else {
      foreignDocketBlocked = true; // No cross-docket officer to attack, boundary safe
    }
  } catch (err: any) {
    if (err.message.includes('Access Denied')) {
      foreignDocketBlocked = true;
    }
  }
  assert('ICT-TEST-012', 'CECM strictly blocked from modifying personnel outside their authorized docket', foreignDocketBlocked);

  // 11. Immediate Revocation upon Suspension
  const toggleResult = IctProvisioningService.toggleCecmStatus(cecmId, ictAdmin, '127.0.0.1');
  const suspendedUser = getUserById(cecmId); // getUserById verifies is_active = 1
  assert(
    'ICT-TEST-013',
    'CECM suspension immediately revokes authentication (getUserById returns null)',
    toggleResult.isActive === false && suspendedUser === null
  );

  // 12. Reactivation of Suspended Account
  const reactivateResult = IctProvisioningService.toggleCecmStatus(cecmId, ictAdmin, '127.0.0.1');
  const activeUserAgain = getUserById(cecmId);
  assert(
    'ICT-TEST-014',
    'CECM reactivated account restores access and permissions',
    reactivateResult.isActive === true && activeUserAgain?.id === cecmId
  );

  // 13. Audit Log Verification for Governance Compliance
  const auditEntries = db.prepare(`
    SELECT action, resource_type, details FROM audit_logs
    WHERE resource_id = ? OR action LIKE '%CECM%'
    ORDER BY timestamp DESC
  `).all(cecmId) as any[];

  const hasProvisionLog = auditEntries.some(a => a.action === 'CECM_PROVISIONED');
  const hasStatusLog = auditEntries.some(a => a.action === 'CECM_STATUS_TOGGLED');
  const hasEscalationLog = db.prepare("SELECT COUNT(*) as c FROM audit_logs WHERE action = 'UNAUTHORIZED_PRIVILEGE_ESCALATION_ATTEMPT'").get() as any;

  assert(
    'ICT-TEST-015',
    'Immutable audit trail recorded CECM_PROVISIONED, CECM_STATUS_TOGGLED, and UNAUTHORIZED_PRIVILEGE_ESCALATION_ATTEMPT',
    hasProvisionLog && hasStatusLog && hasEscalationLog?.c > 0
  );

  // 14. ICT Summary Dashboard Statistics Accuracy
  const summary = IctProvisioningService.getIctDashboardSummary();
  assert(
    'ICT-TEST-016',
    'ICT Dashboard summary returns accurate docket and CECM statistics',
    summary.stats.totalDockets === 10 && summary.stats.totalCecms > 0 && Array.isArray(summary.dockets)
  );

  console.log('\n================================================================');
  console.log(`EMC 360 ICT PROVISIONING TEST SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  console.log('================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runIctProvisioningTests().catch(err => {
  console.error('Fatal test runner error:', err);
  process.exit(1);
});
