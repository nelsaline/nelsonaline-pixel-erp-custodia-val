export type UserRole = 'ADMIN' | 'PASTOR' | 'TESOUREIRO' | 'SEGUNDO_TESOUREIRO' | 'DIRIGENTE_LOCAL';

export type MeioFinanceiro = 'CAIXA_FISICO' | 'CONTA_BANCARIA' | 'PENDENTE_CONCILIACAO';

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  filialId: string;
  ativo?: boolean;
}

export interface Filial {
  id: string;
  name: string;
  cidade?: string;
  estado?: string;
  cnpj?: string;
  responsavel?: string;
}

export interface Receita {
  id: string;
  data: string;
  filialId: string;
  categoria: string;
  valor: number;
  formaPagamento: string;
  meioFinanceiro?: MeioFinanceiro;
  descricao: string;
  criadoEm?: string;
  criadoPor?: string;
  cancelado?: boolean;
  statusContabil?: string;
  registroOriginalId?: string;
  motivoRetificacao?: string;
  retificadoEm?: string;
  retificadoPor?: string;
  sessaoCultoKey?: string;
  isIsentaRepasse?: boolean;
  isencaoAutorizadaPor?: string;
  isencaoAutorizadaPorUid?: string;
  isencaoAutorizadaPorRole?: UserRole;
  motivoIsencao?: string;
  documentoRefIsencao?: string;
}

export interface Despesa {
  id: string;
  data: string;
  filialId: string;
  categoria: string;
  subcategoria?: string;
  centroCusto?: string;
  descricao: string;
  fornecedor?: string;
  valor: number;
  formaPagamento: string;
  meioFinanceiro?: MeioFinanceiro;
  status?: string;
  comprovanteNome?: string;
  comprovanteUrl?: string;
  comprovantePath?: string;
  comprovanteTipo?: string;
  comprovanteEstado?: string;
  responsavel?: string;
  observacoes?: string;
  motivoRecusa?: string;
  criadoEm?: string;
  criadoPor?: string;
  cancelado?: boolean;
  statusContabil?: string;
  registroOriginalId?: string;
  motivoRetificacao?: string;
  retificadoEm?: string;
  retificadoPor?: string;
  contaPagarId?: string;
  tipoRepasse?: 'CORRENTE' | 'ADIANTAMENTO';
}

export interface TransferenciaCustodia {
  id: string;
  data: string;
  filialId: string;
  origem: 'CAIXA_FISICO' | 'CONTA_BANCARIA';
  destino: 'CAIXA_FISICO' | 'CONTA_BANCARIA';
  valor: number;
  descricao: string;
  criadoEm?: string;
  criadoPor?: string;
  cancelado?: boolean;
  statusContabil?: string;
  registroOriginalId?: string;
  motivoRetificacao?: string;
}

export interface SessaoApuracaoCulto {
  id: string;
  filialId: string;
  data: string;
  culto: string;
  proposito: 'GERAR' | 'CONFERIR';
  valorFisico: number;
  valorBanco: number;
  chaveUnica: string;
  observacao?: string;
  divergenciaDetectada?: number;
  criadoEm: string;
  criadoPor: string;
}

export interface ContaPagar {
  id: string;
  fornecedor: string;
  categoria: string;
  valor: number;
  vencimento: string;
  situacao: 'Pendente' | 'Pago';
  pagoEm?: string;
  criadoEm: string;
  filialId: string;
  formaPagamento?: string;
  meioPagamento?: MeioFinanceiro;
  descricao?: string;
  comprovanteNome?: string;
  comprovanteUrl?: string;
  comprovantePath?: string;
}

export interface Dizimista {
  id: string;
  nomeCompleto: string;
  telefone?: string;
  filialId: string;
  criadoEm?: string;
}

export interface PrestacaoContas {
  id: string;
  filialId: string;
  mesReferencia: string;
  status: string;
  situacao?: string;
  versao?: number;
  vistoDirigenteLocal?: boolean;
  vistoPorUid?: string;
  dataVistoDirigente?: string;
  governancaDirigente?: {
    cienciaStatus?: string;
    dirigenteNome?: string;
    dirigenteUid?: string;
    dataCiencia?: string;
  };
  enviadoEm?: string;
  enviadoPor?: string;
  enviadoPorUid?: string;
  analisadoEm?: string;
  analisadoPor?: string;
  analisadoPorUid?: string;
  motivoRejeicao?: string;
  observacoes?: string;
  hashIntegridade?: string;
  snapshotFinanceiro?: PosicaoFinanceiraSegregada;
  fechadoEm?: string;
}

