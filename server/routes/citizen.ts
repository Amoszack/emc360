import { Router, Response } from 'express';
import { authenticate, AuthenticatedRequest, requireRole, logAudit, enforceDocketScope, resolveScopedDocketId, isDocketIsolatedUser } from '../auth';
import { CitizenService } from '../services/CitizenService';
import { getDb } from '../db';

export const citizenRouter = Router();

// ==========================================
// Public Endpoints (Accessible to all residents)
// ==========================================

// 1. Directory of County Services
citizenRouter.get('/citizen/directory', (req, res) => {
  try {
    const { docketId, category, search } = req.query;
    const services = CitizenService.getServicesDirectory({
      docketId: docketId as string,
      category: category as string,
      search: search as string,
    });
    res.json(services);
  } catch (err: any) {
    console.error('Error fetching services directory:', err);
    res.status(500).json({ error: 'Failed to retrieve county services directory.' });
  }
});

citizenRouter.get('/citizen/directory/:id', (req, res) => {
  try {
    const service = CitizenService.getServiceById(req.params.id);
    if (!service) {
      return res.status(404).json({ error: 'County service entry not found.' });
    }
    res.json(service);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to retrieve service details.' });
  }
});

// 2. Submit Service Request / Infrastructure Defect
citizenRouter.post('/citizen/requests', (req, res) => {
  try {
    const {
      service_id,
      service_category,
      subject,
      description,
      docket_id,
      department_id,
      sub_county,
      ward,
      location_details,
      latitude,
      longitude,
      priority,
      is_anonymous,
      citizen_name,
      citizen_phone,
      citizen_email,
      attachments,
    } = req.body;

    if (!subject || !description || !docket_id || !sub_county || !location_details) {
      return res.status(400).json({
        error: 'Missing required fields: subject, description, docket_id, sub_county, and location_details are required.',
      });
    }

    const newRequest = CitizenService.submitServiceRequest({
      service_id,
      service_category: service_category || 'Service Request',
      subject: subject.trim(),
      description: description.trim(),
      docket_id,
      department_id,
      sub_county,
      ward,
      location_details,
      latitude: latitude ? parseFloat(latitude) : undefined,
      longitude: longitude ? parseFloat(longitude) : undefined,
      priority: priority || 'normal',
      is_anonymous: Boolean(is_anonymous),
      citizen_name: citizen_name ? citizen_name.trim() : undefined,
      citizen_phone: citizen_phone ? citizen_phone.trim() : undefined,
      citizen_email: citizen_email ? citizen_email.trim() : undefined,
      attachments,
    });

    res.status(201).json(newRequest);
  } catch (err: any) {
    console.error('Error submitting citizen service request:', err);
    res.status(500).json({ error: 'Failed to submit service request.' });
  }
});

// 3. Track Request Publicly by Tracking Reference Number (Secure, strictly no internal notes)
citizenRouter.get('/citizen/requests/track/:trackingNumber', (req, res) => {
  try {
    const trackingNumber = req.params.trackingNumber.trim().toUpperCase();
    const result = CitizenService.getPublicRequestByTrackingNumber(trackingNumber);

    if (!result.request) {
      return res.status(404).json({
        error: `No service request found matching tracking reference "${trackingNumber}". Please verify your reference number.`,
      });
    }

    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to query tracking information.' });
  }
});

// 4. Submit Citizen Feedback on Resolved Request
citizenRouter.post('/citizen/requests/track/:trackingNumber/feedback', (req, res) => {
  try {
    const trackingNumber = req.params.trackingNumber.trim().toUpperCase();
    const { rating, feedback } = req.body;

    if (!rating || typeof rating !== 'number' || rating < 1 || rating > 5) {
      return res.status(400).json({ error: 'Rating must be an integer between 1 and 5 stars.' });
    }

    const success = CitizenService.addCitizenFeedback(trackingNumber, rating, feedback);
    if (!success) {
      return res.status(404).json({ error: 'Could not find case matching reference to record feedback.' });
    }

    res.json({ success: true, message: 'Thank you for your valuable feedback on county service delivery.' });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to submit citizen feedback.' });
  }
});

