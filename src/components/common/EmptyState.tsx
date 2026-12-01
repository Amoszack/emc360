import React from 'react';
import { LucideIcon, Database } from 'lucide-react';

interface EmptyStateProps {
  title: string;
  description: string;
  icon?: LucideIcon;
  actionLabel?: string;
  onAction?: () => void;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  title,
  description,
  icon: Icon = Database,
  actionLabel,
  onAction,
  secondaryActionLabel,
  onSecondaryAction,
}) => {
  return (
    <div className="rounded-lg border border-[#DCE3DE] bg-white p-8 text-center flex flex-col items-center justify-center max-w-lg mx-auto my-6 shadow-xs">
      <div className="w-12 h-12 rounded-full bg-[#F3F5F4] flex items-center justify-center text-[#14532D] mb-3">
        <Icon className="w-6 h-6 stroke-[1.5]" />
      </div>
      <h3 className="text-base font-semibold text-[#24332B]">{title}</h3>
      <p className="mt-1 text-xs text-[#52665A] leading-relaxed max-w-sm">
        {description}
      </p>
      {(actionLabel || secondaryActionLabel) && (
        <div className="mt-5 flex items-center justify-center gap-3 flex-wrap">
          {actionLabel && onAction && (
            <button
              onClick={onAction}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#14532D] hover:bg-[#166534] rounded-md transition-colors shadow-xs"
            >
              {actionLabel}
            </button>
          )}
          {secondaryActionLabel && onSecondaryAction && (
            <button
              onClick={onSecondaryAction}
              className="px-3.5 py-2 text-xs font-medium text-[#24332B] bg-[#F3F5F4] hover:bg-[#E8ECE9] rounded-md transition-colors border border-[#DCE3DE]"
            >
              {secondaryActionLabel}
            </button>
          )}
        </div>
      )}
    </div>
  );
};
