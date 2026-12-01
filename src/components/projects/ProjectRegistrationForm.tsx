import React, { useState, useEffect, useMemo } from 'react';
import { api } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import type { Docket, ProjectCategoryConfig } from '../../types';
import {
  ALL_SUBCOUNTIES,
  WARDS_BY_SUBCOUNTY,
  PROJECT_DOC_TYPE_OPTIONS,
} from './projectConstants';
import { LeafletLocationPicker } from './LeafletLocationPicker';
import {
  Briefcase,
  MapPin,
  Coins,
  Users,
  FileText,
  Plus,
  Trash2,
  Upload,
  CheckCircle2,
  X,
} from 'lucide-react';

interface MilestoneDraft {
  id: string;
  title: string;
  dueDate: string;
  weightPercentage: number;
}

interface InitialDocDraft {
  id: string;
  docType: string;
  title: string;
  fileName: string;
  fileUrlOrData: string;
  mimeType: string;
}

interface ProjectRegistrationFormProps {
  dockets: Docket[];
  defaultDocketId?: string;
  mode?: 'inline' | 'modal';
  onSuccess: (created: { id: string; projectCode: string }) => void;
  onCancel?: () => void;
}

export const ProjectRegistrationForm: React.FC<ProjectRegistrationFormProps> = ({
  dockets,
  defaultDocketId = '',
  mode = 'inline',
  onSuccess,
  onCancel,
}) => {
  const { user } = useAuth();
  const isDocketIsolated = Boolean(
    user?.docket_id && ['cecm', 'chief_officer', 'docket_admin', 'dept_officer', 'project_manager', 'sub_county_officer', 'ward_officer'].includes(user.role)
  );

  const resolvedDefaultDocket = isDocketIsolated && user?.docket_id
    ? user.docket_id
    : defaultDocketId || (dockets[0]?.id ?? '');

  // 1. Identification
  const [docketId, setDocketId] = useState(resolvedDefaultDocket);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [projectCategory, setProjectCategory] = useState('');
  const [projectType, setProjectType] = useState('');
  const [developmentProgramme, setDevelopmentProgramme] = useState('');
  const [financialYear, setFinancialYear] = useState('2025/2026');

  // Dynamic Categories & Staff for selected docket
  const [categories, setCategories] = useState<ProjectCategoryConfig[]>([]);
  const [docketStaff, setDocketStaff] = useState<any[]>([]);

  // 2. Location
  const [subCounty, setSubCounty] = useState<'Keiyo North' | 'Keiyo South' | 'Marakwet East' | 'Marakwet West'>('Keiyo North');
  const [ward, setWard] = useState(WARDS_BY_SUBCOUNTY['Keiyo North'][0]);
  const [villageLocality, setVillageLocality] = useState('');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');

  // 3. Financial
  const [budgetAllocated, setBudgetAllocated] = useState('');
  const [contractSum, setContractSum] = useState('');
  const [fundingSource, setFundingSource] = useState('County Development Vote');
  const [budgetClassification, setBudgetClassification] = useState<'development' | 'recurrent'>('development');
  const [procurementRef, setProcurementRef] = useState('');

  // 4. Implementation & Team
  const [contractorName, setContractorName] = useState('');
  const [contractorPin, setContractorPin] = useState('');
  const [contractorContact, setContractorContact] = useState('');
  const [implementingAgency, setImplementingAgency] = useState('');
  const [projectManagerId, setProjectManagerId] = useState('');
  const [assignedEngineerId, setAssignedEngineerId] = useState('');
  const [assignedFieldOfficerId, setAssignedFieldOfficerId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [expectedEndDate, setExpectedEndDate] = useState('');
  const [isConfidential, setIsConfidential] = useState(false);

  const [milestones, setMilestones] = useState<MilestoneDraft[]>([
    { id: 'ms-1', title: 'Site Handover, Mobilization & Preliminary Works', dueDate: '', weightPercentage: 20 },
    { id: 'ms-2', title: 'Core Civil / Technical Implementation Works', dueDate: '', weightPercentage: 50 },
    { id: 'ms-3', title: 'Testing, Inspection & Practical Completion', dueDate: '', weightPercentage: 30 },
  ]);

  // 5. Initial Documentation
  const [initialDocs, setInitialDocs] = useState<InitialDocDraft[]>([]);
  const [docTypeDraft, setDocTypeDraft] = useState<string>('proposal');
  const [docTitleDraft, setDocTitleDraft] = useState('');
  const [docUrlDraft, setDocUrlDraft] = useState('');
  const [docFileNameDraft, setDocFileNameDraft] = useState('');
  const [docMimeDraft, setDocMimeDraft] = useState('application/pdf');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!docketId && resolvedDefaultDocket) {
      setDocketId(resolvedDefaultDocket);
    }
  }, [resolvedDefaultDocket]);

  useEffect(() => {
    if (!docketId) {
      setCategories([]);
      setDocketStaff([]);
      return;
    }
    api
      .getProjectCategories(docketId)
      .then(cats => {
        setCategories(cats || []);
        if (cats && cats.length > 0 && !cats.some(c => c.category_name === projectCategory)) {
          setProjectCategory(cats[0].category_name);
          setProjectType(cats[0].project_types?.[0] || '');
        }
      })
      .catch(() => setCategories([]));

    api
      .getDepartmentalUsers(docketId)
      .then(res => setDocketStaff(res.staff || []))
      .catch(() => setDocketStaff([]));
  }, [docketId]);

  const activeCategoryObj = useMemo(
    () => categories.find(c => c.category_name === projectCategory) || null,
    [categories, projectCategory]
  );

  const selectedDocketObj = useMemo(
    () => dockets.find(d => d.id === docketId) || null,
    [dockets, docketId]
  );

  const codePreview = useMemo(() => {
    const abbr = selectedDocketObj?.abbreviation || 'PRJ';
    const fy = financialYear.replace('/', '-');
    return `EMC/${abbr}/${fy}/NNN`;
  }, [selectedDocketObj, financialYear]);

  const handleSubCountySelect = (sc: 'Keiyo North' | 'Keiyo South' | 'Marakwet East' | 'Marakwet West') => {
    setSubCounty(sc);
    setWard(WARDS_BY_SUBCOUNTY[sc]?.[0] || '');
  };

  const handleCategorySelect = (catName: string) => {
    setProjectCategory(catName);
    const found = categories.find(c => c.category_name === catName);
    if (found && found.project_types.length > 0) {
      setProjectType(found.project_types[0]);
    }
  };

  const handleDocFileRead = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      setErrorMsg('Attached document exceeds the 4MB limit.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setDocUrlDraft(reader.result);
        setDocFileNameDraft(file.name);
        setDocMimeDraft(file.type || 'application/pdf');
        if (!docTitleDraft.trim()) {
          setDocTitleDraft(file.name.replace(/\.[^.]+$/, ''));
        }
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAddInitialDoc = () => {
    if (!docTitleDraft.trim() || !docUrlDraft.trim()) return;
    setInitialDocs(prev => [
      ...prev,
      {
        id: `doc-draft-${Date.now()}`,
        docType: docTypeDraft,
        title: docTitleDraft.trim(),
        fileName: docFileNameDraft || docTitleDraft.trim(),
        fileUrlOrData: docUrlDraft.trim(),
        mimeType: docMimeDraft,
      },
    ]);
    setDocTitleDraft('');
    setDocUrlDraft('');
    setDocFileNameDraft('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!title.trim() || !docketId || !budgetAllocated) {
      setErrorMsg('Please complete all required identification and budget fields.');
      return;
    }

    try {
      setIsSubmitting(true);
      const created = await api.createProject({
        title: title.trim(),
        description: description.trim() || undefined,
        docketId,
        projectCategory: projectCategory || undefined,
        projectType: projectType || undefined,
        developmentProgramme: developmentProgramme.trim() || undefined,
        subCounty,
        ward,
        villageLocality: villageLocality.trim() || undefined,
        financialYear,
        budgetAllocated: Number(budgetAllocated),
        contractSum: contractSum ? Number(contractSum) : Number(budgetAllocated),
        fundingSource: fundingSource.trim() || 'County Development Vote',
        budgetClassification,
        procurementRef: procurementRef.trim() || undefined,
        contractorName: contractorName.trim() || undefined,
        contractorPin: contractorPin.trim() || undefined,
        contractorContact: contractorContact.trim() || undefined,
        implementingAgency: implementingAgency.trim() || undefined,
        projectManagerId: projectManagerId || undefined,
        assignedEngineerId: assignedEngineerId || undefined,
        assignedFieldOfficerId: assignedFieldOfficerId || undefined,
        startDate: startDate || undefined,
        expectedEndDate: expectedEndDate || undefined,
        latitude: latitude !== '' ? Number(latitude) : undefined,
        longitude: longitude !== '' ? Number(longitude) : undefined,
        isConfidential,
        milestones: milestones
          .filter(m => m.title.trim())
          .map(m => ({
            title: m.title.trim(),
            dueDate: m.dueDate || expectedEndDate || new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10),
            weight: Number(m.weightPercentage) || 20,
          })),
        initialDocuments: initialDocs.map(d => ({
          docType: d.docType,
          title: d.title,
          fileName: d.fileName,
          fileUrlOrData: d.fileUrlOrData,
          mimeType: d.mimeType,
        })),
      });

      onSuccess({ id: created.id, projectCode: created.projectCode });
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to register project.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className={mode === 'modal' ? 'bg-white rounded-xl shadow-2xl border border-[#DCE3DE] w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden text-xs' : 'bg-white rounded-xl border border-[#DCE3DE] shadow-xs overflow-hidden text-xs'}>
      {/* Form Header */}
      <div className="px-5 py-4 bg-[#14532D] text-white flex items-center justify-between border-b border-[#0F331C] shrink-0">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#D4A72C]">
            Elgeyo-Marakwet County · Unified Development Register
          </p>
          <h3 className="text-base font-bold text-white mt-0.5">
            Register New County Development Project
          </h3>
        </div>
        <div className="flex items-center gap-3">
          <div className="hidden sm:block text-right">
            <span className="text-[10px] text-emerald-200 block">Auto-Assigned Code Format</span>
            <span className="font-mono font-semibold text-xs text-[#D4A72C] tabular-nums">{codePreview}</span>
          </div>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              aria-label="Close registration form"
              className="p-1.5 rounded hover:bg-white/10 text-emerald-100 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      <form onSubmit={handleSubmit} className="p-5 sm:p-6 overflow-y-auto space-y-6">
        {errorMsg && (
          <div className="p-3 bg-rose-50 border border-rose-200 text-rose-900 rounded-lg text-xs">
            {errorMsg}
          </div>
        )}

        {/* SECTION 1: PROJECT IDENTIFICATION */}
        <section className="space-y-3 pb-5 border-b border-[#DCE3DE]">
          <div className="flex items-center gap-2 text-[#14532D]">
            <Briefcase className="w-4 h-4 text-[#D4A72C]" />
            <h4 className="text-sm font-semibold text-[#14532D]">1. Project Identification &amp; Classification</h4>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block font-medium text-[#24332B] mb-1">Project Name *</label>
              <input
                type="text"
                required
                value={title}
                onChange={e => setTitle(e.target.value)}
                placeholder="e.g. Kapcherop Sub-County Maternity Wing Expansion"
                className="w-full border border-[#DCE3DE] rounded-md px-3 py-2 text-xs focus:outline-hidden focus:border-[#14532D]"
              />
            </div>

            <div>
              <label className="block font-medium text-[#24332B] mb-1">Financial Year *</label>
              <select
                value={financialYear}
                onChange={e => setFinancialYear(e.target.value)}
                className="w-full border border-[#DCE3DE] rounded-md px-2.5 py-2 text-xs bg-white focus:outline-hidden focus:border-[#14532D]"
              >
                <option value="2025/2026">FY 2025/2026</option>
                <option value="2024/2025">FY 2024/2025</option>
                <option value="2023/2024">FY 2023/2024</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-medium text-[#24332B] mb-1">Assigned Docket *</label>
              <select
                required
                disabled={isDocketIsolated}
                value={docketId}
                onChange={e => setDocketId(e.target.value)}
                className="w-full border border-[#DCE3DE] rounded-md px-2.5 py-2 text-xs bg-white disabled:bg-slate-100 focus:outline-hidden focus:border-[#14532D]"
              >
                <option value="">Select County Docket</option>
                {dockets.map(d => (
                  <option key={d.id} value={d.id}>
                    {d.abbreviation} — {d.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-medium text-[#24332B] mb-1">Docket Project Category</label>
              {categories.length > 0 ? (
                <select
                  value={projectCategory}
                  onChange={e => handleCategorySelect(e.target.value)}
                  className="w-full border border-[#DCE3DE] rounded-md px-2.5 py-2 text-xs bg-white focus:outline-hidden focus:border-[#14532D]"
                >
                  {categories.map(c => (
                    <option key={c.id} value={c.category_name}>
                      {c.category_name}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={projectCategory}
                  onChange={e => setProjectCategory(e.target.value)}
                  placeholder="Enter project category"
                  className="w-full border border-[#DCE3DE] rounded-md px-3 py-2 text-xs focus:outline-hidden focus:border-[#14532D]"
                />
              )}
            </div>

            <div>
              <label className="block font-medium text-[#24332B] mb-1">Project Type / Deliverable</label>
              {activeCategoryObj && activeCategoryObj.project_types.length > 0 ? (
                <select
                  value={projectType}
                  onChange={e => setProjectType(e.target.value)}
                  className="w-full border border-[#DCE3DE] rounded-md px-2.5 py-2 text-xs bg-white focus:outline-hidden focus:border-[#14532D]"
                >
                  {activeCategoryObj.project_types.map(pt => (
                    <option key={pt} value={pt}>
                      {pt}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={projectType}
                  onChange={e => setProjectType(e.target.value)}
                  placeholder="e.g. New Construction / Rehabilitation"
                  className="w-full border border-[#DCE3DE] rounded-md px-3 py-2 text-xs focus:outline-hidden focus:border-[#14532D]"
                />
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-[#24332B] mb-1">CIDP Development Programme</label>
              <input
                type="text"
                value={developmentProgramme}
                onChange={e => setDevelopmentProgramme(e.target.value)}
                placeholder="e.g. CIDP III Preventive & Curative Health Services"
                className="w-full border border-[#DCE3DE] rounded-md px-3 py-2 text-xs focus:outline-hidden focus:border-[#14532D]"
              />
            </div>

            <div>
              <label className="block font-medium text-[#24332B] mb-1">Project Description &amp; Scope</label>
              <input
                type="text"
                value={description}
                onChange={e => setDescription(e.target.value)}
                placeholder="Scope of works, target beneficiaries, and technical outputs"
                className="w-full border border-[#DCE3DE] rounded-md px-3 py-2 text-xs focus:outline-hidden focus:border-[#14532D]"
              />
            </div>
          </div>
        </section>

        {/* SECTION 2: PROJECT LOCATION & INTERACTIVE GIS PIN */}
        <section className="space-y-3 pb-5 border-b border-[#DCE3DE]">
          <div className="flex items-center gap-2 text-[#14532D]">
            <MapPin className="w-4 h-4 text-[#D4A72C]" />
            <h4 className="text-sm font-semibold text-[#14532D]">2. Project Location &amp; GIS Synchronization</h4>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block font-medium text-[#24332B] mb-1">County</label>
              <input
                type="text"
                readOnly
                value="Elgeyo-Marakwet"
                className="w-full border border-[#DCE3DE] rounded-md px-3 py-2 text-xs bg-slate-50 text-[#52665A]"
              />
            </div>

            <div>
              <label className="block font-medium text-[#24332B] mb-1">Sub-County *</label>
              <select
                value={subCounty}
                onChange={e => handleSubCountySelect(e.target.value as any)}
                className="w-full border border-[#DCE3DE] rounded-md px-2.5 py-2 text-xs bg-white focus:outline-hidden focus:border-[#14532D]"
              >
                {ALL_SUBCOUNTIES.map(sc => (
                  <option key={sc} value={sc}>{sc}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-medium text-[#24332B] mb-1">Ward *</label>
              <select
                value={ward}
                onChange={e => setWard(e.target.value)}
                className="w-full border border-[#DCE3DE] rounded-md px-2.5 py-2 text-xs bg-white focus:outline-hidden focus:border-[#14532D]"
              >
                {(WARDS_BY_SUBCOUNTY[subCounty] || []).map(w => (
                  <option key={w} value={w}>{w}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-medium text-[#24332B] mb-1">Village / Locality</label>
              <input
                type="text"
                value={villageLocality}
                onChange={e => setVillageLocality(e.target.value)}
                placeholder="e.g. Kapkoi Trading Centre"
                className="w-full border border-[#DCE3DE] rounded-md px-3 py-2 text-xs focus:outline-hidden focus:border-[#14532D]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-[#24332B] mb-1">
                Latitude (°N) — Manual Entry / Map Pick
              </label>
              <input
                type="number"
                step="0.000001"
                value={latitude}
                onChange={e => setLatitude(e.target.value)}
                placeholder="e.g. 0.671900 (distinct from live Device GPS)"
                className="w-full border border-[#DCE3DE] rounded-md px-3 py-2 text-xs font-mono tabular-nums focus:outline-hidden focus:border-[#14532D]"
              />
            </div>
            <div>
              <label className="block font-medium text-[#24332B] mb-1">
                Longitude (°E) — Manual Entry / Map Pick
              </label>
              <input
                type="number"
                step="0.000001"
                value={longitude}
                onChange={e => setLongitude(e.target.value)}
                placeholder="e.g. 35.508200 (distinct from live Device GPS)"
                className="w-full border border-[#DCE3DE] rounded-md px-3 py-2 text-xs font-mono tabular-nums focus:outline-hidden focus:border-[#14532D]"
              />
            </div>
          </div>

          <LeafletLocationPicker
            latitude={latitude}
            longitude={longitude}
            preferredSubCounty={subCounty}
            preferredWard={ward}
            onChange={(lat, lng) => {
              setLatitude(String(lat));
              setLongitude(String(lng));
            }}
            onLocationResolved={(info) => {
              setLatitude(String(info.lat));
              setLongitude(String(info.lng));
              if (!info.usedFallback) {
                setSubCounty(info.subCounty);
                setWard(info.ward);
              }
              if (!villageLocality.trim() && info.amenityName) {
                setVillageLocality(info.amenityName);
              }
            }}
            heightClass="h-52"
          />
        </section>

        {/* SECTION 3: FINANCIAL INFORMATION */}
        <section className="space-y-3 pb-5 border-b border-[#DCE3DE]">
          <div className="flex items-center gap-2 text-[#14532D]">
            <Coins className="w-4 h-4 text-[#D4A72C]" />
            <h4 className="text-sm font-semibold text-[#14532D]">3. Financial Allocation &amp; Funding Classification</h4>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block font-medium text-[#24332B] mb-1">Approved Budget (KES) *</label>
              <input
                type="number"
                required
                min={0}
                value={budgetAllocated}
                onChange={e => setBudgetAllocated(e.target.value)}
                placeholder="e.g. 35000000"
                className="w-full border border-[#DCE3DE] rounded-md px-3 py-2 text-xs font-mono tabular-nums focus:outline-hidden focus:border-[#14532D]"
              />
            </div>
            <div>
              <label className="block font-medium text-[#24332B] mb-1">Contract Sum (KES)</label>
              <input
                type="number"
                min={0}
                value={contractSum}
                onChange={e => setContractSum(e.target.value)}
                placeholder="Defaults to Approved Budget"
                className="w-full border border-[#DCE3DE] rounded-md px-3 py-2 text-xs font-mono tabular-nums focus:outline-hidden focus:border-[#14532D]"
              />
            </div>
            <div>
              <label className="block font-medium text-[#24332B] mb-1">Funding Source</label>
              <input
                type="text"
                value={fundingSource}
                onChange={e => setFundingSource(e.target.value)}
                placeholder="County Development Vote / Conditional Grant"
                className="w-full border border-[#DCE3DE] rounded-md px-3 py-2 text-xs focus:outline-hidden focus:border-[#14532D]"
              />
            </div>
            <div>
              <label className="block font-medium text-[#24332B] mb-1">Budget Classification</label>
              <select
                value={budgetClassification}
                onChange={e => setBudgetClassification(e.target.value as 'development' | 'recurrent')}
                className="w-full border border-[#DCE3DE] rounded-md px-2.5 py-2 text-xs bg-white focus:outline-hidden focus:border-[#14532D]"
              >
                <option value="development">Development Vote</option>
                <option value="recurrent">Recurrent / Maintenance</option>
              </select>
            </div>
          </div>
        </section>

        {/* SECTION 4: IMPLEMENTATION & MILESTONES */}
        <section className="space-y-3 pb-5 border-b border-[#DCE3DE]">
          <div className="flex items-center gap-2 text-[#14532D]">
            <Users className="w-4 h-4 text-[#D4A72C]" />
            <h4 className="text-sm font-semibold text-[#14532D]">4. Implementation Team, Contractor &amp; Milestones</h4>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block font-medium text-[#24332B] mb-1">Contractor / Vendor</label>
              <input
                type="text"
                value={contractorName}
                onChange={e => setContractorName(e.target.value)}
                placeholder="Contractor / Firm Name"
                className="w-full border border-[#DCE3DE] rounded-md px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block font-medium text-[#24332B] mb-1">Contractor KRA PIN</label>
              <input
                type="text"
                value={contractorPin}
                onChange={e => setContractorPin(e.target.value)}
                placeholder="e.g. P051234567A"
                className="w-full border border-[#DCE3DE] rounded-md px-3 py-2 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-[#24332B] mb-1">Contractor Contact</label>
              <input
                type="text"
                value={contractorContact}
                onChange={e => setContractorContact(e.target.value)}
                placeholder="Phone or email"
                className="w-full border border-[#DCE3DE] rounded-md px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block font-medium text-[#24332B] mb-1">Implementing Agency / Tender Ref</label>
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="text"
                  value={implementingAgency}
                  onChange={e => setImplementingAgency(e.target.value)}
                  placeholder="Agency"
                  className="w-full border border-[#DCE3DE] rounded-md px-2 py-2 text-xs"
                />
                <input
                  type="text"
                  value={procurementRef}
                  onChange={e => setProcurementRef(e.target.value)}
                  placeholder="Tender Ref"
                  className="w-full border border-[#DCE3DE] rounded-md px-2 py-2 text-xs font-mono"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
            <div>
              <label className="block font-medium text-[#24332B] mb-1">Project Manager</label>
              <select
                value={projectManagerId}
                onChange={e => setProjectManagerId(e.target.value)}
                className="w-full border border-[#DCE3DE] rounded-md px-2.5 py-2 text-xs bg-white"
              >
                <option value="">Unassigned</option>
                {docketStaff.map(s => (
                  <option key={s.id} value={s.id}>{s.full_name} ({s.role})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-[#24332B] mb-1">Assigned Engineer</label>
              <select
                value={assignedEngineerId}
                onChange={e => setAssignedEngineerId(e.target.value)}
                className="w-full border border-[#DCE3DE] rounded-md px-2.5 py-2 text-xs bg-white"
              >
                <option value="">Unassigned</option>
                {docketStaff
                  .filter(s => ['engineer', 'project_manager', 'dept_officer', 'chief_officer'].includes(s.role))
                  .map(s => (
                    <option key={s.id} value={s.id}>{s.full_name} ({s.role})</option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-[#24332B] mb-1">Assigned Field Officer</label>
              <select
                value={assignedFieldOfficerId}
                onChange={e => setAssignedFieldOfficerId(e.target.value)}
                className="w-full border border-[#DCE3DE] rounded-md px-2.5 py-2 text-xs bg-white"
              >
                <option value="">Unassigned</option>
                {docketStaff
                  .filter(s => ['field_officer', 'field_inspector', 'sub_county_officer', 'ward_officer', 'dept_officer'].includes(s.role))
                  .map(s => (
                    <option key={s.id} value={s.id}>{s.full_name} ({s.role})</option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-[#24332B] mb-1">Start Date</label>
              <input
                type="date"
                value={startDate}
                onChange={e => setStartDate(e.target.value)}
                className="w-full border border-[#DCE3DE] rounded-md px-2.5 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block font-medium text-[#24332B] mb-1">Expected End Date</label>
              <input
                type="date"
                value={expectedEndDate}
                onChange={e => setExpectedEndDate(e.target.value)}
                className="w-full border border-[#DCE3DE] rounded-md px-2.5 py-2 text-xs"
              />
            </div>
          </div>

          {/* Milestones Builder */}
          <div className="bg-[#F3F5F4] rounded-lg p-3.5 border border-[#DCE3DE] space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[#14532D] text-xs">
                Workplan Milestones ({milestones.length})
              </span>
              <button
                type="button"
                onClick={() =>
                  setMilestones(prev => [
                    ...prev,
                    { id: `ms-${Date.now()}`, title: '', dueDate: expectedEndDate || '', weightPercentage: 20 },
                  ])
                }
                className="px-2.5 py-1 bg-white border border-[#DCE3DE] rounded text-[11px] font-semibold text-[#14532D] hover:bg-emerald-50 flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Add Milestone</span>
              </button>
            </div>

            <div className="space-y-2">
              {milestones.map((m, idx) => (
                <div key={m.id} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                  <input
                    type="text"
                    value={m.title}
                    onChange={e =>
                      setMilestones(prev =>
                        prev.map((item, i) => (i === idx ? { ...item, title: e.target.value } : item))
                      )
                    }
                    placeholder="Milestone deliverable title"
                    className="sm:col-span-6 border border-[#DCE3DE] rounded px-2.5 py-1.5 bg-white text-xs"
                  />
                  <input
                    type="date"
                    value={m.dueDate}
                    onChange={e =>
                      setMilestones(prev =>
                        prev.map((item, i) => (i === idx ? { ...item, dueDate: e.target.value } : item))
                      )
                    }
                    className="sm:col-span-3 border border-[#DCE3DE] rounded px-2.5 py-1.5 bg-white text-xs"
                  />
                  <div className="sm:col-span-2 flex items-center gap-1">
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={m.weightPercentage}
                      onChange={e =>
                        setMilestones(prev =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, weightPercentage: Number(e.target.value) || 0 } : item
                          )
                        )
                      }
                      className="w-full border border-[#DCE3DE] rounded px-2 py-1.5 bg-white text-xs tabular-nums"
                    />
                    <span className="text-[11px] text-[#52665A]">%</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMilestones(prev => prev.filter((_, i) => i !== idx))}
                    className="sm:col-span-1 p-1.5 text-rose-600 hover:bg-rose-50 rounded flex items-center justify-center cursor-pointer"
                    title="Remove milestone"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* SECTION 5: INITIAL DOCUMENTATION */}
        <section className="space-y-3">
          <div className="flex items-center gap-2 text-[#14532D]">
            <FileText className="w-4 h-4 text-[#D4A72C]" />
            <h4 className="text-sm font-semibold text-[#14532D]">5. Initial Project Documentation</h4>
          </div>

          <div className="bg-[#F3F5F4] rounded-lg p-3.5 border border-[#DCE3DE] space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <select
                value={docTypeDraft}
                onChange={e => setDocTypeDraft(e.target.value)}
                className="border border-[#DCE3DE] rounded px-2.5 py-1.5 bg-white text-xs"
              >
                {PROJECT_DOC_TYPE_OPTIONS.map(opt => (
                  <option key={opt.key} value={opt.key}>{opt.label}</option>
                ))}
              </select>
              <input
                type="text"
                value={docTitleDraft}
                onChange={e => setDocTitleDraft(e.target.value)}
                placeholder="Document title (e.g. Approved BOQ)"
                className="border border-[#DCE3DE] rounded px-2.5 py-1.5 bg-white text-xs"
              />
              <input
                type="text"
                value={docUrlDraft}
                onChange={e => setDocUrlDraft(e.target.value)}
                placeholder="Document URL or upload file →"
                className="border border-[#DCE3DE] rounded px-2.5 py-1.5 bg-white text-xs"
              />
              <div className="flex items-center gap-1.5">
                <label className="px-2.5 py-1.5 bg-white border border-[#DCE3DE] rounded text-xs font-medium text-[#14532D] hover:bg-emerald-50 cursor-pointer flex items-center gap-1 shrink-0">
                  <Upload className="w-3.5 h-3.5" />
                  <span>File</span>
                  <input type="file" onChange={handleDocFileRead} className="hidden" />
                </label>
                <button
                  type="button"
                  onClick={handleAddInitialDoc}
                  disabled={!docTitleDraft.trim() || !docUrlDraft.trim()}
                  className="flex-1 px-2.5 py-1.5 bg-[#14532D] text-white rounded font-semibold text-xs hover:bg-[#166534] disabled:opacity-50 cursor-pointer"
                >
                  Attach
                </button>
              </div>
            </div>

            {initialDocs.length > 0 && (
              <div className="space-y-1 pt-1">
                {initialDocs.map(d => (
                  <div
                    key={d.id}
                    className="flex items-center justify-between bg-white px-3 py-1.5 rounded border border-[#DCE3DE] text-xs"
                  >
                    <div className="flex items-center gap-2 truncate">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span className="font-medium text-[#14532D]">{d.title}</span>
                      <span className="text-[#52665A]">· {d.docType.replace(/_/g, ' ')}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setInitialDocs(prev => prev.filter(item => item.id !== d.id))}
                      className="text-rose-600 hover:underline text-[11px] ml-2 shrink-0 cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <label className="flex items-center gap-2 text-xs text-[#24332B] font-medium cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={isConfidential}
              onChange={e => setIsConfidential(e.target.checked)}
              className="rounded border-[#DCE3DE] text-[#14532D]"
            />
            <span>Mark as Internal / Confidential record (excluded from public citizen portal)</span>
          </label>
        </section>

        {/* Actions */}
        <div className="pt-4 border-t border-[#DCE3DE] flex items-center justify-end gap-2.5">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2 border border-[#DCE3DE] rounded-md font-semibold text-[#52665A] hover:bg-[#F3F5F4] cursor-pointer"
            >
              Cancel
            </button>
          )}
          <button
            type="submit"
            disabled={isSubmitting}
            className="px-5 py-2 bg-[#14532D] hover:bg-[#166534] text-white font-semibold rounded-md transition-colors cursor-pointer disabled:opacity-60"
          >
            {isSubmitting ? 'Registering Project...' : 'Register County Project'}
          </button>
        </div>
      </form>
    </div>
  );
};
