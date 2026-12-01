import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import fs from 'node:fs';
import { BackupService } from '../server/services/BackupService';
import { initDatabase, db } from '../server/db';
import { GisService } from '../server/services/GisService';
import { DocketProvisioningService } from '../server/services/DocketProvisioningService';
import { FinanceService } from '../server/services/FinanceService';
import { HrService } from '../server/services/HrService';
import { CitizenService } from '../server/services/CitizenService';
import { AiIntelligenceService } from '../server/services/AiIntelligenceService';
import { PilotService } from '../server/services/PilotService';
import { OperationalMonitoringService } from '../server/services/OperationalMonitoringService';

let passed = 0;
let failed = 0;

function assert(condition: boolean, desc: string, details?: any) {
  if (condition) {
    console.log(`  ✓ PASS: ${desc}`);
    passed++;
  } else {
    console.error(`  ✗ FAIL: ${desc}`);
    if (details) console.error('    Details:', details);
    failed++;
  }
}

async function runVerification() {
  console.log('===============================================================');
  console.log('EMC 360 — PHASE 2: DATABASE INTEGRITY & CLEANUP VERIFICATION');
  console.log('===============================================================\n');

  const DB_PATH = path.resolve(process.cwd(), 'data', 'emc360.db');

  // TEST SUITE 1: Physical Database Integrity & WAL Mode
  console.log('[TEST SUITE 1] SQLite Engine & Structural Integrity');
  const liveIntegrity = BackupService.verifyLiveDatabaseIntegrity();
  assert(liveIntegrity.ok, 'PRAGMA integrity_check returns ok', liveIntegrity.integrityMessage);
  assert(liveIntegrity.foreignKeyViolations === 0, 'PRAGMA foreign_key_check returns 0 violations', liveIntegrity.foreignKeyViolations);
  assert(liveIntegrity.walMode === 'WAL', 'Database runs in WAL journal mode', liveIntegrity.walMode);

  // TEST SUITE 2: Verified Snapshot & Disaster Recovery
  console.log('\n[TEST SUITE 2] Point-in-Time Backup & Disaster Recovery');
  const snapshots = BackupService.listSnapshots();
  assert(snapshots.length > 0, `Database backup archives exist (${snapshots.length} snapshots found)`);

  const latest = snapshots[0];
  const restoreRes = BackupService.testRestoration(latest.id, {
    id: 'usr-gov-001',
    national_id_or_payroll: 'EMC/EXEC/001',
    full_name: 'H.E. Wisley Rotich',
    email: 'governor@elgeyomarakwet.go.ke',
    role: 'governor',
    designation: 'Governor, Elgeyo-Marakwet County',
    docket_id: null,
    department_id: null,
    permissions: ['view_governor_dashboard'],
  });
  assert(restoreRes.success, 'Latest snapshot passes restoration check and schema verification', restoreRes.message);

  // TEST SUITE 3: Zero Demo Data Across Operational Tables
  console.log('\n[TEST SUITE 3] Complete Demo Data Absence');
  const emptyTables = [
    { name: 'projects', desc: 'Fictional development projects' },
    { name: 'project_milestones', desc: 'Fabricated project milestones' },
    { name: 'budgets', desc: 'Legacy demo budget records' },
    { name: 'budget_allocations', desc: 'Demo budget vote head allocations' },
    { name: 'expenditures', desc: 'Simulated expenditure vouchers' },
    { name: 'commitments', desc: 'Fictional financial commitments' },
    { name: 'procurement_plans', desc: 'Sample procurement plans' },
    { name: 'contracts', desc: 'Fictional infrastructure contracts' },
    { name: 'contract_milestones', desc: 'Fictional contract milestones' },
    { name: 'citizen_service_requests', desc: 'Simulated citizen service requests' },
    { name: 'citizen_complaints', desc: 'Simulated citizen complaints' },
    { name: 'public_consultations', desc: 'Simulated public consultations' },
    { name: 'ai_executive_insights', desc: 'Simulated AI executive insights' },
    { name: 'ai_project_risk_alerts', desc: 'Simulated AI project risk alerts' },
    { name: 'ai_action_items', desc: 'Simulated AI action items' },
    { name: 'staff_records', desc: 'Fictional staff directory records' },
    { name: 'staff_establishment', desc: 'Fictional establishment positions' },
    { name: 'organizational_units', desc: 'Fictional HR organizational units' },
    { name: 'incidents', desc: 'Simulated operational incidents' },
    { name: 'defects', desc: 'Simulated UAT defect records' },
    { name: 'uat_test_cases', desc: 'Simulated test case fixtures' },
    { name: 'spatial_features', desc: 'Fictional spatial infrastructure markers' },
  ];

  for (const t of emptyTables) {
    const row = db.prepare(`SELECT COUNT(*) as c FROM ${t.name}`).get() as any;
    assert(row.c === 0, `${t.desc} table (${t.name}) is strictly empty (0 records)`, { count: row.c });
  }

  // Check no test accounts with 'test' in email exist in users table
  const testUsers = (db.prepare("SELECT COUNT(*) as c FROM users WHERE email LIKE '%test%'").get() as any).c;
  assert(testUsers === 0, 'No temporary test fixture users present in users table', { count: testUsers });

  // TEST SUITE 4: Authentic County Reference & Configuration Data Preserved
  console.log('\n[TEST SUITE 4] Authentic County Reference Data Preserved');
  const docketsCount = (db.prepare('SELECT COUNT(*) as c FROM dockets').get() as any).c;
  assert(docketsCount === 10, 'All 10 official Elgeyo-Marakwet County dockets are preserved', { count: docketsCount });

  const boundariesCount = (db.prepare('SELECT COUNT(*) as c FROM spatial_boundaries').get() as any).c;
  assert(boundariesCount === 5, 'Official County and 4 Sub-County boundary polygons preserved', { count: boundariesCount });

  const rolesCount = (db.prepare('SELECT COUNT(*) as c FROM roles').get() as any).c;
  assert(rolesCount >= 14, `Official RBAC roles preserved (${rolesCount} roles)`, { count: rolesCount });

  const officialUsers = (db.prepare('SELECT COUNT(*) as c FROM users').get() as any).c;
  assert(officialUsers >= 10, `Official leadership cadres preserved (${officialUsers} authenticated users)`, { count: officialUsers });

  const templatesCount = (db.prepare('SELECT COUNT(*) as c FROM module_templates').get() as any).c;
  assert(templatesCount === 7, 'Standard dynamic module templates preserved (7 templates)', { count: templatesCount });

  const servicesCount = (db.prepare('SELECT COUNT(*) as c FROM citizen_services_directory').get() as any).c;
  assert(servicesCount === 6, 'Official county citizen services directory preserved (6 services)', { count: servicesCount });

  // TEST SUITE 5: Re-Initialization Idempotency (Zero Auto-Seeding)
  console.log('\n[TEST SUITE 5] Zero Automatic Demo Data Generation on Reboot');
  initDatabase();
  GisService.initGis();
  DocketProvisioningService.provisionAllInitialDockets();
  FinanceService.initFinanceDatabase();
  HrService.initHrDatabase();
  CitizenService.initCitizenDatabase();
  AiIntelligenceService.initAiDatabase();
  PilotService.initPilotDatabase();
  OperationalMonitoringService.initMonitoringDatabase();

  for (const t of emptyTables) {
    const row = db.prepare(`SELECT COUNT(*) as c FROM ${t.name}`).get() as any;
    assert(row.c === 0, `No re-seeding on reboot for ${t.name} (remains 0)`, { count: row.c });
  }

  // TEST SUITE 6: Clean Calculations & Honest Empty States
  console.log('\n[TEST SUITE 6] Clean Calculations & Real DB-Originated Metrics');
  
  // Executive Metrics
  const kpiRow = db.prepare(`
    SELECT
      COUNT(*) as total_projects,
      SUM(CASE WHEN status = 'ongoing' THEN 1 ELSE 0 END) as ongoing_projects,
      SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed_projects,
      SUM(CASE WHEN status = 'delayed' THEN 1 ELSE 0 END) as delayed_projects,
      COALESCE(SUM(budget_allocated), 0) as total_budget,
      COALESCE(SUM(expenditure_to_date), 0) as total_expenditure
    FROM projects
  `).get() as any;

  assert(kpiRow.total_projects === 0, 'Total Projects computes strictly to 0 from DB');
  assert(kpiRow.total_budget === 0, 'Total Budget computes strictly to 0 from DB');
  assert(kpiRow.total_expenditure === 0, 'Total Expenditure computes strictly to 0 from DB');
  assert(!isNaN(kpiRow.total_budget) && !isNaN(kpiRow.total_expenditure), 'Financial totals are valid numbers (no NaN)');

  // Finance Executive Metrics
  const financeMetrics = FinanceService.getFinanceExecutiveMetrics('2024/2025');
  assert(financeMetrics.totalApprovedBudget === 0, 'Finance approved budget computes strictly to 0');
  assert(financeMetrics.recordedExpenditure === 0, 'Finance recorded expenditure computes strictly to 0');
  assert(financeMetrics.overallAbsorptionRate === 0, 'Absorption rate handles 0 budget cleanly without division by zero');
  assert(!isNaN(financeMetrics.overallAbsorptionRate), 'Absorption rate is not NaN');

  console.log('\n===============================================================');
  console.log(`VERIFICATION SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  console.log('===============================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runVerification().catch(err => {
  console.error('Verification failed with error:', err);
  process.exit(1);
});
