import React from 'react';
import { ReportHeader } from '../ReportHeader';
import { ReportFooter } from '../ReportFooter';

const brl = (v: number) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export const FiscalReport: React.FC<any> = ({
  title = 'RELATÓRIO DE ENQUADRAMENTO CONTÁBIL',
  subtitle,
  filialName,
  filialCityState,
  periodo,
  totalRec = 0,
  totalDesp = 0,
  saldoLiquido = 0,
  dirigenteLocal,
  tesoureiroLocal,
  tesoureiroGeral,
  conselhoFiscal,
  presidente
}) => (
  <div className="report-sheet p-6 space-y-4">
    <ReportHeader title={title} subtitle={subtitle} filialName={filialName} filialCityState={filialCityState} periodo={periodo} />
    <div className="text-xs border border-slate-200 rounded-xl p-4 space-y-2">
      <p><strong>Entidade Imune:</strong> Art. 150, inciso VI, alínea b, da Constituição Federal de 1988.</p>
      <p><strong>Receitas Totais no Exercício:</strong> {brl(totalRec)}</p>
      <p><strong>Despesas Totais Aplicadas nas Finalidades Essenciais:</strong> {brl(totalDesp)}</p>
      <p><strong>Resultado Contábil Acumulado:</strong> {brl(saldoLiquido)}</p>
    </div>
    <ReportFooter dirigenteLocal={dirigenteLocal} tesoureiroLocal={tesoureiroLocal} tesoureiroGeral={tesoureiroGeral} conselhoFiscal={conselhoFiscal} presidente={presidente} />
  </div>
);

export const FluxoCaixaReport: React.FC<any> = ({
  title = 'RELATÓRIO DE FLUXO DE CAIXA',
  subtitle,
  filialName,
  filialCityState,
  periodo,
  totalRec = 0,
  totalDesp = 0,
  saldoInicial = 0,
  saldoFinal = 0,
  dirigenteLocal,
  tesoureiroLocal,
  tesoureiroGeral,
  conselhoFiscal,
  presidente
}) => (
  <div className="report-sheet p-6 space-y-4">
    <ReportHeader title={title} subtitle={subtitle} filialName={filialName} filialCityState={filialCityState} periodo={periodo} />
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs border border-slate-200 rounded-xl p-4">
      <div><span className="text-slate-500 block">Saldo Inicial</span><strong>{brl(saldoInicial)}</strong></div>
      <div><span className="text-slate-500 block">Entradas</span><strong className="text-emerald-700">{brl(totalRec)}</strong></div>
      <div><span className="text-slate-500 block">Saídas</span><strong className="text-rose-700">{brl(totalDesp)}</strong></div>
      <div><span className="text-slate-500 block">Saldo Final</span><strong className="text-indigo-700">{brl(saldoFinal)}</strong></div>
    </div>
    <ReportFooter dirigenteLocal={dirigenteLocal} tesoureiroLocal={tesoureiroLocal} tesoureiroGeral={tesoureiroGeral} conselhoFiscal={conselhoFiscal} presidente={presidente} />
  </div>
);
