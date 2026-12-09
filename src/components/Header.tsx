import React, { useState, useEffect } from 'react';
import { User, Filial } from '../types';
import { listUsers, listFiliais, initialDirigentesFiliais } from '../mockData';
import {
  Sun,
  Moon,
  Bell,
  Building2,
  ShieldAlert,
  LogOut,
  WifiOff,
  RefreshCw,
  Paperclip,
  ArrowUpRight,
} from 'lucide-react';
import { CONFIG_INSTITUCIONAL, getLogoUrl } from '../config/institucional';
import { syncService, SyncStatus } from '../services/SyncService';
import { getFormattedRoleTitle, inferGenderByName } from '../utils/roleUtils';
import { readSafeStorage } from '../utils/safeStorage';

interface HeaderProps {
  currentUser: User;
  onUserChange: (user: User) => void;
  currentFilial: Filial;
  onFilialChange: (filialId: string) => void;
  filiais?: Filial[];
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  pendingBillsCount: number;
  pendingReportsCount: number;
  pendingReceiptsCount?: number;
  pendingTransferenciasCount?: number;
  onLogout?: () => void;
  isSimulatedOffline?: boolean;
  setIsSimulatedOffline?: (offline: boolean) => void;
  isEffectiveOffline?: boolean;
  onNavigateTab?: (tab: string) => void;
  onOpenComprovantes?: () => void;
  onOpenTransferencias?: () => void;
  portalMode?: 'admin' | 'filial' | 'producao';
}

