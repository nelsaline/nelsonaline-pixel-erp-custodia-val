import { ContaPagar, Despesa, Filial, PrestacaoContas, Receita } from '../types';
import { ProjecaoFacilResult } from '../types/aiPreditiva';
import { isDespesaAtivaParaCalculo, isReceitaAtivaParaCalculo, round2 } from '../utils/financeiroSegregado';

export const AiPreditivaFacilService = {
  async obterProjecao(
    filial: Filial,
    competencia: string,
    receitas: Receita[],
    despesas: Despesa[],
    contasPagar: ContaPagar[],
    _prestacoes: PrestacaoContas[]
  ): Promise<ProjecaoFacilResult> {
    const recMes = (receitas || []).filter(
      r => r.filialId === filial.id && (r.data || '').startsWith(competencia) && isReceitaAtivaParaCalculo(r)
    );
    const despMes = (despesas || []).filter(
      d => d.filialId === filial.id && (d.data || '').startsWith(competencia) && isDespesaAtivaParaCalculo(d)
    );
    const cpPendentes = (contasPagar || []).filter(
      c => c.filialId === filial.id && c.situacao === 'Pendente' && (c.vencimento || '').startsWith(competencia)
    );

    const totalRec = round2(recMes.reduce((s, r) => s + (Number(r.valor) || 0), 0));
    const totalDesp = round2(despMes.reduce((s, d) => s + (Number(d.valor) || 0), 0));
    const totalCompromissos = round2(cpPendentes.reduce((s, c) => s + (Number(c.valor) || 0), 0));

    const receitaProjetada = totalRec > 0 ? round2(totalRec * 1.05) : 0;
    const despesaProjetada = round2(totalDesp + totalCompromissos);
    const saldoProjetado = round2(receitaProjetada - despesaProjetada);
    const riscoDeficit = saldoProjetado < 0;

    const alertas: ProjecaoFacilResult['alertas'] = [];
    if (riscoDeficit) {
      alertas.push({
        id: 'alerta_deficit',
        nivel: 'CRITICO',
        titulo: 'Risco de déficit operacional na competência',
        descricao: `Despesas e compromissos agendados (R$ ${despesaProjetada.toFixed(2)}) superam a receita projetada (R$ ${receitaProjetada.toFixed(2)}).`,
        recomendacao: 'Priorize obrigações essenciais e revise contas a pagar pendentes.'
      });
    } else if (totalCompromissos > 0) {
      alertas.push({
        id: 'alerta_cp',
        nivel: 'ATENCAO',
        titulo: `${cpPendentes.length} obrigação(ões) pendente(s) no mês`,
        descricao: `Total de R$ ${totalCompromissos.toFixed(2)} a vencer em ${competencia}.`,
        recomendacao: 'Mantenha reserva em custódia compatível para liquidação no prazo.'
      });
    } else {
      alertas.push({
        id: 'alerta_estavel',
        nivel: 'INFO',
        titulo: 'Equilíbrio financeiro preservado',
        descricao: `Saldo projetado positivo de R$ ${saldoProjetado.toFixed(2)} com base nos lançamentos ativos.`,
        recomendacao: 'Prossiga com a conferência regular dos cultos e emissão da prestação mensal.'
      });
    }

    return {
      filialId: filial.id,
      competencia,
      receitaProjetada,
      despesaProjetada,
      saldoProjetado,
      tendenciaArrecadacaoPct: totalRec > 0 ? 5.0 : 0,
      riscoDeficit,
      confiancaPercentual: recMes.length + despMes.length >= 4 ? 86 : 68,
      resumoExecutivo: riscoDeficit
        ? `Atenção: projeção indica pressão de caixa de R$ ${Math.abs(saldoProjetado).toFixed(2)} para ${filial.name} em ${competencia}.`
        : `Projeção indica estabilidade operacional para ${filial.name} em ${competencia}, com margem estimada de R$ ${saldoProjetado.toFixed(2)}.`,
      alertas,
      geradoEm: new Date().toISOString()
    };
  }
};
