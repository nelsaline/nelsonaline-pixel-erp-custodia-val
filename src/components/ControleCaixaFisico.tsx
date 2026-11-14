import React from 'react';
import { User, Filial } from '../types';
import { Coins, Lock, Unlock } from 'lucide-react';

interface ControleCaixaFisicoProps {
  currentUser: User;
  currentFilial: Filial;
  addAuditLog: (desc: string) => Promise<void>;
}

export default function ControleCaixaFisico({ currentUser, currentFilial }: ControleCaixaFisicoProps) {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Coins className="h-6 w-6 text-emerald-500" />
            Controle de Caixa Físico (Dinheiro em Espécie)
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Abertura, contagem de cédulas e fechamento de culto em {currentFilial.name}
          </p>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Status do Caixa Local</h3>
            <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">Caixa Aberto para Lançamentos</span>
          </div>
          <span className="text-xs font-black px-3 py-1 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 rounded-full">
            Operacional
          </span>
        </div>
      </div>
    </div>
  );
}