export default function Header({
  currentUser,
  onUserChange,
  currentFilial,
  onFilialChange,
  filiais = listFiliais,
  theme,
  toggleTheme,
  pendingBillsCount,
  pendingReportsCount,
  pendingReceiptsCount = 0,
  pendingTransferenciasCount = 0,
  onLogout,
  isSimulatedOffline = false,
  setIsSimulatedOffline,
  onNavigateTab,
  onOpenComprovantes,
  onOpenTransferencias,
  portalMode = 'admin',
}: HeaderProps) {
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(() => syncService.getStatus());
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);

  useEffect(() => {
    const unsubscribe = syncService.subscribe((status) => {
      setSyncStatus(status);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (!target.closest('#bell-container')) {
        setIsNotificationsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const handleUserSelect = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const selected = listUsers.find((u) => u.id === e.target.value);
    if (selected) {
      onUserChange(selected);
    }
  };

  const canSwitchFilial =
    (currentUser.role === 'ADMIN' ||
      currentUser.role === 'PASTOR' ||
      currentUser.role === 'TESOUREIRO' ||
      currentUser.role === 'SEGUNDO_TESOUREIRO') &&
    currentUser.filialId === 'SEDE';

  const canToggleTestMode =
    currentUser.role === 'ADMIN' ||
    currentUser.role === 'PASTOR' ||
    ((currentUser.role === 'TESOUREIRO' || currentUser.role === 'SEGUNDO_TESOUREIRO') &&
      currentUser.filialId === 'SEDE') ||
    Boolean((import.meta as any).env?.DEV);

  const formatFilialShortName = (name: string) => {
    const parts = name.split(' - ');
    return parts.length > 1 && parts[0] === 'AD Brás' ? parts[1] : parts[0];
  };

  return (
    <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 md:px-6 py-3 md:py-4 shadow-sm transition-colors duration-200">
      {/* App Branding */}
      <div className="flex items-center gap-2 md:gap-3 min-w-0">
        <img
          src={getLogoUrl()}
          alt={`Logo ${CONFIG_INSTITUCIONAL.nomeFantasia}`}
          className="h-8 w-8 md:h-10 md:w-10 rounded-xl shadow border border-slate-200 dark:border-slate-800 object-contain shrink-0"
          id="header-logo-image"
          referrerPolicy="no-referrer"
        />
        <div className="min-w-0">
          <h1 className="text-sm md:text-lg font-extrabold tracking-tight text-slate-900 dark:text-slate-100 flex items-center gap-1.5 flex-wrap leading-none">
            <span className="truncate">{CONFIG_INSTITUCIONAL.nomeFantasia}</span>
            {portalMode === 'filial' || (currentUser.filialId !== 'SEDE' && portalMode !== 'producao') ? (
              <span className="hidden sm:inline-flex items-center gap-1 rounded-md bg-emerald-50 dark:bg-emerald-950/40 px-1.5 py-0.5 text-[8px] md:text-[9px] font-black text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800 uppercase tracking-wide">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                PORTAL DAS CONGREGAÇÕES ({CONFIG_INSTITUCIONAL.erpVersionLabel})
              </span>
            ) : portalMode === 'producao' ? (
              <span className="hidden sm:inline-flex items-center gap-1 rounded-md bg-purple-50 dark:bg-purple-950/40 px-1.5 py-0.5 text-[8px] md:text-[9px] font-black text-purple-700 dark:text-purple-400 border border-purple-200 dark:border-purple-800 uppercase tracking-wide">
                <span className="h-1.5 w-1.5 rounded-full bg-purple-500 animate-pulse" />
                PORTAL DA PRODUÇÃO ({CONFIG_INSTITUCIONAL.erpVersionLabel})
              </span>
            ) : (
              <span className="hidden sm:inline-flex items-center gap-1 rounded-md bg-blue-50 dark:bg-blue-950/40 px-1.5 py-0.5 text-[8px] md:text-[9px] font-black text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-800 uppercase tracking-wide">
                <span className="h-1.5 w-1.5 rounded-full bg-blue-500 animate-pulse" />
                PORTAL ADMINISTRATIVO DA SEDE ({CONFIG_INSTITUCIONAL.erpVersionLabel})
              </span>
            )}
          </h1>
          <p className="text-[9px] md:text-xs text-slate-500 dark:text-slate-400 truncate max-w-[120px] xs:max-w-none mt-0.5">
            {portalMode === 'filial' || currentUser.filialId !== 'SEDE'
              ? 'Homologação Operacional — Congregações'
              : portalMode === 'producao'
                ? 'Ambiente Oficial de Produção'
                : 'Homologação Técnica — Sede & TI'}
          </p>
        </div>
      </div>

      {/* Header Controls */}
      <div className="flex items-center gap-2 md:gap-4">
        {/* Sync Feedback Toast */}
        {syncStatus.syncFeedback && (
          <div
            className={`hidden lg:flex items-center gap-2 px-3 py-1 rounded-xl text-[10px] font-bold border animate-fade-in ${
              syncStatus.syncFeedback.type === 'success'
                ? 'bg-emerald-100 dark:bg-emerald-950/80 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                : syncStatus.syncFeedback.type === 'error'
                  ? 'bg-red-100 dark:bg-red-950/80 border-red-300 dark:border-red-800 text-red-800 dark:text-red-200'
                  : 'bg-blue-100 dark:bg-blue-950/80 border-blue-300 dark:border-blue-800 text-blue-800 dark:text-blue-200'
            }`}
          >
            <span className="truncate max-w-[280px]">{syncStatus.syncFeedback.message}</span>
            <button
              onClick={() => syncService.clearSyncFeedback()}
              className="font-extrabold hover:opacity-75 cursor-pointer ml-1"
            >
              ✕
            </button>
          </div>
        )}

        {/* Dynamic Tri-State Database & Local Mode Sync Status Indicator (Desktop & Tablet) */}
        <div
          className={`hidden md:flex items-center gap-2.5 rounded-2xl px-3.5 py-1.5 border transition-all duration-300 ${
            syncStatus.state === 'ONLINE'
              ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/40 text-emerald-800 dark:text-emerald-300'
              : syncStatus.state === 'CONTINGENCY_TEST'
                ? 'bg-amber-50/80 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300'
                : 'bg-red-50/80 dark:bg-red-950/30 border-red-300 dark:border-red-800 text-red-800 dark:text-red-300 animate-pulse'
          }`}
          id="header-connectivity-status-widget"
        >
          {syncStatus.state === 'ONLINE' && (
            <div className="relative flex h-2.5 w-2.5 shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
            </div>
          )}
          {syncStatus.state === 'CONTINGENCY_TEST' && (
            <div className="relative flex h-2.5 w-2.5 shrink-0">
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-amber-500"></span>
            </div>
          )}
          {syncStatus.state === 'OFFLINE_REAL' && (
            <div className="relative flex h-2.5 w-2.5 shrink-0">
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-red-500"></span>
            </div>
          )}

          <div className="flex flex-col text-left leading-tight">
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-extrabold flex items-center gap-1">
                {syncStatus.state === 'ONLINE' && '🟢 Conectado à Sede'}
                {syncStatus.state === 'CONTINGENCY_TEST' && '🟠 Funcionando Localmente (Modo Teste)'}
                {syncStatus.state === 'OFFLINE_REAL' && '🔴 Sem Conexão com a Internet'}
              </span>

              {syncStatus.pendingQueueCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[8px] bg-amber-200 dark:bg-amber-900 text-amber-900 dark:text-amber-200 font-black">
                  🟠 {syncStatus.pendingQueueCount} aguardando
                </span>
              )}
            </div>

            <span className="text-[9px] text-slate-500 dark:text-slate-400 flex items-center gap-2 mt-0.5">
              <span>
                Última sync bem-sucedida:{' '}
                <strong className="font-bold text-slate-700 dark:text-slate-200">
                  {syncStatus.formattedLastSuccessfulSync}
                </strong>
              </span>
              <span className="opacity-40">•</span>
              <span>
                {syncStatus.state === 'ONLINE' ? 'Origem: Dados Sincronizados' : 'Origem: Visualizando Dados Locais'}
              </span>
            </span>
          </div>

          {syncStatus.state === 'ONLINE' && (
            <button
              onClick={() => syncService.triggerSync(currentUser, currentFilial.id)}
              disabled={syncStatus.isSyncing}
              className={`px-2 py-1 rounded-xl text-[9px] font-extrabold flex items-center gap-1 transition cursor-pointer ${
                syncStatus.isSyncing
                  ? 'bg-emerald-200 dark:bg-emerald-900 text-emerald-800 opacity-80 cursor-wait'
                  : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs'
              }`}
              title="Forçar Sincronização Imediata com a Sede"
            >
              <RefreshCw className={`h-3 w-3 ${syncStatus.isSyncing ? 'animate-spin' : ''}`} />
              <span>{syncStatus.isSyncing ? 'Sincronizando...' : 'Sincronizar Agora'}</span>
            </button>
          )}

          {canToggleTestMode && setIsSimulatedOffline && (
            <button
              onClick={() => {
                const target = !syncStatus.isSimulatedOffline;
                syncService.setSimulatedOffline(target, currentUser, currentFilial.id);
                setIsSimulatedOffline(target);
              }}
              className="ml-1 px-1.5 py-0.5 rounded-lg text-[8px] font-extrabold bg-slate-200/80 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition cursor-pointer"
              title="Apenas para Suporte/Administração: Alternar Modo Local de Teste"
            >
              {syncStatus.isSimulatedOffline ? 'Sair do Teste' : 'Testar Modo Local'}
            </button>
          )}
        </div>

        {/* Mobile Contingency Status Badge */}
        <div
          className={`flex md:hidden items-center gap-1 px-2 py-1 rounded-xl border text-[9px] font-extrabold transition-all ${
            syncStatus.state === 'ONLINE'
              ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/40 text-emerald-700 dark:text-emerald-400'
              : syncStatus.state === 'CONTINGENCY_TEST'
                ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800/60 text-amber-700 dark:text-amber-300'
                : 'bg-red-50 dark:bg-red-950/40 border-red-300 dark:border-red-800/60 text-red-700 dark:text-red-300 animate-pulse'
          }`}
          id="header-mobile-contingency-badge"
          title={
            syncStatus.state === 'ONLINE'
              ? 'Conectado'
              : syncStatus.state === 'CONTINGENCY_TEST'
                ? 'Modo de Teste Simulado'
                : 'Sem Conexão Física'
          }
        >
          {syncStatus.state === 'ONLINE' && (
            <>
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
              <span>Online</span>
            </>
          )}
          {syncStatus.state === 'CONTINGENCY_TEST' && (
            <>
              <span className="h-1.5 w-1.5 rounded-full bg-amber-500 shrink-0" />
              <span>Funcionando Localmente</span>
            </>
          )}
          {syncStatus.state === 'OFFLINE_REAL' && (
            <>
              <WifiOff className="h-3 w-3 text-red-600 dark:text-red-400 shrink-0" />
              <span>Funcionando Localmente</span>
            </>
          )}
          {syncStatus.pendingQueueCount > 0 && (
            <span className="ml-0.5 px-1 bg-indigo-600 text-white rounded-full text-[8px]">
              {syncStatus.pendingQueueCount}
            </span>
          )}
        </div>

        {/* Quick Simulator Panel (Restricted to DEV environment only) */}
        {(import.meta as any).env?.DEV && currentUser.role === 'ADMIN' && currentUser.filialId === 'SEDE' && (
          <div className="hidden lg:flex items-center gap-2 rounded-xl bg-slate-50 dark:bg-slate-950 px-3 py-1.5 border border-slate-200 dark:border-slate-800">
            <div className="flex flex-col text-right">
              <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                Simulador de Perfil
              </span>
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Mudar Perfil de Teste:
              </span>
            </div>
            <select
              id="role-simulator-select"
              value={currentUser.id}
              onChange={handleUserSelect}
              className="rounded-lg bg-white dark:bg-slate-900 px-2.5 py-1 text-xs font-semibold text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              {listUsers.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} (
                  {u.role === 'ADMIN'
                    ? 'Admin Geral (Sede)'
                    : u.role === 'PASTOR'
                      ? getFormattedRoleTitle('PASTOR_PRESIDENTE', inferGenderByName(u.name))
                      : u.role === 'TESOUREIRO' && u.filialId === 'SEDE'
                        ? getFormattedRoleTitle('TESOUREIRO_SEDE', inferGenderByName(u.name))
                        : u.role === 'DIRIGENTE_LOCAL'
                          ? getFormattedRoleTitle('DIRIGENTE_CONGREGACAO', inferGenderByName(u.name))
                          : getFormattedRoleTitle('TESOUREIRO_CONGREGACAO', inferGenderByName(u.name))}
                  )
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Current Active Context Indicator */}
        <div className="flex items-center gap-1 md:gap-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/20 px-2 md:px-3.5 py-1 md:py-1.5 border border-indigo-100 dark:border-indigo-900/30">
          <div className="h-2 w-2 rounded-full bg-indigo-500 animate-pulse shrink-0" />
          <div className="flex flex-col min-w-0 text-left">
            <span className="text-[8px] md:text-[10px] font-medium text-indigo-600 dark:text-indigo-400 uppercase tracking-wider truncate">
              {canSwitchFilial ? 'Visualizando' : 'Unidade'}
            </span>

            {canSwitchFilial ? (
              <select
                id="filial-select"
                value={currentFilial.id}
                onChange={(e) => onFilialChange(e.target.value)}
                className="bg-transparent text-[10px] md:text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none cursor-pointer border-none p-0 pr-4 md:pr-6 max-w-[100px] sm:max-w-none truncate"
              >
                <option value="SEDE">Sede Central (Consolidado)</option>
                {filiais
                  .filter((f) => {
                    if ((currentUser.role as string) === 'DIRIGENTE_LOCAL') {
                      const savedDF = readSafeStorage<any[]>('st_dirigentes_filiais', Array.isArray);
                      if (savedDF.status === 'FOUND') {
                        return savedDF.data.some(
                          (df: any) => df.userId === currentUser.id && df.filialId === f.id && df.ativo
                        );
                      }
                      return (
                        f.id === currentUser.filialId ||
                        initialDirigentesFiliais[f.id] === currentUser.name
                      );
                    }
                    return f.id !== 'SEDE';
                  })
                  .map((f) => (
                    <option key={f.id} value={f.id}>
                      {formatFilialShortName(f.name)}
                    </option>
                  ))}
              </select>
            ) : (
              <span className="text-[10px] md:text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1 truncate max-w-[100px] sm:max-w-none">
                <Building2 className="h-3 md:h-3.5 w-3 md:w-3.5 text-slate-400 shrink-0" />
                {formatFilialShortName(currentFilial.name)}
              </span>
            )}
          </div>
        </div>

        {/* Notification badge / Quick Alerter */}
        {(() => {
          const totalAlerts =
            pendingBillsCount + pendingReportsCount + pendingReceiptsCount + pendingTransferenciasCount;
          return (
            <div
              id="bell-container"
              className="relative group cursor-pointer"
              title={`${totalAlerts} alertas ou pendências`}
            >
              <button
                id="bell-notifications-btn"
                onClick={() => setIsNotificationsOpen(!isNotificationsOpen)}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 text-slate-600 dark:text-slate-300 transition-all duration-200 cursor-pointer"
              >
                <Bell className="h-5 w-5" />
                {totalAlerts > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white shadow-xs">
                    {totalAlerts}
                  </span>
                )}
              </button>

              {/* Popover notifications */}
              <div
                className={`fixed md:absolute left-4 right-4 md:left-auto md:right-0 top-[68px] md:top-auto md:mt-2 w-auto md:w-80 max-w-[calc(100vw-2rem)] md:max-w-none rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xl transition-all duration-300 z-50 ${
                  isNotificationsOpen ? 'block' : 'hidden md:group-hover:block'
                }`}
              >
                <h4 className="text-sm font-semibold text-slate-800 dark:text-slate-100 border-b pb-2 mb-2 dark:border-slate-800 flex items-center justify-between">
                  <span>Alertas do Sistema</span>
                  <span className="text-[10px] bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-full text-slate-500 font-bold">
                    {totalAlerts} pendência(s)
                  </span>
                </h4>
                <div className="space-y-2.5 max-h-[380px] overflow-y-auto">
                  {pendingTransferenciasCount > 0 && (
                    <div
                      onClick={() => {
                        if (onOpenTransferencias) {
                          onOpenTransferencias();
                        } else if (onNavigateTab) {
                          onNavigateTab('tesouraria-facil');
                        }
                        setIsNotificationsOpen(false);
                      }}
                      className="flex gap-2.5 p-2 rounded-xl bg-amber-500/10 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800/60 hover:bg-amber-100/70 dark:hover:bg-amber-900/60 cursor-pointer transition-colors"
                    >
                      <div className="mt-0.5 p-1 rounded-lg bg-amber-200 dark:bg-amber-900/70 text-amber-800 dark:text-amber-300 h-fit shrink-0">
                        <ArrowUpRight className="h-4 w-4" />
                      </div>
                      <div>
                        <p className="text-xs font-black text-amber-900 dark:text-amber-200">
                          🔔 Solicitação de Transferência
                        </p>
                        <p className="text-[11px] text-amber-800 dark:text-amber-300 leading-snug">
                          Existem {pendingTransferenciasCount} solicitação(ões) de transferência pendentes. Clique para conferir.
                        </p>
                      </div>
                    </div>
                  )}

                  {pendingReceiptsCount > 0 && (
                    <div
                      onClick={() => {
                        if (onOpenComprovantes) {
                          onOpenComprovantes();
                        } else if (onNavigateTab) {
                          onNavigateTab('despesas');
                        }
                        setIsNotificationsOpen(false);
                      }}
                      className="flex gap-2.5 p-2 rounded-xl bg-rose-500/10 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800/60 hover:bg-rose-100/70 dark:hover:bg-rose-900/60 cursor-pointer transition-colors"
                    >
                      <div className="mt-0.5 p-1 rounded-lg bg-rose-200 dark:bg-rose-900/70 text-rose-800 dark:text-rose-300 h-fit shrink-0">
                        <Paperclip className="h-4 w-4" />
                      </div>
                      <div>
                        <p className="text-xs font-black text-rose-900 dark:text-rose-200">
                          📎 Recibos Pendentes
                        </p>
                        <p className="text-[11px] text-rose-800 dark:text-rose-300 leading-snug">
                          Existem {pendingReceiptsCount} despesa(s) sem comprovante. Clique para anexar fotos ou recibos.
                        </p>
                      </div>
                    </div>
                  )}

                  {pendingBillsCount > 0 && (
                    <div
                      onClick={() => {
                        if (onNavigateTab) onNavigateTab('contas-pagar');
                        setIsNotificationsOpen(false);
                      }}
                      className="flex gap-2.5 p-1.5 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/80 cursor-pointer transition-colors"
                    >
                      <div className="mt-0.5 p-1 rounded-lg bg-orange-100 dark:bg-orange-950/40 text-orange-600 dark:text-orange-400 h-fit shrink-0">
                        <ShieldAlert className="h-4 w-4" />
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                          Contas a Vencer
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Existem {pendingBillsCount} contas a pagar vencidas ou vencendo em breve.
                        </p>
                      </div>
                    </div>
                  )}

                  {pendingReportsCount > 0 && (
                    <div
                      onClick={() => {
                        if (onNavigateTab) onNavigateTab('prestacoes');
                        setIsNotificationsOpen(false);
                      }}
                      className="flex gap-2.5 p-1.5 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/80 cursor-pointer transition-colors"
                    >
                      <div className="mt-0.5 p-1 rounded-lg bg-blue-100 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 h-fit shrink-0">
                        <Building2 className="h-4 w-4" />
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                          Prestações de Conta
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {currentUser.role === 'ADMIN' ||
                          currentUser.role === 'PASTOR' ||
                          ((currentUser.role === 'TESOUREIRO' || currentUser.role === 'SEGUNDO_TESOUREIRO') &&
                            currentUser.filialId === 'SEDE')
                            ? `${pendingReportsCount} prestação(ões) de contas de filiais aguardam sua análise.`
                            : `${pendingReportsCount} prestação(ões) de conta pendentes de envio ou ajuste.`}
                        </p>
                      </div>
                    </div>
                  )}

                  {totalAlerts === 0 && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 py-2 text-center">
                      Nenhum alerta ou pendência crítica no momento.
                    </p>
                  )}
                </div>
              </div>
            </div>
          );
        })()}

        {/* Theme Toggle Button */}
        <button
          id="theme-toggle-btn"
          onClick={toggleTheme}
          className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 text-slate-600 dark:text-slate-300 transition-all duration-200 cursor-pointer"
          aria-label="Toggle Theme"
        >
          {theme === 'light' ? <Moon className="h-5 w-5" /> : <Sun className="h-5 w-5" />}
        </button>

        {onLogout && (
          <button
            id="auth-logout-btn"
            onClick={onLogout}
            className="flex h-10 px-3.5 items-center justify-center gap-2 rounded-xl border border-red-200 dark:border-red-900/40 bg-red-50 dark:bg-red-950/25 text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-950/45 transition-all duration-200 text-xs font-bold shadow-sm cursor-pointer"
            title="Sair do Sistema"
          >
            <LogOut className="h-4 w-4" />
            <span className="hidden sm:inline">Sair</span>
          </button>
        )}
      </div>
    </header>
  );
}
