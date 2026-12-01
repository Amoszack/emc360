import { Router, Response } from 'express';
import { authenticate, AuthenticatedRequest, requireRole, logAudit, enforceDocketScope, resolveScopedDocketId, isDocketIsolatedUser } from '../auth';
import { FinanceService } from '../services/FinanceService';
import { FinanceAnalyticsService } from '../services/FinanceAnalyticsService';
import { PayrollIntegrityService } from '../services/PayrollIntegrityService';
import { getDb } from '../db';
import { checkDocketNotSuspended } from './dockets';

export const financeRouter = Router();

function requireCentralFinanceAuth(req: AuthenticatedRequest, res: Response, actionLabel: string): boolean {
  if (req.user?.role === 'cecm' && !req.user.permissions.includes('manage_central_treasury')) {
    logAudit({
      userId: req.user.id,
      userName: req.user.full_name,
      userRole: req.user.role,
      action: 'UNAUTHORIZED_CENTRAL_FINANCE_MODIFICATION',
      resourceType: 'CENTRAL_TREASURY',
      ipAddress: req.ip,
      details: { path: req.originalUrl, actionLabel, docketId: req.user.docket_id },
    });
    res.status(403).json({
      error: 'Access Denied: CECMs are not authorized to modify centrally controlled County Treasury allocations or posted financial transactions without explicit Treasury authorization.',
    });
    return false;
  }
  return true;
}

// =========================================================================
// FINANCIAL YEARS
// =========================================================================

financeRouter.get('/finance/years', authenticate, (_req: AuthenticatedRequest, res: Response) => {
  try {
    const years = FinanceService.getFinancialYears();
    res.json(years);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to fetch financial years' });
  }
});

financeRouter.post('/finance/years', authenticate, requireRole('finance_officer', 'chief_officer', 'cecm', 'governor', 'sys_admin'), (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!requireCentralFinanceAuth(req, res, 'CONFIGURE_FINANCIAL_YEAR')) return;
    const { name, startDate, endDate, status, totalProposedBudget, totalApprovedBudget, appropriationActRef, gazetteNoticeRef, notes } = req.body;
    if (!name || !startDate || !endDate) {
      return res.status(400).json({ error: 'Financial year name, start date, and end date are required.' });
    }

    const created = FinanceService.createFinancialYear({
      name,
      start_date: startDate,
      end_date: endDate,
      status,
      total_proposed_budget: Number(totalProposedBudget) || 0,
      total_approved_budget: Number(totalApprovedBudget) || 0,
      appropriation_act_ref: appropriationActRef,
      gazette_notice_ref: gazetteNoticeRef,
      notes,
    }, req.user!);

    logAudit({
      userId: req.user?.id,
      userName: req.user?.full_name,
      userRole: req.user?.role,
      action: 'FINANCIAL_YEAR_CONFIGURED',
      resourceType: 'FINANCIAL_YEAR',
      resourceId: created.id,
      ipAddress: req.ip,
      details: { name, totalApprovedBudget },
    });

    res.status(201).json(created);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to configure financial year' });
  }
});

// =========================================================================
// BUDGET ALLOCATIONS
// =========================================================================

financeRouter.get('/finance/allocations', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { financialYear, docketId, classification, status, search } = req.query as Record<string, string>;

    const scope = resolveScopedDocketId(req, res, docketId, 'BUDGET_ALLOCATIONS');
    if (!scope.ok) return;

    const allocations = FinanceService.getAllocations({
      financialYear,
      docketId: scope.docketId,
      classification,
      status,
      search,
    });
    res.json(allocations);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to fetch budget allocations' });
  }
});

financeRouter.get('/finance/allocations/:id', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const alloc = FinanceService.getAllocationById(req.params.id);
    if (!alloc) return res.status(404).json({ error: 'Budget allocation not found' });
    if (!enforceDocketScope(req, res, alloc.docket_id, 'BUDGET_ALLOCATION', req.params.id)) return;
    res.json(alloc);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to retrieve allocation' });
  }
});

financeRouter.post('/finance/allocations', authenticate, requireRole('finance_officer', 'chief_officer', 'cecm', 'sys_admin', 'governor'), (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!requireCentralFinanceAuth(req, res, 'CREATE_TREASURY_ALLOCATION')) return;
    const {
      financialYear,
      docketId,
      departmentId,
      voteHeadCode,
      voteHeadName,
      programmeName,
      projectId,
      classification,
      economicClassification,
      fundingSource,
      originalAmount,
      approvalRef,
    } = req.body;

    if (!enforceDocketScope(req, res, docketId, 'BUDGET_ALLOCATION')) return;

    const docketCheck = checkDocketNotSuspended(docketId);
    if (!docketCheck.ok) return res.status(403).json({ error: docketCheck.error });

    const created = FinanceService.createAllocation({
      financialYear,
      docketId,
      departmentId,
      voteHeadCode,
      voteHeadName,
      programmeName,
      projectId,
      classification,
      economicClassification,
      fundingSource,
      originalAmount: Number(originalAmount) || 0,
      approvalRef,
    }, req.user!);

    logAudit({
      userId: req.user?.id,
      userName: req.user?.full_name,
      userRole: req.user?.role,
      action: 'BUDGET_ALLOCATION_CREATED',
      resourceType: 'BUDGET_ALLOCATION',
      resourceId: created.id,
      ipAddress: req.ip,
      details: { voteHeadCode, originalAmount, financialYear },
    });

    res.status(201).json(created);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to create budget allocation' });
  }
});

