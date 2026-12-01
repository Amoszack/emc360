import { Router } from 'express';
import crypto from 'node:crypto';
import { db } from '../db';
import {
  authenticate,
  AuthenticatedRequest,
  requireRole,
  getUserById,
  verifyToken,
  enforceDocketScope,
  resolveScopedDocketId,
  isDocketIsolatedUser,
  enforceProjectAssignmentScope,
  type UserSession,
} from '../auth';
import { CountyEventService } from '../services/CountyEventService';
import { WorkflowEngine } from '../services/WorkflowEngine';
import { FieldGpsService, evaluateSiteGeofence } from '../services/FieldGpsService';

export const operationsRouter = Router();

// =============================================================================
// 1. REAL-TIME SERVER-SENT EVENTS (SSE) STREAM
// =============================================================================
operationsRouter.get('/events/stream', (req, res) => {
  // Support token from Authorization header or ?token= query parameter (EventSource standard)
  const token = req.query.token as string || (req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.slice(7) : null);

  if (!token) {
    return res.status(401).json({ error: 'Authentication token required for real-time stream.' });
  }

  const userId = verifyToken(token);
  if (!userId) {
    return res.status(401).json({ error: 'Invalid or expired stream authentication token.' });
  }

  const user = getUserById(userId);
  if (!user) {
    return res.status(401).json({ error: 'User account disabled or not found.' });
  }

  // Set SSE Headers
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no'); // Disable proxy buffering
  res.flushHeaders?.();

  const clientId = crypto.randomUUID();
  CountyEventService.addSseClient(clientId, res, user);

  // Send initial connected handshake
  res.write(`id: handshake-${clientId}\n`);
  res.write(`event: connected\n`);
  res.write(`data: ${JSON.stringify({
    connected: true,
    clientId,
    userRole: user.role,
    county: 'Elgeyo-Marakwet County Government',
    activeSubscribers: CountyEventService.getActiveClientCount(),
    timestamp: new Date().toISOString()
  })}\n\n`);

  // Heartbeat ping every 25 seconds to keep connection alive through load balancers
  const heartbeat = setInterval(() => {
    try {
      res.write(`: ping ${Date.now()}\n\n`);
    } catch {
      clearInterval(heartbeat);
      CountyEventService.removeSseClient(clientId);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    CountyEventService.removeSseClient(clientId);
  });
});

// =============================================================================
// 2. CENTRAL EVENTS QUERY & INCREMENTAL CATCH-UP
// =============================================================================
operationsRouter.get('/events', authenticate, (req: AuthenticatedRequest, res) => {
  const {
    since,
    docketId,
    eventType,
    severity,
    search,
    limit = 50,
  } = req.query as {
    since?: string;
    docketId?: string;
    eventType?: string;
    severity?: string;
    search?: string;
    limit?: any;
  };

  const conditions: string[] = ['1=1'];
  const params: any[] = [];

  if (since) {
    conditions.push('e.timestamp > ?');
    params.push(since);
  }

  const scope = resolveScopedDocketId(req, res, docketId, 'COUNTY_EVENTS');
  if (!scope.ok) return;

  if (scope.docketId) {
    conditions.push('(e.docket_id = ? OR e.docket_id IS NULL)');
    params.push(scope.docketId);
  }

  if (eventType && eventType !== 'all') {
    conditions.push('e.event_type = ?');
    params.push(eventType);
  }

  if (severity && severity !== 'all') {
    conditions.push('e.severity = ?');
    params.push(severity);
  }

  if (search && search.trim()) {
    conditions.push('(e.summary LIKE ? OR e.acting_user_name LIKE ?)');
    params.push(`%${search.trim()}%`, `%${search.trim()}%`);
  }

  const query = `
    SELECT e.*, d.name as docket_name, d.abbreviation as docket_abbreviation
    FROM county_events e
    LEFT JOIN dockets d ON e.docket_id = d.id
    WHERE ${conditions.join(' AND ')}
    ORDER BY e.timestamp DESC
    LIMIT ?
  `;
  params.push(Math.min(parseInt(limit, 10) || 50, 100));

  const allEvents = db.prepare(query).all(...params) as any[];

  // Server-side privacy & authorization filtering
  const user = req.user!;
  const filteredEvents = allEvents.filter(event => {
    return CountyEventService.isUserAuthorizedForEvent(user, {
      ...event,
      details: event.details ? JSON.parse(event.details) : null,
    });
  });

  res.json({
    count: filteredEvents.length,
    events: filteredEvents.map(e => ({
      ...e,
      details: e.details ? JSON.parse(e.details) : null,
    })),
  });
});

// =============================================================================
// 3. PROJECT PROGRESS UPDATES & SITE OPERATIONS
// =============================================================================
operationsRouter.get('/projects/:id/updates', authenticate, (req: AuthenticatedRequest, res) => {
  const project = db.prepare('SELECT docket_id FROM projects WHERE id = ?').get(req.params.id) as any;
  if (!project) return res.status(404).json({ error: 'Project not found.' });
  if (!enforceProjectAssignmentScope(req, res, req.params.id, 'PROJECT_UPDATES', req.params.id)) return;

  const updates = db.prepare(`
    SELECT u.*, p.title as project_title, p.project_code, m.title as milestone_title
    FROM project_progress_updates u
    JOIN projects p ON u.project_id = p.id
    LEFT JOIN project_milestones m ON u.milestone_id = m.id
    WHERE u.project_id = ?
    ORDER BY u.created_at DESC
  `).all(req.params.id) as any[];

  res.json(updates.map(u => ({
    ...u,
    evidence_urls: JSON.parse(u.evidence_urls || '[]'),
  })));
});

operationsRouter.post('/projects/:id/updates', authenticate, (req: AuthenticatedRequest, res) => {
  const { id: projectId } = req.params;
  const {
    reportingPeriod,
    progressPercentage,
    workCompleted,
    milestoneId,
    challenges,
    risks,
    requiredIntervention,
    evidenceUrls,
    verifiedLocation,
    latitude,
    longitude,
    accuracyMeters,
  } = req.body;

  const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(projectId) as any;
  if (!project) return res.status(404).json({ error: 'Project not found.' });
  if (!enforceProjectAssignmentScope(req, res, projectId, 'PROJECT_UPDATES', projectId)) return;

  const progress = Math.min(Math.max(Number(progressPercentage) || 0, 0), 100);
  const updateId = crypto.randomUUID();
  const latNum = latitude !== undefined && latitude !== null && latitude !== '' ? Number(latitude) : null;
  const lngNum = longitude !== undefined && longitude !== null && longitude !== '' ? Number(longitude) : null;
  const accNum = accuracyMeters !== undefined && accuracyMeters !== null && accuracyMeters !== '' ? Number(accuracyMeters) : null;

  const cfg = FieldGpsService.getEffectiveGeofenceConfig(projectId, project.docket_id);
  const geofence = evaluateSiteGeofence({
    siteLat: project.latitude ?? null,
    siteLng: project.longitude ?? null,
    radiusMeters: cfg.geofence_radius_meters,
    requiredAccuracyMeters: cfg.required_accuracy_meters,
    officerLat: latNum,
    officerLng: lngNum,
    accuracyMeters: accNum,
  });

  const isFieldSubmitter = ['field_officer', 'field_inspector'].includes(req.user?.role || '');

  db.prepare(`
    INSERT INTO project_progress_updates (
      id, project_id, docket_id, reported_by_id, reported_by_name, reported_by_role,
      reporting_period, previous_progress_percentage, progress_percentage, work_completed, milestone_id,
      challenges, risks, required_intervention, evidence_urls,
      verified_location, latitude, longitude, gps_accuracy_meters,
      distance_from_site_meters, configured_radius_meters, geofence_outcome,
      verification_status, status_at_update, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
  `).run(
    updateId,
    projectId,
    project.docket_id,
    req.user!.id,
    req.user!.full_name,
    req.user!.role,
    reportingPeriod || 'Current Month',
    Number(project.progress_percentage) || 0,
    progress,
    workCompleted || 'Routine progress recorded.',
    milestoneId || null,
    challenges || null,
    risks || null,
    requiredIntervention || null,
    JSON.stringify(evidenceUrls || []),
    verifiedLocation || null,
    latNum,
    lngNum,
    accNum,
    geofence.distanceMeters,
    geofence.configuredRadiusMeters,
    geofence.geofenceOutcome,
    isFieldSubmitter ? 'awaiting_verification' : 'verified',
    project.status
  );

  // Update progress percentage on project record (never auto-complete)
  db.prepare(`
    UPDATE projects SET
      progress_percentage = ?,
      updated_at = datetime('now')
    WHERE id = ?
  `).run(progress, projectId);

  // If milestone completed
  if (milestoneId) {
    db.prepare(`
      UPDATE project_milestones SET
        status = 'completed',
        completion_date = datetime('now')
      WHERE id = ?
    `).run(milestoneId);
  }

  // Record Central County Event & evaluate notification rules
  const event = CountyEventService.recordEvent({
    eventType: 'project_progress_reported',
    actingUser: {
      id: req.user!.id,
      fullName: req.user!.full_name,
      role: req.user!.role,
    },
    docketId: project.docket_id,
    relatedRecordId: project.id,
    relatedRecordType: 'project',
    summary: `Project progress reported: ${project.title} (${project.project_code}) is at ${progress}%`,
    details: {
      projectId,
      progress,
      workCompleted,
      reportingPeriod,
    },
    previousStatus: `${project.progress_percentage}%`,
    newStatus: `${progress}%`,
    severity: progress >= 100 ? 'success' : 'info',
  });

  res.status(201).json({
    message: 'Project progress update committed to county operations registry.',
    updateId,
    progress,
    eventId: event.id,
  });
});

// =============================================================================
// 4. CORRECTIVE ACTIONS (FIELD INSPECTION FINDINGS)
// =============================================================================
operationsRouter.get('/corrective-actions', authenticate, (req: AuthenticatedRequest, res) => {
  const { docketId, status } = req.query as { docketId?: string; status?: string };

  const conditions: string[] = ['1=1'];
  const params: any[] = [];

  const scope = resolveScopedDocketId(req, res, docketId, 'CORRECTIVE_ACTIONS');
  if (!scope.ok) return;

  if (scope.docketId) {
    conditions.push('c.docket_id = ?');
    params.push(scope.docketId);
  }

  if (status && status !== 'all') {
    conditions.push('c.status = ?');
    params.push(status);
  }

  const actions = db.prepare(`
    SELECT c.*, p.title as project_title, p.project_code,
           d.name as docket_name, d.abbreviation as docket_abbreviation
    FROM corrective_actions c
    JOIN projects p ON c.project_id = p.id
    LEFT JOIN dockets d ON c.docket_id = d.id
    WHERE ${conditions.join(' AND ')}
    ORDER BY c.due_date ASC
  `).all(...params);

  res.json(actions);
});

operationsRouter.post('/corrective-actions', authenticate, (req: AuthenticatedRequest, res) => {
  const {
    inspectionId,
    projectId,
    finding,
    actionRequired,
    assignedToUserId,
    dueDate,
  } = req.body;

  if (!projectId || !finding || !actionRequired || !assignedToUserId || !dueDate) {
    return res.status(400).json({ error: 'Inspection, project, finding, action, assigned officer, and due date are required.' });
  }

  const project = db.prepare('SELECT docket_id, title, project_code FROM projects WHERE id = ?').get(projectId) as any;
  if (!project) return res.status(404).json({ error: 'Project not found.' });
  if (!enforceDocketScope(req, res, project.docket_id, 'CORRECTIVE_ACTIONS', projectId)) return;

  const assignedUser = db.prepare('SELECT full_name FROM users WHERE id = ?').get(assignedToUserId) as any;
  const actionId = crypto.randomUUID();

  db.prepare(`
    INSERT INTO corrective_actions (
      id, inspection_id, project_id, docket_id, finding, action_required,
      assigned_to_user_id, assigned_to_name, due_date, status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', datetime('now'))
  `).run(
    actionId,
    inspectionId || crypto.randomUUID(),
    projectId,
    project.docket_id,
    finding,
    actionRequired,
    assignedToUserId,
    assignedUser?.full_name || 'Designated Officer',
    dueDate
  );

  // Record Central County Event & notify assigned officer
  CountyEventService.recordEvent({
    eventType: 'inspection_corrective_action',
    actingUser: {
      id: req.user!.id,
      fullName: req.user!.full_name,
      role: req.user!.role,
    },
    docketId: project.docket_id,
    relatedRecordId: projectId,
    relatedRecordType: 'inspection',
    summary: `Corrective action required on ${project.title}: ${finding}`,
    details: {
      actionId,
      assignedOfficerId: assignedToUserId,
      dueDate,
      actionRequired,
    },
    severity: 'warning',
    visibility: 'county_wide',
  });

  res.status(201).json({ message: 'Corrective action assigned and notified.', id: actionId });
});

operationsRouter.put('/corrective-actions/:id/resolve', authenticate, (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  const { resolutionNotes } = req.body;

  const action = db.prepare('SELECT * FROM corrective_actions WHERE id = ?').get(id) as any;
  if (!action) return res.status(404).json({ error: 'Corrective action not found.' });
  if (!enforceDocketScope(req, res, action.docket_id, 'CORRECTIVE_ACTIONS', id)) return;

  db.prepare(`
    UPDATE corrective_actions SET
      status = 'resolved',
      resolution_notes = ?,
      resolved_at = datetime('now')
    WHERE id = ?
  `).run(resolutionNotes || 'Remediation completed and verified.', id);

  CountyEventService.recordEvent({
    eventType: 'corrective_action_resolved',
    actingUser: {
      id: req.user!.id,
      fullName: req.user!.full_name,
      role: req.user!.role,
    },
    docketId: action.docket_id,
    relatedRecordId: action.project_id,
    relatedRecordType: 'inspection',
    summary: `Corrective action resolved for project ${action.project_id}: ${action.action_required}`,
    severity: 'success',
  });

  res.json({ message: 'Corrective action marked as resolved.' });
});

// =============================================================================
// 5. INFRASTRUCTURE ISSUES & INCIDENT REPORTING
// =============================================================================
operationsRouter.get('/infrastructure-issues', authenticate, (req: AuthenticatedRequest, res) => {
  const { docketId, status, priority } = req.query as { docketId?: string; status?: string; priority?: string };

  const conditions: string[] = ['1=1'];
  const params: any[] = [];

  const scope = resolveScopedDocketId(req, res, docketId, 'INFRASTRUCTURE_ISSUES');
  if (!scope.ok) return;

  if (scope.docketId) {
    conditions.push('i.docket_id = ?');
    params.push(scope.docketId);
  }

  if (status && status !== 'all') {
    conditions.push('i.status = ?');
    params.push(status);
  }

  if (priority && priority !== 'all') {
    conditions.push('i.priority = ?');
    params.push(priority);
  }

  const issues = db.prepare(`
    SELECT i.*, d.name as docket_name, d.abbreviation as docket_abbreviation
    FROM infrastructure_issues i
    LEFT JOIN dockets d ON i.docket_id = d.id
    WHERE ${conditions.join(' AND ')}
    ORDER BY
      CASE i.priority WHEN 'emergency' THEN 1 WHEN 'high' THEN 2 WHEN 'medium' THEN 3 ELSE 4 END,
      i.created_at DESC
  `).all(...params);

  res.json(issues);
});

operationsRouter.post('/infrastructure-issues', authenticate, (req: AuthenticatedRequest, res) => {
  const {
    docketId,
    title,
    category,
    description,
    affectedProjectId,
    affectedAssetId,
    subCounty,
    ward,
    priority = 'medium',
    latitude,
    longitude,
  } = req.body;

  if (!docketId || !title || !category || !subCounty || !ward) {
    return res.status(400).json({ error: 'Docket, title, category, sub-county, and ward are required.' });
  }
  if (!enforceDocketScope(req, res, docketId, 'INFRASTRUCTURE_ISSUES')) return;

  let latVal: number | null = null;
  let lngVal: number | null = null;
  if (latitude !== undefined && longitude !== undefined && latitude !== null && longitude !== null) {
    const latNum = Number(latitude);
    const lngNum = Number(longitude);
    if (!isNaN(latNum) && !isNaN(lngNum)) {
      if (latNum < 0.15 || latNum > 1.40 || lngNum < 35.20 || lngNum > 35.80) {
        return res.status(400).json({
          error: `Coordinates [${latNum}, ${lngNum}] fall outside the geographical boundary of Elgeyo-Marakwet County (0.15°N - 1.40°N, 35.20°E - 35.80°E).`,
        });
      }
      latVal = latNum;
      lngVal = lngNum;
    }
  }

  const count = (db.prepare('SELECT COUNT(*) as c FROM infrastructure_issues').get() as any)?.c || 0;
  const issueCode = `EMC/ISS-${String(count + 1).padStart(4, '0')}`;
  const id = crypto.randomUUID();

  db.prepare(`
    INSERT INTO infrastructure_issues (
      id, issue_code, docket_id, title, category, description,
      affected_project_id, affected_asset_id, sub_county, ward,
      latitude, longitude,
      priority, status, reported_by_id, reported_by_name,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'reported', ?, ?, datetime('now'), datetime('now'))
  `).run(
    id,
    issueCode,
    docketId,
    title.trim(),
    category,
    description || 'Infrastructure service disruption reported.',
    affectedProjectId || null,
    affectedAssetId || null,
    subCounty,
    ward,
    latVal,
    lngVal,
    priority,
    req.user!.id,
    req.user!.full_name
  );

  // Emit central county event
  CountyEventService.recordEvent({
    eventType: 'infrastructure_issue_reported',
    actingUser: {
      id: req.user!.id,
      fullName: req.user!.full_name,
      role: req.user!.role,
    },
    docketId,
    relatedRecordId: id,
    relatedRecordType: 'infrastructure_issue',
    summary: `Infrastructure Issue [${issueCode}]: ${title} in ${subCounty} (${ward})`,
    details: { issueCode, category, priority, subCounty, ward },
    severity: priority === 'emergency' || priority === 'high' ? 'critical' : 'warning',
  });

  res.status(201).json({
    message: 'Infrastructure problem registered in county operational response system.',
    id,
    issueCode,
  });
});

operationsRouter.put('/infrastructure-issues/:id', authenticate, (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  const { status, resolutionNotes, assignedOfficerId } = req.body;

  const issue = db.prepare('SELECT * FROM infrastructure_issues WHERE id = ?').get(id) as any;
  if (!issue) return res.status(404).json({ error: 'Infrastructure issue not found.' });
  if (!enforceDocketScope(req, res, issue.docket_id, 'INFRASTRUCTURE_ISSUES', id)) return;

  let assignedOfficerName = issue.assigned_officer_name;
  if (assignedOfficerId) {
    const officer = db.prepare('SELECT full_name FROM users WHERE id = ?').get(assignedOfficerId) as any;
    if (officer) assignedOfficerName = officer.full_name;
  }

  db.prepare(`
    UPDATE infrastructure_issues SET
      status = COALESCE(?, status),
      resolution_notes = COALESCE(?, resolution_notes),
      assigned_officer_id = COALESCE(?, assigned_officer_id),
      assigned_officer_name = ?,
      resolution_date = CASE WHEN ? = 'resolved' THEN datetime('now') ELSE resolution_date END,
      updated_at = datetime('now')
    WHERE id = ?
  `).run(
    status || null,
    resolutionNotes || null,
    assignedOfficerId || null,
    assignedOfficerName,
    status,
    id
  );

  if (status && status !== issue.status) {
    CountyEventService.recordEvent({
      eventType: 'infrastructure_issue_status_updated',
      actingUser: {
        id: req.user!.id,
        fullName: req.user!.full_name,
        role: req.user!.role,
      },
      docketId: issue.docket_id,
      relatedRecordId: issue.id,
      relatedRecordType: 'infrastructure_issue',
      summary: `Infrastructure issue ${issue.issue_code} updated to ${status}.`,
      severity: status === 'resolved' ? 'success' : 'info',
    });
  }

  res.json({ message: 'Infrastructure issue updated successfully.' });
});

// =============================================================================
// 6. EXECUTIVE ACTIONS TRACKER (CONNECTED TO DECISIONS)
// =============================================================================
operationsRouter.get('/executive-actions', authenticate, (req: AuthenticatedRequest, res) => {
  const { docketId, status, priority } = req.query as { docketId?: string; status?: string; priority?: string };

  const conditions: string[] = ['1=1'];
  const params: any[] = [];

  const scope = resolveScopedDocketId(req, res, docketId, 'EXECUTIVE_ACTIONS');
  if (!scope.ok) return;

  if (scope.docketId) {
    conditions.push('a.docket_id = ?');
    params.push(scope.docketId);
  }

  if (status && status !== 'all') {
    conditions.push('a.status = ?');
    params.push(status);
  }

  if (priority && priority !== 'all') {
    conditions.push('a.priority = ?');
    params.push(priority);
  }

  const actions = db.prepare(`
    SELECT a.*, d.name as docket_name, d.abbreviation as docket_abbreviation
    FROM executive_actions a
    LEFT JOIN dockets d ON a.docket_id = d.id
    WHERE ${conditions.join(' AND ')}
    ORDER BY a.due_date ASC
  `).all(...params);

  res.json(actions);
});

operationsRouter.post('/executive-actions', authenticate, requireRole('governor', 'deputy_governor', 'cecm', 'sys_admin'), (req: AuthenticatedRequest, res) => {
  const {
    decisionId,
    title,
    description,
    responsibleOffice,
    assignedOfficerId,
    docketId,
    dueDate,
    priority = 'urgent',
  } = req.body;

  if (!title || !responsibleOffice || !assignedOfficerId || !docketId || !dueDate) {
    return res.status(400).json({ error: 'Title, office, assigned officer, docket, and due date are required.' });
  }
  if (!enforceDocketScope(req, res, docketId, 'EXECUTIVE_ACTIONS')) return;

  const officer = db.prepare('SELECT full_name FROM users WHERE id = ?').get(assignedOfficerId) as any;
  const count = (db.prepare('SELECT COUNT(*) as c FROM executive_actions').get() as any)?.c || 0;
  const actionCode = `EMC/ACT-${String(count + 1).padStart(3, '0')}`;
  const actionId = crypto.randomUUID();

  db.prepare(`
    INSERT INTO executive_actions (
      id, action_code, decision_id, title, description, responsible_office,
      assigned_officer_id, assigned_officer_name, docket_id, due_date,
      priority, status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', datetime('now'), datetime('now'))
  `).run(
    actionId,
    actionCode,
    decisionId || null,
    title.trim(),
    description || 'Directive issued by Executive Authority.',
    responsibleOffice,
    assignedOfficerId,
    officer?.full_name || 'Designated Officer',
    docketId,
    dueDate,
    priority
  );

  CountyEventService.recordEvent({
    eventType: 'executive_action_assigned',
    actingUser: {
      id: req.user!.id,
      fullName: req.user!.full_name,
      role: req.user!.role,
    },
    docketId,
    relatedRecordId: actionId,
    relatedRecordType: 'executive_action',
    summary: `Directive [${actionCode}]: ${title} assigned to ${officer?.full_name}`,
    details: { assignedOfficerId, dueDate, priority, actionCode },
    severity: 'critical',
  });

  res.status(201).json({
    message: 'Executive action registered and assigned.',
    id: actionId,
    actionCode,
  });
});

operationsRouter.put('/executive-actions/:id/progress', authenticate, (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  const { progressPercentage, progressNotes, evidenceNotes, status } = req.body;

  const action = db.prepare('SELECT * FROM executive_actions WHERE id = ?').get(id) as any;
  if (!action) return res.status(404).json({ error: 'Executive action not found.' });
  if (!enforceDocketScope(req, res, action.docket_id, 'EXECUTIVE_ACTIONS', id)) return;

  const progress = Math.min(Math.max(Number(progressPercentage) || action.progress_percentage, 0), 100);
  const newStatus = status || (progress >= 100 ? 'awaiting_verification' : 'in_progress');

  db.prepare(`
    UPDATE executive_actions SET
      progress_percentage = ?,
      progress_notes = COALESCE(?, progress_notes),
      evidence_notes = COALESCE(?, evidence_notes),
      status = ?,
      updated_at = datetime('now')
    WHERE id = ?
  `).run(progress, progressNotes || null, evidenceNotes || null, newStatus, id);

  CountyEventService.recordEvent({
    eventType: 'executive_action_progress_updated',
    actingUser: {
      id: req.user!.id,
      fullName: req.user!.full_name,
      role: req.user!.role,
    },
    docketId: action.docket_id,
    relatedRecordId: id,
    relatedRecordType: 'executive_action',
    summary: `Executive Action [${action.action_code}] progress updated to ${progress}% (${newStatus})`,
    severity: 'info',
  });

  res.json({ message: 'Progress update committed.', newStatus, progress });
});

operationsRouter.put('/executive-actions/:id/verify', authenticate, requireRole('governor', 'deputy_governor'), (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  const { reviewerComments } = req.body;

  const action = db.prepare('SELECT * FROM executive_actions WHERE id = ?').get(id) as any;
  if (!action) return res.status(404).json({ error: 'Executive action not found.' });

  db.prepare(`
    UPDATE executive_actions SET
      status = 'completed',
      reviewer_comments = ?,
      verified_by = ?,
      completion_date = datetime('now'),
      updated_at = datetime('now')
    WHERE id = ?
  `).run(reviewerComments || 'Executive delivery verified by H.E. The Governor.', req.user!.full_name, id);

  CountyEventService.recordEvent({
    eventType: 'executive_action_completed',
    actingUser: {
      id: req.user!.id,
      fullName: req.user!.full_name,
      role: req.user!.role,
    },
    docketId: action.docket_id,
    relatedRecordId: id,
    relatedRecordType: 'executive_action',
    summary: `Executive Action [${action.action_code}] verified and completed by H.E. The Governor.`,
    severity: 'success',
  });

  res.json({ message: 'Executive action verified and marked completed.' });
});

// =============================================================================
// 7. NOTIFICATIONS CENTRE & PREFERENCES
// =============================================================================
operationsRouter.get('/notifications', authenticate, (req: AuthenticatedRequest, res) => {
  const { unreadOnly, priority, limit = 50 } = req.query as { unreadOnly?: string; priority?: string; limit?: any };

  const conditions: string[] = ['user_id = ?'];
  const params: any[] = [req.user!.id];

  if (unreadOnly === 'true') {
    conditions.push('is_read = 0');
  }

  if (priority && priority !== 'all') {
    conditions.push('priority = ?');
    params.push(priority);
  }

  const query = `
    SELECT * FROM notifications
    WHERE ${conditions.join(' AND ')}
    ORDER BY created_at DESC
    LIMIT ?
  `;
  params.push(Math.min(parseInt(limit, 10) || 50, 100));

  const items = db.prepare(query).all(...params);
  const unreadCount = (db.prepare('SELECT COUNT(*) as c FROM notifications WHERE user_id = ? AND is_read = 0').get(req.user!.id) as any)?.c || 0;

  res.json({
    unreadCount,
    notifications: items,
  });
});

operationsRouter.get('/notifications/unified-centre', authenticate, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const isDocketScoped = isDocketIsolatedUser(user) && Boolean(user.docket_id);
  const docketFilterId = isDocketScoped ? user.docket_id! : null;

  const unreadNotifications = db.prepare(`
    SELECT * FROM notifications WHERE user_id = ? AND is_read = 0 ORDER BY created_at DESC LIMIT 20
  `).all(user.id) as any[];

  const pendingApprovals: Array<{
    id: string;
    category: string;
    ref: string;
    title: string;
    detail: string;
    severity: 'urgent' | 'high' | 'medium';
    targetView: string;
    createdAt: string;
  }> = [];

  // 1. Electronic Documents awaiting action (executives, CECMs, COs, sys_admin)
  if (['governor', 'deputy_governor', 'cecm', 'chief_officer', 'sys_admin'].includes(user.role)) {
    try {
      const docs = db.prepare(`
        SELECT id, doc_number, title, approval_stage, current_approver_role, created_at
        FROM electronic_documents
        WHERE approval_stage IN ('co_review', 'cecm_endorsement', 'executive_assent')
        ${docketFilterId ? 'AND (docket_id = ? OR docket_id IS NULL)' : ''}
        ORDER BY created_at DESC LIMIT 15
      `).all(...(docketFilterId ? [docketFilterId] : [])) as any[];
      for (const d of docs) {
        pendingApprovals.push({
          id: `doc-${d.id}`,
          category: 'Document Approval',
          ref: d.doc_number,
          title: d.title,
          detail: `Stage: ${d.approval_stage.replace(/_/g, ' ')}`,
          severity: d.approval_stage === 'executive_assent' ? 'urgent' : 'high',
          targetView: 'workflows',
          createdAt: d.created_at,
        });
      }
    } catch {}
  }

  // 2. Finance Approvals: Budget Revisions, Pending Expenditures & Contract Payment Certificates
  if (['governor', 'deputy_governor', 'cecm', 'chief_officer', 'finance_officer', 'sys_admin'].includes(user.role)) {
    try {
      const revs = db.prepare(`
        SELECT r.id, r.revision_ref, r.revision_type, r.adjustment_amount, r.created_at
        FROM budget_revisions r
        JOIN budget_allocations a ON r.allocation_id = a.id
        WHERE r.status IN ('submitted', 'under_review')
        ${docketFilterId ? 'AND a.docket_id = ?' : ''}
        ORDER BY r.created_at DESC LIMIT 10
      `).all(...(docketFilterId ? [docketFilterId] : [])) as any[];
      for (const r of revs) {
        pendingApprovals.push({
          id: `rev-${r.id}`,
          category: 'Budget Revision',
          ref: r.revision_ref,
          title: `${r.revision_type.replace(/_/g, ' ')} (KES ${Number(r.adjustment_amount).toLocaleString()})`,
          detail: 'Awaiting treasury/executive assent',
          severity: 'high',
          targetView: 'finance',
          createdAt: r.created_at,
        });
      }

      const ipcs = db.prepare(`
        SELECT cpc.id, cpc.cert_ref, cpc.net_payable, c.contract_title, cpc.created_at
        FROM contract_payment_certificates cpc
        JOIN contracts c ON cpc.contract_id = c.id
        WHERE cpc.status IN ('submitted', 'verified')
        ${docketFilterId ? 'AND c.docket_id = ?' : ''}
        ORDER BY cpc.created_at DESC LIMIT 10
      `).all(...(docketFilterId ? [docketFilterId] : [])) as any[];
      for (const p of ipcs) {
        pendingApprovals.push({
          id: `ipc-${p.id}`,
          category: 'Contract Certificate (IPC)',
          ref: p.cert_ref,
          title: p.contract_title,
          detail: `Net payable: KES ${Number(p.net_payable).toLocaleString()}`,
          severity: 'high',
          targetView: 'finance',
          createdAt: p.created_at,
        });
      }
    } catch {}
  }

  // 3. HR Leave Applications awaiting supervisor/HR review
  if (['governor', 'deputy_governor', 'hr_director', 'hr_officer', 'cecm', 'chief_officer', 'sys_admin'].includes(user.role)) {
    try {
      const leaves = db.prepare(`
        SELECT id, application_number, staff_name, leave_type, total_days, created_at
        FROM leave_applications
        WHERE status IN ('submitted', 'supervisor_recommended')
        ${docketFilterId ? 'AND docket_id = ?' : ''}
        ORDER BY created_at DESC LIMIT 10
      `).all(...(docketFilterId ? [docketFilterId] : [])) as any[];
      for (const l of leaves) {
        pendingApprovals.push({
          id: `lv-${l.id}`,
          category: 'HR Leave Approval',
          ref: l.application_number,
          title: `${l.staff_name} — ${l.leave_type} (${l.total_days} days)`,
          detail: 'Pending supervisor or HR clearance',
          severity: 'medium',
          targetView: 'hr',
          createdAt: l.created_at,
        });
      }
    } catch {}
  }

  const operationalAlerts: Array<{
    id: string;
    category: string;
    title: string;
    detail: string;
    severity: 'critical' | 'high' | 'warning';
    targetView: string;
    timestamp: string;
  }> = [];

  // Delayed projects
  try {
    const delayedProjects = db.prepare(`
      SELECT id, project_code, title, sub_county, updated_at
      FROM projects
      WHERE status = 'delayed'
      ${docketFilterId ? 'AND docket_id = ?' : ''}
      ORDER BY updated_at DESC LIMIT 10
    `).all(...(docketFilterId ? [docketFilterId] : [])) as any[];
    for (const p of delayedProjects) {
      operationalAlerts.push({
        id: `prj-delay-${p.id}`,
        category: 'Project Delay',
        title: `${p.project_code}: ${p.title}`,
        detail: `Status flagged delayed in ${p.sub_county}`,
        severity: 'high',
        targetView: 'projects',
        timestamp: p.updated_at,
      });
    }
  } catch {}

  // Contracts expiring within 60 days
  try {
    const expiringContracts = db.prepare(`
      SELECT id, contract_ref, contract_title, expected_completion_date
      FROM contracts
      WHERE status IN ('active', 'in_progress')
        AND date(expected_completion_date) <= date('now', '+60 days')
      ${docketFilterId ? 'AND docket_id = ?' : ''}
      ORDER BY expected_completion_date ASC LIMIT 10
    `).all(...(docketFilterId ? [docketFilterId] : [])) as any[];
    for (const c of expiringContracts) {
      operationalAlerts.push({
        id: `ctr-exp-${c.id}`,
        category: 'Contract Expiry',
        title: `${c.contract_ref}: ${c.contract_title}`,
        detail: `Completion deadline: ${c.expected_completion_date}`,
        severity: 'warning',
        targetView: 'finance',
        timestamp: c.expected_completion_date,
      });
    }
  } catch {}

  // Overdue SLA Citizen Cases
  try {
    const overdueReqs = db.prepare(`
      SELECT id, tracking_number, subject, sub_county, target_resolution_date
      FROM citizen_service_requests
      WHERE status NOT IN ('resolved', 'closed')
        AND datetime(target_resolution_date) < datetime('now')
      ${docketFilterId ? 'AND docket_id = ?' : ''}
      LIMIT 10
    `).all(...(docketFilterId ? [docketFilterId] : [])) as any[];
    for (const r of overdueReqs) {
      operationalAlerts.push({
        id: `sla-req-${r.id}`,
        category: 'SLA Breach',
        title: `${r.tracking_number}: ${r.subject}`,
        detail: `${r.sub_county} — SLA target ${r.target_resolution_date} exceeded`,
        severity: 'critical',
        targetView: 'citizen',
        timestamp: r.target_resolution_date,
      });
    }
  } catch {}

  // Active Emergency Incidents
  try {
    const activeEmergencies = db.prepare(`
      SELECT id, incident_code, title, severity, sub_county, created_at
      FROM emergency_incidents
      WHERE status NOT IN ('resolved', 'closed')
      ORDER BY created_at DESC LIMIT 10
    `).all() as any[];
    for (const e of activeEmergencies) {
      operationalAlerts.push({
        id: `emg-${e.id}`,
        category: 'Active Emergency',
        title: `[${String(e.severity).toUpperCase()}] ${e.incident_code}: ${e.title}`,
        detail: `Location: ${e.sub_county}`,
        severity: e.severity === 'critical' ? 'critical' : 'high',
        targetView: 'emergencies',
        timestamp: e.created_at,
      });
    }
  } catch {}

  // Overdue Asset Maintenance
  try {
    const dueAssets = db.prepare(`
      SELECT id, asset_code, name, next_maintenance_date
      FROM service_infrastructure_assets
      WHERE disposal_status = 'active'
        AND next_maintenance_date IS NOT NULL
        AND date(next_maintenance_date) <= date('now')
      ${docketFilterId ? 'AND docket_id = ?' : ''}
      LIMIT 10
    `).all(...(docketFilterId ? [docketFilterId] : [])) as any[];
    for (const a of dueAssets) {
      operationalAlerts.push({
        id: `ast-due-${a.id}`,
        category: 'Asset Maintenance Due',
        title: `${a.asset_code}: ${a.name}`,
        detail: `Scheduled service date ${a.next_maintenance_date} overdue`,
        severity: 'warning',
        targetView: 'assets',
        timestamp: a.next_maintenance_date,
      });
    }
  } catch {}

  // Active County Announcements
  let announcements: any[] = [];
  try {
    announcements = db.prepare(`
      SELECT id, notice_code, title, category, priority, summary, effective_date, published_by_name
      FROM county_announcements
      WHERE is_published = 1
      ORDER BY effective_date DESC, created_at DESC LIMIT 10
    `).all() as any[];
  } catch {}

  res.json({
    summary: {
      unreadNotificationsCount: unreadNotifications.length,
      pendingApprovalsCount: pendingApprovals.length,
      operationalAlertsCount: operationalAlerts.length,
      announcementsCount: announcements.length,
      totalActionableItems: unreadNotifications.length + pendingApprovals.length + operationalAlerts.length,
    },
    unreadNotifications,
    pendingApprovals,
    operationalAlerts,
    announcements,
  });
});

