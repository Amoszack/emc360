import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import fs from 'node:fs';
import { BackupService } from '../server/services/BackupService';

async function main() {
  console.log('===============================================================');
  console.log('EMC 360 — PHASE 2: COMPLETE DEMO DATA REMOVAL & INTEGRITY CHECK');
  console.log('===============================================================\n');

  const DB_PATH = path.resolve(process.cwd(), 'data', 'emc360.db');
  if (!fs.existsSync(DB_PATH)) {
    throw new Error('Database file emc360.db not found at ' + DB_PATH);
  }

  const governorActor = {
    id: 'usr-gov-001',
    national_id_or_payroll: 'EMC/EXEC/001',
    full_name: 'H.E. Wisley Rotich',
    email: 'governor@elgeyomarakwet.go.ke',
    role: 'governor',
    designation: 'Governor, Elgeyo-Marakwet County',
    docket_id: null,
    department_id: null,
    permissions: ['view_governor_dashboard'],
  };

  // 1. Mandatory Point-in-Time Backup Snapshot
  console.log('STEP 1: Performing Pre-Clean Database Snapshot...');
  const snapshot = await BackupService.createSnapshot(governorActor);
  console.log(`✓ Backup successfully created: ${snapshot.filename} (${(snapshot.size_bytes / 1024).toFixed(1)} KB)`);

  const restorationCheck = BackupService.testRestoration(snapshot.id, governorActor);
  if (!restorationCheck.success) {
    throw new Error('Pre-clean backup verification failed: ' + restorationCheck.integrityResult);
  }
  console.log('✓ Backup restoration verified and recoverable.\n');

  // 2. Open Live Database
  const db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA foreign_keys = ON;');

  console.log('STEP 2: Eliminating Identified Demo Data & Artifacts...');

  db.exec('BEGIN TRANSACTION;');

  try {
    // 2a. Demo Finances & Transactions
    const expCount = (db.prepare('SELECT COUNT(*) as c FROM expenditures').get() as any).c;
    const commCount = (db.prepare('SELECT COUNT(*) as c FROM commitments').get() as any).c;
    const contractCount = (db.prepare('SELECT COUNT(*) as c FROM contracts').get() as any).c;
    const procCount = (db.prepare('SELECT COUNT(*) as c FROM procurement_plans').get() as any).c;
    const allocCount = (db.prepare('SELECT COUNT(*) as c FROM budget_allocations').get() as any).c;
    const budgetCount = (db.prepare('SELECT COUNT(*) as c FROM budgets').get() as any).c;

    db.exec(`
      DELETE FROM expenditures;
      DELETE FROM commitments;
      DELETE FROM contract_variations;
      DELETE FROM contract_milestones;
      DELETE FROM contracts;
      DELETE FROM procurement_plans;
      DELETE FROM budget_revisions;
      DELETE FROM budget_allocations;
      DELETE FROM budgets;
      UPDATE financial_years SET total_proposed_budget = 0, total_approved_budget = 0, total_revised_budget = 0;
    `);
    console.log(`✓ Purged demo financials: ${expCount} expenditures, ${commCount} commitments, ${contractCount} contracts, ${procCount} procurements, ${allocCount} budget allocations, ${budgetCount} legacy budgets.`);

    // 2b. Demo Citizen Requests, Complaints & Consultations
    const reqCount = (db.prepare('SELECT COUNT(*) as c FROM citizen_service_requests').get() as any).c;
    const compCount = (db.prepare('SELECT COUNT(*) as c FROM citizen_complaints').get() as any).c;
    const consultCount = (db.prepare('SELECT COUNT(*) as c FROM public_consultations').get() as any).c;

    db.exec(`
      DELETE FROM citizen_request_updates;
      DELETE FROM citizen_service_requests;
      DELETE FROM citizen_complaints;
      DELETE FROM consultation_submissions;
      DELETE FROM public_consultations;
      DELETE FROM citizen_notification_logs;
    `);
    console.log(`✓ Purged demo citizen records: ${reqCount} requests, ${compCount} complaints, ${consultCount} consultations.`);

    // 2c. Demo AI Insights & Risk Alerts
    const aiInsightCount = (db.prepare('SELECT COUNT(*) as c FROM ai_executive_insights').get() as any).c;
    const aiRiskCount = (db.prepare('SELECT COUNT(*) as c FROM ai_project_risk_alerts').get() as any).c;
    const aiActionCount = (db.prepare('SELECT COUNT(*) as c FROM ai_action_items').get() as any).c;

    db.exec(`
      DELETE FROM ai_executive_insights;
      DELETE FROM ai_project_risk_alerts;
      DELETE FROM ai_executive_reports;
      DELETE FROM ai_action_items;
      DELETE FROM ai_knowledge_documents;
      DELETE FROM ask_emc360_query_logs;
    `);
    console.log(`✓ Purged demo AI records: ${aiInsightCount} insights, ${aiRiskCount} risk alerts, ${aiActionCount} action items.`);

    // 2d. Demo HR Staff & Personnel Records
    const staffCount = (db.prepare('SELECT COUNT(*) as c FROM staff_records').get() as any).c;
    const estabCount = (db.prepare('SELECT COUNT(*) as c FROM staff_establishment').get() as any).c;

    db.exec(`
      DELETE FROM staff_documents;
      DELETE FROM staff_attendance_logs;
      DELETE FROM performance_appraisals;
      DELETE FROM leave_applications;
      DELETE FROM training_programmes;
      DELETE FROM recruitment_candidates;
      DELETE FROM recruitment_requisitions;
      DELETE FROM payroll_periods;
      DELETE FROM staff_records;
      DELETE FROM staff_establishment;
      DELETE FROM organizational_units;
    `);
    console.log(`✓ Purged demo HR records: ${staffCount} staff records, ${estabCount} establishment positions.`);

    // 2e. Demo Pilot & UAT Fixtures
    const uatCount = (db.prepare('SELECT COUNT(*) as c FROM uat_test_cases').get() as any).c;
    const defectCount = (db.prepare('SELECT COUNT(*) as c FROM defects').get() as any).c;

    db.exec(`
      DELETE FROM defects;
      DELETE FROM uat_test_cases;
      DELETE FROM training_cohorts;
      DELETE FROM user_feedback;
    `);
    console.log(`✓ Purged demo pilot fixtures: ${uatCount} UAT cases, ${defectCount} defects.`);

    // 2f. Demo Operational Incidents & Proposals
    const incCount = (db.prepare('SELECT COUNT(*) as c FROM incidents').get() as any).c;
    const propCount = (db.prepare('SELECT COUNT(*) as c FROM improvement_proposals').get() as any).c;

    db.exec(`
      DELETE FROM incident_timeline;
      DELETE FROM incidents;
      DELETE FROM improvement_proposals;
    `);
    console.log(`✓ Purged demo operational incidents: ${incCount} incidents, ${propCount} proposals.`);

    // 2g. Demo Spatial Features (Retain authentic boundaries)
    const featCount = (db.prepare('SELECT COUNT(*) as c FROM spatial_features').get() as any).c;
    db.exec('DELETE FROM spatial_features;');
    console.log(`✓ Purged demo spatial features: ${featCount} fictional infrastructure features.`);

    // 2h. Test Accounts & Artifact Feeds
    const testUsers = db.prepare(`
      SELECT COUNT(*) as c FROM users
      WHERE email LIKE '%test%' OR national_id_or_payroll LIKE '%TEST%'
    `).get() as any;
    db.exec(`
      DELETE FROM users
      WHERE email LIKE '%test%' OR national_id_or_payroll LIKE '%TEST%';
    `);
    console.log(`✓ Pruned temporary test users: ${testUsers.c} test accounts removed.`);

    // 2i. Prune fake events linked to demo staff
    db.exec(`
      DELETE FROM activity_feed WHERE event_type = 'staff_registered';
      DELETE FROM county_events WHERE event_type = 'staff_registered';
    `);
    console.log('✓ Pruned simulated activity feed items.');

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  // 3. Database Vacuum & Space Reclaim
  console.log('\nSTEP 3: Running SQLite Database Vacuum & Index Optimization...');
  db.exec('VACUUM;');
  console.log('✓ Database vacuum completed successfully.');

  // 4. Verify Database Integrity & Foreign Key Constraints
  console.log('\nSTEP 4: Verifying SQLite Database Integrity & Foreign Key Consistency...');
  const integrityRes = db.prepare('PRAGMA integrity_check;').get() as any;
  const integrityMsg = Object.values(integrityRes)[0];
  if (integrityMsg !== 'ok') {
    throw new Error('Integrity check failed: ' + integrityMsg);
  }
  console.log('✓ PRAGMA integrity_check: OK');

  const fkCheck = db.prepare('PRAGMA foreign_key_check;').all();
  if (fkCheck.length > 0) {
    console.error('Foreign key check failed:', fkCheck);
    throw new Error(`Foreign key check failed: ${fkCheck.length} violations detected`);
  }
  console.log('✓ PRAGMA foreign_key_check: 0 violations');

  // 5. Audit Logging
  db.prepare(`
    INSERT INTO audit_logs (id, user_id, user_name, user_role, action, resource_type, resource_id, details, timestamp)
    VALUES (?, 'usr-gov-001', 'H.E. Wisley Rotich', 'governor', 'DEMO_DATA_CLEANUP_EXECUTED', 'DATABASE_INTEGRITY', 'emc360.db', ?, datetime('now'))
  `).run(
    crypto.randomUUID(),
    JSON.stringify({
      phase: 'Phase 2',
      status: 'success',
      backupSnapshotId: snapshot.id
    })
  );

  // 6. Summary of preserved authentic reference data
  const preservedDockets = (db.prepare('SELECT COUNT(*) as c FROM dockets').get() as any).c;
  const preservedBoundaries = (db.prepare('SELECT COUNT(*) as c FROM spatial_boundaries').get() as any).c;
  const preservedRoles = (db.prepare('SELECT COUNT(*) as c FROM roles').get() as any).c;
  const preservedUsers = (db.prepare('SELECT COUNT(*) as c FROM users').get() as any).c;
  const preservedTemplates = (db.prepare('SELECT COUNT(*) as c FROM module_templates').get() as any).c;
  const preservedServices = (db.prepare('SELECT COUNT(*) as c FROM citizen_services_directory').get() as any).c;

  console.log('\n===============================================================');
  console.log('PRESERVED AUTHENTIC COUNTY REFERENCE & ADMINISTRATIVE RECORDS:');
  console.log(`- Official County Dockets: ${preservedDockets} (WECC, Health, FEP, ALFI, RPWT, SYAC, PSDA, ETT, CTITW, LPPHUD)`);
  console.log(`- Authoritative Spatial Boundaries: ${preservedBoundaries} (County & 4 Sub-Counties)`);
  console.log(`- Government RBAC Roles: ${preservedRoles}`);
  console.log(`- Official User Cadres: ${preservedUsers} (Governor, Deputy Governor, CECMs, Chief Officers, Sys Admin, etc.)`);
  console.log(`- Docket Module Templates: ${preservedTemplates}`);
  console.log(`- Citizen Services Charter: ${preservedServices}`);
  console.log('===============================================================\n');
  console.log('ALL DEMO DATA HAS BEEN PERMANENTLY REMOVED.');
}

main().catch(err => {
  console.error('Clean execution failed:', err);
  process.exit(1);
});
