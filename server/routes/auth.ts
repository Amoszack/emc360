import { Router } from 'express';
import crypto from 'node:crypto';
import { db } from '../db';
import {
  hashPassword,
  verifyPassword,
  generateToken,
  getUserById,
  logAudit,
  authenticate,
  requireRole,
  AuthenticatedRequest,
  recordLoginAttempt,
  checkLoginRateLimit,
  revokeToken,
  validatePasswordStrength,
} from '../auth';

export const authRouter = Router();

// Check system initialization state
authRouter.get('/system/status', (req, res) => {
  const userCountStmt = db.prepare("SELECT COUNT(*) as count FROM users WHERE id != 'system-provisioner'");
  const userCount = (userCountStmt.get() as { count: number }).count;

  const docketCountStmt = db.prepare('SELECT COUNT(*) as count FROM dockets');
  const docketCount = (docketCountStmt.get() as { count: number }).count;

  res.json({
    initialized: userCount > 0,
    totalUsers: userCount,
    county: 'Elgeyo-Marakwet County Government',
    countyCode: '028',
    headquarters: 'Iten, Kenya',
    docketsConfigured: docketCount,
    storageEngine: 'SQLite Persistent Relational Database (WAL Mode)',
    databaseLocation: 'data/emc360.db',
  });
});

// Safe first-time Administrator Provisioning
authRouter.post('/auth/setup-admin', (req, res) => {
  const userCountStmt = db.prepare("SELECT COUNT(*) as count FROM users WHERE id != 'system-provisioner'");
  const userCount = (userCountStmt.get() as { count: number }).count;

  if (userCount > 0) {
    return res.status(403).json({
      error: 'System is already provisioned. Initial administrator setup is locked. Please log in or contact the authorized System Administrator.',
    });
  }

  const { nationalId, fullName, email, password, designation, phone } = req.body;

  if (!nationalId || !fullName || !email || !password) {
    return res.status(400).json({ error: 'Missing required credentials for initial administrator setup.' });
  }

  if (password.length < 8) {
    return res.status(400).json({ error: 'Security policy: Password must be at least 8 characters long.' });
  }

  const userId = crypto.randomUUID();
  const { hash, salt } = hashPassword(password);

  const insert = db.prepare(`
    INSERT INTO users (
      id, national_id_or_payroll, full_name, email, role, designation,
      password_hash, salt, phone, is_active
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
  `);

  insert.run(
    userId,
    nationalId.trim(),
    fullName.trim(),
    email.trim().toLowerCase(),
    'sys_admin',
    designation || 'Director of ICT & Records / System Administrator',
    hash,
    salt,
    phone || null
  );

  logAudit({
    userId,
    userName: fullName,
    userRole: 'sys_admin',
    action: 'INITIAL_SYSTEM_PROVISIONED',
    resourceType: 'SYSTEM',
    resourceId: userId,
    ipAddress: req.ip,
    details: { email, nationalId },
  });

  const user = getUserById(userId);
  if (!user) {
    return res.status(500).json({ error: 'Failed to retrieve provisioned administrator.' });
  }

  const token = generateToken(user);
  res.json({
    message: 'Authorized County Administrator successfully provisioned.',
    token,
    user,
  });
});