// 5. Submit Official Citizen Complaint or Whistleblower Report
citizenRouter.post('/citizen/complaints', (req, res) => {
  try {
    const {
      category,
      docket_id,
      department_id,
      subject,
      allegation_details,
      affected_service,
      sub_county,
      ward,
      location_details,
      is_confidential,
      complainant_name,
      complainant_phone,
      complainant_email,
      is_anonymous,
      priority,
    } = req.body;

    if (!category || !docket_id || !subject || !allegation_details || !sub_county) {
      return res.status(400).json({
        error: 'Missing required complaint information: category, docket_id, subject, allegation_details, and sub_county are required.',
      });
    }

    const complaint = CitizenService.submitComplaint({
      category,
      docket_id,
      department_id,
      subject: subject.trim(),
      allegation_details: allegation_details.trim(),
      affected_service,
      sub_county,
      ward,
      location_details,
      is_confidential: Boolean(is_confidential),
      complainant_name,
      complainant_phone,
      complainant_email,
      is_anonymous: Boolean(is_anonymous),
      priority: priority || 'routine',
    });

    res.status(201).json(complaint);
  } catch (err: any) {
    console.error('Error submitting citizen complaint:', err);
    res.status(500).json({ error: 'Failed to submit complaint record.' });
  }
});

// 5b. Privacy-Safe Complaint Tracking (Strictly masks complainant PII and internal notes)
citizenRouter.get('/citizen/complaints/track/:complaintNumber', (req, res) => {
  try {
    const record = CitizenService.getPublicComplaintByNumber(req.params.complaintNumber);
    if (!record) {
      return res.status(404).json({ error: `No complaint found matching reference "${req.params.complaintNumber}".` });
    }
    res.json(record);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to look up complaint status.' });
  }
});

// 5c. Public County Announcements
citizenRouter.get('/citizen/announcements', (req, res) => {
  try {
    const { docketId } = req.query;
    res.json(CitizenService.listAnnouncements({ docketId: docketId as string, includeUnpublished: false }));
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to load county announcements.' });
  }
});

// 6. Public Consultations & Submissions
citizenRouter.get('/citizen/consultations', (req, res) => {
  try {
    const { docketId, status } = req.query;
    const consultations = CitizenService.listConsultations({
      docketId: docketId as string,
      status: status as string,
    });
    res.json(consultations);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to retrieve public consultations.' });
  }
});

citizenRouter.get('/citizen/consultations/:id', (req, res) => {
  try {
    const consultation = CitizenService.getConsultationById(req.params.id);
    if (!consultation) {
      return res.status(404).json({ error: 'Public consultation notice not found.' });
    }
    res.json(consultation);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to retrieve consultation notice.' });
  }
});

citizenRouter.post('/citizen/consultations/:id/submit', (req, res) => {
  try {
    const {
      participant_name,
      participant_type,
      sub_county,
      ward,
      phone,
      email,
      proposal_title,
      written_memorandum,
      attachment_url,
    } = req.body;

    if (!participant_name || !sub_county || !proposal_title || !written_memorandum) {
      return res.status(400).json({
        error: 'Missing required fields: participant_name, sub_county, proposal_title, and written_memorandum are required.',
      });
    }

    const sub = CitizenService.submitConsultationMemorandum({
      consultation_id: req.params.id,
      participant_name: participant_name.trim(),
      participant_type,
      sub_county,
      ward,
      phone,
      email,
      proposal_title: proposal_title.trim(),
      written_memorandum: written_memorandum.trim(),
      attachment_url,
    });

    res.status(201).json(sub);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to record consultation submission.' });
  }
});

// 7. Map Georeferenced Reports
citizenRouter.get('/citizen/map-reports', (req, res) => {
  try {
    const reports = CitizenService.getPublicMapReports();
    res.json(reports);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to retrieve georeferenced public reports.' });
  }
});

// 7b. Public Sub-County Projects & Infrastructure Register
citizenRouter.get('/citizen/subcounty-projects', (req, res) => {
  try {
    const { subCounty, docketId, search } = req.query;
    const projects = CitizenService.getSubcountyProjects({
      subCounty: subCounty as string,
      docketId: docketId as string,
      search: search as string,
    });
    res.json(projects);
  } catch (err: any) {
    console.error('Error fetching subcounty projects:', err);
    res.status(500).json({ error: 'Failed to retrieve sub-county projects list.' });
  }
});

