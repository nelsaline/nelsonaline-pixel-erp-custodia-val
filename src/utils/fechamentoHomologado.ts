import { FechamentoFinanceiroUnidade } from '../types';

export interface TotaisCompetenciaExibicao {
  saldoInicial: number;
  totalEntradas: number;
  totalSaidas: number;
  saldoFinal: number;
  isHomologadoFechado: boolean;
  versao?: number;
  hashIntegridade?: string;
}

export function obterTotaisCompetenciaExibicao(params: {
  fechamentoVigente: FechamentoFinanceiroUnidade | null;
  saldoInicialCalculado: number;
  totalReceitasCalculado: number;
  totalDespesasCalculado: number;
  saldoFinalCalculado: number;
}): TotaisCompetenciaExibicao {
  const {
    fechamentoVigente,
    saldoInicialCalculado,
    totalReceitasCalculado,
    totalDespesasCalculado,
    saldoFinalCalculado,
  } = params;

  if (fechamentoVigente && fechamentoVigente.statusFechamento === 'FECHADO') {
    return {
      saldoInicial: fechamentoVigente.saldoInicialTransportado,
      totalEntradas: fechamentoVigente.totalEntradas,
      totalSaidas: fechamentoVigente.totalSaidas,
      saldoFinal: fechamentoVigente.saldoFinalApurado,
      isHomologadoFechado: true,
      versao: fechamentoVigente.versao,
      hashIntegridade: fechamentoVigente.hashIntegridade,
    };
  }

  return {
    saldoInicial: saldoInicialCalculado,
    totalEntradas: totalReceitasCalculado,
    totalSaidas: totalDespesasCalculado,
    saldoFinal: saldoFinalCalculado,
    isHomologadoFechado: false,
  };
}
