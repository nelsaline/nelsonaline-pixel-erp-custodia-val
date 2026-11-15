import React from 'react';
import { ReportHeader } from '../ReportHeader';
import { ReportFooter } from '../ReportFooter';

const brl = (v: number) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export const DREReport: React.FC<any> = ({
  title = 'DEMONSTRAÇÃO DO RESULTADO (DRE)',
  subtitle,
  filialName,
  filialCityState,
  periodo,
  totalRec = 0,
  totalDesp = 0,
  saldoLiquido = 0,
  recBreakdown = {},
  despBreakdown = {},
  dirigenteLocal,
  tesoureiroLocal,
  tesoureiroGeral,
  conselhoFiscal,
  presidente
}) => (
  <div className="report-sheet p-6 space-y-4">
    <ReportHeader title={title} subtitle={subtitle} filialName={filialName} filialCityState={filialCityState} periodo={periodo} />
    <div className="grid grid-cols-3 gap-3 text-xs border border-slate-200 rounded-xl p-3">
      <div><span className="text-slate-500 block">Receita Operacional</span><strong className="text-emerald-700">{brl(totalRec)}</strong></div>
      <div><span className="text-slate-500 block">Despesa Operacional</span><strong className="text-rose-700">{brl(totalDesp)}</strong></div>
      <div><span className="text-slate-500 block">Superávit / Déficit</span><strong className="text-indigo-700">{brl(saldoLiquido)}</strong></div>
    </div>
    <table className="report-table">
      <thead><tr><th className="text-left">Conta / Grupo</th><th className="text-right">Valor</th></tr></thead>
      <tbody>
        {Object.entries(recBreakdown).map(([k, v]: any) => (
          <tr key={`r-${k}`}><td>(+) {k}</td><td className="text-right text-emerald-700">{brl(v)}</td></tr>
        ))}
        {Object.entries(despBreakdown).map(([k, v]: any) => (
          <tr key={`d-${k}`}><td>(-) {k}</td><td className="text-right text-rose-700">{brl(v)}</td></tr>
        ))}
      </tbody>
    </table>
    <ReportFooter dirigenteLocal={dirigenteLocal} tesoureiroLocal={tesoureiroLocal} tesoureiroGeral={tesoureiroGeral} conselhoFiscal={conselhoFiscal} presidente={presidente} />
  </div>
);
