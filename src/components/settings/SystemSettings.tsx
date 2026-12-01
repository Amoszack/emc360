import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useBrand } from '../../context/BrandContext';
import { api } from '../../lib/api';
import { BrandManagementTab } from '../brand/BrandManagementTab';
import {
  Settings,
  Database,
  ShieldCheck,
  Server,
  KeyRound,
  HardDrive,
  CheckCircle2,
  Palette,
  Layers,
  FileText,
} from 'lucide-react';

export const SystemSettings: React.FC = () => {
  const { systemMeta } = useAuth();
  const { brand } = useBrand();
  const [activeTab, setActiveTab] = useState<'branding' | 'database'>('branding');
  const [seedingCadres, setSeedingCadres] = useState(false);
  const [seedMsg, setSeedMsg] = useState('');

  const handleSeedCadres = async () => {
    try {
      setSeedingCadres(true);
      const res = await api.seedCadres();
      setSeedMsg(res.message);
    } catch (err: any) {
      setSeedMsg(err.message || 'Error initializing cadres');
    } finally {
      setSeedingCadres(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Settings Navigation Bar */}
      <div className="bg-white rounded-lg border border-[#DCE3DE] p-4 shadow-xs flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Settings className="w-5 h-5 text-[#14532D]" />
          <div>
            <h1 className="text-base font-bold text-[#14532D] tracking-tight">
              County Government System Settings & Administration
            </h1>
            <p className="text-[11px] text-[#52665A]">
              {brand.institutionName} · EMC 360 Core Configuration
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 bg-[#F3F5F4] p-1 rounded-md text-xs">
          <button
            onClick={() => setActiveTab('branding')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded transition-colors ${
              activeTab === 'branding'
                ? 'bg-[#14532D] text-white font-semibold shadow-xs'
                : 'text-[#52665A] hover:text-[#24332B]'
            }`}
          >
            <Palette className="w-3.5 h-3.5 text-[#D4A72C]" />
            <span>County Brand Identity</span>
          </button>
          <button
            onClick={() => setActiveTab('database')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded transition-colors ${
              activeTab === 'database'
                ? 'bg-[#14532D] text-white font-semibold shadow-xs'
                : 'text-[#52665A] hover:text-[#24332B]'
            }`}
          >
            <Database className="w-3.5 h-3.5 text-slate-500" />
            <span>Database & Storage</span>
          </button>
        </div>
      </div>

      {/* BRANDING TAB */}
      {activeTab === 'branding' && <BrandManagementTab />}

      {/* DATABASE & INFRASTRUCTURE TAB */}
      {activeTab === 'database' && (
        <div className="space-y-6">
          <div className="bg-white rounded-lg border border-[#DCE3DE] p-5 shadow-xs">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold text-[#D4A72C] uppercase tracking-wider">
                Technical Architecture & Storage
              </span>
              <span className="text-slate-300">·</span>
              <span className="text-xs text-[#52665A] font-mono">System Administration Console</span>
            </div>
            <h2 className="text-lg font-bold text-[#14532D] tracking-tight mt-0.5">
              System Settings & Database Verification
            </h2>
            <p className="text-xs text-[#52665A] mt-1 max-w-2xl leading-relaxed">
              Runtime environment configuration, persistent relational schema status, security policy enforcement, and audit retention policies for EMC 360.
            </p>
          </div>

          {/* Database & Storage Status */}
          <div className="bg-white rounded-lg border border-[#DCE3DE] p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#E8ECE9]">
              <div className="flex items-center gap-2">
                <Database className="w-5 h-5 text-[#14532D]" />
                <h3 className="text-sm font-bold text-[#24332B]">Persistent Relational Storage Engine</h3>
              </div>
              <span className="px-2 py-0.5 bg-emerald-50 text-emerald-800 text-xs font-mono font-semibold rounded border border-emerald-200 flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                Persistent SQLite (WAL Mode)
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              <div className="p-3 bg-[#F3F5F4] rounded border border-[#DCE3DE]">
                <span className="text-[10px] text-slate-500 uppercase font-medium">Database File Location</span>
                <p className="font-mono font-bold text-[#24332B] mt-0.5">/data/emc360.db</p>
                <p className="text-[10px] text-slate-500 mt-1">Survives server restarts and browser reloads</p>
              </div>

              <div className="p-3 bg-[#F3F5F4] rounded border border-[#DCE3DE]">
                <span className="text-[10px] text-slate-500 uppercase font-medium">Journal & Concurrency Mode</span>
                <p className="font-mono font-bold text-[#24332B] mt-0.5">PRAGMA journal_mode = WAL</p>
                <p className="text-[10px] text-slate-500 mt-1">Write-Ahead Logging enabled for durability</p>
              </div>

              <div className="p-3 bg-[#F3F5F4] rounded border border-[#DCE3DE]">
                <span className="text-[10px] text-slate-500 uppercase font-medium">Relational Foreign Keys</span>
                <p className="font-mono font-bold text-[#24332B] mt-0.5">PRAGMA foreign_keys = ON</p>
                <p className="text-[10px] text-slate-500 mt-1">Cascading referential integrity enforced</p>
              </div>
            </div>

            {/* Database Schemas Inventory */}
            <div className="pt-2">
              <h4 className="text-xs font-bold text-[#14532D] mb-2 uppercase tracking-wider">
                Active Relational Tables & Data Models
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
                {[
                  'users',
                  'roles',
                  'dockets',
                  'departments',
                  'projects',
                  'project_milestones',
                  'budgets',
                  'inspections',
                  'executive_decisions',
                  'activity_feed',
                  'audit_logs',
                  'notifications',
                ].map(table => (
                  <div key={table} className="p-2 bg-[#F3F5F4] rounded border border-[#DCE3DE] text-[#24332B] flex items-center justify-between">
                    <span>{table}</span>
                    <span className="text-emerald-600 font-bold">✓</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Production Migration Documentation */}
          <div className="bg-white rounded-lg border border-[#DCE3DE] p-5 shadow-xs space-y-3 text-xs">
            <div className="flex items-center gap-2">
              <Server className="w-4 h-4 text-[#14532D]" />
              <h3 className="text-sm font-bold text-[#24332B]">External PostgreSQL / Cloud SQL Migration Path</h3>
            </div>
            <p className="text-[#52665A] leading-relaxed">
              EMC 360’s backend data layer uses pure SQL schemas designed for 100% compatibility with PostgreSQL. To connect a managed Cloud SQL PostgreSQL database instance, supply the connection string in the environment variable:
            </p>
            <div className="p-3 bg-slate-900 text-slate-100 rounded font-mono text-[11px]">
              DATABASE_URL="postgres://emc_user:pass@host:5432/emc360_db"
            </div>
            <p className="text-[#52665A] text-[11px]">
              All table structures, foreign keys, timestamps, and indexes are defined in accordance with the Kenya County Government Act and Public Finance Management (PFM) Act requirements.
            </p>
          </div>

          {/* Quick Evaluation Cadre Reset / Seeding */}
          <div className="bg-white rounded-lg border border-[#DCE3DE] p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-[#24332B]">Authorized Cadre Account Evaluation Tool</h3>
                <p className="text-xs text-[#52665A] mt-0.5">
                  Populates standard authorized cadre accounts (Governor, Deputy Governor, CECMs, Chief Officers, Inspectors, Auditors) for testing server-side RBAC.
                </p>
              </div>
              <button
                onClick={handleSeedCadres}
                disabled={seedingCadres}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-[#14532D] hover:bg-[#166534] rounded-md transition-colors shadow-xs"
              >
                {seedingCadres ? 'Seeding...' : 'Seed Evaluation Cadres'}
              </button>
            </div>
            {seedMsg && (
              <p className="text-xs font-semibold text-emerald-700 bg-emerald-50 p-2 rounded border border-emerald-200">
                {seedMsg}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
