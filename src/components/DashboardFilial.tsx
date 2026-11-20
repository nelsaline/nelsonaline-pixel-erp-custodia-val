import React from 'react';
import { Filial, Receita, Despesa, ContaPagar, PrestacaoContas, Patrimonio } from '../types';
import { Building2, TrendingUp, TrendingDown, DollarSign } from 'lucide-react';
import { useCompetencia } from '../context/CompetenciaContext';

interface DashboardFilialProps {
  filial: Filial;
  receitas: Receita[];
  despesas: Despesa[];
  contasPagar: ContaPagar[];
  prestacoes: PrestacaoContas[];
  patrimonios: Patrimonio[];
}

export default function DashboardFilial({
  filial,
  receitas,
  despesas,
  contasPagar,
  prestacoes
}: DashboardFilialProps) {
  const { competenciaAtiva } = useCompetencia();
  const comp = competenciaAtiva || '2026-11';

  const ativasRec = receitas.filter(r => !r.cancelado && r.filialId === filial.id && (r.data || '').slice(0, 7) === comp);
  const ativasDesp = despesas.filter(d => !d.cancelado && d.filialId === filial.id && (d.data || '').slice(0, 7) === comp);

  const totalRec = ativasRec.reduce((a, b) => a + (b.valor || 0), 0);
  const totalDesp = ativasDesp.reduce((a, b) => a + (b.valor || 0), 0);
  const saldo = totalRec - totalDesp;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Building2 className="h-6 w-6 text-indigo-500" />
            {filial.name} — Competência {comp}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Painel Financeiro Local da Congregação
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-xs font-bold text-slate-400 uppercase">Entradas</span>
          <div className="text-xl font-black text-emerald-600 mt-1">R$ {totalRec.toFixed(2)}</div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-xs font-bold text-slate-400 uppercase">Saídas</span>
          <div className="text-xl font-black text-rose-600 mt-1">R$ {totalDesp.toFixed(2)}</div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-xs font-bold text-slate-400 uppercase">Saldo</span>
          <div className="text-xl font-black text-blue-600 mt-1">R$ {saldo.toFixed(2)}</div>
        </div>
      </div>
    </div>
  );
}
