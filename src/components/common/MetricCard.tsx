import React from 'react';
import { LucideIcon } from 'lucide-react';

interface MetricCardProps {
  label: string;
  value: string | number;
  subtext?: string;
  icon: LucideIcon;
  variant?: 'default' | 'accent' | 'warning' | 'danger' | 'success';
  onClick?: () => void;
  clickable?: boolean;
}

export const MetricCard: React.FC<MetricCardProps> = ({
  label,
  value,
  subtext,
  icon: Icon,
  variant = 'default',
  onClick,
  clickable = true,
}) => {
  let accentClass = 'text-[#24332B]';
  let borderClass = 'border-[#DCE3DE]';
  let iconBg = 'bg-[#F3F5F4] text-[#52665A]';

  if (variant === 'accent') {
    accentClass = 'text-[#14532D]';
    borderClass = 'border-[#D4A72C]/40';
    iconBg = 'bg-[#14532D] text-[#D4A72C]';
  } else if (variant === 'warning') {
    accentClass = 'text-amber-900';
    borderClass = 'border-amber-200';
    iconBg = 'bg-amber-50 text-amber-700';
  } else if (variant === 'danger') {
    accentClass = 'text-rose-900';
    borderClass = 'border-rose-200';
    iconBg = 'bg-rose-50 text-rose-700';
  } else if (variant === 'success') {
    accentClass = 'text-emerald-900';
    borderClass = 'border-emerald-200';
    iconBg = 'bg-emerald-50 text-emerald-700';
  }

  return (
    <div
      onClick={clickable ? onClick : undefined}
      className={`bg-white rounded-lg border p-4.5 min-w-0 ${borderClass} ${
        clickable ? 'cursor-pointer' : ''
      }`}
    >
      <div className="flex items-start justify-between gap-3 min-w-0">
        <div className="space-y-1 min-w-0 flex-1">
          <p className="text-xs font-medium text-[#52665A] uppercase tracking-wider break-words">{label}</p>
          <p className={`text-xl sm:text-2xl font-bold font-mono tabular-nums break-words ${accentClass}`}>
            {value}
          </p>
          {subtext && <p className="text-xs text-[#52665A] break-words">{subtext}</p>}
        </div>
        <div className={`p-2 rounded-md ${iconBg} shrink-0 shadow-2xs`}>
          <Icon className="w-5 h-5" />
        </div>
      </div>
      {clickable && (
        <div className="mt-3 pt-2.5 border-t border-[#E8ECE9] flex items-center justify-between text-[11px] text-[#52665A]">
          <span>Click to view filtered records</span>
          <span className="text-[#D4A72C] font-bold">→</span>
        </div>
      )}
    </div>
  );
};
