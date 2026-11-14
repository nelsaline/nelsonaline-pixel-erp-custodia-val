import { describe, it, expect } from 'vitest';
import { getPersistenceProvider, setPersistenceProvider } from '../lib/persistenceProvider';
import { Receita } from '../types';

describe('LOTE 4C — Fronteira de Persistência e Provedor Fail-Closed', () => {
  it('deve utilizar o provedor local por padrão de forma íntegra', async () => {
    const provider = getPersistenceProvider();
    expect(provider.name).toBe('local');
    expect(provider.isRemote()).toBe(false);

    const rec: Receita = {
      id: `rec_test_${Date.now()}`,
      filialId: 'SEDE',
      data: '2026-11-12',
      categoria: 'Ofertas',
      valor: 150.00,
      formaPagamento: 'PIX',
      descricao: 'Teste de persistência provider'
    };

    await provider.saveReceita(rec);
    const receitas = await provider.getReceitas();
    expect(receitas.some(r => r.id === rec.id)).toBe(true);
  });

  it('deve bloquear e rejeitar a ativação do provedor Supabase em modo fail-closed quando HML não estiver confirmado', () => {
    expect(() => {
      setPersistenceProvider('supabase');
    }).toThrowError(/Falha na ativação do provedor Supabase|FAIL-CLOSED/i);

    // Garantir que o provedor ativo permaneceu sendo o local
    const provider = getPersistenceProvider();
    expect(provider.name).toBe('local');
    expect(provider.isRemote()).toBe(false);
  });
});