operationsRouter.put('/notifications/:id/read', authenticate, (req: AuthenticatedRequest, res) => {
  db.prepare(`
    UPDATE notifications SET
      is_read = 1,
      read_at = datetime('now')
    WHERE id = ? AND user_id = ?
  `).run(req.params.id, req.user!.id);

  res.json({ message: 'Notification marked as read.' });
});

operationsRouter.post('/notifications/read-all', authenticate, (req: AuthenticatedRequest, res) => {
  db.prepare(`
    UPDATE notifications SET
      is_read = 1,
      read_at = datetime('now')
    WHERE user_id = ? AND is_read = 0
  `).run(req.user!.id);

  res.json({ message: 'All notifications marked as read.' });
});

operationsRouter.get('/notification-rules', authenticate, (req: AuthenticatedRequest, res) => {
  const rules = db.prepare('SELECT * FROM notification_rules ORDER BY created_at ASC').all() as any[];
  res.json(rules.map(r => ({
    ...r,
    delivery_channels: JSON.parse(r.delivery_channels || '["in_app"]'),
  })));
});

operationsRouter.put('/notification-rules/:id/toggle', authenticate, requireRole('governor', 'sys_admin'), (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  const rule = db.prepare('SELECT is_active FROM notification_rules WHERE id = ?').get(id) as any;
  if (!rule) return res.status(404).json({ error: 'Rule not found.' });

  const nextStatus = rule.is_active === 1 ? 0 : 1;
  db.prepare('UPDATE notification_rules SET is_active = ? WHERE id = ?').run(nextStatus, id);

  res.json({ message: `Rule ${nextStatus === 1 ? 'activated' : 'deactivated'}.`, isActive: nextStatus });
});

