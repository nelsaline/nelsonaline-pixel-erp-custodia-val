import { rawStorageGet, rawStorageRemove } from './safeStorage';

export function sanitizeLocalUsersStorage(): void {
  // Limpeza de contingência de cache local obsoleto (via safeStorage)
  if (typeof window === 'undefined') return;
  const rawRes = rawStorageGet('st_current_user');
  if (rawRes.ok === false) {
    rawStorageRemove('st_current_user');
    return;
  }
  if (rawRes.value) {
    try {
      const u = JSON.parse(rawRes.value);
      if (u && !u.email) {
        rawStorageRemove('st_current_user');
      }
    } catch {
      rawStorageRemove('st_current_user');
    }
  }
}