// =========================================================================
// BUDGET REVISIONS (SUPPLEMENTARY BUDGETS)
// =========================================================================

financeRouter.get('/finance/revisions', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { allocationId } = req.query as { allocationId?: string };
    let revisions = FinanceService.getRevisions(allocationId) as any[];
    if (isDocketIsolatedUser(req.user) && req.user?.docket_id) {
      const db = getDb();
      const allowedAllocIds = new Set(
        (db.prepare('SELECT id FROM budget_allocations WHERE docket_id = ?').all(req.user.docket_id) as any[]).map(r => r.id)
      );
      revisions = revisions.filter(r => allowedAllocIds.has(r.allocation_id));
    }
    res.json(revisions);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to fetch budget revisions' });
  }
});

financeRouter.post('/finance/revisions', authenticate, requireRole('finance_officer', 'chief_officer', 'cecm', 'sys_admin'), (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!requireCentralFinanceAuth(req, res, 'SUBMIT_BUDGET_REVISION')) return;
    const { allocationId, revisionType, adjustmentAmount, justification, supplementaryVersion, legalAuthorityRef } = req.body;
    const alloc = FinanceService.getAllocationById(allocationId);
    if (alloc && !enforceDocketScope(req, res, alloc.docket_id, 'BUDGET_REVISION', allocationId)) return;

    const created = FinanceService.createRevision({
      allocationId,
      revisionType,
      adjustmentAmount: Number(adjustmentAmount),
      justification,
      supplementaryVersion,
      legalAuthorityRef,
    }, req.user!);

    logAudit({
      userId: req.user?.id,
      userName: req.user?.full_name,
      userRole: req.user?.role,
      action: 'BUDGET_REVISION_SUBMITTED',
      resourceType: 'BUDGET_REVISION',
      resourceId: created.id,
      ipAddress: req.ip,
      details: { adjustmentAmount, revisionType },
    });

    res.status(201).json(created);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to submit budget revision' });
  }
});

financeRouter.post('/finance/revisions/:id/approve', authenticate, requireRole('chief_officer', 'cecm', 'governor', 'sys_admin'), (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!requireCentralFinanceAuth(req, res, 'APPROVE_BUDGET_REVISION')) return;
    const db = getDb();
    const revRow = db.prepare(`
      SELECT a.docket_id FROM budget_revisions r
      JOIN budget_allocations a ON r.allocation_id = a.id
      WHERE r.id = ?
    `).get(req.params.id) as any;
    if (revRow && !enforceDocketScope(req, res, revRow.docket_id, 'BUDGET_REVISION', req.params.id)) return;

    const approved = FinanceService.approveRevision(req.params.id, req.user!);

    logAudit({
      userId: req.user?.id,
      userName: req.user?.full_name,
      userRole: req.user?.role,
      action: 'BUDGET_REVISION_APPROVED',
      resourceType: 'BUDGET_REVISION',
      resourceId: approved.id,
      ipAddress: req.ip,
      details: { newAmount: approved.new_amount, adjustment: approved.adjustment_amount },
    });

    res.json(approved);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to approve budget revision' });
  }
});

// =========================================================================
// EXPENDITURES & PAYMENT RECORDS
// =========================================================================

financeRouter.get('/finance/expenditures', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { financialYear, docketId, status, allocationId, projectId, search } = req.query as Record<string, string>;

    const scope = resolveScopedDocketId(req, res, docketId, 'EXPENDITURES');
    if (!scope.ok) return;

    const expenditures = FinanceService.getExpenditures({
      financialYear,
      docketId: scope.docketId,
      status,
      allocationId,
      projectId,
      search,
    });
    res.json(expenditures);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to fetch expenditures' });
  }
});

financeRouter.post('/finance/expenditures', authenticate, requireRole('finance_officer', 'chief_officer', 'project_manager', 'cecm', 'sys_admin'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const {
      allocationId,
      projectId,
      transactionDate,
      description,
      category,
      amount,
      supplierName,
      supplierPinReg,
      supportingDocRef,
      externalSystemRef,
    } = req.body;

    const alloc = FinanceService.getAllocationById(allocationId);
    if (alloc && !enforceDocketScope(req, res, alloc.docket_id, 'EXPENDITURE', allocationId)) return;

    const created = FinanceService.recordExpenditure({
      allocationId,
      projectId,
      transactionDate,
      description,
      category,
      amount: Number(amount),
      supplierName,
      supplierPinReg,
      supportingDocRef,
      externalSystemRef,
    }, req.user!);

    logAudit({
      userId: req.user?.id,
      userName: req.user?.full_name,
      userRole: req.user?.role,
      action: 'EXPENDITURE_VOUCHER_SUBMITTED',
      resourceType: 'EXPENDITURE',
      resourceId: created.id,
      ipAddress: req.ip,
      details: { voucherRef: created.expenditure_ref, amount },
    });

    res.status(201).json(created);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to record expenditure' });
  }
});

financeRouter.post('/finance/expenditures/:id/review', authenticate, requireRole('finance_officer', 'chief_officer', 'auditor', 'sys_admin'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const updated = FinanceService.reviewExpenditure(req.params.id, req.user!);
    res.json(updated);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to review expenditure' });
  }
});

