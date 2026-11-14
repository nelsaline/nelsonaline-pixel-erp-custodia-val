import React from 'react';
import { OrcamentoAnual, Despesa, User, Filial } from '../types';
import { Target } from 'lucide-react';

interface OrcamentoAnualViewProps {
  currentUser: User;
  currentFilial: Filial;
  despesas: Despesa[];
  orcamentos: OrcamentoAnual[];
  onSaveOrcamento: (item: OrcamentoAnual) => Promise<void>;
}

export default function OrcamentoAnualView({ orcamentos, despesas, currentFilial }: OrcamentoAnualViewProps) {
  const orcAtual = orcamentos.find(o => o.filialId === currentFilial.id && o.ano === 2026) || { tetoMensal: 1000 };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Target className="h-6 w-6 text-purple-600" />
            Orçamento Anual & Tetos por Categoria
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Acompanhamento de metas e teto orçamentário para o exercício 2026
          </p>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Teto Operacional Mensal da Unidade:</span>
          <span className="text-base font-black text-slate-900 dark:text-white">R$ {(orcAtual.tetoMensal || 1000).toFixed(2)}</span>
        </div>
      </div>
    </div>
  );
}
