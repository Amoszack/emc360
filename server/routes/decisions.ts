import { Router } from 'express';
import crypto from 'node:crypto';
import { db } from '../db';
import { authenticate, AuthenticatedRequest, requireRole, logAudit, enforceDocketScope, resolveScopedDocketId } from '../auth';
import { checkDocketNotSuspended } from './dockets';
import { CountyEventService } from '../services/CountyEventService';

export const decisionsRouter = Router();

// List executive decisions
decisionsRouter.get('/decisions', authenticate, (req: AuthenticatedRequest, res) => {
  const { status, docketId } = req.query as { status?: string; docketId?: string };

  const conditions: string[] = ['1=1'];
  const params: any[] = [];

  const scoped = resolveScopedDocketId(req, res, docketId, 'EXECUTIVE_DECISION');
  if (!scoped.ok) return;
  if (scoped.docketId) {
    conditions.push('ed.docket_id = ?');
    params.push(scoped.docketId);
  }

  if (status && status !== 'all') {
    conditions.push('ed.status = ?');
    params.push(status);
  }

  const rows = db.prepare(`
    SELECT ed.*, d.name as docket_name, d.abbreviation as docket_abbreviation,
           req.full_name as requested_by_name, req.role as requested_by_role
    FROM executive_decisions ed
    JOIN dockets d ON ed.docket_id = d.id
    JOIN users req ON ed.requested_by_id = req.id
    WHERE ${conditions.join(' AND ')}
    ORDER BY ed.created_at DESC
  `).all(...params);

  res.json(rows);
});

// Create Executive Decision Request (CECMs, Chief Officers, Governor)
decisionsRouter.post('/decisions', authenticate, (req: AuthenticatedRequest, res) => {
  const { title, docketId, category, priority, summary, financialImplication } = req.body;

  if (!title || !docketId || !summary) {
    return res.status(400).json({ error: 'Title, docket, and decision summary are required.' });
  }

  if (!enforceDocketScope(req, res, docketId, 'EXECUTIVE_DECISION', docketId)) return;

  const docketCheck = checkDocketNotSuspended(docketId);
  if (!docketCheck.ok) return res.status(403).json({ error: docketCheck.error });

  const id = crypto.randomUUID();
  const count = (db.prepare('SELECT COUNT(*) as count FROM executive_decisions').get() as any).count + 1;
  const decisionNumber = `EMC/ED/${new Date().getFullYear()}/${String(count).padStart(4, '0')}`;

  db.prepare(`
    INSERT INTO executive_decisions (
      id, decision_number, title, docket_id, category, priority, summary,
      financial_implication, status, requested_by_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending_governor', ?)
  `).run(
    id,
    decisionNumber,
    title.trim(),
    docketId,
    category || 'policy_directive',
    priority || 'medium',
    summary.trim(),
    Number(financialImplication) || 0,
    req.user?.id ?? null
  );

  // Central County Event & Live Feed
  CountyEventService.recordEvent({
    eventType: 'executive_decision_submitted',
    actingUser: {
      id: req.user?.id ?? 'system',
      fullName: req.user?.full_name ?? 'County Officer',
      role: req.user?.role ?? 'officer',
    },
    docketId,
    relatedRecordId: id,
    relatedRecordType: 'executive_decision',
    summary: `Executive Memo submitted to Governor: "${title}" (${decisionNumber}) by ${req.user?.full_name ?? 'County Officer'}`,
    severity: 'warning',
    visibility: 'county_wide',
  });

  logAudit({
    userId: req.user?.id,
    userName: req.user?.full_name,
    userRole: req.user?.role,
    action: 'EXECUTIVE_DECISION_SUBMITTED',
    resourceType: 'EXECUTIVE_DECISION',
    resourceId: id,
    ipAddress: req.ip,
  });

  res.status(201).json({
    message: 'Executive Decision memo submitted to H.E. The Governor.',
    id,
    decisionNumber,
  });
});

// Governor acts on Executive Decision (Approve / Decline)
decisionsRouter.post('/decisions/:id/action', authenticate, requireRole('governor', 'deputy_governor'), (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  const { action, comment } = req.body; // action: 'approved_by_governor' | 'declined'

  if (!['approved_by_governor', 'declined'].includes(action)) {
    return res.status(400).json({ error: 'Action must be approved_by_governor or declined' });
  }

  const decision = db.prepare('SELECT * FROM executive_decisions WHERE id = ?').get(id) as any;
  if (!decision) {
    return res.status(404).json({ error: 'Executive decision memo not found.' });
  }

  db.prepare(`
    UPDATE executive_decisions SET
      status = ?,
      governor_comment = ?,
      decision_date = datetime('now'),
      updated_at = datetime('now')
    WHERE id = ?
  `).run(action, comment || null, id);

  // Central County Event & Live notification
  CountyEventService.recordEvent({
    eventType: action === 'approved_by_governor' ? 'executive_decision_approved' : 'executive_decision_rejected',
    actingUser: {
      id: req.user?.id ?? 'system',
      fullName: req.user?.full_name ?? 'Governor',
      role: req.user?.role ?? 'governor',
    },
    docketId: decision.docket_id,
    relatedRecordId: id,
    relatedRecordType: 'executive_decision',
    summary: `H.E. The Governor ${action === 'approved_by_governor' ? 'APPROVED' : 'DECLINED'} Executive Memo ${decision.decision_number}: "${decision.title}".`,
    previousStatus: 'pending_governor',
    newStatus: action,
    severity: action === 'approved_by_governor' ? 'success' : 'critical',
    visibility: 'county_wide',
  });

  logAudit({
    userId: req.user?.id,
    userName: req.user?.full_name,
    userRole: req.user?.role,
    action: `EXECUTIVE_DECISION_${action.toUpperCase()}`,
    resourceType: 'EXECUTIVE_DECISION',
    resourceId: id,
    ipAddress: req.ip,
  });

  res.json({ message: `Executive Decision ${action === 'approved_by_governor' ? 'approved' : 'declined'} successfully.` });
});