financeRouter.post('/finance/expenditures/:id/approve', authenticate, requireRole('chief_officer', 'cecm', 'sys_admin', 'governor'), (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!requireCentralFinanceAuth(req, res, 'APPROVE_TREASURY_EXPENDITURE')) return;
    const db = getDb();
    const expRow = db.prepare('SELECT docket_id FROM expenditures WHERE id = ?').get(req.params.id) as any;
    if (expRow && !enforceDocketScope(req, res, expRow.docket_id, 'EXPENDITURE', req.params.id)) return;

    const updated = FinanceService.approveExpenditure(req.params.id, req.user!);

    logAudit({
      userId: req.user?.id,
      userName: req.user?.full_name,
      userRole: req.user?.role,
      action: 'EXPENDITURE_APPROVED_FOR_PAYMENT',
      resourceType: 'EXPENDITURE',
      resourceId: updated.id,
      ipAddress: req.ip,
      details: { amount: updated.amount, ref: updated.expenditure_ref },
    });

    res.json(updated);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to approve expenditure' });
  }
});

financeRouter.post('/finance/expenditures/:id/post', authenticate, requireRole('finance_officer', 'chief_officer', 'sys_admin'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const { externalRef } = req.body;
    const updated = FinanceService.postExpenditure(req.params.id, req.user!, externalRef);

    logAudit({
      userId: req.user?.id,
      userName: req.user?.full_name,
      userRole: req.user?.role,
      action: 'EXPENDITURE_POSTED_TO_LEDGER',
      resourceType: 'EXPENDITURE',
      resourceId: updated.id,
      ipAddress: req.ip,
      details: { amount: updated.amount, externalRef },
    });

    res.json(updated);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to post expenditure to ledger' });
  }
});

financeRouter.post('/finance/expenditures/:id/reverse', authenticate, requireRole('finance_officer', 'chief_officer', 'cecm', 'governor', 'sys_admin'), (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!requireCentralFinanceAuth(req, res, 'REVERSE_POSTED_EXPENDITURE')) return;
    const { reason } = req.body;
    if (!reason) {
      return res.status(400).json({ error: 'Auditable justification reason is required for reversal.' });
    }

    const updated = FinanceService.reverseExpenditure(req.params.id, req.user!, reason);

    logAudit({
      userId: req.user?.id,
      userName: req.user?.full_name,
      userRole: req.user?.role,
      action: 'EXPENDITURE_POSTED_REVERSAL',
      resourceType: 'EXPENDITURE',
      resourceId: updated.id,
      ipAddress: req.ip,
      details: { ref: updated.expenditure_ref, reason, amount: updated.amount },
    });

    res.json(updated);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to reverse expenditure' });
  }
});

// =========================================================================
// PROCUREMENT PLANS
// =========================================================================

financeRouter.get('/finance/procurement', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { financialYear, docketId, status, category, agpoTarget } = req.query as Record<string, string>;

    const scope = resolveScopedDocketId(req, res, docketId, 'PROCUREMENT_PLANS');
    if (!scope.ok) return;

    const plans = FinanceService.getProcurementPlans({
      financialYear,
      docketId: scope.docketId,
      status,
      category,
      agpoTarget,
    });
    res.json(plans);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to fetch procurement plans' });
  }
});

financeRouter.post('/finance/procurement', authenticate, requireRole('finance_officer', 'chief_officer', 'cecm', 'project_manager', 'sys_admin'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const {
      financialYear,
      procuringDepartment,
      docketId,
      projectId,
      allocationId,
      title,
      description,
      category,
      procurementMethod,
      estimatedBudget,
      agpoTarget,
      tenderReference,
      plannedStartDate,
      plannedEndDate,
      responsibleOfficer,
    } = req.body;

    if (!enforceDocketScope(req, res, docketId, 'PROCUREMENT_PLAN')) return;

    const created = FinanceService.createProcurementPlan({
      financialYear,
      procuringDepartment,
      docketId,
      projectId,
      allocationId,
      title,
      description,
      category,
      procurementMethod,
      estimatedBudget: Number(estimatedBudget) || 0,
      agpoTarget,
      tenderReference,
      plannedStartDate,
      plannedEndDate,
      responsibleOfficer,
    }, req.user!);

    logAudit({
      userId: req.user?.id,
      userName: req.user?.full_name,
      userRole: req.user?.role,
      action: 'PROCUREMENT_PLAN_ITEM_CREATED',
      resourceType: 'PROCUREMENT_PLAN',
      resourceId: created.id,
      ipAddress: req.ip,
      details: { title, estimatedBudget },
    });

    res.status(201).json(created);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to create procurement plan' });
  }
});

financeRouter.post('/finance/procurement/:id/status', authenticate, requireRole('finance_officer', 'chief_officer', 'cecm', 'sys_admin'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const { status } = req.body;
    if (!status) return res.status(400).json({ error: 'Status is required.' });
    const db = getDb();
    const row = db.prepare('SELECT docket_id FROM procurement_plans WHERE id = ?').get(req.params.id) as any;
    if (row && !enforceDocketScope(req, res, row.docket_id, 'PROCUREMENT_PLAN', req.params.id)) return;

    const updated = FinanceService.updateProcurementStatus(req.params.id, status, req.user!);
    res.json(updated);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to update procurement status' });
  }
});

// =========================================================================
// CONTRACTS & VARIATIONS
// =========================================================================

financeRouter.get('/finance/suppliers', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { status, category, search } = req.query as Record<string, string>;
    res.json(FinanceService.getSuppliers({ status, category, search }));
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to load suppliers' });
  }
});

