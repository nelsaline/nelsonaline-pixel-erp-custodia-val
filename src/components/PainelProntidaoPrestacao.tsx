import React from 'react';
import {
  Filial,
  User,
  Receita,
  Despesa,
  FechamentoCulto,
  TransferenciaEmergencialSede,
  PrestacaoContas
} from '../types';
import { isDespesaAtivaParaCalculo, isReceitaAtivaParaCalculo } from '../utils/financeiroSegregado';
import { CheckCircle2, AlertTriangle, ShieldCheck } from 'lucide-react';

interface PainelProntidaoPrestacaoProps {
  selectedMonth: string;
  currentFilial: Filial;
  currentUser: User;
  receitas: Receita[];
  despesas: Despesa[];
  fechamentosCulto?: FechamentoCulto[];
  transferenciasEmergenciais?: TransferenciaEmergencialSede[];
  prestacaoDoMes?: PrestacaoContas;
  saldoCaixaFisico?: number;
  saldoBancoPix?: number;
  onAbrirComprovantes?: () => void;
  onAbrirFechamentoCulto?: () => void;
  onAbrirTransferencias?: () => void;
  onAbrirDespesas?: () => void;
  onAbrirCaixa?: () => void;
  onAbrirExtrato?: () => void;
}

export default function PainelProntidaoPrestacao({
  selectedMonth,
  currentFilial,
  receitas,
  despesas,
  prestacaoDoMes,
  saldoCaixaFisico,
  saldoBancoPix,
  onAbrirComprovantes,
  onAbrirExtrato
}: PainelProntidaoPrestacaoProps) {
  const receitasMes = receitas.filter(
    r => r.filialId === currentFilial.id && (r.data || '').startsWith(selectedMonth) && isReceitaAtivaParaCalculo(r)
  );
  const despesasMes = despesas.filter(
    d => d.filialId === currentFilial.id && (d.data || '').startsWith(selectedMonth) && isDespesaAtivaParaCalculo(d)
  );
  const despesasPendentesComprovante = despesasMes.filter(
    d => d.comprovanteEstado === 'AUSENTE' || d.comprovanteEstado === 'REJEITADO'
  );

  const pronta = despesasPendentesComprovante.length === 0;

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldCheck className={`h-4 w-4 ${pronta ? 'text-emerald-600' : 'text-amber-500'}`} />
          <span className="font-black text-slate-900 dark:text-white">
            Prontidão da Prestação de Contas ({selectedMonth})
          </span>
        </div>
        <span
          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
            pronta ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
          }`}
        >
          {prestacaoDoMes?.situacao || (pronta ? 'Apta para Submissão' : 'Pendências Documentais')}
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
        <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
          <div className="text-slate-500">Receitas Ativas</div>
          <div className="font-black text-slate-900 dark:text-white">{receitasMes.length} lanç.</div>
        </div>
        <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
          <div className="text-slate-500">Despesas Ativas</div>
          <div className="font-black text-slate-900 dark:text-white">{despesasMes.length} lanç.</div>
        </div>
        {typeof saldoCaixaFisico === 'number' && (
          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
            <div className="text-slate-500">Caixa Físico</div>
            <div className="font-black text-amber-700">R$ {saldoCaixaFisico.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</div>
          </div>
        )}
        {typeof saldoBancoPix === 'number' && (
          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
            <div className="text-slate-500">Banco / PIX</div>
            <div className="font-black text-blue-600">R$ {saldoBancoPix.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</div>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="flex items-center gap-1.5 text-[11px]">
          {pronta ? (
            <>
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
              <span className="text-emerald-700 dark:text-emerald-300 font-semibold">
                Todos os comprovantes do período estão regularizados.
              </span>
            </>
          ) : (
            <>
              <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
              <span className="text-amber-700 dark:text-amber-300 font-semibold">
                {despesasPendentesComprovante.length} despesa(s) aguardando anexo ou conferência de comprovante.
              </span>
            </>
          )}
        </div>
        <div className="flex gap-2">
          {onAbrirComprovantes && (
            <button type="button" onClick={onAbrirComprovantes} className="font-bold text-blue-600 hover:underline">
              Ver Comprovantes
            </button>
          )}
          {onAbrirExtrato && (
            <button type="button" onClick={onAbrirExtrato} className="font-bold text-slate-600 dark:text-slate-300 hover:underline">
              Ver Extrato
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