// Standard User Login with Brute-Force Rate Limiting
authRouter.post('/auth/login', (req, res) => {
  const { identifier, password } = req.body;
  if (!identifier || !password) {
    return res.status(400).json({ error: 'National ID/Payroll Number/Email and password are required.' });
  }

  const clientIp = req.ip || req.socket.remoteAddress || 'unknown';

  // 1. Check Brute-Force Rate Limiting (5 failures in 15 mins)
  const rateLimitStatus = checkLoginRateLimit(identifier, clientIp);
  if (!rateLimitStatus.allowed) {
    logAudit({
      action: 'LOGIN_BLOCKED_RATE_LIMIT',
      resourceType: 'AUTH_SECURITY',
      ipAddress: clientIp,
      details: { identifier, reason: 'Exceeded 5 consecutive failed login attempts in 15 minutes.' },
    });
    return res.status(429).json({
      error: 'Security Lockout: Account temporarily restricted due to multiple failed authentication attempts. Please wait 15 minutes before retrying.',
      lockoutSeconds: rateLimitStatus.remainingLockoutSeconds,
    });
  }

  const stmt = db.prepare(`
    SELECT * FROM users
    WHERE (LOWER(email) = LOWER(?) OR national_id_or_payroll = ?) AND is_active = 1
  `);
  const userRow = stmt.get(identifier.trim(), identifier.trim()) as any;

  if (!userRow) {
    recordLoginAttempt(identifier, clientIp, false);
    logAudit({
      action: 'LOGIN_FAILED_UNKNOWN_USER',
      resourceType: 'AUTH',
      ipAddress: clientIp,
      details: { identifier },
    });
    return res.status(401).json({ error: 'Invalid institutional credentials or account suspended.' });
  }

  const valid = verifyPassword(password, userRow.password_hash, userRow.salt);
  if (!valid) {
    recordLoginAttempt(identifier, clientIp, false);
    logAudit({
      userId: userRow.id,
      userName: userRow.full_name,
      userRole: userRow.role,
      action: 'LOGIN_FAILED_BAD_PASSWORD',
      resourceType: 'AUTH',
      ipAddress: clientIp,
    });
    return res.status(401).json({ error: 'Invalid institutional credentials.' });
  }

  // Record successful login
  recordLoginAttempt(identifier, clientIp, true);

  // Update last login
  db.prepare("UPDATE users SET last_login_at = datetime('now') WHERE id = ?").run(userRow.id);

  logAudit({
    userId: userRow.id,
    userName: userRow.full_name,
    userRole: userRow.role,
    action: 'LOGIN_SUCCESS',
    resourceType: 'AUTH',
    ipAddress: clientIp,
  });

  const user = getUserById(userRow.id)!;
  const token = generateToken(user);

  res.json({
    token,
    user,
  });
});

// Secure User Logout & Token Revocation
authRouter.post('/auth/logout', authenticate, (req: AuthenticatedRequest, res) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.substring(7);
    revokeToken(token);
  }

  if (req.user) {
    logAudit({
      userId: req.user.id,
      userName: req.user.full_name,
      userRole: req.user.role,
      action: 'LOGOUT_SUCCESS',
      resourceType: 'AUTH',
      ipAddress: req.ip,
    });
  }

  res.json({ success: true, message: 'Session successfully revoked. You have been logged out securely.' });
});

