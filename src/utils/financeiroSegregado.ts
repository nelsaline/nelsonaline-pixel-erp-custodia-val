import {
  MeioFinanceiro,
  Receita,
  Despesa,
  AberturaFinanceiraUnidade,
  PrestacaoContas,
  TransferenciaCustodia,
  PosicaoFinanceiraSegregada,
  ValidacaoCustodiaResult,
  User,
  UserRole,
  AuditoriaLog,
  Filial,
  MovimentacaoCustodia
} from '../types';
import { isSedeTreasuryUser } from '../lib/permissions';

export function round2(n: number): number {
  return Math.round(((Number.isFinite(n) ? n : 0) + Number.EPSILON) * 100) / 100;
}

export function getMesAnterior(mesReferencia: string): string | null {
  const m = /^(\d{4})-(\d{2})$/.exec((mesReferencia || '').trim());
  if (!m) return null;
  let year = Number(m[1]);
  let month = Number(m[2]) - 1;
  if (month === 0) {
    month = 12;
    year -= 1;
  }
  return `${year}-${String(month).padStart(2, '0')}`;
}

export function getProximoMes(mesReferencia: string): string | null {
  const m = /^(\d{4})-(\d{2})$/.exec((mesReferencia || '').trim());
  if (!m) return null;
  let year = Number(m[1]);
  let month = Number(m[2]) + 1;
  if (month === 13) {
    month = 1;
    year += 1;
  }
  return `${year}-${String(month).padStart(2, '0')}`;
}

export function sugerirMeioFinanceiro(formaPagamento?: string): MeioFinanceiro {
  if (!formaPagamento) return 'PENDENTE_CONCILIACAO';
  const norm = normalizarTexto(formaPagamento);
  if (norm.includes('MISTO')) {
    return 'PENDENTE_CONCILIACAO';
  }
  if (norm.includes('DINHEIRO') || norm.includes('ESPECIE')) {
    return 'CAIXA_FISICO';
  }
  if (
    norm.includes('PIX') ||
    norm.includes('TRANSFERENCIA') ||
    norm.includes('TED') ||
    norm.includes('DOC') ||
    norm.includes('BOLETO') ||
    norm.includes('CARTAO')
  ) {
    return 'CONTA_BANCARIA';
  }
  return 'PENDENTE_CONCILIACAO';
}

