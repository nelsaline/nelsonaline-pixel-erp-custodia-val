import { User, Filial, Receita, Despesa, ContaPagar, Dizimista, PrestacaoContas, AuditoriaLog, OrcamentoAnual, TransacaoBancaria, Patrimonio, AberturaFinanceiraUnidade } from './types';

export const listFiliais: Filial[] = [
  { id: 'SEDE', name: 'Sede Estadual AD Brás PB', cidade: 'João Pessoa', estado: 'PB', responsavel: 'Nelson - Admin Geral' },
  { id: 'FILIAL_10', name: 'Congregação Nova República', cidade: 'João Pessoa', estado: 'PB', responsavel: 'Dirigente Local - Nova República' },
  { id: 'FILIAL_01', name: 'Congregação Cabedelo', cidade: 'Cabedelo', estado: 'PB', responsavel: 'Pastor Antônio Souza' },
  { id: 'FILIAL_02', name: 'Congregação Bayeux', cidade: 'Bayeux', estado: 'PB', responsavel: 'Pb. Thiago Lima' },
];

export const listUsers: User[] = [
  { id: 'u_nelson', name: 'Nelson - Admin Geral', email: 'nelson.aline@gmail.com', role: 'ADMIN', filialId: 'SEDE', ativo: true },
  { id: 'u_sede_tes', name: 'Tesouraria Sede AD Brás PB', email: 'adbrasparaibatesourariasede@gmail.com', role: 'TESOUREIRO', filialId: 'SEDE', ativo: true },
  { id: 'u_sede_tes2', name: '2º Tesoureiro Sede AD Brás PB', email: 'tesouraria2.sede@adbras.org.br', role: 'SEGUNDO_TESOUREIRO', filialId: 'SEDE', ativo: true },
  { id: 'usr_pastor', name: 'Pr. Marcos Oliveira (Presidente)', email: 'marcos.presidente@igreja.org', role: 'PASTOR', filialId: 'SEDE', ativo: true },
  { id: 'user_02', name: 'Ir. Roberto Alves', email: 'tesoureiro.sede@adbras.org.br', role: 'TESOUREIRO', filialId: 'SEDE', ativo: true },
  { id: 'u_aline_f10', name: 'Aline Roberta - Tesoureira Nova República', email: 'alineroberta1975@gmail.com', role: 'TESOUREIRO', filialId: 'FILIAL_10', ativo: true },
  { id: 'u_f10_tes2', name: '2º Tesoureiro Nova República', email: 'tesoureiro2.f10@adbras.org.br', role: 'SEGUNDO_TESOUREIRO', filialId: 'FILIAL_10', ativo: true },
  { id: 'u_olhos_f10', name: 'Dirigente Local - Nova República', email: 'olhosdelincese@gmail.com', role: 'DIRIGENTE_LOCAL', filialId: 'FILIAL_10', ativo: true },
];

export const initialDirigentesFiliais: Record<string, string> = {
  'SEDE': 'Nelson - Admin Geral',
  'FILIAL_10': 'Dirigente Local - Nova República',
  'FILIAL_01': 'Pastor Antônio Souza',
  'FILIAL_02': 'Pb. Thiago Lima'
};

