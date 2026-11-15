import React from 'react';
import { ReportHeader } from '../ReportHeader';
import { ReportFooter } from '../ReportFooter';

const brl = (v: number) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export const DespesasReport: React.FC<any> = ({ items = [], filialName, filialCityState, periodo, tesoureiroLocal, dirigenteLocal }) => {
  const total = items.reduce((s: number, it: any) => s + (Number(it.valor) || 0), 0);
  return (
    <div id="printable-despesas-sheet" className="report-sheet p-6">
      <ReportHeader title="Relatório Analítico de Despesas" filialName={filialName} filialCityState={filialCityState} periodo={periodo} />
      <table className="report-table">
        <thead>
          <tr><th className="text-left">Data</th><th className="text-left">Fornecedor</th><th className="text-left">Categoria</th><th className="text-left">Histórico</th><th className="text-right">Valor</th></tr>
        </thead>
        <tbody>
          {items.map((d: any, i: number) => (
            <tr key={d.id || i}><td>{d.data}</td><td>{d.fornecedor || '—'}</td><td>{d.categoria}</td><td>{d.historico || d.descricao}</td><td className="text-right font-semibold">{brl(d.valor)}</td></tr>
          ))}
        </tbody>
      </table>
      <div className="mt-4 text-right text-sm font-bold text-rose-700">Total Saídas: {brl(total)}</div>
      <ReportFooter tesoureiroLocal={tesoureiroLocal} dirigenteLocal={dirigenteLocal} />
    </div>
  );
};
