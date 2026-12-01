import { db } from '../db';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export type LogLevel = 'DEBUG' | 'INFO' | 'WARNING' | 'ERROR' | 'CRITICAL';
export type IncidentSeverity = 'critical' | 'high' | 'medium' | 'low';
export type IncidentPriority = 'P1' | 'P2' | 'P3' | 'P4';
export type IncidentStatus = 'open' | 'acknowledged' | 'under_investigation' | 'mitigated' | 'resolved' | 'closed';

export interface SystemLogEntry {
  id: string;
  timestamp: string;
  correlation_id: string;
  level: LogLevel;
  module: string;
  error_code: string | null;
  message: string;
  context_json: string;
  user_id: string | null;
  ip_address: string | null;
}

export interface IncidentRecord {
  id: string;
  incident_number: string;
  title: string;
  description: string;
  affected_module: string;
  severity: IncidentSeverity;
  priority: IncidentPriority;
  detected_at: string;
  reported_at: string;
  assigned_officer: string;
  status: IncidentStatus;
  investigation_notes: string;
  resolution_details: string;
  root_cause_analysis: string;
  preventive_actions: string;
  related_audit_events: string[]; // JSON array
  related_defects: string[]; // JSON array
  sla_target_hours: number;
  resolved_at: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface IncidentTimelineEvent {
  id: string;
  incident_id: string;
  timestamp: string;
  author_name: string;
  action: string;
  notes: string;
}

export interface ReleaseRecord {
  id: string;
  version: string;
  build_number: string;
  release_date: string;
  release_type: 'major' | 'minor' | 'patch' | 'hotfix';
  environment: 'Development' | 'Staging / Pilot' | 'Production';
  summary: string;
  changes: Array<{
    category: string;
    description: string;
    ticket_ref?: string;
  }>;
  rollback_plan: string;
  migration_status: string;
  status: 'deployed' | 'staged' | 'scheduled' | 'rolled_back';
  verified_by: string;
  verification_checklist: Array<{
    id: string;
    item: string;
    category: string;
    verified: boolean;
    verified_at?: string;
    verified_by?: string;
  }>;
}

export interface ImprovementProposal {
  id: string;
  proposal_code: string;
  title: string;
  category: 'pilot_feedback' | 'incident_rca' | 'performance' | 'security' | 'feature';
  priority: 'critical' | 'high' | 'medium' | 'low';
  status: 'proposed' | 'approved' | 'in_progress' | 'deployed' | 'deferred';
  target_version: string;
  estimated_effort: string;
  description: string;
  business_value: string;
  origin_reference: string;
  submitted_by: string;
  created_at: string;
  updated_at: string;
}

export interface RequestMetricItem {
  timestamp: number;
  method: string;
  route: string;
  statusCode: number;
  durationMs: number;
  error?: boolean;
}

export interface TelemetrySummary {
  processUptimeSeconds: number;
  processStartTime: string;
  memoryUsageMb: {
    rss: number;
    heapTotal: number;
    heapUsed: number;
    external: number;
  };
  nodeVersion: string;
  platform: string;
  architecture: string;
  totalRequestsHandled: number;
  requestsPerMinute: number;
  statusBreakdown: {
    s2xx: number;
    s3xx: number;
    s4xx: number;
    s5xx: number;
  };
  errorRatePercentage: number;
  latencyMs: {
    avg: number;
    median: number;
    p95: number;
    p99: number;
    min: number;
    max: number;
  };
  slowestRequests: RequestMetricItem[];
  measuredVsCloudIndicators: {
    measured: string[];
    unavailableCloudServices: string[];
  };
}

// In-Memory Ring Buffer for Request Metrics (Size: 1000)
const MAX_METRICS_SAMPLES = 1000;
const requestMetricsBuffer: RequestMetricItem[] = [];
let totalRequestsCounter = 0;
const serverStartTime = Date.now();

export class OperationalMonitoringService {
  private static DB_DIR = path.resolve(process.cwd(), 'data');
  private static DB_FILE = path.join(OperationalMonitoringService.DB_DIR, 'emc360.db');
  private static WAL_FILE = path.join(OperationalMonitoringService.DB_DIR, 'emc360.db-wal');
  private static SHM_FILE = path.join(OperationalMonitoringService.DB_DIR, 'emc360.db-shm');
  private static BACKUPS_DIR = path.join(OperationalMonitoringService.DB_DIR, 'backups');

  // Redaction keywords to prevent credentials, tokens, or PII leaking into logs
  private static SENSITIVE_KEYS = [
    'password',
    'password_hash',
    'token',
    'access_token',
    'refresh_token',
    'secret',
    'authorization',
    'cookie',
    'salt',
    'national_id_or_payroll',
    'phone',
    'credit_card'
  ];

