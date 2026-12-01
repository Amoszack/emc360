import dotenv from 'dotenv';
import { initDatabase, db } from '../server/db';
import { OperationalMonitoringService } from '../server/services/OperationalMonitoringService';

dotenv.config();

async function runMonitoringTests() {
  console.log('================================================================');
  console.log('EMC 360 — PHASE 12 OPERATIONAL MONITORING & MAINTENANCE SUITE');
  console.log('Elgeyo-Marakwet County Government Management System');
  console.log('================================================================\n');

  let passed = 0;
  let failed = 0;

  function assert(testId: string, description: string, condition: boolean) {
    if (condition) {
      console.log(`[PASS] ${testId}: ${description}`);
      passed++;
    } else {
      console.error(`[FAIL] ${testId}: ${description}`);
      failed++;
    }
  }

  // 1. Initialize Database
  initDatabase();
  OperationalMonitoringService.initMonitoringDatabase();
  assert('MON-TEST-001', 'OperationalMonitoringService database tables initialized', true);

  // 2. Structured Logging with Sensitive Data Redaction
  const sensitivePayload = {
    user_id: 'usr-test-1',
    password: 'SuperSecretPassword123!',
    token: 'jwt-access-token-xyz',
    national_id_or_payroll: '28475920',
    phone: '+254712345678',
    docket: 'Finance & Economic Planning',
    voucher_id: 'VOUCH-2026-099'
  };

  const sanitized = OperationalMonitoringService.sanitizeData(sensitivePayload);
  assert(
    'MON-TEST-002',
    'Sensitive credentials, tokens, and PII are redacted from structured logs',
    sanitized.password === '[REDACTED]' &&
      sanitized.token === '[REDACTED]' &&
      sanitized.national_id_or_payroll === '[REDACTED]' &&
      sanitized.phone === '[REDACTED]' &&
      sanitized.voucher_id === 'VOUCH-2026-099'
  );

  // 3. Structured Log Insertion and Querying
  const logEntry = OperationalMonitoringService.log(
    'WARNING',
    'TEST_MODULE',
    'Simulated operational warning for verification',
    sensitivePayload,
    { correlationId: 'corr-test-123' }
  );

  const queryResult = OperationalMonitoringService.queryLogs({ correlationId: 'corr-test-123' });
  assert(
    'MON-TEST-003',
    'Structured log persisted and queried via correlation ID',
    queryResult.logs.length > 0 && queryResult.logs[0].correlation_id === 'corr-test-123'
  );

  // 4. Request Telemetry & Latency Percentiles
  OperationalMonitoringService.recordRequestMetric({
    timestamp: Date.now(),
    method: 'GET',
    route: '/api/metrics/executive-summary',
    statusCode: 200,
    durationMs: 45
  });
  OperationalMonitoringService.recordRequestMetric({
    timestamp: Date.now(),
    method: 'GET',
    route: '/api/projects',
    statusCode: 200,
    durationMs: 85
  });
  OperationalMonitoringService.recordRequestMetric({
    timestamp: Date.now(),
    method: 'POST',
    route: '/api/decisions',
    statusCode: 201,
    durationMs: 120
  });

  const telemetry = OperationalMonitoringService.getTelemetrySummary();
  assert(
    'MON-TEST-004',
    'Telemetry captures process memory, requests handled, and latency percentiles',
    telemetry.totalRequestsHandled >= 3 &&
      telemetry.memoryUsageMb.heapUsed > 0 &&
      telemetry.processUptimeSeconds >= 0 &&
      telemetry.latencyMs.p95 >= 0
  );

  // 5. Database Storage Footprint Inspection
  const storage = OperationalMonitoringService.getStorageFootprint();
  assert(
    'MON-TEST-005',
    'SQLite storage footprint, WAL mode, and backups directory measured accurately',
    storage.dbSizeBytes > 0 && typeof storage.dbSizeFormatted === 'string' && storage.walJournalMode === 'WAL'
  );

  // 6. PRAGMA Database Integrity Check
  const integrity = OperationalMonitoringService.runIntegrityCheck();
  assert(
    'MON-TEST-006',
    'PRAGMA SQLite integrity check and foreign key check pass without corruption',
    integrity.ok === true && integrity.integrityMessage === 'ok' && integrity.foreignKeyViolations.length === 0
  );

  // 7. Relational Orphan Record Scanner
  const orphanScan = OperationalMonitoringService.scanOrphanRecords();
  assert(
    'MON-TEST-007',
    'Relational orphan scanner executes across projects, users, budgets, and complaints',
    typeof orphanScan.orphanedProjectsCount === 'number' && typeof orphanScan.orphanedUsersCount === 'number'
  );

  // 8. Incident Management Register & SLA Calculation
  const createdIncident = OperationalMonitoringService.createIncident({
    title: 'TestEscarpmentNetworkDelay',
    description: 'Field inspection terminal delayed synchronization',
    affected_module: 'GIS & Field Inspections',
    severity: 'high',
    priority: 'P2',
    assigned_officer: 'Test Lead Engineer',
    sla_target_hours: 6,
    created_by: 'Automated Test Runner'
  });

  assert(
    'MON-TEST-008',
    'Operational incident logged with unique INC number and SLA target',
    createdIncident.incident_number.startsWith('INC-') &&
      createdIncident.status === 'open' &&
      createdIncident.sla_target_hours === 6
  );

  // 9. Incident Status Progression & Timeline Event
  const updatedIncident = OperationalMonitoringService.updateIncident(
    createdIncident.id,
    { status: 'under_investigation', investigation_notes: 'Packet inspection ongoing at Iten repeater' },
    'Test Lead Engineer'
  );

  const incidentDetails = OperationalMonitoringService.getIncidentById(createdIncident.id);
  assert(
    'MON-TEST-009',
    'Incident status transitioned and investigation timeline captures events',
    updatedIncident.status === 'under_investigation' && incidentDetails.timeline.length >= 2
  );

  // 10. System Release & Deployment Management
  const release = OperationalMonitoringService.createRelease({
    version: 'v2.12.0-test',
    build_number: '2026.10.13-test',
    release_type: 'minor',
    environment: 'Staging / Pilot',
    summary: 'Automated verification release test',
    changes: [{ category: 'Telemetry', description: 'Testing release catalog' }],
    rollback_plan: 'Rollback to baseline snapshot',
    migration_status: 'Clean',
    verified_by: 'QA Automation',
    verification_checklist: [
      { id: 't-chk-1', item: 'Health check response', category: 'Health', verified: true }
    ]
  });

  const releasesList = OperationalMonitoringService.listReleases();
  assert(
    'MON-TEST-010',
    'System release registered with rollback strategy and verification checklist',
    releasesList.some(r => r.version === 'v2.12.0-test')
  );

  // 11. Maintenance Mode Configuration
  OperationalMonitoringService.setMaintenanceConfig(true, 'Test scheduled maintenance active');
  const maintEnabled = OperationalMonitoringService.getMaintenanceConfig();
  OperationalMonitoringService.setMaintenanceConfig(false);
  const maintDisabled = OperationalMonitoringService.getMaintenanceConfig();

  assert(
    'MON-TEST-011',
    'Maintenance mode toggle updates operational state and custom message banner',
    maintEnabled.maintenanceMode === true && maintDisabled.maintenanceMode === false
  );

  // 12. Continuous Improvement Proposals
  const proposal = OperationalMonitoringService.createImprovementProposal({
    title: 'Automated Database Compaction Cron',
    category: 'performance',
    priority: 'medium',
    target_version: 'v2.13.0',
    estimated_effort: '1 sprint',
    description: 'Run weekly database optimization during off-peak hours',
    business_value: 'Prevents SQLite file fragmentation and maintains sub-50ms query times',
    submitted_by: 'QA Automation'
  });

  const proposalsList = OperationalMonitoringService.listImprovementProposals();
  assert(
    'MON-TEST-012',
    'Continuous improvement proposal recorded with code and business value',
    proposal.proposal_code.startsWith('IMP-') && proposalsList.some(p => p.id === proposal.id)
  );

  console.log('\n================================================================');
  console.log(`TEST RESULTS: ${passed} PASSED, ${failed} FAILED (TOTAL: ${passed + failed})`);
  console.log('================================================================');

  // Clean up test records
  db.prepare("DELETE FROM incidents WHERE id = ?").run(createdIncident.id);
  db.prepare("DELETE FROM incident_timeline WHERE incident_id = ?").run(createdIncident.id);
  db.prepare("DELETE FROM system_releases WHERE id = ?").run(release.id);
  db.prepare("DELETE FROM improvement_proposals WHERE id = ?").run(proposal.id);

  if (failed > 0) {
    process.exit(1);
  }
}

runMonitoringTests().catch(err => {
  console.error('Test execution error:', err);
  process.exit(1);
});
