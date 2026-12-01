import React from 'react';

export interface EmcTooltipProps {
  active?: boolean;
  payload?: Array<{
    name?: string;
    value?: number | string;
    color?: string;
    dataKey?: string;
    payload?: Record<string, any>;
  }>;
  label?: string | number;
  formatter?: (value: number, name: string, item: Record<string, any>) => string;
  subtitleBuilder?: (item: Record<string, any>) => string | null;
}

export const EmcTooltip: React.FC<EmcTooltipProps> = ({
  active,
  payload,
  label,
  formatter,
  subtitleBuilder,
}) => {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload || {};
  const heading = row.fullName || row.label || label || payload[0]?.name || '';
  const subtitle = subtitleBuilder ? subtitleBuilder(row) : null;

  return (
    <div className="bg-[#071E10] text-white border border-[#D4A72C]/50 rounded-lg px-3 py-2.5 shadow-lg text-xs max-w-[280px] z-50">
      {heading && (
        <p className="font-semibold text-[#D4A72C] leading-snug break-words">
          {String(heading)}
        </p>
      )}
      {subtitle && (
        <p className="text-[10px] text-emerald-200/80 mt-0.5 mb-1.5 leading-snug">
          {subtitle}
        </p>
      )}
      {!subtitle && heading && <div className="mb-1.5" />}

      <div className="space-y-1 tabular-nums">
        {payload.map((entry, idx) => {
          const rawVal = Number(entry.value ?? 0);
          const displayName = String(entry.name || entry.dataKey || '');
          const formatted = formatter ? formatter(rawVal, displayName, row) : String(rawVal);
          return (
            <div key={`${displayName}-${idx}`} className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-1.5 text-emerald-100/90 min-w-0">
                <span
                  className="w-2 h-2 rounded-xs shrink-0"
                  style={{ backgroundColor: entry.color || '#D4A72C' }}
                />
                <span className="truncate">{displayName}</span>
              </span>
              <span className="font-mono font-semibold text-white shrink-0">{formatted}</span>
            </div>
          );
        })}

        {typeof row.projectCount === 'number' && (
          <div className="pt-1 mt-1 border-t border-white/10 text-[11px] text-emerald-200/80 flex items-center justify-between gap-2">
            <span>Projects</span>
            <span className="font-mono">
              {row.completedProjects ?? 0}/{row.projectCount} completed
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