financeRouter.post('/finance/suppliers', authenticate, requireRole('finance_officer', 'chief_officer', 'cecm', 'sys_admin'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const created = FinanceService.createSupplier(req.body, req.user!);
    logAudit({
      userId: req.user?.id,
      userName: req.user?.full_name,
      userRole: req.user?.role,
      action: 'SUPPLIER_REGISTERED',
      resourceType: 'SUPPLIER',
      resourceId: (created as any).id,
      ipAddress: req.ip,
      details: { companyName: req.body.companyName, kraPin: req.body.kraPin },
    });
    res.status(201).json(created);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to register supplier' });
  }
});

financeRouter.patch('/finance/suppliers/:id/status', authenticate, requireRole('finance_officer', 'chief_officer', 'cecm', 'governor', 'sys_admin'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const { status } = req.body;
    if (!['active', 'suspended', 'blacklisted'].includes(status)) {
      return res.status(400).json({ error: 'Invalid supplier status.' });
    }
    const updated = FinanceService.updateSupplierStatus(req.params.id, status);
    logAudit({
      userId: req.user?.id,
      userName: req.user?.full_name,
      userRole: req.user?.role,
      action: 'SUPPLIER_STATUS_UPDATED',
      resourceType: 'SUPPLIER',
      resourceId: req.params.id,
      ipAddress: req.ip,
      details: { status },
    });
    res.json(updated);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to update supplier status' });
  }
});

financeRouter.get('/finance/contracts', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { docketId, status, projectId } = req.query as Record<string, string>;

    const scope = resolveScopedDocketId(req, res, docketId, 'CONTRACTS');
    if (!scope.ok) return;

    const contracts = FinanceService.getContracts({
      docketId: scope.docketId,
      status,
      projectId,
    });
    res.json(contracts);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to fetch contracts' });
  }
});

financeRouter.post('/finance/contracts', authenticate, requireRole('finance_officer', 'chief_officer', 'cecm', 'governor', 'sys_admin'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const targetDocket = req.body.docketId || req.user?.docket_id;
    if (!enforceDocketScope(req, res, targetDocket, 'CONTRACT_CREATE')) return;
    const effectiveDocket = isDocketIsolatedUser(req.user) && req.user?.docket_id ? req.user.docket_id : req.body.docketId;
    const docketCheck = checkDocketNotSuspended(effectiveDocket);
    if (!docketCheck.ok) return res.status(403).json({ error: docketCheck.error });

    const created = FinanceService.createContract({ ...req.body, docketId: effectiveDocket }, req.user!);
    logAudit({
      userId: req.user?.id,
      userName: req.user?.full_name,
      userRole: req.user?.role,
      action: 'CONTRACT_CREATED',
      resourceType: 'CONTRACT',
      resourceId: created.id,
      ipAddress: req.ip,
      details: { contractRef: created.contract_ref, amount: created.contract_amount },
    });
    res.status(201).json(created);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to create contract' });
  }
});

financeRouter.get('/finance/contracts/expiry-alerts', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const days = Number(req.query.days) || 60;
    const scope = resolveScopedDocketId(req, res, req.query.docketId as string, 'CONTRACT_EXPIRY');
    if (!scope.ok) return;
    res.json(FinanceService.getExpiringContracts(days, scope.docketId));
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to load contract expiry alerts' });
  }
});

financeRouter.get('/finance/contracts/certificates', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const scope = resolveScopedDocketId(req, res, req.query.docketId as string, 'CONTRACT_CERTIFICATES');
    if (!scope.ok) return;
    let certs = FinanceService.getPaymentCertificates() as any[];
    if (scope.docketId) {
      certs = certs.filter(c => c.docket_id === scope.docketId);
    }
    res.json(certs);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to load payment certificates' });
  }
});

financeRouter.patch('/finance/contracts/certificates/:certId/status', authenticate, requireRole('finance_officer', 'chief_officer', 'cecm', 'governor', 'sys_admin'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const { status, notes } = req.body;
    if (!['verified', 'approved', 'paid', 'rejected'].includes(status)) {
      return res.status(400).json({ error: 'Invalid payment certificate status.' });
    }
    const updated = FinanceService.updatePaymentCertificateStatus(req.params.certId, status, notes || '', req.user!);
    logAudit({
      userId: req.user?.id,
      userName: req.user?.full_name,
      userRole: req.user?.role,
      action: 'CONTRACT_IPC_STATUS_UPDATED',
      resourceType: 'CONTRACT_CERTIFICATE',
      resourceId: req.params.certId,
      ipAddress: req.ip,
      details: { status, notes },
    });
    res.json(updated);
  } catch (err: any) {
    const code = err.message?.includes('Segregation') ? 403 : 400;
    res.status(code).json({ error: err.message || 'Failed to update certificate status' });
  }
});

financeRouter.get('/finance/contracts/:id', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const contract = FinanceService.getContractById(req.params.id);
    if (!contract) return res.status(404).json({ error: 'Contract not found' });
    if (!enforceDocketScope(req, res, contract.docket_id, 'CONTRACT', req.params.id)) return;
    res.json(contract);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to retrieve contract' });
  }
});

financeRouter.post('/finance/contracts/:id/milestones', authenticate, requireRole('finance_officer', 'chief_officer', 'cecm', 'project_manager', 'sys_admin'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const created = FinanceService.addContractMilestone(req.params.id, req.body);
    res.status(201).json(created);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to add milestone' });
  }
});

