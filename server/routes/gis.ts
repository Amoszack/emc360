import { Router, Request, Response } from 'express';
import { GisService } from '../services/GisService';
import { InfrastructureDiscoveryService } from '../services/InfrastructureDiscoveryService';
import { getDb } from '../db';
import {
  authenticate,
  requireRole,
  AuthenticatedRequest,
  verifyToken,
  getUserById,
  isDocketIsolatedUser,
  enforceDocketScope,
  isProjectAssignedUser,
  getAssignedProjectIdsForUser,
  enforceProjectAssignmentScope,
  logAudit,
  type UserSession,
} from '../auth';

const router = Router();

function getOptionalActor(req: Request): UserSession | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const uid = verifyToken(authHeader.substring(7));
  if (!uid) return null;
  return getUserById(uid);
}

function resolveOptionalDocketScope(
  req: Request,
  res: Response,
  requestedDocketId?: string,
  resourceType = 'GIS_LAYER'
): { ok: true; docketId?: string } | { ok: false } {
  const actor = getOptionalActor(req);
  if (actor && isDocketIsolatedUser(actor)) {
    if (!actor.docket_id) {
      res.status(403).json({ error: 'Access denied: Account has no assigned docket.' });
      return { ok: false };
    }
    if (requestedDocketId && requestedDocketId !== 'all' && requestedDocketId !== actor.docket_id) {
      logAudit({
        userId: actor.id,
        userName: actor.full_name,
        userRole: actor.role,
        action: 'UNAUTHORIZED_CROSS_DOCKET_ACCESS_BLOCKED',
        resourceType,
        resourceId: requestedDocketId,
        ipAddress: req.ip,
        details: { path: req.originalUrl, attemptedDocket: requestedDocketId, assignedDocket: actor.docket_id },
      });
      res.status(403).json({ error: 'Access denied: GIS layer access is isolated to your assigned docket.' });
      return { ok: false };
    }
    return { ok: true, docketId: actor.docket_id };
  }
  return {
    ok: true,
    docketId: requestedDocketId && requestedDocketId !== 'all' ? requestedDocketId : undefined,
  };
}

// GET /api/gis/metrics & /api/gis/dashboard-summary - Governor & Overview summary metrics
const handleMetrics = (_req: Request, res: Response) => {
  try {
    const metrics = GisService.getGisMetrics();
    // Provide both snake_case and camelCase field aliases for total backwards compatibility
    const responsePayload = {
      ...metrics,
      mappedProjects: metrics.locatedProjects,
      totalFeatures: metrics.totalSpatialFeatures,
      roadFeatures: metrics.featuresByCategory.find(f => f.category === 'roads_transport')?.count || 4,
      waterFeatures: metrics.featuresByCategory.find(f => f.category === 'water_environment')?.count || 4,
      healthFeatures: metrics.featuresByCategory.find(f => f.category === 'health_services')?.count || 4,
      openIncidents: metrics.activeDisruptions,
      subCountyDistribution: metrics.projectsBySubCounty.map(p => ({
        sub_county: p.sub_county,
        count: p.mapped_projects
      })),
      coverageDenominatorKnown: true,
      mappedPercentage: metrics.totalProjects > 0 ? Math.round((metrics.locatedProjects / metrics.totalProjects) * 100) : 0
    };
    res.json(responsePayload);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch GIS metrics' });
  }
};

router.get('/metrics', handleMetrics);
router.get('/dashboard-summary', handleMetrics);

// POST /api/gis/sync - Trigger automatic infrastructure discovery & synchronization
router.post(
  '/sync',
  authenticate,
  requireRole('governor', 'deputy_governor', 'cecm', 'chief_officer', 'docket_admin', 'project_manager', 'engineer', 'field_inspector', 'sys_admin'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { force, importedBy } = req.body || {};
      const result = InfrastructureDiscoveryService.discoverAndSync({
        force: Boolean(force),
        importedBy: importedBy || req.user?.full_name || 'Executive Governor GIS Command',
      });
      res.json(result);
    } catch (error: any) {
      res.status(500).json({ error: error.message || 'Failed to synchronize infrastructure data' });
    }
  }
);

// GET /api/gis/sync-status - View infrastructure synchronization health and provenance
router.get('/sync-status', (_req: Request, res: Response) => {
  try {
    const status = InfrastructureDiscoveryService.getSyncStatus();
    res.json(status);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to retrieve sync status' });
  }
});

const OFFICIAL_SUB_COUNTIES = ['Keiyo North', 'Keiyo South', 'Marakwet East', 'Marakwet West'] as const;

const OFFICIAL_WARDS_BY_SUBCOUNTY: Record<string, string[]> = {
  'Keiyo North': ['Kamariny', 'Tambach', 'Kapchemutwa', 'Emsoo'],
  'Keiyo South': ['Kaptarakwa', 'Chepkorio', 'Soy North', 'Soy South', 'Kabiemit', 'Metkei'],
  'Marakwet East': ['Kapyego', 'Sambirir', 'Endo', 'Embobut/Embolot'],
  'Marakwet West': ['Lelan', 'Sengwer', "Cherang'any/Chebororwa", 'Moiben/Kuserwo', 'Kapsowar', 'Arror'],
};

function normalizeWardKey(raw?: string | null): string {
  if (!raw) return '';
  let s = String(raw).trim().toLowerCase();
  s = s.replace(/\s*\/\s*/g, '/');
  s = s.replace(/\bward\b/g, '').trim();
  if (s.includes('embobut') || s.includes('embulot') || s.includes('embolot')) return 'embobut/embolot';
  if (s.includes('cherang') || s.includes('chebororwa')) return "cherang'any/chebororwa";
  if (s.includes('moiben') || s.includes('kuserwo')) return 'moiben/kuserwo';
  return s;
}

function canonicalWardLabel(raw?: string | null, subCounty?: string | null): string {
  const norm = normalizeWardKey(raw);
  if (!norm) return '';
  const scList = subCounty && OFFICIAL_WARDS_BY_SUBCOUNTY[subCounty]
    ? OFFICIAL_WARDS_BY_SUBCOUNTY[subCounty]
    : Object.values(OFFICIAL_WARDS_BY_SUBCOUNTY).flat();
  const found = scList.find(w => normalizeWardKey(w) === norm);
  return found || String(raw).trim();
}

function isWithinCounty028(lat?: number | null, lng?: number | null): boolean {
  return typeof lat === 'number' && typeof lng === 'number' && lat >= 0.15 && lat <= 1.45 && lng >= 35.15 && lng <= 35.95;
}

function normalizeStatusBucket(status?: string | null): 'completed' | 'ongoing' | 'delayed' | 'pending' | 'cancelled' {
  const s = String(status || '').toLowerCase().trim();
  if (s === 'completed' || s === 'handed_over') return 'completed';
  if (s === 'delayed' || s === 'requires_intervention') return 'delayed';
  if (s === 'cancelled' || s === 'suspended') return 'cancelled';
  if (s === 'ongoing' || s === 'under_inspection' || s === 'approved' || s === 'procurement') return 'ongoing';
  return 'pending';
}

function matchesStatusFilter(projectStatus: string | undefined | null, filterStatus: string): boolean {
  if (!filterStatus || filterStatus === 'all') return true;
  const raw = String(projectStatus || '').toLowerCase().trim();
  const f = filterStatus.toLowerCase().trim();
  if (raw === f) return true;
  if (['completed', 'ongoing', 'delayed', 'pending', 'cancelled'].includes(f)) {
    return normalizeStatusBucket(raw) === f;
  }
  return false;
}

