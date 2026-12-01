import crypto from 'node:crypto';
import { getDb } from '../db';
import { logAudit, isDocketIsolatedUser, type UserSession } from '../auth';
import { CountyEventService } from './CountyEventService';

export interface ElectronicDocumentRecord {
  id: string;
  doc_number: string;
  title: string;
  doc_type: 'cabinet_memo' | 'policy_brief' | 'engineering_design' | 'contract_agreement' | 'inspection_certificate' | 'circular' | 'audit_response';
  docket_id: string | null;
  docket_name?: string;
  classification: 'public' | 'internal' | 'confidential' | 'restricted';
  version: number;
  checksum: string;
  file_url: string;
  summary: string;
  related_project_id: string | null;
  approval_stage: 'draft' | 'co_review' | 'cecm_endorsement' | 'executive_assent' | 'approved' | 'rejected' | 'archived';
  current_approver_role: string | null;
  uploaded_by_id: string;
  uploaded_by_name: string;
  created_at: string;
  updated_at: string;
  retention_category?: string;
  retention_years?: number;
  retention_until?: string | null;
  archive_box_ref?: string | null;
  archived_at?: string | null;
  archived_by?: string | null;
  legal_hold?: number;
  disposition_status?: string;
}

export interface DigitalCorrespondenceRecord {
  id: string;
  ref_number: string;
  direction: 'incoming' | 'outgoing' | 'internal_memo';
  subject: string;
  body_summary: string;
  sender_name: string;
  sender_office: string;
  recipient_docket_id: string | null;
  recipient_docket_name?: string;
  recipient_role: string | null;
  priority: 'routine' | 'urgent' | 'immediate';
  due_date: string | null;
  status: 'received' | 'routed' | 'action_in_progress' | 'responded' | 'closed' | 'overdue';
  action_officer_name: string | null;
  response_notes: string | null;
  linked_document_id: string | null;
  created_by_id: string;
  created_by_name: string;
  created_at: string;
  updated_at: string;
}

export interface ProcurementWorkflowRecord {
  id: string;
  tender_number: string;
  title: string;
  docket_id: string;
  docket_name?: string;
  project_id: string | null;
  procurement_method: 'open_tender' | 'restricted_tender' | 'rfq' | 'direct_procurement' | 'framework';
  estimated_cost: number;
  awarded_amount: number | null;
  vendor_name: string | null;
  vendor_pin: string | null;
  stage: 'requisition' | 'tender_advertised' | 'evaluation' | 'award_recommendation' | 'award_approved' | 'contract_signed' | 'rejected';
  approval_status: 'pending' | 'approved' | 'rejected';
  closing_date: string | null;
  initiated_by_id: string;
  initiated_by_name: string;
  created_at: string;
  updated_at: string;
}

