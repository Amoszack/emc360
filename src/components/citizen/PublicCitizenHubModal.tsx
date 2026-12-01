import React, { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import type { CountyAnnouncementRecord, PublicDocketSummary } from '../../types';
import {
  X,
  Megaphone,
  PlusCircle,
  ShieldCheck,
  Search,
  Send,
  Lock,
  CheckCircle2,
  Star,
  AlertCircle,
} from 'lucide-react';

interface PublicCitizenHubModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const SUB_COUNTIES = ['Keiyo North', 'Keiyo South', 'Marakwet East', 'Marakwet West'];

export const PublicCitizenHubModal: React.FC<PublicCitizenHubModalProps> = ({ isOpen, onClose }) => {
  const [activeTab, setActiveTab] = useState<'announcements' | 'request' | 'complaint' | 'track'>('announcements');
  const [dockets, setDockets] = useState<PublicDocketSummary[]>([]);
  const [announcements, setAnnouncements] = useState<CountyAnnouncementRecord[]>([]);
  const [annCategory, setAnnCategory] = useState<string>('all');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Service / Infrastructure Request form
  const [reqForm, setReqForm] = useState({
    service_category: 'Infrastructure Defect',
    docket_id: 'roads-transport',
    sub_county: 'Keiyo North',
    ward: '',
    location_details: '',
    subject: '',
    description: '',
    priority: 'normal' as 'low' | 'normal' | 'urgent' | 'emergency',
    is_anonymous: false,
    citizen_name: '',
    citizen_phone: '',
    citizen_email: '',
  });
  const [submittedRequestRef, setSubmittedRequestRef] = useState<string | null>(null);

  // Confidential Complaint form
  const [cmpForm, setCmpForm] = useState({
    category: 'service_delivery' as 'service_delivery' | 'officer_conduct' | 'infrastructure_delay' | 'billing_revenue' | 'procurement_irregularity',
    docket_id: 'water-environment',
    sub_county: 'Keiyo North',
    ward: '',
    subject: '',
    allegation_details: '',
    is_confidential: true,
    is_anonymous: false,
    complainant_name: '',
    complainant_phone: '',
    complainant_email: '',
    priority: 'routine' as 'routine' | 'elevated' | 'critical',
  });
  const [submittedComplaintRef, setSubmittedComplaintRef] = useState<string | null>(null);

  // Unified Tracking state (EMC-CR-... or EMC-CMP-...)
  const [trackRef, setTrackRef] = useState('');
  const [trackedRequest, setTrackedRequest] = useState<any | null>(null);
  const [trackedComplaint, setTrackedComplaint] = useState<any | null>(null);
  const [rating, setRating] = useState(5);
  const [feedbackComment, setFeedbackComment] = useState('');
  const [ratingSaved, setRatingSaved] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const [dRes, aRes] = await Promise.all([
          api.getCitizenDockets().catch(() => []),
          api.getPublicAnnouncements().catch(() => []),
        ]);
        if (!active) return;
        setDockets(dRes);
        setAnnouncements(aRes);
        if (dRes.length > 0) {
          setReqForm(prev => ({ ...prev, docket_id: dRes[0].id }));
          setCmpForm(prev => ({ ...prev, docket_id: dRes[0].id }));
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      setLoading(true);
      const res = await api.submitCitizenRequest(reqForm);
      setSubmittedRequestRef(res.tracking_number);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to submit service request.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitComplaint = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      setLoading(true);
      const res = await api.submitCitizenComplaint(cmpForm);
      setSubmittedComplaintRef(res.complaint_number);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to submit confidential complaint.');
    } finally {
      setLoading(false);
    }
  };

  const handleTrack = async (e?: React.FormEvent, explicitRef?: string) => {
    if (e) e.preventDefault();
    const code = (explicitRef ?? trackRef).trim().toUpperCase();
    if (!code) return;
    setErrorMsg('');
    setRatingSaved(false);
    try {
      setLoading(true);
      if (code.startsWith('EMC-CMP')) {
        const cmp = await api.trackPublicComplaint(code);
        setTrackedComplaint(cmp);
        setTrackedRequest(null);
      } else {
        const req = await api.trackCitizenRequest(code);
        setTrackedRequest(req);
        setTrackedComplaint(null);
      }
    } catch (err: any) {
      setErrorMsg(err.message || `No record found matching "${code}".`);
      setTrackedRequest(null);
      setTrackedComplaint(null);
    } finally {
      setLoading(false);
    }
  };

  const handleRateService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trackedRequest?.request?.tracking_number) return;
    try {
      setLoading(true);
      await api.submitCitizenFeedback(trackedRequest.request.tracking_number, rating, feedbackComment);
      setRatingSaved(true);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to record rating.');
    } finally {
      setLoading(false);
    }
  };

  const filteredAnnouncements = announcements.filter(a =>
    annCategory === 'all' ? true : a.category === annCategory
  );

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6">
      <div className="bg-white rounded-2xl border border-[#DCE3DE] w-full max-w-5xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="bg-[#071E10] text-white px-5 py-4 flex items-center justify-between gap-4 border-b border-emerald-900">
          <div>
            <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#D4A72C] font-bold">
              Elgeyo-Marakwet County · Public Engagement Portal
            </span>
            <h2 className="text-base sm:text-lg font-semibold tracking-tight mt-0.5">
              Citizen Services, Announcements & Confidential Reporting
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Citizen Services Portal"
            className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-5 py-3 bg-[#F3F5F4] border-b border-[#DCE3DE] flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => { setActiveTab('announcements'); setErrorMsg(''); }}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              activeTab === 'announcements' ? 'bg-[#14532D] text-white' : 'bg-white text-slate-700 border border-[#DCE3DE] hover:bg-slate-50'
            }`}
          >
            <Megaphone className="w-3.5 h-3.5 text-[#D4A72C]" />
            <span>County Announcements</span>
            <span className="px-1.5 py-0.2 rounded bg-amber-100 text-amber-900 text-[10px] font-mono tabular-nums">
              {announcements.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => { setActiveTab('request'); setErrorMsg(''); }}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              activeTab === 'request' ? 'bg-[#14532D] text-white' : 'bg-white text-slate-700 border border-[#DCE3DE] hover:bg-slate-50'
            }`}
          >
            <PlusCircle className="w-3.5 h-3.5 text-[#D4A72C]" />
            <span>Service & Infrastructure Request</span>
          </button>

          <button
            type="button"
            onClick={() => { setActiveTab('complaint'); setErrorMsg(''); }}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              activeTab === 'complaint' ? 'bg-[#14532D] text-white' : 'bg-white text-slate-700 border border-[#DCE3DE] hover:bg-slate-50'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5 text-[#D4A72C]" />
            <span>Confidential Complaint</span>
          </button>

          <button
            type="button"
            onClick={() => { setActiveTab('track'); setErrorMsg(''); }}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              activeTab === 'track' ? 'bg-[#14532D] text-white' : 'bg-white text-slate-700 border border-[#DCE3DE] hover:bg-slate-50'
            }`}
          >
            <Search className="w-3.5 h-3.5 text-[#D4A72C]" />
            <span>Track Request / Complaint</span>
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-4">
          {errorMsg && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* TAB 1: COUNTY ANNOUNCEMENTS */}
          {activeTab === 'announcements' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-slate-600">
                  Official advisories, service schedules, public participation calls, and tender bulletins.
                </p>
                <select
                  value={annCategory}
                  onChange={e => setAnnCategory(e.target.value)}
                  className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-xs text-slate-700"
                >
                  <option value="all">All Notice Categories</option>
                  <option value="service_notice">Service Notice</option>
                  <option value="tender_notice">Tender Notice</option>
                  <option value="public_participation">Public Participation</option>
                  <option value="health_advisory">Health Advisory</option>
                  <option value="emergency_alert">Emergency Alert</option>
                  <option value="executive_statement">Executive Statement</option>
                </select>
              </div>

              {filteredAnnouncements.length === 0 ? (
                <div className="p-10 text-center border border-dashed border-[#DCE3DE] rounded-xl space-y-2">
                  <Megaphone className="w-8 h-8 text-slate-300 mx-auto" />
                  <p className="text-sm font-bold text-slate-800">No Published Announcements</p>
                  <p className="text-xs text-slate-500">Official county notices will appear here immediately upon publication.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {filteredAnnouncements.map(ann => (
                    <div key={ann.id} className="p-4 rounded-xl border border-[#DCE3DE] bg-white space-y-2.5 shadow-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-[10px] font-mono font-bold text-[#14532D] uppercase">
                            {ann.notice_code} · {ann.category.replace(/_/g, ' ')}
                          </div>
                          <h3 className="text-sm font-bold text-slate-900 mt-0.5">{ann.title}</h3>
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
                      <div className="flex items-center justify-between text-[11px] text-slate-500 pt-2 border-t border-slate-100 font-mono tabular-nums">
                        <span>{ann.docket_name || 'Countywide'} · {ann.sub_county}</span>
                        <span>Effective {ann.effective_date}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: SERVICE OR INFRASTRUCTURE REQUEST */}
          {activeTab === 'request' && (
            submittedRequestRef ? (
              <div className="p-8 text-center space-y-4 bg-emerald-50/50 rounded-xl border border-emerald-200">
                <CheckCircle2 className="w-10 h-10 text-[#14532D] mx-auto" />
                <div>
                  <h3 className="text-base font-bold text-slate-900">Service Request Submitted</h3>
                  <p className="text-xs text-slate-600 mt-1">Keep your tracking number to follow departmental action:</p>
                  <p className="text-lg font-bold tabular-nums text-[#14532D] mt-2">{submittedRequestRef}</p>
                </div>
                <div className="flex items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setTrackRef(submittedRequestRef);
                      setActiveTab('track');
                      handleTrack(undefined, submittedRequestRef);
                    }}
                    className="px-4 py-2 bg-[#14532D] text-white rounded-lg text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Track Status Now
                  </button>
                  <button
                    type="button"
                    onClick={() => setSubmittedRequestRef(null)}
                    className="px-4 py-2 bg-white border border-slate-200 text-slate-700 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Submit Another
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmitRequest} className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Request Category *</label>
                  <select
                    value={reqForm.service_category}
                    onChange={e => setReqForm({ ...reqForm, service_category: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-50"
                  >
                    <option value="Infrastructure Defect">Infrastructure Defect (Roads, Bridges, Water)</option>
                    <option value="Service Request">County Service Request</option>
                    <option value="Health & Sanitation">Health & Sanitation Issue</option>
                    <option value="Agricultural Support">Agricultural / Livestock Extension</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Responsible Docket *</label>
                  <select
                    value={reqForm.docket_id}
                    onChange={e => setReqForm({ ...reqForm, docket_id: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-50"
                  >
                    {dockets.map(d => (
                      <option key={d.id} value={d.id}>{d.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Sub-County *</label>
                  <select
                    value={reqForm.sub_county}
                    onChange={e => setReqForm({ ...reqForm, sub_county: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-50"
                  >
                    {SUB_COUNTIES.map(sc => (
                      <option key={sc} value={sc}>{sc}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Ward / Specific Location *</label>
                  <input
                    type="text"
                    required
                    value={reqForm.location_details}
                    onChange={e => setReqForm({ ...reqForm, location_details: e.target.value })}
                    placeholder="e.g. Kamariny Ward, near Kapsowar junction"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-50"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Subject / Summary *</label>
                  <input
                    type="text"
                    required
                    value={reqForm.subject}
                    onChange={e => setReqForm({ ...reqForm, subject: e.target.value })}
                    placeholder="Short descriptive title of the issue or service needed"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-50"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Detailed Description *</label>
                  <textarea
                    rows={3}
                    required
                    value={reqForm.description}
                    onChange={e => setReqForm({ ...reqForm, description: e.target.value })}
                    placeholder="Provide clear facts, urgency, and landmark details..."
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Urgency</label>
                  <select
                    value={reqForm.priority}
                    onChange={e => setReqForm({ ...reqForm, priority: e.target.value as any })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-50"
                  >
                    <option value="low">Low</option>
                    <option value="normal">Normal</option>
                    <option value="urgent">Urgent</option>
                    <option value="emergency">Emergency</option>
                  </select>
                </div>
                <div className="flex items-end pb-2">
                  <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={reqForm.is_anonymous}
                      onChange={e => setReqForm({ ...reqForm, is_anonymous: e.target.checked })}
                    />
                    <span>Submit Anonymously</span>
                  </label>
                </div>
                {!reqForm.is_anonymous && (
                  <>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Your Full Name</label>
                      <input
                        type="text"
                        value={reqForm.citizen_name}
                        onChange={e => setReqForm({ ...reqForm, citizen_name: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-50"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Phone / Email for Updates</label>
                      <input
                        type="text"
                        value={reqForm.citizen_phone}
                        onChange={e => setReqForm({ ...reqForm, citizen_phone: e.target.value })}
                        placeholder="+254 7..."
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-50"
                      />
                    </div>
                  </>
                )}
                <div className="md:col-span-2 flex justify-end pt-2">
                  <button
                    type="submit"
                    disabled={loading}
                    className="px-5 py-2.5 bg-[#14532D] hover:bg-[#0F3F22] text-white rounded-lg font-bold flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5 text-[#D4A72C]" />
                    <span>{loading ? 'Submitting...' : 'Submit Service Request'}</span>
                  </button>
                </div>
              </form>
            )
          )}

          {/* TAB 3: CONFIDENTIAL COMPLAINT */}
          {activeTab === 'complaint' && (
            submittedComplaintRef ? (
              <div className="p-8 text-center space-y-4 bg-emerald-50/50 rounded-xl border border-emerald-200">
                <ShieldCheck className="w-10 h-10 text-[#14532D] mx-auto" />
                <div>
                  <h3 className="text-base font-bold text-slate-900">Confidential Complaint Logged</h3>
                  <p className="text-xs text-slate-600 mt-1">
                    Your identity is protected. Track investigation progress with this privacy-safe reference:
                  </p>
                  <p className="text-lg font-bold tabular-nums text-[#14532D] mt-2">{submittedComplaintRef}</p>
                </div>
                <div className="flex items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setTrackRef(submittedComplaintRef);
                      setActiveTab('track');
                      handleTrack(undefined, submittedComplaintRef);
                    }}
                    className="px-4 py-2 bg-[#14532D] text-white rounded-lg text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Track Investigation Status
                  </button>
                  <button
                    type="button"
                    onClick={() => setSubmittedComplaintRef(null)}
                    className="px-4 py-2 bg-white border border-slate-200 text-slate-700 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Submit Another
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmitComplaint} className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Complaint Category *</label>
                  <select
                    value={cmpForm.category}
                    onChange={e => setCmpForm({ ...cmpForm, category: e.target.value as any })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-50"
                  >
                    <option value="service_delivery">Service Delivery Failure</option>
                    <option value="officer_conduct">Officer Conduct / Ethics</option>
                    <option value="infrastructure_delay">Project Delay / Stalled Works</option>
                    <option value="procurement_irregularity">Procurement Irregularity</option>
                    <option value="billing_revenue">Billing / Revenue Integrity</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Concerned Docket *</label>
                  <select
                    value={cmpForm.docket_id}
                    onChange={e => setCmpForm({ ...cmpForm, docket_id: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-50"
                  >
                    {dockets.map(d => (
                      <option key={d.id} value={d.id}>{d.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Sub-County *</label>
                  <select
                    value={cmpForm.sub_county}
                    onChange={e => setCmpForm({ ...cmpForm, sub_county: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-50"
                  >
                    {SUB_COUNTIES.map(sc => (
                      <option key={sc} value={sc}>{sc}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Severity</label>
                  <select
                    value={cmpForm.priority}
                    onChange={e => setCmpForm({ ...cmpForm, priority: e.target.value as any })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-50"
                  >
                    <option value="routine">Routine</option>
                    <option value="elevated">Elevated</option>
                    <option value="critical">Critical</option>
                  </select>
                </div>
                <div className="md:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Complaint Subject *</label>
                  <input
                    type="text"
                    required
                    value={cmpForm.subject}
                    onChange={e => setCmpForm({ ...cmpForm, subject: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-50"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Facts & Supporting Details *</label>
                  <textarea
                    rows={3}
                    required
                    value={cmpForm.allegation_details}
                    onChange={e => setCmpForm({ ...cmpForm, allegation_details: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-50"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-4 md:col-span-2">
                  <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={cmpForm.is_confidential}
                      onChange={e => setCmpForm({ ...cmpForm, is_confidential: e.target.checked })}
                    />
                    <span>Confidential / Protected Filing</span>
                  </label>
                  <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={cmpForm.is_anonymous}
                      onChange={e => setCmpForm({ ...cmpForm, is_anonymous: e.target.checked })}
                    />
                    <span>Submit Anonymously</span>
                  </label>
                </div>
                {!cmpForm.is_anonymous && (
                  <>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Complainant Name (Restricted)</label>
                      <input
                        type="text"
                        value={cmpForm.complainant_name}
                        onChange={e => setCmpForm({ ...cmpForm, complainant_name: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-50"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Contact Phone (Restricted)</label>
                      <input
                        type="text"
                        value={cmpForm.complainant_phone}
                        onChange={e => setCmpForm({ ...cmpForm, complainant_phone: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-50"
                      />
                    </div>
                  </>
                )}
                <div className="md:col-span-2 flex justify-end pt-2">
                  <button
                    type="submit"
                    disabled={loading}
                    className="px-5 py-2.5 bg-[#14532D] hover:bg-[#0F3F22] text-white rounded-lg font-bold flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-[#D4A72C]" />
                    <span>{loading ? 'Recording...' : 'File Confidential Complaint'}</span>
                  </button>
                </div>
              </form>
            )
          )}

          {/* TAB 4: UNIFIED PRIVACY-SAFE TRACKING */}
          {activeTab === 'track' && (
            <div className="space-y-4">
              <form onSubmit={e => handleTrack(e)} className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={trackRef}
                  onChange={e => setTrackRef(e.target.value)}
                  placeholder="Enter reference (e.g. EMC-CR-2026-... or EMC-CMP-2026-...)"
                  className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono uppercase"
                />
                <button
                  type="submit"
                  disabled={loading || !trackRef.trim()}
                  className="px-4 py-2 bg-[#14532D] hover:bg-[#0F3F22] text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  <Search className="w-3.5 h-3.5 text-[#D4A72C]" />
                  <span>Track Reference</span>
                </button>
              </form>

              {trackedComplaint && (
                <div className="p-4 rounded-xl border border-[#DCE3DE] bg-white space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                    <div>
                      <span className="text-xs font-mono font-bold text-[#14532D]">{trackedComplaint.complaint_number}</span>
                      <h4 className="text-sm font-bold text-slate-900 mt-0.5">{trackedComplaint.subject}</h4>
                      <p className="text-[11px] text-slate-500">
                        {trackedComplaint.docket_name || 'County Docket'} · {trackedComplaint.sub_county}
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-mono font-bold uppercase">
                      {trackedComplaint.investigation_status?.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <div className="p-2.5 rounded bg-slate-50 border border-slate-200 text-[11px] text-slate-600 flex items-center gap-2">
                    <Lock className="w-3.5 h-3.5 text-[#14532D] shrink-0" />
                    <span>Complainant identity and internal investigation notes are strictly masked for privacy protection.</span>
                  </div>
                  {trackedComplaint.remedial_action_taken && (
                    <p className="text-xs text-slate-700">
                      <strong>Remedial Action:</strong> {trackedComplaint.remedial_action_taken}
                    </p>
                  )}
                  {trackedComplaint.resolution_outcome && (
                    <p className="text-xs text-slate-700">
                      <strong>Resolution Outcome:</strong> {trackedComplaint.resolution_outcome}
                    </p>
                  )}
                </div>
              )}

              {trackedRequest?.request && (
                <div className="p-4 rounded-xl border border-[#DCE3DE] bg-white space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                    <div>
                      <span className="text-xs font-mono font-bold text-[#14532D]">{trackedRequest.request.tracking_number}</span>
                      <h4 className="text-sm font-bold text-slate-900 mt-0.5">{trackedRequest.request.subject}</h4>
                      <p className="text-[11px] text-slate-500">
                        {trackedRequest.request.docket_name || trackedRequest.request.docket_id} · {trackedRequest.request.sub_county}
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-mono font-bold uppercase">
                      {trackedRequest.request.status}
                    </span>
                  </div>
                  <p className="text-xs text-slate-700">{trackedRequest.request.description}</p>
                  {(trackedRequest.request.status === 'resolved' || trackedRequest.request.status === 'closed') && !ratingSaved && !trackedRequest.request.satisfaction_rating && (
                    <form onSubmit={handleRateService} className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-2">
                      <span className="text-xs font-bold text-slate-800 block">Rate Service Delivery</span>
                      <div className="flex items-center gap-1.5">
                        {[1, 2, 3, 4, 5].map(n => (
                          <button key={n} type="button" onClick={() => setRating(n)} className="cursor-pointer">
                            <Star className={`w-4 h-4 ${n <= rating ? 'fill-amber-500 text-amber-500' : 'text-slate-300'}`} />
                          </button>
                        ))}
                      </div>
                      <input
                        type="text"
                        value={feedbackComment}
                        onChange={e => setFeedbackComment(e.target.value)}
                        placeholder="Optional feedback comments..."
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded text-xs"
                      />
                      <button type="submit" className="px-3 py-1.5 bg-[#14532D] text-white rounded text-xs font-bold cursor-pointer">
                        Submit Rating
                      </button>
                    </form>
                  )}
                  {ratingSaved && (
                    <p className="text-xs text-emerald-700 font-semibold">Thank you! Your service delivery rating has been recorded.</p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
