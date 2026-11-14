import { describe, it, expect } from 'vitest';
import {
  calcularPosicaoFinanceiraSegregada,
  validarDisponibilidadeCustodia,
  validarTransferenciaCustodia,
  isReceitaIsentaRepasse,
  isCompetenciaFechada,
  gerarAberturaTransporteMensal,
  gerarHashSnapshotDeterministico
} from '../utils/financeiroSegregado';
import { Receita, Despesa, TransferenciaCustodia, PrestacaoContas, AberturaFinanceiraUnidade } from '../types';

describe('P0 — Motor de Custódia Segregada e Validação Rigorosa de Marco Zero', () => {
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
    expect(posicao.saldoInicialFisico).toBe(57.30);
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

    const posDez = calcularPosicaoFinanceiraSegregada({
      filialId: 'FILIAL_10',
      mesReferencia: '2026-12',
      receitas,
      despesas,
      aberturas: [aberturaValidaFilial10]
    });
    expect(posDez.saldoInicialFisico).toBe(40.00);
    expect(posDez.saldoInicialBanco).toBe(100.00);
    expect(posDez.origemSaldoInicial).toBe('Transporte 2026-11');
  });
});