export class DigitalWorkflowService {
  public static initWorkflowDatabase(): void {
    const db = getDb();
    db.exec(`
      CREATE TABLE IF NOT EXISTS electronic_documents (
        id TEXT PRIMARY KEY,
        doc_number TEXT UNIQUE NOT NULL,
        title TEXT NOT NULL,
        doc_type TEXT NOT NULL,
        docket_id TEXT,
        classification TEXT NOT NULL DEFAULT 'internal',
        version INTEGER NOT NULL DEFAULT 1,
        checksum TEXT NOT NULL,
        file_url TEXT NOT NULL,
        summary TEXT NOT NULL,
        related_project_id TEXT,
        approval_stage TEXT NOT NULL DEFAULT 'draft',
        current_approver_role TEXT,
        uploaded_by_id TEXT NOT NULL,
        uploaded_by_name TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE INDEX IF NOT EXISTS idx_edocs_docket ON electronic_documents(docket_id);
      CREATE INDEX IF NOT EXISTS idx_edocs_stage ON electronic_documents(approval_stage);

      CREATE TABLE IF NOT EXISTS digital_correspondence (
        id TEXT PRIMARY KEY,
        ref_number TEXT UNIQUE NOT NULL,
        direction TEXT NOT NULL DEFAULT 'internal_memo',
        subject TEXT NOT NULL,
        body_summary TEXT NOT NULL,
        sender_name TEXT NOT NULL,
        sender_office TEXT NOT NULL,
        recipient_docket_id TEXT,
        recipient_role TEXT,
        priority TEXT NOT NULL DEFAULT 'routine',
        due_date TEXT,
        status TEXT NOT NULL DEFAULT 'routed',
        action_officer_name TEXT,
        response_notes TEXT,
        linked_document_id TEXT,
        created_by_id TEXT NOT NULL,
        created_by_name TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE INDEX IF NOT EXISTS idx_corr_docket ON digital_correspondence(recipient_docket_id);
      CREATE INDEX IF NOT EXISTS idx_corr_status ON digital_correspondence(status);

      CREATE TABLE IF NOT EXISTS procurement_workflows (
        id TEXT PRIMARY KEY,
        tender_number TEXT UNIQUE NOT NULL,
        title TEXT NOT NULL,
        docket_id TEXT NOT NULL,
        project_id TEXT,
        procurement_method TEXT NOT NULL DEFAULT 'open_tender',
        estimated_cost REAL NOT NULL DEFAULT 0,
        awarded_amount REAL,
        vendor_name TEXT,
        vendor_pin TEXT,
        stage TEXT NOT NULL DEFAULT 'requisition',
        approval_status TEXT NOT NULL DEFAULT 'pending',
        closing_date TEXT,
        initiated_by_id TEXT NOT NULL,
        initiated_by_name TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE INDEX IF NOT EXISTS idx_proc_wf_docket ON procurement_workflows(docket_id);
      CREATE INDEX IF NOT EXISTS idx_proc_wf_stage ON procurement_workflows(stage);

      CREATE TABLE IF NOT EXISTS workflow_approval_steps (
        id TEXT PRIMARY KEY,
        entity_type TEXT NOT NULL,
        entity_id TEXT NOT NULL,
        entity_ref TEXT NOT NULL,
        stage_name TEXT NOT NULL,
        decision TEXT NOT NULL,
        actor_id TEXT NOT NULL,
        actor_name TEXT NOT NULL,
        actor_role TEXT NOT NULL,
        comments TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE INDEX IF NOT EXISTS idx_wf_steps_entity ON workflow_approval_steps(entity_type, entity_id);
    `);

    // Safe ERMS Retention & Archival column migrations
    try {
      const edCols = (db.prepare('PRAGMA table_info(electronic_documents)').all() as any[]).map(c => c.name);
      const docMigrations: Array<[string, string]> = [
        ['retention_category', "TEXT NOT NULL DEFAULT 'Statutory Governance Record'"],
        ['retention_years', 'INTEGER NOT NULL DEFAULT 7'],
        ['retention_until', 'TEXT'],
        ['archive_box_ref', 'TEXT'],
        ['archived_at', 'TEXT'],
        ['archived_by', 'TEXT'],
        ['legal_hold', 'INTEGER NOT NULL DEFAULT 0'],
        ['disposition_status', "TEXT NOT NULL DEFAULT 'active'"],
      ];
      for (const [col, def] of docMigrations) {
        if (!edCols.includes(col)) db.exec(`ALTER TABLE electronic_documents ADD COLUMN ${col} ${def};`);
      }

      const corrCols = (db.prepare('PRAGMA table_info(digital_correspondence)').all() as any[]).map(c => c.name);
      const corrMigrations: Array<[string, string]> = [
        ['classification', "TEXT NOT NULL DEFAULT 'internal'"],
        ['retention_years', 'INTEGER NOT NULL DEFAULT 7'],
        ['archive_box_ref', 'TEXT'],
        ['legal_hold', 'INTEGER NOT NULL DEFAULT 0'],
      ];
      for (const [col, def] of corrMigrations) {
        if (!corrCols.includes(col)) db.exec(`ALTER TABLE digital_correspondence ADD COLUMN ${col} ${def};`);
      }
    } catch {}
  }

  private static scopeDocketClause(user: UserSession, columnName: string, requestedDocket?: string): { clause: string; params: any[] } {
    if (isDocketIsolatedUser(user) && user.docket_id) {
      return { clause: ` AND (${columnName} = ? OR ${columnName} IS NULL)`, params: [user.docket_id] };
    }
    if (requestedDocket && requestedDocket !== 'all') {
      return { clause: ` AND ${columnName} = ?`, params: [requestedDocket] };
    }
    return { clause: '', params: [] };
  }

