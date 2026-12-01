import crypto from 'node:crypto';
import { getDb } from '../db';
import { CountyEventService } from './CountyEventService';
import { logAudit, type UserSession } from '../auth';

export interface PayrollIntegrityExceptionRecord {
  id: string;
  employee_ref: string;
  staff_id: string | null;
  employee_name: string;
  docket_id: string | null;
  docket_name: string | null;
  department_id: string | null;
  department_name: string | null;
  anomaly_type: string;
  risk_level: 'critical' | 'high' | 'medium' | 'low';
  affected_amount: number;
  evidence_reason: string;
  assigned_reviewer_id: string | null;
  assigned_reviewer_name: string | null;
  investigation_status: 'pending_review' | 'under_investigation' | 'verified' | 'correction_required' | 'escalated' | 'resolved';
  review_notes: string | null;
  resolution_summary: string | null;
  resolved_by: string | null;
  resolved_at: string | null;
  flagged_at: string;
  updated_at: string;
}

export class PayrollIntegrityService {
  /**
   * Run automated payroll anomaly and ghost worker detection scan
   */
  public static runAnomalyScan(user: UserSession): {
    totalScanned: number;
    newlyFlagged: number;
    totalOpenExceptions: number;
    exceptions: PayrollIntegrityExceptionRecord[];
  } {
    const db = getDb();
    const now = new Date().toISOString();
    const today = now.split('T')[0];
    let newlyFlagged = 0;

    const insertException = db.prepare(`
      INSERT INTO payroll_integrity_exceptions (
        id, employee_ref, staff_id, employee_name, docket_id, docket_name,
        department_id, department_name, anomaly_type, risk_level,
        affected_amount, evidence_reason, assigned_reviewer_id,
        assigned_reviewer_name, investigation_status, flagged_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_review', ?, ?)
    `);

    const existingOpenCheck = db.prepare(`
      SELECT id FROM payroll_integrity_exceptions
      WHERE employee_ref = ? AND anomaly_type = ? AND investigation_status NOT IN ('resolved', 'verified')
    `);

    const flagException = (item: {
      employeeRef: string;
      staffId?: string | null;
      employeeName: string;
      docketId?: string | null;
      docketName?: string | null;
      departmentId?: string | null;
      departmentName?: string | null;
      anomalyType: string;
      riskLevel: 'critical' | 'high' | 'medium' | 'low';
      affectedAmount: number;
      evidenceReason: string;
    }) => {
      const existing = existingOpenCheck.get(item.employeeRef, item.anomalyType);
      if (!existing) {
        const id = `pie-${crypto.randomUUID().slice(0, 8)}`;
        insertException.run(
          id,
          item.employeeRef,
          item.staffId || null,
          item.employeeName,
          item.docketId || null,
          item.docketName || null,
          item.departmentId || null,
          item.departmentName || null,
          item.anomalyType,
          item.riskLevel,
          item.affectedAmount || 0,
          item.evidenceReason,
          null,
          null,
          now,
          now
        );
        newlyFlagged++;
      }
    };

    // 1. Unmatched Payroll: Payment entries with no matching HR employee record
    const unmatchedPayments = db.prepare(`
      SELECT p.*
      FROM employee_payment_records p
      LEFT JOIN staff_records s ON (p.staff_id = s.id OR p.staff_number = s.staff_number)
      WHERE s.id IS NULL
    `).all() as any[];

    for (const p of unmatchedPayments) {
      flagException({
        employeeRef: p.staff_number || p.payroll_reference,
        staffId: null,
        employeeName: p.employee_name,
        docketId: p.docket_id,
        docketName: p.docket_name,
        departmentId: p.department_id,
        departmentName: p.department_name,
        anomalyType: 'NO_HR_RECORD',
        riskLevel: 'critical',
        affectedAmount: p.net_amount || 0,
        evidenceReason: `Payroll record exists for ${p.employee_name} (${p.payroll_reference}), but no corresponding appointment or personnel record exists in the central Human Resources registry.`,
      });
    }

    // 2. Inactive / Separated Staff on Payroll
    const separatedPaid = db.prepare(`
      SELECT p.*, s.employment_status, s.full_name as hr_name
      FROM employee_payment_records p
      JOIN staff_records s ON (p.staff_id = s.id OR p.staff_number = s.staff_number)
      WHERE s.employment_status IN ('separated', 'retired', 'suspended', 'deceased', 'terminated')
    `).all() as any[];

    for (const p of separatedPaid) {
      flagException({
        employeeRef: p.staff_number,
        staffId: p.staff_id,
        employeeName: p.employee_name,
        docketId: p.docket_id,
        docketName: p.docket_name,
        departmentId: p.department_id,
        departmentName: p.department_name,
        anomalyType: 'INACTIVE_STAFF_PAID',
        riskLevel: 'critical',
        affectedAmount: p.net_amount || 0,
        evidenceReason: `Employee status is recorded as '${p.employment_status}' in HR service records, yet active payroll disbursements continue to be recorded.`,
      });
    }

    // 3. Duplicate Identifiers (National ID / Payroll Number)
    const duplicateStaff = db.prepare(`
      SELECT national_id, COUNT(*) as count, GROUP_CONCAT(full_name, ' | ') as names, GROUP_CONCAT(staff_number, ', ') as numbers
      FROM staff_records
      WHERE is_archived = 0
      GROUP BY national_id
      HAVING count > 1
    `).all() as any[];

    for (const d of duplicateStaff) {
      flagException({
        employeeRef: `NID-${d.national_id}`,
        staffId: null,
        employeeName: d.names,
        anomalyType: 'DUPLICATE_IDENTIFIER',
        riskLevel: 'critical',
        affectedAmount: 0,
        evidenceReason: `Multiple active personnel files share the identical national identity reference (${d.national_id}). Associated staff numbers: ${d.numbers}.`,
      });
    }

    // 4. Multiple Active Payroll Records in the same Period
    const multiPeriodPayments = db.prepare(`
      SELECT staff_number, payroll_period, COUNT(*) as count, SUM(net_amount) as total_net, GROUP_CONCAT(employee_name, ' / ') as names, docket_id, docket_name
      FROM employee_payment_records
      GROUP BY staff_number, payroll_period
      HAVING count > 1
    `).all() as any[];

    for (const m of multiPeriodPayments) {
      flagException({
        employeeRef: m.staff_number,
        employeeName: m.names,
        docketId: m.docket_id,
        docketName: m.docket_name,
        anomalyType: 'MULTIPLE_ACTIVE_PAYROLL',
        riskLevel: 'high',
        affectedAmount: m.total_net,
        evidenceReason: `Employee has ${m.count} distinct active payroll payment records within the single payroll period ${m.payroll_period}.`,
      });
    }

    // 5. Payment Continuing Beyond Contract End Date
    const expiredContracts = db.prepare(`
      SELECT p.*, s.contract_end_date, s.employment_type
      FROM employee_payment_records p
      JOIN staff_records s ON (p.staff_id = s.id OR p.staff_number = s.staff_number)
      WHERE s.contract_end_date IS NOT NULL
        AND s.contract_end_date < ?
        AND s.employment_type IN ('contract', 'temporary', 'casual')
    `).all(today) as any[];

    for (const e of expiredContracts) {
      flagException({
        employeeRef: e.staff_number,
        staffId: e.staff_id,
        employeeName: e.employee_name,
        docketId: e.docket_id,
        docketName: e.docket_name,
        anomalyType: 'PAYMENT_BEYOND_CONTRACT',
        riskLevel: 'high',
        affectedAmount: e.net_amount,
        evidenceReason: `Fixed-term contract expired on ${e.contract_end_date}, but payroll payment was recorded on ${e.payment_date || e.created_at} without an authorized contract renewal.`,
      });
    }

    // 6. Unapproved Position / Establishment Discrepancy
    const unapprovedEstablishment = db.prepare(`
      SELECT s.*
      FROM staff_records s
      LEFT JOIN staff_establishment e ON (s.docket_id = e.docket_id AND LOWER(s.job_title) = LOWER(e.position_title))
      WHERE s.is_archived = 0 AND e.id IS NULL
    `).all() as any[];

    for (const u of unapprovedEstablishment) {
      flagException({
        employeeRef: u.staff_number,
        staffId: u.id,
        employeeName: u.full_name,
        docketId: u.docket_id,
        anomalyType: 'UNAPPROVED_APPOINTMENT',
        riskLevel: 'high',
        affectedAmount: u.net_salary || u.basic_salary || 0,
        evidenceReason: `Designation '${u.job_title}' does not correspond to an authorized position in the County Public Service Board staff establishment register.`,
      });
    }

    // 7. Payment Status Discrepancies (Requires verification or Failed)
    const discrepancyPayments = db.prepare(`
      SELECT *
      FROM employee_payment_records
      WHERE payment_status IN ('requires_verification', 'failed')
    `).all() as any[];

    for (const dp of discrepancyPayments) {
      flagException({
        employeeRef: dp.staff_number || dp.payroll_reference,
        staffId: dp.staff_id,
        employeeName: dp.employee_name,
        docketId: dp.docket_id,
        docketName: dp.docket_name,
        departmentId: dp.department_id,
        anomalyType: 'PAYMENT_DISCREPANCY',
        riskLevel: 'medium',
        affectedAmount: dp.net_amount,
        evidenceReason: `Payment voucher flagged as '${dp.payment_status}': ${dp.exceptions_flag || 'Transaction returned exception during financial reconciliation.'}`,
      });
    }

    // 8. Overdue Verification (Staff unverified for over 365 days or never verified)
    const unverifiedStaff = db.prepare(`
      SELECT *
      FROM staff_records
      WHERE is_archived = 0
        AND (verification_status IS NULL OR verification_status = 'pending_verification' OR verification_status = 'flagged_review' OR verified_at IS NULL)
    `).all() as any[];

    for (const uv of unverifiedStaff) {
      flagException({
        employeeRef: uv.staff_number,
        staffId: uv.id,
        employeeName: uv.full_name,
        docketId: uv.docket_id,
        anomalyType: 'OVERDUE_VERIFICATION',
        riskLevel: 'low',
        affectedAmount: uv.net_salary || uv.basic_salary || 0,
        evidenceReason: `Staff member has not undergone mandatory annual biometric or documented personnel verification by HR & Finance audit teams.`,
      });
    }

    const totalOpenExceptions = (db.prepare(`
      SELECT COUNT(*) as count FROM payroll_integrity_exceptions
      WHERE investigation_status NOT IN ('resolved', 'verified')
    `).get() as { count: number }).count;

    const totalScanned = (db.prepare(`SELECT COUNT(*) as count FROM employee_payment_records`).get() as { count: number }).count
      + (db.prepare(`SELECT COUNT(*) as count FROM staff_records WHERE is_archived = 0`).get() as { count: number }).count;

    const allExceptions = db.prepare(`
      SELECT * FROM payroll_integrity_exceptions
      ORDER BY 
        CASE risk_level
          WHEN 'critical' THEN 1
          WHEN 'high' THEN 2
          WHEN 'medium' THEN 3
          WHEN 'low' THEN 4
          ELSE 5
        END,
        flagged_at DESC
      LIMIT 100
    `).all() as any as PayrollIntegrityExceptionRecord[];

    // Log Central County Event if new anomalies found
    if (newlyFlagged > 0) {
      CountyEventService.recordEvent({
        eventType: 'payroll_anomaly_detected',
        actingUser: {
          id: user.id,
          fullName: user.full_name,
          role: user.role,
        },
        docketId: user.docket_id || null,
        summary: `Automated payroll integrity scan flagged ${newlyFlagged} potential anomalies or unverified records for review.`,
        severity: 'warning',
        visibility: 'executive_only',
      });
    }

    return {
      totalScanned,
      newlyFlagged,
      totalOpenExceptions,
      exceptions: allExceptions,
    };
  }

