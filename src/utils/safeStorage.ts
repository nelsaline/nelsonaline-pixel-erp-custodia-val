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