// 7b-2. Public County Dockets Directory for Project Gallery
citizenRouter.get('/citizen/dockets', (req, res) => {
  try {
    const dockets = CitizenService.getPublicDockets();
    res.json(dockets);
  } catch (err: any) {
    console.error('Error fetching public dockets:', err);
    res.status(500).json({ error: 'Failed to retrieve county dockets.' });
  }
});

// 7c. Public Citizen Reactions & Feedback
citizenRouter.get('/citizen/project-feedback', (req, res) => {
  try {
    const { subCounty, docketId, projectId, search, limit } = req.query;
    const feedbacks = CitizenService.getProjectFeedback({
      subCounty: subCounty as string,
      docketId: docketId as string,
      projectId: projectId as string,
      search: search as string,
      limit: limit ? parseInt(limit as string, 10) : undefined,
    });
    res.json(feedbacks);
  } catch (err: any) {
    console.error('Error fetching project feedback:', err);
    res.status(500).json({ error: 'Failed to retrieve citizen project feedback.' });
  }
});

// 7d. Submit Citizen Reaction / Feedback on Project
citizenRouter.post('/citizen/project-feedback', (req, res) => {
  try {
    const {
      projectId,
      projectName,
      docketId,
      subCounty,
      ward,
      citizenName,
      isAnonymous,
      reactionType,
      rating,
      feedbackText,
    } = req.body;

    if (!projectName || !subCounty || !feedbackText) {
      return res.status(400).json({ error: 'Project name, sub-county, and feedback message are required.' });
    }

    const feedback = CitizenService.submitProjectFeedback({
      projectId,
      projectName,
      docketId,
      subCounty,
      ward,
      citizenName: citizenName || 'Resident',
      isAnonymous: Boolean(isAnonymous),
      reactionType: reactionType || 'praise',
      rating: Number(rating) || 5,
      feedbackText,
    });

    res.status(201).json(feedback);
  } catch (err: any) {
    console.error('Error submitting citizen project feedback:', err);
    res.status(500).json({ error: 'Failed to submit feedback.' });
  }
});

// 7e. Upvote / Like a Citizen Reaction
citizenRouter.post('/citizen/project-feedback/:id/like', (req, res) => {
  try {
    const result = CitizenService.likeProjectFeedback(req.params.id);
    if (!result.success) {
      return res.status(404).json({ error: 'Feedback record not found.' });
    }
    res.json(result);
  } catch (err: any) {
    console.error('Error liking project feedback:', err);
    res.status(500).json({ error: 'Failed to register reaction endorsement.' });
  }
});

// ==========================================
// Officer & Department Workspaces (Guarded)
// ==========================================

// 8. Citizen Services Executive & Operational Metrics
citizenRouter.get('/citizen/metrics', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { docketId, subCounty } = req.query;
    const scope = resolveScopedDocketId(req, res, docketId as string, 'CITIZEN_METRICS');
    if (!scope.ok) return;
    const metrics = CitizenService.getExecutiveCitizenMetrics({
      docketId: scope.docketId,
      subCounty: subCounty as string,
    });
    res.json(metrics);
  } catch (err: any) {
    console.error('Error fetching citizen metrics:', err);
    res.status(500).json({ error: 'Failed to compute citizen service metrics.' });
  }
});

// 9. Officer Requests Queue List & Search
citizenRouter.get('/citizen/requests', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { docketId, status, subCounty, priority, overdueOnly, search } = req.query;
    const scope = resolveScopedDocketId(req, res, docketId as string, 'CITIZEN_REQUESTS');
    if (!scope.ok) return;
    const requests = CitizenService.listServiceRequests({
      docketId: scope.docketId,
      status: status as string,
      subCounty: subCounty as string,
      priority: priority as string,
      overdueOnly: overdueOnly === 'true',
      search: search as string,
    });
    res.json(requests);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to list service requests.' });
  }
});