financeRouter.patch('/finance/contracts/:id/milestones/:milestoneId', authenticate, requireRole('finance_officer', 'chief_officer', 'cecm', 'project_manager', 'field_inspector', 'sys_admin'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const { status, inspectionCertRef } = req.body;
    const updated = FinanceService.updateContractMilestoneStatus(req.params.id, req.params.milestoneId, status, inspectionCertRef);
    res.json(updated);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to update milestone' });
  }
});

financeRouter.get('/finance/contracts/:id/certificates', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    res.json(FinanceService.getPaymentCertificates(req.params.id));
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to fetch certificates' });
  }
});

financeRouter.post('/finance/contracts/:id/certificates', authenticate, requireRole('finance_officer', 'chief_officer', 'cecm', 'project_manager', 'field_inspector', 'sys_admin'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const created = FinanceService.submitPaymentCertificate(req.params.id, req.body, req.user!);
    logAudit({
      userId: req.user?.id,
      userName: req.user?.full_name,
      userRole: req.user?.role,
      action: 'CONTRACT_IPC_SUBMITTED',
      resourceType: 'CONTRACT_CERTIFICATE',
      resourceId: (created as any).id,
      ipAddress: req.ip,
      details: { contractId: req.params.id, grossAmount: req.body.grossAmount },
    });
    res.status(201).json(created);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to submit payment certificate' });
  }
});

financeRouter.post('/finance/contracts/:id/evaluate', authenticate, requireRole('governor', 'deputy_governor', 'cecm', 'chief_officer', 'project_manager', 'field_inspector', 'sys_admin'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const review = FinanceService.evaluateContractSupplier(req.params.id, req.body, req.user!);
    logAudit({
      userId: req.user?.id,
      userName: req.user?.full_name,
      userRole: req.user?.role,
      action: 'CONTRACTOR_PERFORMANCE_EVALUATED',
      resourceType: 'CONTRACT',
      resourceId: req.params.id,
      ipAddress: req.ip,
      details: req.body,
    });
    res.status(201).json(review);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to submit contractor evaluation' });
  }
});

financeRouter.post('/finance/contracts/:id/variations', authenticate, requireRole('chief_officer', 'cecm', 'sys_admin', 'governor'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const { variationAmount, justification, approvalRef } = req.body;
    if (!justification || !approvalRef) {
      return res.status(400).json({ error: 'Justification and approval reference are required for contract variations.' });
    }

    const updated = FinanceService.recordContractVariation({
      contractId: req.params.id,
      variationAmount: Number(variationAmount) || 0,
      justification,
      approvalRef,
    }, req.user!);

    logAudit({
      userId: req.user?.id,
      userName: req.user?.full_name,
      userRole: req.user?.role,
      action: 'CONTRACT_VARIATION_APPROVED',
      resourceType: 'CONTRACT',
      resourceId: req.params.id,
      ipAddress: req.ip,
      details: { variationAmount, approvalRef },
    });

    res.status(201).json(updated);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to record contract variation' });
  }
});

// =========================================================================
// EXECUTIVE FINANCIAL INTELLIGENCE METRICS
// =========================================================================

financeRouter.get('/finance/metrics', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { financialYear, docketId } = req.query as { financialYear?: string; docketId?: string };

    const scope = resolveScopedDocketId(req, res, docketId, 'FINANCE_METRICS');
    if (!scope.ok) return;

    const metrics = FinanceService.getFinanceExecutiveMetrics(financialYear, scope.docketId);
    res.json(metrics);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to calculate finance metrics' });
  }
});

// =========================================================================
// COMPREHENSIVE FINANCE & PAYROLL COMMAND CENTRE ANALYTICS
// =========================================================================

financeRouter.get('/finance/command-center', authenticate, requireRole('governor', 'deputy_governor', 'cecm', 'chief_officer', 'finance_officer', 'auditor', 'sys_admin'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const { financialYear, docketId, periodMonth } = req.query as { financialYear?: string; docketId?: string; periodMonth?: string };

    const scope = resolveScopedDocketId(req, res, docketId, 'FINANCE_COMMAND_CENTER');
    if (!scope.ok) return;

    const data = FinanceAnalyticsService.getCommandCenterData({
      financialYear,
      docketId: scope.docketId,
      periodMonth,
    });

    res.json(data);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to generate finance command centre metrics' });
  }
});

// =========================================================================
// REVENUE PERFORMANCE & RECONCILIATION (County Treasury / Finance-Planning)
// =========================================================================

financeRouter.get('/finance/revenue', authenticate, requireRole('governor', 'deputy_governor', 'cecm', 'chief_officer', 'finance_officer', 'auditor', 'sys_admin'), (req: AuthenticatedRequest, res: Response) => {
  try {
    if (isDocketIsolatedUser(req.user) && !enforceDocketScope(req, res, 'finance-planning', 'OWN_SOURCE_REVENUE')) return;
    const { financialYear, category, stream } = req.query as { financialYear?: string; category?: string; stream?: string };
    const records = FinanceAnalyticsService.getRevenues({
      financialYear,
      category,
      stream,
    });
    res.json(records);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to fetch revenue records' });
  }
});

