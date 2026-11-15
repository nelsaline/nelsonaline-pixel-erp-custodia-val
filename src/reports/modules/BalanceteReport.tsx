import React from 'react';
import { ReportHeader } from '../ReportHeader';
import { ReportFooter } from '../ReportFooter';

const brl = (v: number) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export const BalanceteReport: React.FC<any> = ({
  title = 'DEMONSTRATIVO DE BALANCETE',
  subtitle,
  filialName,
  filialCityState,
  periodo,
  totalRec = 0,
  totalDesp = 0,
  saldoLiquido = 0,
  saldoInicial = 0,
  saldoFinal = 0,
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
    <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-xs border border-slate-200 rounded-xl p-3">
      <div><span className="text-slate-500 block">Saldo Inicial</span><strong>{brl(saldoInicial)}</strong></div>
      <div><span className="text-slate-500 block">Receitas</span><strong className="text-emerald-700">{brl(totalRec)}</strong></div>
      <div><span className="text-slate-500 block">Despesas</span><strong className="text-rose-700">{brl(totalDesp)}</strong></div>
      <div><span className="text-slate-500 block">Resultado</span><strong>{brl(saldoLiquido)}</strong></div>
      <div><span className="text-slate-500 block">Saldo Final</span><strong className="text-indigo-700">{brl(saldoFinal)}</strong></div>
    </div>
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
      <div>
        <h4 className="font-bold uppercase text-slate-600 mb-1">Entradas por Categoria</h4>
        <table className="report-table">
          <tbody>
            {Object.entries(recBreakdown).map(([k, v]: any) => (
              <tr key={k}><td>{k}</td><td className="text-right font-semibold">{brl(v)}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      <div>
        <h4 className="font-bold uppercase text-slate-600 mb-1">Saídas por Categoria</h4>
        <table className="report-table">
          <tbody>
            {Object.entries(despBreakdown).map(([k, v]: any) => (
              <tr key={k}><td>{k}</td><td className="text-right font-semibold">{brl(v)}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
    <ReportFooter dirigenteLocal={dirigenteLocal} tesoureiroLocal={tesoureiroLocal} tesoureiroGeral={tesoureiroGeral} conselhoFiscal={conselhoFiscal} presidente={presidente} />
  </div>
);
