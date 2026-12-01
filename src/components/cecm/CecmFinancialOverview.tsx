import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import type { CecmFinancialOverviewPayload } from '../../types';
import {
  Coins,
  ShieldCheck,
  RefreshCw,
  AlertTriangle,
  FileBarChart2,
  ArrowRight,
  Lock,
} from 'lucide-react';

interface CecmFinancialOverviewProps {
  onNavigate: (section: string) => void;
}

function formatKes(amount: number): string {
  return `KES ${Math.round(amount).toLocaleString()}`;
}

export const CecmFinancialOverview: React.FC<CecmFinancialOverviewProps> = ({ onNavigate }) => {
  const { user } = useAuth();
  const [data, setData] = useState<CecmFinancialOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'allocations' | 'expenditures' | 'procurement'>('allocations');

  const loadFinance = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await api.getCecmFinancialOverview(user?.docket_id || undefined);
      setData(res);
    } catch (err: any) {
      setError(err.message || 'Failed to load departmental financial overview.');
    } finally {
      setLoading(false);
    }
  }, [user?.docket_id]);

  useEffect(() => {
    loadFinance();
  }, [loadFinance]);

  if (loading && !data) {
    return (
      <div className="bg-white border border-[#DCE3DE] rounded-xl p-8 text-center text-xs text-[#52665A]">
        Loading departmental budget allocations and expenditure ledgers...
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="bg-white border border-rose-200 rounded-xl p-6 text-center space-y-3">
        <AlertTriangle className="w-7 h-7 text-rose-600 mx-auto" />
        <p className="text-xs text-rose-800">{error}</p>
        <button
          type="button"
          onClick={loadFinance}
          className="px-3.5 py-1.5 bg-[#14532D] text-white text-xs font-semibold rounded-lg"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!data) return null;

  const { summary, docket, isReadOnlyTreasury, allocations, legacyBudgets, expenditures, procurementPlans } = data;
  const totalDevRec = summary.developmentBudget + summary.recurrentBudget;
  const devSharePct = totalDevRec > 0 ? Math.round((summary.developmentBudget / totalDevRec) * 100) : 0;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white border border-[#DCE3DE] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold text-[#14532D] uppercase tracking-wider">
            {docket.abbreviation} · Departmental Financial Oversight
          </p>
          <h1 className="text-lg font-bold text-[#111C16] mt-0.5">Budget & Expenditure</h1>
          <p className="text-xs text-[#52665A] mt-0.5">
            Track approved allocations, supplementary revisions, actual expenditure vouchers, commitments, and procurement plans for {docket.name}.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('cecm-reports')}
            className="px-3.5 py-2 bg-[#14532D] hover:bg-[#0E3F22] text-white text-xs font-semibold rounded-lg transition-colors inline-flex items-center gap-1.5"
          >
            <FileBarChart2 className="w-3.5 h-3.5 text-[#D4A72C]" />
            Export Financial Report
          </button>
          <button
            type="button"
            onClick={loadFinance}
            className="p-2 border border-[#DCE3DE] rounded-lg hover:bg-[#F3F5F4] text-[#52665A]"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Central Treasury Separation Banner */}
      {isReadOnlyTreasury && (
        <div className="bg-[#F6F8F7] border border-[#DCE3DE] rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-start sm:items-center gap-2.5 text-[#24332B] min-w-0 flex-1">
            <Lock className="w-4 h-4 text-[#14532D] shrink-0 mt-0.5 sm:mt-0" />
            <span>
              <strong>Treasury Separation Control:</strong> Departmental CECM oversight provides live budget & expenditure visibility. Central budget appropriation revisions and payment voucher approvals require County Treasury authorization.
            </span>
          </div>
          <span className="text-[11px] font-semibold text-[#14532D] whitespace-nowrap shrink-0">Read-Only Ledger</span>
        </div>
      )}

      {/* 5 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-white border border-[#DCE3DE] rounded-xl p-4">
          <p className="text-[11px] text-[#52665A]">Approved Allocation</p>
          <p className="text-lg font-bold text-[#111C16] tabular-nums mt-1">{formatKes(summary.approvedBudget)}</p>
        </div>
        <div className="bg-white border border-[#DCE3DE] rounded-xl p-4">
          <p className="text-[11px] text-[#52665A]">Revised Allocation</p>
          <p className="text-lg font-bold text-[#111C16] tabular-nums mt-1">{formatKes(summary.revisedBudget)}</p>
        </div>
        <div className="bg-white border border-[#DCE3DE] rounded-xl p-4">
          <p className="text-[11px] text-[#52665A]">Actual Expenditure</p>
          <p className="text-lg font-bold text-[#14532D] tabular-nums mt-1">{formatKes(summary.actualExpenditure)}</p>
        </div>
        <div className="bg-white border border-[#DCE3DE] rounded-xl p-4">
          <p className="text-[11px] text-[#52665A]">Active Commitments</p>
          <p className="text-lg font-bold text-[#24332B] tabular-nums mt-1">{formatKes(summary.commitments)}</p>
        </div>
        <div className="bg-white border border-[#DCE3DE] rounded-xl p-4">
          <p className="text-[11px] text-[#52665A]">Available Balance ({summary.utilizationPct}% used)</p>
          <p className="text-lg font-bold text-[#14532D] tabular-nums mt-1">{formatKes(summary.availableBalance)}</p>
        </div>
      </div>

      {/* Development vs Recurrent Bar */}
      <div className="bg-white border border-[#DCE3DE] rounded-xl p-4 space-y-2">
        <div className="flex flex-wrap items-center justify-between text-xs gap-2">
          <span className="font-semibold text-[#111C16]">Development vs Recurrent Split</span>
          <span className="text-[#52665A] tabular-nums">
            Development: <strong className="text-[#14532D]">{formatKes(summary.developmentBudget)} ({devSharePct}%)</strong> · Recurrent:{' '}
            <strong className="text-[#24332B]">{formatKes(summary.recurrentBudget)} ({100 - devSharePct}%)</strong>
          </span>
        </div>
        <div className="w-full h-2.5 bg-[#EDF1EE] rounded-full overflow-hidden flex">
          <div className="bg-[#14532D] h-full" style={{ width: `${devSharePct}%` }} />
          <div className="bg-[#D4A72C] h-full" style={{ width: `${100 - devSharePct}%` }} />
        </div>
      </div>

      {/* Tabs & Ledgers */}
      <div className="bg-white border border-[#DCE3DE] rounded-xl overflow-hidden">
        <div className="p-4 border-b border-[#EDF1EE] flex flex-wrap gap-1.5">
          {[
            { id: 'allocations', label: `Vote Head Allocations (${allocations.length || legacyBudgets.length})` },
            { id: 'expenditures', label: `Expenditure Vouchers (${expenditures.length})` },
            { id: 'procurement', label: `Procurement Plans (${procurementPlans.length})` },
          ].map(t => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id as any)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                activeTab === t.id
                  ? 'bg-[#14532D] text-white'
                  : 'bg-[#F3F5F4] text-[#24332B] hover:bg-[#E5EBE7]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {activeTab === 'allocations' && (
          allocations.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F6F8F7] border-b border-[#E5EBE7] text-[10px] font-semibold uppercase tracking-wider text-[#52665A]">
                  <tr>
                    <th className="py-2.5 px-4">Vote Code & Head</th>
                    <th className="py-2.5 px-4">Class & FY</th>
                    <th className="py-2.5 px-4 text-right">Current Budget</th>
                    <th className="py-2.5 px-4 text-right">Posted Exp</th>
                    <th className="py-2.5 px-4 text-right">Available</th>
                    <th className="py-2.5 px-4 text-right">Absorption</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDF1EE]">
                  {allocations.map(a => (
                    <tr key={a.id} className="hover:bg-[#F6F8F7]">
                      <td className="py-2.5 px-4">
                        <p className="font-semibold text-[#111C16]">{a.vote_head_name}</p>
                        <p className="text-[11px] text-[#52665A] tabular-nums">
                          {a.vote_head_code} · {a.programme_name}
                        </p>
                      </td>
                      <td className="py-2.5 px-4 capitalize text-[#24332B] tabular-nums">
                        {a.classification} · {a.financial_year}
                      </td>
                      <td className="py-2.5 px-4 text-right font-semibold text-[#111C16] tabular-nums">
                        {formatKes(a.current_amount)}
                      </td>
                      <td className="py-2.5 px-4 text-right text-[#14532D] font-medium tabular-nums">
                        {formatKes(a.expenditure_posted || 0)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-semibold text-[#24332B] tabular-nums">
                        {formatKes(a.available_balance || 0)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-semibold text-[#14532D] tabular-nums">
                        {a.utilization_percentage ?? 0}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : legacyBudgets.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F6F8F7] border-b border-[#E5EBE7] text-[10px] font-semibold uppercase tracking-wider text-[#52665A]">
                  <tr>
                    <th className="py-2.5 px-4">Vote Head</th>
                    <th className="py-2.5 px-4">FY</th>
                    <th className="py-2.5 px-4 text-right">Total Allocation</th>
                    <th className="py-2.5 px-4 text-right">Recorded Expenditure</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDF1EE]">
                  {legacyBudgets.map(b => (
                    <tr key={b.id} className="hover:bg-[#F6F8F7]">
                      <td className="py-2.5 px-4">
                        <p className="font-semibold text-[#111C16]">{b.vote_head_name}</p>
                        <p className="text-[11px] text-[#52665A] tabular-nums">{b.vote_head_code}</p>
                      </td>
                      <td className="py-2.5 px-4 tabular-nums">{b.financial_year}</td>
                      <td className="py-2.5 px-4 text-right font-semibold tabular-nums">{formatKes(b.total_allocation)}</td>
                      <td className="py-2.5 px-4 text-right text-[#14532D] font-semibold tabular-nums">{formatKes(b.expenditure_recorded)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-8 text-center text-xs text-[#52665A]">
              No budget vote head allocations recorded for {docket.abbreviation} yet.
            </div>
          )
        )}

        {activeTab === 'expenditures' && (
          expenditures.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#52665A]">
              No departmental expenditure vouchers recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F6F8F7] border-b border-[#E5EBE7] text-[10px] font-semibold uppercase tracking-wider text-[#52665A]">
                  <tr>
                    <th className="py-2.5 px-4">Voucher Ref & Description</th>
                    <th className="py-2.5 px-4">Supplier / Payee</th>
                    <th className="py-2.5 px-4">Date</th>
                    <th className="py-2.5 px-4 text-right">Amount</th>
                    <th className="py-2.5 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDF1EE]">
                  {expenditures.map(exp => (
                    <tr key={exp.id} className="hover:bg-[#F6F8F7]">
                      <td className="py-2.5 px-4">
                        <p className="font-semibold text-[#111C16]">{exp.description}</p>
                        <p className="text-[11px] text-[#52665A] tabular-nums">
                          {exp.expenditure_ref} {exp.vote_head_code ? `· Vote ${exp.vote_head_code}` : ''}
                        </p>
                      </td>
                      <td className="py-2.5 px-4 text-[#24332B]">{exp.supplier_name || 'Internal Imprest'}</td>
                      <td className="py-2.5 px-4 text-[#52665A] tabular-nums">{exp.transaction_date}</td>
                      <td className="py-2.5 px-4 text-right font-semibold text-[#111C16] tabular-nums">
                        {formatKes(exp.amount)}
                      </td>
                      <td className="py-2.5 px-4 capitalize font-semibold text-[#14532D]">{exp.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}

        {activeTab === 'procurement' && (
          procurementPlans.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#52665A]">
              No procurement plans logged under {docket.abbreviation} for the active cycle.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F6F8F7] border-b border-[#E5EBE7] text-[10px] font-semibold uppercase tracking-wider text-[#52665A]">
                  <tr>
                    <th className="py-2.5 px-4">Procurement Item</th>
                    <th className="py-2.5 px-4">Method & Category</th>
                    <th className="py-2.5 px-4 text-right">Estimated Budget</th>
                    <th className="py-2.5 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDF1EE]">
                  {procurementPlans.map(pp => (
                    <tr key={pp.id} className="hover:bg-[#F6F8F7]">
                      <td className="py-2.5 px-4">
                        <p className="font-semibold text-[#111C16]">{pp.title}</p>
                        <p className="text-[11px] text-[#52665A] tabular-nums">{pp.procurement_ref}</p>
                      </td>
                      <td className="py-2.5 px-4 text-[#24332B]">
                        {pp.procurement_method} · {pp.category}
                      </td>
                      <td className="py-2.5 px-4 text-right font-semibold tabular-nums">
                        {formatKes(pp.estimated_budget)}
                      </td>
                      <td className="py-2.5 px-4 capitalize font-semibold text-[#14532D]">
                        {pp.status.replace(/_/g, ' ')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}
      </div>
    </div>
  );
};
