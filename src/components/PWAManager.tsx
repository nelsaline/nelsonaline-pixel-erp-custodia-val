import React from 'react';
import { Receita, Despesa, ContaPagar, User, Filial } from '../types';
import { Smartphone, Wifi, WifiOff } from 'lucide-react';

interface PWAManagerProps {
  receitas: Receita[];
  despesas: Despesa[];
  contasPagar: ContaPagar[];
  currentUser: User;
  currentFilial: Filial;
  isSimulatedOffline: boolean;
  setIsSimulatedOffline: (v: boolean) => void;
  onAddReceita: (r: any) => Promise<void>;
  onAddDespesa: (d: any) => Promise<any>;
  isOnline: boolean;
}

export default function PWAManager({ isSimulatedOffline, setIsSimulatedOffline, isOnline }: PWAManagerProps) {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Smartphone className="h-6 w-6 text-blue-600" />
            Configurações PWA & Modo Offline
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Armazenamento em cache e sincronização segura com a Sede
          </p>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-xs font-bold text-slate-900 dark:text-white">Simular Funcionamento Offline</h3>
            <p className="text-[11px] text-slate-400">Permite testar lançamentos em contingência sem conexão</p>
          </div>
          <button
            onClick={() => setIsSimulatedOffline(!isSimulatedOffline)}
            className={`px-4 py-2 rounded-xl text-xs font-bold text-white transition ${
              isSimulatedOffline ? 'bg-amber-600' : 'bg-slate-700'
            }`}
          >
            {isSimulatedOffline ? 'Desativar Teste Offline' : 'Ativar Modo Offline'}
          </button>
        </div>
      </div>
    </div>
  );
}