  /**
   * Get exceptions list with filters
   */
  public static getExceptions(filters: {
    status?: string;
    riskLevel?: string;
    anomalyType?: string;
    docketId?: string;
    search?: string;
  }): PayrollIntegrityExceptionRecord[] {
    const db = getDb();
    const conditions: string[] = ['1=1'];
    const params: any[] = [];

    if (filters.status && filters.status !== 'all') {
      conditions.push('investigation_status = ?');
      params.push(filters.status);
    }
    if (filters.riskLevel && filters.riskLevel !== 'all') {
      conditions.push('risk_level = ?');
      params.push(filters.riskLevel);
    }
    if (filters.anomalyType && filters.anomalyType !== 'all') {
      conditions.push('anomaly_type = ?');
      params.push(filters.anomalyType);
    }
    if (filters.docketId && filters.docketId !== 'all') {
      conditions.push('docket_id = ?');
      params.push(filters.docketId);
    }
    if (filters.search && filters.search.trim()) {
      conditions.push('(employee_name LIKE ? OR employee_ref LIKE ? OR evidence_reason LIKE ?)');
      const term = `%${filters.search.trim()}%`;
      params.push(term, term, term);
    }

    const query = `
      SELECT * FROM payroll_integrity_exceptions
      WHERE ${conditions.join(' AND ')}
      ORDER BY 
        CASE risk_level
          WHEN 'critical' THEN 1
          WHEN 'high' THEN 2
          WHEN 'medium' THEN 3
          WHEN 'low' THEN 4
          ELSE 5
        END,
        flagged_at DESC
    `;

    return db.prepare(query).all(...params) as any as PayrollIntegrityExceptionRecord[];
  }

