import React from 'react';
import { ResultadoProjecaoIA } from '../../types/aiPreditiva';
import { TrendingUp, Sparkles, ArrowUpRight } from 'lucide-react';

interface TendenciasDirigenteCardProps {
  projecao: ResultadoProjecaoIA | null;
  loading?: boolean;
  onOpenDetalhes?: () => void;
}

export const TendenciasDirigenteCard: React.FC<TendenciasDirigenteCardProps> = ({
  projecao,
  loading,
  onOpenDetalhes
}) => {
  if (loading) {
    return (
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 animate-pulse text-xs text-slate-400">
        Calculando indicadores preditivos da congregação...
      </div>
    );
  }
  if (!projecao) return null;

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-xs font-black text-indigo-600 dark:text-indigo-400 uppercase tracking-wider">
          <Sparkles className="h-4 w-4" />
          Tendências Financeiras do Mês
        </div>
        {onOpenDetalhes && (
          <button
            type="button"
            onClick={onOpenDetalhes}
            className="text-xs font-bold text-indigo-600 hover:text-indigo-700 flex items-center gap-1"
          >
            Detalhes <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
        {projecao.resumoExecutivo}
      </p>

      <div className="grid grid-cols-3 gap-2 pt-1 text-xs">
        <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-100 dark:border-emerald-900">
          <div className="text-[10px] text-emerald-700 dark:text-emerald-400 font-bold">Receita Proj.</div>
          <div className="font-black text-emerald-800 dark:text-emerald-200">
            R$ {projecao.projecaoReceitasMes.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
          </div>
        </div>
        <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-100 dark:border-rose-900">
          <div className="text-[10px] text-rose-700 dark:text-rose-400 font-bold">Despesa Proj.</div>
          <div className="font-black text-rose-800 dark:text-rose-200">
            R$ {projecao.projecaoDespesasMes.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
          </div>
        </div>
        <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
          <div className="text-[10px] text-slate-500 font-bold flex items-center gap-1">
            <TrendingUp className="h-3 w-3" /> Saldo Final
          </div>
          <div className="font-black text-slate-900 dark:text-white">
            R$ {projecao.saldoProjetadoFimMes.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
          </div>
        </div>
      </div>
    </div>
  );
};

export default TendenciasDirigenteCard;
