import React from 'react';
import { ReportHeader } from '../ReportHeader';
import { ReportFooter } from '../ReportFooter';

const brl = (v: number) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export const ExecutivoReport: React.FC<any> = ({
  filialName,
  filialCityState,
  periodo,
  homologacaoCode,
  isHomologada,
  saldoInicial = 0,
  totalRec = 0,
  totalDesp = 0,
  saldoLiquido = 0,
  saldoFinal = 0,
  totalDinheiro = 0,
  totalBancario = 0,
  dirigenteLocal,
  tesoureiroLocal
}) => (
  <div className="report-sheet p-6 space-y-4">
    <ReportHeader title="Relatório Executivo de Prestação de Contas" filialName={filialName} filialCityState={filialCityState} periodo={periodo} homologacaoCode={homologacaoCode} />
    <div className="grid grid-cols-2 md:grid-cols-3 gap-3 text-xs border border-slate-200 rounded-xl p-4">
      <div><span className="text-slate-500 block">Status Homologação</span><strong>{isHomologada ? 'HOMOLOGADA' : 'EM ANÁLISE'}</strong></div>
      <div><span className="text-slate-500 block">Saldo Inicial</span><strong>{brl(saldoInicial)}</strong></div>
      <div><span className="text-slate-500 block">Total Receitas</span><strong className="text-emerald-700">{brl(totalRec)}</strong></div>
      <div><span className="text-slate-500 block">Total Despesas</span><strong className="text-rose-700">{brl(totalDesp)}</strong></div>
      <div><span className="text-slate-500 block">Resultado do Período</span><strong>{brl(saldoLiquido)}</strong></div>
      <div><span className="text-slate-500 block">Saldo Final</span><strong className="text-indigo-700">{brl(saldoFinal)}</strong></div>
      <div><span className="text-slate-500 block">Dinheiro / Físico</span><strong>{brl(totalDinheiro)}</strong></div>
      <div><span className="text-slate-500 block">Conta Bancária / PIX</span><strong>{brl(totalBancario)}</strong></div>
    </div>
    <ReportFooter dirigenteLocal={dirigenteLocal} tesoureiroLocal={tesoureiroLocal} />
  </div>
);
