import React from 'react';
import { ReportHeader } from '../ReportHeader';
import { ReportFooter } from '../ReportFooter';

const brl = (v: number) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export const ExtratoAnaliticoReport: React.FC<any> = ({
  items = [],
  filialName,
  filialCityState,
  periodo,
  filtroAplicado,
  tesoureiroLocal,
  dirigenteLocal,
  homologacaoCode
}) => (
  <div id="printable-extrato-analitico-sheet" className="report-sheet p-6">
    <ReportHeader
      title="Extrato Analítico de Movimentações"
      subtitle={filtroAplicado ? `Filtro: ${filtroAplicado}` : undefined}
      filialName={filialName}
      filialCityState={filialCityState}
      periodo={periodo}
      homologacaoCode={homologacaoCode}
    />
    <table className="report-table">
      <thead>
        <tr><th className="text-left">Data</th><th className="text-left">Tipo</th><th className="text-left">Categoria</th><th className="text-left">Descrição</th><th className="text-left">Forma</th><th className="text-right">Valor</th></tr>
      </thead>
      <tbody>
        {items.map((m: any, i: number) => (
          <tr key={m.id || i}>
            <td>{m.data}</td>
            <td>{m.tipo}</td>
            <td>{m.categoria}</td>
            <td>{m.descricao}</td>
            <td>{m.formaPagamento}</td>
            <td className="text-right font-semibold">{brl(m.valor)}</td>
          </tr>
        ))}
      </tbody>
    </table>
    <ReportFooter tesoureiroLocal={tesoureiroLocal} dirigenteLocal={dirigenteLocal} />
  </div>
);