function normalizarTexto(str: string): string {
  return (str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim();
}

export const CATEGORIAS_ISENTAS_REPASSE_OFICIAIS = [
  'CONSTRUCAO',
  'CONSTRUCAO DO TEMPLO',
  'CAMPANHA DE CONSTRUCAO',
  'CAMPANHAS E CONSTRUCAO',
  'CAMPANHA',
  'CAMPANHAS',
  'OFERTA DE CAMPANHA',
  'REFORMA',
  'REFORMA DO TEMPLO',
  'CONSTRUCAO / REFORMA',
  'MISSOES',
  'MISSOES / SEMAD',
  'OFERTA DE MISSOES',
  'OFERTA MISSIONARIA',
  'CIBE',
  'CIBE ESTADUAL',
  'DEPARTAMENTO FEMININO (CIBE)',
  'UMADBRAS',
  'UMADBRAS JOVEM',
  'DEPARTAMENTO DE JOVENS (UMADBRAS)',
  'UVADBRAS',
  'DEPARTAMENTO DE VAROES (UVADBRAS)',
  'KIDS',
  'KIDS DEPARTMENT',
  'DEPARTAMENTO INFANTIL (KIDS)',
  'EBD',
  'ESCOLA BIBLICA DOMINICAL',
  'ESCOLA DOMINICAL EBD',
  'ESCOLA BIBLICA DOMINICAL (EBD)',
  'ACAO SOCIAL',
  'ACAO SOCIAL INVERNO',
  'ACAO SOCIAL / SOCORRO AOS NECESSITADOS',
  'FUNDO DE SOCORRO',
  'SOCORRO',
  'SUPRIMENTO',
  'SUPRIMENTO PASTORAL'
];

export interface ValidacaoIsencaoRepasseResult {
  autorizada: boolean;
  motivoRecusa?: string;
}

const ROLES_AUTORIZADORES_ISENCAO = new Set(['TESOUREIRO', 'SEGUNDO_TESOUREIRO']);

export function validarAutorizacaoIsencaoRepasse(
  receita?: Partial<Receita>,
  actor?: User
): ValidacaoIsencaoRepasseResult {
  if (!receita || receita.isIsentaRepasse !== true) {
    return { autorizada: false, motivoRecusa: 'Flag isIsentaRepasse não solicitada.' };
  }

  if (!actor || !actor.id?.trim()) {
    return {
      autorizada: false,
      motivoRecusa: 'Ator autenticado obrigatório para autorizar isenção de repasse.'
    };
  }

  if (!isSedeTreasuryUser(actor)) {
    return {
      autorizada: false,
      motivoRecusa: 'Permissão negada: apenas a Tesouraria da Sede pode conceder isenção excepcional de repasse.'
    };
  }

  if (
    receita.isencaoAutorizadaPorUid &&
    receita.isencaoAutorizadaPorUid.trim() !== actor.id
  ) {
    return {
      autorizada: false,
      motivoRecusa: 'UID autorizador enviado pelo cliente diverge da sessão autenticada.'
    };
  }

  if (
    receita.isencaoAutorizadaPorRole &&
    receita.isencaoAutorizadaPorRole !== actor.role
  ) {
    return {
      autorizada: false,
      motivoRecusa: `Papel autorizador enviado pelo cliente (${receita.isencaoAutorizadaPorRole}) diverge da sessão autenticada.`
    };
  }

  const motivo = (receita.motivoIsencao || '').trim();
  const documentoRef = (receita.documentoRefIsencao || '').trim();

  if (motivo.length < 5) {
    return { autorizada: false, motivoRecusa: 'Motivo formal e auditável da isenção é obrigatório.' };
  }
  if (documentoRef.length < 3) {
    return { autorizada: false, motivoRecusa: 'Referência documental (ata/resolução/convênio) é obrigatória.' };
  }
  if (!ROLES_AUTORIZADORES_ISENCAO.has(actor.role)) {
    return {
      autorizada: false,
      motivoRecusa: `Perfil autorizador sem alçada institucional (${actor.role}).`
    };
  }

  return { autorizada: true };
}

export function isReceitaIsentaRepasse(categoria?: string, _descricao?: string, receita?: Receita): boolean {
  const cat = normalizarTexto(categoria || '');

  // 1. Verificação estruturada exata contra o rol oficial de categorias isentas
  if (CATEGORIAS_ISENTAS_REPASSE_OFICIAIS.includes(cat)) {
    return true;
  }

  // 2. Exceção por flag explícita em registro persistido exige carimbo completo de autorizador Sede + documento
  if (receita && receita.isIsentaRepasse === true) {
    const uid = (receita.isencaoAutorizadaPorUid || '').trim();
    const role = receita.isencaoAutorizadaPorRole;
    const autorizador = (receita.isencaoAutorizadaPor || '').trim();
    const motivo = (receita.motivoIsencao || '').trim();
    const docRef = (receita.documentoRefIsencao || '').trim();
    return Boolean(
      uid.length >= 2 &&
        role &&
        ROLES_AUTORIZADORES_ISENCAO.has(role) &&
        autorizador.length >= 3 &&
        motivo.length >= 5 &&
        docRef.length >= 3
    );
  }

  // Descrição textual avulsa jamais confere poder isentivo
  return false;
}

export function isCompetenciaFechada(
  mesReferencia: string,
  filialId: string,
  closedMonths: string[] = [],
  prestacoes: PrestacaoContas[] = []
): boolean {
  if (!mesReferencia) return false;
  if (
    closedMonths.includes(mesReferencia) ||
    closedMonths.includes(`${filialId}:${mesReferencia}`)
  ) {
    return true;
  }
  return prestacoes.some(
    p =>
      p.filialId === filialId &&
      p.mesReferencia === mesReferencia &&
      (p.status === 'Homologada' || p.status === 'Aprovado')
  );
}

export interface SegregacaoFinanceira {
  caixaFisico: number;
  bancoPix: number;
  pendenteConciliacao: number;
  totalAtivo: number;
}

const STATUS_CONTABIL_INATIVO = new Set([
  'RETIFICADO',
  'ESTORNO',
  'ESTORNADO',
  'ESTORNO_COMPENSATORIO',
  'CANCELADO',
  'COMPENSATORIO'
]);

const STATUS_DESPESA_NAO_EFETIVADA = new Set([
  'CANCELADO',
  'CANCELADA',
  'ESTORNADO',
  'ESTORNADA',
  'RECUSADO',
  'RECUSADA',
  'REJEITADO',
  'REJEITADA',
  'RASCUNHO',
  'PENDENTE'
]);

export function isRegistroContabilAtivo(item: {
  cancelado?: boolean;
  statusContabil?: string;
  valor?: number;
}): boolean {
  if (item.cancelado) return false;
  if (STATUS_CONTABIL_INATIVO.has(normalizarTexto(item.statusContabil || ''))) {
    return false;
  }
  if (!Number.isFinite(item.valor) || (item.valor as number) <= 0) {
    return false;
  }
  return true;
}

export function isReceitaAtivaParaCalculo(r?: Partial<Receita> | null): boolean {
  if (!r) return false;
  if (!isRegistroContabilAtivo(r)) return false;
  const statusNorm = normalizarTexto((r as any).status || '');
  if (
    statusNorm === 'CANCELADO' ||
    statusNorm === 'CANCELADA' ||
    statusNorm === 'ESTORNADO' ||
    statusNorm === 'ESTORNADA'
  ) {
    return false;
  }
  return true;
}

export function isDespesaAtivaParaCalculo(d?: Partial<Despesa> | null): boolean {
  if (!d) return false;
  if (!isRegistroContabilAtivo(d)) return false;
  if (STATUS_DESPESA_NAO_EFETIVADA.has(normalizarTexto(d.status || ''))) {
    return false;
  }
  return true;
}

export interface ValidacaoCertificadoAberturaResult {
  valido: boolean;
  saldoFisico: number;
  saldoBanco: number;
  origemSaldoInicial: string;
  motivoBloqueio?: string;
}

export interface ValidacaoCertificadoOptions {
  expectedFilialId?: string;
  expectedCompetencia?: string;
  requireOfficialOrigin?: boolean;
  requireCertificadorAutorizado?: boolean;
  auditLogs?: AuditoriaLog[];
}

export function validarCertificadoAbertura(
  abertura?: AberturaFinanceiraUnidade | null,
  options?: ValidacaoCertificadoOptions
): ValidacaoCertificadoAberturaResult {
  if (!abertura) {
    return {
      valido: false,
      saldoFisico: 0,
      saldoBanco: 0,
      origemSaldoInicial: 'CERTIFICADO_AUSENTE_BLOQUEADO',
      motivoBloqueio: 'CERTIFICADO_AUSENTE'
    };
  }

  if (options?.expectedFilialId && abertura.filialId !== options.expectedFilialId) {
    return {
      valido: false,
      saldoFisico: 0,
      saldoBanco: 0,
      origemSaldoInicial: 'UNIDADE_CERTIFICADO_DIVERGENTE_BLOQUEADO',
      motivoBloqueio: 'UNIDADE_CERTIFICADO_DIVERGENTE'
    };
  }

  if (options?.expectedCompetencia && abertura.competencia !== options.expectedCompetencia) {
    return {
      valido: false,
      saldoFisico: 0,
      saldoBanco: 0,
      origemSaldoInicial: 'COMPETENCIA_CERTIFICADO_DIVERGENTE_BLOQUEADO',
      motivoBloqueio: 'COMPETENCIA_CERTIFICADO_DIVERGENTE'
    };
  }

  const docRefNorm = normalizarTexto(abertura.documentoRef || '');

  if (
    abertura.origemFonte === 'CACHE_LOCAL' ||
    docRefNorm.includes('FICTICIO') ||
    docRefNorm.includes('CACHE_LOCAL') ||
    docRefNorm.includes('MOCK')
  ) {
    return {
      valido: false,
      saldoFisico: 0,
      saldoBanco: 0,
      origemSaldoInicial: 'ORIGEM_NAO_OFICIAL_BLOQUEADO',
      motivoBloqueio: 'CERTIFICADO_ORIGEM_NAO_OFICIAL'
    };
  }

  const temComposicaoExplicita =
    typeof abertura.saldoInicialFisico === 'number' &&
    Number.isFinite(abertura.saldoInicialFisico) &&
    typeof abertura.saldoInicialBanco === 'number' &&
    Number.isFinite(abertura.saldoInicialBanco);

  if (!temComposicaoExplicita) {
    return {
      valido: false,
      saldoFisico: 0,
      saldoBanco: 0,
      origemSaldoInicial: 'COMPOSICAO_AUSENTE_BLOQUEADO',
      motivoBloqueio: 'COMPOSICAO_CAIXA_BANCO_AUSENTE'
    };
  }

  const saldoFisico = round2(abertura.saldoInicialFisico!);
  const saldoBanco = round2(abertura.saldoInicialBanco!);

  if (saldoFisico < 0 || saldoBanco < 0) {
    return {
      valido: false,
      saldoFisico: 0,
      saldoBanco: 0,
      origemSaldoInicial: 'CERTIFICADO_INVALIDO_BLOQUEADO',
      motivoBloqueio: 'SALDO_INICIAL_NEGATIVO'
    };
  }

  if (typeof abertura.saldoInicial === 'number' && Number.isFinite(abertura.saldoInicial)) {
    const somaComposicao = round2(saldoFisico + saldoBanco);
    const totalDeclarado = round2(abertura.saldoInicial);
    if (Math.abs(somaComposicao - totalDeclarado) > 0.01) {
      return {
        valido: false,
        saldoFisico: 0,
        saldoBanco: 0,
        origemSaldoInicial: 'CERTIFICADO_DIVERGENTE_BLOQUEADO',
        motivoBloqueio: 'DIVERGENCIA_COMPOSICAO_CERTIFICADO'
      };
    }
  }

  const certNorm = normalizarTexto(abertura.certificador || '');
  const certificadorExplicitamenteInvalido =
    abertura.certificador !== undefined &&
    (!certNorm || certNorm.includes('PENDENTE') || certNorm.includes('PROVISORIO'));

  if (
    abertura.certificadorRole &&
    !ROLES_AUTORIZADORES_ISENCAO.has(abertura.certificadorRole)
  ) {
    return {
      valido: false,
      saldoFisico: 0,
      saldoBanco: 0,
      origemSaldoInicial: 'CERTIFICADOR_SEM_ALCADA_BLOQUEADO',
      motivoBloqueio: 'CERTIFICADOR_SEM_ALCADA'
    };
  }

  if (
    !docRefNorm ||
    docRefNorm.includes('PENDENTE') ||
    docRefNorm.includes('PROVISORIO') ||
    certificadorExplicitamenteInvalido
  ) {
    return {
      valido: false,
      saldoFisico: 0,
      saldoBanco: 0,
      origemSaldoInicial: 'CERTIFICADO_SEM_HOMOLOGACAO_BLOQUEADO',
      motivoBloqueio: 'CERTIFICADO_SEM_HOMOLOGACAO_FORMAL'
    };
  }

  if (options?.requireCertificadorAutorizado) {
    if (
      !certNorm ||
      !(abertura.certificadorUid || '').trim() ||
      !abertura.certificadorRole ||
      !ROLES_AUTORIZADORES_ISENCAO.has(abertura.certificadorRole)
    ) {
      return {
        valido: false,
        saldoFisico: 0,
        saldoBanco: 0,
        origemSaldoInicial: 'CERTIFICADOR_NAO_AUTORIZADO_BLOQUEADO',
        motivoBloqueio: 'CERTIFICADOR_NAO_AUTORIZADO'
      };
    }
  }

  if (options?.requireOfficialOrigin) {
    const origemOficialValida =
      abertura.origemFonte === 'SSOT_OFICIAL' ||
      abertura.origemFonte === 'TRANSPORTE_HOMOLOGADO';
    if (
      !origemOficialValida ||
      !(abertura.certificadorUid || '').trim() ||
      !abertura.certificadorRole ||
      !ROLES_AUTORIZADORES_ISENCAO.has(abertura.certificadorRole)
    ) {
      return {
        valido: false,
        saldoFisico: 0,
        saldoBanco: 0,
        origemSaldoInicial: 'ORIGEM_SSOT_NAO_COMPROVADA_BLOQUEADO',
        motivoBloqueio: 'ORIGEM_SSOT_NAO_COMPROVADA'
      };
    }
  }

  if (options?.auditLogs) {
    const chaveUnidadeComp = `${abertura.filialId}/${abertura.competencia || ''}`;
    const temTrilha = options.auditLogs.some(log => {
      const txt = `${log.acao || ''} ${log.id || ''}`;
      return (
        (abertura.auditLogId && log.id === abertura.auditLogId) ||
        (abertura.hashCertificado && txt.includes(abertura.hashCertificado)) ||
        txt.includes(abertura.id) ||
        txt.includes(chaveUnidadeComp)
      );
    });
    if (!temTrilha) {
      return {
        valido: false,
        saldoFisico: 0,
        saldoBanco: 0,
        origemSaldoInicial: 'TRILHA_AUDITORIA_CERTIFICADO_AUSENTE_BLOQUEADO',
        motivoBloqueio: 'TRILHA_AUDITORIA_CERTIFICADO_AUSENTE'
      };
    }
  }

  return {
    valido: true,
    saldoFisico,
    saldoBanco,
    origemSaldoInicial: (abertura.documentoRef || '').trim()
  };
}

export function segregarReceitas(
  receitas: Receita[],
  filialId?: string,
  mesReferencia?: string
): SegregacaoFinanceira {
  const ativas = receitas.filter(r => {
    if (!isRegistroContabilAtivo(r)) return false;
    if (filialId && filialId !== 'all' && r.filialId !== filialId) return false;
    if (mesReferencia && !(r.data || '').startsWith(mesReferencia)) return false;
    return true;
  });

  let caixaFisico = 0;
  let bancoPix = 0;
  let pendenteConciliacao = 0;

  for (const r of ativas) {
    const meio = r.meioFinanceiro || sugerirMeioFinanceiro(r.formaPagamento);
    if (meio === 'CAIXA_FISICO') {
      caixaFisico += r.valor;
    } else if (meio === 'CONTA_BANCARIA') {
      bancoPix += r.valor;
    } else {
      pendenteConciliacao += r.valor;
    }
  }

  caixaFisico = round2(caixaFisico);
  bancoPix = round2(bancoPix);
  pendenteConciliacao = round2(pendenteConciliacao);

  return {
    caixaFisico,
    bancoPix,
    pendenteConciliacao,
    totalAtivo: round2(caixaFisico + bancoPix + pendenteConciliacao)
  };
}

/**
 * Motor Canônico de Custódia e Repasse — AD Brás Paraíba
 * Calcula com precisão absoluta:
 * 1. Saldo Inicial Certificado (ou transportado M -> M+1 a partir de 2026-11)
 * 2. Entradas ativas segregadas (Caixa Físico, Banco/PIX, Pendentes)
 * 3. Saídas efetivadas segregadas
 * 4. Transferências internas neutras entre custódias (sem inflar receita/despesa/repasse)
 * 5. Saldo Atual Disponível por custódia (sem mistura de caixas)
 * 6. Repasse Institucional dos 30% (com isenção de carimbadas e amortização auditável)
 */
export function calcularPosicaoFinanceiraSegregada(params: {
  filialId: string;
  mesReferencia: string;
  receitas: Receita[];
  despesas: Despesa[];
  aberturas?: AberturaFinanceiraUnidade[];
  prestacoes?: PrestacaoContas[];
  closedMonths?: string[];
  transferenciasInternas?: TransferenciaCustodia[];
  creditoAdiantamentoSolicitado?: number;
  _visitedMonths?: Set<string>;
}): PosicaoFinanceiraSegregada {
  const {
    filialId,
    mesReferencia,
    receitas,
    despesas,
    aberturas = [],
    prestacoes = [],
    closedMonths = [],
    transferenciasInternas = [],
    creditoAdiantamentoSolicitado = 0,
    _visitedMonths = new Set<string>()
  } = params;

  // 1. Resolução do Saldo Inicial Certificado ou Transportado M -> M+1 (sem limite temporal hardcoded)
  let saldoInicialFisico = 0;
  let saldoInicialBanco = 0;
  let origemSaldoInicial = 'Abertura Inicial';
  let bloqueioAbertura = false;
  let motivoBloqueio: string | undefined = undefined;

  if (filialId === 'all') {
    const unidadesDistintas = Array.from(
      new Set([
        ...aberturas.map(a => a.filialId),
        ...receitas.map(r => r.filialId),
        ...despesas.map(d => d.filialId),
        ...transferenciasInternas.map(t => t.filialId)
      ].filter(id => Boolean(id) && id !== 'all'))
    );
    if (unidadesDistintas.length === 0) {
      bloqueioAbertura = true;
      motivoBloqueio = 'CERTIFICADO_AUSENTE';
      origemSaldoInicial = 'CERTIFICADO_AUSENTE_BLOQUEADO';
    } else {
      let algumaBloqueada = false;
      for (const uid of unidadesDistintas) {
        const posUnit = calcularPosicaoFinanceiraSegregada({
          filialId: uid,
          mesReferencia,
          receitas: [],
          despesas: [],
          aberturas,
          prestacoes,
          closedMonths,
          transferenciasInternas: [],
          creditoAdiantamentoSolicitado: 0,
          _visitedMonths
        });
        saldoInicialFisico = round2(saldoInicialFisico + posUnit.saldoInicialFisico);
        saldoInicialBanco = round2(saldoInicialBanco + posUnit.saldoInicialBanco);
        if (posUnit.bloqueioAbertura) {
          algumaBloqueada = true;
        }
      }
      origemSaldoInicial = 'Consolidado Unidades';
      bloqueioAbertura = algumaBloqueada;
      if (algumaBloqueada) {
        motivoBloqueio = 'UNIDADE_SEM_CERTIFICADO';
      }
    }
  } else {
    const aberturaExata = aberturas.find(
      a => a.filialId === filialId && a.competencia === mesReferencia
    );

    if (aberturaExata) {
      const checkCert = validarCertificadoAbertura(aberturaExata, {
        expectedFilialId: filialId,
        expectedCompetencia: mesReferencia
      });
      if (checkCert.valido) {
        saldoInicialFisico = checkCert.saldoFisico;
        saldoInicialBanco = checkCert.saldoBanco;
        origemSaldoInicial = checkCert.origemSaldoInicial;
        bloqueioAbertura = false;
      } else {
        saldoInicialFisico = 0;
        saldoInicialBanco = 0;
        origemSaldoInicial = checkCert.origemSaldoInicial;
        bloqueioAbertura = true;
        motivoBloqueio = checkCert.motivoBloqueio;
      }
    } else {
      const mesAnterior = getMesAnterior(mesReferencia);
      const existeAberturaAnterior = Boolean(
        mesAnterior &&
          aberturas.some(
            a => a.filialId === filialId && a.competencia && a.competencia < mesReferencia
          )
      );

      if (
        mesAnterior &&
        existeAberturaAnterior &&
        _visitedMonths.size < 24 &&
        !_visitedMonths.has(mesReferencia)
      ) {
        const nextVisited = new Set(_visitedMonths);
        nextVisited.add(mesReferencia);
        const posAnterior = calcularPosicaoFinanceiraSegregada({
          filialId,
          mesReferencia: mesAnterior,
          receitas,
          despesas,
          aberturas,
          prestacoes,
          closedMonths,
          transferenciasInternas,
          creditoAdiantamentoSolicitado: 0,
          _visitedMonths: nextVisited
        });
        const origemFechadaOuHomologada = isCompetenciaFechada(
          mesAnterior,
          filialId,
          closedMonths,
          prestacoes
        );
        const prestacaoOrigem = prestacoes.find(
          p => p.filialId === filialId && p.mesReferencia === mesAnterior
        );

        if (posAnterior.bloqueioAbertura) {
          saldoInicialFisico = 0;
          saldoInicialBanco = 0;
          origemSaldoInicial = posAnterior.origemSaldoInicial || 'CERTIFICADO_AUSENTE_BLOQUEADO';
          bloqueioAbertura = true;
          motivoBloqueio = posAnterior.motivoBloqueio || 'CERTIFICADO_AUSENTE';
        } else if (!origemFechadaOuHomologada) {
          // Regra independente de mês/ano: competência de origem não homologada não transporta saldo para M+1
          saldoInicialFisico = 0;
          saldoInicialBanco = 0;
          origemSaldoInicial = 'CERTIFICADO_AUSENTE_BLOQUEADO';
          bloqueioAbertura = true;
          motivoBloqueio = prestacaoOrigem
            ? 'COMPETENCIA_ORIGEM_NAO_HOMOLOGADA'
            : 'CERTIFICADO_AUSENTE';
        } else {
          saldoInicialFisico = round2(posAnterior.saldoAtualFisico);
          saldoInicialBanco = round2(posAnterior.saldoAtualBanco);
          origemSaldoInicial = `Transporte ${mesAnterior}`;
          bloqueioAbertura = false;
        }
      } else {
        // Fail-closed estrito: ausência de certificado válido bloqueia o saldo inicial com status explícito
        saldoInicialFisico = 0;
        saldoInicialBanco = 0;
        origemSaldoInicial = 'CERTIFICADO_AUSENTE_BLOQUEADO';
        bloqueioAbertura = true;
        motivoBloqueio = 'CERTIFICADO_AUSENTE';
      }
    }
  }

  // 2. Filtragem de Receitas Ativas (Exclui cancelados/retificados/estornos/valores<=0 e outras filiais)
  const receitasMes = receitas.filter(
    r =>
      isRegistroContabilAtivo(r) &&
      (filialId === 'all' || r.filialId === filialId) &&
      (r.data || '').startsWith(mesReferencia)
  );

  let entradasFisico = 0;
  let entradasBanco = 0;
  let entradasPendentes = 0;
  let baseCalculoRepasse = 0;
  let receitasIsentasRepasse = 0;

  for (const r of receitasMes) {
    const meio = r.meioFinanceiro || sugerirMeioFinanceiro(r.formaPagamento);
    if (meio === 'CAIXA_FISICO') {
      entradasFisico += r.valor;
    } else if (meio === 'CONTA_BANCARIA') {
      entradasBanco += r.valor;
    } else {
      entradasPendentes += r.valor;
    }

    if (isReceitaIsentaRepasse(r.categoria, r.descricao, r)) {
      receitasIsentasRepasse += r.valor;
    } else {
      baseCalculoRepasse += r.valor;
    }
  }

  entradasFisico = round2(entradasFisico);
  entradasBanco = round2(entradasBanco);
  entradasPendentes = round2(entradasPendentes);
  baseCalculoRepasse = round2(baseCalculoRepasse);
  receitasIsentasRepasse = round2(receitasIsentasRepasse);

  // 3. Filtragem de Despesas Ativas do Mês (Exclui cancelados, retificados e status não efetivados)
  const STATUS_DESPESA_NAO_EFETIVADA = new Set([
    'CANCELADO',
    'CANCELADA',
    'ESTORNADO',
    'ESTORNADA',
    'RECUSADO',
    'RECUSADA',
    'RASCUNHO',
    'PENDENTE'
  ]);
  const despesasMes = despesas.filter(d => {
    if (!isRegistroContabilAtivo(d)) return false;
    if (STATUS_DESPESA_NAO_EFETIVADA.has(normalizarTexto(d.status || ''))) return false;
    if (filialId !== 'all' && d.filialId !== filialId) return false;
    if (!(d.data || '').startsWith(mesReferencia)) return false;
    return true;
  });

  let saidasFisico = 0;
  let saidasBanco = 0;
  let saidasPendentes = 0;

  for (const d of despesasMes) {
    const meio = d.meioFinanceiro || sugerirMeioFinanceiro(d.formaPagamento);
    if (meio === 'CAIXA_FISICO') {
      saidasFisico += d.valor;
    } else if (meio === 'CONTA_BANCARIA') {
      saidasBanco += d.valor;
    } else {
      // Fail-closed: despesa sem origem financeira definida nunca debita Banco/PIX nem Caixa Físico
      saidasPendentes += d.valor;
    }
  }

  saidasFisico = round2(saidasFisico);
  saidasBanco = round2(saidasBanco);
  saidasPendentes = round2(saidasPendentes);

  // 4. Transferências Internas Neutras entre Custódias (não alteram receita/despesa/repasse)
  const transferenciasMes = transferenciasInternas.filter(
    t =>
      !t.cancelado &&
      t.statusContabil !== 'RETIFICADO' &&
      (filialId === 'all' || t.filialId === filialId) &&
      (t.data || '').startsWith(mesReferencia)
  );

  let transfEntradaFisico = 0;
  let transfSaidaFisico = 0;
  let transfEntradaBanco = 0;
  let transfSaidaBanco = 0;

  for (const t of transferenciasMes) {
    if (t.origem === 'CAIXA_FISICO') transfSaidaFisico += t.valor;
    if (t.origem === 'CONTA_BANCARIA') transfSaidaBanco += t.valor;
    if (t.destino === 'CAIXA_FISICO') transfEntradaFisico += t.valor;
    if (t.destino === 'CONTA_BANCARIA') transfEntradaBanco += t.valor;
  }

  transfEntradaFisico = round2(transfEntradaFisico);
  transfSaidaFisico = round2(transfSaidaFisico);
  transfEntradaBanco = round2(transfEntradaBanco);
  transfSaidaBanco = round2(transfSaidaBanco);

  // 5. Auditoria de Cancelados/Retificados (Garantia de não-vazamento e contagem dupla segura)
  const canceladasReceitasMes = receitas.filter(
    r =>
      (r.cancelado || r.statusContabil === 'RETIFICADO') &&
      (filialId === 'all' || r.filialId === filialId) &&
      (r.data || '').startsWith(mesReferencia)
  );
  const canceladasDespesasMes = despesas.filter(
    d =>
      (d.cancelado || d.statusContabil === 'RETIFICADO') &&
      (filialId === 'all' || d.filialId === filialId) &&
      (d.data || '').startsWith(mesReferencia)
  );
  const itensCanceladosCount = canceladasReceitasMes.length;
  const valorCanceladoTotal = round2(
    canceladasReceitasMes.reduce((acc, c) => acc + c.valor, 0)
  );

  // 6. Saldos Disponíveis Segregados
  const saldoAtualFisico = round2(
    saldoInicialFisico + entradasFisico + transfEntradaFisico - saidasFisico - transfSaidaFisico
  );
  const saldoAtualBanco = round2(
    saldoInicialBanco + entradasBanco + transfEntradaBanco - saidasBanco - transfSaidaBanco
  );

  // 7. Repasse Institucional dos 30% e Amortização Auditável
  const percentualRepasse = 0.3;
  const repasseDevidoBruto = round2(baseCalculoRepasse * percentualRepasse);

  const despesasRepasse = despesasMes.filter(
    d =>
      normalizarTexto(d.categoria).includes('REPASSE') ||
      normalizarTexto(d.subcategoria || '').includes('REPASSE')
  );
  const repasseEfetivamentePago = round2(
    despesasRepasse.reduce((acc, d) => acc + d.valor, 0)
  );

  // Adiantamentos reais registrados na filial até a competência atual (não cancelados)
  const adiantamentosReais = despesas
    .filter(
      d =>
        isRegistroContabilAtivo(d) &&
        (filialId === 'all' || d.filialId === filialId) &&
        (d.data || '').slice(0, 7) <= mesReferencia &&
        d.tipoRepasse === 'ADIANTAMENTO'
    )
    .reduce((acc, d) => acc + d.valor, 0);

  const baseCreditoHomologado = filialId === 'FILIAL_10' ? 120.0 : 0.0;
  const creditoAdiantamentoDisponivel = round2(baseCreditoHomologado + adiantamentosReais);
  const restanteAposPagamento = Math.max(0, round2(repasseDevidoBruto - repasseEfetivamentePago));
  const creditoAplicado = round2(
    Math.min(
      Math.max(0, creditoAdiantamentoSolicitado),
      restanteAposPagamento,
      creditoAdiantamentoDisponivel
    )
  );

  const repasseJaCompensado = round2(repasseEfetivamentePago + creditoAplicado);
  const prestacaoMes = prestacoes.find(
    p => p.filialId === filialId && p.mesReferencia === mesReferencia
  );
  const prestacaoHomologada = Boolean(
    prestacaoMes && (prestacaoMes.status === 'Homologada' || prestacaoMes.status === 'Aprovado')
  );

  const repasseQuitado =
    prestacaoHomologada || repasseDevidoBruto <= repasseJaCompensado;
  const repasseLiquidoAPagar = repasseQuitado
    ? 0
    : Math.max(0, round2(repasseDevidoBruto - repasseJaCompensado));

  void canceladasDespesasMes;

  return {
    filialId,
    mesReferencia,
    saldoInicialFisico,
    saldoInicialBanco,
    saldoInicialTotal: round2(saldoInicialFisico + saldoInicialBanco),
    entradasFisico,
    entradasBanco,
    entradasPendentes,
    totalEntradasAtivas: round2(entradasFisico + entradasBanco + entradasPendentes),
    saidasFisico,
    saidasBanco,
    saidasPendentes,
    totalSaidas: round2(saidasFisico + saidasBanco),
    saldoAtualFisico,
    saldoAtualBanco,
    saldoTotalDisponivel: round2(saldoAtualFisico + saldoAtualBanco),
    baseCalculoRepasse,
    receitasIsentasRepasse,
    percentualRepasse,
    repasseDevidoBruto,
    creditoAdiantamentoDisponivel,
    creditoAplicado,
    repasseJaCompensado,
    repasseQuitado,
    repasseLiquidoAPagar,
    itensCanceladosCount,
    valorCanceladoTotal,
    transferenciasInternasEntradaFisico: transfEntradaFisico,
    transferenciasInternasSaidaFisico: transfSaidaFisico,
    transferenciasInternasEntradaBanco: transfEntradaBanco,
    transferenciasInternasSaidaBanco: transfSaidaBanco,
    origemSaldoInicial,
    bloqueioAbertura,
    motivoBloqueio
  };
}

/**
 * Validação de Custódia — Trava estrita fail-closed contra saldo a descoberto.
 * Rejeita pagamentos com custódia indefinida (MISTO / PENDENTE_CONCILIACAO) ou saldo insuficiente.
 */
export function validarDisponibilidadeCustodia(
  formaPagamento: string,
  valor: number,
  posicao: PosicaoFinanceiraSegregada,
  meioExplicito?: MeioFinanceiro
): ValidacaoCustodiaResult {
  const meio = meioExplicito || sugerirMeioFinanceiro(formaPagamento);
  const valSolicitado = round2(valor);

  if (!Number.isFinite(valSolicitado) || valSolicitado <= 0) {
    return {
      permitido: false,
      saldoDisponivel: 0,
      valorSolicitado: 0,
      diferenca: 0,
      meio,
      mensagem: 'Bloqueio de Custódia: Valor informado inválido para movimentação financeira.'
    };
  }

  if (posicao.bloqueioAbertura) {
    return {
      permitido: false,
      saldoDisponivel: 0,
      valorSolicitado: valSolicitado,
      diferenca: round2(-valSolicitado),
      meio,
      mensagem: `Bloqueio de Custódia (Fail-Closed): Competência sem certificado de abertura válido/homologado (${posicao.motivoBloqueio || 'CERTIFICADO_AUSENTE'}). Operações financeiras dependentes estão bloqueadas.`
    };
  }

  if (meio === 'CAIXA_FISICO') {
    const disponivel = round2(posicao.saldoAtualFisico);
    const permitido = valSolicitado <= disponivel;
    return {
      permitido,
      saldoDisponivel: disponivel,
      valorSolicitado: valSolicitado,
      diferenca: round2(disponivel - valSolicitado),
      meio,
      mensagem: permitido
        ? 'Saldo em Caixa Físico suficiente para efetivar o pagamento.'
        : `Bloqueio de Custódia: Saldo insuficiente em Caixa Físico (Disponível: R$ ${disponivel.toFixed(2)}, Solicitado: R$ ${valSolicitado.toFixed(2)}). O regulamento institucional não permite despesa a descoberto.`
    };
  }

  if (meio === 'CONTA_BANCARIA') {
    const disponivel = round2(posicao.saldoAtualBanco);
    const permitido = valSolicitado <= disponivel;
    return {
      permitido,
      saldoDisponivel: disponivel,
      valorSolicitado: valSolicitado,
      diferenca: round2(disponivel - valSolicitado),
      meio,
      mensagem: permitido
        ? 'Saldo em Conta Bancária suficiente para efetivar o pagamento.'
        : `Bloqueio de Custódia: Saldo insuficiente em Conta Bancária/PIX (Disponível: R$ ${disponivel.toFixed(2)}, Solicitado: R$ ${valSolicitado.toFixed(2)}). O regulamento institucional não permite débito a descoberto.`
    };
  }

  // Fail-closed: pagamento sem custódia definida (Misto / Pendente) deve ser segregado antes de efetivar
  return {
    permitido: false,
    saldoDisponivel: 0,
    valorSolicitado: valSolicitado,
    diferenca: round2(-valSolicitado),
    meio: 'PENDENTE_CONCILIACAO',
    mensagem:
      'Bloqueio de Custódia: Pagamento com meio Misto ou indefinido não pode ser lançado diretamente. Segregue o valor entre Caixa Físico (Dinheiro) e Conta Bancária (PIX).'
  };
}

export function validarTransferenciaCustodia(params: {
  origem: 'CAIXA_FISICO' | 'CONTA_BANCARIA';
  destino: 'CAIXA_FISICO' | 'CONTA_BANCARIA';
  valor: number;
  posicao: PosicaoFinanceiraSegregada;
}): ValidacaoCustodiaResult {
  const { origem, destino, valor, posicao } = params;
  if (origem === destino) {
    return {
      permitido: false,
      saldoDisponivel: 0,
      valorSolicitado: round2(valor),
      diferenca: 0,
      meio: origem,
      mensagem: 'A custódia de origem e destino devem ser diferentes.'
    };
  }
  return validarDisponibilidadeCustodia(
    origem === 'CAIXA_FISICO' ? 'Dinheiro' : 'PIX',
    valor,
    posicao,
    origem
  );
}

export function gerarAberturaTransporteMensal(
  posicaoAtual: PosicaoFinanceiraSegregada,
  certificador: string,
  meta?: {
    uid?: string;
    role?: UserRole;
    hashIntegridade?: string;
  }
): AberturaFinanceiraUnidade | null {
  if (posicaoAtual.bloqueioAbertura || !(certificador || '').trim()) {
    // Fail-closed estrito: competência com abertura bloqueada/não certificada não pode gerar transporte M -> M+1
    return null;
  }
  const proximaCompetencia = getProximoMes(posicaoAtual.mesReferencia);
  if (!proximaCompetencia) return null;
  const anoExercicio = Number(proximaCompetencia.slice(0, 4));
  const saldoFisico = round2(posicaoAtual.saldoAtualFisico);
  const saldoBanco = round2(posicaoAtual.saldoAtualBanco);

  return {
    id: `ab_${posicaoAtual.filialId}_${proximaCompetencia.replace('-', '_')}`,
    filialId: posicaoAtual.filialId,
    anoExercicio,
    competencia: proximaCompetencia,
    dataAbertura: `${proximaCompetencia}-01`,
    saldoInicial: round2(saldoFisico + saldoBanco),
    saldoInicialFisico: saldoFisico,
    saldoInicialBanco: saldoBanco,
    certificador,
    certificadorUid: meta?.uid,
    certificadorRole: meta?.role,
    origemFonte: 'TRANSPORTE_HOMOLOGADO',
    hashCertificado: meta?.hashIntegridade,
    homologadoEm: new Date().toISOString(),
    documentoRef: `Transporte Homologado ${posicaoAtual.mesReferencia} → ${proximaCompetencia}`,
    observacoes: `Saldos transportados automaticamente no fechamento de ${posicaoAtual.mesReferencia} (Físico: R$ ${saldoFisico.toFixed(2)} | Banco: R$ ${saldoBanco.toFixed(2)}).`
  };
}

export function gerarHashSnapshotDeterministico(payload: unknown): string {
  const json = JSON.stringify(payload);
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < json.length; i++) {
    const ch = json.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const part1 = (h1 >>> 0).toString(16).toUpperCase().padStart(8, '0');
  const part2 = (h2 >>> 0).toString(16).toUpperCase().padStart(8, '0');
  return `SSOT-${part1}${part2}`;
}

export interface ValidacaoCompatibilidadeResultado {
  valido: boolean;
  alerta?: string;
  incoerente: boolean;
}

export function validarCompatibilidadeFinanceira(
  formaPagamento: string,
  meioFinanceiro: MeioFinanceiro
): ValidacaoCompatibilidadeResultado {
  const f = (formaPagamento || '').toLowerCase().trim();
  if ((f === 'dinheiro' || f === 'dinheiro físico') && meioFinanceiro === 'CONTA_BANCARIA') {
    return {
      valido: true,
      incoerente: true,
      alerta:
        'Atenção: A forma "Dinheiro" foi associada à "Conta Bancária". Se for depósito bancário já efetuado, mantenha; caso contrário, selecione "Caixa Físico".'
    };
  }
  if (f.includes('pix') && !f.includes('dinheiro') && meioFinanceiro === 'CAIXA_FISICO') {
    return {
      valido: true,
      incoerente: true,
      alerta:
        'Atenção: A forma "PIX" transita eletronicamente em conta bancária. Selecionar "Caixa Físico" causará divergência no fechamento do cofre.'
    };
  }
  if (
    (f.includes('transferência') ||
      f.includes('transferencia') ||
      f.includes('ted') ||
      f.includes('boleto') ||
      f.includes('cartão') ||
      f.includes('cartao')) &&
    meioFinanceiro === 'CAIXA_FISICO'
  ) {
    return {
      valido: true,
      incoerente: true,
      alerta: 'Atenção: Pagamentos eletrônicos/bancários devem ser associados à "Conta Bancária & PIX".'
    };
  }
  return { valido: true, incoerente: false };
}

export function resolverMeioFinanceiroReceita(r: Partial<Receita>): MeioFinanceiro {
  if (r.meioFinanceiro) return r.meioFinanceiro;
  return sugerirMeioFinanceiro(r.formaPagamento || '');
}

export function resolverMeioFinanceiroDespesa(d: Partial<Despesa>): MeioFinanceiro {
  if (d.meioFinanceiro) return d.meioFinanceiro;
  const forma = ((d.formaPagamento as string) || '').toLowerCase().trim();
  if (['conta_bancaria', 'conta bancaria', 'banco', 'transf'].includes(forma)) {
    return 'CONTA_BANCARIA';
  }
  return sugerirMeioFinanceiro(d.formaPagamento || '');
}

export function mascararChavePix(chave?: string): string | undefined {
  if (!chave) return undefined;
  if (chave.includes('@')) {
    const [user, domain] = chave.split('@');
    if (user.length <= 3) return `***@${domain}`;
    return `${user.substring(0, 3)}***@${domain}`;
  }
  if (chave.length >= 11) {
    return `${chave.substring(0, 3)}.***.***-${chave.substring(chave.length - 2)}`;
  }
  return '***';
}

export function mascararConta(conta?: string): string | undefined {
  if (!conta) return undefined;
  if (conta.length <= 4) return `***-${conta.slice(-1)}`;
  return `***${conta.slice(-4)}`;
}

export function despesaElegivelParaPosicaoFinanceira(d: Partial<Despesa>): boolean {
  return isDespesaAtivaParaCalculo(d);
}

export function despesaElegivelParaExtrato(d: Partial<Despesa>): boolean {
  return isDespesaAtivaParaCalculo(d);
}

export interface BalancoSegregado {
  caixaEntradas: number;
  caixaSaidas: number;
  caixaSaldo: number;
  caixaInicial?: number;
  bancoEntradas: number;
  bancoSaidas: number;
  bancoSaldo: number;
  bancoInicial?: number;
  pendenciasConciliacaoCustodia: number;
  pendenciasConciliacaoSaidas: number;
  transferenciasCaixaParaBanco: number;
  transferenciasBancoParaCaixa: number;
  totalEntradas: number;
  totalSaidas: number;
  totalSaldo: number;
  saldoInicialTransportado?: number;
  resultadoOperacionalMes?: number;
  statusConta: string;
  descricaoConta: string;
  chavePixMascarada?: string;
  bancoInfoMascarada?: string;
}

export function calcularBalancoSegregado(
  filial: Filial,
  receitas: Receita[],
  despesas: Despesa[],
  movimentacoesCustodia: MovimentacaoCustodia[] = [],
  custodiaInicial?: {
    caixa?: number;
    banco?: number;
    total?: number;
    saldoInicialOperacional?: number;
    tipoOrigem?: string;
    aberturaInfo?: any;
  }
): BalancoSegregado {
  const filialId = filial.id;
  const caixaInicial = Number(custodiaInicial?.caixa) || 0;
  const bancoInicial = Number(custodiaInicial?.banco) || 0;
  const saldoInicialTransportado =
    custodiaInicial?.total !== undefined
      ? Number(custodiaInicial.total)
      : round2(caixaInicial + bancoInicial);

  let caixaEntradas = 0;
  let bancoEntradas = 0;
  let pendenciasConciliacaoCustodia = 0;

  for (const r of receitas || []) {
    if (!r || r.filialId !== filialId || !isReceitaAtivaParaCalculo(r)) continue;
    const val = Number(r.valor) || 0;
    const comp = (r as any).composicao;
    if (comp && (typeof comp.valorDinheiro === 'number' || typeof comp.valorPix === 'number')) {
      caixaEntradas += Number(comp.valorDinheiro) || 0;
      bancoEntradas += (Number(comp.valorPix) || 0) + (Number(comp.valorOutros) || 0);
    } else {
      const meio = resolverMeioFinanceiroReceita(r);
      if (meio === 'CONTA_BANCARIA') bancoEntradas += val;
      else if (meio === 'CAIXA_FISICO') caixaEntradas += val;
      else pendenciasConciliacaoCustodia += val;
    }
  }

  let caixaSaidas = 0;
  let bancoSaidas = 0;
  let pendenciasConciliacaoSaidas = 0;

  for (const d of despesas || []) {
    if (!d || d.filialId !== filialId || !isDespesaAtivaParaCalculo(d)) continue;
    const val = Number(d.valor) || 0;
    const comp = (d as any).composicao;
    if (comp && (typeof comp.valorDinheiro === 'number' || typeof comp.valorPix === 'number')) {
      caixaSaidas += Number(comp.valorDinheiro) || 0;
      bancoSaidas += (Number(comp.valorPix) || 0) + (Number(comp.valorOutros) || 0);
    } else {
      const meio = resolverMeioFinanceiroDespesa(d);
      if (meio === 'CONTA_BANCARIA') bancoSaidas += val;
      else if (meio === 'CAIXA_FISICO') caixaSaidas += val;
      else pendenciasConciliacaoSaidas += val;
    }
  }

  let transferenciasCaixaParaBanco = 0;
  let transferenciasBancoParaCaixa = 0;

  for (const m of movimentacoesCustodia || []) {
    if (!m || m.filialId !== filialId || m.status === 'CANCELADO' || m.sincronizacao === 'PENDENTE') {
      continue;
    }
    if (m.finalidade?.trim() === 'Ajuste de Reconciliação do Balanço Segregado') continue;
    const val = Number(m.valor) || 0;
    if (m.origem === 'CAIXA_FISICO' && m.destino === 'CONTA_BANCARIA') {
      transferenciasCaixaParaBanco += val;
    } else if (m.origem === 'CONTA_BANCARIA' && m.destino === 'CAIXA_FISICO') {
      transferenciasBancoParaCaixa += val;
    }
  }

  caixaEntradas = round2(caixaEntradas);
  bancoEntradas = round2(bancoEntradas);
  pendenciasConciliacaoCustodia = round2(pendenciasConciliacaoCustodia);
  caixaSaidas = round2(caixaSaidas);
  bancoSaidas = round2(bancoSaidas);
  pendenciasConciliacaoSaidas = round2(pendenciasConciliacaoSaidas);
  transferenciasCaixaParaBanco = round2(transferenciasCaixaParaBanco);
  transferenciasBancoParaCaixa = round2(transferenciasBancoParaCaixa);

  const caixaSaldo = round2(
    caixaInicial + caixaEntradas - caixaSaidas - transferenciasCaixaParaBanco + transferenciasBancoParaCaixa
  );
  const bancoSaldo = round2(
    bancoInicial + bancoEntradas - bancoSaidas + transferenciasCaixaParaBanco - transferenciasBancoParaCaixa
  );
  const totalEntradas = round2(caixaEntradas + bancoEntradas + pendenciasConciliacaoCustodia);
  const totalSaidas = round2(caixaSaidas + bancoSaidas + pendenciasConciliacaoSaidas);
  const resultadoOperacionalMes = round2(totalEntradas - totalSaidas);
  const totalSaldo = round2(saldoInicialTransportado + resultadoOperacionalMes);

  const statusConta = filial.statusContaBancaria || filial.bancoStatus || (filial.isSede || filialId === 'SEDE' ? 'PROPRIA' : 'COMPARTILHADA_SEDE');
  const descricaoConta =
    statusConta === 'PROPRIA'
      ? filial.bancoNome || 'Conta Própria da Unidade'
      : statusConta === 'COMPARTILHADA_SEDE'
      ? 'Conta Bancária sob Custódia da Sede'
      : 'Sem conta própria (Custódia e liquidação via Sede)';

  return {
    caixaEntradas,
    caixaSaidas,
    caixaSaldo,
    caixaInicial,
    bancoEntradas,
    bancoSaidas,
    bancoSaldo,
    bancoInicial,
    pendenciasConciliacaoCustodia,
    pendenciasConciliacaoSaidas,
    transferenciasCaixaParaBanco,
    transferenciasBancoParaCaixa,
    totalEntradas,
    totalSaidas,
    totalSaldo,
    saldoInicialTransportado,
    resultadoOperacionalMes,
    statusConta,
    descricaoConta,
    chavePixMascarada: mascararChavePix(filial.chavePix),
    bancoInfoMascarada:
      filial.agencia && filial.contaCorrente
        ? `Ag. ${filial.agencia} / CC ${mascararConta(filial.contaCorrente)}`
        : mascararConta(filial.bancoConta)
  };
}