// 10. Single Request Details with Internal Notes & Updates History
citizenRouter.get('/citizen/requests/:id', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const request = CitizenService.getRequestById(req.params.id);
    if (!request) {
      return res.status(404).json({ error: 'Service request record not found.' });
    }
    if (!enforceDocketScope(req, res, (request as any).docket_id, 'CITIZEN_REQUEST', req.params.id)) return;
    const updates = CitizenService.getRequestUpdates(req.params.id, true);
    res.json({ request, updates });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to retrieve request details.' });
  }
});

// 11. Update Request Status (with Citizen or Internal note)
citizenRouter.patch('/citizen/requests/:id/status', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const existing = CitizenService.getRequestById(req.params.id) as any;
    if (!existing) return res.status(404).json({ error: 'Request record not found.' });
    if (!enforceDocketScope(req, res, existing.docket_id, 'CITIZEN_REQUEST', req.params.id)) return;

    const { newStatus, message, resolution_summary, reopen_reason, is_internal_only } = req.body;
    if (!newStatus || !message) {
      return res.status(400).json({ error: 'newStatus and update message are required.' });
    }

    const updated = CitizenService.updateRequestStatus(req.params.id, newStatus, message, req.user!, {
      resolution_summary,
      reopen_reason,
      is_internal_only: Boolean(is_internal_only),
    });

    if (!updated) {
      return res.status(404).json({ error: 'Request record not found.' });
    }

    logAudit({
      userId: req.user!.id,
      userName: req.user!.full_name,
      userRole: req.user!.role,
      action: 'UPDATE_CITIZEN_REQUEST_STATUS',
      resourceType: 'CITIZEN_REQUEST',
      resourceId: req.params.id,
      details: { newStatus, message },
    });

    res.json(updated);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to transition request status.' });
  }
});

// 12. Assign Officer to Request
citizenRouter.patch('/citizen/requests/:id/assign', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const existing = CitizenService.getRequestById(req.params.id) as any;
    if (!existing) return res.status(404).json({ error: 'Request record not found.' });
    if (!enforceDocketScope(req, res, existing.docket_id, 'CITIZEN_REQUEST', req.params.id)) return;

    const { assignedToUserId, assignedToName, note } = req.body;
    if (!assignedToUserId || !assignedToName) {
      return res.status(400).json({ error: 'assignedToUserId and assignedToName are required.' });
    }

    const updated = CitizenService.assignRequest(req.params.id, assignedToUserId, assignedToName, req.user!, note);
    if (!updated) {
      return res.status(404).json({ error: 'Request record not found.' });
    }

    logAudit({
      userId: req.user!.id,
      userName: req.user!.full_name,
      userRole: req.user!.role,
      action: 'ASSIGN_CITIZEN_REQUEST',
      resourceType: 'CITIZEN_REQUEST',
      resourceId: req.params.id,
      details: { assignedToUserId, assignedToName },
    });

    res.json(updated);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to assign officer to request.' });
  }
});

// 13. Add Internal Staff Note
citizenRouter.post('/citizen/requests/:id/internal-notes', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const existing = CitizenService.getRequestById(req.params.id) as any;
    if (!existing) return res.status(404).json({ error: 'Request record not found.' });
    if (!enforceDocketScope(req, res, existing.docket_id, 'CITIZEN_REQUEST', req.params.id)) return;

    const { message } = req.body;
    if (!message || !message.trim()) {
      return res.status(400).json({ error: 'Message content is required.' });
    }

    const note = CitizenService.addInternalNote(req.params.id, message.trim(), req.user!);
    if (!note) {
      return res.status(404).json({ error: 'Request record not found.' });
    }

    res.status(201).json(note);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to record internal note.' });
  }
});

// 14. Link Request to Capital Project
citizenRouter.patch('/citizen/requests/:id/link-project', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const existing = CitizenService.getRequestById(req.params.id) as any;
    if (!existing) return res.status(404).json({ error: 'Request record not found.' });
    if (!enforceDocketScope(req, res, existing.docket_id, 'CITIZEN_REQUEST', req.params.id)) return;

    const { projectId } = req.body;
    const success = CitizenService.linkProjectToRequest(req.params.id, projectId || null, req.user!);
    if (!success) {
      return res.status(404).json({ error: 'Request record not found.' });
    }
    res.json({ success: true, message: 'Infrastructure case linked to capital project.' });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to link case to capital project.' });
  }
});