export interface ConviteInstitucional {
  id: string;
  email: string;
  role: UserRole;
  filialId: string;
  token: string;
  status: 'Pendente' | 'Aceito' | 'Cancelado';
  criadoPor: string;
  criadoEm: string;
  expiresAt: string;
}

export interface AuditoriaLog {
  id: string;
  usuario: string;
  role: string;
  data: string;
  hora: string;
  ip: string;
  acao: string;
  filial_id?: string;
}

export interface OrcamentoAnual {
  id: string;
  filialId: string;
  ano: number;
  categorias?: Record<string, number>;
  tetoMensal?: number;
}

export interface TransacaoBancaria {
  id: string;
  data: string;
  descricao: string;
  valor: number;
  tipo: 'CREDITO' | 'DEBITO';
  conciliada?: boolean;
}

export interface Patrimonio {
  id: string;
  codigoPatrimonial?: string;
  nome: string;
  categoria: string;
  filialId: string;
  valorEstimado?: number;
  estadoConservacao?: string;
  fotoUrl?: string;
  criadoEm?: string;
}

export interface TransferenciaEmergencialSede {
  id: string;
  filialOrigemId: string;
  filialDestinoId?: string;
  valor: number;
  status: string;
  data: string;
}

export interface AberturaFinanceiraUnidade {
  id: string;
  filialId: string;
  anoExercicio?: number;
  competencia?: string;
  dataAbertura?: string;
  saldoInicial?: number;
  saldoInicialFisico?: number;
  saldoInicialBanco?: number;
  certificador?: string;
  certificadorUid?: string;
  certificadorRole?: UserRole;
  origemFonte?: 'SSOT_OFICIAL' | 'TRANSPORTE_HOMOLOGADO' | 'LAB_CONTINGENCIA' | 'CACHE_LOCAL';
  hashCertificado?: string;
  auditLogId?: string;
  homologadoEm?: string;
  documentoRef?: string;
  observacoes?: string;
}

export interface SaldoInicialCertificado {
  id: string;
  filialId: string;
  competencia: string; // Ex: '2026-11'
  saldoFisico: number; // Ex: 57.30
  saldoBanco: number;  // Ex: 0.00
  certificador: string;
  certificadorUid?: string;
  certificadorRole?: UserRole;
  origemFonte?: string;
  hashCertificado?: string;
  dataCertificacao: string;
  documentoRef: string;
  observacoes?: string;
}

export interface PosicaoFinanceiraSegregada {
  filialId: string;
  mesReferencia: string;
  saldoInicialFisico: number;
  saldoInicialBanco: number;
  saldoInicialTotal: number;
  entradasFisico: number;
  entradasBanco: number;
  entradasPendentes: number;
  totalEntradasAtivas: number;
  saidasFisico: number;
  saidasBanco: number;
  saidasPendentes?: number;
  totalSaidas: number;
  saldoAtualFisico: number;
  saldoAtualBanco: number;
  saldoTotalDisponivel: number;
  // Repasse Institucional 30%
  baseCalculoRepasse: number;
  receitasIsentasRepasse: number;
  percentualRepasse: number;
  repasseDevidoBruto: number;
  creditoAdiantamentoDisponivel: number;
  creditoAplicado: number;
  repasseJaCompensado?: number;
  repasseQuitado?: boolean;
  repasseLiquidoAPagar: number;
  // Auditoria & Rastreabilidade
  itensCanceladosCount: number;
  valorCanceladoTotal: number;
  transferenciasInternasEntradaFisico?: number;
  transferenciasInternasSaidaFisico?: number;
  transferenciasInternasEntradaBanco?: number;
  transferenciasInternasSaidaBanco?: number;
  origemSaldoInicial?: string;
  bloqueioAbertura?: boolean;
  motivoBloqueio?: string;
}

export interface ValidacaoCustodiaResult {
  permitido: boolean;
  saldoDisponivel: number;
  valorSolicitado: number;
  diferenca: number;
  meio: MeioFinanceiro;
  mensagem: string;
}

