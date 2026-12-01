import dotenv from 'dotenv';
import crypto from 'node:crypto';
import { initDatabase, db } from '../server/db';
import { DocketProvisioningService } from '../server/services/DocketProvisioningService';
import { FinanceService } from '../server/services/FinanceService';
import { FinanceAnalyticsService } from '../server/services/FinanceAnalyticsService';
import { AssetService } from '../server/services/AssetService';
import { EmergencyService } from '../server/services/EmergencyService';
import { SectorIntelligenceService } from '../server/services/SectorIntelligenceService';
import { InteroperabilityService } from '../server/services/InteroperabilityService';
import { DigitalWorkflowService } from '../server/services/DigitalWorkflowService';
import { PerformanceService } from '../server/services/PerformanceService';
import { CitizenService } from '../server/services/CitizenService';
import { hashPassword, generateToken, type UserSession } from '../server/auth';

dotenv.config();

const BASE_URL = process.env.TEST_BASE_URL || 'http://127.0.0.1:3000/api';

let passed = 0;
let failed = 0;

function assert(testId: string, description: string, condition: boolean, extra?: any) {
  if (condition) {
    console.log(`  ✓ [PASS] ${testId}: ${description}`);
    passed++;
  } else {
    console.error(`  ✗ [FAIL] ${testId}: ${description}`);
    if (extra !== undefined) console.error('    Details:', extra);
    failed++;
  }
}

async function apiCall(path: string, token: string, options: RequestInit = {}): Promise<{ status: number; data: any }> {
  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(options.headers || {}),
    },
  });
  let data: any = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  return { status: res.status, data };
}

