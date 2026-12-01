import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useRealtime } from '../../context/RealtimeContext';
import { api } from '../../lib/api';
import type { NotificationRule, NotificationPreference, UnifiedNotificationCentrePayload } from '../../types';
import {
  Bell,
  CheckCircle2,
  Check,
  SlidersHorizontal,
  RefreshCw,
  ExternalLink,
  Settings2,
  Layers,
  AlertTriangle,
  Megaphone,
  FileCheck2,
} from 'lucide-react';

interface NotificationsViewProps {
  onNavigate?: (section: string) => void;
}

export const NotificationsView: React.FC<NotificationsViewProps> = ({ onNavigate }) => {
  const { user, hasRole } = useAuth();
  const {
    notifications,
    unreadCount,
    loadingNotifications,
    fetchNotifications,
    markAsRead,
    markAllAsRead,
    isConnected,
  } = useRealtime();

  const [activeTab, setActiveTab] = useState<'action_hub' | 'inbox' | 'rules' | 'preferences'>('action_hub');
  const [unifiedData, setUnifiedData] = useState<UnifiedNotificationCentrePayload | null>(null);
  const [loadingUnified, setLoadingUnified] = useState(false);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [priorityFilter, setPriorityFilter] = useState<string>('all');

  // Rules state
  const [rules, setRules] = useState<NotificationRule[]>([]);
  const [loadingRules, setLoadingRules] = useState(false);

  // Preferences state
  const [preferences, setPreferences] = useState<NotificationPreference | null>(null);
  const [loadingPrefs, setLoadingPrefs] = useState(false);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  const loadUnifiedCentre = async () => {
    try {
      setLoadingUnified(true);
      const data = await api.getUnifiedNotificationCentre();
      setUnifiedData(data);
    } catch (err) {
      console.error('Error loading unified notification centre:', err);
    } finally {
      setLoadingUnified(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'action_hub') {
      loadUnifiedCentre();
    } else if (activeTab === 'rules') {
      loadRules();
    } else if (activeTab === 'preferences') {
      loadPreferences();
    }
  }, [activeTab]);

  const loadRules = async () => {
    try {
      setLoadingRules(true);
      const data = await api.getNotificationRules();
      setRules(data);
    } catch (err) {
      console.error('Error loading rules:', err);
    } finally {
      setLoadingRules(false);
    }
  };

  const loadPreferences = async () => {
    try {
      setLoadingPrefs(true);
      const data = await api.getNotificationPreferences();
      setPreferences(data);
    } catch (err) {
      console.error('Error loading preferences:', err);
    } finally {
      setLoadingPrefs(false);
    }
  };

  const handleToggleRule = async (ruleId: string) => {
    try {
      const res = await api.toggleNotificationRule(ruleId);
      setRules(prev =>
        prev.map(r => (r.id === ruleId ? { ...r, is_active: res.isActive } : r))
      );
    } catch (err) {
      console.error('Error toggling rule:', err);
    }
  };

  const handleSavePreferences = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!preferences) return;
    try {
      setSavingPrefs(true);
      setSaveSuccess(false);
      await api.updateNotificationPreferences({
        inAppEnabled: preferences.in_app_enabled === 1,
        emailEnabled: preferences.email_enabled === 1,
        smsEnabled: preferences.sms_enabled === 1,
        priorityThreshold: preferences.priority_threshold,
      });
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch (err) {
      console.error('Error saving preferences:', err);
    } finally {
      setSavingPrefs(false);
    }
  };

  const filteredNotifications = notifications.filter(n => {
    if (unreadOnly && n.is_read === 1) return false;
    if (priorityFilter !== 'all' && n.priority !== priorityFilter) return false;
    return true;
  });

  const canManageRules = hasRole('governor', 'deputy_governor', 'sys_admin');

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white rounded-lg border border-slate-200 p-6 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold text-[#C5A059] uppercase tracking-wider">
                County Operations Alerting
              </span>
              <span className="text-slate-300">·</span>
              <span className="text-xs text-slate-500 font-mono">
                {unreadCount} Unread Alert{unreadCount === 1 ? '' : 's'}
              </span>
              <span className="text-slate-300">·</span>
              <span className={`text-[10px] font-mono px-2 py-0.5 rounded font-bold ${
                isConnected ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
              }`}>
                {isConnected ? 'LIVE STREAM CONNECTED' : 'POLLING SYNC'}
              </span>
            </div>
            <h1 className="text-xl font-bold text-[#0F2444] tracking-tight mt-0.5">
              Notification Centre & Operational Alerts
            </h1>
            <p className="text-xs text-slate-500 mt-1 max-w-2xl leading-relaxed">
              Targeted, role-specific operational alerts dispatched automatically from the central event engine. Configurable recipient strategies enforce least-privilege routing.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => {
                fetchNotifications();
                if (activeTab === 'action_hub') loadUnifiedCentre();
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh</span>
            </button>
            {unreadCount > 0 && (
              <button
                onClick={() => markAllAsRead()}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#14532D] hover:bg-emerald-900 rounded transition-colors shadow-xs"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Mark All Read</span>
              </button>
            )}
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 mt-6 pt-1">
          <button
            onClick={() => setActiveTab('action_hub')}
            className={`flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border-b-2 transition-all whitespace-nowrap ${
              activeTab === 'action_hub'
                ? 'border-[#14532D] text-[#14532D]'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Central Action Hub ({unifiedData?.summary.totalActionableItems ?? 0})</span>
          </button>

          <button
            onClick={() => setActiveTab('inbox')}
            className={`flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border-b-2 transition-all whitespace-nowrap ${
              activeTab === 'inbox'
                ? 'border-[#14532D] text-[#14532D]'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Bell className="w-3.5 h-3.5" />
            <span>Alerts Inbox ({notifications.length})</span>
          </button>

          {canManageRules && (
            <button
              onClick={() => setActiveTab('rules')}
              className={`flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border-b-2 transition-all whitespace-nowrap ${
                activeTab === 'rules'
                  ? 'border-[#14532D] text-[#14532D]'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Automated Rules Engine</span>
            </button>
          )}

          <button
            onClick={() => setActiveTab('preferences')}
            className={`flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border-b-2 transition-all whitespace-nowrap ${
              activeTab === 'preferences'
                ? 'border-[#14532D] text-[#14532D]'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Settings2 className="w-3.5 h-3.5" />
            <span>Delivery Preferences</span>
          </button>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* TAB 0: CENTRAL ACTION HUB (UNIFIED APPROVALS, ALERTS & ANNOUNCEMENTS) */}
      {/* ===================================================================== */}
      {activeTab === 'action_hub' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-[#DCE3DE] rounded-xl p-4">
              <p className="text-[11px] font-bold text-[#52665A] uppercase">Pending Approvals</p>
              <p className="text-2xl font-bold text-[#14532D] mt-1 font-mono tabular-nums">
                {unifiedData?.summary.pendingApprovalsCount ?? 0}
              </p>
              <p className="text-[11px] text-[#52665A]">Documents &amp; IPCs awaiting action</p>
            </div>
            <div className="bg-white border border-[#DCE3DE] rounded-xl p-4">
              <p className="text-[11px] font-bold text-[#52665A] uppercase">Operational Alerts</p>
              <p className="text-2xl font-bold text-amber-700 mt-1 font-mono tabular-nums">
                {unifiedData?.summary.operationalAlertsCount ?? 0}
              </p>
              <p className="text-[11px] text-[#52665A]">Expiries, SLA breaches &amp; emergencies</p>
            </div>
            <div className="bg-white border border-[#DCE3DE] rounded-xl p-4">
              <p className="text-[11px] font-bold text-[#52665A] uppercase">Unread Stream Alerts</p>
              <p className="text-2xl font-bold text-[#14532D] mt-1 font-mono tabular-nums">
                {unifiedData?.summary.unreadNotificationsCount ?? 0}
              </p>
              <p className="text-[11px] text-[#52665A]">Role-scoped system notices</p>
            </div>
            <div className="bg-white border border-[#DCE3DE] rounded-xl p-4">
              <p className="text-[11px] font-bold text-[#52665A] uppercase">Executive Notices</p>
              <p className="text-2xl font-bold text-[#14532D] mt-1 font-mono tabular-nums">
                {unifiedData?.summary.announcementsCount ?? 0}
              </p>
              <p className="text-[11px] text-[#52665A]">Published county announcements</p>
            </div>
          </div>

          {loadingUnified ? (
            <div className="p-8 text-center text-xs text-slate-400 bg-white rounded-xl border border-slate-200">
              Aggregating county approvals, SLA alerts, and announcements...
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Pending Approvals */}
              <div className="bg-white border border-[#DCE3DE] rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-[#DCE3DE] bg-[#F3F5F4] flex items-center justify-between">
                  <h3 className="text-xs font-bold text-[#14532D] uppercase flex items-center gap-1.5">
                    <FileCheck2 className="w-4 h-4 text-[#D4A72C]" /> Pending Approvals ({unifiedData?.pendingApprovals.length ?? 0})
                  </h3>
                </div>
                {(!unifiedData || unifiedData.pendingApprovals.length === 0) ? (
                  <p className="p-6 text-xs text-[#52665A]">No pending approvals assigned to your role or docket.</p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {unifiedData.pendingApprovals.map(item => (
                      <div key={item.id} className="p-4 flex items-center justify-between gap-3 text-xs">
                        <div>
                          <div className="font-mono text-[10px] font-bold text-[#14532D] uppercase">
                            {item.ref} · {item.entityType} · {item.stage}
                          </div>
                          <div className="font-semibold text-[#24332B] mt-0.5">{item.title}</div>
                          <div className="text-[11px] text-[#52665A]">{item.docketName}</div>
                        </div>
                        {onNavigate && (
                          <button
                            onClick={() => onNavigate(item.targetView)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#F3F5F4] hover:bg-emerald-50 border border-[#DCE3DE] rounded text-[11px] font-semibold text-[#14532D] whitespace-nowrap shrink-0"
                          >
                            <span>Open</span>
                            <ExternalLink className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Operational Alerts */}
              <div className="bg-white border border-[#DCE3DE] rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-[#DCE3DE] bg-[#F3F5F4] flex items-center justify-between">
                  <h3 className="text-xs font-bold text-[#14532D] uppercase flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-amber-600" /> Operational &amp; SLA Alerts ({unifiedData?.operationalAlerts.length ?? 0})
                  </h3>
                </div>
                {(!unifiedData || unifiedData.operationalAlerts.length === 0) ? (
                  <p className="p-6 text-xs text-[#52665A]">No active contract expiry, emergency, KPI, or SLA breach alerts.</p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {unifiedData.operationalAlerts.map(alert => (
                      <div key={alert.id} className="p-4 flex items-center justify-between gap-3 text-xs">
                        <div>
                          <div className={`font-mono text-[10px] font-bold uppercase ${
                            alert.severity === 'critical' || alert.severity === 'high' ? 'text-rose-700' : 'text-amber-700'
                          }`}>
                            {alert.category.replace(/_/g, ' ')} · {alert.severity} · {alert.dueDate}
                          </div>
                          <div className="font-semibold text-[#24332B] mt-0.5">{alert.title}</div>
                          <div className="text-[11px] text-[#52665A]">{alert.detail}</div>
                        </div>
                        {onNavigate && (
                          <button
                            onClick={() => onNavigate(alert.targetView)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#F3F5F4] hover:bg-emerald-50 border border-[#DCE3DE] rounded text-[11px] font-semibold text-[#14532D] whitespace-nowrap shrink-0"
                          >
                            <span>Review</span>
                            <ExternalLink className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Executive & Public Announcements */}
              <div className="bg-white border border-[#DCE3DE] rounded-xl overflow-hidden lg:col-span-2">
                <div className="px-5 py-3.5 border-b border-[#DCE3DE] bg-[#F3F5F4] flex items-center justify-between">
                  <h3 className="text-xs font-bold text-[#14532D] uppercase flex items-center gap-1.5">
                    <Megaphone className="w-4 h-4 text-[#D4A72C]" /> County Announcements ({unifiedData?.announcements.length ?? 0})
                  </h3>
                </div>
                {(!unifiedData || unifiedData.announcements.length === 0) ? (
                  <p className="p-6 text-xs text-[#52665A]">No active published county announcements.</p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {unifiedData.announcements.map(ann => (
                      <div key={ann.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                        <div>
                          <div className="font-mono text-[10px] font-bold text-[#14532D] uppercase">
                            {ann.notice_code} · {ann.category.replace(/_/g, ' ')} · {ann.sub_county}
                          </div>
                          <div className="font-bold text-[#24332B] mt-0.5">{ann.title}</div>
                          <div className="text-[11px] text-[#52665A]">{ann.summary}</div>
                        </div>
                        <span className="font-mono text-[11px] text-slate-500 shrink-0">Effective {ann.effective_date}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 1: INBOX & OPERATIONAL ALERTS */}
      {/* ===================================================================== */}
      {activeTab === 'inbox' && (
        <div className="space-y-4">
          {/* Filter Bar */}
          <div className="bg-white rounded-lg border border-slate-200 p-3.5 shadow-xs flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-1.5 cursor-pointer font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={unreadOnly}
                  onChange={e => setUnreadOnly(e.target.checked)}
                  className="rounded text-[#0F2444]"
                />
                <span>Unread Only</span>
              </label>

              <span className="text-slate-200">|</span>

              <div className="flex items-center gap-1.5">
                <span className="text-slate-500">Priority:</span>
                <select
                  value={priorityFilter}
                  onChange={e => setPriorityFilter(e.target.value)}
                  className="border border-slate-300 rounded px-2 py-1 text-xs bg-white text-slate-800"
                >
                  <option value="all">All Priorities</option>
                  <option value="urgent">Urgent</option>
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
              </div>
            </div>

            <span className="text-slate-400 font-mono text-[11px]">
              Showing {filteredNotifications.length} of {notifications.length} alerts
            </span>
          </div>

          {/* Notifications List */}
          {loadingNotifications ? (
            <div className="p-8 text-center text-xs text-slate-400 bg-white rounded-lg border border-slate-200 animate-pulse">
              Retrieving operational notifications...
            </div>
          ) : filteredNotifications.length === 0 ? (
            <div className="p-12 text-center text-xs text-slate-400 bg-white rounded-lg border border-slate-200 space-y-2">
              <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
              <p className="font-semibold text-slate-700">All Caught Up</p>
              <p className="text-slate-400 max-w-sm mx-auto">
                No alerts pending for your authorized role. Real-time notifications will appear automatically when operational events occur.
              </p>
            </div>
          ) : (
            <div className="bg-white rounded-lg border border-slate-200 shadow-xs divide-y divide-slate-100 overflow-hidden">
              {filteredNotifications.map(n => {
                const isUrgent = n.priority === 'urgent';
                const isHigh = n.priority === 'high';

                return (
                  <div
                    key={n.id}
                    className={`p-4 transition-colors flex items-start gap-3.5 text-xs ${
                      n.is_read === 0
                        ? isUrgent
                          ? 'bg-rose-50/60 hover:bg-rose-50/80'
                          : 'bg-amber-50/40 hover:bg-amber-50/60'
                        : 'hover:bg-slate-50/60'
                    }`}
                  >
                    <div
                      className={`p-2 rounded-md shrink-0 mt-0.5 ${
                        isUrgent
                          ? 'bg-rose-100 text-rose-700'
                          : isHigh
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-slate-100 text-[#0F2444]'
                      }`}
                    >
                      <Bell className="w-4 h-4" />
                    </div>

                    <div className="flex-1 space-y-1">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                        <div className="flex items-center gap-2">
                          <h4 className={`text-xs font-bold ${n.is_read === 0 ? 'text-slate-900' : 'text-slate-700'}`}>
                            {n.title}
                          </h4>
                          <span
                            className={`px-1.5 py-0.2 rounded text-[9px] font-mono font-bold uppercase ${
                              isUrgent
                                ? 'bg-rose-200 text-rose-900'
                                : isHigh
                                ? 'bg-amber-200 text-amber-900'
                                : 'bg-slate-200 text-slate-700'
                            }`}
                          >
                            {n.priority}
                          </span>
                          {n.is_read === 0 && (
                            <span className="w-2 h-2 rounded-full bg-[#C5A059] shrink-0" />
                          )}
                        </div>
                        <span className="text-[11px] font-mono text-slate-400">
                          {n.created_at}
                        </span>
                      </div>

                      <p className="text-slate-600 leading-relaxed">{n.message}</p>

                      <div className="flex items-center justify-between pt-2">
                        {n.related_docket_id && (
                          <span className="text-[10px] font-mono text-slate-400">
                            Scope: {n.related_docket_id.toUpperCase()}
                          </span>
                        )}
                        <div className="flex items-center gap-3 ml-auto">
                          {n.is_read === 0 && (
                            <button
                              onClick={() => markAsRead(n.id)}
                              className="text-slate-500 hover:text-slate-900 font-semibold flex items-center gap-1"
                            >
                              <Check className="w-3 h-3" />
                              <span>Mark Read</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: AUTOMATED RULES ENGINE */}
      {/* ===================================================================== */}
      {activeTab === 'rules' && canManageRules && (
        <div className="bg-white rounded-lg border border-slate-200 p-5 shadow-xs space-y-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Configured Notification Rules Engine</h3>
            <p className="text-xs text-slate-500">
              Deterministic routing rules governing which ministerial cadres receive operational alerts upon event emission.
            </p>
          </div>

          {loadingRules ? (
            <div className="p-8 text-center text-xs text-slate-400">Loading rules...</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-3">Rule Name</th>
                    <th className="py-2.5 px-3">Trigger Event</th>
                    <th className="py-2.5 px-3">Recipient Strategy</th>
                    <th className="py-2.5 px-3">Priority</th>
                    <th className="py-2.5 px-3">Channels</th>
                    <th className="py-2.5 px-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rules.map(rule => (
                    <tr key={rule.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-900">{rule.rule_name}</div>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600">
                        {rule.event_type}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="font-semibold text-slate-800 capitalize">
                          {rule.recipient_strategy.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="uppercase text-[10px] font-bold font-mono px-1.5 py-0.5 bg-slate-100 rounded">
                          {rule.priority}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex gap-1">
                          {(rule.delivery_channels || []).map((ch: string, i: number) => (
                            <span key={i} className="text-[10px] px-1.5 py-0.5 bg-slate-100 rounded text-slate-600">
                              {ch}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <button
                          onClick={() => handleToggleRule(rule.id)}
                          className={`px-2.5 py-1 rounded text-[11px] font-semibold transition-colors ${
                            rule.is_active === 1
                              ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                              : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                          }`}
                        >
                          {rule.is_active === 1 ? 'Active' : 'Disabled'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: USER NOTIFICATION PREFERENCES */}
      {/* ===================================================================== */}
      {activeTab === 'preferences' && (
        <div className="bg-white rounded-lg border border-slate-200 p-6 shadow-xs w-full max-w-4xl space-y-5 text-xs">
          <div>
            <h3 className="text-sm font-bold text-slate-900">User Delivery Preferences</h3>
            <p className="text-xs text-slate-500">
              Customize how EMC 360 delivers operational dispatches to your account ({user?.email}).
            </p>
          </div>

          {saveSuccess && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded text-emerald-800 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Preferences saved successfully.</span>
            </div>
          )}

          {loadingPrefs || !preferences ? (
            <div className="p-8 text-center text-xs text-slate-400">Loading preferences...</div>
          ) : (
            <form onSubmit={handleSavePreferences} className="space-y-4">
              <div className="space-y-3 p-4 bg-slate-50 border border-slate-200 rounded-lg">
                <p className="font-bold text-slate-900">Active Delivery Channels</p>

                <label className="flex items-center justify-between p-2.5 bg-white border border-slate-200 rounded cursor-pointer">
                  <div>
                    <span className="font-semibold text-slate-800">In-App Operational Stream</span>
                    <p className="text-[11px] text-slate-500">Receive live push alerts and badge counters within the portal</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={preferences.in_app_enabled === 1}
                    onChange={e =>
                      setPreferences({
                        ...preferences,
                        in_app_enabled: e.target.checked ? 1 : 0,
                      })
                    }
                    className="rounded text-[#0F2444]"
                  />
                </label>

                <label className="flex items-center justify-between p-2.5 bg-white border border-slate-200 rounded cursor-pointer">
                  <div>
                    <span className="font-semibold text-slate-800">Email Digest Notifications</span>
                    <p className="text-[11px] text-slate-500">Dispatch critical directives and approval requests to official county email</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={preferences.email_enabled === 1}
                    onChange={e =>
                      setPreferences({
                        ...preferences,
                        email_enabled: e.target.checked ? 1 : 0,
                      })
                    }
                    className="rounded text-[#0F2444]"
                  />
                </label>
              </div>

              <div>
                <label className="block font-semibold text-slate-800 mb-1">
                  Minimum Alert Priority Threshold
                </label>
                <select
                  value={preferences.priority_threshold}
                  onChange={e =>
                    setPreferences({
                      ...preferences,
                      priority_threshold: e.target.value as any,
                    })
                  }
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs bg-white text-slate-800"
                >
                  <option value="low">All Alerts (Low, Medium, High, Urgent)</option>
                  <option value="medium">Medium and Above (Filtered routine updates)</option>
                  <option value="high">High and Urgent Only (Priority operations only)</option>
                  <option value="urgent">Urgent Only (Gubernatorial directives & emergencies)</option>
                </select>
                <p className="text-[11px] text-slate-500 mt-1">
                  Filters incoming notification alerts below your specified threshold.
                </p>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={savingPrefs}
                  className="px-4 py-2 bg-[#0F2444] text-white font-semibold rounded hover:bg-[#183B70] disabled:opacity-50"
                >
                  {savingPrefs ? 'Saving...' : 'Save Preferences'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
};
