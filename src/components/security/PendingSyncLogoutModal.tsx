import React from 'react';
import { User, Filial } from '../../types';
import { AlertTriangle } from 'lucide-react';

interface PendingSyncLogoutModalProps {
  isOpen: boolean;
  pendingCount: number;
  currentUser: User;
  currentFilial: Filial;
  onClose: () => void;
  onConfirmLogoutWithoutSync: () => void;
  onSuccessSyncAndLogout: () => void;
}

export default function PendingSyncLogoutModal({
  isOpen,
  pendingCount,
  onClose,
  onConfirmLogoutWithoutSync,
  onSuccessSyncAndLogout
}: PendingSyncLogoutModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 max-w-sm w-full border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4">
        <div className="flex items-center gap-3 text-amber-500">
          <AlertTriangle className="h-6 w-6" />
          <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">Lançamentos Pendentes</h3>
        </div>
        <p className="text-xs text-slate-600 dark:text-slate-400">
          Existem {pendingCount} lançamento(s) offline aguardando sincronização com a Sede. Deseja sair mesmo assim?
        </p>
        <div className="flex gap-2 pt-2">
          <button onClick={onClose} className="flex-1 py-2 text-xs font-bold border border-slate-300 dark:border-slate-700 rounded-xl">Voltar</button>
          <button onClick={onConfirmLogoutWithoutSync} className="flex-1 py-2 text-xs font-bold bg-rose-600 text-white rounded-xl">Sair sem Sincronizar</button>
        </div>
      </div>
    </div>
  );
}
