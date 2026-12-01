import React from 'react';

interface StatusBadgeProps {
  status: string;
  type?: 'project' | 'decision' | 'inspection' | 'docket';
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, type = 'project' }) => {
  const normalized = (status || '').toLowerCase().replace(/_/g, ' ');

  let colorClass = 'text-slate-600';
  let indicatorColor = 'bg-slate-400';

  if (['ongoing', 'active', 'approved', 'passed', 'approved by governor', 'verified', 'handed over'].includes(normalized)) {
    colorClass = 'text-emerald-700 font-medium';
    indicatorColor = 'bg-emerald-500';
  } else if (['completed'].includes(normalized)) {
    colorClass = 'text-blue-700 font-medium';
    indicatorColor = 'bg-blue-600';
  } else if (['planning', 'procurement', 'under review', 'submitted for review', 'under inspection', 'conditional', 'submitted'].includes(normalized)) {
    colorClass = 'text-amber-700 font-medium';
    indicatorColor = 'bg-amber-500';
  } else if (['delayed', 'failed', 'declined', 'suspended', 'critical', 'overdue', 'requires intervention', 'rejected', 'cancelled'].includes(normalized)) {
    colorClass = 'text-rose-700 font-medium';
    indicatorColor = 'bg-rose-500';
  } else if (['pending', 'pending approval', 'pending governor', 'draft'].includes(normalized)) {
    colorClass = 'text-slate-700 font-medium';
    indicatorColor = 'bg-slate-500';
  }

  // Capitalize nicely
  const displayLabel = (status || 'unknown')
    .replace(/_/g, ' ')
    .split(' ')
    .filter(Boolean)
    .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs ${colorClass}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${indicatorColor}`} aria-hidden="true" />
      <span>{displayLabel}</span>
    </span>
  );
};