// 15. Complaints Queue (Role protected)
citizenRouter.get('/citizen/complaints', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { docketId, category, investigationStatus, priority, search } = req.query;
    const scope = resolveScopedDocketId(req, res, docketId as string, 'CITIZEN_COMPLAINTS');
    if (!scope.ok) return;
    const complaints = CitizenService.listComplaints(
      {
        docketId: scope.docketId,
        category: category as string,
        investigationStatus: investigationStatus as string,
        priority: priority as string,
        search: search as string,
      },
      req.user
    );
    res.json(complaints);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to list complaints register.' });
  }
});

citizenRouter.get('/citizen/complaints/:id', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const row = getDb().prepare('SELECT docket_id FROM citizen_complaints WHERE id = ?').get(req.params.id) as any;
    if (!row) return res.status(404).json({ error: 'Complaint record not found or access restricted.' });
    if (!enforceDocketScope(req, res, row.docket_id, 'CITIZEN_COMPLAINT', req.params.id)) return;
    const complaint = CitizenService.getComplaintById(req.params.id, req.user);
    if (!complaint) {
      return res.status(404).json({ error: 'Complaint record not found or access restricted.' });
    }
    res.json(complaint);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to retrieve complaint record.' });
  }
});

citizenRouter.patch('/citizen/complaints/:id/investigate', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const {
      investigation_status,
      assigned_investigator_id,
      assigned_investigator_name,
      investigation_findings,
      remedial_action_taken,
      resolution_outcome,
    } = req.body;

    if (!investigation_status) {
      return res.status(400).json({ error: 'investigation_status is required.' });
    }

    const existingComplaint = getDb().prepare('SELECT docket_id FROM citizen_complaints WHERE id = ?').get(req.params.id) as any;
    if (!existingComplaint) {
      return res.status(404).json({ error: 'Complaint not found or access restricted.' });
    }
    if (!enforceDocketScope(req, res, existingComplaint.docket_id, 'CITIZEN_COMPLAINT', req.params.id)) return;

    const updated = CitizenService.investigateComplaint(
      req.params.id,
      {
        investigation_status,
        assigned_investigator_id,
        assigned_investigator_name,
        investigation_findings,
        remedial_action_taken,
        resolution_outcome,
      },
      req.user!
    );

    if (!updated) {
      return res.status(404).json({ error: 'Complaint not found or access restricted.' });
    }

    logAudit({
      userId: req.user!.id,
      userName: req.user!.full_name,
      userRole: req.user!.role,
      action: 'UPDATE_COMPLAINT_INVESTIGATION',
      resourceType: 'CITIZEN_COMPLAINT',
      resourceId: req.params.id,
      details: { investigation_status, investigation_findings },
    });

    res.json(updated);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to update complaint investigation.' });
  }
});

citizenRouter.patch('/citizen/complaints/:id/escalate', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { escalated_to, escalation_reason, conflict_of_interest_noted } = req.body;
    if (!escalated_to || !escalation_reason) {
      return res.status(400).json({ error: 'escalated_to and escalation_reason are required.' });
    }

    const existingComplaint = getDb().prepare('SELECT docket_id FROM citizen_complaints WHERE id = ?').get(req.params.id) as any;
    if (!existingComplaint) {
      return res.status(404).json({ error: 'Complaint not found or access restricted.' });
    }
    if (!enforceDocketScope(req, res, existingComplaint.docket_id, 'CITIZEN_COMPLAINT', req.params.id)) return;

    const updated = CitizenService.escalateComplaint(
      req.params.id,
      {
        escalated_to,
        escalation_reason,
        conflict_of_interest_noted: Boolean(conflict_of_interest_noted),
      },
      req.user!
    );

    if (!updated) {
      return res.status(404).json({ error: 'Complaint not found or access restricted.' });
    }

    logAudit({
      userId: req.user!.id,
      userName: req.user!.full_name,
      userRole: req.user!.role,
      action: 'ESCALATE_COMPLAINT',
      resourceType: 'CITIZEN_COMPLAINT',
      resourceId: req.params.id,
      details: { escalated_to, escalation_reason },
    });

    res.json(updated);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to escalate complaint.' });
  }
});

