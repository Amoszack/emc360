import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { db } from './db';

const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
if (!process.env.SESSION_SECRET && (process.env.NODE_ENV === 'production' || process.env.NETLIFY)) {
  console.warn('[EMC 360 Auth] SESSION_SECRET env var is not set; using ephemeral in-memory secret. Set SESSION_SECRET in production to persist sessions across restarts.');
}

export interface UserSession {
  id: string;
  national_id_or_payroll: string;
  full_name: string;
  email: string;
  role: string;
  designation: string;
  docket_id: string | null;
  department_id: string | null;
  assigned_project_id?: string | null;
  permissions: string[];
}

export function hashPassword(password: string): { hash: string; salt: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash, salt };
}

export function verifyPassword(password: string, hash: string, salt: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(derived, 'hex'), Buffer.from(hash, 'hex'));
}

export function generateToken(user: UserSession): string {
  const payload = JSON.stringify({
    uid: user.id,
    exp: Date.now() + 1000 * 60 * 60 * 24, // 24 hours
  });
  const b64Payload = Buffer.from(payload).toString('base64url');
  const signature = crypto.createHmac('sha256', SESSION_SECRET).update(b64Payload).digest('base64url');
  return `${b64Payload}.${signature}`;
}

// Ensure Phase 9 Security Tables exist
try {
  db.exec(`
    CREATE TABLE IF NOT EXISTS revoked_tokens (
      token TEXT PRIMARY KEY,
      revoked_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS login_attempts (
      id TEXT PRIMARY KEY,
      identifier TEXT NOT NULL,
      ip_address TEXT,
      success INTEGER NOT NULL,
      timestamp TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
} catch (e) {
  console.error('[AuthSecurity] Failed to ensure security tables:', e);
}

export function revokeToken(token: string): boolean {
  try {
    const stmt = db.prepare('INSERT OR IGNORE INTO revoked_tokens (token, revoked_at) VALUES (?, datetime(\'now\'))');
    stmt.run(token);
    return true;
  } catch (err) {
    console.error('Failed to revoke token:', err);
    return false;
  }
}

export function isTokenRevoked(token: string): boolean {
  try {
    const row = db.prepare('SELECT token FROM revoked_tokens WHERE token = ?').get(token);
    return Boolean(row);
  } catch {
    return false;
  }
}

export function recordLoginAttempt(identifier: string, ip: string, success: boolean): void {
  try {
    const stmt = db.prepare(`
      INSERT INTO login_attempts (id, identifier, ip_address, success, timestamp)
      VALUES (?, ?, ?, ?, datetime('now'))
    `);
    stmt.run(crypto.randomUUID(), identifier.trim().toLowerCase(), ip, success ? 1 : 0);
  } catch (err) {
    console.error('Failed to record login attempt:', err);
  }
}

export function checkLoginRateLimit(identifier: string, ip: string): { allowed: boolean; remainingLockoutSeconds?: number } {
  try {
    // Check failed attempts in the last 15 minutes (900 seconds)
    const windowMinutes = 15;
    const maxFailedAttempts = 5;

    const stmt = db.prepare(`
      SELECT COUNT(*) as failures, MAX(timestamp) as last_failure
      FROM login_attempts
      WHERE (identifier = ? OR ip_address = ?)
        AND success = 0
        AND timestamp >= datetime('now', '-15 minutes')
    `);
    const result = stmt.get(identifier.trim().toLowerCase(), ip) as { failures: number; last_failure: string } | undefined;

    if (result && result.failures >= maxFailedAttempts) {
      return { allowed: false, remainingLockoutSeconds: 900 };
    }
    return { allowed: true };
  } catch {
    return { allowed: true };
  }
}

export function validatePasswordStrength(password: string): { valid: boolean; error?: string } {
  if (!password || password.length < 8) {
    return { valid: false, error: 'Password must be at least 8 characters long.' };
  }
  if (!/[A-Z]/.test(password)) {
    return { valid: false, error: 'Password must contain at least one uppercase letter (A-Z).' };
  }
  if (!/[a-z]/.test(password)) {
    return { valid: false, error: 'Password must contain at least one lowercase letter (a-z).' };
  }
  if (!/[0-9]/.test(password)) {
    return { valid: false, error: 'Password must contain at least one numeric digit (0-9).' };
  }
  return { valid: true };
}

export function verifyToken(token: string): string | null {
  try {
    if (isTokenRevoked(token)) {
      return null;
    }
    const [b64Payload, signature] = token.split('.');
    if (!b64Payload || !signature) return null;
    const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(b64Payload).digest('base64url');
    const sigBuf = Buffer.from(signature);
    const expectedBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
      return null;
    }
    const data = JSON.parse(Buffer.from(b64Payload, 'base64url').toString('utf-8'));
    if (data.exp < Date.now()) return null;
    return data.uid;
  } catch {
    return null;
  }
}

export function getUserById(id: string): UserSession | null {
  const stmt = db.prepare(`
    SELECT u.id, u.national_id_or_payroll, u.full_name, u.email, u.role, u.designation,
           u.docket_id, u.department_id, u.assigned_project_id, u.is_active, r.permissions
    FROM users u
    JOIN roles r ON u.role = r.role_key
    WHERE u.id = ? AND u.is_active = 1
  `);
  const row = stmt.get(id) as any;
  if (!row) return null;

  return {
    id: row.id,
    national_id_or_payroll: row.national_id_or_payroll,
    full_name: row.full_name,
    email: row.email,
    role: row.role,
    designation: row.designation,
    docket_id: row.docket_id,
    department_id: row.department_id,
    assigned_project_id: row.assigned_project_id || null,
    permissions: JSON.parse(row.permissions || '[]'),
  };
}

export function logAudit(params: {
  userId?: string | null;
  userName?: string | null;
  userRole?: string | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  ipAddress?: string | null;
  details?: any;
}) {
  try {
    const id = crypto.randomUUID();
    const stmt = db.prepare(`
      INSERT INTO audit_logs (id, user_id, user_name, user_role, action, resource_type, resource_id, ip_address, details, timestamp)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    `);
    stmt.run(
      id,
      params.userId || null,
      params.userName || 'System / Unauthenticated',
      params.userRole || null,
      params.action,
      params.resourceType,
      params.resourceId || null,
      params.ipAddress || null,
      params.details ? JSON.stringify(params.details) : null
    );
  } catch (err) {
    console.error('Audit logging error:', err);
  }
}

export interface AuthenticatedRequest extends Request {
  user?: UserSession;
}

export function authenticate(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required. Authorization token missing.' });
  }

  const token = authHeader.substring(7);
  const userId = verifyToken(token);
  if (!userId) {
    return res.status(401).json({ error: 'Invalid or expired session token. Please re-authenticate.' });
  }

  const user = getUserById(userId);
  if (!user) {
    return res.status(401).json({ error: 'Authorized account not found or suspended.' });
  }

  req.user = user;
  next();
}

export function requireRole(...allowedRoles: string[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      logAudit({
        userId: req.user.id,
        userName: req.user.full_name,
        userRole: req.user.role,
        action: 'UNAUTHORIZED_ACCESS_ATTEMPT',
        resourceType: 'ROUTE_GUARD',
        ipAddress: req.ip,
        details: { path: req.originalUrl, requiredRoles: allowedRoles, actualRole: req.user.role },
      });
      return res.status(403).json({
        error: `Access Denied: Action requires one of [${allowedRoles.join(', ')}]. Current role: ${req.user.role}.`,
      });
    }
    next();
  };
}

export function requirePermission(permission: string) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    if (!req.user.permissions.includes(permission)) {
      logAudit({
        userId: req.user.id,
        userName: req.user.full_name,
        userRole: req.user.role,
        action: 'PERMISSION_DENIED',
        resourceType: 'PERMISSION_GUARD',
        ipAddress: req.ip,
        details: { path: req.originalUrl, requiredPermission: permission },
      });
      return res.status(403).json({
        error: `Access Denied: Missing required permission [${permission}].`,
      });
    }
    next();
  };
}

export const COUNTY_WIDE_ROLES = new Set([
  'governor',
  'deputy_governor',
  'sys_admin',
  'auditor',
  'finance_officer',
  'hr_director',
  'hr_officer',
]);

export function isDocketIsolatedUser(user?: UserSession | null): boolean {
  if (!user) return false;
  if (user.role === 'cecm') return true;
  if (COUNTY_WIDE_ROLES.has(user.role)) return false;
  return Boolean(user.docket_id);
}

export function enforceDocketScope(
  req: AuthenticatedRequest,
  res: Response,
  targetDocketId?: string | null,
  resourceType = 'DOCKET_RESOURCE',
  resourceId?: string | null
): boolean {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required.' });
    return false;
  }

  if (req.user.role === 'cecm' && !req.user.docket_id) {
    logAudit({
      userId: req.user.id,
      userName: req.user.full_name,
      userRole: req.user.role,
      action: 'UNAUTHORIZED_CROSS_DOCKET_ACCESS_BLOCKED',
      resourceType,
      resourceId: resourceId ?? targetDocketId ?? null,
      ipAddress: req.ip,
      details: { path: req.originalUrl, reason: 'CECM account has no assigned docket_id', attemptedDocket: targetDocketId },
    });
    res.status(403).json({ error: 'Access denied: CECM account has no assigned docket.' });
    return false;
  }

  if (isDocketIsolatedUser(req.user) && req.user.docket_id) {
    if (targetDocketId && targetDocketId !== req.user.docket_id) {
      logAudit({
        userId: req.user.id,
        userName: req.user.full_name,
        userRole: req.user.role,
        action: 'UNAUTHORIZED_CROSS_DOCKET_ACCESS_BLOCKED',
        resourceType,
        resourceId: resourceId ?? targetDocketId,
        ipAddress: req.ip,
        details: { path: req.originalUrl, attemptedDocket: targetDocketId, assignedDocket: req.user.docket_id },
      });
      res.status(403).json({
        error: 'Access denied: Operational access is strictly isolated to your assigned docket.',
      });
      return false;
    }
  }

  return true;
}

export function resolveScopedDocketId(
  req: AuthenticatedRequest,
  res: Response,
  requestedDocketId?: string | null,
  resourceType = 'DOCKET_QUERY'
): { ok: true; docketId?: string } | { ok: false } {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required.' });
    return { ok: false };
  }

  if (isDocketIsolatedUser(req.user)) {
    if (!req.user.docket_id) {
      logAudit({
        userId: req.user.id,
        userName: req.user.full_name,
        userRole: req.user.role,
        action: 'UNAUTHORIZED_CROSS_DOCKET_ACCESS_BLOCKED',
        resourceType,
        ipAddress: req.ip,
        details: { path: req.originalUrl, reason: 'No assigned docket_id' },
      });
      res.status(403).json({ error: 'Access denied: Account has no assigned docket.' });
      return { ok: false };
    }
    if (requestedDocketId && requestedDocketId !== 'all' && requestedDocketId !== req.user.docket_id) {
      logAudit({
        userId: req.user.id,
        userName: req.user.full_name,
        userRole: req.user.role,
        action: 'UNAUTHORIZED_CROSS_DOCKET_ACCESS_BLOCKED',
        resourceType,
        resourceId: requestedDocketId,
        ipAddress: req.ip,
        details: { path: req.originalUrl, attemptedDocket: requestedDocketId, assignedDocket: req.user.docket_id },
      });
      res.status(403).json({ error: 'Access denied: Cross-docket query blocked.' });
      return { ok: false };
    }
    return { ok: true, docketId: req.user.docket_id };
  }

  return {
    ok: true,
    docketId: requestedDocketId && requestedDocketId !== 'all' ? requestedDocketId : undefined,
  };
}

export const PROJECT_ASSIGNED_ROLES = new Set([
  'field_officer',
  'field_inspector',
  'engineer',
]);

export function isProjectAssignedUser(user?: UserSession | null): boolean {
  if (!user) return false;
  return PROJECT_ASSIGNED_ROLES.has(user.role);
}

export function getAssignedProjectIdsForUser(userId: string): string[] {
  try {
    const ids = new Set<string>();
    const directRows = db.prepare(
      'SELECT id FROM projects WHERE assigned_field_officer_id = ? OR assigned_engineer_id = ?'
    ).all(userId, userId) as Array<{ id: string }>;
    for (const r of directRows) ids.add(r.id);

    const userRow = db.prepare('SELECT assigned_project_id FROM users WHERE id = ?').get(userId) as { assigned_project_id?: string | null } | undefined;
    if (userRow?.assigned_project_id) {
      ids.add(userRow.assigned_project_id);
    }

    const assignRows = db.prepare('SELECT project_id FROM project_assignments WHERE user_id = ?').all(userId) as Array<{ project_id: string }>;
    for (const r of assignRows) ids.add(r.project_id);

    try {
      const fieldRows = db.prepare(
        'SELECT project_id FROM field_assignments WHERE officer_user_id = ? OR engineer_user_id = ?'
      ).all(userId, userId) as Array<{ project_id: string }>;
      for (const r of fieldRows) ids.add(r.project_id);
    } catch {
      // field_assignments table may not exist yet during early boot
    }

    return Array.from(ids);
  } catch {
    return [];
  }
}

export function isProjectAssignedToUser(userId: string, projectId: string): boolean {
  return getAssignedProjectIdsForUser(userId).includes(projectId);
}

export function enforceProjectAssignmentScope(
  req: AuthenticatedRequest,
  res: Response,
  projectId: string,
  resourceType = 'PROJECT',
  resourceId?: string | null
): boolean {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required.' });
    return false;
  }

  const project = db.prepare('SELECT id, docket_id FROM projects WHERE id = ?').get(projectId) as { id: string; docket_id: string } | undefined;
  if (project) {
    if (!enforceDocketScope(req, res, project.docket_id, resourceType, resourceId ?? projectId)) {
      return false;
    }
  }

  if (isProjectAssignedUser(req.user)) {
    if (!isProjectAssignedToUser(req.user.id, projectId)) {
      logAudit({
        userId: req.user.id,
        userName: req.user.full_name,
        userRole: req.user.role,
        action: 'UNAUTHORIZED_PROJECT_ACCESS_BLOCKED',
        resourceType,
        resourceId: resourceId ?? projectId,
        ipAddress: req.ip,
        details: {
          path: req.originalUrl,
          role: req.user.role,
          attemptedProjectId: projectId,
          reason: 'Field Officers and Engineers may only access projects assigned to them.',
        },
      });
      res.status(403).json({
        error: 'Access Denied: Field Officers and Engineers may only access projects explicitly assigned to them.',
      });
      return false;
    }
  }

  return true;
}