  public static getSummary(user: UserSession) {
    const db = getDb();
    const isCecmScoped = isDocketIsolatedUser(user) && user.docket_id;
    const docketFilter = isCecmScoped ? ' WHERE (docket_id = ? OR docket_id IS NULL)' : '';
    const docketParams = isCecmScoped ? [user.docket_id] : [];

    const totalDocs = (db.prepare(`SELECT COUNT(*) as c FROM electronic_documents${docketFilter}`).get(...docketParams) as any).c;
    const pendingDocs = (db.prepare(`SELECT COUNT(*) as c FROM electronic_documents${docketFilter ? docketFilter + ' AND' : ' WHERE'} approval_stage NOT IN ('approved', 'rejected', 'archived')`).get(...docketParams) as any).c;

    const corrFilter = isCecmScoped ? ' WHERE (recipient_docket_id = ? OR recipient_docket_id IS NULL)' : '';
    const totalCorrespondence = (db.prepare(`SELECT COUNT(*) as c FROM digital_correspondence${corrFilter}`).get(...docketParams) as any).c;
    const overdueCorrespondence = (db.prepare(`SELECT COUNT(*) as c FROM digital_correspondence${corrFilter ? corrFilter + ' AND' : ' WHERE'} status NOT IN ('responded', 'closed') AND due_date IS NOT NULL AND due_date < date('now')`).get(...docketParams) as any).c;

    const procFilter = isCecmScoped ? ' WHERE docket_id = ?' : '';
    const totalProcurement = (db.prepare(`SELECT COUNT(*) as c FROM procurement_workflows${procFilter}`).get(...docketParams) as any).c;
    const activeProcurement = (db.prepare(`SELECT COUNT(*) as c FROM procurement_workflows${procFilter ? procFilter + ' AND' : ' WHERE'} stage NOT IN ('contract_signed', 'rejected')`).get(...docketParams) as any).c;

    return {
      totalDocs,
      pendingDocs,
      totalCorrespondence,
      overdueCorrespondence,
      totalProcurement,
      activeProcurement,
    };
  }

  public static listDocuments(user: UserSession, filters?: { docketId?: string; stage?: string; docType?: string }): ElectronicDocumentRecord[] {
    const db = getDb();
    let sql = `
      SELECT ed.*, d.name as docket_name
      FROM electronic_documents ed
      LEFT JOIN dockets d ON ed.docket_id = d.id
      WHERE 1=1
    `;
    const params: any[] = [];
    const scope = DigitalWorkflowService.scopeDocketClause(user, 'ed.docket_id', filters?.docketId);
    sql += scope.clause;
    params.push(...scope.params);

    if (filters?.stage && filters.stage !== 'all') {
      sql += ` AND ed.approval_stage = ?`;
      params.push(filters.stage);
    }
    if (filters?.docType && filters.docType !== 'all') {
      sql += ` AND ed.doc_type = ?`;
      params.push(filters.docType);
    }

    // Confidentiality gate
    if (!['governor', 'deputy_governor', 'sys_admin', 'auditor'].includes(user.role)) {
      sql += ` AND (ed.classification != 'restricted' OR ed.uploaded_by_id = ?)`;
      params.push(user.id);
    }

    sql += ` ORDER BY ed.created_at DESC`;
    return db.prepare(sql).all(...params) as unknown as ElectronicDocumentRecord[];
  }

  public static createDocument(data: any, user: UserSession): ElectronicDocumentRecord {
    const db = getDb();
    const id = crypto.randomUUID();
    const year = new Date().getFullYear();
    const docNum = `EMC/DOC/${year}/${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const docketId = isDocketIsolatedUser(user) && user.docket_id ? user.docket_id : (data.docket_id || null);
    const checksum = crypto.createHash('sha256').update(`${data.title}|${data.file_url || ''}|${Date.now()}`).digest('hex').slice(0, 16);
    const initialStage = data.submit_for_approval ? 'co_review' : 'draft';
    const nextApprover = data.submit_for_approval ? 'chief_officer' : null;

    const retYears = Number(data.retention_years) || 7;
    const retUntilDate = new Date();
    retUntilDate.setFullYear(retUntilDate.getFullYear() + retYears);
    const retUntil = retUntilDate.toISOString().split('T')[0];

    db.prepare(`
      INSERT INTO electronic_documents (
        id, doc_number, title, doc_type, docket_id, classification, version, checksum,
        file_url, summary, related_project_id, approval_stage, current_approver_role,
        uploaded_by_id, uploaded_by_name, retention_category, retention_years, retention_until,
        archive_box_ref, legal_hold
      ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      docNum,
      data.title.trim(),
      data.doc_type || 'cabinet_memo',
      docketId,
      data.classification || 'internal',
      checksum,
      data.file_url || `r2://emc360-docs/${docNum.replace(/\//g, '-')}.pdf`,
      data.summary.trim(),
      data.related_project_id || null,
      initialStage,
      nextApprover,
      user.id,
      user.full_name,
      data.retention_category || 'Statutory Governance Record',
      retYears,
      retUntil,
      data.archive_box_ref || null,
      data.legal_hold ? 1 : 0
    );

    DigitalWorkflowService.recordApprovalStep({
      entityType: 'electronic_document',
      entityId: id,
      entityRef: docNum,
      stageName: initialStage,
      decision: data.submit_for_approval ? 'submitted' : 'created',
      actor: user,
      comments: data.submit_for_approval ? 'Document registered and routed for Chief Officer review.' : 'Draft electronic document archived in registry.',
    });

    logAudit({
      userId: user.id,
      userName: user.full_name,
      userRole: user.role,
      action: 'ELECTRONIC_DOCUMENT_CREATED',
      resourceType: 'ELECTRONIC_DOCUMENT',
      resourceId: id,
      details: { docNum, title: data.title, stage: initialStage },
    });

    return db.prepare('SELECT ed.*, d.name as docket_name FROM electronic_documents ed LEFT JOIN dockets d ON ed.docket_id = d.id WHERE ed.id = ?').get(id) as unknown as ElectronicDocumentRecord;
  }

