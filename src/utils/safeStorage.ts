/**
 * SAFE STORAGE & INTEGRIDADE DE PERSISTÊNCIA LOCAL (FRENTE B)
 * ERP Financeiro e Patrimonial AD Brás Paraíba (Laboratório)
 *
 * Regras fail-closed obrigatórias:
 * 1. Distingue dado AUSENTE de saldo ZERO ou lista vazia.
 * 2. Nunca engole erro de leitura, parse JSON ou schema corrompido: reporta/lança erro explícito.
 * 3. Trata falhas de escrita (QuotaExceededError, SecurityError, storage bloqueado) como erro explícito,
 *    impedindo divergência silenciosa entre estado em memória e persistência.
 * 4. Em ambiente de produção/SSOT ativo, impede substituição de dados oficiais ausentes por fixtures mock.
 */

export type SafeStorageReadResult<T> =
  | { status: 'FOUND'; data: T }
  | { status: 'MISSING' }
  | { status: 'ERROR'; reason: 'STORAGE_READ_ERROR' | 'CORRUPTED_JSON' | 'INVALID_SCHEMA'; message: string };

export type SafeStorageWriteResult =
  | { ok: true }
  | { ok: false; reason: 'SERIALIZATION_ERROR' | 'STORAGE_WRITE_ERROR'; message: string };

const memoryFallbackStore = new Map<string, string>();

export function resetSafeMemoryStorage(): void {
  memoryFallbackStore.clear();
  if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
    localStorage.clear();
  }
}

export function rawStorageGet(key: string): { ok: true; value: string | null } | { ok: false; message: string } {
  try {
    if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
      return { ok: true, value: localStorage.getItem(key) };
    }
    return { ok: true, value: memoryFallbackStore.get(key) ?? null };
  } catch (err: any) {
    return {
      ok: false,
      message: err?.message || `Falha ao acessar armazenamento local para a chave ${key}.`
    };
  }
}

export function rawStorageSet(key: string, serialized: string): SafeStorageWriteResult {
  try {
    if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
      localStorage.setItem(key, serialized);
    } else {
      memoryFallbackStore.set(key, serialized);
    }
    return { ok: true };
  } catch (err: any) {
    return {
      ok: false,
      reason: 'STORAGE_WRITE_ERROR',
      message: err?.message || `Falha ao gravar chave ${key} no armazenamento local.`
    };
  }
}

export function rawStorageRemove(key: string): void {
  try {
    if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
      localStorage.removeItem(key);
    } else {
      memoryFallbackStore.delete(key);
    }
  } catch (err) {
    console.error(`[SAFE_STORAGE] Erro ao remover chave ${key}:`, err);
  }
}

export function readSafeStorage<T>(
  key: string,
  validator?: (val: unknown) => val is T
): SafeStorageReadResult<T> {
  const rawRes = rawStorageGet(key);
  if (rawRes.ok === false) {
    return {
      status: 'ERROR',
      reason: 'STORAGE_READ_ERROR',
      message: rawRes.message
    };
  }

  if (rawRes.value === null) {
    return { status: 'MISSING' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawRes.value);
  } catch (err: any) {
    return {
      status: 'ERROR',
      reason: 'CORRUPTED_JSON',
      message: `Conteúdo JSON corrompido na chave ${key}: ${err?.message || 'parse error'}`
    };
  }

  if (validator && !validator(parsed)) {
    return {
      status: 'ERROR',
      reason: 'INVALID_SCHEMA',
      message: `Estrutura inválida detectada na chave ${key}.`
    };
  }

  return { status: 'FOUND', data: parsed as T };
}

export function writeSafeStorage<T>(key: string, value: T): SafeStorageWriteResult {
  let serialized: string;
  try {
    serialized = JSON.stringify(value);
    if (typeof serialized !== 'string') {
      return {
        ok: false,
        reason: 'SERIALIZATION_ERROR',
        message: `Valor não serializável para a chave ${key}.`
      };
    }
  } catch (err: any) {
    return {
      ok: false,
      reason: 'SERIALIZATION_ERROR',
      message: `Erro ao serializar chave ${key}: ${err?.message || 'serialization error'}`
    };
  }

  return rawStorageSet(key, serialized);
}

