import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';
import { DatabaseSync } from 'node:sqlite';

const DB_PATH = path.resolve(process.cwd(), 'data/emc360.db');
const BACKUP_PATH = path.resolve(process.cwd(), 'data/backups/emc360_pre_postgres_migration.db');

async function rollback() {
  console.log('========================================================================');
  console.log('EMC 360 — DATABASE DEPLOYMENT ROLLBACK PROCEDURE');
  console.log('========================================================================\n');

  if (!fs.existsSync(BACKUP_PATH)) {
    throw new Error(`Rollback snapshot not found at: ${BACKUP_PATH}`);
  }

  // 1. Verify rollback snapshot integrity
  const backupDb = new DatabaseSync(BACKUP_PATH);
  const check = backupDb.prepare('PRAGMA integrity_check;').get() as any;
  if (!check || Object.values(check)[0] !== 'ok') {
    throw new Error('Rollback backup snapshot failed integrity check!');
  }
  const tableCount = (backupDb.prepare("SELECT count(*) as c FROM sqlite_master WHERE type='table'").get() as any).c;
  console.log(`✓ [PASS] Backup snapshot verified: ${tableCount} tables intact with clean integrity.`);

  // 2. Restore primary SQLite file
  fs.copyFileSync(BACKUP_PATH, DB_PATH);
  console.log(`✓ [PASS] Source database restored from ${BACKUP_PATH} to ${DB_PATH}.`);

  // 3. PostgreSQL Status Check
  if (process.env.SQL_HOST && process.env.SQL_USER && process.env.SQL_PASSWORD) {
    const pool = new pg.Pool({
      host: process.env.SQL_HOST,
      user: process.env.SQL_USER,
      password: process.env.SQL_PASSWORD,
      database: process.env.SQL_DB_NAME,
      max: 1,
      connectionTimeoutMillis: 5000,
    });
    try {
      const res = await pool.query('SELECT count(*) as c FROM information_schema.tables WHERE table_schema = \'public\';');
      console.log(`✓ [PASS] Cloud SQL PostgreSQL remains accessible with ${res.rows[0].c} tables available for re-migration.`);
      await pool.end();
    } catch (e: any) {
      console.warn('PostgreSQL check warning:', e.message);
    }
  }

  console.log('\n========================================================================');
  console.log('ROLLBACK COMPLETED: System state successfully preserved and restored.');
  console.log('========================================================================');
}

rollback().catch(err => {
  console.error('Rollback failed:', err);
  process.exit(1);
});
