import {
  AberturaFinanceiraUnidade,
  Despesa,
  FechamentoFinanceiroUnidade,
  FechamentoRepasseInfo,
  Filial,
  MovimentacaoCustodia,
  Receita,
  SaldoInicialCertificado,
  StatusFechamentoFinanceiro
} from '../types';
import { getStoredStrict, setStoredStrict } from '../utils/safeStorage';
import {
  calcularBalancoSegregado,
  isDespesaAtivaParaCalculo,
  isReceitaAtivaParaCalculo,
  validarCertificadoAbertura
} from '../utils/financeiroSegregado';
import { calcularRepasseInstitucional, isDespesaRepasseSede } from './repasseEngine';

const STORAGE_KEY = 'st_fechamentos_unidade';
export const STORAGE_KEY_ABERTURAS = 'st_aberturas_unidade';
export const STORAGE_KEY_SALDOS_CERTIFICADOS = 'st_saldos_iniciais_certificados';

export interface CustodiaInicialTransportada {
  caixa: number;
  banco: number;
  total: number;
  saldoInicialOperacional?: number;
  origemCompetencia: string;
  homologacaoProtocolo?: string;
  hashFechamento?: string;
  versaoFechamento?: number;
  tipoOrigem?:
    | 'POSICAO_FINANCEIRA_INICIAL_CERTIFICADA'
    | 'POSICAO_INICIAL_PENDENTE_CERTIFICACAO'
    | 'FECHAMENTO_ANTERIOR'
    | 'MARCO_ZERO_IMPLANTACAO'
    | 'HISTORICO_RECONCILIADO'
    | 'SALDO_PADRAO';
  aberturaInfo?: AberturaFinanceiraUnidade;
  saldoCertificadoInfo?: SaldoInicialCertificado;
}

export function getProximaCompetencia(competencia: string): string {
  const [anoStr, mesStr] = (competencia || '2026-01').split('-');
  let ano = parseInt(anoStr, 10);
  let mes = parseInt(mesStr, 10) + 1;
  if (mes > 12) {
    mes = 1;
    ano += 1;
  }
  return `${ano}-${String(mes).padStart(2, '0')}`;
}

export function getCompetenciaAnterior(competencia: string): string {
  const [anoStr, mesStr] = (competencia || '2026-01').split('-');
  let ano = parseInt(anoStr, 10);
  let mes = parseInt(mesStr, 10) - 1;
  if (mes < 1) {
    mes = 12;
    ano -= 1;
  }
  return `${ano}-${String(mes).padStart(2, '0')}`;
}

export function listarFechamentos(): FechamentoFinanceiroUnidade[] {
  return getStoredStrict<FechamentoFinanceiroUnidade[]>(STORAGE_KEY, {
    labFallback: [],
    isCriticalFinancial: true
  });
}

export function salvarFechamentos(lista: FechamentoFinanceiroUnidade[]): void {
  setStoredStrict(STORAGE_KEY, lista);
}

export function obterFechamentoVigente(
  unidadeId: string,
  competencia: string
): FechamentoFinanceiroUnidade | null {
  const todos = listarFechamentos();
  return todos.find(f => f.unidadeId === unidadeId && f.competencia === competencia && f.vigente) || null;
}

export function listarAberturas(): AberturaFinanceiraUnidade[] {
  return getStoredStrict<AberturaFinanceiraUnidade[]>(STORAGE_KEY_ABERTURAS, {
    labFallback: [],
    isCriticalFinancial: true
  });
}

export function obterAberturaUnidade(
  unidadeId: string,
  competencia?: string,
  aberturasList?: AberturaFinanceiraUnidade[]
): AberturaFinanceiraUnidade | null {
  const todas = aberturasList !== undefined ? aberturasList : listarAberturas();
  const cand = todas.find(a => {
    const sameUnit = (a.filialId || a.unidadeId) === unidadeId;
    const sameComp = !competencia || a.competencia === competencia || a.competenciaInicio === competencia;
    if (!sameUnit || !sameComp) return false;
    const valid = validarCertificadoAbertura(a, {
      expectedFilialId: unidadeId,
      expectedCompetencia: competencia
    });
    return valid.valido;
  });
  return cand || null;
}

export function obterSaldoInicialTransportado(
  unidadeId: string,
  competencia: string,
  saldoPadraoInicial = 0,
  _apenasOperacional = false,
  aberturasList?: AberturaFinanceiraUnidade[],
  saldosCertificadosList?: SaldoInicialCertificado[]
): number {
  const compAnterior = getCompetenciaAnterior(competencia);
  const fechAnterior = obterFechamentoVigente(unidadeId, compAnterior);
  if (fechAnterior && fechAnterior.statusFechamento === 'FECHADO') {
    return fechAnterior.saldoFinalApurado;
  }

  const abertura = obterAberturaUnidade(unidadeId, competencia, aberturasList);
  if (abertura) {
    return Number(
      abertura.saldoInicial ??
        (Number(abertura.saldoInicialFisico || 0) + Number(abertura.saldoInicialBanco || 0))
    );
  }

  if (saldosCertificadosList) {
    const s = saldosCertificadosList.find(
      sc => (sc.filialId || sc.igreja_id) === unidadeId && (sc.competencia || sc.competencia_entrada) === competencia
    );
    if (s) {
      return Number(s.saldo_inicial_total ?? Number(s.saldoFisico || 0) + Number(s.saldoBanco || 0));
    }
  }

  return saldoPadraoInicial;
}

