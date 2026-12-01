import React from 'react';
import { Calendar } from 'lucide-react';

export type DateRangePreset =
  | 'last_6m'
  | 'q1'
  | 'q2'
  | 'q3'
  | 'q4'
  | 'last_12m'
  | 'all'
  | 'custom';

export interface ResolvedDateRange {
  preset: DateRangePreset;
  startDate?: string;
  endDate?: string;
  label: string;
}

const pad2 = (n: number) => String(n).padStart(2, '0');

const formatIso = (d: Date) =>
  `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

const monthEndIso = (year: number, monthIndex0: number) => {
  const lastDay = new Date(year, monthIndex0 + 1, 0);
  return formatIso(lastDay);
};

export function resolveDateRange(
  preset: DateRangePreset,
  financialYear: string = 'all',
  customStart: string = '',
  customEnd: string = '',
  referenceDate: Date = new Date()
): ResolvedDateRange {
  const curYear = referenceDate.getFullYear();

  if (preset === 'last_6m' || preset === 'all') {
    return {
      preset,
      startDate: undefined,
      endDate: undefined,
      label: preset === 'last_6m' ? 'Last 6 Months' : 'All Dates',
    };
  }

  if (preset === 'last_12m') {
    const start = new Date(referenceDate.getFullYear(), referenceDate.getMonth() - 11, 1);
    const end = new Date(referenceDate.getFullYear(), referenceDate.getMonth() + 1, 0);
    return {
      preset,
      startDate: formatIso(start),
      endDate: formatIso(end),
      label: 'Last 12 Months',
    };
  }

  if (preset === 'custom') {
    const validStart = /^\d{4}-\d{2}-\d{2}$/.test(customStart) ? customStart : undefined;
    const validEnd = /^\d{4}-\d{2}-\d{2}$/.test(customEnd) ? customEnd : undefined;
    // Normalize if user picked start > end
    if (validStart && validEnd && validStart > validEnd) {
      return {
        preset,
        startDate: validEnd,
        endDate: validStart,
        label: `${validEnd} to ${validStart}`,
      };
    }
    const label =
      validStart && validEnd
        ? `${validStart} to ${validEnd}`
        : validStart
        ? `From ${validStart}`
        : validEnd
        ? `Until ${validEnd}`
        : 'Custom Range';
    return {
      preset,
      startDate: validStart,
      endDate: validEnd,
      label,
    };
  }

  // Quarter resolution: FY quarters (Jul-Jun) when a specific financialYear (e.g. "2025/2026") is selected;
  // Calendar quarters for the current year when financialYear === 'all'.
  const fyMatch = /^(\d{4})\/(\d{4})$/.exec(financialYear);
  if (fyMatch) {
    const fyStart = Number(fyMatch[1]);
    const fyEnd = Number(fyMatch[2]);
    if (preset === 'q1') {
      return {
        preset,
        startDate: `${fyStart}-07-01`,
        endDate: `${fyStart}-09-30`,
        label: `FY ${financialYear} Q1 (Jul–Sep)`,
      };
    }
    if (preset === 'q2') {
      return {
        preset,
        startDate: `${fyStart}-10-01`,
        endDate: `${fyStart}-12-31`,
        label: `FY ${financialYear} Q2 (Oct–Dec)`,
      };
    }
    if (preset === 'q3') {
      return {
        preset,
        startDate: `${fyEnd}-01-01`,
        endDate: `${fyEnd}-03-31`,
        label: `FY ${financialYear} Q3 (Jan–Mar)`,
      };
    }
    return {
      preset,
      startDate: `${fyEnd}-04-01`,
      endDate: `${fyEnd}-06-30`,
      label: `FY ${financialYear} Q4 (Apr–Jun)`,
    };
  }

  if (preset === 'q1') {
    return {
      preset,
      startDate: `${curYear}-01-01`,
      endDate: monthEndIso(curYear, 2),
      label: `Q1 ${curYear} (Jan–Mar)`,
    };
  }
  if (preset === 'q2') {
    return {
      preset,
      startDate: `${curYear}-04-01`,
      endDate: monthEndIso(curYear, 5),
      label: `Q2 ${curYear} (Apr–Jun)`,
    };
  }
  if (preset === 'q3') {
    return {
      preset,
      startDate: `${curYear}-07-01`,
      endDate: monthEndIso(curYear, 8),
      label: `Q3 ${curYear} (Jul–Sep)`,
    };
  }
  return {
    preset,
    startDate: `${curYear}-10-01`,
    endDate: monthEndIso(curYear, 11),
    label: `Q4 ${curYear} (Oct–Dec)`,
  };
}

interface DateRangeSelectorProps {
  preset: DateRangePreset;
  financialYear?: string;
  customStart: string;
  customEnd: string;
  onPresetChange: (preset: DateRangePreset) => void;
  onCustomStartChange: (date: string) => void;
  onCustomEndChange: (date: string) => void;
  variant?: 'dark' | 'light';
}

export const DateRangeSelector: React.FC<DateRangeSelectorProps> = ({
  preset,
  financialYear = 'all',
  customStart,
  customEnd,
  onPresetChange,
  onCustomStartChange,
  onCustomEndChange,
  variant = 'dark',
}) => {
  const fyMatch = /^(\d{4})\/(\d{4})$/.exec(financialYear);
  const curYear = new Date().getFullYear();

  const quarterOptions = fyMatch
    ? [
        { id: 'q1', text: `FY Q1 (Jul–Sep ${fyMatch[1]})` },
        { id: 'q2', text: `FY Q2 (Oct–Dec ${fyMatch[1]})` },
        { id: 'q3', text: `FY Q3 (Jan–Mar ${fyMatch[2]})` },
        { id: 'q4', text: `FY Q4 (Apr–Jun ${fyMatch[2]})` },
      ]
    : [
        { id: 'q1', text: `Q1 ${curYear} (Jan–Mar)` },
        { id: 'q2', text: `Q2 ${curYear} (Apr–Jun)` },
        { id: 'q3', text: `Q3 ${curYear} (Jul–Sep)` },
        { id: 'q4', text: `Q4 ${curYear} (Oct–Dec)` },
      ];

  const selectClass =
    variant === 'dark'
      ? 'w-full min-[481px]:w-auto max-w-full min-w-0 min-h-[40px] sm:min-h-0 px-2.5 py-1.5 bg-[#0D331C] border border-[#1E5E36] rounded-md text-xs text-white focus:outline-hidden focus:border-[#D4A72C]/70 cursor-pointer'
      : 'w-full min-[481px]:w-auto max-w-full min-w-0 min-h-[40px] sm:min-h-0 px-2.5 py-1.5 bg-white border border-[#DCE3DE] rounded-md text-xs text-[#24332B] focus:outline-hidden focus:border-[#14532D] cursor-pointer';

  const dateInputClass =
    variant === 'dark'
      ? 'w-full min-[481px]:w-auto max-w-full min-w-0 min-h-[40px] sm:min-h-0 px-2 py-1 bg-[#0D331C] border border-[#1E5E36] rounded-md text-xs text-white focus:outline-hidden focus:border-[#D4A72C]/70'
      : 'w-full min-[481px]:w-auto max-w-full min-w-0 min-h-[40px] sm:min-h-0 px-2 py-1 bg-white border border-[#DCE3DE] rounded-md text-xs text-[#24332B] focus:outline-hidden focus:border-[#14532D]';

  const labelClass = variant === 'dark' ? 'text-[10px] text-emerald-200/80 font-mono uppercase shrink-0' : 'text-[10px] text-[#52665A] font-mono uppercase shrink-0';

  return (
    <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full w-full min-[481px]:w-auto">
      <div className="relative flex items-center gap-1.5 w-full min-[481px]:w-auto min-w-0">
        <Calendar className={`w-3.5 h-3.5 shrink-0 ${variant === 'dark' ? 'text-[#D4A72C]' : 'text-[#14532D]'}`} />
        <select
          value={preset}
          onChange={e => onPresetChange(e.target.value as DateRangePreset)}
          aria-label="Filter by Date Range or Quarter"
          className={selectClass}
        >
          <option value="last_6m">Last 6 Months</option>
          {quarterOptions.map(q => (
            <option key={q.id} value={q.id}>
              {q.text}
            </option>
          ))}
          <option value="last_12m">Last 12 Months</option>
          <option value="all">All Time</option>
          <option value="custom">Custom Date Range</option>
        </select>
      </div>

      {preset === 'custom' && (
        <div className="grid grid-cols-1 min-[360px]:grid-cols-2 min-[481px]:flex min-[481px]:flex-wrap items-center gap-1.5 w-full min-[481px]:w-auto min-w-0">
          <label className="flex items-center gap-1 min-w-0 w-full min-[481px]:w-auto">
            <span className={labelClass}>From</span>
            <input
              type="date"
              value={customStart}
              onChange={e => onCustomStartChange(e.target.value)}
              aria-label="Custom start date"
              className={dateInputClass}
            />
          </label>
          <label className="flex items-center gap-1 min-w-0 w-full min-[481px]:w-auto">
            <span className={labelClass}>To</span>
            <input
              type="date"
              value={customEnd}
              onChange={e => onCustomEndChange(e.target.value)}
              aria-label="Custom end date"
              className={dateInputClass}
            />
          </label>
        </div>
      )}
    </div>
  );
};
