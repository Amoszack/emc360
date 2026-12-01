import React, { useState } from 'react';
import { api } from '../../lib/api';
import {
  UploadCloud,
  FileCheck2,
  AlertTriangle,
  CheckCircle2,
  X,
  FileText,
  ShieldAlert,
  ArrowRight,
  Database,
} from 'lucide-react';

interface GisImportModalProps {
  onClose: () => void;
  onImportSuccess: () => void;
}

export const GisImportModal: React.FC<GisImportModalProps> = ({
  onClose,
  onImportSuccess,
}) => {
  const [fileType, setFileType] = useState<'geojson' | 'csv'>('geojson');
  const [fileContent, setFileContent] = useState('');
  const [fileName, setFileName] = useState('dataset.geojson');
  const [conflictResolution, setConflictResolution] = useState<'skip' | 'overwrite'>('skip');

  const [step, setStep] = useState<'input' | 'preview'>('input');
  const [validating, setValidating] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [validationReport, setValidationReport] = useState<any | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileName(file.name);
    if (file.name.endsWith('.csv')) {
      setFileType('csv');
    } else {
      setFileType('geojson');
    }

    const reader = new FileReader();
    reader.onload = event => {
      const text = event.target?.result as string;
      setFileContent(text);
    };
    reader.readAsText(file);
  };

  const handleValidate = async () => {
    if (!fileContent.trim()) {
      setErrorMsg('Please upload a file or paste GeoJSON/CSV content.');
      return;
    }

    try {
      setValidating(true);
      setErrorMsg(null);
      const report = await api.validateGisImport(fileContent, fileType);
      setValidationReport(report);
      setStep('preview');
    } catch (err: any) {
      setErrorMsg(err.message || 'Validation failed.');
    } finally {
      setValidating(false);
    }
  };

  const handleCommit = async () => {
    if (!validationReport || !validationReport.allValidRecords) return;

    try {
      setCommitting(true);
      setErrorMsg(null);
      await api.commitGisImport({
        records: validationReport.allValidRecords,
        filename: fileName,
        fileType,
        conflictResolution,
      });

      onImportSuccess();
      onClose();
    } catch (err: any) {
      setErrorMsg(err.message || 'Import failed to commit.');
    } finally {
      setCommitting(false);
    }
  };

  // Sample templates to aid users
  const loadGeoJsonTemplate = () => {
    const sample = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [35.5120, 0.6750] },
          properties: {
            name: 'Kaptarakwa Model Agro-Forestry Seedling Nursery',
            category: 'agriculture_aggregation',
            docket_id: 'agriculture-livestock',
            sub_county: 'Keiyo South',
            ward: 'Kaptarakwa',
            verification_status: 'field_verified'
          }
        },
        {
          type: 'Feature',
          geometry: {
            type: 'LineString',
            coordinates: [
              [35.530, 0.610],
              [35.545, 0.625],
              [35.560, 0.640]
            ]
          },
          properties: {
            name: 'Tambach – Torok Falls Eco-Corridor Access Route',
            category: 'road_corridor',
            docket_id: 'roads-public-works',
            sub_county: 'Keiyo North',
            ward: 'Tambach',
            verification_status: 'field_verified'
          }
        }
      ]
    };
    setFileContent(JSON.stringify(sample, null, 2));
    setFileType('geojson');
    setFileName('sample_emc_spatial.geojson');
  };

  const loadCsvTemplate = () => {
    const sample = `name,latitude,longitude,category,sub_county,ward
Kipkabus Forest Fire Lookout Station,0.3450,35.5120,sports_civic,Keiyo South,Kabiemit
Embobut Water Spring Intake Chamber,1.2500,35.5800,borehole_dam,Marakwet East,Embobut/Embolot
Chesoi Agricultural Extension Clinic,1.1450,35.6200,agriculture_aggregation,Marakwet East,Sambirir`;
    setFileContent(sample);
    setFileType('csv');
    setFileName('sample_emc_assets.csv');
  };

  return (
    <div className="fixed inset-0 z-[9999] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-lg shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden text-xs">
        {/* Header */}
        <div className="p-4 bg-[#0F2444] text-white flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold flex items-center gap-1.5">
              <UploadCloud className="w-4 h-4 text-[#C5A059]" />
              <span>GIS Dataset Import & Quality Control Pipeline</span>
            </h3>
            <p className="text-[11px] text-slate-300">
              Validated Spatial Data Ingestion for Elgeyo-Marakwet County
            </p>
          </div>
          <button onClick={onClose} className="text-slate-300 hover:text-white p-1 rounded">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* STEP 1: FILE INPUT & SYNTAX VALIDATION */}
        {step === 'input' && (
          <div className="p-5 overflow-y-auto flex-1 space-y-4">
            <div className="p-3 bg-slate-50 border border-slate-200 rounded flex items-center justify-between text-xs">
              <div>
                <p className="font-semibold text-slate-800">Supported Formats: GeoJSON & CSV</p>
                <p className="text-[11px] text-slate-500">
                  Coordinates must use WGS84 (EPSG:4326) and be situated within Elgeyo-Marakwet County.
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={loadGeoJsonTemplate}
                  className="px-2.5 py-1 text-[11px] bg-slate-200 hover:bg-slate-300 rounded font-medium text-slate-700"
                >
                  Load GeoJSON Sample
                </button>
                <button
                  type="button"
                  onClick={loadCsvTemplate}
                  className="px-2.5 py-1 text-[11px] bg-slate-200 hover:bg-slate-300 rounded font-medium text-slate-700"
                >
                  Load CSV Sample
                </button>
              </div>
            </div>

            {/* File Upload Box */}
            <div className="border-2 border-dashed border-slate-300 hover:border-[#0F2444] rounded-lg p-5 text-center transition-colors">
              <input
                type="file"
                accept=".geojson,.json,.csv"
                onChange={handleFileUpload}
                className="hidden"
                id="gis-file-input"
              />
              <label htmlFor="gis-file-input" className="cursor-pointer flex flex-col items-center">
                <UploadCloud className="w-8 h-8 text-slate-400 mb-2" />
                <span className="font-semibold text-slate-800 text-xs">
                  Click to select GeoJSON or CSV file
                </span>
                <span className="text-[11px] text-slate-400 mt-0.5">
                  or paste the raw payload directly in the text box below
                </span>
                {fileName && (
                  <span className="mt-2 text-[11px] font-mono font-bold text-[#0F2444] bg-slate-100 px-2 py-0.5 rounded">
                    Selected: {fileName}
                  </span>
                )}
              </label>
            </div>

            {/* Raw Content Textarea */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-semibold text-slate-800">Raw Spatial Payload</label>
                <span className="text-[11px] text-slate-400">Format: {fileType.toUpperCase()}</span>
              </div>
              <textarea
                rows={8}
                value={fileContent}
                onChange={e => setFileContent(e.target.value)}
                placeholder="Paste FeatureCollection GeoJSON or CSV lines here..."
                className="w-full border border-slate-300 rounded p-2.5 text-xs font-mono bg-slate-50 focus:bg-white"
              />
            </div>

            {/* Conflict Resolution Strategy */}
            <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 rounded border border-slate-200">
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Conflict Resolution</label>
                <select
                  value={conflictResolution}
                  onChange={e => setConflictResolution(e.target.value as any)}
                  className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs bg-white"
                >
                  <option value="skip">Skip duplicates (Preserve existing coordinates)</option>
                  <option value="overwrite">Overwrite existing coordinates</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-800 mb-1">Default Coordinate System</label>
                <input
                  type="text"
                  disabled
                  value="EPSG:4326 (WGS84 Lat/Lng)"
                  className="w-full border border-slate-200 rounded px-2.5 py-1.5 text-xs bg-slate-100 font-mono text-slate-600"
                />
              </div>
            </div>

            {errorMsg && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={handleValidate}
                disabled={validating}
                className="px-4 py-2 bg-[#0F2444] text-white rounded font-semibold text-xs hover:bg-[#183B70] flex items-center gap-1.5 transition-colors"
              >
                <span>{validating ? 'Inspecting & Validating...' : 'Validate Spatial Geometry →'}</span>
              </button>
            </div>
          </div>
        )}

        {/* STEP 2: PREVIEW REPORT & COMMIT CONFIRMATION */}
        {step === 'preview' && validationReport && (
          <div className="p-5 overflow-y-auto flex-1 space-y-4">
            {/* Summary Metrics Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3 bg-slate-50 rounded border border-slate-200 text-center">
                <span className="text-[10px] text-slate-400 block uppercase">Total Features</span>
                <span className="text-lg font-bold text-slate-900 font-mono">{validationReport.total}</span>
              </div>
              <div className="p-3 bg-emerald-50 rounded border border-emerald-200 text-center">
                <span className="text-[10px] text-emerald-600 block uppercase font-bold">Valid & Georeferenced</span>
                <span className="text-lg font-bold text-emerald-800 font-mono">{validationReport.validCount}</span>
              </div>
              <div className="p-3 bg-rose-50 rounded border border-rose-200 text-center">
                <span className="text-[10px] text-rose-600 block uppercase font-bold">Rejected / Invalid</span>
                <span className="text-lg font-bold text-rose-800 font-mono">{validationReport.invalidCount}</span>
              </div>
            </div>

            {/* Invalid Records Error Details (if any) */}
            {validationReport.invalidCount > 0 && (
              <div className="p-3 bg-rose-50 rounded border border-rose-200 space-y-1.5">
                <div className="flex items-center gap-1.5 text-rose-900 font-bold text-xs">
                  <AlertTriangle className="w-4 h-4 text-rose-600" />
                  <span>Validation Errors Identified ({validationReport.invalidCount})</span>
                </div>
                <div className="max-h-28 overflow-y-auto divide-y divide-rose-200/60 text-[11px] text-rose-800">
                  {validationReport.invalidRecords.map((inv: any, idx: number) => (
                    <div key={idx} className="py-1">
                      <strong>Record #{inv.index} ({inv.name}):</strong> {inv.errors.join('; ')}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Valid Records Preview Table */}
            <div>
              <h4 className="font-bold text-slate-800 text-xs mb-2">Valid Features Ready for Ingestion</h4>
              <div className="border border-slate-200 rounded overflow-x-auto max-h-56 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[10px] font-bold">
                    <tr>
                      <th className="p-2">Name</th>
                      <th className="p-2">Category</th>
                      <th className="p-2">Sub-County</th>
                      <th className="p-2">Geometry</th>
                      <th className="p-2 text-right">Coords</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {validationReport.validRecords.map((rec: any, idx: number) => (
                      <tr key={idx} className="hover:bg-slate-50">
                        <td className="p-2 font-semibold text-slate-800">{rec.name}</td>
                        <td className="p-2 text-slate-500 capitalize">{rec.category.replace('_', ' ')}</td>
                        <td className="p-2 text-slate-600">{rec.sub_county}</td>
                        <td className="p-2 font-mono text-[10px]">{rec.geometry_type}</td>
                        <td className="p-2 text-right font-mono text-[10px]">
                          {rec.latitude && rec.longitude
                            ? `${rec.latitude.toFixed(3)}, ${rec.longitude.toFixed(3)}`
                            : 'Vector Line'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {errorMsg && (
              <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-800 rounded text-[11px]">
                {errorMsg}
              </div>
            )}

            {/* Actions */}
            <div className="flex items-center justify-between pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setStep('input')}
                className="px-3 py-1.5 border border-slate-300 rounded font-medium text-slate-700 hover:bg-slate-100"
              >
                ← Back to Edit
              </button>

              <button
                type="button"
                onClick={handleCommit}
                disabled={committing || validationReport.validCount === 0}
                className="px-4 py-2 bg-[#0F2444] text-white rounded font-semibold text-xs hover:bg-[#183B70] flex items-center gap-1.5 transition-colors disabled:opacity-50"
              >
                <Database className="w-3.5 h-3.5" />
                <span>
                  {committing
                    ? 'Committing to Spatial Database...'
                    : `Confirm & Commit ${validationReport.validCount} Features`}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
