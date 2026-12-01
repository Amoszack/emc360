import React, { useState, useEffect, useMemo } from 'react';
import { api } from '../../lib/api';
import { useRealtime } from '../../context/RealtimeContext';
import type { CountyEvent } from '../../types';
import {
  Radio,
  AlertTriangle,
  ShieldAlert,
  CheckCircle2,
  FileText,
  RefreshCw,
  Search,
  Building2,
  Clock,
  ArrowRight,
  Filter,
  Wrench,
  Gavel,
  FolderGit2,
} from 'lucide-react';

interface LiveFeedProps {
  docketId?: string;
  onNavigate?: (section: string, params?: any) => void;
}

export const LiveFeed: React.FC<LiveFeedProps> = ({ docketId, onNavigate }) => {
  const { isConnected, lastEvent } = useRealtime();
  const [events, setEvents] = useState<CountyEvent[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [filterSeverity, setFilterSeverity] = useState<string>('all');
  const [filterType, setFilterType] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const fetchEvents = async () => {
    try {
      setLoading(true);
      const res = await api.getEvents({
        docketId: docketId && docketId !== 'all' ? docketId : undefined,
        severity: filterSeverity !== 'all' ? filterSeverity : undefined,
        eventType: filterType !== 'all' ? filterType : undefined,
        search: searchQuery.trim() || undefined,
        limit: 40,
      });
      setEvents(res.events);
    } catch (err) {
      console.error('Error fetching live events:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEvents();
  }, [docketId, filterSeverity, filterType]);

  // When a real-time event arrives via SSE, prepend if it matches the current filter
  useEffect(() => {
    if (lastEvent) {
      // Check if matches docket
      if (docketId && docketId !== 'all' && lastEvent.docket_id !== docketId) {
        return;
      }
      // Check severity
      if (filterSeverity !== 'all' && lastEvent.severity !== filterSeverity) {
        return;
      }
      // Avoid duplicate ID
      setEvents(prev => {
        if (prev.some(e => e.id === lastEvent.id)) return prev;
        return [lastEvent, ...prev.slice(0, 39)];
      });
    }
  }, [lastEvent, docketId, filterSeverity]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    fetchEvents();
  };

  const getEventIcon = (type: string, severity: string) => {
    if (severity === 'critical') return <ShieldAlert className="w-4 h-4 text-rose-600" />;
    if (severity === 'warning') return <AlertTriangle className="w-4 h-4 text-amber-600" />;
    if (type.includes('approved') || type.includes('completed'))
      return <CheckCircle2 className="w-4 h-4 text-emerald-600" />;
    if (type.includes('infrastructure')) return <Wrench className="w-4 h-4 text-orange-600" />;
    if (type.includes('executive') || type.includes('decision'))
      return <Gavel className="w-4 h-4 text-[#C5A059]" />;
    if (type.includes('inspection')) return <FileText className="w-4 h-4 text-blue-600" />;
    return <Radio className="w-4 h-4 text-[#0F2444]" />;
  };

  const handleRecordClick = (event: CountyEvent) => {
    if (!onNavigate) return;
    if (event.related_record_type === 'project' && event.related_record_id) {
      onNavigate('projects', { selectedId: event.related_record_id });
    } else if (event.related_record_type === 'inspection') {
      onNavigate('inspections');
    } else if (event.related_record_type === 'infrastructure_issue') {
      onNavigate('gis');
    } else if (event.related_record_type === 'executive_decision') {
      onNavigate('decisions');
    } else if (event.docket_id) {
      onNavigate('dockets');
    }
  };

  return (
    <div className="bg-white rounded-lg border border-slate-200 p-5 shadow-xs space-y-4">
      {/* Feed Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-100 gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-bold text-slate-900 tracking-tight">
              County Executive Live Operational Feed
            </h3>
            {isConnected ? (
              <span className="flex items-center gap-1.5 px-2 py-0.5 bg-emerald-50 text-emerald-700 text-[10px] font-mono font-bold rounded-full border border-emerald-200/60">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                STREAM ACTIVE
              </span>
            ) : (
              <span className="flex items-center gap-1.5 px-2 py-0.5 bg-slate-100 text-slate-500 text-[10px] font-mono rounded-full">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                POLLING SYNC
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Real-time server-sent events for project updates, inspections, directives, and infrastructure alerts
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
          <button
            onClick={fetchEvents}
            disabled={loading}
            title="Refresh Feed"
            className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Filter and Search Controls */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-2.5 text-xs">
        <form onSubmit={handleSearch} className="flex items-center gap-1.5 flex-1 max-w-sm">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
            <input
              type="text"
              placeholder="Search feed activities or officers..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full border border-slate-300 rounded pl-7 pr-2.5 py-1 text-xs focus:outline-hidden focus:border-[#0F2444]"
            />
          </div>
          <button type="submit" className="px-2.5 py-1 bg-slate-800 text-white rounded font-medium">
            Filter
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2">
          {/* Event Type Filter */}
          <select
            value={filterType}
            onChange={e => setFilterType(e.target.value)}
            className="border border-slate-300 rounded px-2 py-1 text-xs bg-white text-slate-700"
          >
            <option value="all">All Event Types</option>
            <option value="project_submitted_for_approval">Project Submissions</option>
            <option value="project_approved">Project Approvals</option>
            <option value="project_progress_reported">Progress Reports</option>
            <option value="inspection_submitted">Field Inspections</option>
            <option value="infrastructure_issue_reported">Infrastructure Issues</option>
            <option value="executive_action_assigned">Executive Actions</option>
          </select>

          {/* Severity Segmented Filter */}
          <div className="flex items-center bg-slate-100 rounded p-0.5 text-xs">
            {['all', 'info', 'warning', 'critical'].map(sev => (
              <button
                key={sev}
                onClick={() => setFilterSeverity(sev)}
                className={`px-2 py-0.5 rounded capitalize font-medium text-[11px] transition-colors ${
                  filterSeverity === sev
                    ? 'bg-white text-slate-900 shadow-xs font-bold'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {sev}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Feed Event Items */}
      <div>
        {loading ? (
          <div className="space-y-3 py-6">
            {[1, 2, 3].map(i => (
              <div key={i} className="animate-pulse flex items-start gap-3 p-3 rounded bg-slate-50">
                <div className="w-7 h-7 rounded-full bg-slate-200" />
                <div className="flex-1 space-y-1.5">
                  <div className="h-3 w-1/3 bg-slate-200 rounded" />
                  <div className="h-3 w-3/4 bg-slate-200 rounded" />
                </div>
              </div>
            ))}
          </div>
        ) : events.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-lg">
            No operational events recorded matching the current filter.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {events.map(event => (
              <div
                key={event.id}
                onClick={() => handleRecordClick(event)}
                className="py-3 px-2 rounded-md hover:bg-slate-50/80 transition-colors flex items-start gap-3 text-xs cursor-pointer group"
              >
                <div className="p-1.5 rounded-full bg-slate-100 group-hover:bg-white border border-slate-200 shrink-0 mt-0.5">
                  {getEventIcon(event.event_type, event.severity)}
                </div>

                <div className="flex-1 space-y-1">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-slate-900 leading-snug">
                        {event.summary}
                      </span>
                      {event.docket_abbreviation && (
                        <span className="px-1.5 py-0.2 bg-[#0F2444] text-[#C5A059] font-mono text-[9px] font-bold rounded">
                          {event.docket_abbreviation}
                        </span>
                      )}
                      <span
                        className={`text-[9px] font-mono font-bold uppercase px-1.5 py-0.2 rounded ${
                          event.severity === 'critical'
                            ? 'bg-rose-100 text-rose-800'
                            : event.severity === 'warning'
                            ? 'bg-amber-100 text-amber-800'
                            : event.severity === 'success'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {event.severity}
                      </span>
                    </div>

                    <span className="text-[10px] font-mono text-slate-400 shrink-0">
                      {event.timestamp}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-500 pt-0.5">
                    <span className="flex items-center gap-1">
                      <span>Action by:</span>
                      <strong className="text-slate-700">{event.acting_user_name}</strong>
                      <span className="text-slate-400">({event.acting_user_role})</span>
                    </span>

                    {event.related_record_id && (
                      <span className="text-[#0F2444] group-hover:text-[#C5A059] font-medium flex items-center gap-1 transition-colors">
                        <span>Inspect Record</span>
                        <ArrowRight className="w-3 h-3" />
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
