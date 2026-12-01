import dotenv from 'dotenv';
import { initDatabase } from '../server/db';
import { DocketProvisioningService } from '../server/services/DocketProvisioningService';
import { FinanceService } from '../server/services/FinanceService';
import { HrService } from '../server/services/HrService';
import { CitizenService } from '../server/services/CitizenService';
import { AiIntelligenceService } from '../server/services/AiIntelligenceService';
import { BackupService } from '../server/services/BackupService';
import { SecurityAuditService } from '../server/services/SecurityAuditService';
import type { UserSession } from '../server/auth';

dotenv.config();

async function main() {
  console.log('===============================================================');
  console.log(' EMC 360 — ELGEYO-MARAKWET COUNTY GOVERNMENT');
  console.log(' PHASE 9: SECURITY, COMPLIANCE & REGRESSION TEST SUITE');
  console.log('===============================================================\n');

  // Initialize DB and core services
  initDatabase();
  DocketProvisioningService.provisionAllInitialDockets();
  FinanceService.initFinanceDatabase();
  HrService.initHrDatabase();
  CitizenService.initCitizenDatabase();
  AiIntelligenceService.initAiDatabase();
  BackupService.initBackupStorage();

  const auditOfficer: UserSession = {
    id: 'usr-auditor-cli',
    national_id_or_payroll: 'EMC/AUDIT/CLI-01',
    full_name: 'Lead Compliance Auditor (Automated Suite)',
    email: 'compliance.audit@elgeyomarakwet.go.ke',
    role: 'auditor',
    designation: 'County Internal Auditor & Security Assessor',
    docket_id: null,
    department_id: null,
    permissions: ['view_audit_trail', 'run_security_tests'],
  };

  console.log(`Executing 10 automated security verification tests as: ${auditOfficer.full_name}...\n`);

  const results = await SecurityAuditService.executeCompleteSecuritySuite(auditOfficer);

  console.log(`Test Run ID: ${results.runId}`);
  console.log(`Execution Duration: ${results.durationMs}ms`);
  console.log(`Results: ${results.passedTests}/${results.totalTests} PASSED (${results.failedTests} FAILED)\n`);

  for (const t of results.tests) {
    const icon = t.status === 'passed' ? '✔ [PASS]' : '✖ [FAIL]';
    console.log(`${icon} [${t.id}] ${t.name}`);
    console.log(`    Category: ${t.category} | Asserts: ${t.assertionsEvaluated} | Latency: ${t.durationMs}ms`);
    console.log(`    Evidence: ${t.evidence}\n`);
  }

  if (results.failedTests > 0) {
    console.error(`\n❌ SECURITY REGRESSION DETECTED: ${results.failedTests} tests failed.`);
    process.exit(1);
  } else {
    console.log('✔ All 10 security, compliance, and disaster recovery tests passed successfully.');
    process.exit(0);
  }
}

main().catch((err) => {
  console.error('Fatal error during security test execution:', err);
  process.exit(1);
});
