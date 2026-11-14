export function sanitizeLocalUsersStorage(): void {
  // Limpeza de contingência de cache local obsoleto
  if (typeof window === 'undefined') return;
  try {
    const raw = localStorage.getItem('st_current_user');
    if (raw) {
      const u = JSON.parse(raw);
      if (u && !u.email) {
        localStorage.removeItem('st_current_user');
      }
    }
  } catch {
    localStorage.removeItem('st_current_user');
  }
}
