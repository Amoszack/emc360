import React from 'react';
import { ArrowUpRight, ArrowDownRight, Minus } from 'lucide-react';

export type ExecutiveKpiTone = 'default' | 'forest' | 'emerald' | 'gold' | 'warning' | 'risk' | 'success' | 'info' | 'danger';

export interface ExecutiveKpiCardProps {
  label?: string;
  title?: string;
  value: string | number;
  sublabel?: string;
  subtitle?: string;
  targetPct?: number;
  progressPct?: number;
  targetLabel?: string;
  delta?: {
    label: string;
    direction: 'up' | 'down' | 'neutral';
    positiveIsGood?: boolean;
  };
  deltaText?: string;
  deltaDirection?: 'up' | 'down' | 'neutral';
  statusText?: string;
  statusLabel?: string;
  tone?: ExecutiveKpiTone;
  statusTone?: ExecutiveKpiTone;
  icon?: React.ReactNode;
  onClick?: () => void;
}

export const ExecutiveKpiCard: React.FC<ExecutiveKpiCardProps> = ({
  label,
  title,
  value,
  sublabel,
  subtitle,
  targetPct,
  progressPct,
  targetLabel,
  delta,
  deltaText,
  deltaDirection = 'neutral',
  statusText,
  statusLabel,
  tone,
  statusTone,
  icon,
  onClick,
}) => {
  const resolvedLabel = label || title || '';
  const resolvedSublabel = sublabel || subtitle;
  const resolvedPct = typeof targetPct === 'number' ? targetPct : progressPct;
  const resolvedStatus = statusText || statusLabel;
  const rawTone = tone || statusTone || 'default';
  const resolvedTone =
    rawTone === 'danger'
      ? 'risk'
      : rawTone === 'success'
      ? 'emerald'
      : rawTone === 'info'
      ? 'forest'
      : rawTone;

  const resolvedDelta =
    delta ||
    (deltaText
      ? {
          label: deltaText,
          direction: deltaDirection,
          positiveIsGood: true,
        }
      : undefined);

  const valueToneClass =
    resolvedTone === 'risk'
      ? 'text-rose-700'
      : resolvedTone === 'warning'
      ? 'text-amber-700'
      : resolvedTone === 'emerald'
      ? 'text-emerald-700'
      : resolvedTone === 'gold'
      ? 'text-[#9A6B16]'
      : 'text-[#14532D]';

  const barColor =
    resolvedTone === 'risk'
      ? 'bg-rose-600'
      : resolvedTone === 'warning'
      ? 'bg-amber-600'
      : resolvedTone === 'gold'
      ? 'bg-[#D4A72C]'
      : 'bg-[#059669]';

  const deltaClass = (() => {
    if (!resolvedDelta || resolvedDelta.direction === 'neutral') {
      return 'bg-[#F3F5F4] text-[#52665A] border-[#DCE3DE]';
    }
    const positiveGood = resolvedDelta.positiveIsGood !== false;
    const isGood =
      (resolvedDelta.direction === 'up' && positiveGood) ||
      (resolvedDelta.direction === 'down' && !positiveGood);
    return isGood
      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
      : 'bg-rose-50 text-rose-800 border-rose-200';
  })();

  const Wrapper = onClick ? 'button' : 'div';

  return (
    <Wrapper
      {...(onClick ? { type: 'button' as const, onClick } : {})}
      className={`w-full text-left bg-white border border-[#DCE3DE] rounded-xl p-4 shadow-xs flex flex-col justify-between gap-2 min-w-0 ${
        onClick ? 'hover:border-[#14532D] hover:bg-[#F3F5F4]/40 transition-colors cursor-pointer' : ''
      }`}
    >
      <div className="flex items-start justify-between gap-2 min-w-0">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#52665A] leading-snug">
          {resolvedLabel}
        </span>
        {icon && <span className="shrink-0 text-[#14532D]">{icon}</span>}
      </div>

      <div className="flex flex-wrap items-baseline justify-between gap-2 min-w-0">
        <span className={`text-xl sm:text-2xl font-bold tabular-nums tracking-tight ${valueToneClass}`}>
          {value}
        </span>
        {resolvedDelta && (
          <span
            className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md border text-[10px] font-mono font-semibold tabular-nums shrink-0 ${deltaClass}`}
          >
            {resolvedDelta.direction === 'up' && <ArrowUpRight className="w-3 h-3" />}
            {resolvedDelta.direction === 'down' && <ArrowDownRight className="w-3 h-3" />}
            {resolvedDelta.direction === 'neutral' && <Minus className="w-3 h-3" />}
            <span>{resolvedDelta.label}</span>
          </span>
        )}
      </div>

      {typeof resolvedPct === 'number' && (
        <div className="space-y-1">
          <div className="w-full h-1.5 bg-[#F3F5F4] rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${barColor}`}
              style={{ width: `${Math.max(0, Math.min(100, resolvedPct))}%` }}
            />
          </div>
          {targetLabel && (
            <div className="flex items-center justify-between text-[10px] text-[#52665A] tabular-nums">
              <span>{targetLabel}</span>
              <span className="font-mono font-semibold">{Math.round(resolvedPct)}%</span>
            </div>
          )}
        </div>
      )}

      {(resolvedSublabel || resolvedStatus) && (
        <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px] text-[#52665A] pt-0.5">
          {resolvedSublabel && <span className="truncate">{resolvedSublabel}</span>}
          {resolvedStatus && (
            <span className="font-mono text-[10px] font-semibold text-[#24332B] shrink-0">
              {resolvedStatus}
            </span>
          )}
        </div>
      )}
    </Wrapper>
  );
};
