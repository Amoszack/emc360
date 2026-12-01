import { Router } from 'express';
import crypto from 'node:crypto';
import { db } from '../db';
import { authenticate, AuthenticatedRequest, requireRole, hashPassword, logAudit } from '../auth';
import { IctProvisioningService } from '../services/IctProvisioningService';

export const usersRouter = Router();

// =========================================================================
// SECTION 1: COUNTY ICT ADMINISTRATOR — CECM REGISTRATION AUTHORITY
// Strictly restricted to County ICT Administrator ('sys_admin')
// =========================================================================

// ICT Admin Dashboard Summary
usersRouter.get('/ict/dashboard', authenticate, requireRole('sys_admin'), (req: AuthenticatedRequest, res) => {
  try {
    const summary = IctProvisioningService.getIctDashboardSummary();
    res.json(summary);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to load ICT dashboard summary.' });
  }
});

// Provision CECM Account and bind to County Docket
usersRouter.post('/ict/cecms', authenticate, requireRole('sys_admin'), (req: AuthenticatedRequest, res) => {
  try {
    const result = IctProvisioningService.provisionCecm(
      req.body,
      { id: req.user!.id, full_name: req.user!.full_name, role: req.user!.role },
      req.ip
    );
    res.status(201).json(result);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// Update CECM Account & Docket Assignment
usersRouter.put('/ict/cecms/:id', authenticate, requireRole('sys_admin'), (req: AuthenticatedRequest, res) => {
  try {
    const result = IctProvisioningService.updateCecm(
      req.params.id,
      req.body,
      { id: req.user!.id, full_name: req.user!.full_name, role: req.user!.role },
      req.ip
    );
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// Toggle CECM Activation Status (Suspend / Reactivate)
usersRouter.post('/ict/cecms/:id/toggle-status', authenticate, requireRole('sys_admin'), (req: AuthenticatedRequest, res) => {
  try {
    const result = IctProvisioningService.toggleCecmStatus(
      req.params.id,
      { id: req.user!.id, full_name: req.user!.full_name, role: req.user!.role },
      req.ip
    );
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// Resend Onboarding Invitation for CECM
usersRouter.post('/ict/cecms/:id/resend-invite', authenticate, requireRole('sys_admin'), (req: AuthenticatedRequest, res) => {
  try {
    const result = IctProvisioningService.resendCecmInvite(
      req.params.id,
      { id: req.user!.id, full_name: req.user!.full_name, role: req.user!.role },
      req.ip
    );
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// =========================================================================
// SECTION 1B: SENIOR LEADERSHIP & HR ADMINISTRATOR PROVISIONING AUTHORITY
// Restricted strictly to County ICT Administrator ('sys_admin')
// Supported: Governor, Deputy Governor, CECMs, HR Administrators
// =========================================================================

// List Senior Leadership & HR Administrators Roster
usersRouter.get('/ict/senior-accounts', authenticate, requireRole('sys_admin'), (req: AuthenticatedRequest, res) => {
  try {
    const data = IctProvisioningService.getSeniorLeadershipAndHrRoster();
    res.json(data);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to load senior leadership roster.' });
  }
});

// Controlled Provisioning for Governor, Deputy Governor, CECM, or HR Admin
usersRouter.post('/ict/senior-accounts', authenticate, requireRole('sys_admin'), (req: AuthenticatedRequest, res) => {
  try {
    const result = IctProvisioningService.provisionSeniorAccount(
      req.body,
      { id: req.user!.id, full_name: req.user!.full_name, role: req.user!.role },
      req.ip
    );
    res.status(201).json(result);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// Update Senior Leadership / HR Administrator Account
usersRouter.put('/ict/senior-accounts/:id', authenticate, requireRole('sys_admin'), (req: AuthenticatedRequest, res) => {
  try {
    const result = IctProvisioningService.updateSeniorAccount(
      req.params.id,
      req.body,
      { id: req.user!.id, full_name: req.user!.full_name, role: req.user!.role },
      req.ip
    );
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// Toggle Status (Suspend / Reactivate) for Senior Leadership or HR Admin
usersRouter.post('/ict/senior-accounts/:id/toggle-status', authenticate, requireRole('sys_admin'), (req: AuthenticatedRequest, res) => {
  try {
    const result = IctProvisioningService.toggleSeniorAccountStatus(
      req.params.id,
      { id: req.user!.id, full_name: req.user!.full_name, role: req.user!.role },
      req.ip
    );
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// Resend Onboarding Invitation with Fresh Hashed Token
usersRouter.post('/ict/senior-accounts/:id/resend-invite', authenticate, requireRole('sys_admin'), (req: AuthenticatedRequest, res) => {
  try {
    const result = IctProvisioningService.resendSeniorAccountInvite(
      req.params.id,
      { id: req.user!.id, full_name: req.user!.full_name, role: req.user!.role },
      req.ip
    );
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// =========================================================================
// SECTION 2: CECM DEPARTMENTAL USER MANAGEMENT
// Accessible to CECM (for their assigned docket) and ICT Admin
// =========================================================================

// List Departmental Users under CECM's Docket
usersRouter.get('/cecm/departmental-users', authenticate, requireRole('cecm', 'sys_admin'), (req: AuthenticatedRequest, res) => {
  try {
    let docketId = req.user?.docket_id;
    // If sys_admin is viewing, allow querying specific docket via query param
    if (req.user?.role === 'sys_admin' && req.query.docketId) {
      docketId = req.query.docketId as string;
    }

    if (!docketId) {
      return res.status(400).json({ error: 'No docket portfolio associated with this session.' });
    }

    const data = IctProvisioningService.getDepartmentalUsers({
      id: req.user!.id,
      docket_id: docketId,
      role: req.user!.role,
    });
    res.json(data);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// Register new Departmental User
usersRouter.post('/cecm/departmental-users', authenticate, requireRole('cecm', 'sys_admin'), (req: AuthenticatedRequest, res) => {
  try {
    let docketId = req.user?.docket_id;
    if (req.user?.role === 'sys_admin' && req.body.docketId) {
      docketId = req.body.docketId;
    }

    if (!docketId) {
      return res.status(400).json({ error: 'No docket portfolio specified for departmental registration.' });
    }

    const result = IctProvisioningService.provisionDepartmentalUser(
      req.body,
      {
        id: req.user!.id,
        full_name: req.user!.full_name,
        role: req.user!.role,
        docket_id: docketId,
      },
      req.ip
    );
    res.status(201).json(result);
  } catch (err: any) {
    res.status(403).json({ error: err.message });
  }
});

// Update Departmental User
usersRouter.put('/cecm/departmental-users/:id', authenticate, requireRole('cecm', 'sys_admin'), (req: AuthenticatedRequest, res) => {
  try {
    const result = IctProvisioningService.updateDepartmentalUser(
      req.params.id,
      req.body,
      {
        id: req.user!.id,
        full_name: req.user!.full_name,
        role: req.user!.role,
        docket_id: req.user!.docket_id,
      },
      req.ip
    );
    res.json(result);
  } catch (err: any) {
    res.status(403).json({ error: err.message });
  }
});

// Toggle Departmental User Activation Status
usersRouter.post('/cecm/departmental-users/:id/toggle-status', authenticate, requireRole('cecm', 'sys_admin'), (req: AuthenticatedRequest, res) => {
  try {
    const result = IctProvisioningService.toggleDepartmentalUserStatus(
      req.params.id,
      {
        id: req.user!.id,
        full_name: req.user!.full_name,
        role: req.user!.role,
        docket_id: req.user!.docket_id,
      },
      req.ip
    );
    res.json(result);
  } catch (err: any) {
    res.status(403).json({ error: err.message });
  }
});

// =========================================================================
// SECTION 3: ONBOARDING INVITATION TOKEN REDEMPTION (PUBLIC)
// =========================================================================

// Validate Onboarding Invitation Token
usersRouter.get('/auth/invitation/:token', (req, res) => {
  try {
    const data = IctProvisioningService.validateInvitationToken(req.params.token);
    res.json(data);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// Complete Onboarding Invitation Setup with Official Password
usersRouter.post('/auth/invitation/:token/complete-setup', (req, res) => {
  try {
    const { password } = req.body;
    if (!password) {
      return res.status(400).json({ error: 'Official institutional password is required.' });
    }
    const result = IctProvisioningService.completeInvitationSetup(req.params.token, password, req.ip);
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// =========================================================================
// SECTION 4: GENERAL USERS DIRECTORY & RBAC COMPLIANCE
// =========================================================================

// List users (System Admin, Governor, Deputy Governor, or scoped to CECM's docket)
usersRouter.get('/users', authenticate, (req: AuthenticatedRequest, res) => {
  const user = req.user!;

  // Sys Admin, Governor, Deputy Governor, Auditor see all users
  if (['sys_admin', 'governor', 'deputy_governor', 'auditor'].includes(user.role)) {
    const users = db.prepare(`
      SELECT u.id, u.national_id_or_payroll, u.full_name, u.email, u.role,
             u.designation, u.docket_id, u.department_id, u.phone, u.is_active,
             u.sub_county, u.ward, u.assigned_project_id,
             u.invitation_status, u.invitation_token,
             u.last_login_at, u.created_at,
             d.name as docket_name, d.abbreviation as docket_abbreviation,
             r.display_title as role_title
      FROM users u
      LEFT JOIN dockets d ON u.docket_id = d.id
      LEFT JOIN roles r ON u.role = r.role_key
      ORDER BY u.created_at DESC
    `).all();
    return res.json(users);
  }

  // CECM or docket-scoped officer strictly sees only users registered under their own docket
  if (user.role === 'cecm' || (!['sys_admin', 'governor', 'deputy_governor', 'auditor', 'finance_officer', 'hr_director', 'hr_officer'].includes(user.role) && user.docket_id)) {
    if (!user.docket_id) {
      return res.json([]);
    }
    const users = db.prepare(`
      SELECT u.id, u.national_id_or_payroll, u.full_name, u.email, u.role,
             u.designation, u.docket_id, u.department_id, u.phone, u.is_active,
             u.sub_county, u.ward, u.assigned_project_id,
             u.invitation_status,
             u.last_login_at, u.created_at,
             d.name as docket_name, d.abbreviation as docket_abbreviation,
             r.display_title as role_title
      FROM users u
      LEFT JOIN dockets d ON u.docket_id = d.id
      LEFT JOIN roles r ON u.role = r.role_key
      WHERE u.docket_id = ? AND u.is_active = 1
      ORDER BY u.created_at DESC
    `).all(user.docket_id);
    return res.json(users);
  }

  // Cross-docket specialist functions (finance_officer, hr_director, hr_officer)
  const users = db.prepare(`
    SELECT u.id, u.full_name, u.email, u.role,
           u.designation, u.docket_id, u.department_id, u.phone, u.is_active,
           u.sub_county, u.ward, u.assigned_project_id,
           d.name as docket_name, d.abbreviation as docket_abbreviation,
           r.display_title as role_title
    FROM users u
    LEFT JOIN dockets d ON u.docket_id = d.id
    LEFT JOIN roles r ON u.role = r.role_key
    WHERE u.is_active = 1
    ORDER BY u.full_name ASC
  `).all();
  return res.json(users);
});

// Backward-compatible user provisioning
usersRouter.post('/users', authenticate, (req: AuthenticatedRequest, res) => {
  const actor = req.user!;
  const { role, docketId } = req.body;

  // If CECM calls this endpoint, route through departmental provisioning logic
  if (actor.role === 'cecm') {
    try {
      const result = IctProvisioningService.provisionDepartmentalUser(
        req.body,
        {
          id: actor.id,
          full_name: actor.full_name,
          role: actor.role,
          docket_id: actor.docket_id,
        },
        req.ip
      );
      return res.status(201).json(result);
    } catch (err: any) {
      return res.status(403).json({ error: err.message });
    }
  }

  // If Sys Admin calls this endpoint
  if (actor.role === 'sys_admin') {
    // If provisioning CECM, route through CECM provisioning logic
    if (role === 'cecm') {
      try {
        const result = IctProvisioningService.provisionCecm(
          req.body,
          { id: actor.id, full_name: actor.full_name, role: actor.role },
          req.ip
        );
        return res.status(201).json(result);
      } catch (err: any) {
        return res.status(400).json({ error: err.message });
      }
    }

    // Sys admin cannot provision Governor account
    if (role === 'governor') {
      return res.status(403).json({ error: 'System Administrator cannot create Governor accounts.' });
    }

    const { nationalId, fullName, email, password, designation, phone } = req.body;
    if (!nationalId || !fullName || !email || !password || !role) {
      return res.status(400).json({ error: 'National ID/Payroll, full name, email, password, and role are required.' });
    }

    const existing = db.prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?) OR national_id_or_payroll = ?').get(
      email.trim(),
      nationalId.trim()
    );
    if (existing) {
      return res.status(400).json({ error: 'A user with this email or Payroll/National ID is already registered.' });
    }

    const userId = crypto.randomUUID();
    const { hash, salt } = hashPassword(password);

    db.prepare(`
      INSERT INTO users (
        id, national_id_or_payroll, full_name, email, role, designation,
        docket_id, password_hash, salt, phone, is_active
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `).run(
      userId,
      nationalId.trim(),
      fullName.trim(),
      email.trim().toLowerCase(),
      role,
      designation || 'County Officer',
      docketId || null,
      hash,
      salt,
      phone || null
    );

    logAudit({
      userId: actor.id,
      userName: actor.full_name,
      userRole: actor.role,
      action: 'USER_PROVISIONED',
      resourceType: 'USER',
      resourceId: userId,
      ipAddress: req.ip,
      details: { fullName, email, role, docketId },
    });

    return res.status(201).json({ message: 'Authorized user provisioned successfully.', id: userId });
  }

  return res.status(403).json({ error: 'Access Denied: You do not have permissions to provision users.' });
});

// Toggle user activation status (Deactivate / Reactivate)
usersRouter.post('/users/:id/toggle-status', authenticate, (req: AuthenticatedRequest, res) => {
  const actor = req.user!;
  const { id } = req.params;

  const targetUser = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as any;
  if (!targetUser) {
    return res.status(404).json({ error: 'User not found.' });
  }

  // CECM can only toggle status of their departmental users
  if (actor.role === 'cecm') {
    if (targetUser.docket_id !== actor.docket_id) {
      return res.status(403).json({ error: 'Access Denied: You cannot modify officers outside your docket.' });
    }
    if (['governor', 'deputy_governor', 'cecm', 'sys_admin'].includes(targetUser.role)) {
      return res.status(403).json({ error: 'Access Denied: You cannot suspend leadership or ICT cadre accounts.' });
    }
  } else if (actor.role !== 'sys_admin') {
    return res.status(403).json({ error: 'Access Denied: Only County ICT Administrator or Docket CECM can manage accounts.' });
  }

  if (targetUser.role === 'governor') {
    return res.status(403).json({ error: 'Cannot deactivate H.E. The Governor account.' });
  }

  const newStatus = targetUser.is_active === 1 ? 0 : 1;
  db.prepare('UPDATE users SET is_active = ?, updated_at = datetime(\'now\') WHERE id = ?').run(newStatus, id);

  logAudit({
    userId: actor.id,
    userName: actor.full_name,
    userRole: actor.role,
    action: newStatus === 1 ? 'USER_REACTIVATED' : 'USER_DEACTIVATED',
    resourceType: 'USER',
    resourceId: id,
    ipAddress: req.ip,
  });

  res.json({ message: `User account ${newStatus === 1 ? 'reactivated' : 'suspended'}.`, is_active: newStatus });
});