financeRouter.post('/finance/revenue', authenticate, requireRole('finance_officer', 'chief_officer', 'sys_admin'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const {
      financialYear, periodMonth, revenueStream, category, targetAmount, collectedAmount,
      subCounty, collectionPoint, bankSlipRef, status, collectionDate, centreId,
      paymentChannel, mpesaOrReceiptRef, arrearsAmount
    } = req.body;
    if (!financialYear || !periodMonth || !revenueStream || collectedAmount === undefined) {
      return res.status(400).json({ error: 'Financial year, period month, revenue stream, and collected amount are required.' });
    }

    const created = FinanceAnalyticsService.recordRevenue({
      financialYear,
      periodMonth,
      revenueStream,
      category,
      targetAmount: targetAmount !== undefined ? Number(targetAmount) : undefined,
      collectedAmount: Number(collectedAmount),
      subCounty,
      collectionPoint,
      bankSlipRef,
      status,
      collectionDate,
      centreId,
      paymentChannel,
      mpesaOrReceiptRef,
      arrearsAmount: arrearsAmount !== undefined ? Number(arrearsAmount) : undefined,
    }, req.user!);

    logAudit({
      userId: req.user?.id,
      userName: req.user?.full_name,
      userRole: req.user?.role,
      action: 'REVENUE_COLLECTION_RECORDED',
      resourceType: 'REVENUE',
      resourceId: created.id,
      ipAddress: req.ip,
      details: { revenueStream, collectedAmount, financialYear, paymentChannel },
    });

    res.status(201).json(created);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to record revenue' });
  }
});

financeRouter.get('/finance/revenue/intelligence', authenticate, requireRole('governor', 'deputy_governor', 'cecm', 'chief_officer', 'finance_officer', 'auditor', 'sys_admin'), (req: AuthenticatedRequest, res: Response) => {
  try {
    if (isDocketIsolatedUser(req.user) && !enforceDocketScope(req, res, 'finance-planning', 'OWN_SOURCE_REVENUE')) return;
    const { financialYear } = req.query as { financialYear?: string };
    res.json(FinanceAnalyticsService.getRevenueIntelligence(financialYear));
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to compute revenue intelligence' });
  }
});

financeRouter.get('/finance/revenue/centres', authenticate, requireRole('governor', 'deputy_governor', 'cecm', 'chief_officer', 'finance_officer', 'auditor', 'sys_admin'), (req: AuthenticatedRequest, res: Response) => {
  try {
    if (isDocketIsolatedUser(req.user) && !enforceDocketScope(req, res, 'finance-planning', 'OWN_SOURCE_REVENUE')) return;
    res.json(FinanceAnalyticsService.getCollectionCentres());
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to load collection centres' });
  }
});

financeRouter.post('/finance/revenue/centres', authenticate, requireRole('finance_officer', 'chief_officer', 'sys_admin'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const created = FinanceAnalyticsService.createCollectionCentre(req.body);
    logAudit({
      userId: req.user?.id,
      userName: req.user?.full_name,
      userRole: req.user?.role,
      action: 'REVENUE_CENTRE_CREATED',
      resourceType: 'REVENUE_CENTRE',
      resourceId: (created as any).id,
      ipAddress: req.ip,
      details: req.body,
    });
    res.status(201).json(created);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to create collection centre' });
  }
});

financeRouter.patch('/finance/revenue/:id/reconcile', authenticate, requireRole('finance_officer', 'chief_officer', 'auditor', 'sys_admin'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const { status, notes } = req.body;
    if (!['reconciled', 'banked', 'pending'].includes(status)) {
      return res.status(400).json({ error: 'Invalid reconciliation status.' });
    }
    const updated = FinanceAnalyticsService.reconcileRevenueRecord(req.params.id, status, notes || '', req.user!);
    logAudit({
      userId: req.user?.id,
      userName: req.user?.full_name,
      userRole: req.user?.role,
      action: 'REVENUE_RECORD_RECONCILED',
      resourceType: 'REVENUE',
      resourceId: req.params.id,
      ipAddress: req.ip,
      details: { status, notes },
    });
    res.json(updated);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to reconcile revenue record' });
  }
});

// =========================================================================
// EMPLOYEE & PAYROLL REGISTRY (FINANCE & COMPENSATION MANAGEMENT)
// =========================================================================

financeRouter.get('/finance/payroll-registry', authenticate, requireRole('governor', 'deputy_governor', 'cecm', 'chief_officer', 'finance_officer', 'hr_director', 'auditor', 'sys_admin'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const db = getDb();
    const { search, docketId, employmentStatus, jobGroup, verificationStatus } = req.query as Record<string, string>;

    const conditions: string[] = ['s.is_archived = 0'];
    const params: any[] = [];

    const scope = resolveScopedDocketId(req, res, docketId, 'PAYROLL_REGISTRY');
    if (!scope.ok) return;

    if (scope.docketId) {
      conditions.push('s.docket_id = ?');
      params.push(scope.docketId);
    }

    if (employmentStatus && employmentStatus !== 'all') {
      conditions.push('s.employment_status = ?');
      params.push(employmentStatus);
    }

    if (jobGroup && jobGroup !== 'all') {
      conditions.push('s.job_group = ?');
      params.push(jobGroup);
    }

    if (verificationStatus && verificationStatus !== 'all') {
      conditions.push('s.verification_status = ?');
      params.push(verificationStatus);
    }

    if (search && search.trim()) {
      conditions.push('(s.full_name LIKE ? OR s.staff_number LIKE ? OR s.official_email LIKE ? OR s.job_title LIKE ?)');
      const term = `%${search.trim()}%`;
      params.push(term, term, term, term);
    }

    const rows = db.prepare(`
      SELECT 
        s.id, s.staff_number, s.first_name, s.last_name, s.full_name,
        s.gender, s.date_of_birth, s.official_email, s.phone_number,
        s.job_title, s.docket_id, s.department_id, s.employment_type,
        s.employment_status, s.job_group, s.salary_scale, s.sub_county,
        s.ward, s.duty_station, s.date_of_appointment, s.contract_end_date,
        s.supervisor_name, s.payroll_reference, s.payment_status,
        s.basic_salary, s.house_allowance, s.commuter_allowance, s.other_allowances,
        s.gross_salary, s.net_salary, s.statutory_deductions,
        s.verification_status, s.verified_at, s.verified_by,
        s.bank_name, s.bank_account_masked,
        -- Mask national ID for non-sysadmin/governor for privacy protection
        CASE 
          WHEN ? IN ('sys_admin', 'governor', 'hr_director') THEN s.national_id
          ELSE SUBSTR(s.national_id, 1, 3) || '****' || SUBSTR(s.national_id, -2)
        END as national_id_masked,
        d.name as docket_name,
        dept.name as department_name
      FROM staff_records s
      LEFT JOIN dockets d ON s.docket_id = d.id
      LEFT JOIN departments dept ON s.department_id = dept.id
      WHERE ${conditions.join(' AND ')}
      ORDER BY s.full_name ASC
    `).all(req.user?.role || 'dept_officer', ...params);

    res.json(rows);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to fetch payroll registry' });
  }
});

