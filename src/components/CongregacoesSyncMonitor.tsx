import React, { useState, useEffect } from 'react';
import { Filial } from '../types';
import { syncService } from '../services/SyncService';
import { listFiliais } from '../mockData';
import { RefreshCw, Wifi, CheckCircle2, Clock } from 'lucide-react';

interface CongregacoesSyncMonitorProps {
  filiais?: Filial[];
}

export default function CongregacoesSyncMonitor({ filiais }: CongregacoesSyncMonitorProps) {
  const [pendingCount, setPendingCount] = useState(syncService.getPendingQueueCount());
  const [syncing, setSyncing] = useState(false);
  const unidades = (filiais && filiais.length > 0 ? filiais : listFiliais).filter(f => f.ativa !== false);

  useEffect(() => {
    const id = setInterval(() => {
      setPendingCount(syncService.getPendingQueueCount());
    }, 3000);
    return () => clearInterval(id);
  }, []);

  const handleForceSync = async () => {
    setSyncing(true);
    try {
      await syncService.triggerSync();
      setPendingCount(syncService.getPendingQueueCount());
    } catch {
      // Erros de sincronização são reportados pelo status do SyncService
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600">
            <Wifi className="h-4 w-4" />
          </div>
          <div>
            <h4 className="text-xs font-black text-slate-900 dark:text-white">
              Monitor de Sincronização de Congregações ({unidades.length} unidades)
            </h4>
            <p className="text-[11px] text-slate-500">
              {pendingCount === 0
                ? 'Todas as operações locais estão sincronizadas com a SSOT.'
                : `${pendingCount} operação(ões) aguardando sincronização com a Sede.`}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleForceSync}
          disabled={syncing}
          className="px-3 py-1.5 text-xs font-bold bg-slate-900 dark:bg-slate-700 text-white rounded-xl flex items-center gap-1.5 hover:opacity-90 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
          Sincronizar Agora
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 text-[11px]">
        {unidades.map(u => (
          <div
            key={u.id}
            className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2"
          >
            <span className="font-semibold text-slate-700 dark:text-slate-200 truncate">{u.name}</span>
            {pendingCount === 0 ? (
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
            ) : (
              <Clock className="h-3.5 w-3.5 text-amber-500 shrink-0" />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
