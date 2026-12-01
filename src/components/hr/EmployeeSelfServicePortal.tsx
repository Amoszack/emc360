import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../lib/api';
import type { EmployeeSelfServiceProfileResponse, GeneralHrRequest } from '../../types';
import {
  User,
  Calendar,
  FileText,
  Clock,
  CheckCircle2,
  XCircle,
  AlertCircle,
  PlusCircle,
  Briefcase,
  Building2,
  MapPin,
  Send,
  RefreshCw,
  Award,
  ChevronRight,
  ShieldCheck,
  FileCheck
} from 'lucide-react';

export const EmployeeSelfServicePortal: React.FC = () => {
  const { user } = useAuth();
  const [profile, setProfile] = useState<EmployeeSelfServiceProfileResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Active view tab: 'overview' | 'leaves' | 'requests'
  const [activeTab, setActiveTab] = useState<'overview' | 'leaves' | 'requests'>('overview');

  // Leave Application Modal
  const [showLeaveModal, setShowLeaveModal] = useState(false);
  const [leaveType, setLeaveType] = useState('annual');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [leaveReason, setLeaveReason] = useState('');
  const [handoverName, setHandoverName] = useState('');
  const [isSubmittingLeave, setIsSubmittingLeave] = useState(false);

  // General HR Request Modal
  const [showRequestModal, setShowRequestModal] = useState(false);
  const [requestType, setRequestType] = useState('employment_letter');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [urgency, setUrgency] = useState<'low' | 'normal' | 'high' | 'urgent'>('normal');
  const [attachmentUrl, setAttachmentUrl] = useState('');
  const [isSubmittingRequest, setIsSubmittingRequest] = useState(false);

  const fetchProfile = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await api.getSelfServiceProfile();
      setProfile(res);
    } catch (err: any) {
      console.error('Error loading employee self service profile:', err);
      setError(err.message || 'Failed to load employee self-service profile.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProfile();
  }, []);

  const handleApplyLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!startDate || !endDate || !leaveReason) {
      setError('Please provide start date, end date, and reason for leave.');
      return;
    }

    if (new Date(startDate) > new Date(endDate)) {
      setError('Start date cannot be after end date.');
      return;
    }

    try {
      setIsSubmittingLeave(true);
      setError(null);
      await api.submitSelfServiceLeave({
        leave_type: leaveType,
        start_date: startDate,
        end_date: endDate,
        reason: leaveReason,
        handover_to_staff_name: handoverName || undefined,
      });

      setSuccessMsg('Leave application successfully submitted for administrative review.');
      setShowLeaveModal(false);
      setStartDate('');
      setEndDate('');
      setLeaveReason('');
      setHandoverName('');
      await fetchProfile();
    } catch (err: any) {
      setError(err.message || 'Failed to submit leave application.');
    } finally {
      setIsSubmittingLeave(false);
    }
  };

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject || !description) {
      setError('Please provide request subject and detailed explanation.');
      return;
    }

    try {
      setIsSubmittingRequest(true);
      setError(null);
      await api.submitSelfServiceGeneralRequest({
        request_type: requestType,
        subject,
        description,
        urgency,
        attachment_url: attachmentUrl || undefined,
      });

      setSuccessMsg('HR service request successfully dispatched to the Directorate of Human Resources.');
      setShowRequestModal(false);
      setSubject('');
      setDescription('');
      setAttachmentUrl('');
      await fetchProfile();
    } catch (err: any) {
      setError(err.message || 'Failed to submit HR service request.');
    } finally {
      setIsSubmittingRequest(false);
    }
  };

  if (loading && !profile) {
    return (
      <div className="flex flex-col items-center justify-center p-12 text-[#24332B]">
        <RefreshCw className="w-8 h-8 text-[#052E16] animate-spin mb-4" />
        <p className="text-sm font-semibold">Loading Employee Self-Service Workspace...</p>
        <p className="text-xs text-slate-500">Retrieving official county employment records</p>
      </div>
    );
  }

  const staff = profile?.staff;
  const leaveSummary = profile?.leaveSummary;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-[#052E16] text-white p-6 rounded-xl shadow-sm border border-[#14532D] flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded text-[11px] font-mono uppercase tracking-wider bg-[#D4A72C]/20 text-[#D4A72C] border border-[#D4A72C]/40">
              Staff Portal • Self-Service
            </span>
            <span className="text-xs text-emerald-200 font-mono">
              EMC 360 Public Service Management
            </span>
          </div>
          <h1 className="text-2xl font-bold text-white tracking-tight">
            Employee Self-Service Portal
          </h1>
          <p className="text-sm text-emerald-100/90 mt-1">
            Personal employment record, electronic leave applications, and official HR requests for Elgeyo-Marakwet County Government staff.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => { setShowLeaveModal(true); setError(null); }}
            className="px-4 py-2.5 bg-[#D4A72C] hover:bg-[#b88f24] text-[#052E16] font-semibold text-xs rounded-lg transition-colors shadow flex items-center gap-2"
          >
            <Calendar className="w-4 h-4" />
            Apply for Leave
          </button>
          <button
            onClick={() => { setShowRequestModal(true); setError(null); }}
            className="px-4 py-2.5 bg-white/10 hover:bg-white/20 text-white font-semibold text-xs rounded-lg transition-colors border border-white/20 flex items-center gap-2"
          >
            <Send className="w-4 h-4" />
            New HR Request
          </button>
        </div>
      </div>

      {/* Notifications / Alerts */}
      {error && (
        <div className="bg-red-50 border-l-4 border-red-500 p-4 rounded-r-lg flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-600 mt-0.5 shrink-0" />
          <div className="flex-1">
            <h4 className="text-sm font-semibold text-red-800">Operational Notice</h4>
            <p className="text-xs text-red-700 mt-0.5">{error}</p>
          </div>
          <button onClick={() => setError(null)} className="text-red-500 hover:text-red-700 text-xs">Dismiss</button>
        </div>
      )}

      {successMsg && (
        <div className="bg-emerald-50 border-l-4 border-emerald-500 p-4 rounded-r-lg flex items-start gap-3">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 mt-0.5 shrink-0" />
          <div className="flex-1">
            <h4 className="text-sm font-semibold text-emerald-800">Submission Confirmed</h4>
            <p className="text-xs text-emerald-700 mt-0.5">{successMsg}</p>
          </div>
          <button onClick={() => setSuccessMsg(null)} className="text-emerald-500 hover:text-emerald-700 text-xs">Dismiss</button>
        </div>
      )}

      {/* Profile Overview Card */}
      {staff && (
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm grid grid-cols-1 md:grid-cols-4 gap-6">
          <div className="flex items-center gap-4 md:col-span-1 border-b md:border-b-0 md:border-r border-slate-100 pb-4 md:pb-0 pr-0 md:pr-4">
            <div className="w-14 h-14 rounded-full bg-emerald-100 text-[#052E16] flex items-center justify-center font-bold text-xl border-2 border-emerald-300">
              {staff.full_name?.split(' ').map((n: string) => n[0]).join('').substring(0, 2) || 'EM'}
            </div>
            <div>
              <h2 className="text-base font-bold text-[#24332B]">{staff.full_name}</h2>
              <p className="text-xs text-slate-500 font-mono mt-0.5">{staff.staff_number || user?.national_id_or_payroll}</p>
              <span className="inline-block mt-1 px-2 py-0.5 text-[10px] font-semibold rounded bg-emerald-100 text-emerald-800 uppercase">
                {staff.job_group || 'Permanent Staff'}
              </span>
            </div>
          </div>

          <div className="space-y-1.5 md:col-span-1 text-xs">
            <div className="flex items-center gap-1.5 text-slate-500 font-medium">
              <Briefcase className="w-3.5 h-3.5 text-slate-400" />
              <span>Job Title / Designation</span>
            </div>
            <p className="font-semibold text-slate-800">{staff.job_title}</p>
            <div className="flex items-center gap-1.5 text-slate-500 font-medium pt-1">
              <Building2 className="w-3.5 h-3.5 text-slate-400" />
              <span>Assigned County Docket</span>
            </div>
            <p className="font-semibold text-slate-800">{staff.docket_name || 'County Executive Directorate'}</p>
          </div>

          <div className="space-y-1.5 md:col-span-1 text-xs">
            <div className="flex items-center gap-1.5 text-slate-500 font-medium">
              <MapPin className="w-3.5 h-3.5 text-slate-400" />
              <span>Duty Station & Location</span>
            </div>
            <p className="font-semibold text-slate-800">{staff.duty_station} ({staff.sub_county || 'Headquarters'})</p>
            <div className="flex items-center gap-1.5 text-slate-500 font-medium pt-1">
              <Clock className="w-3.5 h-3.5 text-slate-400" />
              <span>Terms of Engagement</span>
            </div>
            <p className="font-semibold text-slate-800 capitalize">
              {staff.employment_type?.replace(/_/g, ' ') || 'Permanent & Pensionable'}
            </p>
          </div>

          <div className="space-y-1.5 md:col-span-1 text-xs bg-slate-50 p-3 rounded-lg border border-slate-100">
            <div className="flex items-center justify-between text-slate-500">
              <span>Annual Leave Entitlement</span>
              <span className="font-bold text-slate-800">{leaveSummary?.annualEntitlement || 30} Days</span>
            </div>
            <div className="flex items-center justify-between text-slate-500">
              <span>Days Utilized this Year</span>
              <span className="font-semibold text-amber-600">{leaveSummary?.daysUsed || 0} Days</span>
            </div>
            <div className="border-t border-slate-200 pt-1.5 flex items-center justify-between">
              <span className="font-bold text-[#052E16]">Available Balance</span>
              <span className="font-bold text-lg text-emerald-600">{leaveSummary?.leaveBalance || 30} Days</span>
            </div>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex border-b border-slate-200 gap-2">
        <button
          onClick={() => setActiveTab('overview')}
          className={`px-4 py-2 text-xs font-semibold border-b-2 transition-colors ${
            activeTab === 'overview'
              ? 'border-[#052E16] text-[#052E16]'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Overview & Recent Actions
        </button>
        <button
          onClick={() => setActiveTab('leaves')}
          className={`px-4 py-2 text-xs font-semibold border-b-2 transition-colors ${
            activeTab === 'leaves'
              ? 'border-[#052E16] text-[#052E16]'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          My Leave History ({profile?.leaves?.length || 0})
        </button>
        <button
          onClick={() => setActiveTab('requests')}
          className={`px-4 py-2 text-xs font-semibold border-b-2 transition-colors ${
            activeTab === 'requests'
              ? 'border-[#052E16] text-[#052E16]'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Official HR Requests ({profile?.generalRequests?.length || 0})
        </button>
      </div>

      {/* Tab 1: Overview */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Recent Leave Requests */}
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                <Calendar className="w-4 h-4 text-emerald-600" />
                Recent Leave Applications
              </h3>
              <button
                onClick={() => setActiveTab('leaves')}
                className="text-xs text-emerald-700 hover:text-emerald-900 font-semibold flex items-center gap-1"
              >
                View All <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {profile?.leaves && profile.leaves.length > 0 ? (
              <div className="space-y-3">
                {profile.leaves.slice(0, 3).map((l: any) => (
                  <div key={l.id} className="p-3 bg-slate-50 rounded-lg border border-slate-100 flex items-start justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-xs text-slate-800 capitalize">
                          {l.leave_type} Leave
                        </span>
                        <span className={`text-[10px] font-semibold px-2 py-0.5 rounded capitalize ${
                          l.status === 'hr_approved' || l.status === 'completed'
                            ? 'bg-emerald-100 text-emerald-800'
                            : l.status === 'rejected'
                            ? 'bg-red-100 text-red-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}>
                          {l.status.replace(/_/g, ' ')}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1">
                        {l.start_date} to {l.end_date} • {l.days_requested} working days
                      </p>
                      {l.remarks && (
                        <p className="text-[11px] text-slate-600 mt-1 bg-white p-1.5 rounded border border-slate-100">
                          <span className="font-semibold">Reviewer:</span> {l.remarks}
                        </p>
                      )}
                    </div>
                    <span className="text-[10px] text-slate-400 font-mono">
                      {new Date(l.created_at).toLocaleDateString()}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-8 text-slate-400">
                <Calendar className="w-8 h-8 mx-auto mb-2 opacity-50" />
                <p className="text-xs">No leave applications recorded for this financial year.</p>
                <button
                  onClick={() => setShowLeaveModal(true)}
                  className="mt-2 text-xs font-semibold text-emerald-700 hover:underline"
                >
                  Submit first leave application
                </button>
              </div>
            )}
          </div>

          {/* Recent General HR Requests */}
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                <FileCheck className="w-4 h-4 text-emerald-600" />
                Recent Official HR Requests
              </h3>
              <button
                onClick={() => setActiveTab('requests')}
                className="text-xs text-emerald-700 hover:text-emerald-900 font-semibold flex items-center gap-1"
              >
                View All <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {profile?.generalRequests && profile.generalRequests.length > 0 ? (
              <div className="space-y-3">
                {profile.generalRequests.slice(0, 3).map((r: GeneralHrRequest) => (
                  <div key={r.id} className="p-3 bg-slate-50 rounded-lg border border-slate-100 flex items-start justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-xs text-slate-800">
                          {r.subject}
                        </span>
                        <span className={`text-[10px] font-semibold px-2 py-0.5 rounded capitalize ${
                          r.status === 'approved' || r.status === 'completed'
                            ? 'bg-emerald-100 text-emerald-800'
                            : r.status === 'rejected'
                            ? 'bg-red-100 text-red-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}>
                          {r.status.replace(/_/g, ' ')}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1 capitalize">
                        Type: {r.request_type.replace(/_/g, ' ')} • Ref: {r.request_number}
                      </p>
                      {r.remarks && (
                        <p className="text-[11px] text-slate-600 mt-1 bg-white p-1.5 rounded border border-slate-100">
                          <span className="font-semibold">HR Response:</span> {r.remarks}
                        </p>
                      )}
                    </div>
                    <span className="text-[10px] text-slate-400 font-mono">
                      {new Date(r.created_at).toLocaleDateString()}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-8 text-slate-400">
                <FileText className="w-8 h-8 mx-auto mb-2 opacity-50" />
                <p className="text-xs">No HR service requests recorded.</p>
                <button
                  onClick={() => setShowRequestModal(true)}
                  className="mt-2 text-xs font-semibold text-emerald-700 hover:underline"
                >
                  Create new HR service inquiry
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 2: Leaves */}
      {activeTab === 'leaves' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex justify-between items-center bg-slate-50">
            <div>
              <h3 className="text-sm font-bold text-slate-800">My Leave Applications & Audit Log</h3>
              <p className="text-xs text-slate-500">Full record of statutory and operational leave requests</p>
            </div>
            <button
              onClick={() => setShowLeaveModal(true)}
              className="px-3 py-1.5 bg-[#052E16] text-white rounded-lg text-xs font-semibold hover:bg-emerald-950 transition-colors flex items-center gap-1.5"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              Apply for Leave
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 text-slate-600 font-semibold border-b border-slate-200">
                  <th className="py-2.5 px-4">Application Ref</th>
                  <th className="py-2.5 px-4">Leave Type</th>
                  <th className="py-2.5 px-4">Start Date</th>
                  <th className="py-2.5 px-4">End Date</th>
                  <th className="py-2.5 px-4">Days</th>
                  <th className="py-2.5 px-4">Handover Officer</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4">Submitted</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {profile?.leaves && profile.leaves.length > 0 ? (
                  profile.leaves.map((l: any) => (
                    <tr key={l.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-mono font-medium text-slate-800">{l.application_number}</td>
                      <td className="py-3 px-4 capitalize font-semibold text-slate-700">{l.leave_type}</td>
                      <td className="py-3 px-4 text-slate-600">{l.start_date}</td>
                      <td className="py-3 px-4 text-slate-600">{l.end_date}</td>
                      <td className="py-3 px-4 font-semibold text-slate-800">{l.days_requested}</td>
                      <td className="py-3 px-4 text-slate-600">{l.handover_to_staff_name || '—'}</td>
                      <td className="py-3 px-4">
                        <span className={`text-[10px] font-semibold px-2 py-0.5 rounded capitalize ${
                          l.status === 'hr_approved' || l.status === 'completed'
                            ? 'bg-emerald-100 text-emerald-800'
                            : l.status === 'rejected'
                            ? 'bg-red-100 text-red-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}>
                          {l.status.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-400 font-mono">
                        {new Date(l.created_at).toLocaleDateString()}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-slate-400">
                      No leave applications found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 3: Requests */}
      {activeTab === 'requests' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex justify-between items-center bg-slate-50">
            <div>
              <h3 className="text-sm font-bold text-slate-800">My General HR Requests</h3>
              <p className="text-xs text-slate-500">Track official administrative letters, record adjustments, and inquiries</p>
            </div>
            <button
              onClick={() => setShowRequestModal(true)}
              className="px-3 py-1.5 bg-[#052E16] text-white rounded-lg text-xs font-semibold hover:bg-emerald-950 transition-colors flex items-center gap-1.5"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              New HR Request
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 text-slate-600 font-semibold border-b border-slate-200">
                  <th className="py-2.5 px-4">Tracking Number</th>
                  <th className="py-2.5 px-4">Service Category</th>
                  <th className="py-2.5 px-4">Subject</th>
                  <th className="py-2.5 px-4">Urgency</th>
                  <th className="py-2.5 px-4">Reviewer</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4">Date Filed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {profile?.generalRequests && profile.generalRequests.length > 0 ? (
                  profile.generalRequests.map((r: GeneralHrRequest) => (
                    <tr key={r.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-mono font-medium text-slate-800">{r.request_number}</td>
                      <td className="py-3 px-4 capitalize text-slate-700">{r.request_type.replace(/_/g, ' ')}</td>
                      <td className="py-3 px-4 font-semibold text-slate-800 max-w-xs truncate">{r.subject}</td>
                      <td className="py-3 px-4">
                        <span className={`text-[10px] font-semibold px-2 py-0.5 rounded capitalize ${
                          r.urgency === 'urgent'
                            ? 'bg-red-100 text-red-800'
                            : r.urgency === 'high'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-slate-100 text-slate-700'
                        }`}>
                          {r.urgency}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-600">{r.reviewer_name || 'HR Directorate'}</td>
                      <td className="py-3 px-4">
                        <span className={`text-[10px] font-semibold px-2 py-0.5 rounded capitalize ${
                          r.status === 'approved' || r.status === 'completed'
                            ? 'bg-emerald-100 text-emerald-800'
                            : r.status === 'rejected'
                            ? 'bg-red-100 text-red-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}>
                          {r.status.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-400 font-mono">
                        {new Date(r.created_at).toLocaleDateString()}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400">
                      No HR requests recorded.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Leave Modal */}
      {showLeaveModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
                <Calendar className="w-5 h-5 text-emerald-600" />
                Apply for Official Leave
              </h3>
              <button
                onClick={() => setShowLeaveModal(false)}
                className="text-slate-400 hover:text-slate-600 text-xs"
              >
                Cancel
              </button>
            </div>

            <form onSubmit={handleApplyLeave} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-600 font-medium mb-1">Leave Category</label>
                <select
                  value={leaveType}
                  onChange={(e) => setLeaveType(e.target.value)}
                  className="w-full p-2 border border-slate-300 rounded-lg text-xs"
                >
                  <option value="annual">Annual Leave (Regular Entitlement)</option>
                  <option value="sick">Sick Leave (Medical Certificate Required)</option>
                  <option value="compassionate">Compassionate Leave</option>
                  <option value="maternity">Maternity Leave</option>
                  <option value="paternity">Paternity Leave</option>
                  <option value="study">Study / Professional Development Leave</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 font-medium mb-1">Start Date</label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    required
                    className="w-full p-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-medium mb-1">End Date</label>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    required
                    className="w-full p-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-600 font-medium mb-1">Handover Officer Name (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Kipkoech Tanui"
                  value={handoverName}
                  onChange={(e) => setHandoverName(e.target.value)}
                  className="w-full p-2 border border-slate-300 rounded-lg text-xs"
                />
              </div>

              <div>
                <label className="block text-slate-600 font-medium mb-1">Reason / Purpose</label>
                <textarea
                  rows={3}
                  placeholder="Provide context or explanation for your leave application..."
                  value={leaveReason}
                  onChange={(e) => setLeaveReason(e.target.value)}
                  required
                  className="w-full p-2 border border-slate-300 rounded-lg text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowLeaveModal(false)}
                  className="px-3 py-2 border border-slate-300 rounded-lg text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingLeave}
                  className="px-4 py-2 bg-[#052E16] text-white rounded-lg font-semibold hover:bg-emerald-950 transition-colors disabled:opacity-50"
                >
                  {isSubmittingLeave ? 'Submitting...' : 'Submit Application'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* General HR Request Modal */}
      {showRequestModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
                <FileText className="w-5 h-5 text-emerald-600" />
                New Official HR Service Request
              </h3>
              <button
                onClick={() => setShowRequestModal(false)}
                className="text-slate-400 hover:text-slate-600 text-xs"
              >
                Cancel
              </button>
            </div>

            <form onSubmit={handleSubmitRequest} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-600 font-medium mb-1">Service Category</label>
                <select
                  value={requestType}
                  onChange={(e) => setRequestType(e.target.value)}
                  className="w-full p-2 border border-slate-300 rounded-lg text-xs"
                >
                  <option value="employment_letter">Certificate of Service / Employment Letter</option>
                  <option value="records_update">Personal Records Update (Next of Kin, Address, Bank)</option>
                  <option value="job_description_review">Job Description Review & Alignment</option>
                  <option value="salary_advancement_query">Salary Increment / Scale Advancement Query</option>
                  <option value="transfer_request">Inter-Departmental / Sub-County Transfer Request</option>
                  <option value="training_sponsorship">Training & Professional Certification Sponsorship</option>
                  <option value="other">Other Official Administrative Request</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-600 font-medium mb-1">Subject</label>
                <input
                  type="text"
                  placeholder="e.g. Request for Official Bank Introduction Letter"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  required
                  className="w-full p-2 border border-slate-300 rounded-lg text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 font-medium mb-1">Urgency</label>
                  <select
                    value={urgency}
                    onChange={(e: any) => setUrgency(e.target.value)}
                    className="w-full p-2 border border-slate-300 rounded-lg text-xs"
                  >
                    <option value="low">Low Priority</option>
                    <option value="normal">Standard (Normal)</option>
                    <option value="high">High Priority</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-600 font-medium mb-1">Supporting URL (Optional)</label>
                  <input
                    type="url"
                    placeholder="https://..."
                    value={attachmentUrl}
                    onChange={(e) => setAttachmentUrl(e.target.value)}
                    className="w-full p-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-600 font-medium mb-1">Detailed Explanation</label>
                <textarea
                  rows={4}
                  placeholder="Provide full particulars, justification, and any specific deadlines..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  required
                  className="w-full p-2 border border-slate-300 rounded-lg text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowRequestModal(false)}
                  className="px-3 py-2 border border-slate-300 rounded-lg text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingRequest}
                  className="px-4 py-2 bg-[#052E16] text-white rounded-lg font-semibold hover:bg-emerald-950 transition-colors disabled:opacity-50"
                >
                  {isSubmittingRequest ? 'Dispatching...' : 'Dispatch Request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
