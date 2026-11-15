import React from 'react';
import { CONFIG_INSTITUCIONAL, getLogoUrl } from '../config/institucional';

export interface ReportHeaderProps {
  title: string;
  subtitle?: string;
  filialName?: string;
  filialCityState?: string;
  periodLabel?: string;
  periodo?: string;
  homologacaoCode?: string;
}

export const ReportHeader: React.FC<ReportHeaderProps> = ({
  title,
  subtitle,
  filialName = CONFIG_INSTITUCIONAL.nome,
  filialCityState = 'João Pessoa - PB',
  periodLabel = 'Competência',
  periodo = '',
  homologacaoCode
}) => {
  return (
    <div className="border-b-2 border-slate-900 pb-4 mb-5 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3">
        <img
          src={getLogoUrl()}
          alt={CONFIG_INSTITUCIONAL.sigla}
          className="w-12 h-12 rounded-xl object-contain bg-white border border-slate-200 p-1"
        />
        <div>
          <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
            {CONFIG_INSTITUCIONAL.ministerio} • {CONFIG_INSTITUCIONAL.nome}
          </p>
          <h1 className="text-base font-extrabold uppercase tracking-tight text-slate-900">
            {title}
          </h1>
          {subtitle && <p className="text-[11px] text-slate-600">{subtitle}</p>}
        </div>
      </div>
      <div className="text-right text-[11px] text-slate-700 space-y-0.5">
        <p className="font-bold text-slate-900">{filialName}</p>
        <p>{filialCityState}</p>
        {periodo && (
          <p>
            <span className="font-semibold">{periodLabel}:</span> {periodo}
          </p>
        )}
        {homologacaoCode && (
          <p className="font-mono text-[10px] font-bold text-indigo-700">{homologacaoCode}</p>
        )}
      </div>
    </div>
  );
};
