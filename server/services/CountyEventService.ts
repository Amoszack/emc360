import crypto from 'node:crypto';
import type { Response } from 'express';
import { db } from '../db';
import { logAudit, type UserSession } from '../auth';

export interface CountyEventInput {
  eventType: string;
  actingUser: {
    id: string;
    fullName: string;
    role: string;
  };
  docketId?: string | null;
  departmentId?: string | null;
  relatedRecordId?: string | null;
  relatedRecordType?: string | null;
  summary: string;
  details?: Record<string, any> | null;
  previousStatus?: string | null;
  newStatus?: string | null;
  severity?: 'info' | 'success' | 'warning' | 'critical';
  visibility?: 'county_wide' | 'docket_only' | 'executive_only' | 'restricted';
  sensitivity?: 'normal' | 'sensitive' | 'restricted';
  correlationId?: string | null;
}

export interface CountyEvent {
  id: string;
  event_type: string;
  acting_user_id: string;
  acting_user_name: string;
  acting_user_role: string;
  docket_id: string | null;
  docket_name?: string | null;
  docket_abbreviation?: string | null;
  department_id: string | null;
  related_record_id: string | null;
  related_record_type: string | null;
  summary: string;
  details: any;
  previous_status: string | null;
  new_status: string | null;
  severity: 'info' | 'success' | 'warning' | 'critical';
  visibility: 'county_wide' | 'docket_only' | 'executive_only' | 'restricted';
  sensitivity: 'normal' | 'sensitive' | 'restricted';
  correlation_id: string | null;
  timestamp: string;
}

// Active SSE client registry
interface SseClient {
  id: string;
  res: Response;
  user: UserSession;
  connectedAt: Date;
}

const sseClients = new Map<string, SseClient>();

export class CountyEventService {
  /**
   * Register a new SSE subscriber.
   */
  static addSseClient(id: string, res: Response, user: UserSession): void {
    sseClients.set(id, { id, res, user, connectedAt: new Date() });
  }

  /**
   * Remove an SSE subscriber on disconnect.
   */
  static removeSseClient(id: string): void {
    sseClients.delete(id);
  }

  /**
   * Count active live stream subscribers.
   */
  static getActiveClientCount(): number {
    return sseClients.size;
  }

  /**
   * Records a business event, evaluates notification rules, queues background outbox tasks,
   * and broadcasts real-time updates to authorized active clients.
   * This operation is idempotent when correlationId is provided.
   */
  static recordEvent(input: CountyEventInput): CountyEvent {
    // 1. Idempotency Guard: Avoid duplicate events if correlation ID provided
    if (input.correlationId) {
      const existing = db.prepare('SELECT * FROM county_events WHERE correlation_id = ?').get(input.correlationId) as any;
      if (existing) {
        return {
          ...existing,
          details: existing.details ? JSON.parse(existing.details) : null,
        };
      }
    }

    const eventId = crypto.randomUUID();
    const severity = input.severity || 'info';
    const visibility = input.visibility || 'county_wide';
    const sensitivity = input.sensitivity || 'normal';

    // Fetch docket metadata if docketId provided
    let docketName: string | null = null;
    let docketAbbr: string | null = null;
    if (input.docketId) {
      const docket = db.prepare('SELECT name, abbreviation FROM dockets WHERE id = ?').get(input.docketId) as any;
      if (docket) {
        docketName = docket.name;
        docketAbbr = docket.abbreviation;
      }
    }

    // Insert into county_events table
    db.prepare(`
      INSERT INTO county_events (
        id, event_type, acting_user_id, acting_user_name, acting_user_role,
        docket_id, department_id, related_record_id, related_record_type,
        summary, details, previous_status, new_status,
        severity, visibility, sensitivity, correlation_id, timestamp
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    `).run(
      eventId,
      input.eventType,
      input.actingUser?.id || 'system',
      input.actingUser?.fullName || (input.actingUser as any)?.name || 'County Administrator',
      input.actingUser?.role || 'staff',
      input.docketId || null,
      input.departmentId || null,
      input.relatedRecordId || null,
      input.relatedRecordType || null,
      input.summary || '',
      input.details ? JSON.stringify(input.details) : null,
      input.previousStatus || null,
      input.newStatus || null,
      severity,
      visibility,
      sensitivity,
      input.correlationId || null
    );

    // Fetch newly recorded event
    const savedRow = db.prepare('SELECT * FROM county_events WHERE id = ?').get(eventId) as any;
    const event: CountyEvent = {
      ...savedRow,
      docket_name: docketName,
      docket_abbreviation: docketAbbr,
      details: savedRow.details ? JSON.parse(savedRow.details) : null,
    };

    // Mirror to legacy activity_feed for backwards compatibility
    try {
      db.prepare(`
        INSERT INTO activity_feed (
          id, event_type, docket_id, user_id, user_name, user_role,
          related_record_id, related_record_type, summary, details, severity, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
      `).run(
        crypto.randomUUID(),
        input.eventType,
        input.docketId || null,
        input.actingUser.id,
        input.actingUser.fullName,
        input.actingUser.role,
        input.relatedRecordId || null,
        input.relatedRecordType || null,
        input.summary,
        input.details ? JSON.stringify(input.details) : null,
        severity
      );
    } catch {
      // ignore feed mirror error
    }

    // 2. Evaluate Notification Rules and Dispatch
    try {
      this.evaluateNotificationRules(event);
    } catch (err) {
      console.error('Error evaluating notification rules:', err);
    }

    // 3. Broadcast to Real-Time SSE subscribers
    this.broadcastToSseClients(event);

    return event;
  }

