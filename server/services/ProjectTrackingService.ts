import crypto from 'node:crypto';
import { db } from '../db';
import {
  logAudit,
  isDocketIsolatedUser,
  isProjectAssignedUser,
  getAssignedProjectIdsForUser,
  type UserSession,
} from '../auth';
import { CountyEventService } from './CountyEventService';

export const PROJECT_LIFECYCLE_STAGES = [
  'planning',
  'submitted_for_review',
  'approved',
  'ongoing',
  'under_inspection',
  'completed',
  'handed_over',
] as const;

export const PROJECT_EXCEPTION_STATUSES = [
  'delayed',
  'suspended',
  'cancelled',
  'requires_intervention',
] as const;

export const ALL_PROJECT_STATUSES = [
  ...PROJECT_LIFECYCLE_STAGES,
  ...PROJECT_EXCEPTION_STATUSES,
] as const;

export type ProjectLifecycleStatus = (typeof ALL_PROJECT_STATUSES)[number];

export const VALID_EMC_SUBCOUNTIES = [
  'Keiyo North',
  'Keiyo South',
  'Marakwet East',
  'Marakwet West',
] as const;

export const PROJECT_DOC_TYPES = [
  'proposal',
  'approved_budget',
  'contract',
  'eia_inspection',
  'completion_handover',
  'supporting_evidence',
  'other',
] as const;

export function mapProjectToSpatialCategory(
  docketIdOrAbbr: string,
  projectCategory?: string | null,
  title?: string | null
): string {
  const lower = `${docketIdOrAbbr || ''} ${projectCategory || ''} ${title || ''}`.toLowerCase();
  if (
    lower.includes('road') ||
    lower.includes('bridge') ||
    lower.includes('culvert') ||
    lower.includes('drainage') ||
    lower.includes('transport') ||
    lower.includes('tarmac') ||
    lower.includes('grading') ||
    lower.includes('rpwt')
  ) {
    return 'roads_transport';
  }
  if (
    lower.includes('water') ||
    lower.includes('borehole') ||
    lower.includes('dam') ||
    lower.includes('pipeline') ||
    lower.includes('furrow') ||
    lower.includes('climate') ||
    lower.includes('environment') ||
    lower.includes('wecc')
  ) {
    return 'water_environment';
  }
  if (
    lower.includes('health') ||
    lower.includes('hospital') ||
    lower.includes('dispensary') ||
    lower.includes('clinic') ||
    lower.includes('medical')
  ) {
    return 'health_services';
  }
  if (
    lower.includes('ecde') ||
    lower.includes('vtc') ||
    lower.includes('school') ||
    lower.includes('education') ||
    lower.includes('training') ||
    lower.includes('workshop') ||
    lower.includes('ett')
  ) {
    return 'education';
  }
  if (
    lower.includes('agri') ||
    lower.includes('livestock') ||
    lower.includes('fisheries') ||
    lower.includes('irrigation') ||
    lower.includes('market') ||
    lower.includes('dairy') ||
    lower.includes('alfi')
  ) {
    return 'agriculture';
  }
  if (
    lower.includes('stadia') ||
    lower.includes('stadium') ||
    lower.includes('sport') ||
    lower.includes('youth') ||
    lower.includes('cultur') ||
    lower.includes('public building') ||
    lower.includes('administrative') ||
    lower.includes('ict') ||
    lower.includes('housing')
  ) {
    return 'public_buildings';
  }
  return 'county_development_project';
}

export function computePlannedProgressPct(
  startDate?: string | null,
  expectedEndDate?: string | null,
  referenceDate = new Date()
): number | null {
  if (!startDate || !expectedEndDate) return null;
  const start = new Date(startDate).getTime();
  const end = new Date(expectedEndDate).getTime();
  if (Number.isNaN(start) || Number.isNaN(end) || end <= start) return null;
  const now = referenceDate.getTime();
  if (now <= start) return 0;
  if (now >= end) return 100;
  return Math.round(((now - start) / (end - start)) * 100);
}

export class ProjectTrackingService {
  static getCategories(filters?: { docketId?: string; includeInactive?: boolean }) {
    const conds = ['1=1'];
    const params: any[] = [];
    if (filters?.docketId && filters.docketId !== 'all') {
      conds.push('c.docket_id = ?');
      params.push(filters.docketId);
    }
    if (!filters?.includeInactive) {
      conds.push('c.is_active = 1');
    }

    const rows = db
      .prepare(
        `SELECT c.*, d.name as docket_name, d.abbreviation as docket_abbreviation
         FROM project_categories_config c
         LEFT JOIN dockets d ON c.docket_id = d.id
         WHERE ${conds.join(' AND ')}
         ORDER BY c.docket_id ASC, c.display_order ASC, c.category_name ASC`
      )
      .all(...params) as any[];

    return rows.map(r => {
      let projectTypes: string[] = [];
      try {
        projectTypes = JSON.parse(r.project_types_json || '[]');
      } catch {}
      return {
        ...r,
        project_types: projectTypes,
      };
    });
  }

  static createCategory(
    input: {
      docketId: string;
      categoryName: string;
      projectTypes?: string[];
      description?: string;
      displayOrder?: number;
    },
    actor: UserSession
  ) {
    const id = `pcat-${input.docketId}-${crypto.randomUUID().slice(0, 8)}`;
    db.prepare(
      `INSERT INTO project_categories_config (
         id, docket_id, category_name, project_types_json, description, is_active, display_order, created_by
       ) VALUES (?, ?, ?, ?, ?, 1, ?, ?)`
    ).run(
      id,
      input.docketId,
      input.categoryName.trim(),
      JSON.stringify(Array.isArray(input.projectTypes) ? input.projectTypes : []),
      input.description?.trim() || null,
      Number(input.displayOrder) || 99,
      actor.id
    );
    return db
      .prepare('SELECT * FROM project_categories_config WHERE id = ?')
      .get(id);
  }

