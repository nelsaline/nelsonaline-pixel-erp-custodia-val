export type UserRole =
  | 'ADMIN'
  | 'ADMIN_TI'
  | 'ADMIN_GERAL'
  | 'PASTOR'
  | 'TESOUREIRO'
  | 'SEGUNDO_TESOUREIRO'
  | 'DIRIGENTE_LOCAL';

export type MeioFinanceiro = 'CAIXA_FISICO' | 'CONTA_BANCARIA' | 'PENDENTE_CONCILIACAO' | 'MISTO';

export interface ComposicaoCustodia {
  valorDinheiro?: number;
  valorPix?: number;
  valorOutros?: number;
}

export type FormaPagamento =
  | 'Dinheiro'
  | 'PIX'
  | 'Transferência'
  | 'Cartão Débito'
  | 'Cartão Crédito'
  | 'Boleto'
  | 'Cheque'
  | 'Misto (Dinheiro + PIX)'
  | string;

export type ReceitaCategoria =
  | 'Dízimos'
  | 'Ofertas'
  | 'Ofertas Cultos'
  | 'Ofertas Especiais'
  | 'Campanhas'
  | 'Doações'
  | 'Doações Especiais'
  | 'Eventos'
  | 'Transferência da Sede'
  | 'Entrada Interunidade'
  | 'Saldo Transportado'
  | 'Outras Receitas'
  | string;

export type ComprovanteTipo = 'DIGITAL' | 'FISICO_ENVELOPE' | 'NENHUM';
export type ComprovanteEstado = 'VALIDADO' | 'DIGITAL' | 'FISICO' | 'EM_CONFERENCIA' | 'AUSENTE' | 'REJEITADO' | 'PENDENTE';
export type ContaPagarStatus = 'Pendente' | 'Pago' | 'Vencido' | 'Cancelado';
export type PatrimonioSituacao = 'Ativo' | 'Em Manutenção' | 'Baixado' | 'Emprestado' | 'Extraviado' | string;
export type EstadoConservacaoBem = 'Novo' | 'Bom' | 'Regular' | 'Ruim' | 'Inservível' | string;
export type StatusContaBancariaFilial = 'ATIVA' | 'PENDENTE' | 'BLOQUEADA' | 'INATIVA' | 'PROPRIA' | 'COMPARTILHADA_SEDE' | 'SEM_CONTA' | string;
export type TipoContaBancaria = 'CORRENTE' | 'POUPANCA' | 'PAGAMENTO' | string;
export type TipoChavePix = 'CNPJ' | 'EMAIL' | 'TELEFONE' | 'ALEATORIA' | string;
export type LancamentoStatusContabil = 'ATIVO' | 'RETIFICADO' | 'ESTORNO' | 'ESTORNO_COMPENSATORIO' | 'RETIFICADORA' | 'CANCELADO';

export type DirigenteAprovacaoStatus =
  | 'Aguardando Ciência'
  | 'Ciência Concedida'
  | 'Homologado pelo Dirigente'
  | 'Em Análise'
  | 'Aprovado'
  | 'Reprovado'
  | 'Devolvido'
  | 'PENDENTE'
  | 'APROVADO'
  | 'RECUSADO'
  | 'NAO_SE_APLICA'
  | string;

export type SituacaoPrestacao =
  | 'Em elaboração'
  | 'Enviada'
  | 'Em análise'
  | 'Homologada pelo Dirigente'
  | 'Homologada pela Sede'
  | 'Rejeitada / Devolvida'
  | 'Reaberta'
  | string;

export type StatusRepasse =
  | 'PENDENTE'
  | 'PARCIAL'
  | 'PARCIALMENTE_PAGO'
  | 'LIQUIDADO'
  | 'QUITADO'
  | 'CREDITO_ANTECIPADO'
  | 'ISENTO'
  | 'ACIMA_DO_DEVIDO';

export interface AssinaturaDigitalInstitucional {
  usuarioId?: string;
  nome: string;
  cargo: string;
  role?: string;
  dataHora: string;
  hash: string;
  ip?: string;
}