  public static routeDocument(id: string, action: 'advance' | 'approve' | 'reject' | 'archive', comments: string, user: UserSession): ElectronicDocumentRecord {
    const db = getDb();
    const doc = db.prepare('SELECT * FROM electronic_documents WHERE id = ?').get(id) as any;
    if (!doc) throw new Error('Electronic document not found.');

    if (isDocketIsolatedUser(user) && user.docket_id && doc.docket_id && doc.docket_id !== user.docket_id) {
      throw new Error('Cross-docket document routing denied.');
    }

    if ((action === 'approve' || action === 'advance') && doc.uploaded_by_id === user.id && user.role !== 'governor' && user.role !== 'sys_admin') {
      throw new Error('Segregation of duties violation: Document author cannot approve their own submission.');
    }

    const transitions: Record<string, { stage: string; role: string | null }> = {
      draft: { stage: 'co_review', role: 'chief_officer' },
      co_review: { stage: 'cecm_endorsement', role: 'cecm' },
      cecm_endorsement: { stage: 'executive_assent', role: 'governor' },
      executive_assent: { stage: 'approved', role: null },
    };

    let nextStage = doc.approval_stage;
    let nextRole: string | null = doc.current_approver_role;

    if (action === 'reject') {
      nextStage = 'rejected';
      nextRole = null;
    } else if (action === 'archive') {
      if (doc.legal_hold === 1) {
        throw new Error('Legal Hold Active: Record cannot be archived or disposed while legal hold is active.');
      }
      nextStage = 'archived';
      nextRole = null;
    } else if (action === 'approve') {
      if (!['governor', 'deputy_governor', 'cecm', 'chief_officer', 'sys_admin'].includes(user.role)) {
        throw new Error('Insufficient authority to grant final document approval.');
      }
      nextStage = 'approved';
      nextRole = null;
    } else {
      const next = transitions[doc.approval_stage] || { stage: 'approved', role: null };
      nextStage = next.stage;
      nextRole = next.role;
    }

    db.prepare(`
      UPDATE electronic_documents
      SET approval_stage = ?,
          current_approver_role = ?,
          archived_at = CASE WHEN ? = 'archived' THEN datetime('now') ELSE archived_at END,
          archived_by = CASE WHEN ? = 'archived' THEN ? ELSE archived_by END,
          updated_at = datetime('now')
      WHERE id = ?
    `).run(nextStage, nextRole, nextStage, nextStage, user.full_name, id);

    DigitalWorkflowService.recordApprovalStep({
      entityType: 'electronic_document',
      entityId: id,
      entityRef: doc.doc_number,
      stageName: nextStage,
      decision: action,
      actor: user,
      comments: comments || `Transitioned from ${doc.approval_stage} to ${nextStage}`,
    });

    CountyEventService.recordEvent({
      eventType: 'document_routed',
      actingUser: { id: user.id, fullName: user.full_name, role: user.role },
      docketId: doc.docket_id,
      relatedRecordId: id,
      relatedRecordType: 'electronic_document',
      summary: `Electronic document ${doc.doc_number} (${doc.title}) moved to stage: ${nextStage.replace('_', ' ')}.`,
      previousStatus: doc.approval_stage,
      newStatus: nextStage,
      severity: action === 'reject' ? 'warning' : 'info',
      visibility: 'county_wide',
    });

    logAudit({
      userId: user.id,
      userName: user.full_name,
      userRole: user.role,
      action: 'ELECTRONIC_DOCUMENT_ROUTED',
      resourceType: 'ELECTRONIC_DOCUMENT',
      resourceId: id,
      details: { from: doc.approval_stage, to: nextStage, action, comments },
    });

    return db.prepare('SELECT ed.*, d.name as docket_name FROM electronic_documents ed LEFT JOIN dockets d ON ed.docket_id = d.id WHERE ed.id = ?').get(id) as unknown as ElectronicDocumentRecord;
  }