  /**
   * Check if a user session is authorized to view a specific event payload.
   */
  static isUserAuthorizedForEvent(user: UserSession, event: CountyEvent): boolean {
    // Governor and Deputy Governor have county-wide executive oversight
    if (['governor', 'deputy_governor'].includes(user.role)) {
      // Even Governor shouldn't see restricted personnel matters unless specifically granted
      if (event.sensitivity === 'restricted' && event.event_type.startsWith('personnel_confidential')) {
        return false;
      }
      return true;
    }

    // Auditor has read-only access to county-wide and docket records, but not restricted personnel
    if (user.role === 'auditor') {
      return event.sensitivity !== 'restricted';
    }

    // Sysadmin has technical oversight, but not executive policy or confidential personnel records
    if (user.role === 'sys_admin') {
      return event.sensitivity !== 'restricted' && event.visibility !== 'executive_only';
    }

    // If visibility is executive_only, only executive leadership may view
    if (event.visibility === 'executive_only') {
      return ['governor', 'deputy_governor'].includes(user.role);
    }

    // If sensitivity is restricted, deny general officers
    if (event.sensitivity === 'restricted') {
      return false;
    }

    // If visibility is docket_only, user must belong to that docket
    if (event.visibility === 'docket_only') {
      if (!user.docket_id || user.docket_id !== event.docket_id) {
        return false;
      }
    }

    // CECMs and Chief Officers see all events in their assigned docket
    if (['cecm', 'chief_officer', 'docket_admin'].includes(user.role)) {
      if (user.docket_id && event.docket_id && user.docket_id === event.docket_id) {
        return true;
      }
      // If county_wide event, allow if not executive_only
      return event.visibility === 'county_wide';
    }

    // Departmental Officers, Project Managers, Inspectors
    if (event.docket_id && user.docket_id && event.docket_id === user.docket_id) {
      return true;
    }

    return event.visibility === 'county_wide';
  }

  /**
   * Broadcast an event to connected SSE clients who are authorized to receive it.
   */
  private static broadcastToSseClients(event: CountyEvent): void {
    const deadClientIds: string[] = [];

    sseClients.forEach((client, clientId) => {
      try {
        if (this.isUserAuthorizedForEvent(client.user, event)) {
          // Construct clean event payload avoiding private leakages
          const payload = {
            id: event.id,
            eventType: event.event_type,
            summary: event.summary,
            severity: event.severity,
            docketId: event.docket_id,
            docketName: event.docket_name,
            docketAbbreviation: event.docket_abbreviation,
            relatedRecordId: event.related_record_id,
            relatedRecordType: event.related_record_type,
            actingUserName: event.acting_user_name,
            actingUserRole: event.acting_user_role,
            timestamp: event.timestamp,
          };

          client.res.write(`id: ${event.id}\n`);
          client.res.write(`event: county_operation\n`);
          client.res.write(`data: ${JSON.stringify(payload)}\n\n`);
        }
      } catch (err) {
        deadClientIds.push(clientId);
      }
    });

    for (const deadId of deadClientIds) {
      sseClients.delete(deadId);
    }
  }

