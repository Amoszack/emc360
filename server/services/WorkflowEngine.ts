import crypto from 'node:crypto';
import { db } from '../db';
import { CountyEventService } from './CountyEventService';
import type { UserSession } from '../auth';

export type WorkflowStatus =
  | 'draft'
  | 'submitted'
  | 'under_review'
  | 'approved'
  | 'rejected'
  | 'returned_for_correction'
  | 'resubmitted'
  | 'cancelled';

export interface WorkflowTransitionInput {
  recordId: string;
  recordType: 'project' | 'budget_revision' | 'inspection_corrective' | 'report' | 'executive_decision' | 'custom_form';
  docketId?: string | null;
  action: 'submit' | 'review' | 'approve' | 'reject' | 'return_for_correction' | 'resubmit' | 'cancel';
  performedBy: UserSession;
  comments?: string | null;
}

export class WorkflowEngine {
  /**
   * Validate and execute a workflow transition for a county record.
   */
  static transition(input: WorkflowTransitionInput): {
    success: boolean;
    fromStatus: WorkflowStatus;
    toStatus: WorkflowStatus;
    recordId: string;
    message: string;
  } {
    const { recordId, recordType, action, performedBy, comments, docketId } = input;

    // 1. Fetch current status and creator of record
    const { currentStatus, creatorId, recordTitle, currentDocketId } = this.getCurrentRecordState(recordId, recordType);
    const resolvedDocketId = docketId || currentDocketId;

    // 2. Validate allowed transitions
    const toStatus = this.determineNextStatus(currentStatus, action);

    // 3. Enforce authorization and anti-self-approval rule
    this.assertAuthorizedTransition(action, currentStatus, toStatus, performedBy, creatorId, resolvedDocketId);

    // 4. Update the underlying record status in DB
    this.updateRecordStatus(recordId, recordType, toStatus, performedBy.id);

    // 5. Record immutable entry in workflow_transitions table
    const transitionId = crypto.randomUUID();
    db.prepare(`
      INSERT INTO workflow_transitions (
        id, record_id, record_type, docket_id, from_status, to_status,
        action_name, performed_by_id, performed_by_name, performed_by_role,
        comments, timestamp
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    `).run(
      transitionId,
      recordId,
      recordType,
      resolvedDocketId || null,
      currentStatus,
      toStatus,
      action,
      performedBy.id,
      performedBy.full_name,
      performedBy.role,
      comments || null
    );

    // 6. Map to event type and record central county event
    const eventType = this.mapToEventType(recordType, action, toStatus);
    CountyEventService.recordEvent({
      eventType,
      actingUser: {
        id: performedBy.id,
        fullName: performedBy.full_name,
        role: performedBy.role,
      },
      docketId: resolvedDocketId,
      relatedRecordId: recordId,
      relatedRecordType: recordType,
      summary: `Workflow: ${recordType.replace(/_/g, ' ')} "${recordTitle || recordId}" transitioned from ${currentStatus} to ${toStatus} (${action})`,
      details: {
        recordId,
        recordType,
        action,
        fromStatus: currentStatus,
        toStatus,
        comments,
      },
      previousStatus: currentStatus,
      newStatus: toStatus,
      severity: action === 'reject' ? 'warning' : action === 'approve' ? 'success' : 'info',
      visibility: 'county_wide',
    });

    return {
      success: true,
      fromStatus: currentStatus as WorkflowStatus,
      toStatus,
      recordId,
      message: `Record successfully moved to ${toStatus}.`,
    };
  }

  /**
   * Get workflow history for a record.
   */
  static getHistory(recordId: string): any[] {
    return db.prepare(`
      SELECT * FROM workflow_transitions
      WHERE record_id = ?
      ORDER BY timestamp DESC
    `).all(recordId);
  }

