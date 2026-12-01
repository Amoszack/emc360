import { toPng } from 'html-to-image';

export const EMC_PALETTE = {
  forestDark: '#071E10',
  forest: '#14532D',
  emerald: '#059669',
  emeraldBright: '#10B981',
  gold: '#D4A72C',
  goldMuted: '#B45309',
  teal: '#0F766E',
  skyBlue: '#0284C7',
  royalBlue: '#1D4ED8',
  amber: '#D97706',
  crimson: '#DC2626',
  rose: '#E11D48',
  slate: '#475569',
  border: '#DCE3DE',
  surfaceMuted: '#F3F5F4',
  textPrimary: '#24332B',
  textSecondary: '#52665A',
} as const;

export const DOCKET_PALETTE = [
  '#14532D', // EMC Forest Green
  '#D4A72C', // EMC County Gold
  '#0F766E', // Deep Teal
  '#059669', // Emerald
  '#1D4ED8', // Escarpment Royal Blue
  '#B45309', // Kerio Ochre
  '#0369A1', // Highland Cyan-Blue
  '#7C3AED', // Violet
  '#9A3412', // Terracotta
  '#475569', // Slate
];

export const STATUS_COLORS: Record<string, string> = {
  completed: '#10B981',
  handed_over: '#059669',
  ongoing: '#0284C7',
  under_inspection: '#0F766E',
  approved: '#14532D',
  procurement: '#D4A72C',
  submitted_for_review: '#B45309',
  planning: '#64748B',
  delayed: '#DC2626',
  requires_intervention: '#E11D48',
  suspended: '#94A3B8',
  cancelled: '#6B7280',
};

export function formatKshCompact(val: number): string {
  const num = Number(val || 0);
  if (Math.abs(num) >= 1_000_000_000) return `KES ${(num / 1_000_000_000).toFixed(2)}B`;
  if (Math.abs(num) >= 1_000_000) return `KES ${(num / 1_000_000).toFixed(1)}M`;
  if (Math.abs(num) >= 1_000) return `KES ${(num / 1_000).toFixed(0)}K`;
  return `KES ${Math.round(num).toLocaleString('en-KE')}`;
}

export function formatKshFull(val: number): string {
  return `KES ${Math.round(Number(val || 0)).toLocaleString('en-KE')}`;
}

export async function exportChartElementToPng(
  element: HTMLElement | null,
  filePrefix: string
): Promise<boolean> {
  if (!element) return false;
  try {
    const dataUrl = await toPng(element, {
      backgroundColor: '#FFFFFF',
      pixelRatio: 2,
      cacheBust: true,
      filter: (node) => {
        if (node instanceof HTMLElement && node.classList?.contains('no-export')) {
          return false;
        }
        return true;
      },
    });
    const link = document.createElement('a');
    const stamp = new Date().toISOString().slice(0, 10);
    const safeName = filePrefix.toLowerCase().replace(/[^a-z0-9-_]+/g, '-').replace(/^-|-$/g, '');
    link.download = `emc360-${safeName || 'chart'}-${stamp}.png`;
    link.href = dataUrl;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return true;
  } catch (err) {
    console.warn('Chart PNG export warning:', err);
    return false;
  }
}

export function exportRowsToCsv(
  rows: Array<Record<string, any>>,
  filePrefix: string
): boolean {
  if (!rows || rows.length === 0) return false;
  try {
    const keySet = new Set<string>();
    for (const row of rows) {
      Object.keys(row || {}).forEach(k => {
        if (k !== 'cells' && typeof row[k] !== 'object') {
          keySet.add(k);
        }
      });
    }
    const keys = Array.from(keySet);

    if (keys.length === 0) return false;

    const escapeCsv = (val: any) => {
      const str = val === null || val === undefined ? '' : String(val);
      if (str.includes(',') || str.includes('"') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const lines = [
      keys.join(','),
      ...rows.map(r => keys.map(k => escapeCsv(r[k])).join(',')),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const stamp = new Date().toISOString().slice(0, 10);
    const safeName = filePrefix.toLowerCase().replace(/[^a-z0-9-_]+/g, '-').replace(/^-|-$/g, '');
    link.href = url;
    link.download = `emc360-${safeName || 'data'}-${stamp}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    return true;
  } catch (err) {
    console.warn('CSV export warning:', err);
    return false;
  }
}