// 6 recebimentos ativos de FILIAL_10 na competência 2026-09 totalizando R$ 175,47 + 1 cancelado de R$ 16,00
export const initialReceitas: Receita[] = [
  { id: 'rec_f10_01', data: '2026-09-04', filialId: 'FILIAL_10', categoria: 'Dízimos', valor: 50.00, formaPagamento: 'Dinheiro', meioFinanceiro: 'CAIXA_FISICO', descricao: 'Dízimo Culto de Doutrina', criadoPor: 'Aline Roberta' },
  { id: 'rec_f10_02', data: '2026-09-07', filialId: 'FILIAL_10', categoria: 'Ofertas', valor: 35.47, formaPagamento: 'PIX', meioFinanceiro: 'CONTA_BANCARIA', descricao: 'Ofertas Voluntárias Domingo', criadoPor: 'Aline Roberta' },
  { id: 'rec_f10_03', data: '2026-09-12', filialId: 'FILIAL_10', categoria: 'Dízimos', valor: 30.00, formaPagamento: 'Dinheiro', meioFinanceiro: 'CAIXA_FISICO', descricao: 'Dízimo Obreiro Local', criadoPor: 'Aline Roberta' },
  { id: 'rec_f10_04', data: '2026-09-18', filialId: 'FILIAL_10', categoria: 'Ofertas', valor: 25.00, formaPagamento: 'Dinheiro', meioFinanceiro: 'CAIXA_FISICO', descricao: 'Oferta Especial Missões', criadoPor: 'Aline Roberta' },
  { id: 'rec_f10_05', data: '2026-09-22', filialId: 'FILIAL_10', categoria: 'Dízimos', valor: 20.00, formaPagamento: 'PIX', meioFinanceiro: 'CONTA_BANCARIA', descricao: 'Dízimo Membro Família', criadoPor: 'Aline Roberta' },
  { id: 'rec_f10_06', data: '2026-09-28', filialId: 'FILIAL_10', categoria: 'Ofertas', valor: 15.00, formaPagamento: 'Misto / A Definir', meioFinanceiro: 'PENDENTE_CONCILIACAO', descricao: 'Oferta Envelope em Conciliação', criadoPor: 'Aline Roberta' },
  // Recebimento cancelado de R$ 16,00 que NÃO deve compor o total válido
  { id: 'rec_f10_canc', data: '2026-09-15', filialId: 'FILIAL_10', categoria: 'Ofertas', valor: 16.00, formaPagamento: 'Dinheiro', meioFinanceiro: 'CAIXA_FISICO', descricao: 'Lançamento com erro cancelado', criadoPor: 'Aline Roberta', cancelado: true },
  
  // Competência Outubro/2026 (FILIAL_10 - Histórico Homologado Oficial: R$ 736,33 físico + R$ 1.380,92 bancário = R$ 2.117,25)
  { id: 'rec_f10_10_01', data: '2026-10-04', filialId: 'FILIAL_10', categoria: 'Dízimos', valor: 450.00, formaPagamento: 'Dinheiro', meioFinanceiro: 'CAIXA_FISICO', descricao: 'Dízimos Culto de Ceia e Família', criadoPor: 'Aline Roberta' },
  { id: 'rec_f10_10_02', data: '2026-10-11', filialId: 'FILIAL_10', categoria: 'Ofertas', valor: 286.33, formaPagamento: 'Dinheiro', meioFinanceiro: 'CAIXA_FISICO', descricao: 'Ofertas Gerais de Cultos Semanais', criadoPor: 'Aline Roberta' },
  { id: 'rec_f10_10_03', data: '2026-10-15', filialId: 'FILIAL_10', categoria: 'Dízimos', valor: 850.00, formaPagamento: 'PIX', meioFinanceiro: 'CONTA_BANCARIA', descricao: 'Dízimos Transferências PIX', criadoPor: 'Aline Roberta' },
  { id: 'rec_f10_10_04', data: '2026-10-25', filialId: 'FILIAL_10', categoria: 'Ofertas', valor: 530.92, formaPagamento: 'PIX', meioFinanceiro: 'CONTA_BANCARIA', descricao: 'Ofertas Voluntárias Conta Bancária', criadoPor: 'Aline Roberta' },

  // Lançamentos Sede
  { id: 'rec_sede_01', data: '2026-09-01', filialId: 'SEDE', categoria: 'Dízimos', valor: 1250.00, formaPagamento: 'PIX', meioFinanceiro: 'CONTA_BANCARIA', descricao: 'Dízimos Culto Central', criadoPor: 'Tesouraria Sede' },
  { id: 'rec_sede_02', data: '2026-09-05', filialId: 'SEDE', categoria: 'Ofertas', valor: 680.00, formaPagamento: 'Dinheiro', meioFinanceiro: 'CAIXA_FISICO', descricao: 'Ofertas Gerais Santa Ceia', criadoPor: 'Tesouraria Sede' },
];

export const initialDespesas: Despesa[] = [
  { id: 'des_f10_01', data: '2026-09-10', filialId: 'FILIAL_10', categoria: 'Manutenção', subcategoria: 'Material Elétrico', centroCusto: 'Operacional', descricao: 'Lâmpadas LED do templo', fornecedor: 'Elétrica Brasil', valor: 45.00, formaPagamento: 'Dinheiro', meioFinanceiro: 'CAIXA_FISICO', status: 'Efetivado', criadoPor: 'Aline Roberta' },
  
  // Competência Outubro/2026 (FILIAL_10 - Histórico Homologado Oficial: R$ 571,64 físico + R$ 1.508,96 bancário = R$ 2.080,60)
  { id: 'des_f10_10_01', data: '2026-10-08', filialId: 'FILIAL_10', categoria: 'Manutenção', subcategoria: 'Reparos Prediais', centroCusto: 'Operacional', descricao: 'Manutenção e limpeza predial', fornecedor: 'Comércio Local', valor: 571.64, formaPagamento: 'Dinheiro', meioFinanceiro: 'CAIXA_FISICO', status: 'Efetivado', criadoPor: 'Aline Roberta' },
  { id: 'des_f10_10_02', data: '2026-10-18', filialId: 'FILIAL_10', categoria: 'Repasse Institucional à Sede', subcategoria: 'Repasse 30%', centroCusto: 'Institucional', descricao: 'Repasse 30% enviado à Sede Estadual', fornecedor: 'AD Brás Paraíba Sede', valor: 502.10, formaPagamento: 'PIX', meioFinanceiro: 'CONTA_BANCARIA', status: 'Efetivado', criadoPor: 'Aline Roberta' },
  { id: 'des_f10_10_03', data: '2026-10-22', filialId: 'FILIAL_10', categoria: 'Água e Luz', subcategoria: 'Energia Elétrica', centroCusto: 'Operacional', descricao: 'Fatura de Energia Nova República', fornecedor: 'Energisa PB', valor: 1006.86, formaPagamento: 'PIX', meioFinanceiro: 'CONTA_BANCARIA', status: 'Efetivado', criadoPor: 'Aline Roberta' },

  { id: 'des_sede_01', data: '2026-09-15', filialId: 'SEDE', categoria: 'Água e Luz', subcategoria: 'Energia Elétrica', centroCusto: 'Administrativo', descricao: 'Conta de Energia Sede', fornecedor: 'Energisa PB', valor: 420.00, formaPagamento: 'PIX', meioFinanceiro: 'CONTA_BANCARIA', status: 'Efetivado', criadoPor: 'Tesouraria Sede' }
];