export interface DirigenteGovernancaState {
  cienciaStatus?: string;
  aprovacaoStatus?: DirigenteAprovacaoStatus;
  dirigenteNome?: string;
  dirigenteUid?: string;
  dataCiencia?: string;
  motivoReprovacao?: string;
  observacao?: string;
  assinaturaDigital?: AssinaturaDigitalInstitucional;
  cienciaAssinatura?: AssinaturaDigitalInstitucional;
  aprovacaoAssinatura?: AssinaturaDigitalInstitucional;
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  filialId: string;
  ativo?: boolean;
  telefone?: string;
  avatarUrl?: string;
  genero?: 'M' | 'F';
}

export interface RegraRepasseFilial {
  filialId?: string;
  percentual?: number;
  aliquota?: number;
  isenta?: boolean;
  isento?: boolean;
  motivoIsencao?: string;
  motivoExcepcional?: string;
  atoAutorizativo?: string;
  autorizadoPor?: string;
  vigenciaInicio?: string;
  vigenciaFim?: string;
}

export interface Filial {
  id: string;
  name: string;
  nome?: string;
  cidade?: string;
  city?: string;
  estado?: string;
  state?: string;
  address?: string;
  endereco?: string;
  cnpj?: string;
  responsavel?: string;
  dirigente?: string;
  dirigenteLocal?: string;
  tesoureiro?: string;
  tesoureiroLocal?: string;
  segundoTesoureiroLocal?: string;
  tipo?: string;
  ativa?: boolean;
  isSede?: boolean;
  isLocal?: boolean;
  statusContaBancaria?: StatusContaBancariaFilial;
  bancoNome?: string;
  agencia?: string;
  contaCorrente?: string;
  bancoAgencia?: string;
  bancoConta?: string;
  bancoTipo?: TipoContaBancaria;
  bancoStatus?: StatusContaBancariaFilial;
  chavePix?: string;
  chavePixTipo?: TipoChavePix;
  regraRepasse?: RegraRepasseFilial;
}

export interface Receita {
  id: string;
  data: string;
  dataLancamento?: string;
  filialId: string;
  categoria: string;
  subcategoria?: string;
  valor: number;
  formaPagamento: string;
  meioFinanceiro?: MeioFinanceiro;
  composicao?: ComposicaoCustodia;
  descricao: string;
  dizimistaId?: string;
  dizimistaNome?: string;
  criadoEm?: string;
  criadoPor?: string;
  cancelado?: boolean;
  statusContabil?: LancamentoStatusContabil | string;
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
  observacoes?: string;
  comprovanteNome?: string;
  comprovanteUrl?: string;
  comprovantePath?: string;
  canceladoPor?: string;
  canceladoEm?: string;
}