  static updateCategory(
    categoryId: string,
    input: {
      categoryName?: string;
      projectTypes?: string[];
      description?: string;
      isActive?: boolean;
      displayOrder?: number;
    }
  ) {
    const existing = db
      .prepare('SELECT * FROM project_categories_config WHERE id = ?')
      .get(categoryId) as any;
    if (!existing) throw new Error('Project category configuration not found.');

    db.prepare(
      `UPDATE project_categories_config SET
         category_name = COALESCE(?, category_name),
         project_types_json = COALESCE(?, project_types_json),
         description = COALESCE(?, description),
         is_active = COALESCE(?, is_active),
         display_order = COALESCE(?, display_order),
         updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      input.categoryName ? input.categoryName.trim() : null,
      input.projectTypes !== undefined ? JSON.stringify(input.projectTypes) : null,
      input.description !== undefined ? input.description : null,
      input.isActive !== undefined ? (input.isActive ? 1 : 0) : null,
      input.displayOrder !== undefined ? Number(input.displayOrder) : null,
      categoryId
    );
    return db.prepare('SELECT * FROM project_categories_config WHERE id = ?').get(categoryId);
  }

  static syncProjectToSpatialFeatures(
    project: any,
    actor?: { full_name?: string } | null
  ) {
    if (
      project.latitude === null ||
      project.latitude === undefined ||
      project.longitude === null ||
      project.longitude === undefined
    ) {
      return;
    }

    const lat = Number(project.latitude);
    const lng = Number(project.longitude);
    if (Number.isNaN(lat) || Number.isNaN(lng)) return;

    const docketRow = db
      .prepare('SELECT abbreviation FROM dockets WHERE id = ?')
      .get(project.docket_id) as any;
    const spatialCategory = mapProjectToSpatialCategory(
      `${project.docket_id} ${docketRow?.abbreviation || ''}`,
      project.project_category,
      project.title
    );

    const geometryType = project.geometry_type || 'Point';
    const geojsonGeometry =
      project.geojson_geometry ||
      JSON.stringify({ type: 'Point', coordinates: [lng, lat] });
    const now = new Date().toISOString();
    const featureId = `feat-${project.id}`;
    const existing = db
      .prepare('SELECT id FROM spatial_features WHERE linked_project_id = ? OR id = ?')
      .get(project.id, featureId) as any;

    const metaJson = JSON.stringify({
      projectCode: project.project_code,
      projectCategory: project.project_category || null,
      projectType: project.project_type || null,
      budgetAllocated: Number(project.budget_allocated) || 0,
      progressPercentage: Number(project.progress_percentage) || 0,
      verifiedProgressPercentage: Number(project.verified_progress_percentage) || 0,
      contractorName: project.contractor_name || null,
      elevationAsl: project.elevation_asl || 2400,
      locationSourceType:
        project.location_source_type ||
        (project.verification_status === 'device_captured' ? 'device_gps' : 'manual_entry'),
      locationAccuracyMeters: project.location_accuracy_meters ?? null,
      locationCapturedAt: project.location_captured_at || null,
    });

    if (existing) {
      db.prepare(
        `UPDATE spatial_features SET
           name = ?,
           category = ?,
           sub_category = COALESCE(?, sub_category),
           docket_id = ?,
           sub_county = ?,
           ward = ?,
           geometry_type = ?,
           geojson = ?,
           latitude = ?,
           longitude = ?,
           status = ?,
           verification_status = COALESCE(?, verification_status),
           verified_by = COALESCE(?, verified_by),
           verified_at = COALESCE(?, verified_at),
           metadata_json = ?,
           updated_at = ?
         WHERE id = ?`
      ).run(
        project.title,
        spatialCategory,
        project.project_category || geometryType,
        project.docket_id,
        project.sub_county,
        project.ward,
        geometryType,
        geojsonGeometry,
        lat,
        lng,
        project.status || 'ongoing',
        project.verification_status || 'manual_entry',
        actor?.full_name || project.verified_by || null,
        now,
        metaJson,
        now,
        existing.id
      );
    } else {
      db.prepare(
        `INSERT INTO spatial_features (
           id, feature_ref, name, category, sub_category, docket_id,
           sub_county, ward, geometry_type, geojson, latitude, longitude,
           linked_project_id, status, condition, verification_status,
           verification_source, verified_by, verified_at, metadata_json
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'good', ?, ?, ?, ?, ?)`
      ).run(
        featureId,
        project.project_code || `EMC/SPATIAL/${project.id.slice(0, 6)}`,
        project.title,
        spatialCategory,
        project.project_category || geometryType,
        project.docket_id,
        project.sub_county,
        project.ward,
        geometryType,
        geojsonGeometry,
        lat,
        lng,
        project.id,
        project.status || 'planning',
        project.verification_status || 'manual_entry',
        project.verification_source || 'Project Registration GIS Picker',
        actor?.full_name || project.verified_by || 'Project Registry',
        now,
        metaJson
      );
    }
  }

  static recordStatusHistory(params: {
    projectId: string;
    docketId: string;
    fromStatus: string;
    toStatus: string;
    actionType: string;
    reasonNotes?: string | null;
    user: { id: string; full_name: string; role: string };
  }) {
    db.prepare(
      `INSERT INTO project_status_history (
         id, project_id, docket_id, from_status, to_status, action_type,
         reason_notes, changed_by_id, changed_by_name, changed_by_role, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
    ).run(
      crypto.randomUUID(),
      params.projectId,
      params.docketId,
      params.fromStatus,
      params.toStatus,
      params.actionType,
      params.reasonNotes || null,
      params.user.id,
      params.user.full_name,
      params.user.role
    );
  }

  static transitionLifecycle(
    projectId: string,
    input: {
      toStatus: string;
      actionType?: string;
      reasonNotes?: string | null;
      handoverDate?: string | null;
      handedOverTo?: string | null;
      handoverCertificateNo?: string | null;
    },
    actor: UserSession,
    ipAddress?: string
  ) {
    const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(projectId) as any;
    if (!project) {
      throw new Error('Project not found.');
    }

    const toStatus = String(input.toStatus || '').trim().toLowerCase();
    if (!ALL_PROJECT_STATUSES.includes(toStatus as ProjectLifecycleStatus)) {
      throw new Error(`Invalid project lifecycle stage "${input.toStatus}".`);
    }

    // Strict permission enforcement for lifecycle stages
    const isExecutiveApprover = ['governor', 'deputy_governor', 'cecm', 'chief_officer', 'sys_admin'].includes(actor.role);
    const isDeptOfficer = ['docket_admin', 'dept_officer', 'project_manager'].includes(actor.role);
    const isFieldStaff = isProjectAssignedUser(actor);

    const leadershipOnlyStatuses = ['approved', 'suspended', 'cancelled', 'handed_over', 'completed'];
    if (isFieldStaff) {
      const allowedFieldTargets = ['under_inspection', 'delayed', 'requires_intervention'];
      if (!allowedFieldTargets.includes(toStatus)) {
        const err = new Error(
          `Access Denied: Role "${actor.role}" can only move assigned projects to under_inspection, delayed, or requires_intervention.`
        );
        (err as any).statusCode = 403;
        throw err;
      }
    } else if (isDeptOfficer && leadershipOnlyStatuses.includes(toStatus)) {
      const err = new Error(
        `Access Denied: Transitioning to "${toStatus}" requires CECM, Chief Officer, or Executive Governor approval.`
      );
      (err as any).statusCode = 403;
      throw err;
    } else if (!isExecutiveApprover && !isDeptOfficer) {
      const err = new Error('Access Denied: Role does not hold lifecycle transition authority.');
      (err as any).statusCode = 403;
      throw err;
    }

    const fromStatus = project.status || 'planning';
    const actionType = input.actionType || `transition_to_${toStatus}`;
    const now = new Date().toISOString();

    let nextApprovalStatus = project.approval_status;
    let approvedBy = project.approved_by;
    let approvalDate = project.approval_date;
    let actualEndDate = project.actual_end_date;
    let verifiedProgress = project.verified_progress_percentage;
    let physicalProgress = project.progress_percentage;

    if (toStatus === 'submitted_for_review') {
      nextApprovalStatus = 'pending_approval';
    } else if (toStatus === 'approved' || toStatus === 'ongoing') {
      if (['planning', 'submitted_for_review'].includes(fromStatus) && isExecutiveApprover) {
        nextApprovalStatus = 'approved';
        approvedBy = actor.id;
        approvalDate = now;
      }
    } else if (toStatus === 'completed') {
      actualEndDate = actualEndDate || now.slice(0, 10);
      verifiedProgress = 100;
      physicalProgress = 100;
    } else if (toStatus === 'handed_over') {
      actualEndDate = actualEndDate || now.slice(0, 10);
      verifiedProgress = 100;
      physicalProgress = 100;
    }

    db.prepare(
      `UPDATE projects SET
         status = ?,
         approval_status = ?,
         approved_by = ?,
         approval_date = ?,
         actual_end_date = ?,
         progress_percentage = ?,
         verified_progress_percentage = ?,
         handover_date = COALESCE(?, handover_date),
         handed_over_to = COALESCE(?, handed_over_to),
         handover_certificate_no = COALESCE(?, handover_certificate_no),
         updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      toStatus,
      nextApprovalStatus,
      approvedBy,
      approvalDate,
      actualEndDate,
      physicalProgress,
      verifiedProgress,
      toStatus === 'handed_over' ? input.handoverDate || now.slice(0, 10) : null,
      toStatus === 'handed_over' ? input.handedOverTo || null : null,
      toStatus === 'handed_over'
        ? input.handoverCertificateNo || `EMC/HO/${new Date().getFullYear()}/${project.project_code?.split('/').pop() || project.id.slice(0, 4).toUpperCase()}`
        : null,
      projectId
    );

    this.recordStatusHistory({
      projectId,
      docketId: project.docket_id,
      fromStatus,
      toStatus,
      actionType,
      reasonNotes: input.reasonNotes,
      user: { id: actor.id, full_name: actor.full_name, role: actor.role },
    });

    // Mirror to workflow_transitions for unified cross-county workflow trail
    try {
      db.prepare(
        `INSERT INTO workflow_transitions (
           id, record_id, record_type, docket_id, from_status, to_status,
           action_name, performed_by_id, performed_by_name, performed_by_role,
           comments, timestamp
         ) VALUES (?, ?, 'project', ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
      ).run(
        crypto.randomUUID(),
        projectId,
        project.docket_id,
        fromStatus,
        toStatus,
        actionType,
        actor.id,
        actor.full_name,
        actor.role,
        input.reasonNotes || null
      );
    } catch {}

    const updated = db.prepare('SELECT * FROM projects WHERE id = ?').get(projectId) as any;
    this.syncProjectToSpatialFeatures(updated, actor);

    const eventType =
      toStatus === 'approved'
        ? 'project_approved'
        : toStatus === 'completed' || toStatus === 'handed_over'
        ? 'project_completed'
        : toStatus === 'delayed' || toStatus === 'requires_intervention'
        ? 'project_delay_alert'
        : 'project_status_changed';

    CountyEventService.recordEvent({
      eventType,
      actingUser: { id: actor.id, fullName: actor.full_name, role: actor.role },
      docketId: project.docket_id,
      relatedRecordId: projectId,
      relatedRecordType: 'project',
      summary: `Project "${project.title}" (${project.project_code}) transitioned from ${fromStatus} to ${toStatus}.`,
      details: { fromStatus, toStatus, reasonNotes: input.reasonNotes },
      previousStatus: fromStatus,
      newStatus: toStatus,
      severity:
        toStatus === 'delayed' || toStatus === 'requires_intervention' || toStatus === 'suspended'
          ? 'warning'
          : toStatus === 'completed' || toStatus === 'approved' || toStatus === 'handed_over'
          ? 'success'
          : 'info',
      visibility: 'county_wide',
    });

    logAudit({
      userId: actor.id,
      userName: actor.full_name,
      userRole: actor.role,
      action: 'PROJECT_LIFECYCLE_TRANSITION',
      resourceType: 'PROJECT',
      resourceId: projectId,
      ipAddress,
      details: { fromStatus, toStatus, actionType, reasonNotes: input.reasonNotes },
    });

    return updated;
  }

  static getProjectFinancialSummary(projectId: string) {
    const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(projectId) as any;
    if (!project) return null;

    let linkedAllocationSum = 0;
    let allocationRows: any[] = [];
    try {
      allocationRows = db
        .prepare(
          `SELECT id, vote_head_code, vote_head_name, financial_year, original_amount, revised_amount, current_amount, status
           FROM budget_allocations
           WHERE docket_id = ? AND financial_year = ? AND status IN ('approved', 'revised')`
        )
        .all(project.docket_id, project.financial_year) as any[];
      linkedAllocationSum = allocationRows.reduce((s, r) => s + (Number(r.current_amount) || 0), 0);
    } catch {}

    let expenditures: any[] = [];
    let postedExpenditureTotal = 0;
    try {
      expenditures = db
        .prepare(
          `SELECT id, expenditure_ref, transaction_date, description, category, amount, supplier_name, status, supporting_doc_ref
           FROM expenditures
           WHERE project_id = ?
           ORDER BY transaction_date DESC, created_at DESC`
        )
        .all(projectId) as any[];
      postedExpenditureTotal = expenditures
        .filter(e => ['approved', 'posted'].includes(e.status))
        .reduce((s, e) => s + (Number(e.amount) || 0), 0);
    } catch {}

    let commitments: any[] = [];
    let activeCommitmentTotal = 0;
    try {
      commitments = db
        .prepare(
          `SELECT id, commitment_ref, lpo_contract_ref, supplier_name, commitment_amount, liquidated_amount, status, commitment_date
           FROM commitments
           WHERE project_id = ?
           ORDER BY commitment_date DESC, created_at DESC`
        )
        .all(projectId) as any[];
      activeCommitmentTotal = commitments
        .filter(c => ['active', 'partially_liquidated'].includes(c.status))
        .reduce((s, c) => s + Math.max(0, (Number(c.commitment_amount) || 0) - (Number(c.liquidated_amount) || 0)), 0);
    } catch {}

    let contracts: any[] = [];
    let certificates: any[] = [];
    let certifiedPaidTotal = 0;
    try {
      contracts = db
        .prepare(
          `SELECT c.*, s.company_name as supplier_company
           FROM contracts c
           LEFT JOIN suppliers s ON c.supplier_id = s.id
           WHERE c.project_id = ?
           ORDER BY c.created_at DESC`
        )
        .all(projectId) as any[];

      if (contracts.length > 0) {
        const contractIds = contracts.map(c => c.id);
        const ph = contractIds.map(() => '?').join(', ');
        certificates = db
          .prepare(
            `SELECT * FROM contract_payment_certificates
             WHERE contract_id IN (${ph})
             ORDER BY submitted_at DESC`
          )
          .all(...contractIds) as any[];
        certifiedPaidTotal = certificates
          .filter(c => ['approved', 'paid'].includes(c.status))
          .reduce((s, c) => s + (Number(c.certified_amount) || 0), 0);
      }
    } catch {}

    const approvedBudget = Number(project.budget_allocated) || 0;
    const contractSum = Number(project.contract_sum) || approvedBudget;
    // Actual expenditure strictly uses real ledger records (or recorded project expenditure_to_date if no linked vouchers yet), never fabricated from progress %
    const actualExpenditure =
      postedExpenditureTotal > 0
        ? postedExpenditureTotal
        : certifiedPaidTotal > 0
        ? certifiedPaidTotal
        : Number(project.expenditure_to_date) || 0;

    const remainingBalance = Math.max(0, approvedBudget - actualExpenditure - activeCommitmentTotal);
    const utilizationPct =
      approvedBudget > 0 ? Math.min(100, Math.round((actualExpenditure / approvedBudget) * 100)) : 0;

    return {
      projectId,
      approvedBudget,
      revisedBudget: approvedBudget,
      docketVoteCeiling: linkedAllocationSum,
      contractSum,
      budgetClassification: project.budget_classification || 'development',
      fundingSource: project.funding_source || 'County Development Vote',
      actualExpenditure,
      certifiedPayments: certifiedPaidTotal,
      activeCommitments: activeCommitmentTotal,
      remainingBalance,
      utilizationPct,
      expenditures,
      commitments,
      contracts,
      certificates,
      voteAllocations: allocationRows.slice(0, 5),
    };
  }

  static getProjectTimeline(projectId: string) {
    const events: Array<{
      id: string;
      eventKind: 'status_change' | 'progress_update' | 'inspection' | 'photo' | 'document' | 'milestone';
      title: string;
      summary: string;
      actorName: string;
      actorRole?: string | null;
      statusBadge?: string | null;
      timestamp: string;
      meta?: Record<string, any>;
    }> = [];

    try {
      const statusHist = db
        .prepare('SELECT * FROM project_status_history WHERE project_id = ?')
        .all(projectId) as any[];
      for (const sh of statusHist) {
        events.push({
          id: `hist-${sh.id}`,
          eventKind: 'status_change',
          title: `Lifecycle moved: ${sh.from_status} -> ${sh.to_status}`,
          summary: sh.reason_notes || `Action executed: ${sh.action_type}`,
          actorName: sh.changed_by_name,
          actorRole: sh.changed_by_role,
          statusBadge: sh.to_status,
          timestamp: sh.created_at,
          meta: { fromStatus: sh.from_status, toStatus: sh.to_status },
        });
      }
    } catch {}

    try {
      const updates = db
        .prepare('SELECT * FROM project_progress_updates WHERE project_id = ?')
        .all(projectId) as any[];
      for (const u of updates) {
        events.push({
          id: `upd-${u.id}`,
          eventKind: 'progress_update',
          title: `Progress Update: ${u.previous_progress_percentage ?? 0}% -> ${u.progress_percentage}%`,
          summary: u.work_completed,
          actorName: u.reported_by_name,
          actorRole: u.reported_by_role || 'field_officer',
          statusBadge: u.verification_status || 'submitted',
          timestamp: u.created_at,
          meta: {
            progressPercentage: u.progress_percentage,
            previousProgressPercentage: u.previous_progress_percentage,
            verifiedBy: u.verified_by_name,
            verifiedAt: u.verified_at,
            challenges: u.challenges,
          },
        });
      }
    } catch {}

    try {
      const inspections = db
        .prepare(
          `SELECT i.*, u.full_name as inspector_name
           FROM inspections i LEFT JOIN users u ON i.inspector_user_id = u.id
           WHERE i.project_id = ?`
        )
        .all(projectId) as any[];
      for (const insp of inspections) {
        events.push({
          id: `insp-${insp.id}`,
          eventKind: 'inspection',
          title: `Site Inspection (${insp.status}) · Rating ${insp.workmanship_rating}/5`,
          summary: insp.recommendation || insp.snags_identified || 'Technical inspection filed.',
          actorName: insp.inspector_name || 'Inspector',
          actorRole: 'field_inspector',
          statusBadge: insp.status,
          timestamp: insp.created_at || insp.inspection_date,
          meta: { rating: insp.workmanship_rating, snags: insp.snags_identified },
        });
      }
    } catch {}

    try {
      const photos = db
        .prepare('SELECT * FROM project_photos WHERE project_id = ?')
        .all(projectId) as any[];
      for (const ph of photos) {
        events.push({
          id: `photo-${ph.id}`,
          eventKind: 'photo',
          title: `Site Photograph: ${ph.caption || 'Field Evidence'}`,
          summary: ph.description || 'Geo-tagged site photograph captured.',
          actorName: ph.submitter_name,
          actorRole: ph.submitter_role,
          statusBadge: ph.verification_status || ph.approval_status,
          timestamp: ph.captured_at || ph.created_at,
        });
      }
    } catch {}

    try {
      const docs = db
        .prepare('SELECT * FROM project_documents WHERE project_id = ?')
        .all(projectId) as any[];
      for (const d of docs) {
        events.push({
          id: `doc-${d.id}`,
          eventKind: 'document',
          title: `Document Attached: ${d.title}`,
          summary: `${d.doc_type.replace(/_/g, ' ')} · ${d.file_name}`,
          actorName: d.uploaded_by_name,
          actorRole: d.uploaded_by_role,
          statusBadge: d.verification_status,
          timestamp: d.created_at,
        });
      }
    } catch {}

    return events.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }

  static getScopedProjectList(
    filters: {
      docketId?: string;
      status?: string;
      subCounty?: string;
      ward?: string;
      category?: string;
      projectType?: string;
      developmentProgramme?: string;
      financialYear?: string;
      search?: string;
    },
    actor: UserSession
  ) {
    const conditions: string[] = ['1=1'];
    const params: any[] = [];

    if (isDocketIsolatedUser(actor) && actor.docket_id) {
      conditions.push('p.docket_id = ?');
      params.push(actor.docket_id);
    } else if (filters.docketId && filters.docketId !== 'all') {
      conditions.push('p.docket_id = ?');
      params.push(filters.docketId);
    }

    if (isProjectAssignedUser(actor)) {
      const assignedIds = getAssignedProjectIdsForUser(actor.id);
      if (assignedIds.length === 0) return [];
      const ph = assignedIds.map(() => '?').join(', ');
      conditions.push(`p.id IN (${ph})`);
      params.push(...assignedIds);
    }

    if (filters.status && filters.status !== 'all') {
      conditions.push('p.status = ?');
      params.push(filters.status);
    }
    if (filters.subCounty && filters.subCounty !== 'all') {
      conditions.push('p.sub_county = ?');
      params.push(filters.subCounty);
    }
    if (filters.ward && filters.ward !== 'all') {
      conditions.push('p.ward = ?');
      params.push(filters.ward);
    }
    if (filters.category && filters.category !== 'all') {
      conditions.push('p.project_category = ?');
      params.push(filters.category);
    }
    if (filters.projectType && filters.projectType !== 'all') {
      conditions.push('p.project_type = ?');
      params.push(filters.projectType);
    }
    if (filters.developmentProgramme && filters.developmentProgramme !== 'all') {
      conditions.push('p.development_programme = ?');
      params.push(filters.developmentProgramme);
    }
    if (filters.financialYear && filters.financialYear !== 'all') {
      conditions.push('p.financial_year = ?');
      params.push(filters.financialYear);
    }
    if (filters.search && filters.search.trim()) {
      const term = `%${filters.search.trim()}%`;
      conditions.push(
        '(p.title LIKE ? OR p.project_code LIKE ? OR p.contractor_name LIKE ? OR p.project_category LIKE ? OR p.ward LIKE ?)'
      );
      params.push(term, term, term, term, term);
    }

    return db
      .prepare(
        `SELECT p.*, d.name as docket_name, d.abbreviation as docket_abbreviation,
                u.full_name as creator_name,
                pm.full_name as project_manager_name,
                fo.full_name as assigned_field_officer_name,
                eng.full_name as assigned_engineer_name,
                (SELECT COUNT(*) FROM project_photos pp WHERE pp.project_id = p.id) as photo_count,
                (SELECT COUNT(*) FROM project_documents pd WHERE pd.project_id = p.id) as document_count,
                (SELECT COUNT(*) FROM project_progress_updates ppu WHERE ppu.project_id = p.id AND COALESCE(ppu.verification_status, 'submitted') = 'submitted') as unverified_updates_count,
                (SELECT MAX(created_at) FROM project_progress_updates ppu WHERE ppu.project_id = p.id) as last_update_at,
                (SELECT MAX(inspection_date) FROM inspections i WHERE i.project_id = p.id) as last_inspection_date
         FROM projects p
         LEFT JOIN dockets d ON p.docket_id = d.id
         LEFT JOIN users u ON p.created_by = u.id
         LEFT JOIN users pm ON p.project_manager_id = pm.id
         LEFT JOIN users fo ON p.assigned_field_officer_id = fo.id
         LEFT JOIN users eng ON p.assigned_engineer_id = eng.id
         WHERE ${conditions.join(' AND ')}
         ORDER BY p.created_at DESC`
      )
      .all(...params) as any[];
  }

  static getDashboardAnalytics(
    filters: {
      docketId?: string;
      status?: string;
      subCounty?: string;
      ward?: string;
      category?: string;
      financialYear?: string;
      search?: string;
    },
    actor: UserSession
  ) {
    const projects = this.getScopedProjectList(filters, actor);
    const projectIds = projects.map(p => p.id);

    const statusCounts: Record<string, number> = {};
    for (const s of ALL_PROJECT_STATUSES) statusCounts[s] = 0;
    statusCounts.procurement = 0;

    let totalApprovedBudget = 0;
    let totalContractSum = 0;
    let recordedProjectExp = 0;
    let sumPhysicalProgress = 0;
    let sumVerifiedProgress = 0;

    const bySubCountyMap = new Map<string, { name: string; count: number; budget: number; verifiedProgressSum: number; completed: number; delayed: number }>();
    const byWardMap = new Map<string, { ward: string; subCounty: string; count: number; budget: number; avgProgressSum: number }>();
    const byCategoryMap = new Map<string, { category: string; count: number; budget: number; verifiedProgressSum: number; delayed: number }>();
    const byDocketMap = new Map<string, { docketId: string; docketName: string; abbreviation: string; count: number; budget: number; completed: number; delayed: number }>();

    for (const p of projects) {
      const st = p.status || 'planning';
      statusCounts[st] = (statusCounts[st] || 0) + 1;

      const budget = Number(p.budget_allocated) || 0;
      const cSum = Number(p.contract_sum) || budget;
      const exp = Number(p.expenditure_to_date) || 0;
      const prog = Number(p.progress_percentage) || 0;
      const verProg = Number(p.verified_progress_percentage ?? p.progress_percentage) || 0;

      totalApprovedBudget += budget;
      totalContractSum += cSum;
      recordedProjectExp += exp;
      sumPhysicalProgress += prog;
      sumVerifiedProgress += verProg;

      const scKey = p.sub_county || 'Unspecified';
      const scEntry = bySubCountyMap.get(scKey) || { name: scKey, count: 0, budget: 0, verifiedProgressSum: 0, completed: 0, delayed: 0 };
      scEntry.count += 1;
      scEntry.budget += budget;
      scEntry.verifiedProgressSum += verProg;
      if (st === 'completed' || st === 'handed_over') scEntry.completed += 1;
      if (st === 'delayed' || st === 'requires_intervention') scEntry.delayed += 1;
      bySubCountyMap.set(scKey, scEntry);

      const wardKey = `${p.sub_county}::${p.ward}`;
      const wEntry = byWardMap.get(wardKey) || { ward: p.ward, subCounty: p.sub_county, count: 0, budget: 0, avgProgressSum: 0 };
      wEntry.count += 1;
      wEntry.budget += budget;
      wEntry.avgProgressSum += verProg;
      byWardMap.set(wardKey, wEntry);

      const catKey = p.project_category || 'Uncategorized';
      const catEntry = byCategoryMap.get(catKey) || { category: catKey, count: 0, budget: 0, verifiedProgressSum: 0, delayed: 0 };
      catEntry.count += 1;
      catEntry.budget += budget;
      catEntry.verifiedProgressSum += verProg;
      if (st === 'delayed' || st === 'requires_intervention') catEntry.delayed += 1;
      byCategoryMap.set(catKey, catEntry);

      const dkEntry = byDocketMap.get(p.docket_id) || {
        docketId: p.docket_id,
        docketName: p.docket_name || p.docket_id,
        abbreviation: p.docket_abbreviation || '',
        count: 0,
        budget: 0,
        completed: 0,
        delayed: 0,
      };
      dkEntry.count += 1;
      dkEntry.budget += budget;
      if (st === 'completed' || st === 'handed_over') dkEntry.completed += 1;
      if (st === 'delayed' || st === 'requires_intervention') dkEntry.delayed += 1;
      byDocketMap.set(p.docket_id, dkEntry);
    }

    // Real expenditure & commitment totals from finance ledger linked to these projects
    let linkedLedgerExp = 0;
    let remainingCommitments = 0;
    if (projectIds.length > 0) {
      const ph = projectIds.map(() => '?').join(', ');
      try {
        const expRow = db
          .prepare(`SELECT COALESCE(SUM(amount), 0) as total FROM expenditures WHERE project_id IN (${ph}) AND status IN ('approved', 'posted')`)
          .get(...projectIds) as any;
        linkedLedgerExp = Number(expRow?.total) || 0;
      } catch {}
      try {
        const commRow = db
          .prepare(`SELECT COALESCE(SUM(commitment_amount - liquidated_amount), 0) as total FROM commitments WHERE project_id IN (${ph}) AND status IN ('active', 'partially_liquidated')`)
          .get(...projectIds) as any;
        remainingCommitments = Math.max(0, Number(commRow?.total) || 0);
      } catch {}
    }
    const actualExpenditure = linkedLedgerExp > 0 ? linkedLedgerExp : recordedProjectExp;

    // Live Database Alerts Generation
    const now = Date.now();
    const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
    const fourteenDaysMs = 14 * 24 * 60 * 60 * 1000;

    const alerts: Array<{
      id: string;
      projectId: string;
      projectCode: string;
      projectTitle: string;
      docketId: string;
      alertType:
        | 'delayed'
        | 'upcoming_deadline'
        | 'missing_field_updates'
        | 'unverified_submissions'
        | 'budget_threshold'
        | 'overdue_inspection'
        | 'missing_documentation'
        | 'requires_intervention';
      severity: 'critical' | 'high' | 'medium';
      title: string;
      detail: string;
    }> = [];

    for (const p of projects) {
      const st = p.status || 'planning';
      const isClosed = st === 'completed' || st === 'handed_over' || st === 'cancelled';

      if (st === 'requires_intervention') {
        alerts.push({
          id: `alt-int-${p.id}`,
          projectId: p.id,
          projectCode: p.project_code,
          projectTitle: p.title,
          docketId: p.docket_id,
          alertType: 'requires_intervention',
          severity: 'critical',
          title: 'Executive / CECM Intervention Required',
          detail: p.challenges || `${p.project_code} in ${p.ward} Ward is flagged for urgent intervention.`,
        });
      }

      if (st === 'delayed') {
        alerts.push({
          id: `alt-del-${p.id}`,
          projectId: p.id,
          projectCode: p.project_code,
          projectTitle: p.title,
          docketId: p.docket_id,
          alertType: 'delayed',
          severity: 'high',
          title: 'Schedule Delay Recorded',
          detail: `At ${p.verified_progress_percentage ?? p.progress_percentage}% verified progress (${p.sub_county} · ${p.ward}).`,
        });
      }

      if (!isClosed && p.expected_end_date) {
        const endTs = new Date(p.expected_end_date).getTime();
        if (!Number.isNaN(endTs)) {
          if (endTs < now && st !== 'delayed') {
            alerts.push({
              id: `alt-exp-${p.id}`,
              projectId: p.id,
              projectCode: p.project_code,
              projectTitle: p.title,
              docketId: p.docket_id,
              alertType: 'upcoming_deadline',
              severity: 'high',
              title: 'Expected Completion Date Elapsed',
              detail: `Expected completion ${p.expected_end_date} has passed while status remains "${st}".`,
            });
          } else if (endTs >= now && endTs - now <= fourteenDaysMs) {
            alerts.push({
              id: `alt-due-${p.id}`,
              projectId: p.id,
              projectCode: p.project_code,
              projectTitle: p.title,
              docketId: p.docket_id,
              alertType: 'upcoming_deadline',
              severity: 'medium',
              title: 'Upcoming Completion Deadline (<= 14d)',
              detail: `Target completion is ${p.expected_end_date}. Currently at ${p.verified_progress_percentage ?? p.progress_percentage}% verified completion.`,
            });
          }
        }
      }

      if (Number(p.unverified_updates_count || 0) > 0) {
        alerts.push({
          id: `alt-unv-${p.id}`,
          projectId: p.id,
          projectCode: p.project_code,
          projectTitle: p.title,
          docketId: p.docket_id,
          alertType: 'unverified_submissions',
          severity: 'medium',
          title: `${p.unverified_updates_count} Unverified Field Submission(s)`,
          detail: `Field Officer/Engineer submitted progress evidence awaiting supervisor verification.`,
        });
      }

      if ((st === 'ongoing' || st === 'under_inspection') && p.last_update_at) {
        const lastTs = new Date(p.last_update_at).getTime();
        if (!Number.isNaN(lastTs) && now - lastTs > thirtyDaysMs) {
          alerts.push({
            id: `alt-stale-${p.id}`,
            projectId: p.id,
            projectCode: p.project_code,
            projectTitle: p.title,
            docketId: p.docket_id,
            alertType: 'missing_field_updates',
            severity: 'medium',
            title: 'Missing Field Update (> 30 days)',
            detail: `No progress update submitted since ${p.last_update_at.slice(0, 10)}.`,
          });
        }
      }

      if ((st === 'ongoing' || st === 'under_inspection') && !p.last_inspection_date) {
        alerts.push({
          id: `alt-insp-${p.id}`,
          projectId: p.id,
          projectCode: p.project_code,
          projectTitle: p.title,
          docketId: p.docket_id,
          alertType: 'overdue_inspection',
          severity: 'medium',
          title: 'Pending Field Technical Inspection',
          detail: `Active project has no filed site inspection report yet.`,
        });
      }

      const budget = Number(p.budget_allocated) || 0;
      const exp = Number(p.expenditure_to_date) || 0;
      if (budget > 0 && exp / budget >= 0.85 && (Number(p.verified_progress_percentage) || 0) < 75 && !isClosed) {
        alerts.push({
          id: `alt-bgt-${p.id}`,
          projectId: p.id,
          projectCode: p.project_code,
          projectTitle: p.title,
          docketId: p.docket_id,
          alertType: 'budget_threshold',
          severity: 'high',
          title: 'Budget Threshold Warning (>= 85% Spent)',
          detail: `${Math.round((exp / budget) * 100)}% of budget absorbed vs ${p.verified_progress_percentage ?? p.progress_percentage}% verified physical progress.`,
        });
      }

      if (!isClosed && Number(p.document_count || 0) === 0 && ['approved', 'ongoing', 'under_inspection'].includes(st)) {
        alerts.push({
          id: `alt-doc-${p.id}`,
          projectId: p.id,
          projectCode: p.project_code,
          projectTitle: p.title,
          docketId: p.docket_id,
          alertType: 'missing_documentation',
          severity: 'medium',
          title: 'Outstanding Project Documentation',
          detail: `No contract, approved budget, or inspection dossier uploaded to document repository.`,
        });
      }
    }

    const totalCount = projects.length;

    return {
      summary: {
        totalProjects: totalCount,
        planning: statusCounts.planning || 0,
        submittedForReview: statusCounts.submitted_for_review || 0,
        approved: statusCounts.approved || 0,
        ongoing: statusCounts.ongoing || 0,
        underInspection: statusCounts.under_inspection || 0,
        completed: (statusCounts.completed || 0) + (statusCounts.handed_over || 0),
        handedOver: statusCounts.handed_over || 0,
        delayed: statusCounts.delayed || 0,
        suspended: statusCounts.suspended || 0,
        cancelled: statusCounts.cancelled || 0,
        requiresIntervention: statusCounts.requires_intervention || 0,
        totalApprovedBudget,
        totalContractSum,
        actualExpenditure,
        remainingCommitments,
        remainingBalance: Math.max(0, totalApprovedBudget - actualExpenditure - remainingCommitments),
        avgPhysicalProgress: totalCount > 0 ? Math.round(sumPhysicalProgress / totalCount) : 0,
        avgVerifiedProgress: totalCount > 0 ? Math.round(sumVerifiedProgress / totalCount) : 0,
        geolocatedCount: projects.filter(p => p.latitude !== null && p.longitude !== null).length,
      },
      statusCounts,
      bySubCounty: Array.from(bySubCountyMap.values()).map(s => ({
        ...s,
        avgVerifiedProgress: s.count > 0 ? Math.round(s.verifiedProgressSum / s.count) : 0,
      })),
      byWard: Array.from(byWardMap.values())
        .map(w => ({
          ...w,
          avgProgress: w.count > 0 ? Math.round(w.avgProgressSum / w.count) : 0,
        }))
        .sort((a, b) => b.count - a.count),
      byCategory: Array.from(byCategoryMap.values())
        .map(c => ({
          ...c,
          avgVerifiedProgress: c.count > 0 ? Math.round(c.verifiedProgressSum / c.count) : 0,
        }))
        .sort((a, b) => b.count - a.count),
      byDocket: Array.from(byDocketMap.values()).sort((a, b) => b.count - a.count),
      alerts,
      alertCounts: {
        total: alerts.length,
        critical: alerts.filter(a => a.severity === 'critical').length,
        high: alerts.filter(a => a.severity === 'high').length,
        unverifiedSubmissions: alerts.filter(a => a.alertType === 'unverified_submissions').length,
      },
    };
  }

  static getContractorsSummary(filters: { docketId?: string; subCounty?: string; search?: string }, actor: UserSession) {
    const projects = this.getScopedProjectList(filters, actor);
    const map = new Map<
      string,
      {
        contractorName: string;
        contractorPin: string | null;
        contractorContact: string | null;
        agenciesSet: Set<string>;
        docketsSet: Set<string>;
        projectCount: number;
        completedCount: number;
        ongoingCount: number;
        delayedCount: number;
        totalContractValue: number;
        totalActualExpenditure: number;
        avgProgressSum: number;
        projects: Array<{
          id: string;
          project_code: string;
          title: string;
          status: string;
          docket_abbreviation?: string;
          sub_county: string;
          ward: string;
          budget_allocated: number;
          verified_progress_percentage: number;
          expected_end_date: string | null;
        }>;
      }
    >();

    for (const p of projects) {
      const name = (p.contractor_name || p.implementing_agency || '').trim();
      if (!name) continue;
      const key = name.toLowerCase();
      let entry = map.get(key);
      if (!entry) {
        entry = {
          contractorName: name,
          contractorPin: p.contractor_pin || null,
          contractorContact: p.contractor_contact || null,
          agenciesSet: new Set<string>(),
          docketsSet: new Set<string>(),
          projectCount: 0,
          completedCount: 0,
          ongoingCount: 0,
          delayedCount: 0,
          totalContractValue: 0,
          totalActualExpenditure: 0,
          avgProgressSum: 0,
          projects: [],
        };
      }
      entry.projectCount += 1;
      if (p.status === 'completed' || p.status === 'handed_over') entry.completedCount += 1;
      if (p.status === 'ongoing' || p.status === 'under_inspection') entry.ongoingCount += 1;
      if (p.status === 'delayed' || p.status === 'requires_intervention') entry.delayedCount += 1;
      entry.totalContractValue += Number(p.contract_sum) || Number(p.budget_allocated) || 0;
      entry.totalActualExpenditure += Number(p.expenditure_to_date) || 0;
      entry.avgProgressSum += Number(p.verified_progress_percentage ?? p.progress_percentage) || 0;
      if (!entry.contractorPin && p.contractor_pin) entry.contractorPin = p.contractor_pin;
      if (!entry.contractorContact && p.contractor_contact) entry.contractorContact = p.contractor_contact;
      if (p.implementing_agency && String(p.implementing_agency).trim()) {
        entry.agenciesSet.add(String(p.implementing_agency).trim());
      }
      if (p.docket_abbreviation || p.docket_id) {
        entry.docketsSet.add(String(p.docket_abbreviation || p.docket_id));
      }
      entry.projects.push({
        id: p.id,
        project_code: p.project_code,
        title: p.title,
        status: p.status,
        docket_abbreviation: p.docket_abbreviation || p.docket_id,
        sub_county: p.sub_county,
        ward: p.ward,
        budget_allocated: Number(p.budget_allocated) || Number(p.contract_sum) || 0,
        verified_progress_percentage: Number(p.verified_progress_percentage ?? p.progress_percentage) || 0,
        expected_end_date: p.expected_end_date || null,
      });
      map.set(key, entry);
    }

    return Array.from(map.values())
      .map(({ agenciesSet, docketsSet, avgProgressSum, ...rest }) => ({
        ...rest,
        implementingAgencies: Array.from(agenciesSet),
        dockets: Array.from(docketsSet),
        avgVerifiedProgress: rest.projectCount > 0 ? Math.round(avgProgressSum / rest.projectCount) : 0,
      }))
      .sort((a, b) => b.totalContractValue - a.totalContractValue);
  }
}