async function createTempUser(params: {
  id: string;
  payroll: string;
  fullName: string;
  email: string;
  role: string;
  designation: string;
  docketId: string | null;
}): Promise<{ user: UserSession; token: string }> {
  const testPassword = 'Emc360@Test2026!';
  const { hash, salt } = hashPassword(testPassword);
  db.prepare(`
    INSERT OR REPLACE INTO users (
      id, national_id_or_payroll, full_name, email, role, designation, docket_id,
      password_hash, salt, is_active
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
  `).run(
    params.id,
    params.payroll,
    params.fullName,
    params.email,
    params.role,
    params.designation,
    params.docketId,
    hash,
    salt
  );

  const user: UserSession = {
    id: params.id,
    national_id_or_payroll: params.payroll,
    full_name: params.fullName,
    email: params.email,
    role: params.role,
    designation: params.designation,
    docket_id: params.docketId,
    department_id: null,
    permissions: [],
  };
  const loginRes = await fetch(`${BASE_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: params.email, password: testPassword }),
  });
  const loginData = await loginRes.json().catch(() => null);
  return { user, token: loginData?.token || generateToken(user) };
}

async function runAdvancedOpsTests() {
  console.log('========================================================================');
  console.log('EMC 360 — ADVANCED COUNTY OPERATIONS & INSTITUTIONAL INTELLIGENCE TESTS');
  console.log('Testing all 11 Enterprise Modules against Live Express + SQLite Engine');
  console.log('========================================================================\n');

  initDatabase();
  DocketProvisioningService.provisionAllInitialDockets();
  FinanceService.initFinanceDatabase();
  FinanceAnalyticsService.initRevenueDatabase();
  AssetService.initAssetDatabase();
  EmergencyService.initEmergencyDatabase();
  SectorIntelligenceService.initSectorDatabase();
  InteroperabilityService.initInteroperabilityDatabase();
  DigitalWorkflowService.initWorkflowDatabase();
  PerformanceService.initPerformanceDatabase();
  CitizenService.initCitizenDatabase();

  const ts = Date.now();
  const createdIds = {
    userIds: [] as string[],
    supplierIds: [] as string[],
    contractIds: [] as string[],
    assetIds: [] as string[],
    centreIds: [] as string[],
    revenueIds: [] as string[],
    cidpIds: [] as string[],
    awpIds: [] as string[],
    docIds: [] as string[],
    incidentIds: [] as string[],
    resourceIds: [] as string[],
    dispatchIds: [] as string[],
    healthFacIds: [] as string[],
    agriProgIds: [] as string[],
    agriFacIds: [] as string[],
    projectIds: [] as string[],
    syncClientIds: [] as string[],
    syncLogIds: [] as string[],
    originalSlaPolicy: null as { id: string; first_response_hours: number; resolution_target_hours: number } | null,
  };

  try {
    // Provision isolated temporary test actors across required roles & dockets
    const gov = await createTempUser({
      id: `usr-adv-gov-${ts}`,
      payroll: `ADV/GOV/${ts}`,
      fullName: 'AdvTest Governor',
      email: `adv.gov.${ts}@elgeyomarakwet.go.ke`,
      role: 'governor',
      designation: 'Governor (Test Actor)',
      docketId: null,
    });
    const fin1 = await createTempUser({
      id: `usr-adv-fin1-${ts}`,
      payroll: `ADV/FIN1/${ts}`,
      fullName: 'AdvTest Finance Officer 1',
      email: `adv.fin1.${ts}@elgeyomarakwet.go.ke`,
      role: 'finance_officer',
      designation: 'Finance Officer I (Test Actor)',
      docketId: 'finance-planning',
    });
    const fin2 = await createTempUser({
      id: `usr-adv-fin2-${ts}`,
      payroll: `ADV/FIN2/${ts}`,
      fullName: 'AdvTest Chief Officer Finance',
      email: `adv.fin2.${ts}@elgeyomarakwet.go.ke`,
      role: 'chief_officer',
      designation: 'Chief Officer Finance (Test Actor)',
      docketId: 'finance-planning',
    });
    const cecmRoads = await createTempUser({
      id: `usr-adv-roads-${ts}`,
      payroll: `ADV/RDS/${ts}`,
      fullName: 'AdvTest CECM Roads',
      email: `adv.roads.${ts}@elgeyomarakwet.go.ke`,
      role: 'cecm',
      designation: 'CECM Roads (Test Actor)',
      docketId: 'roads-public-works',
    });
    const cecmHealth = await createTempUser({
      id: `usr-adv-hlth-${ts}`,
      payroll: `ADV/HLTH/${ts}`,
      fullName: 'AdvTest CECM Health',
      email: `adv.health.${ts}@elgeyomarakwet.go.ke`,
      role: 'cecm',
      designation: 'CECM Health (Test Actor)',
      docketId: 'health-services',
    });
    const cecmAgri = await createTempUser({
      id: `usr-adv-agri-${ts}`,
      payroll: `ADV/AGRI/${ts}`,
      fullName: 'AdvTest CECM Agriculture',
      email: `adv.agri.${ts}@elgeyomarakwet.go.ke`,
      role: 'cecm',
      designation: 'CECM Agriculture (Test Actor)',
      docketId: 'agriculture-livestock',
    });
    const inspector = await createTempUser({
      id: `usr-adv-insp-${ts}`,
      payroll: `ADV/INSP/${ts}`,
      fullName: 'AdvTest Field Inspector',
      email: `adv.insp.${ts}@elgeyomarakwet.go.ke`,
      role: 'field_inspector',
      designation: 'Field Inspector (Test Actor)',
      docketId: 'roads-public-works',
    });

    createdIds.userIds.push(gov.user.id, fin1.user.id, fin2.user.id, cecmRoads.user.id, cecmHealth.user.id, cecmAgri.user.id, inspector.user.id);

    // -----------------------------------------------------------------------
    // 1. PROCUREMENT & CONTRACT MANAGEMENT
    // -----------------------------------------------------------------------
    console.log('[1] Procurement & Contract Management (Suppliers, Contracts, IPC SoD, Evaluations, Expiry Alerts)');
    const testPin = `P05${String(ts).slice(-7)}Z`;
    const supRes = await apiCall('/finance/suppliers', fin1.token, {
      method: 'POST',
      body: JSON.stringify({
        companyName: `Kerio Test Civil Contractors ${ts}`,
        kraPin: testPin,
        businessRegNo: `PVT-ADV-${ts}`,
        category: 'Civil Works',
        agpoCategory: 'Youth',
        bankName: 'KCB Iten',
        phone: '+254700000001',
      }),
    });
    assert('PROC-001', 'Supplier registered with KRA PIN and supplier_code', supRes.status === 201 && Boolean(supRes.data?.id && supRes.data?.supplier_code), supRes);
    if (supRes.data?.id) createdIds.supplierIds.push(supRes.data.id);

    const dupSupRes = await apiCall('/finance/suppliers', fin1.token, {
      method: 'POST',
      body: JSON.stringify({ companyName: 'Duplicate Supplier', kraPin: testPin }),
    });
    assert('PROC-002', 'Duplicate KRA PIN supplier registration strictly blocked', dupSupRes.status === 400, dupSupRes);

    const soonDate = new Date(Date.now() + 20 * 86400000).toISOString().split('T')[0];
    const ctrRes = await apiCall('/finance/contracts', fin1.token, {
      method: 'POST',
      body: JSON.stringify({
        docketId: 'roads-public-works',
        supplierId: supRes.data?.id,
        contractTitle: `AdvTest Box Culvert Construction ${ts}`,
        contractAmount: 10000000,
        startDate: new Date().toISOString().split('T')[0],
        expectedCompletionDate: soonDate,
        retentionPercentage: 5,
        milestones: [{ milestoneName: 'Substructure & Abutments', weightPercentage: 50, targetAmount: 5000000, dueDate: soonDate }],
      }),
    });
    assert('PROC-003', 'Contract created with linked supplier and milestones', ctrRes.status === 201 && Boolean(ctrRes.data?.id), ctrRes);
    if (ctrRes.data?.id) createdIds.contractIds.push(ctrRes.data.id);

    const expRes = await apiCall('/finance/contracts/expiry-alerts?days=60', fin1.token);
    assert(
      'PROC-004',
      '60-day contract expiry alerts endpoint identifies expiring contract with daysRemaining',
      expRes.status === 200 && Array.isArray(expRes.data) && expRes.data.some((c: any) => c.id === ctrRes.data?.id && typeof c.daysRemaining === 'number'),
      expRes.data
    );

    const ipcRes = await apiCall(`/finance/contracts/${ctrRes.data?.id}/certificates`, fin1.token, {
      method: 'POST',
      body: JSON.stringify({
        grossAmount: 2000000,
        workVerifiedBy: 'AdvTest Resident Engineer',
        approvalNotes: 'IPC-01 test claim',
      }),
    });
    assert(
      'PROC-005',
      'Payment certificate (IPC) submitted with 5% retention deduction calculated',
      ipcRes.status === 201 && ipcRes.data?.retention_deducted === 100000 && ipcRes.data?.net_payable === 1900000,
      ipcRes
    );

    const selfVerifyRes = await apiCall(`/finance/contracts/certificates/${ipcRes.data?.id}/status`, fin1.token, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'verified', notes: 'Self-verify attempt' }),
    });
    assert('PROC-006', 'Segregation of Duties blocks submitting officer from verifying own IPC (HTTP 403)', selfVerifyRes.status === 403, selfVerifyRes);

    const peerApproveRes = await apiCall(`/finance/contracts/certificates/${ipcRes.data?.id}/status`, fin2.token, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'approved', notes: 'Approved by Chief Officer' }),
    });
    assert('PROC-007', 'Independent Chief Officer successfully approves IPC', peerApproveRes.status === 200 && peerApproveRes.data?.status === 'approved', peerApproveRes);

    const evalRes = await apiCall(`/finance/contracts/${ctrRes.data?.id}/evaluate`, fin2.token, {
      method: 'POST',
      body: JSON.stringify({ ratingQuality: 5, ratingTimeliness: 4, ratingCompliance: 5, remarks: 'Good workmanship' }),
    });
    const supCheck = db.prepare('SELECT performance_score FROM suppliers WHERE id = ?').get(supRes.data?.id) as any;
    assert('PROC-008', 'Contractor performance evaluation updates supplier performance_score', evalRes.status === 201 && Number(supCheck?.performance_score) > 4, { evalRes, supCheck });

    // -----------------------------------------------------------------------
    // 2. COUNTY ASSET MANAGEMENT
    // -----------------------------------------------------------------------
    console.log('\n[2] County Asset Management (Register, Duplicate Serial Guard, Maintenance, Disposal)');
    const serialNo = `KCD-${String(ts).slice(-4)}Z`;
    const assetRes = await apiCall('/assets', fin1.token, {
      method: 'POST',
      body: JSON.stringify({
        name: `AdvTest County Double Cabin ${ts}`,
        docketId: 'roads-public-works',
        assetClass: 'vehicle',
        serialOrRegNo: serialNo,
        subCounty: 'Keiyo North',
        ward: 'Kamariny',
        acquisitionCost: 5400000,
        currentValuation: 4900000,
        responsibleOfficerName: 'Eng. Test Custodian',
        latitude: 0.672,
        longitude: 35.508,
      }),
    });
    assert('ASSET-001', 'County asset registered with valuation, custodian, and GPS coordinates', assetRes.status === 201 && Boolean(assetRes.data?.id), assetRes);
    if (assetRes.data?.id) createdIds.assetIds.push(assetRes.data.id);

    const dupAssetRes = await apiCall('/assets', fin1.token, {
      method: 'POST',
      body: JSON.stringify({
        name: 'Duplicate Vehicle',
        docketId: 'roads-public-works',
        assetClass: 'vehicle',
        serialOrRegNo: serialNo,
        subCounty: 'Keiyo North',
        ward: 'Kamariny',
      }),
    });
    assert('ASSET-002', 'Duplicate vehicle registration/serial strictly blocked', dupAssetRes.status === 400, dupAssetRes);

    const maintRes = await apiCall(`/assets/${assetRes.data?.id}/maintenance`, fin2.token, {
      method: 'POST',
      body: JSON.stringify({
        maintenanceType: 'preventive',
        cost: 28500,
        technicianOrVendor: 'County Mechanical Workshop',
        conditionAfter: 'good',
        notes: '10,000 km scheduled service',
      }),
    });
    assert('ASSET-003', 'Asset maintenance log recorded cleanly', maintRes.status === 200, maintRes);

    const disposeRes = await apiCall(`/assets/${assetRes.data?.id}/dispose`, fin2.token, {
      method: 'POST',
      body: JSON.stringify({ disposalMethod: 'Public Auction', disposalValue: 1800000, disposalNotes: 'Boarded after 10 years' }),
    });
    const assetSummaryRes = await apiCall('/assets/summary', fin1.token);
    assert(
      'ASSET-004',
      'Asset disposed and summary metrics computed accurately',
      disposeRes.status === 200 && disposeRes.data?.disposal_status === 'disposed' && assetSummaryRes.status === 200 && typeof assetSummaryRes.data?.totalAssets === 'number',
      { disposeRes, assetSummaryRes }
    );

    // -----------------------------------------------------------------------
    // 3. REVENUE INTELLIGENCE
    // -----------------------------------------------------------------------
    console.log('\n[3] Revenue Intelligence (Collection Centres, Duplicate Slip Guard, Reconciliation, Analytics)');
    const centreRes = await apiCall('/finance/revenue/centres', fin1.token, {
      method: 'POST',
      body: JSON.stringify({
        name: `AdvTest Iten Market Gate ${ts}`,
        subCounty: 'Keiyo North',
        ward: 'Kamariny',
        streamCategory: 'Market Fees',
        collectorOfficerName: 'Test Collector',
        dailyTarget: 25000,
      }),
    });
    assert('REV-001', 'Revenue collection centre registered', centreRes.status === 201 && Boolean(centreRes.data?.id), centreRes);
    if (centreRes.data?.id) createdIds.centreIds.push(centreRes.data.id);

    const slipRef = `SLIP-${ts}`;
    const mpesaRef = `MPESA-${ts}`;
    const revRes = await apiCall('/finance/revenue', fin1.token, {
      method: 'POST',
      body: JSON.stringify({
        financialYear: '2025/2026',
        periodMonth: '2026-03',
        revenueStream: 'Market Stall Cess',
        category: 'own_source_revenue',
        targetAmount: 50000,
        collectedAmount: 42000,
        arrearsAmount: 8000,
        subCounty: 'Keiyo North',
        centreId: centreRes.data?.id,
        paymentChannel: 'MPesa_Paybill',
        bankSlipRef: slipRef,
        mpesaOrReceiptRef: mpesaRef,
      }),
    });
    assert('REV-002', 'Revenue collection recorded with channel and arrears tracking', revRes.status === 201 && Boolean(revRes.data?.id), revRes);
    if (revRes.data?.id) createdIds.revenueIds.push(revRes.data.id);

    const dupSlipRes = await apiCall('/finance/revenue', fin1.token, {
      method: 'POST',
      body: JSON.stringify({
        financialYear: '2025/2026',
        periodMonth: '2026-03',
        revenueStream: 'Market Stall Cess',
        collectedAmount: 1000,
        bankSlipRef: slipRef,
      }),
    });
    const dupMpesaRes = await apiCall('/finance/revenue', fin1.token, {
      method: 'POST',
      body: JSON.stringify({
        financialYear: '2025/2026',
        periodMonth: '2026-03',
        revenueStream: 'Market Stall Cess',
        collectedAmount: 1000,
        mpesaOrReceiptRef: mpesaRef,
      }),
    });
    assert('REV-003', 'Duplicate bank slip and M-Pesa receipt references strictly rejected', dupSlipRes.status === 400 && dupMpesaRes.status === 400, { dupSlipRes, dupMpesaRes });

    const recRevRes = await apiCall(`/finance/revenue/${revRes.data?.id}/reconcile`, fin2.token, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'reconciled', notes: 'Matched to CBK statement' }),
    });
    const revIntelRes = await apiCall('/finance/revenue/intelligence', fin1.token);
    assert(
      'REV-004',
      'Revenue reconciled and intelligence analytics reflect collection totals & channel breakdown',
      recRevRes.status === 200 && recRevRes.data?.status === 'reconciled' && revIntelRes.status === 200 && revIntelRes.data?.summary?.totalCollected >= 42000,
      { recRevRes, revIntelRes }
    );

    // -----------------------------------------------------------------------
    // 4. CIDP & STRATEGIC DEVELOPMENT MONITORING
    // -----------------------------------------------------------------------
    console.log('\n[4] CIDP & Strategic Development Monitoring (Rollup Automation)');
    const cidpRes = await apiCall('/performance/cidp', cecmRoads.token, {
      method: 'POST',
      body: JSON.stringify({
        cidp_cycle: 'CIDP 2023-2027',
        strategic_pillar: 'Infrastructure & Connectivity',
        programme_name: `AdvTest Escarpment Access Programme ${ts}`,
        docket_id: 'roads-public-works',
        target_outcome: 'All-weather ward access roads',
        financial_year: '2025/2026',
      }),
    });
    assert('CIDP-001', 'CIDP strategic priority registered', cidpRes.status === 201 && Boolean(cidpRes.data?.id), cidpRes);
    if (cidpRes.data?.id) createdIds.cidpIds.push(cidpRes.data.id);

    const awpRes = await apiCall('/performance/workplans', cecmRoads.token, {
      method: 'POST',
      body: JSON.stringify({
        cidp_priority_id: cidpRes.data?.id,
        docket_id: 'roads-public-works',
        financial_year: '2025/2026',
        activity_title: `AdvTest Murraming Chebiemit-Kapsowar Link ${ts}`,
        quarter: 'Q3',
        allocated_budget: 15000000,
        planned_output: '12 km gravelled',
      }),
    });
    assert('CIDP-002', 'Annual Work Plan activity linked to CIDP priority', awpRes.status === 201 && Boolean(awpRes.data?.id), awpRes);
    if (awpRes.data?.id) createdIds.awpIds.push(awpRes.data.id);

    const awpUpdRes = await apiCall(`/performance/workplans/${awpRes.data?.id}`, cecmRoads.token, {
      method: 'PATCH',
      body: JSON.stringify({ completion_pct: 80, actual_output: '9.6 km completed' }),
    });
    const cidpListRes = await apiCall('/performance/cidp', cecmRoads.token);
    const updatedCidp = Array.isArray(cidpListRes.data) ? cidpListRes.data.find((c: any) => c.id === cidpRes.data?.id) : null;
    assert(
      'CIDP-003',
      'Updating AWP completion percentage automatically rolls up parent CIDP attainment',
      awpUpdRes.status === 200 && updatedCidp?.current_progress_pct === 80,
      { awpUpdRes, updatedCidp }
    );

    // -----------------------------------------------------------------------
    // 5. ELECTRONIC RECORDS MANAGEMENT (ERMS)
    // -----------------------------------------------------------------------
    console.log('\n[5] Electronic Records Management (Retention, Legal Hold Enforcement, Search, Audit Trail)');
    const docRes = await apiCall('/workflows/documents', cecmRoads.token, {
      method: 'POST',
      body: JSON.stringify({
        title: `AdvTest Land Compensation Memo ${ts}`,
        doc_type: 'policy_memo',
        classification: 'confidential',
        docket_id: 'roads-public-works',
        summary: 'Right-of-way wayleave documentation for verification.',
      }),
    });
    assert('ERMS-001', 'Electronic document registered in ERMS', docRes.status === 201 && Boolean(docRes.data?.id), docRes);
    if (docRes.data?.id) createdIds.docIds.push(docRes.data.id);

    const holdOnRes = await apiCall(`/workflows/documents/${docRes.data?.id}/retention`, cecmRoads.token, {
      method: 'PATCH',
      body: JSON.stringify({ retentionCategory: 'Permanent Statutory', retentionYears: 20, legalHold: true }),
    });
    assert('ERMS-002', 'Legal hold applied to electronic document', holdOnRes.status === 200 && holdOnRes.data?.legal_hold === 1, holdOnRes);

    const blockedArchiveRes = await apiCall(`/workflows/documents/${docRes.data?.id}/retention`, cecmRoads.token, {
      method: 'PATCH',
      body: JSON.stringify({ dispositionStatus: 'archived' }),
    });
    assert('ERMS-003', 'Archiving or disposal strictly blocked while Legal Hold is active', blockedArchiveRes.status === 400, blockedArchiveRes);

    const holdOffRes = await apiCall(`/workflows/documents/${docRes.data?.id}/retention`, cecmRoads.token, {
      method: 'PATCH',
      body: JSON.stringify({ legalHold: false, archiveBoxRef: `BOX-ADV-${ts}`, dispositionStatus: 'archived' }),
    });
    const searchRes = await apiCall(`/workflows/records/search?q=${encodeURIComponent(`AdvTest Land Compensation Memo ${ts}`)}`, cecmRoads.token);
    const auditRes = await apiCall(`/workflows/records/electronic_document/${docRes.data?.id}/audit`, cecmRoads.token);
    assert(
      'ERMS-004',
      'Releasing legal hold permits archival; unified search and combined audit trail succeed',
      holdOffRes.status === 200 &&
        holdOffRes.data?.disposition_status === 'archived' &&
        searchRes.status === 200 &&
        searchRes.data?.documents?.some((d: any) => d.id === docRes.data?.id) &&
        auditRes.status === 200 &&
        Array.isArray(auditRes.data?.workflowSteps) &&
        auditRes.data.workflowSteps.length >= 3,
      { holdOffRes, searchRes, auditRes }
    );

    // -----------------------------------------------------------------------
    // 6. DISASTER & EMERGENCY MANAGEMENT
    // -----------------------------------------------------------------------
    console.log('\n[6] Disaster & Emergency Management (EMC GPS Bounds, Dispatch Stock Accounting)');
    const badGpsEmg = await apiCall('/emergencies/incidents', gov.token, {
      method: 'POST',
      body: JSON.stringify({
        title: 'Out-of-bounds test',
        category: 'flood',
        severity: 'high',
        subCounty: 'Keiyo North',
        ward: 'Kamariny',
        locationName: 'Invalid Location',
        latitude: -1.2921,
        longitude: 36.8219,
      }),
    });
    assert('EMG-001', 'Out-of-county GPS coordinates rejected for emergency incident', badGpsEmg.status === 400, badGpsEmg);

    const emgRes = await apiCall('/emergencies/incidents', gov.token, {
      method: 'POST',
      body: JSON.stringify({
        title: `AdvTest Kerio Escarpment Landslide ${ts}`,
        category: 'landslide',
        severity: 'critical',
        docketId: 'roads-public-works',
        subCounty: 'Keiyo North',
        ward: 'Tambach',
        locationName: 'Tambach Escarpment Viewpoint',
        latitude: 0.605,
        longitude: 35.535,
        affectedHouseholds: 18,
      }),
    });
    assert('EMG-002', 'Valid EMC GPS emergency incident logged', emgRes.status === 201 && Boolean(emgRes.data?.id), emgRes);
    if (emgRes.data?.id) createdIds.incidentIds.push(emgRes.data.id);

    const resCreate = await apiCall('/emergencies/resources', gov.token, {
      method: 'POST',
      body: JSON.stringify({
        name: `AdvTest Relief Tents ${ts}`,
        resourceType: 'shelter_tents',
        quantityTotal: 10,
        unit: 'Tents',
        depotLocation: 'Iten Emergency Depot',
      }),
    });
    if (resCreate.data?.id) createdIds.resourceIds.push(resCreate.data.id);

    const dispRes = await apiCall('/emergencies/dispatches', gov.token, {
      method: 'POST',
      body: JSON.stringify({
        incidentId: emgRes.data?.id,
        resourceId: resCreate.data?.id,
        quantityAllocated: 4,
        dispatchedToOfficer: 'Sub-County Disaster Officer',
      }),
    });
    if (dispRes.data?.id) createdIds.dispatchIds.push(dispRes.data.id);

    const afterDispList = await apiCall('/emergencies/resources', gov.token);
    const resAfterDisp = afterDispList.data?.find((r: any) => r.id === resCreate.data?.id);
    assert('EMG-003', 'Emergency dispatch decrements available depot stock accurately (10 -> 6)', dispRes.status === 201 && resAfterDisp?.quantity_available === 6, { dispRes, resAfterDisp });

    const retRes = await apiCall(`/emergencies/dispatches/${dispRes.data?.id}/return`, gov.token, {
      method: 'PATCH',
      body: JSON.stringify({ consumed: false }),
    });
    const afterRetList = await apiCall('/emergencies/resources', gov.token);
    const resAfterRet = afterRetList.data?.find((r: any) => r.id === resCreate.data?.id);
    assert('EMG-004', 'Returning dispatch restores available depot stock (6 -> 10)', retRes.status === 200 && resAfterRet?.quantity_available === 10, { retRes, resAfterRet });

    // -----------------------------------------------------------------------
    // 7. HEALTH & AGRICULTURE INTELLIGENCE (STRICT DOCKET ISOLATION)
    // -----------------------------------------------------------------------
    console.log('\n[7] Health & Agriculture Intelligence (Strict Docket Authorization & Analytics)');
    const roadsBlockedHealth = await apiCall('/sector/health/analytics', cecmRoads.token);
    const roadsBlockedAgri = await apiCall('/sector/agriculture/analytics', cecmRoads.token);
    const healthBlockedAgri = await apiCall('/sector/agriculture/analytics', cecmHealth.token);
    assert(
      'SEC-INT-001',
      'Cross-docket access strictly forbidden (HTTP 403) for unauthorized sector officers',
      roadsBlockedHealth.status === 403 && roadsBlockedAgri.status === 403 && healthBlockedAgri.status === 403,
      { roadsBlockedHealth: roadsBlockedHealth.status, roadsBlockedAgri: roadsBlockedAgri.status, healthBlockedAgri: healthBlockedAgri.status }
    );

    const hfRes = await apiCall('/sector/health/facilities', cecmHealth.token, {
      method: 'POST',
      body: JSON.stringify({
        name: `AdvTest Iten Annex Dispensary ${ts}`,
        facilityLevel: 'Level 2',
        subCounty: 'Keiyo North',
        ward: 'Kamariny',
        latitude: 0.674,
        longitude: 35.509,
        bedCapacity: 12,
        clinicalStaffCount: 6,
        essentialDrugStockPct: 82,
      }),
    });
    if (hfRes.data?.id) createdIds.healthFacIds.push(hfRes.data.id);

    const hrptRes = await apiCall(`/sector/health/facilities/${hfRes.data?.id}/reports`, cecmHealth.token, {
      method: 'POST',
      body: JSON.stringify({ reportMonth: '2026-03', outpatientVisits: 450, skilledDeliveries: 18, immunizationsGiven: 95 }),
    });
    const healthAnalytics = await apiCall('/sector/health/analytics', cecmHealth.token);
    assert(
      'SEC-INT-002',
      'Health officer registers facility, logs monthly return, and computes health analytics',
      hfRes.status === 201 && hrptRes.status === 201 && healthAnalytics.status === 200 && healthAnalytics.data?.summary?.totalOutpatientVisits >= 450,
      { hfRes, hrptRes, healthAnalytics }
    );

    const agProgRes = await apiCall('/sector/agriculture/programmes', cecmAgri.token, {
      method: 'POST',
      body: JSON.stringify({
        name: `AdvTest Irish Potato Seed Subsidy ${ts}`,
        valueChain: 'Irish Potato',
        programmeType: 'subsidy',
        subCounty: 'Marakwet West',
        ward: 'Lelan',
        targetBeneficiaries: 500,
        reachedBeneficiaries: 320,
        budgetAllocated: 4500000,
      }),
    });
    if (agProgRes.data?.id) createdIds.agriProgIds.push(agProgRes.data.id);

    const agFacRes = await apiCall('/sector/agriculture/facilities', cecmAgri.token, {
      method: 'POST',
      body: JSON.stringify({
        name: `AdvTest Kapsowar Cold Store ${ts}`,
        facilityType: 'cold_storage',
        subCounty: 'Marakwet West',
        ward: 'Kapsowar',
        latitude: 0.978,
        longitude: 35.548,
        capacityDescription: '40MT refrigerated potato store',
        utilizationPct: 75,
      }),
    });
    if (agFacRes.data?.id) createdIds.agriFacIds.push(agFacRes.data.id);

    const agriAnalytics = await apiCall('/sector/agriculture/analytics', cecmAgri.token);
    assert(
      'SEC-INT-003',
      'Agriculture officer registers programme & facility and computes agriculture analytics',
      agProgRes.status === 201 && agFacRes.status === 201 && agriAnalytics.status === 200 && agriAnalytics.data?.summary?.reachedBeneficiaries >= 320,
      { agProgRes, agFacRes, agriAnalytics }
    );

    // -----------------------------------------------------------------------
    // 8. SERVICE DELIVERY SLA MONITORING
    // -----------------------------------------------------------------------
    console.log('\n[8] Service Delivery SLA Monitoring (Policies, Analytics & Escalation Engine)');
    const slaPolRes = await apiCall('/citizen/sla/policies', gov.token);
    assert('SLA-001', 'SLA policies list retrieved', slaPolRes.status === 200 && Array.isArray(slaPolRes.data) && slaPolRes.data.length > 0, slaPolRes);

    let slaUpdatedOk = false;
    if (slaPolRes.data?.length > 0) {
      const p = slaPolRes.data[0];
      createdIds.originalSlaPolicy = { id: p.id, first_response_hours: p.first_response_hours, resolution_target_hours: p.resolution_target_hours };
      const updPol = await apiCall(`/citizen/sla/policies/${p.id}`, gov.token, {
        method: 'PUT',
        body: JSON.stringify({ firstResponseHours: p.first_response_hours, resolutionTargetHours: p.resolution_target_hours + 1 }),
      });
      slaUpdatedOk = updPol.status === 200 && updPol.data?.resolution_target_hours === p.resolution_target_hours + 1;
    }
    const slaAnalytics = await apiCall('/citizen/sla/analytics', gov.token);
    const slaEscRes = await apiCall('/citizen/sla/evaluate-escalations', gov.token, { method: 'POST' });
    assert(
      'SLA-002',
      'SLA policy update, compliance analytics, and escalation evaluation succeed',
      slaUpdatedOk && slaAnalytics.status === 200 && typeof slaAnalytics.data?.summary?.slaCompliancePct === 'number' && slaEscRes.status === 200,
      { slaUpdatedOk, slaAnalytics, slaEscRes }
    );

    // -----------------------------------------------------------------------
    // 9. GOVERNMENT SYSTEM INTEROPERABILITY (TRUTHFUL READINESS)
    // -----------------------------------------------------------------------
    console.log('\n[9] Government System Interoperability (No Fake Connections, Schema Validation)');
    const connRes = await apiCall('/interoperability/connectors', gov.token);
    const allTruthful = Array.isArray(connRes.data) && connRes.data.length === 6 && connRes.data.every((c: any) => c.integration_status === 'not_connected');
    assert('INTEROP-001', 'All 6 government connectors truthfully report not_connected without live credentials', connRes.status === 200 && allTruthful, connRes);

    const enableWithoutCreds = await apiCall('/interoperability/connectors/conn-ifmis', gov.token, {
      method: 'PATCH',
      body: JSON.stringify({ isEnabled: true }),
    });
    assert('INTEROP-002', 'Enabling live transport without environment credentials blocked (SysAdmin only / no fake live)', enableWithoutCreds.status === 400 || enableWithoutCreds.status === 403, enableWithoutCreds);

    const valRes = await apiCall('/interoperability/connectors/conn-ifmis/validate-payload', fin2.token, { method: 'POST' });
    const logsRes = await apiCall('/interoperability/logs?connectorId=conn-ifmis', gov.token);
    if (Array.isArray(logsRes.data)) {
      for (const l of logsRes.data) {
        if (l.correlation_id === valRes.data?.correlationId) createdIds.syncLogIds.push(l.id);
      }
    }
    assert(
      'INTEROP-003',
      'Local schema payload validation runs without claiming external transmission and logs audit batch',
      valRes.status === 200 && valRes.data?.externalTransmissionAttempted === false && valRes.data?.integrationStatus === 'not_connected' && createdIds.syncLogIds.length > 0,
      { valRes, logsCount: logsRes.data?.length }
    );

    // -----------------------------------------------------------------------
    // 10. MOBILE FIELD OPERATIONS (OFFLINE QUEUE IDEMPOTENT SYNC)
    // -----------------------------------------------------------------------
    console.log('\n[10] Mobile Field Operations (GPS Validation, Photo Upload, Idempotent Batch Sync)');
    const tempProjId = `proj-adv-${ts}`;
    createdIds.projectIds.push(tempProjId);
    db.prepare(`
      INSERT INTO projects (
        id, project_code, title, docket_id, sub_county, ward, financial_year,
        budget_allocated, expenditure_to_date, status, progress_percentage, created_by, approval_status
      ) VALUES (?, ?, ?, 'roads-public-works', 'Keiyo North', 'Kamariny', '2025/2026', 5000000, 0, 'ongoing', 40, ?, 'approved')
    `).run(tempProjId, `EMC/ADV/${ts}`, `AdvTest Road Grading Project ${ts}`, inspector.user.id);

    const captureId = `cap-adv-${ts}`;
    const badCaptureId = `cap-bad-${ts}`;
    createdIds.syncClientIds.push(captureId, badCaptureId);

    const tinyPngDataUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    const syncRes1 = await apiCall('/field/sync', inspector.token, {
      method: 'POST',
      body: JSON.stringify({
        items: [
          {
            clientCaptureId: badCaptureId,
            captureType: 'inspection',
            capturedAt: new Date().toISOString(),
            payload: { projectId: tempProjId, recommendation: 'Bad GPS test', latitude: -1.29, longitude: 36.82 },
          },
          {
            clientCaptureId: captureId,
            captureType: 'inspection',
            capturedAt: new Date().toISOString(),
            payload: {
              projectId: tempProjId,
              inspectionDate: new Date().toISOString().split('T')[0],
              workmanshipRating: 4,
              status: 'passed',
              recommendation: 'Compaction verified on site.',
              latitude: 0.675,
              longitude: 35.512,
              locationName: 'Iten Junction',
              photoDataUrl: tinyPngDataUrl,
              photoCaption: 'Site Compaction Evidence',
            },
          },
        ],
      }),
    });
    assert(
      'FIELD-001',
      'Offline batch sync validates GPS bounds, persists valid inspection + photo evidence',
      syncRes1.status === 200 && syncRes1.data?.syncedCount === 1 && syncRes1.data?.errorCount === 1,
      syncRes1
    );

    const syncRes2 = await apiCall('/field/sync', inspector.token, {
      method: 'POST',
      body: JSON.stringify({
        items: [
          {
            clientCaptureId: captureId,
            captureType: 'inspection',
            capturedAt: new Date().toISOString(),
            payload: { projectId: tempProjId, recommendation: 'Replay duplicate' },
          },
        ],
      }),
    });
    const histRes = await apiCall('/field/sync-history', inspector.token);
    assert(
      'FIELD-002',
      'Replaying same clientCaptureId is idempotently skipped and appears in sync history',
      syncRes2.status === 200 &&
        syncRes2.data?.duplicateSkippedCount === 1 &&
        syncRes2.data?.syncedCount === 0 &&
        histRes.status === 200 &&
        Array.isArray(histRes.data) &&
        histRes.data.some((h: any) => h.client_capture_id === captureId),
      { syncRes2, histResCount: histRes.data?.length }
    );

    // -----------------------------------------------------------------------
    // 11. CENTRAL NOTIFICATION CENTRE (UNIFIED ACTION HUB)
    // -----------------------------------------------------------------------
    console.log('\n[11] Central Notification Centre (Unified Action Hub Aggregation)');
    const notifRes = await apiCall('/notifications/unified-centre', gov.token);
    assert(
      'NOTIF-001',
      'Unified Notification Centre returns structured summary, pendingApprovals, operationalAlerts, unreadNotifications, and announcements',
      notifRes.status === 200 &&
        typeof notifRes.data?.summary?.totalActionableItems === 'number' &&
        Array.isArray(notifRes.data?.pendingApprovals) &&
        Array.isArray(notifRes.data?.operationalAlerts) &&
        Array.isArray(notifRes.data?.unreadNotifications) &&
        Array.isArray(notifRes.data?.announcements),
      notifRes
    );
  } finally {
    // STRICT CLEANUP: Leave zero synthetic test data in SQLite
    console.log('\n[CLEANUP] Removing all synthetic test records to preserve clean production database...');
    try {
      if (createdIds.originalSlaPolicy) {
        db.prepare('UPDATE sla_policies SET first_response_hours = ?, resolution_target_hours = ? WHERE id = ?').run(
          createdIds.originalSlaPolicy.first_response_hours,
          createdIds.originalSlaPolicy.resolution_target_hours,
          createdIds.originalSlaPolicy.id
        );
      }
      for (const cid of createdIds.syncClientIds) {
        db.prepare('DELETE FROM field_sync_batches WHERE client_capture_id = ?').run(cid);
      }
      for (const pid of createdIds.projectIds) {
        db.prepare('DELETE FROM project_photos WHERE project_id = ?').run(pid);
        db.prepare('DELETE FROM inspections WHERE project_id = ?').run(pid);
        db.prepare('DELETE FROM projects WHERE id = ?').run(pid);
      }
      for (const id of createdIds.syncLogIds) {
        db.prepare('DELETE FROM interoperability_sync_logs WHERE id = ?').run(id);
      }
      for (const id of createdIds.agriFacIds) db.prepare('DELETE FROM agriculture_facilities WHERE id = ?').run(id);
      for (const id of createdIds.agriProgIds) db.prepare('DELETE FROM agriculture_programmes WHERE id = ?').run(id);
      for (const id of createdIds.healthFacIds) {
        db.prepare('DELETE FROM health_monthly_reports WHERE facility_id = ?').run(id);
        db.prepare('DELETE FROM health_facilities WHERE id = ?').run(id);
      }
      for (const id of createdIds.dispatchIds) db.prepare('DELETE FROM emergency_dispatches WHERE id = ?').run(id);
      for (const id of createdIds.resourceIds) db.prepare('DELETE FROM emergency_resources WHERE id = ?').run(id);
      for (const id of createdIds.incidentIds) db.prepare('DELETE FROM emergency_incidents WHERE id = ?').run(id);
      for (const id of createdIds.docIds) {
        db.prepare('DELETE FROM workflow_approval_steps WHERE entity_id = ?').run(id);
        db.prepare('DELETE FROM electronic_documents WHERE id = ?').run(id);
      }
      for (const id of createdIds.awpIds) db.prepare('DELETE FROM annual_work_plans WHERE id = ?').run(id);
      for (const id of createdIds.cidpIds) db.prepare('DELETE FROM cidp_priorities WHERE id = ?').run(id);
      for (const id of createdIds.revenueIds) db.prepare('DELETE FROM revenue_records WHERE id = ?').run(id);
      for (const id of createdIds.centreIds) db.prepare('DELETE FROM revenue_collection_centres WHERE id = ?').run(id);
      for (const id of createdIds.assetIds) {
        db.prepare('DELETE FROM county_asset_maintenance_logs WHERE asset_id = ?').run(id);
        db.prepare('DELETE FROM service_infrastructure_assets WHERE id = ?').run(id);
      }
      for (const id of createdIds.contractIds) {
        db.prepare('DELETE FROM supplier_performance_reviews WHERE contract_id = ?').run(id);
        db.prepare('DELETE FROM contract_payment_certificates WHERE contract_id = ?').run(id);
        db.prepare('DELETE FROM contract_milestones WHERE contract_id = ?').run(id);
        db.prepare('DELETE FROM contracts WHERE id = ?').run(id);
      }
      for (const id of createdIds.supplierIds) db.prepare('DELETE FROM suppliers WHERE id = ?').run(id);
      for (const uid of createdIds.userIds) {
        db.prepare('DELETE FROM activity_feed WHERE user_id = ?').run(uid);
        db.prepare('DELETE FROM notifications WHERE user_id = ?').run(uid);
        db.prepare('DELETE FROM users WHERE id = ?').run(uid);
      }
      // Sweep any leftover temporary test records from interrupted runs
      db.prepare("DELETE FROM project_photos WHERE project_id LIKE 'proj-adv-%'").run();
      db.prepare("DELETE FROM inspections WHERE project_id LIKE 'proj-adv-%'").run();
      db.prepare("DELETE FROM projects WHERE id LIKE 'proj-adv-%'").run();
      db.prepare("DELETE FROM activity_feed WHERE user_id LIKE 'usr-adv-%'").run();
      db.prepare("DELETE FROM notifications WHERE user_id LIKE 'usr-adv-%'").run();
      db.prepare("DELETE FROM users WHERE id LIKE 'usr-adv-%'").run();
    } catch (cleanErr) {
      console.error('Cleanup warning:', cleanErr);
    }
  }

  console.log('\n========================================================================');
  console.log(`ADVANCED OPS TEST SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  console.log('========================================================================\n');
  process.exit(failed > 0 ? 1 : 0);
}

runAdvancedOpsTests().catch(err => {
  console.error('Fatal error during Advanced Ops test execution:', err);
  process.exit(1);
});