export interface GetStoredStrictOptions<T> {
  labFallback: T;
  isCriticalFinancial?: boolean;
  isProduction?: boolean;
  validator?: (val: unknown) => val is T;
}

/**
 * Leitura estrita fail-closed:
 * - Se houver erro de leitura, JSON corrompido ou schema inválido: LANÇA ERRO (nunca mascara falha com seed ou zero).
 * - Se a chave estiver ausente (MISSING):
 *   - Em produção com dado financeiro crítico: NUNCA injeta fixture mock como dado oficial; retorna vazio para acionar bloqueio fail-closed.
 *   - Em laboratório/contingência: retorna o fallback explícito do laboratório.
 */
export function getStoredStrict<T>(key: string, options: GetStoredStrictOptions<T>): T {
  const result = readSafeStorage<T>(key, options.validator);

  if (result.status === 'ERROR') {
    throw new Error(
      `[SAFE_STORAGE_INTEGRITY_ERROR] Falha crítica de integridade em "${key}" (${result.reason}): ${result.message}. Operação bloqueada (fail-closed) para evitar substituição indevida de saldos.`
    );
  }

  if (result.status === 'FOUND') {
    return result.data;
  }

  if (options.isCriticalFinancial && options.isProduction) {
    if (Array.isArray(options.labFallback)) {
      return [] as unknown as T;
    }
    throw new Error(
      `[SAFE_STORAGE_SSOT_REQUIRED] Dados financeiros oficiais ausentes para "${key}" em ambiente de produção. Fallback local bloqueado.`
    );
  }

  return options.labFallback;
}

/**
 * Gravação estrita fail-closed:
 * Qualquer falha de persistência gera exceção explícita para impedir divergência
 * entre estado em memória e camada armazenada.
 */
export function setStoredStrict<T>(key: string, value: T): void {
  const res = writeSafeStorage(key, value);
  if (res.ok === false) {
    throw new Error(
      `[SAFE_STORAGE_WRITE_ERROR] Não foi possível persistir "${key}" (${res.reason}): ${res.message}. Alteração abortada para preservar consistência.`
    );
  }
}

export type StorageDomainClass =
  | 'CACHE_SSOT_ESPELHO'
  | 'FILA_OFFLINE'
  | 'SESSAO_E_UI'
  | 'CADASTRO_LOCAL';

export interface StorageKeyClassification {
  key: string;
  classe: StorageDomainClass;
  fonteOficial: string;
  podeCertificarSaldo: boolean;
  podeHomologarAbertura: boolean;
  podeLiberarCustodia: boolean;
}

