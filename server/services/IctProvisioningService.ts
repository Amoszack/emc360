import crypto from 'node:crypto';
import { db } from '../db';
import { hashPassword, validatePasswordStrength, logAudit, generateToken, getUserById, revokeToken } from '../auth';
import { DocketProvisioningService } from './DocketProvisioningService';

export type SeniorLeadershipCategory = 'governor' | 'deputy_governor' | 'cecm' | 'hr_admin';

export interface SeniorLeadershipProvisionDto {
  category: SeniorLeadershipCategory;
  role?: 'governor' | 'deputy_governor' | 'cecm' | 'hr_director' | 'hr_officer';
  nationalId: string;
  fullName: string;
  email: string;
  phone: string;
  designation?: string;
  docketId?: string; // required for CECM
  hrScope?: string; // for HR admin
  appointmentLetterRef?: string;
  initialPassword?: string;
  sendInviteLink?: boolean;
}

export interface CecmProvisionDto {
  nationalId: string;
  fullName: string;
  email: string;
  phone: string;
  docketId: string;
  designation?: string;
  appointmentLetterRef?: string;
  initialPassword?: string;
  sendInviteLink?: boolean;
}

export interface DepartmentalUserProvisionDto {
  nationalId: string;
  fullName: string;
  email: string;
  phone?: string;
  role: 'dept_officer' | 'project_manager' | 'field_inspector' | 'field_officer' | 'engineer' | 'sub_county_officer' | 'ward_officer' | 'docket_admin';
  designation: string;
  subCounty?: string;
  ward?: string;
  assignedProjectId?: string;
  initialPassword?: string;
}

export const ALLOWED_DEPARTMENTAL_ROLES = [
  'dept_officer',
  'project_manager',
  'field_inspector',
  'field_officer',
  'engineer',
  'sub_county_officer',
  'ward_officer',
  'docket_admin',
];

export const FORBIDDEN_CECM_TARGET_ROLES = [
  'cecm',
  'governor',
  'deputy_governor',
  'sys_admin',
];

export class IctProvisioningService {
  /**
   * Generates a cryptographic SHA-256 hash of an activation token.
   * Tokens are never stored in plaintext in the database.
   */
  static hashInvitationToken(token: string): string {
    return crypto.createHash('sha256').update(token.trim()).digest('hex');
  }
  /**
   * Retrieves full overview of dockets, CECM assignments, and roster for County ICT Administrator.
   */
  static getIctDashboardSummary() {
    const dockets = db.prepare(`
      SELECT d.id, d.name, d.abbreviation, d.description, d.status,
             d.cecm_user_id, d.chief_officer_user_id,
             u.full_name as cecm_name, u.email as cecm_email, u.phone as cecm_phone,
             u.national_id_or_payroll as cecm_payroll, u.is_active as cecm_is_active,
             u.last_login_at as cecm_last_login, u.invitation_status as cecm_invitation_status,
             u.invitation_token as cecm_invitation_token, u.created_at as cecm_created_at,
             u.appointment_letter_ref as cecm_appointment_ref
      FROM dockets d
      LEFT JOIN users u ON d.cecm_user_id = u.id
      ORDER BY d.name ASC
    `).all() as any[];

    const cecms = db.prepare(`
      SELECT u.id, u.national_id_or_payroll, u.full_name, u.email, u.phone,
             u.role, u.designation, u.docket_id, u.is_active, u.last_login_at,
             u.created_at, u.invitation_status, u.invitation_token, u.invitation_expires_at,
             u.appointment_letter_ref,
             d.name as docket_name, d.abbreviation as docket_abbreviation
      FROM users u
      LEFT JOIN dockets d ON u.docket_id = d.id
      WHERE u.role = 'cecm'
      ORDER BY u.created_at DESC
    `).all() as any[];

    const totalDockets = dockets.length;
    const assignedDockets = dockets.filter(d => Boolean(d.cecm_user_id)).length;
    const vacantDockets = totalDockets - assignedDockets;
    const totalCecms = cecms.length;
    const activeCecms = cecms.filter(c => c.is_active === 1).length;
    const suspendedCecms = cecms.filter(c => c.is_active === 0).length;
    const pendingInvites = cecms.filter(c => c.invitation_status === 'pending_setup').length;

    // Total departmental staff provisioned county-wide
    const deptStaffCount = (db.prepare(`
      SELECT COUNT(*) as count FROM users
      WHERE role NOT IN ('governor', 'deputy_governor', 'sys_admin', 'cecm')
    `).get() as { count: number }).count;

    // Recent ICT Provisioning Audit logs
    const auditLogs = db.prepare(`
      SELECT id, user_id, user_name, user_role, action, resource_type,
             resource_id, ip_address, details, timestamp
      FROM audit_logs
      WHERE action IN (
        'CECM_PROVISIONED', 'CECM_UPDATED', 'CECM_STATUS_TOGGLED',
        'CECM_INVITATION_RESENT', 'CECM_DOCKET_REASSIGNED',
        'UNAUTHORIZED_PRIVILEGE_ESCALATION_ATTEMPT', 'UNAUTHORIZED_ICT_ACCESS_ATTEMPT'
      )
      ORDER BY timestamp DESC
      LIMIT 25
    `).all() as any[];

    return {
      stats: {
        totalDockets,
        assignedDockets,
        vacantDockets,
        totalCecms,
        activeCecms,
        suspendedCecms,
        pendingInvites,
        deptStaffCount,
      },
      dockets,
      cecms,
      recentAuditLogs: auditLogs.map(l => ({
        ...l,
        details: l.details ? JSON.parse(l.details) : null,
      })),
    };
  }