  public static initMonitoringDatabase(): void {
    db.exec(`
      -- Centralized Application Logs Table
      CREATE TABLE IF NOT EXISTS system_logs (
        id TEXT PRIMARY KEY,
        timestamp TEXT NOT NULL,
        correlation_id TEXT NOT NULL,
        level TEXT NOT NULL,
        module TEXT NOT NULL,
        error_code TEXT,
        message TEXT NOT NULL,
        context_json TEXT NOT NULL DEFAULT '{}',
        user_id TEXT,
        ip_address TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_system_logs_timestamp ON system_logs(timestamp);
      CREATE INDEX IF NOT EXISTS idx_system_logs_level ON system_logs(level);
      CREATE INDEX IF NOT EXISTS idx_system_logs_module ON system_logs(module);
      CREATE INDEX IF NOT EXISTS idx_system_logs_correlation ON system_logs(correlation_id);

      -- Incidents Register Table
      CREATE TABLE IF NOT EXISTS incidents (
        id TEXT PRIMARY KEY,
        incident_number TEXT UNIQUE NOT NULL,
        title TEXT NOT NULL,
        description TEXT NOT NULL,
        affected_module TEXT NOT NULL,
        severity TEXT NOT NULL,
        priority TEXT NOT NULL,
        detected_at TEXT NOT NULL,
        reported_at TEXT NOT NULL,
        assigned_officer TEXT NOT NULL,
        status TEXT NOT NULL,
        investigation_notes TEXT NOT NULL DEFAULT '',
        resolution_details TEXT NOT NULL DEFAULT '',
        root_cause_analysis TEXT NOT NULL DEFAULT '',
        preventive_actions TEXT NOT NULL DEFAULT '',
        related_audit_events TEXT NOT NULL DEFAULT '[]',
        related_defects TEXT NOT NULL DEFAULT '[]',
        sla_target_hours INTEGER NOT NULL DEFAULT 4,
        resolved_at TEXT,
        created_by TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_incidents_status ON incidents(status);
      CREATE INDEX IF NOT EXISTS idx_incidents_severity ON incidents(severity);

      -- Incident Timeline Table
      CREATE TABLE IF NOT EXISTS incident_timeline (
        id TEXT PRIMARY KEY,
        incident_id TEXT NOT NULL,
        timestamp TEXT NOT NULL,
        author_name TEXT NOT NULL,
        action TEXT NOT NULL,
        notes TEXT NOT NULL,
        FOREIGN KEY (incident_id) REFERENCES incidents(id) ON DELETE CASCADE
      );

      -- System Releases Table
      CREATE TABLE IF NOT EXISTS system_releases (
        id TEXT PRIMARY KEY,
        version TEXT NOT NULL,
        build_number TEXT NOT NULL,
        release_date TEXT NOT NULL,
        release_type TEXT NOT NULL,
        environment TEXT NOT NULL,
        summary TEXT NOT NULL,
        changes_json TEXT NOT NULL DEFAULT '[]',
        rollback_plan TEXT NOT NULL,
        migration_status TEXT NOT NULL,
        status TEXT NOT NULL,
        verified_by TEXT NOT NULL,
        verification_checklist_json TEXT NOT NULL DEFAULT '[]'
      );

      -- Improvement Proposals Table
      CREATE TABLE IF NOT EXISTS improvement_proposals (
        id TEXT PRIMARY KEY,
        proposal_code TEXT UNIQUE NOT NULL,
        title TEXT NOT NULL,
        category TEXT NOT NULL,
        priority TEXT NOT NULL,
        status TEXT NOT NULL,
        target_version TEXT NOT NULL,
        estimated_effort TEXT NOT NULL,
        description TEXT NOT NULL,
        business_value TEXT NOT NULL,
        origin_reference TEXT NOT NULL DEFAULT '',
        submitted_by TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      -- System Maintenance Configuration Table
      CREATE TABLE IF NOT EXISTS system_maintenance_config (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
    `);

    // Seed initial maintenance config if missing
    const getCfg = db.prepare('SELECT value FROM system_maintenance_config WHERE key = ?');
    if (!getCfg.get('maintenance_mode')) {
      db.prepare('INSERT INTO system_maintenance_config (key, value) VALUES (?, ?)').run('maintenance_mode', '0');
    }
    if (!getCfg.get('maintenance_message')) {
      db.prepare('INSERT INTO system_maintenance_config (key, value) VALUES (?, ?)').run(
        'maintenance_message',
        'EMC 360 is currently undergoing scheduled county maintenance. Authorized system administrators can still log in.'
      );
    }
    if (!getCfg.get('retention_days_debug')) {
      db.prepare('INSERT INTO system_maintenance_config (key, value) VALUES (?, ?)').run('retention_days_debug', '7');
    }
    if (!getCfg.get('retention_days_logs')) {
      db.prepare('INSERT INTO system_maintenance_config (key, value) VALUES (?, ?)').run('retention_days_logs', '90');
    }

    // Phase 2: No sample incidents, proposals, or artificial releases are auto-seeded

    // Initial log entry
    OperationalMonitoringService.log(
      'INFO',
      'OPERATIONAL_MONITORING',
      'Operational Monitoring & Maintenance subsystem initialized successfully for Elgeyo-Marakwet County',
      { environment: process.env.NODE_ENV || 'development', dbEngine: 'SQLite WAL Sync' }
    );
  }

  // =========================================================================
  // 1. DATA SANITIZATION & STRUCTURED LOGGING
  // =========================================================================

  public static sanitizeData(obj: any): any {
    if (obj === null || obj === undefined) return obj;
    if (typeof obj !== 'object') return obj;

    if (Array.isArray(obj)) {
      return obj.map(item => OperationalMonitoringService.sanitizeData(item));
    }

    const sanitized: Record<string, any> = {};
    for (const [key, value] of Object.entries(obj)) {
      const lowerKey = key.toLowerCase();
      const isSensitive = OperationalMonitoringService.SENSITIVE_KEYS.some(sk => lowerKey.includes(sk));

      if (isSensitive) {
        sanitized[key] = '[REDACTED]';
      } else if (typeof value === 'object' && value !== null) {
        sanitized[key] = OperationalMonitoringService.sanitizeData(value);
      } else {
        sanitized[key] = value;
      }
    }
    return sanitized;
  }

