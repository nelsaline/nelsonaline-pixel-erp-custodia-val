import { User } from '../types';

export const API_ENDPOINTS = {
  LOGIN: '/api/auth/login',
  VERIFY_2FA: '/api/auth/verify-2fa',
  HEALTH: '/api/health',
  CERTIFICADOS_ABERTURA: '/api/certificados/abertura',
  EXCECAO_REPASSE: '/api/repasse/excecao',
  USERS: '/api/users'
} as const;

export interface LoginResponse {
  status: 'success' | '2fa_required' | 'error';
  user?: User;
  token?: string;
  tempToken?: string;
  simulatedCode?: string;
  error?: string;
}

export async function checkBackendAvailability(): Promise<boolean> {
  if (typeof fetch !== 'function') return false;
  try {
    const res = await fetch(API_ENDPOINTS.HEALTH, { method: 'GET' });
    return res.ok;
  } catch {
    return false;
  }
}

export async function apiFetch<T = any>(
  url: string,
  options: RequestInit = {}
): Promise<{ ok: boolean; status: number; data: T | null; error?: string }> {
  try {
    const res = await fetch(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {})
      }
    });
    let data: any = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        data,
        error: data?.error || `Erro HTTP ${res.status}`
      };
    }
    return { ok: true, status: res.status, data };
  } catch (err: any) {
    return {
      ok: false,
      status: 0,
      data: null,
      error: err?.message || 'Falha de rede na comunicação com o servidor.'
    };
  }
}