  /**
   * Update investigation status, assign reviewer, or resolve exception
   */
  public static updateInvestigation(
    id: string,
    data: {
      investigationStatus?: 'pending_review' | 'under_investigation' | 'verified' | 'correction_required' | 'escalated' | 'resolved';
      reviewNotes?: string;
      resolutionSummary?: string;
      assignedReviewerId?: string;
      assignedReviewerName?: string;
    },
    user: UserSession
  ): PayrollIntegrityExceptionRecord {
    const db = getDb();
    const exception = db.prepare('SELECT * FROM payroll_integrity_exceptions WHERE id = ?').get(id) as any as PayrollIntegrityExceptionRecord;
    if (!exception) throw new Error('Exception record not found');

    const now = new Date().toISOString();
    const isClosing = ['resolved', 'verified'].includes(data.investigationStatus || '');

    db.prepare(`
      UPDATE payroll_integrity_exceptions SET
        investigation_status = COALESCE(?, investigation_status),
        review_notes = COALESCE(?, review_notes),
        resolution_summary = COALESCE(?, resolution_summary),
        assigned_reviewer_id = COALESCE(?, assigned_reviewer_id),
        assigned_reviewer_name = COALESCE(?, assigned_reviewer_name),
        resolved_by = CASE WHEN ? = 1 THEN ? ELSE resolved_by END,
        resolved_at = CASE WHEN ? = 1 THEN ? ELSE resolved_at END,
        updated_at = ?
      WHERE id = ?
    `).run(
      data.investigationStatus || null,
      data.reviewNotes || null,
      data.resolutionSummary || null,
      data.assignedReviewerId || null,
      data.assignedReviewerName || null,
      isClosing ? 1 : 0,
      user.full_name,
      isClosing ? 1 : 0,
      now,
      now,
      id
    );

    return db.prepare('SELECT * FROM payroll_integrity_exceptions WHERE id = ?').get(id) as any as PayrollIntegrityExceptionRecord;
  }