export const STORAGE_CLASSIFICATION_MAP: Record<string, StorageKeyClassification> = {
  st_aberturas_unidade: {
    key: 'st_aberturas_unidade',
    classe: 'CACHE_SSOT_ESPELHO',
    fonteOficial: 'Supabase public.aberturas_unidade / SSOT (/api/certificados/abertura)',
    podeCertificarSaldo: false,
    podeHomologarAbertura: false,
    podeLiberarCustodia: false
  },
  st_receitas: {
    key: 'st_receitas',
    classe: 'CACHE_SSOT_ESPELHO',
    fonteOficial: 'Supabase public.receitas / SSOT (/api/lancamentos/receita)',
    podeCertificarSaldo: false,
    podeHomologarAbertura: false,
    podeLiberarCustodia: false
  },
  st_despesas: {
    key: 'st_despesas',
    classe: 'CACHE_SSOT_ESPELHO',
    fonteOficial: 'Supabase public.despesas / SSOT',
    podeCertificarSaldo: false,
    podeHomologarAbertura: false,
    podeLiberarCustodia: false
  },
  st_prestacoes: {
    key: 'st_prestacoes',
    classe: 'CACHE_SSOT_ESPELHO',
    fonteOficial: 'Supabase public.prestacoes_contas / SSOT (/api/prestacoes/homologar)',
    podeCertificarSaldo: false,
    podeHomologarAbertura: false,
    podeLiberarCustodia: false
  },
  st_closed_months: {
    key: 'st_closed_months',
    classe: 'CACHE_SSOT_ESPELHO',
    fonteOficial: 'Supabase public.prestacoes_contas (homologadas) / SSOT',
    podeCertificarSaldo: false,
    podeHomologarAbertura: false,
    podeLiberarCustodia: false
  },
  st_transferencias_custodia: {
    key: 'st_transferencias_custodia',
    classe: 'CACHE_SSOT_ESPELHO',
    fonteOficial: 'Supabase public.transferencias_custodia / SSOT',
    podeCertificarSaldo: false,
    podeHomologarAbertura: false,
    podeLiberarCustodia: false
  },
  st_transacoes_bancarias: {
    key: 'st_transacoes_bancarias',
    classe: 'CACHE_SSOT_ESPELHO',
    fonteOficial: 'Supabase public.transacoes_bancarias / SSOT',
    podeCertificarSaldo: false,
    podeHomologarAbertura: false,
    podeLiberarCustodia: false
  },
  st_sync_queue: {
    key: 'st_sync_queue',
    classe: 'FILA_OFFLINE',
    fonteOficial: 'Estado pendente local aguardando envio ao SSOT',
    podeCertificarSaldo: false,
    podeHomologarAbertura: false,
    podeLiberarCustodia: false
  },
  st_pwa_simulated_offline: {
    key: 'st_pwa_simulated_offline',
    classe: 'FILA_OFFLINE',
    fonteOficial: 'Sinalizador local de modo offline',
    podeCertificarSaldo: false,
    podeHomologarAbertura: false,
    podeLiberarCustodia: false
  },
  st_current_user: {
    key: 'st_current_user',
    classe: 'SESSAO_E_UI',
    fonteOficial: 'Supabase Auth + public.usuarios',
    podeCertificarSaldo: false,
    podeHomologarAbertura: false,
    podeLiberarCustodia: false
  },
  st_current_filial: {
    key: 'st_current_filial',
    classe: 'SESSAO_E_UI',
    fonteOficial: 'Preferência de UI vinculada ao usuário',
    podeCertificarSaldo: false,
    podeHomologarAbertura: false,
    podeLiberarCustodia: false
  },
  st_active_tab: {
    key: 'st_active_tab',
    classe: 'SESSAO_E_UI',
    fonteOficial: 'Preferência de UI',
    podeCertificarSaldo: false,
    podeHomologarAbertura: false,
    podeLiberarCustodia: false
  },
  st_theme: {
    key: 'st_theme',
    classe: 'SESSAO_E_UI',
    fonteOficial: 'Preferência de UI',
    podeCertificarSaldo: false,
    podeHomologarAbertura: false,
    podeLiberarCustodia: false
  },
  st_dizimistas: {
    key: 'st_dizimistas',
    classe: 'CADASTRO_LOCAL',
    fonteOficial: 'Supabase public.dizimistas / cache local',
    podeCertificarSaldo: false,
    podeHomologarAbertura: false,
    podeLiberarCustodia: false
  },
  st_patrimonios: {
    key: 'st_patrimonios',
    classe: 'CADASTRO_LOCAL',
    fonteOficial: 'Supabase public.patrimonios / cache local',
    podeCertificarSaldo: false,
    podeHomologarAbertura: false,
    podeLiberarCustodia: false
  },
  st_contas_pagar: {
    key: 'st_contas_pagar',
    classe: 'CADASTRO_LOCAL',
    fonteOficial: 'Supabase public.contas_pagar / cache local',
    podeCertificarSaldo: false,
    podeHomologarAbertura: false,
    podeLiberarCustodia: false
  },
  st_orcamentos_anual: {
    key: 'st_orcamentos_anual',
    classe: 'CADASTRO_LOCAL',
    fonteOficial: 'Supabase public.orcamentos_anual / cache local',
    podeCertificarSaldo: false,
    podeHomologarAbertura: false,
    podeLiberarCustodia: false
  },
  st_auditoria_logs: {
    key: 'st_auditoria_logs',
    classe: 'CADASTRO_LOCAL',
    fonteOficial: 'Supabase public.auditoria_logs + data/auditoria_logs.json',
    podeCertificarSaldo: false,
    podeHomologarAbertura: false,
    podeLiberarCustodia: false
  },
  st_filiais: {
    key: 'st_filiais',
    classe: 'CADASTRO_LOCAL',
    fonteOficial: 'Supabase public.igrejas / catálogo institucional',
    podeCertificarSaldo: false,
    podeHomologarAbertura: false,
    podeLiberarCustodia: false
  }
};