  public static log(
    level: LogLevel,
    module: string,
    message: string,
    context: Record<string, any> = {},
    options: {
      correlationId?: string;
      errorCode?: string;
      userId?: string;
      ipAddress?: string;
    } = {}
  ): SystemLogEntry {
    const id = 'log-' + crypto.randomUUID().slice(0, 12);
    const timestamp = new Date().toISOString();
    const correlation_id = options.correlationId || crypto.randomUUID().slice(0, 8);
    const error_code = options.errorCode || null;
    const user_id = options.userId || null;
    const ip_address = options.ipAddress || null;

    const safeContext = OperationalMonitoringService.sanitizeData(context);
    const context_json = JSON.stringify(safeContext);

    try {
      db.prepare(`
        INSERT INTO system_logs (
          id, timestamp, correlation_id, level, module, error_code,
          message, context_json, user_id, ip_address
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        timestamp,
        correlation_id,
        level,
        module,
        error_code,
        message,
        context_json,
        user_id,
        ip_address
      );
    } catch (e) {
      console.error('Failed to write to system_logs table:', e);
    }

    return {
      id,
      timestamp,
      correlation_id,
      level,
      module,
      error_code,
      message,
      context_json,
      user_id,
      ip_address
    };
  }

  public static queryLogs(options: {
    level?: string;
    module?: string;
    correlationId?: string;
    search?: string;
    startDate?: string;
    endDate?: string;
    limit?: number;
    offset?: number;
  }): { logs: SystemLogEntry[]; total: number } {
    const conditions: string[] = ['1=1'];
    const params: any[] = [];

    if (options.level && options.level !== 'ALL') {
      conditions.push('level = ?');
      params.push(options.level);
    }

    if (options.module && options.module !== 'ALL') {
      conditions.push('module = ?');
      params.push(options.module);
    }

    if (options.correlationId) {
      conditions.push('correlation_id = ?');
      params.push(options.correlationId);
    }

    if (options.search) {
      conditions.push('(message LIKE ? OR context_json LIKE ?)');
      params.push(`%${options.search}%`);
      params.push(`%${options.search}%`);
    }

    if (options.startDate) {
      conditions.push('timestamp >= ?');
      params.push(options.startDate);
    }

    if (options.endDate) {
      conditions.push('timestamp <= ?');
      params.push(options.endDate);
    }

    const whereClause = conditions.join(' AND ');

    const countRow = db.prepare(`SELECT COUNT(*) as c FROM system_logs WHERE ${whereClause}`).get(...params) as any;
    const total = countRow?.c || 0;

    const limit = options.limit || 50;
    const offset = options.offset || 0;

    const rows = db.prepare(`
      SELECT * FROM system_logs
      WHERE ${whereClause}
      ORDER BY timestamp DESC
      LIMIT ? OFFSET ?
    `).all(...params, limit, offset) as unknown as SystemLogEntry[];

    return { logs: rows, total };
  }

  public static purgeOldLogs(retentionDays: number = 30): { purgedCount: number; remainingCount: number } {
    const cutoffDate = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000).toISOString();
    // Keep CRITICAL and ERROR logs longer, only purge DEBUG and INFO
    const result = db.prepare(`
      DELETE FROM system_logs
      WHERE timestamp < ? AND level IN ('DEBUG', 'INFO')
    `).run(cutoffDate);

    const remainingRow = db.prepare('SELECT COUNT(*) as c FROM system_logs').get() as any;
    return {
      purgedCount: Number(result.changes),
      remainingCount: remainingRow?.c || 0
    };
  }

  // =========================================================================
  // 2. REQUEST TELEMETRY & MEASURED PERFORMANCE METRICS
  // =========================================================================

  public static recordRequestMetric(item: RequestMetricItem): void {
    totalRequestsCounter++;
    requestMetricsBuffer.push(item);
    if (requestMetricsBuffer.length > MAX_METRICS_SAMPLES) {
      requestMetricsBuffer.shift();
    }
  }

  public static getTelemetrySummary(): TelemetrySummary {
    const uptimeSec = Math.floor(process.uptime());
    const mem = process.memoryUsage();

    const memMb = {
      rss: Math.round(mem.rss / (1024 * 1024)),
      heapTotal: Math.round(mem.heapTotal / (1024 * 1024)),
      heapUsed: Math.round(mem.heapUsed / (1024 * 1024)),
      external: Math.round(mem.external / (1024 * 1024))
    };

    const totalInWindow = requestMetricsBuffer.length;
    let s2xx = 0;
    let s3xx = 0;
    let s4xx = 0;
    let s5xx = 0;

    const latencies: number[] = [];

    for (const r of requestMetricsBuffer) {
      if (r.statusCode >= 200 && r.statusCode < 300) s2xx++;
      else if (r.statusCode >= 300 && r.statusCode < 400) s3xx++;
      else if (r.statusCode >= 400 && r.statusCode < 500) s4xx++;
      else if (r.statusCode >= 500) s5xx++;

      latencies.push(r.durationMs);
    }

    latencies.sort((a, b) => a - b);

    const sumLatency = latencies.reduce((a, b) => a + b, 0);
    const avgLatency = latencies.length > 0 ? Math.round((sumLatency / latencies.length) * 10) / 10 : 0;
    const minLatency = latencies.length > 0 ? latencies[0] : 0;
    const maxLatency = latencies.length > 0 ? latencies[latencies.length - 1] : 0;

    const pIndex50 = Math.floor(latencies.length * 0.5);
    const pIndex95 = Math.floor(latencies.length * 0.95);
    const pIndex99 = Math.floor(latencies.length * 0.99);

    const median = latencies.length > 0 ? latencies[pIndex50] : 0;
    const p95 = latencies.length > 0 ? latencies[Math.min(pIndex95, latencies.length - 1)] : 0;
    const p99 = latencies.length > 0 ? latencies[Math.min(pIndex99, latencies.length - 1)] : 0;

    const errorCount = s4xx + s5xx;
    const errorRate = totalInWindow > 0 ? Math.round((errorCount / totalInWindow) * 1000) / 10 : 0;

    // Requests per minute based on server uptime or window duration
    const minutesRunning = Math.max(1, Math.round(uptimeSec / 60));
    const reqsPerMinute = Math.round(totalRequestsCounter / minutesRunning);

    // Top 20 slowest requests from buffer
    const slowest = [...requestMetricsBuffer]
      .sort((a, b) => b.durationMs - a.durationMs)
      .slice(0, 15);

    return {
      processUptimeSeconds: uptimeSec,
      processStartTime: new Date(serverStartTime).toISOString(),
      memoryUsageMb: memMb,
      nodeVersion: process.version,
      platform: process.platform,
      architecture: process.arch,
      totalRequestsHandled: totalRequestsCounter,
      requestsPerMinute: reqsPerMinute,
      statusBreakdown: { s2xx, s3xx, s4xx, s5xx },
      errorRatePercentage: errorRate,
      latencyMs: {
        avg: avgLatency,
        median,
        p95,
        p99,
        min: minLatency,
        max: maxLatency
      },
      slowestRequests: slowest,
      measuredVsCloudIndicators: {
        measured: [
          'Node.js V8 Process Memory (RSS, Heap, External)',
          'Process Uptime & Execution Lifecycle',
          'In-Process HTTP Latency Percentiles (P50, P95, P99)',
          'HTTP Status Code Distribution (2xx, 3xx, 4xx, 5xx)',
          'SQLite Local Filesystem Size (DB, WAL, Backups)',
          'PRAGMA Database Integrity & Foreign Key Verification',
          'Application Log Volume & Severity Frequency'
        ],
        unavailableCloudServices: [
          'AWS/GCP Multi-AZ Failover Health (Not applicable in single-node runtime)',
          'Hardware Load Balancer Hardware Thermals (Cloud managed / unavailable)',
          'Global CDN Edge PoP Latencies (Internal County Prototype network)',
          'Third-party Cloud SQL Autoscaling Bandwidth (Operating on local embedded SQLite engine)'
        ]
      }
    };
  }

  // =========================================================================
  // 3. DATABASE INTEGRITY, STORAGE FOOTPRINT & MAINTENANCE
  // =========================================================================

  public static getStorageFootprint(): {
    dbSizeBytes: number;
    dbSizeFormatted: string;
    walSizeBytes: number;
    walSizeFormatted: string;
    shmSizeBytes: number;
    backupsSizeBytes: number;
    backupsSizeFormatted: string;
    backupsCount: number;
    walJournalMode: string;
  } {
    let dbSize = 0;
    let walSize = 0;
    let shmSize = 0;

    try {
      if (fs.existsSync(OperationalMonitoringService.DB_FILE)) {
        dbSize = fs.statSync(OperationalMonitoringService.DB_FILE).size;
      }
      if (fs.existsSync(OperationalMonitoringService.WAL_FILE)) {
        walSize = fs.statSync(OperationalMonitoringService.WAL_FILE).size;
      }
      if (fs.existsSync(OperationalMonitoringService.SHM_FILE)) {
        shmSize = fs.statSync(OperationalMonitoringService.SHM_FILE).size;
      }
    } catch (e) {
      console.error('Error getting DB file stats:', e);
    }

    let backupsSize = 0;
    let backupsCount = 0;
    try {
      if (fs.existsSync(OperationalMonitoringService.BACKUPS_DIR)) {
        const files = fs.readdirSync(OperationalMonitoringService.BACKUPS_DIR);
        backupsCount = files.length;
        for (const file of files) {
          const filePath = path.join(OperationalMonitoringService.BACKUPS_DIR, file);
          backupsSize += fs.statSync(filePath).size;
        }
      }
    } catch (e) {
      console.error('Error getting backups directory stats:', e);
    }

    const journalRes = db.prepare('PRAGMA journal_mode;').get() as any;
    const walJournalMode = journalRes ? String(Object.values(journalRes)[0]).toUpperCase() : 'UNKNOWN';

    return {
      dbSizeBytes: dbSize,
      dbSizeFormatted: OperationalMonitoringService.formatBytes(dbSize),
      walSizeBytes: walSize,
      walSizeFormatted: OperationalMonitoringService.formatBytes(walSize),
      shmSizeBytes: shmSize,
      backupsSizeBytes: backupsSize,
      backupsSizeFormatted: OperationalMonitoringService.formatBytes(backupsSize),
      backupsCount,
      walJournalMode
    };
  }

  public static runIntegrityCheck(): {
    ok: boolean;
    integrityMessage: string;
    foreignKeyViolations: any[];
    checkedAt: string;
    durationMs: number;
  } {
    const start = Date.now();
    const integrityRes = db.prepare('PRAGMA integrity_check;').get() as any;
    const message = integrityRes ? Object.values(integrityRes)[0] : 'unknown';

    const fkRes = db.prepare('PRAGMA foreign_key_check;').all();
    const duration = Date.now() - start;

    const ok = message === 'ok' && fkRes.length === 0;

    OperationalMonitoringService.log(
      ok ? 'INFO' : 'CRITICAL',
      'DATABASE_INTEGRITY',
      `PRAGMA integrity check executed: ${message}, FK violations: ${fkRes.length} (${duration}ms)`,
      { integrityMessage: message, fkViolationsCount: fkRes.length, durationMs: duration }
    );

    return {
      ok,
      integrityMessage: String(message),
      foreignKeyViolations: fkRes,
      checkedAt: new Date().toISOString(),
      durationMs: duration
    };
  }

  public static runDatabaseOptimization(): {
    walCheckpointResult: any;
    optimizeResult: string;
    durationMs: number;
  } {
    const start = Date.now();
    // 1. Checkpoint WAL
    const walRes = db.prepare('PRAGMA wal_checkpoint(PASSIVE);').get() as any;
    // 2. Run SQLite internal optimize
    db.exec('PRAGMA optimize;');
    const duration = Date.now() - start;

    OperationalMonitoringService.log(
      'INFO',
      'DATABASE_MAINTENANCE',
      `Database optimization executed successfully in ${duration}ms`,
      { walRes, durationMs: duration }
    );

    return {
      walCheckpointResult: walRes,
      optimizeResult: 'PRAGMA optimize completed successfully',
      durationMs: duration
    };
  }

  public static scanOrphanRecords(): {
    orphanedProjectsCount: number;
    orphanedUsersCount: number;
    orphanedComplaintsCount: number;
    orphanedBudgetsCount: number;
    details: Array<{ entity: string; issue: string; count: number }>;
  } {
    const details: Array<{ entity: string; issue: string; count: number }> = [];

    let pOrphans = 0;
    try {
      pOrphans = (db.prepare(`
        SELECT COUNT(*) as c FROM projects p
        WHERE p.docket_id IS NOT NULL AND p.docket_id != ''
          AND p.docket_id NOT IN (SELECT id FROM dockets)
      `).get() as any)?.c || 0;
      if (pOrphans > 0) details.push({ entity: 'projects', issue: 'Projects with invalid docket_id', count: pOrphans });
    } catch {
      // Table may not exist yet
    }

    let uOrphans = 0;
    try {
      uOrphans = (db.prepare(`
        SELECT COUNT(*) as c FROM users u
        WHERE u.role NOT IN (SELECT role_key FROM roles)
      `).get() as any)?.c || 0;
      if (uOrphans > 0) details.push({ entity: 'users', issue: 'Users referencing non-existent role', count: uOrphans });
    } catch {
      // Table may not exist yet
    }

    let cOrphans = 0;
    try {
      cOrphans = (db.prepare(`
        SELECT COUNT(*) as c FROM citizen_complaints c
        WHERE c.docket_id IS NOT NULL AND c.docket_id != ''
          AND c.docket_id NOT IN (SELECT id FROM dockets)
      `).get() as any)?.c || 0;
      if (cOrphans > 0) details.push({ entity: 'citizen_complaints', issue: 'Complaints assigned to non-existent docket', count: cOrphans });
    } catch {
      // Table may not exist yet
    }

    let bOrphans = 0;
    try {
      bOrphans = (db.prepare(`
        SELECT COUNT(*) as c FROM budget_allocations b
        WHERE b.docket_id IS NOT NULL AND b.docket_id != ''
          AND b.docket_id NOT IN (SELECT id FROM dockets)
      `).get() as any)?.c || 0;
      if (bOrphans > 0) details.push({ entity: 'budget_allocations', issue: 'Budget allocations referencing non-existent docket', count: bOrphans });
    } catch {
      // Table may not exist yet
    }

    return {
      orphanedProjectsCount: pOrphans,
      orphanedUsersCount: uOrphans,
      orphanedComplaintsCount: cOrphans,
      orphanedBudgetsCount: bOrphans,
      details
    };
  }

  public static getTableStatistics(): Array<{
    tableName: string;
    rowCount: number;
    description: string;
  }> {
    const tables = [
      { name: 'projects', desc: 'County development projects register' },
      { name: 'dockets', desc: 'County executive dockets / ministries' },
      { name: 'users', desc: 'Authorized county personnel and user accounts' },
      { name: 'departmental_budgets', desc: 'Departmental budget allocations and ceilings' },
      { name: 'expenditure_records', desc: 'County recorded financial vouchers & expenditures' },
      { name: 'staff_establishment', desc: 'County public service workforce establishment' },
      { name: 'payroll_records', desc: 'Monthly county wage bill and payroll records' },
      { name: 'citizen_complaints', desc: 'Public service feedback and complaints register' },
      { name: 'gis_spatial_features', desc: 'Geo-spatial infrastructure coordinates and layers' },
      { name: 'audit_logs', desc: 'Immutable security and compliance audit trail' },
      { name: 'system_logs', desc: 'Operational diagnostics and application event logs' },
      { name: 'incidents', desc: 'Operational incidents and SLA tracking register' },
      { name: 'system_releases', desc: 'Deployment releases and version change control' },
      { name: 'uat_test_cases', desc: 'Pilot UAT verification cases across 12 categories' },
      { name: 'defects_register', desc: 'Pilot defect tracking and remediation records' },
      { name: 'improvement_proposals', desc: 'Continuous improvement proposals and tech debt' }
    ];

    const stats: Array<{ tableName: string; rowCount: number; description: string }> = [];

    for (const t of tables) {
      try {
        const row = db.prepare(`SELECT COUNT(*) as c FROM ${t.name}`).get() as any;
        stats.push({
          tableName: t.name,
          rowCount: row?.c || 0,
          description: t.desc
        });
      } catch {
        // Table might not exist in all environments
      }
    }

    return stats;
  }

  // =========================================================================
  // 4. INCIDENT MANAGEMENT & SLA TRACKING
  // =========================================================================

  public static listIncidents(options: {
    status?: string;
    severity?: string;
    search?: string;
  }): IncidentRecord[] {
    const conditions: string[] = ['1=1'];
    const params: any[] = [];

    if (options.status && options.status !== 'all') {
      conditions.push('status = ?');
      params.push(options.status);
    }

    if (options.severity && options.severity !== 'all') {
      conditions.push('severity = ?');
      params.push(options.severity);
    }

    if (options.search) {
      conditions.push('(incident_number LIKE ? OR title LIKE ? OR affected_module LIKE ?)');
      params.push(`%${options.search}%`);
      params.push(`%${options.search}%`);
      params.push(`%${options.search}%`);
    }

    const whereClause = conditions.join(' AND ');
    const rows = db.prepare(`
      SELECT * FROM incidents
      WHERE ${whereClause}
      ORDER BY
        CASE status
          WHEN 'open' THEN 1
          WHEN 'under_investigation' THEN 2
          WHEN 'acknowledged' THEN 3
          WHEN 'mitigated' THEN 4
          WHEN 'resolved' THEN 5
          ELSE 6
        END,
        detected_at DESC
    `).all(...params) as any[];

    return rows.map(r => ({
      ...r,
      related_audit_events: JSON.parse(r.related_audit_events || '[]'),
      related_defects: JSON.parse(r.related_defects || '[]')
    }));
  }

  public static getIncidentById(id: string): {
    incident: IncidentRecord | null;
    timeline: IncidentTimelineEvent[];
  } {
    const row = db.prepare('SELECT * FROM incidents WHERE id = ?').get(id) as any;
    if (!row) return { incident: null, timeline: [] };

    const incident: IncidentRecord = {
      ...row,
      related_audit_events: JSON.parse(row.related_audit_events || '[]'),
      related_defects: JSON.parse(row.related_defects || '[]')
    };

    const timeline = db.prepare(`
      SELECT * FROM incident_timeline
      WHERE incident_id = ?
      ORDER BY timestamp ASC
    `).all(id) as unknown as IncidentTimelineEvent[];

    return { incident, timeline };
  }

  public static createIncident(data: {
    title: string;
    description: string;
    affected_module: string;
    severity: IncidentSeverity;
    priority: IncidentPriority;
    assigned_officer: string;
    sla_target_hours?: number;
    created_by: string;
  }): IncidentRecord {
    const id = 'inc-' + Date.now().toString(36) + '-' + crypto.randomUUID().slice(0, 4);
    const countRow = db.prepare('SELECT COUNT(*) as c FROM incidents').get() as any;
    const nextSeq = String((countRow?.c || 0) + 1).padStart(3, '0');
    const incident_number = `INC-${new Date().getFullYear()}-${nextSeq}`;

    const now = new Date().toISOString();
    const sla_target_hours = data.sla_target_hours || (data.severity === 'critical' ? 2 : data.severity === 'high' ? 6 : 24);

    db.prepare(`
      INSERT INTO incidents (
        id, incident_number, title, description, affected_module,
        severity, priority, detected_at, reported_at, assigned_officer,
        status, investigation_notes, resolution_details, root_cause_analysis,
        preventive_actions, related_audit_events, related_defects,
        sla_target_hours, resolved_at, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      incident_number,
      data.title,
      data.description,
      data.affected_module,
      data.severity,
      data.priority,
      now,
      now,
      data.assigned_officer,
      'open',
      '',
      '',
      '',
      '',
      '[]',
      '[]',
      sla_target_hours,
      null,
      data.created_by,
      now,
      now
    );

    // Initial timeline event
    db.prepare(`
      INSERT INTO incident_timeline (id, incident_id, timestamp, author_name, action, notes)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      'tl-' + crypto.randomUUID().slice(0, 8),
      id,
      now,
      data.created_by,
      'INCIDENT_LOGGED',
      `Incident ${incident_number} registered with ${data.severity.toUpperCase()} severity and assigned to ${data.assigned_officer}`
    );

    OperationalMonitoringService.log(
      data.severity === 'critical' ? 'CRITICAL' : 'WARNING',
      'INCIDENT_MANAGEMENT',
      `New operational incident logged: [${incident_number}] ${data.title} (${data.severity.toUpperCase()})`,
      { incidentId: id, incidentNumber: incident_number, affectedModule: data.affected_module }
    );

    return OperationalMonitoringService.getIncidentById(id).incident!;
  }

  public static updateIncident(
    id: string,
    updates: Partial<IncidentRecord>,
    authorName: string
  ): IncidentRecord {
    const existing = OperationalMonitoringService.getIncidentById(id).incident;
    if (!existing) throw new Error('Incident not found');

    const now = new Date().toISOString();
    const updatedStatus = updates.status || existing.status;
    const resolvedAt = updatedStatus === 'resolved' || updatedStatus === 'closed'
      ? (existing.resolved_at || now)
      : null;

    db.prepare(`
      UPDATE incidents
      SET
        title = COALESCE(?, title),
        description = COALESCE(?, description),
        affected_module = COALESCE(?, affected_module),
        severity = COALESCE(?, severity),
        priority = COALESCE(?, priority),
        assigned_officer = COALESCE(?, assigned_officer),
        status = ?,
        investigation_notes = COALESCE(?, investigation_notes),
        resolution_details = COALESCE(?, resolution_details),
        root_cause_analysis = COALESCE(?, root_cause_analysis),
        preventive_actions = COALESCE(?, preventive_actions),
        resolved_at = ?,
        updated_at = ?
      WHERE id = ?
    `).run(
      updates.title ?? null,
      updates.description ?? null,
      updates.affected_module ?? null,
      updates.severity ?? null,
      updates.priority ?? null,
      updates.assigned_officer ?? null,
      updatedStatus,
      updates.investigation_notes ?? null,
      updates.resolution_details ?? null,
      updates.root_cause_analysis ?? null,
      updates.preventive_actions ?? null,
      resolvedAt,
      now,
      id
    );

    // Record timeline entry if status changed
    if (updates.status && updates.status !== existing.status) {
      db.prepare(`
        INSERT INTO incident_timeline (id, incident_id, timestamp, author_name, action, notes)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(
        'tl-' + crypto.randomUUID().slice(0, 8),
        id,
        now,
        authorName,
        'STATUS_CHANGE',
        `Incident status progressed from ${existing.status.toUpperCase()} to ${updates.status.toUpperCase()}`
      );
    }

    return OperationalMonitoringService.getIncidentById(id).incident!;
  }

  public static addIncidentTimelineEvent(
    incidentId: string,
    authorName: string,
    action: string,
    notes: string
  ): IncidentTimelineEvent {
    const id = 'tl-' + crypto.randomUUID().slice(0, 8);
    const timestamp = new Date().toISOString();

    db.prepare(`
      INSERT INTO incident_timeline (id, incident_id, timestamp, author_name, action, notes)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(id, incidentId, timestamp, authorName, action, notes);

    db.prepare('UPDATE incidents SET updated_at = ? WHERE id = ?').run(timestamp, incidentId);

    return { id, incident_id: incidentId, timestamp, author_name: authorName, action, notes };
  }

  // =========================================================================
  // 5. RELEASE & VERSION MANAGEMENT
  // =========================================================================

  public static listReleases(): ReleaseRecord[] {
    const rows = db.prepare('SELECT * FROM system_releases ORDER BY release_date DESC').all() as any[];
    return rows.map(r => ({
      ...r,
      changes: JSON.parse(r.changes_json || '[]'),
      verification_checklist: JSON.parse(r.verification_checklist_json || '[]')
    }));
  }

  public static createRelease(data: {
    version: string;
    build_number: string;
    release_type: 'major' | 'minor' | 'patch' | 'hotfix';
    environment: 'Development' | 'Staging / Pilot' | 'Production';
    summary: string;
    changes: Array<{ category: string; description: string; ticket_ref?: string }>;
    rollback_plan: string;
    migration_status: string;
    verified_by: string;
    verification_checklist: Array<{ id: string; item: string; category: string; verified: boolean }>;
  }): ReleaseRecord {
    const id = 'rel-' + crypto.randomUUID().slice(0, 8);
    const now = new Date().toISOString();

    db.prepare(`
      INSERT INTO system_releases (
        id, version, build_number, release_date, release_type, environment,
        summary, changes_json, rollback_plan, migration_status, status,
        verified_by, verification_checklist_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      data.version,
      data.build_number,
      now,
      data.release_type,
      data.environment,
      data.summary,
      JSON.stringify(data.changes),
      data.rollback_plan,
      data.migration_status,
      'deployed',
      data.verified_by,
      JSON.stringify(data.verification_checklist)
    );

    OperationalMonitoringService.log(
      'INFO',
      'RELEASE_MANAGEMENT',
      `System release registered: ${data.version} (${data.environment}) build #${data.build_number}`,
      { version: data.version, releaseType: data.release_type, changesCount: data.changes.length }
    );

    return {
      id,
      version: data.version,
      build_number: data.build_number,
      release_date: now,
      release_type: data.release_type,
      environment: data.environment,
      summary: data.summary,
      changes: data.changes,
      rollback_plan: data.rollback_plan,
      migration_status: data.migration_status,
      status: 'deployed',
      verified_by: data.verified_by,
      verification_checklist: data.verification_checklist
    };
  }

  public static updateReleaseChecklist(
    releaseId: string,
    checklistItemId: string,
    verified: boolean,
    verifiedBy: string
  ): ReleaseRecord {
    const releaseRow = db.prepare('SELECT * FROM system_releases WHERE id = ?').get(releaseId) as any;
    if (!releaseRow) throw new Error('Release not found');

    const checklist = JSON.parse(releaseRow.verification_checklist_json || '[]') as any[];
    const item = checklist.find(c => c.id === checklistItemId);
    if (item) {
      item.verified = verified;
      item.verified_at = verified ? new Date().toISOString() : undefined;
      item.verified_by = verified ? verifiedBy : undefined;
    }

    db.prepare('UPDATE system_releases SET verification_checklist_json = ? WHERE id = ?').run(
      JSON.stringify(checklist),
      releaseId
    );

    return {
      ...releaseRow,
      changes: JSON.parse(releaseRow.changes_json || '[]'),
      verification_checklist: checklist
    };
  }

  // =========================================================================
  // 6. MAINTENANCE MODE CONFIGURATION
  // =========================================================================

  public static getMaintenanceConfig(): {
    maintenanceMode: boolean;
    maintenanceMessage: string;
  } {
    const modeRow = db.prepare("SELECT value FROM system_maintenance_config WHERE key = 'maintenance_mode'").get() as any;
    const msgRow = db.prepare("SELECT value FROM system_maintenance_config WHERE key = 'maintenance_message'").get() as any;

    return {
      maintenanceMode: modeRow?.value === '1',
      maintenanceMessage: msgRow?.value || 'EMC 360 is currently in scheduled maintenance mode.'
    };
  }

  public static setMaintenanceConfig(enabled: boolean, message?: string): {
    maintenanceMode: boolean;
    maintenanceMessage: string;
  } {
    db.prepare("INSERT OR REPLACE INTO system_maintenance_config (key, value) VALUES ('maintenance_mode', ?)").run(enabled ? '1' : '0');
    if (message) {
      db.prepare("INSERT OR REPLACE INTO system_maintenance_config (key, value) VALUES ('maintenance_message', ?)").run(message);
    }

    OperationalMonitoringService.log(
      enabled ? 'WARNING' : 'INFO',
      'SYSTEM_MAINTENANCE',
      `System maintenance mode was turned ${enabled ? 'ENABLED' : 'DISABLED'}`,
      { enabled, message }
    );

    return OperationalMonitoringService.getMaintenanceConfig();
  }

  // =========================================================================
  // 7. CONTINUOUS IMPROVEMENT PROPOSALS & TECHNICAL DEBT
  // =========================================================================

  public static listImprovementProposals(category?: string): ImprovementProposal[] {
    let query = 'SELECT * FROM improvement_proposals';
    const params: any[] = [];
    if (category && category !== 'all') {
      query += ' WHERE category = ?';
      params.push(category);
    }
    query += ' ORDER BY created_at DESC';

    return db.prepare(query).all(...params) as unknown as ImprovementProposal[];
  }

  public static createImprovementProposal(data: {
    title: string;
    category: 'pilot_feedback' | 'incident_rca' | 'performance' | 'security' | 'feature';
    priority: 'critical' | 'high' | 'medium' | 'low';
    target_version: string;
    estimated_effort: string;
    description: string;
    business_value: string;
    origin_reference?: string;
    submitted_by: string;
  }): ImprovementProposal {
    const id = 'prop-' + Date.now().toString(36) + '-' + crypto.randomUUID().slice(0, 4);
    const countRow = db.prepare('SELECT COUNT(*) as c FROM improvement_proposals').get() as any;
    const nextSeq = String((countRow?.c || 0) + 1).padStart(2, '0');
    const proposal_code = `IMP-${new Date().getFullYear()}-${nextSeq}`;
    const now = new Date().toISOString();

    db.prepare(`
      INSERT INTO improvement_proposals (
        id, proposal_code, title, category, priority, status,
        target_version, estimated_effort, description, business_value,
        origin_reference, submitted_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      proposal_code,
      data.title,
      data.category,
      data.priority,
      'proposed',
      data.target_version,
      data.estimated_effort,
      data.description,
      data.business_value,
      data.origin_reference || '',
      data.submitted_by,
      now,
      now
    );

    return {
      id,
      proposal_code,
      title: data.title,
      category: data.category,
      priority: data.priority,
      status: 'proposed',
      target_version: data.target_version,
      estimated_effort: data.estimated_effort,
      description: data.description,
      business_value: data.business_value,
      origin_reference: data.origin_reference || '',
      submitted_by: data.submitted_by,
      created_at: now,
      updated_at: now
    };
  }

  public static updateProposalStatus(
    id: string,
    status: 'proposed' | 'approved' | 'in_progress' | 'deployed' | 'deferred'
  ): ImprovementProposal {
    const now = new Date().toISOString();
    db.prepare('UPDATE improvement_proposals SET status = ?, updated_at = ? WHERE id = ?').run(status, now, id);
    const row = db.prepare('SELECT * FROM improvement_proposals WHERE id = ?').get(id);
    return row as unknown as ImprovementProposal;
  }

  // =========================================================================
  // SEED DEFAULTS
  // =========================================================================

  private static seedInitialReleases(): void {
    const releases = [
      {
        id: 'rel-phase12',
        version: 'v2.12.0',
        build_number: '2026.10.13-b12',
        release_date: '2026-10-13T12:00:00.000Z',
        release_type: 'minor',
        environment: 'Staging / Pilot',
        summary: 'Operational Monitoring, Centralized Logging, Incident SLA Register, and Continuous Improvement Engine',
        changes: [
          { category: 'Monitoring', description: 'Real-time HTTP telemetry with P50, P95, P99 request latency distribution' },
          { category: 'Logging', description: 'Structured JSON logging with automated credential and PII data sanitization' },
          { category: 'Incidents', description: 'Incident response register with severity SLAs, investigation timeline, and root cause analysis' },
          { category: 'Data Integrity', description: 'PRAGMA SQLite integrity check runner, foreign key check, and orphan record detector' },
          { category: 'Releases', description: 'Deployment release management and post-deploy smoke test verification checklist' }
        ],
        rollback_plan: 'Revert to tag v2.11.0; SQLite WAL mode ensures transactional recovery without schema regressions.',
        migration_status: 'Database schemas applied cleanly (system_logs, incidents, system_releases, improvement_proposals).',
        status: 'deployed',
        verified_by: 'Eng. K. Kipchumba (Lead ICT Architect)',
        verification_checklist: [
          { id: 'rel-chk-1', item: 'Application health ping returns HTTP 200 OK', category: 'Health', verified: true, verified_at: '2026-10-13T12:15:00Z', verified_by: 'Eng. K. Kipchumba' },
          { id: 'rel-chk-2', item: 'SQLite WAL mode confirmed active with foreign keys enforced', category: 'Database', verified: true, verified_at: '2026-10-13T12:16:00Z', verified_by: 'Eng. K. Kipchumba' },
          { id: 'rel-chk-3', item: 'Redacted structured logger successfully scrubs auth secrets and PII', category: 'Security', verified: true, verified_at: '2026-10-13T12:18:00Z', verified_by: 'Eng. K. Kipchumba' },
          { id: 'rel-chk-4', item: 'Incident register captures timeline events and calculates SLA compliance', category: 'Operations', verified: true, verified_at: '2026-10-13T12:20:00Z', verified_by: 'Eng. K. Kipchumba' }
        ]
      },
      {
        id: 'rel-pilot',
        version: 'v2.11.0',
        build_number: '2026.10.12-b11',
        release_date: '2026-10-12T16:00:00.000Z',
        release_type: 'minor',
        environment: 'Staging / Pilot',
        summary: 'Pilot Management Centre, UAT Test Engine across 12 categories, Defect Remediation Register, and Training Rosters',
        changes: [
          { category: 'Pilot', description: 'Multi-docket pilot management and readiness checklist across 4 sub-counties' },
          { category: 'UAT', description: 'Comprehensive test case catalog covering Auth, Governor Command Centre, Finance, GIS, and Citizen services' },
          { category: 'Training', description: 'Cohort assignment and curriculum tracks for CECMs, Chief Officers, and Field Inspectors' }
        ],
        rollback_plan: 'Backup snapshot emc360-backup-pre-pilot.db available in /data/backups.',
        migration_status: 'Completed successfully.',
        status: 'deployed',
        verified_by: 'Pilot Coordinator - ICT Directorate',
        verification_checklist: [
          { id: 'p11-chk-1', item: 'Pilot readiness dashboard renders with test case counts', category: 'Pilot', verified: true },
          { id: 'p11-chk-2', item: 'Defect logging and resolution workflow verified', category: 'UAT', verified: true }
        ]
      }
    ];

    const insert = db.prepare(`
      INSERT INTO system_releases (
        id, version, build_number, release_date, release_type, environment,
        summary, changes_json, rollback_plan, migration_status, status,
        verified_by, verification_checklist_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const r of releases) {
      insert.run(
        r.id,
        r.version,
        r.build_number,
        r.release_date,
        r.release_type,
        r.environment,
        r.summary,
        JSON.stringify(r.changes),
        r.rollback_plan,
        r.migration_status,
        r.status,
        r.verified_by,
        JSON.stringify(r.verification_checklist)
      );
    }
  }

  private static seedInitialIncidents(): void {
    const incId = 'inc-seed-001';
    const now = new Date(Date.now() - 3600000 * 2).toISOString(); // 2 hours ago
    db.prepare(`
      INSERT INTO incidents (
        id, incident_number, title, description, affected_module,
        severity, priority, detected_at, reported_at, assigned_officer,
        status, investigation_notes, resolution_details, root_cause_analysis,
        preventive_actions, related_audit_events, related_defects,
        sla_target_hours, resolved_at, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      incId,
      'INC-2026-001',
      'Temporary GIS Map Tile Latency on Field Satellite Network',
      'Field officers in Kerio Valley escarpment reported delayed map layer raster rendering on 3G connections during morning inspection rounds.',
      'GIS & Infrastructure',
      'medium',
      'P3',
      now,
      now,
      'Felix Kiplagat (GIS Engineer)',
      'resolved',
      'Traced to satellite link bandwidth constriction; vector tile caching fallback triggered.',
      'Enabled client-side GeoJSON offline caching and reduced base-layer tile resolution on low-bandwidth field connections.',
      'High-resolution satellite layer requested full 5MB raster payloads over 3G cellular backhaul.',
      'Configure progressive vector rendering and pre-cache sub-county boundary polygons locally.',
      '["AUD-GIS-CACHE-UPDATE"]',
      '["DEF-003"]',
      8,
      new Date().toISOString(),
      'System Monitor',
      now,
      new Date().toISOString()
    );

    db.prepare(`
      INSERT INTO incident_timeline (id, incident_id, timestamp, author_name, action, notes)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      'tl-seed-1',
      incId,
      now,
      'System Monitor',
      'INCIDENT_DETECTED',
      'Latency alert raised: GIS map boundary rendering exceeded 2,500ms on field cellular network.'
    );

    db.prepare(`
      INSERT INTO incident_timeline (id, incident_id, timestamp, author_name, action, notes)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      'tl-seed-2',
      incId,
      new Date(Date.now() - 3600000).toISOString(),
      'Felix Kiplagat',
      'MITIGATION_APPLIED',
      'Client-side GeoJSON offline vector caching activated. Response latency restored to 85ms.'
    );
  }

  private static seedInitialProposals(): void {
    const proposals = [
      {
        id: 'prop-01',
        proposal_code: 'IMP-2026-01',
        title: 'Offline Field Data Synchronization for Remote Ward Agricultural Inspectors',
        category: 'pilot_feedback',
        priority: 'high',
        target_version: 'v2.13.0',
        estimated_effort: '3 sprints',
        description: 'Provide IndexedDB persistent offline queue for project inspection notes and photo attachments taken in areas with zero cellular reception along the Elgeyo Escarpment, synchronizing automatically when reconnecting in Iten.',
        business_value: 'Prevents field inspector data loss and ensures 100% timely reporting from remote wards (Sambirir, Endo, Emsoo).',
        origin_reference: 'Pilot UAT Feedback from Ward Agricultural Extension Officers',
        submitted_by: 'Dr. Jane Kiprop (CEC Agriculture)'
      },
      {
        id: 'prop-02',
        proposal_code: 'IMP-2026-02',
        title: 'Automated Nightly SQLite VACUUM and WAL Truncate Job',
        category: 'performance',
        priority: 'medium',
        target_version: 'v2.13.0',
        estimated_effort: '1 sprint',
        description: 'Schedule automated maintenance at 02:00 EAT every Sunday to run PRAGMA optimize, truncate WAL log files, and archive old debug logs beyond 30 days retention.',
        business_value: 'Maintains optimal read latency for Governor command centre dashboards and caps filesystem disk utilization.',
        origin_reference: 'Operational Monitoring Storage Analysis',
        submitted_by: 'ICT Directorate'
      },
      {
        id: 'prop-03',
        proposal_code: 'IMP-2026-03',
        title: 'SMS Gateway Fallback for Critical Executive Approvals',
        category: 'feature',
        priority: 'high',
        target_version: 'v2.13.0',
        estimated_effort: '2 sprints',
        description: 'Integrate county bulk SMS gateway fallback to alert CECMs when urgent disaster mitigation emergency expenditure vouchers require Level 1 approval.',
        business_value: 'Reduces emergency procurement authorization cycle from 12 hours to under 30 minutes during flood or landslide alerts.',
        origin_reference: 'Executive Decisions Workflow Review',
        submitted_by: 'County Secretary'
      }
    ];

    const insert = db.prepare(`
      INSERT INTO improvement_proposals (
        id, proposal_code, title, category, priority, status,
        target_version, estimated_effort, description, business_value,
        origin_reference, submitted_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const now = new Date().toISOString();
    for (const p of proposals) {
      insert.run(
        p.id,
        p.proposal_code,
        p.title,
        p.category,
        p.priority,
        'proposed',
        p.target_version,
        p.estimated_effort,
        p.description,
        p.business_value,
        p.origin_reference,
        p.submitted_by,
        now,
        now
      );
    }
  }

  private static formatBytes(bytes: number): string {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }
}
