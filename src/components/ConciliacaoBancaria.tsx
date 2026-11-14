import React from 'react';
import { Receita, Despesa, User, Filial, TransacaoBancaria } from '../types';
import { RefreshCw, CheckCircle2 } from 'lucide-react';

interface ConciliacaoBancariaProps {
  receitas: Receita[];
  despesas: Despesa[];
  onAddReceita: (r: any) => Promise<void>;
  onAddDespesa: (d: any) => Promise<any>;
  currentUser: User;
  currentFilial: Filial;
  transacoesBancarias: TransacaoBancaria[];
  onUpdateTransacao: (id: string, updates: Partial<TransacaoBancaria>) => Promise<void>;
  onSaveTransacoes: (items: TransacaoBancaria[]) => Promise<void>;
}

export default function ConciliacaoBancaria({ transacoesBancarias }: ConciliacaoBancariaProps) {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <RefreshCw className="h-6 w-6 text-blue-600" />
            Conciliação Bancária & Extrato PIX
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Conferência de extratos bancários com os lançamentos de caixa
          </p>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
        <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">Transações Bancárias em Aberto</h3>
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {transacoesBancarias.map(t => (
            <div key={t.id} className="py-3 flex items-center justify-between text-xs">
              <div>
                <span className="font-bold text-slate-900 dark:text-white">{t.descricao}</span>
                <span className="text-[10px] text-slate-400 block">{t.data}</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-black text-emerald-600">R$ {t.valor.toFixed(2)}</span>
                <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-full">
                  Conciliada
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