export const initialContasPagar: ContaPagar[] = [
  { id: 'cp_01', fornecedor: 'Energisa Paraíba', categoria: 'Água e Luz', valor: 85.00, vencimento: '2026-11-20', situacao: 'Pago', criadoEm: '2026-10-25', filialId: 'FILIAL_10', formaPagamento: 'PIX', descricao: 'Energia Nova República' }
];

export const initialDizimistas: Dizimista[] = [
  { id: 'diz_01', nomeCompleto: 'Irmão José Santos', telefone: '(83) 98888-1111', filialId: 'FILIAL_10', criadoEm: '2026-01-10' },
  { id: 'diz_02', nomeCompleto: 'Irmã Maria Silva', telefone: '(83) 98888-2222', filialId: 'FILIAL_10', criadoEm: '2026-02-15' },
];

export const initialPrestacoes: PrestacaoContas[] = [
  {
    id: 'pr-novarepublica-2026-09',
    filialId: 'FILIAL_10',
    mesReferencia: '2026-09',
    status: 'Em análise',
    situacao: 'Em elaboração',
    versao: 1,
    vistoDirigenteLocal: false,
    enviadoPor: 'Aline Roberta - Tesoureira Nova República',
    enviadoEm: '2026-09-30',
    observacoes: 'Prestação de contas mensal de Nova República. Aguardando Visto do Dirigente.'
  },
  {
    id: 'pr-novarepublica-2026-10',
    filialId: 'FILIAL_10',
    mesReferencia: '2026-10',
    status: 'Homologada',
    situacao: 'Aprovada e Homologada',
    versao: 1,
    vistoDirigenteLocal: true,
    enviadoPor: 'Aline Roberta - Tesoureira Nova República',
    enviadoEm: '2026-10-31',
    observacoes: 'Prestação 2026-10 homologada pela Tesouraria da Sede.'
  }
];

export const initialAuditoriaLogs: AuditoriaLog[] = [
  { id: 'log_01', usuario: 'Nelson - Admin Geral', role: 'ADMIN', data: '2026-10-14', hora: '10:00:00', ip: '127.0.0.1', acao: 'Ambiente restaurado com perfis canônicos e alçadas ativas.' }
];

export const initialOrcamentos: OrcamentoAnual[] = [
  { id: 'orc_f10', filialId: 'FILIAL_10', ano: 2026, tetoMensal: 500.00 }
];

export const initialTransacoesBancarias: TransacaoBancaria[] = [
  { id: 'tx_01', data: '2026-09-07', descricao: 'PIX RECEBIDO OFERTAS NR', valor: 35.47, tipo: 'CREDITO', conciliada: true }
];

export const initialPatrimonios: Patrimonio[] = [
  { id: 'pat_01', codigoPatrimonial: 'PAT-NR-001', nome: 'Mesa de Som 12 Canais', categoria: 'Equipamentos de Som', filialId: 'FILIAL_10', valorEstimado: 1200.00, estadoConservacao: 'Bom' }
];

export const initialAberturas: AberturaFinanceiraUnidade[] = [
  {
    id: 'ab_f10_2026_09',
    filialId: 'FILIAL_10',
    anoExercicio: 2026,
    competencia: '2026-09',
    dataAbertura: '2026-09-01',
    saldoInicial: 0.00,
    saldoInicialFisico: 0.00,
    saldoInicialBanco: 0.00,
    certificador: 'Tesouraria Sede AD Brás PB',
    documentoRef: 'Abertura Histórica Setembro/2026'
  },
  {
    id: 'ab_f10_2026_11',
    filialId: 'FILIAL_10',
    anoExercicio: 2026,
    competencia: '2026-11',
    dataAbertura: '2026-11-01',
    saldoInicial: 57.30,
    saldoInicialFisico: 57.30,
    saldoInicialBanco: 0.00,
    certificador: 'Tesouraria Geral da Sede AD Brás PB',
    documentoRef: 'Livro-Caixa Físico Outubro/2026 Homologado',
    observacoes: 'Saldo inicial auditado e certificado referente ao remanescente do livro-caixa físico em 31/10/2026.'
  },
  {
    id: 'ab_sede_2026_11',
    filialId: 'SEDE',
    anoExercicio: 2026,
    competencia: '2026-11',
    dataAbertura: '2026-11-01',
    saldoInicial: 0.00,
    saldoInicialFisico: 0.00,
    saldoInicialBanco: 0.00,
    certificador: 'Tesouraria Geral da Sede AD Brás PB',
    documentoRef: 'Certidão Oficial de Abertura Sede Novembro/2026',
    observacoes: 'Abertura do exercício contábil da congregação Sede.'
  }
];

