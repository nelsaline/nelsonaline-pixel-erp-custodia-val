import React from 'react';
import { ReportHeader } from '../ReportHeader';
import { ReportFooter } from '../ReportFooter';

const brl = (v: number) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export const PatrimonioReport: React.FC<any> = ({ items = [], filialName, filialCityState, periodo, tesoureiroLocal, dirigenteLocal }) => {
  const total = items.reduce((s: number, it: any) => s + (Number(it.valorEstimado) || 0), 0);
  return (
    <div id="printable-patrimonio-sheet" className="report-sheet p-6">
      <ReportHeader title="Inventário Patrimonial" filialName={filialName} filialCityState={filialCityState} periodo={periodo} />
      <table className="report-table">
        <thead>
          <tr><th className="text-left">Tombamento</th><th className="text-left">Bem</th><th className="text-left">Categoria</th><th className="text-left">Estado</th><th className="text-right">Valor Estimado</th></tr>
        </thead>
        <tbody>
          {items.map((p: any, i: number) => (
            <tr key={p.id || i}><td>{p.codigoTombamento || 'S/N'}</td><td>{p.nomeBem}</td><td>{p.categoria}</td><td>{p.estadoConservacao}</td><td className="text-right font-semibold">{brl(p.valorEstimado)}</td></tr>
          ))}
        </tbody>
      </table>
      <div className="mt-4 text-right text-sm font-bold">Total Avaliado: {brl(total)}</div>
      <ReportFooter tesoureiroLocal={tesoureiroLocal} dirigenteLocal={dirigenteLocal} />
    </div>
  );
};

export const PrestacaoContasReport: React.FC<any> = ({
  filialName,
  filialCityState,
  periodo,
  homologacaoCode,
  saldoInicial = 0,
  totalRec = 0,
  totalDesp = 0,
  saldoFinal = 0,
  topDespesas = [],
  dirigenteLocal,
  tesoureiroLocal,
  tesoureiroGeral,
  conselhoFiscal,
  presidente
}) => (
  <div id="printable-prestacao-sheet" className="report-sheet p-6 space-y-4">
    <ReportHeader title="Demonstrativo de Prestação de Contas" filialName={filialName} filialCityState={filialCityState} periodo={periodo} homologacaoCode={homologacaoCode} />
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs border border-slate-200 rounded-xl p-4">
      <div><span className="text-slate-500 block">Saldo Anterior</span><strong>{brl(saldoInicial)}</strong></div>
      <div><span className="text-slate-500 block">Total Receitas</span><strong className="text-emerald-700">{brl(totalRec)}</strong></div>
      <div><span className="text-slate-500 block">Total Despesas</span><strong className="text-rose-700">{brl(totalDesp)}</strong></div>
      <div><span className="text-slate-500 block">Saldo Final</span><strong className="text-indigo-700">{brl(saldoFinal)}</strong></div>
    </div>
    {topDespesas.length > 0 && (
      <table className="report-table">
        <thead><tr><th className="text-left">Descrição</th><th className="text-left">Categoria</th><th className="text-right">Valor</th></tr></thead>
        <tbody>
          {topDespesas.map((d: any, i: number) => (
            <tr key={d.id || i}><td>{d.descricao}</td><td>{d.categoria}</td><td className="text-right font-semibold">{brl(d.valor)}</td></tr>
          ))}
        </tbody>
      </table>
    )}
    <ReportFooter dirigenteLocal={dirigenteLocal} tesoureiroLocal={tesoureiroLocal} tesoureiroGeral={tesoureiroGeral} conselhoFiscal={conselhoFiscal} presidente={presidente} />
  </div>
);

export const SedeFinanceiroReport: React.FC<any> = ({
  periodo,
  saldoInicial = 0,
  custodiaInicial = { caixa: 0, banco: 0 },
  receitasProprias = 0,
  despesasProprias = 0,
  repassesRecebidos = 0,
  saldoFinal = 0,
  custodiaFinal = { caixa: 0, banco: 0 },
  statusGovernanca
}) => (
  <div id="printable-sede-financeiro-sheet" className="report-sheet p-6 space-y-4">
    <ReportHeader title="Fechamento Consolidado da Sede Estadual" filialName="Sede Estadual AD Brás PB" periodo={periodo} />
    <div className="grid grid-cols-2 md:grid-cols-3 gap-3 text-xs border border-slate-200 rounded-xl p-4">
      <div><span className="text-slate-500 block">Saldo Inicial ({brl(custodiaInicial.caixa)} Físico / {brl(custodiaInicial.banco)} Banco)</span><strong>{brl(saldoInicial)}</strong></div>
      <div><span className="text-slate-500 block">Receitas Próprias</span><strong className="text-emerald-700">{brl(receitasProprias)}</strong></div>
      <div><span className="text-slate-500 block">Repasses Recebidos</span><strong className="text-indigo-700">{brl(repassesRecebidos)}</strong></div>
      <div><span className="text-slate-500 block">Despesas Próprias</span><strong className="text-rose-700">{brl(despesasProprias)}</strong></div>
      <div><span className="text-slate-500 block">Saldo Final ({brl(custodiaFinal.caixa)} Físico / {brl(custodiaFinal.banco)} Banco)</span><strong>{brl(saldoFinal)}</strong></div>
      <div><span className="text-slate-500 block">Governança</span><strong>{statusGovernanca || 'Em Elaboração'}</strong></div>
    </div>
    <ReportFooter />
  </div>
);
