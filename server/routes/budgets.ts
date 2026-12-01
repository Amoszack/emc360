import { Router } from 'express';
import crypto from 'node:crypto';
import { db } from '../db';
import { authenticate, AuthenticatedRequest, requireRole, logAudit, enforceDocketScope, resolveScopedDocketId } from '../auth';
import { checkDocketNotSuspended } from './dockets';
import { CountyEventService } from '../services/CountyEventService';

export const budgetsRouter = Router();

// List budgets and vote heads
budgetsRouter.get('/budgets', authenticate, (req: AuthenticatedRequest, res) => {
  const { docketId, financialYear } = req.query as { docketId?: string; financialYear?: string };

  const conditions: string[] = ['1=1'];
  const params: any[] = [];

  const scoped = resolveScopedDocketId(req, res, docketId, 'BUDGET');
  if (!scoped.ok) return;
  if (scoped.docketId) {
    conditions.push('b.docket_id = ?');
    params.push(scoped.docketId);
  }

  if (financialYear && financialYear !== 'all') {
    conditions.push('b.financial_year = ?');
    params.push(financialYear);
  }

  const rows = db.prepare(`
    SELECT b.*, d.name as docket_name, d.abbreviation as docket_abbreviation
    FROM budgets b
    JOIN dockets d ON b.docket_id = d.id
    WHERE ${conditions.join(' AND ')}
    ORDER BY b.financial_year DESC, b.vote_head_code ASC
  `).all(...params);

  res.json(rows);
});

// Record budget allocation (Finance Officer or Chief Officer)
budgetsRouter.post('/budgets', authenticate, requireRole('finance_officer', 'chief_officer', 'sys_admin', 'governor'), (req: AuthenticatedRequest, res) => {
  if (req.user?.role === 'cecm' && !req.user.permissions.includes('manage_central_treasury')) {
    logAudit({
      userId: req.user.id,
      userName: req.user.full_name,
      userRole: req.user.role,
      action: 'UNAUTHORIZED_CENTRAL_FINANCE_MODIFICATION',
      resourceType: 'BUDGET',
      ipAddress: req.ip,
      details: { path: req.originalUrl },
    });
    return res.status(403).json({
      error: 'Access Denied: CECMs cannot modify centrally controlled County Treasury allocations without explicit Treasury authorization.',
    });
  }
  const { docketId, financialYear, voteHeadCode, voteHeadName, recurrentAllocation, developmentAllocation } = req.body;

  if (!docketId || !financialYear || !voteHeadCode || !voteHeadName) {
    return res.status(400).json({ error: 'Docket, FY, vote head code, and name are required.' });
  }

  if (!enforceDocketScope(req, res, docketId, 'BUDGET', docketId)) return;

  const docketCheck = checkDocketNotSuspended(docketId);
  if (!docketCheck.ok) return res.status(403).json({ error: docketCheck.error });

  const recurrent = Number(recurrentAllocation) || 0;
  const development = Number(developmentAllocation) || 0;
  const total = recurrent + development;

  const id = crypto.randomUUID();

  db.prepare(`
    INSERT INTO budgets (
      id, docket_id, financial_year, vote_head_code, vote_head_name,
      recurrent_allocation, development_allocation, total_allocation, expenditure_recorded
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)
  `).run(id, docketId, financialYear, voteHeadCode.trim(), voteHeadName.trim(), recurrent, development, total);

  logAudit({
    userId: req.user?.id,
    userName: req.user?.full_name,
    userRole: req.user?.role,
    action: 'BUDGET_VOTE_HEAD_CREATED',
    resourceType: 'BUDGET',
    resourceId: id,
    ipAddress: req.ip,
    details: { voteHeadCode, total, financialYear },
  });

  res.status(201).json({ message: 'Budget vote head allocated successfully.', id });
});

// Record expenditure against budget
budgetsRouter.post('/budgets/:id/expenditure', authenticate, requireRole('finance_officer', 'chief_officer'), (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  const { amount, description } = req.body;

  const expAmount = Number(amount);
  if (isNaN(expAmount) || expAmount <= 0) {
    return res.status(400).json({ error: 'Valid expenditure amount is required.' });
  }

  const budget = db.prepare('SELECT * FROM budgets WHERE id = ?').get(id) as any;
  if (!budget) {
    return res.status(404).json({ error: 'Budget line not found.' });
  }
  if (!enforceDocketScope(req, res, budget.docket_id, 'BUDGET', id)) return;

  const docketCheck = checkDocketNotSuspended(budget.docket_id);
  if (!docketCheck.ok) return res.status(403).json({ error: docketCheck.error });

  const newTotal = (budget.expenditure_recorded || 0) + expAmount;
  db.prepare('UPDATE budgets SET expenditure_recorded = ?, updated_at = datetime(\'now\') WHERE id = ?').run(newTotal, id);

  // Central County Event & Live notification
  try {
    CountyEventService.recordEvent({
      eventType: 'expenditure_recorded',
      actingUser: {
        id: req.user?.id ?? 'system',
        fullName: req.user?.full_name ?? 'Finance Officer',
        role: req.user?.role ?? 'finance_officer',
      },
      docketId: budget.docket_id,
      relatedRecordId: id,
      relatedRecordType: 'budget',
      summary: `Expenditure of KES ${expAmount.toLocaleString()} posted against vote head ${budget.vote_head_code} (${budget.vote_head_name}) - ${description || 'Routine voucher'}`,
      details: { amount: expAmount, voteHeadCode: budget.vote_head_code, newTotal, totalAllocation: budget.total_allocation },
      severity: newTotal > budget.total_allocation ? 'warning' : 'info',
    });
  } catch {
    // ignore
  }

  logAudit({
    userId: req.user?.id,
    userName: req.user?.full_name,
    userRole: req.user?.role,
    action: 'EXPENDITURE_POSTED',
    resourceType: 'BUDGET',
    resourceId: id,
    ipAddress: req.ip,
    details: { amount: expAmount, description },
  });

  res.json({ message: 'Expenditure recorded successfully.', currentExpenditure: newTotal });
});
