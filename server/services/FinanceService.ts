import crypto from 'node:crypto';
import { getDb } from '../db';
import { CountyEventService } from './CountyEventService';
import type { UserSession } from '../auth';

export interface FinancialYearRecord {
  id: string;
  name: string; // e.g. "2024/2025"
  start_date: string;
  end_date: string;
  status: 'planning' | 'active' | 'closed' | 'archived';
  is_current: number;
  total_proposed_budget: number;
  total_approved_budget: number;
  total_revised_budget: number;
  appropriation_act_ref: string | null;
  gazette_notice_ref: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface BudgetAllocationRecord {
  id: string;
  allocation_ref: string;
  financial_year: string;
  docket_id: string;
  docket_name?: string;
  docket_abbreviation?: string;
  department_id: string | null;
  vote_head_code: string;
  vote_head_name: string;
  programme_name: string;
  project_id: string | null;
  project_title?: string;
  classification: 'recurrent' | 'development';
  economic_classification: string;
  funding_source: string;
  original_amount: number;
  approved_adjustments: number;
  current_amount: number; // calculated: original_amount + approved_adjustments
  status: 'draft' | 'submitted' | 'under_review' | 'approved' | 'revised' | 'frozen';
  approval_ref: string | null;
  approval_date: string | null;
  approved_by: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  // Calculated dynamically
  expenditure_posted?: number;
  commitments_total?: number;
  available_balance?: number;
  utilization_percentage?: number;
}

export interface BudgetRevisionRecord {
  id: string;
  revision_ref: string;
  allocation_id: string;
  vote_head_code?: string;
  vote_head_name?: string;
  revision_type: 'supplementary_budget' | 'virement' | 'reallocation' | 'reduction' | 'grant_adjustment';
  previous_amount: number;
  adjustment_amount: number;
  new_amount: number;
  justification: string;
  supplementary_version: string;
  legal_authority_ref: string | null;
  status: 'draft' | 'submitted' | 'under_review' | 'approved' | 'rejected';
  requested_by_id: string;
  requested_by_name: string;
  reviewed_by_id: string | null;
  reviewed_by_name: string | null;
  approved_by_id: string | null;
  approved_by_name: string | null;
  approved_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ExpenditureRecord {
  id: string;
  expenditure_ref: string;
  allocation_id: string;
  vote_head_code?: string;
  vote_head_name?: string;
  project_id: string | null;
  project_title?: string;
  docket_id: string;
  docket_name?: string;
  department_id: string | null;
  financial_year: string;
  transaction_date: string;
  description: string;
  category: string;
  amount: number;
  currency: string;
  supplier_name: string | null;
  supplier_pin_reg: string | null;
  supporting_doc_ref: string | null;
  external_system_ref: string | null;
  status: 'submitted' | 'under_review' | 'approved' | 'posted' | 'rejected' | 'reversed';
  reversal_ref: string | null;
  reversal_reason: string | null;
  reversed_by: string | null;
  reversed_at: string | null;
  recorded_by_id: string;
  recorded_by_name: string;
  reviewed_by_id: string | null;
  reviewed_by_name: string | null;
  approved_by_id: string | null;
  approved_by_name: string | null;
  created_at: string;
  updated_at: string;
}

export interface CommitmentRecord {
  id: string;
  commitment_ref: string;
  allocation_id: string;
  project_id: string | null;
  contract_id: string | null;
  docket_id: string;
  financial_year: string;
  vendor_name: string;
  description: string;
  commitment_amount: number;
  liquidated_amount: number;
  status: 'active' | 'partially_liquidated' | 'fully_liquidated' | 'cancelled';
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface ProcurementPlanRecord {
  id: string;
  procurement_ref: string;
  financial_year: string;
  procuring_department: string;
  docket_id: string;
  docket_name?: string;
  project_id: string | null;
  project_title?: string;
  allocation_id: string | null;
  vote_head_code?: string;
  title: string;
  description: string | null;
  category: 'Works' | 'Goods' | 'Non-Consultancy Services' | 'Consultancy Services';
  procurement_method: 'Open National Tender' | 'Request for Quotations' | 'Restricted Tendering' | 'Direct Procurement' | 'Framework Agreement' | 'Two-Stage Tendering';
  estimated_budget: number;
  agpo_target: 'Open' | 'Youth' | 'Women' | 'PWD';
  tender_reference: string | null;
  planned_start_date: string | null;
  planned_end_date: string | null;
  status: 'planned' | 'submitted' | 'approved' | 'tender_published' | 'evaluation' | 'award_pending' | 'awarded' | 'contract_signed' | 'in_progress' | 'completed' | 'cancelled';
  responsible_officer: string;
  approved_by: string | null;
  supporting_doc_ref: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface ContractRecord {
  id: string;
  contract_ref: string;
  procurement_id: string | null;
  project_id: string | null;
  project_title?: string;
  docket_id: string;
  docket_name?: string;
  contract_title: string;
  contractor_name: string;
  contractor_pin: string | null;
  contractor_bank: string | null;
  contract_amount: number;
  original_amount: number;
  variations_total: number;
  start_date: string;
  expected_completion_date: string;
  actual_completion_date: string | null;
  performance_bond_ref: string | null;
  status: 'draft' | 'active' | 'in_progress' | 'substantially_completed' | 'completed' | 'terminated' | 'in_dispute';
  retention_percentage: number;
  signed_date: string | null;
  signed_by_county: string | null;
  signed_by_contractor: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  milestones?: ContractMilestoneRecord[];
  variations?: ContractVariationRecord[];
}

export interface ContractMilestoneRecord {
  id: string;
  contract_id: string;
  milestone_name: string;
  deliverable_description: string | null;
  weight_percentage: number;
  target_amount: number;
  due_date: string;
  completion_date: string | null;
  status: 'pending' | 'in_progress' | 'submitted_for_inspection' | 'verified' | 'certified_for_payment' | 'paid';
  inspection_cert_ref: string | null;
  created_at: string;
}

export interface ContractVariationRecord {
  id: string;
  contract_id: string;
  variation_number: number;
  variation_ref: string;
  previous_amount: number;
  variation_amount: number;
  new_contract_amount: number;
  justification: string;
  approval_ref: string;
  approved_by_id: string;
  approved_by_name: string;
  approved_at: string;
  created_at: string;
}

export class FinanceService {
  /**
   * Initializes Phase 5 database tables, indexes, and initial seeds
   */
  static initFinanceDatabase(): void {
    const db = getDb();

    db.exec(`
      -- 1. Kenyan Government Financial Years
      CREATE TABLE IF NOT EXISTS financial_years (
        id TEXT PRIMARY KEY,
        name TEXT UNIQUE NOT NULL, -- e.g. '2024/2025'
        start_date TEXT NOT NULL,
        end_date TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'active', -- planning, active, closed, archived
        is_current INTEGER NOT NULL DEFAULT 0,
        total_proposed_budget REAL NOT NULL DEFAULT 0,
        total_approved_budget REAL NOT NULL DEFAULT 0,
        total_revised_budget REAL NOT NULL DEFAULT 0,
        appropriation_act_ref TEXT,
        gazette_notice_ref TEXT,
        notes TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      -- 2. Budget Allocation Register (Vote Heads, Programmes & Projects)
      CREATE TABLE IF NOT EXISTS budget_allocations (
        id TEXT PRIMARY KEY,
        allocation_ref TEXT UNIQUE NOT NULL,
        financial_year TEXT NOT NULL,
        docket_id TEXT NOT NULL,
        department_id TEXT,
        vote_head_code TEXT NOT NULL,
        vote_head_name TEXT NOT NULL,
        programme_name TEXT NOT NULL,
        project_id TEXT,
        classification TEXT NOT NULL DEFAULT 'development', -- recurrent, development
        economic_classification TEXT NOT NULL DEFAULT 'Capital Development', -- Personnel Emoluments, Use of Goods & Services, Capital Development, Transfers
        funding_source TEXT NOT NULL DEFAULT 'Equitable Share', -- Equitable Share, Own Source Revenue, Conditional Grants, Donor Support
        original_amount REAL NOT NULL DEFAULT 0,
        approved_adjustments REAL NOT NULL DEFAULT 0,
        current_amount REAL NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'approved', -- draft, submitted, under_review, approved, revised, frozen
        approval_ref TEXT,
        approval_date TEXT,
        approved_by TEXT,
        created_by TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (docket_id) REFERENCES dockets(id),
        FOREIGN KEY (project_id) REFERENCES projects(id)
      );

      CREATE INDEX IF NOT EXISTS idx_allocations_fy ON budget_allocations(financial_year);
      CREATE INDEX IF NOT EXISTS idx_allocations_docket ON budget_allocations(docket_id);
      CREATE INDEX IF NOT EXISTS idx_allocations_code ON budget_allocations(vote_head_code);
      CREATE INDEX IF NOT EXISTS idx_allocations_project ON budget_allocations(project_id);

      -- 3. Budget Revisions & Supplementary Budgets (Auditable history)
      CREATE TABLE IF NOT EXISTS budget_revisions (
        id TEXT PRIMARY KEY,
        revision_ref TEXT UNIQUE NOT NULL,
        allocation_id TEXT NOT NULL,
        revision_type TEXT NOT NULL, -- supplementary_budget, virement, reallocation, reduction, grant_adjustment
        previous_amount REAL NOT NULL,
        adjustment_amount REAL NOT NULL,
        new_amount REAL NOT NULL,
        justification TEXT NOT NULL,
        supplementary_version TEXT NOT NULL DEFAULT 'Supplementary I',
        legal_authority_ref TEXT,
        status TEXT NOT NULL DEFAULT 'pending', -- draft, submitted, under_review, approved, rejected
        requested_by_id TEXT NOT NULL,
        requested_by_name TEXT NOT NULL,
        reviewed_by_id TEXT,
        reviewed_by_name TEXT,
        approved_by_id TEXT,
        approved_by_name TEXT,
        approved_at TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (allocation_id) REFERENCES budget_allocations(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_revisions_alloc ON budget_revisions(allocation_id);
      CREATE INDEX IF NOT EXISTS idx_revisions_status ON budget_revisions(status);

      -- 4. Persistent Expenditure Ledger
      CREATE TABLE IF NOT EXISTS expenditures (
        id TEXT PRIMARY KEY,
        expenditure_ref TEXT UNIQUE NOT NULL,
        allocation_id TEXT NOT NULL,
        project_id TEXT,
        docket_id TEXT NOT NULL,
        department_id TEXT,
        financial_year TEXT NOT NULL,
        transaction_date TEXT NOT NULL,
        description TEXT NOT NULL,
        category TEXT NOT NULL,
        amount REAL NOT NULL,
        currency TEXT NOT NULL DEFAULT 'KES',
        supplier_name TEXT,
        supplier_pin_reg TEXT,
        supporting_doc_ref TEXT,
        external_system_ref TEXT,
        status TEXT NOT NULL DEFAULT 'posted', -- submitted, under_review, approved, posted, rejected, reversed
        reversal_ref TEXT,
        reversal_reason TEXT,
        reversed_by TEXT,
        reversed_at TEXT,
        recorded_by_id TEXT NOT NULL,
        recorded_by_name TEXT NOT NULL,
        reviewed_by_id TEXT,
        reviewed_by_name TEXT,
        approved_by_id TEXT,
        approved_by_name TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (allocation_id) REFERENCES budget_allocations(id),
        FOREIGN KEY (project_id) REFERENCES projects(id),
        FOREIGN KEY (docket_id) REFERENCES dockets(id)
      );

      CREATE INDEX IF NOT EXISTS idx_exp_alloc ON expenditures(allocation_id);
      CREATE INDEX IF NOT EXISTS idx_exp_fy ON expenditures(financial_year);
      CREATE INDEX IF NOT EXISTS idx_exp_docket ON expenditures(docket_id);
      CREATE INDEX IF NOT EXISTS idx_exp_project ON expenditures(project_id);
      CREATE INDEX IF NOT EXISTS idx_exp_status ON expenditures(status);

      -- 5. Commitments Ledger (Encumbrances & LPOs)
      CREATE TABLE IF NOT EXISTS commitments (
        id TEXT PRIMARY KEY,
        commitment_ref TEXT UNIQUE NOT NULL,
        allocation_id TEXT NOT NULL,
        project_id TEXT,
        contract_id TEXT,
        docket_id TEXT NOT NULL,
        financial_year TEXT NOT NULL,
        vendor_name TEXT NOT NULL,
        description TEXT NOT NULL,
        commitment_amount REAL NOT NULL,
        liquidated_amount REAL NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'active', -- active, partially_liquidated, fully_liquidated, cancelled
        created_by TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (allocation_id) REFERENCES budget_allocations(id)
      );

      CREATE INDEX IF NOT EXISTS idx_commitments_alloc ON commitments(allocation_id);

      -- 6. Procurement Planning & Tendering Register (PPADA 2015 Compliant)
      CREATE TABLE IF NOT EXISTS procurement_plans (
        id TEXT PRIMARY KEY,
        procurement_ref TEXT UNIQUE NOT NULL,
        financial_year TEXT NOT NULL,
        procuring_department TEXT NOT NULL,
        docket_id TEXT NOT NULL,
        project_id TEXT,
        allocation_id TEXT,
        title TEXT NOT NULL,
        description TEXT,
        category TEXT NOT NULL DEFAULT 'Works', -- Works, Goods, Non-Consultancy Services, Consultancy Services
        procurement_method TEXT NOT NULL DEFAULT 'Open National Tender', -- Open National Tender, Request for Quotations, Restricted Tendering, Direct Procurement, Framework Agreement
        estimated_budget REAL NOT NULL DEFAULT 0,
        agpo_target TEXT NOT NULL DEFAULT 'Open', -- Open, Youth, Women, PWD
        tender_reference TEXT,
        planned_start_date TEXT,
        planned_end_date TEXT,
        status TEXT NOT NULL DEFAULT 'planned', -- planned, submitted, approved, tender_published, evaluation, award_pending, awarded, contract_signed, in_progress, completed, cancelled
        responsible_officer TEXT NOT NULL,
        approved_by TEXT,
        supporting_doc_ref TEXT,
        created_by TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (docket_id) REFERENCES dockets(id),
        FOREIGN KEY (project_id) REFERENCES projects(id)
      );

      CREATE INDEX IF NOT EXISTS idx_proc_fy ON procurement_plans(financial_year);
      CREATE INDEX IF NOT EXISTS idx_proc_docket ON procurement_plans(docket_id);
      CREATE INDEX IF NOT EXISTS idx_proc_status ON procurement_plans(status);

      -- 7. County Contracts Register
      CREATE TABLE IF NOT EXISTS contracts (
        id TEXT PRIMARY KEY,
        contract_ref TEXT UNIQUE NOT NULL,
        procurement_id TEXT,
        project_id TEXT,
        docket_id TEXT NOT NULL,
        contract_title TEXT NOT NULL,
        contractor_name TEXT NOT NULL,
        contractor_pin TEXT,
        contractor_bank TEXT,
        contract_amount REAL NOT NULL,
        original_amount REAL NOT NULL,
        variations_total REAL NOT NULL DEFAULT 0,
        start_date TEXT NOT NULL,
        expected_completion_date TEXT NOT NULL,
        actual_completion_date TEXT,
        performance_bond_ref TEXT,
        status TEXT NOT NULL DEFAULT 'active', -- draft, active, in_progress, substantially_completed, completed, terminated, in_dispute
        retention_percentage REAL NOT NULL DEFAULT 5.0,
        signed_date TEXT,
        signed_by_county TEXT,
        signed_by_contractor TEXT,
        created_by TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (procurement_id) REFERENCES procurement_plans(id),
        FOREIGN KEY (project_id) REFERENCES projects(id),
        FOREIGN KEY (docket_id) REFERENCES dockets(id)
      );

      CREATE INDEX IF NOT EXISTS idx_contracts_project ON contracts(project_id);
      CREATE INDEX IF NOT EXISTS idx_contracts_docket ON contracts(docket_id);
      CREATE INDEX IF NOT EXISTS idx_contracts_status ON contracts(status);

      -- 8. Contract Variations Register
      CREATE TABLE IF NOT EXISTS contract_variations (
        id TEXT PRIMARY KEY,
        contract_id TEXT NOT NULL,
        variation_number INTEGER NOT NULL,
        variation_ref TEXT NOT NULL,
        previous_amount REAL NOT NULL,
        variation_amount REAL NOT NULL,
        new_contract_amount REAL NOT NULL,
        justification TEXT NOT NULL,
        approval_ref TEXT NOT NULL,
        approved_by_id TEXT NOT NULL,
        approved_by_name TEXT NOT NULL,
        approved_at TEXT NOT NULL DEFAULT (datetime('now')),
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (contract_id) REFERENCES contracts(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_variations_contract ON contract_variations(contract_id);

      -- 9. Contract Milestones & Deliverables
      CREATE TABLE IF NOT EXISTS contract_milestones (
        id TEXT PRIMARY KEY,
        contract_id TEXT NOT NULL,
        milestone_name TEXT NOT NULL,
        deliverable_description TEXT,
        weight_percentage REAL NOT NULL DEFAULT 0,
        target_amount REAL NOT NULL DEFAULT 0,
        due_date TEXT NOT NULL,
        completion_date TEXT,
        status TEXT NOT NULL DEFAULT 'pending', -- pending, in_progress, submitted_for_inspection, verified, certified_for_payment, paid
        inspection_cert_ref TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (contract_id) REFERENCES contracts(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_c_milestones_contract ON contract_milestones(contract_id);

      -- 10. County Registered Suppliers & Contractors Directory
      CREATE TABLE IF NOT EXISTS suppliers (
        id TEXT PRIMARY KEY,
        supplier_ref TEXT UNIQUE NOT NULL,
        company_name TEXT NOT NULL,
        kra_pin TEXT UNIQUE NOT NULL,
        business_reg_no TEXT,
        category TEXT NOT NULL DEFAULT 'Civil Works',
        agpo_category TEXT NOT NULL DEFAULT 'Open',
        bank_name TEXT,
        bank_branch TEXT,
        contact_person TEXT,
        phone TEXT,
        email TEXT,
        tax_compliance_expiry TEXT,
        status TEXT NOT NULL DEFAULT 'active', -- active, suspended, blacklisted
        performance_score REAL NOT NULL DEFAULT 0,
        created_by TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE INDEX IF NOT EXISTS idx_suppliers_status ON suppliers(status);
      CREATE INDEX IF NOT EXISTS idx_suppliers_kra ON suppliers(kra_pin);

      -- 11. Contract Interim Payment Certificates (IPCs)
      CREATE TABLE IF NOT EXISTS contract_payment_certificates (
        id TEXT PRIMARY KEY,
        cert_ref TEXT UNIQUE NOT NULL,
        contract_id TEXT NOT NULL,
        milestone_id TEXT,
        cert_number INTEGER NOT NULL DEFAULT 1,
        gross_amount REAL NOT NULL,
        retention_deducted REAL NOT NULL DEFAULT 0,
        net_payable REAL NOT NULL,
        work_verified_by TEXT,
        status TEXT NOT NULL DEFAULT 'submitted', -- submitted, verified, approved, paid, rejected
        expenditure_id TEXT,
        submitted_by_id TEXT NOT NULL,
        submitted_by_name TEXT NOT NULL,
        approved_by_id TEXT,
        approved_by_name TEXT,
        approval_notes TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (contract_id) REFERENCES contracts(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_cpc_contract ON contract_payment_certificates(contract_id);
      CREATE INDEX IF NOT EXISTS idx_cpc_status ON contract_payment_certificates(status);

      -- 12. Supplier Performance Reviews
      CREATE TABLE IF NOT EXISTS supplier_performance_reviews (
        id TEXT PRIMARY KEY,
        contract_id TEXT NOT NULL,
        supplier_id TEXT,
        rating_quality REAL NOT NULL,
        rating_timeliness REAL NOT NULL,
        rating_compliance REAL NOT NULL,
        overall_score REAL NOT NULL,
        remarks TEXT,
        reviewed_by_id TEXT NOT NULL,
        reviewed_by_name TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (contract_id) REFERENCES contracts(id) ON DELETE CASCADE
      );
    `);

    // Safe column additions on existing contracts table
    try {
      const cCols = (db.prepare('PRAGMA table_info(contracts)').all() as any[]).map(c => c.name);
      if (!cCols.includes('supplier_id')) {
        db.exec('ALTER TABLE contracts ADD COLUMN supplier_id TEXT;');
      }
    } catch {}

    // Seed statutory calendar financial years reference periods (without fabricated budgets)
    this.seedFinancialYears();
    this.syncLegacyBudgets();
  }

  /**
   * Seed statutory Kenyan Financial Years reference periods
   */
  private static seedFinancialYears(): void {
    const db = getDb();
    const count = (db.prepare('SELECT COUNT(*) as count FROM financial_years').get() as { count: number }).count;
    if (count > 0) return;

    const years = [
      {
        id: 'fy-2023-2024',
        name: '2023/2024',
        start_date: '2023-07-01',
        end_date: '2024-06-30',
        status: 'closed',
        is_current: 0,
        total_proposed_budget: 0,
        total_approved_budget: 0,
        total_revised_budget: 0,
        appropriation_act_ref: null,
        gazette_notice_ref: null,
        notes: 'Financial year closed.',
      },
      {
        id: 'fy-2024-2025',
        name: '2024/2025',
        start_date: '2024-07-01',
        end_date: '2025-06-30',
        status: 'active',
        is_current: 1,
        total_proposed_budget: 0,
        total_approved_budget: 0,
        total_revised_budget: 0,
        appropriation_act_ref: null,
        gazette_notice_ref: null,
        notes: 'Current operational financial year.',
      },
      {
        id: 'fy-2025-2026',
        name: '2025/2026',
        start_date: '2025-07-01',
        end_date: '2026-06-30',
        status: 'planning',
        is_current: 0,
        total_proposed_budget: 0,
        total_approved_budget: 0,
        total_revised_budget: 0,
        appropriation_act_ref: null,
        gazette_notice_ref: null,
        notes: 'Medium Term Expenditure Framework (MTEF) planning phase.',
      },
    ];

    const insert = db.prepare(`
      INSERT INTO financial_years (
        id, name, start_date, end_date, status, is_current,
        total_proposed_budget, total_approved_budget, total_revised_budget,
        appropriation_act_ref, gazette_notice_ref, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const y of years) {
      insert.run(
        y.id,
        y.name,
        y.start_date,
        y.end_date,
        y.status,
        y.is_current,
        y.total_proposed_budget,
        y.total_approved_budget,
        y.total_revised_budget,
        y.appropriation_act_ref,
        y.gazette_notice_ref,
        y.notes
      );
    }
  }

  /**
   * Seed baseline budget allocations for Elgeyo-Marakwet County Government
   */
  private static seedBaselineAllocations(): void {
    const db = getDb();
    const count = (db.prepare('SELECT COUNT(*) as count FROM budget_allocations').get() as { count: number }).count;
    if (count > 0) return;

    // Check if any projects exist to link
    const projects = db.prepare('SELECT id, docket_id, title FROM projects').all() as any[];
    const projectMap: Record<string, string> = {};
    for (const p of projects) {
      projectMap[p.docket_id] = p.id;
    }

    const allocations = [
      // 1. Water, Environment & Climate Change (WECC)
      {
        id: 'alloc-wecc-01',
        ref: 'EMC/FY24-25/WECC/001',
        fy: '2024/2025',
        docket_id: 'water-environment',
        vote_head_code: '1011000100',
        vote_head_name: 'Cherangany Water Tower Catchment & Gravity Distribution Schemes',
        programme: 'Sustainable Water & Environmental Conservation',
        classification: 'development',
        econ_class: 'Capital Development',
        funding_source: 'World Bank (FLLoCA / KESP)',
        original: 95000000,
        adjustments: 12000000, // Supplementary I adjustment
        current: 107000000,
        status: 'approved',
        approval_ref: 'EMC/APPROP/2024/SCH-01',
        project_id: projectMap['water-environment'] || null,
      },
      {
        id: 'alloc-wecc-02',
        ref: 'EMC/FY24-25/WECC/002',
        fy: '2024/2025',
        docket_id: 'water-environment',
        vote_head_code: '1011000200',
        vote_head_name: 'Rural Water Schemes Operations & Community Maintenance Support',
        programme: 'Rural Water Supply Services',
        classification: 'recurrent',
        econ_class: 'Use of Goods & Services',
        funding_source: 'Equitable Share',
        original: 45000000,
        adjustments: 0,
        current: 45000000,
        status: 'approved',
        approval_ref: 'EMC/APPROP/2024/SCH-01',
        project_id: null,
      },

      // 2. Health Services
      {
        id: 'alloc-health-01',
        ref: 'EMC/FY24-25/HLTH/001',
        fy: '2024/2025',
        docket_id: 'health-services',
        vote_head_code: '1021000100',
        vote_head_name: 'Iten County Referral Hospital Modern Surgical Wing & ICU Complex',
        programme: 'Curative Healthcare & Specialized Medical Facilities',
        classification: 'development',
        econ_class: 'Capital Development',
        funding_source: 'Equitable Share',
        original: 320000000,
        adjustments: 25000000,
        current: 345000000,
        status: 'approved',
        approval_ref: 'EMC/APPROP/2024/SCH-02',
        project_id: projectMap['health-services'] || null,
      },
      {
        id: 'alloc-health-02',
        ref: 'EMC/FY24-25/HLTH/002',
        fy: '2024/2025',
        docket_id: 'health-services',
        vote_head_code: '1021000200',
        vote_head_name: 'Essential Pharmaceuticals & Health Products Supplies (KEMSA)',
        programme: 'Primary Healthcare & Preventive Medicine',
        classification: 'recurrent',
        econ_class: 'Use of Goods & Services',
        funding_source: 'Own Source Revenue',
        original: 180000000,
        adjustments: 0,
        current: 180000000,
        status: 'approved',
        approval_ref: 'EMC/APPROP/2024/SCH-02',
        project_id: null,
      },

      // 3. Roads, Public Works & Transport
      {
        id: 'alloc-roads-01',
        ref: 'EMC/FY24-25/RPWT/001',
        fy: '2024/2025',
        docket_id: 'roads-public-works',
        vote_head_code: '1031000100',
        vote_head_name: 'Chepkorio – Metkei Escarpment Road Bituminization & Drainage Culverts',
        programme: 'County Transport Infrastructure & Escarpment Connectivity',
        classification: 'development',
        econ_class: 'Capital Development',
        funding_source: 'Conditional Grant - Road Maintenance Fuel Levy (RMLF)',
        original: 210000000,
        adjustments: 15000000,
        current: 225000000,
        status: 'approved',
        approval_ref: 'EMC/APPROP/2024/SCH-03',
        project_id: projectMap['roads-public-works'] || null,
      },
      {
        id: 'alloc-roads-02',
        ref: 'EMC/FY24-25/RPWT/002',
        fy: '2024/2025',
        docket_id: 'roads-public-works',
        vote_head_code: '1031000200',
        vote_head_name: 'Heavy Road Machinery Maintenance & County Plant Fuel',
        programme: 'Public Works Fleet Management',
        classification: 'recurrent',
        econ_class: 'Use of Goods & Services',
        funding_source: 'Equitable Share',
        original: 62000000,
        adjustments: -3000000,
        current: 59000000,
        status: 'approved',
        approval_ref: 'EMC/APPROP/2024/SCH-03',
        project_id: null,
      },

      // 4. Sports, Youth Affairs, Culture & Social Services
      {
        id: 'alloc-sports-01',
        ref: 'EMC/FY24-25/SYAC/001',
        fy: '2024/2025',
        docket_id: 'sports-youth-culture',
        vote_head_code: '1041000100',
        vote_head_name: 'Kamariny High Altitude Training Stadium Rehabilitation (Tartan Track Works)',
        programme: 'Capital of Champions Sports Development',
        classification: 'development',
        econ_class: 'Capital Development',
        funding_source: 'Equitable Share',
        original: 285000000,
        adjustments: 0,
        current: 285000000,
        status: 'approved',
        approval_ref: 'EMC/APPROP/2024/SCH-04',
        project_id: projectMap['sports-youth-culture'] || null,
      },

      // 5. Agriculture, Livestock, Fisheries & Irrigation
      {
        id: 'alloc-agric-01',
        ref: 'EMC/FY24-25/ALFI/001',
        fy: '2024/2025',
        docket_id: 'agriculture-livestock',
        vote_head_code: '1051000100',
        vote_head_name: 'Kerio Valley Smallholder Gravity Furrow Irrigation Schemes',
        programme: 'Irrigation & Kerio Valley Food Security',
        classification: 'development',
        econ_class: 'Capital Development',
        funding_source: 'Conditional Grant - National Agricultural Value Chain (NAVCDP)',
        original: 145000000,
        adjustments: 10000000,
        current: 155000000,
        status: 'approved',
        approval_ref: 'EMC/APPROP/2024/SCH-05',
        project_id: projectMap['agriculture-livestock'] || null,
      },

      // 6. Finance & Economic Planning
      {
        id: 'alloc-fin-01',
        ref: 'EMC/FY24-25/FEP/001',
        fy: '2024/2025',
        docket_id: 'finance-planning',
        vote_head_code: '1061000100',
        vote_head_name: 'County Automated Revenue Collection & Integrated Digital Treasury',
        programme: 'Public Financial Management Modernization',
        classification: 'development',
        econ_class: 'Capital Development',
        funding_source: 'Own Source Revenue',
        original: 48000000,
        adjustments: 0,
        current: 48000000,
        status: 'approved',
        approval_ref: 'EMC/APPROP/2024/SCH-06',
        project_id: null,
      },
      {
        id: 'alloc-fin-02',
        ref: 'EMC/FY24-25/FEP/002',
        fy: '2024/2025',
        docket_id: 'finance-planning',
        vote_head_code: '1061000200',
        vote_head_name: 'Internal Audit Oversight, Risk Governance & County Assembly Liaison',
        programme: 'Financial Oversight & Treasury Compliance',
        classification: 'recurrent',
        econ_class: 'Personnel Emoluments',
        funding_source: 'Equitable Share',
        original: 78000000,
        adjustments: 0,
        current: 78000000,
        status: 'approved',
        approval_ref: 'EMC/APPROP/2024/SCH-06',
        project_id: null,
      },

      // 7. Education & Technical Training
      {
        id: 'alloc-edu-01',
        ref: 'EMC/FY24-25/ETT/001',
        fy: '2024/2025',
        docket_id: 'education-training',
        vote_head_code: '1071000100',
        vote_head_name: 'Modern Model ECDE Centres & Sanitation Upgrades',
        programme: 'Early Childhood Education Infrastructure',
        classification: 'development',
        econ_class: 'Capital Development',
        funding_source: 'Equitable Share',
        original: 88000000,
        adjustments: 0,
        current: 88000000,
        status: 'approved',
        approval_ref: 'EMC/APPROP/2024/SCH-07',
        project_id: null,
      },
    ];

    const insert = db.prepare(`
      INSERT INTO budget_allocations (
        id, allocation_ref, financial_year, docket_id, vote_head_code,
        vote_head_name, programme_name, project_id, classification,
        economic_classification, funding_source, original_amount,
        approved_adjustments, current_amount, status, approval_ref,
        approval_date, approved_by, created_by, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), 'H.E. Governor', 'system-finance', datetime('now'))
    `);

    for (const a of allocations) {
      insert.run(
        a.id,
        a.ref,
        a.fy,
        a.docket_id,
        a.vote_head_code,
        a.vote_head_name,
        a.programme,
        a.project_id,
        a.classification,
        a.econ_class,
        a.funding_source,
        a.original,
        a.adjustments,
        a.current,
        a.status,
        a.approval_ref
      );
    }

    // Seed baseline procurement plans
    this.seedBaselineProcurements();

    // Seed baseline contracts
    this.seedBaselineContracts();

    // Seed baseline expenditures
    this.seedBaselineExpenditures();
  }

  /**
   * Seed baseline procurement plans for FY 2024/2025
   */
  private static seedBaselineProcurements(): void {
    const db = getDb();
    const count = (db.prepare('SELECT COUNT(*) as count FROM procurement_plans').get() as { count: number }).count;
    if (count > 0) return;

    const procurements = [
      {
        id: 'proc-001',
        ref: 'EMC/PROC/2024-2025/012',
        fy: '2024/2025',
        dept: 'Sports Infrastructure Directorate',
        docket_id: 'sports-youth-culture',
        allocation_id: 'alloc-sports-01',
        title: 'Tartan Track Drainage & IAAF Synthetic Surface Laying at Kamariny Stadium',
        category: 'Works',
        method: 'Open National Tender',
        budget: 280000000,
        agpo: 'Open',
        tender_ref: 'EMC/ONT/SYAC/004/2024-2025',
        status: 'contract_signed',
        officer: 'Brenda Cherono (Director of Public Works)',
      },
      {
        id: 'proc-002',
        ref: 'EMC/PROC/2024-2025/019',
        fy: '2024/2025',
        dept: 'Roads & Engineering Directorate',
        docket_id: 'roads-public-works',
        allocation_id: 'alloc-roads-01',
        title: 'Chepkorio – Metkei Escarpment Road Asphalt Surfacing & Retaining Walls',
        category: 'Works',
        method: 'Open National Tender',
        budget: 205000000,
        agpo: 'Open',
        tender_ref: 'EMC/ONT/RPWT/008/2024-2025',
        status: 'contract_signed',
        officer: 'Eng. Timothy Kiprono (Chief Officer)',
      },
      {
        id: 'proc-003',
        ref: 'EMC/PROC/2024-2025/028',
        fy: '2024/2025',
        dept: 'Water Resources Directorate',
        docket_id: 'water-environment',
        allocation_id: 'alloc-wecc-01',
        title: 'Cherang’any Water Tower Pipeline HD Pipes & Intake Desilting Works',
        category: 'Works',
        method: 'Open National Tender',
        budget: 92000000,
        agpo: 'Youth',
        tender_ref: 'EMC/ONT/WECC/011/2024-2025',
        status: 'in_progress',
        officer: 'Jason Lagat (CECM Water)',
      },
      {
        id: 'proc-004',
        ref: 'EMC/PROC/2024-2025/035',
        fy: '2024/2025',
        dept: 'Medical Services Directorate',
        docket_id: 'health-services',
        allocation_id: 'alloc-health-01',
        title: 'Supply, Delivery & Commissioning of Hospital Dual Theatre Medical Gas Plant',
        category: 'Goods',
        method: 'Open National Tender',
        budget: 125000000,
        agpo: 'Open',
        tender_ref: 'EMC/ONT/HLTH/015/2024-2025',
        status: 'evaluation',
        officer: 'Dr. Kipchumba Ruto (Medical Superintendent)',
      },
      {
        id: 'proc-005',
        ref: 'EMC/PROC/2024-2025/042',
        fy: '2024/2025',
        dept: 'Supply Chain Management',
        docket_id: 'finance-planning',
        allocation_id: 'alloc-fin-01',
        title: 'Upgrade of County Automated POS Revenue Hardware & Sub-County Terminals',
        category: 'Goods',
        method: 'Request for Quotations',
        budget: 18500000,
        agpo: 'Women',
        tender_ref: 'EMC/RFQ/FEP/021/2024-2025',
        status: 'award_pending',
        officer: 'Kipkemoi Biwott (Finance Officer)',
      },
    ];

    const insert = db.prepare(`
      INSERT INTO procurement_plans (
        id, procurement_ref, financial_year, procuring_department,
        docket_id, allocation_id, title, category, procurement_method,
        estimated_budget, agpo_target, tender_reference, status,
        responsible_officer, approved_by, created_by, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Chief Officer Finance', 'usr-finance-01', datetime('now'))
    `);

    for (const p of procurements) {
      insert.run(
        p.id,
        p.ref,
        p.fy,
        p.dept,
        p.docket_id,
        p.allocation_id,
        p.title,
        p.category,
        p.method,
        p.budget,
        p.agpo,
        p.tender_ref,
        p.status,
        p.officer
      );
    }
  }

  /**
   * Seed baseline contracts and milestones
   */
  private static seedBaselineContracts(): void {
    const db = getDb();
    const count = (db.prepare('SELECT COUNT(*) as count FROM contracts').get() as { count: number }).count;
    if (count > 0) return;

    const contracts = [
      {
        id: 'cnt-001',
        ref: 'EMC/CNT/2024/007',
        procurement_id: 'proc-001',
        docket_id: 'sports-youth-culture',
        title: 'Construction of Tartan Track & Running Pavilion at Kamariny Stadium',
        contractor: 'Kerio Valley Engineering Consortium Ltd',
        pin: 'P051289341Z',
        bank: 'Kenya Commercial Bank (Iten Branch)',
        amount: 280000000,
        start_date: '2024-07-01',
        end_date: '2025-12-31',
        status: 'in_progress',
        retention: 5.0,
      },
      {
        id: 'cnt-002',
        ref: 'EMC/CNT/2024/014',
        procurement_id: 'proc-002',
        docket_id: 'roads-public-works',
        title: 'Chepkorio – Metkei Escarpment Bituminous Road Works',
        contractor: 'Escarpment Civil Works Ltd',
        pin: 'P051876542X',
        bank: 'Equity Bank (Eldoret Branch)',
        amount: 205000000,
        start_date: '2024-06-01',
        end_date: '2025-05-30',
        status: 'in_progress',
        retention: 5.0,
      },
      {
        id: 'cnt-003',
        ref: 'EMC/CNT/2024/022',
        procurement_id: 'proc-003',
        docket_id: 'water-environment',
        title: 'Cherangany Water Tower Reticulation & Spring Protection Works',
        contractor: 'Cherangany Environmental Trust Ltd',
        pin: 'P052098432Y',
        bank: 'Co-operative Bank (Iten Branch)',
        amount: 92000000,
        start_date: '2024-05-01',
        end_date: '2025-04-30',
        status: 'in_progress',
        retention: 5.0,
      },
    ];

    const insert = db.prepare(`
      INSERT INTO contracts (
        id, contract_ref, procurement_id, docket_id, contract_title,
        contractor_name, contractor_pin, contractor_bank, contract_amount,
        original_amount, variations_total, start_date, expected_completion_date,
        status, retention_percentage, signed_date, signed_by_county,
        signed_by_contractor, created_by, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, '2024-07-15', 'County Secretary', 'Managing Director', 'usr-finance-01', datetime('now'))
    `);

    for (const c of contracts) {
      insert.run(
        c.id,
        c.ref,
        c.procurement_id,
        c.docket_id,
        c.title,
        c.contractor,
        c.pin,
        c.bank,
        c.amount,
        c.amount,
        c.start_date,
        c.end_date,
        c.status,
        c.retention
      );
    }

    // Insert milestones for Kamariny Stadium contract
    const insertMilestone = db.prepare(`
      INSERT INTO contract_milestones (
        id, contract_id, milestone_name, deliverable_description,
        weight_percentage, target_amount, due_date, status, inspection_cert_ref
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertMilestone.run('m-001', 'cnt-001', 'Sub-base Earthworks & Drainage Compaction', 'Clearance and compaction verified', 30, 84000000, '2024-09-30', 'certified_for_payment', 'EMC/INSP/2024/098');
    insertMilestone.run('m-002', 'cnt-001', 'Tartan Track Drainage Substructure & Kerbs', 'Concrete kerbs and slotted drain pipes', 35, 98000000, '2024-12-15', 'in_progress', null);
    insertMilestone.run('m-003', 'cnt-001', 'IAAF Certified Synthetic Surface Layering', 'Polyurethane track surfacing and marking', 35, 98000000, '2025-06-30', 'pending', null);

    // Commitments for active contracts
    const insertCommitment = db.prepare(`
      INSERT INTO commitments (
        id, commitment_ref, allocation_id, contract_id, docket_id,
        financial_year, vendor_name, description, commitment_amount,
        liquidated_amount, status, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'usr-finance-01')
    `);

    insertCommitment.run('com-001', 'EMC/LPO/2024/0045', 'alloc-sports-01', 'cnt-001', 'sports-youth-culture', '2024/2025', 'Kerio Valley Engineering Consortium Ltd', 'Kamariny Stadium Tartan Contract Sum', 280000000, 84000000, 'active');
    insertCommitment.run('com-002', 'EMC/LPO/2024/0052', 'alloc-roads-01', 'cnt-002', 'roads-public-works', '2024/2025', 'Escarpment Civil Works Ltd', 'Chepkorio-Metkei Road Construction Sum', 205000000, 75000000, 'active');
    insertCommitment.run('com-003', 'EMC/LPO/2024/0061', 'alloc-wecc-01', 'cnt-003', 'water-environment', '2024/2025', 'Cherangany Environmental Trust Ltd', 'Cherangany Catchment Reticulation Sum', 92000000, 38000000, 'active');
  }

  /**
   * Seed baseline expenditures across statuses
   */
  private static seedBaselineExpenditures(): void {
    const db = getDb();
    const count = (db.prepare('SELECT COUNT(*) as count FROM expenditures').get() as { count: number }).count;
    if (count > 0) return;

    const expenditures = [
      // Posted expenditures
      {
        id: 'exp-001',
        ref: 'EMC/VOUCH/2024/0122',
        alloc_id: 'alloc-sports-01',
        docket_id: 'sports-youth-culture',
        fy: '2024/2025',
        date: '2024-10-05',
        desc: 'Interim Payment Certificate #1: Kamariny Stadium Sub-base Works',
        category: 'Contractor Certificate',
        amount: 84000000,
        supplier: 'Kerio Valley Engineering Consortium Ltd',
        supplier_pin: 'P051289341Z',
        docs: 'IPC-01, Field Inspection Cert EMC/INSP/2024/098',
        ext_ref: 'IFMIS PV-89218 (Verified)',
        status: 'posted',
      },
      {
        id: 'exp-002',
        ref: 'EMC/VOUCH/2024/0145',
        alloc_id: 'alloc-roads-01',
        docket_id: 'roads-public-works',
        fy: '2024/2025',
        date: '2024-09-28',
        desc: 'Interim Payment Certificate #1: Earthworks & Retaining Gabions Metkei',
        category: 'Contractor Certificate',
        amount: 75000000,
        supplier: 'Escarpment Civil Works Ltd',
        supplier_pin: 'P051876542X',
        docs: 'IPC-01, Site Quality Verification Report',
        ext_ref: 'IFMIS PV-89104 (Verified)',
        status: 'posted',
      },
      {
        id: 'exp-003',
        ref: 'EMC/VOUCH/2024/0168',
        alloc_id: 'alloc-wecc-01',
        docket_id: 'water-environment',
        fy: '2024/2025',
        date: '2024-10-14',
        desc: 'Supply of HD Polyethylene Pipes & Intake Desilting Cherang’any',
        category: 'Contractor Certificate',
        amount: 38000000,
        supplier: 'Cherangany Environmental Trust Ltd',
        supplier_pin: 'P052098432Y',
        docs: 'Delivery Note #778, Technical Handover Note',
        ext_ref: 'IFMIS PV-89410 (Verified)',
        status: 'posted',
      },
      {
        id: 'exp-004',
        ref: 'EMC/VOUCH/2024/0192',
        alloc_id: 'alloc-health-02',
        docket_id: 'health-services',
        fy: '2024/2025',
        date: '2024-11-02',
        desc: 'First Quarter Essential Pharmaceuticals Dispatch for Dispensaries',
        category: 'Supplies & Equipment',
        amount: 54000000,
        supplier: 'Kenya Medical Supplies Authority (KEMSA)',
        supplier_pin: 'P050000100A',
        docs: 'KEMSA Order #EMC-24-001, Pharmacist Receipt Cert',
        ext_ref: 'IFMIS PV-89650 (Verified)',
        status: 'posted',
      },

      // Approved expenditure awaiting treasury release
      {
        id: 'exp-005',
        ref: 'EMC/VOUCH/2024/0210',
        alloc_id: 'alloc-health-01',
        docket_id: 'health-services',
        fy: '2024/2025',
        date: '2024-11-20',
        desc: 'Iten Surgical Wing Milestone 1 Structural Concrete Pouring',
        category: 'Contractor Certificate',
        amount: 65000000,
        supplier: 'Highland Medical Infrastructure Builders',
        supplier_pin: 'P051998811K',
        docs: 'Architect Certificate #1, Structural Engineer Verification',
        ext_ref: 'Pending Treasury Release',
        status: 'approved',
      },

      // Under review expenditure
      {
        id: 'exp-006',
        ref: 'EMC/VOUCH/2024/0225',
        alloc_id: 'alloc-agric-01',
        docket_id: 'agriculture-livestock',
        fy: '2024/2025',
        date: '2024-11-25',
        desc: 'Intake Weir Desilting & Concrete Canal Reinforcement in Endo',
        category: 'Procurement Milestone',
        amount: 42000000,
        supplier: 'Endo Water Infrastructure Ltd',
        supplier_pin: 'P051662288M',
        docs: 'Interim Voucher, Endo Ward Water Officer Verification',
        ext_ref: 'Under Internal Audit Pre-Audit',
        status: 'under_review',
      },

      // Submitted expenditure
      {
        id: 'exp-007',
        ref: 'EMC/VOUCH/2024/0240',
        alloc_id: 'alloc-fin-01',
        docket_id: 'finance-planning',
        fy: '2024/2025',
        date: '2024-11-28',
        desc: 'Digital Point of Sale (POS) Terminals Delivery (Batch 1)',
        category: 'Supplies & Equipment',
        amount: 8500000,
        supplier: 'Safiri Digital Solutions Ltd',
        supplier_pin: 'P051773344J',
        docs: 'Invoice #SF-904, Goods Received Note',
        ext_ref: 'Awaiting Chief Officer Concurrence',
        status: 'submitted',
      },
    ];

    const insert = db.prepare(`
      INSERT INTO expenditures (
        id, expenditure_ref, allocation_id, docket_id, financial_year,
        transaction_date, description, category, amount, currency,
        supplier_name, supplier_pin_reg, supporting_doc_ref,
        external_system_ref, status, recorded_by_id, recorded_by_name,
        created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'KES', ?, ?, ?, ?, ?, 'usr-finance-01', 'Kipkemoi Biwott (Finance Officer)', datetime('now'))
    `);

    for (const e of expenditures) {
      insert.run(
        e.id,
        e.ref,
        e.alloc_id,
        e.docket_id,
        e.fy,
        e.date,
        e.desc,
        e.category,
        e.amount,
        e.supplier,
        e.supplier_pin,
        e.docs,
        e.ext_ref,
        e.status
      );
    }
  }

  /**
   * Synchronize legacy budgets table with Phase 5 budget_allocations
   */
  static syncLegacyBudgets(): void {
    const db = getDb();
    const allocations = db.prepare('SELECT * FROM budget_allocations').all() as any[];

    const upsertLegacy = db.prepare(`
      INSERT INTO budgets (
        id, docket_id, financial_year, vote_head_code, vote_head_name,
        recurrent_allocation, development_allocation, total_allocation,
        expenditure_recorded, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT(id) DO UPDATE SET
        total_allocation = excluded.total_allocation,
        expenditure_recorded = excluded.expenditure_recorded,
        updated_at = datetime('now')
    `);

    for (const a of allocations) {
      const isRecurrent = a.classification === 'recurrent';
      const recurrent = isRecurrent ? a.current_amount : 0;
      const development = !isRecurrent ? a.current_amount : 0;

      // Sum posted expenditures for this allocation
      const expRow = db.prepare(`
        SELECT COALESCE(SUM(amount), 0) as posted_sum
        FROM expenditures
        WHERE allocation_id = ? AND status = 'posted'
      `).get(a.id) as { posted_sum: number };

      upsertLegacy.run(
        a.id,
        a.docket_id,
        a.financial_year,
        a.vote_head_code,
        a.vote_head_name,
        recurrent,
        development,
        a.current_amount,
        expRow?.posted_sum || 0
      );
    }
  }

  // =========================================================================
  // FINANCIAL YEARS APIS
  // =========================================================================

  static getFinancialYears(): FinancialYearRecord[] {
    const db = getDb();
    return db.prepare(`
      SELECT * FROM financial_years
      ORDER BY start_date DESC
    `).all() as unknown as FinancialYearRecord[];
  }

  static getFinancialYear(name: string): FinancialYearRecord | null {
    const db = getDb();
    return (db.prepare('SELECT * FROM financial_years WHERE name = ?').get(name) as unknown as FinancialYearRecord) || null;
  }

  static createFinancialYear(data: {
    name: string;
    start_date: string;
    end_date: string;
    status?: string;
    total_proposed_budget?: number;
    total_approved_budget?: number;
    appropriation_act_ref?: string;
    gazette_notice_ref?: string;
    notes?: string;
  }, user: UserSession): FinancialYearRecord {
    const db = getDb();
    const id = `fy-${data.name.replace('/', '-')}`;

    db.prepare(`
      INSERT INTO financial_years (
        id, name, start_date, end_date, status, is_current,
        total_proposed_budget, total_approved_budget, total_revised_budget,
        appropriation_act_ref, gazette_notice_ref, notes, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))
    `).run(
      id,
      data.name,
      data.start_date,
      data.end_date,
      data.status || 'planning',
      data.total_proposed_budget || 0,
      data.total_approved_budget || 0,
      data.total_approved_budget || 0,
      data.appropriation_act_ref || null,
      data.gazette_notice_ref || null,
      data.notes || null
    );

    CountyEventService.recordEvent({
      eventType: 'budget_allocated',
      actingUser: { id: user.id, fullName: user.full_name, role: user.role },
      summary: `Financial Year ${data.name} configured with approved budget of KES ${(data.total_approved_budget || 0).toLocaleString()}`,
      severity: 'info',
    });

    return this.getFinancialYear(data.name)!;
  }

  // =========================================================================
  // BUDGET ALLOCATIONS APIS & CALCULATIONS
  // =========================================================================

  static getAllocations(filters?: {
    financialYear?: string;
    docketId?: string;
    classification?: string;
    status?: string;
    search?: string;
  }): BudgetAllocationRecord[] {
    const db = getDb();
    const conditions: string[] = ['1=1'];
    const params: any[] = [];

    if (filters?.financialYear && filters.financialYear !== 'all') {
      conditions.push('a.financial_year = ?');
      params.push(filters.financialYear);
    }

    if (filters?.docketId && filters.docketId !== 'all') {
      conditions.push('a.docket_id = ?');
      params.push(filters.docketId);
    }

    if (filters?.classification && filters.classification !== 'all') {
      conditions.push('a.classification = ?');
      params.push(filters.classification);
    }

    if (filters?.status && filters.status !== 'all') {
      conditions.push('a.status = ?');
      params.push(filters.status);
    }

    if (filters?.search) {
      conditions.push('(a.vote_head_code LIKE ? OR a.vote_head_name LIKE ? OR a.allocation_ref LIKE ? OR a.programme_name LIKE ?)');
      const term = `%${filters.search}%`;
      params.push(term, term, term, term);
    }

    const rows = db.prepare(`
      SELECT
        a.*,
        d.name as docket_name,
        d.abbreviation as docket_abbreviation,
        p.title as project_title,
        COALESCE((
          SELECT SUM(e.amount)
          FROM expenditures e
          WHERE e.allocation_id = a.id AND e.status = 'posted'
        ), 0) as expenditure_posted,
        COALESCE((
          SELECT SUM(c.commitment_amount - c.liquidated_amount)
          FROM commitments c
          WHERE c.allocation_id = a.id AND c.status = 'active'
        ), 0) as commitments_total
      FROM budget_allocations a
      JOIN dockets d ON a.docket_id = d.id
      LEFT JOIN projects p ON a.project_id = p.id
      WHERE ${conditions.join(' AND ')}
      ORDER BY a.financial_year DESC, d.name ASC, a.vote_head_code ASC
    `).all(...params) as any[];

    // Compute available balance and absorption percentage safely
    return rows.map((r) => {
      const current = Number(r.current_amount) || 0;
      const posted = Number(r.expenditure_posted) || 0;
      const commitments = Number(r.commitments_total) || 0;
      const available = current - posted - commitments;
      const utilization = current > 0 ? (posted / current) * 100 : 0;

      return {
        ...r,
        current_amount: current,
        expenditure_posted: posted,
        commitments_total: commitments,
        available_balance: available,
        utilization_percentage: Number(utilization.toFixed(2)),
      };
    });
  }

  static getAllocationById(id: string): BudgetAllocationRecord | null {
    const list = this.getAllocations();
    return list.find((a) => a.id === id) || null;
  }

  static createAllocation(data: {
    financialYear: string;
    docketId: string;
    departmentId?: string;
    voteHeadCode: string;
    voteHeadName: string;
    programmeName: string;
    projectId?: string;
    classification: 'recurrent' | 'development';
    economicClassification?: string;
    fundingSource?: string;
    originalAmount: number;
    approvalRef?: string;
  }, user: UserSession): BudgetAllocationRecord {
    const db = getDb();

    if (!data.voteHeadCode || !data.voteHeadName || !data.docketId || !data.financialYear) {
      throw new Error('Vote head code, name, docket, and financial year are required.');
    }

    if (data.originalAmount < 0) {
      throw new Error('Budget allocation amount cannot be negative.');
    }

    // Check duplicate vote head for the same FY
    const existing = db.prepare(`
      SELECT id FROM budget_allocations
      WHERE financial_year = ? AND vote_head_code = ?
    `).get(data.financialYear, data.voteHeadCode.trim());

    if (existing) {
      throw new Error(`A budget allocation for vote head '${data.voteHeadCode}' already exists in financial year ${data.financialYear}.`);
    }

    const id = crypto.randomUUID();
    const count = (db.prepare('SELECT COUNT(*) as count FROM budget_allocations WHERE financial_year = ?').get(data.financialYear) as any).count;
    const ref = `EMC/FY${data.financialYear.slice(2, 4)}-${data.financialYear.slice(7, 9)}/${data.docketId.slice(0, 4).toUpperCase()}/${String(count + 1).padStart(3, '0')}`;

    db.prepare(`
      INSERT INTO budget_allocations (
        id, allocation_ref, financial_year, docket_id, department_id,
        vote_head_code, vote_head_name, programme_name, project_id,
        classification, economic_classification, funding_source,
        original_amount, approved_adjustments, current_amount, status,
        approval_ref, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 'approved', ?, ?, datetime('now'), datetime('now'))
    `).run(
      id,
      ref,
      data.financialYear,
      data.docketId,
      data.departmentId || null,
      data.voteHeadCode.trim(),
      data.voteHeadName.trim(),
      data.programmeName || 'General Administration',
      data.projectId || null,
      data.classification || 'development',
      data.economicClassification || 'Capital Development',
      data.fundingSource || 'Equitable Share',
      data.originalAmount,
      data.originalAmount,
      data.approvalRef || 'County Assembly Annual Appropriation Act',
      user.id
    );

    this.syncLegacyBudgets();

    CountyEventService.recordEvent({
      eventType: 'budget_allocated',
      actingUser: { id: user.id, fullName: user.full_name, role: user.role },
      docketId: data.docketId,
      relatedRecordId: id,
      relatedRecordType: 'budget_allocation',
      summary: `Budget allocated: ${data.voteHeadCode} (${data.voteHeadName}) - KES ${data.originalAmount.toLocaleString()} [${data.classification}]`,
      severity: 'info',
    });

    return this.getAllocationById(id)!;
  }

  // =========================================================================
  // BUDGET REVISIONS (SUPPLEMENTARY BUDGETS)
  // =========================================================================

  static getRevisions(allocationId?: string): BudgetRevisionRecord[] {
    const db = getDb();
    let sql = `
      SELECT r.*, a.vote_head_code, a.vote_head_name
      FROM budget_revisions r
      JOIN budget_allocations a ON r.allocation_id = a.id
    `;
    const params: any[] = [];
    if (allocationId) {
      sql += ' WHERE r.allocation_id = ?';
      params.push(allocationId);
    }
    sql += ' ORDER BY r.created_at DESC';

    return db.prepare(sql).all(...params) as unknown as BudgetRevisionRecord[];
  }

  static createRevision(data: {
    allocationId: string;
    revisionType: 'supplementary_budget' | 'virement' | 'reallocation' | 'reduction' | 'grant_adjustment';
    adjustmentAmount: number;
    justification: string;
    supplementaryVersion?: string;
    legalAuthorityRef?: string;
  }, user: UserSession): BudgetRevisionRecord {
    const db = getDb();
    const allocation = db.prepare('SELECT * FROM budget_allocations WHERE id = ?').get(data.allocationId) as any;
    if (!allocation) throw new Error('Budget allocation not found.');

    const previousAmount = Number(allocation.current_amount) || 0;
    const adjustment = Number(data.adjustmentAmount);

    if (adjustment === 0) {
      throw new Error('Adjustment amount must be non-zero.');
    }

    const newAmount = previousAmount + adjustment;
    if (newAmount < 0) {
      throw new Error(`Adjustment of KES ${adjustment.toLocaleString()} would cause allocation to become negative (KES ${newAmount.toLocaleString()}).`);
    }

    const id = crypto.randomUUID();
    const revCount = (db.prepare('SELECT COUNT(*) as count FROM budget_revisions').get() as any).count;
    const ref = `EMC/SUPP/${allocation.financialYear.replace('/', '-')}/${String(revCount + 1).padStart(3, '0')}`;

    db.prepare(`
      INSERT INTO budget_revisions (
        id, revision_ref, allocation_id, revision_type,
        previous_amount, adjustment_amount, new_amount,
        justification, supplementary_version, legal_authority_ref,
        status, requested_by_id, requested_by_name, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'submitted', ?, ?, datetime('now'), datetime('now'))
    `).run(
      id,
      ref,
      data.allocationId,
      data.revisionType,
      previousAmount,
      adjustment,
      newAmount,
      data.justification,
      data.supplementaryVersion || 'Supplementary I',
      data.legalAuthorityRef || 'County Assembly Supplementary Appropriation Act',
      user.id,
      user.full_name
    );

    CountyEventService.recordEvent({
      eventType: 'budget_revision_submitted',
      actingUser: { id: user.id, fullName: user.full_name, role: user.role },
      docketId: allocation.docket_id,
      relatedRecordId: id,
      relatedRecordType: 'budget_revision',
      summary: `Budget revision submitted for ${allocation.vote_head_code}: adjustment of KES ${adjustment.toLocaleString()} (${data.revisionType})`,
      severity: 'info',
    });

    return (db.prepare('SELECT * FROM budget_revisions WHERE id = ?').get(id) as unknown) as BudgetRevisionRecord;
  }

  static approveRevision(revisionId: string, user: UserSession): BudgetRevisionRecord {
    const db = getDb();
    const revision = db.prepare('SELECT * FROM budget_revisions WHERE id = ?').get(revisionId) as any;
    if (!revision) throw new Error('Budget revision not found.');

    if (revision.status === 'approved') {
      throw new Error('This revision is already approved.');
    }

    const allocation = db.prepare('SELECT * FROM budget_allocations WHERE id = ?').get(revision.allocation_id) as any;
    if (!allocation) throw new Error('Parent budget allocation not found.');

    // Update revision status
    db.prepare(`
      UPDATE budget_revisions SET
        status = 'approved',
        approved_by_id = ?,
        approved_by_name = ?,
        approved_at = datetime('now'),
        updated_at = datetime('now')
      WHERE id = ?
    `).run(user.id, user.full_name, revisionId);

    // Atomically adjust the budget allocation
    const newAdjustments = (allocation.approved_adjustments || 0) + revision.adjustment_amount;
    const newCurrent = allocation.original_amount + newAdjustments;

    db.prepare(`
      UPDATE budget_allocations SET
        approved_adjustments = ?,
        current_amount = ?,
        status = 'revised',
        updated_at = datetime('now')
      WHERE id = ?
    `).run(newAdjustments, newCurrent, revision.allocation_id);

    this.syncLegacyBudgets();

    CountyEventService.recordEvent({
      eventType: 'budget_allocated',
      actingUser: { id: user.id, fullName: user.full_name, role: user.role },
      docketId: allocation.docket_id,
      relatedRecordId: revision.allocation_id,
      relatedRecordType: 'budget_allocation',
      summary: `Budget revision approved for ${allocation.vote_head_code}: current allocation revised to KES ${newCurrent.toLocaleString()}`,
      severity: 'success',
    });

    return (db.prepare('SELECT * FROM budget_revisions WHERE id = ?').get(revisionId) as unknown) as BudgetRevisionRecord;
  }

  // =========================================================================
  // EXPENDITURE LEDGER APIS
  // =========================================================================

  static getExpenditures(filters?: {
    financialYear?: string;
    docketId?: string;
    status?: string;
    allocationId?: string;
    projectId?: string;
    search?: string;
  }): ExpenditureRecord[] {
    const db = getDb();
    const conditions: string[] = ['1=1'];
    const params: any[] = [];

    if (filters?.financialYear && filters.financialYear !== 'all') {
      conditions.push('e.financial_year = ?');
      params.push(filters.financialYear);
    }

    if (filters?.docketId && filters.docketId !== 'all') {
      conditions.push('e.docket_id = ?');
      params.push(filters.docketId);
    }

    if (filters?.status && filters.status !== 'all') {
      conditions.push('e.status = ?');
      params.push(filters.status);
    }

    if (filters?.allocationId) {
      conditions.push('e.allocation_id = ?');
      params.push(filters.allocationId);
    }

    if (filters?.projectId) {
      conditions.push('e.project_id = ?');
      params.push(filters.projectId);
    }

    if (filters?.search) {
      conditions.push('(e.expenditure_ref LIKE ? OR e.description LIKE ? OR e.supplier_name LIKE ? OR a.vote_head_code LIKE ?)');
      const term = `%${filters.search}%`;
      params.push(term, term, term, term);
    }

    return (db.prepare(`
      SELECT
        e.*,
        a.vote_head_code,
        a.vote_head_name,
        d.name as docket_name,
        p.title as project_title
      FROM expenditures e
      JOIN budget_allocations a ON e.allocation_id = a.id
      JOIN dockets d ON e.docket_id = d.id
      LEFT JOIN projects p ON e.project_id = p.id
      WHERE ${conditions.join(' AND ')}
      ORDER BY e.transaction_date DESC, e.created_at DESC
    `).all(...params) as unknown) as ExpenditureRecord[];
  }

  static recordExpenditure(data: {
    allocationId: string;
    projectId?: string;
    transactionDate: string;
    description: string;
    category: string;
    amount: number;
    supplierName?: string;
    supplierPinReg?: string;
    supportingDocRef?: string;
    externalSystemRef?: string;
  }, user: UserSession): ExpenditureRecord {
    const db = getDb();
    const allocation = db.prepare('SELECT * FROM budget_allocations WHERE id = ?').get(data.allocationId) as any;
    if (!allocation) throw new Error('Referenced budget allocation does not exist.');

    const amount = Number(data.amount);
    if (isNaN(amount) || amount <= 0) {
      throw new Error('Valid positive expenditure amount is required.');
    }

    // Check available balance
    const expRow = db.prepare(`
      SELECT COALESCE(SUM(amount), 0) as posted_sum
      FROM expenditures
      WHERE allocation_id = ? AND status = 'posted'
    `).get(data.allocationId) as { posted_sum: number };

    const postedSoFar = expRow?.posted_sum || 0;
    const balance = allocation.current_amount - postedSoFar;

    if (amount > balance) {
      // Allow submission but warn
    }

    const id = crypto.randomUUID();
    const count = (db.prepare('SELECT COUNT(*) as count FROM expenditures WHERE financial_year = ?').get(allocation.financialYear) as any).count;
    const ref = `EMC/VOUCH/${allocation.financialYear.slice(0, 4)}/${String(count + 1).padStart(4, '0')}`;

    db.prepare(`
      INSERT INTO expenditures (
        id, expenditure_ref, allocation_id, project_id, docket_id,
        financial_year, transaction_date, description, category,
        amount, currency, supplier_name, supplier_pin_reg,
        supporting_doc_ref, external_system_ref, status,
        recorded_by_id, recorded_by_name, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'KES', ?, ?, ?, ?, 'submitted', ?, ?, datetime('now'), datetime('now'))
    `).run(
      id,
      ref,
      data.allocationId,
      data.projectId || allocation.project_id || null,
      allocation.docket_id,
      allocation.financial_year,
      data.transactionDate || new Date().toISOString().slice(0, 10),
      data.description.trim(),
      data.category || 'Operational Expense',
      amount,
      data.supplierName || null,
      data.supplierPinReg || null,
      data.supportingDocRef || null,
      data.externalSystemRef || 'Submitted to Internal Audit',
      user.id,
      user.full_name
    );

    CountyEventService.recordEvent({
      eventType: 'expenditure_recorded',
      actingUser: { id: user.id, fullName: user.full_name, role: user.role },
      docketId: allocation.docket_id,
      relatedRecordId: id,
      relatedRecordType: 'expenditure',
      summary: `Expenditure voucher ${ref} submitted: KES ${amount.toLocaleString()} against vote head ${allocation.vote_head_code} - ${data.description}`,
      severity: 'info',
    });

    return (db.prepare('SELECT * FROM expenditures WHERE id = ?').get(id) as unknown) as ExpenditureRecord;
  }

  static reviewExpenditure(id: string, user: UserSession): ExpenditureRecord {
    const db = getDb();
    db.prepare(`
      UPDATE expenditures SET
        status = 'under_review',
        reviewed_by_id = ?,
        reviewed_by_name = ?,
        updated_at = datetime('now')
      WHERE id = ?
    `).run(user.id, user.full_name, id);

    return (db.prepare('SELECT * FROM expenditures WHERE id = ?').get(id) as unknown) as ExpenditureRecord;
  }

  static approveExpenditure(id: string, user: UserSession): ExpenditureRecord {
    const db = getDb();
    db.prepare(`
      UPDATE expenditures SET
        status = 'approved',
        approved_by_id = ?,
        approved_by_name = ?,
        updated_at = datetime('now')
      WHERE id = ?
    `).run(user.id, user.full_name, id);

    return (db.prepare('SELECT * FROM expenditures WHERE id = ?').get(id) as unknown) as ExpenditureRecord;
  }

  /**
   * Post expenditure into actual ledger: Updates project expenditure to date and synchronizes legacy budgets
   */
  static postExpenditure(id: string, user: UserSession, externalRef?: string): ExpenditureRecord {
    const db = getDb();
    const exp = db.prepare('SELECT * FROM expenditures WHERE id = ?').get(id) as any;
    if (!exp) throw new Error('Expenditure record not found.');

    db.prepare(`
      UPDATE expenditures SET
        status = 'posted',
        external_system_ref = COALESCE(?, external_system_ref),
        updated_at = datetime('now')
      WHERE id = ?
    `).run(externalRef || 'IFMIS Verified / Posted to Ledger', id);

    // Update project expenditure_to_date if linked
    if (exp.project_id) {
      db.prepare(`
        UPDATE projects SET
          expenditure_to_date = (
            SELECT COALESCE(SUM(amount), 0)
            FROM expenditures
            WHERE project_id = ? AND status = 'posted'
          ),
          updated_at = datetime('now')
        WHERE id = ?
      `).run(exp.project_id, exp.project_id);
    }

    this.syncLegacyBudgets();

    CountyEventService.recordEvent({
      eventType: 'expenditure_recorded',
      actingUser: { id: user.id, fullName: user.full_name, role: user.role },
      docketId: exp.docket_id,
      relatedRecordId: id,
      relatedRecordType: 'expenditure',
      summary: `Payment posted: Voucher ${exp.expenditure_ref} of KES ${exp.amount.toLocaleString()} posted to official ledger (${exp.description})`,
      severity: 'success',
    });

    return (db.prepare('SELECT * FROM expenditures WHERE id = ?').get(id) as unknown) as ExpenditureRecord;
  }

  /**
   * Reversal of posted expenditure: Never delete, create auditable reversal
   */
  static reverseExpenditure(id: string, user: UserSession, reason: string): ExpenditureRecord {
    const db = getDb();
    const exp = db.prepare('SELECT * FROM expenditures WHERE id = ?').get(id) as any;
    if (!exp) throw new Error('Expenditure record not found.');

    if (exp.status === 'reversed') {
      throw new Error('This expenditure is already reversed.');
    }

    const reversalRef = `REV-${exp.expenditure_ref}`;

    db.prepare(`
      UPDATE expenditures SET
        status = 'reversed',
        reversal_ref = ?,
        reversal_reason = ?,
        reversed_by = ?,
        reversed_at = datetime('now'),
        updated_at = datetime('now')
      WHERE id = ?
    `).run(reversalRef, reason, user.full_name, id);

    // Recalculate project expenditure if linked
    if (exp.project_id) {
      db.prepare(`
        UPDATE projects SET
          expenditure_to_date = (
            SELECT COALESCE(SUM(amount), 0)
            FROM expenditures
            WHERE project_id = ? AND status = 'posted'
          ),
          updated_at = datetime('now')
        WHERE id = ?
      `).run(exp.project_id, exp.project_id);
    }

    this.syncLegacyBudgets();

    CountyEventService.recordEvent({
      eventType: 'expenditure_recorded',
      actingUser: { id: user.id, fullName: user.full_name, role: user.role },
      docketId: exp.docket_id,
      relatedRecordId: id,
      relatedRecordType: 'expenditure',
      summary: `AUDIT REVERSAL: Voucher ${exp.expenditure_ref} reversed (KES ${exp.amount.toLocaleString()}). Reason: ${reason}`,
      severity: 'warning',
    });

    return (db.prepare('SELECT * FROM expenditures WHERE id = ?').get(id) as unknown) as ExpenditureRecord;
  }

  // =========================================================================
  // PROCUREMENT MANAGEMENT APIS
  // =========================================================================

  static getProcurementPlans(filters?: {
    financialYear?: string;
    docketId?: string;
    status?: string;
    category?: string;
    agpoTarget?: string;
  }): ProcurementPlanRecord[] {
    const db = getDb();
    const conditions: string[] = ['1=1'];
    const params: any[] = [];

    if (filters?.financialYear && filters.financialYear !== 'all') {
      conditions.push('p.financial_year = ?');
      params.push(filters.financialYear);
    }

    if (filters?.docketId && filters.docketId !== 'all') {
      conditions.push('p.docket_id = ?');
      params.push(filters.docketId);
    }

    if (filters?.status && filters.status !== 'all') {
      conditions.push('p.status = ?');
      params.push(filters.status);
    }

    if (filters?.category && filters.category !== 'all') {
      conditions.push('p.category = ?');
      params.push(filters.category);
    }

    if (filters?.agpoTarget && filters.agpoTarget !== 'all') {
      conditions.push('p.agpo_target = ?');
      params.push(filters.agpoTarget);
    }

    return (db.prepare(`
      SELECT
        p.*,
        d.name as docket_name,
        prj.title as project_title,
        a.vote_head_code
      FROM procurement_plans p
      JOIN dockets d ON p.docket_id = d.id
      LEFT JOIN projects prj ON p.project_id = prj.id
      LEFT JOIN budget_allocations a ON p.allocation_id = a.id
      WHERE ${conditions.join(' AND ')}
      ORDER BY p.financial_year DESC, p.created_at DESC
    `).all(...params) as unknown) as ProcurementPlanRecord[];
  }

  static createProcurementPlan(data: {
    financialYear: string;
    procuringDepartment: string;
    docketId: string;
    projectId?: string;
    allocationId?: string;
    title: string;
    description?: string;
    category: 'Works' | 'Goods' | 'Non-Consultancy Services' | 'Consultancy Services';
    procurementMethod: string;
    estimatedBudget: number;
    agpoTarget?: 'Open' | 'Youth' | 'Women' | 'PWD';
    tenderReference?: string;
    plannedStartDate?: string;
    plannedEndDate?: string;
    responsibleOfficer: string;
  }, user: UserSession): ProcurementPlanRecord {
    const db = getDb();
    const id = crypto.randomUUID();
    const count = (db.prepare('SELECT COUNT(*) as count FROM procurement_plans WHERE financial_year = ?').get(data.financialYear) as any).count;
    const ref = `EMC/PROC/${data.financialYear.replace('/', '-')}/${String(count + 1).padStart(3, '0')}`;

    db.prepare(`
      INSERT INTO procurement_plans (
        id, procurement_ref, financial_year, procuring_department,
        docket_id, project_id, allocation_id, title, description,
        category, procurement_method, estimated_budget, agpo_target,
        tender_reference, planned_start_date, planned_end_date, status,
        responsible_officer, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'planned', ?, ?, datetime('now'), datetime('now'))
    `).run(
      id,
      ref,
      data.financialYear,
      data.procuringDepartment,
      data.docketId,
      data.projectId || null,
      data.allocationId || null,
      data.title.trim(),
      data.description || null,
      data.category,
      data.procurementMethod,
      data.estimatedBudget,
      data.agpoTarget || 'Open',
      data.tenderReference || null,
      data.plannedStartDate || null,
      data.plannedEndDate || null,
      data.responsibleOfficer,
      user.id
    );

    CountyEventService.recordEvent({
      eventType: 'project_updated',
      actingUser: { id: user.id, fullName: user.full_name, role: user.role },
      docketId: data.docketId,
      relatedRecordId: id,
      relatedRecordType: 'procurement_plan',
      summary: `Procurement plan item recorded: ${data.title} (Est. Budget KES ${data.estimatedBudget.toLocaleString()})`,
      severity: 'info',
    });

    return (db.prepare('SELECT * FROM procurement_plans WHERE id = ?').get(id) as unknown) as ProcurementPlanRecord;
  }

  static updateProcurementStatus(id: string, newStatus: string, user: UserSession): ProcurementPlanRecord {
    const db = getDb();
    const item = db.prepare('SELECT * FROM procurement_plans WHERE id = ?').get(id) as any;
    if (!item) throw new Error('Procurement record not found.');

    db.prepare(`
      UPDATE procurement_plans SET
        status = ?,
        updated_at = datetime('now')
      WHERE id = ?
    `).run(newStatus, id);

    CountyEventService.recordEvent({
      eventType: 'project_updated',
      actingUser: { id: user.id, fullName: user.full_name, role: user.role },
      docketId: item.docket_id,
      relatedRecordId: id,
      relatedRecordType: 'procurement_plan',
      summary: `Procurement lifecycle update: "${item.title}" advanced to status [${newStatus}]`,
      severity: 'info',
    });

    return (db.prepare('SELECT * FROM procurement_plans WHERE id = ?').get(id) as unknown) as ProcurementPlanRecord;
  }

  // =========================================================================
  // CONTRACTS & MILESTONES APIS
  // =========================================================================

  static getContracts(filters?: {
    docketId?: string;
    status?: string;
    projectId?: string;
  }): ContractRecord[] {
    const db = getDb();
    const conditions: string[] = ['1=1'];
    const params: any[] = [];

    if (filters?.docketId && filters.docketId !== 'all') {
      conditions.push('c.docket_id = ?');
      params.push(filters.docketId);
    }

    if (filters?.status && filters.status !== 'all') {
      conditions.push('c.status = ?');
      params.push(filters.status);
    }

    if (filters?.projectId) {
      conditions.push('c.project_id = ?');
      params.push(filters.projectId);
    }

    const contracts = (db.prepare(`
      SELECT
        c.*,
        d.name as docket_name,
        p.title as project_title
      FROM contracts c
      JOIN dockets d ON c.docket_id = d.id
      LEFT JOIN projects p ON c.project_id = p.id
      WHERE ${conditions.join(' AND ')}
      ORDER BY c.created_at DESC
    `).all(...params) as unknown) as ContractRecord[];

    // Fetch milestones and variations for each contract
    for (const c of contracts) {
      c.milestones = db.prepare(`
        SELECT * FROM contract_milestones
        WHERE contract_id = ?
        ORDER BY due_date ASC
      `).all(c.id) as unknown as ContractMilestoneRecord[];

      c.variations = db.prepare(`
        SELECT * FROM contract_variations
        WHERE contract_id = ?
        ORDER BY variation_number ASC
      `).all(c.id) as unknown as ContractVariationRecord[];
    }

    return contracts;
  }

  static getContractById(id: string): ContractRecord | null {
    const list = this.getContracts();
    return list.find((c) => c.id === id) || null;
  }

  static recordContractVariation(data: {
    contractId: string;
    variationAmount: number;
    justification: string;
    approvalRef: string;
  }, user: UserSession): ContractRecord {
    const db = getDb();
    const contract = db.prepare('SELECT * FROM contracts WHERE id = ?').get(data.contractId) as any;
    if (!contract) throw new Error('Contract not found.');

    const variationAmount = Number(data.variationAmount);
    const prevAmount = Number(contract.contract_amount);
    const newAmount = prevAmount + variationAmount;

    const varCount = (db.prepare('SELECT COUNT(*) as count FROM contract_variations WHERE contract_id = ?').get(data.contractId) as any).count;
    const variationNumber = varCount + 1;
    const varRef = `${contract.contract_ref}/VAR-${variationNumber}`;
    const varId = crypto.randomUUID();

    db.prepare(`
      INSERT INTO contract_variations (
        id, contract_id, variation_number, variation_ref,
        previous_amount, variation_amount, new_contract_amount,
        justification, approval_ref, approved_by_id, approved_by_name,
        approved_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))
    `).run(
      varId,
      data.contractId,
      variationNumber,
      varRef,
      prevAmount,
      variationAmount,
      newAmount,
      data.justification,
      data.approvalRef,
      user.id,
      user.full_name
    );

    // Update contract total and variations_total
    const newVariationsTotal = (contract.variations_total || 0) + variationAmount;
    db.prepare(`
      UPDATE contracts SET
        contract_amount = ?,
        variations_total = ?,
        updated_at = datetime('now')
      WHERE id = ?
    `).run(newAmount, newVariationsTotal, data.contractId);

    CountyEventService.recordEvent({
      eventType: 'project_updated',
      actingUser: { id: user.id, fullName: user.full_name, role: user.role },
      docketId: contract.docket_id,
      relatedRecordId: data.contractId,
      relatedRecordType: 'contract',
      summary: `Contract variation authorized: "${contract.contract_title}" sum adjusted by KES ${variationAmount.toLocaleString()} to KES ${newAmount.toLocaleString()}`,
      severity: 'warning',
    });

    return this.getContractById(data.contractId)!;
  }

  // =========================================================================
  // GOVERNOR'S EXECUTIVE FINANCE METRICS & INTELLIGENCE
  // =========================================================================

  static getFinanceExecutiveMetrics(financialYear?: string, docketId?: string): {
    financialYear: string;
    totalApprovedBudget: number;
    recordedExpenditure: number;
    availableBalance: number;
    overallAbsorptionRate: number;
    totalCommitments: number;
    recurrentBudget: number;
    recurrentExpenditure: number;
    developmentBudget: number;
    developmentExpenditure: number;
    docketBreakdown: Array<{
      docket_id: string;
      docket_name: string;
      docket_abbreviation: string;
      approved_budget: number;
      expenditure: number;
      commitments: number;
      available: number;
      absorption_rate: number;
    }>;
    procurementPipeline: {
      planned: number;
      in_tender: number;
      evaluation_award: number;
      contract_signed: number;
      completed: number;
      total: number;
    };
    delayedMilestonesCount: number;
    pendingRevisionsCount: number;
    pendingExpendituresCount: number;
    financialAlerts: Array<{
      id: string;
      severity: 'warning' | 'critical' | 'info';
      title: string;
      description: string;
      docketId?: string;
    }>;
  } {
    const db = getDb();
    const fy = financialYear && financialYear !== 'all' ? financialYear : '2024/2025';

    const conditions: string[] = ['a.financial_year = ?'];
    const params: any[] = [fy];

    if (docketId && docketId !== 'all') {
      conditions.push('a.docket_id = ?');
      params.push(docketId);
    }

    const whereClause = conditions.join(' AND ');

    // 1. Core financial aggregations
    const totals = db.prepare(`
      SELECT
        COALESCE(SUM(a.current_amount), 0) as total_approved,
        COALESCE(SUM(CASE WHEN a.classification = 'recurrent' THEN a.current_amount ELSE 0 END), 0) as recurrent_approved,
        COALESCE(SUM(CASE WHEN a.classification = 'development' THEN a.current_amount ELSE 0 END), 0) as dev_approved
      FROM budget_allocations a
      WHERE ${whereClause}
    `).get(...params) as any;

    // Eligible posted expenditure
    const expTotals = db.prepare(`
      SELECT
        COALESCE(SUM(e.amount), 0) as total_posted,
        COALESCE(SUM(CASE WHEN a.classification = 'recurrent' THEN e.amount ELSE 0 END), 0) as recurrent_posted,
        COALESCE(SUM(CASE WHEN a.classification = 'development' THEN e.amount ELSE 0 END), 0) as dev_posted
      FROM expenditures e
      JOIN budget_allocations a ON e.allocation_id = a.id
      WHERE e.financial_year = ? AND e.status = 'posted'
      ${docketId && docketId !== 'all' ? 'AND e.docket_id = ?' : ''}
    `).get(...(docketId && docketId !== 'all' ? [fy, docketId] : [fy])) as any;

    // Active commitments
    const commTotals = db.prepare(`
      SELECT COALESCE(SUM(c.commitment_amount - c.liquidated_amount), 0) as active_commitments
      FROM commitments c
      WHERE c.financial_year = ? AND c.status = 'active'
      ${docketId && docketId !== 'all' ? 'AND c.docket_id = ?' : ''}
    `).get(...(docketId && docketId !== 'all' ? [fy, docketId] : [fy])) as any;

    const totalApproved = totals?.total_approved || 0;
    const totalExpenditure = expTotals?.total_posted || 0;
    const totalCommitments = commTotals?.active_commitments || 0;
    const availableBalance = totalApproved - totalExpenditure - totalCommitments;
    const overallAbsorption = totalApproved > 0 ? Number(((totalExpenditure / totalApproved) * 100).toFixed(1)) : 0;

    // 2. Docket Breakdown
    const dockets = db.prepare('SELECT id, name, abbreviation FROM dockets WHERE status = \'active\' ORDER BY name ASC').all() as any[];
    const docketBreakdown = dockets.map((d) => {
      const dTotals = db.prepare(`
        SELECT COALESCE(SUM(current_amount), 0) as approved
        FROM budget_allocations
        WHERE financial_year = ? AND docket_id = ?
      `).get(fy, d.id) as any;

      const dExp = db.prepare(`
        SELECT COALESCE(SUM(amount), 0) as posted
        FROM expenditures
        WHERE financial_year = ? AND docket_id = ? AND status = 'posted'
      `).get(fy, d.id) as any;

      const dComm = db.prepare(`
        SELECT COALESCE(SUM(commitment_amount - liquidated_amount), 0) as comm
        FROM commitments
        WHERE financial_year = ? AND docket_id = ? AND status = 'active'
      `).get(fy, d.id) as any;

      const app = dTotals?.approved || 0;
      const exp = dExp?.posted || 0;
      const com = dComm?.comm || 0;
      const avail = app - exp - com;
      const absRate = app > 0 ? Number(((exp / app) * 100).toFixed(1)) : 0;

      return {
        docket_id: d.id,
        docket_name: d.name,
        docket_abbreviation: d.abbreviation,
        approved_budget: app,
        expenditure: exp,
        commitments: com,
        available: avail,
        absorption_rate: absRate,
      };
    });

    // 3. Procurement Pipeline
    const procRows = db.prepare(`
      SELECT status, COUNT(*) as count
      FROM procurement_plans
      WHERE financial_year = ?
      ${docketId && docketId !== 'all' ? 'AND docket_id = ?' : ''}
      GROUP BY status
    `).all(...(docketId && docketId !== 'all' ? [fy, docketId] : [fy])) as any[];

    const procMap: Record<string, number> = {};
    for (const r of procRows) {
      procMap[r.status] = r.count;
    }

    const procurementPipeline = {
      planned: (procMap['planned'] || 0) + (procMap['submitted'] || 0),
      in_tender: (procMap['approved'] || 0) + (procMap['tender_published'] || 0),
      evaluation_award: (procMap['evaluation'] || 0) + (procMap['award_pending'] || 0) + (procMap['awarded'] || 0),
      contract_signed: (procMap['contract_signed'] || 0) + (procMap['in_progress'] || 0),
      completed: procMap['completed'] || 0,
      total: Object.values(procMap).reduce((a, b) => a + b, 0),
    };

    // 4. Overdue milestones
    const overdueRow = db.prepare(`
      SELECT COUNT(*) as count
      FROM contract_milestones cm
      JOIN contracts c ON cm.contract_id = c.id
      WHERE cm.status IN ('pending', 'in_progress')
        AND cm.due_date < date('now')
        ${docketId && docketId !== 'all' ? 'AND c.docket_id = ?' : ''}
    `).get(...(docketId && docketId !== 'all' ? [docketId] : [])) as any;

    // 5. Approvals in queue
    const pendingRevs = (db.prepare('SELECT COUNT(*) as count FROM budget_revisions WHERE status = \'submitted\'').get() as any).count;
    const pendingExps = (db.prepare('SELECT COUNT(*) as count FROM expenditures WHERE status IN (\'submitted\', \'under_review\')').get() as any).count;

    // 6. Intelligent financial alerts
    const financialAlerts: Array<{ id: string; severity: 'warning' | 'critical' | 'info'; title: string; description: string; docketId?: string }> = [];

    for (const d of docketBreakdown) {
      if (d.approved_budget > 50000000 && d.absorption_rate < 25) {
        financialAlerts.push({
          id: `alert-low-abs-${d.docket_id}`,
          severity: 'warning',
          title: `Low Absorption Warning: ${d.docket_abbreviation}`,
          description: `${d.docket_name} has an absorption rate of only ${d.absorption_rate}% against KES ${(d.approved_budget / 1000000).toFixed(1)}M allocation.`,
          docketId: d.docket_id,
        });
      }
      if (d.available < 0) {
        financialAlerts.push({
          id: `alert-deficit-${d.docket_id}`,
          severity: 'critical',
          title: `Commitment Exceeds Allocation: ${d.docket_abbreviation}`,
          description: `Total commitments and expenditures exceed approved budget by KES ${Math.abs(d.available).toLocaleString()}. Supplementary reallocation required.`,
          docketId: d.docket_id,
        });
      }
    }

    if (pendingRevs > 0) {
      financialAlerts.push({
        id: 'alert-pending-supp',
        severity: 'info',
        title: `${pendingRevs} Supplementary Budget Revisions Awaiting Executive Assent`,
        description: 'Review and approve pending supplementary reallocations in the Financial Approvals queue.',
      });
    }

    return {
      financialYear: fy,
      totalApprovedBudget: totalApproved,
      recordedExpenditure: totalExpenditure,
      availableBalance: Math.max(0, availableBalance),
      overallAbsorptionRate: overallAbsorption,
      totalCommitments,
      recurrentBudget: totals?.recurrent_approved || 0,
      recurrentExpenditure: expTotals?.recurrent_posted || 0,
      developmentBudget: totals?.dev_approved || 0,
      developmentExpenditure: expTotals?.dev_posted || 0,
      docketBreakdown,
      procurementPipeline,
      delayedMilestonesCount: overdueRow?.count || 0,
      pendingRevisionsCount: pendingRevs,
      pendingExpendituresCount: pendingExps,
      financialAlerts,
    };
  }

  // =========================================================================
  // ENTERPRISE SUPPLIERS, CONTRACTS, MILESTONES & PAYMENT CERTIFICATES
  // =========================================================================

  static getSuppliers(filters?: { status?: string; category?: string; search?: string }) {
    const db = getDb();
    const conditions: string[] = ['1=1'];
    const params: any[] = [];
    if (filters?.status && filters.status !== 'all') {
      conditions.push('status = ?');
      params.push(filters.status);
    }
    if (filters?.category && filters.category !== 'all') {
      conditions.push('category = ?');
      params.push(filters.category);
    }
    if (filters?.search && filters.search.trim()) {
      conditions.push('(company_name LIKE ? OR kra_pin LIKE ? OR supplier_ref LIKE ?)');
      const term = `%${filters.search.trim()}%`;
      params.push(term, term, term);
    }
    return db.prepare(`SELECT *, supplier_ref as supplier_code FROM suppliers WHERE ${conditions.join(' AND ')} ORDER BY company_name ASC`).all(...params);
  }

  static createSupplier(data: {
    companyName: string;
    kraPin: string;
    businessRegNo?: string;
    category?: string;
    agpoCategory?: string;
    bankName?: string;
    bankBranch?: string;
    contactPerson?: string;
    phone?: string;
    email?: string;
    taxComplianceExpiry?: string;
  }, user: UserSession) {
    const db = getDb();
    const cleanPin = data.kraPin?.trim().toUpperCase();
    const cleanName = data.companyName?.trim();
    if (!cleanName || !cleanPin) {
      throw new Error('Company name and KRA PIN are required.');
    }

    const dupPin = db.prepare('SELECT id FROM suppliers WHERE UPPER(kra_pin) = ?').get(cleanPin);
    if (dupPin) {
      throw new Error(`Duplicate supplier blocked: A supplier with KRA PIN '${cleanPin}' is already registered.`);
    }

    if (data.businessRegNo && data.businessRegNo.trim()) {
      const dupReg = db.prepare('SELECT id FROM suppliers WHERE LOWER(business_reg_no) = LOWER(?)').get(data.businessRegNo.trim());
      if (dupReg) {
        throw new Error(`Duplicate supplier blocked: Business registration '${data.businessRegNo.trim()}' already exists.`);
      }
    }

    const id = `sup-${crypto.randomUUID().slice(0, 8)}`;
    const count = (db.prepare('SELECT COUNT(*) as c FROM suppliers').get() as any).c + 1;
    const supplierRef = `EMC/SUP/${new Date().getFullYear()}/${String(count).padStart(4, '0')}`;

    db.prepare(`
      INSERT INTO suppliers (
        id, supplier_ref, company_name, kra_pin, business_reg_no, category, agpo_category,
        bank_name, bank_branch, contact_person, phone, email, tax_compliance_expiry,
        status, performance_score, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', 0, ?)
    `).run(
      id,
      supplierRef,
      cleanName,
      cleanPin,
      data.businessRegNo?.trim() || null,
      data.category || 'Civil Works',
      data.agpoCategory || 'Open',
      data.bankName || null,
      data.bankBranch || null,
      data.contactPerson || null,
      data.phone || null,
      data.email || null,
      data.taxComplianceExpiry || null,
      user.id
    );

    return db.prepare('SELECT *, supplier_ref as supplier_code FROM suppliers WHERE id = ?').get(id);
  }

  static updateSupplierStatus(id: string, status: 'active' | 'suspended' | 'blacklisted') {
    const db = getDb();
    const sup = db.prepare('SELECT * FROM suppliers WHERE id = ?').get(id);
    if (!sup) throw new Error('Supplier not found.');
    db.prepare(`UPDATE suppliers SET status = ?, updated_at = datetime('now') WHERE id = ?`).run(status, id);
    return db.prepare('SELECT *, supplier_ref as supplier_code FROM suppliers WHERE id = ?').get(id);
  }

  static createContract(data: {
    procurementId?: string;
    projectId?: string;
    docketId: string;
    supplierId?: string;
    contractTitle: string;
    contractorName?: string;
    contractorPin?: string;
    contractorBank?: string;
    contractAmount: number;
    startDate: string;
    expectedCompletionDate: string;
    performanceBondRef?: string;
    retentionPercentage?: number;
    signedDate?: string;
    milestones?: Array<{ milestoneName: string; deliverableDescription?: string; weightPercentage?: number; targetAmount?: number; dueDate: string }>;
  }, user: UserSession): ContractRecord {
    const db = getDb();
    if (!data.docketId || !data.contractTitle || !data.startDate || !data.expectedCompletionDate) {
      throw new Error('Docket, contract title, start date, and expected completion date are required.');
    }

    const amount = Number(data.contractAmount);
    if (isNaN(amount) || amount <= 0) {
      throw new Error('Contract amount must be a positive figure.');
    }

    let supplierName = data.contractorName?.trim() || '';
    let supplierPin = data.contractorPin?.trim() || null;
    let supplierBank = data.contractorBank?.trim() || null;

    if (data.supplierId) {
      const sup = db.prepare('SELECT * FROM suppliers WHERE id = ?').get(data.supplierId) as any;
      if (!sup) throw new Error('Selected supplier does not exist.');
      if (sup.status !== 'active') throw new Error(`Supplier '${sup.company_name}' is currently ${sup.status} and cannot be awarded contracts.`);
      supplierName = sup.company_name;
      supplierPin = sup.kra_pin;
      supplierBank = sup.bank_name || supplierBank;
    }

    if (!supplierName) {
      throw new Error('Contractor name or registered supplier selection is required.');
    }

    const id = `ctr-${crypto.randomUUID().slice(0, 8)}`;
    const count = (db.prepare('SELECT COUNT(*) as c FROM contracts').get() as any).c + 1;
    const contractRef = `EMC/CTR/${new Date().getFullYear()}/${String(count).padStart(4, '0')}`;

    db.prepare(`
      INSERT INTO contracts (
        id, contract_ref, procurement_id, project_id, docket_id, supplier_id,
        contract_title, contractor_name, contractor_pin, contractor_bank,
        contract_amount, original_amount, variations_total, start_date,
        expected_completion_date, performance_bond_ref, status, retention_percentage,
        signed_date, signed_by_county, signed_by_contractor, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, 'active', ?, ?, ?, ?, ?)
    `).run(
      id,
      contractRef,
      data.procurementId || null,
      data.projectId || null,
      data.docketId,
      data.supplierId || null,
      data.contractTitle.trim(),
      supplierName,
      supplierPin,
      supplierBank,
      amount,
      amount,
      data.startDate,
      data.expectedCompletionDate,
      data.performanceBondRef || null,
      data.retentionPercentage !== undefined ? Number(data.retentionPercentage) : 5.0,
      data.signedDate || data.startDate,
      user.full_name,
      supplierName,
      user.id
    );

    if (Array.isArray(data.milestones)) {
      const stmtM = db.prepare(`
        INSERT INTO contract_milestones (
          id, contract_id, milestone_name, deliverable_description,
          weight_percentage, target_amount, due_date, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')
      `);
      for (const m of data.milestones) {
        if (m.milestoneName && m.dueDate) {
          stmtM.run(
            `cm-${crypto.randomUUID().slice(0, 8)}`,
            id,
            m.milestoneName.trim(),
            m.deliverableDescription || null,
            Number(m.weightPercentage) || 0,
            Number(m.targetAmount) || 0,
            m.dueDate
          );
        }
      }
    }

    if (data.procurementId) {
      db.prepare(`UPDATE procurement_plans SET status = 'contract_signed', updated_at = datetime('now') WHERE id = ?`).run(data.procurementId);
    }

    CountyEventService.recordEvent({
      eventType: 'project_updated',
      actingUser: { id: user.id, fullName: user.full_name, role: user.role },
      docketId: data.docketId,
      relatedRecordId: id,
      relatedRecordType: 'contract',
      summary: `Contract ${contractRef} signed with ${supplierName}: "${data.contractTitle}" (KES ${amount.toLocaleString()})`,
      severity: 'info',
    });

    return this.getContractById(id)!;
  }

  static addContractMilestone(contractId: string, data: {
    milestoneName: string;
    deliverableDescription?: string;
    weightPercentage?: number;
    targetAmount?: number;
    dueDate: string;
  }) {
    const db = getDb();
    const contract = db.prepare('SELECT id FROM contracts WHERE id = ?').get(contractId);
    if (!contract) throw new Error('Contract not found.');
    if (!data.milestoneName || !data.dueDate) throw new Error('Milestone name and due date are required.');

    const id = `cm-${crypto.randomUUID().slice(0, 8)}`;
    db.prepare(`
      INSERT INTO contract_milestones (
        id, contract_id, milestone_name, deliverable_description,
        weight_percentage, target_amount, due_date, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')
    `).run(
      id,
      contractId,
      data.milestoneName.trim(),
      data.deliverableDescription || null,
      Number(data.weightPercentage) || 0,
      Number(data.targetAmount) || 0,
      data.dueDate
    );
    return db.prepare('SELECT * FROM contract_milestones WHERE id = ?').get(id);
  }

  static updateContractMilestoneStatus(contractId: string, milestoneId: string, status: string, certRef?: string) {
    const db = getDb();
    const m = db.prepare('SELECT * FROM contract_milestones WHERE id = ? AND contract_id = ?').get(milestoneId, contractId) as any;
    if (!m) throw new Error('Contract milestone not found.');
    const completedAt = ['verified', 'certified_for_payment', 'paid'].includes(status) ? new Date().toISOString().split('T')[0] : m.completion_date;
    db.prepare(`
      UPDATE contract_milestones
      SET status = ?, completion_date = ?, inspection_cert_ref = COALESCE(?, inspection_cert_ref)
      WHERE id = ?
    `).run(status, completedAt, certRef || null, milestoneId);
    return db.prepare('SELECT * FROM contract_milestones WHERE id = ?').get(milestoneId);
  }

  static getPaymentCertificates(contractId?: string) {
    const db = getDb();
    let sql = `
      SELECT cpc.*, COALESCE(cpc.cert_ref, CAST(cpc.cert_number AS TEXT)) as cert_number,
             c.contract_ref, c.contract_title, c.contractor_name, c.docket_id,
             cm.milestone_name
      FROM contract_payment_certificates cpc
      JOIN contracts c ON cpc.contract_id = c.id
      LEFT JOIN contract_milestones cm ON cpc.milestone_id = cm.id
    `;
    const params: any[] = [];
    if (contractId) {
      sql += ' WHERE cpc.contract_id = ?';
      params.push(contractId);
    }
    sql += ' ORDER BY cpc.created_at DESC';
    return db.prepare(sql).all(...params);
  }

  static submitPaymentCertificate(contractId: string, data: {
    milestoneId?: string;
    grossAmount: number;
    workVerifiedBy?: string;
    approvalNotes?: string;
  }, user: UserSession) {
    const db = getDb();
    const contract = db.prepare('SELECT * FROM contracts WHERE id = ?').get(contractId) as any;
    if (!contract) throw new Error('Contract not found.');

    const gross = Number(data.grossAmount);
    if (isNaN(gross) || gross <= 0) throw new Error('Gross certificate amount must be positive.');

    const retentionRate = Number(contract.retention_percentage ?? 5) / 100;
    const retentionDeducted = Math.round(gross * retentionRate);
    const netPayable = Math.max(0, gross - retentionDeducted);

    const existingCount = (db.prepare('SELECT COUNT(*) as c FROM contract_payment_certificates WHERE contract_id = ?').get(contractId) as any).c;
    const certNumber = existingCount + 1;
    const id = `cpc-${crypto.randomUUID().slice(0, 8)}`;
    const certRef = `${contract.contract_ref}/IPC-${String(certNumber).padStart(2, '0')}`;

    db.prepare(`
      INSERT INTO contract_payment_certificates (
        id, cert_ref, contract_id, milestone_id, cert_number,
        gross_amount, retention_deducted, net_payable, work_verified_by,
        status, submitted_by_id, submitted_by_name, approval_notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'submitted', ?, ?, ?)
    `).run(
      id,
      certRef,
      contractId,
      data.milestoneId || null,
      certNumber,
      gross,
      retentionDeducted,
      netPayable,
      data.workVerifiedBy || user.full_name,
      user.id,
      user.full_name,
      data.approvalNotes || null
    );

    return db.prepare('SELECT * FROM contract_payment_certificates WHERE id = ?').get(id);
  }

  static updatePaymentCertificateStatus(certId: string, status: 'verified' | 'approved' | 'paid' | 'rejected', notes: string, user: UserSession) {
    const db = getDb();
    const cert = db.prepare('SELECT * FROM contract_payment_certificates WHERE id = ?').get(certId) as any;
    if (!cert) throw new Error('Payment certificate not found.');

    // Anti-fraud / Segregation of duties: submitter cannot verify or approve own certificate
    if (['verified', 'approved', 'paid'].includes(status) && cert.submitted_by_id === user.id && user.role !== 'sys_admin' && user.role !== 'governor') {
      throw new Error('Segregation of duties violation: Officer who submitted an IPC cannot verify or approve it.');
    }

    db.prepare(`
      UPDATE contract_payment_certificates
      SET status = ?,
          approved_by_id = CASE WHEN ? IN ('approved', 'paid') THEN ? ELSE approved_by_id END,
          approved_by_name = CASE WHEN ? IN ('approved', 'paid') THEN ? ELSE approved_by_name END,
          approval_notes = COALESCE(?, approval_notes),
          updated_at = datetime('now')
      WHERE id = ?
    `).run(status, status, user.id, status, user.full_name, notes || null, certId);

    if (status === 'paid' && cert.milestone_id) {
      db.prepare(`UPDATE contract_milestones SET status = 'paid', inspection_cert_ref = ? WHERE id = ?`).run(cert.cert_ref, cert.milestone_id);
    }

    return db.prepare('SELECT * FROM contract_payment_certificates WHERE id = ?').get(certId);
  }

  static evaluateContractSupplier(contractId: string, data: {
    ratingQuality: number;
    ratingTimeliness: number;
    ratingCompliance: number;
    remarks?: string;
  }, user: UserSession) {
    const db = getDb();
    const contract = db.prepare('SELECT * FROM contracts WHERE id = ?').get(contractId) as any;
    if (!contract) throw new Error('Contract not found.');

    const q = Math.min(5, Math.max(1, Number(data.ratingQuality) || 3));
    const t = Math.min(5, Math.max(1, Number(data.ratingTimeliness) || 3));
    const c = Math.min(5, Math.max(1, Number(data.ratingCompliance) || 3));
    const overall = Number(((q + t + c) / 3).toFixed(2));

    let supplierId = contract.supplier_id;
    if (!supplierId && contract.contractor_pin) {
      const sup = db.prepare('SELECT id FROM suppliers WHERE UPPER(kra_pin) = UPPER(?)').get(contract.contractor_pin) as any;
      supplierId = sup?.id || null;
    }

    const id = `spr-${crypto.randomUUID().slice(0, 8)}`;
    db.prepare(`
      INSERT INTO supplier_performance_reviews (
        id, contract_id, supplier_id, rating_quality, rating_timeliness,
        rating_compliance, overall_score, remarks, reviewed_by_id, reviewed_by_name
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, contractId, supplierId || null, q, t, c, overall, data.remarks || null, user.id, user.full_name);

    if (supplierId) {
      const avgRow = db.prepare('SELECT AVG(overall_score) as avg_score FROM supplier_performance_reviews WHERE supplier_id = ?').get(supplierId) as any;
      db.prepare(`UPDATE suppliers SET performance_score = ?, updated_at = datetime('now') WHERE id = ?`).run(
        Number((avgRow?.avg_score || overall).toFixed(2)),
        supplierId
      );
    }

    return db.prepare('SELECT * FROM supplier_performance_reviews WHERE id = ?').get(id);
  }

  static getExpiringContracts(withinDays = 60, docketId?: string) {
    const db = getDb();
    let sql = `
      SELECT c.*, d.name as docket_name,
             CAST(julianday(c.expected_completion_date) - julianday('now') AS INTEGER) as daysRemaining,
             CAST(julianday(c.expected_completion_date) - julianday('now') AS INTEGER) as days_remaining
      FROM contracts c
      LEFT JOIN dockets d ON c.docket_id = d.id
      WHERE c.status IN ('active', 'in_progress', 'in_dispute')
        AND date(c.expected_completion_date) <= date('now', '+' || ? || ' days')
    `;
    const params: any[] = [withinDays];
    if (docketId && docketId !== 'all') {
      sql += ' AND c.docket_id = ?';
      params.push(docketId);
    }
    sql += ' ORDER BY c.expected_completion_date ASC';
    return db.prepare(sql).all(...params);
  }
}