export function obterCustodiaInicialTransportada(
  unidadeId: string,
  competencia: string,
  _todasReceitas?: Receita[],
  _todasDespesas?: Despesa[],
  _todasCustodia?: MovimentacaoCustodia[],
  _filial?: Filial,
  aberturasList?: AberturaFinanceiraUnidade[],
  saldosCertificadosList?: SaldoInicialCertificado[]
): CustodiaInicialTransportada {
  const compAnterior = getCompetenciaAnterior(competencia);
  const fechAnterior = obterFechamentoVigente(unidadeId, compAnterior);
  if (fechAnterior && fechAnterior.statusFechamento === 'FECHADO' && fechAnterior.composicaoCustodiaFinal) {
    return {
      caixa: fechAnterior.composicaoCustodiaFinal.caixa,
      banco: fechAnterior.composicaoCustodiaFinal.banco,
      total: fechAnterior.saldoFinalApurado,
      origemCompetencia: compAnterior,
      hashFechamento: fechAnterior.hashIntegridade,
      versaoFechamento: fechAnterior.versao,
      tipoOrigem: 'FECHAMENTO_ANTERIOR'
    };
  }

  const abertura = obterAberturaUnidade(unidadeId, competencia, aberturasList);
  if (abertura) {
    const caixa = Number(abertura.saldoInicialFisico ?? 0);
    const banco = Number(abertura.saldoInicialBanco ?? 0);
    const total = Number(abertura.saldoInicial ?? caixa + banco);
    return {
      caixa,
      banco,
      total,
      saldoInicialOperacional: total,
      origemCompetencia: abertura.competencia || competencia,
      homologacaoProtocolo: abertura.protocoloCertificacao || abertura.documentoRef,
      hashFechamento: abertura.hashCertificado,
      tipoOrigem: 'POSICAO_FINANCEIRA_INICIAL_CERTIFICADA',
      aberturaInfo: abertura
    };
  }

  if (saldosCertificadosList) {
    const sc = saldosCertificadosList.find(
      s => (s.filialId || s.igreja_id) === unidadeId && (s.competencia || s.competencia_entrada) === competencia
    );
    if (sc) {
      const caixa = Number(sc.saldoFisico ?? sc.saldo_inicial_caixa ?? 0);
      const banco = Number(sc.saldoBanco ?? sc.saldo_inicial_banco ?? 0);
      return {
        caixa,
        banco,
        total: Number(sc.saldo_inicial_total ?? caixa + banco),
        origemCompetencia: competencia,
        hashFechamento: sc.hashCertificado,
        tipoOrigem: 'POSICAO_FINANCEIRA_INICIAL_CERTIFICADA',
        saldoCertificadoInfo: sc
      };
    }
  }

  return {
    caixa: 0,
    banco: 0,
    total: 0,
    origemCompetencia: compAnterior,
    tipoOrigem: 'POSICAO_INICIAL_PENDENTE_CERTIFICACAO'
  };
}

export function obterInfoRepasse(
  unidadeId: string,
  competencia: string,
  receitas: Receita[],
  despesas: Despesa[]
): FechamentoRepasseInfo | undefined {
  if (unidadeId === 'SEDE') return undefined;
  const rep = calcularRepasseInstitucional({
    filial: { id: unidadeId, name: unidadeId, isSede: false },
    competencia,
    receitas,
    despesas
  });
  return {
    baseCalculo: rep.baseElegivelRepasse ?? rep.baseCalculo ?? 0,
    percentualAplicado: rep.aliquotaAplicada ?? rep.percentualRepasse ?? 30,
    repasseDevido: rep.repasseDevidoLiquido ?? 0,
    repasseEfetivamentePago: rep.repasseJaPago ?? 0,
    pendenciaExistente: rep.repasseAPagar ?? rep.repasseLiquidoAPagar ?? 0
  };
}

export function getDescricaoStatusGovernancaSede(
  fechamento: FechamentoFinanceiroUnidade | null
): string {
  if (!fechamento) return 'Competência Aberta / Sem Fechamento Formal';
  switch (fechamento.statusGovernancaSede) {
    case 'HOMOLOGADO':
      return 'Homologado pelo Conselho Fiscal';
    case 'HOMOLOGADO_COM_RESSALVAS':
      return 'Homologado com Ressalvas';
    case 'DEVOLVIDO_CORRECAO':
      return 'Devolvido para Correção';
    case 'AGUARDANDO_CONSELHO_FISCAL':
      return 'Visto Presidencial Concedido — Aguardando Conselho Fiscal';
    case 'AGUARDANDO_HOMOLOGACAO_INSTITUCIONAL':
      return 'Fechado pela Tesouraria — Aguardando Visto Presidencial';
    default:
      return fechamento.statusFechamento === 'FECHADO'
        ? 'Fechado Formalmente'
        : 'Em Elaboração';
  }
}

export { calcularBalancoSegregado, isDespesaAtivaParaCalculo, isReceitaAtivaParaCalculo, isDespesaRepasseSede };
export type { StatusFechamentoFinanceiro };
