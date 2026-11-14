/**
 * FRONTEIRA EXPLÍCITA DE PERSISTÊNCIA E SELEÇÃO DE PROVEDOR (LOTE 4C)
 * ERP Financeiro e Patrimonial AD Brás Paraíba
 * 
 * Define o contrato IPersistenceProvider, a implementação Local (SSOT contingência)
 * e o Adaptador Supabase isolado/inativo com modo fail-closed obrigatório.
 */

import {
  Receita,
  Despesa,
  PrestacaoContas,
  User,
  ContaPagar,
  Dizimista,
  TransferenciaCustodia,
  SessaoApuracaoCulto,
  AberturaFinanceiraUnidade,
  ConviteInstitucional
} from '../types';
import { isSupabaseConfigured, supabase } from './supabase';

export interface IPersistenceProvider {
  name: 'local' | 'supabase';
  isRemote(): boolean;
  getReceitas(): Promise<Receita[]>;
  saveReceita(rec: Receita): Promise<void>;
  getDespesas(): Promise<Despesa[]>;
  saveDespesa(desp: Despesa): Promise<void>;
  getPrestacoes(): Promise<PrestacaoContas[]>;
  savePrestacao(prest: PrestacaoContas): Promise<void>;
  getUsers(): Promise<User[]>;
  saveUser(user: User): Promise<void>;
}

const memoryFallbackStore = new Map<string, string>();

function storageGet(key: string): string | null {
  if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
    return localStorage.getItem(key);
  }
  return memoryFallbackStore.get(key) ?? null;
}

function storageSet(key: string, value: string): void {
  if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
    localStorage.setItem(key, value);
  } else {
    memoryFallbackStore.set(key, value);
  }
}

/**
 * Provedor Local (Contingência SSOT / localStorage / memoryFallback)
 */
class LocalPersistenceProvider implements IPersistenceProvider {
  name = 'local' as const;
  isRemote() {
    return false;
  }

  private getStoredList<T>(key: string, fallback: T): T {
    const item = storageGet(key);
    if (!item) return fallback;
    try { return JSON.parse(item); } catch { return fallback; }
  }

  private setStoredList<T>(key: string, value: T): void {
    storageSet(key, JSON.stringify(value));
  }

  async getReceitas(): Promise<Receita[]> {
    return this.getStoredList<Receita[]>('st_receitas', []);
  }
  async saveReceita(rec: Receita): Promise<void> {
    const list = await this.getReceitas();
    const idx = list.findIndex(r => r.id === rec.id);
    if (idx !== -1) {
      list[idx] = rec;
    } else {
      list.unshift(rec);
    }
    this.setStoredList('st_receitas', list);
  }

  async getDespesas(): Promise<Despesa[]> {
    return this.getStoredList<Despesa[]>('st_despesas', []);
  }
  async saveDespesa(desp: Despesa): Promise<void> {
    const list = await this.getDespesas();
    const idx = list.findIndex(d => d.id === desp.id);
    if (idx !== -1) {
      list[idx] = desp;
    } else {
      list.unshift(desp);
    }
    this.setStoredList('st_despesas', list);
  }

  async getPrestacoes(): Promise<PrestacaoContas[]> {
    return this.getStoredList<PrestacaoContas[]>('st_prestacoes', []);
  }
  async savePrestacao(prest: PrestacaoContas): Promise<void> {
    const list = await this.getPrestacoes();
    const idx = list.findIndex(p => p.id === prest.id);
    if (idx !== -1) {
      list[idx] = prest;
    } else {
      list.unshift(prest);
    }
    this.setStoredList('st_prestacoes', list);
  }

  async getUsers(): Promise<User[]> {
    return this.getStoredList<User[]>('st_users_directory', []);
  }
  async saveUser(user: User): Promise<void> {
    const list = await this.getUsers();
    const idx = list.findIndex(u => u.id === user.id);
    if (idx !== -1) {
      list[idx] = user;
    } else {
      list.unshift(user);
    }
    this.setStoredList('st_users_directory', list);
  }
}

/**
 * Adaptador Supabase Remoto — Isolado, Inativo por padrão e Fail-Closed obrigatório.
 * Rejeita qualquer operação se HML não estiver formalmente confirmado ou se a chave de serviço estiver ausente.
 */
class SupabasePersistenceProvider implements IPersistenceProvider {
  name = 'supabase' as const;
  isRemote() {
    return true;
  }

  private assertActiveHml(): void {
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_SERVICE_ROLE_KEY;
    if (!isSupabaseConfigured || !serviceKey || !supabase) {
      throw new Error(
        '⚠️ [FAIL-CLOSED SECURITY] Operação remota Supabase bloqueada: ambiente HML não confirmado ou credenciais SSOT indisponíveis.'
      );
    }
  }

  async getReceitas(): Promise<Receita[]> {
    this.assertActiveHml();
    const { data, error } = await supabase!.from('receitas').select('*');
    if (error) throw new Error(`Erro Supabase getReceitas: ${error.message}`);
    return data || [];
  }
  async saveReceita(_rec: Receita): Promise<void> {
    this.assertActiveHml();
    throw new Error('Supabase persistence saveReceita em modo fail-closed (não ativado nesta fase).');
  }

  async getDespesas(): Promise<Despesa[]> {
    this.assertActiveHml();
    const { data, error } = await supabase!.from('despesas').select('*');
    if (error) throw new Error(`Erro Supabase getDespesas: ${error.message}`);
    return data || [];
  }
  async saveDespesa(_desp: Despesa): Promise<void> {
    this.assertActiveHml();
    throw new Error('Supabase persistence saveDespesa em modo fail-closed (não ativado nesta fase).');
  }

  async getPrestacoes(): Promise<PrestacaoContas[]> {
    this.assertActiveHml();
    const { data, error } = await supabase!.from('prestacoes_contas').select('*');
    if (error) throw new Error(`Erro Supabase getPrestacoes: ${error.message}`);
    return data || [];
  }
  async savePrestacao(_prest: PrestacaoContas): Promise<void> {
    this.assertActiveHml();
    throw new Error('Supabase persistence savePrestacao em modo fail-closed.');
  }

  async getUsers(): Promise<User[]> {
    this.assertActiveHml();
    const { data, error } = await supabase!.from('usuarios').select('*');
    if (error) throw new Error(`Erro Supabase getUsers: ${error.message}`);
    return data || [];
  }
  async saveUser(_user: User): Promise<void> {
    this.assertActiveHml();
    throw new Error('Supabase persistence saveUser em modo fail-closed.');
  }
}

// Singleton instances
const localProvider = new LocalPersistenceProvider();
const supabaseProvider = new SupabasePersistenceProvider();

let activeProvider: IPersistenceProvider = localProvider;

export function setPersistenceProvider(providerType: 'local' | 'supabase'): IPersistenceProvider {
  if (providerType === 'supabase') {
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_SERVICE_ROLE_KEY;
    if (!isSupabaseConfigured || !serviceKey || !supabase) {
      console.warn('⚠️ Tentativa de ativar provedor Supabase sem credenciais válidas. Mantendo provedor LOCAL (fail-closed).');
      activeProvider = localProvider;
      throw new Error('Falha na ativação do provedor Supabase: HML não confirmado ou credenciais ausentes.');
    }
    activeProvider = supabaseProvider;
  } else {
    activeProvider = localProvider;
  }
  return activeProvider;
}

export function getPersistenceProvider(): IPersistenceProvider {
  return activeProvider;
}
