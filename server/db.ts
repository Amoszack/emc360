import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';

function isServerlessReadOnlyEnv(): boolean {
  return Boolean(
    process.env.NETLIFY ||
    process.env.AWS_LAMBDA_FUNCTION_NAME ||
    process.env.LAMBDA_TASK_ROOT
  );
}

function isDirectoryWritable(dirPath: string): boolean {
  try {
    if (!fs.existsSync(dirPath)) {
      fs.mkdirSync(dirPath, { recursive: true });
    }
    fs.accessSync(dirPath, fs.constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

function resolveDataDir(): string {
  const configured = process.env.EMC_DATA_DIR?.trim();
  if (configured) {
    const abs = path.resolve(configured);
    if (!fs.existsSync(abs)) {
      fs.mkdirSync(abs, { recursive: true });
    }
    return abs;
  }

  const bundledDataDir = path.resolve(process.cwd(), 'data');
  if (!isServerlessReadOnlyEnv() && isDirectoryWritable(bundledDataDir)) {
    return bundledDataDir;
  }

  // Serverless environments (e.g. Netlify Functions / AWS Lambda) mount code under read-only /var/task.
  // Seed writable /tmp/emc360-data from bundled data/emc360.db on cold start when available.
  const tmpDataDir = path.join(os.tmpdir(), 'emc360-data');
  if (!fs.existsSync(tmpDataDir)) {
    fs.mkdirSync(tmpDataDir, { recursive: true });
  }

  const tmpDbPath = path.join(tmpDataDir, 'emc360.db');
  const bundledDbPath = path.join(bundledDataDir, 'emc360.db');
  if (!fs.existsSync(tmpDbPath) && fs.existsSync(bundledDbPath)) {
    try {
      fs.copyFileSync(bundledDbPath, tmpDbPath);
      for (const suffix of ['-wal', '-shm']) {
        const bundledSidecar = bundledDbPath + suffix;
        if (fs.existsSync(bundledSidecar)) {
          fs.copyFileSync(bundledSidecar, tmpDbPath + suffix);
        }
      }
    } catch (copyErr) {
      console.warn('[EMC 360 DB] Failed to copy bundled database into tmp dir:', copyErr);
    }
  }

  return tmpDataDir;
}

export const DATA_DIR = resolveDataDir();
export const DB_PATH = path.join(DATA_DIR, 'emc360.db');

function configureDatabasePragmas(database: DatabaseSync): void {
  database.exec('PRAGMA foreign_keys = ON;');
  try {
    database.exec('PRAGMA journal_mode = WAL;');
  } catch {
    database.exec('PRAGMA journal_mode = DELETE;');
  }
}

function openDatabase(): DatabaseSync {
  try {
    const database = new DatabaseSync(DB_PATH);
    configureDatabasePragmas(database);
    const check = database.prepare('PRAGMA integrity_check;').get() as any;
    if (!check || Object.values(check)[0] !== 'ok') {
      throw new Error(`Database corrupted: ${check ? Object.values(check)[0] : 'null'}`);
    }
    return database;
  } catch (err) {
    console.warn('Initial SQLite open failed, attempting automatic restore from clean backup snapshot...', err);
    try {
      const backupDir = path.join(DATA_DIR, 'backups');
      if (fs.existsSync(backupDir)) {
        const backups = fs.readdirSync(backupDir).filter(f => f.endsWith('.db')).sort().reverse();
        if (backups.length > 0) {
          const latestBackup = path.join(backupDir, backups[0]);
          console.log(`Self-healing: Restoring database from snapshot ${latestBackup}`);
          ['emc360.db', 'emc360.db-shm', 'emc360.db-wal'].forEach(f => {
            const p = path.join(DATA_DIR, f);
            if (fs.existsSync(p)) {
              try { fs.unlinkSync(p); } catch {}
            }
          });
          fs.copyFileSync(latestBackup, DB_PATH);
          const recovered = new DatabaseSync(DB_PATH);
          configureDatabasePragmas(recovered);
          return recovered;
        }
      }
    } catch (restoreErr) {
      console.error('Snapshot restore failed, initializing fresh database:', restoreErr);
    }
    ['emc360.db', 'emc360.db-shm', 'emc360.db-wal'].forEach(f => {
      const p = path.join(DATA_DIR, f);
      if (fs.existsSync(p)) {
        try { fs.unlinkSync(p); } catch {}
      }
    });
    const fresh = new DatabaseSync(DB_PATH);
    configureDatabasePragmas(fresh);
    return fresh;
  }
}

export const db = openDatabase();
export const getDb = () => db;

export function runSqliteTransaction<T>(fn: () => T): T {
  if (db.isTransaction) {
    return fn();
  }
  db.exec('BEGIN IMMEDIATE;');
  try {
    const result = fn();
    db.exec('COMMIT;');
    return result;
  } catch (err) {
    try {
      if (db.isTransaction) db.exec('ROLLBACK;');
    } catch {}
    throw err;
  }
}

export function initDatabase() {
  db.exec(`
    -- Roles and Permissions
    CREATE TABLE IF NOT EXISTS roles (
      role_key TEXT PRIMARY KEY,
      display_title TEXT NOT NULL,
      description TEXT NOT NULL,
      permissions TEXT NOT NULL, -- JSON array of strings
      hierarchy_level INTEGER NOT NULL
    );

    -- Users Table
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      national_id_or_payroll TEXT UNIQUE NOT NULL,
      full_name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      role TEXT NOT NULL,
      designation TEXT NOT NULL,
      docket_id TEXT,
      department_id TEXT,
      password_hash TEXT NOT NULL,
      salt TEXT NOT NULL,
      phone TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      last_login_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (role) REFERENCES roles(role_key)
    );

    -- Dockets Table
    CREATE TABLE IF NOT EXISTS dockets (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      abbreviation TEXT NOT NULL,
      description TEXT NOT NULL,
      cecm_user_id TEXT,
      chief_officer_user_id TEXT,
      docket_admin_user_id TEXT,
      departments TEXT NOT NULL DEFAULT '[]', -- JSON array of department names/objs
      operational_modules TEXT NOT NULL DEFAULT '[]', -- JSON array of active module keys
      project_categories TEXT NOT NULL DEFAULT '[]', -- JSON array
      performance_indicators TEXT NOT NULL DEFAULT '[]', -- JSON array
      reporting_requirements TEXT NOT NULL DEFAULT '{"frequency": "Monthly", "mandate": "County Executive & Assembly Oversight"}',
      approval_workflow TEXT NOT NULL DEFAULT '{"stages": ["Officer Drafting", "Chief Officer Concurrence", "CECM Endorsement", "Governor Assent"]}',
      status TEXT NOT NULL DEFAULT 'draft', -- draft, active, suspended
      created_by TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Departments Table
    CREATE TABLE IF NOT EXISTS departments (
      id TEXT PRIMARY KEY,
      docket_id TEXT NOT NULL,
      name TEXT NOT NULL,
      code TEXT NOT NULL,
      director_name TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (docket_id) REFERENCES dockets(id) ON DELETE CASCADE
    );

    -- Development Projects Table
    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      project_code TEXT UNIQUE NOT NULL,
      title TEXT NOT NULL,
      description TEXT,
      docket_id TEXT NOT NULL,
      department_id TEXT,
      sub_county TEXT NOT NULL, -- Keiyo North, Keiyo South, Marakwet East, Marakwet West
      ward TEXT NOT NULL,
      financial_year TEXT NOT NULL, -- e.g. 2024/2025
      budget_allocated REAL NOT NULL DEFAULT 0,
      expenditure_to_date REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'planning', -- planning, procurement, ongoing, delayed, completed, suspended
      progress_percentage REAL NOT NULL DEFAULT 0,
      contractor_name TEXT,
      contract_sum REAL,
      start_date TEXT,
      expected_end_date TEXT,
      actual_end_date TEXT,
      latitude REAL,
      longitude REAL,
      elevation_asl REAL,
      location_verified INTEGER DEFAULT 0,
      verification_status TEXT DEFAULT 'unverified',
      verification_source TEXT,
      verified_by TEXT,
      verified_at TEXT,
      geometry_type TEXT DEFAULT 'Point',
      geojson_geometry TEXT,
      created_by TEXT NOT NULL,
      approval_status TEXT NOT NULL DEFAULT 'pending_approval', -- draft, pending_approval, approved, rejected
      approved_by TEXT,
      approval_date TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (docket_id) REFERENCES dockets(id),
      FOREIGN KEY (created_by) REFERENCES users(id)
    );

    -- Project Milestones Table
    CREATE TABLE IF NOT EXISTS project_milestones (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT,
      due_date TEXT NOT NULL,
      completion_date TEXT,
      weight_percentage REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'pending', -- pending, in_progress, completed, overdue
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );

    -- Budgets & Vote Heads Table
    CREATE TABLE IF NOT EXISTS budgets (
      id TEXT PRIMARY KEY,
      docket_id TEXT NOT NULL,
      financial_year TEXT NOT NULL,
      vote_head_code TEXT NOT NULL,
      vote_head_name TEXT NOT NULL,
      recurrent_allocation REAL NOT NULL DEFAULT 0,
      development_allocation REAL NOT NULL DEFAULT 0,
      total_allocation REAL NOT NULL DEFAULT 0,
      expenditure_recorded REAL NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (docket_id) REFERENCES dockets(id)
    );

    -- Field Inspections Table
    CREATE TABLE IF NOT EXISTS inspections (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      inspector_user_id TEXT NOT NULL,
      inspection_date TEXT NOT NULL,
      snags_identified TEXT,
      workmanship_rating INTEGER NOT NULL DEFAULT 3, -- 1 to 5
      recommendation TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'conditional', -- passed, conditional, failed
      latitude REAL,
      longitude REAL,
      location_name TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
      FOREIGN KEY (inspector_user_id) REFERENCES users(id)
    );

    -- Executive Decisions Table
    CREATE TABLE IF NOT EXISTS executive_decisions (
      id TEXT PRIMARY KEY,
      decision_number TEXT UNIQUE NOT NULL,
      title TEXT NOT NULL,
      docket_id TEXT NOT NULL,
      category TEXT NOT NULL, -- budget_approval, project_variation, policy_directive, taskforce_appointment, emergency_intervention
      priority TEXT NOT NULL DEFAULT 'medium', -- routine, medium, high, urgent
      summary TEXT NOT NULL,
      financial_implication REAL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'pending_governor', -- pending_governor, under_review, approved_by_governor, declined
      requested_by_id TEXT NOT NULL,
      action_officer_id TEXT,
      governor_comment TEXT,
      decision_date TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (docket_id) REFERENCES dockets(id),
      FOREIGN KEY (requested_by_id) REFERENCES users(id)
    );

    -- County Executive Live Feed Table
    CREATE TABLE IF NOT EXISTS activity_feed (
      id TEXT PRIMARY KEY,
      event_type TEXT NOT NULL, -- project_update, inspection_filed, executive_decision, delay_alert, approval_granted, budget_updated
      docket_id TEXT,
      user_id TEXT NOT NULL,
      user_name TEXT NOT NULL,
      user_role TEXT NOT NULL,
      related_record_id TEXT,
      related_record_type TEXT,
      summary TEXT NOT NULL,
      details TEXT,
      severity TEXT NOT NULL DEFAULT 'info', -- info, success, warning, critical
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Immutable Audit Logs Table
    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      user_name TEXT,
      user_role TEXT,
      action TEXT NOT NULL,
      resource_type TEXT NOT NULL,
      resource_id TEXT,
      ip_address TEXT,
      details TEXT, -- JSON
      timestamp TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- User Notifications Table
    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'info',
      is_read INTEGER NOT NULL DEFAULT 0,
      link TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    -- System Configuration Key-Value Store
    CREATE TABLE IF NOT EXISTS system_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Indexes for high-performance government queries
    CREATE INDEX IF NOT EXISTS idx_projects_docket ON projects(docket_id);
    CREATE INDEX IF NOT EXISTS idx_projects_status ON projects(status);
    CREATE INDEX IF NOT EXISTS idx_projects_fy ON projects(financial_year);
    CREATE INDEX IF NOT EXISTS idx_projects_subcounty ON projects(sub_county);
    CREATE INDEX IF NOT EXISTS idx_feed_created ON activity_feed(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_audit_timestamp ON audit_logs(timestamp DESC);

    -- =========================================================================
    -- PHASE 2: DYNAMIC DOCKET ENGINE TABLES
    -- =========================================================================

    -- 1. Reusable Module Templates
    CREATE TABLE IF NOT EXISTS module_templates (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      category TEXT NOT NULL, -- core, operational, compliance, services
      icon TEXT NOT NULL,
      default_config TEXT NOT NULL DEFAULT '{}', -- JSON object
      supported_features TEXT NOT NULL DEFAULT '[]', -- JSON array
      display_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 2. Docket Module Instances (Provisioned for specific dockets)
    CREATE TABLE IF NOT EXISTS docket_module_instances (
      id TEXT PRIMARY KEY,
      docket_id TEXT NOT NULL,
      module_template_id TEXT NOT NULL,
      custom_title TEXT NOT NULL,
      is_enabled INTEGER NOT NULL DEFAULT 1,
      configuration TEXT NOT NULL DEFAULT '{}', -- JSON object
      provisioning_status TEXT NOT NULL DEFAULT 'active', -- active, suspended, error
      display_order INTEGER NOT NULL DEFAULT 0,
      provisioned_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (docket_id) REFERENCES dockets(id) ON DELETE CASCADE,
      FOREIGN KEY (module_template_id) REFERENCES module_templates(id),
      UNIQUE(docket_id, module_template_id)
    );

    -- 3. Dynamic Docket Workspaces (Generated per docket)
    CREATE TABLE IF NOT EXISTS docket_workspaces (
      id TEXT PRIMARY KEY,
      docket_id TEXT UNIQUE NOT NULL,
      layout_config TEXT NOT NULL DEFAULT '{}', -- JSON layout & widget preferences
      notification_rules TEXT NOT NULL DEFAULT '[]', -- JSON rules
      approval_chain TEXT NOT NULL DEFAULT '[]', -- JSON stages
      provisioned_version INTEGER NOT NULL DEFAULT 1,
      last_provisioned_at TEXT NOT NULL DEFAULT (datetime('now')),
      status TEXT NOT NULL DEFAULT 'active', -- active, suspended, maintenance
      FOREIGN KEY (docket_id) REFERENCES dockets(id) ON DELETE CASCADE
    );

    -- 4. Provisioning Jobs & Status (Auditable, Idempotent)
    CREATE TABLE IF NOT EXISTS provisioning_jobs (
      id TEXT PRIMARY KEY,
      docket_id TEXT NOT NULL,
      initiated_by TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending', -- pending, in_progress, completed, failed
      steps_completed TEXT NOT NULL DEFAULT '[]', -- JSON array of completed steps
      error_message TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      completed_at TEXT,
      FOREIGN KEY (docket_id) REFERENCES dockets(id),
      FOREIGN KEY (initiated_by) REFERENCES users(id)
    );

    -- 5. Custom Form Definitions
    CREATE TABLE IF NOT EXISTS custom_forms (
      id TEXT PRIMARY KEY,
      docket_id TEXT NOT NULL,
      form_key TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT,
      category TEXT NOT NULL DEFAULT 'general',
      is_published INTEGER NOT NULL DEFAULT 0,
      current_version INTEGER NOT NULL DEFAULT 1,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (docket_id) REFERENCES dockets(id) ON DELETE CASCADE,
      FOREIGN KEY (created_by) REFERENCES users(id),
      UNIQUE(docket_id, form_key)
    );

    -- 6. Form Versions (Immutable Versioned Schemas)
    CREATE TABLE IF NOT EXISTS form_versions (
      id TEXT PRIMARY KEY,
      form_id TEXT NOT NULL,
      version_number INTEGER NOT NULL,
      fields_schema TEXT NOT NULL, -- JSON array of field specifications
      changelog TEXT,
      published_by TEXT NOT NULL,
      published_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (form_id) REFERENCES custom_forms(id) ON DELETE CASCADE,
      FOREIGN KEY (published_by) REFERENCES users(id),
      UNIQUE(form_id, version_number)
    );

    -- 7. Form Submissions (Recorded with strict version link)
    CREATE TABLE IF NOT EXISTS form_submissions (
      id TEXT PRIMARY KEY,
      form_id TEXT NOT NULL,
      form_version_id TEXT NOT NULL,
      docket_id TEXT NOT NULL,
      submitted_by TEXT NOT NULL,
      submission_data TEXT NOT NULL, -- JSON key-value response payload
      status TEXT NOT NULL DEFAULT 'submitted', -- submitted, under_review, verified, rejected
      review_comment TEXT,
      reviewed_by TEXT,
      reviewed_at TEXT,
      submitted_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (form_id) REFERENCES custom_forms(id) ON DELETE CASCADE,
      FOREIGN KEY (form_version_id) REFERENCES form_versions(id),
      FOREIGN KEY (docket_id) REFERENCES dockets(id),
      FOREIGN KEY (submitted_by) REFERENCES users(id)
    );

    -- 8. Service & Infrastructure Asset Register
    CREATE TABLE IF NOT EXISTS service_infrastructure_assets (
      id TEXT PRIMARY KEY,
      docket_id TEXT NOT NULL,
      asset_code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      category TEXT NOT NULL, -- water_scheme, dispensary, road_corridor, market, stadium, etc.
      description TEXT,
      department_id TEXT,
      sub_county TEXT NOT NULL,
      ward TEXT NOT NULL,
      latitude REAL,
      longitude REAL,
      condition_status TEXT NOT NULL DEFAULT 'good', -- excellent, good, fair, critical, decommissioned
      operational_status TEXT NOT NULL DEFAULT 'operational', -- operational, partially_operational, non_functional, under_maintenance
      maintenance_history TEXT NOT NULL DEFAULT '[]', -- JSON array of maintenance logs
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (docket_id) REFERENCES dockets(id) ON DELETE CASCADE,
      FOREIGN KEY (created_by) REFERENCES users(id)
    );

    -- 9. Periodic Docket Reports & Compliance Submissions
    CREATE TABLE IF NOT EXISTS docket_reports (
      id TEXT PRIMARY KEY,
      docket_id TEXT NOT NULL,
      report_title TEXT NOT NULL,
      reporting_period TEXT NOT NULL, -- Monthly, Q1, Q2, Q3, Q4, Annual CIDP
      financial_year TEXT NOT NULL,
      content TEXT NOT NULL, -- JSON or structured text content
      status TEXT NOT NULL DEFAULT 'draft', -- draft, submitted, endorsed_by_cecm, approved_by_governor
      submitted_by TEXT NOT NULL,
      submitted_at TEXT,
      endorsed_by TEXT,
      endorsed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (docket_id) REFERENCES dockets(id) ON DELETE CASCADE,
      FOREIGN KEY (submitted_by) REFERENCES users(id)
    );

    -- 10. Docket Configuration Audit History
    CREATE TABLE IF NOT EXISTS docket_audit_history (
      id TEXT PRIMARY KEY,
      docket_id TEXT NOT NULL,
      changed_by TEXT NOT NULL,
      change_type TEXT NOT NULL, -- create, update_config, activate, suspend, module_toggle, form_publish, retry_provisioning
      before_state TEXT, -- JSON
      after_state TEXT, -- JSON
      reason TEXT,
      timestamp TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (docket_id) REFERENCES dockets(id) ON DELETE CASCADE,
      FOREIGN KEY (changed_by) REFERENCES users(id)
    );

    -- Indexes for Phase 2 tables
    CREATE INDEX IF NOT EXISTS idx_instances_docket ON docket_module_instances(docket_id);
    CREATE INDEX IF NOT EXISTS idx_forms_docket ON custom_forms(docket_id);
    CREATE INDEX IF NOT EXISTS idx_submissions_form ON form_submissions(form_id);
    CREATE INDEX IF NOT EXISTS idx_submissions_docket ON form_submissions(docket_id);
    CREATE INDEX IF NOT EXISTS idx_assets_docket ON service_infrastructure_assets(docket_id);
    CREATE INDEX IF NOT EXISTS idx_docket_history ON docket_audit_history(docket_id, timestamp DESC);
  `);

  // Safe table alterations for existing databases
  safeAlterDocketTable();
  safeAlterProjectsTable();
  safeAlterNotificationTable();
  safeAlterUsersTable();
  initPhase3Tables();
  safeAlterProjectTrackingTables();
  seedRoles();
  ensureSystemProvisionerUser();
  seedModuleTemplates();
  seedInitialDockets();
  seedProjectCategories();
  seedDefaultNotificationRules();
}

function safeAlterProjectsTable() {
  try {
    const columns = db.prepare("PRAGMA table_info(projects)").all() as any[];
    const colNames = columns.map(c => c.name);
    const hadVerifiedCol = colNames.includes('verified_progress_percentage');
    const additions: Array<[string, string]> = [
      ['procurement_ref', 'TEXT'],
      ['funding_source', "TEXT DEFAULT 'County Development Vote'"],
      ['contractor_pin', 'TEXT'],
      ['contractor_contact', 'TEXT'],
      ['financial_progress_percentage', 'REAL NOT NULL DEFAULT 0'],
      ['completion_certificate_no', 'TEXT'],
      ['completion_verified_by', 'TEXT'],
      ['completion_verified_at', 'TEXT'],
      ['assigned_field_officer_id', 'TEXT'],
      ['assigned_engineer_id', 'TEXT'],
      ['is_confidential', 'INTEGER NOT NULL DEFAULT 0'],
      ['challenges', 'TEXT'],
      ['corrective_actions', 'TEXT'],
      // Universal Project Tracking & Monitoring additions
      ['project_category', 'TEXT'],
      ['project_type', 'TEXT'],
      ['development_programme', 'TEXT'],
      ['village_locality', 'TEXT'],
      ['budget_classification', "TEXT DEFAULT 'development'"],
      ['project_manager_id', 'TEXT'],
      ['implementing_agency', 'TEXT'],
      ['verified_progress_percentage', 'REAL NOT NULL DEFAULT 0'],
      ['handover_date', 'TEXT'],
      ['handed_over_to', 'TEXT'],
      ['handover_certificate_no', 'TEXT'],
    ];
    for (const [col, def] of additions) {
      if (!colNames.includes(col)) {
        db.exec(`ALTER TABLE projects ADD COLUMN ${col} ${def};`);
      }
    }

    if (!hadVerifiedCol) {
      db.exec(`
        UPDATE projects
        SET verified_progress_percentage = progress_percentage
        WHERE verified_progress_percentage = 0 AND progress_percentage > 0;
      `);
    }

    db.exec(`
      CREATE TABLE IF NOT EXISTS project_assignments (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        assignment_role TEXT NOT NULL DEFAULT 'field_officer',
        assigned_by TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        UNIQUE(project_id, user_id),
        FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );
      CREATE INDEX IF NOT EXISTS idx_proj_assign_user ON project_assignments(user_id);
      CREATE INDEX IF NOT EXISTS idx_proj_assign_proj ON project_assignments(project_id);

      CREATE TABLE IF NOT EXISTS project_categories_config (
        id TEXT PRIMARY KEY,
        docket_id TEXT NOT NULL,
        category_name TEXT NOT NULL,
        project_types_json TEXT NOT NULL DEFAULT '[]',
        description TEXT,
        is_active INTEGER NOT NULL DEFAULT 1,
        display_order INTEGER NOT NULL DEFAULT 0,
        created_by TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        UNIQUE(docket_id, category_name),
        FOREIGN KEY (docket_id) REFERENCES dockets(id) ON DELETE CASCADE
      );
      CREATE INDEX IF NOT EXISTS idx_proj_cat_docket ON project_categories_config(docket_id, is_active);

      CREATE TABLE IF NOT EXISTS project_status_history (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL,
        docket_id TEXT NOT NULL,
        from_status TEXT NOT NULL,
        to_status TEXT NOT NULL,
        action_type TEXT NOT NULL,
        reason_notes TEXT,
        changed_by_id TEXT NOT NULL,
        changed_by_name TEXT NOT NULL,
        changed_by_role TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
        FOREIGN KEY (docket_id) REFERENCES dockets(id) ON DELETE CASCADE
      );
      CREATE INDEX IF NOT EXISTS idx_proj_status_hist ON project_status_history(project_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS project_documents (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL,
        docket_id TEXT NOT NULL,
        doc_type TEXT NOT NULL DEFAULT 'supporting_evidence',
        title TEXT NOT NULL,
        file_name TEXT NOT NULL,
        file_url_or_data TEXT NOT NULL,
        mime_type TEXT DEFAULT 'application/pdf',
        file_size_bytes INTEGER DEFAULT 0,
        uploaded_by_id TEXT NOT NULL,
        uploaded_by_name TEXT NOT NULL,
        uploaded_by_role TEXT NOT NULL,
        verification_status TEXT NOT NULL DEFAULT 'submitted',
        verified_by TEXT,
        verified_at TEXT,
        notes TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
        FOREIGN KEY (docket_id) REFERENCES dockets(id) ON DELETE CASCADE
      );
      CREATE INDEX IF NOT EXISTS idx_proj_docs_proj ON project_documents(project_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_proj_docs_docket ON project_documents(docket_id, doc_type);

      CREATE TABLE IF NOT EXISTS cecm_generated_reports (
        id TEXT PRIMARY KEY,
        report_code TEXT UNIQUE NOT NULL,
        docket_id TEXT NOT NULL,
        report_type TEXT NOT NULL,
        title TEXT NOT NULL,
        reporting_period TEXT NOT NULL,
        financial_year TEXT NOT NULL,
        summary_json TEXT NOT NULL DEFAULT '{}',
        data_json TEXT NOT NULL DEFAULT '{}',
        generated_by_id TEXT NOT NULL,
        generated_by_name TEXT NOT NULL,
        generated_by_role TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (docket_id) REFERENCES dockets(id) ON DELETE CASCADE
      );
      CREATE INDEX IF NOT EXISTS idx_cecm_reports_docket ON cecm_generated_reports(docket_id, created_at DESC);
    `);
  } catch (err) {
    console.error('safeAlterProjectsTable error:', err);
  }
}

function safeAlterProjectTrackingTables() {
  try {
    const ppuCols = (db.prepare("PRAGMA table_info(project_progress_updates)").all() as any[]).map(c => c.name);
    if (ppuCols.length > 0) {
      const ppuAdditions: Array<[string, string]> = [
        ['previous_progress_percentage', 'REAL DEFAULT 0'],
        ['verification_status', "TEXT NOT NULL DEFAULT 'submitted'"],
        ['verified_by_id', 'TEXT'],
        ['verified_by_name', 'TEXT'],
        ['verified_at', 'TEXT'],
        ['verification_notes', 'TEXT'],
        ['latitude', 'REAL'],
        ['longitude', 'REAL'],
        ['document_ids', "TEXT DEFAULT '[]'"],
        ['reported_by_role', 'TEXT'],
        ['recommendations', 'TEXT'],
        ['inspection_date', 'TEXT'],
      ];
      for (const [col, def] of ppuAdditions) {
        if (!ppuCols.includes(col)) {
          db.exec(`ALTER TABLE project_progress_updates ADD COLUMN ${col} ${def};`);
        }
      }
    }

    const photoCols = (db.prepare("PRAGMA table_info(project_photos)").all() as any[]).map(c => c.name);
    if (photoCols.length > 0) {
      const photoAdditions: Array<[string, string]> = [
        ['verification_status', "TEXT NOT NULL DEFAULT 'submitted'"],
        ['exif_metadata_json', "TEXT DEFAULT '{}'"],
        ['source_type', "TEXT DEFAULT 'field_submission'"],
      ];
      for (const [col, def] of photoAdditions) {
        if (!photoCols.includes(col)) {
          db.exec(`ALTER TABLE project_photos ADD COLUMN ${col} ${def};`);
        }
      }
    }
  } catch (err) {
    console.error('safeAlterProjectTrackingTables error:', err);
  }
}

function seedProjectCategories() {
  try {
    const docketsRows = db.prepare('SELECT id FROM dockets').all() as Array<{ id: string }>;
    const existingDockets = new Set(docketsRows.map(d => d.id));

    const categorySeedByDocket: Record<string, Array<{ name: string; types: string[]; desc: string }>> = {
      'health-services': [
        { name: 'Hospitals', types: ['New Construction', 'Expansion', 'Theatre & ICU'], desc: 'Level 4 & Level 5 referral hospital capital works' },
        { name: 'Health Centres', types: ['New Facility', 'Maternity Wing', 'Laboratory Block'], desc: 'Sub-county & ward level health centres' },
        { name: 'Dispensaries', types: ['New Dispensary', 'Rehabilitation', 'Solar & Cold Chain'], desc: 'Community primary healthcare dispensaries' },
        { name: 'Medical Equipment', types: ['Diagnostic Imaging', 'Theatre Equipment', 'Ambulance & Cold Chain'], desc: 'Medical apparatus, ambulances and diagnostic gear' },
        { name: 'Health Infrastructure', types: ['Staff Housing', 'Medical Waste Incinerator', 'Water & Sanitation'], desc: 'Supporting clinical utilities and staff quarters' },
        { name: 'Facility Upgrades', types: ['Renovation', 'Perimeter Fencing', 'Accessibility Upgrade'], desc: 'Modernization and structural rehabilitation' },
      ],
      'roads-public-works': [
        { name: 'Road Construction', types: ['Tarmac / Bitumen', 'Murram / Gravelling', 'New Escarpment Opening'], desc: 'New road alignment and major surface upgrades' },
        { name: 'Road Maintenance', types: ['Routine Grading', 'Spot Patching', 'Stormwater Desilting'], desc: 'Periodic grading, re-gravelling and carriageway maintenance' },
        { name: 'Bridges', types: ['Vehicular Box Bridge', 'Suspension Footbridge', 'Box Culvert'], desc: 'River crossings, footbridges and escarpment spans' },
        { name: 'Drainage', types: ['Stormwater Drain', 'Gabions & Retaining Wall', 'Culvert Line'], desc: 'Flood control, gabions and roadside drainage works' },
        { name: 'Public Buildings', types: ['County Offices', 'Fire Station', 'Public Works Yard'], desc: 'County administrative and civic building works' },
        { name: 'Transport Infrastructure', types: ['Bus Park & Terminus', 'Street Lighting', 'Mechanical Workshop'], desc: 'Public transport termini and road safety infrastructure' },
      ],
      'water-environment': [
        { name: 'Boreholes', types: ['Drilling & Equipping', 'Solar Pumping System', 'Elevated Storage Tank'], desc: 'Groundwater abstraction and solar borehole schemes' },
        { name: 'Dams', types: ['Earth Dam', 'Water Pan', 'Check Dam'], desc: 'Surface water harvesting dams and community water pans' },
        { name: 'Water Pipelines', types: ['Gravity Main Line', 'Distribution Extension', 'Intake Weir'], desc: 'Gravity-fed water supply lines and last-mile connections' },
        { name: 'Irrigation Infrastructure', types: ['Furrow Lining', 'Intake Weir Upgrade', 'Conveyance Pipe'], desc: 'Water-for-irrigation conveyance infrastructure' },
        { name: 'Environmental Restoration', types: ['Catchment Reforestation', 'Spring Protection', 'Soil Conservation'], desc: 'Cherang’any water tower & escarpment restoration' },
        { name: 'Climate Projects', types: ['FLLoCA Resilience Grant', 'Clean Energy Microgrid', 'Early Warning Station'], desc: 'Climate resilience and adaptation investments' },
      ],
      'agriculture-livestock': [
        { name: 'Irrigation Schemes', types: ['Kerio Valley Scheme', 'Smallholder Drip Kit', 'Canal Rehabilitation'], desc: 'Food security and smallholder irrigation schemes' },
        { name: 'Agricultural Markets', types: ['Aggregation Centre', 'Cold Storage Facility', 'Produce Shed'], desc: 'Post-harvest storage and crop marketing centres' },
        { name: 'Livestock Facilities', types: ['Cattle Dip', 'Milk Cooling Plant', 'Slaughterhouse Upgrade'], desc: 'Dairy value chain and livestock disease control' },
        { name: 'Fisheries', types: ['Trout Hatchery', 'Aquaculture Pond', 'Fish Preservation Unit'], desc: 'Highland cold-water and valley aquaculture projects' },
        { name: 'Agricultural Infrastructure', types: ['ATC Demonstration Farm', 'Coffee/Tea Factory Support', 'Veterinary Lab'], desc: 'Agronomy extension, lab and processing infrastructure' },
      ],
      'sports-youth-culture': [
        { name: 'Stadia', types: ['Track & Field Stadium', 'Perimeter & Pavilion', 'Floodlights & Turf'], desc: 'Championship athletics and community stadia' },
        { name: 'Sports Facilities', types: ['High-Altitude Camp', 'Community Pitch', 'Indoor Sports Hall'], desc: 'Training camps and ward sports grounds' },
        { name: 'Youth Centres', types: ['Youth Empowerment Hub', 'Digital Studio', 'Talent Academy'], desc: 'Youth skills, enterprise and recreation centres' },
        { name: 'Cultural Facilities', types: ['Cultural Heritage Centre', 'Community Amphitheatre', 'County Archive'], desc: 'Heritage preservation and cultural spaces' },
        { name: "Children's Services", types: ['Child Rescue Centre', 'Protection Shelter', 'Rehabilitation Wing'], desc: 'Child welfare and protection infrastructure' },
        { name: 'Social Development Projects', types: ['Social Hall', 'PWD Resource Centre', 'Community Inclusion Hub'], desc: 'Social protection and community inclusion facilities' },
      ],
      'public-service-ict': [
        { name: 'Administrative Facilities', types: ['Sub-County HQ', 'Ward Office Complex', 'Governor Liaison Desk'], desc: 'Decentralized county administration offices' },
        { name: 'ICT Infrastructure', types: ['County Data Centre', 'Server & Security Upgrade', 'Smart County Hub'], desc: 'Core digital government and datacentre systems' },
        { name: 'Connectivity Projects', types: ['County Fiber Ring', 'Public Wi-Fi Hotspot', 'Ward WAN Link'], desc: 'Broadband connectivity across wards and facilities' },
        { name: 'Public Service Facilities', types: ['County Huduma Desk', 'Service Charter Kiosk', 'Registry Annex'], desc: 'Citizen-facing administrative service centres' },
        { name: 'Devolved Service Infrastructure', types: ['Civic Education Hall', 'Public Participation Tent & AV', 'Field Admin Depot'], desc: 'Infrastructure enabling devolved ward governance' },
      ],
      'finance-planning': [
        { name: 'Economic Development Initiatives', types: ['MSME Stimulus', 'County Economic Zone', 'Value-Chain Catalytic Fund'], desc: 'Strategic county economic growth initiatives' },
        { name: 'County Development Programmes', types: ['CIDP Flagship Programme', 'Ward Equalisation Allocation', 'Cross-Sector Catalytic'], desc: 'Multi-year CIDP and ADP development programmes' },
        { name: 'Authorized Financial Planning Projects', types: ['OSR Automation Point', 'Treasury & IFMIS Annex', 'Revenue Enforcement Post'], desc: 'Treasury modernization and own-source revenue infrastructure' },
      ],
      'education-training': [
        { name: 'Model ECDE Centres', types: ['Twin ECDE Classroom', 'ECDE Sanitation Block', 'Play & Feeding Kitchen'], desc: 'Early Childhood Development infrastructure' },
        { name: 'Vocational Training Centres', types: ['Workshop Block', 'Hostel & Dining', 'ICT Lab'], desc: 'Youth polytechnics and TVET facilities' },
        { name: 'Technical Workshops', types: ['Motor & Welding Bay', 'Tailoring & Agribusiness Wing', 'Tooling Kit'], desc: 'Specialized technical training equipment and bays' },
        { name: 'School Sanitation & Water', types: ['Rainwater Harvesting', 'VIP Latrine Block', 'Handwashing Station'], desc: 'WASH compliance in county learning centres' },
      ],
      'cooperatives-trade': [
        { name: 'Modern Retail Markets', types: ['Market Shed', 'Lockable Stalls', 'Market Ablution Block'], desc: 'Covered trading markets and market lighting' },
        { name: 'Cooperative Societies Infrastructure', types: ['Cooperative Dairy Plant', 'Sacco Digitization', 'Grain Store'], desc: 'Support to registered cooperative societies' },
        { name: 'Tourism & Escarpment Sites', types: ['Viewpoint Eco-Lodge', 'Paragliding Launch Pad', 'Heritage Trail'], desc: 'Kerio Valley escarpment tourism assets' },
        { name: 'Industrialization Parks', types: ['County Aggregation Industrial Park', 'Leather & Honey Unit', 'SME Shed'], desc: 'Agro-processing and light manufacturing parks' },
      ],
      'lands-housing-urban': [
        { name: 'Urban Roads & Stormwater', types: ['Municipality Cabro Street', 'Urban Drainage', 'Non-Motorized Walkway'], desc: 'Iten Municipality and urban centre works' },
        { name: 'Physical Planning & GIS', types: ['Urban Spatial Plan', 'GIS Parcel Registry', 'Survey Monument'], desc: 'Spatial planning, zoning and cadastre upgrades' },
        { name: 'Land Titling & Surveying', types: ['Public Utility Titling', 'Boundary Pegging', 'Riparian Demarcation'], desc: 'Securing county public land parcels' },
        { name: 'Public Housing & Estates', types: ['Staff Quarters Rehabilitation', 'Affordable Housing Estate', 'Municipal Solid Waste Bay'], desc: 'County housing estates and urban amenities' },
      ],
    };

    const stmt = db.prepare(`
      INSERT OR IGNORE INTO project_categories_config (
        id, docket_id, category_name, project_types_json, description, is_active, display_order, created_by
      ) VALUES (?, ?, ?, ?, ?, 1, ?, 'system-provisioner')
    `);

    for (const [docketId, categories] of Object.entries(categorySeedByDocket)) {
      if (!existingDockets.has(docketId)) continue;
      categories.forEach((cat, idx) => {
        const catSlug = cat.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        stmt.run(
          `pcat-${docketId}-${catSlug}`,
          docketId,
          cat.name,
          JSON.stringify(cat.types),
          cat.desc,
          idx + 1
        );
      });
    }
  } catch (err) {
    console.error('seedProjectCategories error:', err);
  }
}

function safeAlterUsersTable() {
  try {
    const columns = db.prepare("PRAGMA table_info(users)").all() as any[];
    const colNames = columns.map(c => c.name);

    if (!colNames.includes('sub_county')) {
      db.exec("ALTER TABLE users ADD COLUMN sub_county TEXT;");
    }
    if (!colNames.includes('ward')) {
      db.exec("ALTER TABLE users ADD COLUMN ward TEXT;");
    }
    if (!colNames.includes('assigned_project_id')) {
      db.exec("ALTER TABLE users ADD COLUMN assigned_project_id TEXT;");
    }
    if (!colNames.includes('invitation_token')) {
      db.exec("ALTER TABLE users ADD COLUMN invitation_token TEXT;");
    }
    if (!colNames.includes('invitation_token_hash')) {
      db.exec("ALTER TABLE users ADD COLUMN invitation_token_hash TEXT;");
    }
    if (!colNames.includes('activated_at')) {
      db.exec("ALTER TABLE users ADD COLUMN activated_at TEXT;");
    }
    if (!colNames.includes('hr_scope')) {
      db.exec("ALTER TABLE users ADD COLUMN hr_scope TEXT;");
    }
    if (!colNames.includes('invitation_expires_at')) {
      db.exec("ALTER TABLE users ADD COLUMN invitation_expires_at TEXT;");
    }
    if (!colNames.includes('invitation_status')) {
      db.exec("ALTER TABLE users ADD COLUMN invitation_status TEXT DEFAULT 'active';");
    }
    if (!colNames.includes('must_change_password')) {
      db.exec("ALTER TABLE users ADD COLUMN must_change_password INTEGER DEFAULT 0;");
    }
    if (!colNames.includes('created_by_user_id')) {
      db.exec("ALTER TABLE users ADD COLUMN created_by_user_id TEXT;");
    }
    if (!colNames.includes('appointment_letter_ref')) {
      db.exec("ALTER TABLE users ADD COLUMN appointment_letter_ref TEXT;");
    }

    db.exec(`
      CREATE INDEX IF NOT EXISTS idx_users_invitation_token ON users(invitation_token);
      CREATE INDEX IF NOT EXISTS idx_users_invitation_token_hash ON users(invitation_token_hash);
      CREATE INDEX IF NOT EXISTS idx_users_docket ON users(docket_id);
      CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);

      CREATE TABLE IF NOT EXISTS hr_requests (
        id TEXT PRIMARY KEY,
        request_number TEXT UNIQUE NOT NULL,
        staff_id TEXT NOT NULL,
        staff_name TEXT NOT NULL,
        national_id TEXT,
        docket_id TEXT NOT NULL,
        department_id TEXT,
        request_type TEXT NOT NULL,
        subject TEXT NOT NULL,
        description TEXT NOT NULL,
        urgency TEXT NOT NULL DEFAULT 'normal',
        status TEXT NOT NULL DEFAULT 'pending',
        reviewer_id TEXT,
        reviewer_name TEXT,
        decision_date TEXT,
        remarks TEXT,
        attachment_url TEXT,
        created_by TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE INDEX IF NOT EXISTS idx_hr_requests_staff ON hr_requests(staff_id);
      CREATE INDEX IF NOT EXISTS idx_hr_requests_docket ON hr_requests(docket_id);
      CREATE INDEX IF NOT EXISTS idx_hr_requests_status ON hr_requests(status);
    `);
  } catch (err) {
    console.error('safeAlterUsersTable error:', err);
  }
}

function ensureSystemProvisionerUser() {
  const systemUser = db.prepare("SELECT id FROM users WHERE id = 'system-provisioner'").get();
  if (!systemUser) {
    db.prepare(`
      INSERT INTO users (id, national_id_or_payroll, full_name, email, role, designation, password_hash, salt, is_active)
      VALUES ('system-provisioner', 'SYS/PROV/001', 'EMC System Provisioner', 'system@elgeyomarakwet.go.ke', 'sys_admin', 'System Automated Engine', 'none', 'none', 1)
    `).run();
  }
}

function safeAlterNotificationTable() {
  try {
    const columns = db.prepare("PRAGMA table_info(notifications)").all() as any[];
    const colNames = columns.map(c => c.name);

    if (!colNames.includes('event_id')) {
      db.exec("ALTER TABLE notifications ADD COLUMN event_id TEXT;");
    }
    if (!colNames.includes('priority')) {
      db.exec("ALTER TABLE notifications ADD COLUMN priority TEXT NOT NULL DEFAULT 'medium';");
    }
    if (!colNames.includes('related_docket_id')) {
      db.exec("ALTER TABLE notifications ADD COLUMN related_docket_id TEXT;");
    }
    if (!colNames.includes('related_record_id')) {
      db.exec("ALTER TABLE notifications ADD COLUMN related_record_id TEXT;");
    }
    if (!colNames.includes('related_record_type')) {
      db.exec("ALTER TABLE notifications ADD COLUMN related_record_type TEXT;");
    }
    if (!colNames.includes('action_link')) {
      db.exec("ALTER TABLE notifications ADD COLUMN action_link TEXT;");
    }
    if (!colNames.includes('delivery_channel')) {
      db.exec("ALTER TABLE notifications ADD COLUMN delivery_channel TEXT DEFAULT 'in_app';");
    }
    if (!colNames.includes('read_at')) {
      db.exec("ALTER TABLE notifications ADD COLUMN read_at TEXT;");
    }
  } catch (err) {
    console.error('safeAlterNotificationTable error:', err);
  }
}

function initPhase3Tables() {
  db.exec(`
    -- =========================================================================
    -- PHASE 3: LIVE COUNTY OPERATIONS, CENTRAL EVENTS & NOTIFICATION SYSTEM
    -- =========================================================================

    -- 1. Central County Events Store
    CREATE TABLE IF NOT EXISTS county_events (
      id TEXT PRIMARY KEY,
      event_type TEXT NOT NULL,
      acting_user_id TEXT NOT NULL,
      acting_user_name TEXT NOT NULL,
      acting_user_role TEXT NOT NULL,
      docket_id TEXT,
      department_id TEXT,
      related_record_id TEXT,
      related_record_type TEXT,
      summary TEXT NOT NULL,
      details TEXT, -- JSON
      previous_status TEXT,
      new_status TEXT,
      severity TEXT NOT NULL DEFAULT 'info', -- info, success, warning, critical
      visibility TEXT NOT NULL DEFAULT 'county_wide', -- county_wide, docket_only, executive_only, restricted
      sensitivity TEXT NOT NULL DEFAULT 'normal', -- normal, sensitive, restricted
      correlation_id TEXT, -- idempotency key
      timestamp TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_events_timestamp ON county_events(timestamp DESC);
    CREATE INDEX IF NOT EXISTS idx_events_docket ON county_events(docket_id);
    CREATE INDEX IF NOT EXISTS idx_events_type ON county_events(event_type);
    CREATE INDEX IF NOT EXISTS idx_events_correlation ON county_events(correlation_id);

    -- 2. Configurable Notification Rules
    CREATE TABLE IF NOT EXISTS notification_rules (
      id TEXT PRIMARY KEY,
      rule_name TEXT NOT NULL,
      event_type TEXT NOT NULL,
      docket_id TEXT, -- NULL means county-wide
      trigger_condition TEXT NOT NULL DEFAULT '*',
      recipient_strategy TEXT NOT NULL, -- assigned_cecm, assigned_chief_officer, project_manager, governor, all_docket_officers, specific_role, action_officer
      specific_role TEXT,
      title_template TEXT NOT NULL,
      message_template TEXT NOT NULL,
      priority TEXT NOT NULL DEFAULT 'medium', -- low, medium, high, urgent
      delivery_channels TEXT NOT NULL DEFAULT '["in_app"]',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 3. User Notification Preferences
    CREATE TABLE IF NOT EXISTS notification_preferences (
      user_id TEXT PRIMARY KEY,
      in_app_enabled INTEGER NOT NULL DEFAULT 1,
      email_enabled INTEGER NOT NULL DEFAULT 1,
      sms_enabled INTEGER NOT NULL DEFAULT 0,
      priority_threshold TEXT NOT NULL DEFAULT 'low',
      muted_event_types TEXT NOT NULL DEFAULT '[]',
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    -- 4. Workflow Transition History
    CREATE TABLE IF NOT EXISTS workflow_transitions (
      id TEXT PRIMARY KEY,
      record_id TEXT NOT NULL,
      record_type TEXT NOT NULL, -- project, budget_revision, inspection_corrective, report, executive_decision
      docket_id TEXT,
      from_status TEXT NOT NULL,
      to_status TEXT NOT NULL,
      action_name TEXT NOT NULL, -- submit, approve, reject, return_for_correction, resubmit, cancel
      performed_by_id TEXT NOT NULL,
      performed_by_name TEXT NOT NULL,
      performed_by_role TEXT NOT NULL,
      comments TEXT,
      timestamp TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_workflow_record ON workflow_transitions(record_id, timestamp DESC);

    -- 5. Project Progress Updates & Operations Log
    CREATE TABLE IF NOT EXISTS project_progress_updates (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      docket_id TEXT NOT NULL,
      reported_by_id TEXT NOT NULL,
      reported_by_name TEXT NOT NULL,
      reporting_period TEXT NOT NULL,
      progress_percentage REAL NOT NULL,
      work_completed TEXT NOT NULL,
      milestone_id TEXT,
      challenges TEXT,
      risks TEXT,
      required_intervention TEXT,
      evidence_urls TEXT DEFAULT '[]',
      verified_location TEXT,
      status_at_update TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_prog_updates_project ON project_progress_updates(project_id, created_at DESC);

    -- 6. Corrective Actions (Inspection Findings)
    CREATE TABLE IF NOT EXISTS corrective_actions (
      id TEXT PRIMARY KEY,
      inspection_id TEXT NOT NULL,
      project_id TEXT NOT NULL,
      docket_id TEXT NOT NULL,
      finding TEXT NOT NULL,
      action_required TEXT NOT NULL,
      assigned_to_user_id TEXT NOT NULL,
      assigned_to_name TEXT,
      due_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending', -- pending, in_progress, resolved, overdue
      resolution_notes TEXT,
      resolved_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (inspection_id) REFERENCES inspections(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_corrective_docket ON corrective_actions(docket_id);
    CREATE INDEX IF NOT EXISTS idx_corrective_status ON corrective_actions(status);

    -- 7. Infrastructure Issues & Incidents
    CREATE TABLE IF NOT EXISTS infrastructure_issues (
      id TEXT PRIMARY KEY,
      issue_code TEXT UNIQUE NOT NULL,
      docket_id TEXT NOT NULL,
      title TEXT NOT NULL,
      category TEXT NOT NULL, -- water_leak_breakdown, road_washout_culvert, health_facility_power_water, school_damage, agricultural_pest_outbreak, other
      description TEXT NOT NULL,
      affected_project_id TEXT,
      affected_asset_id TEXT,
      sub_county TEXT NOT NULL,
      ward TEXT NOT NULL,
      latitude REAL,
      longitude REAL,
      priority TEXT NOT NULL DEFAULT 'medium', -- routine, medium, high, emergency
      status TEXT NOT NULL DEFAULT 'reported', -- reported, under_investigation, work_in_progress, resolved, closed
      reported_by_id TEXT NOT NULL,
      reported_by_name TEXT NOT NULL,
      assigned_officer_id TEXT,
      assigned_officer_name TEXT,
      resolution_notes TEXT,
      resolution_date TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_issues_docket ON infrastructure_issues(docket_id);
    CREATE INDEX IF NOT EXISTS idx_issues_status ON infrastructure_issues(status);

    -- 8. Executive Action Tracker
    CREATE TABLE IF NOT EXISTS executive_actions (
      id TEXT PRIMARY KEY,
      action_code TEXT UNIQUE NOT NULL,
      decision_id TEXT,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      responsible_office TEXT NOT NULL,
      assigned_officer_id TEXT NOT NULL,
      assigned_officer_name TEXT NOT NULL,
      docket_id TEXT NOT NULL,
      due_date TEXT NOT NULL,
      priority TEXT NOT NULL DEFAULT 'medium', -- routine, medium, high, urgent
      status TEXT NOT NULL DEFAULT 'pending', -- pending, in_progress, awaiting_verification, completed, overdue
      progress_percentage INTEGER NOT NULL DEFAULT 0,
      progress_notes TEXT,
      evidence_notes TEXT,
      reviewer_comments TEXT,
      verified_by TEXT,
      completion_date TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_actions_status ON executive_actions(status);
    CREATE INDEX IF NOT EXISTS idx_actions_officer ON executive_actions(assigned_officer_id);

    -- 9. Reliable Event & Notification Outbox
    CREATE TABLE IF NOT EXISTS event_outbox (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL,
      channel TEXT NOT NULL, -- in_app, email_dispatch, sms_dispatch
      payload TEXT NOT NULL, -- JSON
      recipient TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending', -- pending, delivered, failed
      attempt_count INTEGER NOT NULL DEFAULT 0,
      last_error TEXT,
      next_retry_at TEXT,
      delivered_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_outbox_status ON event_outbox(status);

    -- 10. Project Photos & Evidence Gallery
    CREATE TABLE IF NOT EXISTS project_photos (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      photo_url TEXT NOT NULL,
      thumbnail_url TEXT,
      caption TEXT,
      description TEXT,
      latitude REAL,
      longitude REAL,
      elevation REAL,
      accuracy_meters REAL,
      captured_at TEXT NOT NULL DEFAULT (datetime('now')),
      submitted_by_id TEXT NOT NULL,
      submitter_name TEXT NOT NULL,
      submitter_role TEXT NOT NULL,
      milestone_id TEXT,
      inspection_id TEXT,
      approval_status TEXT NOT NULL DEFAULT 'approved', -- pending_review, approved, rejected
      reviewed_by TEXT,
      reviewed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_proj_photos ON project_photos(project_id, created_at DESC);

    -- 11. Payroll Integrity Exceptions & Ghost Worker Investigation Queue
    CREATE TABLE IF NOT EXISTS payroll_integrity_exceptions (
      id TEXT PRIMARY KEY,
      employee_ref TEXT NOT NULL,
      staff_id TEXT,
      employee_name TEXT NOT NULL,
      docket_id TEXT,
      docket_name TEXT,
      department_id TEXT,
      department_name TEXT,
      anomaly_type TEXT NOT NULL,
      risk_level TEXT NOT NULL DEFAULT 'medium', -- critical, high, medium, low
      affected_amount REAL NOT NULL DEFAULT 0,
      evidence_reason TEXT NOT NULL,
      assigned_reviewer_id TEXT,
      assigned_reviewer_name TEXT,
      investigation_status TEXT NOT NULL DEFAULT 'pending_review', -- pending_review, under_investigation, verified, correction_required, escalated, resolved
      review_notes TEXT,
      resolution_summary TEXT,
      resolved_by TEXT,
      resolved_at TEXT,
      flagged_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_pie_status ON payroll_integrity_exceptions(investigation_status);
    CREATE INDEX IF NOT EXISTS idx_pie_risk ON payroll_integrity_exceptions(risk_level);
    CREATE INDEX IF NOT EXISTS idx_pie_docket ON payroll_integrity_exceptions(docket_id);
    CREATE INDEX IF NOT EXISTS idx_pie_ref ON payroll_integrity_exceptions(employee_ref);

    -- 12. County Revenue Records & Own Source Revenue Collections
    CREATE TABLE IF NOT EXISTS revenue_records (
      id TEXT PRIMARY KEY,
      revenue_ref TEXT UNIQUE NOT NULL,
      financial_year TEXT NOT NULL,
      period_month TEXT NOT NULL,
      revenue_stream TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'own_source_revenue', -- own_source_revenue, national_transfer, conditional_grant
      target_amount REAL NOT NULL DEFAULT 0,
      collected_amount REAL NOT NULL DEFAULT 0,
      variance_amount REAL NOT NULL DEFAULT 0,
      sub_county TEXT,
      collection_point TEXT,
      bank_slip_ref TEXT,
      status TEXT NOT NULL DEFAULT 'reconciled', -- pending, collected, reconciled, banked
      recorded_by TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_rev_fy ON revenue_records(financial_year);
    CREATE INDEX IF NOT EXISTS idx_rev_stream ON revenue_records(revenue_stream);
  `);

  // Ensure staff_records has compensation and verification columns
  try {
    const cols = (db.prepare('PRAGMA table_info(staff_records)').all() as any[]).map(c => c.name);
    if (cols.length === 0) return;
    const neededCols: Array<[string, string]> = [
      ['basic_salary', 'REAL DEFAULT 0'],
      ['house_allowance', 'REAL DEFAULT 0'],
      ['commuter_allowance', 'REAL DEFAULT 0'],
      ['other_allowances', 'REAL DEFAULT 0'],
      ['gross_salary', 'REAL DEFAULT 0'],
      ['net_salary', 'REAL DEFAULT 0'],
      ['statutory_deductions', 'REAL DEFAULT 0'],
      ['verification_status', "TEXT DEFAULT 'pending_verification'"],
      ['verified_at', 'TEXT'],
      ['verified_by', 'TEXT'],
      ['verification_evidence', 'TEXT'],
      ['bank_name', 'TEXT'],
      ['bank_account_masked', 'TEXT'],
    ];
    for (const [col, def] of neededCols) {
      if (!cols.includes(col)) {
        db.exec(`ALTER TABLE staff_records ADD COLUMN ${col} ${def};`);
      }
    }
  } catch (err) {
    console.warn('Error upgrading staff_records columns:', err);
  }
}


function seedDefaultNotificationRules() {
  const count = (db.prepare('SELECT COUNT(*) as count FROM notification_rules').get() as { count: number }).count;
  if (count > 0) return;

  const defaultRules = [
    {
      id: 'rule-project-submit',
      rule_name: 'Project Submitted for Executive Approval',
      event_type: 'project_submitted_for_approval',
      docket_id: null,
      trigger_condition: '*',
      recipient_strategy: 'assigned_cecm',
      specific_role: null,
      title_template: 'Project Awaiting Endorsement: {record_code}',
      message_template: '{acting_user_name} submitted project "{summary}" for ministerial endorsement.',
      priority: 'high',
      delivery_channels: JSON.stringify(['in_app', 'email']),
      is_active: 1
    },
    {
      id: 'rule-project-approved',
      rule_name: 'Project Approved by Governor / CECM',
      event_type: 'project_approved',
      docket_id: null,
      trigger_condition: '*',
      recipient_strategy: 'project_manager',
      specific_role: null,
      title_template: 'Project Approved: {record_code}',
      message_template: 'Project "{summary}" was approved and authorized to commence implementation.',
      priority: 'medium',
      delivery_channels: JSON.stringify(['in_app']),
      is_active: 1
    },
    {
      id: 'rule-milestone-overdue',
      rule_name: 'Project Milestone Delayed / Overdue',
      event_type: 'milestone_overdue',
      docket_id: null,
      trigger_condition: '*',
      recipient_strategy: 'assigned_cecm',
      specific_role: null,
      title_template: 'Milestone Delayed: {record_code}',
      message_template: 'A critical milestone for project "{summary}" has passed its due date without completion.',
      priority: 'high',
      delivery_channels: JSON.stringify(['in_app']),
      is_active: 1
    },
    {
      id: 'rule-inspection-corrective',
      rule_name: 'Field Inspection Snags & Corrective Action',
      event_type: 'inspection_corrective_action',
      docket_id: null,
      trigger_condition: '*',
      recipient_strategy: 'assigned_user',
      specific_role: null,
      title_template: 'Corrective Action Required: {record_code}',
      message_template: 'Field inspection identified snags requiring intervention: {summary}',
      priority: 'high',
      delivery_channels: JSON.stringify(['in_app']),
      is_active: 1
    },
    {
      id: 'rule-infrastructure-emergency',
      rule_name: 'Critical Infrastructure Breakdown Alert',
      event_type: 'infrastructure_issue_reported',
      docket_id: null,
      trigger_condition: '{"priority":["high","emergency"]}',
      recipient_strategy: 'governor',
      specific_role: null,
      title_template: 'Urgent Infrastructure Alert: {record_code}',
      message_template: 'Urgent infrastructure breakdown reported in {docket_name}: {summary}',
      priority: 'urgent',
      delivery_channels: JSON.stringify(['in_app']),
      is_active: 1
    },
    {
      id: 'rule-executive-action-assigned',
      rule_name: 'Executive Directive Assigned',
      event_type: 'executive_action_assigned',
      docket_id: null,
      trigger_condition: '*',
      recipient_strategy: 'assigned_user',
      specific_role: null,
      title_template: 'Executive Directive Assigned: {record_code}',
      message_template: 'H.E. The Governor assigned you executive action: "{summary}".',
      priority: 'urgent',
      delivery_channels: JSON.stringify(['in_app', 'email']),
      is_active: 1
    },
    {
      id: 'rule-docket-status-change',
      rule_name: 'Docket Suspension or Activation Notice',
      event_type: 'docket_status_changed',
      docket_id: null,
      trigger_condition: '*',
      recipient_strategy: 'all_docket_officers',
      specific_role: null,
      title_template: 'Ministerial Portfolio Status Change',
      message_template: 'Administrative status update for {docket_name}: {summary}',
      priority: 'high',
      delivery_channels: JSON.stringify(['in_app']),
      is_active: 1
    }
  ];

  const insertRule = db.prepare(`
    INSERT INTO notification_rules (
      id, rule_name, event_type, docket_id, trigger_condition,
      recipient_strategy, specific_role, title_template, message_template,
      priority, delivery_channels, is_active, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
  `);

  for (const r of defaultRules) {
    insertRule.run(
      r.id,
      r.rule_name,
      r.event_type,
      r.docket_id,
      r.trigger_condition,
      r.recipient_strategy,
      r.specific_role,
      r.title_template,
      r.message_template,
      r.priority,
      r.delivery_channels,
      r.is_active
    );
  }
}

function safeAlterDocketTable() {
  try {
    const columns = db.prepare("PRAGMA table_info(dockets)").all() as any[];
    const colNames = columns.map(c => c.name);

    if (!colNames.includes('notification_rules')) {
      db.exec("ALTER TABLE dockets ADD COLUMN notification_rules TEXT NOT NULL DEFAULT '{\"notify_on_new_project\":true,\"notify_on_milestone_delay\":true,\"notify_on_inspection_failure\":true,\"notify_on_budget_exceeded\":true,\"channels\":[\"in_app\",\"email_digest\"]}';");
    }
    if (!colNames.includes('is_provisioned')) {
      db.exec("ALTER TABLE dockets ADD COLUMN is_provisioned INTEGER NOT NULL DEFAULT 0;");
    }
    if (!colNames.includes('provisioned_at')) {
      db.exec("ALTER TABLE dockets ADD COLUMN provisioned_at TEXT;");
    }
  } catch (err) {
    console.error('safeAlterDocketTable error:', err);
  }
}

function seedModuleTemplates() {
  const count = (db.prepare('SELECT COUNT(*) as count FROM module_templates').get() as { count: number }).count;
  if (count > 0) return;

  const templates = [
    {
      id: 'projects',
      name: 'Development Projects',
      description: 'Capital projects register, work breakdown milestones, contractor allocations, sub-county ward mapping, risks & issue tracking, and executive approval chains.',
      category: 'core',
      icon: 'Briefcase',
      default_config: JSON.stringify({
        require_site_coordinates: false,
        auto_generate_project_codes: true,
        allow_milestone_progress_tracking: true,
        risk_register_enabled: true
      }),
      supported_features: JSON.stringify(['project_register', 'milestones', 'contractor_management', 'ward_mapping', 'executive_assent']),
      display_order: 1
    },
    {
      id: 'budget_expenditure',
      name: 'Budget and Expenditure',
      description: 'PFM Act compliant vote heads, recurrent vs development estimates, voucher expenditure ledgers, verified commitments, and absorption rate analytics.',
      category: 'compliance',
      icon: 'Coins',
      default_config: JSON.stringify({
        enforce_vote_head_budget_caps: true,
        require_voucher_descriptions: true,
        track_commitments: true
      }),
      supported_features: JSON.stringify(['vote_heads', 'recurrent_development_split', 'expenditure_vouchers', 'absorption_rates', 'audit_compliance']),
      display_order: 2
    },
    {
      id: 'inspections',
      name: 'Field Quality Inspections',
      description: 'Physical on-site technical audits, workmanship assessment scores, snag lists, photo evidence links, remedial recommendations, and contractor rectification logs.',
      category: 'operational',
      icon: 'ClipboardCheck',
      default_config: JSON.stringify({
        rating_scale: '1-5',
        auto_flag_delays_on_failure: true,
        gps_coordinates_optional: true
      }),
      supported_features: JSON.stringify(['technical_audits', 'workmanship_scores', 'snag_registers', 'auto_project_delay_flags']),
      display_order: 3
    },
    {
      id: 'reports_analytics',
      name: 'Reports and Statutory Analytics',
      description: 'Configurable periodic reporting cycles (Monthly, Quarterly, CIDP Annual), statutory reporting fields, County Assembly oversight packs, and CSV exports.',
      category: 'compliance',
      icon: 'BarChart3',
      default_config: JSON.stringify({
        default_frequency: 'Monthly',
        require_cecm_endorsement: true,
        allow_csv_export: true
      }),
      supported_features: JSON.stringify(['cidp_alignment', 'periodic_submissions', 'statutory_oversight', 'csv_exports']),
      display_order: 4
    },
    {
      id: 'service_infrastructure',
      name: 'Service and Infrastructure Register',
      description: 'Directory of devolved county assets and public facilities (water schemes, health centers, markets, road links), operational status, maintenance histories, and GPS mapping.',
      category: 'services',
      icon: 'Building2',
      default_config: JSON.stringify({
        track_maintenance_logs: true,
        condition_grading: ['excellent', 'good', 'fair', 'critical', 'decommissioned']
      }),
      supported_features: JSON.stringify(['asset_registry', 'condition_monitoring', 'maintenance_history', 'facility_mapping']),
      display_order: 5
    },
    {
      id: 'executive_decisions',
      name: 'Executive Decisions & Cabinet Directives',
      description: 'Cabinet policy memos, gubernatorial approvals, emergency intervention warrants, assigned actionable tasks with due dates, and ministerial progress verifications.',
      category: 'core',
      icon: 'FileCheck2',
      default_config: JSON.stringify({
        allow_emergency_warrants: true,
        require_governor_comment_on_decline: true
      }),
      supported_features: JSON.stringify(['cabinet_memos', 'governor_assent', 'assigned_tasks', 'directive_verification']),
      display_order: 6
    },
    {
      id: 'custom_forms',
      name: 'Dynamic Custom Forms Engine',
      description: 'Configurable institutional data collection forms, field-level validation, multi-version schemas, and controlled submissions for specialized docket surveys.',
      category: 'operational',
      icon: 'FormInput',
      default_config: JSON.stringify({
        allow_multi_versioning: true,
        submission_review_workflow: true
      }),
      supported_features: JSON.stringify(['form_builder', 'schema_versioning', 'data_validation', 'submission_review']),
      display_order: 7
    }
  ];

  const insert = db.prepare(`
    INSERT INTO module_templates (id, name, description, category, icon, default_config, supported_features, display_order)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const t of templates) {
    insert.run(t.id, t.name, t.description, t.category, t.icon, t.default_config, t.supported_features, t.display_order);
  }
}

function seedRoles() {
  const roles = [
    {
      key: 'governor',
      title: 'Governor',
      description: 'Chief Executive of Elgeyo-Marakwet County. Full executive authority, assent to dockets, projects, decisions, and overall county oversight.',
      permissions: JSON.stringify([
        'view_governor_dashboard',
        'view_executive_command_centre',
        'manage_dockets',
        'approve_dockets',
        'view_all_projects',
        'approve_projects',
        'view_all_budgets',
        'approve_executive_decisions',
        'view_live_feed',
        'view_reports',
        'view_audit_trail',
        'view_users'
      ]),
      level: 100
    },
    {
      key: 'deputy_governor',
      title: 'Deputy Governor',
      description: 'Deputy Executive of the County. Direct oversight over all county dockets, projects, decisions, and inter-departmental coordination.',
      permissions: JSON.stringify([
        'view_executive_command_centre',
        'view_all_projects',
        'view_all_budgets',
        'review_executive_decisions',
        'view_live_feed',
        'view_reports',
        'view_dockets'
      ]),
      level: 90
    },
    {
      key: 'cecm',
      title: 'County Executive Committee Member (CECM)',
      description: 'Ministerial head of an assigned County Docket. Exercises policy leadership, executive approval, and departmental user registration within their docket.',
      permissions: JSON.stringify([
        'view_docket_workspace',
        'manage_docket_projects',
        'endorse_projects',
        'view_docket_budget',
        'request_executive_decisions',
        'view_live_feed',
        'view_docket_reports',
        'manage_departmental_users'
      ]),
      level: 80
    },
    {
      key: 'chief_officer',
      title: 'Chief Officer',
      description: 'Authorized Accounting Officer for the docket. Oversees project procurement, departmental expenditure, and operational delivery.',
      permissions: JSON.stringify([
        'view_docket_workspace',
        'create_projects',
        'manage_docket_projects',
        'concur_projects',
        'manage_budget_lines',
        'view_live_feed',
        'view_docket_reports'
      ]),
      level: 70
    },
    {
      key: 'docket_admin',
      title: 'Docket Administrator',
      description: 'Operational coordinator for a specific docket. Configures departmental indicators, modules, and administrative workflows.',
      permissions: JSON.stringify([
        'view_docket_workspace',
        'create_projects',
        'update_projects',
        'schedule_inspections',
        'view_docket_reports'
      ]),
      level: 60
    },
    {
      key: 'dept_officer',
      title: 'Departmental Officer',
      description: 'Technical officer executing department projects, updating milestones, and preparing departmental documentation.',
      permissions: JSON.stringify([
        'view_department_projects',
        'update_milestones',
        'submit_project_reports'
      ]),
      level: 50
    },
    {
      key: 'project_manager',
      title: 'Project Manager',
      description: 'Leads project execution on the ground, contractors management, work breakdown structures, and milestone verifications.',
      permissions: JSON.stringify([
        'create_projects',
        'manage_assigned_projects',
        'update_milestones',
        'request_inspections',
        'log_project_issues'
      ]),
      level: 50
    },
    {
      key: 'sub_county_officer',
      title: 'Sub-County Officer / Administrator',
      description: 'Coordinates devolved county functions, civic infrastructure, and project verifications at the Sub-County level.',
      permissions: JSON.stringify([
        'view_department_projects',
        'update_milestones',
        'submit_project_reports',
        'view_inspections'
      ]),
      level: 48
    },
    {
      key: 'ward_officer',
      title: 'Ward Officer / Administrator',
      description: 'Ground-level operational focal point representing the docket at the Ward administrative level.',
      permissions: JSON.stringify([
        'view_department_projects',
        'update_milestones',
        'submit_project_reports'
      ]),
      level: 45
    },
    {
      key: 'finance_officer',
      title: 'Finance Officer',
      description: 'Manages County vote heads, budget allocations, expenditure reconciliations, payroll verification, ghost worker prevention, and exchequer requisitions.',
      permissions: JSON.stringify([
        'view_all_budgets',
        'manage_vote_heads',
        'record_expenditure',
        'view_financial_reports',
        'view_projects_financials',
        'manage_payroll_reconciliation',
        'view_payroll_integrity',
        'investigate_ghost_workers',
        'reconcile_revenues'
      ]),
      level: 55
    },
    {
      key: 'field_inspector',
      title: 'Field Inspector',
      description: 'Conducts physical on-site inspections in sub-counties and wards, records geo-tagged snag lists and workmanship ratings.',
      permissions: JSON.stringify([
        'view_assigned_projects',
        'create_inspections',
        'upload_field_evidence',
        'flag_delays'
      ]),
      level: 45
    },
    {
      key: 'field_officer',
      title: 'Field Officer',
      description: 'Departmental field officer restricted to assigned projects, GPS coordinate capture, photo uploads, and progress reporting.',
      permissions: JSON.stringify([
        'view_assigned_projects',
        'upload_field_evidence',
        'update_assigned_project_progress',
        'geolocate_assigned_projects',
        'create_inspections'
      ]),
      level: 45
    },
    {
      key: 'engineer',
      title: 'Departmental Engineer',
      description: 'Technical engineer supervising assigned departmental projects, capturing GPS alignments, site progress, and inspection sign-offs.',
      permissions: JSON.stringify([
        'view_assigned_projects',
        'upload_field_evidence',
        'update_assigned_project_progress',
        'geolocate_assigned_projects',
        'create_inspections',
        'update_milestones'
      ]),
      level: 50
    },
    {
      key: 'auditor',
      title: 'Auditor / Read-Only Reviewer',
      description: 'Internal auditor, County Assembly liaison, or oversight reviewer. Read-only access to records, financial books, and audit trails.',
      permissions: JSON.stringify([
        'view_all_projects',
        'view_all_budgets',
        'view_reports',
        'view_audit_trail',
        'view_inspections'
      ]),
      level: 40
    },
    {
      key: 'sys_admin',
      title: 'System Administrator (ICT Provisioning Authority)',
      description: 'Technical platform administrator. Manages CECM provisioning, system security, database settings, and audit logs. No executive governor powers.',
      permissions: JSON.stringify([
        'manage_users',
        'provision_cecms',
        'manage_system_settings',
        'view_audit_trail',
        'manage_technical_configs'
      ]),
      level: 65
    },
    {
      key: 'employee',
      title: 'County Employee (Self-Service)',
      description: 'County public service employee accessing personal employee self-service portal, leave requests, and official HR requests.',
      permissions: JSON.stringify([
        'view_own_employee_profile',
        'submit_leave_application',
        'submit_hr_request',
        'view_own_requests'
      ]),
      level: 20
    }
  ];

  const insert = db.prepare(`
    INSERT OR REPLACE INTO roles (role_key, display_title, description, permissions, hierarchy_level)
    VALUES (?, ?, ?, ?, ?)
  `);

  for (const r of roles) {
    insert.run(r.key, r.title, r.description, r.permissions, r.level);
  }

  // Ensure system provisioner user exists for automated background provisioning jobs
  const systemUser = db.prepare("SELECT id FROM users WHERE id = 'system-provisioner'").get();
  if (!systemUser) {
    db.prepare(`
      INSERT INTO users (id, national_id_or_payroll, full_name, email, role, designation, password_hash, salt, is_active)
      VALUES ('system-provisioner', 'SYS/PROV/001', 'EMC System Provisioner', 'system@elgeyomarakwet.go.ke', 'sys_admin', 'System Automated Engine', 'none', 'none', 1)
    `).run();
  }
}

function seedInitialDockets() {
  const countStmt = db.prepare('SELECT COUNT(*) as count FROM dockets');
  const result = countStmt.get() as { count: number };
  if (result.count > 0) return;

  // The 10 official dockets of Elgeyo-Marakwet County Government
  const initialDockets = [
    {
      id: 'water-environment',
      name: 'Water, Environment & Climate Change',
      abbreviation: 'WECC',
      description: 'Sustainable water resources, environmental conservation, reforestation of the Cherang’any Water Tower, and climate change resilience in Elgeyo-Marakwet County.',
      departments: JSON.stringify([
        { id: 'dept-water', name: 'Water Resources & Rural Water Supplies', code: 'WR' },
        { id: 'dept-env', name: 'Environment, Forestry & Natural Resources', code: 'EF' },
        { id: 'dept-climate', name: 'Climate Change Coordination Unit', code: 'CCCU' }
      ]),
      operational_modules: JSON.stringify(['projects', 'water_points_gis', 'inspections', 'budgets', 'climate_action']),
      project_categories: JSON.stringify(['Gravity Water Pipelines', 'Boreholes & Pumping Systems', 'Water Pans & Dams', 'Afforestation & Hillside Conservation', 'Spring Protection']),
      performance_indicators: JSON.stringify([
        { name: 'Households with Potable Water Access', target: '78,000 households', frequency: 'Annual' },
        { name: 'Water Schemes Operationalized', target: '45 functional schemes', frequency: 'Quarterly' },
        { name: 'Tree Cover Percentage in Cherangany Catchment', target: '38.5%', frequency: 'Annual' }
      ]),
      status: 'active'
    },
    {
      id: 'health-services',
      name: 'Health Services',
      abbreviation: 'HEALTH',
      description: 'Comprehensive promotive, preventive, curative, and rehabilitative health care across all four sub-counties, including Iten County Referral Hospital.',
      departments: JSON.stringify([
        { id: 'dept-med', name: 'Medical Services & County Referral Hospital', code: 'MS' },
        { id: 'dept-public-health', name: 'Public Health, Sanitation & Primary Healthcare', code: 'PH' },
        { id: 'dept-pharm', name: 'Health Products & Medical Supplies Management', code: 'HPMS' }
      ]),
      operational_modules: JSON.stringify(['projects', 'facility_mapping', 'inspections', 'budgets', 'drug_supplies']),
      project_categories: JSON.stringify(['Hospital Maternity Theatres', 'Sub-County Hospital Upgrades', 'Dispensary Infrastructure', 'Medical Equipment Modernization', 'Staff Housing']),
      performance_indicators: JSON.stringify([
        { name: 'Skilled Birth Deliveries', target: '92%', frequency: 'Quarterly' },
        { name: 'Immunization Coverage (Fully Immunized Children)', target: '95%', frequency: 'Quarterly' },
        { name: 'Health Facility Tracer Drug Availability', target: '98%', frequency: 'Monthly' }
      ]),
      status: 'active'
    },
    {
      id: 'finance-planning',
      name: 'Finance & Economic Planning',
      abbreviation: 'FEP',
      description: 'Prudent public financial management, county revenue mobilization, fiscal policy, medium term expenditure frameworks (MTEF), and County Integrated Development Plan (CIDP).',
      departments: JSON.stringify([
        { id: 'dept-budget', name: 'Budget & Economic Planning', code: 'BEP' },
        { id: 'dept-revenue', name: 'Own Source Revenue Mobilization', code: 'OSRM' },
        { id: 'dept-accounting', name: 'Financial Accounting & Treasury Services', code: 'FATS' },
        { id: 'dept-procurement', name: 'Supply Chain Management & Procurement', code: 'SCMP' }
      ]),
      operational_modules: JSON.stringify(['budgets', 'revenue_tracking', 'expenditure_ledger', 'procurement_register', 'cidp_alignment']),
      project_categories: JSON.stringify(['Revenue Automation Systems', 'Treasury Infrastructure', 'Sub-County Revenue Stations', 'Internal Audit Compliance']),
      performance_indicators: JSON.stringify([
        { name: 'Own-Source Revenue Collection Target', target: 'KES 450 Million', frequency: 'Monthly' },
        { name: 'Development Budget Absorption Rate', target: '85%', frequency: 'Quarterly' },
        { name: 'Audit Query Clearance Rate', target: '100%', frequency: 'Quarterly' }
      ]),
      status: 'active'
    },
    {
      id: 'agriculture-livestock',
      name: 'Agriculture, Livestock, Fisheries & Irrigation',
      abbreviation: 'ALFI',
      description: 'Enhancing food security, high-value agricultural value chains (potatoes, pyrethrum, coffee, tea, macadamia), dairy breeding, and Kerio Valley irrigation.',
      departments: JSON.stringify([
        { id: 'dept-agric', name: 'Crop Development & Agribusiness', code: 'CDA' },
        { id: 'dept-livestock', name: 'Livestock Production & Dairy Value Chain', code: 'LP' },
        { id: 'dept-vet', name: 'Veterinary Services & Disease Control', code: 'VS' },
        { id: 'dept-irrigation', name: 'Irrigation & Smallholder Schemes', code: 'IS' }
      ]),
      operational_modules: JSON.stringify(['projects', 'irrigation_schemes', 'subsidized_inputs', 'budgets', 'inspections']),
      project_categories: JSON.stringify(['Kerio Valley Irrigation Furrows', 'Cold Storage & Aggregation Centers', 'Milk Coolers & Processing', 'Artificial Insemination Hubs', 'Coffee/Tea Processing Support']),
      performance_indicators: JSON.stringify([
        { name: 'Acres under Irrigation along Kerio Valley', target: '12,500 Acres', frequency: 'Bi-Annual' },
        { name: 'Average Daily Milk Production per Cow', target: '14 Litres', frequency: 'Monthly' },
        { name: 'Smallholder Farmers Reached with Certified Seeds', target: '40,000 Farmers', frequency: 'Seasonal' }
      ]),
      status: 'active'
    },
    {
      id: 'roads-public-works',
      name: 'Roads, Public Works & Transport',
      abbreviation: 'RPWT',
      description: 'Opening, grading, gravelling, and tarmacking county road networks across escarpment terrains, pedestrian footbridges, drainage structures, and mechanical transport services.',
      departments: JSON.stringify([
        { id: 'dept-roads', name: 'County Roads Engineering & Maintenance', code: 'CREM' },
        { id: 'dept-works', name: 'Public Works & Structural Designs', code: 'PWSD' },
        { id: 'dept-transport', name: 'Transport Safety & Mechanical Plant Unit', code: 'TSMP' }
      ]),
      operational_modules: JSON.stringify(['projects', 'road_gis_mapping', 'inspections', 'budgets', 'plant_machinery']),
      project_categories: JSON.stringify(['Escarpment Cut-off Roads', 'Dozer Opening & Grading', 'Culvert & Box Bridge Construction', 'Footbridges & River Crossings', 'Township Paving & Street Lighting']),
      performance_indicators: JSON.stringify([
        { name: 'Kilometers of Road Graded and Gravelled', target: '650 Km', frequency: 'Quarterly' },
        { name: 'Escarpment Road Passability Index', target: '92%', frequency: 'Monthly' },
        { name: 'Footbridges Completed in High Altitude Wards', target: '18 Bridges', frequency: 'Annual' }
      ]),
      status: 'active'
    },
    {
      id: 'sports-youth-culture',
      name: 'Sports, Youth Affairs, Culture, Children & Social Services',
      abbreviation: 'SYAC',
      description: 'Capital of Champions development, athletics high-altitude training facilities, talent development academies, youth empowerment, and cultural heritage.',
      departments: JSON.stringify([
        { id: 'dept-sports', name: 'Sports Development & High Altitude Facilities', code: 'SD' },
        { id: 'dept-youth', name: 'Youth Affairs & Empowerment', code: 'YA' },
        { id: 'dept-culture', name: 'Culture, Heritage & Social Protection', code: 'CHSP' }
      ]),
      operational_modules: JSON.stringify(['projects', 'stadium_facilities', 'youth_funds', 'budgets', 'inspections']),
      project_categories: JSON.stringify(['Kamariny Stadium Rehabilitation', 'High Altitude Training Camps', 'Youth Innovation Hubs', 'Cultural Centers & Archive']),
      performance_indicators: JSON.stringify([
        { name: 'Elite & Junior Athletes Supported in County Camps', target: '1,200 Athletes', frequency: 'Quarterly' },
        { name: 'Youth Groups Funded via Enterprise Grants', target: '250 Groups', frequency: 'Bi-Annual' }
      ]),
      status: 'active'
    },
    {
      id: 'public-service-ict',
      name: 'Public Service, Devolution, Administration & ICT',
      abbreviation: 'PSDA',
      description: 'Human resource management, county administrative offices, ward administrators, citizen service delivery centers, and digital transformation ICT infrastructure.',
      departments: JSON.stringify([
        { id: 'dept-admin', name: 'County Administration & Ward Coordination', code: 'CAWC' },
        { id: 'dept-hrm', name: 'Human Resource Management & Development', code: 'HRM' },
        { id: 'dept-ict', name: 'Information Communication Technology & Digital Economy', code: 'ICT' }
      ]),
      operational_modules: JSON.stringify(['staff_registry', 'ward_admin_reports', 'ict_infrastructure', 'budgets', 'service_charter']),
      project_categories: JSON.stringify(['Ward Administrator Offices', 'County Fiber Connectivity & Digitization', 'Sub-County Citizen Huduma Centers', 'Biometric Staff Attendance']),
      performance_indicators: JSON.stringify([
        { name: 'Ward Offices Operationalized with Digital Services', target: '20 Wards', frequency: 'Bi-Annual' },
        { name: 'Staff Performance Appraisals Completed on Time', target: '100%', frequency: 'Annual' }
      ]),
      status: 'active'
    },
    {
      id: 'education-training',
      name: 'Education and Technical Training',
      abbreviation: 'ETT',
      description: 'Early Childhood Development Education (ECDE) centers, vocational training centers (VTCs), county bursaries and scholarship administration.',
      departments: JSON.stringify([
        { id: 'dept-ecde', name: 'Early Childhood Development Education', code: 'ECDE' },
        { id: 'dept-vtc', name: 'Vocational Training & Polytechs', code: 'VTC' },
        { id: 'dept-bursary', name: 'County Bursaries & Scholarships Directorate', code: 'CBS' }
      ]),
      operational_modules: JSON.stringify(['projects', 'ecde_registry', 'vtc_centers', 'bursary_disbursement', 'budgets']),
      project_categories: JSON.stringify(['Model ECDE Classrooms & Playgrounds', 'VTC Workshops & Tooling', 'Sanitation Facilities in ECDEs', 'Feeding Scheme Logistics']),
      performance_indicators: JSON.stringify([
        { name: 'ECDE Enrolment Rate Across County', target: '42,000 Pupils', frequency: 'Termly' },
        { name: 'VTC Trainees Graduating with NITA Certification', target: '3,500 Youth', frequency: 'Annual' },
        { name: 'Needy Students Benefitting from Bursaries', target: '22,000 Students', frequency: 'Annual' }
      ]),
      status: 'active'
    },
    {
      id: 'cooperatives-trade',
      name: 'Co-operatives, Trade, Industrialization, Tourism & Wildlife',
      abbreviation: 'CTITW',
      description: 'Strengthening cooperative societies, modern market infrastructure, trade enterprise loans, tourism development along the Kerio Valley escarpment.',
      departments: JSON.stringify([
        { id: 'dept-trade', name: 'Trade, Enterprise Development & Weights', code: 'TED' },
        { id: 'dept-coop', name: 'Cooperative Development & Audits', code: 'CDA' },
        { id: 'dept-tourism', name: 'Tourism Promotion, Escarpment Viewpoints & Wildlife', code: 'TPEW' }
      ]),
      operational_modules: JSON.stringify(['projects', 'market_stalls', 'coop_societies', 'tourism_sites', 'budgets']),
      project_categories: JSON.stringify(['Modern Retail Markets & Sheds', 'Escarpment Viewpoint Eco-Lodges', 'Cooperative Revolving Fund', 'Weighing & Verification Stations']),
      performance_indicators: JSON.stringify([
        { name: 'Active Cooperative Societies Registered & Compliant', target: '180 Cooperatives', frequency: 'Quarterly' },
        { name: 'Traders Accommodated in Modern Covered Markets', target: '4,500 Traders', frequency: 'Annual' }
      ]),
      status: 'active'
    },
    {
      id: 'lands-housing-urban',
      name: 'Lands, Physical Planning, Housing & Urban Development',
      abbreviation: 'LPPHUD',
      description: 'Iten Municipality administration, urban spatial master plans, public land surveying, affordable housing, and development control.',
      departments: JSON.stringify([
        { id: 'dept-planning', name: 'Physical Planning & Spatial GIS', code: 'PPSG' },
        { id: 'dept-survey', name: 'Land Surveying, Adjudication & Mapping', code: 'LSAM' },
        { id: 'dept-urban', name: 'Iten Municipality & Urban Management', code: 'IMUM' },
        { id: 'dept-housing', name: 'Housing & Estate Management', code: 'HEM' }
      ]),
      operational_modules: JSON.stringify(['projects', 'urban_masterplan', 'land_records_gis', 'budgets', 'development_permits']),
      project_categories: JSON.stringify(['Iten Municipality Urban Roads & Stormwater', 'Public Land Titling & Boundary Pegging', 'County Staff Housing Rehabilitation', 'Market Spatial Plans']),
      performance_indicators: JSON.stringify([
        { name: 'Public Utility Land Parcels Titled to County', target: '120 Parcels', frequency: 'Annual' },
        { name: 'Iten Municipality Solid Waste Collection Rate', target: '88%', frequency: 'Monthly' }
      ]),
      status: 'active'
    }
  ];

  const insertDocket = db.prepare(`
    INSERT INTO dockets (
      id, name, abbreviation, description, departments, operational_modules,
      project_categories, performance_indicators, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const d of initialDockets) {
    insertDocket.run(
      d.id,
      d.name,
      d.abbreviation,
      d.description,
      d.departments,
      d.operational_modules,
      d.project_categories,
      d.performance_indicators,
      d.status
    );
  }
}
