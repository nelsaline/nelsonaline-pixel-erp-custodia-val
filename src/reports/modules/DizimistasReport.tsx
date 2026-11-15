import React from 'react';
import { ReportHeader } from '../ReportHeader';
import { ReportFooter } from '../ReportFooter';

export const DizimistasReport: React.FC<any> = ({
  items = [],
  filialName,
  filialCityState,
  periodo,
  dirigenteLocal,
  tesoureiroLocal,
  tesoureiroGeral,
  conselhoFiscal,
  presidente
}) => (
  <div id="printable-dizimistas-sheet" className="report-sheet p-6">
    <ReportHeader title="Consolidado de Contribuintes e Dizimistas" filialName={filialName} filialCityState={filialCityState} periodo={periodo} />
    <table className="report-table">
      <thead>
        <tr><th className="text-left">Contribuinte</th><th className="text-left">Telefone / Contato</th><th className="text-right">Total Contribuído</th></tr>
      </thead>
      <tbody>
        {items.map((it: any, i: number) => (
          <tr key={it.id || i}>
            <td>{it.nome || it.nomeCompleto}</td>
            <td>{it.telefone || '—'}</td>
            <td className="text-right font-semibold">
              {Number(it.total ?? it.totalContribuido ?? 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
    <ReportFooter dirigenteLocal={dirigenteLocal} tesoureiroLocal={tesoureiroLocal} tesoureiroGeral={tesoureiroGeral} conselhoFiscal={conselhoFiscal} presidente={presidente} />
  </div>
);
