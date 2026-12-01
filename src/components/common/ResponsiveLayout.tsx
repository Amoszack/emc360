import React from 'react';

/**
 * Shared Enterprise Responsive Layout Primitives for EMC 360.
 * Keeps desktop presentation untouched while giving smartphones and tablets
 * touch-safe scrolling tabs, horizontal scroll table frames, and responsive modals.
 */

export const ResponsiveTableWrap: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className = '' }) => (
  <div className={`w-full max-w-full overflow-x-auto emc-table-wrap ${className}`}>
    {children}
  </div>
);

export const ResponsiveTabStrip: React.FC<{
  children: React.ReactNode;
  className?: string;
  ariaLabel?: string;
}> = ({ children, className = '', ariaLabel = 'Workspace section tabs' }) => (
  <div
    role="tablist"
    aria-label={ariaLabel}
    className={`flex items-center gap-1.5 overflow-x-auto emc-scroll-tabs pb-1 sm:pb-0 sm:flex-wrap max-w-full ${className}`}
  >
    {children}
  </div>
);

export const ResponsiveActionHeader: React.FC<{
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}> = ({ title, subtitle, actions, className = '' }) => (
  <div className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ${className}`}>
    <div className="min-w-0 flex-1">
      {title}
      {subtitle && <div className="mt-0.5">{subtitle}</div>}
    </div>
    {actions && (
      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {actions}
      </div>
    )}
  </div>
);