  private static getCurrentRecordState(recordId: string, recordType: string): {
    currentStatus: string;
    creatorId: string | null;
    recordTitle: string | null;
    currentDocketId: string | null;
  } {
    if (recordType === 'project') {
      const p = db.prepare('SELECT status, approval_status, created_by, title, docket_id FROM projects WHERE id = ?').get(recordId) as any;
      if (!p) throw new Error(`Project '${recordId}' not found.`);
      return {
        currentStatus: p.approval_status || p.status || 'draft',
        creatorId: p.created_by,
        recordTitle: p.title,
        currentDocketId: p.docket_id,
      };
    }

    if (recordType === 'executive_decision') {
      const d = db.prepare('SELECT status, requested_by_id, title, docket_id FROM executive_decisions WHERE id = ?').get(recordId) as any;
      if (!d) throw new Error(`Executive decision '${recordId}' not found.`);
      return {
        currentStatus: d.status,
        creatorId: d.requested_by_id,
        recordTitle: d.title,
        currentDocketId: d.docket_id,
      };
    }

    if (recordType === 'report') {
      const r = db.prepare('SELECT status, submitted_by, report_title, docket_id FROM docket_reports WHERE id = ?').get(recordId) as any;
      if (!r) throw new Error(`Report '${recordId}' not found.`);
      return {
        currentStatus: r.status,
        creatorId: r.submitted_by,
        recordTitle: r.report_title,
        currentDocketId: r.docket_id,
      };
    }

    return { currentStatus: 'draft', creatorId: null, recordTitle: null, currentDocketId: null };
  }

  private static determineNextStatus(current: string, action: string): WorkflowStatus {
    const validMap: Record<string, Record<string, WorkflowStatus>> = {
      draft: {
        submit: 'submitted',
        cancel: 'cancelled',
      },
      pending_approval: {
        approve: 'approved',
        reject: 'rejected',
        return_for_correction: 'returned_for_correction',
        review: 'under_review',
      },
      submitted: {
        review: 'under_review',
        approve: 'approved',
        reject: 'rejected',
        return_for_correction: 'returned_for_correction',
      },
      under_review: {
        approve: 'approved',
        reject: 'rejected',
        return_for_correction: 'returned_for_correction',
      },
      returned_for_correction: {
        resubmit: 'submitted',
        cancel: 'cancelled',
      },
      resubmitted: {
        review: 'under_review',
        approve: 'approved',
        reject: 'rejected',
      },
    };

    const next = validMap[current]?.[action];
    if (!next) {
      throw new Error(`Invalid transition: Cannot execute action '${action}' when current state is '${current}'.`);
    }
    return next;
  }

  private static assertAuthorizedTransition(
    action: string,
    fromStatus: string,
    toStatus: string,
    user: UserSession,
    creatorId: string | null,
    docketId: string | null
  ): void {
    // Policy: Governor has executive assent authority
    if (user.role === 'governor' || user.role === 'deputy_governor') {
      return;
    }

    // Prohibit self-approval: User cannot approve their own submitted record
    if (action === 'approve' && creatorId && user.id === creatorId) {
      throw new Error('Separation of Powers Policy: Officers cannot approve records they authored or submitted.');
    }

    if (action === 'approve' || action === 'reject' || action === 'return_for_correction') {
      // Must be CECM or Chief Officer of that docket, or Governor
      if (['cecm', 'chief_officer'].includes(user.role)) {
        if (docketId && user.docket_id && user.docket_id !== docketId) {
          throw new Error('Jurisdiction Policy: You may only review and approve records within your assigned docket.');
        }
        return;
      }
      throw new Error('Access Denied: Only authorized executive leadership (Governor, CECM, Chief Officer) may approve or reject records.');
    }
  }

  private static updateRecordStatus(recordId: string, recordType: string, toStatus: string, approverId: string): void {
    if (recordType === 'project') {
      db.prepare(`
        UPDATE projects SET
          approval_status = ?,
          status = CASE WHEN ? = 'approved' THEN 'ongoing' ELSE status END,
          approved_by = CASE WHEN ? = 'approved' THEN ? ELSE approved_by END,
          approval_date = CASE WHEN ? = 'approved' THEN datetime('now') ELSE approval_date END,
          updated_at = datetime('now')
        WHERE id = ?
      `).run(toStatus, toStatus, toStatus, approverId, toStatus, recordId);
    } else if (recordType === 'executive_decision') {
      db.prepare(`
        UPDATE executive_decisions SET
          status = ?,
          decision_date = datetime('now'),
          updated_at = datetime('now')
        WHERE id = ?
      `).run(toStatus, recordId);
    } else if (recordType === 'report') {
      db.prepare(`
        UPDATE docket_reports SET
          status = ?,
          updated_at = datetime('now')
        WHERE id = ?
      `).run(toStatus, recordId);
    }
  }

  private static mapToEventType(recordType: string, action: string, toStatus: string): string {
    if (recordType === 'project') {
      if (action === 'submit' || action === 'resubmit') return 'project_submitted_for_approval';
      if (action === 'approve') return 'project_approved';
      if (action === 'reject') return 'project_rejected';
      if (action === 'return_for_correction') return 'project_returned_for_correction';
    }
    return `${recordType}_${toStatus}`;
  }
}
