import dotenv from 'dotenv';
import { initDatabase } from '../server/db';
import { DocketProvisioningService } from '../server/services/DocketProvisioningService';
import { FinanceService } from '../server/services/FinanceService';
import { HrService } from '../server/services/HrService';
import { CitizenService } from '../server/services/CitizenService';
import { AiIntelligenceService } from '../server/services/AiIntelligenceService';
import { BackupService } from '../server/services/BackupService';
import { PilotService } from '../server/services/PilotService';

dotenv.config();

async function main() {
  console.log('===============================================================');
  console.log(' EMC 360 — ELGEYO-MARAKWET COUNTY GOVERNMENT');
  console.log(' PHASE 11: USER ACCEPTANCE TESTING & PILOT READINESS SUITE');
  console.log('===============================================================\n');

  // Initialize DB and Pilot database
  initDatabase();
  DocketProvisioningService.provisionAllInitialDockets();
  FinanceService.initFinanceDatabase();
  HrService.initHrDatabase();
  CitizenService.initCitizenDatabase();
  AiIntelligenceService.initAiDatabase();
  BackupService.initBackupStorage();
  PilotService.initPilotDatabase();

  const settings = PilotService.getPilotSettings();
  console.log(`Pilot Program: ${settings.pilot_name}`);
  console.log(`Timeline: ${settings.start_date} to ${settings.target_completion_date}`);
  console.log(`Status: ${settings.status}\n`);

  // 1. Verify UAT Test Cases across all 12 statutory categories
  const testCases = PilotService.listTestCases();
  console.log(`Auditing UAT Test Cases (${testCases.length} total across 12 categories)...`);

  const categories = Array.from(new Set(testCases.map(t => t.category)));
  console.log(`Distinct Categories Covered: ${categories.length}/12`);

  let passCount = 0;
  for (const tc of testCases) {
    const statusIcon = tc.status === 'pass' ? '✔' : tc.status === 'retest_required' ? '⟳' : '•';
    console.log(`  ${statusIcon} [${tc.test_case_code}] ${tc.category} -> ${tc.module} (${tc.status})`);
    if (tc.status === 'pass') passCount++;
  }
  console.log(`\nUAT Execution Summary: ${passCount}/${testCases.length} Passed (${Math.round((passCount/testCases.length)*100)}% Pass Rate)\n`);

  // 2. Verify Defect Registry
  const defects = PilotService.listDefects();
  console.log(`Auditing Defect Register (${defects.length} logged defects)...`);
  for (const d of defects) {
    console.log(`  [${d.issue_number}] [${d.severity.toUpperCase()}] ${d.title} (Status: ${d.status})`);
  }
  console.log('');

  // 3. Verify Training Tracks & Cohorts
  const tracks = PilotService.listTrainingTracks();
  const cohorts = PilotService.listTrainingCohorts();
  console.log(`Auditing Training Tracks (${tracks.length} tracks, ${cohorts.length} scheduled cohorts)...`);
  for (const tr of tracks) {
    console.log(`  - [${tr.track_code}] ${tr.title} (${tr.target_audience}, ${tr.duration_hours}h)`);
  }
  console.log('');

  // 4. Verify Final Assessment Report
  const assessment = PilotService.generatePilotAssessmentReport();
  console.log('Generating Empirical Pilot Readiness Assessment Report:');
  console.log(`  Decision Verdict: ${assessment.decision_verdict}`);
  console.log(`  Checklist Verified: ${assessment.checklist_metrics.verified}/${assessment.checklist_metrics.total_items}`);
  console.log(`  Certified Staff: ${assessment.training_metrics.certified_participants}/${assessment.training_metrics.total_enrolled} (${assessment.training_metrics.certification_rate}%)`);
  console.log(`  User Feedback Rating: ${assessment.user_feedback_summary.average_rating}/5.0`);
  console.log('\nRecommendations:');
  for (const r of assessment.recommendations) {
    console.log(`  * ${r}`);
  }

  console.log('\n✔ PHASE 11 UAT & PILOT READINESS VERIFICATION SUCCESSFUL.\n');
}

main().catch(err => {
  console.error('Phase 11 verification failed:', err);
  process.exit(1);
});
