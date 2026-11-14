import React, { useState } from 'react';
import { User, Filial } from '../types';
import { listUsers } from '../mockData';
import { 
  Building2, UserCheck, Moon, Sun, LogOut, Bell, Wifi, WifiOff, Shield, RefreshCw, X
} from 'lucide-react';

interface HeaderProps {
  currentUser: User;
  onUserChange: (user: User) => void;
  currentFilial: Filial;
  onFilialChange: (filialId: string) => void;
  filiais: Filial[];
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  pendingBillsCount: number;
  pendingReportsCount: number;
  pendingReceiptsCount: number;
  pendingTransferenciasCount: number;
  onLogout: () => void;
  isSimulatedOffline: boolean;
  setIsSimulatedOffline: (val: boolean) => void;
  isEffectiveOffline: boolean;
  onNavigateTab: (tab: string) => void;
  onOpenComprovantes: () => void;
  onOpenTransferencias: () => void;
  portalMode: string;
}

export default function Header({
  currentUser,
  onUserChange,
  currentFilial,
  onFilialChange,
  filiais,
  theme,
  toggleTheme,
  onLogout,
  isEffectiveOffline
}: HeaderProps) {
  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncTime, setLastSyncTime] = useState('07/11 às 20:47');
  const isSede = currentUser.filialId === 'SEDE' || currentUser.role === 'ADMIN';

  const handleConfirmLogout = () => {
    setIsLogoutModalOpen(false);
    onLogout();
  };

  const handleSyncNow = () => {
    setIsSyncing(true);
    setTimeout(() => {
      setIsSyncing(false);
      const now = new Date();
      setLastSyncTime(`${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')} às ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`);
    }, 800);
  };

  return (
    <>
      <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 sticky top-0 z-30 shadow-xs px-4 md:px-8 py-2.5">
        <div className="w-full max-w-[1600px] mx-auto flex items-center justify-between gap-4">
          
          {/* Brand Oficial com Badge PORTAL DAS CONGREGAÇÕES */}
          <div className="flex items-center gap-3">
            <img 
              src="/logo_adbras.png" 
              alt="AD Brás Paraíba Sede" 
              className="h-9 w-9 rounded-xl object-cover shadow-xs border border-amber-500/20"
            />
            <div>
              <div className="flex items-center gap-2">
                <span className="font-black text-slate-900 dark:text-white tracking-tight text-base">
                  AD Brás PB
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-extrabold text-[10px] uppercase tracking-wider flex items-center gap-1.5 border border-emerald-200 dark:border-emerald-800">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-600 animate-pulse" />
                  PORTAL DAS CONGREGAÇÕES (V1.4.5)
                </span>
              </div>
              <p className="text-[10px] text-slate-400 font-medium truncate max-w-[200px]">
                Homologação Operacional de Filiais
              </p>
            </div>
          </div>

          {/* Centro: Sincronização e Conexão à Sede */}
          <div className="hidden lg:flex items-center gap-2">
            <div className="flex items-center gap-2.5 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-700/80 rounded-full px-3 py-1 text-xs">
              <span className="flex items-center gap-1 font-bold text-emerald-600 dark:text-emerald-400">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                Conectado à Sede
              </span>
              <span className="text-slate-300 dark:text-slate-600">|</span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Última sync bem-sucedida: <strong>{lastSyncTime}</strong> • Origem: Dados Sincronizados
              </span>
              <button
                type="button"
                onClick={handleSyncNow}
                disabled={isSyncing}
                className="ml-1 px-3 py-1 rounded-full bg-[#009966] hover:bg-[#008855] text-white font-extrabold text-[11px] flex items-center gap-1 transition shadow-xs cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`h-3 w-3 ${isSyncing ? 'animate-spin' : ''}`} />
                {isSyncing ? 'Sincronizando...' : 'Sincronizar Agora'}
              </button>
            </div>
          </div>

          {/* Direita: Unidade, Notificação, Tema e Logout Oficial */}
          <div className="flex items-center gap-3">
            {/* Pill de Unidade Ativa */}
            <div className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 py-1.5 rounded-2xl flex flex-col justify-center text-right">
              <span className="text-[9px] font-black uppercase text-blue-600 dark:text-blue-400 tracking-wider">
                UNIDADE
              </span>
              <span className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1">
                <Building2 className="h-3 w-3 text-slate-500" />
                {currentFilial?.id === 'FILIAL_10' ? 'Nova República' : currentFilial?.name}
              </span>
            </div>

            {/* Sessão Autenticada Atual (Sem troca livre sem senha) */}
            <div className="hidden sm:flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700">
              <UserCheck className="h-4 w-4 text-indigo-500" />
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                {currentUser.name.split(' - ')[0]} ({currentUser.role})
              </span>
            </div>

            {/* Ícone de Notificações */}
            <button 
              type="button"
              className="p-2 rounded-xl text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-white bg-slate-100 dark:bg-slate-800 transition cursor-pointer"
              title="Notificações"
            >
              <Bell className="h-4 w-4" />
            </button>

            {/* Alternador de Tema Claro/Escuro */}
            <button
              onClick={toggleTheme}
              className="p-2 rounded-xl text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-white bg-slate-100 dark:bg-slate-800 transition cursor-pointer"
              title="Alternar Tema Claro/Escuro"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-slate-600" />}
            </button>

            {/* Botão de Logout Oficial com borda vermelha e texto Sair */}
            <button
              onClick={() => setIsLogoutModalOpen(true)}
              className="px-3 py-1.5 rounded-xl text-rose-600 hover:text-rose-700 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 hover:bg-rose-100 text-xs font-bold transition cursor-pointer flex items-center gap-1.5"
              title="Sair do Sistema"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sair</span>
            </button>
          </div>
        </div>
      </header>

      {/* Modal de Confirmação de Logout */}
      {isLogoutModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 max-w-sm w-full border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4 text-left">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2 text-rose-600">
                <LogOut className="h-5 w-5" />
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">Encerrar Sessão</h3>
              </div>
              <button 
                onClick={() => setIsLogoutModalOpen(false)} 
                className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="text-xs text-slate-600 dark:text-slate-300 space-y-2">
              <p>Deseja realmente sair do sistema e retornar à tela de login?</p>
              <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700">
                <span className="text-[10px] text-slate-400 font-bold uppercase block">Usuário Conectado</span>
                <span className="font-bold text-slate-900 dark:text-white block mt-0.5">{currentUser.name}</span>
                <span className="text-[10px] text-blue-600 font-semibold">{currentUser.role} • {currentFilial.name}</span>
              </div>
            </div>

            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsLogoutModalOpen(false)}
                className="flex-1 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmLogout}
                className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition shadow-md shadow-rose-600/20 cursor-pointer"
              >
                Sim, Desconectar
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
