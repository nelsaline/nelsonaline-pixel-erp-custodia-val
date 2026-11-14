import React from 'react';
import { Receita, Despesa, ContaPagar, User, Filial } from '../types';
import { TrendingUp } from 'lucide-react';

interface FluxoCaixaProjetadoProps {
  receitas: Receita[];
  despesas: Despesa[];
  contasPagar: ContaPagar[];
  currentUser: User;
  currentFilial: Filial;
}

export default function FluxoCaixaProjetado({ receitas, despesas, contasPagar }: FluxoCaixaProjetadoProps) {
  const ativasRec = receitas.filter(r => !r.cancelado).reduce((a, b) => a + (b.valor || 0), 0);
  const ativasDesp = despesas.filter(d => !d.cancelado).reduce((a, b) => a + (b.valor || 0), 0);
  const totalContas = contasPagar.filter(c => c.situacao === 'Pendente').reduce((a, b) => a + (b.valor || 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <TrendingUp className="h-6 w-6 text-emerald-500" />
            Fluxo de Caixa Projetado (30/60/90 Dias)
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Previsibilidade financeira baseada no histórico de arrecadação e contas a pagar
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-xs font-bold text-slate-400 uppercase">Saldo Atual</span>
          <div className="text-xl font-black text-blue-600 mt-1">R$ {(ativasRec - ativasDesp).toFixed(2)}</div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-xs font-bold text-slate-400 uppercase">Contas a Vencer (30d)</span>
          <div className="text-xl font-black text-rose-600 mt-1">R$ {totalContas.toFixed(2)}</div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-xs font-bold text-slate-400 uppercase">Saldo Projetado 30d</span>
          <div className="text-xl font-black text-emerald-600 mt-1">R$ {(ativasRec - ativasDesp - totalContas).toFixed(2)}</div>
        </div>
      </div>
    </div>
  );
}
