import { describe, it, expect } from 'vitest';
import {
  mapReceitaToDb,
  mapReceitaFromDb,
  mapDespesaToDb,
  mapDespesaFromDb,
  mapPrestacaoToDb,
  mapPrestacaoFromDb,
  mapUsuarioFromDb,
  DbReceitaRow,
  DbDespesaRow,
  DbPrestacaoRow,
  DbUsuarioRow
} from '../lib/persistenceAdapter';
import { Receita, Despesa, PrestacaoContas } from '../types';

describe('LOTE 4B — Adaptador de Persistência e Mapeamento SSOT', () => {
  describe('1. Mapeamento de Receitas e Precisão Monetária', () => {
    const valoresTeste = [0.01, 26.00, 149.92, 2117.25];

    valoresTeste.forEach(valor => {
      it(`deve mapear receita com precisão exata para R$ ${valor.toFixed(2)} (ida e volta)`, () => {
        const receita: Receita = {
          id: 'rec_123',
          filialId: 'SEDE',
          data: '2026-11-01',
          categoria: 'Dízimos',
          valor,
          formaPagamento: 'Dinheiro',
          meioFinanceiro: 'CAIXA_FISICO',
          descricao: 'Dízimo de teste',
          criadoEm: '2026-11-01T10:00:00Z',
          criadoPor: 'Tesoureiro Sede',
          cancelado: false,
          statusContabil: 'ATIVO'
        };

        const dbRow = mapReceitaToDb(receita);
        expect(dbRow.filial_id).toBe('SEDE');
        expect(dbRow.valor).toBe(valor);
        expect(dbRow.forma_pagamento).toBe('Dinheiro');
        expect(dbRow.meio_financeiro).toBe('CAIXA_FISICO');

        const roundtrip = mapReceitaFromDb(dbRow);
        expect(roundtrip.id).toBe(receita.id);
        expect(roundtrip.filialId).toBe(receita.filialId);
        expect(roundtrip.valor).toBe(valor);
        expect(roundtrip.categoria).toBe(receita.categoria);
        expect(roundtrip.cancelado).toBe(false);
      });
    });

    it('deve lidar com campos opcionais ausentes em Receitas', () => {
      const minimalRow: DbReceitaRow = {
        id: 'rec_min',
        filial_id: 'FILIAL_NORTE',
        data: '2026-11-05',
        categoria: 'Ofertas',
        valor: 50.00,
        forma_pagamento: 'PIX'
      };

      const parsed = mapReceitaFromDb(minimalRow);
      expect(parsed.id).toBe('rec_min');
      expect(parsed.filialId).toBe('FILIAL_NORTE');
      expect(parsed.descricao).toBe('');
      expect(parsed.cancelado).toBe(false);
    });
  });

  describe('2. Mapeamento de Despesas e Custódias', () => {
    it('deve mapear despesa bidicionalmente com todos os metadados', () => {
      const despesa: Despesa = {
        id: 'des_456',
        filialId: 'FILIAL_SUL',
        data: '2026-11-02',
        categoria: 'Manutenção',
        subcategoria: 'Reparos',
        centroCusto: 'Templos',
        descricao: 'Reparo hidráulico',
        fornecedor: 'Hidráulica Rápida',
        valor: 350.50,
        formaPagamento: 'PIX',
        meioFinanceiro: 'CONTA_BANCARIA',
        status: 'Aprovado',
        criadoEm: '2026-11-02T12:00:00Z',
        criadoPor: 'Tesoureiro Sul',
        cancelado: false
      };

      const dbRow = mapDespesaToDb(despesa);
      expect(dbRow.filial_id).toBe('FILIAL_SUL');
      expect(dbRow.centro_custo).toBe('Templos');
      expect(dbRow.valor).toBe(350.50);

      const roundtrip = mapDespesaFromDb(dbRow);
      expect(roundtrip.id).toBe(despesa.id);
      expect(roundtrip.centroCusto).toBe('Templos');
      expect(roundtrip.valor).toBe(350.50);
    });
  });

  describe('3. Mapeamento de Prestações de Contas e Competência', () => {
    it('deve mapear prestação de contas com competência YYYY-MM e hash de integridade', () => {
      const prestacao: PrestacaoContas = {
        id: 'pr-FILIAL_ESTRELA-2026-10',
        filialId: 'FILIAL_ESTRELA',
        mesReferencia: '2026-10',
        status: 'Em análise',
        situacao: 'Aguardando Homologação da Sede',
        versao: 1,
        vistoDirigenteLocal: true,
        enviadoPor: 'Tesoureiro Estrela',
        enviadoEm: '2026-11-01',
        hashIntegridade: 'abc123hash',
        snapshotFinanceiro: {
          filialId: 'FILIAL_ESTRELA',
          mesReferencia: '2026-10',
          saldoInicialFisico: 100,
          saldoInicialBanco: 500,
          saldoInicialTotal: 600,
          entradasFisico: 1200,
          entradasBanco: 0,
          entradasPendentes: 0,
          totalEntradasAtivas: 1200,
          saidasFisico: 400,
          saidasBanco: 0,
          totalSaidas: 400,
          saldoAtualFisico: 300,
          saldoAtualBanco: 1400,
          saldoTotalDisponivel: 1700,
          baseCalculoRepasse: 1200,
          receitasIsentasRepasse: 0,
          percentualRepasse: 30,
          repasseDevidoBruto: 360,
          creditoAdiantamentoDisponivel: 0,
          creditoAplicado: 0,
          repasseLiquidoAPagar: 360,
          itensCanceladosCount: 0,
          valorCanceladoTotal: 0
        }
      };

      const dbRow = mapPrestacaoToDb(prestacao);
      expect(dbRow.filial_id).toBe('FILIAL_ESTRELA');
      expect(dbRow.mes_referencia).toBe('2026-10');
      expect(dbRow.visto_dirigente_local).toBe(true);
      expect(dbRow.hash_integridade).toBe('abc123hash');

      const roundtrip = mapPrestacaoFromDb(dbRow);
      expect(roundtrip.filialId).toBe('FILIAL_ESTRELA');
      expect(roundtrip.mesReferencia).toBe('2026-10');
      expect(roundtrip.vistoDirigenteLocal).toBe(true);
      expect(roundtrip.versao).toBe(1);
    });
  });

  describe('4. Mapeamento de Usuários e Isolamento por Congregação', () => {
    it('deve mapear linha de usuário do banco para o modelo User padronizando SEDE e filiais', () => {
      const rowSede: DbUsuarioRow = {
        id: 'uuid-1',
        nome: 'Pastor Presidente',
        email: 'pastor@adbras.org.br',
        perfil: 'PASTOR',
        igreja_id: 'FILIAL_SEDE',
        ativo: true
      };

      const userSede = mapUsuarioFromDb(rowSede);
      expect(userSede.filialId).toBe('SEDE');
      expect(userSede.role).toBe('PASTOR');
      expect(userSede.ativo).toBe(true);

      const rowFilial: DbUsuarioRow = {
        id: 'uuid-2',
        nome: 'Tesoureiro Local',
        email: 'tesoureiro@adbras.org.br',
        perfil: 'TESOUREIRO',
        igreja_id: 'FILIAL_NORTE',
        ativo: true
      };

      const userFilial = mapUsuarioFromDb(rowFilial);
      expect(userFilial.filialId).toBe('FILIAL_NORTE');
    });
  });
});
