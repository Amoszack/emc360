import React, { useState } from 'react';
import { Download, Share, X, Smartphone, CheckCircle2 } from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
  className = '',
}) => {
  const { isInstallable, isInstalled, isIOS, promptInstall } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (!isInstallable && !isIOS) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          if (isInstallable) {
            promptInstall();
          } else if (isIOS) {
            setShowIOSGuide(true);
          }
        }}
        title="Install EMC 360 Field App on your phone or workstation"
        className={`inline-flex items-center gap-1.5 rounded-md border font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
          compact
            ? 'px-2.5 py-1.5 text-xs bg-[#0E3E21] hover:bg-[#16532D] border-[#1B5E20] text-emerald-100 hover:text-white'
            : 'px-3.5 py-2 text-xs bg-[#14532D] hover:bg-[#166534] border-emerald-500/40 text-white shadow-xs'
        } ${className}`}
      >
        <Smartphone className="w-3.5 h-3.5 text-[#D4A72C]" />
        <span>{compact ? 'Install App' : 'Install EMC 360 Mobile App'}</span>
      </button>

      {showIOSGuide && (
        <div className="fixed inset-0 z-[10000] bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-4">
          <div className="bg-white text-[#24332B] rounded-xl shadow-2xl border border-[#DCE3DE] max-w-sm w-full p-5 space-y-4 text-xs">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-lg bg-[#14532D] text-[#D4A72C] flex items-center justify-center shrink-0">
                  <Smartphone className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#14532D]">Install EMC 360 on iPhone / iPad</h3>
                  <p className="text-[11px] text-[#52665A]">Field Operations PWA Installation</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded"
                aria-label="Close guide"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <ol className="space-y-2.5 text-xs text-slate-700 leading-relaxed">
              <li className="flex items-start gap-2">
                <span className="w-5 h-5 rounded-full bg-emerald-100 text-[#14532D] font-bold text-[11px] flex items-center justify-center shrink-0">1</span>
                <span>
                  Tap the <strong className="inline-flex items-center gap-1 text-[#14532D]"><Share className="w-3.5 h-3.5" /> Share</strong> button in Safari&apos;s toolbar.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="w-5 h-5 rounded-full bg-emerald-100 text-[#14532D] font-bold text-[11px] flex items-center justify-center shrink-0">2</span>
                <span>
                  Scroll down and tap <strong className="text-[#14532D]">Add to Home Screen</strong>.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="w-5 h-5 rounded-full bg-emerald-100 text-[#14532D] font-bold text-[11px] flex items-center justify-center shrink-0">3</span>
                <span>
                  Tap <strong className="text-[#14532D]">Add</strong> to launch EMC 360 in full-screen standalone mode with offline field draft queueing.
                </span>
              </li>
            </ol>

            <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-900 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#14532D] shrink-0 mt-0.5" />
              <span>GPS location sharing remains strictly consent-based and only active when you explicitly start a work assignment session.</span>
            </div>

            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="w-full py-2 bg-[#14532D] hover:bg-[#166534] text-white font-semibold rounded-lg text-xs cursor-pointer"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </>
  );
};