operationsRouter.get('/notifications/preferences', authenticate, (req: AuthenticatedRequest, res) => {
  let prefs = db.prepare('SELECT * FROM notification_preferences WHERE user_id = ?').get(req.user!.id) as any;
  if (!prefs) {
    prefs = {
      user_id: req.user!.id,
      in_app_enabled: 1,
      email_enabled: 1,
      sms_enabled: 0,
      priority_threshold: 'low',
      muted_event_types: '[]',
    };
  }

  res.json({
    ...prefs,
    muted_event_types: JSON.parse(prefs.muted_event_types || '[]'),
  });
});

operationsRouter.put('/notifications/preferences', authenticate, (req: AuthenticatedRequest, res) => {
  const { inAppEnabled, emailEnabled, smsEnabled, priorityThreshold, mutedEventTypes } = req.body;

  db.prepare(`
    INSERT INTO notification_preferences (
      user_id, in_app_enabled, email_enabled, sms_enabled, priority_threshold, muted_event_types, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(user_id) DO UPDATE SET
      in_app_enabled = excluded.in_app_enabled,
      email_enabled = excluded.email_enabled,
      sms_enabled = excluded.sms_enabled,
      priority_threshold = excluded.priority_threshold,
      muted_event_types = excluded.muted_event_types,
      updated_at = datetime('now')
  `).run(
    req.user!.id,
    inAppEnabled ? 1 : 0,
    emailEnabled ? 1 : 0,
    smsEnabled ? 1 : 0,
    priorityThreshold || 'low',
    JSON.stringify(mutedEventTypes || [])
  );

  res.json({ message: 'Notification preferences updated.' });
});

// =============================================================================
// 8. REUSABLE WORKFLOW TRANSITION ROUTE
// =============================================================================
operationsRouter.post('/workflow/transition', authenticate, (req: AuthenticatedRequest, res) => {
  const { recordId, recordType, action, comments, docketId } = req.body;

  if (!recordId || !recordType || !action) {
    return res.status(400).json({ error: 'recordId, recordType, and action are required.' });
  }
  if (docketId && !enforceDocketScope(req, res, docketId, 'WORKFLOW_TRANSITION', recordId)) return;

  try {
    const result = WorkflowEngine.transition({
      recordId,
      recordType,
      docketId,
      action,
      performedBy: req.user!,
      comments,
    });

    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

operationsRouter.get('/workflow/:recordId/history', authenticate, (req: AuthenticatedRequest, res) => {
  const history = WorkflowEngine.getHistory(req.params.recordId);
  res.json(history);
});