// 16. Service Directory Administration
citizenRouter.post(
  '/citizen/directory',
  authenticate,
  requireRole('sys_admin', 'docket_admin', 'cecm', 'chief_officer'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      if (!enforceDocketScope(req, res, req.body?.docket_id || req.user?.docket_id, 'CITIZEN_SERVICE_DIRECTORY')) return;
      const created = CitizenService.createService(
        { ...req.body, docket_id: req.body?.docket_id || req.user?.docket_id },
        req.user!
      );
      res.status(201).json(created);
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to create service entry.' });
    }
  }
);

citizenRouter.put(
  '/citizen/directory/:id',
  authenticate,
  requireRole('sys_admin', 'docket_admin', 'cecm', 'chief_officer'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const row = getDb().prepare('SELECT docket_id FROM citizen_services_directory WHERE id = ?').get(req.params.id) as any;
      if (!row) return res.status(404).json({ error: 'Service entry not found.' });
      if (!enforceDocketScope(req, res, row.docket_id, 'CITIZEN_SERVICE_DIRECTORY', req.params.id)) return;
      const updated = CitizenService.updateService(req.params.id, req.body, req.user!);
      if (!updated) return res.status(404).json({ error: 'Service entry not found.' });
      res.json(updated);
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to update service entry.' });
    }
  }
);

// 17. Public Consultations Administration
citizenRouter.post(
  '/citizen/consultations',
  authenticate,
  requireRole('sys_admin', 'governor', 'deputy_governor', 'cecm', 'chief_officer', 'docket_admin'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      if (!enforceDocketScope(req, res, req.body?.docket_id || req.user?.docket_id, 'PUBLIC_CONSULTATION')) return;
      const created = CitizenService.createConsultation(
        { ...req.body, docket_id: req.body?.docket_id || req.user?.docket_id },
        req.user!
      );
      res.status(201).json(created);
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to publish consultation notice.' });
    }
  }
);

citizenRouter.patch(
  '/citizen/consultations/:id/publish-outcomes',
  authenticate,
  requireRole('sys_admin', 'governor', 'deputy_governor', 'cecm', 'chief_officer'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const row = getDb().prepare('SELECT docket_id FROM public_consultations WHERE id = ?').get(req.params.id) as any;
      if (!row) return res.status(404).json({ error: 'Consultation record not found.' });
      if (!enforceDocketScope(req, res, row.docket_id, 'PUBLIC_CONSULTATION', req.params.id)) return;
      const updated = CitizenService.publishConsultationOutcomes(req.params.id, req.body, req.user!);
      if (!updated) return res.status(404).json({ error: 'Consultation record not found.' });
      res.json(updated);
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to publish consultation outcomes.' });
    }
  }
);

citizenRouter.get('/citizen/consultations/:id/submissions', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const submissions = CitizenService.listConsultationSubmissions(req.params.id);
    res.json(submissions);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to retrieve consultation submissions.' });
  }
});

// 18. Notification Logs
citizenRouter.get('/citizen/notifications', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 50;
    const logs = CitizenService.getNotificationLogs(limit);
    res.json(logs);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to retrieve notification logs.' });
  }
});

// 19. Export CSV
citizenRouter.get('/citizen/export', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const scope = resolveScopedDocketId(req, res, req.query.docketId as string, 'CITIZEN_EXPORT');
    if (!scope.ok) return;
    if (scope.docketId) {
      const rows = CitizenService.listServiceRequests({ docketId: scope.docketId }) as any[];
      const headers = ['tracking_number', 'subject', 'service_category', 'sub_county', 'ward', 'priority', 'status', 'created_at'];
      const csvLines = [headers.join(','), ...rows.map(r => headers.map(h => `"${String(r[h] ?? '').replace(/"/g, '""')}"`).join(','))];
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename="EMC360_Docket_Service_Requests.csv"');
      return res.status(200).send(csvLines.join('\n'));
    }
    const csvData = CitizenService.exportRequestsCsv();
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="EMC360_Citizen_Service_Requests.csv"');
    res.status(200).send(csvData);
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to export CSV report.' });
  }
});

