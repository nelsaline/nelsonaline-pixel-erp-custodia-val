import { User } from '../types';
import { getAllowedTabs } from './permissions';
import type { TabId } from '../components/Sidebar';

export function shouldForceAdminPortal(user: User | null | undefined): boolean {
  if (!user) return false;
  return user.role === 'ADMIN' || user.role === 'ADMIN_TI' || user.role === 'ADMIN_GERAL';
}

export function getRoleFallbackTab(user: User | null | undefined): TabId | 'login' {
  if (!user) return 'login';
  if (shouldForceAdminPortal(user)) return 'usuarios';
  if (user.filialId === 'SEDE') return 'dashboard';
  return 'tesouraria-facil';
}

export function getPostLoginTab(user: User | null | undefined): TabId | 'login' {
  if (!user) return 'login';
  if (shouldForceAdminPortal(user)) return 'usuarios';
  const allowed = getAllowedTabs(user);
  const preferred: TabId = user.filialId === 'SEDE' ? 'dashboard' : 'tesouraria-facil';
  if (allowed.includes(preferred)) return preferred;
  return (allowed[0] as TabId) || getRoleFallbackTab(user);
}