  /**
   * Phase 3 / Stage 4: Controlled provisioning for Governor, Deputy Governor, CECMs, and HR Administrators.
   * Strictly restricted to County ICT Administrator ('sys_admin').
   */
  static provisionSeniorAccount(
    dto: SeniorLeadershipProvisionDto,
    actorUser: { id: string; full_name: string; role: string },
    ipAddress?: string
  ) {
    if (actorUser.role !== 'sys_admin') {
      logAudit({
        userId: actorUser.id,
        userName: actorUser.full_name,
        userRole: actorUser.role,
        action: 'UNAUTHORIZED_SENIOR_PROVISIONING_ATTEMPT',
        resourceType: 'RBAC_SECURITY',
        ipAddress,
        details: { attemptedCategory: dto.category, targetEmail: dto.email },
      });
      throw new Error('Access Denied: Only authorized County ICT Administrator can provision Senior Leadership and HR accounts.');
    }

    if (!dto.category || !['governor', 'deputy_governor', 'cecm', 'hr_admin'].includes(dto.category)) {
      throw new Error(`Invalid account category '${dto.category}'. Supported: Governor, Deputy Governor, CECMs, Human Resources administrators.`);
    }

    if (!dto.nationalId?.trim() || !dto.fullName?.trim() || !dto.email?.trim() || !dto.phone?.trim()) {
      throw new Error('National ID/Payroll Number, Full Legal Name, Official Email, and Phone Number are required.');
    }

    // Email format validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(dto.email.trim())) {
      throw new Error('Please enter a valid official email address.');
    }

    // Check unique constraints (email and national ID)
    const existing = db.prepare(`
      SELECT id, email, national_id_or_payroll, full_name, role FROM users
      WHERE LOWER(email) = LOWER(?) OR national_id_or_payroll = ?
    `).get(dto.email.trim(), dto.nationalId.trim()) as any;

    if (existing) {
      throw new Error(`An institutional officer is already registered with this email (${dto.email}) or National ID (${dto.nationalId}). Officer: ${existing.full_name} (${existing.role}). Duplicate accounts are prohibited.`);
    }

    let targetRole: string;
    let targetPrefix: string;
    let targetDesignation: string;
    let targetDocketId: string | null = null;
    let targetHrScope: string | null = null;

    if (dto.category === 'governor') {
      targetRole = 'governor';
      targetPrefix = 'usr-gov-';
      targetDesignation = dto.designation?.trim() || 'Governor, Elgeyo-Marakwet County';
    } else if (dto.category === 'deputy_governor') {
      targetRole = 'deputy_governor';
      targetPrefix = 'usr-depgov-';
      targetDesignation = dto.designation?.trim() || 'Deputy Governor, Elgeyo-Marakwet County';
    } else if (dto.category === 'cecm') {
      targetRole = 'cecm';
      targetPrefix = 'usr-cecm-';
      if (!dto.docketId?.trim()) {
        throw new Error('A valid County Docket must be assigned to every CECM account.');
      }
      const docket = db.prepare('SELECT id, name, abbreviation FROM dockets WHERE id = ?').get(dto.docketId.trim()) as any;
      if (!docket) {
        throw new Error(`Target County Docket '${dto.docketId}' does not exist.`);
      }
      targetDocketId = docket.id;
      targetDesignation = dto.designation?.trim() || `CECM — ${docket.name}`;
    } else if (dto.category === 'hr_admin') {
      targetRole = dto.role === 'hr_officer' ? 'hr_officer' : 'hr_director';
      targetPrefix = 'usr-hr-';
      targetDocketId = 'public-service-ict';
      targetHrScope = dto.hrScope?.trim() || 'County Public Service Board & HR Directorate';
      targetDesignation = dto.designation?.trim() || (targetRole === 'hr_director' ? 'Director of Human Resource Management' : 'Principal HR Officer');
    } else {
      throw new Error('Unsupported account category.');
    }

    // Unique internal user identifier
    const userId = targetPrefix + crypto.randomUUID().substring(0, 8);

    // Cryptographic single-use, time-limited token
    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = IctProvisioningService.hashInvitationToken(rawToken);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

    // Baseline password hash
    let tempPassword = crypto.randomBytes(16).toString('base64') + 'A1!';
    let mustChange = 1;

    if (dto.initialPassword?.trim()) {
      const strength = validatePasswordStrength(dto.initialPassword.trim());
      if (!strength.valid) {
        throw new Error(strength.error || 'Password does not meet County ICT complexity policy.');
      }
      tempPassword = dto.initialPassword.trim();
    }

    const { hash, salt } = hashPassword(tempPassword);

    // Insert user record - store ONLY tokenHash in invitation_token_hash, NOT plaintext!
    db.prepare(`
      INSERT INTO users (
        id, national_id_or_payroll, full_name, email, role, designation,
        docket_id, password_hash, salt, phone, is_active,
        invitation_token_hash, invitation_expires_at, invitation_status,
        must_change_password, created_by_user_id, appointment_letter_ref, hr_scope
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, 'pending_setup', ?, ?, ?, ?)
    `).run(
      userId,
      dto.nationalId.trim(),
      dto.fullName.trim(),
      dto.email.trim().toLowerCase(),
      targetRole,
      targetDesignation,
      targetDocketId,
      hash,
      salt,
      dto.phone.trim(),
      tokenHash,
      expiresAt,
      mustChange,
      actorUser.id,
      dto.appointmentLetterRef?.trim() || null,
      targetHrScope
    );

    // Synchronize docket assignment if CECM and auto-provision workspace
    if (targetRole === 'cecm' && targetDocketId) {
      db.prepare(`
        UPDATE dockets SET cecm_user_id = ?, updated_at = datetime('now') WHERE id = ?
      `).run(userId, targetDocketId);
      DocketProvisioningService.provisionDocket(targetDocketId, actorUser.id);
    }

    // Audit log
    logAudit({
      userId: actorUser.id,
      userName: actorUser.full_name,
      userRole: actorUser.role,
      action: 'SENIOR_ACCOUNT_PROVISIONED',
      resourceType: 'ACCOUNT_PROVISIONING',
      resourceId: userId,
      ipAddress,
      details: {
        category: dto.category,
        role: targetRole,
        fullName: dto.fullName.trim(),
        email: dto.email.trim().toLowerCase(),
        nationalId: dto.nationalId.trim(),
        docketId: targetDocketId,
        hrScope: targetHrScope,
        appointmentLetterRef: dto.appointmentLetterRef || null,
        invitationExpiresAt: expiresAt,
        tokenHashed: true,
      },
    });

