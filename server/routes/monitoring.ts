import { Router, Response } from 'express';
import { authenticate, AuthenticatedRequest, requireRole, logAudit } from '../auth';
import {
  OperationalMonitoringService,
  LogLevel,
  IncidentSeverity,
  IncidentPriority
} from '../services/OperationalMonitoringService';

export const monitoringRouter = Router();

// =============================================================================
// 1. TELEMETRY & SYSTEM HEALTH
// =============================================================================

monitoringRouter.get(
  '/monitoring/telemetry',
  authenticate,
  requireRole('sys_admin', 'governor', 'deputy_governor', 'auditor'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const summary = OperationalMonitoringService.getTelemetrySummary();
      res.json(summary);
    } catch (err: any) {
      console.error('Error fetching telemetry:', err);
      res.status(500).json({ error: 'Failed to retrieve telemetry summary' });
    }
  }
);

monitoringRouter.get(
  '/monitoring/storage',
  authenticate,
  requireRole('sys_admin', 'governor', 'deputy_governor', 'auditor'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const storage = OperationalMonitoringService.getStorageFootprint();
      res.json(storage);
    } catch (err: any) {
      console.error('Error fetching storage stats:', err);
      res.status(500).json({ error: 'Failed to retrieve storage footprint' });
    }
  }
);

monitoringRouter.get(
  '/monitoring/tables',
  authenticate,
  requireRole('sys_admin', 'governor', 'deputy_governor', 'auditor'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const stats = OperationalMonitoringService.getTableStatistics();
      res.json(stats);
    } catch (err: any) {
      console.error('Error fetching table stats:', err);
      res.status(500).json({ error: 'Failed to retrieve table statistics' });
    }
  }
);

// =============================================================================
// 2. DATA INTEGRITY & MAINTENANCE OPERATIONS
// =============================================================================

monitoringRouter.post(
  '/monitoring/integrity-check',
  authenticate,
  requireRole('sys_admin', 'governor', 'auditor'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const result = OperationalMonitoringService.runIntegrityCheck();
      logAudit({
        userId: req.user!.id,
        userName: req.user!.full_name,
        userRole: req.user!.role,
        action: 'RUN_INTEGRITY_CHECK',
        resourceType: 'database',
        resourceId: 'sqlite-main',
        details: `Integrity check completed with result: ${result.integrityMessage}, violations: ${result.foreignKeyViolations.length}`,
        ipAddress: req.ip
      });
      res.json(result);
    } catch (err: any) {
      console.error('Error running integrity check:', err);
      res.status(500).json({ error: 'Failed to execute database integrity check' });
    }
  }
);

monitoringRouter.post(
  '/monitoring/optimize',
  authenticate,
  requireRole('sys_admin'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const result = OperationalMonitoringService.runDatabaseOptimization();
      logAudit({
        userId: req.user!.id,
        userName: req.user!.full_name,
        userRole: req.user!.role,
        action: 'RUN_DB_OPTIMIZE',
        resourceType: 'database',
        resourceId: 'sqlite-main',
        details: `Database optimization and WAL checkpoint executed in ${result.durationMs}ms`,
        ipAddress: req.ip
      });
      res.json(result);
    } catch (err: any) {
      console.error('Error running database optimization:', err);
      res.status(500).json({ error: 'Failed to execute database optimization' });
    }
  }
);

monitoringRouter.get(
  '/monitoring/orphans',
  authenticate,
  requireRole('sys_admin', 'auditor'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const scan = OperationalMonitoringService.scanOrphanRecords();
      res.json(scan);
    } catch (err: any) {
      console.error('Error scanning orphan records:', err);
      res.status(500).json({ error: 'Failed to scan for orphan records' });
    }
  }
);

// =============================================================================
// 3. CENTRALIZED LOGGING & AUDIT LOG ACCESS
// =============================================================================

monitoringRouter.get(
  '/monitoring/logs',
  authenticate,
  requireRole('sys_admin', 'governor', 'deputy_governor', 'auditor'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { level, module, correlationId, search, startDate, endDate, limit, offset } = req.query as {
        level?: string;
        module?: string;
        correlationId?: string;
        search?: string;
        startDate?: string;
        endDate?: string;
        limit?: string;
        offset?: string;
      };

      const result = OperationalMonitoringService.queryLogs({
        level,
        module,
        correlationId,
        search,
        startDate,
        endDate,
        limit: limit ? parseInt(limit, 10) : 50,
        offset: offset ? parseInt(offset, 10) : 0
      });

      res.json(result);
    } catch (err: any) {
      console.error('Error querying system logs:', err);
      res.status(500).json({ error: 'Failed to query system logs' });
    }
  }
);