export interface CacheMetadata {
  syncedAt: string;
  ssotHash?: string;
  source: 'SSOT' | 'LOCAL';
}

export interface CacheEnvelope<T> {
  data: T;
  meta: CacheMetadata;
}

export function writeCacheWithMeta<T>(key: string, data: T, meta: CacheMetadata): void {
  setStoredStrict<CacheEnvelope<T>>(`${key}__meta`, { data, meta });
}

export function readCacheWithMeta<T>(
  key: string,
  validator?: (val: unknown) => val is T
): SafeStorageReadResult<CacheEnvelope<T>> {
  const envelopeValidator = (val: unknown): val is CacheEnvelope<T> => {
    if (!val || typeof val !== 'object') return false;
    const obj = val as Record<string, unknown>;
    if (!obj.meta || typeof obj.meta !== 'object') return false;
    const meta = obj.meta as Record<string, unknown>;
    if (typeof meta.syncedAt !== 'string') return false;
    if (validator && !validator(obj.data)) return false;
    return true;
  };
  return readSafeStorage<CacheEnvelope<T>>(`${key}__meta`, envelopeValidator);
}

export function isCacheStale(meta: CacheMetadata | null | undefined, maxAgeMs: number, nowMs = Date.now()): boolean {
  if (!meta || !meta.syncedAt) return true;
  const parsed = Date.parse(meta.syncedAt);
  if (!Number.isFinite(parsed)) return true;
  return nowMs - parsed > maxAgeMs;
}

/**
 * Regra explícita de fronteira Cache x SSOT:
 * - Lista vazia armazenada localmente NÃO certifica saldo zero.
 * - Dados locais NÃO homologam abertura, NÃO liberam custódia e NÃO substituem SSOT indisponível.
 */
export function assertDadosLocaisNaoSubstituemSSOT(params: {
  key: string;
  cacheStatus: 'FOUND' | 'MISSING' | 'ERROR';
  itemCount?: number;
  ssotDisponivel: boolean;
  operacao: 'CERTIFICAR_SALDO' | 'HOMOLOGAR_ABERTURA' | 'LIBERAR_CUSTODIA' | 'CONSULTAR_SSOT';
  stale?: boolean;
}): { permitido: true } {
  const { key, cacheStatus, itemCount = 0, ssotDisponivel, operacao, stale = false } = params;

  if (cacheStatus === 'ERROR') {
    throw new Error(
      `[SAFE_STORAGE_INTEGRITY_ERROR] Cache local "${key}" corrompido ou ilegível na operação ${operacao}. Bloqueio fail-closed ativado.`
    );
  }
  if (!ssotDisponivel) {
    throw new Error(
      `[SSOT_REQUIRED_CACHE_BLOCKED] Fonte oficial (SSOT) indisponível para "${key}" durante ${operacao}. Dados locais ou cache não substituem a fonte oficial.`
    );
  }
  if (stale) {
    throw new Error(
      `[CACHE_DESATUALIZADO_BLOQUEADO] Cache local de "${key}" está desatualizado para ${operacao}. Ressincronização com SSOT obrigatória.`
    );
  }
  if (cacheStatus === 'MISSING' || itemCount === 0) {
    throw new Error(
      `[CACHE_VAZIO_NAO_CERTIFICA] Chave "${key}" ausente ou vazia ([]) não certifica saldo zero nem autoriza ${operacao}. Exige confirmação explícita da fonte oficial.`
    );
  }
  return { permitido: true };
}