  public static listCorrespondence(user: UserSession, filters?: { docketId?: string; status?: string }): DigitalCorrespondenceRecord[] {
    const db = getDb();
    let sql = `
      SELECT c.*, d.name as recipient_docket_name
      FROM digital_correspondence c
      LEFT JOIN dockets d ON c.recipient_docket_id = d.id
      WHERE 1=1
    `;
    const params: any[] = [];
    const scope = DigitalWorkflowService.scopeDocketClause(user, 'c.recipient_docket_id', filters?.docketId);
    sql += scope.clause;
    params.push(...scope.params);

    if (filters?.status && filters.status !== 'all') {
      sql += ` AND c.status = ?`;
      params.push(filters.status);
    }

    sql += ` ORDER BY c.created_at DESC`;
    return db.prepare(sql).all(...params) as unknown as DigitalCorrespondenceRecord[];
  }

  public static createCorrespondence(data: any, user: UserSession): DigitalCorrespondenceRecord {
    const db = getDb();
    const id = crypto.randomUUID();
    const year = new Date().getFullYear();
    const refNumber = `EMC/MEMO/${year}/${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

    db.prepare(`
      INSERT INTO digital_correspondence (
        id, ref_number, direction, subject, body_summary, sender_name, sender_office,
        recipient_docket_id, recipient_role, priority, due_date, status,
        action_officer_name, linked_document_id, created_by_id, created_by_name
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'routed', ?, ?, ?, ?)
    `).run(
      id,
      refNumber,
      data.direction || 'internal_memo',
      data.subject.trim(),
      data.body_summary.trim(),
      data.sender_name || user.full_name,
      data.sender_office || user.designation,
      data.recipient_docket_id || null,
      data.recipient_role || null,
      data.priority || 'routine',
      data.due_date || null,
      data.action_officer_name || null,
      data.linked_document_id || null,
      user.id,
      user.full_name
    );

    DigitalWorkflowService.recordApprovalStep({
      entityType: 'digital_correspondence',
      entityId: id,
      entityRef: refNumber,
      stageName: 'routed',
      decision: 'dispatched',
      actor: user,
      comments: `Dispatched to ${data.recipient_docket_id || 'All County Offices'}`,
    });

    logAudit({
      userId: user.id,
      userName: user.full_name,
      userRole: user.role,
      action: 'DIGITAL_CORRESPONDENCE_DISPATCHED',
      resourceType: 'DIGITAL_CORRESPONDENCE',
      resourceId: id,
      details: { refNumber, subject: data.subject, priority: data.priority },
    });

    return db.prepare('SELECT c.*, d.name as recipient_docket_name FROM digital_correspondence c LEFT JOIN dockets d ON c.recipient_docket_id = d.id WHERE c.id = ?').get(id) as unknown as DigitalCorrespondenceRecord;
  }

  public static updateCorrespondence(id: string, data: { status: string; response_notes?: string; action_officer_name?: string }, user: UserSession): DigitalCorrespondenceRecord {
    const db = getDb();
    const existing = db.prepare('SELECT * FROM digital_correspondence WHERE id = ?').get(id) as any;
    if (!existing) throw new Error('Correspondence record not found.');

    if (isDocketIsolatedUser(user) && user.docket_id && existing.recipient_docket_id && existing.recipient_docket_id !== user.docket_id) {
      throw new Error('Cross-docket correspondence modification denied.');
    }

    db.prepare(`
      UPDATE digital_correspondence
      SET status = ?,
          response_notes = COALESCE(?, response_notes),
          action_officer_name = COALESCE(?, action_officer_name),
          updated_at = datetime('now')
      WHERE id = ?
    `).run(data.status, data.response_notes || null, data.action_officer_name || null, id);

    DigitalWorkflowService.recordApprovalStep({
      entityType: 'digital_correspondence',
      entityId: id,
      entityRef: existing.ref_number,
      stageName: data.status,
      decision: 'updated',
      actor: user,
      comments: data.response_notes || `Status updated to ${data.status}`,
    });

    return db.prepare('SELECT c.*, d.name as recipient_docket_name FROM digital_correspondence c LEFT JOIN dockets d ON c.recipient_docket_id = d.id WHERE c.id = ?').get(id) as unknown as DigitalCorrespondenceRecord;
  }

  public static listProcurementWorkflows(user: UserSession, filters?: { docketId?: string; stage?: string }): ProcurementWorkflowRecord[] {
    const db = getDb();
    let sql = `
      SELECT pw.*, d.name as docket_name
      FROM procurement_workflows pw
      LEFT JOIN dockets d ON pw.docket_id = d.id
      WHERE 1=1
    `;
    const params: any[] = [];
    if (isDocketIsolatedUser(user) && user.docket_id) {
      sql += ` AND pw.docket_id = ?`;
      params.push(user.docket_id);
    } else if (filters?.docketId && filters.docketId !== 'all') {
      sql += ` AND pw.docket_id = ?`;
      params.push(filters.docketId);
    }
    if (filters?.stage && filters.stage !== 'all') {
      sql += ` AND pw.stage = ?`;
      params.push(filters.stage);
    }
    sql += ` ORDER BY pw.created_at DESC`;
    return db.prepare(sql).all(...params) as unknown as ProcurementWorkflowRecord[];
  }

  public static createProcurementWorkflow(data: any, user: UserSession): ProcurementWorkflowRecord {
    const db = getDb();
    const id = crypto.randomUUID();
    const year = new Date().getFullYear();
    const tenderNum = data.tender_number?.trim() || `EMC/TND/${year}/${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const docketId = isDocketIsolatedUser(user) && user.docket_id ? user.docket_id : data.docket_id;

    if (!docketId) throw new Error('docket_id is required for procurement workflow.');

    db.prepare(`
      INSERT INTO procurement_workflows (
        id, tender_number, title, docket_id, project_id, procurement_method,
        estimated_cost, closing_date, stage, approval_status,
        initiated_by_id, initiated_by_name
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'requisition', 'pending', ?, ?)
    `).run(
      id,
      tenderNum,
      data.title.trim(),
      docketId,
      data.project_id || null,
      data.procurement_method || 'open_tender',
      Number(data.estimated_cost) || 0,
      data.closing_date || null,
      user.id,
      user.full_name
    );

    DigitalWorkflowService.recordApprovalStep({
      entityType: 'procurement_workflow',
      entityId: id,
      entityRef: tenderNum,
      stageName: 'requisition',
      decision: 'initiated',
      actor: user,
      comments: `Procurement requisition initiated (${data.procurement_method || 'open_tender'}).`,
    });

    logAudit({
      userId: user.id,
      userName: user.full_name,
      userRole: user.role,
      action: 'PROCUREMENT_WORKFLOW_CREATED',
      resourceType: 'PROCUREMENT_WORKFLOW',
      resourceId: id,
      details: { tenderNum, title: data.title, estimated_cost: data.estimated_cost },
    });

    return db.prepare('SELECT pw.*, d.name as docket_name FROM procurement_workflows pw LEFT JOIN dockets d ON pw.docket_id = d.id WHERE pw.id = ?').get(id) as unknown as ProcurementWorkflowRecord;
  }

  public static advanceProcurementWorkflow(
    id: string,
    data: { stage: string; vendor_name?: string; vendor_pin?: string; awarded_amount?: number; comments?: string },
    user: UserSession
  ): ProcurementWorkflowRecord {
    const db = getDb();
    const existing = db.prepare('SELECT * FROM procurement_workflows WHERE id = ?').get(id) as any;
    if (!existing) throw new Error('Procurement workflow record not found.');

    if (isDocketIsolatedUser(user) && user.docket_id && existing.docket_id !== user.docket_id) {
      throw new Error('Cross-docket procurement transition denied.');
    }

    if ((data.stage === 'award_approved' || data.stage === 'contract_signed') && !['governor', 'deputy_governor', 'cecm', 'chief_officer', 'finance_officer', 'sys_admin'].includes(user.role)) {
      throw new Error('Award approval and contract signing require Accounting Officer, CECM, Finance Officer, or Executive authority.');
    }

    const approvalStatus = data.stage === 'rejected' ? 'rejected' : (data.stage === 'award_approved' || data.stage === 'contract_signed' ? 'approved' : existing.approval_status);

    db.prepare(`
      UPDATE procurement_workflows
      SET stage = ?,
          approval_status = ?,
          vendor_name = COALESCE(?, vendor_name),
          vendor_pin = COALESCE(?, vendor_pin),
          awarded_amount = COALESCE(?, awarded_amount),
          updated_at = datetime('now')
      WHERE id = ?
    `).run(
      data.stage,
      approvalStatus,
      data.vendor_name || null,
      data.vendor_pin || null,
      data.awarded_amount !== undefined ? Number(data.awarded_amount) : null,
      id
    );

    DigitalWorkflowService.recordApprovalStep({
      entityType: 'procurement_workflow',
      entityId: id,
      entityRef: existing.tender_number,
      stageName: data.stage,
      decision: data.stage === 'rejected' ? 'rejected' : 'advanced',
      actor: user,
      comments: data.comments || `Procurement moved from ${existing.stage} to ${data.stage}.`,
    });

    logAudit({
      userId: user.id,
      userName: user.full_name,
      userRole: user.role,
      action: 'PROCUREMENT_WORKFLOW_ADVANCED',
      resourceType: 'PROCUREMENT_WORKFLOW',
      resourceId: id,
      details: { from: existing.stage, to: data.stage, vendor_name: data.vendor_name, awarded_amount: data.awarded_amount },
    });

    return db.prepare('SELECT pw.*, d.name as docket_name FROM procurement_workflows pw LEFT JOIN dockets d ON pw.docket_id = d.id WHERE pw.id = ?').get(id) as unknown as ProcurementWorkflowRecord;
  }

  public static getApprovalHistory(entityType?: string, entityId?: string) {
    const db = getDb();
    let sql = `SELECT * FROM workflow_approval_steps WHERE 1=1`;
    const params: any[] = [];
    if (entityType) {
      sql += ` AND entity_type = ?`;
      params.push(entityType);
    }
    if (entityId) {
      sql += ` AND entity_id = ?`;
      params.push(entityId);
    }
    sql += ` ORDER BY created_at DESC LIMIT 100`;
    return db.prepare(sql).all(...params);
  }

  public static searchRecords(user: UserSession, filters: {
    query?: string;
    classification?: string;
    docketId?: string;
    archivedOnly?: boolean;
  }) {
    const db = getDb();
    const q = filters.query?.trim() ? `%${filters.query.trim()}%` : null;

    let docSql = `
      SELECT ed.*, d.name as docket_name
      FROM electronic_documents ed
      LEFT JOIN dockets d ON ed.docket_id = d.id
      WHERE 1=1
    `;
    const docParams: any[] = [];
    const docScope = DigitalWorkflowService.scopeDocketClause(user, 'ed.docket_id', filters.docketId);
    docSql += docScope.clause;
    docParams.push(...docScope.params);

    if (!['governor', 'deputy_governor', 'sys_admin', 'auditor'].includes(user.role)) {
      docSql += ` AND (ed.classification != 'restricted' OR ed.uploaded_by_id = ?)`;
      docParams.push(user.id);
    }
    if (filters.classification && filters.classification !== 'all') {
      docSql += ` AND ed.classification = ?`;
      docParams.push(filters.classification);
    }
    if (filters.archivedOnly) {
      docSql += ` AND (ed.approval_stage = 'archived' OR ed.disposition_status = 'archived')`;
    }
    if (q) {
      docSql += ` AND (ed.title LIKE ? OR ed.doc_number LIKE ? OR ed.summary LIKE ? OR COALESCE(ed.archive_box_ref, '') LIKE ?)`;
      docParams.push(q, q, q, q);
    }
    docSql += ` ORDER BY ed.created_at DESC`;

    let corrSql = `
      SELECT c.*, d.name as docket_name
      FROM digital_correspondence c
      LEFT JOIN dockets d ON c.recipient_docket_id = d.id
      WHERE 1=1
    `;
    const corrParams: any[] = [];
    const corrScope = DigitalWorkflowService.scopeDocketClause(user, 'c.recipient_docket_id', filters.docketId);
    corrSql += corrScope.clause;
    corrParams.push(...corrScope.params);
    if (filters.classification && filters.classification !== 'all') {
      corrSql += ` AND c.classification = ?`;
      corrParams.push(filters.classification);
    }
    if (filters.archivedOnly) {
      corrSql += ` AND c.status = 'closed'`;
    }
    if (q) {
      corrSql += ` AND (c.subject LIKE ? OR c.ref_number LIKE ? OR c.body_summary LIKE ? OR c.sender_name LIKE ?)`;
      corrParams.push(q, q, q, q);
    }
    corrSql += ` ORDER BY c.created_at DESC`;

    const documents = db.prepare(docSql).all(...docParams) as any[];
    const correspondence = db.prepare(corrSql).all(...corrParams) as any[];
    return { documents, correspondence };
  }

  public static updateDocumentRetention(id: string, data: {
    retentionCategory?: string;
    retentionYears?: number;
    archiveBoxRef?: string;
    legalHold?: boolean;
    dispositionStatus?: 'active' | 'pending_disposal' | 'archived' | 'disposed';
  }, user: UserSession) {
    const db = getDb();
    const doc = db.prepare('SELECT * FROM electronic_documents WHERE id = ?').get(id) as any;
    if (!doc) throw new Error('Electronic document not found.');

    if (isDocketIsolatedUser(user) && user.docket_id && doc.docket_id && doc.docket_id !== user.docket_id) {
      throw new Error('Cross-docket retention modification denied.');
    }

    const effectiveHold = data.legalHold !== undefined ? (data.legalHold ? 1 : 0) : doc.legal_hold;
    if (effectiveHold === 1 && (data.dispositionStatus === 'disposed' || data.dispositionStatus === 'archived')) {
      throw new Error('Legal Hold Active: Cannot dispose or archive a record placed under legal hold.');
    }

    let retUntil = doc.retention_until;
    if (data.retentionYears) {
      const d = new Date(doc.created_at || Date.now());
      d.setFullYear(d.getFullYear() + Number(data.retentionYears));
      retUntil = d.toISOString().split('T')[0];
    }

    db.prepare(`
      UPDATE electronic_documents
      SET retention_category = COALESCE(?, retention_category),
          retention_years = COALESCE(?, retention_years),
          retention_until = ?,
          archive_box_ref = COALESCE(?, archive_box_ref),
          legal_hold = ?,
          disposition_status = COALESCE(?, disposition_status),
          updated_at = datetime('now')
      WHERE id = ?
    `).run(
      data.retentionCategory || null,
      data.retentionYears ? Number(data.retentionYears) : null,
      retUntil,
      data.archiveBoxRef !== undefined ? (data.archiveBoxRef || null) : null,
      effectiveHold,
      data.dispositionStatus || null,
      id
    );

    DigitalWorkflowService.recordApprovalStep({
      entityType: 'electronic_document',
      entityId: id,
      entityRef: doc.doc_number,
      stageName: 'retention_policy',
      decision: effectiveHold ? 'legal_hold_updated' : 'retention_updated',
      actor: user,
      comments: `Retention: ${data.retentionYears || doc.retention_years} yrs | Legal Hold: ${effectiveHold ? 'ON' : 'OFF'}${data.archiveBoxRef ? ` | Box: ${data.archiveBoxRef}` : ''}`,
    });

    logAudit({
      userId: user.id,
      userName: user.full_name,
      userRole: user.role,
      action: 'DOCUMENT_RETENTION_UPDATED',
      resourceType: 'ELECTRONIC_DOCUMENT',
      resourceId: id,
      details: { legalHold: effectiveHold, retentionYears: data.retentionYears, archiveBoxRef: data.archiveBoxRef },
    });

    return db.prepare('SELECT ed.*, d.name as docket_name FROM electronic_documents ed LEFT JOIN dockets d ON ed.docket_id = d.id WHERE ed.id = ?').get(id);
  }

  public static getRecordAuditHistory(entityType: string, entityId: string) {
    const db = getDb();
    const normalizedType = entityType === 'correspondence' || entityType === 'digital_correspondence'
      ? 'digital_correspondence'
      : 'electronic_document';
    const steps = db.prepare(`
      SELECT id, stage_name, decision, actor_name, actor_role, comments, created_at, 'workflow_step' as source
      FROM workflow_approval_steps
      WHERE entity_type = ? AND entity_id = ?
      ORDER BY created_at DESC
    `).all(normalizedType, entityId) as any[];

    const resType = normalizedType === 'digital_correspondence' ? 'DIGITAL_CORRESPONDENCE' : 'ELECTRONIC_DOCUMENT';
    const logs = db.prepare(`
      SELECT id, action as stage_name, action as decision, user_name as actor_name, user_role as actor_role,
             details as comments, timestamp as created_at, 'audit_log' as source
      FROM audit_logs
      WHERE resource_type = ? AND resource_id = ?
      ORDER BY timestamp DESC
    `).all(resType, entityId) as any[];

    return {
      workflowSteps: steps,
      auditLogs: logs,
    };
  }

  private static recordApprovalStep(params: {
    entityType: string;
    entityId: string;
    entityRef: string;
    stageName: string;
    decision: string;
    actor: UserSession;
    comments?: string;
  }) {
    const db = getDb();
    db.prepare(`
      INSERT INTO workflow_approval_steps (
        id, entity_type, entity_id, entity_ref, stage_name, decision,
        actor_id, actor_name, actor_role, comments
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      crypto.randomUUID(),
      params.entityType,
      params.entityId,
      params.entityRef,
      params.stageName,
      params.decision,
      params.actor.id,
      params.actor.full_name,
      params.actor.role,
      params.comments || null
    );
  }
}
