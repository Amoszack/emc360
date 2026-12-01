import React, { useState } from 'react';
import { Sparkles, Search, Compass, X, ArrowRight, CornerDownLeft, Filter } from 'lucide-react';
import type { Docket } from '../../types';

interface ExecutiveAiQueryBarProps {
  dockets: Docket[];
  onApplyFilters: (filters: {
    docketId?: string;
    subCounty?: string;
    status?: string;
    searchQuery?: string;
  }) => void;
  onClearFilters: () => void;
  currentFilters: {
    docketId: string;
    subCounty: string;
    status: string;
  };
}

export const ExecutiveAiQueryBar: React.FC<ExecutiveAiQueryBarProps> = ({
  dockets,
  onApplyFilters,
  onClearFilters,
  currentFilters,
}) => {
  const [query, setQuery] = useState('');
  const [aiResponse, setAiResponse] = useState<string | null>(null);
  const [activeQueryLabel, setActiveQueryLabel] = useState<string | null>(null);

  const sampleQueries = [
    'Show stalled or delayed water projects',
    'Visualize roads and transport in Keiyo North',
    'Display health facilities and ongoing initiatives',
    'Show projects with overdue milestones',
    'Compare agriculture & livestock across Marakwet',
  ];

  const handleExecuteQuery = (textToRun?: string) => {
    const q = (textToRun || query).trim().toLowerCase();
    if (!q) return;

    setActiveQueryLabel(textToRun || query);

    // Natural Language intent parser against genuine County Dockets & Sub-Counties
    let targetDocket: string | undefined = undefined;
    let targetSubCounty: string | undefined = undefined;
    let targetStatus: string | undefined = undefined;

    // Docket detection
    if (q.includes('water')) targetDocket = 'water-environment';
    else if (q.includes('road') || q.includes('transport')) targetDocket = 'roads-public-works';
    else if (q.includes('health') || q.includes('medical') || q.includes('hospital')) targetDocket = 'health-services';
    else if (q.includes('agri') || q.includes('crop') || q.includes('livestock')) targetDocket = 'agriculture-livestock';
    else if (q.includes('finance') || q.includes('budget') || q.includes('treasury')) targetDocket = 'finance-planning';
    else if (q.includes('sport') || q.includes('youth') || q.includes('athletics')) targetDocket = 'sports-youth-culture';
    else if (q.includes('educat') || q.includes('school') || q.includes('vocation')) targetDocket = 'education-training';
    else if (q.includes('ict') || q.includes('public service') || q.includes('hr')) targetDocket = 'public-service-ict';
    else if (q.includes('land') || q.includes('urban') || q.includes('housing')) targetDocket = 'lands-physical-planning';
    else if (q.includes('touris') || q.includes('trade') || q.includes('coop')) targetDocket = 'trade-industrialization';

    // Sub-County detection
    if (q.includes('keiyo north')) targetSubCounty = 'Keiyo North';
    else if (q.includes('keiyo south')) targetSubCounty = 'Keiyo South';
    else if (q.includes('marakwet east')) targetSubCounty = 'Marakwet East';
    else if (q.includes('marakwet west')) targetSubCounty = 'Marakwet West';

    // Status detection
    if (q.includes('stalled') || q.includes('delayed') || q.includes('behind')) targetStatus = 'delayed';
    else if (q.includes('completed') || q.includes('finished') || q.includes('delivered')) targetStatus = 'completed';
    else if (q.includes('ongoing') || q.includes('active') || q.includes('progress')) targetStatus = 'ongoing';
    else if (q.includes('procurement') || q.includes('tender')) targetStatus = 'procurement';
    else if (q.includes('planning')) targetStatus = 'planning';

    onApplyFilters({
      docketId: targetDocket,
      subCounty: targetSubCounty,
      status: targetStatus,
      searchQuery: q,
    });

    const docketName = dockets.find(d => d.id === targetDocket)?.name || (targetDocket ? targetDocket : 'All Dockets');
    const subCountyName = targetSubCounty || 'All Sub-Counties';
    const statusName = targetStatus ? targetStatus.toUpperCase() : 'All Statuses';

    setAiResponse(
      `Visual Command Center query applied: Filtered to ${docketName} in ${subCountyName} (Status: ${statusName}). GIS map and analytical charts have updated.`
    );
  };

  const handleClear = () => {
    setQuery('');
    setAiResponse(null);
    setActiveQueryLabel(null);
    onClearFilters();
  };

  const hasActiveFilter =
    currentFilters.docketId !== 'all' ||
    currentFilters.subCounty !== 'all' ||
    currentFilters.status !== 'all' ||
    activeQueryLabel !== null;

  return (
    <div className="bg-[#061E11] text-white rounded-2xl p-4 sm:p-5 border-2 border-[#C5A059]/40 shadow-xl space-y-3 min-w-0">
      <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
        {/* Natural Language Search Input */}
        <div className="relative flex-1 min-w-0">
          <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
            <Sparkles className="w-4 h-4 text-[#D4A72C]" />
          </div>
          <input
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleExecuteQuery()}
            placeholder="Ask AI Analytics: 'Show stalled water projects in Keiyo North' or 'Visualize roads expenditure'..."
            className="w-full pl-10 pr-24 py-2.5 bg-[#03140A] border border-emerald-600/60 rounded-xl text-white placeholder-emerald-200/50 text-xs font-medium focus:outline-hidden focus:border-[#D4A72C] focus:ring-1 focus:ring-[#D4A72C] shadow-inner"
          />
          <div className="absolute inset-y-0 right-1.5 flex items-center gap-1">
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="p-1 rounded text-emerald-300 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => handleExecuteQuery()}
              className="px-2.5 py-1.5 bg-[#D4A72C] hover:bg-[#E5B83B] text-[#061E11] rounded-lg text-xs font-semibold flex items-center gap-1 shadow-xs cursor-pointer"
            >
              <span>Query</span>
              <CornerDownLeft className="w-3 h-3 text-[#061E11]" />
            </button>
          </div>
        </div>

        {/* Clear Filters Button if any active */}
        {hasActiveFilter && (
          <button
            type="button"
            onClick={handleClear}
            className="px-3 py-2 bg-[#0E3520] hover:bg-[#13492C] text-emerald-100 rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0 border border-emerald-600/50 cursor-pointer"
          >
            <Filter className="w-3.5 h-3.5 text-[#D4A72C]" />
            <span>Reset Visual Filters</span>
          </button>
        )}
      </div>

      {/* Suggested Quick Queries */}
      <div className="flex flex-wrap items-center gap-1.5 pt-1">
        <span className="text-[10px] text-[#D4A72C] font-mono uppercase tracking-wider mr-1 font-bold">
          Quick Insights:
        </span>
        {sampleQueries.map((sample, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => {
              setQuery(sample);
              handleExecuteQuery(sample);
            }}
            className="text-[11px] px-2.5 py-1 rounded-lg bg-[#082816] text-emerald-200 border border-emerald-700/60 text-left font-medium cursor-pointer"
          >
            {sample}
          </button>
        ))}
      </div>

      {/* AI Grounded Observation Banner */}
      {aiResponse && (
        <div className="p-3 bg-[#0A2E1A] border border-[#D4A72C]/60 rounded-xl text-xs text-emerald-200 flex items-start justify-between gap-3 animate-fadeIn">
          <div className="flex items-start gap-2">
            <Compass className="w-4 h-4 text-[#D4A72C] shrink-0 mt-0.5" />
            <div>
              <span className="font-bold text-white block">Visual Filter Applied:</span>
              <p className="text-[11px] text-emerald-200 mt-0.5">{aiResponse}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setAiResponse(null)}
            className="text-emerald-300 hover:text-white p-1 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
