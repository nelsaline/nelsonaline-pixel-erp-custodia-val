import React, { useState } from 'react';
import { User, Filial } from '../../types';
import { syncService } from '../../services/SyncService';
import { AlertTriangle, RefreshCw, LogOut, X } from 'lucide-react';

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
  currentFilial,
  onClose,
  onConfirmLogoutWithoutSync,
  onSuccessSyncAndLogout
}: PendingSyncLogoutModalProps) {
  const [syncing, setSyncing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSyncAndExit = async () => {
    setSyncing(true);
    setErrorMsg(null);
    try {
      await syncService.syncAll();
      if (syncService.getPendingQueueCount() === 0) {
        onSuccessSyncAndLogout();
      } else {
        setErrorMsg('Ainda restam itens pendentes de envio ao servidor oficial.');
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Falha ao sincronizar com a nuvem. Verifique sua conexão.');
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 animate-fadeIn">
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 text-amber-500">
            <div className="p-2.5 rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                Lançamentos Pendentes de Sincronização
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Unidade: {currentFilial?.name}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          Existem <strong className="text-amber-600 dark:text-amber-400">{pendingCount} lançamento(s)</strong> na fila local aguardando envio ao servidor SSOT da Sede. Recomendamos sincronizar antes de encerrar sua sessão.
        </p>

        {errorMsg && (
          <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-xs">
            {errorMsg}
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-2 pt-2">
          <button
            type="button"
            onClick={handleSyncAndExit}
            disabled={syncing}
            className="flex-1 py-2.5 px-3 text-xs font-black bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl flex items-center justify-center gap-1.5 transition-colors"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? 'Sincronizando...' : 'Sincronizar e Sair'}
          </button>
          <button
            type="button"
            onClick={onConfirmLogoutWithoutSync}
            disabled={syncing}
            className="flex-1 py-2.5 px-3 text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white rounded-xl flex items-center justify-center gap-1.5 transition-colors"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sair Assim Mesmo
          </button>
        </div>
      </div>
    </div>
  );
}
