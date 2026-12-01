export const WARDS_BY_SUBCOUNTY: Record<string, string[]> = {
  'Keiyo North': ['Kamariny', 'Tambach', 'Kapchemutwa', 'Emsoo'],
  'Keiyo South': ['Kaptarakwa', 'Chepkorio', 'Soy North', 'Soy South', 'Kabiemit', 'Metkei'],
  'Marakwet East': ['Kapyego', 'Sambirir', 'Endo', 'Embobut/Embolot'],
  'Marakwet West': ['Lelan', 'Sengwer', "Cherang'any/Chebororwa", 'Moiben/Kuserwo', 'Kapsowar', 'Arror'],
};

export const ALL_SUBCOUNTIES = Object.keys(WARDS_BY_SUBCOUNTY) as Array<
  'Keiyo North' | 'Keiyo South' | 'Marakwet East' | 'Marakwet West'
>;

export const LIFECYCLE_CORE_STAGES = [
  { key: 'planning', label: 'Planning' },
  { key: 'submitted_for_review', label: 'Submitted for Review' },
  { key: 'approved', label: 'Approved' },
  { key: 'ongoing', label: 'Ongoing' },
  { key: 'under_inspection', label: 'Under Inspection' },
  { key: 'completed', label: 'Completed' },
  { key: 'handed_over', label: 'Handed Over' },
] as const;

export const LIFECYCLE_EXCEPTION_STATUSES = [
  { key: 'delayed', label: 'Delayed' },
  { key: 'suspended', label: 'Suspended' },
  { key: 'cancelled', label: 'Cancelled' },
  { key: 'requires_intervention', label: 'Requires Intervention' },
] as const;

export const ALL_LIFECYCLE_STATUSES = [
  ...LIFECYCLE_CORE_STAGES,
  ...LIFECYCLE_EXCEPTION_STATUSES,
];

export const PROJECT_DOC_TYPE_OPTIONS = [
  { key: 'proposal', label: 'Project Proposal & Concept Note' },
  { key: 'approved_budget', label: 'Approved Budget & BOQ' },
  { key: 'contract', label: 'Signed Contract Agreement' },
  { key: 'eia_inspection', label: 'EIA / Inspection Certificate' },
  { key: 'completion_handover', label: 'Completion & Handover Certificate' },
  { key: 'supporting_evidence', label: 'Supporting Technical Evidence' },
] as const;

export type ProjectModuleView =
  | 'dashboard'
  | 'register'
  | 'all'
  | 'ongoing'
  | 'completed'
  | 'delayed'
  | 'inspections'
  | 'progress'
  | 'documents'
  | 'contractors'
  | 'financials'
  | 'reports';

export function formatKES(val?: number | null): string {
  const n = Number(val) || 0;
  if (Math.abs(n) >= 1_000_000_000) return `KES ${(n / 1_000_000_000).toFixed(2)}B`;
  if (Math.abs(n) >= 1_000_000) return `KES ${(n / 1_000_000).toFixed(1)}M`;
  if (Math.abs(n) >= 1_000) return `KES ${(n / 1_000).toFixed(0)}K`;
  return `KES ${n.toLocaleString()}`;
}

export function formatKESFull(val?: number | null): string {
  const n = Number(val) || 0;
  return `KES ${n.toLocaleString('en-KE', { maximumFractionDigits: 0 })}`;
}

export function exportRowsToCsv(filename: string, headers: string[], rows: Array<Array<string | number | null | undefined>>) {
  const escapeCell = (v: unknown) => {
    const s = v === null || v === undefined ? '' : String(v);
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const csv = [headers.map(escapeCell).join(','), ...rows.map(r => r.map(escapeCell).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
