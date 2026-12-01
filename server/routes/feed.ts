import { Router } from 'express';
import { db } from '../db';
import { authenticate, AuthenticatedRequest, resolveScopedDocketId } from '../auth';

export const feedRouter = Router();

// County Executive Live Feed endpoint
feedRouter.get('/feed', authenticate, (req: AuthenticatedRequest, res) => {
  const { docketId, severity, limit = '30' } = req.query as {
    docketId?: string;
    severity?: string;
    limit?: string;
  };

  const scope = resolveScopedDocketId(req, res, docketId, 'ACTIVITY_FEED');
  if (!scope.ok) return;

  const conditions: string[] = ['1=1'];
  const params: any[] = [];

  if (scope.docketId) {
    conditions.push('(f.docket_id = ? OR f.docket_id IS NULL)');
    params.push(scope.docketId);
  }

  if (severity && severity !== 'all') {
    conditions.push('f.severity = ?');
    params.push(severity);
  }

  const query = `
    SELECT f.*, d.name as docket_name, d.abbreviation as docket_abbreviation
    FROM activity_feed f
    LEFT JOIN dockets d ON f.docket_id = d.id
    WHERE ${conditions.join(' AND ')}
    ORDER BY f.created_at DESC
    LIMIT ?
  `;
  params.push(Math.min(100, parseInt(limit, 10) || 30));

  const items = db.prepare(query).all(...params);

  res.json({
    connected: true,
    feedSource: 'County Executive Event Registry (SQLite Persistent Engine)',
    count: items.length,
    items,
  });
});
