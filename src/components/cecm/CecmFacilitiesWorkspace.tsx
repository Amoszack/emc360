import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { DocketHealthOperations } from '../dockets/DocketHealthOperations';
import { DocketSectorRegisters } from '../dockets/DocketSectorRegisters';
import { CountyAssetsCenter } from '../assets/CountyAssetsCenter';
import { Building2, Stethoscope, BookOpen, Package } from 'lucide-react';

interface CecmFacilitiesWorkspaceProps {
  docketId?: string;
  docketName?: string;
  isSuspended?: boolean;
}

export const CecmFacilitiesWorkspace: React.FC<CecmFacilitiesWorkspaceProps> = ({
  docketId,
  docketName,
  isSuspended = false,
}) => {
  const { user } = useAuth();
  const effectiveDocketId = docketId || user?.docket_id || 'health-services';
  const isHealth = effectiveDocketId === 'health-services';

  const [tab, setTab] = useState<'health_ops' | 'registers' | 'assets'>(
    isHealth ? 'health_ops' : 'registers'
  );

  return (
    <div className="space-y-5">
      {/* Workspace Header & Sub-Navigation */}
      <div className="bg-white border border-[#DCE3DE] rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold text-[#14532D] uppercase tracking-wider">
            {docketName || effectiveDocketId} · Facilities, Equipment & Assets
          </p>
          <h1 className="text-lg font-bold text-[#111C16] mt-0.5">
            {isHealth
              ? 'Health Facilities, Medicine, Equipment & Assets'
              : 'Departmental Facilities, Sector Registers & Assets'}
          </h1>
          <p className="text-xs text-[#52665A] mt-0.5">
            {isHealth
              ? 'Live management of county hospitals, dispensaries, KEMSA medicine stock, biomedical equipment, clinical personnel, and departmental assets.'
              : 'Authoritative registry of sectoral facilities, operational registers, resource stocks, inspections, and fixed assets.'}
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 shrink-0">
          {isHealth && (
            <button
              type="button"
              onClick={() => setTab('health_ops')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                tab === 'health_ops'
                  ? 'bg-[#14532D] text-white'
                  : 'bg-[#F3F5F4] text-[#24332B] hover:bg-[#E5EBE7]'
              }`}
            >
              <Stethoscope className="w-3.5 h-3.5" />
              Hospitals & Medicine Ledger
            </button>
          )}
          <button
            type="button"
            onClick={() => setTab('registers')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
              tab === 'registers'
                ? 'bg-[#14532D] text-white'
                : 'bg-[#F3F5F4] text-[#24332B] hover:bg-[#E5EBE7]'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            {isHealth ? 'Equipment, Personnel & Outreach' : 'Sector Facilities & Registers'}
          </button>
          <button
            type="button"
            onClick={() => setTab('assets')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
              tab === 'assets'
                ? 'bg-[#14532D] text-white'
                : 'bg-[#F3F5F4] text-[#24332B] hover:bg-[#E5EBE7]'
            }`}
          >
            <Package className="w-3.5 h-3.5" />
            Fixed Asset Register
          </button>
        </div>
      </div>

      {isHealth && tab === 'health_ops' && <DocketHealthOperations isSuspended={isSuspended} />}

      {tab === 'registers' && (
        <DocketSectorRegisters docketId={effectiveDocketId} isSuspended={isSuspended} />
      )}

      {tab === 'assets' && <CountyAssetsCenter />}
    </div>
  );
};
