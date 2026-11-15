import React from 'react';
import { CONFIG_INSTITUCIONAL } from '../config/institucional';

export interface ReportFooterProps {
  dirigenteLocal?: string;
  tesoureiroLocal?: string;
  tesoureiroGeral?: string;
  conselhoFiscal?: string;
  presidente?: string;
}

export const ReportFooter: React.FC<ReportFooterProps> = ({
  dirigenteLocal,
  tesoureiroLocal,
  tesoureiroGeral = CONFIG_INSTITUCIONAL.assinaturasOficiais?.tesoureiro?.nome || 'Tesouraria Geral Sede',
  conselhoFiscal = CONFIG_INSTITUCIONAL.assinaturasOficiais?.conselhoFiscal?.nome || 'Conselho Fiscal',
  presidente = CONFIG_INSTITUCIONAL.presidente
}) => {
  return (
    <div className="mt-8 pt-4 border-t border-slate-300 space-y-6 page-break-inside-avoid">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-center text-[10px] text-slate-700">
        {tesoureiroLocal && (
          <div className="pt-6 border-t border-slate-400">
            <p className="font-bold text-slate-900">{tesoureiroLocal}</p>
            <p>Tesouraria Local</p>
          </div>
        )}
        {dirigenteLocal && (
          <div className="pt-6 border-t border-slate-400">
            <p className="font-bold text-slate-900">{dirigenteLocal}</p>
            <p>Dirigente Local</p>
          </div>
        )}
        <div className="pt-6 border-t border-slate-400">
          <p className="font-bold text-slate-900">{tesoureiroGeral}</p>
          <p>Tesouraria Geral Sede</p>
        </div>
        <div className="pt-6 border-t border-slate-400">
          <p className="font-bold text-slate-900">{conselhoFiscal || presidente}</p>
          <p>Conselho Fiscal / Presidência</p>
        </div>
      </div>
      <div className="flex justify-between text-[9px] text-slate-500">
        <span>
          {CONFIG_INSTITUCIONAL.nome} • {CONFIG_INSTITUCIONAL.cnpj}
        </span>
        <span>Emitido em {new Date().toLocaleDateString('pt-BR')}</span>
      </div>
    </div>
  );
};