// Password Change with Strength Policy Enforcement
authRouter.post('/auth/change-password', authenticate, (req: AuthenticatedRequest, res) => {
  const { currentPassword, newPassword } = req.body;
  if (!currentPassword || !newPassword) {
    return res.status(400).json({ error: 'Current password and new password are required.' });
  }

  // Validate password complexity
  const policy = validatePasswordStrength(newPassword);
  if (!policy.valid) {
    return res.status(400).json({ error: policy.error });
  }

  const userRow = db.prepare('SELECT password_hash, salt FROM users WHERE id = ?').get(req.user!.id) as any;
  if (!userRow) {
    return res.status(404).json({ error: 'User record not found.' });
  }

  const matches = verifyPassword(currentPassword, userRow.password_hash, userRow.salt);
  if (!matches) {
    logAudit({
      userId: req.user!.id,
      userName: req.user!.full_name,
      userRole: req.user!.role,
      action: 'PASSWORD_CHANGE_FAILED_WRONG_CURRENT',
      resourceType: 'AUTH_SECURITY',
      ipAddress: req.ip,
    });
    return res.status(401).json({ error: 'Current password provided is incorrect.' });
  }

  const { hash, salt } = hashPassword(newPassword);
  db.prepare(`
    UPDATE users
    SET password_hash = ?, salt = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(hash, salt, req.user!.id);

  // Revoke current token so user re-authenticates or maintains new credentials
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    revokeToken(authHeader.substring(7));
  }

  logAudit({
    userId: req.user!.id,
    userName: req.user!.full_name,
    userRole: req.user!.role,
    action: 'PASSWORD_CHANGE_SUCCESS',
    resourceType: 'AUTH_SECURITY',
    ipAddress: req.ip,
  });

  const refreshedUser = getUserById(req.user!.id)!;
  const newToken = generateToken(refreshedUser);

  res.json({
    success: true,
    message: 'Password successfully updated in compliance with county security policy.',
    token: newToken,
  });
});

// Current User Profile
authRouter.get('/auth/me', authenticate, (req: AuthenticatedRequest, res) => {
  res.json({ user: req.user });
});

// Roles List
authRouter.get('/auth/roles', (req, res) => {
  const rows = db.prepare('SELECT role_key, display_title, description, hierarchy_level FROM roles ORDER BY hierarchy_level DESC').all();
  res.json(rows);
});

// Seed authorized cadre accounts for testing and evaluation of government roles (restricted to sys_admin)
authRouter.post('/auth/seed-cadres', authenticate, requireRole('sys_admin'), (req: AuthenticatedRequest, res) => {
  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_CADRE_SEED !== 'true') {
    return res.status(403).json({
      error: 'Cadre evaluation seeding is disabled in production environments.',
    });
  }
  const defaultPassword = 'EMC360@County2026';
  const { hash, salt } = hashPassword(defaultPassword);

  const cadreAccounts = [
    {
      id: 'usr-gov-001',
      payroll: 'EMC/EXEC/001',
      name: 'H.E. Wisley Rotich',
      email: 'governor@elgeyomarakwet.go.ke',
      role: 'governor',
      designation: 'Governor, Elgeyo-Marakwet County',
      docketId: null,
      phone: '+254 700 028 001',
    },
    {
      id: 'usr-depgov-002',
      payroll: 'EMC/EXEC/002',
      name: 'H.E. Prof. Grace Cheserek',
      email: 'deputy.governor@elgeyomarakwet.go.ke',
      role: 'deputy_governor',
      designation: 'Deputy Governor, Elgeyo-Marakwet County',
      docketId: null,
      phone: '+254 700 028 002',
    },
    {
      id: 'usr-cecm-water',
      payroll: 'EMC/CECM/014',
      name: 'Jason Lagat',
      email: 'cecm.water@elgeyomarakwet.go.ke',
      role: 'cecm',
      designation: 'CECM — Water, Environment & Climate Change',
      docketId: 'water-environment',
      phone: '+254 700 028 014',
    },
    {
      id: 'usr-cecm-roads',
      payroll: 'EMC/CECM/020',
      name: 'Edwin Seroney',
      email: 'cecm.roads@elgeyomarakwet.go.ke',
      role: 'cecm',
      designation: 'CECM — Roads, Public Works & Transport',
      docketId: 'roads-public-works',
      phone: '+254 700 028 020',
    },
    {
      id: 'usr-cecm-finance',
      payroll: 'EMC/CECM/011',
      name: 'Alpha K. Mayayo',
      email: 'cecm.finance@elgeyomarakwet.go.ke',
      role: 'cecm',
      designation: 'CECM — Finance & Economic Planning',
      docketId: 'finance-planning',
      phone: '+254 700 028 011',
    },
    {
      id: 'usr-co-finance',
      payroll: 'EMC/CO/021',
      name: 'CPA Robert Chelimo',
      email: 'co.finance@elgeyomarakwet.go.ke',
      role: 'chief_officer',
      designation: 'Chief Officer — Finance & Economic Planning',
      docketId: 'finance-planning',
      phone: '+254 700 028 021',
    },
    {
      id: 'usr-co-water',
      payroll: 'EMC/CO/033',
      name: 'Eng. Timothy Kiprono',
      email: 'co.water@elgeyomarakwet.go.ke',
      role: 'chief_officer',
      designation: 'Chief Officer — Water & Natural Resources',
      docketId: 'water-environment',
      phone: '+254 700 028 033',
    },
    {
      id: 'usr-pm-keiyo',
      payroll: 'EMC/ENG/045',
      name: 'Brenda Cherono',
      email: 'pm.cherono@elgeyomarakwet.go.ke',
      role: 'project_manager',
      designation: 'Senior Project Engineer (Keiyo Escarpment)',
      docketId: 'roads-public-works',
      phone: '+254 700 028 045',
    },
    {
      id: 'usr-finance-01',
      payroll: 'EMC/FIN/012',
      name: 'Kipkemoi Biwott',
      email: 'finance.officer@elgeyomarakwet.go.ke',
      role: 'finance_officer',
      designation: 'Principal County Finance Officer',
      docketId: 'finance-planning',
      phone: '+254 700 028 012',
    },
    {
      id: 'usr-inspector-01',
      payroll: 'EMC/INSP/078',
      name: 'Kipruto Komen',
      email: 'inspector.komen@elgeyomarakwet.go.ke',
      role: 'field_inspector',
      designation: 'Senior County Field Quality Inspector',
      docketId: null,
      phone: '+254 700 028 078',
    },
    {
      id: 'usr-auditor-01',
      payroll: 'EMC/AUDIT/009',
      name: 'Mercy Jebet',
      email: 'internal.audit@elgeyomarakwet.go.ke',
      role: 'auditor',
      designation: 'Chief Internal Auditor & Compliance Reviewer',
      docketId: null,
      phone: '+254 700 028 009',
    },
    {
      id: 'usr-sysadmin-01',
      payroll: 'EMC/ICT/001',
      name: 'Kipchumba Tanui',
      email: 'admin.ict@elgeyomarakwet.go.ke',
      role: 'sys_admin',
      designation: 'Director of ICT & System Administration',
      docketId: null,
      phone: '+254 700 028 099',
    },
    {
      id: 'usr-hr-director',
      payroll: 'EMC/HRM/001',
      name: 'Jane Chesire',
      email: 'hr.director@elgeyomarakwet.go.ke',
      role: 'hr_director',
      designation: 'Director of Human Resource Management',
      docketId: 'public-service-admin',
      phone: '+254 711 028 001',
    },
    {
      id: 'usr-hr-officer',
      payroll: 'EMC/HRM/015',
      name: 'Festus Kiprop',
      email: 'hr.officer@elgeyomarakwet.go.ke',
      role: 'hr_officer',
      designation: 'Principal Human Resource Officer',
      docketId: 'public-service-admin',
      phone: '+254 722 028 015',
    }
  ];

  const insert = db.prepare(`
    INSERT OR REPLACE INTO users (
      id, national_id_or_payroll, full_name, email, role, designation,
      docket_id, password_hash, salt, phone, is_active
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
  `);

  for (const acc of cadreAccounts) {
    insert.run(
      acc.id,
      acc.payroll,
      acc.name,
      acc.email,
      acc.role,
      acc.designation,
      acc.docketId,
      hash,
      salt,
      acc.phone
    );
  }

  // Update docket assigned officials
  db.prepare("UPDATE dockets SET cecm_user_id = 'usr-cecm-water', chief_officer_user_id = 'usr-co-water' WHERE id = 'water-environment'").run();
  db.prepare("UPDATE dockets SET cecm_user_id = 'usr-cecm-roads' WHERE id = 'roads-public-works'").run();
  db.prepare("UPDATE dockets SET cecm_user_id = 'usr-cecm-finance', chief_officer_user_id = 'usr-co-finance' WHERE id = 'finance-planning'").run();

  logAudit({
    action: 'SEED_OFFICIAL_CADRES',
    resourceType: 'SYSTEM',
    details: { accountsProvisioned: cadreAccounts.length, defaultPasswordHint: 'EMC360@County2026' },
  });

  res.json({
    message: 'Authorized County Cadres seeded successfully.',
    accounts: cadreAccounts.map(a => ({
      name: a.name,
      payroll: a.payroll,
      email: a.email,
      role: a.role,
      designation: a.designation,
      docketId: a.docketId,
    })),
    note: 'Initial password for official evaluation accounts is: EMC360@County2026',
  });
});
