import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api, resolveApiUrl } from '../../lib/api';
import type {
  CitizenServiceRecord,
  CitizenServiceRequestRecord,
  CitizenRequestUpdateRecord,
  CitizenComplaintRecord,
  PublicConsultationRecord,
  ConsultationSubmissionRecord,
  CitizenNotificationLogRecord,
  CitizenExecutiveMetrics,
  CountyAnnouncementRecord,
  Docket,
  Project,
  SlaPolicyRecord,
  SlaAnalyticsResponse,
} from '../../types';
import {
  MessageSquareText,
  Search,
  Filter,
  PlusCircle,
  Clock,
  CheckCircle,
  AlertTriangle,
  MapPin,
  FileText,
  Users,
  ShieldCheck,
  Star,
  Send,
  Eye,
  RefreshCw,
  Download,
  Calendar,
  Building,
  Phone,
  Mail,
  ChevronRight,
  ExternalLink,
  Lock,
  Compass,
  AlertCircle,
  UserCheck,
  ArrowUpRight,
  Sparkles,
  Megaphone,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import { ChartCard, CircularProgressGauge, EmcTooltip } from '../charts';

export const CitizenServicesManagement: React.FC = () => {
  const { user } = useAuth();

  // Mode: 'public_portal' (citizen resident experience) or 'officer_workspace' (county staff management)
  const [activeMode, setActiveMode] = useState<'public_portal' | 'officer_workspace'>(
    user ? 'officer_workspace' : 'public_portal'
  );

  // Sub-tabs in Public Portal
  const [portalTab, setPortalTab] = useState<'directory' | 'announcements' | 'submit' | 'track' | 'complaints' | 'consultations'>('directory');

  // Sub-tabs in Officer Workspace
  const [officerTab, setOfficerTab] = useState<'analytics' | 'requests' | 'complaints_mgmt' | 'consultations_mgmt' | 'directory_mgmt' | 'announcements_mgmt' | 'sla_monitoring' | 'notifications'>('analytics');

  // Common State
  const [dockets, setDockets] = useState<Docket[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [services, setServices] = useState<CitizenServiceRecord[]>([]);
  const [announcements, setAnnouncements] = useState<CountyAnnouncementRecord[]>([]);
  const [adminAnnouncements, setAdminAnnouncements] = useState<CountyAnnouncementRecord[]>([]);
  const [announcementCategoryFilter, setAnnouncementCategoryFilter] = useState<string>('all');
  const [metrics, setMetrics] = useState<CitizenExecutiveMetrics | null>(null);
  const [requests, setRequests] = useState<CitizenServiceRequestRecord[]>([]);
  const [complaints, setComplaints] = useState<CitizenComplaintRecord[]>([]);
  const [consultations, setConsultations] = useState<PublicConsultationRecord[]>([]);
  const [notifications, setNotifications] = useState<CitizenNotificationLogRecord[]>([]);
  const [slaPolicies, setSlaPolicies] = useState<SlaPolicyRecord[]>([]);
  const [slaAnalytics, setSlaAnalytics] = useState<SlaAnalyticsResponse | null>(null);
  const [evaluatingSla, setEvaluatingSla] = useState(false);
  const [editingPolicy, setEditingPolicy] = useState<SlaPolicyRecord | null>(null);
  const [policyForm, setPolicyForm] = useState({ firstResponseHours: '24', resolutionTargetHours: '120', escalationRole: 'chief_officer', autoEscalateOnBreach: true });
  const [loading, setLoading] = useState(false);
  const [notificationMsg, setNotificationMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Filters for Officer Queues
  const [selectedDocket, setSelectedDocket] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [selectedSubCounty, setSelectedSubCounty] = useState<string>('all');
  const [selectedPriority, setSelectedPriority] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [overdueOnly, setOverdueOnly] = useState<boolean>(false);

  // Modal / Detail States
  const [activeRequestDetail, setActiveRequestDetail] = useState<{
    request: CitizenServiceRequestRecord;
    updates: CitizenRequestUpdateRecord[];
  } | null>(null);
  const [activeComplaintDetail, setActiveComplaintDetail] = useState<CitizenComplaintRecord | null>(null);
  const [activeConsultationDetail, setActiveConsultationDetail] = useState<PublicConsultationRecord | null>(null);
  const [consultationSubmissions, setConsultationSubmissions] = useState<ConsultationSubmissionRecord[]>([]);

  // Action Modals
  const [showStatusModal, setShowStatusModal] = useState(false);
  const [statusUpdateForm, setStatusUpdateForm] = useState({
    newStatus: 'in_progress',
    message: '',
    isInternalOnly: false,
    resolutionSummary: '',
  });

  const [showAssignModal, setShowAssignModal] = useState(false);
  const [assignForm, setAssignForm] = useState({
    assignedToName: '',
    assignedToUserId: '',
    note: '',
  });

  const [showInternalNoteModal, setShowInternalNoteModal] = useState(false);
  const [internalNoteText, setInternalNoteText] = useState('');

  const [showLinkProjectModal, setShowLinkProjectModal] = useState(false);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');

  // Complaint Action Modals
  const [showInvestigateModal, setShowInvestigateModal] = useState(false);
  const [investigateForm, setInvestigateForm] = useState({
    investigation_status: 'investigation_active',
    assigned_investigator_name: '',
    assigned_investigator_id: '',
    investigation_findings: '',
    remedial_action_taken: '',
    resolution_outcome: '',
  });

  const [showEscalateModal, setShowEscalateModal] = useState(false);
  const [escalateForm, setEscalateForm] = useState({
    escalated_to: 'County Secretary & Director of Internal Audit',
    escalation_reason: '',
    conflict_of_interest_noted: true,
  });

  // Public Tracking State
  const [trackingInput, setTrackingInput] = useState('');
  const [trackedResult, setTrackedResult] = useState<{
    request: Partial<CitizenServiceRequestRecord> | null;
    publicUpdates: CitizenRequestUpdateRecord[];
  } | null>(null);
  const [trackedComplaint, setTrackedComplaint] = useState<{
    complaint_number: string;
    category: string;
    docket_name?: string;
    sub_county: string;
    subject: string;
    investigation_status: string;
    priority: string;
    remedial_action_taken?: string | null;
    resolution_outcome?: string | null;
    created_at: string;
    updated_at: string;
  } | null>(null);
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [feedbackRating, setFeedbackRating] = useState<number>(5);
  const [feedbackComments, setFeedbackComments] = useState('');
  const [feedbackSubmitted, setFeedbackSubmitted] = useState(false);

  // Officer County Announcements Form State
  const [newAnnouncementForm, setNewAnnouncementForm] = useState({
    title: '',
    category: 'service_notice' as 'service_notice' | 'tender_notice' | 'public_participation' | 'health_advisory' | 'emergency_alert' | 'executive_statement',
    docket_id: '',
    sub_county: 'Countywide',
    priority: 'normal' as 'normal' | 'high' | 'urgent',
    effective_date: new Date().toISOString().split('T')[0],
    expiry_date: '',
    summary: '',
    body: '',
    is_published: true,
  });

  // Public Submission Form State
  const [newRequestForm, setNewRequestForm] = useState({
    service_id: '',
    service_category: 'Infrastructure Defect',
    subject: '',
    description: '',
    docket_id: 'roads-transport',
    sub_county: 'Keiyo North',
    ward: 'Kamariny',
    location_details: '',
    latitude: 0.6728,
    longitude: 35.5124,
    priority: 'normal' as 'low' | 'normal' | 'urgent' | 'emergency',
    is_anonymous: false,
    citizen_name: '',
    citizen_phone: '',
    citizen_email: '',
  });
  const [submittedReference, setSubmittedReference] = useState<string | null>(null);

  // Public Complaint Form State
  const [newComplaintForm, setNewComplaintForm] = useState({
    category: 'service_delivery' as 'service_delivery' | 'officer_conduct' | 'infrastructure_delay' | 'billing_revenue',
    docket_id: 'water-environment',
    subject: '',
    allegation_details: '',
    affected_service: '',
    sub_county: 'Keiyo North',
    ward: 'Tambach',
    location_details: '',
    is_confidential: false,
    is_anonymous: false,
    complainant_name: '',
    complainant_phone: '',
    complainant_email: '',
    priority: 'routine' as 'routine' | 'elevated' | 'critical',
  });
  const [submittedComplaintNumber, setSubmittedComplaintNumber] = useState<string | null>(null);

  // Consultation Submission State
  const [consultationSubmitModal, setConsultationSubmitModal] = useState<PublicConsultationRecord | null>(null);
  const [consultationMemorandumForm, setConsultationMemorandumForm] = useState({
    participant_name: '',
    participant_type: 'resident' as 'resident' | 'community_group' | 'cbo_ngo' | 'business_association',
    sub_county: 'Keiyo North',
    ward: 'Kamariny',
    phone: '',
    email: '',
    proposal_title: '',
    written_memorandum: '',
  });

  // Consultation Outcome Publish Modal
  const [outcomePublishModal, setOutcomePublishModal] = useState<PublicConsultationRecord | null>(null);
  const [outcomeForm, setOutcomeForm] = useState({
    official_minutes_url: '',
    county_response_matrix: '',
    closure_report_summary: '',
  });

  // Service Directory New/Edit Modal
  const [showServiceModal, setShowServiceModal] = useState(false);
  const [editingServiceId, setEditingServiceId] = useState<string | null>(null);
  const [serviceForm, setServiceForm] = useState({
    name: '',
    category: 'Agriculture & Food Security',
    docket_id: 'agriculture-livestock',
    description: '',
    eligibility_requirements: '',
    required_documents: '',
    application_procedure: '',
    official_fees: 'Free County Service',
    expected_timeline_days: 7,
    service_location: 'County Headquarters, Iten',
    contact_email: 'info@elgeyomarakwet.go.ke',
    contact_phone: '+254 53 42000',
  });

  // Load Initial Data
  const loadInitialData = async () => {
    try {
      setLoading(true);
      const [docketsRes, servicesRes, consultRes, announcementsRes] = await Promise.all([
        api.getDockets().catch(() => []),
        api.getCitizenServices().catch(() => []),
        api.getCitizenConsultations().catch(() => []),
        api.getPublicAnnouncements().catch(() => []),
      ]);

      setDockets(docketsRes);
      setServices(servicesRes);
      setConsultations(consultRes);
      setAnnouncements(announcementsRes);

      if (user) {
        const [metricsRes, projectsRes, adminAnnRes] = await Promise.all([
          api.getCitizenMetrics().catch(() => null),
          api.getProjects().catch(() => []),
          api.getAdminAnnouncements().catch(() => []),
        ]);
        if (metricsRes) setMetrics(metricsRes);
        setProjects(projectsRes);
        setAdminAnnouncements(adminAnnRes);
        loadOfficerQueue();
      }
    } catch (err) {
      console.error('Error initializing citizen services data:', err);
    } finally {
      setLoading(false);
    }
  };

  const loadOfficerQueue = async () => {
    try {
      const [reqsRes, cmpsRes, notifsRes] = await Promise.all([
        api.getCitizenRequests({
          docketId: selectedDocket,
          status: selectedStatus,
          subCounty: selectedSubCounty,
          priority: selectedPriority,
          overdueOnly,
          search: searchQuery,
        }).catch(() => []),
        api.getCitizenComplaints({
          docketId: selectedDocket,
          search: searchQuery,
        }).catch(() => []),
        api.getCitizenNotificationLogs().catch(() => []),
      ]);

      setRequests(reqsRes);
      setComplaints(cmpsRes);
      setNotifications(notifsRes);
    } catch (err) {
      console.error('Error fetching officer queue data:', err);
    }
  };

  useEffect(() => {
    loadInitialData();
  }, []);

  useEffect(() => {
    if (user && activeMode === 'officer_workspace') {
      loadOfficerQueue();
    }
  }, [selectedDocket, selectedStatus, selectedSubCounty, selectedPriority, overdueOnly, activeMode]);

  const showToast = (type: 'success' | 'error', text: string) => {
    setNotificationMsg({ type, text });
    setTimeout(() => setNotificationMsg(null), 5000);
  };

  // 1. Submit Citizen Request
  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRequestForm.subject.trim() || !newRequestForm.description.trim() || !newRequestForm.location_details.trim()) {
      showToast('error', 'Please fill in all required fields including subject, description, and location details.');
      return;
    }

    try {
      setLoading(true);
      const res = await api.submitCitizenRequest(newRequestForm);
      setSubmittedReference(res.tracking_number);
      showToast('success', `Request submitted successfully! Tracking Reference: ${res.tracking_number}`);
      // Refresh list
      loadInitialData();
    } catch (err: any) {
      showToast('error', err.message || 'Failed to submit service request.');
    } finally {
      setLoading(false);
    }
  };

  // 2. Track Request or Privacy-Safe Complaint Publicly
  const handleTrackRequest = async (refNumberToTrack?: string) => {
    const targetRef = (refNumberToTrack || trackingInput).trim().toUpperCase();
    if (!targetRef) return;

    try {
      setTrackingLoading(true);
      setFeedbackSubmitted(false);
      if (targetRef.startsWith('EMC-CMP')) {
        const cmpRes = await api.trackPublicComplaint(targetRef);
        setTrackedComplaint(cmpRes);
        setTrackedResult(null);
      } else {
        const res = await api.trackCitizenRequest(targetRef);
        setTrackedResult(res);
        setTrackedComplaint(null);
      }
    } catch (err: any) {
      showToast('error', err.message || 'Could not find case with this tracking reference.');
      setTrackedResult(null);
      setTrackedComplaint(null);
    } finally {
      setTrackingLoading(false);
    }
  };

  const handleCreateAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAnnouncementForm.title.trim() || !newAnnouncementForm.summary.trim()) {
      showToast('error', 'Announcement title and summary are required.');
      return;
    }
    try {
      setLoading(true);
      const created = await api.createAnnouncement({
        ...newAnnouncementForm,
        docket_id: newAnnouncementForm.docket_id || null,
        expiry_date: newAnnouncementForm.expiry_date || null,
      });
      showToast('success', `County announcement published (${created.notice_code}).`);
      setNewAnnouncementForm({
        title: '',
        category: 'service_notice',
        docket_id: '',
        sub_county: 'Countywide',
        priority: 'normal',
        effective_date: new Date().toISOString().split('T')[0],
        expiry_date: '',
        summary: '',
        body: '',
        is_published: true,
      });
      const [pubList, adminList] = await Promise.all([
        api.getPublicAnnouncements().catch(() => []),
        api.getAdminAnnouncements().catch(() => []),
      ]);
      setAnnouncements(pubList);
      setAdminAnnouncements(adminList);
    } catch (err: any) {
      showToast('error', err.message || 'Failed to publish county announcement.');
    } finally {
      setLoading(false);
    }
  };

  const handleToggleAnnouncementPublish = async (id: string, nextPublished: boolean) => {
    try {
      setLoading(true);
      await api.toggleAnnouncementPublish(id, nextPublished);
      const [pubList, adminList] = await Promise.all([
        api.getPublicAnnouncements().catch(() => []),
        api.getAdminAnnouncements().catch(() => []),
      ]);
      setAnnouncements(pubList);
      setAdminAnnouncements(adminList);
      showToast('success', nextPublished ? 'Announcement published to Public Portal.' : 'Announcement unpublished.');
    } catch (err: any) {
      showToast('error', err.message || 'Failed to update announcement status.');
    } finally {
      setLoading(false);
    }
  };

  // 3. Submit Citizen Feedback
  const handleSubmitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trackedResult?.request?.tracking_number) return;

    try {
      setLoading(true);
      await api.submitCitizenFeedback(trackedResult.request.tracking_number, feedbackRating, feedbackComments);
      setFeedbackSubmitted(true);
      showToast('success', 'Thank you! Your feedback on county service delivery has been officially recorded.');
      // Update local view
      if (trackedResult.request) {
        trackedResult.request.satisfaction_rating = feedbackRating;
        trackedResult.request.satisfaction_feedback = feedbackComments;
      }
    } catch (err: any) {
      showToast('error', err.message || 'Failed to submit feedback.');
    } finally {
      setLoading(false);
    }
  };

  // 4. Submit Citizen Complaint
  const handleSubmitComplaint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComplaintForm.subject.trim() || !newComplaintForm.allegation_details.trim()) {
      showToast('error', 'Please provide subject and detailed facts for the complaint.');
      return;
    }

    try {
      setLoading(true);
      const res = await api.submitCitizenComplaint(newComplaintForm);
      setSubmittedComplaintNumber(res.complaint_number);
      showToast('success', `Complaint recorded in county register (Ref: ${res.complaint_number}). Ombudsman deadline applied.`);
      loadInitialData();
    } catch (err: any) {
      showToast('error', err.message || 'Failed to submit complaint.');
    } finally {
      setLoading(false);
    }
  };

  // 5. Submit Consultation Memorandum
  const handleSubmitMemorandum = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!consultationSubmitModal) return;
    if (!consultationMemorandumForm.participant_name.trim() || !consultationMemorandumForm.proposal_title.trim() || !consultationMemorandumForm.written_memorandum.trim()) {
      showToast('error', 'Please fill in participant name, proposal title, and written memorandum.');
      return;
    }

    try {
      setLoading(true);
      await api.submitConsultationMemorandum(consultationSubmitModal.id, consultationMemorandumForm);
      showToast('success', 'Your proposal memorandum has been received and submitted for county executive consideration.');
      setConsultationSubmitModal(null);
      setConsultationMemorandumForm({
        participant_name: '',
        participant_type: 'resident',
        sub_county: 'Keiyo North',
        ward: 'Kamariny',
        phone: '',
        email: '',
        proposal_title: '',
        written_memorandum: '',
      });
      loadInitialData();
    } catch (err: any) {
      showToast('error', err.message || 'Failed to submit memorandum.');
    } finally {
      setLoading(false);
    }
  };

  // 6. Officer View Request Detail
  const handleOpenRequestDetail = async (id: string) => {
    try {
      setLoading(true);
      const detail = await api.getCitizenRequestDetail(id);
      setActiveRequestDetail(detail);
    } catch (err: any) {
      showToast('error', err.message || 'Failed to load request details.');
    } finally {
      setLoading(false);
    }
  };

  // 7. Update Request Status
  const handleSaveStatusUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRequestDetail) return;
    if (!statusUpdateForm.message.trim()) {
      showToast('error', 'Please provide a message explaining the status change.');
      return;
    }

    try {
      setLoading(true);
      const updatedReq = await api.updateCitizenRequestStatus(activeRequestDetail.request.id, {
        newStatus: statusUpdateForm.newStatus,
        message: statusUpdateForm.message,
        is_internal_only: statusUpdateForm.isInternalOnly,
        resolution_summary: statusUpdateForm.resolutionSummary,
      });

      showToast('success', `Request status transitioned to ${statusUpdateForm.newStatus.toUpperCase()}`);
      setShowStatusModal(false);
      handleOpenRequestDetail(activeRequestDetail.request.id);
      loadOfficerQueue();
    } catch (err: any) {
      showToast('error', err.message || 'Failed to update status.');
    } finally {
      setLoading(false);
    }
  };

  // 8. Assign Officer
  const handleSaveAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRequestDetail) return;
    if (!assignForm.assignedToName.trim()) {
      showToast('error', 'Please enter the assigned officer name.');
      return;
    }

    try {
      setLoading(true);
      await api.assignCitizenRequest(activeRequestDetail.request.id, {
        assignedToName: assignForm.assignedToName,
        assignedToUserId: assignForm.assignedToUserId || 'usr-officer',
        note: assignForm.note,
      });

      showToast('success', `Case assigned to ${assignForm.assignedToName}`);
      setShowAssignModal(false);
      handleOpenRequestDetail(activeRequestDetail.request.id);
      loadOfficerQueue();
    } catch (err: any) {
      showToast('error', err.message || 'Failed to assign officer.');
    } finally {
      setLoading(false);
    }
  };

  // 9. Add Internal Staff Note
  const handleSaveInternalNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRequestDetail) return;
    if (!internalNoteText.trim()) return;

    try {
      setLoading(true);
      await api.addCitizenInternalNote(activeRequestDetail.request.id, internalNoteText.trim());
      showToast('success', 'Internal staff note recorded in case history.');
      setShowInternalNoteModal(false);
      setInternalNoteText('');
      handleOpenRequestDetail(activeRequestDetail.request.id);
    } catch (err: any) {
      showToast('error', err.message || 'Failed to add internal note.');
    } finally {
      setLoading(false);
    }
  };

  // 10. Link Project
  const handleSaveLinkProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRequestDetail) return;

    try {
      setLoading(true);
      await api.linkCitizenRequestProject(activeRequestDetail.request.id, selectedProjectId || null);
      showToast('success', 'Capital project link updated.');
      setShowLinkProjectModal(false);
      handleOpenRequestDetail(activeRequestDetail.request.id);
      loadOfficerQueue();
    } catch (err: any) {
      showToast('error', err.message || 'Failed to link project.');
    } finally {
      setLoading(false);
    }
  };

  // 11. Save Complaint Investigation
  const handleSaveInvestigation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeComplaintDetail) return;

    try {
      setLoading(true);
      const updated = await api.investigateCitizenComplaint(activeComplaintDetail.id, investigateForm);
      showToast('success', 'Complaint investigation findings and remedial action updated.');
      setShowInvestigateModal(false);
      setActiveComplaintDetail(updated);
      loadOfficerQueue();
    } catch (err: any) {
      showToast('error', err.message || 'Failed to update investigation.');
    } finally {
      setLoading(false);
    }
  };

  // 12. Escalate Complaint
  const handleSaveEscalation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeComplaintDetail) return;
    if (!escalateForm.escalation_reason.trim()) {
      showToast('error', 'Please enter reason for escalation / conflict of interest.');
      return;
    }

    try {
      setLoading(true);
      const updated = await api.escalateCitizenComplaint(activeComplaintDetail.id, escalateForm);
      showToast('success', `Complaint escalated to ${escalateForm.escalated_to}`);
      setShowEscalateModal(false);
      setActiveComplaintDetail(updated);
      loadOfficerQueue();
    } catch (err: any) {
      showToast('error', err.message || 'Failed to escalate complaint.');
    } finally {
      setLoading(false);
    }
  };

  // 13. Publish Consultation Outcomes
  const handlePublishOutcomes = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!outcomePublishModal) return;

    try {
      setLoading(true);
      await api.publishConsultationOutcomes(outcomePublishModal.id, {
        status: 'outcome_published',
        official_minutes_url: outcomeForm.official_minutes_url,
        county_response_matrix: outcomeForm.county_response_matrix,
        closure_report_summary: outcomeForm.closure_report_summary,
      });

      showToast('success', 'Official public participation outcomes & response matrix published.');
      setOutcomePublishModal(null);
      loadInitialData();
    } catch (err: any) {
      showToast('error', err.message || 'Failed to publish outcomes.');
    } finally {
      setLoading(false);
    }
  };

  // 14. Save Service Directory Entry
  const handleSaveServiceEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!serviceForm.name.trim() || !serviceForm.description.trim()) {
      showToast('error', 'Service name and description are required.');
      return;
    }

    try {
      setLoading(true);
      if (editingServiceId) {
        await api.updateCitizenService(editingServiceId, serviceForm);
        showToast('success', 'County service entry updated.');
      } else {
        await api.createCitizenService(serviceForm);
        showToast('success', 'New county service catalogued successfully.');
      }
      setShowServiceModal(false);
      setEditingServiceId(null);
      loadInitialData();
    } catch (err: any) {
      showToast('error', err.message || 'Failed to save service entry.');
    } finally {
      setLoading(false);
    }
  };

  // CSV Export
  const handleExportCsv = () => {
    window.location.href = resolveApiUrl('/citizen/export');
  };

  const getPriorityBadgeClass = (priority: string) => {
    switch (priority) {
      case 'emergency':
        return 'text-rose-700 bg-rose-50 border-rose-200';
      case 'urgent':
        return 'text-amber-700 bg-amber-50 border-amber-200';
      case 'critical':
        return 'text-rose-700 bg-rose-50 border-rose-200';
      case 'elevated':
        return 'text-amber-700 bg-amber-50 border-amber-200';
      default:
        return 'text-slate-600 bg-slate-50 border-slate-200';
    }
  };

  const getStatusBadgeClass = (status: string) => {
    switch (status) {
      case 'submitted':
        return 'text-blue-700 bg-blue-50 border-blue-200';
      case 'assigned':
      case 'in_progress':
        return 'text-indigo-700 bg-indigo-50 border-indigo-200';
      case 'awaiting_info':
        return 'text-amber-700 bg-amber-50 border-amber-200';
      case 'resolved':
      case 'closed':
      case 'outcome_published':
        return 'text-emerald-700 bg-emerald-50 border-emerald-200';
      case 'escalated':
        return 'text-purple-700 bg-purple-50 border-purple-200';
      default:
        return 'text-slate-600 bg-slate-50 border-slate-200';
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner / Mode Toggle */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[#C88A2C]" />
              <span className="text-[11px] font-mono font-bold tracking-wider uppercase text-slate-500">
                County Citizen Services & Public Participation · EMC 360
              </span>
              <span className="px-2 py-0.5 text-[10px] font-mono rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">
                Article 174 & 232 Compliant
              </span>
            </div>
            <h1 className="text-xl font-bold text-slate-900 tracking-tight mt-1">
              {activeMode === 'public_portal'
                ? 'Citizen Service Portal & Community Engagement'
                : 'Officer Case Management & Operational Queues'}
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              One County. One System. Accessible public services, infrastructure reporting, official complaints, and public consultations.
            </p>
          </div>

          {/* Persona Switcher Toggle */}
          <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-lg border border-slate-200 self-start lg:self-auto">
            <button
              onClick={() => setActiveMode('public_portal')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                activeMode === 'public_portal'
                  ? 'bg-white text-[#0F2444] shadow-xs border border-slate-200/80'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users className="w-3.5 h-3.5 text-[#C88A2C]" />
              <span>Resident Public Portal</span>
            </button>

            <button
              onClick={() => setActiveMode('officer_workspace')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                activeMode === 'officer_workspace'
                  ? 'bg-[#0F2444] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[#C88A2C]" />
              <span>Officer Workspace</span>
              {metrics && metrics.overdueCount > 0 && (
                <span className="px-1.5 py-0.2 bg-rose-500 text-white text-[10px] font-mono rounded-full font-bold ml-1">
                  {metrics.overdueCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Global Alert Notification */}
        {notificationMsg && (
          <div
            className={`mt-4 p-3 rounded-lg text-xs font-medium border flex items-center justify-between ${
              notificationMsg.type === 'success'
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-rose-50 text-rose-800 border-rose-200'
            }`}
          >
            <span>{notificationMsg.text}</span>
            <button onClick={() => setNotificationMsg(null)} className="text-xs font-bold underline ml-3">
              Dismiss
            </button>
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* PERSONA 1: RESIDENT PUBLIC PORTAL                                        */}
      {/* ========================================================================= */}
      {activeMode === 'public_portal' && (
        <div className="space-y-6">
          {/* Public Portal Navigation Tabs */}
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-2">
            <button
              onClick={() => setPortalTab('directory')}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                portalTab === 'directory'
                  ? 'bg-[#0F2444] text-white shadow-xs'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <FileText className="w-4 h-4 text-[#C88A2C]" />
              <span>County Services Directory</span>
            </button>

            <button
              onClick={() => {
                setPortalTab('submit');
                setSubmittedReference(null);
              }}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                portalTab === 'submit'
                  ? 'bg-[#0F2444] text-white shadow-xs'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <PlusCircle className="w-4 h-4 text-[#C88A2C]" />
              <span>Report Issue / Request Service</span>
            </button>

            <button
              onClick={() => setPortalTab('track')}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                portalTab === 'track'
                  ? 'bg-[#0F2444] text-white shadow-xs'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Search className="w-4 h-4 text-[#C88A2C]" />
              <span>Track My Request</span>
            </button>

            <button
              onClick={() => {
                setPortalTab('complaints');
                setSubmittedComplaintNumber(null);
              }}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                portalTab === 'complaints'
                  ? 'bg-[#0F2444] text-white shadow-xs'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <ShieldCheck className="w-4 h-4 text-[#C88A2C]" />
              <span>Complaints & Whistleblowing</span>
            </button>

            <button
              onClick={() => setPortalTab('announcements')}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                portalTab === 'announcements'
                  ? 'bg-[#14532D] text-white shadow-xs'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Megaphone className="w-4 h-4 text-[#D4A72C]" />
              <span>County Announcements</span>
              <span className="px-1.5 py-0.2 bg-amber-100 text-amber-900 text-[10px] font-mono rounded font-bold tabular-nums">
                {announcements.length}
              </span>
            </button>

            <button
              onClick={() => setPortalTab('consultations')}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                portalTab === 'consultations'
                  ? 'bg-[#0F2444] text-white shadow-xs'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Users className="w-4 h-4 text-[#C88A2C]" />
              <span>Public Consultations</span>
              <span className="px-1.5 py-0.2 bg-emerald-100 text-emerald-800 text-[10px] font-mono rounded font-bold tabular-nums">
                {consultations.filter(c => c.status === 'open').length} Open
              </span>
            </button>
          </div>

          {/* TAB 1: SERVICES DIRECTORY */}
          {portalTab === 'directory' && (
            <div className="space-y-4">
              <div className="bg-slate-50 rounded-lg p-4 border border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="w-full sm:w-72 relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    placeholder="Search county service by name or code..."
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-3 py-1.5 bg-white border border-slate-200 rounded text-xs focus:ring-1 focus:ring-[#0F2444]"
                  />
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <select
                    value={selectedDocket}
                    onChange={e => setSelectedDocket(e.target.value)}
                    className="bg-white border border-slate-200 rounded px-3 py-1.5 text-xs text-slate-700"
                  >
                    <option value="all">All Departments / Dockets</option>
                    {dockets.map(d => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>

                  <button
                    onClick={() => {
                      setNewRequestForm({
                        ...newRequestForm,
                        service_id: '',
                        subject: '',
                        description: '',
                      });
                      setPortalTab('submit');
                    }}
                    className="px-3.5 py-1.5 bg-[#0F2444] hover:bg-[#183B70] text-white rounded text-xs font-semibold flex items-center gap-1.5 shrink-0"
                  >
                    <PlusCircle className="w-3.5 h-3.5 text-[#C88A2C]" />
                    <span>Apply for Any Service</span>
                  </button>
                </div>
              </div>

              {/* Services Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {services
                  .filter(s => {
                    const matchesSearch =
                      !searchQuery ||
                      s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                      s.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
                      s.service_code.toLowerCase().includes(searchQuery.toLowerCase());
                    const matchesDocket = selectedDocket === 'all' || s.docket_id === selectedDocket;
                    return matchesSearch && matchesDocket;
                  })
                  .map(svc => {
                    let reqs: string[] = [];
                    let docs: string[] = [];
                    try {
                      reqs = JSON.parse(svc.eligibility_requirements || '[]');
                      docs = JSON.parse(svc.required_documents || '[]');
                    } catch {}

                    return (
                      <div
                        key={svc.id}
                        className="bg-white rounded-lg border border-slate-200 p-4 shadow-xs flex flex-col justify-between"
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2 pb-2 border-b border-slate-100">
                            <div>
                              <span className="text-[10px] font-mono text-slate-400 font-semibold">{svc.service_code}</span>
                              <h3 className="text-sm font-bold text-slate-900 leading-snug">{svc.name}</h3>
                              <span className="text-[10px] text-slate-500 font-medium">{svc.category} · {svc.docket_name || svc.docket_id}</span>
                            </div>
                          </div>

                          <p className="text-xs text-slate-600 mt-2.5 line-clamp-3 leading-relaxed">{svc.description}</p>

                          <div className="mt-3.5 space-y-1.5 text-[11px] bg-slate-50/80 p-2.5 rounded border border-slate-200/60 font-mono">
                            <div className="flex justify-between">
                              <span className="text-slate-500">Official Fee:</span>
                              <span className="font-semibold text-slate-800">{svc.official_fees}</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-slate-500">Service Timeline:</span>
                              <span className="font-semibold text-emerald-700">{svc.expected_timeline_days} Working Days</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-slate-500">Service Station:</span>
                              <span className="text-slate-700 truncate max-w-[170px]">{svc.service_location}</span>
                            </div>
                          </div>

                          {reqs.length > 0 && (
                            <div className="mt-3">
                              <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider block">Key Requirements:</span>
                              <ul className="list-disc list-inside text-[11px] text-slate-600 mt-1 space-y-0.5">
                                {reqs.slice(0, 2).map((r, i) => (
                                  <li key={i} className="truncate">{r}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>

                        <div className="pt-4 mt-3 border-t border-slate-100 flex items-center justify-between">
                          <span className="text-[10px] text-slate-400 font-mono">Reviewed {svc.last_reviewed_date}</span>
                          <button
                            onClick={() => {
                              setNewRequestForm({
                                ...newRequestForm,
                                service_id: svc.id,
                                service_category: svc.category,
                                subject: `Application for ${svc.name}`,
                                docket_id: svc.docket_id,
                                description: `I wish to apply for ${svc.name} per county published prerequisites.`,
                              });
                              setPortalTab('submit');
                            }}
                            className="px-3 py-1 bg-[#0F2444] hover:bg-[#183B70] text-white rounded text-xs font-semibold flex items-center gap-1 transition-colors"
                          >
                            <span>Apply Now</span>
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          {/* TAB 2: SUBMIT REQUEST / REPORT PROBLEM */}
          {portalTab === 'submit' && (
            <div className="w-full max-w-5xl bg-white rounded-xl border border-slate-200 p-6 shadow-xs">
              {submittedReference ? (
                <div className="text-center py-8 space-y-4">
                  <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
                    <CheckCircle className="w-8 h-8" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">Request Registered Successfully</h2>
                    <p className="text-xs text-slate-500 max-w-md mx-auto mt-1">
                      Your submission has been captured in the Elgeyo-Marakwet County Government service dispatch register.
                    </p>
                  </div>

                  <div className="p-4 bg-slate-50 rounded-lg border border-slate-200 inline-block font-mono text-center">
                    <span className="text-xs text-slate-500 uppercase tracking-wider block">Your Secure Tracking Reference</span>
                    <span className="text-xl font-bold text-[#0F2444] tracking-wide block mt-1">{submittedReference}</span>
                    <span className="text-[11px] text-slate-500 mt-1 block">Save this reference to monitor progress and officer updates.</span>
                  </div>

                  <div className="flex items-center justify-center gap-3 pt-4">
                    <button
                      onClick={() => handleTrackRequest(submittedReference)}
                      className="px-4 py-2 bg-[#0F2444] text-white rounded text-xs font-semibold flex items-center gap-1.5"
                    >
                      <Search className="w-3.5 h-3.5 text-[#C88A2C]" />
                      <span>Track Status Now</span>
                    </button>
                    <button
                      onClick={() => {
                        setSubmittedReference(null);
                        setNewRequestForm({
                          service_id: '',
                          service_category: 'Infrastructure Defect',
                          subject: '',
                          description: '',
                          docket_id: 'roads-transport',
                          sub_county: 'Keiyo North',
                          ward: 'Kamariny',
                          location_details: '',
                          latitude: 0.6728,
                          longitude: 35.5124,
                          priority: 'normal',
                          is_anonymous: false,
                          citizen_name: '',
                          citizen_phone: '',
                          citizen_email: '',
                        });
                      }}
                      className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-xs font-semibold"
                    >
                      <span>Submit Another Report</span>
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmitRequest} className="space-y-4">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">County Service Request & Problem Reporting</h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Report infrastructure defects (culverts, roads, water supply, lighting) or apply for routine county department services.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">Issue Category *</label>
                      <select
                        value={newRequestForm.service_category}
                        onChange={e => setNewRequestForm({ ...newRequestForm, service_category: e.target.value })}
                        className="w-full bg-slate-50 border border-slate-200 rounded p-2 text-xs"
                      >
                        <option value="Infrastructure Defect">Infrastructure Defect (Roads / Culverts / Bridges)</option>
                        <option value="Water Supply Interruption">Water Supply Interruption / Furrows</option>
                        <option value="Public Facility Maintenance">Public Facility Maintenance / Lighting</option>
                        <option value="Health Facility Service">Health Facility Service Issue</option>
                        <option value="Service Request">County Administrative / Extension Service Request</option>
                        <option value="General Inquiry">General County Public Inquiry</option>
                      </select>
                    </div>

                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">Responsible County Docket *</label>
                      <select
                        value={newRequestForm.docket_id}
                        onChange={e => setNewRequestForm({ ...newRequestForm, docket_id: e.target.value })}
                        className="w-full bg-slate-50 border border-slate-200 rounded p-2 text-xs"
                      >
                        {dockets.map(d => (
                          <option key={d.id} value={d.id}>
                            {d.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="md:col-span-2">
                      <label className="font-semibold text-slate-700 block mb-1">Subject / Summary *</label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Blocked drainage culvert on Kamariny-Kiptabus access junction"
                        value={newRequestForm.subject}
                        onChange={e => setNewRequestForm({ ...newRequestForm, subject: e.target.value })}
                        className="w-full bg-slate-50 border border-slate-200 rounded p-2 text-xs"
                      />
                    </div>

                    <div className="md:col-span-2">
                      <label className="font-semibold text-slate-700 block mb-1">Detailed Description *</label>
                      <textarea
                        rows={3}
                        required
                        placeholder="Provide clear details on what happened, severity, affected community members, and how long the problem has existed..."
                        value={newRequestForm.description}
                        onChange={e => setNewRequestForm({ ...newRequestForm, description: e.target.value })}
                        className="w-full bg-slate-50 border border-slate-200 rounded p-2 text-xs"
                      />
                    </div>

                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">Sub-County *</label>
                      <select
                        value={newRequestForm.sub_county}
                        onChange={e => setNewRequestForm({ ...newRequestForm, sub_county: e.target.value })}
                        className="w-full bg-slate-50 border border-slate-200 rounded p-2 text-xs"
                      >
                        <option value="Keiyo North">Keiyo North</option>
                        <option value="Keiyo South">Keiyo South</option>
                        <option value="Marakwet East">Marakwet East</option>
                        <option value="Marakwet West">Marakwet West</option>
                        <option value="County-Wide">County-Wide / Headquarters</option>
                      </select>
                    </div>

                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">Ward Name</label>
                      <input
                        type="text"
                        placeholder="e.g. Kamariny, Endo, Metkei, Kapsowar..."
                        value={newRequestForm.ward}
                        onChange={e => setNewRequestForm({ ...newRequestForm, ward: e.target.value })}
                        className="w-full bg-slate-50 border border-slate-200 rounded p-2 text-xs"
                      />
                    </div>

                    <div className="md:col-span-2">
                      <label className="font-semibold text-slate-700 block mb-1">Specific Location Details & Landmarks *</label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. 500 meters past Chebiemit Mission Hospital gate, near Kipchoge trading kiosk"
                        value={newRequestForm.location_details}
                        onChange={e => setNewRequestForm({ ...newRequestForm, location_details: e.target.value })}
                        className="w-full bg-slate-50 border border-slate-200 rounded p-2 text-xs"
                      />
                    </div>

                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">Priority / Urgency Level</label>
                      <select
                        value={newRequestForm.priority}
                        onChange={e => setNewRequestForm({ ...newRequestForm, priority: e.target.value as any })}
                        className="w-full bg-slate-50 border border-slate-200 rounded p-2 text-xs"
                      >
                        <option value="normal">Normal (Routine County SLA: 7 Days)</option>
                        <option value="urgent">Urgent (Significant disruption: 3 Days)</option>
                        <option value="emergency">Emergency (Imminent safety hazard: 24-48 Hours)</option>
                      </select>
                    </div>

                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">Reporting Anonymity</label>
                      <div className="flex items-center gap-2 mt-2">
                        <input
                          type="checkbox"
                          id="is_anon_req"
                          checked={newRequestForm.is_anonymous}
                          onChange={e => setNewRequestForm({ ...newRequestForm, is_anonymous: e.target.checked })}
                          className="rounded text-[#0F2444]"
                        />
                        <label htmlFor="is_anon_req" className="text-xs text-slate-700">
                          Submit anonymously (omit contact info)
                        </label>
                      </div>
                    </div>

                    {!newRequestForm.is_anonymous && (
                      <>
                        <div>
                          <label className="font-semibold text-slate-700 block mb-1">Your Full Name</label>
                          <input
                            type="text"
                            placeholder="e.g. Kipchumba Koech"
                            value={newRequestForm.citizen_name}
                            onChange={e => setNewRequestForm({ ...newRequestForm, citizen_name: e.target.value })}
                            className="w-full bg-slate-50 border border-slate-200 rounded p-2 text-xs"
                          />
                        </div>

                        <div>
                          <label className="font-semibold text-slate-700 block mb-1">Mobile Phone (for SMS updates)</label>
                          <input
                            type="text"
                            placeholder="e.g. +254 712 345 678"
                            value={newRequestForm.citizen_phone}
                            onChange={e => setNewRequestForm({ ...newRequestForm, citizen_phone: e.target.value })}
                            className="w-full bg-slate-50 border border-slate-200 rounded p-2 text-xs"
                          />
                        </div>
                      </>
                    )}
                  </div>

                  <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
                    <span className="text-[11px] text-slate-500">
                      Submissions are logged into the public audit register under Article 35 of the Constitution of Kenya.
                    </span>
                    <button
                      type="submit"
                      disabled={loading}
                      className="px-5 py-2 bg-[#0F2444] hover:bg-[#183B70] text-white rounded text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5 text-[#C88A2C]" />
                      <span>{loading ? 'Registering Case...' : 'Submit Request Now'}</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* TAB 2B: PUBLIC COUNTY ANNOUNCEMENTS */}
          {portalTab === 'announcements' && (
            <div className="space-y-4">
              <div className="bg-slate-50 rounded-lg p-4 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Official County Announcements & Public Notices</h2>
                  <p className="text-xs text-slate-500">Published advisories, service notices, tender bulletins, and emergency alerts from Elgeyo-Marakwet County.</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={announcementCategoryFilter}
                    onChange={e => setAnnouncementCategoryFilter(e.target.value)}
                    className="bg-white border border-slate-200 rounded px-3 py-1.5 text-xs text-slate-700"
                  >
                    <option value="all">All Notice Categories</option>
                    <option value="service_notice">Service Notice</option>
                    <option value="tender_notice">Tender Notice</option>
                    <option value="public_participation">Public Participation</option>
                    <option value="health_advisory">Health Advisory</option>
                    <option value="emergency_alert">Emergency Alert</option>
                    <option value="executive_statement">Executive Statement</option>
                  </select>
                  <select
                    value={selectedDocket}
                    onChange={e => setSelectedDocket(e.target.value)}
                    className="bg-white border border-slate-200 rounded px-3 py-1.5 text-xs text-slate-700"
                  >
                    <option value="all">All Dockets</option>
                    {dockets.map(d => (
                      <option key={d.id} value={d.id}>{d.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              {(() => {
                const filteredAnnouncements = announcements.filter(a => {
                  if (announcementCategoryFilter !== 'all' && a.category !== announcementCategoryFilter) return false;
                  if (selectedDocket !== 'all' && a.docket_id && a.docket_id !== selectedDocket) return false;
                  return true;
                });

                if (filteredAnnouncements.length === 0) {
                  return (
                    <div className="bg-white rounded-xl border border-slate-200 p-10 text-center space-y-2">
                      <Megaphone className="w-8 h-8 text-slate-300 mx-auto" />
                      <p className="text-sm font-bold text-slate-800">No Active County Announcements</p>
                      <p className="text-xs text-slate-500 max-w-md mx-auto">
                        There are currently no published county notices matching the selected filter criteria.
                      </p>
                    </div>
                  );
                }

                return (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {filteredAnnouncements.map(ann => (
                      <div key={ann.id} className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                              <span className="font-bold text-[#14532D]">{ann.notice_code}</span>
                              <span className="text-slate-400">·</span>
                              <span className="uppercase text-slate-600">{(ann.category || 'general').replace(/_/g, ' ')}</span>
                            </div>
                            <h3 className="text-sm font-bold text-slate-900 mt-1">{ann.title}</h3>
                          </div>
                          {ann.priority !== 'normal' && (
                            <span
                              className={`px-2 py-0.5 text-[10px] font-mono font-bold uppercase rounded border whitespace-nowrap shrink-0 ${
                                ann.priority === 'urgent'
                                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                                  : 'bg-amber-50 text-amber-800 border-amber-200'
                              }`}
                            >
                              {ann.priority}
                            </span>
                          )}
                        </div>

                        <p className="text-xs text-slate-700 font-medium leading-relaxed">{ann.summary}</p>
                        {ann.body && ann.body !== ann.summary && (
                          <p className="text-xs text-slate-600 leading-relaxed border-t border-slate-100 pt-2">{ann.body}</p>
                        )}

                        <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                          <span>
                            {ann.docket_name || 'Countywide Executive'} · {ann.sub_county}
                          </span>
                          <span className="font-mono tabular-nums">
                            Effective: {ann.effective_date}
                            {ann.expiry_date ? ` · Until ${ann.expiry_date}` : ''}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>
          )}

          {/* TAB 3: TRACK REQUEST & PRIVACY-SAFE COMPLAINT */}
          {portalTab === 'track' && (
            <div className="w-full max-w-5xl space-y-6">
              <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs">
                <h2 className="text-base font-bold text-slate-900">Track County Request or Complaint Progress</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Enter your Service Request Reference (e.g. EMC-CR-2026-...) or Complaint Reference (e.g. EMC-CMP-2026-...) for privacy-safe status tracking.
                </p>

                <div className="mt-4 flex gap-2">
                  <input
                    type="text"
                    placeholder="Enter Reference (e.g. EMC-CR-2026-... or EMC-CMP-2026-...)"
                    value={trackingInput}
                    onChange={e => setTrackingInput(e.target.value)}
                    className="flex-1 bg-slate-50 border border-slate-200 rounded p-2 text-xs font-mono uppercase focus:ring-1 focus:ring-[#14532D]"
                  />
                  <button
                    onClick={() => handleTrackRequest()}
                    disabled={trackingLoading || !trackingInput.trim()}
                    className="px-4 py-2 bg-[#14532D] hover:bg-[#0F3F22] text-white rounded text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Search className="w-3.5 h-3.5 text-[#D4A72C]" />
                    <span>{trackingLoading ? 'Checking...' : 'Track Status'}</span>
                  </button>
                </div>
              </div>

              {/* Tracked Privacy-Safe Complaint View */}
              {trackedComplaint && (
                <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono font-bold text-[#14532D]">
                          {trackedComplaint.complaint_number}
                        </span>
                        <span
                          className={`px-2 py-0.5 text-[10px] font-mono font-bold rounded border ${getStatusBadgeClass(
                            trackedComplaint.investigation_status
                          )}`}
                        >
                          {(trackedComplaint.investigation_status || 'pending').replace(/_/g, ' ').toUpperCase()}
                        </span>
                        <span className={`px-2 py-0.5 text-[10px] font-mono font-bold rounded border ${getPriorityBadgeClass(trackedComplaint.priority)}`}>
                          {(trackedComplaint.priority || 'normal').toUpperCase()}
                        </span>
                      </div>
                      <h3 className="text-base font-bold text-slate-900 mt-1">{trackedComplaint.subject}</h3>
                      <span className="text-xs text-slate-500">
                        {trackedComplaint.docket_name || 'County Docket'} · {trackedComplaint.sub_county} · {(trackedComplaint.category || 'service_issue').replace(/_/g, ' ')}
                      </span>
                    </div>
                    <div className="text-right text-[11px] font-mono text-slate-500 tabular-nums">
                      <div>Logged: {trackedComplaint.created_at?.slice(0, 10)}</div>
                      <div>Updated: {trackedComplaint.updated_at?.slice(0, 10)}</div>
                    </div>
                  </div>

                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 flex items-center gap-2">
                    <Lock className="w-4 h-4 text-[#14532D] shrink-0" />
                    <span>
                      Complainant identity and confidential investigation notes are strictly protected and redacted from public status lookups.
                    </span>
                  </div>

                  {trackedComplaint.remedial_action_taken && (
                    <div className="p-3 bg-emerald-50 rounded border border-emerald-200 text-xs">
                      <span className="font-bold text-emerald-900 block">Remedial Action Taken:</span>
                      <p className="text-emerald-800 mt-0.5">{trackedComplaint.remedial_action_taken}</p>
                    </div>
                  )}

                  {trackedComplaint.resolution_outcome && (
                    <div className="p-3 bg-slate-50 rounded border border-slate-200 text-xs">
                      <span className="font-bold text-slate-900 block">Resolution Outcome:</span>
                      <p className="text-slate-700 mt-0.5">{trackedComplaint.resolution_outcome}</p>
                    </div>
                  )}
                </div>
              )}

              {/* Tracked Service Request Results View */}
              {trackedResult?.request && (
                <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-5">
                  <div className="flex items-start justify-between pb-3 border-b border-slate-100">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono font-bold text-[#0F2444]">
                          {trackedResult.request.tracking_number}
                        </span>
                        <span
                          className={`px-2 py-0.5 text-[10px] font-mono font-bold rounded-full border ${getStatusBadgeClass(
                            trackedResult.request.status || 'submitted'
                          )}`}
                        >
                          {(trackedResult.request.status || 'submitted').toUpperCase()}
                        </span>
                      </div>
                      <h3 className="text-base font-bold text-slate-900 mt-1">{trackedResult.request.subject}</h3>
                      <span className="text-xs text-slate-500">
                        {trackedResult.request.docket_name || trackedResult.request.docket_id} · {trackedResult.request.sub_county}
                      </span>
                    </div>

                    <div className="text-right">
                      <span className="text-[10px] text-slate-400 font-mono block">Target Resolution</span>
                      <span className="text-xs font-mono font-semibold text-slate-800 tabular-nums">
                        {trackedResult.request.target_resolution_date?.slice(0, 10)}
                      </span>
                    </div>
                  </div>

                  <p className="text-xs text-slate-700 bg-slate-50 p-3 rounded border border-slate-200/80 leading-relaxed">
                    {trackedResult.request.description}
                  </p>

                  {/* Public Updates Timeline */}
                  <div>
                    <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-3">Case History & Official Updates</h4>
                    {trackedResult.publicUpdates.length === 0 ? (
                      <p className="text-xs text-slate-400 italic">No formal updates posted yet.</p>
                    ) : (
                      <div className="space-y-3 relative pl-4 border-l-2 border-slate-200">
                        {trackedResult.publicUpdates.map(u => (
                          <div key={u.id} className="relative">
                            <span className="w-2.5 h-2.5 rounded-full bg-[#0F2444] absolute -left-[21px] top-1" />
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="font-semibold text-slate-800">{u.author_name} ({u.author_role || 'Officer'})</span>
                              <span className="text-slate-400 font-mono text-[10px]">{u.created_at}</span>
                            </div>
                            <p className="text-xs text-slate-600 mt-0.5">{u.message}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Resolution Summary & Feedback Form */}
                  {trackedResult.request.status === 'resolved' || trackedResult.request.status === 'closed' ? (
                    <div className="pt-4 border-t border-slate-100 space-y-3">
                      {trackedResult.request.resolution_summary && (
                        <div className="p-3 bg-emerald-50 rounded border border-emerald-200 text-xs">
                          <span className="font-bold text-emerald-900 block">Official Resolution Outcome:</span>
                          <p className="text-emerald-800 mt-0.5">{trackedResult.request.resolution_summary}</p>
                        </div>
                      )}

                      {/* Citizen Feedback Rating */}
                      <div className="p-4 bg-slate-50 rounded-lg border border-slate-200 space-y-2">
                        <span className="text-xs font-bold text-slate-900 block">Rate Your Service Delivery Experience</span>
                        {trackedResult.request.satisfaction_rating ? (
                          <div className="flex items-center gap-2 text-xs text-emerald-800 font-medium">
                            <div className="flex text-amber-500">
                              {[...Array(trackedResult.request.satisfaction_rating)].map((_, i) => (
                                <Star key={i} className="w-4 h-4 fill-amber-500" />
                              ))}
                            </div>
                            <span>You rated this resolution {trackedResult.request.satisfaction_rating} / 5 stars</span>
                          </div>
                        ) : (
                          <form onSubmit={handleSubmitFeedback} className="space-y-2">
                            <div className="flex items-center gap-2">
                              {[1, 2, 3, 4, 5].map(star => (
                                <button
                                  type="button"
                                  key={star}
                                  onClick={() => setFeedbackRating(star)}
                                  className="text-amber-500 cursor-pointer"
                                >
                                  <Star
                                    className={`w-5 h-5 ${star <= feedbackRating ? 'fill-amber-500' : 'text-slate-300'}`}
                                  />
                                </button>
                              ))}
                              <span className="text-xs font-mono text-slate-600 ml-2">{feedbackRating} of 5 Stars</span>
                            </div>

                            <input
                              type="text"
                              placeholder="Optional comments on how the officer handled your issue..."
                              value={feedbackComments}
                              onChange={e => setFeedbackComments(e.target.value)}
                              className="w-full bg-white border border-slate-200 rounded p-1.5 text-xs"
                            />

                            <button
                              type="submit"
                              disabled={loading}
                              className="px-3 py-1 bg-emerald-700 hover:bg-emerald-800 text-white rounded text-xs font-semibold whitespace-nowrap shrink-0"
                            >
                              Submit Rating
                            </button>
                          </form>
                        )}
                      </div>
                    </div>
                  ) : null}
                </div>
              )}
            </div>
          )}

          {/* TAB 4: COMPLAINTS & WHISTLEBLOWING */}
          {portalTab === 'complaints' && (
            <div className="w-full max-w-5xl bg-white rounded-xl border border-slate-200 p-6 shadow-xs">
              {submittedComplaintNumber ? (
                <div className="text-center py-8 space-y-4">
                  <div className="w-14 h-14 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center mx-auto">
                    <ShieldCheck className="w-8 h-8" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">Complaint Formally Registered</h2>
                    <p className="text-xs text-slate-500 max-w-md mx-auto mt-1">
                      Your complaint has been submitted under the County Administrative Justice & Public Service Code.
                    </p>
                  </div>

                  <div className="p-4 bg-slate-50 rounded-lg border border-slate-200 inline-block font-mono text-center">
                    <span className="text-xs text-slate-500 uppercase tracking-wider block">Official Complaint Number</span>
                    <span className="text-xl font-bold text-[#0F2444] tracking-wide block mt-1">{submittedComplaintNumber}</span>
                    <span className="text-[11px] text-slate-500 mt-1 block">Statutory inquiry timeline: 7 to 14 Working Days.</span>
                  </div>

                  <div className="pt-4">
                    <button
                      onClick={() => setSubmittedComplaintNumber(null)}
                      className="px-4 py-2 bg-[#0F2444] text-white rounded text-xs font-semibold"
                    >
                      <span>Submit Another Report</span>
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmitComplaint} className="space-y-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="w-5 h-5 text-[#C88A2C]" />
                      <h2 className="text-base font-bold text-slate-900">Official Complaints & Whistleblower Portal</h2>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Submit complaints regarding officer conduct, unfair service denial, administrative delay, or procurement irregularities.
                      Confidential whistleblower protection is available.
                    </p>
                  </div>

                  <div className="p-3 bg-amber-50 rounded-lg border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <strong className="block">Legal Assurance on Confidentiality:</strong>
                      Under Elgeyo-Marakwet County Government public integrity regulations, genuine complaints are reviewed by independent internal auditors with protection against retaliation.
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">Complaint Category *</label>
                      <select
                        value={newComplaintForm.category}
                        onChange={e => setNewComplaintForm({ ...newComplaintForm, category: e.target.value as any })}
                        className="w-full bg-slate-50 border border-slate-200 rounded p-2 text-xs"
                      >
                        <option value="service_delivery">Unfair Service Delivery / Unwarranted Denial</option>
                        <option value="officer_conduct">Officer Conduct / Abuse of Office / Ethics</option>
                        <option value="billing_revenue">Disputed Revenue Assessment / Irregular Billing</option>
                        <option value="infrastructure_delay">Unexplained Project Stoppage / Contractor Delay</option>
                        <option value="environmental_hazard">Environmental Degradation / Illegal Logging</option>
                        <option value="other">Other Administrative Maladministration</option>
                      </select>
                    </div>

                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">Docket Concerned *</label>
                      <select
                        value={newComplaintForm.docket_id}
                        onChange={e => setNewComplaintForm({ ...newComplaintForm, docket_id: e.target.value })}
                        className="w-full bg-slate-50 border border-slate-200 rounded p-2 text-xs"
                      >
                        {dockets.map(d => (
                          <option key={d.id} value={d.id}>
                            {d.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="md:col-span-2">
                      <label className="font-semibold text-slate-700 block mb-1">Subject of Complaint *</label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Disputed water tariff surcharge in Tambach Market without meter audit"
                        value={newComplaintForm.subject}
                        onChange={e => setNewComplaintForm({ ...newComplaintForm, subject: e.target.value })}
                        className="w-full bg-slate-50 border border-slate-200 rounded p-2 text-xs"
                      />
                    </div>

                    <div className="md:col-span-2">
                      <label className="font-semibold text-slate-700 block mb-1">Statement of Facts / Allegations *</label>
                      <textarea
                        rows={4}
                        required
                        placeholder="Detail specific dates, officers involved, stations, and verifiable facts. Distinguish proven observations from secondary hearsay..."
                        value={newComplaintForm.allegation_details}
                        onChange={e => setNewComplaintForm({ ...newComplaintForm, allegation_details: e.target.value })}
                        className="w-full bg-slate-50 border border-slate-200 rounded p-2 text-xs"
                      />
                    </div>

                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">Sub-County Affected *</label>
                      <select
                        value={newComplaintForm.sub_county}
                        onChange={e => setNewComplaintForm({ ...newComplaintForm, sub_county: e.target.value })}
                        className="w-full bg-slate-50 border border-slate-200 rounded p-2 text-xs"
                      >
                        <option value="Keiyo North">Keiyo North</option>
                        <option value="Keiyo South">Keiyo South</option>
                        <option value="Marakwet East">Marakwet East</option>
                        <option value="Marakwet West">Marakwet West</option>
                      </select>
                    </div>

                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">Confidentiality Options</label>
                      <div className="space-y-1.5 mt-1.5">
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={newComplaintForm.is_confidential}
                            onChange={e => setNewComplaintForm({ ...newComplaintForm, is_confidential: e.target.checked })}
                            className="rounded text-[#0F2444]"
                          />
                          <span className="text-xs font-semibold text-slate-700">Classify as Confidential Whistleblower</span>
                        </label>

                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={newComplaintForm.is_anonymous}
                            onChange={e => setNewComplaintForm({ ...newComplaintForm, is_anonymous: e.target.checked })}
                            className="rounded text-[#0F2444]"
                          />
                          <span className="text-xs text-slate-700">Submit Anonymously (No name/phone captured)</span>
                        </label>
                      </div>
                    </div>

                    {!newComplaintForm.is_anonymous && (
                      <>
                        <div>
                          <label className="font-semibold text-slate-700 block mb-1">Your Full Name</label>
                          <input
                            type="text"
                            placeholder="e.g. David Kipkorir"
                            value={newComplaintForm.complainant_name}
                            onChange={e => setNewComplaintForm({ ...newComplaintForm, complainant_name: e.target.value })}
                            className="w-full bg-slate-50 border border-slate-200 rounded p-2 text-xs"
                          />
                        </div>

                        <div>
                          <label className="font-semibold text-slate-700 block mb-1">Phone / Email for Contact</label>
                          <input
                            type="text"
                            placeholder="e.g. +254 722 000 000"
                            value={newComplaintForm.complainant_phone}
                            onChange={e => setNewComplaintForm({ ...newComplaintForm, complainant_phone: e.target.value })}
                            className="w-full bg-slate-50 border border-slate-200 rounded p-2 text-xs"
                          />
                        </div>
                      </>
                    )}
                  </div>

                  <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
                    <span className="text-[11px] text-slate-500">
                      Allegations are reviewed under strict due process before administrative action is taken.
                    </span>
                    <button
                      type="submit"
                      disabled={loading}
                      className="px-5 py-2 bg-[#0F2444] hover:bg-[#183B70] text-white rounded text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50"
                    >
                      <Lock className="w-3.5 h-3.5 text-[#C88A2C]" />
                      <span>{loading ? 'Filing Complaint...' : 'File Official Complaint'}</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* TAB 5: PUBLIC PARTICIPATION & CONSULTATIONS */}
          {portalTab === 'consultations' && (
            <div className="space-y-4">
              <div className="bg-slate-50 rounded-lg p-4 border border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">County Public Participation & Citizen Memoranda</h3>
                  <p className="text-xs text-slate-500">
                    Statutory consultations on CIDP, Annual Development Plans (ADP), Budget Estimates, and Environmental By-Laws.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {consultations.map(pc => {
                  let targets: string[] = [];
                  let docs: Array<{ title: string; url: string; size: string }> = [];
                  try {
                    targets = JSON.parse(pc.target_sub_counties || '[]');
                    docs = JSON.parse(pc.background_documents || '[]');
                  } catch {}

                  const isOpen = pc.status === 'open';

                  return (
                    <div
                      key={pc.id}
                      className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2 pb-2 border-b border-slate-100">
                          <div>
                            <span className="text-[10px] font-mono text-slate-400 font-semibold">{pc.consultation_code}</span>
                            <h3 className="text-sm font-bold text-slate-900 mt-0.5">{pc.title}</h3>
                            <span className="text-[10px] text-slate-500 font-medium">{pc.docket_name || pc.docket_id}</span>
                          </div>

                          <span
                            className={`px-2 py-0.5 text-[10px] font-mono font-bold rounded-full border shrink-0 ${
                              isOpen
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-slate-100 text-slate-600 border-slate-200'
                            }`}
                          >
                            {isOpen ? 'ACTIVE CONSULTATION' : 'OUTCOMES PUBLISHED'}
                          </span>
                        </div>

                        <p className="text-xs text-slate-600 mt-2.5 line-clamp-3 leading-relaxed">{pc.description}</p>

                        <div className="mt-3 bg-slate-50 p-2.5 rounded border border-slate-200/60 text-[11px] font-mono space-y-1">
                          <div className="flex justify-between">
                            <span className="text-slate-500">Window:</span>
                            <span className="text-slate-800">{pc.start_date} to {pc.end_date}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-500">Baraza Venue:</span>
                            <span className="text-slate-800 truncate max-w-[200px]">{pc.meeting_venue}</span>
                          </div>
                        </div>

                        {docs.length > 0 && (
                          <div className="mt-3">
                            <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider block">Background Documents:</span>
                            <div className="space-y-1 mt-1">
                              {docs.map((d, i) => (
                                <a
                                  key={i}
                                  href={d.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-xs text-blue-700 hover:underline flex items-center gap-1 truncate"
                                >
                                  <FileText className="w-3.5 h-3.5 shrink-0" />
                                  <span className="truncate">{d.title}</span>
                                  <span className="text-[10px] text-slate-400">({d.size})</span>
                                </a>
                              ))}
                            </div>
                          </div>
                        )}

                        {pc.county_response_matrix && (
                          <div className="mt-3 p-3 bg-emerald-50 rounded border border-emerald-200 text-xs">
                            <span className="font-bold text-emerald-900 block">Published County Response Matrix:</span>
                            <p className="text-emerald-800 text-[11px] mt-0.5 leading-relaxed">{pc.county_response_matrix}</p>
                          </div>
                        )}
                      </div>

                      <div className="pt-4 mt-3 border-t border-slate-100 flex items-center justify-between">
                        <span className="text-xs font-mono text-slate-500">
                          {pc.submissions_count || 0} Submissions Logged
                        </span>

                        {isOpen ? (
                          <button
                            onClick={() => setConsultationSubmitModal(pc)}
                            className="px-3.5 py-1.5 bg-[#0F2444] hover:bg-[#183B70] text-white rounded text-xs font-semibold flex items-center gap-1.5 transition-colors"
                          >
                            <Send className="w-3.5 h-3.5 text-[#C88A2C]" />
                            <span>Submit Memorandum</span>
                          </button>
                        ) : (
                          <span className="text-xs font-semibold text-slate-500">Consultation Closed</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* PERSONA 2: OFFICER & EXECUTIVE WORKSPACE                                 */}
      {/* ========================================================================= */}
      {activeMode === 'officer_workspace' && (
        <div className="space-y-6">
          {/* Officer Navigation Sub-Tabs */}
          <div className="flex flex-wrap items-center justify-between border-b border-slate-200 pb-2 gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => setOfficerTab('analytics')}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  officerTab === 'analytics'
                    ? 'bg-[#0F2444] text-white shadow-xs'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Compass className="w-3.5 h-3.5 text-[#C88A2C]" />
                <span>Executive Delivery KPIs</span>
              </button>

              <button
                onClick={() => setOfficerTab('requests')}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  officerTab === 'requests'
                    ? 'bg-[#0F2444] text-white shadow-xs'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <MessageSquareText className="w-3.5 h-3.5 text-[#C88A2C]" />
                <span>Service Requests Queue</span>
                <span className="px-1.5 py-0.2 bg-slate-200 text-slate-800 text-[10px] font-mono rounded font-bold">
                  {requests.length}
                </span>
              </button>

              <button
                onClick={() => setOfficerTab('complaints_mgmt')}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  officerTab === 'complaints_mgmt'
                    ? 'bg-[#0F2444] text-white shadow-xs'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5 text-[#C88A2C]" />
                <span>Complaints Register</span>
                <span className="px-1.5 py-0.2 bg-amber-100 text-amber-800 text-[10px] font-mono rounded font-bold">
                  {complaints.length}
                </span>
              </button>

              <button
                onClick={() => setOfficerTab('consultations_mgmt')}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  officerTab === 'consultations_mgmt'
                    ? 'bg-[#0F2444] text-white shadow-xs'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Users className="w-3.5 h-3.5 text-[#C88A2C]" />
                <span>Public Consultations</span>
              </button>

              <button
                onClick={() => setOfficerTab('directory_mgmt')}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  officerTab === 'directory_mgmt'
                    ? 'bg-[#0F2444] text-white shadow-xs'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <FileText className="w-3.5 h-3.5 text-[#C88A2C]" />
                <span>Services Catalogue Admin</span>
              </button>

              <button
                onClick={() => setOfficerTab('announcements_mgmt')}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  officerTab === 'announcements_mgmt'
                    ? 'bg-[#14532D] text-white shadow-xs'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Megaphone className="w-3.5 h-3.5 text-[#D4A72C]" />
                <span>County Announcements</span>
                <span className="px-1.5 py-0.2 bg-amber-100 text-amber-900 text-[10px] font-mono rounded font-bold tabular-nums">
                  {adminAnnouncements.length}
                </span>
              </button>

              <button
                onClick={() => {
                  setOfficerTab('sla_monitoring');
                  Promise.all([api.getSlaPolicies(), api.getSlaAnalytics()])
                    .then(([p, a]) => {
                      setSlaPolicies(p);
                      setSlaAnalytics(a);
                    })
                    .catch(console.error);
                }}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  officerTab === 'sla_monitoring'
                    ? 'bg-[#14532D] text-white shadow-xs'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Clock className="w-3.5 h-3.5 text-[#D4A72C]" />
                <span>Service SLA Monitoring</span>
              </button>

              <button
                onClick={() => setOfficerTab('notifications')}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  officerTab === 'notifications'
                    ? 'bg-[#0F2444] text-white shadow-xs'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Mail className="w-3.5 h-3.5 text-[#C88A2C]" />
                <span>SMS & In-App Logs</span>
              </button>
            </div>

            {/* CSV Export Button */}
            <button
              onClick={handleExportCsv}
              className="px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-xs"
            >
              <Download className="w-3.5 h-3.5 text-slate-500" />
              <span>Export CSV</span>
            </button>
          </div>

          {/* OFFICER SUB-TAB 1: ANALYTICS DASHBOARD */}
          {officerTab === 'analytics' && metrics && (
            <div className="space-y-6">
              {/* Executive Metrics Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                <div className="p-4 bg-white rounded-lg border border-slate-200 shadow-xs">
                  <span className="text-[10px] font-mono uppercase text-slate-400">Total Requests</span>
                  <p className="text-xl font-bold text-slate-900 font-mono mt-1">{metrics.totalRequests}</p>
                  <span className="text-[10px] text-slate-500">Across 4 sub-counties</span>
                </div>

                <div className="p-4 bg-white rounded-lg border border-slate-200 shadow-xs">
                  <span className="text-[10px] font-mono uppercase text-slate-400">New / Unassigned</span>
                  <p className="text-xl font-bold text-blue-700 font-mono mt-1">{metrics.newUnassigned}</p>
                  <span className="text-[10px] text-blue-600 font-medium">Awaiting docket triage</span>
                </div>

                <div className="p-4 bg-white rounded-lg border border-slate-200 shadow-xs">
                  <span className="text-[10px] font-mono uppercase text-slate-400">Active In Progress</span>
                  <p className="text-xl font-bold text-indigo-700 font-mono mt-1">{metrics.assignedInProgress}</p>
                  <span className="text-[10px] text-slate-500">Assigned to engineers</span>
                </div>

                <div className="p-4 bg-white rounded-lg border border-slate-200 shadow-xs">
                  <span className="text-[10px] font-mono uppercase text-slate-400">Overdue SLA Cases</span>
                  <p className={`text-xl font-bold font-mono mt-1 ${metrics.overdueCount > 0 ? 'text-rose-600' : 'text-slate-900'}`}>
                    {metrics.overdueCount}
                  </p>
                  <span className="text-[10px] text-rose-600 font-medium">Past target deadline</span>
                </div>

                <div className="p-4 bg-white rounded-lg border border-slate-200 shadow-xs">
                  <span className="text-[10px] font-mono uppercase text-slate-400">Avg Resolution</span>
                  <p className="text-xl font-bold text-[#0F2444] font-mono mt-1">{metrics.avgResolutionTimeDays} Days</p>
                  <span className="text-[10px] text-slate-500">Turnaround duration</span>
                </div>

                <div className="p-4 bg-white rounded-lg border border-slate-200 shadow-xs">
                  <span className="text-[10px] font-mono uppercase text-slate-400">Citizen Satisfaction</span>
                  <div className="flex items-center gap-1.5 mt-1">
                    <Star className="w-4 h-4 fill-amber-500 text-amber-500" />
                    <span className="text-xl font-bold text-slate-900 font-mono">{metrics.satisfactionAverage}</span>
                  </div>
                  <span className="text-[10px] text-emerald-600 font-medium">{metrics.satisfactionRate}% rated 4+ stars</span>
                </div>
              </div>

              {/* Gauges & Geographic/Docket Distribution Charts */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 min-w-0">
                <div className="xl:col-span-3 bg-white rounded-xl border border-[#DCE3DE] p-5 shadow-xs flex flex-col justify-around gap-4 min-w-0">
                  <CircularProgressGauge
                    value={metrics.totalRequests > 0 ? Math.round((metrics.resolvedClosed / metrics.totalRequests) * 100) : 0}
                    label="Case Resolution Rate"
                    sublabel={`${metrics.resolvedClosed} of ${metrics.totalRequests} closed`}
                    tone="forest"
                    size={112}
                  />
                  <div className="border-t border-slate-100 pt-3">
                    <CircularProgressGauge
                      value={metrics.satisfactionRate}
                      label="Citizen Satisfaction"
                      sublabel={`${metrics.satisfactionAverage}/5 avg (${metrics.satisfactionRatedCount} rated)`}
                      tone="gold"
                      size={112}
                    />
                  </div>
                </div>

                {/* Sub-County Distribution Chart */}
                <ChartCard
                  className="xl:col-span-4"
                  title="Service Delivery by Sub-County"
                  subtitle="Submitted requests vs. resolved closures"
                  icon={<MapPin className="w-4 h-4 text-[#14532D]" />}
                  exportFilename="emc-citizen-subcounty-delivery"
                  csvRows={metrics.bySubCounty}
                >
                  <div className="w-full h-[270px] min-w-0">
                    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                      <BarChart data={metrics.bySubCounty} margin={{ top: 10, right: 10, left: -12, bottom: 8 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8E4" vertical={false} />
                        <XAxis dataKey="subCounty" tick={{ fontSize: 10, fill: '#52665A', fontWeight: 600 }} axisLine={{ stroke: '#DCE3DE' }} tickLine={false} interval={0} angle={-15} textAnchor="end" height={42} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#52665A' }} axisLine={false} tickLine={false} />
                        <Tooltip content={<EmcTooltip formatter={(v) => `${v} cases`} />} />
                        <Legend wrapperStyle={{ fontSize: 11 }} />
                        <Bar dataKey="count" name="Total Logged" fill="#14532D" radius={[4, 4, 0, 0]} maxBarSize={24} />
                        <Bar dataKey="resolved" name="Resolved" fill="#10B981" radius={[4, 4, 0, 0]} maxBarSize={24} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </ChartCard>

                {/* Docket Workload & Overdue Matrix Chart */}
                <ChartCard
                  className="xl:col-span-5"
                  title="Departmental Queue & Overdue Cases"
                  subtitle="Total caseload, open items, and overdue SLA flags by docket"
                  icon={<Clock className="w-4 h-4 text-[#D4A72C]" />}
                  exportFilename="emc-citizen-docket-queue"
                  csvRows={metrics.byDocket}
                >
                  <div className="w-full h-[270px] min-w-0">
                    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                      <BarChart
                        data={metrics.byDocket.map(d => ({
                          abbr: d.docketName.slice(0, 11),
                          fullName: d.docketName,
                          total: d.total,
                          open: d.open,
                          overdue: d.overdue,
                        }))}
                        margin={{ top: 10, right: 10, left: -12, bottom: 8 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8E4" vertical={false} />
                        <XAxis dataKey="abbr" tick={{ fontSize: 10, fill: '#52665A' }} axisLine={{ stroke: '#DCE3DE' }} tickLine={false} interval={0} angle={-18} textAnchor="end" height={42} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#52665A' }} axisLine={false} tickLine={false} />
                        <Tooltip content={<EmcTooltip formatter={(v) => `${v} cases`} />} />
                        <Legend wrapperStyle={{ fontSize: 11 }} />
                        <Bar dataKey="total" name="Total" fill="#14532D" radius={[4, 4, 0, 0]} maxBarSize={18} />
                        <Bar dataKey="open" name="Open" fill="#D4A72C" radius={[4, 4, 0, 0]} maxBarSize={18} />
                        <Bar dataKey="overdue" name="Overdue" fill="#DC2626" radius={[4, 4, 0, 0]} maxBarSize={18} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </ChartCard>
              </div>
            </div>
          )}

          {/* OFFICER SUB-TAB 2: SERVICE REQUESTS QUEUE */}
          {officerTab === 'requests' && (
            <div className="space-y-4">
              {/* Queue Filters */}
              <div className="bg-slate-50 rounded-lg p-3.5 border border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
                <input
                  type="text"
                  placeholder="Search reference, subject, resident..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  className="bg-white border border-slate-200 rounded px-2.5 py-1.5 focus:ring-1 focus:ring-[#0F2444]"
                />

                <select
                  value={selectedDocket}
                  onChange={e => setSelectedDocket(e.target.value)}
                  className="bg-white border border-slate-200 rounded px-2.5 py-1.5 text-slate-700"
                >
                  <option value="all">All Dockets</option>
                  {dockets.map(d => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>

                <select
                  value={selectedStatus}
                  onChange={e => setSelectedStatus(e.target.value)}
                  className="bg-white border border-slate-200 rounded px-2.5 py-1.5 text-slate-700"
                >
                  <option value="all">All Statuses</option>
                  <option value="submitted">Submitted</option>
                  <option value="acknowledged">Acknowledged</option>
                  <option value="assigned">Assigned</option>
                  <option value="in_progress">In Progress</option>
                  <option value="awaiting_info">Awaiting Info</option>
                  <option value="resolved">Resolved</option>
                  <option value="closed">Closed</option>
                  <option value="reopened">Reopened</option>
                </select>

                <select
                  value={selectedSubCounty}
                  onChange={e => setSelectedSubCounty(e.target.value)}
                  className="bg-white border border-slate-200 rounded px-2.5 py-1.5 text-slate-700"
                >
                  <option value="all">All Sub-Counties</option>
                  <option value="Keiyo North">Keiyo North</option>
                  <option value="Keiyo South">Keiyo South</option>
                  <option value="Marakwet East">Marakwet East</option>
                  <option value="Marakwet West">Marakwet West</option>
                </select>

                <label className="flex items-center gap-2 cursor-pointer bg-white px-2.5 py-1.5 rounded border border-slate-200 text-slate-700">
                  <input
                    type="checkbox"
                    checked={overdueOnly}
                    onChange={e => setOverdueOnly(e.target.checked)}
                    className="rounded text-rose-600"
                  />
                  <span className="font-semibold text-rose-700 text-xs">Overdue Only</span>
                </label>
              </div>

              {/* Requests Table */}
              <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-mono uppercase text-[10px]">
                      <tr>
                        <th className="p-3">Reference / Category</th>
                        <th className="p-3">Subject / Location</th>
                        <th className="p-3">Docket / Assigned Officer</th>
                        <th className="p-3">Priority</th>
                        <th className="p-3">Target Date</th>
                        <th className="p-3">Status</th>
                        <th className="p-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {requests.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="p-6 text-center text-slate-400 italic">
                            No requests found matching current filter criteria.
                          </td>
                        </tr>
                      ) : (
                        requests.map(req => {
                          const isOverdue =
                            req.status !== 'resolved' &&
                            req.status !== 'closed' &&
                            new Date(req.target_resolution_date) < new Date();

                          return (
                            <tr key={req.id} className="hover:bg-slate-50/80 transition-colors">
                              <td className="p-3 font-mono">
                                <span className="font-bold text-[#0F2444] block">{req.tracking_number}</span>
                                <span className="text-[10px] text-slate-400">{req.service_category}</span>
                              </td>

                              <td className="p-3 max-w-xs">
                                <span className="font-semibold text-slate-900 block truncate">{req.subject}</span>
                                <span className="text-[10px] text-slate-500">
                                  {req.sub_county} {req.ward ? `· ${req.ward}` : ''}
                                </span>
                              </td>

                              <td className="p-3">
                                <span className="text-slate-800 font-medium block truncate max-w-[180px]">
                                  {req.docket_name || req.docket_id}
                                </span>
                                <span className="text-[10px] text-slate-500 truncate max-w-[180px] block">
                                  {req.assigned_to_name ? req.assigned_to_name : 'Unassigned'}
                                </span>
                              </td>

                              <td className="p-3">
                                <span
                                  className={`px-2 py-0.5 text-[10px] font-mono font-bold rounded-full border ${getPriorityBadgeClass(
                                    req.priority
                                  )}`}
                                >
                                  {req.priority.toUpperCase()}
                                </span>
                              </td>

                              <td className="p-3 font-mono text-[11px]">
                                <span className={isOverdue ? 'text-rose-600 font-bold' : 'text-slate-700'}>
                                  {req.target_resolution_date.slice(0, 10)}
                                </span>
                                {isOverdue && <span className="text-[10px] text-rose-500 block">OVERDUE</span>}
                              </td>

                              <td className="p-3">
                                <span
                                  className={`px-2 py-0.5 text-[10px] font-mono font-bold rounded-full border ${getStatusBadgeClass(
                                    req.status
                                  )}`}
                                >
                                  {req.status.toUpperCase()}
                                </span>
                              </td>

                              <td className="p-3 text-right">
                                <button
                                  onClick={() => handleOpenRequestDetail(req.id)}
                                  className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-[11px] font-semibold"
                                >
                                  Manage Case
                                </button>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* OFFICER SUB-TAB 3: COMPLAINTS REGISTER */}
          {officerTab === 'complaints_mgmt' && (
            <div className="space-y-4">
              <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Dedicated Ombudsman & Complaints Register</h3>
                  <p className="text-xs text-slate-500">
                    Complaints management with conflict-of-interest escalation and whistleblower confidentiality.
                  </p>
                </div>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-mono uppercase text-[10px]">
                    <tr>
                      <th className="p-3">Complaint #</th>
                      <th className="p-3">Subject / Affected Service</th>
                      <th className="p-3">Docket</th>
                      <th className="p-3">Confidentiality</th>
                      <th className="p-3">Investigation Status</th>
                      <th className="p-3">Ombudsman Deadline</th>
                      <th className="p-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {complaints.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="p-6 text-center text-slate-400 italic">
                          No complaints recorded.
                        </td>
                      </tr>
                    ) : (
                      complaints.map(cmp => (
                        <tr key={cmp.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="p-3 font-mono font-bold text-[#0F2444]">{cmp.complaint_number}</td>

                          <td className="p-3 max-w-sm">
                            <span className="font-semibold text-slate-900 block truncate">{cmp.subject}</span>
                            <span className="text-[10px] text-slate-500 truncate block">{cmp.affected_service || cmp.category}</span>
                          </td>

                          <td className="p-3 text-slate-700">{cmp.docket_name || cmp.docket_id}</td>

                          <td className="p-3">
                            {cmp.is_confidential ? (
                              <span className="px-2 py-0.5 bg-rose-50 text-rose-700 border border-rose-200 rounded text-[10px] font-mono font-bold flex items-center gap-1 w-max">
                                <Lock className="w-3 h-3" />
                                <span>CONFIDENTIAL</span>
                              </span>
                            ) : (
                              <span className="text-slate-500 font-mono text-[10px]">Standard Public</span>
                            )}
                          </td>

                          <td className="p-3">
                            <span
                              className={`px-2 py-0.5 text-[10px] font-mono font-bold rounded-full border ${getStatusBadgeClass(
                                cmp.investigation_status
                              )}`}
                            >
                              {cmp.investigation_status.toUpperCase()}
                            </span>
                          </td>

                          <td className="p-3 font-mono text-slate-700 text-[11px]">{cmp.response_deadline.slice(0, 10)}</td>

                          <td className="p-3 text-right">
                            <button
                              onClick={() => {
                                setActiveComplaintDetail(cmp);
                                setInvestigateForm({
                                  investigation_status: cmp.investigation_status as any,
                                  assigned_investigator_name: cmp.assigned_investigator_name || '',
                                  assigned_investigator_id: cmp.assigned_investigator_id || '',
                                  investigation_findings: cmp.investigation_findings || '',
                                  remedial_action_taken: cmp.remedial_action_taken || '',
                                  resolution_outcome: cmp.resolution_outcome || '',
                                });
                              }}
                              className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-[11px] font-semibold"
                            >
                              Investigate
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* OFFICER SUB-TAB 4: CONSULTATIONS MANAGEMENT */}
          {officerTab === 'consultations_mgmt' && (
            <div className="space-y-4">
              <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Public Consultations Administration</h3>
                  <p className="text-xs text-slate-500">
                    Publish official notices, manage community memoranda, and record Cabinet adoption response matrices.
                  </p>
                </div>

                <button
                  onClick={() => {
                    const noticeCode = `EMC-PC-2026-${Math.floor(100 + Math.random() * 900)}`;
                    api.createCitizenConsultation({
                      consultation_code: noticeCode,
                      title: 'Draft County Water Act & Furrows Regulation Review 2026',
                      category: 'bylaws',
                      docket_id: 'water-environment',
                      description: 'Public participation on community water tariff regulation and irrigation management bylaws in Kerio Valley.',
                      target_sub_counties: JSON.stringify(['Keiyo North', 'Keiyo South', 'Marakwet East', 'Marakwet West']),
                      start_date: new Date().toISOString().slice(0, 10),
                      end_date: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
                      meeting_venue: 'Iten Town Hall & Ward Baraza Centers',
                    }).then(() => {
                      showToast('success', `Created consultation notice (${noticeCode})`);
                      loadInitialData();
                    });
                  }}
                  className="px-3 py-1.5 bg-[#0F2444] hover:bg-[#183B70] text-white rounded text-xs font-semibold flex items-center gap-1.5"
                >
                  <PlusCircle className="w-3.5 h-3.5 text-[#C88A2C]" />
                  <span>Publish New Notice</span>
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {consultations.map(pc => (
                  <div key={pc.id} className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs space-y-3">
                    <div className="flex items-start justify-between">
                      <div>
                        <span className="text-[10px] font-mono text-slate-400 font-semibold">{pc.consultation_code}</span>
                        <h4 className="text-sm font-bold text-slate-900">{pc.title}</h4>
                        <span className="text-xs text-slate-500">{pc.docket_name || pc.docket_id}</span>
                      </div>
                      <span className={`px-2 py-0.5 text-[10px] font-mono font-bold rounded border ${getStatusBadgeClass(pc.status)}`}>
                        {pc.status.toUpperCase()}
                      </span>
                    </div>

                    <p className="text-xs text-slate-600 line-clamp-2">{pc.description}</p>

                    <div className="flex items-center justify-between text-xs pt-3 border-t border-slate-100">
                      <span className="text-slate-500 font-mono text-[11px]">{pc.submissions_count || 0} Submissions</span>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => {
                            api.getConsultationSubmissions(pc.id).then(subs => {
                              setActiveConsultationDetail(pc);
                              setConsultationSubmissions(subs);
                            });
                          }}
                          className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-xs font-semibold"
                        >
                          View Submissions
                        </button>

                        <button
                          onClick={() => {
                            setOutcomePublishModal(pc);
                            setOutcomeForm({
                              official_minutes_url: pc.official_minutes_url || '',
                              county_response_matrix: pc.county_response_matrix || '',
                              closure_report_summary: pc.closure_report_summary || '',
                            });
                          }}
                          className="px-2.5 py-1 bg-[#0F2444] text-white rounded text-xs font-semibold"
                        >
                          Publish Outcomes
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* OFFICER SUB-TAB 5: SERVICES DIRECTORY ADMINISTRATION */}
          {officerTab === 'directory_mgmt' && (
            <div className="space-y-4">
              <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">County Services Catalogue Management</h3>
                  <p className="text-xs text-slate-500">
                    Maintain official service fees, requirements, eligibility rules, and turnaround timelines.
                  </p>
                </div>

                <button
                  onClick={() => {
                    setEditingServiceId(null);
                    setServiceForm({
                      name: '',
                      category: 'Agriculture & Food Security',
                      docket_id: 'agriculture-livestock',
                      description: '',
                      eligibility_requirements: JSON.stringify(['Proof of county residence', 'National ID copy']),
                      required_documents: JSON.stringify(['Application form', 'ID Card']),
                      application_procedure: 'Submit application online or at Sub-County office.',
                      official_fees: 'Free County Service',
                      expected_timeline_days: 7,
                      service_location: 'County Headquarters, Iten',
                      contact_email: 'info@elgeyomarakwet.go.ke',
                      contact_phone: '+254 53 42000',
                    });
                    setShowServiceModal(true);
                  }}
                  className="px-3.5 py-1.5 bg-[#0F2444] hover:bg-[#183B70] text-white rounded text-xs font-semibold flex items-center gap-1.5"
                >
                  <PlusCircle className="w-3.5 h-3.5 text-[#C88A2C]" />
                  <span>Add New Service Entry</span>
                </button>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-mono uppercase text-[10px]">
                    <tr>
                      <th className="p-3">Code / Service Name</th>
                      <th className="p-3">Department</th>
                      <th className="p-3">Official Fees</th>
                      <th className="p-3">Timeline</th>
                      <th className="p-3">Location</th>
                      <th className="p-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {services.map(s => (
                      <tr key={s.id} className="hover:bg-slate-50/80">
                        <td className="p-3 font-mono">
                          <span className="font-bold text-[#0F2444] block">{s.name}</span>
                          <span className="text-[10px] text-slate-400">{s.service_code} · {s.category}</span>
                        </td>
                        <td className="p-3 text-slate-700">{s.docket_name || s.docket_id}</td>
                        <td className="p-3 font-mono font-semibold text-slate-800">{s.official_fees}</td>
                        <td className="p-3 font-mono text-emerald-700">{s.expected_timeline_days} Days</td>
                        <td className="p-3 text-slate-600 truncate max-w-xs">{s.service_location}</td>
                        <td className="p-3 text-right">
                          <button
                            onClick={() => {
                              setEditingServiceId(s.id);
                              setServiceForm({
                                name: s.name,
                                category: s.category,
                                docket_id: s.docket_id,
                                description: s.description,
                                eligibility_requirements: s.eligibility_requirements,
                                required_documents: s.required_documents,
                                application_procedure: s.application_procedure,
                                official_fees: s.official_fees,
                                expected_timeline_days: s.expected_timeline_days,
                                service_location: s.service_location,
                                contact_email: s.contact_email,
                                contact_phone: s.contact_phone,
                              });
                              setShowServiceModal(true);
                            }}
                            className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-xs font-semibold"
                          >
                            Edit
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* OFFICER SUB-TAB 5B: SERVICE DELIVERY SLA MONITORING */}
          {officerTab === 'sla_monitoring' && (
            <div className="space-y-6">
              <div className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-[#14532D]">Service Delivery SLA Policies &amp; Breach Escalation</h3>
                  <p className="text-xs text-slate-500">
                    Monitor statutory response targets across citizen service requests and complaints, inspect overdue items, and escalate breaches automatically.
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={async () => {
                      const [p, a] = await Promise.all([api.getSlaPolicies(), api.getSlaAnalytics()]);
                      setSlaPolicies(p);
                      setSlaAnalytics(a);
                    }}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 rounded-md text-xs font-semibold text-slate-700 flex items-center gap-1.5"
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> Refresh
                  </button>
                  {user?.role !== 'auditor' && (
                    <button
                      disabled={evaluatingSla}
                      onClick={async () => {
                        try {
                          setEvaluatingSla(true);
                          const res = await api.evaluateSlaEscalations();
                          setNotificationMsg({
                            type: 'success',
                            text: `SLA evaluation complete: ${res.totalEscalationsTriggered} escalations triggered (${res.escalatedComplaintsCount} complaints, ${res.flaggedRequestsCount} requests).`,
                          });
                          const a = await api.getSlaAnalytics();
                          setSlaAnalytics(a);
                        } catch (err: any) {
                          setNotificationMsg({ type: 'error', text: err.message || 'SLA evaluation failed' });
                        } finally {
                          setEvaluatingSla(false);
                        }
                      }}
                      className="px-3.5 py-1.5 bg-[#14532D] hover:bg-emerald-900 text-white rounded-md text-xs font-semibold whitespace-nowrap disabled:opacity-60"
                    >
                      {evaluatingSla ? 'Evaluating...' : 'Evaluate & Escalate Breaches'}
                    </button>
                  )}
                </div>
              </div>

              {slaAnalytics && (
                <>
                  <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                    <div className="bg-white border border-slate-200 rounded-xl p-4">
                      <span className="text-[11px] font-bold text-slate-500 uppercase">SLA Compliance</span>
                      <p className="text-2xl font-bold text-[#14532D] mt-1 font-mono tabular-nums">{slaAnalytics.summary.slaCompliancePct}%</p>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-xl p-4">
                      <span className="text-[11px] font-bold text-slate-500 uppercase">Tracked Cases</span>
                      <p className="text-2xl font-bold text-slate-900 mt-1 font-mono tabular-nums">{slaAnalytics.summary.totalTrackedCases}</p>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-xl p-4">
                      <span className="text-[11px] font-bold text-slate-500 uppercase">Breached SLAs</span>
                      <p className={`text-2xl font-bold mt-1 font-mono tabular-nums ${slaAnalytics.summary.breachedCases > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                        {slaAnalytics.summary.breachedCases}
                      </p>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-xl p-4">
                      <span className="text-[11px] font-bold text-slate-500 uppercase">Due Within 24h</span>
                      <p className="text-2xl font-bold text-amber-700 mt-1 font-mono tabular-nums">{slaAnalytics.summary.approachingBreach24h}</p>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-xl p-4">
                      <span className="text-[11px] font-bold text-slate-500 uppercase">Avg Resolution</span>
                      <p className="text-2xl font-bold text-[#14532D] mt-1 font-mono tabular-nums">{slaAnalytics.summary.avgResolutionHours}h</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-w-0">
                    <div className="lg:col-span-4 bg-white border border-[#DCE3DE] rounded-xl p-5 flex flex-col items-center justify-center gap-3 min-w-0">
                      <CircularProgressGauge
                        value={slaAnalytics.summary.slaCompliancePct}
                        label="Service Charter Compliance"
                        sublabel={`${slaAnalytics.summary.breachedCases} breached · ${slaAnalytics.summary.approachingBreach24h} due <24h`}
                        tone={slaAnalytics.summary.slaCompliancePct >= 85 ? 'emerald' : 'risk'}
                        size={128}
                      />
                    </div>
                    <ChartCard
                      className="lg:col-span-8"
                      title="SLA On-Time Resolution vs. Breaches by Docket"
                      subtitle="Statutory turnaround compliance across county service dockets."
                      icon={<Clock className="w-4 h-4 text-[#14532D]" />}
                      exportFilename="emc-sla-docket-compliance"
                      csvRows={slaAnalytics.byDocket}
                    >
                      <div className="w-full h-[250px] min-w-0">
                        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                          <BarChart
                            data={slaAnalytics.byDocket.map(d => ({
                              abbr: d.docketName.slice(0, 12),
                              fullName: d.docketName,
                              resolvedOnTime: d.resolvedOnTime,
                              breached: d.breached,
                            }))}
                            margin={{ top: 10, right: 12, left: -12, bottom: 8 }}
                          >
                            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8E4" vertical={false} />
                            <XAxis dataKey="abbr" tick={{ fontSize: 10, fill: '#52665A', fontWeight: 600 }} axisLine={{ stroke: '#DCE3DE' }} tickLine={false} interval={0} angle={-18} textAnchor="end" height={42} />
                            <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#52665A' }} axisLine={false} tickLine={false} />
                            <Tooltip content={<EmcTooltip formatter={(v) => `${v} cases`} />} />
                            <Legend wrapperStyle={{ fontSize: 11 }} />
                            <Bar dataKey="resolvedOnTime" name="Resolved On Time" fill="#10B981" radius={[4, 4, 0, 0]} maxBarSize={22} />
                            <Bar dataKey="breached" name="SLA Breached" fill="#DC2626" radius={[4, 4, 0, 0]} maxBarSize={22} />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </ChartCard>
                  </div>
                </>
              )}

              {/* SLA Policies Table */}
              <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                <div className="px-5 py-3 border-b border-slate-200 bg-slate-50 text-xs font-bold text-[#14532D] uppercase">
                  Configured County Service SLA Targets ({slaPolicies.length})
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase">
                        <th className="py-2.5 px-4">Policy Code</th>
                        <th className="py-2.5 px-4">Case Type / Priority</th>
                        <th className="py-2.5 px-4 text-right">First Response</th>
                        <th className="py-2.5 px-4 text-right">Resolution Target</th>
                        <th className="py-2.5 px-4">Escalation Role</th>
                        <th className="py-2.5 px-4 text-right">Edit</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 tabular-nums">
                      {slaPolicies.map(p => (
                        <tr key={p.id}>
                          <td className="py-2.5 px-4 font-mono font-bold text-[#14532D]">{p.policy_code || p.id}</td>
                          <td className="py-2.5 px-4 capitalize">{(p.case_type || (p as any).category || p.docket_name || 'Standard Service').replace(/_/g, ' ')} · <strong>{p.priority || 'normal'}</strong></td>
                          <td className="py-2.5 px-4 text-right font-mono">{p.first_response_hours}h</td>
                          <td className="py-2.5 px-4 text-right font-mono font-bold">{p.resolution_target_hours}h</td>
                          <td className="py-2.5 px-4 font-mono uppercase text-[11px]">{p.escalation_role}</td>
                          <td className="py-2.5 px-4 text-right">
                            {user?.role !== 'auditor' && (
                              <button
                                onClick={() => {
                                  setEditingPolicy(p);
                                  setPolicyForm({
                                    firstResponseHours: String(p.first_response_hours),
                                    resolutionTargetHours: String(p.resolution_target_hours),
                                    escalationRole: p.escalation_role,
                                    autoEscalateOnBreach: p.auto_escalate_on_breach === 1,
                                  });
                                }}
                                className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 rounded text-[11px] font-semibold text-slate-700"
                              >
                                Tune SLA
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {editingPolicy && (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-wrap items-end gap-3 text-xs">
                  <div>
                    <label className="block font-semibold mb-1">Policy: {editingPolicy.policy_code || editingPolicy.id}</label>
                    <span className="text-[11px] text-slate-500 capitalize">{(editingPolicy.case_type || (editingPolicy as any).category || editingPolicy.docket_name || 'Standard Service').replace(/_/g, ' ')} ({editingPolicy.priority || 'normal'})</span>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">First Response (h)</label>
                    <input type="number" min="1" value={policyForm.firstResponseHours} onChange={e => setPolicyForm({ ...policyForm, firstResponseHours: e.target.value })} className="w-24 px-2.5 py-1.5 bg-white border border-slate-300 rounded font-mono" />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Resolution Target (h)</label>
                    <input type="number" min="1" value={policyForm.resolutionTargetHours} onChange={e => setPolicyForm({ ...policyForm, resolutionTargetHours: e.target.value })} className="w-28 px-2.5 py-1.5 bg-white border border-slate-300 rounded font-mono" />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Escalation Role</label>
                    <select value={policyForm.escalationRole} onChange={e => setPolicyForm({ ...policyForm, escalationRole: e.target.value })} className="px-2.5 py-1.5 bg-white border border-slate-300 rounded">
                      <option value="chief_officer">Chief Officer</option>
                      <option value="cecm">CECM</option>
                      <option value="deputy_governor">Deputy Governor</option>
                      <option value="governor">Governor</option>
                    </select>
                  </div>
                  <button
                    onClick={async () => {
                      const updated = await api.updateSlaPolicy(editingPolicy.id, {
                        firstResponseHours: Number(policyForm.firstResponseHours),
                        resolutionTargetHours: Number(policyForm.resolutionTargetHours),
                        escalationRole: policyForm.escalationRole,
                        autoEscalateOnBreach: policyForm.autoEscalateOnBreach,
                      });
                      setSlaPolicies(prev => prev.map(x => x.id === updated.id ? updated : x));
                      setEditingPolicy(null);
                      setNotificationMsg({ type: 'success', text: `SLA policy ${updated.policy_code} updated.` });
                    }}
                    className="px-3.5 py-1.5 bg-[#14532D] text-white rounded font-semibold"
                  >
                    Save Policy
                  </button>
                  <button onClick={() => setEditingPolicy(null)} className="px-3 py-1.5 text-slate-600 font-semibold">Cancel</button>
                </div>
              )}

              {/* Breached Cases Table */}
              {slaAnalytics && slaAnalytics.breachedItems.length > 0 && (
                <div className="bg-white rounded-xl border border-rose-200 overflow-hidden">
                  <div className="px-5 py-3 border-b border-rose-200 bg-rose-50 text-xs font-bold text-rose-900 uppercase">
                    Active SLA Breached Cases ({slaAnalytics.breachedItems.length})
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase">
                          <th className="py-2.5 px-4">Reference</th>
                          <th className="py-2.5 px-4">Subject</th>
                          <th className="py-2.5 px-4">Docket</th>
                          <th className="py-2.5 px-4">Status / Priority</th>
                          <th className="py-2.5 px-4 text-right">Overdue</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 tabular-nums">
                        {slaAnalytics.breachedItems.map(item => (
                          <tr key={item.id}>
                            <td className="py-2.5 px-4 font-mono font-bold text-rose-800">{item.refNumber}</td>
                            <td className="py-2.5 px-4 font-medium text-slate-900">{item.subject}</td>
                            <td className="py-2.5 px-4 text-slate-600">{item.docketName}</td>
                            <td className="py-2.5 px-4 font-mono uppercase text-[11px]">{item.status} · {item.priority}</td>
                            <td className="py-2.5 px-4 text-right font-mono font-bold text-rose-700">+{item.hoursOverdue}h</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* OFFICER SUB-TAB 6: NOTIFICATIONS LOG */}
          {officerTab === 'notifications' && (
            <div className="space-y-4">
              <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
                <h3 className="text-sm font-bold text-slate-900">Dispatched Notification Communications Log</h3>
                <p className="text-xs text-slate-500">
                  Verification log of SMS acknowledgments and email delivery status sent to residents.
                </p>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-mono uppercase text-[10px]">
                    <tr>
                      <th className="p-3">Reference</th>
                      <th className="p-3">Channel / Type</th>
                      <th className="p-3">Recipient</th>
                      <th className="p-3">Message Content</th>
                      <th className="p-3">Status</th>
                      <th className="p-3">Dispatched At</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {notifications.map(n => (
                      <tr key={n.id} className="hover:bg-slate-50/80">
                        <td className="p-3 font-mono font-bold text-[#0F2444]">{n.reference_number}</td>
                        <td className="p-3 font-mono text-[10px] uppercase text-slate-600">
                          {n.channel} · {n.notification_type}
                        </td>
                        <td className="p-3 font-mono text-slate-700 truncate max-w-xs">{n.recipient}</td>
                        <td className="p-3 text-slate-700 max-w-md truncate">{n.message_text}</td>
                        <td className="p-3">
                          <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded text-[10px] font-mono font-bold">
                            {n.delivery_status.toUpperCase()}
                          </span>
                        </td>
                        <td className="p-3 font-mono text-[11px] text-slate-500">{n.sent_at}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* OFFICER SUB-TAB 7: COUNTY ANNOUNCEMENTS ADMIN */}
          {officerTab === 'announcements_mgmt' && (
            <div className="space-y-6">
              <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Publish Official County Announcement / Public Notice</h3>
                  <p className="text-xs text-slate-500">
                    Published notices appear live in the Public Citizen Portal and the EMC 360 Home Portal.
                  </p>
                </div>

                <form onSubmit={handleCreateAnnouncement} className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                  <div className="md:col-span-2">
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Announcement Title *</label>
                    <input
                      type="text"
                      required
                      value={newAnnouncementForm.title}
                      onChange={e => setNewAnnouncementForm({ ...newAnnouncementForm, title: e.target.value })}
                      placeholder="e.g. FY 2025/26 Public Participation Schedule — Marakwet East"
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-50"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Category</label>
                    <select
                      value={newAnnouncementForm.category}
                      onChange={e => setNewAnnouncementForm({ ...newAnnouncementForm, category: e.target.value as any })}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-50"
                    >
                      <option value="service_notice">Service Notice</option>
                      <option value="tender_notice">Tender Notice</option>
                      <option value="public_participation">Public Participation</option>
                      <option value="health_advisory">Health Advisory</option>
                      <option value="emergency_alert">Emergency Alert</option>
                      <option value="executive_statement">Executive Statement</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Originating Docket</label>
                    <select
                      value={newAnnouncementForm.docket_id}
                      onChange={e => setNewAnnouncementForm({ ...newAnnouncementForm, docket_id: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-50"
                    >
                      <option value="">Countywide Executive</option>
                      {dockets.map(d => (
                        <option key={d.id} value={d.id}>{d.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Sub-County Scope</label>
                    <select
                      value={newAnnouncementForm.sub_county}
                      onChange={e => setNewAnnouncementForm({ ...newAnnouncementForm, sub_county: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-50"
                    >
                      <option value="Countywide">Countywide (All 4 Sub-Counties)</option>
                      <option value="Keiyo North">Keiyo North</option>
                      <option value="Keiyo South">Keiyo South</option>
                      <option value="Marakwet East">Marakwet East</option>
                      <option value="Marakwet West">Marakwet West</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Priority</label>
                    <select
                      value={newAnnouncementForm.priority}
                      onChange={e => setNewAnnouncementForm({ ...newAnnouncementForm, priority: e.target.value as any })}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-50"
                    >
                      <option value="normal">Normal</option>
                      <option value="high">High</option>
                      <option value="urgent">Urgent</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Effective Date</label>
                    <input
                      type="date"
                      value={newAnnouncementForm.effective_date}
                      onChange={e => setNewAnnouncementForm({ ...newAnnouncementForm, effective_date: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-50"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Expiry Date (Optional)</label>
                    <input
                      type="date"
                      value={newAnnouncementForm.expiry_date}
                      onChange={e => setNewAnnouncementForm({ ...newAnnouncementForm, expiry_date: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-50"
                    />
                  </div>
                  <div className="flex items-end pb-2">
                    <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newAnnouncementForm.is_published}
                        onChange={e => setNewAnnouncementForm({ ...newAnnouncementForm, is_published: e.target.checked })}
                      />
                      <span>Publish Immediately</span>
                    </label>
                  </div>

                  <div className="md:col-span-3">
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Executive Summary *</label>
                    <input
                      type="text"
                      required
                      value={newAnnouncementForm.summary}
                      onChange={e => setNewAnnouncementForm({ ...newAnnouncementForm, summary: e.target.value })}
                      placeholder="Concise official notice summary for citizens..."
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-50"
                    />
                  </div>
                  <div className="md:col-span-3">
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Full Notice Body</label>
                    <textarea
                      rows={3}
                      value={newAnnouncementForm.body}
                      onChange={e => setNewAnnouncementForm({ ...newAnnouncementForm, body: e.target.value })}
                      placeholder="Full instructions, venues, dates, and official contact details..."
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-50"
                    />
                  </div>
                  <div className="md:col-span-3 flex justify-end">
                    <button
                      type="submit"
                      disabled={loading}
                      className="px-4 py-2 bg-[#14532D] hover:bg-[#0F3F22] text-white rounded-lg font-semibold flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      <Megaphone className="w-4 h-4 text-[#D4A72C]" />
                      <span>Publish County Announcement</span>
                    </button>
                  </div>
                </form>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-mono uppercase text-[10px]">
                    <tr>
                      <th className="p-3">Notice Code</th>
                      <th className="p-3">Title & Summary</th>
                      <th className="p-3">Category / Priority</th>
                      <th className="p-3">Docket / Sub-County</th>
                      <th className="p-3">Dates</th>
                      <th className="p-3">Status</th>
                      <th className="p-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {adminAnnouncements.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="p-6 text-center text-slate-400">
                          No county announcements have been issued yet.
                        </td>
                      </tr>
                    ) : (
                      adminAnnouncements.map(ann => (
                        <tr key={ann.id} className="hover:bg-slate-50/80">
                          <td className="p-3 font-mono font-bold text-[#14532D] whitespace-nowrap">{ann.notice_code}</td>
                          <td className="p-3">
                            <div className="font-bold text-slate-900">{ann.title}</div>
                            <div className="text-[11px] text-slate-500 truncate max-w-md">{ann.summary}</div>
                          </td>
                          <td className="p-3 whitespace-nowrap">
                            <div className="font-mono text-[10px] uppercase text-slate-700">{(ann.category || 'general').replace(/_/g, ' ')}</div>
                            <div className="text-[10px] font-bold uppercase text-amber-700">{ann.priority}</div>
                          </td>
                          <td className="p-3">
                            <div className="text-slate-800">{ann.docket_name || 'Countywide'}</div>
                            <div className="text-[11px] text-slate-500">{ann.sub_county}</div>
                          </td>
                          <td className="p-3 font-mono text-[11px] text-slate-600 tabular-nums whitespace-nowrap">
                            <div>Eff: {ann.effective_date}</div>
                            {ann.expiry_date && <div>Exp: {ann.expiry_date}</div>}
                          </td>
                          <td className="p-3">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${
                                ann.is_published
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-slate-100 text-slate-600 border-slate-200'
                              }`}
                            >
                              {ann.is_published ? 'PUBLISHED' : 'DRAFT'}
                            </span>
                          </td>
                          <td className="p-3 text-right">
                            <button
                              type="button"
                              onClick={() => handleToggleAnnouncementPublish(ann.id, !ann.is_published)}
                              className="px-2.5 py-1 rounded border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              {ann.is_published ? 'Unpublish' : 'Publish'}
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODALS & WORKFLOW DRAWERS                                                 */}
      {/* ========================================================================= */}

      {/* MODAL 1: CASE DETAIL & MANAGEMENT DRAWER */}
      {activeRequestDetail && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 max-w-3xl w-full max-h-[90vh] overflow-y-auto shadow-2xl p-6 space-y-5">
            <div className="flex items-start justify-between pb-3 border-b border-slate-100">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono font-bold text-[#0F2444]">
                    {activeRequestDetail.request.tracking_number}
                  </span>
                  <span
                    className={`px-2 py-0.5 text-[10px] font-mono font-bold rounded-full border ${getStatusBadgeClass(
                      activeRequestDetail.request.status
                    )}`}
                  >
                    {activeRequestDetail.request.status.toUpperCase()}
                  </span>
                </div>
                <h2 className="text-base font-bold text-slate-900 mt-1">{activeRequestDetail.request.subject}</h2>
                <span className="text-xs text-slate-500">
                  {activeRequestDetail.request.docket_name || activeRequestDetail.request.docket_id} ·{' '}
                  {activeRequestDetail.request.sub_county} ({activeRequestDetail.request.ward || 'Ward not specified'})
                </span>
              </div>

              <button
                onClick={() => setActiveRequestDetail(null)}
                className="text-slate-400 hover:text-slate-600 text-lg font-bold"
              >
                ✕
              </button>
            </div>

            {/* Quick Action Toolbar */}
            <div className="flex flex-wrap items-center gap-2 p-3 bg-slate-50 rounded-lg border border-slate-200">
              <button
                onClick={() => {
                  setStatusUpdateForm({
                    newStatus: activeRequestDetail.request.status,
                    message: '',
                    isInternalOnly: false,
                    resolutionSummary: '',
                  });
                  setShowStatusModal(true);
                }}
                className="px-3 py-1.5 bg-[#0F2444] text-white rounded text-xs font-semibold flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Transition Status</span>
              </button>

              <button
                onClick={() => {
                  setAssignForm({
                    assignedToName: activeRequestDetail.request.assigned_to_name || '',
                    assignedToUserId: activeRequestDetail.request.assigned_to_user_id || '',
                    note: '',
                  });
                  setShowAssignModal(true);
                }}
                className="px-3 py-1.5 bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 rounded text-xs font-semibold flex items-center gap-1.5"
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>Assign Officer</span>
              </button>

              <button
                onClick={() => setShowInternalNoteModal(true)}
                className="px-3 py-1.5 bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 rounded text-xs font-semibold flex items-center gap-1.5"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Add Internal Note</span>
              </button>

              <button
                onClick={() => {
                  setSelectedProjectId(activeRequestDetail.request.linked_project_id || '');
                  setShowLinkProjectModal(true);
                }}
                className="px-3 py-1.5 bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 rounded text-xs font-semibold flex items-center gap-1.5"
              >
                <Building className="w-3.5 h-3.5" />
                <span>Link Capital Project</span>
              </button>
            </div>

            {/* Case Information Details */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs bg-slate-50/50 p-3 rounded-lg border border-slate-200/60 font-mono">
              <div>
                <span className="text-slate-400 block text-[10px]">Priority</span>
                <span className="font-semibold text-slate-800">{activeRequestDetail.request.priority.toUpperCase()}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px]">Assigned Officer</span>
                <span className="font-semibold text-slate-800 truncate block">
                  {activeRequestDetail.request.assigned_to_name || 'Unassigned'}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px]">Target Deadline</span>
                <span className="font-semibold text-slate-800">{activeRequestDetail.request.target_resolution_date?.slice(0, 10)}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px]">Complainant / Citizen</span>
                <span className="font-semibold text-slate-800">
                  {activeRequestDetail.request.is_anonymous ? 'Anonymous' : (activeRequestDetail.request.citizen_name || 'Resident')}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px]">Contact Info</span>
                <span className="font-semibold text-slate-800">
                  {activeRequestDetail.request.is_anonymous ? 'Protected' : (activeRequestDetail.request.citizen_phone || 'None')}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px]">Linked Capital Project</span>
                <span className="font-semibold text-slate-800 truncate block">
                  {activeRequestDetail.request.linked_project_title || (activeRequestDetail.request.linked_project_id ? activeRequestDetail.request.linked_project_id : 'None')}
                </span>
              </div>
            </div>

            <div>
              <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider block">Description:</span>
              <p className="text-xs text-slate-700 bg-white p-3 rounded border border-slate-200 mt-1 leading-relaxed">
                {activeRequestDetail.request.description}
              </p>
            </div>

            <div>
              <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider block">Location Details:</span>
              <p className="text-xs text-slate-700 bg-white p-2.5 rounded border border-slate-200 mt-1">
                📍 {activeRequestDetail.request.location_details}
                {activeRequestDetail.request.latitude && (
                  <span className="text-[10px] text-slate-400 font-mono ml-2">
                    (GPS: {activeRequestDetail.request.latitude}, {activeRequestDetail.request.longitude})
                  </span>
                )}
              </p>
            </div>

            {/* Updates and Audit History */}
            <div>
              <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-2.5">
                Audit Timeline & Notes ({activeRequestDetail.updates.length} Records)
              </h3>
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {activeRequestDetail.updates.map(u => (
                  <div
                    key={u.id}
                    className={`p-3 rounded-lg border text-xs ${
                      u.is_internal_only
                        ? 'bg-amber-50/70 border-amber-200 text-amber-950'
                        : 'bg-slate-50 border-slate-200 text-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px] mb-1">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold">{u.author_name}</span>
                        <span className="text-[10px] font-mono text-slate-500">({u.author_role || 'Staff'})</span>
                        {u.is_internal_only ? (
                          <span className="px-1.5 py-0.2 bg-amber-200 text-amber-900 rounded text-[9px] font-mono font-bold flex items-center gap-0.5">
                            <Lock className="w-2.5 h-2.5" /> INTERNAL ONLY
                          </span>
                        ) : (
                          <span className="px-1.5 py-0.2 bg-blue-100 text-blue-900 rounded text-[9px] font-mono font-bold">
                            CITIZEN VISIBLE
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] font-mono text-slate-400">{u.created_at}</span>
                    </div>
                    <p className="leading-relaxed">{u.message}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex justify-end">
              <button
                onClick={() => setActiveRequestDetail(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-xs font-semibold"
              >
                Close Drawer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: STATUS TRANSITION MODAL */}
      {showStatusModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 max-w-md w-full p-6 space-y-4 shadow-2xl">
            <h3 className="text-sm font-bold text-slate-900">Transition Case Status</h3>

            <form onSubmit={handleSaveStatusUpdate} className="space-y-3 text-xs">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">New Workflow Status *</label>
                <select
                  value={statusUpdateForm.newStatus}
                  onChange={e => setStatusUpdateForm({ ...statusUpdateForm, newStatus: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded p-2 text-xs"
                >
                  <option value="acknowledged">Acknowledged</option>
                  <option value="under_review">Under Review</option>
                  <option value="assigned">Assigned</option>
                  <option value="in_progress">In Progress</option>
                  <option value="awaiting_info">Awaiting Citizen Information</option>
                  <option value="resolved">Resolved</option>
                  <option value="closed">Closed</option>
                  <option value="reopened">Reopened</option>
                </select>
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Status Update Explanation / Message *</label>
                <textarea
                  rows={3}
                  required
                  placeholder="Detail the technical or field action taken..."
                  value={statusUpdateForm.message}
                  onChange={e => setStatusUpdateForm({ ...statusUpdateForm, message: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded p-2 text-xs"
                />
              </div>

              {statusUpdateForm.newStatus === 'resolved' && (
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Official Resolution Summary</label>
                  <textarea
                    rows={2}
                    placeholder="Summary of permanent engineering or administrative remedy..."
                    value={statusUpdateForm.resolutionSummary}
                    onChange={e => setStatusUpdateForm({ ...statusUpdateForm, resolutionSummary: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded p-2 text-xs"
                  />
                </div>
              )}

              <div className="p-2.5 bg-slate-50 rounded border border-slate-200">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={statusUpdateForm.isInternalOnly}
                    onChange={e => setStatusUpdateForm({ ...statusUpdateForm, isInternalOnly: e.target.checked })}
                    className="rounded text-[#0F2444]"
                  />
                  <div>
                    <span className="font-semibold text-slate-800 block text-xs">Internal Staff Only</span>
                    <span className="text-[10px] text-slate-500">Hide this note from public citizen tracking.</span>
                  </div>
                </label>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowStatusModal(false)}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-4 py-1.5 bg-[#0F2444] text-white rounded text-xs font-semibold"
                >
                  Save Status
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: ASSIGN OFFICER */}
      {showAssignModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 max-w-md w-full p-6 space-y-4 shadow-2xl">
            <h3 className="text-sm font-bold text-slate-900">Assign Case to Officer</h3>

            <form onSubmit={handleSaveAssignment} className="space-y-3 text-xs">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Officer Name & Designation *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Eng. Titus Komen (Principal Civil Works Engineer)"
                  value={assignForm.assignedToName}
                  onChange={e => setAssignForm({ ...assignForm, assignedToName: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded p-2 text-xs"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Operational Instructions / Note</label>
                <textarea
                  rows={2}
                  placeholder="Action guidelines or timeline targets..."
                  value={assignForm.note}
                  onChange={e => setAssignForm({ ...assignForm, note: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded p-2 text-xs"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAssignModal(false)}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-4 py-1.5 bg-[#0F2444] text-white rounded text-xs font-semibold"
                >
                  Confirm Assignment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 4: INTERNAL STAFF NOTE */}
      {showInternalNoteModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-amber-600" />
              <h3 className="text-sm font-bold text-slate-900">Add Confidential Staff Note</h3>
            </div>
            <p className="text-[11px] text-slate-500">
              Internal notes are strictly restricted to authorized staff and are never exposed via the public citizen tracking portal.
            </p>

            <form onSubmit={handleSaveInternalNote} className="space-y-3 text-xs">
              <textarea
                rows={3}
                required
                placeholder="Record technical observations, budget vote head checks, or internal departmental recommendations..."
                value={internalNoteText}
                onChange={e => setInternalNoteText(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded p-2 text-xs"
              />

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowInternalNoteModal(false)}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-4 py-1.5 bg-[#0F2444] text-white rounded text-xs font-semibold"
                >
                  Save Internal Note
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 5: LINK PROJECT */}
      {showLinkProjectModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 max-w-md w-full p-6 space-y-4 shadow-2xl">
            <h3 className="text-sm font-bold text-slate-900">Link to Existing Capital Project</h3>

            <form onSubmit={handleSaveLinkProject} className="space-y-3 text-xs">
              <select
                value={selectedProjectId}
                onChange={e => setSelectedProjectId(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded p-2 text-xs"
              >
                <option value="">-- No Linked Project (Independent Case) --</option>
                {projects.map(p => (
                  <option key={p.id} value={p.id}>
                    {p.title} ({p.sub_county})
                  </option>
                ))}
              </select>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowLinkProjectModal(false)}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-4 py-1.5 bg-[#0F2444] text-white rounded text-xs font-semibold"
                >
                  Update Link
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 6: INVESTIGATE COMPLAINT */}
      {activeComplaintDetail && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between pb-3 border-b border-slate-100">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono font-bold text-[#0F2444]">
                    {activeComplaintDetail.complaint_number}
                  </span>
                  {activeComplaintDetail.is_confidential ? (
                    <span className="px-2 py-0.5 bg-rose-50 text-rose-700 border border-rose-200 rounded text-[10px] font-mono font-bold">
                      CONFIDENTIAL WHISTLEBLOWER
                    </span>
                  ) : null}
                </div>
                <h3 className="text-base font-bold text-slate-900 mt-1">{activeComplaintDetail.subject}</h3>
                <span className="text-xs text-slate-500">
                  {activeComplaintDetail.docket_name || activeComplaintDetail.docket_id} · {activeComplaintDetail.sub_county}
                </span>
              </div>

              <button
                onClick={() => setActiveComplaintDetail(null)}
                className="text-slate-400 hover:text-slate-600 text-lg font-bold"
              >
                ✕
              </button>
            </div>

            <div className="p-3 bg-slate-50 rounded border border-slate-200 text-xs">
              <span className="font-bold text-slate-800 block">Statement of Facts / Allegations:</span>
              <p className="text-slate-700 mt-1 leading-relaxed">{activeComplaintDetail.allegation_details}</p>
            </div>

            <form onSubmit={handleSaveInvestigation} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Investigation Stage *</label>
                  <select
                    value={investigateForm.investigation_status}
                    onChange={e => setInvestigateForm({ ...investigateForm, investigation_status: e.target.value as any })}
                    className="w-full bg-slate-50 border border-slate-200 rounded p-2 text-xs"
                  >
                    <option value="preliminary_assessment">Preliminary Assessment</option>
                    <option value="investigation_active">Active Investigation</option>
                    <option value="remedial_action_proposed">Remedial Action Proposed</option>
                    <option value="resolved">Resolved</option>
                    <option value="closed">Closed</option>
                  </select>
                </div>

                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Assigned Investigator</label>
                  <input
                    type="text"
                    placeholder="e.g. Mercy Jebet (Internal Auditor)"
                    value={investigateForm.assigned_investigator_name}
                    onChange={e => setInvestigateForm({ ...investigateForm, assigned_investigator_name: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded p-2 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Verified Audit / Fact-Finding Findings</label>
                <textarea
                  rows={3}
                  placeholder="Record objective evidence, POS serial audits, transaction reconciliations, or witness interviews..."
                  value={investigateForm.investigation_findings}
                  onChange={e => setInvestigateForm({ ...investigateForm, investigation_findings: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded p-2 text-xs"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Remedial Action Taken / Proposed</label>
                <textarea
                  rows={2}
                  placeholder="Corrective accounting entries, administrative warning, system re-configuration, or personnel roster adjustment..."
                  value={investigateForm.remedial_action_taken}
                  onChange={e => setInvestigateForm({ ...investigateForm, remedial_action_taken: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded p-2 text-xs"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setShowEscalateModal(true)}
                  className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded text-xs font-semibold flex items-center gap-1"
                >
                  <AlertCircle className="w-3.5 h-3.5" />
                  <span>Escalate (Conflict of Interest)</span>
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveComplaintDetail(null)}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-xs font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={loading}
                    className="px-4 py-1.5 bg-[#0F2444] text-white rounded text-xs font-semibold"
                  >
                    Save Findings
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 7: ESCALATE COMPLAINT */}
      {showEscalateModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 max-w-md w-full p-6 space-y-4 shadow-2xl">
            <h3 className="text-sm font-bold text-slate-900">Escalate Complaint / Conflict of Interest</h3>

            <form onSubmit={handleSaveEscalation} className="space-y-3 text-xs">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Escalate To *</label>
                <select
                  value={escalateForm.escalated_to}
                  onChange={e => setEscalateForm({ ...escalateForm, escalated_to: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded p-2 text-xs"
                >
                  <option value="County Secretary & Director of Internal Audit">County Secretary & Director of Internal Audit</option>
                  <option value="County Public Service Board (CPSB)">County Public Service Board (CPSB)</option>
                  <option value="Governor's Executive Oversight Panel">Governor's Executive Oversight Panel</option>
                  <option value="Ethics and Anti-Corruption Commission (EACC)">Ethics and Anti-Corruption Commission (EACC / External)</option>
                </select>
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Reason for Reassignment / Escalation *</label>
                <textarea
                  rows={3}
                  required
                  placeholder="Detail conflict of interest, departmental senior leadership involvement, or potential revenue leakage..."
                  value={escalateForm.escalation_reason}
                  onChange={e => setEscalateForm({ ...escalateForm, escalation_reason: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded p-2 text-xs"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowEscalateModal(false)}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-4 py-1.5 bg-rose-700 text-white rounded text-xs font-semibold"
                >
                  Confirm Escalation
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 8: SUBMIT CONSULTATION MEMORANDUM (PUBLIC) */}
      {consultationSubmitModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 max-w-lg w-full p-6 space-y-4 shadow-2xl">
            <div>
              <span className="text-[10px] font-mono text-slate-400 font-semibold">{consultationSubmitModal.consultation_code}</span>
              <h3 className="text-base font-bold text-slate-900">{consultationSubmitModal.title}</h3>
              <p className="text-xs text-slate-500 mt-0.5">Submit written memorandum or community development proposal.</p>
            </div>

            <form onSubmit={handleSubmitMemorandum} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Participant / Submitter Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Kerio Furrow Users Association"
                    value={consultationMemorandumForm.participant_name}
                    onChange={e => setConsultationMemorandumForm({ ...consultationMemorandumForm, participant_name: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded p-2 text-xs"
                  />
                </div>

                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Participant Type</label>
                  <select
                    value={consultationMemorandumForm.participant_type}
                    onChange={e => setConsultationMemorandumForm({ ...consultationMemorandumForm, participant_type: e.target.value as any })}
                    className="w-full bg-slate-50 border border-slate-200 rounded p-2 text-xs"
                  >
                    <option value="resident">Individual Resident</option>
                    <option value="community_group">Community Group / Cooperative</option>
                    <option value="cbo_ngo">CBO / Civil Society / NGO</option>
                    <option value="business_association">Business / Trade Association</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Sub-County *</label>
                  <select
                    value={consultationMemorandumForm.sub_county}
                    onChange={e => setConsultationMemorandumForm({ ...consultationMemorandumForm, sub_county: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded p-2 text-xs"
                  >
                    <option value="Keiyo North">Keiyo North</option>
                    <option value="Keiyo South">Keiyo South</option>
                    <option value="Marakwet East">Marakwet East</option>
                    <option value="Marakwet West">Marakwet West</option>
                  </select>
                </div>

                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Ward Name</label>
                  <input
                    type="text"
                    placeholder="e.g. Endo Ward"
                    value={consultationMemorandumForm.ward}
                    onChange={e => setConsultationMemorandumForm({ ...consultationMemorandumForm, ward: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded p-2 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Proposal Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Masonry Lining of Traditional Endo Furrow Lines in FY 2025/2026"
                  value={consultationMemorandumForm.proposal_title}
                  onChange={e => setConsultationMemorandumForm({ ...consultationMemorandumForm, proposal_title: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded p-2 text-xs"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Written Memorandum / Justification *</label>
                <textarea
                  rows={4}
                  required
                  placeholder="Explain the proposed project, rationale, beneficiaries, and recommended county budget allocation..."
                  value={consultationMemorandumForm.written_memorandum}
                  onChange={e => setConsultationMemorandumForm({ ...consultationMemorandumForm, written_memorandum: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded p-2 text-xs"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConsultationSubmitModal(null)}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-4 py-1.5 bg-[#0F2444] text-white rounded text-xs font-semibold"
                >
                  Submit Memorandum
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 9: PUBLISH CONSULTATION OUTCOMES */}
      {outcomePublishModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 max-w-lg w-full p-6 space-y-4 shadow-2xl">
            <h3 className="text-sm font-bold text-slate-900">Publish Public Participation Outcomes & Response Matrix</h3>

            <form onSubmit={handlePublishOutcomes} className="space-y-3 text-xs">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">County Executive Response Matrix *</label>
                <textarea
                  rows={4}
                  required
                  placeholder="Detail official county decisions, adopted community proposals, and allocations included in the Annual Development Plan..."
                  value={outcomeForm.county_response_matrix}
                  onChange={e => setOutcomeForm({ ...outcomeForm, county_response_matrix: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded p-2 text-xs"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Official Signed Minutes Document URL</label>
                <input
                  type="text"
                  placeholder="https://elgeyomarakwet.go.ke/docs/signed_minutes.pdf"
                  value={outcomeForm.official_minutes_url}
                  onChange={e => setOutcomeForm({ ...outcomeForm, official_minutes_url: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded p-2 text-xs"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setOutcomePublishModal(null)}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-4 py-1.5 bg-emerald-700 text-white rounded text-xs font-semibold"
                >
                  Publish Officially
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 10: CREATE / EDIT COUNTY SERVICE */}
      {showServiceModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 space-y-4 shadow-2xl">
            <h3 className="text-sm font-bold text-slate-900">
              {editingServiceId ? 'Edit County Service Entry' : 'Catalogue New County Service'}
            </h3>

            <form onSubmit={handleSaveServiceEntry} className="space-y-3 text-xs">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Service Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. County Subsidized Fertilizer Distribution"
                  value={serviceForm.name}
                  onChange={e => setServiceForm({ ...serviceForm, name: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded p-2 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Docket *</label>
                  <select
                    value={serviceForm.docket_id}
                    onChange={e => setServiceForm({ ...serviceForm, docket_id: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded p-2 text-xs"
                  >
                    {dockets.map(d => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Category</label>
                  <input
                    type="text"
                    value={serviceForm.category}
                    onChange={e => setServiceForm({ ...serviceForm, category: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded p-2 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Service Description *</label>
                <textarea
                  rows={2}
                  required
                  value={serviceForm.description}
                  onChange={e => setServiceForm({ ...serviceForm, description: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded p-2 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Official Fees *</label>
                  <input
                    type="text"
                    placeholder="e.g. Free County Service or KES 2,500"
                    value={serviceForm.official_fees}
                    onChange={e => setServiceForm({ ...serviceForm, official_fees: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded p-2 text-xs"
                  />
                </div>

                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Service SLA (Days)</label>
                  <input
                    type="number"
                    min={1}
                    value={serviceForm.expected_timeline_days}
                    onChange={e => setServiceForm({ ...serviceForm, expected_timeline_days: parseInt(e.target.value, 10) || 7 })}
                    className="w-full bg-slate-50 border border-slate-200 rounded p-2 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Service Station Location</label>
                <input
                  type="text"
                  value={serviceForm.service_location}
                  onChange={e => setServiceForm({ ...serviceForm, service_location: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded p-2 text-xs"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowServiceModal(false)}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-4 py-1.5 bg-[#0F2444] text-white rounded text-xs font-semibold"
                >
                  Save Service Entry
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
