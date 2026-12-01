import React from 'react';

export interface CircularProgressGaugeProps {
  value: number;
  max?: number;
  label: string;
  sublabel?: string;
  statusLabel?: string;
  tone?: 'forest' | 'emerald' | 'gold' | 'risk';
  size?: number;
}

export const CircularProgressGauge: React.FC<CircularProgressGaugeProps> = ({
  value,
  max = 100,
  label,
  sublabel,
  statusLabel,
  tone = 'forest',
  size = 84,
}) => {
  const safeMax = max > 0 ? max : 100;
  const pct = Math.max(0, Math.min(100, Math.round((Number(value || 0) / safeMax) * 100)));
  const strokeWidth = 8;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (pct / 100) * circumference;

  const strokeColor =
    tone === 'risk'
      ? '#DC2626'
      : tone === 'gold'
      ? '#D4A72C'
      : tone === 'emerald'
      ? '#059669'
      : '#14532D';

  const statusColor =
    tone === 'risk'
      ? 'text-rose-700 bg-rose-50 border-rose-200'
      : tone === 'gold'
      ? 'text-amber-800 bg-amber-50 border-amber-200'
      : 'text-emerald-800 bg-emerald-50 border-emerald-200';

  return (
    <div className="bg-white border border-[#DCE3DE] rounded-xl p-3.5 shadow-xs flex items-center gap-3.5 min-w-0">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="transparent"
            stroke="#E5EBE7"
            strokeWidth={strokeWidth}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="transparent"
            stroke={strokeColor}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            className="transition-all duration-500"
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="text-sm font-bold text-[#14532D] tabular-nums">{pct}%</span>
        </div>
      </div>

      <div className="min-w-0 flex-1">
        <p className="text-xs font-bold text-[#24332B] leading-snug">{label}</p>
        {sublabel && (
          <p className="text-[11px] text-[#52665A] mt-0.5 leading-snug tabular-nums">{sublabel}</p>
        )}
        {statusLabel && (
          <span
            className={`inline-block mt-1.5 px-1.5 py-0.5 text-[10px] font-mono font-semibold rounded border ${statusColor}`}
          >
            {statusLabel}
          </span>
        )}
      </div>
    </div>
  );
};
