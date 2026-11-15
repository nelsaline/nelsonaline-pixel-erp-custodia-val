import React, { useState, useEffect } from 'react';
import { User } from '../../types';
import { Permission, can } from '../../lib/permissions';
import { databaseService } from '../../lib/databaseService';
import { ShieldAlert, Lock, Eye, EyeOff, X, CheckCircle2, AlertTriangle } from 'lucide-react';

export interface SensitiveActionDetails {
  operacao?: string;
  beforeData?: any;
  afterData?: any;
  congregracao?: string;
  congregacao?: string;
  [key: string]: any;
}

interface SensitiveActionDialogProps {
  isOpen: boolean;
  onClose: () => void;
  permission?: Permission;
  title: string;
  description: string;
  targetFilialId?: string;
  currentUser: User | null;
  actionDetails?: SensitiveActionDetails;
  onConfirm: (password?: string, motivo?: string) => void | Promise<void>;
}

export default function SensitiveActionDialog({
  isOpen,
  onClose,
  permission,
  title,
  description,
  currentUser,
  actionDetails,
  onConfirm
}: SensitiveActionDialogProps) {
  const [password, setPassword] = useState('');
  const [motivo, setMotivo] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setPassword('');
      setMotivo('');
      setError(null);
      setLoading(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const hasPermission = !permission || (currentUser ? can(currentUser, permission) : false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      setError('Sessão autenticada não encontrada.');
      return;
    }
    if (!hasPermission) {
      setError('Seu perfil não possui alçada autorizada para esta operação sensível.');
      return;
    }
    if (!password.trim()) {
      setError('Digite sua senha institucional para confirmar a assinatura desta ação.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const authRes = await databaseService.authenticateUser(currentUser.email, password.trim());
      if (authRes.status !== 'success' && authRes.status !== '2fa_required') {
        throw new Error('Falha na verificação de identidade.');
      }
      await onConfirm(password.trim(), motivo.trim() || undefined);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Senha incorreta ou autorização negada pelo servidor.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 animate-fadeIn">
      <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="px-6 py-4 bg-gradient-to-r from-slate-900 to-slate-800 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShieldAlert className="h-5 w-5 text-amber-400 shrink-0" />
            <h3 className="text-sm font-black tracking-tight">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded-lg transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {description}
          </p>

          {actionDetails && (
            <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-2xl p-3 space-y-1.5 text-[11px]">
              {actionDetails.operacao && (
                <div className="font-bold text-slate-800 dark:text-slate-100">
                  Operação: <span className="font-semibold text-amber-600 dark:text-amber-400">{actionDetails.operacao}</span>
                </div>
              )}
              {(actionDetails.congregacao || actionDetails.congregracao) && (
                <div className="text-slate-500 dark:text-slate-400">
                  Unidade: <strong className="text-slate-700 dark:text-slate-200">{actionDetails.congregacao || actionDetails.congregracao}</strong>
                </div>
              )}
            </div>
          )}

          {!hasPermission && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              Alçada insuficiente para confirmar esta operação.
            </div>
          )}

          <div>
            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
              Senha do Operador ({currentUser?.name || 'Usuário'}) *
            </label>
            <div className="relative">
              <Lock className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="Digite sua senha de acesso"
                className="w-full pl-9 pr-10 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-amber-500 text-slate-900 dark:text-white"
                autoFocus
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword(v => !v)}
                className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
              Justificativa / Observação (Opcional)
            </label>
            <input
              type="text"
              value={motivo}
              onChange={e => setMotivo(e.target.value)}
              placeholder="Registro complementar para trilha de auditoria"
              className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-amber-500 text-slate-900 dark:text-white"
            />
          </div>

          {error && (
            <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-xs font-medium">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading || !hasPermission}
              className="px-4 py-2 text-xs font-black text-white bg-amber-600 hover:bg-amber-700 disabled:opacity-50 rounded-xl shadow-sm flex items-center gap-1.5 transition-colors"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              {loading ? 'Autenticando...' : 'Autorizar Ação'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