// 20. County Announcements Administration
citizenRouter.get('/citizen/announcements/admin', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { docketId } = req.query;
    const scope = resolveScopedDocketId(req, res, docketId as string, 'COUNTY_ANNOUNCEMENTS');
    if (!scope.ok) return;
    res.json(CitizenService.listAnnouncements({ docketId: scope.docketId, includeUnpublished: true }));
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to load county announcements.' });
  }
});

citizenRouter.post(
  '/citizen/announcements',
  authenticate,
  requireRole('governor', 'deputy_governor', 'cecm', 'chief_officer', 'docket_admin', 'sys_admin'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const { title, summary } = req.body;
      if (!title || !summary) {
        return res.status(400).json({ error: 'Announcement title and summary are required.' });
      }
      if (!enforceDocketScope(req, res, req.body?.docket_id || req.user?.docket_id, 'COUNTY_ANNOUNCEMENT')) return;
      const created = CitizenService.createAnnouncement(
        { ...req.body, docket_id: req.body?.docket_id || req.user?.docket_id },
        req.user!
      );
      logAudit({
        userId: req.user!.id,
        userName: req.user!.full_name,
        userRole: req.user!.role,
        action: 'CREATE_COUNTY_ANNOUNCEMENT',
        resourceType: 'COUNTY_ANNOUNCEMENT',
        resourceId: (created as any).id,
        details: { title, noticeCode: (created as any).notice_code },
      });
      res.status(201).json(created);
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to publish county announcement.' });
    }
  }
);

citizenRouter.patch(
  '/citizen/announcements/:id/publish',
  authenticate,
  requireRole('governor', 'deputy_governor', 'cecm', 'chief_officer', 'docket_admin', 'sys_admin'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const row = getDb().prepare('SELECT docket_id FROM county_announcements WHERE id = ?').get(req.params.id) as any;
      if (!row) return res.status(404).json({ error: 'Announcement not found.' });
      if (!enforceDocketScope(req, res, row.docket_id, 'COUNTY_ANNOUNCEMENT', req.params.id)) return;
      const updated = CitizenService.toggleAnnouncementPublish(req.params.id, Boolean(req.body.is_published));
      if (!updated) return res.status(404).json({ error: 'Announcement not found.' });
      res.json(updated);
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to update announcement publish state.' });
    }
  }
);

// 21. Service Delivery SLA Policies, Analytics & Escalation Engine
citizenRouter.get('/citizen/sla/policies', authenticate, (_req: AuthenticatedRequest, res: Response) => {
  try {
    res.json(CitizenService.getSlaPolicies());
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to load SLA policies' });
  }
});

citizenRouter.put(
  '/citizen/sla/policies/:id',
  authenticate,
  requireRole('governor', 'deputy_governor', 'cecm', 'chief_officer', 'sys_admin'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const updated = CitizenService.updateSlaPolicy(req.params.id, req.body);
      res.json(updated);
    } catch (err: any) {
      res.status(400).json({ error: err.message || 'Failed to update SLA policy' });
    }
  }
);

citizenRouter.get('/citizen/sla/analytics', authenticate, (req: AuthenticatedRequest, res: Response) => {
  try {
    const scope = resolveScopedDocketId(req, res, req.query.docketId as string, 'CITIZEN_SLA_ANALYTICS');
    if (!scope.ok) return;
    res.json(CitizenService.getSlaAnalytics(scope.docketId));
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to compute SLA analytics' });
  }
});

citizenRouter.post(
  '/citizen/sla/evaluate-escalations',
  authenticate,
  requireRole('governor', 'deputy_governor', 'cecm', 'chief_officer', 'docket_admin', 'sys_admin'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const result = CitizenService.evaluateAndEscalateSlaBreaches(req.user!);
      logAudit({
        userId: req.user?.id,
        userName: req.user?.full_name,
        userRole: req.user?.role,
        action: 'SLA_ESCALATION_EVALUATED',
        resourceType: 'CITIZEN_SLA',
        resourceId: 'batch',
        ipAddress: req.ip,
        details: result,
      });
      res.json(result);
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to run SLA escalation check' });
    }
  }
);

