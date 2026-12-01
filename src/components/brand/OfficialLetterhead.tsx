import React from 'react';
import { useBrand } from '../../context/BrandContext';
import { ShieldCheck, Award, CheckCircle2 } from 'lucide-react';

interface OfficialLetterheadProps {
  departmentTitle?: string;
  documentTitle: string;
  referenceNumber?: string;
  date?: string;
  classification?: 'Confidential' | 'Official County Document' | 'Internal Executive Memo' | 'Public Statutory Notice';
  signatoryName?: string;
  signatoryTitle?: string;
  showWatermark?: boolean;
  children?: React.ReactNode;
}

export const OfficialLetterhead: React.FC<OfficialLetterheadProps> = ({
  departmentTitle = 'OFFICE OF THE GOVERNOR',
  documentTitle,
  referenceNumber,
  date = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }),
  classification = 'Official County Document',
  signatoryName,
  signatoryTitle,
  showWatermark = true,
  children,
}) => {
  const { brand, activeCrestUrl } = useBrand();
  const generatedRef = referenceNumber || `EMC/ADM/${new Date().getFullYear()}/${Math.floor(1000 + Math.random() * 9000)}`;

  return (
    <div className="relative bg-white text-[#24332B] rounded-lg border border-[#DCE3DE] shadow-xs p-6 md:p-8 font-sans overflow-hidden print:border-none print:shadow-none print:p-0">
      {/* Background Watermark */}
      {showWatermark && (
        <div
          className="absolute inset-0 flex items-center justify-center opacity-[0.035] pointer-events-none select-none"
          aria-hidden="true"
        >
          <img
            src={activeCrestUrl}
            alt=""
            className="w-96 h-96 object-contain"
            referrerPolicy="no-referrer"
          />
        </div>
      )}

      {/* Official County Header Lockup */}
      <div className="relative z-10 border-b-2 border-[#14532D] pb-4 mb-6">
        <div className="flex items-start justify-between gap-4">
          {/* Left: Coat of Arms */}
          <div className="flex items-center gap-4">
            <img
              src={activeCrestUrl}
              alt="County Government of Elgeyo-Marakwet Coat of Arms"
              className="h-20 md:h-24 w-auto object-contain shrink-0 drop-shadow-xs"
              referrerPolicy="no-referrer"
            />
            <div className="space-y-0.5">
              <p className="text-[11px] font-bold tracking-widest text-[#52665A] uppercase">
                REPUBLIC OF KENYA
              </p>
              <h2 className="text-base md:text-lg font-bold text-[#14532D] tracking-tight uppercase leading-snug">
                COUNTY GOVERNMENT OF ELGEYO-MARAKWET
              </h2>
              <p className="text-xs font-bold text-[#D4A72C] tracking-wide uppercase">
                {departmentTitle}
              </p>
              <p className="text-[10px] text-[#52665A]">
                P.O. Box 220 - 30700, Iten, Kenya · County Code 028 · info@elgeyomarakwet.go.ke
              </p>
            </div>
          </div>

          {/* Right: Motto & Official Seal Badge */}
          <div className="text-right hidden sm:flex flex-col items-end shrink-0">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#F0FDF4] text-[#14532D] border border-[#14532D]/30 rounded text-[10px] font-mono font-bold uppercase tracking-wider">
              <ShieldCheck className="w-3 h-3 text-[#14532D]" />
              {classification}
            </span>
            <span className="text-[11px] font-bold text-[#14532D] mt-1.5 flex items-center gap-1">
              <Award className="w-3.5 h-3.5 text-[#D4A72C]" />
              {brand.countyMotto}
            </span>
            <span className="text-[9px] text-[#52665A] font-mono mt-0.5">
              EMC 360 Verified Record
            </span>
          </div>
        </div>

        {/* Flag Tricolor Ribbon Divider */}
        <div className="mt-4 flex h-1 w-full rounded-full overflow-hidden shadow-xs">
          <div className="w-1/3 bg-[#8B4513]" title="Ochre (Top flag band)" />
          <div className="w-1/3 bg-white border-y border-slate-200" title="White (Middle flag band)" />
          <div className="w-1/3 bg-[#14532D]" title="Forest Green (Bottom flag band)" />
        </div>
      </div>

      {/* Document Metadata Bar */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 text-xs text-[#52665A] font-mono mb-6 pb-3 border-b border-[#E8ECE9]">
        <div>
          <span className="text-[10px] uppercase text-slate-400">Ref:</span>{' '}
          <strong className="text-[#24332B]">{generatedRef}</strong>
        </div>
        <div>
          <span className="text-[10px] uppercase text-slate-400">Date:</span>{' '}
          <strong className="text-[#24332B]">{date}</strong>
        </div>
        <div>
          <span className="text-[10px] uppercase text-slate-400">Platform:</span>{' '}
          <strong className="text-[#14532D]">EMC 360 Core</strong>
        </div>
      </div>

      {/* Document Title */}
      <div className="relative z-10 mb-6">
        <h1 className="text-lg md:text-xl font-bold text-[#14532D] tracking-tight">
          {documentTitle}
        </h1>
        <p className="text-xs text-[#52665A] mt-0.5">
          {brand.platformTagline}
        </p>
      </div>

      {/* Document Body Content */}
      <div className="relative z-10 text-xs md:text-sm text-[#24332B] leading-relaxed space-y-4">
        {children}
      </div>

      {/* Signatory & County Seal Block */}
      {signatoryName && (
        <div className="relative z-10 mt-10 pt-6 border-t border-[#DCE3DE] flex flex-wrap items-end justify-between gap-6">
          <div className="space-y-1">
            <p className="text-[11px] text-[#52665A] uppercase font-mono tracking-wider">Authorized Signatory</p>
            <div className="h-10 flex items-center">
              <span className="text-base text-[#14532D] font-semibold tracking-tight">
                {signatoryName}
              </span>
            </div>
            <p className="text-xs font-bold text-[#24332B]">{signatoryName}</p>
            <p className="text-[11px] text-[#52665A]">{signatoryTitle || 'Authorized Official, EMC'}</p>
          </div>

          <div className="p-3 bg-[#F3F5F4] rounded-md border border-[#DCE3DE] flex items-center gap-3 text-xs">
            <div className="w-8 h-8 rounded-full bg-[#14532D] text-[#D4A72C] flex items-center justify-center font-bold text-xs shrink-0 shadow-xs">
              028
            </div>
            <div>
              <p className="font-bold text-[#14532D] flex items-center gap-1 text-[11px]">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                Officially Verified Document
              </p>
              <p className="text-[10px] text-[#52665A]">County Government of Elgeyo-Marakwet</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
