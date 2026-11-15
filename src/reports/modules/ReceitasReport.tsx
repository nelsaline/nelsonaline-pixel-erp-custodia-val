import React from 'react';
import { ReportHeader } from '../ReportHeader';
import { ReportFooter } from '../ReportFooter';

const brl = (v: number) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export const ReceitasReport: React.FC<any> = ({ items = [], filialName, filialCityState, periodo, tesoureiroLocal, dirigenteLocal }) => {
  const total = items.reduce((s: number, it: any) => s + (Number(it.valor) || 0), 0);
  return (
    <div id="printable-receitas-sheet" className="report-sheet p-6">
      <ReportHeader title="Relatório Analítico de Receitas" filialName={filialName} filialCityState={filialCityState} periodo={periodo} />
      <table className="report-table">
        <thead>
          <tr><th className="text-left">Data</th><th className="text-left">Categoria</th><th className="text-left">Descrição</th><th className="text-left">Forma</th><th className="text-right">Valor</th></tr>
        </thead>
        <tbody>
          {items.map((r: any, i: number) => (
            <tr key={r.id || i}><td>{r.data}</td><td>{r.categoria}</td><td>{r.descricao}</td><td>{r.formaPagamento}</td><td className="text-right font-semibold">{brl(r.valor)}</td></tr>
          ))}
        </tbody>
      </table>
      <div className="mt-4 text-right text-sm font-bold text-emerald-700">Total Entradas: {brl(total)}</div>
      <ReportFooter tesoureiroLocal={tesoureiroLocal} dirigenteLocal={dirigenteLocal} />
    </div>
  );
};