    const setupUrl = `/auth/invitation?token=${rawToken}`;

    return {
      message: `${targetDesignation} account successfully provisioned for ${dto.fullName}.`,
      user: {
        id: userId,
        category: dto.category,
        role: targetRole,
        fullName: dto.fullName.trim(),
        email: dto.email.trim().toLowerCase(),
        nationalId: dto.nationalId.trim(),
        phone: dto.phone.trim(),
        designation: targetDesignation,
        docketId: targetDocketId,
        hrScope: targetHrScope,
        appointmentLetterRef: dto.appointmentLetterRef?.trim() || null,
        invitationStatus: 'pending_setup',
        invitationExpiresAt: expiresAt,
        setupUrl,
        invitationToken: rawToken,
      },
    };
  }

  /**
   * Retrieves full list of Senior Leadership and HR Administrators.
   */
  static getSeniorLeadershipAndHrRoster() {
    const users = db.prepare(`
      SELECT u.id, u.national_id_or_payroll, u.full_name, u.email, u.phone,
             u.role, u.designation, u.docket_id, u.is_active, u.last_login_at,
             u.created_at, u.activated_at, u.invitation_status, u.invitation_expires_at,
             u.appointment_letter_ref, u.hr_scope, u.created_by_user_id,
             d.name as docket_name, d.abbreviation as docket_abbreviation,
             r.display_title as role_title, r.hierarchy_level,
             creator.full_name as created_by_name
      FROM users u
      LEFT JOIN dockets d ON u.docket_id = d.id
      LEFT JOIN roles r ON u.role = r.role_key
      LEFT JOIN users creator ON u.created_by_user_id = creator.id
      WHERE u.role IN ('governor', 'deputy_governor', 'cecm', 'hr_director', 'hr_officer')
      ORDER BY r.hierarchy_level DESC, u.created_at DESC
    `).all() as any[];

    const stats = {
      total: users.length,
      active: users.filter(u => u.is_active === 1 && u.invitation_status === 'active').length,
      pendingSetup: users.filter(u => u.invitation_status === 'pending_setup').length,
      suspended: users.filter(u => u.is_active === 0).length,
      governorCount: users.filter(u => u.role === 'governor').length,
      deputyGovernorCount: users.filter(u => u.role === 'deputy_governor').length,
      cecmCount: users.filter(u => u.role === 'cecm').length,
      hrAdminCount: users.filter(u => ['hr_director', 'hr_officer'].includes(u.role)).length,
    };

    return {
      stats,
      accounts: users,
    };
  }

  /**
   * Updates details for Senior Leadership or HR Administrator account.
   */
  static updateSeniorAccount(
    userId: string,
    updates: {
      fullName?: string;
      phone?: string;
      designation?: string;
      docketId?: string;
      hrScope?: string;
      appointmentLetterRef?: string;
    },
    actorUser: { id: string; full_name: string; role: string },
    ipAddress?: string
  ) {
    if (actorUser.role !== 'sys_admin') {
      throw new Error('Access Denied: Only County ICT Administrator can update Senior Leadership and HR accounts.');
    }

    const existing = db.prepare(`
      SELECT * FROM users WHERE id = ? AND role IN ('governor', 'deputy_governor', 'cecm', 'hr_director', 'hr_officer')
    `).get(userId) as any;

    if (!existing) {
      throw new Error(`Senior leadership or HR account '${userId}' not found.`);
    }

    let newDocketId = existing.docket_id;
    let docketReassigned = false;

    if (existing.role === 'cecm' && updates.docketId && updates.docketId !== existing.docket_id) {
      const docket = db.prepare('SELECT id, name FROM dockets WHERE id = ?').get(updates.docketId) as any;
      if (!docket) {
        throw new Error(`Target docket '${updates.docketId}' not found.`);
      }
      newDocketId = docket.id;
      docketReassigned = true;

      // Clear previous docket if bound
      db.prepare('UPDATE dockets SET cecm_user_id = NULL WHERE cecm_user_id = ?').run(userId);
      // Bind new docket & auto-provision workspace
      db.prepare('UPDATE dockets SET cecm_user_id = ?, updated_at = datetime(\'now\') WHERE id = ?').run(userId, newDocketId);
      DocketProvisioningService.provisionDocket(newDocketId, actorUser.id);
    }

    db.prepare(`
      UPDATE users
      SET full_name = COALESCE(?, full_name),
          phone = COALESCE(?, phone),
          designation = COALESCE(?, designation),
          docket_id = ?,
          hr_scope = COALESCE(?, hr_scope),
          appointment_letter_ref = COALESCE(?, appointment_letter_ref),
          updated_at = datetime('now')
      WHERE id = ?
    `).run(
      updates.fullName?.trim() || null,
      updates.phone?.trim() || null,
      updates.designation?.trim() || null,
      newDocketId,
      updates.hrScope?.trim() || null,
      updates.appointmentLetterRef?.trim() || null,
      userId
    );

    logAudit({
      userId: actorUser.id,
      userName: actorUser.full_name,
      userRole: actorUser.role,
      action: docketReassigned ? 'CECM_DOCKET_REASSIGNED' : 'SENIOR_ACCOUNT_UPDATED',
      resourceType: 'SENIOR_ACCOUNT',
      resourceId: userId,
      ipAddress,
      details: { updates, previousDocketId: existing.docket_id, newDocketId },
    });

    return {
      message: `Account details updated successfully.${docketReassigned ? ' County docket reassignment confirmed.' : ''}`,
    };
  }

  /**
   * Toggles activation/suspension for Senior Leadership or HR Administrator.
   */
  static toggleSeniorAccountStatus(
    userId: string,
    actorUser: { id: string; full_name: string; role: string },
    ipAddress?: string
  ) {
    if (actorUser.role !== 'sys_admin') {
      throw new Error('Access Denied: Only County ICT Administrator can modify account activation status.');
    }

    const existing = db.prepare(`
      SELECT * FROM users WHERE id = ? AND role IN ('governor', 'deputy_governor', 'cecm', 'hr_director', 'hr_officer')
    `).get(userId) as any;

    if (!existing) {
      throw new Error(`Account '${userId}' not found in Senior Leadership or HR roster.`);
    }

    const newStatus = existing.is_active === 1 ? 0 : 1;
    db.prepare(`
      UPDATE users SET is_active = ?, updated_at = datetime('now') WHERE id = ?
    `).run(newStatus, userId);

    logAudit({
      userId: actorUser.id,
      userName: actorUser.full_name,
      userRole: actorUser.role,
      action: 'SENIOR_ACCOUNT_STATUS_TOGGLED',
      resourceType: 'SENIOR_ACCOUNT',
      resourceId: userId,
      ipAddress,
      details: {
        targetName: existing.full_name,
        targetRole: existing.role,
        previousStatus: existing.is_active === 1 ? 'active' : 'suspended',
        newStatus: newStatus === 1 ? 'active' : 'suspended',
      },
    });

    return {
      message: `Account for ${existing.full_name} (${existing.role}) has been ${newStatus === 1 ? 'reactivated' : 'suspended'}.`,
      isActive: newStatus === 1,
    };
  }

  /**
   * Generates a fresh hashed onboarding invitation link for a Senior Leadership or HR Administrator account.
   */
  static resendSeniorAccountInvite(
    userId: string,
    actorUser: { id: string; full_name: string; role: string },
    ipAddress?: string
  ) {
    if (actorUser.role !== 'sys_admin') {
      throw new Error('Access Denied: Only County ICT Administrator can issue onboarding invitations.');
    }

    const existing = db.prepare(`
      SELECT * FROM users WHERE id = ? AND role IN ('governor', 'deputy_governor', 'cecm', 'hr_director', 'hr_officer')
    `).get(userId) as any;

    if (!existing) {
      throw new Error(`Senior leadership or HR account '${userId}' not found.`);
    }

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = IctProvisioningService.hashInvitationToken(rawToken);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

    db.prepare(`
      UPDATE users
      SET invitation_token = NULL,
          invitation_token_hash = ?,
          invitation_expires_at = ?,
          invitation_status = 'pending_setup',
          updated_at = datetime('now')
      WHERE id = ?
    `).run(tokenHash, expiresAt, userId);

    logAudit({
      userId: actorUser.id,
      userName: actorUser.full_name,
      userRole: actorUser.role,
      action: 'SENIOR_ACCOUNT_INVITATION_RESENT',
      resourceType: 'SENIOR_ACCOUNT',
      resourceId: userId,
      ipAddress,
      details: {
        targetName: existing.full_name,
        targetEmail: existing.email,
        targetRole: existing.role,
        expiresAt,
        tokenHashed: true,
      },
    });

    const setupUrl = `/auth/invitation?token=${rawToken}`;

    return {
      message: `Fresh onboarding activation link generated for ${existing.full_name}.`,
      setupUrl,
      invitationToken: rawToken,
      expiresAt,
    };
  }

  /**
   * County ICT Administrator registers and provisions a CECM account and binds it to an authorized docket.
   */
  static provisionCecm(dto: CecmProvisionDto, actorUser: { id: string; full_name: string; role: string }, ipAddress?: string) {
    if (!dto.nationalId?.trim() || !dto.fullName?.trim() || !dto.email?.trim() || !dto.docketId?.trim()) {
      throw new Error('National ID/Payroll, Full Legal Name, Official Email, and Assigned Docket are required.');
    }

    // Verify docket exists
    const docket = db.prepare('SELECT id, name, abbreviation FROM dockets WHERE id = ?').get(dto.docketId.trim()) as any;
    if (!docket) {
      throw new Error(`Target County Docket '${dto.docketId}' does not exist.`);
    }

    // Check unique constraints
    const existing = db.prepare(`
      SELECT id, email, national_id_or_payroll, full_name, role FROM users
      WHERE LOWER(email) = LOWER(?) OR national_id_or_payroll = ?
    `).get(dto.email.trim(), dto.nationalId.trim()) as any;

    if (existing) {
      throw new Error(`An institutional officer is already registered with this email (${dto.email}) or National ID (${dto.nationalId}). Officer: ${existing.full_name} (${existing.role}).`);
    }

    const userId = 'usr-cecm-' + crypto.randomUUID().substring(0, 8);
    const invitationToken = crypto.randomBytes(24).toString('hex');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(); // 7 days

    // If an initial password was specified, enforce complexity; otherwise use random secure baseline
    let passwordToHash = dto.initialPassword?.trim();
    let mustChangePassword = 1;
    let invitationStatus = 'pending_setup';

    if (passwordToHash) {
      const strength = validatePasswordStrength(passwordToHash);
      if (!strength.valid) {
        throw new Error(strength.error || 'Password does not meet County ICT complexity policy.');
      }
      mustChangePassword = 1; // Force change on first login
      invitationStatus = 'active';
    } else {
      passwordToHash = crypto.randomBytes(16).toString('base64') + 'A1!';
      mustChangePassword = 1;
      invitationStatus = 'pending_setup';
    }

    const { hash, salt } = hashPassword(passwordToHash);
    const designation = dto.designation?.trim() || `CECM — ${docket.name}`;

    // Insert user record
    db.prepare(`
      INSERT INTO users (
        id, national_id_or_payroll, full_name, email, role, designation,
        docket_id, password_hash, salt, phone, is_active,
        invitation_token, invitation_expires_at, invitation_status,
        must_change_password, created_by_user_id, appointment_letter_ref
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?)
    `).run(
      userId,
      dto.nationalId.trim(),
      dto.fullName.trim(),
      dto.email.trim().toLowerCase(),
      'cecm',
      designation,
      docket.id,
      hash,
      salt,
      dto.phone?.trim() || null,
      invitationToken,
      expiresAt,
      invitationStatus,
      mustChangePassword,
      actorUser.id,
      dto.appointmentLetterRef?.trim() || null
    );

    // Update docket's substantive cecm_user_id and auto-provision workspace
    db.prepare(`
      UPDATE dockets
      SET cecm_user_id = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(userId, docket.id);
    DocketProvisioningService.provisionDocket(docket.id, actorUser.id);

    // Audit Log
    logAudit({
      userId: actorUser.id,
      userName: actorUser.full_name,
      userRole: actorUser.role,
      action: 'CECM_PROVISIONED',
      resourceType: 'CECM_ACCOUNT',
      resourceId: userId,
      ipAddress,
      details: {
        cecmName: dto.fullName.trim(),
        email: dto.email.trim().toLowerCase(),
        docketId: docket.id,
        docketName: docket.name,
        appointmentLetterRef: dto.appointmentLetterRef || null,
        invitationStatus,
      },
    });

    const setupUrl = `/auth/invitation?token=${invitationToken}`;

    return {
      message: `CECM account successfully provisioned for ${dto.fullName} and linked to ${docket.name}.`,
      cecm: {
        id: userId,
        fullName: dto.fullName.trim(),
        email: dto.email.trim().toLowerCase(),
        nationalId: dto.nationalId.trim(),
        phone: dto.phone?.trim(),
        docketId: docket.id,
        docketName: docket.name,
        designation,
        invitationStatus,
        invitationToken,
        invitationExpiresAt: expiresAt,
        setupUrl,
      },
    };
  }

  /**
   * County ICT Administrator updates CECM details and/or docket portfolio assignment.
   */
  static updateCecm(
    cecmId: string,
    updates: {
      fullName?: string;
      phone?: string;
      designation?: string;
      docketId?: string;
      appointmentLetterRef?: string;
    },
    actorUser: { id: string; full_name: string; role: string },
    ipAddress?: string
  ) {
    const existing = db.prepare('SELECT * FROM users WHERE id = ? AND role = \'cecm\'').get(cecmId) as any;
    if (!existing) {
      throw new Error(`CECM account '${cecmId}' not found.`);
    }

    let newDocketId = existing.docket_id;
    let docketReassigned = false;

    if (updates.docketId && updates.docketId !== existing.docket_id) {
      const docket = db.prepare('SELECT id, name FROM dockets WHERE id = ?').get(updates.docketId) as any;
      if (!docket) {
        throw new Error(`Target docket '${updates.docketId}' not found.`);
      }
      newDocketId = docket.id;
      docketReassigned = true;

      // Clear previous docket if it was bound to this CECM
      db.prepare(`
        UPDATE dockets SET cecm_user_id = NULL WHERE cecm_user_id = ?
      `).run(cecmId);

      // Bind new docket and auto-provision workspace
      db.prepare(`
        UPDATE dockets SET cecm_user_id = ?, updated_at = datetime('now') WHERE id = ?
      `).run(cecmId, newDocketId);
      DocketProvisioningService.provisionDocket(newDocketId, actorUser.id);
    }

    db.prepare(`
      UPDATE users
      SET full_name = COALESCE(?, full_name),
          phone = COALESCE(?, phone),
          designation = COALESCE(?, designation),
          docket_id = ?,
          appointment_letter_ref = COALESCE(?, appointment_letter_ref),
          updated_at = datetime('now')
      WHERE id = ?
    `).run(
      updates.fullName?.trim() || null,
      updates.phone?.trim() || null,
      updates.designation?.trim() || null,
      newDocketId,
      updates.appointmentLetterRef?.trim() || null,
      cecmId
    );

    logAudit({
      userId: actorUser.id,
      userName: actorUser.full_name,
      userRole: actorUser.role,
      action: docketReassigned ? 'CECM_DOCKET_REASSIGNED' : 'CECM_UPDATED',
      resourceType: 'CECM_ACCOUNT',
      resourceId: cecmId,
      ipAddress,
      details: {
        previousDocketId: existing.docket_id,
        newDocketId,
        updates,
      },
    });

    return {
      message: `CECM account details updated successfully.${docketReassigned ? ' Docket assignment updated.' : ''}`,
    };
  }

  /**
   * County ICT Administrator activates or suspends a CECM account.
   * Suspension immediately invalidates user access.
   */
  static toggleCecmStatus(cecmId: string, actorUser: { id: string; full_name: string; role: string }, ipAddress?: string) {
    const existing = db.prepare('SELECT * FROM users WHERE id = ? AND role = \'cecm\'').get(cecmId) as any;
    if (!existing) {
      throw new Error(`CECM account '${cecmId}' not found.`);
    }

    const newStatus = existing.is_active === 1 ? 0 : 1;
    db.prepare(`
      UPDATE users
      SET is_active = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(newStatus, cecmId);

    logAudit({
      userId: actorUser.id,
      userName: actorUser.full_name,
      userRole: actorUser.role,
      action: 'CECM_STATUS_TOGGLED',
      resourceType: 'CECM_ACCOUNT',
      resourceId: cecmId,
      ipAddress,
      details: {
        cecmName: existing.full_name,
        previousStatus: existing.is_active === 1 ? 'active' : 'suspended',
        newStatus: newStatus === 1 ? 'active' : 'suspended',
      },
    });

    return {
      message: `CECM account ${newStatus === 1 ? 'reactivated' : 'suspended'}.`,
      isActive: newStatus === 1,
    };
  }

  /**
   * Resends or generates a fresh onboarding invitation link for a CECM.
   */
  static resendCecmInvite(cecmId: string, actorUser: { id: string; full_name: string; role: string }, ipAddress?: string) {
    const existing = db.prepare('SELECT * FROM users WHERE id = ? AND role = \'cecm\'').get(cecmId) as any;
    if (!existing) {
      throw new Error(`CECM account '${cecmId}' not found.`);
    }

    const invitationToken = crypto.randomBytes(24).toString('hex');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

    db.prepare(`
      UPDATE users
      SET invitation_token = ?,
          invitation_expires_at = ?,
          invitation_status = 'pending_setup',
          updated_at = datetime('now')
      WHERE id = ?
    `).run(invitationToken, expiresAt, cecmId);

    logAudit({
      userId: actorUser.id,
      userName: actorUser.full_name,
      userRole: actorUser.role,
      action: 'CECM_INVITATION_RESENT',
      resourceType: 'CECM_ACCOUNT',
      resourceId: cecmId,
      ipAddress,
      details: {
        cecmName: existing.full_name,
        email: existing.email,
        expiresAt,
      },
    });

    const setupUrl = `/auth/invitation?token=${invitationToken}`;

    return {
      message: `Onboarding invitation successfully generated for ${existing.full_name}.`,
      setupUrl,
      invitationToken,
      expiresAt,
    };
  }

  // =========================================================================
  // CECM DEPARTMENTAL USER MANAGEMENT
  // =========================================================================

  /**
   * Fetches departmental personnel registered under the authenticated CECM's docket.
   */
  static getDepartmentalUsers(cecmUser: { id: string; docket_id: string | null; role: string }) {
    if (!cecmUser.docket_id) {
      throw new Error('Authenticated CECM has no assigned docket.');
    }

    const docket = db.prepare('SELECT id, name, abbreviation FROM dockets WHERE id = ?').get(cecmUser.docket_id) as any;
    if (!docket) {
      throw new Error(`Docket '${cecmUser.docket_id}' not found.`);
    }

    // Only departmental personnel (excluding executive leadership and ICT admins)
    const staff = db.prepare(`
      SELECT u.id, u.national_id_or_payroll, u.full_name, u.email, u.phone,
             u.role, u.designation, u.sub_county, u.ward, u.assigned_project_id,
             u.is_active, u.last_login_at, u.created_at,
             u.invitation_status, u.invitation_token,
             p.title as assigned_project_title, p.project_code as assigned_project_code,
             r.display_title as role_title
      FROM users u
      LEFT JOIN projects p ON u.assigned_project_id = p.id
      LEFT JOIN roles r ON u.role = r.role_key
      WHERE u.docket_id = ?
        AND u.role IN ('dept_officer', 'project_manager', 'field_inspector', 'field_officer', 'engineer', 'sub_county_officer', 'ward_officer', 'docket_admin')
      ORDER BY u.created_at DESC
    `).all(cecmUser.docket_id) as any[];

    // Active projects under this docket for project assignments
    const projects = db.prepare(`
      SELECT id, project_code, title, sub_county, ward, status
      FROM projects
      WHERE docket_id = ?
      ORDER BY title ASC
    `).all(cecmUser.docket_id) as any[];

    const stats = {
      totalStaff: staff.length,
      activeStaff: staff.filter(s => s.is_active === 1).length,
      suspendedStaff: staff.filter(s => s.is_active === 0).length,
      fieldInspectors: staff.filter(s => s.role === 'field_inspector' || s.role === 'field_officer').length,
      projectManagers: staff.filter(s => s.role === 'project_manager' || s.role === 'engineer').length,
      technicalOfficers: staff.filter(s => s.role === 'dept_officer').length,
      subCountyWardOfficers: staff.filter(s => ['sub_county_officer', 'ward_officer'].includes(s.role)).length,
    };

    return {
      docket,
      stats,
      staff,
      projects,
    };
  }

  /**
   * CECM registers departmental personnel strictly within their docket.
   * Prohibits registration of CECM, Governor, Deputy Governor, or ICT Admin.
   */
  static provisionDepartmentalUser(
    dto: DepartmentalUserProvisionDto,
    cecmUser: { id: string; full_name: string; role: string; docket_id: string | null },
    ipAddress?: string
  ) {
    if (!cecmUser.docket_id) {
      throw new Error('Authenticated officer has no assigned docket.');
    }

    // STRICT ROLE PERMISSION ENFORCEMENT
    if (FORBIDDEN_CECM_TARGET_ROLES.includes(dto.role)) {
      logAudit({
        userId: cecmUser.id,
        userName: cecmUser.full_name,
        userRole: cecmUser.role,
        action: 'UNAUTHORIZED_PRIVILEGE_ESCALATION_ATTEMPT',
        resourceType: 'RBAC_SECURITY',
        ipAddress,
        details: {
          attemptedRole: dto.role,
          targetEmail: dto.email,
          reason: 'CECM attempted to provision restricted leadership cadre.',
        },
      });
      throw new Error(`Access Denied: A CECM is strictly prohibited from registering another CECM, Governor, Deputy Governor, or ICT Administrator. Permitted roles: [${ALLOWED_DEPARTMENTAL_ROLES.join(', ')}].`);
    }

    if (!ALLOWED_DEPARTMENTAL_ROLES.includes(dto.role)) {
      throw new Error(`Invalid role '${dto.role}'. Permitted departmental roles: [${ALLOWED_DEPARTMENTAL_ROLES.join(', ')}].`);
    }

    if (!dto.nationalId?.trim() || !dto.fullName?.trim() || !dto.email?.trim()) {
      throw new Error('National ID/Payroll, Full Name, and Official Email are required.');
    }

    // Check unique constraints
    const existing = db.prepare(`
      SELECT id, email, national_id_or_payroll FROM users
      WHERE LOWER(email) = LOWER(?) OR national_id_or_payroll = ?
    `).get(dto.email.trim(), dto.nationalId.trim()) as any;

    if (existing) {
      throw new Error(`A user with this email or Payroll/National ID is already registered.`);
    }

    const userId = 'usr-dept-' + crypto.randomUUID().substring(0, 8);
    const invitationToken = crypto.randomBytes(24).toString('hex');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

    let passwordToHash = dto.initialPassword?.trim();
    let mustChangePassword = 1;
    let invitationStatus = 'pending_setup';

    if (passwordToHash) {
      const strength = validatePasswordStrength(passwordToHash);
      if (!strength.valid) {
        throw new Error(strength.error || 'Password does not meet County ICT complexity policy.');
      }
      invitationStatus = 'active';
    } else {
      passwordToHash = crypto.randomBytes(16).toString('base64') + 'A1!';
      invitationStatus = 'pending_setup';
    }

    const { hash, salt } = hashPassword(passwordToHash);

    if (dto.assignedProjectId?.trim()) {
      const targetProj = db.prepare('SELECT id, docket_id FROM projects WHERE id = ?').get(dto.assignedProjectId.trim()) as any;
      if (!targetProj || targetProj.docket_id !== cecmUser.docket_id) {
        throw new Error('Access Denied: Assigned project must belong to your docket.');
      }
    }

    db.prepare(`
      INSERT INTO users (
        id, national_id_or_payroll, full_name, email, role, designation,
        docket_id, password_hash, salt, phone, is_active,
        sub_county, ward, assigned_project_id,
        invitation_token, invitation_expires_at, invitation_status,
        must_change_password, created_by_user_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      userId,
      dto.nationalId.trim(),
      dto.fullName.trim(),
      dto.email.trim().toLowerCase(),
      dto.role,
      dto.designation?.trim() || 'Departmental Officer',
      cecmUser.docket_id,
      hash,
      salt,
      dto.phone?.trim() || null,
      dto.subCounty?.trim() || null,
      dto.ward?.trim() || null,
      dto.assignedProjectId?.trim() || null,
      invitationToken,
      expiresAt,
      invitationStatus,
      mustChangePassword,
      cecmUser.id
    );

    if (dto.assignedProjectId?.trim()) {
      const assignRole = dto.role === 'engineer' || dto.role === 'project_manager' ? 'engineer' : 'field_officer';
      try {
        db.prepare(`
          INSERT OR REPLACE INTO project_assignments (id, project_id, user_id, assignment_role, assigned_by)
          VALUES (?, ?, ?, ?, ?)
        `).run(`pa-${crypto.randomUUID().slice(0, 8)}`, dto.assignedProjectId.trim(), userId, assignRole, cecmUser.id);
        if (assignRole === 'engineer') {
          db.prepare('UPDATE projects SET assigned_engineer_id = ? WHERE id = ?').run(userId, dto.assignedProjectId.trim());
        } else {
          db.prepare('UPDATE projects SET assigned_field_officer_id = ? WHERE id = ?').run(userId, dto.assignedProjectId.trim());
        }
      } catch {}
    }

    logAudit({
      userId: cecmUser.id,
      userName: cecmUser.full_name,
      userRole: cecmUser.role,
      action: 'DEPARTMENTAL_USER_PROVISIONED',
      resourceType: 'DEPARTMENTAL_STAFF',
      resourceId: userId,
      ipAddress,
      details: {
        fullName: dto.fullName.trim(),
        email: dto.email.trim().toLowerCase(),
        role: dto.role,
        docketId: cecmUser.docket_id,
        subCounty: dto.subCounty || null,
        ward: dto.ward || null,
        assignedProjectId: dto.assignedProjectId || null,
      },
    });

    const setupUrl = `/auth/invitation?token=${invitationToken}`;

    return {
      message: `Departmental officer '${dto.fullName}' successfully registered under your docket.`,
      user: {
        id: userId,
        fullName: dto.fullName.trim(),
        email: dto.email.trim().toLowerCase(),
        role: dto.role,
        docketId: cecmUser.docket_id,
        setupUrl,
      },
    };
  }

  /**
   * CECM updates departmental officer details within their docket.
   */
  static updateDepartmentalUser(
    userId: string,
    updates: {
      role?: string;
      designation?: string;
      phone?: string;
      subCounty?: string;
      ward?: string;
      assignedProjectId?: string;
    },
    cecmUser: { id: string; full_name: string; role: string; docket_id: string | null },
    ipAddress?: string
  ) {
    const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as any;
    if (!existing) {
      throw new Error(`Officer '${userId}' not found.`);
    }

    if (existing.docket_id !== cecmUser.docket_id && cecmUser.role !== 'sys_admin') {
      throw new Error('Access Denied: You cannot modify officers outside your docket.');
    }

    if (FORBIDDEN_CECM_TARGET_ROLES.includes(existing.role) && cecmUser.role !== 'sys_admin') {
      throw new Error('Access Denied: You cannot modify leadership or administrative cadre accounts.');
    }

    if (updates.role) {
      if (!ALLOWED_DEPARTMENTAL_ROLES.includes(updates.role)) {
        throw new Error(`Invalid departmental role '${updates.role}'.`);
      }
    }

    if (updates.assignedProjectId?.trim()) {
      const targetProj = db.prepare('SELECT id, docket_id FROM projects WHERE id = ?').get(updates.assignedProjectId.trim()) as any;
      if (!targetProj || (targetProj.docket_id !== existing.docket_id && cecmUser.role !== 'sys_admin')) {
        throw new Error('Access Denied: Assigned project must belong to the same docket.');
      }
    }

    db.prepare(`
      UPDATE users
      SET role = COALESCE(?, role),
          designation = COALESCE(?, designation),
          phone = COALESCE(?, phone),
          sub_county = COALESCE(?, sub_county),
          ward = COALESCE(?, ward),
          assigned_project_id = ?,
          updated_at = datetime('now')
      WHERE id = ?
    `).run(
      updates.role || null,
      updates.designation?.trim() || null,
      updates.phone?.trim() || null,
      updates.subCounty?.trim() || null,
      updates.ward?.trim() || null,
      updates.assignedProjectId || null,
      userId
    );

    if (updates.assignedProjectId?.trim()) {
      const effRole = updates.role || existing.role;
      const assignRole = effRole === 'engineer' || effRole === 'project_manager' ? 'engineer' : 'field_officer';
      try {
        db.prepare(`
          INSERT OR REPLACE INTO project_assignments (id, project_id, user_id, assignment_role, assigned_by)
          VALUES (?, ?, ?, ?, ?)
        `).run(`pa-${crypto.randomUUID().slice(0, 8)}`, updates.assignedProjectId.trim(), userId, assignRole, cecmUser.id);
        if (assignRole === 'engineer') {
          db.prepare('UPDATE projects SET assigned_engineer_id = ? WHERE id = ?').run(userId, updates.assignedProjectId.trim());
        } else {
          db.prepare('UPDATE projects SET assigned_field_officer_id = ? WHERE id = ?').run(userId, updates.assignedProjectId.trim());
        }
      } catch {}
    }

    logAudit({
      userId: cecmUser.id,
      userName: cecmUser.full_name,
      userRole: cecmUser.role,
      action: 'DEPARTMENTAL_USER_UPDATED',
      resourceType: 'DEPARTMENTAL_STAFF',
      resourceId: userId,
      ipAddress,
      details: { updates },
    });

    return {
      message: 'Departmental officer details updated successfully.',
    };
  }

  /**
   * CECM toggles activation/suspension of an officer in their docket.
   */
  static toggleDepartmentalUserStatus(
    userId: string,
    cecmUser: { id: string; full_name: string; role: string; docket_id: string | null },
    ipAddress?: string
  ) {
    const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as any;
    if (!existing) {
      throw new Error(`Officer '${userId}' not found.`);
    }

    if (existing.docket_id !== cecmUser.docket_id && cecmUser.role !== 'sys_admin') {
      throw new Error('Access Denied: You cannot alter officer accounts outside your docket.');
    }

    if (FORBIDDEN_CECM_TARGET_ROLES.includes(existing.role)) {
      throw new Error('Access Denied: You cannot suspend leadership or administrative cadre accounts.');
    }

    const newStatus = existing.is_active === 1 ? 0 : 1;
    db.prepare(`
      UPDATE users SET is_active = ?, updated_at = datetime('now') WHERE id = ?
    `).run(newStatus, userId);

    logAudit({
      userId: cecmUser.id,
      userName: cecmUser.full_name,
      userRole: cecmUser.role,
      action: 'DEPARTMENTAL_USER_STATUS_TOGGLED',
      resourceType: 'DEPARTMENTAL_STAFF',
      resourceId: userId,
      ipAddress,
      details: {
        officerName: existing.full_name,
        newStatus: newStatus === 1 ? 'active' : 'suspended',
      },
    });

    return {
      message: `Departmental officer account ${newStatus === 1 ? 'reactivated' : 'suspended'}.`,
      isActive: newStatus === 1,
    };
  }

  /**
   * Validates an invitation setup token for a newly provisioned senior leadership or departmental officer.
   * Compares cryptographic SHA-256 hash or legacy token. Single-use and time-limited.
   */
  static validateInvitationToken(token: string) {
    if (!token?.trim()) {
      throw new Error('Invitation token is required.');
    }

    const tokenHash = this.hashInvitationToken(token.trim());

    const user = db.prepare(`
      SELECT u.id, u.full_name, u.email, u.role, u.designation, u.docket_id,
             u.invitation_expires_at, u.invitation_status, u.is_active,
             d.name as docket_name, d.abbreviation as docket_abbreviation,
             r.display_title as role_title
      FROM users u
      LEFT JOIN dockets d ON u.docket_id = d.id
      LEFT JOIN roles r ON u.role = r.role_key
      WHERE u.invitation_token_hash = ? OR u.invitation_token = ?
    `).get(tokenHash, token.trim()) as any;

    if (!user) {
      throw new Error('Invalid or revoked onboarding invitation token.');
    }

    if (user.is_active !== 1) {
      throw new Error('This account has been suspended by the County Administration.');
    }

    if (user.invitation_status !== 'pending_setup') {
      throw new Error('This invitation token has already been redeemed and is no longer valid.');
    }

    if (user.invitation_expires_at && new Date(user.invitation_expires_at) < new Date()) {
      throw new Error('This invitation link has expired. Please contact your County Administrator for a new invitation.');
    }

    return {
      valid: true,
      user: {
        id: user.id,
        fullName: user.full_name,
        email: user.email,
        role: user.role,
        roleTitle: user.role_title || user.role,
        designation: user.designation,
        docketName: user.docket_name,
        docketAbbreviation: user.docket_abbreviation,
        invitationStatus: user.invitation_status,
      },
    };
  }

  /**
   * Completes account setup by establishing the official password and activating the account.
   * Clears single-use activation token hash and records activation timestamp.
   */
  static completeInvitationSetup(token: string, newPassword: string, ipAddress?: string) {
    const check = this.validateInvitationToken(token);
    const userId = check.user.id;

    const strength = validatePasswordStrength(newPassword);
    if (!strength.valid) {
      throw new Error(strength.error || 'Password does not meet County ICT complexity policy.');
    }

    const { hash, salt } = hashPassword(newPassword);

    db.prepare(`
      UPDATE users
      SET password_hash = ?,
          salt = ?,
          invitation_token = NULL,
          invitation_token_hash = NULL,
          invitation_status = 'active',
          activated_at = datetime('now'),
          must_change_password = 0,
          updated_at = datetime('now')
      WHERE id = ?
    `).run(hash, salt, userId);

    logAudit({
      userId,
      userName: check.user.fullName,
      userRole: check.user.role,
      action: 'INVITATION_SETUP_COMPLETED',
      resourceType: 'AUTH',
      resourceId: userId,
      ipAddress,
      details: {
        email: check.user.email,
        role: check.user.role,
        docket: check.user.docketName,
        activatedAt: new Date().toISOString(),
      },
    });

    const refreshedUser = getUserById(userId)!;
    const sessionToken = generateToken(refreshedUser);

    return {
      message: 'Account setup successfully completed. Welcome to EMC 360.',
      user: refreshedUser,
      token: sessionToken,
    };
  }
}

