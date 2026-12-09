import { AssinaturaDigitalInstitucional, User } from '../types';
import { databaseService } from '../lib/databaseService';
import { enforcePermission, Permission, PermissionKey } from '../lib/permissions';

export interface SensitiveActionDetails {
  operacao: string;
  beforeData?: Record<string, unknown>;
  afterData?: Record<string, unknown>;
  congregracao?: string;
}

export function createAssinaturaDigital(
  user: User,
  filialId?: string
): AssinaturaDigitalInstitucional {
  const agora = new Date().toISOString();
  const seed = `${user.id}|${user.name}|${user.role}|${filialId || user.filialId}|${agora}`;
  let hash = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    hash = Math.imul(hash ^ seed.charCodeAt(i), 0x01000193);
  }
  return {
    usuarioId: user.id,
    nome: user.name,
    cargo: user.role,
    role: user.role,
    dataHora: agora,
    hash: `SIG-${(hash >>> 0).toString(16).toUpperCase().padStart(8, '0')}`
  };
}

export const securityService = {
  async executeSensitiveAction(
    user: User | null | undefined,
    permission: Permission | PermissionKey,
    details: SensitiveActionDetails,
    justificativa: string,
    action: () => Promise<void> | void,
    targetFilialId?: string
  ): Promise<void> {
    if (!user) {
      throw new Error('Sessão não autenticada para execução de operação sensível.');
    }
    enforcePermission(user, permission, targetFilialId);
    await action();
    await databaseService.addAuditoriaLog({
      usuario: user.name,
      role: user.role,
      data: new Date().toISOString().split('T')[0],
      hora: new Date().toLocaleTimeString('pt-BR'),
      ip: '127.0.0.1',
      filial_id: targetFilialId || user.filialId,
      acao: `[OPERAÇÃO SENSÍVEL] ${details.operacao}${justificativa ? ` | Motivo: ${justificativa}` : ''}`
    });
  }
};
