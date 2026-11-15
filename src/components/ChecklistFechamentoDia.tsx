import React from 'react';
import {
  Filial,
  User,
  Receita,
  Despesa,
  TransferenciaEmergencialSede,
  FechamentoCulto
} from '../types';
import { isReceitaAtivaParaCalculo, isDespesaAtivaParaCalculo } from '../utils/financeiroSegregado';
import { CheckCircle2, AlertCircle, CalendarCheck, ArrowRight } from 'lucide-react';

interface ChecklistFechamentoDiaProps {
  currentFilial: Filial;
  currentUser: User;
  receitas: Receita[];
  despesas: Despesa[];
  transferenciasEmergenciais?: TransferenciaEmergencialSede[];
  fechamentosCulto?: FechamentoCulto[];
  saldoCaixaFisico: number;
  onAbrirFechamentoCulto: () => void;
  onAbrirDespesas: () => void;
  onAbrirContasPagar: () => void;
}

export default function ChecklistFechamentoDia({
  currentFilial,
  receitas,
  despesas,
  fechamentosCulto = [],
  saldoCaixaFisico,
  onAbrirFechamentoCulto,
  onAbrirDespesas,
  onAbrirContasPagar
}: ChecklistFechamentoDiaProps) {
  const hoje = new Date().toISOString().split('T')[0];

  const cultosHoje = fechamentosCulto.filter(
    f => f.filialId === currentFilial.id && f.data === hoje
  );
  const receitasHoje = receitas.filter(
    r => r.filialId === currentFilial.id && r.data === hoje && isReceitaAtivaParaCalculo(r)
  );
  const despesasSemComprovante = despesas.filter(
    d =>
      d.filialId === currentFilial.id &&
      isDespesaAtivaParaCalculo(d) &&
      (d.comprovanteEstado === 'AUSENTE' || d.comprovanteEstado === 'PENDENTE' || d.comprovanteEstado === 'REJEITADO')
  );

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <CalendarCheck className="h-4 w-4 text-blue-600" />
          <h4 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider">
            Checklist Diário da Unidade ({hoje.split('-').reverse().join('/')})
          </h4>
        </div>
        <span className="text-[11px] font-bold text-slate-500">
          Caixa Físico: R$ {saldoCaixaFisico.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
        <button
          type="button"
          onClick={onAbrirFechamentoCulto}
          className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 hover:border-blue-400 text-left flex items-center justify-between transition-colors"
        >
          <div className="flex items-center gap-2">
            {cultosHoje.length > 0 || receitasHoje.length === 0 ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 text-amber-500 shrink-0" />
            )}
            <div>
              <div className="font-bold text-slate-800 dark:text-slate-100">Fechamento de Culto</div>
              <div className="text-[10px] text-slate-500">{cultosHoje.length} conferido(s) hoje</div>
            </div>
          </div>
          <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
        </button>

        <button
          type="button"
          onClick={onAbrirDespesas}
          className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 hover:border-blue-400 text-left flex items-center justify-between transition-colors"
        >
          <div className="flex items-center gap-2">
            {despesasSemComprovante.length === 0 ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 text-rose-500 shrink-0" />
            )}
            <div>
              <div className="font-bold text-slate-800 dark:text-slate-100">Comprovantes Fiscais</div>
              <div className="text-[10px] text-slate-500">
                {despesasSemComprovante.length === 0
                  ? '100% regularizado'
                  : `${despesasSemComprovante.length} pendência(s)`}
              </div>
            </div>
          </div>
          <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
        </button>

        <button
          type="button"
          onClick={onAbrirContasPagar}
          className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 hover:border-blue-400 text-left flex items-center justify-between transition-colors"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-blue-500 shrink-0" />
            <div>
              <div className="font-bold text-slate-800 dark:text-slate-100">Contas Agendadas</div>
              <div className="text-[10px] text-slate-500">Conferir vencimentos do mês</div>
            </div>
          </div>
          <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
        </button>
      </div>
    </div>
  );
}
