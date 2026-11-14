import { describe, it, expect, beforeEach } from 'vitest';
import { databaseService, resetLocalStoreForTests } from '../lib/databaseService';
import {
  calcularPosicaoFinanceiraSegregada,
  isCompetenciaFechada,
  validarDisponibilidadeCustodia,
  validarTransferenciaCustodia
} from '../utils/financeiroSegregado';

describe('LOTE 1 — Fluxos Operacionais, Retificação, Fechamento e Transporte (2026-11)', () => {
  beforeEach(() => {
    resetLocalStoreForTests();
  });

  it('1. Transferência interna neutra entre custódias atualiza saldos sem alterar receita, despesa ou repasse', async () => {
    await databaseService.addReceita({
      data: '2026-11-05',
      filialId: 'FILIAL_10',
      categoria: 'Dízimos',
      valor: 200,
      formaPagamento: 'PIX',
      meioFinanceiro: 'CONTA_BANCARIA',
      descricao: 'Dízimo PIX Novembro',
      cancelado: false
    });

    const receitas = await databaseService.getReceitas();
    const despesas = await databaseService.getDespesas();
    const aberturas = await databaseService.getAberturas();
    const prestacoes = await databaseService.getPrestacoes();

    const posAntes = calcularPosicaoFinanceiraSegregada({
      filialId: 'FILIAL_10',
      mesReferencia: '2026-11',
      receitas,
      despesas,
      aberturas,
      prestacoes
    });

    const validacao = validarTransferenciaCustodia({
      origem: 'CONTA_BANCARIA',
      destino: 'CAIXA_FISICO',
      valor: 100,
      posicao: posAntes
    });
    expect(validacao.permitido).toBe(true);

    await databaseService.addTransferenciaCustodia({
      data: '2026-11-06',
      filialId: 'FILIAL_10',
      origem: 'CONTA_BANCARIA',
      destino: 'CAIXA_FISICO',
      valor: 100,
      descricao: 'Saque para suprimento do cofre'
    });

    const transferencias = await databaseService.getTransferenciasCustodia();
    const posDepois = calcularPosicaoFinanceiraSegregada({
      filialId: 'FILIAL_10',
      mesReferencia: '2026-11',
      receitas,
      despesas,
      aberturas,
      prestacoes,
      transferenciasInternas: transferencias
    });

    // Físico: 57.30 + 100 = 157.30; Banco: 200 - 100 = 100
    expect(posDepois.saldoAtualFisico).toBe(157.3);
    expect(posDepois.saldoAtualBanco).toBe(100);
    expect(posDepois.totalEntradasAtivas).toBe(posAntes.totalEntradasAtivas);
    expect(posDepois.totalSaidas).toBe(posAntes.totalSaidas);
    expect(posDepois.repasseDevidoBruto).toBe(posAntes.repasseDevidoBruto);
  });

  it('2. Sessão de Fechamento de Culto bloqueia duplicidade em modo GERAR e permite CONFERIR', async () => {
    const chave = 'FILIAL_10::2026-11-08::Culto de Celebração (Domingo - Noite)';
    await databaseService.addSessaoCulto({
      filialId: 'FILIAL_10',
      data: '2026-11-08',
      culto: 'Culto de Celebração (Domingo - Noite)',
      proposito: 'GERAR',
      valorFisico: 120,
      valorBanco: 80,
      chaveUnica: chave,
      criadoPor: 'Aline Roberta'
    });

    await expect(
      databaseService.addSessaoCulto({
        filialId: 'FILIAL_10',
        data: '2026-11-08',
        culto: 'Culto de Celebração (Domingo - Noite)',
        proposito: 'GERAR',
        valorFisico: 120,
        valorBanco: 80,
        chaveUnica: chave,
        criadoPor: 'Aline Roberta'
      })
    ).rejects.toThrow(/Duplicidade bloqueada/);

    const conferencia = await databaseService.addSessaoCulto({
      filialId: 'FILIAL_10',
      data: '2026-11-08',
      culto: 'Culto de Celebração (Domingo - Noite)',
      proposito: 'CONFERIR',
      valorFisico: 120,
      valorBanco: 80,
      chaveUnica: chave,
      divergenciaDetectada: 0,
      criadoPor: 'Aline Roberta'
    });

    expect(conferencia.proposito).toBe('CONFERIR');
  });

  it('3. Retificação auditável preserva registro original e vincula novo lançamento retificador', async () => {
    const criada = await databaseService.addReceita({
      data: '2026-11-10',
      filialId: 'FILIAL_10',
      categoria: 'Ofertas',
      valor: 300,
      formaPagamento: 'Dinheiro Físico',
      meioFinanceiro: 'CAIXA_FISICO',
      descricao: 'Oferta com valor errado',
      cancelado: false
    });

    const { original, substituta } = await databaseService.retificarReceita(
      criada.id,
      'Erro de digitação no fechamento',
      'Aline Roberta',
      { valor: 150, descricao: 'Oferta corrigida' }
    );

    expect(original.cancelado).toBe(true);
    expect(original.statusContabil).toBe('RETIFICADO');
    expect(original.motivoRetificacao).toBe('Erro de digitação no fechamento');
    expect(substituta?.registroOriginalId).toBe(original.id);
    expect(substituta?.valor).toBe(150);

    const receitas = await databaseService.getReceitas();
    const pos = calcularPosicaoFinanceiraSegregada({
      filialId: 'FILIAL_10',
      mesReferencia: '2026-11',
      receitas,
      despesas: await databaseService.getDespesas(),
      aberturas: await databaseService.getAberturas()
    });

    // Físico = 57.30 (abertura) + 150.00 (apenas substituta ativa) = 207.30
    expect(pos.entradasFisico).toBe(150);
    expect(pos.saldoAtualFisico).toBe(207.3);
  });

  it('4. Homologação da Sede gera hash determinístico, fecha competência e transporta saldos para M+1', async () => {
    await databaseService.addReceita({
      data: '2026-11-12',
      filialId: 'FILIAL_10',
      categoria: 'Dízimos',
      valor: 400,
      formaPagamento: 'PIX',
      meioFinanceiro: 'CONTA_BANCARIA',
      descricao: 'Dízimo Novembro',
      cancelado: false
    });

    const sub = await databaseService.submeterPrestacaoComFechamento({
      filialId: 'FILIAL_10',
      mesReferencia: '2026-11',
      enviadoPor: 'Aline Roberta - Tesoureira Nova República'
    });
    expect(sub.fechamento.hashIntegridade).toMatch(/^SSOT-[0-9A-F]{16}$/);

    await databaseService.darCienciaDirigente(sub.prestacao.id, {
      id: 'u_olhos_f10',
      name: 'Dirigente Local - Nova República',
      email: 'olhosdelincese@gmail.com',
      role: 'DIRIGENTE_LOCAL',
      filialId: 'FILIAL_10',
      ativo: true
    });

    const homologada = await databaseService.homologarPrestacaoSede(sub.prestacao.id, {
      id: 'u_sede_tes',
      name: 'Tesouraria Sede AD Brás PB',
      email: 'adbrasparaibatesourariasede@gmail.com',
      role: 'TESOUREIRO',
      filialId: 'SEDE',
      ativo: true
    });
    expect(homologada?.status).toBe('Aprovado');

    const closed = await databaseService.getPeriodosEncerrados('FILIAL_10');
    const prestacoes = await databaseService.getPrestacoes();
    expect(isCompetenciaFechada('2026-11', 'FILIAL_10', closed, prestacoes)).toBe(true);
    // Não trava outra filial na mesma competência
    expect(isCompetenciaFechada('2026-11', 'FILIAL_01', closed, prestacoes)).toBe(false);

    const aberturas = await databaseService.getAberturas();
    const aberturaDez = aberturas.find(a => a.filialId === 'FILIAL_10' && a.competencia === '2026-12');
    expect(aberturaDez).toBeDefined();
    expect(aberturaDez?.saldoInicialFisico).toBe(57.3);
    expect(aberturaDez?.saldoInicialBanco).toBe(400);

    const certificados = await databaseService.getSaldosIniciaisCertificados();
    expect(certificados.some(c => c.filialId === 'FILIAL_10' && c.competencia === '2026-11' && c.saldoFisico === 57.3)).toBe(true);
  });

  it('5. Bloqueio de baixa/pagamento quando custódia específica não possui saldo suficiente', async () => {
    const receitas = await databaseService.getReceitas();
    const despesas = await databaseService.getDespesas();
    const aberturas = await databaseService.getAberturas();

    const pos = calcularPosicaoFinanceiraSegregada({
      filialId: 'FILIAL_10',
      mesReferencia: '2026-11',
      receitas,
      despesas,
      aberturas
    });

    // Físico = 57.30, Banco = 0.00 -> tentativa de pagar conta de R$ 85,00 em PIX deve bloquear
    const check = validarDisponibilidadeCustodia('PIX', 85, pos, 'CONTA_BANCARIA');
    expect(check.permitido).toBe(false);
    expect(check.saldoDisponivel).toBe(0);
  });
});