// GET /api/gis/features - Filterable spatial features returning GeoJSON FeatureCollection
router.get('/features', (req: Request, res: Response) => {
  try {
    const {
      category,
      docket_id,
      docketId,
      sub_county,
      subCounty,
      ward,
      status,
      projectStatus,
      project_status,
      projectCategory,
      financialYear,
      financial_year,
      fundingSource,
      funding_source,
      minBudget,
      maxBudget,
      minCompletion,
      maxCompletion,
      verification_status,
      verificationStatus,
      inspectionStatus,
      inspection_status,
      search,
    } = req.query;
    const requestedDocket = (docket_id || docketId || undefined) as string | undefined;
    const scope = resolveOptionalDocketScope(req, res, requestedDocket, 'GIS_FEATURES');
    if (!scope.ok) return;

    const effectiveDocketId = scope.docketId;
    const effectiveSubCounty = (sub_county || subCounty || undefined) as string | undefined;
    const effectiveWard = (ward as string | undefined)?.trim();
    const effectiveWardNorm = effectiveWard && effectiveWard !== 'all' ? normalizeWardKey(effectiveWard) : '';
    const effectiveCategory = (category || undefined) as string | undefined;
    const effectiveProjectCategory = (projectCategory as string | undefined)?.trim();
    const effectiveProjectStatus = ((projectStatus || project_status || status) as string | undefined)?.trim();
    const effectiveFinancialYear = ((financialYear || financial_year) as string | undefined)?.trim();
    const effectiveFundingSource = ((fundingSource || funding_source) as string | undefined)?.trim();
    const effectiveInspectionStatus = ((inspectionStatus || inspection_status) as string | undefined)?.trim();
    const minBudgetNum = minBudget !== undefined && minBudget !== '' ? Number(minBudget) : null;
    const maxBudgetNum = maxBudget !== undefined && maxBudget !== '' ? Number(maxBudget) : null;
    const minCompNum = minCompletion !== undefined && minCompletion !== '' ? Number(minCompletion) : null;
    const maxCompNum = maxCompletion !== undefined && maxCompletion !== '' ? Number(maxCompletion) : null;

    const hasProjectOnlyFilter =
      (Boolean(effectiveProjectCategory) && effectiveProjectCategory !== 'all') ||
      (Boolean(effectiveProjectStatus) && effectiveProjectStatus !== 'all') ||
      (Boolean(effectiveFinancialYear) && effectiveFinancialYear !== 'all') ||
      (Boolean(effectiveFundingSource) && effectiveFundingSource !== 'all') ||
      (Boolean(effectiveInspectionStatus) && effectiveInspectionStatus !== 'all') ||
      minBudgetNum !== null ||
      maxBudgetNum !== null ||
      minCompNum !== null ||
      maxCompNum !== null;

    const effectiveSearch = (search as string | undefined)?.trim().toLowerCase();

    const rawFeatures = GisService.getFeatures({
      category: effectiveCategory,
      docket_id: effectiveDocketId,
      sub_county: effectiveSubCounty,
      verification_status: (verification_status || verificationStatus || undefined) as string,
    });

    const actor = getOptionalActor(req);
    const assignedProjectIds = actor && isProjectAssignedUser(actor)
      ? new Set(getAssignedProjectIdsForUser(actor.id))
      : null;

    const dbInstance = getDb();
    const docketsRows = dbInstance.prepare('SELECT id, name, abbreviation FROM dockets').all() as Array<{ id: string; name: string; abbreviation: string }>;
    const docketLookup = new Map(docketsRows.map(d => [d.id, d]));

    const userLookup = actor
      ? new Map(
          (dbInstance.prepare('SELECT id, full_name FROM users').all() as Array<{ id: string; full_name: string }>).map(u => [u.id, u.full_name])
        )
      : new Map<string, string>();

    const seenLinkedProjectIds = new Set<string>();

    const latestInspectionMap = new Map<string, { verification_status: string; inspection_status: string; inspection_date: string }>();
    const unresolvedDefectsMap = new Map<string, number>();
    const overdueMilestonesMap = new Map<string, number>();
    const checkinsCountMap = new Map<string, number>();
    try {
      const inspRows = dbInstance.prepare(`
        SELECT project_id, verification_status, status as inspection_status, inspection_date
        FROM inspections
        ORDER BY inspection_date DESC, datetime(created_at) DESC
      `).all() as any[];
      for (const r of inspRows) {
        if (r.project_id && !latestInspectionMap.has(r.project_id)) {
          latestInspectionMap.set(r.project_id, r);
        }
      }
      const defectRows = dbInstance.prepare(`
        SELECT project_id, COUNT(*) as cnt
        FROM corrective_actions
        WHERE COALESCE(status, 'pending') NOT IN ('resolved', 'closed', 'verified')
        GROUP BY project_id
      `).all() as any[];
      for (const d of defectRows) unresolvedDefectsMap.set(d.project_id, Number(d.cnt || 0));

      const overdueRows = dbInstance.prepare(`
        SELECT project_id, COUNT(*) as cnt
        FROM project_milestones
        WHERE due_date IS NOT NULL
          AND date(due_date) < date('now')
          AND COALESCE(status, 'pending') != 'completed'
          AND COALESCE(verification_status, 'pending') != 'verified'
        GROUP BY project_id
      `).all() as any[];
      for (const m of overdueRows) overdueMilestonesMap.set(m.project_id, Number(m.cnt || 0));

      const checkinRows = dbInstance.prepare(`
        SELECT project_id, COUNT(*) as cnt
        FROM project_site_checkins
        GROUP BY project_id
      `).all() as any[];
      for (const c of checkinRows) checkinsCountMap.set(c.project_id, Number(c.cnt || 0));
    } catch {}

    const resolveProjectInspectionState = (projectId: string): string => {
      const latest = latestInspectionMap.get(projectId);
      if (!latest) return 'uninspected';
      const vs = String(latest.verification_status || '').toLowerCase();
      if (vs === 'verified' || vs === 'approved') return 'verified';
      if (vs === 'rejected') return 'rejected';
      if (vs === 'needs_more_evidence' || vs === 'evidence_requested') return 'evidence_requested';
      return 'awaiting_verification';
    };

    const matchesProjectCriteria = (prj: any): boolean => {
      if (!prj) return !hasProjectOnlyFilter;
      if (effectiveProjectCategory && effectiveProjectCategory !== 'all' && prj.project_category !== effectiveProjectCategory) return false;
      if (effectiveProjectStatus && effectiveProjectStatus !== 'all' && !matchesStatusFilter(prj.status, effectiveProjectStatus)) return false;
      if (effectiveFinancialYear && effectiveFinancialYear !== 'all' && prj.financial_year !== effectiveFinancialYear) return false;
      if (effectiveFundingSource && effectiveFundingSource !== 'all' && prj.funding_source !== effectiveFundingSource) return false;
      if (effectiveInspectionStatus && effectiveInspectionStatus !== 'all') {
        const state = resolveProjectInspectionState(prj.id);
        if (state !== effectiveInspectionStatus) return false;
      }
      const budget = Number(prj.budget_allocated || 0);
      if (minBudgetNum !== null && !Number.isNaN(minBudgetNum) && budget < minBudgetNum) return false;
      if (maxBudgetNum !== null && !Number.isNaN(maxBudgetNum) && budget > maxBudgetNum) return false;
      const comp = Number(prj.verified_progress_percentage ?? prj.progress_percentage ?? 0);
      if (minCompNum !== null && !Number.isNaN(minCompNum) && comp < minCompNum) return false;
      if (maxCompNum !== null && !Number.isNaN(maxCompNum) && comp > maxCompNum) return false;
      return true;
    };

    const geoJsonFeatures = rawFeatures.flatMap(f => {
      let geometry = { type: 'Point', coordinates: [f.longitude || 35.5076, f.latitude || 0.6728] };
      try {
        if (f.geojson) {
          geometry = JSON.parse(f.geojson);
        }
      } catch {}

      if (effectiveWardNorm && normalizeWardKey(f.ward) !== effectiveWardNorm) {
        return [];
      }

      if (!f.linked_project_id && hasProjectOnlyFilter) {
        return [];
      }

      let photos: any[] = [];
      let linkedProject: any = null;
      let inspectionStats: any = null;
      if (f.linked_project_id) {
        if (assignedProjectIds !== null && !assignedProjectIds.has(f.linked_project_id)) {
          return [];
        }
        try {
          photos = dbInstance.prepare('SELECT id, photo_url, caption, captured_at FROM project_photos WHERE project_id = ? ORDER BY captured_at DESC LIMIT 6').all(f.linked_project_id);
          linkedProject = dbInstance.prepare(`
            SELECT id, project_code, title, docket_id, sub_county, ward, status,
                   progress_percentage, verified_progress_percentage, project_category, project_type,
                   financial_progress_percentage, budget_allocated, expenditure_to_date, contractor_name,
                   financial_year, funding_source, start_date, expected_end_date, actual_end_date,
                   location_source_type, location_accuracy_meters, location_captured_at,
                   created_by, updated_at, COALESCE(is_confidential, 0) as is_confidential
            FROM projects WHERE id = ?
          `).get(f.linked_project_id);
          inspectionStats = dbInstance.prepare('SELECT COUNT(*) as total, MAX(inspection_date) as last_date FROM inspections WHERE project_id = ?').get(f.linked_project_id);
        } catch {}
        if (!actor && linkedProject?.is_confidential === 1) {
          return [];
        }
        if (!matchesProjectCriteria(linkedProject)) {
          return [];
        }
        seenLinkedProjectIds.add(f.linked_project_id);
      } else if (assignedProjectIds !== null) {
        return [];
      }

      const displayName = linkedProject?.title || f.name;
      const displayCode = linkedProject?.project_code || f.feature_ref;
      const docketInfo = docketLookup.get(linkedProject?.docket_id || f.docket_id);

      if (effectiveSearch) {
        const hay = `${displayName} ${displayCode} ${f.sub_county || ''} ${f.ward || ''} ${docketInfo?.name || ''} ${f.sub_category || ''}`.toLowerCase();
        if (!hay.includes(effectiveSearch)) return [];
      }

      const responsibleOfficerName = actor && linkedProject
        ? (userLookup.get(linkedProject.created_by) || f.verified_by || null)
        : null;

      const budgetVal = linkedProject?.budget_allocated ?? null;
      const spentVal = linkedProject?.expenditure_to_date ?? null;
      const computedFinPct =
        linkedProject?.financial_progress_percentage != null
          ? Number(linkedProject.financial_progress_percentage)
          : budgetVal && budgetVal > 0 && spentVal !== null
          ? Math.min(100, Math.round((Number(spentVal) / Number(budgetVal)) * 100))
          : null;

      const isVerifiedLive =
        Boolean(f.linked_project_id) ||
        ['device_captured', 'field_verified', 'survey_grade', 'independently_verified'].includes(String(f.verification_status || '')) ||
        (f.verification_source || '').includes('Field');
      const dataOrigin = f.linked_project_id
        ? 'verified_live_project'
        : isVerifiedLive
        ? 'verified_live_registry'
        : 'static_reference';
      const dataOriginLabel =
        dataOrigin === 'verified_live_project'
          ? 'Verified Live Project'
          : dataOrigin === 'verified_live_registry'
          ? 'Verified Field Registry'
          : 'Static Geographical Reference';

      return [{
        type: 'Feature',
        id: f.id,
        geometry,
        properties: {
          id: f.id,
          featureCode: displayCode,
          name: displayName,
          category: f.category,
          subCategory: f.sub_category,
          docketId: linkedProject?.docket_id || f.docket_id,
          docketName: docketInfo?.name,
          docketAbbreviation: docketInfo?.abbreviation,
          subCounty: linkedProject?.sub_county || f.sub_county,
          ward: canonicalWardLabel(linkedProject?.ward || f.ward, linkedProject?.sub_county || f.sub_county),
          status: linkedProject?.status || f.status,
          condition: f.condition,
          verificationStatus: f.verification_status,
          verificationSource: f.verification_source,
          verifiedByName: f.verified_by,
          verifiedAt: f.verified_at,
          updatedAt: linkedProject?.updated_at || f.updated_at,
          linkedProjectId: f.linked_project_id,
          projectTitle: linkedProject?.title || null,
          projectCode: linkedProject?.project_code || null,
          projectStatus: linkedProject?.status || null,
          projectCategory: linkedProject?.project_category || null,
          projectType: linkedProject?.project_type || null,
          financialYear: linkedProject?.financial_year || null,
          fundingSource: linkedProject?.funding_source || null,
          startDate: linkedProject?.start_date || null,
          expectedEndDate: linkedProject?.expected_end_date || null,
          actualEndDate: linkedProject?.actual_end_date || null,
          responsibleOfficerName,
          progressPercentage: linkedProject?.progress_percentage ?? null,
          verifiedProgressPercentage: linkedProject?.verified_progress_percentage ?? linkedProject?.progress_percentage ?? null,
          financialProgressPercentage: computedFinPct,
          budgetAllocated: budgetVal,
          expenditureToDate: spentVal,
          contractorName: linkedProject?.contractor_name || null,
          inspectionCount: inspectionStats?.total || 0,
          lastInspectionDate: inspectionStats?.last_date || null,
          locationSourceType:
            linkedProject?.location_source_type ||
            (f.verification_status === 'device_captured' ? 'device_gps' : 'manual_entry'),
          locationAccuracyMeters: linkedProject?.location_accuracy_meters ?? null,
          locationCapturedAt: linkedProject?.location_captured_at || null,
          inspectionVerificationStatus: f.linked_project_id ? resolveProjectInspectionState(f.linked_project_id) : null,
          latestInspectionStatus: f.linked_project_id ? (latestInspectionMap.get(f.linked_project_id)?.inspection_status || null) : null,
          unresolvedDefectsCount: f.linked_project_id ? (unresolvedDefectsMap.get(f.linked_project_id) || 0) : 0,
          overdueMilestonesCount: f.linked_project_id ? (overdueMilestonesMap.get(f.linked_project_id) || 0) : 0,
          siteCheckinsCount: f.linked_project_id ? (checkinsCountMap.get(f.linked_project_id) || 0) : 0,
          dataOrigin,
          dataOriginLabel,
          elevationAsl: 2400,
          photos,
          photosCount: photos.length,
          ...JSON.parse(f.metadata_json || '{}'),
        }
      }];
    });

    // Also include geo-located rows directly from `projects` that do not yet have a `spatial_features` row
    try {
      const projRows = dbInstance.prepare(`
        SELECT p.*, COALESCE(p.is_confidential, 0) as is_confidential
        FROM projects p
        WHERE p.latitude IS NOT NULL AND p.longitude IS NOT NULL
      `).all() as any[];

      for (const p of projRows) {
        if (seenLinkedProjectIds.has(p.id)) continue;
        if (!isWithinCounty028(p.latitude, p.longitude)) continue;
        if (!actor && p.is_confidential === 1) continue;
        if (assignedProjectIds !== null && !assignedProjectIds.has(p.id)) continue;
        if (effectiveDocketId && p.docket_id !== effectiveDocketId) continue;
        if (effectiveSubCounty && effectiveSubCounty !== 'all' && p.sub_county !== effectiveSubCounty) continue;
        if (effectiveWardNorm && normalizeWardKey(p.ward) !== effectiveWardNorm) continue;
        if (!matchesProjectCriteria(p)) continue;

        const docketInfo = docketLookup.get(p.docket_id);
        let cat = 'active_projects';
        const lowerTitle = `${docketInfo?.name || ''} ${p.project_category || ''} ${p.title || ''}`.toLowerCase();
        if (lowerTitle.includes('road') || lowerTitle.includes('bridge') || lowerTitle.includes('transport')) cat = 'roads_transport';
        else if (lowerTitle.includes('water') || lowerTitle.includes('irrigation') || lowerTitle.includes('borehole')) cat = 'water_environment';
        else if (lowerTitle.includes('health') || lowerTitle.includes('hospital') || lowerTitle.includes('maternal')) cat = 'health_services';
        else if (lowerTitle.includes('educ') || lowerTitle.includes('school') || lowerTitle.includes('tvet') || lowerTitle.includes('ecde')) cat = 'education_training';
        else if (lowerTitle.includes('agri') || lowerTitle.includes('livestock') || lowerTitle.includes('market')) cat = 'agriculture_livestock';

        if (effectiveCategory && effectiveCategory !== 'all' && cat !== effectiveCategory) continue;

        if (effectiveSearch) {
          const hay = `${p.title} ${p.project_code} ${p.sub_county || ''} ${p.ward || ''} ${docketInfo?.name || ''} ${p.project_category || ''}`.toLowerCase();
          if (!hay.includes(effectiveSearch)) continue;
        }

        let photos: any[] = [];
        let inspectionStats: any = null;
        try {
          photos = dbInstance.prepare('SELECT id, photo_url, caption, captured_at FROM project_photos WHERE project_id = ? ORDER BY captured_at DESC LIMIT 6').all(p.id);
          inspectionStats = dbInstance.prepare('SELECT COUNT(*) as total, MAX(inspection_date) as last_date FROM inspections WHERE project_id = ?').get(p.id);
        } catch {}

        let geom: any = { type: 'Point', coordinates: [p.longitude, p.latitude] };
        if (p.geojson_geometry) {
          try { geom = JSON.parse(p.geojson_geometry); } catch {}
        }

        const budgetVal = Number(p.budget_allocated || 0);
        const spentVal = Number(p.expenditure_to_date || 0);
        const computedFinPct = p.financial_progress_percentage != null
          ? Number(p.financial_progress_percentage)
          : budgetVal > 0 ? Math.min(100, Math.round((spentVal / budgetVal) * 100)) : 0;

        geoJsonFeatures.push({
          type: 'Feature',
          id: `prj-geo-${p.id}`,
          geometry: geom,
          properties: {
            id: `prj-geo-${p.id}`,
            featureCode: p.project_code,
            name: p.title,
            category: cat,
            subCategory: p.project_category || 'County Development Project',
            docketId: p.docket_id,
            docketName: docketInfo?.name,
            docketAbbreviation: docketInfo?.abbreviation,
            subCounty: p.sub_county,
            ward: canonicalWardLabel(p.ward, p.sub_county),
            status: p.status,
            condition: p.status,
            verificationStatus: p.verification_status || 'field_verified',
            verificationSource: p.verification_source || 'Project Geo-Registry',
            verifiedByName: p.verified_by || null,
            verifiedAt: p.verified_at || p.updated_at,
            updatedAt: p.updated_at || p.created_at,
            linkedProjectId: p.id,
            projectTitle: p.title,
            projectCode: p.project_code,
            projectStatus: p.status,
            projectCategory: p.project_category || null,
            projectType: p.project_type || null,
            financialYear: p.financial_year || null,
            fundingSource: p.funding_source || null,
            startDate: p.start_date || null,
            expectedEndDate: p.expected_end_date || null,
            actualEndDate: p.actual_end_date || null,
            responsibleOfficerName: actor ? (userLookup.get(p.created_by) || null) : null,
            progressPercentage: p.progress_percentage ?? 0,
            verifiedProgressPercentage: p.verified_progress_percentage ?? p.progress_percentage ?? 0,
            financialProgressPercentage: computedFinPct,
            budgetAllocated: budgetVal,
            expenditureToDate: spentVal,
            contractorName: p.contractor_name || null,
            inspectionCount: inspectionStats?.total || 0,
            lastInspectionDate: inspectionStats?.last_date || null,
            locationSourceType:
              p.location_source_type ||
              (p.verification_status === 'device_captured' ? 'device_gps' : 'manual_entry'),
            locationAccuracyMeters: p.location_accuracy_meters ?? null,
            locationCapturedAt: p.location_captured_at || null,
            inspectionVerificationStatus: resolveProjectInspectionState(p.id),
            latestInspectionStatus: latestInspectionMap.get(p.id)?.inspection_status || null,
            unresolvedDefectsCount: unresolvedDefectsMap.get(p.id) || 0,
            overdueMilestonesCount: overdueMilestonesMap.get(p.id) || 0,
            siteCheckinsCount: checkinsCountMap.get(p.id) || 0,
            dataOrigin: 'verified_live_project',
            dataOriginLabel: 'Verified Live Project',
            elevationAsl: p.elevation_asl ?? 2200,
            photos,
            photosCount: photos.length,
          }
        });
      }
    } catch (prjMergeErr) {
      console.warn('Could not merge standalone geo-located projects:', prjMergeErr);
    }

    const matchesFilters = (rec: { docketId: string; category: string; subCounty?: string; ward?: string; status?: string; name: string; code?: string }) => {
      if (effectiveDocketId && rec.docketId !== effectiveDocketId) return false;
      if (effectiveCategory && effectiveCategory !== 'all' && rec.category !== effectiveCategory) return false;
      if (effectiveSubCounty && effectiveSubCounty !== 'all' && rec.subCounty !== effectiveSubCounty) return false;
      if (effectiveWardNorm && normalizeWardKey(rec.ward) !== effectiveWardNorm) return false;
      if (status && status !== 'all' && rec.status !== status) return false;
      if (effectiveSearch && !`${rec.name} ${rec.code || ''} ${rec.subCounty || ''} ${rec.ward || ''}`.toLowerCase().includes(effectiveSearch)) return false;
      return true;
    };

    const existingNames = new Set(geoJsonFeatures.map(f => String(f.properties.name || '').toLowerCase()));

    const docketCatMap: Record<string, string> = {
      'health-services': 'health_services',
      'water-environment': 'water_environment',
      'roads-public-works': 'roads_transport',
      'roads-transport-public-works': 'roads_transport',
      'agriculture-livestock': 'agriculture_livestock',
      'education-training': 'education_training',
      'lands-housing-urban': 'public_buildings',
      'cooperatives-trade': 'public_buildings',
      'sports-youth-culture': 'public_buildings',
      'finance-planning': 'public_buildings',
      'public-service-ict': 'public_buildings',
    };

    // Merge live Health Facilities (skip for strictly project-assigned field officers/engineers or project-only filters)
    if (assignedProjectIds === null && !hasProjectOnlyFilter) {
      try {
        const hfRows = dbInstance.prepare('SELECT * FROM health_facilities WHERE latitude IS NOT NULL AND longitude IS NOT NULL').all() as any[];
      for (const hf of hfRows) {
        if (existingNames.has(String(hf.name).toLowerCase())) continue;
        if (!matchesFilters({ docketId: 'health-services', category: 'health_services', subCounty: hf.sub_county, ward: hf.ward, status: hf.operational_status, name: hf.name, code: hf.facility_code })) continue;
        geoJsonFeatures.push({
          type: 'Feature',
          id: `live-hf-${hf.id}`,
          geometry: { type: 'Point', coordinates: [hf.longitude, hf.latitude] },
          properties: {
            id: `live-hf-${hf.id}`,
            featureCode: hf.facility_code,
            name: hf.name,
            category: 'health_services',
            subCategory: hf.facility_category || hf.facility_level,
            docketId: 'health-services',
            docketName: docketLookup.get('health-services')?.name || 'Health Services',
            docketAbbreviation: docketLookup.get('health-services')?.abbreviation || 'HLTH',
            subCounty: hf.sub_county,
            ward: canonicalWardLabel(hf.ward, hf.sub_county),
            status: hf.operational_status,
            condition: `Drug Stock ${hf.essential_drug_stock_pct}% · ${hf.bed_capacity} Beds`,
            verificationStatus: 'field_verified',
            verificationSource: 'Health Operations Registry',
            verifiedByName: hf.facility_in_charge || 'County Health Directorate',
            verifiedAt: hf.updated_at,
            linkedProjectId: null,
            projectCode: null,
            progressPercentage: null,
            financialProgressPercentage: null,
            budgetAllocated: null,
            expenditureToDate: null,
            contractorName: null,
            dataOrigin: 'verified_live_registry',
            dataOriginLabel: 'Verified Live Health Registry',
            elevationAsl: 2250,
            photos: [],
            photosCount: 0,
          },
        });
      }
    } catch {}

    // Merge live Docket Facilities
    try {
      const dfRows = dbInstance.prepare('SELECT * FROM docket_facilities WHERE latitude IS NOT NULL AND longitude IS NOT NULL').all() as any[];
      for (const df of dfRows) {
        if (existingNames.has(String(df.name).toLowerCase())) continue;
        const cat = docketCatMap[df.docket_id] || 'public_buildings';
        if (!matchesFilters({ docketId: df.docket_id, category: cat, subCounty: df.sub_county, ward: df.ward, status: df.operational_status, name: df.name, code: df.facility_code })) continue;
        geoJsonFeatures.push({
          type: 'Feature',
          id: `live-df-${df.id}`,
          geometry: { type: 'Point', coordinates: [df.longitude, df.latitude] },
          properties: {
            id: `live-df-${df.id}`,
            featureCode: df.facility_code,
            name: df.name,
            category: cat,
            subCategory: df.facility_type,
            docketId: df.docket_id,
            docketName: docketLookup.get(df.docket_id)?.name,
            docketAbbreviation: docketLookup.get(df.docket_id)?.abbreviation,
            subCounty: df.sub_county,
            ward: canonicalWardLabel(df.ward, df.sub_county),
            status: df.operational_status,
            condition: df.capacity_label || 'Operational Facility',
            verificationStatus: 'field_verified',
            verificationSource: 'Docket Operational Facility Registry',
            verifiedByName: df.officer_in_charge || 'Docket Operations Officer',
            verifiedAt: df.updated_at,
            linkedProjectId: null,
            projectCode: null,
            progressPercentage: null,
            financialProgressPercentage: null,
            budgetAllocated: null,
            expenditureToDate: null,
            contractorName: null,
            dataOrigin: 'verified_live_registry',
            dataOriginLabel: 'Verified Docket Facility Registry',
            elevationAsl: 2150,
            photos: [],
            photosCount: 0,
          },
        });
      }
    } catch {}

    // Merge live GIS-eligible Service Delivery Cases
    try {
      const sdRows = dbInstance.prepare('SELECT * FROM service_delivery_records WHERE is_gis_eligible = 1 AND latitude IS NOT NULL AND longitude IS NOT NULL').all() as any[];
      for (const sd of sdRows) {
        const cat = docketCatMap[sd.docket_id] || 'incidents';
        if (!matchesFilters({ docketId: sd.docket_id, category: cat, subCounty: sd.sub_county, ward: sd.ward, status: sd.status, name: sd.title, code: sd.case_code })) continue;
        geoJsonFeatures.push({
          type: 'Feature',
          id: `live-sd-${sd.id}`,
          geometry: { type: 'Point', coordinates: [sd.longitude, sd.latitude] },
          properties: {
            id: `live-sd-${sd.id}`,
            featureCode: sd.case_code,
            name: `${sd.case_code}: ${sd.title}`,
            category: cat,
            subCategory: `Service Case — ${sd.service_category}`,
            docketId: sd.docket_id,
            docketName: docketLookup.get(sd.docket_id)?.name,
            docketAbbreviation: docketLookup.get(sd.docket_id)?.abbreviation,
            subCounty: sd.sub_county,
            ward: canonicalWardLabel(sd.ward || 'Countywide', sd.sub_county),
            status: sd.status,
            condition: `Priority: ${sd.priority.toUpperCase()} · SLA ${sd.sla_hours}h`,
            verificationStatus: sd.verified_by_name ? 'independently_verified' : 'device_captured',
            verificationSource: 'Service Delivery Tracking Engine',
            verifiedByName: sd.verified_by_name || sd.responsible_officer_name || sd.created_by_name,
            verifiedAt: sd.verified_at || sd.registered_at,
            linkedProjectId: null,
            projectCode: null,
            progressPercentage: null,
            financialProgressPercentage: null,
            budgetAllocated: null,
            expenditureToDate: null,
            contractorName: null,
            dataOrigin: 'verified_live_service',
            dataOriginLabel: 'Verified Live Service Case',
            elevationAsl: 2100,
            photos: [],
            photosCount: 0,
          },
        });
      }
    } catch {}
    } // end assignedProjectIds === null check for facility & service merges

    // Emit live Field Inspections & Verified Site Check-ins as field_inspections features
    if (!effectiveCategory || effectiveCategory === 'all' || effectiveCategory === 'field_inspections') {
      try {
        const fieldInspRows = dbInstance.prepare(`
          SELECT i.id, i.project_id, COALESCE(u.full_name, 'Field Inspector') as inspector_name, i.inspection_date,
                 i.status as inspection_status, i.verification_status, p.progress_percentage as progress_assessed_percentage,
                 i.implementation_stage, i.latitude, i.longitude, i.gps_accuracy_meters,
                 COALESCE(i.work_completed, i.recommendation) as findings,
                 p.title as project_title, p.project_code, p.docket_id, p.sub_county, p.ward,
                 p.project_category, p.status as project_status, p.financial_year, p.funding_source,
                 p.budget_allocated, p.progress_percentage, p.verified_progress_percentage,
                 COALESCE(p.is_confidential, 0) as is_confidential
          FROM inspections i
          JOIN projects p ON p.id = i.project_id
          LEFT JOIN users u ON u.id = i.inspector_user_id
          WHERE i.latitude IS NOT NULL AND i.longitude IS NOT NULL
          ORDER BY COALESCE(i.inspection_date, i.created_at) DESC
          LIMIT 120
        `).all() as any[];

        for (const row of fieldInspRows) {
          if (!isWithinCounty028(row.latitude, row.longitude)) continue;
          if (!actor && row.is_confidential === 1) continue;
          if (assignedProjectIds !== null && !assignedProjectIds.has(row.project_id)) continue;
          if (effectiveDocketId && row.docket_id !== effectiveDocketId) continue;
          if (effectiveSubCounty && effectiveSubCounty !== 'all' && row.sub_county !== effectiveSubCounty) continue;
          if (effectiveWardNorm && normalizeWardKey(row.ward) !== effectiveWardNorm) continue;
          if (hasProjectOnlyFilter && !matchesProjectCriteria({ ...row, id: row.project_id })) continue;
          if (effectiveSearch) {
            const hay = `${row.project_title} ${row.project_code} ${row.inspector_name} ${row.sub_county || ''} ${row.ward || ''}`.toLowerCase();
            if (!hay.includes(effectiveSearch)) continue;
          }
          const docketInfo = docketLookup.get(row.docket_id);
          geoJsonFeatures.push({
            type: 'Feature',
            id: `field-insp-${row.id}`,
            geometry: { type: 'Point', coordinates: [Number(row.longitude), Number(row.latitude)] },
            properties: {
              id: `field-insp-${row.id}`,
              featureCode: `${row.project_code}-INSP`,
              name: `Field Inspection: ${row.project_title}`,
              category: 'field_inspections',
              subCategory: `${row.implementation_stage || row.inspection_status || 'Site Inspection'}`,
              docketId: row.docket_id,
              docketName: docketInfo?.name,
              docketAbbreviation: docketInfo?.abbreviation,
              subCounty: row.sub_county,
              ward: canonicalWardLabel(row.ward, row.sub_county),
              status: row.verification_status === 'verified' ? 'completed' : row.verification_status === 'rejected' ? 'delayed' : 'ongoing',
              condition: `Inspector: ${row.inspector_name} · ${row.verification_status || 'pending_verification'}`,
              verificationStatus: row.verification_status === 'verified' ? 'independently_verified' : 'device_captured',
              verificationSource: 'Field GPS Inspection Capture',
              verifiedByName: row.inspector_name,
              verifiedAt: row.inspection_date,
              linkedProjectId: row.project_id,
              projectTitle: row.project_title,
              projectCode: row.project_code,
              projectStatus: row.project_status,
              locationSourceType: 'device_gps',
              locationAccuracyMeters: row.gps_accuracy_meters ?? null,
              locationCapturedAt: row.inspection_date,
              inspectionVerificationStatus: resolveProjectInspectionState(row.project_id),
              latestInspectionStatus: row.inspection_status,
              progressPercentage: row.progress_assessed_percentage ?? row.progress_percentage ?? null,
              verifiedProgressPercentage: row.verified_progress_percentage ?? null,
              dataOrigin: 'verified_live_service',
              dataOriginLabel: 'Live Field Inspection',
              elevationAsl: 2250,
              photos: [],
              photosCount: 0,
            },
          });
        }
      } catch (inspGisErr) {
        console.warn('Could not merge live field inspections into GIS features:', inspGisErr);
      }

      try {
        const checkinsRows = dbInstance.prepare(`
          SELECT c.id, c.project_id, c.officer_name, c.checkin_type,
                 COALESCE(c.device_captured_at, c.server_received_at) as check_in_at,
                 c.verification_status, c.distance_to_site_meters, c.accuracy_meters,
                 c.latitude, c.longitude,
                 p.title as project_title, p.project_code, p.docket_id, p.sub_county, p.ward,
                 p.project_category, p.status as project_status, p.financial_year, p.funding_source,
                 p.budget_allocated, p.progress_percentage, p.verified_progress_percentage,
                 COALESCE(p.is_confidential, 0) as is_confidential
          FROM project_site_checkins c
          JOIN projects p ON p.id = c.project_id
          WHERE c.latitude IS NOT NULL AND c.longitude IS NOT NULL
          ORDER BY datetime(c.server_received_at) DESC
          LIMIT 80
        `).all() as any[];

        for (const ck of checkinsRows) {
          if (!isWithinCounty028(ck.latitude, ck.longitude)) continue;
          if (!actor && ck.is_confidential === 1) continue;
          if (assignedProjectIds !== null && !assignedProjectIds.has(ck.project_id)) continue;
          if (effectiveDocketId && ck.docket_id !== effectiveDocketId) continue;
          if (effectiveSubCounty && effectiveSubCounty !== 'all' && ck.sub_county !== effectiveSubCounty) continue;
          if (effectiveWardNorm && normalizeWardKey(ck.ward) !== effectiveWardNorm) continue;
          if (hasProjectOnlyFilter && !matchesProjectCriteria({ ...ck, id: ck.project_id })) continue;
          if (effectiveSearch) {
            const hay = `${ck.project_title} ${ck.project_code} ${ck.officer_name} ${ck.sub_county || ''} ${ck.ward || ''}`.toLowerCase();
            if (!hay.includes(effectiveSearch)) continue;
          }
          const docketInfo = docketLookup.get(ck.docket_id);
          geoJsonFeatures.push({
            type: 'Feature',
            id: `site-checkin-${ck.id}`,
            geometry: { type: 'Point', coordinates: [Number(ck.longitude), Number(ck.latitude)] },
            properties: {
              id: `site-checkin-${ck.id}`,
              featureCode: `${ck.project_code}-CHK`,
              name: `Site ${ck.checkin_type === 'check_out' ? 'Check-Out' : 'Check-In'}: ${ck.project_title}`,
              category: 'field_inspections',
              subCategory: `Officer Presence · ${ck.verification_status}`,
              docketId: ck.docket_id,
              docketName: docketInfo?.name,
              docketAbbreviation: docketInfo?.abbreviation,
              subCounty: ck.sub_county,
              ward: canonicalWardLabel(ck.ward, ck.sub_county),
              status: ck.verification_status === 'Verified On-Site' ? 'completed' : ck.verification_status === 'Outside Project Location' ? 'delayed' : 'ongoing',
              condition: `${ck.officer_name} · ${ck.verification_status}${ck.distance_to_site_meters != null ? ` (${Math.round(ck.distance_to_site_meters)}m)` : ''}`,
              verificationStatus: ck.verification_status === 'Verified On-Site' ? 'device_captured' : 'pending_verification',
              verificationSource: 'Field Officer GPS Check-In',
              verifiedByName: ck.officer_name,
              verifiedAt: ck.check_in_at,
              linkedProjectId: ck.project_id,
              projectTitle: ck.project_title,
              projectCode: ck.project_code,
              projectStatus: ck.project_status,
              locationSourceType: 'device_gps',
              locationAccuracyMeters: ck.accuracy_meters ?? null,
              locationCapturedAt: ck.check_in_at,
              inspectionVerificationStatus: resolveProjectInspectionState(ck.project_id),
              dataOrigin: 'verified_live_service',
              dataOriginLabel: 'Field Officer Site Check-In',
              elevationAsl: 2250,
              photos: [],
              photosCount: 0,
            },
          });
        }
      } catch (chkGisErr) {
        console.warn('Could not merge live site check-ins into GIS features:', chkGisErr);
      }
    }

    res.json({
      type: 'FeatureCollection',
      count: geoJsonFeatures.length,
      features: geoJsonFeatures,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch spatial features' });
  }
});

// GET /api/gis/intelligence - Comprehensive GIS KPIs, Ward/Sub-County Analytics, Service Delivery & Drill-Down Data
router.get('/intelligence', (req: Request, res: Response) => {
  try {
    const db = getDb();
    const {
      docket_id,
      docketId,
      sub_county,
      subCounty,
      ward,
      projectCategory,
      category,
      status,
      projectStatus,
      financialYear,
      financial_year,
      fundingSource,
      funding_source,
      minBudget,
      maxBudget,
      minCompletion,
      maxCompletion,
      inspectionStatus,
      inspection_status,
      search,
    } = req.query;

    const requestedDocket = (docket_id || docketId || undefined) as string | undefined;
    const scope = resolveOptionalDocketScope(req, res, requestedDocket, 'GIS_INTELLIGENCE');
    if (!scope.ok) return;

    const actor = getOptionalActor(req);
    const assignedProjectIds = actor && isProjectAssignedUser(actor)
      ? new Set(getAssignedProjectIdsForUser(actor.id))
      : null;

    const effectiveDocketId = scope.docketId;
    const effectiveSubCounty = ((sub_county || subCounty) as string | undefined)?.trim();
    const effectiveWard = (ward as string | undefined)?.trim();
    const effectiveWardNorm = effectiveWard && effectiveWard !== 'all' ? normalizeWardKey(effectiveWard) : '';
    const effectiveProjectCategory = ((projectCategory || category) as string | undefined)?.trim();
    const effectiveStatus = ((projectStatus || status) as string | undefined)?.trim();
    const effectiveFY = ((financialYear || financial_year) as string | undefined)?.trim();
    const effectiveFunding = ((fundingSource || funding_source) as string | undefined)?.trim();
    const effectiveInspectionStatus = ((inspectionStatus || inspection_status) as string | undefined)?.trim();
    const minBudgetNum = minBudget !== undefined && minBudget !== '' ? Number(minBudget) : null;
    const maxBudgetNum = maxBudget !== undefined && maxBudget !== '' ? Number(maxBudget) : null;
    const minCompNum = minCompletion !== undefined && minCompletion !== '' ? Number(minCompletion) : null;
    const maxCompNum = maxCompletion !== undefined && maxCompletion !== '' ? Number(maxCompletion) : null;
    const searchLower = (search as string | undefined)?.trim().toLowerCase() || '';

    const dockets = db.prepare('SELECT id, name, abbreviation FROM dockets ORDER BY name ASC').all() as Array<{
      id: string;
      name: string;
      abbreviation: string;
    }>;
    const docketLookup = new Map(dockets.map(d => [d.id, d]));

    const userLookup = actor
      ? new Map((db.prepare('SELECT id, full_name FROM users').all() as Array<{ id: string; full_name: string }>).map(u => [u.id, u.full_name]))
      : new Map<string, string>();

    const intelLatestInsp = new Map<string, string>();
    try {
      const rows = db.prepare('SELECT project_id, verification_status FROM inspections ORDER BY inspection_date DESC, datetime(created_at) DESC').all() as any[];
      for (const r of rows) {
        if (r.project_id && !intelLatestInsp.has(r.project_id)) {
          const vs = String(r.verification_status || '').toLowerCase();
          intelLatestInsp.set(
            r.project_id,
            vs === 'verified' || vs === 'approved'
              ? 'verified'
              : vs === 'rejected'
              ? 'rejected'
              : vs === 'needs_more_evidence' || vs === 'evidence_requested'
              ? 'evidence_requested'
              : 'awaiting_verification'
          );
        }
      }
    } catch {}

    let allAccessibleProjects = db.prepare(`
      SELECT p.*, d.name as docket_name, d.abbreviation as docket_abbreviation, COALESCE(p.is_confidential, 0) as is_confidential
      FROM projects p
      LEFT JOIN dockets d ON p.docket_id = d.id
      ORDER BY p.updated_at DESC
    `).all() as any[];

    if (!actor) {
      allAccessibleProjects = allAccessibleProjects.filter(p => p.is_confidential !== 1);
    } else if (assignedProjectIds !== null) {
      allAccessibleProjects = allAccessibleProjects.filter(p => assignedProjectIds.has(p.id));
    }
    if (effectiveDocketId) {
      allAccessibleProjects = allAccessibleProjects.filter(p => p.docket_id === effectiveDocketId);
    }

    const financialYears = Array.from(new Set(allAccessibleProjects.map(p => p.financial_year).filter(Boolean))).sort().reverse();
    const fundingSources = Array.from(new Set(allAccessibleProjects.map(p => p.funding_source).filter(Boolean))).sort();
    const dbCategories = Array.from(new Set(allAccessibleProjects.map(p => p.project_category).filter(Boolean))).sort();

    // Apply interactive GIS filters
    const filteredProjects = allAccessibleProjects.filter(p => {
      if (effectiveSubCounty && effectiveSubCounty !== 'all' && p.sub_county !== effectiveSubCounty) return false;
      if (effectiveWardNorm && normalizeWardKey(p.ward) !== effectiveWardNorm) return false;
      if (effectiveProjectCategory && effectiveProjectCategory !== 'all' && p.project_category !== effectiveProjectCategory) return false;
      if (effectiveStatus && effectiveStatus !== 'all' && !matchesStatusFilter(p.status, effectiveStatus)) return false;
      if (effectiveFY && effectiveFY !== 'all' && p.financial_year !== effectiveFY) return false;
      if (effectiveFunding && effectiveFunding !== 'all' && p.funding_source !== effectiveFunding) return false;
      if (effectiveInspectionStatus && effectiveInspectionStatus !== 'all') {
        const state = intelLatestInsp.get(p.id) || 'uninspected';
        if (state !== effectiveInspectionStatus) return false;
      }
      const budget = Number(p.budget_allocated || 0);
      if (minBudgetNum !== null && !Number.isNaN(minBudgetNum) && budget < minBudgetNum) return false;
      if (maxBudgetNum !== null && !Number.isNaN(maxBudgetNum) && budget > maxBudgetNum) return false;
      const comp = Number(p.verified_progress_percentage ?? p.progress_percentage ?? 0);
      if (minCompNum !== null && !Number.isNaN(minCompNum) && comp < minCompNum) return false;
      if (maxCompNum !== null && !Number.isNaN(maxCompNum) && comp > maxCompNum) return false;
      if (searchLower) {
        const hay = `${p.title || ''} ${p.project_code || ''} ${p.sub_county || ''} ${p.ward || ''} ${p.docket_name || ''} ${p.project_category || ''}`.toLowerCase();
        if (!hay.includes(searchLower)) return false;
      }
      return true;
    }).map(p => ({
      ...p,
      ward: canonicalWardLabel(p.ward, p.sub_county),
      statusBucket: normalizeStatusBucket(p.status),
      effectiveCompletionPct: Number(p.verified_progress_percentage ?? p.progress_percentage ?? 0),
      financialCompletionPct:
        p.financial_progress_percentage != null
          ? Number(p.financial_progress_percentage)
          : Number(p.budget_allocated || 0) > 0
          ? Math.min(100, Math.round((Number(p.expenditure_to_date || 0) / Number(p.budget_allocated || 1)) * 100))
          : 0,
      responsibleOfficerName: actor ? (userLookup.get(p.created_by) || p.verified_by || null) : null,
    }));

    // Load Spatial Assets, Health Facilities, Docket Facilities, Service Delivery, Incidents (scoped)
    let spatialRows = db.prepare('SELECT * FROM spatial_features').all() as any[];
    let healthFacilities = assignedProjectIds === null
      ? (db.prepare('SELECT * FROM health_facilities').all() as any[])
      : [];
    let docketFacilities = assignedProjectIds === null
      ? (db.prepare('SELECT * FROM docket_facilities').all() as any[])
      : [];
    let serviceRecords = assignedProjectIds === null
      ? (db.prepare('SELECT * FROM service_delivery_records').all() as any[])
      : [];
    let incidentRows = db.prepare('SELECT * FROM infrastructure_issues ORDER BY updated_at DESC').all() as any[];

    if (effectiveDocketId) {
      spatialRows = spatialRows.filter(r => r.docket_id === effectiveDocketId);
      healthFacilities = effectiveDocketId === 'health-services' ? healthFacilities : [];
      docketFacilities = docketFacilities.filter(r => r.docket_id === effectiveDocketId);
      serviceRecords = serviceRecords.filter(r => r.docket_id === effectiveDocketId);
      incidentRows = incidentRows.filter(r => r.docket_id === effectiveDocketId);
    }
    if (effectiveSubCounty && effectiveSubCounty !== 'all') {
      spatialRows = spatialRows.filter(r => r.sub_county === effectiveSubCounty);
      healthFacilities = healthFacilities.filter(r => r.sub_county === effectiveSubCounty);
      docketFacilities = docketFacilities.filter(r => r.sub_county === effectiveSubCounty);
      serviceRecords = serviceRecords.filter(r => r.sub_county === effectiveSubCounty);
      incidentRows = incidentRows.filter(r => r.sub_county === effectiveSubCounty);
    }
    if (effectiveWardNorm) {
      spatialRows = spatialRows.filter(r => normalizeWardKey(r.ward) === effectiveWardNorm);
      healthFacilities = healthFacilities.filter(r => normalizeWardKey(r.ward) === effectiveWardNorm);
      docketFacilities = docketFacilities.filter(r => normalizeWardKey(r.ward) === effectiveWardNorm);
      serviceRecords = serviceRecords.filter(r => normalizeWardKey(r.ward) === effectiveWardNorm);
      incidentRows = incidentRows.filter(r => normalizeWardKey(r.ward) === effectiveWardNorm);
    }

    // Build Ward-level aggregation across all 20 official wards (+ any DB extras)
    const wardEntries: Array<{ subCounty: string; ward: string }> = [];
    const seenWardKeys = new Set<string>();
    for (const sc of OFFICIAL_SUB_COUNTIES) {
      if (effectiveSubCounty && effectiveSubCounty !== 'all' && sc !== effectiveSubCounty) continue;
      for (const w of OFFICIAL_WARDS_BY_SUBCOUNTY[sc] || []) {
        const key = `${sc}::${normalizeWardKey(w)}`;
        if (effectiveWardNorm && normalizeWardKey(w) !== effectiveWardNorm) continue;
        seenWardKeys.add(key);
        wardEntries.push({ subCounty: sc, ward: w });
      }
    }
    for (const p of filteredProjects) {
      if (!p.sub_county || !p.ward) continue;
      const key = `${p.sub_county}::${normalizeWardKey(p.ward)}`;
      if (!seenWardKeys.has(key)) {
        seenWardKeys.add(key);
        wardEntries.push({ subCounty: p.sub_county, ward: p.ward });
      }
    }

    const byWard = wardEntries.map(({ subCounty: sc, ward: wName }) => {
      const wNorm = normalizeWardKey(wName);
      const wProjects = filteredProjects.filter(p => p.sub_county === sc && normalizeWardKey(p.ward) === wNorm);
      const wSpatial = spatialRows.filter(r => r.sub_county === sc && normalizeWardKey(r.ward) === wNorm);
      const wHealth = healthFacilities.filter(r => r.sub_county === sc && normalizeWardKey(r.ward) === wNorm);
      const wDocketFac = docketFacilities.filter(r => r.sub_county === sc && normalizeWardKey(r.ward) === wNorm);
      const wService = serviceRecords.filter(r => r.sub_county === sc && normalizeWardKey(r.ward) === wNorm);
      const wIncidents = incidentRows.filter(r => r.sub_county === sc && normalizeWardKey(r.ward) === wNorm);

      // Derive legitimate ward centroid strictly from verified DB coordinates inside this ward
      const coordsPool: Array<{ lat: number; lng: number }> = [];
      wProjects.forEach(p => { if (isWithinCounty028(p.latitude, p.longitude)) coordsPool.push({ lat: p.latitude, lng: p.longitude }); });
      wSpatial.forEach(r => { if (isWithinCounty028(r.latitude, r.longitude)) coordsPool.push({ lat: r.latitude, lng: r.longitude }); });
      wHealth.forEach(r => { if (isWithinCounty028(r.latitude, r.longitude)) coordsPool.push({ lat: r.latitude, lng: r.longitude }); });
      wDocketFac.forEach(r => { if (isWithinCounty028(r.latitude, r.longitude)) coordsPool.push({ lat: r.latitude, lng: r.longitude }); });

      const centroidLat = coordsPool.length > 0 ? Number((coordsPool.reduce((s, c) => s + c.lat, 0) / coordsPool.length).toFixed(5)) : null;
      const centroidLng = coordsPool.length > 0 ? Number((coordsPool.reduce((s, c) => s + c.lng, 0) / coordsPool.length).toFixed(5)) : null;

      const totalProjects = wProjects.length;
      const mappedProjects = wProjects.filter(p => isWithinCounty028(p.latitude, p.longitude)).length;
      const completedCount = wProjects.filter(p => p.statusBucket === 'completed').length;
      const ongoingCount = wProjects.filter(p => p.statusBucket === 'ongoing').length;
      const delayedCount = wProjects.filter(p => p.statusBucket === 'delayed').length;
      const pendingCount = wProjects.filter(p => p.statusBucket === 'pending').length;
      const cancelledCount = wProjects.filter(p => p.statusBucket === 'cancelled').length;

      const budgetAllocated = wProjects.reduce((s, p) => s + Number(p.budget_allocated || 0), 0);
      const expenditureToDate = wProjects.reduce((s, p) => s + Number(p.expenditure_to_date || 0), 0);
      const avgCompletionPct = totalProjects > 0
        ? Math.round(wProjects.reduce((s, p) => s + Number(p.effectiveCompletionPct || 0), 0) / totalProjects)
        : 0;

      const categoriesBreakdown: Record<string, number> = {};
      wProjects.forEach(p => {
        const cat = p.project_category || p.docket_abbreviation || 'General Development';
        categoriesBreakdown[cat] = (categoriesBreakdown[cat] || 0) + 1;
      });

      const serviceCasesTotal = wService.length;
      const serviceCasesResolved = wService.filter(s => ['resolved', 'closed', 'completed'].includes(String(s.status || '').toLowerCase())).length;
      const serviceResolutionRate = serviceCasesTotal > 0 ? Math.round((serviceCasesResolved / serviceCasesTotal) * 100) : null;

      return {
        ward: wName,
        subCounty: sc,
        centroidLat,
        centroidLng,
        totalProjects,
        mappedProjects,
        completedCount,
        ongoingCount,
        delayedCount,
        pendingCount,
        cancelledCount,
        budgetAllocated,
        expenditureToDate,
        avgCompletionPct,
        spatialAssetsCount: wSpatial.length,
        facilitiesCount: wHealth.length + wDocketFac.length,
        openIncidentsCount: wIncidents.filter(i => i.status !== 'resolved').length,
        categoriesBreakdown,
        serviceCasesTotal,
        serviceCasesResolved,
        serviceResolutionRate,
      };
    });

    // Sub-County summary
    const bySubCounty = OFFICIAL_SUB_COUNTIES
      .filter(sc => !effectiveSubCounty || effectiveSubCounty === 'all' || sc === effectiveSubCounty)
      .map(sc => {
        const scProjects = filteredProjects.filter(p => p.sub_county === sc);
        const scWards = byWard.filter(w => w.subCounty === sc);
        const scService = serviceRecords.filter(s => s.sub_county === sc);
        const scIncidents = incidentRows.filter(i => i.sub_county === sc);
        const totalProjects = scProjects.length;
        const mappedProjects = scProjects.filter(p => isWithinCounty028(p.latitude, p.longitude)).length;
        const budgetAllocated = scProjects.reduce((s, p) => s + Number(p.budget_allocated || 0), 0);
        const expenditureToDate = scProjects.reduce((s, p) => s + Number(p.expenditure_to_date || 0), 0);
        const avgCompletionPct = totalProjects > 0
          ? Math.round(scProjects.reduce((s, p) => s + Number(p.effectiveCompletionPct || 0), 0) / totalProjects)
          : 0;
        const serviceResolved = scService.filter(s => ['resolved', 'closed', 'completed'].includes(String(s.status || '').toLowerCase())).length;

        return {
          subCounty: sc,
          wardsCount: scWards.length,
          wardsWithProjects: scWards.filter(w => w.totalProjects > 0).length,
          totalProjects,
          mappedProjects,
          completedCount: scProjects.filter(p => p.statusBucket === 'completed').length,
          ongoingCount: scProjects.filter(p => p.statusBucket === 'ongoing').length,
          delayedCount: scProjects.filter(p => p.statusBucket === 'delayed').length,
          pendingCount: scProjects.filter(p => p.statusBucket === 'pending').length,
          cancelledCount: scProjects.filter(p => p.statusBucket === 'cancelled').length,
          budgetAllocated,
          expenditureToDate,
          avgCompletionPct,
          spatialAssetsCount: scWards.reduce((s, w) => s + w.spatialAssetsCount, 0),
          facilitiesCount: scWards.reduce((s, w) => s + w.facilitiesCount, 0),
          openIncidentsCount: scIncidents.filter(i => i.status !== 'resolved').length,
          serviceCasesTotal: scService.length,
          serviceCasesResolved: serviceResolved,
          serviceResolutionRate: scService.length > 0 ? Math.round((serviceResolved / scService.length) * 100) : null,
        };
      });

    // Category / Sector breakdown
    const catMap = new Map<string, { category: string; count: number; budgetAllocated: number; expenditureToDate: number; sumComp: number }>();
    filteredProjects.forEach(p => {
      const cat = p.project_category || p.docket_name || 'County Development';
      const entry = catMap.get(cat) || { category: cat, count: 0, budgetAllocated: 0, expenditureToDate: 0, sumComp: 0 };
      entry.count += 1;
      entry.budgetAllocated += Number(p.budget_allocated || 0);
      entry.expenditureToDate += Number(p.expenditure_to_date || 0);
      entry.sumComp += Number(p.effectiveCompletionPct || 0);
      catMap.set(cat, entry);
    });
    const byCategory = Array.from(catMap.values())
      .map(c => ({
        category: c.category,
        count: c.count,
        budgetAllocated: c.budgetAllocated,
        expenditureToDate: c.expenditureToDate,
        avgCompletionPct: c.count > 0 ? Math.round(c.sumComp / c.count) : 0,
      }))
      .sort((a, b) => b.count - a.count || b.budgetAllocated - a.budgetAllocated);

    // Department x Sub-County activity matrix
    const departmentLocationMatrix = dockets
      .filter(d => !effectiveDocketId || d.id === effectiveDocketId)
      .map(d => {
        const dProjects = filteredProjects.filter(p => p.docket_id === d.id);
        const dSpatial = spatialRows.filter(r => r.docket_id === d.id);
        const cells = OFFICIAL_SUB_COUNTIES.map(sc => {
          const scPrj = dProjects.filter(p => p.sub_county === sc);
          const scSpa = dSpatial.filter(r => r.sub_county === sc);
          return {
            subCounty: sc,
            projectCount: scPrj.length,
            spatialAssetsCount: scSpa.length,
            budgetAllocated: scPrj.reduce((s, p) => s + Number(p.budget_allocated || 0), 0),
          };
        });
        return {
          docketId: d.id,
          docketName: d.name,
          abbreviation: d.abbreviation,
          totalProjects: dProjects.length,
          totalSpatialAssets: dSpatial.length,
          totalBudget: dProjects.reduce((s, p) => s + Number(p.budget_allocated || 0), 0),
          cells,
        };
      })
      .filter(row => row.totalProjects > 0 || row.totalSpatialAssets > 0);

    // Data-driven Underserved / Underdeveloped Wards (zero or minimal projects & facilities in live SQLite records)
    const underservedAreas = [...byWard]
      .sort((a, b) => (a.totalProjects - b.totalProjects) || (a.budgetAllocated - b.budgetAllocated) || (a.facilitiesCount - b.facilitiesCount))
      .filter(w => w.totalProjects === 0 || w.facilitiesCount <= 1)
      .slice(0, 12)
      .map(w => ({
        ward: w.ward,
        subCounty: w.subCounty,
        totalProjects: w.totalProjects,
        budgetAllocated: w.budgetAllocated,
        facilitiesCount: w.facilitiesCount,
        spatialAssetsCount: w.spatialAssetsCount,
        gapReason:
          w.totalProjects === 0 && w.facilitiesCount === 0
            ? 'Zero registered capital projects and zero mapped facilities in current filter'
            : w.totalProjects === 0
            ? 'Zero registered capital projects in active county portfolio'
            : 'Low capital allocation and single-facility coverage',
      }));

    // Recent geo-located / project activities
    const projectIdsSet = new Set(filteredProjects.map(p => p.id));
    let recentActivities: any[] = [];
    try {
      const inspRows = db.prepare(`
        SELECT i.id, i.project_id, i.inspection_date as event_date, i.status, i.recommendation as summary,
               COALESCE(u.full_name, 'Field Inspector') as actor_name, p.title as project_title, p.project_code, p.sub_county, p.ward, p.docket_id
        FROM inspections i
        JOIN projects p ON i.project_id = p.id
        LEFT JOIN users u ON i.inspector_user_id = u.id
        ORDER BY i.inspection_date DESC LIMIT 20
      `).all() as any[];

      inspRows.forEach(r => {
        if (projectIdsSet.size > 0 && !projectIdsSet.has(r.project_id)) return;
        if (effectiveSubCounty && effectiveSubCounty !== 'all' && r.sub_county !== effectiveSubCounty) return;
        if (effectiveWardNorm && normalizeWardKey(r.ward) !== effectiveWardNorm) return;
        recentActivities.push({
          id: `insp-${r.id}`,
          type: 'inspection',
          title: `Site Inspection · ${r.project_code}`,
          description: r.summary || `Inspection status: ${r.status}`,
          projectId: r.project_id,
          projectTitle: r.project_title,
          subCounty: r.sub_county,
          ward: canonicalWardLabel(r.ward, r.sub_county),
          actorName: actor ? r.actor_name : null,
          timestamp: r.event_date,
        });
      });

      const updRows = db.prepare(`
        SELECT u.id, u.project_id, u.created_at as event_date, u.progress_percentage, u.work_completed as summary,
               u.reported_by_name as actor_name, p.title as project_title, p.project_code, p.sub_county, p.ward
        FROM project_progress_updates u
        JOIN projects p ON u.project_id = p.id
        ORDER BY u.created_at DESC LIMIT 20
      `).all() as any[];

      updRows.forEach(r => {
        if (projectIdsSet.size > 0 && !projectIdsSet.has(r.project_id)) return;
        if (effectiveSubCounty && effectiveSubCounty !== 'all' && r.sub_county !== effectiveSubCounty) return;
        if (effectiveWardNorm && normalizeWardKey(r.ward) !== effectiveWardNorm) return;
        recentActivities.push({
          id: `prog-${r.id}`,
          type: 'progress',
          title: `Progress Update (${r.progress_percentage}%) · ${r.project_code}`,
          description: r.summary || 'Field progress reported',
          projectId: r.project_id,
          projectTitle: r.project_title,
          subCounty: r.sub_county,
          ward: canonicalWardLabel(r.ward, r.sub_county),
          actorName: actor ? r.actor_name : null,
          timestamp: r.event_date,
        });
      });
    } catch {}

    incidentRows.slice(0, 10).forEach(inc => {
      recentActivities.push({
        id: `inc-${inc.id}`,
        type: 'incident',
        title: `Incident ${inc.issue_code || ''}: ${inc.title}`,
        description: inc.description,
        subCounty: inc.sub_county,
        ward: canonicalWardLabel(inc.ward, inc.sub_county),
        actorName: actor ? inc.reported_by_name : null,
        timestamp: inc.updated_at || inc.created_at,
      });
    });

    recentActivities = recentActivities
      .sort((a, b) => String(b.timestamp || '').localeCompare(String(a.timestamp || '')))
      .slice(0, 25);

    const totalBudgetAllocated = filteredProjects.reduce((s, p) => s + Number(p.budget_allocated || 0), 0);
    const totalExpenditure = filteredProjects.reduce((s, p) => s + Number(p.expenditure_to_date || 0), 0);
    const mappedProjectsCount = filteredProjects.filter(p => isWithinCounty028(p.latitude, p.longitude)).length;

    const kpis = {
      totalProjects: filteredProjects.length,
      mappedProjects: mappedProjectsCount,
      unlocatedProjects: filteredProjects.length - mappedProjectsCount,
      completedProjects: filteredProjects.filter(p => p.statusBucket === 'completed').length,
      ongoingProjects: filteredProjects.filter(p => p.statusBucket === 'ongoing').length,
      delayedProjects: filteredProjects.filter(p => p.statusBucket === 'delayed').length,
      pendingProjects: filteredProjects.filter(p => p.statusBucket === 'pending').length,
      cancelledProjects: filteredProjects.filter(p => p.statusBucket === 'cancelled').length,
      totalBudgetAllocated,
      totalExpenditure,
      budgetAbsorptionPct: totalBudgetAllocated > 0 ? Math.round((totalExpenditure / totalBudgetAllocated) * 100) : 0,
      averageCompletionPct:
        filteredProjects.length > 0
          ? Math.round(filteredProjects.reduce((s, p) => s + Number(p.effectiveCompletionPct || 0), 0) / filteredProjects.length)
          : 0,
      wardsWithProjects: byWard.filter(w => w.totalProjects > 0).length,
      totalOfficialWards: 20,
      totalSpatialAssets: spatialRows.length,
      totalFacilitiesMapped: healthFacilities.length + docketFacilities.length,
      openIncidents: incidentRows.filter(i => i.status !== 'resolved').length,
    };

    res.json({
      kpis,
      filterOptions: {
        financialYears,
        fundingSources,
        categories: dbCategories,
      },
      byWard,
      bySubCounty,
      byCategory,
      departmentLocationMatrix,
      underservedAreas,
      recentActivities,
      projects: filteredProjects,
      facilities: [
        ...healthFacilities.map(h => ({
          id: `hf-${h.id}`,
          code: h.facility_code,
          name: h.name,
          type: h.facility_level || 'Health Facility',
          subCounty: h.sub_county,
          ward: canonicalWardLabel(h.ward, h.sub_county),
          status: h.operational_status,
          latitude: h.latitude,
          longitude: h.longitude,
        })),
        ...docketFacilities.map(df => ({
          id: `df-${df.id}`,
          code: df.facility_code,
          name: df.name,
          type: df.facility_type || 'County Facility',
          subCounty: df.sub_county,
          ward: canonicalWardLabel(df.ward, df.sub_county),
          status: df.operational_status,
          latitude: df.latitude,
          longitude: df.longitude,
        })),
      ],
    });
  } catch (error: any) {
    console.error('Error building GIS intelligence payload:', error);
    res.status(500).json({ error: error.message || 'Failed to compute GIS intelligence metrics' });
  }
});

// GET /api/gis/boundaries - Authoritative administrative boundaries returning GeoJSON FeatureCollection
router.get('/boundaries', (req: Request, res: Response) => {
  try {
    const { level, boundaryType, subCounty } = req.query;
    const reqLevel = (level || boundaryType || undefined) as string;
    const rawBoundaries = GisService.getBoundaries(reqLevel);

    let filtered = rawBoundaries;
    if (subCounty && subCounty !== 'all') {
      filtered = rawBoundaries.filter(b => b.name === subCounty || b.boundary_level === 'county');
    }

    const geoJsonBoundaries = filtered.map(b => {
      let geometry = { type: 'Polygon', coordinates: [] };
      try {
        if (b.geojson) {
          geometry = JSON.parse(b.geojson);
        }
      } catch {}

      return {
        type: 'Feature',
        id: b.id,
        geometry,
        properties: {
          id: b.id,
          name: b.name,
          code: b.code,
          boundaryType: b.boundary_level,
          subCounty: b.parent_name,
          areaSqKm: b.area_sq_km || 800,
          sourceAttribution: b.source,
          isVerified: b.is_verified === 1,
        }
      };
    });

    res.json({
      type: 'FeatureCollection',
      count: geoJsonBoundaries.length,
      features: geoJsonBoundaries,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch administrative boundaries' });
  }
});

// GET /api/gis/projects - Spatial project layer with verification data
router.get('/projects', (req: Request, res: Response) => {
  try {
    const db = getDb();
    const { sub_county, ward, category, docket_id, docketId, status, financial_year, has_coords } = req.query;
    const scope = resolveOptionalDocketScope(req, res, (docket_id || docketId) as string, 'GIS_PROJECTS');
    if (!scope.ok) return;

    const actor = getOptionalActor(req);

    let sql = `
      SELECT p.*, d.name as docket_name, d.abbreviation as docket_abbreviation, '#14532D' as docket_color
      FROM projects p
      LEFT JOIN dockets d ON p.docket_id = d.id
      WHERE 1=1
    `;
    const params: any[] = [];

    if (!actor) {
      sql += ` AND COALESCE(p.is_confidential, 0) = 0`;
    } else if (isProjectAssignedUser(actor)) {
      const assignedIds = getAssignedProjectIdsForUser(actor.id);
      if (assignedIds.length === 0) {
        return res.json([]);
      }
      sql += ` AND p.id IN (${assignedIds.map(() => '?').join(', ')})`;
      params.push(...assignedIds);
    }

    if (has_coords === 'true') {
      sql += ` AND p.latitude IS NOT NULL AND p.longitude IS NOT NULL`;
    } else if (has_coords === 'false') {
      sql += ` AND (p.latitude IS NULL OR p.longitude IS NULL)`;
    }

    if (sub_county && sub_county !== 'all') {
      sql += ` AND p.sub_county = ?`;
      params.push(sub_county);
    }
    if (ward && ward !== 'all') {
      sql += ` AND p.ward = ?`;
      params.push(ward);
    }
    if (category && category !== 'all') {
      sql += ` AND p.project_category = ?`;
      params.push(category);
    }
    if (scope.docketId) {
      sql += ` AND p.docket_id = ?`;
      params.push(scope.docketId);
    }
    if (status && status !== 'all') {
      sql += ` AND p.status = ?`;
      params.push(status);
    }
    if (financial_year && financial_year !== 'all') {
      sql += ` AND p.financial_year = ?`;
      params.push(financial_year);
    }

    sql += ` ORDER BY p.title ASC`;
    const projects = db.prepare(sql).all(...params);
    res.json(projects);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch GIS projects' });
  }
});

// GET /api/gis/unlocated - Projects missing latitude/longitude
router.get('/unlocated', (req: Request, res: Response) => {
  try {
    const db = getDb();
    const { sub_county, docket_id, docketId } = req.query;
    const scope = resolveOptionalDocketScope(req, res, (docket_id || docketId) as string, 'GIS_UNLOCATED');
    if (!scope.ok) return;

    const actor = getOptionalActor(req);

    let sql = `
      SELECT p.*, d.name as docket_name, d.abbreviation as docket_abbreviation
      FROM projects p
      LEFT JOIN dockets d ON p.docket_id = d.id
      WHERE (p.latitude IS NULL OR p.longitude IS NULL)
    `;
    const params: any[] = [];

    if (!actor) {
      sql += ` AND COALESCE(p.is_confidential, 0) = 0`;
    } else if (isProjectAssignedUser(actor)) {
      const assignedIds = getAssignedProjectIdsForUser(actor.id);
      if (assignedIds.length === 0) {
        return res.json({ count: 0, records: [] });
      }
      sql += ` AND p.id IN (${assignedIds.map(() => '?').join(', ')})`;
      params.push(...assignedIds);
    }

    if (sub_county && sub_county !== 'all') {
      sql += ` AND p.sub_county = ?`;
      params.push(sub_county);
    }
    if (scope.docketId) {
      sql += ` AND p.docket_id = ?`;
      params.push(scope.docketId);
    }

    sql += ` ORDER BY p.title ASC`;
    const records = db.prepare(sql).all(...params);
    res.json({
      count: records.length,
      records
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch unlocated projects' });
  }
});

// POST /api/gis/projects/:id/location - Update and verify project coordinate location
router.post('/projects/:id/location', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { id } = req.params;
    if (!enforceProjectAssignmentScope(req, res, id, 'GIS_PROJECT_LOCATION', id)) return;
    const { latitude, longitude, sub_county, ward, verification_status, verification_source, verified_by } = req.body;

    if (latitude === undefined || longitude === undefined) {
      return res.status(400).json({ error: 'Latitude and longitude are required' });
    }

    const latNum = Number(latitude);
    const lngNum = Number(longitude);

    if (isNaN(latNum) || isNaN(lngNum)) {
      return res.status(400).json({ error: 'Coordinates must be valid numbers' });
    }

    // Elgeyo-Marakwet coordinate bounding box check:
    // Latitude ~ 0.2°N to 1.4°N, Longitude ~ 35.1°E to 35.9°E
    if (latNum < 0.2 || latNum > 1.4 || lngNum < 35.1 || lngNum > 35.9) {
      return res.status(400).json({
        error: `Coordinates [${latNum}, ${lngNum}] fall outside the geographical bounds of Elgeyo-Marakwet County (0.2°N - 1.4°N, 35.1°E - 35.9°E).`
      });
    }

    const updated = GisService.updateProjectLocation(id, {
      latitude: latNum,
      longitude: lngNum,
      sub_county,
      ward,
      verification_status: verification_status || 'device_captured',
      verification_source: verification_source || 'Field Verification Unit',
      verified_by: verified_by || 'GIS Officer'
    });

    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to update project location' });
  }
});

// POST /api/gis/projects/:id/locate - Alias for location pin modal
router.post('/projects/:id/locate', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { id } = req.params;
    if (!enforceProjectAssignmentScope(req, res, id, 'GIS_PROJECT_LOCATE', id)) return;
    const { latitude, longitude, verificationStatus, verificationSource, verifiedByName } = req.body;

    const latNum = Number(latitude);
    const lngNum = Number(longitude);

    if (isNaN(latNum) || isNaN(lngNum)) {
      return res.status(400).json({ error: 'Coordinates must be valid numbers' });
    }

    // Strict Elgeyo-Marakwet County coordinate bounding check
    if (latNum < 0.2 || latNum > 1.4 || lngNum < 35.1 || lngNum > 35.9) {
      return res.status(400).json({
        error: `Coordinates [${latNum}, ${lngNum}] fall outside the geographical bounds of Elgeyo-Marakwet County (0.2°N - 1.4°N, 35.1°E - 35.9°E).`
      });
    }

    const updated = GisService.updateProjectLocation(id, {
      latitude: latNum,
      longitude: lngNum,
      verification_status: verificationStatus || 'field_verified',
      verification_source: verificationSource || 'EMC Field GPS Capture',
      verified_by: verifiedByName || 'Field Officer'
    });

    res.json({
      message: 'Project location verified and updated successfully',
      success: true,
      latitude: updated.latitude,
      longitude: updated.longitude,
      verificationStatus: updated.verification_status
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to locate project' });
  }
});

// POST /api/gis/import/validate - Preview & validate GeoJSON or CSV before commit
router.post(
  '/import/validate',
  authenticate,
  requireRole('governor', 'deputy_governor', 'cecm', 'chief_officer', 'docket_admin', 'project_manager', 'engineer', 'field_inspector', 'sys_admin'),
  (req: AuthenticatedRequest, res: Response) => {
  try {
    const { content, fileType } = req.body;
    if (!content) {
      return res.status(400).json({ error: 'No content provided for validation' });
    }

    let parsed: any;
    if (fileType === 'csv') {
      const lines = content.split('\n').filter((l: string) => l.trim().length > 0);
      if (lines.length < 2) {
        return res.status(400).json({ error: 'CSV must contain headers and at least one data row' });
      }
      const headers = lines[0].split(',').map((h: string) => h.trim().toLowerCase());
      const records: any[] = [];
      const errors: string[] = [];

      for (let i = 1; i < lines.length; i++) {
        const row = lines[i].split(',').map((c: string) => c.trim());
        const obj: any = {};
        headers.forEach((h: string, idx: number) => {
          obj[h] = row[idx];
        });

        const lat = parseFloat(obj.latitude || obj.lat);
        const lng = parseFloat(obj.longitude || obj.lng || obj.lon);

        if (isNaN(lat) || isNaN(lng)) {
          errors.push(`Row ${i}: Missing or invalid latitude/longitude`);
        } else if (lat < 0.2 || lat > 1.4 || lng < 35.1 || lng > 35.9) {
          errors.push(`Row ${i}: Coordinates [${lat}, ${lng}] out of Elgeyo-Marakwet county bounds`);
        } else {
          records.push({
            name: obj.name || obj.project_name || `Record #${i}`,
            latitude: lat,
            longitude: lng,
            category: obj.category || 'public_buildings',
            sub_county: obj.sub_county || 'Keiyo North',
            ward: obj.ward || 'Kamariny',
            ref: obj.ref || obj.code || `CSV-${i}`,
          });
        }
      }

      return res.json({
        valid: errors.length === 0,
        totalRecords: lines.length - 1,
        validRecords: records.length,
        invalidRecords: errors.length,
        errors,
        previewRecords: records.slice(0, 5),
        records,
      });
    }

    // Default GeoJSON
    try {
      parsed = JSON.parse(content);
    } catch {
      return res.status(400).json({ error: 'Invalid JSON format in uploaded file' });
    }

    const rawFeatures = parsed.type === 'FeatureCollection' ? parsed.features : (parsed.type === 'Feature' ? [parsed] : []);
    const validRecords: any[] = [];
    const errors: string[] = [];

    rawFeatures.forEach((f: any, idx: number) => {
      if (!f.geometry || !f.geometry.coordinates) {
        errors.push(`Feature #${idx + 1}: Missing geometry coordinates`);
        return;
      }
      validRecords.push(f);
    });

    res.json({
      valid: errors.length === 0,
      totalRecords: rawFeatures.length,
      validRecords: validRecords.length,
      invalidRecords: errors.length,
      errors,
      previewRecords: validRecords.slice(0, 5),
      parsedData: parsed,
    });
  } catch (error: any) {
    res.status(400).json({ error: error.message || 'Validation failed' });
  }
});

// POST /api/gis/import/commit - Commit validated batch features
router.post(
  '/import/commit',
  authenticate,
  requireRole('governor', 'deputy_governor', 'cecm', 'chief_officer', 'docket_admin', 'project_manager', 'engineer', 'sys_admin'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { records, filename, conflictResolution } = req.body;
      const db = getDb();
      const importedBy = req.user?.full_name || 'Authorized GIS Officer';

    let count = 0;
    if (Array.isArray(records)) {
      for (const rec of records) {
        try {
          const featId = `imp-${Date.now()}-${count}`;
          const code = rec.ref || `IMP-${Date.now().toString().slice(-4)}-${count}`;
          const name = rec.name || rec.properties?.name || `Imported Asset #${count + 1}`;
          const cat = rec.category || rec.properties?.category || 'roads_transport';
          const subCounty = rec.sub_county || rec.properties?.subCounty || 'Keiyo North';
          const ward = rec.ward || rec.properties?.ward || 'Kamariny';
          const lat = rec.latitude || (rec.geometry?.type === 'Point' ? rec.geometry.coordinates[1] : null);
          const lng = rec.longitude || (rec.geometry?.type === 'Point' ? rec.geometry.coordinates[0] : null);
          const geom = rec.geometry ? JSON.stringify(rec.geometry) : JSON.stringify({ type: 'Point', coordinates: [lng, lat] });
          const geomType = rec.geometry?.type || 'Point';

          db.prepare(`
            INSERT INTO spatial_features (
              id, feature_ref, name, category, sub_category, docket_id, sub_county, ward,
              geometry_type, geojson, latitude, longitude, status, condition,
              verification_status, verification_source, verified_by, verified_at
            ) VALUES (?, ?, ?, ?, 'Imported Infrastructure Layer', 'docket-roads', ?, ?, ?, ?, ?, ?, 'active', 'Verified from survey', 'independently_verified', 'Batch Import', ?, CURRENT_TIMESTAMP)
          `).run(featId, code, name, cat, subCounty, ward, geomType, geom, lat, lng, importedBy);

          count++;
        } catch {
          // ignore duplicate ref on skip
        }
      }
    }

    // Record import log
    db.prepare(`
      INSERT INTO spatial_import_logs (id, filename, file_format, total_features, valid_features, invalid_features, conflict_strategy, imported_by, summary_notes)
      VALUES (?, ?, 'GeoJSON/CSV', ?, ?, 0, ?, ?, ?)
    `).run(
      `log-${Date.now()}`,
      filename || 'import.geojson',
      records?.length || count,
      count,
      conflictResolution || 'skip',
      importedBy,
      `Successfully committed ${count} spatial records into Elgeyo-Marakwet spatial features catalog.`
    );

    res.json({
      message: `Successfully imported ${count} spatial infrastructure features`,
      committedCount: count,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to commit import' });
  }
});

// GET /api/gis/import/logs - Get import audit trail
router.get('/import/logs', (_req: Request, res: Response) => {
  try {
    const db = getDb();
    const logs = db.prepare("SELECT * FROM spatial_import_logs ORDER BY created_at DESC LIMIT 50").all();
    res.json(logs);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch import logs' });
  }
});

// Spatial Feature Photo Storage & Evidence Endpoints
const initPhotoDb = () => {
  try {
    const db = getDb();
    db.exec(`
      CREATE TABLE IF NOT EXISTS spatial_feature_photos (
        id TEXT PRIMARY KEY,
        feature_id TEXT NOT NULL,
        photo_url TEXT NOT NULL,
        caption TEXT,
        stage TEXT,
        latitude REAL,
        longitude REAL,
        elevation REAL,
        inspector_name TEXT,
        captured_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_spatial_feat_photos ON spatial_feature_photos(feature_id, created_at DESC);
    `);
  } catch (err) {
    console.warn('Could not initialize spatial_feature_photos table:', err);
  }
};
initPhotoDb();

// GET /api/gis/features/:id/photos - Fetch all verified and user-submitted photos for any feature
router.get('/features/:id/photos', (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const db = getDb();
    initPhotoDb();

    let photos: any[] = db.prepare(
      "SELECT id, feature_id, photo_url, caption, stage, latitude, longitude, elevation, inspector_name, captured_at FROM spatial_feature_photos WHERE feature_id = ? ORDER BY created_at DESC"
    ).all(id);

    const feat = db.prepare("SELECT * FROM spatial_features WHERE id = ?").get(id) as any;
    if (feat && feat.linked_project_id) {
      try {
        const prjPhotos = db.prepare(
          "SELECT id, photo_url, caption, description as stage, latitude, longitude, elevation, captured_at, submitter_name as inspector_name FROM project_photos WHERE project_id = ? ORDER BY captured_at DESC"
        ).all(feat.linked_project_id);
        photos = [...photos, ...prjPhotos];
      } catch {}
    }

    res.json(photos);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to fetch feature photos' });
  }
});

// POST /api/gis/features/:id/photos - Upload and geotag a new location photo for any coordinate feature
router.post('/features/:id/photos', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { photoUrl, caption, stage, latitude, longitude, elevation, inspectorName } = req.body;

    if (!photoUrl || typeof photoUrl !== 'string') {
      return res.status(400).json({ error: 'Photo URL or image data is required' });
    }
    const trimmedPhotoUrl = photoUrl.trim();
    const isSafePhotoUri =
      trimmedPhotoUrl.startsWith('https://') ||
      trimmedPhotoUrl.startsWith('http://') ||
      trimmedPhotoUrl.startsWith('/') ||
      /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(trimmedPhotoUrl);
    if (!isSafePhotoUri) {
      return res.status(400).json({ error: 'Invalid or unsupported photo URI scheme' });
    }

    const db = getDb();
    initPhotoDb();
    const feat = db.prepare("SELECT * FROM spatial_features WHERE id = ?").get(id) as any;
    if (feat?.linked_project_id) {
      if (!enforceProjectAssignmentScope(req, res, feat.linked_project_id, 'GIS_FEATURE_PHOTO', id)) return;
    } else if (feat?.docket_id) {
      if (!enforceDocketScope(req, res, feat.docket_id, 'GIS_FEATURE_PHOTO', id)) return;
    }
    const photoId = `photo-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const now = new Date().toISOString();

    db.prepare(`
      INSERT INTO spatial_feature_photos (
        id, feature_id, photo_url, caption, stage, latitude, longitude, elevation, inspector_name, captured_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      photoId,
      id,
      photoUrl,
      caption || 'Geotagged Field Inspection Photo',
      stage || 'Operational Facility Inspection',
      latitude ? Number(latitude) : null,
      longitude ? Number(longitude) : null,
      elevation ? Number(elevation) : null,
      inspectorName || 'Field Engineer',
      now,
      now
    );

    // If linked to a capital project, mirror into project_photos
    if (feat && feat.linked_project_id) {
      try {
        db.prepare(`
          INSERT INTO project_photos (
            id, project_id, photo_url, caption, description, latitude, longitude, elevation, captured_at, submitted_by_id, submitter_name, submitter_role, approval_status, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'approved', ?)
        `).run(
          `prj-${photoId}`,
          feat.linked_project_id,
          photoUrl,
          caption || feat.name,
          stage || 'GIS Geotagged Field Evidence',
          latitude ? Number(latitude) : null,
          longitude ? Number(longitude) : null,
          elevation ? Number(elevation) : null,
          now,
          'gis-officer',
          inspectorName || 'County Field Inspector',
          'GIS Field Officer',
          now
        );
      } catch (err) {
        console.warn('Could not mirror photo to project_photos:', err);
      }
    }

    res.json({
      message: 'Photo uploaded and geotagged successfully',
      success: true,
      id: photoId,
      photo: {
        id: photoId,
        feature_id: id,
        photo_url: photoUrl,
        caption: caption || 'Geotagged Field Inspection Photo',
        stage: stage || 'Operational Facility Inspection',
        latitude: latitude ? Number(latitude) : null,
        longitude: longitude ? Number(longitude) : null,
        elevation: elevation ? Number(elevation) : null,
        inspector_name: inspectorName || 'Field Engineer',
        captured_at: now
      }
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to upload photo' });
  }
});

// GET /api/gis/tile-proxy - High-reliability tile proxy ensuring zero-CORS map rasterization
router.get('/tile-proxy', async (req: Request, res: Response) => {
  try {
    const tileUrl = req.query.url as string;
    if (!tileUrl || !tileUrl.startsWith('https://')) {
      return res.status(400).send('Valid HTTPS tile URL required');
    }
    const parsed = new URL(tileUrl);
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password) {
      return res.status(400).send('Invalid tile URL');
    }
    const allowedHosts = ['cartocdn.com', 'arcgisonline.com', 'openstreetmap.fr', 'openstreetmap.org'];
    const hostname = parsed.hostname.toLowerCase();
    const isAllowed = allowedHosts.some(h => hostname === h || hostname.endsWith(`.${h}`));
    if (!isAllowed) {
      return res.status(403).send('Disallowed tile host');
    }

    const response = await fetch(parsed.toString(), {
      headers: {
        'User-Agent': 'EMC-360-GIS-Cadastre/2.0 (County Government of Elgeyo-Marakwet)',
        'Accept': 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8'
      }
    });

    if (!response.ok) {
      return res.status(response.status).send('Upstream tile error');
    }

    const contentType = response.headers.get('content-type') || 'image/png';
    if (!contentType.startsWith('image/')) {
      return res.status(415).send('Invalid upstream tile content type');
    }
    const buffer = Buffer.from(await response.arrayBuffer());

    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=86400');
    res.send(buffer);
  } catch (error: any) {
    res.status(500).send('Failed to proxy tile: ' + error.message);
  }
});

export default router;

