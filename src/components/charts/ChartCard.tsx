import React, { useRef, useState } from 'react';
import { ImageDown, FileSpreadsheet, Check } from 'lucide-react';
import { exportChartElementToPng, exportRowsToCsv } from './chartUtils';

interface ChartCardProps {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  periodTag?: string;
  rightControls?: React.ReactNode;
  exportFilename?: string;
  csvRows?: Array<Record<string, any>>;
  footer?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}

export const ChartCard: React.FC<ChartCardProps> = ({
  title,
  subtitle,
  icon,
  periodTag,
  rightControls,
  exportFilename,
  csvRows,
  footer,
  className = '',
  children,
}) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const [exportState, setExportState] = useState<'idle' | 'png' | 'csv'>('idle');

  const handleExportPng = async () => {
    const ok = await exportChartElementToPng(cardRef.current, exportFilename || title);
    if (ok) {
      setExportState('png');
      setTimeout(() => setExportState('idle'), 1800);
    }
  };

  const handleExportCsv = () => {
    if (!csvRows || csvRows.length === 0) return;
    const ok = exportRowsToCsv(csvRows, exportFilename || title);
    if (ok) {
      setExportState('csv');
      setTimeout(() => setExportState('idle'), 1800);
    }
  };

  return (
    <div
      ref={cardRef}
      className={`bg-white border border-[#DCE3DE] rounded-xl p-4 sm:p-5 shadow-xs flex flex-col min-w-0 ${className}`}
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-3.5 border-b border-slate-100 min-w-0">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            {icon && <span className="shrink-0">{icon}</span>}
            <h3 className="text-sm font-bold text-[#14532D] leading-snug break-words">
              {title}
            </h3>
            {periodTag && (
              <span className="text-[10px] font-mono font-semibold text-[#52665A] bg-[#F3F5F4] border border-[#DCE3DE] px-2 py-0.5 rounded-md shrink-0">
                {periodTag}
              </span>
            )}
          </div>
          {subtitle && (
            <p className="text-xs text-[#52665A] mt-0.5 leading-relaxed">
              {subtitle}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0 no-export">
          {rightControls}

          {exportFilename && (
            <div className="inline-flex items-center gap-1 border border-[#DCE3DE] bg-[#F3F5F4]/80 rounded-lg p-0.5">
              <button
                type="button"
                onClick={handleExportPng}
                title="Download chart image (PNG)"
                className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-semibold text-[#24332B] hover:bg-white hover:text-[#14532D] rounded-md transition-colors cursor-pointer"
              >
                {exportState === 'png' ? (
                  <Check className="w-3 h-3 text-emerald-600" />
                ) : (
                  <ImageDown className="w-3 h-3 text-[#14532D]" />
                )}
                <span>PNG</span>
              </button>
              {csvRows && csvRows.length > 0 && (
                <button
                  type="button"
                  onClick={handleExportCsv}
                  title="Download underlying table (CSV)"
                  className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-semibold text-[#24332B] hover:bg-white hover:text-[#14532D] rounded-md transition-colors cursor-pointer"
                >
                  {exportState === 'csv' ? (
                    <Check className="w-3 h-3 text-emerald-600" />
                  ) : (
                    <FileSpreadsheet className="w-3 h-3 text-[#D4A72C]" />
                  )}
                  <span>CSV</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="flex-1 min-w-0 pt-3">{children}</div>

      {footer && (
        <div className="mt-3 pt-2.5 border-t border-slate-100 text-[11px] text-[#52665A] flex flex-wrap items-center justify-between gap-2">
          {footer}
        </div>
      )}
    </div>
  );
};