financeRouter.post('/finance/payroll-registry/salary', authenticate, requireRole('finance_officer', 'chief_officer', 'hr_director', 'sys_admin'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const { staffId, basicSalary, houseAllowance, commuterAllowance, otherAllowances, salaryScale, bankName, bankAccountMasked, justification, authorizationRef } = req.body;
    if (!staffId || basicSalary === undefined || !justification || !authorizationRef) {
      return res.status(400).json({ error: 'Staff ID, basic salary, justification, and official authorization reference are required.' });
    }

    const updated = FinanceAnalyticsService.updateEmployeeCompensation(staffId, {
      basicSalary: Number(basicSalary),
      houseAllowance: Number(houseAllowance) || 0,
      commuterAllowance: Number(commuterAllowance) || 0,
      otherAllowances: Number(otherAllowances) || 0,
      salaryScale,
      bankName,
      bankAccountMasked,
      justification,
      authorizationRef,
    }, req.user!);

    logAudit({
      userId: req.user?.id,
      userName: req.user?.full_name,
      userRole: req.user?.role,
      action: 'EMPLOYEE_COMPENSATION_ADJUSTED',
      resourceType: 'STAFF_COMPENSATION',
      resourceId: staffId,
      ipAddress: req.ip,
      details: { staffNumber: updated.staff_number, basicSalary, authorizationRef },
    });

    res.json({ message: 'Employee compensation and statutory deductions updated successfully.', employee: updated });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to update employee compensation' });
  }
});

// =========================================================================
// GHOST WORKER DETECTION & PAYROLL INTEGRITY WORKSPACE
// =========================================================================

financeRouter.get('/finance/payroll/exceptions', authenticate, requireRole('governor', 'deputy_governor', 'cecm', 'chief_officer', 'finance_officer', 'hr_director', 'auditor', 'sys_admin'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const { status, riskLevel, anomalyType, docketId, search } = req.query as Record<string, string>;

    const scope = resolveScopedDocketId(req, res, docketId, 'PAYROLL_EXCEPTIONS');
    if (!scope.ok) return;
    const effectiveDocket = scope.docketId;

    const exceptions = PayrollIntegrityService.getExceptions({
      status,
      riskLevel,
      anomalyType,
      docketId: effectiveDocket,
      search,
    });

    const summary = PayrollIntegrityService.getIntegritySummary(effectiveDocket);

    res.json({ exceptions, summary });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to fetch payroll integrity exceptions' });
  }
});

financeRouter.post('/finance/payroll/exceptions/scan', authenticate, requireRole('governor', 'deputy_governor', 'cecm', 'chief_officer', 'finance_officer', 'hr_director', 'auditor', 'sys_admin'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const result = PayrollIntegrityService.runAnomalyScan(req.user!);

    logAudit({
      userId: req.user?.id,
      userName: req.user?.full_name,
      userRole: req.user?.role,
      action: 'PAYROLL_ANOMALY_SCAN_EXECUTED',
      resourceType: 'PAYROLL_INTEGRITY',
      resourceId: 'system_scan',
      ipAddress: req.ip,
      details: { totalScanned: result.totalScanned, newlyFlagged: result.newlyFlagged },
    });

    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to execute payroll anomaly scan' });
  }
});

financeRouter.patch('/finance/payroll/exceptions/:id', authenticate, requireRole('finance_officer', 'hr_director', 'chief_officer', 'auditor', 'sys_admin'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const { investigationStatus, reviewNotes, resolutionSummary, assignedReviewerId, assignedReviewerName } = req.body;

    const updated = PayrollIntegrityService.updateInvestigation(req.params.id, {
      investigationStatus,
      reviewNotes,
      resolutionSummary,
      assignedReviewerId,
      assignedReviewerName,
    }, req.user!);

    logAudit({
      userId: req.user?.id,
      userName: req.user?.full_name,
      userRole: req.user?.role,
      action: 'PAYROLL_EXCEPTION_INVESTIGATION_UPDATED',
      resourceType: 'PAYROLL_EXCEPTION',
      resourceId: req.params.id,
      ipAddress: req.ip,
      details: { investigationStatus, resolutionSummary },
    });

    res.json(updated);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to update exception investigation' });
  }
});

