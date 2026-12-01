import React, { useState, useEffect } from 'react';
import { api } from '../../lib/api';
import type { CustomForm, FormFieldDefinition, FormFieldType, FormSubmission } from '../../types';
import { StatusBadge } from '../common/StatusBadge';
import {
  FormInput,
  PlusCircle,
  Eye,
  Check,
  X,
  FileText,
  Send,
  Layers,
  HelpCircle,
  AlertCircle,
  Trash2,
  ArrowUp,
  ArrowDown,
  History,
  CheckCircle2,
} from 'lucide-react';

interface CustomFormBuilderProps {
  docketId: string;
  docketName: string;
  isSuspended?: boolean;
}

export const CustomFormBuilder: React.FC<CustomFormBuilderProps> = ({ docketId, docketName, isSuspended = false }) => {
  const [forms, setForms] = useState<CustomForm[]>([]);
  const [loading, setLoading] = useState(true);

  // Active form view
  const [activeForm, setActiveForm] = useState<CustomForm | null>(null);
  const [formSchema, setFormSchema] = useState<FormFieldDefinition[]>([]);
  const [submissions, setSubmissions] = useState<FormSubmission[]>([]);
  const [mode, setMode] = useState<'list' | 'builder' | 'submit' | 'submissions'>('list');

  // Builder state
  const [formTitle, setFormTitle] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formKey, setFormKey] = useState('');
  const [formCategory, setFormCategory] = useState('inspection');
  const [changelog, setChangelog] = useState('');
  const [builderTab, setBuilderTab] = useState<'fields' | 'preview'>('fields');
  const [isPublishing, setIsPublishing] = useState(false);
  const [builderError, setBuilderError] = useState('');

  // Field editor state
  const [editingFieldIndex, setEditingFieldIndex] = useState<number | null>(null);
  const [newFieldKey, setNewFieldKey] = useState('');
  const [newFieldLabel, setNewFieldLabel] = useState('');
  const [newFieldType, setNewFieldType] = useState<FormFieldType>('text');
  const [newFieldHelp, setNewFieldHelp] = useState('');
  const [newFieldRequired, setNewFieldRequired] = useState(false);
  const [newFieldOptions, setNewFieldOptions] = useState('');

  // Submission fill state
  const [submissionValues, setSubmissionValues] = useState<Record<string, any>>({});
  const [submitError, setSubmitError] = useState('');
  const [submitSuccess, setSubmitSuccess] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchForms = async () => {
    try {
      setLoading(true);
      const data = await api.getCustomForms(docketId);
      setForms(data);
    } catch (err) {
      console.error('Error fetching forms:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchForms();
  }, [docketId]);

  const loadFormDetails = async (form: CustomForm, targetMode: 'builder' | 'submit' | 'submissions') => {
    try {
      setLoading(true);
      const details = await api.getCustomForm(form.id);
      setActiveForm(details);
      setFormTitle(details.title);
      setFormDescription(details.description || '');
      setFormKey(details.form_key);
      setFormCategory(details.category || 'general');
      setFormSchema(details.schema || []);
      setSubmissionValues({});
      setSubmitError('');
      setSubmitSuccess('');

      if (targetMode === 'submissions') {
        const subs = await api.getFormSubmissions(form.id);
        setSubmissions(subs);
      }

      setMode(targetMode);
    } catch (err: any) {
      alert(err.message || 'Error loading form');
    } finally {
      setLoading(false);
    }
  };

  const handleStartNewForm = () => {
    setActiveForm(null);
    setFormTitle('');
    setFormDescription('');
    setFormKey('');
    setFormCategory('general');
    setChangelog('');
    setFormSchema([
      {
        key: 'project_name',
        label: 'Facility or Site Name',
        type: 'text',
        helpText: 'Official site designation in Elgeyo-Marakwet',
        required: true,
        displayOrder: 1,
        active: true,
      },
      {
        key: 'sub_county',
        label: 'Sub-County',
        type: 'dropdown',
        options: ['Keiyo North', 'Keiyo South', 'Marakwet East', 'Marakwet West'],
        required: true,
        displayOrder: 2,
        active: true,
      },
      {
        key: 'inspection_notes',
        label: 'Assessment Summary',
        type: 'textarea',
        required: true,
        displayOrder: 3,
        active: true,
      },
    ]);
    setBuilderTab('fields');
    setMode('builder');
  };

  const handleAddField = () => {
    if (!newFieldLabel.trim()) return;
    const key = newFieldKey.trim() || newFieldLabel.toLowerCase().replace(/[^a-z0-9]/g, '_');
    const optionsArray = ['dropdown', 'multiselect'].includes(newFieldType)
      ? newFieldOptions.split(',').map(o => o.trim()).filter(Boolean)
      : undefined;

    const newField: FormFieldDefinition = {
      key,
      label: newFieldLabel.trim(),
      type: newFieldType,
      helpText: newFieldHelp.trim() || undefined,
      required: newFieldRequired,
      options: optionsArray,
      displayOrder: formSchema.length + 1,
      active: true,
    };

    setFormSchema([...formSchema, newField]);
    setNewFieldKey('');
    setNewFieldLabel('');
    setNewFieldHelp('');
    setNewFieldRequired(false);
    setNewFieldOptions('');
  };

  const handleRemoveField = (index: number) => {
    setFormSchema(formSchema.filter((_, i) => i !== index));
  };

  const handleMoveField = (index: number, direction: 'up' | 'down') => {
    if ((direction === 'up' && index === 0) || (direction === 'down' && index === formSchema.length - 1)) return;
    const target = direction === 'up' ? index - 1 : index + 1;
    const copy = [...formSchema];
    const temp = copy[index];
    copy[index] = copy[target];
    copy[target] = temp;
    copy.forEach((f, i) => (f.displayOrder = i + 1));
    setFormSchema(copy);
  };

  const handlePublishForm = async () => {
    setBuilderError('');
    if (!formTitle.trim()) {
      setBuilderError('Form Title is required.');
      return;
    }
    if (formSchema.length === 0) {
      setBuilderError('Form must contain at least one field.');
      return;
    }

    try {
      setIsPublishing(true);
      if (activeForm) {
        // Publish new version
        await api.publishCustomForm(activeForm.id, {
          title: formTitle,
          description: formDescription,
          fieldsSchema: formSchema,
          changelog: changelog || 'Published updated form version',
        });
      } else {
        // Create new form
        await api.createCustomForm(docketId, {
          title: formTitle,
          description: formDescription,
          category: formCategory,
          formKey,
          fieldsSchema: formSchema,
        });
      }
      await fetchForms();
      setMode('list');
    } catch (err: any) {
      setBuilderError(err.message || 'Failed to publish form.');
    } finally {
      setIsPublishing(false);
    }
  };

  const handleSubmitResponse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeForm) return;
    setSubmitError('');
    setSubmitSuccess('');

    try {
      setIsSubmitting(true);
      const res = await api.submitCustomForm(activeForm.id, submissionValues);
      setSubmitSuccess(`Form submission recorded successfully! Reference: ${res.submissionId.slice(0, 8)}`);
      setSubmissionValues({});
    } catch (err: any) {
      setSubmitError(err.message || 'Submission error.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-xs text-slate-500 animate-pulse">Loading Custom Forms...</div>;
  }

  return (
    <div className="space-y-4">
      {/* Forms Sub-Navigation */}
      <div className="flex items-center justify-between pb-3 border-b border-slate-200">
        <div className="flex items-center gap-2">
          <FormInput className="w-4 h-4 text-[#0F2444]" />
          <h3 className="text-sm font-bold text-slate-900">Custom Form Builder & Data Collection</h3>
          <span className="text-xs text-slate-400 font-mono">({forms.length} Defined)</span>
        </div>

        <div className="flex items-center gap-2">
          {mode !== 'list' && (
            <button
              onClick={() => setMode('list')}
              className="px-3 py-1 text-xs border border-slate-300 rounded text-slate-600 hover:bg-slate-100"
            >
              ← Back to Forms
            </button>
          )}
          {mode === 'list' && !isSuspended && (
            <button
              onClick={handleStartNewForm}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0F2444] hover:bg-[#183B70] rounded shadow-xs"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>Build New Form</span>
            </button>
          )}
        </div>
      </div>

      {isSuspended && (
        <div className="p-3 bg-amber-50 border border-amber-200 rounded text-xs text-amber-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 text-amber-600" />
          <span>This docket is suspended. You can view forms and historical responses, but new form creation and submissions are locked.</span>
        </div>
      )}

      {/* 1. FORMS DIRECTORY VIEW */}
      {mode === 'list' && (
        <div>
          {forms.length === 0 ? (
            <div className="p-8 text-center bg-slate-50 border border-dashed border-slate-200 rounded-lg">
              <FormInput className="w-8 h-8 text-slate-400 mx-auto mb-2" />
              <p className="text-xs font-semibold text-slate-700">No Custom Forms Built for {docketName} Yet</p>
              <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1">
                Authorized docket administrators can configure field-level surveys, quality audits, or citizen questionnaires.
              </p>
              {!isSuspended && (
                <button
                  onClick={handleStartNewForm}
                  className="mt-3 px-3.5 py-1.5 bg-[#0F2444] text-white rounded text-xs font-medium"
                >
                  Create First Form
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {forms.map(f => (
                <div key={f.id} className="bg-white rounded-lg border border-slate-200 p-4 shadow-xs space-y-3">
                  <div className="flex items-start justify-between">
                    <div>
                      <span className="font-mono text-[10px] text-slate-400 font-bold uppercase">{f.form_key}</span>
                      <h4 className="text-sm font-bold text-slate-900 mt-0.5">{f.title}</h4>
                      <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">{f.description}</p>
                    </div>
                    <span className="font-mono text-[10px] bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded font-bold">
                      v{f.current_version}
                    </span>
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
                    <span className="text-slate-500">
                      Submissions: <strong className="text-slate-800">{f.submission_count || 0}</strong>
                    </span>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => loadFormDetails(f, 'submissions')}
                        className="text-slate-600 hover:text-slate-900 font-medium text-xs"
                      >
                        Submissions ({f.submission_count || 0})
                      </button>
                      <span className="text-slate-300">·</span>
                      {!isSuspended && (
                        <>
                          <button
                            onClick={() => loadFormDetails(f, 'submit')}
                            className="text-[#0F2444] font-semibold hover:underline"
                          >
                            Fill Form →
                          </button>
                          <span className="text-slate-300">·</span>
                          <button
                            onClick={() => loadFormDetails(f, 'builder')}
                            className="text-[#C5A059] font-medium hover:underline"
                          >
                            Edit Schema
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 2. FORM BUILDER & SCHEMA DESIGNER */}
      {mode === 'builder' && (
        <div className="bg-white rounded-lg border border-slate-200 p-5 shadow-xs space-y-5 text-xs">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                {activeForm ? `Edit Form Schema — v${activeForm.current_version}` : 'Configure New Custom Form'}
              </h3>
              <p className="text-xs text-slate-500">Form definitions are strictly versioned in the database.</p>
            </div>

            <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded">
              <button
                onClick={() => setBuilderTab('fields')}
                className={`px-3 py-1 rounded font-medium ${builderTab === 'fields' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'}`}
              >
                Fields Configuration ({formSchema.length})
              </button>
              <button
                onClick={() => setBuilderTab('preview')}
                className={`px-3 py-1 rounded font-medium ${builderTab === 'preview' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'}`}
              >
                Live Interactive Preview
              </button>
            </div>
          </div>

          {builderError && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded text-rose-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{builderError}</span>
            </div>
          )}

          {/* Form Meta */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">Form Title *</label>
              <input
                type="text"
                required
                value={formTitle}
                onChange={e => setFormTitle(e.target.value)}
                placeholder="e.g. County High-Altitude Facility Technical Assessment"
                className="w-full border border-slate-300 rounded px-2.5 py-1.5"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Form Key (Identifier)</label>
              <input
                type="text"
                disabled={!!activeForm}
                value={formKey}
                onChange={e => setFormKey(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ''))}
                placeholder="facility-tech-audit"
                className="w-full border border-slate-300 rounded px-2.5 py-1.5 font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Description / Purpose</label>
            <input
              type="text"
              value={formDescription}
              onChange={e => setFormDescription(e.target.value)}
              placeholder="Instructions for field officers filling this report..."
              className="w-full border border-slate-300 rounded px-2.5 py-1.5"
            />
          </div>

          {builderTab === 'fields' ? (
            <div className="space-y-4">
              {/* Add Field Box */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
                <span className="font-bold text-slate-800 block">Add New Field Definition</span>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] text-slate-600 mb-1">Field Label *</label>
                    <input
                      type="text"
                      placeholder="e.g. Current Structural Integrity"
                      value={newFieldLabel}
                      onChange={e => setNewFieldLabel(e.target.value)}
                      className="w-full border border-slate-300 rounded px-2 py-1 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-1">Field Type</label>
                    <select
                      value={newFieldType}
                      onChange={e => setNewFieldType(e.target.value as any)}
                      className="w-full border border-slate-300 rounded px-2 py-1 bg-white"
                    >
                      <option value="text">Short Text</option>
                      <option value="textarea">Long Text</option>
                      <option value="number">Numeric</option>
                      <option value="currency">Currency (KES)</option>
                      <option value="date">Date</option>
                      <option value="datetime">Date & Time</option>
                      <option value="dropdown">Dropdown (Single)</option>
                      <option value="multiselect">Multi-Select</option>
                      <option value="checkbox">Checkbox (Yes/No)</option>
                      <option value="file">File Attachment</option>
                      <option value="image">Photo Evidence</option>
                      <option value="location">GPS Coordinates</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-1">Required?</label>
                    <label className="flex items-center gap-2 mt-1">
                      <input
                        type="checkbox"
                        checked={newFieldRequired}
                        onChange={e => setNewFieldRequired(e.target.checked)}
                        className="rounded"
                      />
                      <span>Mandatory</span>
                    </label>
                  </div>
                </div>

                {['dropdown', 'multiselect'].includes(newFieldType) && (
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-1">Options (comma-separated)</label>
                    <input
                      type="text"
                      placeholder="Option 1, Option 2, Option 3"
                      value={newFieldOptions}
                      onChange={e => setNewFieldOptions(e.target.value)}
                      className="w-full border border-slate-300 rounded px-2 py-1 bg-white"
                    />
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleAddField}
                    className="px-3 py-1 bg-[#0F2444] text-white rounded font-medium"
                  >
                    Add Field to Schema
                  </button>
                </div>
              </div>

              {/* Current Schema Table */}
              <div className="border border-slate-200 rounded-lg overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[10px] font-bold">
                    <tr>
                      <th className="py-2 px-3">Order</th>
                      <th className="py-2 px-3">Field Label</th>
                      <th className="py-2 px-3">Key</th>
                      <th className="py-2 px-3">Type</th>
                      <th className="py-2 px-3">Required</th>
                      <th className="py-2 px-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {formSchema.map((field, idx) => (
                      <tr key={idx} className="hover:bg-slate-50">
                        <td className="py-2 px-3 font-mono text-slate-400">{idx + 1}</td>
                        <td className="py-2 px-3 font-bold text-slate-800">{field.label}</td>
                        <td className="py-2 px-3 font-mono text-slate-500">{field.key}</td>
                        <td className="py-2 px-3 capitalize text-slate-600">{field.type}</td>
                        <td className="py-2 px-3">
                          {field.required ? (
                            <span className="text-rose-600 font-bold">Yes</span>
                          ) : (
                            <span className="text-slate-400">Optional</span>
                          )}
                        </td>
                        <td className="py-2 px-3 text-right space-x-1">
                          <button
                            type="button"
                            onClick={() => handleMoveField(idx, 'up')}
                            disabled={idx === 0}
                            className="p-1 text-slate-400 hover:text-slate-800 disabled:opacity-30"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMoveField(idx, 'down')}
                            disabled={idx === formSchema.length - 1}
                            className="p-1 text-slate-400 hover:text-slate-800 disabled:opacity-30"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveField(idx)}
                            className="p-1 text-rose-500 hover:text-rose-700"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            /* Live Interactive Preview */
            <div className="p-5 border border-slate-200 rounded-lg bg-slate-50 space-y-4">
              <div className="border-b border-slate-200 pb-2">
                <span className="text-[10px] text-[#C5A059] font-bold uppercase tracking-wider font-mono">
                  Live Preview Mode
                </span>
                <h4 className="text-sm font-bold text-slate-900">{formTitle || 'Untitled Form'}</h4>
                <p className="text-xs text-slate-500">{formDescription || 'No description provided.'}</p>
              </div>

              <div className="space-y-3">
                {formSchema.map(field => (
                  <div key={field.key} className="space-y-1">
                    <label className="block font-semibold text-slate-800">
                      {field.label} {field.required && <span className="text-rose-600">*</span>}
                    </label>
                    {field.helpText && <p className="text-[10px] text-slate-400">{field.helpText}</p>}

                    {field.type === 'textarea' ? (
                      <textarea rows={2} disabled className="w-full border border-slate-300 rounded p-2 bg-white" />
                    ) : field.type === 'dropdown' ? (
                      <select disabled className="w-full border border-slate-300 rounded p-1.5 bg-white">
                        <option>Select an option...</option>
                        {field.options?.map(o => (
                          <option key={o}>{o}</option>
                        ))}
                      </select>
                    ) : field.type === 'checkbox' ? (
                      <label className="flex items-center gap-2">
                        <input type="checkbox" disabled />
                        <span>Confirm / Acknowledge</span>
                      </label>
                    ) : (
                      <input
                        type={field.type === 'number' || field.type === 'currency' ? 'number' : field.type === 'date' ? 'date' : 'text'}
                        disabled
                        placeholder={`Enter ${field.label}...`}
                        className="w-full border border-slate-300 rounded p-1.5 bg-white"
                      />
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeForm && (
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Version Changelog</label>
              <input
                type="text"
                value={changelog}
                onChange={e => setChangelog(e.target.value)}
                placeholder="Describe what changed in this version..."
                className="w-full border border-slate-300 rounded px-2.5 py-1.5"
              />
            </div>
          )}

          <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setMode('list')}
              className="px-3.5 py-1.5 border border-slate-300 rounded font-medium"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isPublishing}
              onClick={handlePublishForm}
              className="px-4 py-1.5 bg-[#0F2444] text-white rounded font-semibold hover:bg-[#183B70]"
            >
              {isPublishing ? 'Publishing Version...' : activeForm ? `Publish New Version (v${(activeForm.current_version || 1) + 1})` : 'Publish Form'}
            </button>
          </div>
        </div>
      )}

      {/* 3. FILL / SUBMIT FORM RESPONSE */}
      {mode === 'submit' && activeForm && (
        <div className="bg-white rounded-lg border border-slate-200 p-5 shadow-xs space-y-4 text-xs">
          <div>
            <span className="font-mono text-[10px] text-[#C5A059] font-bold uppercase">
              {docketName} · Version {activeForm.current_version}
            </span>
            <h3 className="text-base font-bold text-slate-900 mt-0.5">{activeForm.title}</h3>
            {activeForm.description && <p className="text-xs text-slate-500 mt-0.5">{activeForm.description}</p>}
          </div>

          {submitError && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded text-rose-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{submitError}</span>
            </div>
          )}

          {submitSuccess && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>{submitSuccess}</span>
            </div>
          )}

          <form onSubmit={handleSubmitResponse} className="space-y-4">
            {formSchema.map(field => (
              <div key={field.key} className="space-y-1">
                <label className="block font-semibold text-slate-800">
                  {field.label} {field.required && <span className="text-rose-600">*</span>}
                </label>
                {field.helpText && <p className="text-[10px] text-slate-400">{field.helpText}</p>}

                {field.type === 'textarea' ? (
                  <textarea
                    rows={3}
                    required={field.required}
                    value={submissionValues[field.key] || ''}
                    onChange={e => setSubmissionValues({ ...submissionValues, [field.key]: e.target.value })}
                    className="w-full border border-slate-300 rounded p-2"
                  />
                ) : field.type === 'dropdown' ? (
                  <select
                    required={field.required}
                    value={submissionValues[field.key] || ''}
                    onChange={e => setSubmissionValues({ ...submissionValues, [field.key]: e.target.value })}
                    className="w-full border border-slate-300 rounded p-1.5 bg-white"
                  >
                    <option value="">Select option...</option>
                    {field.options?.map(o => (
                      <option key={o} value={o}>
                        {o}
                      </option>
                    ))}
                  </select>
                ) : field.type === 'checkbox' ? (
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={!!submissionValues[field.key]}
                      onChange={e => setSubmissionValues({ ...submissionValues, [field.key]: e.target.checked })}
                      className="rounded"
                    />
                    <span>Yes / Confirmed</span>
                  </label>
                ) : (
                  <input
                    type={field.type === 'number' || field.type === 'currency' ? 'number' : field.type === 'date' ? 'date' : 'text'}
                    required={field.required}
                    value={submissionValues[field.key] || ''}
                    onChange={e => setSubmissionValues({ ...submissionValues, [field.key]: e.target.value })}
                    className="w-full border border-slate-300 rounded p-1.5"
                  />
                )}
              </div>
            ))}

            <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setMode('list')}
                className="px-3.5 py-1.5 border border-slate-300 rounded font-medium"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-4 py-1.5 bg-[#0F2444] text-white rounded font-semibold hover:bg-[#183B70] flex items-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{isSubmitting ? 'Submitting...' : 'Submit Official Response'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 4. SUBMISSIONS LOG VIEW */}
      {mode === 'submissions' && activeForm && (
        <div className="bg-white rounded-lg border border-slate-200 p-5 shadow-xs space-y-4 text-xs">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Submissions: {activeForm.title}
              </h3>
              <p className="text-xs text-slate-500">Recorded response ledger linked to versioned form definitions.</p>
            </div>
            <span className="font-mono text-slate-500">{submissions.length} Total Entries</span>
          </div>

          {submissions.length === 0 ? (
            <p className="text-xs text-slate-400 py-8 text-center">No submissions recorded for this form yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {submissions.map(s => (
                <div key={s.id} className="py-3 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <div>
                      <span className="font-bold text-slate-900">{s.submitter_name}</span>
                      <span className="text-slate-400 ml-1.5">({s.submitter_role})</span>
                      <span className="text-[10px] bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded font-mono ml-2">
                        v{s.version_number || 1}
                      </span>
                    </div>
                    <span className="font-mono text-slate-400 text-[11px]">
                      {new Date(s.submitted_at).toLocaleString()}
                    </span>
                  </div>

                  {/* Answers Display */}
                  <div className="p-3 bg-slate-50 rounded border border-slate-200 grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {Object.entries(s.submission_data || {}).map(([key, val]) => (
                      <div key={key} className="space-y-0.5">
                        <span className="text-[10px] text-slate-400 uppercase font-medium">{key.replace(/_/g, ' ')}:</span>
                        <p className="font-semibold text-slate-800 break-words">{String(val)}</p>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
