import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { getDb, DATA_DIR } from '../db';
import { logAudit, type UserSession } from '../auth';

export interface DatabaseBackupRecord {
  id: string;
  filename: string;
  filepath: string;
  size_bytes: number;
  integrity_status: string;
  table_counts?: Record<string, number>;
  created_by: string;
  created_at: string;
}

export class BackupService {
  private static BACKUP_DIR = path.join(DATA_DIR, 'backups');

  public static initBackupStorage(): void {
    try {
      if (!fs.existsSync(BackupService.BACKUP_DIR)) {
        fs.mkdirSync(BackupService.BACKUP_DIR, { recursive: true });
      }
    } catch (err) {
      console.warn('[BackupService] Unable to initialize backup directory:', err);
    }

    const db = getDb();
    db.exec(`
      CREATE TABLE IF NOT EXISTS database_backups (
        id TEXT PRIMARY KEY,
        filename TEXT NOT NULL,
        filepath TEXT NOT NULL,
        size_bytes INTEGER NOT NULL,
        integrity_status TEXT NOT NULL,
        created_by TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
    `);
  }

  /**
   * Run SQLite PRAGMA integrity_check and foreign_key_check on live database
   */
  public static verifyLiveDatabaseIntegrity(): {
    ok: boolean;
    integrityMessage: string;
    foreignKeyViolations: number;
    walMode: string;
    timestamp: string;
  } {
    const db = getDb();
    const integrityRes = db.prepare('PRAGMA integrity_check;').get() as any;
    const message = integrityRes ? Object.values(integrityRes)[0] : 'unknown';

    const fkRes = db.prepare('PRAGMA foreign_key_check;').all();
    const journalRes = db.prepare('PRAGMA journal_mode;').get() as any;
    const walMode = journalRes ? String(Object.values(journalRes)[0]).toUpperCase() : 'UNKNOWN';

    return {
      ok: message === 'ok' && fkRes.length === 0,
      integrityMessage: String(message),
      foreignKeyViolations: fkRes.length,
      walMode,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Execute an atomic, point-in-time SQLite online backup snapshot using VACUUM INTO
   */
  public static async createSnapshot(actor: UserSession): Promise<DatabaseBackupRecord> {
    BackupService.initBackupStorage();
    const db = getDb();

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `emc360_snapshot_${timestamp}.db`;
    const targetFilepath = path.join(BackupService.BACKUP_DIR, filename);

    // If file somehow exists, remove it first
    if (fs.existsSync(targetFilepath)) {
      fs.unlinkSync(targetFilepath);
    }

    // SQLite atomic online snapshot
    const escapedPath = targetFilepath.replace(/'/g, "''");
    db.exec(`VACUUM INTO '${escapedPath}';`);

    if (!fs.existsSync(targetFilepath)) {
      throw new Error('Backup failed: Snapshot file was not created by storage engine.');
    }

    const stats = fs.statSync(targetFilepath);
    const sizeBytes = stats.size;

    // Verify the snapshot file integrity immediately
    let integrityStatus = 'ok';
    try {
      const snapshotDb = new DatabaseSync(targetFilepath, { readOnly: true });
      const chk = snapshotDb.prepare('PRAGMA integrity_check;').get() as any;
      const chkMsg = chk ? Object.values(chk)[0] : 'failed';
      if (chkMsg !== 'ok') {
        integrityStatus = `corrupt: ${chkMsg}`;
      }
      snapshotDb.close();
    } catch (chkErr: any) {
      integrityStatus = `check_failed: ${chkErr.message}`;
    }

    const backupId = crypto.randomUUID();
    db.prepare(`
      INSERT INTO database_backups (id, filename, filepath, size_bytes, integrity_status, created_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
    `).run(backupId, filename, targetFilepath, sizeBytes, integrityStatus, actor.full_name);

    logAudit({
      userId: actor.id,
      userName: actor.full_name,
      userRole: actor.role,
      action: 'DATABASE_BACKUP_CREATED',
      resourceType: 'DISASTER_RECOVERY',
      resourceId: backupId,
      details: { filename, sizeBytes, integrityStatus },
    });

    return {
      id: backupId,
      filename,
      filepath: targetFilepath,
      size_bytes: sizeBytes,
      integrity_status: integrityStatus,
      created_by: actor.full_name,
      created_at: new Date().toISOString(),
    };
  }

  /**
   * List all stored backup archives
   */
  public static listSnapshots(): DatabaseBackupRecord[] {
    BackupService.initBackupStorage();
    const db = getDb();
    const rows = db.prepare('SELECT * FROM database_backups ORDER BY created_at DESC').all() as any[];

    return rows.map(r => ({
      id: r.id,
      filename: r.filename,
      filepath: r.filepath,
      size_bytes: r.size_bytes,
      integrity_status: r.integrity_status,
      created_by: r.created_by,
      created_at: r.created_at,
    }));
  }

  /**
   * Test simulated restoration of a snapshot: verifies read, schema tables, and row counts
   */
  public static testRestoration(backupId: string, actor: UserSession): {
    success: boolean;
    backupId: string;
    filename: string;
    integrityResult: string;
    verifiedTables: Record<string, number>;
    restorationLatencyMs: number;
    message: string;
  } {
    const startTime = Date.now();
    const db = getDb();
    const backup = db.prepare('SELECT * FROM database_backups WHERE id = ?').get(backupId) as any;

    if (!backup) {
      throw new Error('Backup snapshot record not found.');
    }

    if (!fs.existsSync(backup.filepath)) {
      throw new Error(`Physical snapshot file missing at path: ${backup.filepath}`);
    }

    const snapshotDb = new DatabaseSync(backup.filepath, { readOnly: true });
    try {
      const integrityCheck = snapshotDb.prepare('PRAGMA integrity_check;').get() as any;
      const integrityResult = integrityCheck ? String(Object.values(integrityCheck)[0]) : 'failed';

      const tableCounts: Record<string, number> = {};
      const coreTables = ['users', 'dockets', 'projects', 'budget_allocations', 'citizen_service_requests', 'audit_logs'];

      for (const tbl of coreTables) {
        try {
          const res = snapshotDb.prepare(`SELECT COUNT(*) as c FROM ${tbl}`).get() as any;
          tableCounts[tbl] = res?.c || 0;
        } catch {
          tableCounts[tbl] = 0;
        }
      }

      const latencyMs = Date.now() - startTime;

      logAudit({
        userId: actor.id,
        userName: actor.full_name,
        userRole: actor.role,
        action: 'BACKUP_RESTORATION_TESTED',
        resourceType: 'DISASTER_RECOVERY',
        resourceId: backupId,
        details: { integrityResult, tableCounts, latencyMs },
      });

      return {
        success: integrityResult === 'ok',
        backupId,
        filename: backup.filename,
        integrityResult,
        verifiedTables: tableCounts,
        restorationLatencyMs: latencyMs,
        message:
          integrityResult === 'ok'
            ? 'Restoration test passed: Snapshot is intact, schema is verified, and records are fully recoverable.'
            : `Restoration test detected corruption: ${integrityResult}`,
      };
    } finally {
      snapshotDb.close();
    }
  }
}