monitoringRouter.post(
  '/monitoring/logs/purge',
  authenticate,
  requireRole('sys_admin'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const retentionDays = req.body.retentionDays ? parseInt(req.body.retentionDays, 10) : 30;
      const result = OperationalMonitoringService.purgeOldLogs(retentionDays);

      logAudit({
        userId: req.user!.id,
        userName: req.user!.full_name,
        userRole: req.user!.role,
        action: 'PURGE_LOGS',
        resourceType: 'system_logs',
        resourceId: 'retention-policy',
        details: `Purged ${result.purgedCount} logs older than ${retentionDays} days. ${result.remainingCount} remaining.`,
        ipAddress: req.ip
      });

      res.json(result);
    } catch (err: any) {
      console.error('Error purging logs:', err);
      res.status(500).json({ error: 'Failed to purge system logs' });
    }
  }
);

// =============================================================================
// 4. INCIDENT MANAGEMENT & SLA TRACKING
// =============================================================================

monitoringRouter.get(
  '/monitoring/incidents',
  authenticate,
  requireRole('sys_admin', 'governor', 'deputy_governor', 'auditor'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { status, severity, search } = req.query as { status?: string; severity?: string; search?: string };
      const incidents = OperationalMonitoringService.listIncidents({ status, severity, search });
      res.json(incidents);
    } catch (err: any) {
      console.error('Error listing incidents:', err);
      res.status(500).json({ error: 'Failed to retrieve incidents' });
    }
  }
);

monitoringRouter.get(
  '/monitoring/incidents/:id',
  authenticate,
  requireRole('sys_admin', 'governor', 'deputy_governor', 'auditor'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const result = OperationalMonitoringService.getIncidentById(req.params.id);
      if (!result.incident) {
        return res.status(404).json({ error: 'Incident not found' });
      }
      res.json(result);
    } catch (err: any) {
      console.error('Error getting incident:', err);
      res.status(500).json({ error: 'Failed to retrieve incident details' });
    }
  }
);

monitoringRouter.post(
  '/monitoring/incidents',
  authenticate,
  requireRole('sys_admin', 'governor', 'deputy_governor', 'auditor'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { title, description, affected_module, severity, priority, assigned_officer, sla_target_hours } = req.body;
      if (!title || !description || !affected_module || !severity || !priority || !assigned_officer) {
        return res.status(400).json({ error: 'All incident fields are required' });
      }

      const incident = OperationalMonitoringService.createIncident({
        title,
        description,
        affected_module,
        severity: severity as IncidentSeverity,
        priority: priority as IncidentPriority,
        assigned_officer,
        sla_target_hours: sla_target_hours ? parseInt(sla_target_hours, 10) : undefined,
        created_by: req.user!.full_name
      });

      logAudit({
        userId: req.user!.id,
        userName: req.user!.full_name,
        userRole: req.user!.role,
        action: 'CREATE_INCIDENT',
        resourceType: 'incident',
        resourceId: incident.id,
        details: `Logged operational incident ${incident.incident_number}: ${incident.title}`,
        ipAddress: req.ip
      });

      res.status(201).json(incident);
    } catch (err: any) {
      console.error('Error creating incident:', err);
      res.status(500).json({ error: 'Failed to create incident' });
    }
  }
);

monitoringRouter.patch(
  '/monitoring/incidents/:id',
  authenticate,
  requireRole('sys_admin', 'governor', 'deputy_governor', 'auditor'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const updated = OperationalMonitoringService.updateIncident(req.params.id, req.body, req.user!.full_name);

      logAudit({
        userId: req.user!.id,
        userName: req.user!.full_name,
        userRole: req.user!.role,
        action: 'UPDATE_INCIDENT',
        resourceType: 'incident',
        resourceId: updated.id,
        details: `Updated incident ${updated.incident_number} status to ${updated.status}`,
        ipAddress: req.ip
      });

      res.json(updated);
    } catch (err: any) {
      console.error('Error updating incident:', err);
      res.status(500).json({ error: err.message || 'Failed to update incident' });
    }
  }
);

monitoringRouter.post(
  '/monitoring/incidents/:id/timeline',
  authenticate,
  requireRole('sys_admin', 'governor', 'deputy_governor', 'auditor'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { action, notes } = req.body;
      if (!action || !notes) {
        return res.status(400).json({ error: 'Action and notes are required' });
      }

      const event = OperationalMonitoringService.addIncidentTimelineEvent(
        req.params.id,
        req.user!.full_name,
        action,
        notes
      );

      res.status(201).json(event);
    } catch (err: any) {
      console.error('Error adding incident timeline event:', err);
      res.status(500).json({ error: 'Failed to add incident timeline event' });
    }
  }
);

// =============================================================================
// 5. RELEASE & VERSION MANAGEMENT
// =============================================================================

monitoringRouter.get(
  '/monitoring/releases',
  authenticate,
  requireRole('sys_admin', 'governor', 'deputy_governor', 'auditor'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const releases = OperationalMonitoringService.listReleases();
      res.json(releases);
    } catch (err: any) {
      console.error('Error listing releases:', err);
      res.status(500).json({ error: 'Failed to list releases' });
    }
  }
);