  /**
   * Broadcast lightweight real-time GPS or Verification delta events to authorized SSE clients
   * without flooding notifications or activity_feed on periodic location pings.
   */
  static broadcastFieldGpsEvent(
    eventName: 'field_location_updated' | 'inspection_verification_updated',
    payload: {
      docketId: string | null;
      projectId?: string | null;
      officerUserId?: string | null;
      data: Record<string, any>;
    }
  ): void {
    const deadClientIds: string[] = [];

    sseClients.forEach((client, clientId) => {
      try {
        const u = client.user;
        const isCountyWide = ['governor', 'deputy_governor', 'sys_admin', 'auditor'].includes(u.role);
        let authorized = isCountyWide;

        if (!authorized && payload.docketId && u.docket_id === payload.docketId) {
          if (['cecm', 'chief_officer', 'docket_admin', 'project_manager', 'dept_officer'].includes(u.role)) {
            authorized = true;
          } else if (['engineer', 'field_officer', 'field_inspector'].includes(u.role)) {
            if (payload.officerUserId && payload.officerUserId === u.id) {
              authorized = true;
            } else if (payload.projectId) {
              const direct = db
                .prepare('SELECT id FROM projects WHERE id = ? AND (assigned_engineer_id = ? OR assigned_field_officer_id = ?)')
                .get(payload.projectId, u.id, u.id);
              const linked = db
                .prepare('SELECT id FROM project_assignments WHERE project_id = ? AND user_id = ?')
                .get(payload.projectId, u.id);
              authorized = Boolean(direct || linked || u.assigned_project_id === payload.projectId);
            }
          }
        }

        if (authorized) {
          client.res.write(`id: gps-${Date.now()}\n`);
          client.res.write(`event: ${eventName}\n`);
          client.res.write(`data: ${JSON.stringify(payload.data)}\n\n`);
        }
      } catch {
        deadClientIds.push(clientId);
      }
    });

    for (const deadId of deadClientIds) {
      sseClients.delete(deadId);
    }
  }

  /**
   * Evaluates active notification rules and creates targeted user notification records.
   */
  private static evaluateNotificationRules(event: CountyEvent): void {
    const rules = db.prepare(`
      SELECT * FROM notification_rules
      WHERE is_active = 1
        AND (event_type = ? OR event_type = '*')
        AND (docket_id IS NULL OR docket_id = ?)
    `).all(event.event_type, event.docket_id || '') as any[];

    for (const rule of rules) {
      // Check condition (e.g. priority match)
      if (rule.trigger_condition && rule.trigger_condition !== '*') {
        try {
          const condition = JSON.parse(rule.trigger_condition);
          if (condition.priority && Array.isArray(condition.priority)) {
            if (!condition.priority.includes(event.severity)) continue;
          }
        } catch {
          // ignore parsing error
        }
      }

      // Determine recipient user IDs based on recipient_strategy
      const recipientUserIds = this.resolveRecipients(rule.recipient_strategy, rule.specific_role, event);

      // Title and Message interpolation
      const title = (rule.title_template || 'Operational Alert')
        .replace('{record_code}', event.related_record_id || event.docket_abbreviation || 'County Record')
        .replace('{docket_name}', event.docket_name || 'County Executive');

      const message = (rule.message_template || event.summary)
        .replace('{acting_user_name}', event.acting_user_name)
        .replace('{summary}', event.summary)
        .replace('{docket_name}', event.docket_name || 'County Executive');

      // Create notifications for each recipient
      for (const userId of recipientUserIds) {
        // Prevent notify-self for routine actions unless requested
        if (userId === event.acting_user_id && !['inspection_corrective_action', 'executive_action_assigned'].includes(event.event_type)) {
          continue;
        }

        const notifId = crypto.randomUUID();
        db.prepare(`
          INSERT INTO notifications (
            id, user_id, event_id, title, message, type, priority,
            is_read, related_docket_id, related_record_id, related_record_type,
            action_link, delivery_channel, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, 'in_app', datetime('now'))
        `).run(
          notifId,
          userId,
          event.id,
          title,
          message,
          event.severity,
          rule.priority || 'medium',
          event.docket_id || null,
          event.related_record_id || null,
          event.related_record_type || null,
          this.buildActionLink(event)
        );

        // Queue in event_outbox for background delivery reliability
        try {
          db.prepare(`
            INSERT INTO event_outbox (
              id, event_id, channel, payload, recipient, status, created_at
            ) VALUES (?, ?, 'in_app', ?, ?, 'delivered', datetime('now'))
          `).run(
            crypto.randomUUID(),
            event.id,
            JSON.stringify({ notifId, title, message, priority: rule.priority }),
            userId
          );
        } catch {
          // ignore outbox error
        }
      }
    }
  }

