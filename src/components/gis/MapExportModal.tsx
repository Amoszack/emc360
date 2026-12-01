import React, { useState } from 'react';
import {
  Download,
  Copy,
  Check,
  X,
  FileImage,
  Layers,
  Sparkles,
  Compass,
  Maximize2,
  ShieldCheck,
  Printer,
  Eye,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import type L from 'leaflet';
import {
  exportMapToHighResPng,
  downloadMapBlob,
  copyMapBlobToClipboard,
  MapExportOptions,
  MapExportResult,
} from '../../lib/mapExport';

interface MapExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  mapElement: HTMLElement | null;
  mapInstance: L.Map | null;
  subCounty: string;
  activeLayers: {
    boundaries: boolean;
    roads: boolean;
    water: boolean;
    health: boolean;
    education: boolean;
    agriculture: boolean;
    civic: boolean;
    projects: boolean;
    incidents: boolean;
    other?: boolean;
  };
  totalFeaturesCount: number;
  incidentsCount: number;
  basemapLabel: string;
}

export const MapExportModal: React.FC<MapExportModalProps> = ({
  isOpen,
  onClose,
  mapElement,
  mapInstance,
  subCounty,
  activeLayers,
  totalFeaturesCount,
  incidentsCount,
  basemapLabel,
}) => {
  const [resolution, setResolution] = useState<'1x' | '2x' | '3x'>('2x');
  const [includeCartouche, setIncludeCartouche] = useState<boolean>(true);
  const [includeLegend, setIncludeLegend] = useState<boolean>(true);
  const [includeScaleAndCompass, setIncludeScaleAndCompass] = useState<boolean>(true);
  const [includeCoordinatesGrid, setIncludeCoordinatesGrid] = useState<boolean>(true);
  const [customMapTitle, setCustomMapTitle] = useState<string>(
    subCounty !== 'all'
      ? `${subCounty.toUpperCase()} INFRASTRUCTURE & CADASTRAL ASSETS`
      : 'ELGEYO-MARAKWET COUNTY SPATIAL INFRASTRUCTURE REGISTER'
  );

  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [exportProgress, setExportProgress] = useState<string>('');
  const [exportResult, setExportResult] = useState<MapExportResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState<boolean>(false);

  if (!isOpen) return null;

  // Active layer labels for Legend
  const activeLayerLabels: string[] = [];
  if (activeLayers.boundaries) activeLayerLabels.push('Sub-County Boundaries');
  if (activeLayers.roads) activeLayerLabels.push('Roads & Bridges');
  if (activeLayers.water) activeLayerLabels.push('Water Pipelines & Schemes');
  if (activeLayers.health) activeLayerLabels.push('Hospitals & Health Centres');
  if (activeLayers.education) activeLayerLabels.push('Schools, TVETs & Hubs');
  if (activeLayers.agriculture) activeLayerLabels.push('Agri Hubs & Markets');
  if (activeLayers.civic) activeLayerLabels.push('Civic Facilities & Stadiums');
  if (activeLayers.incidents && incidentsCount > 0) activeLayerLabels.push('Incident & Disruption Alerts');

  const handleGenerateExport = async () => {
    if (!mapElement) {
      setErrorMsg('Map viewport reference is not available.');
      return;
    }

    try {
      setIsExporting(true);
      setErrorMsg(null);
      setCopied(false);
      setExportProgress('Rasterizing map layers and vector overlays...');

      const options: MapExportOptions = {
        resolution,
        includeCartouche,
        includeLegend,
        includeScaleAndCompass,
        includeCoordinatesGrid,
        subCountyTitle: subCounty !== 'all' ? `${subCounty} Sub-County` : 'All 4 Sub-Counties (County-wide)',
        basemapName: basemapLabel,
        activeLayerLabels,
        totalFeaturesCount,
        incidentsCount,
        customMapTitle: customMapTitle.trim() || undefined,
      };

      // Allow UI to update progress
      await new Promise(r => setTimeout(r, 60));
      setExportProgress('Composing high-resolution cartographic cartouche...');

      const result = await exportMapToHighResPng(mapElement, mapInstance, options);
      setExportResult(result);
      setExportProgress('');
    } catch (err: any) {
      console.error('Map export error:', err);
      setErrorMsg(err.message || 'Failed to export high-resolution map image.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleDownload = () => {
    if (!exportResult) return;
    downloadMapBlob(exportResult.blob, exportResult.filename);
  };

  const handleCopyToClipboard = async () => {
    if (!exportResult) return;
    const success = await copyMapBlobToClipboard(exportResult.blob);
    if (success) {
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
    } else {
      setErrorMsg('Direct image clipboard copying is not supported in this browser; please use Download.');
    }
  };

  return (
    <div className="fixed inset-0 z-[9999] bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 overflow-y-auto">
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden text-xs my-auto">
        {/* Header */}
        <div className="p-4 bg-[#0F2444] text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-[#D4A72C]/20 border border-[#D4A72C]/40 rounded-lg">
              <FileImage className="w-5 h-5 text-[#D4A72C]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-sm text-white">Export High-Resolution Map View (PNG)</h3>
                <span className="px-2 py-0.5 bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 rounded text-[10px] font-mono font-bold">
                  High-DPI Cartography
                </span>
              </div>
              <p className="text-[11px] text-slate-300 mt-0.5">
                Generate high-resolution PNG prints with active vector layers, official county cartouche, and calibrated marginalia.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white hover:bg-white/10 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div className="flex-1 text-[11px]">{errorMsg}</div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left Column: Export Configuration */}
            <div className="lg:col-span-7 space-y-4">
              {/* Resolution Options */}
              <div className="space-y-2">
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                  <Maximize2 className="w-3.5 h-3.5 text-[#0F2444]" />
                  <span>Export Resolution & Quality</span>
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setResolution('1x');
                      setExportResult(null);
                    }}
                    className={`p-3 rounded-lg border text-left transition-all ${
                      resolution === '1x'
                        ? 'border-[#0F2444] bg-[#0F2444]/5 ring-2 ring-[#0F2444]/20'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-0.5">
                      <span className="font-bold text-slate-800 text-xs">Standard (1x)</span>
                      {resolution === '1x' && <Check className="w-3.5 h-3.5 text-[#0F2444]" />}
                    </div>
                    <span className="text-[10px] text-slate-500 block">1080p Web Scale</span>
                    <span className="text-[9px] font-mono text-emerald-700 font-semibold block mt-1">~1.5 MB · Fast</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setResolution('2x');
                      setExportResult(null);
                    }}
                    className={`p-3 rounded-lg border text-left transition-all relative ${
                      resolution === '2x'
                        ? 'border-[#0F2444] bg-[#0F2444]/5 ring-2 ring-[#0F2444]/20'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <span className="absolute -top-2 right-2 px-1.5 py-0.2 bg-[#D4A72C] text-slate-950 text-[9px] font-bold rounded shadow-2xs">
                      Recommended
                    </span>
                    <div className="flex items-center justify-between mb-0.5">
                      <span className="font-bold text-slate-800 text-xs">Executive (2x)</span>
                      {resolution === '2x' && <Check className="w-3.5 h-3.5 text-[#0F2444]" />}
                    </div>
                    <span className="text-[10px] text-slate-500 block">2K Ultra-Sharp</span>
                    <span className="text-[9px] font-mono text-indigo-700 font-semibold block mt-1">~4.5 MB · Crisp</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setResolution('3x');
                      setExportResult(null);
                    }}
                    className={`p-3 rounded-lg border text-left transition-all ${
                      resolution === '3x'
                        ? 'border-[#0F2444] bg-[#0F2444]/5 ring-2 ring-[#0F2444]/20'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-0.5">
                      <span className="font-bold text-slate-800 text-xs">Print CAD (3x)</span>
                      {resolution === '3x' && <Check className="w-3.5 h-3.5 text-[#0F2444]" />}
                    </div>
                    <span className="text-[10px] text-slate-500 block">300 DPI / 4K</span>
                    <span className="text-[9px] font-mono text-purple-700 font-semibold block mt-1">~9.5 MB · Max Detail</span>
                  </button>
                </div>
              </div>

              {/* Map Title Customization */}
              <div className="space-y-1.5">
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                  Map Title & Cartouche Heading
                </label>
                <input
                  type="text"
                  value={customMapTitle}
                  onChange={e => {
                    setCustomMapTitle(e.target.value);
                    setExportResult(null);
                  }}
                  placeholder="e.g. ELGEYO-MARAKWET SPATIAL INFRASTRUCTURE REGISTER"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 focus:outline-hidden focus:border-[#0F2444] bg-slate-50 focus:bg-white"
                />
              </div>

              {/* Cartographic Overlays & Marginalia Options */}
              <div className="space-y-2">
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#0F2444]" />
                  <span>Cartographic Elements & Marginalia</span>
                </label>
                <div className="bg-slate-50 border border-slate-200 rounded-lg divide-y divide-slate-100 p-2 space-y-1">
                  <label className="flex items-center justify-between p-2 hover:bg-white rounded cursor-pointer transition-colors">
                    <div className="space-y-0.5">
                      <span className="font-semibold text-slate-800 text-xs block">
                        Official County Executive Header Banner
                      </span>
                      <span className="text-[10px] text-slate-500 block">
                        Includes County Emblem, Department Title, WGS84 Geodetic Datum & Verification Seal
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={includeCartouche}
                      onChange={e => {
                        setIncludeCartouche(e.target.checked);
                        setExportResult(null);
                      }}
                      className="w-4 h-4 text-[#0F2444] rounded border-slate-300 focus:ring-[#0F2444]"
                    />
                  </label>

                  <label className="flex items-center justify-between p-2 hover:bg-white rounded cursor-pointer transition-colors">
                    <div className="space-y-0.5">
                      <span className="font-semibold text-slate-800 text-xs block">
                        Active Spatial Infrastructure Legend
                      </span>
                      <span className="text-[10px] text-slate-500 block">
                        Color-coded legend box showing active layers ({activeLayerLabels.length} active) and asset counts
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={includeLegend}
                      onChange={e => {
                        setIncludeLegend(e.target.checked);
                        setExportResult(null);
                      }}
                      className="w-4 h-4 text-[#0F2444] rounded border-slate-300 focus:ring-[#0F2444]"
                    />
                  </label>

                  <label className="flex items-center justify-between p-2 hover:bg-white rounded cursor-pointer transition-colors">
                    <div className="space-y-0.5">
                      <span className="font-semibold text-slate-800 text-xs block">
                        Graphic North Arrow & Calibrated Metric Scale Bar
                      </span>
                      <span className="text-[10px] text-slate-500 block">
                        Dynamically scaled metric bar calibrated to current Leaflet zoom distance
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={includeScaleAndCompass}
                      onChange={e => {
                        setIncludeScaleAndCompass(e.target.checked);
                        setExportResult(null);
                      }}
                      className="w-4 h-4 text-[#0F2444] rounded border-slate-300 focus:ring-[#0F2444]"
                    />
                  </label>

                  <label className="flex items-center justify-between p-2 hover:bg-white rounded cursor-pointer transition-colors">
                    <div className="space-y-0.5">
                      <span className="font-semibold text-slate-800 text-xs block">
                        Neatline Frame & WGS84 Extent Coordinate Ticks
                      </span>
                      <span className="text-[10px] text-slate-500 block">
                        Outer framing tick-marks with bounding North, South, East, West coordinates
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={includeCoordinatesGrid}
                      onChange={e => {
                        setIncludeCoordinatesGrid(e.target.checked);
                        setExportResult(null);
                      }}
                      className="w-4 h-4 text-[#0F2444] rounded border-slate-300 focus:ring-[#0F2444]"
                    />
                  </label>
                </div>
              </div>

              {/* Active Layers Information Badge */}
              <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-lg">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="font-bold text-emerald-900 text-xs flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-emerald-700" />
                    <span>Included Overlay Layers ({activeLayerLabels.length})</span>
                  </span>
                  <span className="text-[10px] font-mono text-emerald-800 font-semibold">
                    {totalFeaturesCount} Assets Visible
                  </span>
                </div>
                <div className="flex flex-wrap gap-1">
                  {activeLayerLabels.map(label => (
                    <span
                      key={label}
                      className="px-2 py-0.5 bg-white border border-emerald-200 rounded text-[10px] text-emerald-800 font-medium shadow-2xs"
                    >
                      {label}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Right Column: Generation Action & Image Preview */}
            <div className="lg:col-span-5 flex flex-col justify-between space-y-4 bg-slate-50 p-4 rounded-xl border border-slate-200">
              <div className="space-y-3">
                <span className="font-bold text-slate-800 text-xs uppercase tracking-wider block">
                  Export Raster Preview
                </span>

                {/* Preview Window or Placeholder */}
                {exportResult ? (
                  <div className="space-y-2">
                    <div className="w-full max-h-56 overflow-hidden rounded-lg border-2 border-[#D4A72C] shadow-md bg-slate-900 relative group">
                      <img
                        src={exportResult.dataUrl}
                        alt="Exported High-Res Map"
                        className="w-full h-full object-contain"
                      />
                      <div className="absolute bottom-2 right-2 bg-black/80 text-white font-mono text-[9px] px-2 py-0.5 rounded">
                        {exportResult.width} × {exportResult.height} px
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-600 font-mono">
                      <span>Format: PNG (Lossless)</span>
                      <span>Size: {(exportResult.blob.size / (1024 * 1024)).toFixed(2)} MB</span>
                    </div>
                  </div>
                ) : (
                  <div className="w-full h-56 rounded-lg border-2 border-dashed border-slate-300 bg-white flex flex-col items-center justify-center p-4 text-center">
                    {isExporting ? (
                      <div className="space-y-2 flex flex-col items-center">
                        <Loader2 className="w-8 h-8 text-[#0F2444] animate-spin" />
                        <span className="font-bold text-slate-800 text-xs">{exportProgress}</span>
                        <span className="text-[10px] text-slate-400">Rendering high-resolution raster tiles...</span>
                      </div>
                    ) : (
                      <div className="space-y-2 flex flex-col items-center">
                        <FileImage className="w-10 h-10 text-slate-300" />
                        <span className="font-bold text-slate-700 text-xs">Ready to Generate High-Res PNG</span>
                        <p className="text-[10px] text-slate-400 max-w-[200px]">
                          Click below to rasterize the active map view, vector polygons, and infrastructure overlays.
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {/* Scope & Basemap Specs */}
                <div className="p-2.5 bg-white rounded-lg border border-slate-200 space-y-1 text-[11px]">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Jurisdiction:</span>
                    <span className="font-semibold text-slate-800">{subCounty !== 'all' ? subCounty : 'County-wide'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Active Basemap:</span>
                    <span className="font-semibold text-slate-800">{basemapLabel}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Infrastructure Alerts:</span>
                    <span className="font-semibold text-rose-700">{incidentsCount} active</span>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="space-y-2 pt-2 border-t border-slate-200">
                {!exportResult ? (
                  <button
                    type="button"
                    onClick={handleGenerateExport}
                    disabled={isExporting}
                    className="w-full py-2.5 px-4 bg-[#0F2444] hover:bg-[#183B70] text-white rounded-lg font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition-colors disabled:opacity-50"
                  >
                    {isExporting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin text-[#D4A72C]" />
                        <span>Generating High-Res PNG...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4 text-[#D4A72C]" />
                        <span>Generate High-Res PNG ({resolution})</span>
                      </>
                    )}
                  </button>
                ) : (
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={handleDownload}
                      className="w-full py-2.5 px-4 bg-[#D4A72C] hover:bg-[#C5A059] text-slate-950 rounded-lg font-bold text-xs flex items-center justify-center gap-2 shadow-md transition-colors"
                    >
                      <Download className="w-4 h-4" />
                      <span>Download High-Res PNG</span>
                    </button>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleCopyToClipboard}
                        className="flex-1 py-2 px-3 bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 rounded-lg font-semibold text-[11px] flex items-center justify-center gap-1.5 transition-colors"
                      >
                        {copied ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                            <span className="text-emerald-700 font-bold">Copied to Clipboard!</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5 text-slate-500" />
                            <span>Copy Image</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={handleGenerateExport}
                        disabled={isExporting}
                        className="py-2 px-3 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-lg font-semibold text-[11px] transition-colors"
                        title="Re-render image"
                      >
                        Re-generate
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-slate-500 text-[11px] shrink-0">
          <span>Standards: WGS 84 / EPSG:4326 · NLC Cadastral Export Specification</span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-lg font-semibold transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