monitoringRouter.post(
  '/monitoring/releases',
  authenticate,
  requireRole('sys_admin'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const {
        version,
        build_number,
        release_type,
        environment,
        summary,
        changes,
        rollback_plan,
        migration_status,
        verification_checklist
      } = req.body;

      if (!version || !build_number || !release_type || !environment || !summary) {
        return res.status(400).json({ error: 'Required release fields are missing' });
      }

      const release = OperationalMonitoringService.createRelease({
        version,
        build_number,
        release_type,
        environment,
        summary,
        changes: changes || [],
        rollback_plan: rollback_plan || 'Revert container to previous release tag.',
        migration_status: migration_status || 'Applied cleanly',
        verified_by: req.user!.full_name,
        verification_checklist: verification_checklist || []
      });

      logAudit({
        userId: req.user!.id,
        userName: req.user!.full_name,
        userRole: req.user!.role,
        action: 'DEPLOY_RELEASE',
        resourceType: 'system_release',
        resourceId: release.id,
        details: `Registered system release ${release.version} for ${release.environment}`,
        ipAddress: req.ip
      });

      res.status(201).json(release);
    } catch (err: any) {
      console.error('Error creating release:', err);
      res.status(500).json({ error: 'Failed to create release' });
    }
  }
);

monitoringRouter.patch(
  '/monitoring/releases/:id/checklist',
  authenticate,
  requireRole('sys_admin'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { checklistItemId, verified } = req.body;
      if (!checklistItemId || typeof verified !== 'boolean') {
        return res.status(400).json({ error: 'Checklist item ID and verified status required' });
      }

      const updated = OperationalMonitoringService.updateReleaseChecklist(
        req.params.id,
        checklistItemId,
        verified,
        req.user!.full_name
      );

      res.json(updated);
    } catch (err: any) {
      console.error('Error updating release checklist:', err);
      res.status(500).json({ error: 'Failed to update release checklist' });
    }
  }
);

// =============================================================================
// 6. MAINTENANCE MODE CONTROLS
// =============================================================================

monitoringRouter.get('/monitoring/maintenance-mode', (req, res) => {
  try {
    const config = OperationalMonitoringService.getMaintenanceConfig();
    res.json(config);
  } catch (err: any) {
    console.error('Error getting maintenance mode:', err);
    res.status(500).json({ error: 'Failed to get maintenance mode configuration' });
  }
});

monitoringRouter.post(
  '/monitoring/maintenance-mode',
  authenticate,
  requireRole('sys_admin'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { enabled, message } = req.body;
      if (typeof enabled !== 'boolean') {
        return res.status(400).json({ error: 'enabled boolean required' });
      }

      const config = OperationalMonitoringService.setMaintenanceConfig(enabled, message);

      logAudit({
        userId: req.user!.id,
        userName: req.user!.full_name,
        userRole: req.user!.role,
        action: enabled ? 'ENABLE_MAINTENANCE_MODE' : 'DISABLE_MAINTENANCE_MODE',
        resourceType: 'system_maintenance_config',
        resourceId: 'maintenance_mode',
        details: `System maintenance mode set to ${enabled}`,
        ipAddress: req.ip
      });

      res.json(config);
    } catch (err: any) {
      console.error('Error updating maintenance mode:', err);
      res.status(500).json({ error: 'Failed to update maintenance mode' });
    }
  }
);

// =============================================================================
// 7. CONTINUOUS IMPROVEMENT PROPOSALS
// =============================================================================

monitoringRouter.get(
  '/monitoring/proposals',
  authenticate,
  requireRole('sys_admin', 'governor', 'deputy_governor', 'auditor', 'cecm', 'chief_officer'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const category = req.query.category as string;
      const proposals = OperationalMonitoringService.listImprovementProposals(category);
      res.json(proposals);
    } catch (err: any) {
      console.error('Error listing proposals:', err);
      res.status(500).json({ error: 'Failed to list improvement proposals' });
    }
  }
);

monitoringRouter.post(
  '/monitoring/proposals',
  authenticate,
  requireRole('sys_admin', 'governor', 'deputy_governor', 'auditor', 'cecm', 'chief_officer'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { title, category, priority, target_version, estimated_effort, description, business_value, origin_reference } = req.body;
      if (!title || !category || !priority || !target_version || !description || !business_value) {
        return res.status(400).json({ error: 'All proposal fields are required' });
      }

      const proposal = OperationalMonitoringService.createImprovementProposal({
        title,
        category,
        priority,
        target_version,
        estimated_effort: estimated_effort || '1 sprint',
        description,
        business_value,
        origin_reference,
        submitted_by: req.user!.full_name
      });

      res.status(201).json(proposal);
    } catch (err: any) {
      console.error('Error creating proposal:', err);
      res.status(500).json({ error: 'Failed to create improvement proposal' });
    }
  }
);

monitoringRouter.patch(
  '/monitoring/proposals/:id/status',
  authenticate,
  requireRole('sys_admin', 'governor'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { status } = req.body;
      if (!status) return res.status(400).json({ error: 'status is required' });

      const updated = OperationalMonitoringService.updateProposalStatus(req.params.id, status);
      res.json(updated);
    } catch (err: any) {
      console.error('Error updating proposal status:', err);
      res.status(500).json({ error: 'Failed to update proposal status' });
    }
  }
);
