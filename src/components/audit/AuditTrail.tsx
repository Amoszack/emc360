import React, { useState, useEffect } from 'react';
import { api } from '../../lib/api';
import type { AuditLog } from '../../types';
import { ScrollText, ShieldCheck, RefreshCw, Filter, Search } from 'lucide-react';

export const AuditTrail: React.FC = () => {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionFilter, setActionFilter] = useState('');
  const [resourceFilter, setResourceFilter] = useState('all');

  const fetchLogs = async () => {
    try {
      setLoading(true);
      const res = await api.getAuditLogs({
        action: actionFilter || undefined,
        resourceType: resourceFilter !== 'all' ? resourceFilter : undefined,
        limit: 100,
      });
      setLogs(res.logs);
    } catch (err) {
      console.error('Error fetching audit logs:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, [resourceFilter]);

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-lg border border-slate-200 p-5 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold text-[#C5A059] uppercase tracking-wider">
                Compliance & Integrity
              </span>
              <span className="text-slate-300">·</span>
              <span className="text-xs text-slate-500 font-mono">Immutable Security Trail</span>
            </div>
            <h1 className="text-xl font-bold text-[#0F2444] tracking-tight mt-0.5">
              System Audit Trail
            </h1>
            <p className="text-xs text-slate-500 mt-1 max-w-2xl leading-relaxed">
              Cryptographically signed chronological record of privileged logins, project approvals, docket activations, budget vouchers, and administrative modifications.
            </p>
          </div>

          <button
            onClick={fetchLogs}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded border border-slate-300 transition-colors self-start md:self-auto shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh Audit Logs</span>
          </button>
        </div>

        {/* Filter bar */}
        <div className="mt-4 pt-3 border-t border-slate-100 flex items-center gap-3 text-xs">
          <select
            value={resourceFilter}
            onChange={e => setResourceFilter(e.target.value)}
            className="border border-slate-200 rounded px-2.5 py-1.5 text-xs bg-slate-50"
          >
            <option value="all">All Resources</option>
            <option value="PROJECT">Projects</option>
            <option value="DOCKET">Dockets</option>
            <option value="BUDGET">Budgets & Expenditures</option>
            <option value="EXECUTIVE_DECISION">Executive Decisions</option>
            <option value="AUTH">Authentication Events</option>
            <option value="USER">User Provisioning</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="p-8 text-center text-xs text-slate-500 animate-pulse">
          Loading Immutable Audit Log...
        </div>
      ) : logs.length === 0 ? (
        <div className="bg-white rounded-lg border border-slate-200 p-8 text-center text-xs text-slate-500">
          No audit records found matching criteria.
        </div>
      ) : (
        <div className="bg-white rounded-lg border border-slate-200 overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[10px] font-bold tracking-wider font-sans">
                <tr>
                  <th className="py-3 px-4">Timestamp</th>
                  <th className="py-3 px-4">Officer & Role</th>
                  <th className="py-3 px-4">Action</th>
                  <th className="py-3 px-4">Target Resource</th>
                  <th className="py-3 px-4">Details Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[11px]">
                {logs.map(log => (
                  <tr key={log.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-2.5 px-4 text-slate-500 whitespace-nowrap">
                      {new Date(log.timestamp).toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4 font-sans">
                      <span className="font-semibold text-slate-900 block">{log.user_name || 'System'}</span>
                      <span className="text-[10px] text-slate-400 font-mono">{log.user_role || 'Daemon'}</span>
                    </td>
                    <td className="py-2.5 px-4">
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-800 font-bold text-[10px]">
                        {log.action}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-slate-700">
                      {log.resource_type}
                      {log.resource_id && (
                        <span className="text-[10px] text-slate-400 block truncate max-w-sm">
                          ID: {log.resource_id}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 font-sans text-slate-600 max-w-lg truncate">
                      {log.details ? (typeof log.details === 'string' ? log.details : JSON.stringify(log.details)) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
