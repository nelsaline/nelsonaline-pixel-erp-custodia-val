import React from 'react';
import { ReportHeader } from './ReportHeader';
import { ReportFooter } from './ReportFooter';

export const ContasPagarReport: React.FC<any> = ({
  items = [],
  filialName,
  filialCityState,
  periodo,
  tesoureiroLocal,
  dirigenteLocal
}) => {
  const total = items.reduce((s: number, it: any) => s + (Number(it.valor) || 0), 0);
  return (
    <div id="printable-contas-pagar-sheet" className="report-sheet p-6">
      <ReportHeader
        title="Relatório de Contas a Pagar e Obrigações"
        filialName={filialName}
        filialCityState={filialCityState}
        periodo={periodo}
      />
      <table className="report-table">
        <thead>
          <tr>
            <th className="text-left">Fornecedor</th>
            <th className="text-left">Categoria</th>
            <th className="text-left">Vencimento</th>
            <th className="text-left">Situação</th>
            <th className="text-right">Valor</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item: any, i: number) => (
            <tr key={item.id || i}>
              <td>{item.fornecedor}</td>
              <td>{item.categoria}</td>
              <td>{item.vencimento}</td>
              <td>{item.situacao}</td>
              <td className="text-right font-semibold">
                {Number(item.valor || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-4 text-right text-sm font-bold">
        Total: {total.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
      </div>
      <ReportFooter tesoureiroLocal={tesoureiroLocal} dirigenteLocal={dirigenteLocal} />
    </div>
  );
};

export const AtaHomologacaoReport: React.FC<any> = ({
  numeroAta,
  numeroHomologacao,
  filialName,
  filialCityState,
  mesReferencia,
  versao = 1,
  enviadoPor,
  dirigenteLocal,
  resultadoConferencia,
  saldoAnterior = 0,
  totalEntradas = 0,
  totalSaidas = 0,
  saldoFinal = 0,
  hashIntegridade
}) => {
  const brl = (v: number) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  return (
    <div id="printable-ata-homologacao-sheet" className="report-sheet p-6 space-y-4">
      <ReportHeader
        title={`Ata de Homologação ${numeroAta || ''}`}
        subtitle={`Versão v${versao} • ${numeroHomologacao || ''}`}
        filialName={filialName}
        filialCityState={filialCityState}
        periodo={mesReferencia}
        homologacaoCode={numeroHomologacao}
      />
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs border border-slate-200 rounded-xl p-4">
        <div>
          <p className="text-slate-500">Saldo Anterior</p>
          <p className="font-bold">{brl(saldoAnterior)}</p>
        </div>
        <div>
          <p className="text-slate-500">Total Entradas</p>
          <p className="font-bold text-emerald-700">{brl(totalEntradas)}</p>
        </div>
        <div>
          <p className="text-slate-500">Total Saídas</p>
          <p className="font-bold text-rose-700">{brl(totalSaidas)}</p>
        </div>
        <div>
          <p className="text-slate-500">Saldo Final</p>
          <p className="font-bold text-indigo-700">{brl(saldoFinal)}</p>
        </div>
      </div>
      <div className="text-xs space-y-1">
        <p><strong>Responsável Envio:</strong> {enviadoPor || '—'}</p>
        <p><strong>Dirigente Local:</strong> {dirigenteLocal || '—'}</p>
        <p><strong>Parecer / Resultado:</strong> {resultadoConferencia || 'Homologado'}</p>
        {hashIntegridade && <p className="font-mono text-[10px]">Hash SSOT: {hashIntegridade}</p>}
      </div>
      <ReportFooter dirigenteLocal={dirigenteLocal} tesoureiroLocal={enviadoPor} />
    </div>
  );
};

export { DizimistasReport } from './modules/DizimistasReport';