  /**
   * Controlled employee verification with evidence documentation
   */
  public static verifyEmployee(
    staffId: string,
    data: {
      evidenceType: string;
      evidenceRef: string;
      notes?: string;
      nextReviewDate?: string;
    },
    user: UserSession
  ): any {
    const db = getDb();
    const staff = db.prepare('SELECT * FROM staff_records WHERE id = ?').get(staffId) as any;
    if (!staff) throw new Error('Employee record not found');

    const now = new Date().toISOString();
    const evidencePayload = JSON.stringify({
      evidenceType: data.evidenceType,
      evidenceRef: data.evidenceRef,
      notes: data.notes || '',
      verifiedBy: user.full_name,
      verifiedRole: user.role,
      verifiedAt: now,
      nextReviewDate: data.nextReviewDate || new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    });

    db.prepare(`
      UPDATE staff_records SET
        verification_status = 'verified',
        verified_at = ?,
        verified_by = ?,
        verification_evidence = ?,
        updated_at = ?
      WHERE id = ?
    `).run(now, user.full_name, evidencePayload, now, staffId);

    // Also close any open OVERDUE_VERIFICATION exceptions for this staff member
    db.prepare(`
      UPDATE payroll_integrity_exceptions SET
        investigation_status = 'verified',
        resolution_summary = ?,
        resolved_by = ?,
        resolved_at = ?,
        updated_at = ?
      WHERE staff_id = ? AND anomaly_type = 'OVERDUE_VERIFICATION' AND investigation_status NOT IN ('resolved', 'verified')
    `).run(
      `Verified via documented audit evidence (${data.evidenceType}: ${data.evidenceRef}) by ${user.full_name}.`,
      user.full_name,
      now,
      now,
      staffId
    );

    // Record Service History
    const historyId = `sh-${crypto.randomUUID().slice(0, 8)}`;
    db.prepare(`
      INSERT INTO staff_service_history (
        id, staff_id, staff_number, event_type, event_date, effective_date,
        title, description, is_confidential, recorded_by, recorder_name,
        reference_letter_number, created_at
      ) VALUES (?, ?, ?, 'verification', ?, ?, ?, ?, 0, ?, ?, ?, ?)
    `).run(
      historyId,
      staffId,
      staff.staff_number,
      now.split('T')[0],
      now.split('T')[0],
      'Annual Payroll & Establishment Verification',
      `Official personnel identity and employment status verified by ${user.full_name}. Evidence: ${data.evidenceType} (${data.evidenceRef}).`,
      user.id,
      user.full_name,
      data.evidenceRef,
      now
    );

    return db.prepare('SELECT * FROM staff_records WHERE id = ?').get(staffId);
  }

