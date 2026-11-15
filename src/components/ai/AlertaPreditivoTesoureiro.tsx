import React from 'react';
import { ResultadoProjecaoIA } from '../../types/aiPreditiva';
import { Sparkles, TrendingUp, AlertTriangle, ArrowRight } from 'lucide-react';

interface AlertaPreditivoTesoureiroProps {
  projecao: ResultadoProjecaoIA | null;
  loading?: boolean;
  onOpenDetalhes?: () => void;
}

export const AlertaPreditivoTesoureiro: React.FC<AlertaPreditivoTesoureiroProps> = ({
  projecao,
  loading,
  onOpenDetalhes
}) => {
  if (loading) {
    return (
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 text-xs text-slate-400 animate-pulse">
        Analisando tendências financeiras e previsibilidade de caixa...
      </div>
    );
  }
  if (!projecao) return null;

  const emAlerta = projecao.nivelRisco === 'CRITICO' || projecao.nivelRisco === 'ATENCAO';

  return (
    <div
      className={`rounded-2xl p-4 border shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
        emAlerta
          ? 'bg-amber-50/90 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-100'
          : 'bg-indigo-50/80 dark:bg-indigo-950/30 border-indigo-200 dark:border-indigo-800 text-indigo-900 dark:text-indigo-100'
      }`}
    >
      <div className="flex items-start gap-3">
        <div className={`p-2 rounded-xl ${emAlerta ? 'bg-amber-500/20 text-amber-600' : 'bg-indigo-500/20 text-indigo-600'}`}>
          {emAlerta ? <AlertTriangle className="h-5 w-5" /> : <Sparkles className="h-5 w-5" />}
        </div>
        <div className="space-y-0.5 text-xs">
          <div className="font-black uppercase tracking-wider text-[10px] opacity-80">
            Radar Preditivo • {projecao.tituloStatus}
          </div>
          <p className="font-semibold leading-snug">{projecao.resumoExecutivo}</p>
          <div className="text-[11px] opacity-80 flex items-center gap-3 pt-0.5">
            <span className="flex items-center gap-1">
              <TrendingUp className="h-3 w-3" />
              Saldo Projetado: R$ {projecao.saldoProjetadoFimMes.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
            </span>
          </div>
        </div>
      </div>

      {onOpenDetalhes && (
        <button
          type="button"
          onClick={onOpenDetalhes}
          className="px-3 py-2 text-xs font-bold rounded-xl bg-white dark:bg-slate-900 border border-current/20 hover:opacity-90 flex items-center gap-1.5 shrink-0"
        >
          Ver Projeção <ArrowRight className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
};

export default AlertaPreditivoTesoureiro;
