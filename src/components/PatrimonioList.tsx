import React, { useState } from 'react';
import { Patrimonio, User, Filial, AuditoriaLog } from '../types';
import { Package, Plus } from 'lucide-react';

interface PatrimonioListProps {
  patrimonios: Patrimonio[];
  isLoading: boolean;
  onAddPatrimonio: (pat: any, foto?: File) => Promise<any>;
  onUpdatePatrimonio: (id: string, updates: any) => Promise<void>;
  onDeletePatrimonio: (id: string) => Promise<void>;
  currentUser: User;
  currentFilial: Filial;
  addAuditLog: (desc: string) => Promise<void>;
  auditoriaLogs: AuditoriaLog[];
  portalMode: string;
}

export default function PatrimonioList({ patrimonios }: PatrimonioListProps) {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Package className="h-6 w-6 text-amber-500" />
            Controle de Bens Patrimoniais
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Tombamento, inventário e conservação de instrumentos, som e mobiliário
          </p>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
          {patrimonios.map(p => (
            <div key={p.id} className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-850 border border-slate-200/80 dark:border-slate-800">
              <span className="text-[10px] font-black text-blue-500 uppercase">{p.codigoPatrimonial || 'Tombamento'}</span>
              <h4 className="text-xs font-bold text-slate-900 dark:text-white mt-1">{p.nome}</h4>
              <span className="text-[10px] text-slate-400 block mt-0.5">{p.categoria}</span>
              <div className="mt-3 flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
                <span>R$ {(p.valorEstimado || 0).toFixed(2)}</span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-700">{p.estadoConservacao || 'Bom'}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