export interface Despesa {
  id: string;
  data: string;
  dataPagamento?: string;
  competenciaContabil?: string;
  filialId: string;
  categoria: string;
  subcategoria?: string;
  centroCusto?: string;
  descricao: string;
  fornecedor?: string;
  valor: number;
  formaPagamento: string;
  meioFinanceiro?: MeioFinanceiro;
  composicao?: ComposicaoCustodia;
  status?: string;
  comprovanteNome?: string;
  comprovanteUrl?: string;
  comprovantePath?: string;
  comprovanteTipo?: ComprovanteTipo | string;
  comprovanteEstado?: ComprovanteEstado | string;
  motivoDevolucao?: string;
  responsavel?: string;
  observacoes?: string;
  motivoRecusa?: string;
  criadoEm?: string;
  criadoPor?: string;
  cancelado?: boolean;
  statusContabil?: LancamentoStatusContabil | string;
  registroOriginalId?: string;
  motivoRetificacao?: string;
  retificadoEm?: string;
  retificadoPor?: string;
  contaPagarId?: string;
  tipoRepasse?: 'CORRENTE' | 'ADIANTAMENTO';
  isAdiantamentoRepasse?: boolean;
  canceladoPor?: string;
  canceladoEm?: string;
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

export interface MovimentacaoCustodia {
  id: string;
  filialId: string;
  data: string;
  origem: MeioFinanceiro;
  destino: MeioFinanceiro;
  valor: number;
  descricao: string;
  finalidade?: string;
  status?: string;
  sincronizacao?: string;
  comprovanteUrl?: string;
  comprovanteNome?: string;
  criadoPor?: string;
  criadoPorId?: string;
  criadoEm?: string;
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

export interface FechamentoCulto {
  id: string;
  filialId: string;
  data: string;
  culto?: string;
  identificacaoCulto?: string;
  valorFisico?: number;
  valorDinheiro?: number;
  valorBanco?: number;
  valorPix?: number;
  total?: number;
  valorTotal?: number;
  responsavel?: string;
  fechadoPorNome?: string;
  conferidoPor?: string;
  validadoPorNome?: string;
  status?: string;
  observacao?: string;
  observacoes?: string;
  criadoEm: string;
  chaveUnica?: string;
}

export interface ContaPagar {
  id: string;
  fornecedor: string;
  categoria: string;
  valor: number;
  vencimento: string;
  situacao: ContaPagarStatus | 'Pendente' | 'Pago';
  pagoEm?: string;
  criadoEm: string;
  filialId: string;
  formaPagamento?: string;
  meioPagamento?: MeioFinanceiro;
  descricao?: string;
  comprovanteNome?: string;
  comprovanteUrl?: string;
  comprovantePath?: string;
  recorrente?: boolean;
  recorrencia?: 'Nenhuma' | 'Mensal' | 'Bimestral' | 'Trimestral' | 'Semestral' | 'Anual' | string;
}

export interface Dizimista {
  id: string;
  nomeCompleto: string;
  telefone?: string;
  email?: string;
  cpf?: string;
  filialId: string;
  congregacao?: string;
  igrejaId?: string;
  ativo?: boolean;
  criadoEm?: string;
}

export interface PrestacaoContas {
  id: string;
  filialId: string;
  mesReferencia: string;
  status: string;
  situacao?: SituacaoPrestacao | string;
  versao?: number;
  vistoDirigenteLocal?: boolean;
  vistoPorUid?: string;
  dataVistoDirigente?: string;
  governancaDirigente?: DirigenteGovernancaState;
  enviadoEm?: string;
  enviadoPor?: string;
  enviadoPorUid?: string;
  analisadoEm?: string;
  analisadoPor?: string;
  analisadoPorUid?: string;
  homologadoSedeEm?: string;
  homologadoSedePor?: string;
  protocolo?: string;
  protocoloHomologacaoSede?: string;
  numeroRecibo?: string;
  hashSHA256?: string;
  motivoRejeicao?: string;
  observacoes?: string;
  hashIntegridade?: string;
  numeroHomologacao?: string;
  snapshotFinanceiro?: PosicaoFinanceiraSegregada;
  fechadoEm?: string;
  totalReceitas?: number;
  totalDespesas?: number;
  saldo?: number;
  saldoAnterior?: number;
  saldoFinal?: number;
  saldoInicial?: number;
}

export interface ReaberturaPrestacaoRequest {
  id?: string;
  prestacaoId?: string;
  filialId?: string;
  mesReferencia?: string;
  motivo: string;
  solicitadoPor?: string;
  solicitante?: string;
  dataSolicitacao?: string;
  dataHora?: string;
  aprovadoPor?: string;
  dataAprovacao?: string;
  status?: string;
}

export interface RepasseInstitucionalRecebido {
  id: string;
  filialId: string;
  filialOrigemId?: string;
  filialOrigemNome?: string;
  mesReferencia: string;
  valor: number;
  dataRecebimento: string;
  comprovanteUrl?: string;
  meioFinanceiro?: MeioFinanceiro;
  observacoes?: string;
  parecer?: string;
  confirmadoPor?: string;
  confirmadoPorNome?: string;
  status?: string;
}

export interface ExcecaoRepasse {
  id: string;
  filialId: string;
  igrejaId?: string;
  mesReferencia?: string;
  competenciaInicio?: string;
  competenciaFim?: string;
  receitaId?: string;
  percentualEspecial?: number;
  aliquotaExcepcional?: number;
  isento: boolean;
  motivo: string;
  motivoExcepcional?: string;
  documentoRef?: string;
  atoAutorizativo?: string;
  autorizadoPor: string;
  autorizadoPorNome?: string;
  autorizadoPorUid?: string;
  autorizadoPorRole?: UserRole;
  dataAutorizacao: string;
  status?: 'AUTORIZADA' | 'REVOGADA' | string;
}

export interface RepasseCalculoResult {
  competencia?: string;
  filialId?: string;
  baseCalculo?: number;
  baseElegivelRepasse?: number;
  totalReceitasBrutas?: number;
  totalReceitasIsentas?: number;
  receitasIsentas?: number;
  percentualRepasse?: number;
  aliquotaAplicada?: number;
  isento?: boolean;
  motivoIsencao?: string;
  atoAutorizativo?: string;
  repasseConstituido?: number;
  creditoAnteriorCompensado?: number;
  repasseDevidoLiquido?: number;
  repasseDevidoBruto?: number;
  repasseJaPago?: number;
  creditoCompensadoNoMes?: number;
  repasseLiquidadoTotal?: number;
  creditoAdiantamentoDisponivel?: number;
  creditoAplicado?: number;
  repasseJaCompensado?: number;
  repasseLiquidoAPagar?: number;
  repasseAPagar?: number;
  saldoCredorGerado?: number;
  repasseQuitado?: boolean;
  statusRepasse?: StatusRepasse;
  status?: StatusRepasse;
  saldoFinanceiroCaixaEBancos?: number;
  contasPagarPendentes?: number;
  disponivelReal?: number;
  alertaCaixaComprometido?: boolean;
  deficitDisponibilidade?: number;
}

export interface SolicitacaoRetificacao {
  id: string;
  tipoLancamento: 'RECEITA' | 'DESPESA';
  lancamentoOriginalId: string;
  filialId: string;
  prestacaoId?: string;
  status: 'PENDENTE' | 'APROVADA' | 'RECUSADA';
  motivoErro: string;
  motivoRecusa?: string;
  parecerSede?: string;
  solicitanteId?: string;
  solicitanteNome: string;
  solicitanteCargo?: string;
  dataSolicitacao: string;
  analisadoPorId?: string;
  analisadoPorNome?: string;
  analisadoPorCargo?: string;
  dataAnalise?: string;
  lancamentoEstornoId?: string;
  lancamentoNovoId?: string;
  dadosPropostos?: {
    valorTotal?: number;
    valor?: number;
    dataCompetencia?: string;
    data?: string;
    categoria?: string;
    descricao?: string;
    formaPagamento?: string;
    meioFinanceiro?: MeioFinanceiro;
  };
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
  filialId?: string;
}

export interface OrcamentoCategoria {
  categoria: string;
  limiteAnual?: number;
  valorPlanejado?: number;
  valorRealizado?: number;
}

export interface OrcamentoAnual {
  id: string;
  filialId: string;
  ano: number;
  categorias?: Record<string, number> | OrcamentoCategoria[];
  tetoMensal?: number;
}

export interface TransacaoBancaria {
  id: string;
  data: string;
  descricao: string;
  valor: number;
  tipo: 'CREDITO' | 'DEBITO' | 'Entrada' | 'Saída';
  conciliada?: boolean;
  status?: 'Pendente' | 'Conciliado';
  categoriaSugerida?: string;
  lancamentoVinculadoId?: string;
  tipoLancamento?: 'receita' | 'despesa';
  filialId?: string;
  banco?: string;
  documento?: string;
}

export interface PatrimonioFoto {
  id: string;
  patrimonioId?: string;
  url: string;
  storagePath?: string;
  nome?: string;
  data?: string;
  uploadedBy?: string;
  criadoEm?: string;
}

export interface Patrimonio {
  id: string;
  codigoPatrimonial?: string;
  tombamento?: string;
  nome: string;
  descricao?: string;
  categoria: string;
  filialId: string;
  departamento?: string;
  valorEstimado?: number;
  valorAquisicao?: number;
  valor?: number;
  numeroSerie?: string;
  estadoConservacao?: EstadoConservacaoBem | string;
  situacao?: PatrimonioSituacao | string;
  dataAquisicao?: string;
  dataUltimaAvaliacao?: string;
  avaliadoPor?: string;
  localizacao?: string;
  responsavel?: string;
  observacoes?: string;
  fotoUrl?: string;
  fotos?: PatrimonioFoto[];
  criadoEm?: string;
  vistoDirigenteLocal?: boolean;
  governancaDirigente?: DirigenteGovernancaState;
  despesaId?: string;
  fornecedor?: string;
  comprovanteUrl?: string;
  comprovanteNome?: string;
  comprovantePath?: string;
}

export interface InventarioAnual {
  id: string;
  ano: number;
  filialId: string;
  status: string;
  dataInicio?: string;
  dataConclusao?: string;
  responsavel?: string;
  totalBens?: number;
  bensConferidos?: number;
  divergencias?: number;
}

export interface TransferenciaEmergencialSede {
  id: string;
  filialId?: string;
  filialOrigemId: string;
  filialDestinoId?: string;
  valor: number;
  status: string;
  data: string;
  finalidade?: string;
  motivo?: string;
  instrucoesSede?: string;
  origem?: MeioFinanceiro;
  solicitadoPor?: string;
  solicitadoPorNome?: string;
  determinadoPorNome?: string;
  aprovadoPor?: string;
  comprovanteUrl?: string;
  comprovanteNome?: string;
  criadoEm?: string;
}

export interface AberturaFinanceiraUnidade {
  id: string;
  filialId: string;
  unidadeId?: string;
  anoExercicio?: number;
  competencia?: string;
  competenciaInicio?: string;
  dataAbertura?: string;
  dataBase?: string;
  tipoAbertura?: string;
  status?: string;
  ativo?: boolean;
  protocoloCertificacao?: string;
  certificadoPor?: string;
  certificadoEm?: string;
  saldoInicial?: number;
  saldoInicialFisico?: number;
  saldoInicialBanco?: number;
  composicaoInformada?: {
    saldoAnteriorDeclarado?: number;
    caixa?: number;
    banco?: number;
  };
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
  igreja_id?: string;
  competencia: string;
  competencia_entrada?: string;
  saldoFisico: number;
  saldoBanco: number;
  saldo_inicial_caixa?: number;
  saldo_inicial_banco?: number;
  saldo_inicial_total?: number;
  certificador: string;
  certificadorUid?: string;
  certificadorRole?: UserRole;
  origemFonte?: string;
  hashCertificado?: string;
  dataCertificacao: string;
  documentoRef: string;
  observacoes?: string;
}

export type StatusFechamentoFinanceiro = 'ABERTO' | 'FECHADO' | 'EM_RETIFICACAO';

export interface FechamentoRepasseInfo {
  baseCalculo?: number;
  percentualAplicado?: number;
  repasseDevido: number;
  repasseEfetivamentePago: number;
  pendenciaExistente: number;
}

export interface FechamentoFinanceiroUnidade {
  id: string;
  unidadeId: string;
  competencia: string;
  versao: number;
  versaoAnterior?: number;
  hashAnterior?: string;
  solicitacaoFormalId?: string;
  homologacaoAnterior?: string;
  vigente: boolean;
  saldoInicialTransportado: number;
  totalEntradas: number;
  totalSaidas: number;
  saldoFinalApurado: number;
  statusFechamento: StatusFechamentoFinanceiro;
  composicaoCustodiaFinal?: {
    caixa: number;
    banco: number;
  };
  fechadoEm: string;
  fechadoPor: string;
  hashIntegridade?: string;
  repasseInfo?: FechamentoRepasseInfo;
  baseElegivelRepasse?: number;
  repasseDevido?: number;
  repassePago?: number;
  repassePendente?: number;
  despesasOperacionaisTotal?: number;
  transferenciasEmergenciaisTotal?: number;
  motivoRetificacao?: string;
  statusGovernancaSede?: string;
  vistoPresidente?: {
    usuario: string;
    papel: string;
    dataHora: string;
    hashFechamento: string;
  };
  parecerConselhoFiscal?: {
    situacao: 'FAVORAVEL' | 'FAVORAVEL_COM_RESSALVAS' | 'DEVOLVIDO';
    usuario: string;
    papel: string;
    dataHora: string;
    observacoes?: string;
    hashFechamento: string;
  };
  revisaoTransporte?: {
    pendente: boolean;
    saldoAnteriorTransportado: number;
    novoSaldoTransportado: number;
    detectadoEm: string;
    reconciliadoEm?: string;
    reconciliadoPor?: string;
    motivoRevisao?: string;
  };
  criadoEm?: string;
  atualizadoEm?: string;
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
  baseCalculoRepasse: number;
  receitasIsentasRepasse: number;
  percentualRepasse: number;
  repasseDevidoBruto: number;
  creditoAdiantamentoDisponivel: number;
  creditoAplicado: number;
  repasseJaCompensado?: number;
  repasseQuitado?: boolean;
  repasseLiquidoAPagar: number;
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