  /**
   * Resolve target user IDs according to strategy.
   */
  private static resolveRecipients(strategy: string, specificRole: string | null, event: CountyEvent): string[] {
    const recipientIds: string[] = [];

    switch (strategy) {
      case 'governor': {
        const gov = db.prepare("SELECT id FROM users WHERE role = 'governor' AND is_active = 1 LIMIT 1").get() as any;
        if (gov) recipientIds.push(gov.id);
        break;
      }

      case 'assigned_cecm': {
        if (event.docket_id) {
          const docket = db.prepare('SELECT cecm_user_id FROM dockets WHERE id = ?').get(event.docket_id) as any;
          if (docket?.cecm_user_id) recipientIds.push(docket.cecm_user_id);
        }
        break;
      }

      case 'assigned_chief_officer': {
        if (event.docket_id) {
          const docket = db.prepare('SELECT chief_officer_user_id FROM dockets WHERE id = ?').get(event.docket_id) as any;
          if (docket?.chief_officer_user_id) recipientIds.push(docket.chief_officer_user_id);
        }
        break;
      }

      case 'project_manager': {
        if (event.related_record_type === 'project' && event.related_record_id) {
          const project = db.prepare('SELECT created_by FROM projects WHERE id = ?').get(event.related_record_id) as any;
          if (project?.created_by) recipientIds.push(project.created_by);
        }
        break;
      }

      case 'all_docket_officers': {
        if (event.docket_id) {
          const officers = db.prepare('SELECT id FROM users WHERE docket_id = ? AND is_active = 1').all(event.docket_id) as any[];
          for (const o of officers) recipientIds.push(o.id);
        }
        break;
      }

      case 'specific_role': {
        if (specificRole) {
          const users = db.prepare('SELECT id FROM users WHERE role = ? AND is_active = 1').all(specificRole) as any[];
          for (const u of users) recipientIds.push(u.id);
        }
        break;
      }

      case 'assigned_user': {
        // Look up assigned officer from corrective action or executive action
        if (event.details?.assignedOfficerId) {
          recipientIds.push(event.details.assignedOfficerId);
        }
        break;
      }

      default:
        break;
    }

    const uniqueIds = Array.from(new Set(recipientIds)).filter(Boolean);
    if (uniqueIds.length === 0) return [];
    const placeholders = uniqueIds.map(() => '?').join(', ');
    const validRows = db.prepare(`SELECT id FROM users WHERE id IN (${placeholders})`).all(...uniqueIds) as Array<{ id: string }>;
    return validRows.map(r => r.id);
  }

  /**
   * Helper to build deep-link routes for notifications.
   */
  private static buildActionLink(event: CountyEvent): string {
    if (event.related_record_type === 'project' && event.related_record_id) {
      return `/projects?selectedId=${event.related_record_id}`;
    }
    if (event.related_record_type === 'inspection') {
      return `/inspections`;
    }
    if (event.related_record_type === 'executive_decision') {
      return `/decisions`;
    }
    if (event.related_record_type === 'infrastructure_issue') {
      return `/gis`;
    }
    if (event.docket_id) {
      return `/dockets`;
    }
    return `/dashboard`;
  }
}
