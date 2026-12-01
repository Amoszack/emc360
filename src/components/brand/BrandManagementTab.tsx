import React, { useState } from 'react';
import { useBrand, BrandColorTokens } from '../../context/BrandContext';
import { OfficialLetterhead } from './OfficialLetterhead';
import {
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Upload,
  RotateCcw,
  Palette,
  FileText,
  Printer,
  Sparkles,
  ExternalLink,
  Award,
  Layers,
  Check,
} from 'lucide-react';

export const BrandManagementTab: React.FC = () => {
  const {
    brand,
    activeCrestUrl,
    activeFlagUrl,
    updateColorToken,
    updateBrandField,
    uploadCustomAsset,
    removeCustomAsset,
    resetToDefaults,
    verificationRegistry,
  } = useBrand();

  const [activeTab, setActiveTab] = useState<'overview' | 'assets' | 'palette' | 'letterhead' | 'guidelines'>('overview');
  const [successMsg, setSuccessMsg] = useState('');
  const [customCrestUrlInput, setCustomCrestUrlInput] = useState('');
  const [customFlagUrlInput, setCustomFlagUrlInput] = useState('');

  // Sample letterhead preview options
  const [previewDocket, setPreviewDocket] = useState('OFFICE OF THE GOVERNOR');
  const [previewDocTitle, setPreviewDocTitle] = useState('EXECUTIVE CABINET DIRECTIVE NO. 04 OF 2026');
  const [previewSignatory, setPreviewSignatory] = useState('H.E. Wisley Rotich');
  const [previewTitle, setPreviewTitle] = useState('Governor, Elgeyo-Marakwet County');

  const showToast = (msg: string) => {
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg(''), 3000);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>, type: 'crest' | 'flag') => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      alert('Please upload a valid image file (PNG, JPG, SVG).');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        uploadCustomAsset(type, reader.result);
        showToast(`Custom ${type === 'crest' ? 'Coat of Arms' : 'County Flag'} updated successfully.`);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleApplyUrl = (type: 'crest' | 'flag') => {
    const url = type === 'crest' ? customCrestUrlInput.trim() : customFlagUrlInput.trim();
    if (!url) return;
    uploadCustomAsset(type, url);
    if (type === 'crest') setCustomCrestUrlInput('');
    if (type === 'flag') setCustomFlagUrlInput('');
    showToast(`Custom ${type === 'crest' ? 'Coat of Arms' : 'County Flag'} asset applied.`);
  };

  return (
    <div className="space-y-6">
      {/* Top Header Card */}
      <div className="bg-white rounded-lg border border-[#DCE3DE] p-5 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold text-[#D4A72C] uppercase tracking-wider">
                Official County Identity System
              </span>
              <span className="text-slate-300">·</span>
              <span className="text-xs text-[#52665A] font-mono">EMC 360 Governance Standard</span>
            </div>
            <h1 className="text-xl font-bold text-[#14532D] tracking-tight mt-0.5">
              County Brand & Visual Identity Management
            </h1>
            <p className="text-xs text-[#52665A] mt-1 max-w-2xl leading-relaxed">
              Authoritative emblems, verified coat of arms, county flag, motto, and configurable design tokens for Elgeyo-Marakwet County Government.
            </p>
          </div>

          <button
            onClick={() => {
              if (confirm('Reset all brand assets and color tokens to authoritative county defaults?')) {
                resetToDefaults();
                showToast('Brand configuration reset to official county defaults.');
              }
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#52665A] bg-[#F3F5F4] hover:bg-[#E8ECE9] border border-[#DCE3DE] rounded-md transition-colors self-start md:self-auto shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset to Official Defaults</span>
          </button>
        </div>

        {successMsg && (
          <div className="mt-3 p-2.5 bg-[#F0FDF4] border border-[#14532D]/30 text-[#14532D] text-xs rounded-md flex items-center gap-2 font-medium">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Tab Navigation */}
        <div className="mt-5 pt-3 border-t border-[#E8ECE9] flex items-center gap-1 overflow-x-auto text-xs font-medium">
          {[
            { id: 'overview', label: '1. Verified Specifications & Status' },
            { id: 'assets', label: '2. Asset Upload & Management' },
            { id: 'palette', label: '3. Color System & Tokens' },
            { id: 'letterhead', label: '4. Official Document Letterhead' },
            { id: 'guidelines', label: '5. Typography & Brand Rules' },
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`px-3 py-2 rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeTab === tab.id
                  ? 'bg-[#14532D] text-white font-semibold shadow-xs'
                  : 'text-[#52665A] hover:bg-[#F3F5F4] hover:text-[#24332B]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: OVERVIEW & VERIFIED SPECIFICATIONS */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Identity Showcase Banner */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Coat of Arms Card */}
            <div className="bg-white rounded-lg border border-[#DCE3DE] p-5 shadow-xs flex flex-col items-center text-center">
              <div className="relative mb-3 flex items-center justify-center">
                <img
                  src={activeCrestUrl}
                  alt="Official County Coat of Arms"
                  className="h-28 w-auto object-contain drop-shadow-md"
                  referrerPolicy="no-referrer"
                />
                <span className="absolute -bottom-1 -right-1 px-1.5 py-0.5 bg-[#14532D] text-white text-[9px] font-mono font-bold rounded-full">
                  Verified Official
                </span>
              </div>
              <h3 className="text-sm font-bold text-[#14532D]">Official County Coat of Arms</h3>
              <p className="text-[11px] text-[#52665A] mt-1 leading-relaxed">
                Authentic official coat of arms featuring crossed traditional spears, warrior shield, victorious marathon runner, Kalenjin motto 'KIBAGENGE KO KIMNON', agricultural bounty, traditional gourds (sotet), and 'COUNTY GOVERNMENT OF ELGEYO MARAKWET - COUNTY OF CHAMPIONS' scroll.
              </p>
              <div className="mt-3 pt-2.5 border-t border-[#E8ECE9] w-full text-left text-[11px] text-[#52665A] space-y-1 font-mono">
                <p><span className="text-slate-400">Act:</span> County Flag & Emblems 2014</p>
                <p><span className="text-slate-400">Status:</span> {brand.customCrestUrl ? 'Custom Override Active' : 'Official Asset Verified'}</p>
              </div>
            </div>

            {/* County Flag Card */}
            <div className="bg-white rounded-lg border border-[#DCE3DE] p-5 shadow-xs flex flex-col items-center text-center">
              <div className="relative mb-3 w-full max-w-[200px] aspect-3/2 rounded-md overflow-hidden border border-[#DCE3DE] shadow-xs">
                <img
                  src={activeFlagUrl}
                  alt="Elgeyo-Marakwet County Flag"
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
                <span className="absolute bottom-1 right-1 px-1.5 py-0.5 bg-[#14532D] text-white text-[9px] font-mono font-bold rounded-full">
                  Verified
                </span>
              </div>
              <h3 className="text-sm font-bold text-[#14532D]">Official County Flag</h3>
              <p className="text-[11px] text-[#52665A] mt-1 leading-relaxed">
                Horizontal tricolor featuring Ochre (top), White (center with emblem), and Forest Green (bottom).
              </p>
              <div className="mt-3 pt-2.5 border-t border-[#E8ECE9] w-full text-left text-[11px] text-[#52665A] space-y-1 font-mono">
                <p><span className="text-slate-400">Tricolor:</span> Ochre · White · Green</p>
                <p><span className="text-slate-400">Status:</span> {brand.customFlagUrl ? 'Custom Override Active' : 'Official Flag Verified'}</p>
              </div>
            </div>

            {/* Platform Identity Lockup */}
            <div className="bg-white rounded-lg border border-[#DCE3DE] p-5 shadow-xs flex flex-col justify-between">
              <div>
                <span className="text-[10px] font-bold text-[#D4A72C] uppercase tracking-wider">
                  Platform Core Identity
                </span>
                <h3 className="text-base font-bold text-[#14532D] mt-1">{brand.fullPlatformTitle}</h3>
                <div className="mt-3 space-y-2 text-xs">
                  <div>
                    <span className="text-[10px] uppercase text-slate-400 block font-mono">Institution</span>
                    <strong className="text-[#24332B]">{brand.institutionName}</strong>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase text-slate-400 block font-mono">County Motto</span>
                    <strong className="text-[#D4A72C] flex items-center gap-1">
                      <Award className="w-3.5 h-3.5 text-[#D4A72C]" />
                      {brand.countyMotto}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase text-slate-400 block font-mono">Platform Tagline</span>
                    <strong className="text-[#52665A]">{brand.platformTagline}</strong>
                  </div>
                </div>
              </div>
              <div className="pt-3 border-t border-[#E8ECE9] text-[11px] text-[#52665A] font-mono flex items-center justify-between">
                <span>County Code: 028</span>
                <span className="text-[#14532D] font-bold">Devolution Hub</span>
              </div>
            </div>
          </div>

          {/* Detailed Verification Audit Table */}
          <div className="bg-white rounded-lg border border-[#DCE3DE] overflow-hidden shadow-xs">
            <div className="p-4 border-b border-[#E8ECE9] bg-[#F3F5F4]/60">
              <h3 className="text-xs font-bold text-[#14532D] uppercase tracking-wider flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#14532D]" />
                Official Asset & Brand Specification Audit Registry
              </h3>
              <p className="text-[11px] text-[#52665A] mt-0.5">
                Clear verification status distinguishing statutory authentic assets from provisional digital UI settings.
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F3F5F4] text-[#52665A] font-medium border-b border-[#DCE3DE]">
                  <tr>
                    <th className="py-2.5 px-4">Brand Asset / Spec</th>
                    <th className="py-2.5 px-4">Verification Status</th>
                    <th className="py-2.5 px-4">Legal Source / Reference</th>
                    <th className="py-2.5 px-4">Specifications & Technical Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8ECE9]">
                  {verificationRegistry.map((item, idx) => (
                    <tr key={idx} className="hover:bg-slate-50 transition-colors">
                      <td className="py-3 px-4 font-semibold text-[#24332B]">
                        {item.name}
                      </td>
                      <td className="py-3 px-4">
                        {item.status === 'verified' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-emerald-50 text-emerald-800 text-[11px] font-semibold rounded border border-emerald-200">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            Verified Official
                          </span>
                        )}
                        {item.status === 'provisional' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-amber-50 text-amber-800 text-[11px] font-semibold rounded border border-amber-200">
                            <AlertCircle className="w-3 h-3 text-amber-600" />
                            Provisional UI Token
                          </span>
                        )}
                        {item.status === 'custom_uploaded' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-blue-50 text-blue-800 text-[11px] font-semibold rounded border border-blue-200">
                            <Upload className="w-3 h-3 text-blue-600" />
                            Custom Admin Upload
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px] text-[#52665A]">
                        {item.source}
                      </td>
                      <td className="py-3 px-4 text-[#52665A] text-[11px] max-w-md">
                        <p>{item.notes}</p>
                        <p className="text-[10px] text-slate-400 mt-0.5 font-mono">{item.specifications}</p>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: ASSET UPLOAD & MANAGEMENT */}
      {activeTab === 'assets' && (
        <div className="space-y-6">
          <div className="bg-white rounded-lg border border-[#DCE3DE] p-5 shadow-xs">
            <h3 className="text-sm font-bold text-[#14532D] mb-1">
              Administrator Asset Upload & Customization Control
            </h3>
            <p className="text-xs text-[#52665A] mb-5 leading-relaxed">
              If an authorized county identity variant is required or an updated high-resolution official vector becomes available, the County ICT Administrator can upload or link the asset here.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Crest Uploader */}
              <div className="p-4 rounded-lg border border-[#DCE3DE] bg-[#F3F5F4]/40 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-[#14532D] uppercase tracking-wider">
                    County Coat of Arms / Seal
                  </h4>
                  {brand.customCrestUrl && (
                    <button
                      onClick={() => {
                        removeCustomAsset('crest');
                        showToast('Reverted Coat of Arms to verified official crest.');
                      }}
                      className="text-[11px] text-rose-600 hover:text-rose-700 underline font-medium"
                    >
                      Revert to Official
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-4">
                  <img
                    src={activeCrestUrl}
                    alt="Active Crest Preview"
                    className="h-20 w-auto object-contain shrink-0 drop-shadow-xs"
                    referrerPolicy="no-referrer"
                  />
                  <div className="space-y-1.5 text-xs flex-1">
                    <p className="text-[11px] text-[#52665A]">
                      {brand.customCrestUrl ? 'Using custom administrator uploaded crest.' : 'Using verified official statutory coat of arms.'}
                    </p>
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#14532D] hover:bg-[#166534] text-white text-xs font-semibold rounded-md cursor-pointer transition-colors shadow-xs">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload New Image</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={e => handleFileUpload(e, 'crest')}
                      />
                    </label>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#DCE3DE] flex items-center gap-2">
                  <input
                    type="url"
                    placeholder="Or enter HTTPS image URL..."
                    value={customCrestUrlInput}
                    onChange={e => setCustomCrestUrlInput(e.target.value)}
                    className="flex-1 px-2.5 py-1.5 border border-[#DCE3DE] rounded text-xs bg-white focus:outline-hidden focus:border-[#14532D]"
                  />
                  <button
                    onClick={() => handleApplyUrl('crest')}
                    className="px-3 py-1.5 bg-slate-800 hover:bg-slate-900 text-white text-xs font-medium rounded transition-colors"
                  >
                    Apply URL
                  </button>
                </div>
              </div>

              {/* Flag Uploader */}
              <div className="p-4 rounded-lg border border-[#DCE3DE] bg-[#F3F5F4]/40 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-[#14532D] uppercase tracking-wider">
                    Official County Flag
                  </h4>
                  {brand.customFlagUrl && (
                    <button
                      onClick={() => {
                        removeCustomAsset('flag');
                        showToast('Reverted flag to verified official design.');
                      }}
                      className="text-[11px] text-rose-600 hover:text-rose-700 underline font-medium"
                    >
                      Revert to Official
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-4">
                  <div className="w-24 h-16 rounded overflow-hidden border border-[#DCE3DE] shadow-xs shrink-0">
                    <img
                      src={activeFlagUrl}
                      alt="Active Flag Preview"
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                  <div className="space-y-1.5 text-xs flex-1">
                    <p className="text-[11px] text-[#52665A]">
                      {brand.customFlagUrl ? 'Using custom administrator uploaded flag.' : 'Using verified official statutory flag tricolor.'}
                    </p>
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#14532D] hover:bg-[#166534] text-white text-xs font-semibold rounded-md cursor-pointer transition-colors shadow-xs">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload Flag Image</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={e => handleFileUpload(e, 'flag')}
                      />
                    </label>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#DCE3DE] flex items-center gap-2">
                  <input
                    type="url"
                    placeholder="Or enter HTTPS flag image URL..."
                    value={customFlagUrlInput}
                    onChange={e => setCustomFlagUrlInput(e.target.value)}
                    className="flex-1 px-2.5 py-1.5 border border-[#DCE3DE] rounded text-xs bg-white focus:outline-hidden focus:border-[#14532D]"
                  />
                  <button
                    onClick={() => handleApplyUrl('flag')}
                    className="px-3 py-1.5 bg-slate-800 hover:bg-slate-900 text-white text-xs font-medium rounded transition-colors"
                  >
                    Apply URL
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: COLOR SYSTEM & TOKENS */}
      {activeTab === 'palette' && (
        <div className="space-y-6">
          <div className="bg-white rounded-lg border border-[#DCE3DE] p-5 shadow-xs">
            <div className="flex items-center justify-between pb-3 border-b border-[#E8ECE9]">
              <div>
                <h3 className="text-sm font-bold text-[#14532D] flex items-center gap-2">
                  <Palette className="w-4 h-4 text-[#D4A72C]" />
                  Provisional Interface Design Tokens
                </h3>
                <p className="text-xs text-[#52665A] mt-0.5">
                  These tokens govern navigation bars, major action buttons, cards, typography, and borders throughout EMC 360.
                </p>
              </div>
              <button
                onClick={() => {
                  updateColorToken('primary', '#14532D');
                  updateColorToken('primaryHover', '#166534');
                  updateColorToken('primaryDark', '#052E16');
                  updateColorToken('gold', '#D4A72C');
                  updateColorToken('goldHover', '#B88E1C');
                  updateColorToken('background', '#F3F5F4');
                  updateColorToken('text', '#24332B');
                  updateColorToken('border', '#DCE3DE');
                  updateColorToken('ochre', '#8B4513');
                  showToast('Color palette restored to provisional county tokens.');
                }}
                className="px-2.5 py-1 text-xs text-[#52665A] bg-[#F3F5F4] hover:bg-[#E8ECE9] rounded border border-[#DCE3DE] transition-colors"
              >
                Reset Colors
              </button>
            </div>

            <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {/* Primary Forest Green */}
              <div className="p-3.5 rounded-lg border border-[#DCE3DE] bg-[#F3F5F4]/30 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#24332B]">Primary Forest Green</span>
                  <div className="w-6 h-6 rounded border border-slate-300" style={{ backgroundColor: brand.colors.primary }} />
                </div>
                <p className="text-[10px] text-[#52665A]">Main navigation, primary buttons, headers</p>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={brand.colors.primary}
                    onChange={e => updateColorToken('primary', e.target.value)}
                    className="w-7 h-7 rounded border border-slate-300 cursor-pointer p-0"
                  />
                  <input
                    type="text"
                    value={brand.colors.primary}
                    onChange={e => updateColorToken('primary', e.target.value)}
                    className="flex-1 px-2 py-1 text-xs font-mono border border-[#DCE3DE] rounded bg-white"
                  />
                </div>
              </div>

              {/* Gold Accent */}
              <div className="p-3.5 rounded-lg border border-[#DCE3DE] bg-[#F3F5F4]/30 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#24332B]">Gold Accent</span>
                  <div className="w-6 h-6 rounded border border-slate-300" style={{ backgroundColor: brand.colors.gold }} />
                </div>
                <p className="text-[10px] text-[#52665A]">Restrained highlights, active tab indicators, borders</p>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={brand.colors.gold}
                    onChange={e => updateColorToken('gold', e.target.value)}
                    className="w-7 h-7 rounded border border-slate-300 cursor-pointer p-0"
                  />
                  <input
                    type="text"
                    value={brand.colors.gold}
                    onChange={e => updateColorToken('gold', e.target.value)}
                    className="flex-1 px-2 py-1 text-xs font-mono border border-[#DCE3DE] rounded bg-white"
                  />
                </div>
              </div>

              {/* Flag Ochre / Earth Brown */}
              <div className="p-3.5 rounded-lg border border-[#DCE3DE] bg-[#F3F5F4]/30 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#24332B]">Flag Ochre (Earth Brown)</span>
                  <div className="w-6 h-6 rounded border border-slate-300" style={{ backgroundColor: brand.colors.ochre }} />
                </div>
                <p className="text-[10px] text-[#52665A]">Official flag top band, heritage accents</p>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={brand.colors.ochre}
                    onChange={e => updateColorToken('ochre', e.target.value)}
                    className="w-7 h-7 rounded border border-slate-300 cursor-pointer p-0"
                  />
                  <input
                    type="text"
                    value={brand.colors.ochre}
                    onChange={e => updateColorToken('ochre', e.target.value)}
                    className="flex-1 px-2 py-1 text-xs font-mono border border-[#DCE3DE] rounded bg-white"
                  />
                </div>
              </div>

              {/* Dark Text */}
              <div className="p-3.5 rounded-lg border border-[#DCE3DE] bg-[#F3F5F4]/30 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#24332B]">Dark Text</span>
                  <div className="w-6 h-6 rounded border border-slate-300" style={{ backgroundColor: brand.colors.text }} />
                </div>
                <p className="text-[10px] text-[#52665A]">High-contrast body prose and headings</p>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={brand.colors.text}
                    onChange={e => updateColorToken('text', e.target.value)}
                    className="w-7 h-7 rounded border border-slate-300 cursor-pointer p-0"
                  />
                  <input
                    type="text"
                    value={brand.colors.text}
                    onChange={e => updateColorToken('text', e.target.value)}
                    className="flex-1 px-2 py-1 text-xs font-mono border border-[#DCE3DE] rounded bg-white"
                  />
                </div>
              </div>

              {/* Light Background */}
              <div className="p-3.5 rounded-lg border border-[#DCE3DE] bg-[#F3F5F4]/30 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#24332B]">Light Background</span>
                  <div className="w-6 h-6 rounded border border-slate-300" style={{ backgroundColor: brand.colors.background }} />
                </div>
                <p className="text-[10px] text-[#52665A]">Main canvas background surface</p>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={brand.colors.background}
                    onChange={e => updateColorToken('background', e.target.value)}
                    className="w-7 h-7 rounded border border-slate-300 cursor-pointer p-0"
                  />
                  <input
                    type="text"
                    value={brand.colors.background}
                    onChange={e => updateColorToken('background', e.target.value)}
                    className="flex-1 px-2 py-1 text-xs font-mono border border-[#DCE3DE] rounded bg-white"
                  />
                </div>
              </div>

              {/* Borders */}
              <div className="p-3.5 rounded-lg border border-[#DCE3DE] bg-[#F3F5F4]/30 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#24332B]">Borders & Dividers</span>
                  <div className="w-6 h-6 rounded border border-slate-300" style={{ backgroundColor: brand.colors.border }} />
                </div>
                <p className="text-[10px] text-[#52665A]">Structural boundaries and card borders</p>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={brand.colors.border}
                    onChange={e => updateColorToken('border', e.target.value)}
                    className="w-7 h-7 rounded border border-slate-300 cursor-pointer p-0"
                  />
                  <input
                    type="text"
                    value={brand.colors.border}
                    onChange={e => updateColorToken('border', e.target.value)}
                    className="flex-1 px-2 py-1 text-xs font-mono border border-[#DCE3DE] rounded bg-white"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: OFFICIAL DOCUMENT LETTERHEAD PREVIEW */}
      {activeTab === 'letterhead' && (
        <div className="space-y-6">
          <div className="bg-white rounded-lg border border-[#DCE3DE] p-5 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E8ECE9]">
              <div>
                <h3 className="text-sm font-bold text-[#14532D] flex items-center gap-2">
                  <FileText className="w-4 h-4 text-[#D4A72C]" />
                  Official County Letterhead & Printable Document Template
                </h3>
                <p className="text-xs text-[#52665A] mt-0.5">
                  Standardized ceremonial masthead, watermark, tricolor ribbon, and signatory block for executive orders and reports.
                </p>
              </div>

              <button
                onClick={() => window.print()}
                className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#14532D] hover:bg-[#166534] rounded-md transition-colors shadow-xs self-start sm:self-auto shrink-0"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Document</span>
              </button>
            </div>

            {/* Letterhead Controls */}
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs mb-6">
              <div>
                <label className="block text-[11px] font-medium text-[#52665A] mb-1">Docket / Department</label>
                <select
                  value={previewDocket}
                  onChange={e => setPreviewDocket(e.target.value)}
                  className="w-full bg-[#F3F5F4] border border-[#DCE3DE] rounded px-2.5 py-1.5 text-xs text-[#24332B]"
                >
                  <option value="OFFICE OF THE GOVERNOR">Office of the Governor</option>
                  <option value="DEPARTMENT OF ROADS, TRANSPORT & PUBLIC WORKS">Department of Roads, Transport & Public Works</option>
                  <option value="DEPARTMENT OF WATER, ENVIRONMENT & CLIMATE CHANGE">Department of Water, Environment & Climate Change</option>
                  <option value="DEPARTMENT OF HEALTH SERVICES">Department of Health Services</option>
                  <option value="DEPARTMENT OF AGRICULTURE & LIVESTOCK">Department of Agriculture & Livestock</option>
                  <option value="DEPARTMENT OF FINANCE & ECONOMIC PLANNING">Department of Finance & Economic Planning</option>
                  <option value="DEPARTMENT OF YOUTH, SPORTS, CULTURE & SOCIAL SERVICES">Department of Youth, Sports, Culture & Social Services</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#52665A] mb-1">Document Subject</label>
                <input
                  type="text"
                  value={previewDocTitle}
                  onChange={e => setPreviewDocTitle(e.target.value)}
                  className="w-full bg-[#F3F5F4] border border-[#DCE3DE] rounded px-2.5 py-1.5 text-xs text-[#24332B]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#52665A] mb-1">Signatory Name</label>
                <input
                  type="text"
                  value={previewSignatory}
                  onChange={e => setPreviewSignatory(e.target.value)}
                  className="w-full bg-[#F3F5F4] border border-[#DCE3DE] rounded px-2.5 py-1.5 text-xs text-[#24332B]"
                />
              </div>
            </div>

            {/* Interactive Live Preview */}
            <OfficialLetterhead
              departmentTitle={previewDocket}
              documentTitle={previewDocTitle}
              signatoryName={previewSignatory}
              signatoryTitle={previewTitle}
            >
              <p>
                <strong>TO ALL COUNTY EXECUTIVE COMMITTEE MEMBERS, CHIEF OFFICERS, AND DIRECTORS:</strong>
              </p>
              <p>
                Pursuant to the Constitution of Kenya 2010 and the County Governments Act, this statutory communication conveys the quarterly project delivery schedule for capital infrastructure investments across Keiyo North, Keiyo South, Marakwet East, and Marakwet West sub-counties.
              </p>
              <div className="p-3 bg-[#F3F5F4] rounded border border-[#DCE3DE] font-mono text-xs space-y-1">
                <p>1. Kamariny Stadium Rehabilitation (IAAF Synthetic Track Layering): <strong>88% Delivered</strong></p>
                <p>2. Kerio Valley Gravity Furrows & Water Intake Expansion: <strong>92% Delivered</strong></p>
                <p>3. Iten County Referral Hospital Modern Surgical Wing: <strong>96% Delivered</strong></p>
              </div>
              <p>
                All departmental monitoring entries and field inspections must be verified in the EMC 360 portal prior to statutory reporting to the County Assembly.
              </p>
            </OfficialLetterhead>
          </div>
        </div>
      )}

      {/* TAB 5: TYPOGRAPHY & BRAND RULES */}
      {activeTab === 'guidelines' && (
        <div className="space-y-6">
          <div className="bg-white rounded-lg border border-[#DCE3DE] p-5 shadow-xs space-y-4">
            <h3 className="text-sm font-bold text-[#14532D]">
              County Brand Guidelines & Visual Discipline
            </h3>
            <p className="text-xs text-[#52665A] leading-relaxed">
              Rules governing official seal integrity, clear space, typography hierarchy, and platform identity across all web interfaces and printed reports.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="p-4 rounded-lg border border-[#DCE3DE] bg-[#F3F5F4]/40 space-y-2">
                <h4 className="font-bold text-[#14532D] uppercase tracking-wider text-[11px]">
                  Coat of Arms Usage Rules
                </h4>
                <ul className="space-y-1.5 text-[#52665A] list-disc list-inside">
                  <li>Never stretch, distort, or alter the proportions of the circular crest.</li>
                  <li>Maintain a clear space around the emblem equal to at least 25% of the crest diameter.</li>
                  <li>Do not superimpose arbitrary neon drop-shadows or glow effects.</li>
                  <li>The crest must always be accompanied by "County Government of Elgeyo-Marakwet" or "EMC 360".</li>
                </ul>
              </div>

              <div className="p-4 rounded-lg border border-[#DCE3DE] bg-[#F3F5F4]/40 space-y-2">
                <h4 className="font-bold text-[#14532D] uppercase tracking-wider text-[11px]">
                  Typography & Numerical Alignment
                </h4>
                <ul className="space-y-1.5 text-[#52665A] list-disc list-inside">
                  <li><strong>Main Headings & KPIs:</strong> Inter Bold (700) with tabular numerals for statistics.</li>
                  <li><strong>Section Headings & Buttons:</strong> Inter SemiBold (600) across cards and actions.</li>
                  <li><strong>Navigation & GIS Labels:</strong> Inter Medium (500); Body & Tables: Inter Regular (400) or Medium (500) with <code className="bg-white px-1 rounded border">tabular-nums</code>.</li>
                  <li>All currency figures must include explicit currency code (e.g. <code className="bg-white px-1 rounded border">KES 285,000,000</code>).</li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
