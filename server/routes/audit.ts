import { Router } from 'express';
import { db } from '../db';
import { authenticate, AuthenticatedRequest, requireRole } from '../auth';

export const auditRouter = Router();

// Immutable Audit Logs view
auditRouter.get('/audit-logs', authenticate, requireRole('sys_admin', 'governor', 'deputy_governor', 'auditor'), (req: AuthenticatedRequest, res) => {
  const { resourceType, action, limit = '50' } = req.query as {
    resourceType?: string;
    action?: string;
    limit?: string;
  };

  const conditions: string[] = ['1=1'];
  const params: any[] = [];

  if (resourceType && resourceType !== 'all') {
    conditions.push('resource_type = ?');
    params.push(resourceType);
  }

  if (action && action !== 'all') {
    conditions.push('action LIKE ?');
    params.push(`%${action}%`);
  }

  const query = `
    SELECT * FROM audit_logs
    WHERE ${conditions.join(' AND ')}
    ORDER BY timestamp DESC
    LIMIT ?
  `;
  params.push(Math.min(200, parseInt(limit, 10) || 50));

  const rows = db.prepare(query).all(...params);

  res.json({
    logs: rows.map((r: any) => ({
      ...r,
      details: r.details ? JSON.parse(r.details) : null,
    })),
  });
});