  /**
   * Get overall payroll integrity and ghost worker metrics
   */
  public static getIntegritySummary(docketId?: string): {
    totalExceptions: number;
    openExceptions: number;
    criticalCount: number;
    highCount: number;
    mediumCount: number;
    lowCount: number;
    affectedFundsAtRisk: number;
    verifiedStaffCount: number;
    totalStaffCount: number;
    verificationRate: number;
  } {
    const db = getDb();
    const docketCondition = docketId && docketId !== 'all' ? 'WHERE docket_id = ?' : '';
    const params = docketId && docketId !== 'all' ? [docketId] : [];

    const stats = db.prepare(`
      SELECT 
        COUNT(*) as total,
        SUM(CASE WHEN investigation_status NOT IN ('resolved', 'verified') THEN 1 ELSE 0 END) as open_count,
        SUM(CASE WHEN risk_level = 'critical' AND investigation_status NOT IN ('resolved', 'verified') THEN 1 ELSE 0 END) as critical_count,
        SUM(CASE WHEN risk_level = 'high' AND investigation_status NOT IN ('resolved', 'verified') THEN 1 ELSE 0 END) as high_count,
        SUM(CASE WHEN risk_level = 'medium' AND investigation_status NOT IN ('resolved', 'verified') THEN 1 ELSE 0 END) as medium_count,
        SUM(CASE WHEN risk_level = 'low' AND investigation_status NOT IN ('resolved', 'verified') THEN 1 ELSE 0 END) as low_count,
        SUM(CASE WHEN investigation_status NOT IN ('resolved', 'verified') THEN affected_amount ELSE 0 END) as risk_amount
      FROM payroll_integrity_exceptions
      ${docketCondition}
    `).get(...params) as any;

    const staffCondition = docketId && docketId !== 'all' ? 'WHERE is_archived = 0 AND docket_id = ?' : 'WHERE is_archived = 0';
    const staffParams = docketId && docketId !== 'all' ? [docketId] : [];

    const staffStats = db.prepare(`
      SELECT
        COUNT(*) as total_staff,
        SUM(CASE WHEN verification_status = 'verified' THEN 1 ELSE 0 END) as verified_staff
      FROM staff_records
      ${staffCondition}
    `).get(...staffParams) as any;

    const totalStaff = staffStats?.total_staff || 0;
    const verifiedStaff = staffStats?.verified_staff || 0;
    const verificationRate = totalStaff > 0 ? Math.round((verifiedStaff / totalStaff) * 100) : 0;

    return {
      totalExceptions: stats?.total || 0,
      openExceptions: stats?.open_count || 0,
      criticalCount: stats?.critical_count || 0,
      highCount: stats?.high_count || 0,
      mediumCount: stats?.medium_count || 0,
      lowCount: stats?.low_count || 0,
      affectedFundsAtRisk: stats?.risk_amount || 0,
      verifiedStaffCount: verifiedStaff,
      totalStaffCount: totalStaff,
      verificationRate,
    };
  }
}
