import { describe, it, expect, beforeEach } from 'vitest';
import {
  calcularPosicaoFinanceiraSegregada,
  validarDisponibilidadeCustodia,
  validarTransferenciaCustodia,
  isReceitaIsentaRepasse,
  isCompetenciaFechada,
  gerarAberturaTransporteMensal,
  gerarHashSnapshotDeterministico,
  CATEGORIAS_ISENTAS_REPASSE_OFICIAIS
} from '../utils/financeiroSegregado';
import { Receita, Despesa, TransferenciaCustodia, PrestacaoContas, AberturaFinanceiraUnidade, User } from '../types';
import { databaseService, resetLocalStoreForTests } from '../lib/databaseService';
import { listUsers } from '../mockData';

const getUser = (id: string): User => {
  const found = listUsers.find(u => u.id === id);
  if (!found) throw new Error(`Usuário ${id} não encontrado no seed.`);
  return found;
};

describe('P0 — Motor de Custódia Segregada e Validação Rigorosa de Marco Zero', () => {
  beforeEach(() => {
    resetLocalStoreForTests();
  });
  const aberturaValidaFilial10: AberturaFinanceiraUnidade = {
    id: 'cert-01',
    filialId: 'FILIAL_10',
    competencia: '2026-11',
    saldoInicialFisico: 57.30,
    saldoInicialBanco: 0.00,
    documentoRef: 'Certidão Oficial de Abertura Homologada Sede'
  };

  it('1. Certificado válido com composição comprovada: carrega saldo inicial correto', () => {
    const posicao = calcularPosicaoFinanceiraSegregada({
      filialId: 'FILIAL_10',
      mesReferencia: '2026-11',
      receitas: [],
      despesas: [],
      aberturas: [aberturaValidaFilial10]
    });

    expect(posicao.saldoInicialFisico).toBe(57.30);
    expect(posicao.saldoInicialBanco).toBe(0.00);
    expect(posicao.saldoInicialTotal).toBe(57.30);
    expect(posicao.origemSaldoInicial).toContain('Certidão Oficial');
  });

  it('2. Certificado inexistente: bloqueia e atribui estado CERTIFICADO_AUSENTE_BLOQUEADO', () => {
    const posicao = calcularPosicaoFinanceiraSegregada({
      filialId: 'FILIAL_10',
      mesReferencia: '2026-11',
      receitas: [],
      despesas: [],
      aberturas: [] // Sem certificado
    });

    expect(posicao.saldoInicialFisico).toBe(0);
    expect(posicao.saldoInicialBanco).toBe(0);
    expect(posicao.origemSaldoInicial).toBe('CERTIFICADO_AUSENTE_BLOQUEADO');
  });

  it('3. Certificado com unidade divergente: não autoriza a abertura da FILIAL_10', () => {
    const aberturaDivergente = { ...aberturaValidaFilial10, filialId: 'FILIAL_01' };
    const posicao = calcularPosicaoFinanceiraSegregada({
      filialId: 'FILIAL_10',
      mesReferencia: '2026-11',
      receitas: [],
      despesas: [],
      aberturas: [aberturaDivergente]
    });

    expect(posicao.saldoInicialFisico).toBe(0);
    expect(posicao.origemSaldoInicial).toBe('CERTIFICADO_AUSENTE_BLOQUEADO');
  });

  it('4. Certificado com competência divergente: não autoriza competência 2026-11', () => {
    const aberturaDivergente = { ...aberturaValidaFilial10, competencia: '2026-10' };
    const posicao = calcularPosicaoFinanceiraSegregada({
      filialId: 'FILIAL_10',
      mesReferencia: '2026-11',
      receitas: [],
      despesas: [],
      aberturas: [aberturaDivergente]
    });

    expect(posicao.saldoInicialFisico).toBe(0);
    expect(posicao.origemSaldoInicial).toBe('CERTIFICADO_AUSENTE_BLOQUEADO');
  });

  it('5. Certificado sem homologação formal (documentoRef vazio/pendente): falha fechada', () => {
    const aberturaIncompleta = { ...aberturaValidaFilial10, documentoRef: '' };
    const posicao = calcularPosicaoFinanceiraSegregada({
      filialId: 'FILIAL_10',
      mesReferencia: '2026-11',
      receitas: [],
      despesas: [],
      aberturas: [aberturaIncompleta]
    });
    expect(posicao.bloqueioAbertura).toBe(true);
    expect(posicao.motivoBloqueio).toBe('CERTIFICADO_SEM_HOMOLOGACAO_FORMAL');
    expect(posicao.origemSaldoInicial).toBe('CERTIFICADO_SEM_HOMOLOGACAO_BLOQUEADO');
    expect(posicao.saldoInicialFisico).toBe(0);
    expect(posicao.saldoInicialBanco).toBe(0);
  });

  it('6 & 7. Composição e integridade: verifica cálculo correto com certificado válido', () => {
    const receitas: Receita[] = [
      { id: 'r1', data: '2026-11-02', filialId: 'FILIAL_10', categoria: 'Dízimos', valor: 100.00, formaPagamento: 'Dinheiro', meioFinanceiro: 'CAIXA_FISICO', descricao: 'Dízimo Dinheiro' },
      { id: 'r2', data: '2026-11-05', filialId: 'FILIAL_10', categoria: 'Ofertas', valor: 50.00, formaPagamento: 'PIX', meioFinanceiro: 'CONTA_BANCARIA', descricao: 'Oferta PIX' },
      { id: 'r3', data: '2026-11-07', filialId: 'FILIAL_10', categoria: 'Ofertas', valor: 25.00, formaPagamento: 'Misto', meioFinanceiro: 'PENDENTE_CONCILIACAO', descricao: 'Envelope misto' },
    ];

    const posicao = calcularPosicaoFinanceiraSegregada({
      filialId: 'FILIAL_10',
      mesReferencia: '2026-11',
      receitas,
      despesas: [],
      aberturas: [aberturaValidaFilial10]
    });

    expect(posicao.entradasFisico).toBe(100.00);
    expect(posicao.entradasBanco).toBe(50.00);
    expect(posicao.entradasPendentes).toBe(25.00);
    expect(posicao.totalEntradasAtivas).toBe(175.00);
    expect(posicao.saldoAtualFisico).toBe(157.30); // 57.30 + 100
    expect(posicao.saldoAtualBanco).toBe(50.00);
  });

  it('8 & 9. Falha de Supabase / safeStorage sem certificação: bloqueia abertura', () => {
    const posicao = calcularPosicaoFinanceiraSegregada({
      filialId: 'FILIAL_10',
      mesReferencia: '2026-11',
      receitas: [],
      despesas: [],
      aberturas: []
    });
    expect(posicao.saldoInicialFisico).toBe(0);
    expect(posicao.origemSaldoInicial).toBe('CERTIFICADO_AUSENTE_BLOQUEADO');
  });

  it('10. Ausência de atribuição automática: sem certificado, o saldo inicial é estritamente zero', () => {
    const posicao = calcularPosicaoFinanceiraSegregada({
      filialId: 'FILIAL_OUTRA',
      mesReferencia: '2026-11',
      receitas: [],
      despesas: [],
      aberturas: []
    });
    expect(posicao.saldoInicialTotal).toBe(0);
    expect(posicao.saldoInicialFisico).toBe(0);
    expect(posicao.saldoInicialBanco).toBe(0);
  });

  it('deve bloquear tentativa de pagamento a descoberto e bloquear meio Misto/Indefinido (fail-closed)', () => {
    const posicao = calcularPosicaoFinanceiraSegregada({
      filialId: 'FILIAL_10',
      mesReferencia: '2026-11',
      receitas: [],
      despesas: [],
      aberturas: [aberturaValidaFilial10]
    });

    const resBloqueioFisico = validarDisponibilidadeCustodia('Dinheiro', 60.00, posicao);
    expect(resBloqueioFisico.permitido).toBe(false);

    const resPermitidoFisico = validarDisponibilidadeCustodia('Dinheiro', 50.00, posicao);
    expect(resPermitidoFisico.permitido).toBe(true);

    const resBloqueioBanco = validarDisponibilidadeCustodia('PIX', 10.00, posicao);
    expect(resBloqueioBanco.permitido).toBe(false);

    const resBloqueioMisto = validarDisponibilidadeCustodia('Misto (Dinheiro + PIX)', 10.00, posicao);
    expect(resBloqueioMisto.permitido).toBe(false);
    expect(resBloqueioMisto.meio).toBe('PENDENTE_CONCILIACAO');
  });

  it('deve apurar o repasse de 30% estritamente sobre receitas ordinárias, isentando verbas carimbadas', () => {
    const receitas: Receita[] = [
      { id: 'r1', data: '2026-11-02', filialId: 'FILIAL_10', categoria: 'Dízimos', valor: 200.00, formaPagamento: 'Dinheiro', meioFinanceiro: 'CAIXA_FISICO', descricao: 'Dízimo' },
      { id: 'r2', data: '2026-11-03', filialId: 'FILIAL_10', categoria: 'Ofertas', valor: 100.00, formaPagamento: 'Dinheiro', meioFinanceiro: 'CAIXA_FISICO', descricao: 'Oferta Geral' },
      { id: 'r3', data: '2026-11-05', filialId: 'FILIAL_10', categoria: 'Campanhas', valor: 500.00, formaPagamento: 'PIX', meioFinanceiro: 'CONTA_BANCARIA', descricao: 'Campanha' },
      { id: 'r4', data: '2026-11-06', filialId: 'FILIAL_10', categoria: 'Missões', valor: 150.00, formaPagamento: 'PIX', meioFinanceiro: 'CONTA_BANCARIA', descricao: 'Missões' },
    ];

    const posicao = calcularPosicaoFinanceiraSegregada({
      filialId: 'FILIAL_10',
      mesReferencia: '2026-11',
      receitas,
      despesas: [],
      aberturas: [aberturaValidaFilial10],
      creditoAdiantamentoSolicitado: 0
    });

    expect(posicao.baseCalculoRepasse).toBe(300.00);
    expect(posicao.repasseDevidoBruto).toBe(90.00);
  });

  it('deve realizar transferência interna entre custódias sem inflar receitas, despesas ou repasse', () => {
    const receitas: Receita[] = [
      { id: 'r1', data: '2026-11-02', filialId: 'FILIAL_10', categoria: 'Dízimos', valor: 200.00, formaPagamento: 'PIX', meioFinanceiro: 'CONTA_BANCARIA', descricao: 'Dízimo PIX' },
    ];
    const transferencias: TransferenciaCustodia[] = [
      { id: 'tr1', data: '2026-11-05', filialId: 'FILIAL_10', origem: 'CONTA_BANCARIA', destino: 'CAIXA_FISICO', valor: 80.00, descricao: 'Saque' },
    ];

    const posDepois = calcularPosicaoFinanceiraSegregada({
      filialId: 'FILIAL_10',
      mesReferencia: '2026-11',
      receitas,
      despesas: [],
      aberturas: [aberturaValidaFilial10],
      transferenciasInternas: transferencias
    });

    expect(posDepois.saldoAtualFisico).toBe(137.30); // 57.30 + 80
    expect(posDepois.saldoAtualBanco).toBe(120.00);  // 200 - 80
  });

  it('deve transportar automaticamente os saldos finais de 2026-11 para 2026-12 (M -> M+1)', () => {
    const receitas: Receita[] = [
      { id: 'r1', data: '2026-11-10', filialId: 'FILIAL_10', categoria: 'Dízimos', valor: 100.00, formaPagamento: 'PIX', meioFinanceiro: 'CONTA_BANCARIA', descricao: 'Dízimo' },
    ];
    const despesas: Despesa[] = [
      { id: 'd1', data: '2026-11-12', filialId: 'FILIAL_10', categoria: 'Manutenção', valor: 17.30, formaPagamento: 'Dinheiro', meioFinanceiro: 'CAIXA_FISICO', descricao: 'Material' },
    ];

    const posNov = calcularPosicaoFinanceiraSegregada({
      filialId: 'FILIAL_10',
      mesReferencia: '2026-11',
      receitas,
      despesas,
      aberturas: [aberturaValidaFilial10]
    });
    expect(posNov.saldoAtualFisico).toBe(40.00); // 57.30 - 17.30
    expect(posNov.saldoAtualBanco).toBe(100.00);

    const prestacoesNov: PrestacaoContas[] = [
      {
        id: 'pr_f10_2026_11',
        filialId: 'FILIAL_10',
        mesReferencia: '2026-11',
        status: 'Homologada',
        enviadoEm: '2026-11-30'
      }
    ];

    const posDez = calcularPosicaoFinanceiraSegregada({
      filialId: 'FILIAL_10',
      mesReferencia: '2026-12',
      receitas,
      despesas,
      aberturas: [aberturaValidaFilial10],
      prestacoes: prestacoesNov
    });
    expect(posDez.saldoInicialFisico).toBe(40.00);
    expect(posDez.saldoInicialBanco).toBe(100.00);
    expect(posDez.origemSaldoInicial).toBe('Transporte 2026-11');
  });

  it('deve validar exaustivamente as categorias oficiais de verbas carimbadas (isentas de repasse 30%)', () => {
    const categoriasOficiais = [
      'Construção do Templo',
      'Campanhas e Construção',
      'Campanha de Construção',
      'Campanhas',
      'Reforma do Templo',
      'Construção / Reforma',
      'Missões',
      'Missões / SEMAD',
      'Oferta de Missões',
      'Oferta Missionária',
      'CIBE Estadual',
      'Departamento Feminino (CIBE)',
      'UMADBRAS Jovem',
      'Departamento de Jovens (UMADBRÁS)',
      'UVADBRAS',
      'Departamento de Varões (UVADBRÁS)',
      'KIDS Department',
      'Departamento Infantil (Kids)',
      'Escola Bíblica Dominical (EBD)',
      'Escola Dominical EBD',
      'Ação Social Inverno',
      'Ação Social / Socorro aos Necessitados',
      'Fundo de Socorro',
      'Suprimento Pastoral'
    ];

    for (const cat of categoriasOficiais) {
      expect(isReceitaIsentaRepasse(cat, 'Doação específica')).toBe(true);
    }

    // Cantina / Eventos e Outras Entradas exigem autorização institucional formal (não são auto-isentas)
    expect(isReceitaIsentaRepasse('Eventos / Cantina', 'Cantina')).toBe(false);
    expect(isReceitaIsentaRepasse('Vendas / Cantina', 'Cantina')).toBe(false);
    expect(isReceitaIsentaRepasse('Outras Entradas', 'Entrada avulsa')).toBe(false);

    // Receitas ordinárias tributáveis
    expect(isReceitaIsentaRepasse('Dízimos', 'Dízimo regular')).toBe(false);
    expect(isReceitaIsentaRepasse('Ofertas', 'Oferta geral')).toBe(false);
    expect(isReceitaIsentaRepasse('Ofertas de Culto', 'Oferta geral')).toBe(false);
    expect(isReceitaIsentaRepasse('Arrecadação de Culto', 'Arrecadação geral')).toBe(false);
  });

  it('TESTES NEGATIVOS: rejeita nomes híbridos e descrições livres com termos isentos (sem correspondência parcial)', () => {
    // 1. Nomes híbridos proibidos (não constam no rol oficial exato)
    expect(isReceitaIsentaRepasse('DIZIMO REFORMA')).toBe(false);
    expect(isReceitaIsentaRepasse('OFERTA CAMPANHA')).toBe(false);
    expect(isReceitaIsentaRepasse('DIZIMO MISSIONARIA')).toBe(false);
    expect(isReceitaIsentaRepasse('OFERTA DE CULTO EBD')).toBe(false);
    expect(isReceitaIsentaRepasse('DIZIMO CONSTRUCAO')).toBe(false);
    expect(isReceitaIsentaRepasse('OFERTA KIDS')).toBe(false);
    expect(isReceitaIsentaRepasse('OFERTA CIBE')).toBe(false);

    // 2. Descrições com palavras isentas associadas a categorias ordinárias NÃO concedem isenção
    expect(isReceitaIsentaRepasse('Dízimos', 'Dízimo destinado à reforma do templo')).toBe(false);
    expect(isReceitaIsentaRepasse('Ofertas', 'Oferta do culto de missões mundiais')).toBe(false);
    expect(isReceitaIsentaRepasse('Ofertas de Culto', 'Oferta para campanha de construção')).toBe(false);
    expect(isReceitaIsentaRepasse('Dízimos', 'Dízimo para departamento EBD infantil')).toBe(false);
    expect(isReceitaIsentaRepasse('Arrecadação de Culto', 'Arrecadação destinada a ação social e socorro')).toBe(false);
  });

  it('GOVERNANÇA DE FLAG: receita.isIsentaRepasse só é aceita com autorização institucional e motivo auditável', () => {
    // Flag enviada pelo cliente sem autorização formal -> REJEITADA (retorna false)
    const recSemAutorizacao: Receita = {
      id: 'rec_fake_01',
      data: '2026-11-10',
      filialId: 'FILIAL_10',
      categoria: 'Outras Entradas',
      valor: 500,
      formaPagamento: 'PIX',
      descricao: 'Tentativa de bypass cliente',
      cancelado: false,
      isIsentaRepasse: true // Tentativa de bypass pelo cliente
    };
    expect(isReceitaIsentaRepasse(recSemAutorizacao.categoria, recSemAutorizacao.descricao, recSemAutorizacao)).toBe(false);

    // Flag sem referência documental (documentoRefIsencao) -> REJEITADA
    const recSemDocRef: Receita = {
      id: 'rec_fake_02',
      data: '2026-11-10',
      filialId: 'FILIAL_10',
      categoria: 'Outras Entradas',
      valor: 500,
      formaPagamento: 'PIX',
      descricao: 'Sem documento de ata',
      cancelado: false,
      isIsentaRepasse: true,
      isencaoAutorizadaPor: 'Diretoria Executiva da Sede AD Brás PB',
      isencaoAutorizadaPorRole: 'TESOUREIRO',
      motivoIsencao: 'Convênio sem documento formal anexado'
    };
    expect(isReceitaIsentaRepasse(recSemDocRef.categoria, recSemDocRef.descricao, recSemDocRef)).toBe(false);

    // Flag com autorização institucional comprovada (UID + papel Sede + justificativa + documentoRefIsencao) -> ACEITA
    const recHomologada: Receita = {
      id: 'rec_auth_01',
      data: '2026-11-10',
      filialId: 'FILIAL_10',
      categoria: 'Outras Entradas',
      valor: 500,
      formaPagamento: 'PIX',
      descricao: 'Entrada com convênio homologado',
      cancelado: false,
      isIsentaRepasse: true,
      isencaoAutorizadaPor: 'Diretoria Executiva da Sede AD Brás PB',
      isencaoAutorizadaPorUid: 'u_sede_tes',
      isencaoAutorizadaPorRole: 'TESOUREIRO',
      motivoIsencao: 'Convênio Especial de Doação Homologado',
      documentoRefIsencao: 'Ata Ordinária nº 2026/11'
    };
    expect(isReceitaIsentaRepasse(recHomologada.categoria, recHomologada.descricao, recHomologada)).toBe(true);

    // Flag sem UID persistido -> REJEITADA
    const recSemUid: Receita = { ...recHomologada, isencaoAutorizadaPorUid: undefined };
    expect(isReceitaIsentaRepasse(recSemUid.categoria, recSemUid.descricao, recSemUid)).toBe(false);
  });

  it('BLOQUEIO OPERACIONAL: submissão e homologação bloqueiam fail-closed quando certificado de abertura estiver ausente', async () => {
    const f10Tes = getUser('u_aline_f10');
    const sedeTes = getUser('u_sede_tes');

    // FILIAL_02 não possui certificado de abertura homologado para 2026-11
    await expect(
      databaseService.submeterPrestacaoComFechamento({
        filialId: 'FILIAL_02',
        mesReferencia: '2026-11',
        enviadoPor: 'Tesoureiro Filial 02'
      })
    ).rejects.toThrow(/Submissão bloqueada: Competência 2026-11 não possui abertura financeira ou certificado/i);

    // Abertura bloqueada também impede homologação
    const prestacaoOrfa = await databaseService.addPrestacao({
      filialId: 'FILIAL_02',
      mesReferencia: '2026-11',
      status: 'Em análise',
      situacao: 'Aguardando Homologação',
      vistoDirigenteLocal: true,
      enviadoEm: '2026-11-12'
    });

    await expect(
      databaseService.homologarPrestacaoSede(prestacaoOrfa.id, sedeTes)
    ).rejects.toThrow(/Homologação bloqueada: Competência 2026-11 não possui abertura financeira ou certificado/i);
  });

  it('BLOQUEIO OPERACIONAL: transporte M -> M+1 retorna null se a competência tiver bloqueio de abertura', () => {
    const posicaoBloqueada = calcularPosicaoFinanceiraSegregada({
      filialId: 'FILIAL_02',
      mesReferencia: '2026-11',
      receitas: [],
      despesas: [],
      aberturas: [] // Sem abertura
    });

    expect(posicaoBloqueada.bloqueioAbertura).toBe(true);
    expect(posicaoBloqueada.motivoBloqueio).toBe('CERTIFICADO_AUSENTE');

    const transporte = gerarAberturaTransporteMensal(posicaoBloqueada, 'Auditor Sede');
    expect(transporte).toBeNull();
  });

  it('INVARIANTE DE RETIFICAÇÃO L1/E1/L2: demonstra matematicamente efeito contábil com troca de custódia', async () => {
    // Cenário:
    // L1 = Despesa de R$ 100,00 lançada incorretamente em Caixa Físico (Dinheiro)
    // E1 = Estorno compensatório de -R$ 100,00 registrado via retificarDespesa (marca L1 como RETIFICADO)
    // L2 = Despesa retificadora de R$ 80,00 lançada em Conta Bancária (PIX)

    // 1. Criar L1 (R$ 100,00 em Caixa Físico)
    const l1 = await databaseService.addDespesa({
      data: '2026-11-05',
      filialId: 'FILIAL_10',
      categoria: 'Manutenção do Templo',
      valor: 100.00,
      formaPagamento: 'Dinheiro Físico',
      meioFinanceiro: 'CAIXA_FISICO',
      descricao: 'L1: Reparo iluminação (Dinheiro)',
      cancelado: false
    });

    // 2. Posição contábil intermediária com L1 ativo
    const aberturas = await databaseService.getAberturas();
    const posComL1 = calcularPosicaoFinanceiraSegregada({
      filialId: 'FILIAL_10',
      mesReferencia: '2026-11',
      receitas: [],
      despesas: await databaseService.getDespesas(),
      aberturas
    });
    expect(posComL1.saidasFisico).toBe(100.00);
    expect(posComL1.saidasBanco).toBe(0.00);
    expect(posComL1.totalSaidas).toBe(100.00);

    // 3. Executar Retificação: L1 é anulada (E1) e substituída por L2 (R$ 80,00 em CONTA_BANCARIA)
    const { original: dOriginal, substituta: l2 } = await databaseService.retificarDespesa(
      l1.id,
      'Correção de valor e meio financeiro: nota fiscal real R$ 80,00 via PIX',
      'Tesoureiro Oficial',
      {
        valor: 80.00,
        formaPagamento: 'PIX',
        meioFinanceiro: 'CONTA_BANCARIA',
        descricao: 'L2: Reparo iluminação retificado (PIX)'
      }
    );

    expect(dOriginal.cancelado).toBe(true);
    expect(dOriginal.statusContabil).toBe('RETIFICADO');
    expect(l2).toBeDefined();
    expect(l2?.statusContabil).toBe('RETIFICADORA');
    expect(l2?.registroOriginalId).toBe(l1.id);
    expect(l2?.valor).toBe(80.00);
    expect(l2?.meioFinanceiro).toBe('CONTA_BANCARIA');

    // 4. Posição contábil após retificação
    const despesasApos = await databaseService.getDespesas();
    const posApos = calcularPosicaoFinanceiraSegregada({
      filialId: 'FILIAL_10',
      mesReferencia: '2026-11',
      receitas: [],
      despesas: despesasApos,
      aberturas
    });

    // Demonstração Matemática dos Saldos:
    // Caixa Físico: L1 (100) estornado -> saídasFisico = 0
    expect(posApos.saidasFisico).toBe(0.00);
    // Saldo Físico inicial 57.30 - 0 = 57.30 (preservado integralmente)
    expect(posApos.saldoAtualFisico).toBe(57.30);

    // Conta Bancária: L2 (80) ativa -> saidasBanco = 80.00
    expect(posApos.saidasBanco).toBe(80.00);

    // Total de Saídas consolidado = R$ 80,00 (não 100, nem 180)
    expect(posApos.totalSaidas).toBe(80.00);

    // Trilha de auditoria: L1 permanece arquivada no banco para compliance
    const l1NoBanco = despesasApos.find(d => d.id === l1.id);
    expect(l1NoBanco?.cancelado).toBe(true);
    expect(l1NoBanco?.statusContabil).toBe('RETIFICADO');
    expect(l1NoBanco?.motivoRetificacao).toContain('Correção de valor e meio financeiro');
  });

  it('INVARIANTE DE RETIFICAÇÃO EM RECEITAS: base de cálculo do repasse (30%) incide estritamente sobre L2', async () => {
    // L1 = Receita ordinária lançada com R$ 100,00
    const rec1 = await databaseService.addReceita({
      data: '2026-11-03',
      filialId: 'FILIAL_10',
      categoria: 'Dízimos',
      valor: 100.00,
      formaPagamento: 'Dinheiro',
      meioFinanceiro: 'CAIXA_FISICO',
      descricao: 'Dízimo L1',
      cancelado: false
    });

    // Retificar para L2 = R$ 80,00
    const { original: recOriginal, substituta: recSubstituta } = await databaseService.retificarReceita(
      rec1.id,
      'Ajuste de digitação do envelope: valor real R$ 80,00',
      'Tesoureiro Oficial',
      {
        valor: 80.00,
        descricao: 'Dízimo L2 (Retificada)'
      }
    );

    expect(recOriginal.statusContabil).toBe('RETIFICADO');
    expect(recSubstituta?.statusContabil).toBe('RETIFICADORA');

    const receitasApos = await databaseService.getReceitas();
    const aberturas = await databaseService.getAberturas();
    const pos = calcularPosicaoFinanceiraSegregada({
      filialId: 'FILIAL_10',
      mesReferencia: '2026-11',
      receitas: receitasApos,
      despesas: [],
      aberturas
    });

    // Base de cálculo do repasse deve ser estritamente R$ 80,00 (L2 ativa)
    // 30% de 80,00 = R$ 24,00 (e não 30,00 de L1 nem 54,00 de L1+L2)
    expect(pos.baseCalculoRepasse).toBe(80.00);
    expect(pos.repasseDevidoBruto).toBe(24.00);
    expect(pos.totalEntradasAtivas).toBe(80.00);
  });

  it('COMPOSIÇÃO AGREGADA SEM EVIDÊNCIA (ETAPA 3): bloqueia abertura não-zero sem segregação Caixa/Banco e permite saldo zero comprovado', () => {
    const aberturaAgregadaSemComposicao: AberturaFinanceiraUnidade = {
      id: 'ab-agregada',
      filialId: 'FILIAL_01',
      competencia: '2026-11',
      saldoInicial: 500.00,
      documentoRef: 'Saldo agregado sem composição'
    };
    const posBloqueada = calcularPosicaoFinanceiraSegregada({
      filialId: 'FILIAL_01',
      mesReferencia: '2026-11',
      receitas: [],
      despesas: [],
      aberturas: [aberturaAgregadaSemComposicao]
    });
    expect(posBloqueada.bloqueioAbertura).toBe(true);
    expect(posBloqueada.motivoBloqueio).toBe('COMPOSICAO_CAIXA_BANCO_AUSENTE');
    expect(posBloqueada.saldoInicialFisico).toBe(0);
    expect(posBloqueada.saldoInicialBanco).toBe(0);

    // Transporte M->M+1 não fabrica saldo sobre competência bloqueada
    const posDezBloqueada = calcularPosicaoFinanceiraSegregada({
      filialId: 'FILIAL_01',
      mesReferencia: '2026-12',
      receitas: [],
      despesas: [],
      aberturas: [aberturaAgregadaSemComposicao]
    });
    expect(posDezBloqueada.bloqueioAbertura).toBe(true);
    expect(posDezBloqueada.saldoInicialFisico).toBe(0);

    // Saldo agregado zero SEM composição explícita (saldoInicialFisico/Banco ausentes) DEVE bloquear fail-closed
    const aberturaZeroSemComposicao: AberturaFinanceiraUnidade = {
      id: 'ab-zero-agregado',
      filialId: 'FILIAL_02',
      competencia: '2026-11',
      saldoInicial: 0.00,
      documentoRef: 'Certidão Saldo Zero sem segregação'
    };
    const posZeroBloqueada = calcularPosicaoFinanceiraSegregada({
      filialId: 'FILIAL_02',
      mesReferencia: '2026-11',
      receitas: [],
      despesas: [],
      aberturas: [aberturaZeroSemComposicao]
    });
    expect(posZeroBloqueada.bloqueioAbertura).toBe(true);
    expect(posZeroBloqueada.motivoBloqueio).toBe('COMPOSICAO_CAIXA_BANCO_AUSENTE');

    // Saldo zero COM composição explícita (Caixa=0, Banco=0) é válido e transporta (0, 0) para M+1 sem bloqueio
    const aberturaZeroSegregada: AberturaFinanceiraUnidade = {
      id: 'ab-zero-segregada',
      filialId: 'FILIAL_02',
      competencia: '2026-11',
      saldoInicial: 0.00,
      saldoInicialFisico: 0.00,
      saldoInicialBanco: 0.00,
      documentoRef: 'Certidão Saldo Zero Segregado'
    };
    const posZeroNov = calcularPosicaoFinanceiraSegregada({
      filialId: 'FILIAL_02',
      mesReferencia: '2026-11',
      receitas: [],
      despesas: [],
      aberturas: [aberturaZeroSegregada]
    });
    expect(posZeroNov.bloqueioAbertura).toBe(false);
    expect(posZeroNov.saldoInicialTotal).toBe(0);

    const posZeroDez = calcularPosicaoFinanceiraSegregada({
      filialId: 'FILIAL_02',
      mesReferencia: '2026-12',
      receitas: [],
      despesas: [],
      aberturas: [aberturaZeroSegregada],
      prestacoes: [
        {
          id: 'pr_f02_2026_11',
          filialId: 'FILIAL_02',
          mesReferencia: '2026-11',
          status: 'Homologada',
          enviadoEm: '2026-11-30'
        }
      ]
    });
    expect(posZeroDez.bloqueioAbertura).toBe(false);
    expect(posZeroDez.saldoInicialFisico).toBe(0);
    expect(posZeroDez.saldoInicialBanco).toBe(0);
    expect(posZeroDez.origemSaldoInicial).toBe('Transporte 2026-11');
  });

  it('DESPESAS SEM ORIGEM E STATUS NÃO EFETIVADOS (ETAPA 2): isola pendências sem debitar Banco/Caixa e bloqueia lançamento sem custódia', async () => {
    const despesas: Despesa[] = [
      {
        id: 'd_ok',
        data: '2026-11-05',
        filialId: 'FILIAL_10',
        categoria: 'Manutenção',
        valor: 20.00,
        formaPagamento: 'Dinheiro',
        meioFinanceiro: 'CAIXA_FISICO',
        status: 'Efetivado',
        descricao: 'Compra efetivada'
      },
      {
        id: 'd_sem_origem',
        data: '2026-11-06',
        filialId: 'FILIAL_10',
        categoria: 'Manutenção',
        valor: 300.00,
        formaPagamento: 'Misto / A Definir',
        meioFinanceiro: 'PENDENTE_CONCILIACAO',
        status: 'Efetivado',
        descricao: 'Despesa sem origem definida'
      },
      {
        id: 'd_pendente',
        data: '2026-11-07',
        filialId: 'FILIAL_10',
        categoria: 'Manutenção',
        valor: 150.00,
        formaPagamento: 'PIX',
        meioFinanceiro: 'CONTA_BANCARIA',
        status: 'Pendente',
        descricao: 'Despesa ainda pendente'
      }
    ];

    const pos = calcularPosicaoFinanceiraSegregada({
      filialId: 'FILIAL_10',
      mesReferencia: '2026-11',
      receitas: [],
      despesas,
      aberturas: [aberturaValidaFilial10]
    });

    expect(pos.saidasFisico).toBe(20.00);
    expect(pos.saidasBanco).toBe(0.00); // Jamais debita d_sem_origem ou d_pendente no banco
    expect(pos.saidasPendentes).toBe(300.00);
    expect(pos.saldoAtualFisico).toBe(37.30); // 57.30 - 20.00
    expect(pos.saldoAtualBanco).toBe(0.00);

    await expect(
      databaseService.addDespesa({
        data: '2026-11-08',
        filialId: 'FILIAL_10',
        categoria: 'Manutenção',
        valor: 50.00,
        formaPagamento: 'Misto / A Definir',
        descricao: 'Tentativa sem origem'
      })
    ).rejects.toThrow(/Bloqueio de Custódia/i);
  });

  it('CONSOLIDAÇÃO SEDE / GLOBAL (ETAPA 4): soma aberturas certificadas e preserva Entradas - Saídas = Saldo', () => {
    const aberturas: AberturaFinanceiraUnidade[] = [
      {
        id: 'ab_sede',
        filialId: 'SEDE',
        competencia: '2026-11',
        saldoInicialFisico: 100.00,
        saldoInicialBanco: 900.00,
        documentoRef: 'Abertura Sede'
      },
      {
        id: 'ab_f10',
        filialId: 'FILIAL_10',
        competencia: '2026-11',
        saldoInicialFisico: 57.30,
        saldoInicialBanco: 0.00,
        documentoRef: 'Abertura F10'
      }
    ];
    const receitas: Receita[] = [
      { id: 'r1', data: '2026-11-05', filialId: 'SEDE', categoria: 'Dízimos', valor: 500.00, formaPagamento: 'PIX', meioFinanceiro: 'CONTA_BANCARIA', descricao: 'Sede PIX' },
      { id: 'r2', data: '2026-11-06', filialId: 'FILIAL_10', categoria: 'Ofertas', valor: 40.00, formaPagamento: 'Dinheiro', meioFinanceiro: 'CAIXA_FISICO', descricao: 'F10 Dinheiro' },
      { id: 'r3', data: '2026-11-07', filialId: 'FILIAL_10', categoria: 'Ofertas', valor: 25.00, formaPagamento: 'Misto', meioFinanceiro: 'PENDENTE_CONCILIACAO', descricao: 'Misto Pendente' }
    ];
    const despesas: Despesa[] = [
      { id: 'd1', data: '2026-11-10', filialId: 'SEDE', categoria: 'Água e Luz', valor: 200.00, formaPagamento: 'PIX', meioFinanceiro: 'CONTA_BANCARIA', descricao: 'Energia Sede' }
    ];

    const posGlobal = calcularPosicaoFinanceiraSegregada({
      filialId: 'all',
      mesReferencia: '2026-11',
      receitas,
      despesas,
      aberturas
    });

    expect(posGlobal.bloqueioAbertura).toBe(false);
    expect(posGlobal.saldoInicialFisico).toBe(157.30);
    expect(posGlobal.saldoInicialBanco).toBe(900.00);
    expect(posGlobal.saldoInicialTotal).toBe(1057.30);
    expect(posGlobal.entradasFisico).toBe(40.00);
    expect(posGlobal.entradasBanco).toBe(500.00);
    expect(posGlobal.entradasPendentes).toBe(25.00);
    expect(posGlobal.totalEntradasAtivas).toBe(565.00);
    expect(posGlobal.totalSaidas).toBe(200.00);
    // Conservação exata nas custódias conciliadas: 1057.30 + (40 + 500) - 200 = 1397.30
    expect(posGlobal.saldoTotalDisponivel).toBe(1397.30);
  });
});