financeRouter.post('/finance/payroll/verify-employee', authenticate, requireRole('finance_officer', 'hr_director', 'hr_officer', 'chief_officer', 'sys_admin'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const { staffId, evidenceType, evidenceRef, notes, nextReviewDate } = req.body;
    if (!staffId || !evidenceType || !evidenceRef) {
      return res.status(400).json({ error: 'Staff ID, evidence type, and evidence reference are required for official verification.' });
    }

    const verified = PayrollIntegrityService.verifyEmployee(staffId, {
      evidenceType,
      evidenceRef,
      notes,
      nextReviewDate,
    }, req.user!);

    logAudit({
      userId: req.user?.id,
      userName: req.user?.full_name,
      userRole: req.user?.role,
      action: 'EMPLOYEE_OFFICIALLY_VERIFIED',
      resourceType: 'STAFF_VERIFICATION',
      resourceId: staffId,
      ipAddress: req.ip,
      details: { staffNumber: verified.staff_number, evidenceType, evidenceRef },
    });

    res.json({ message: 'Employee successfully verified and updated on County Public Service roster.', employee: verified });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to verify employee' });
  }
});

// =========================================================================
// FINANCIAL REPORT EXPORT GENERATOR
// =========================================================================

financeRouter.get('/finance/reports/export', authenticate, requireRole('governor', 'deputy_governor', 'cecm', 'chief_officer', 'finance_officer', 'auditor', 'sys_admin'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const { reportType, financialYear, docketId } = req.query as { reportType?: string; financialYear?: string; docketId?: string };
    const scope = resolveScopedDocketId(req, res, docketId, 'FINANCE_REPORT_EXPORT');
    if (!scope.ok) return;
    const scopedDocket = scope.docketId;
    const fy = financialYear || '2024/2025';
    const db = getDb();
    const now = new Date().toISOString();

    let title = 'County Financial Performance Report';
    let data: any[] = [];

    if (reportType === 'budget_expenditure') {
      title = `Budget vs Expenditure & Absorption Report (${fy})`;
      data = db.prepare(`
        SELECT b.vote_head_code, b.vote_head_name, b.programme_name, d.name as docket_name,
               b.classification, b.funding_source, b.current_amount as approved_budget,
               COALESCE((SELECT SUM(amount) FROM expenditures WHERE allocation_id = b.id AND status = 'posted'), 0) as expenditure_posted
        FROM budget_allocations b
        LEFT JOIN dockets d ON b.docket_id = d.id
        WHERE b.financial_year = ? ${scopedDocket ? 'AND b.docket_id = ?' : ''}
      `).all(...(scopedDocket ? [fy, scopedDocket] : [fy]));
    } else if (reportType === 'payroll_reconciliation') {
      title = `Payroll Reconciliation & Discrepancies Register (${fy})`;
      data = db.prepare(`
        SELECT p.payroll_period, p.staff_number, p.employee_name, p.docket_name,
               p.payment_status, p.payroll_reference, p.payment_method, p.net_amount,
               p.payment_date, p.verification_status, p.exceptions_flag
        FROM employee_payment_records p
        ${scopedDocket ? 'WHERE p.docket_id = ?' : ''}
        ORDER BY p.payment_date DESC
      `).all(...(scopedDocket ? [scopedDocket] : []));
    } else if (reportType === 'ghost_worker_integrity') {
      title = 'Payroll Integrity & Ghost Worker Risk Investigation Summary';
      data = db.prepare(`
        SELECT employee_ref, employee_name, docket_name, anomaly_type, risk_level,
               affected_amount, evidence_reason, investigation_status, assigned_reviewer_name,
               resolution_summary, flagged_at
        FROM payroll_integrity_exceptions
        ${scopedDocket ? 'WHERE docket_id = ?' : ''}
        ORDER BY flagged_at DESC
      `).all(...(scopedDocket ? [scopedDocket] : []));
    } else if (reportType === 'staff_establishment') {
      title = 'County Staff Establishment & Staffing Levels';
      data = db.prepare(`
        SELECT e.position_title, e.job_group, d.name as docket_name,
               e.approved_establishment, e.filled_positions, e.variance
        FROM staff_establishment e
        LEFT JOIN dockets d ON e.docket_id = d.id
        ${scopedDocket ? 'WHERE e.docket_id = ?' : ''}
      `).all(...(scopedDocket ? [scopedDocket] : []));
    } else {
      if (isDocketIsolatedUser(req.user) && !enforceDocketScope(req, res, 'finance-planning', 'OWN_SOURCE_REVENUE')) return;
      title = `County Own Source Revenue & Collection Performance (${fy})`;
      data = db.prepare(`
        SELECT revenue_ref, period_month, revenue_stream, category, target_amount,
               collected_amount, variance_amount, sub_county, status
        FROM revenue_records
        WHERE financial_year = ?
        ORDER BY period_month DESC
      `).all(fy);
    }

    logAudit({
      userId: req.user?.id,
      userName: req.user?.full_name,
      userRole: req.user?.role,
      action: 'FINANCE_REPORT_EXPORTED',
      resourceType: 'FINANCE_REPORT',
      resourceId: reportType || 'custom',
      ipAddress: req.ip,
      details: { reportType, recordsCount: data.length },
    });

    res.json({
      reportTitle: title,
      reportType: reportType || 'general',
      financialYear: fy,
      generationDate: now,
      generatedBy: req.user?.full_name,
      authoritativeSource: 'County Integrated Financial Management System (EMC 360 Core Treasury)',
      recordsCount: data.length,
      records: data,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to export financial report' });
  }
});

