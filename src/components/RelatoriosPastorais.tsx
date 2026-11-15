import React, { useMemo } from 'react';
import { Dizimista, Receita, User, Filial } from '../types';
import { isReceitaAtivaParaCalculo } from '../utils/financeiroSegregado';
import { Users, HeartHandshake, X } from 'lucide-react';

interface RelatoriosPastoraisProps {
  dizimistas: Dizimista[];
  receitas: Receita[];
  currentUser: User;
  currentFilial: Filial;
  onClose?: () => void;
}

export default function RelatoriosPastorais({
  dizimistas,
  receitas,
  currentFilial,
  onClose
}: RelatoriosPastoraisProps) {
  const resumoDizimistas = useMemo(() => {
    const scopeFilial = currentFilial.id === 'SEDE' ? null : currentFilial.id;
    const ativos = dizimistas.filter(d => (!scopeFilial || d.filialId === scopeFilial) && d.ativo !== false);
    const receitasValidas = receitas.filter(
      r => (!scopeFilial || r.filialId === scopeFilial) && isReceitaAtivaParaCalculo(r) && r.dizimistaId
    );
    return ativos.map(d => {
      const contribs = receitasValidas.filter(r => r.dizimistaId === d.id);
      const total = contribs.reduce((acc, r) => acc + Number(r.valor || 0), 0);
      return { dizimista: d, qtd: contribs.length, total };
    });
  }, [dizimistas, receitas, currentFilial.id]);

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4 text-xs">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <HeartHandshake className="h-5 w-5 text-amber-600" />
          <div>
            <h4 className="font-black text-slate-900 dark:text-white text-sm">
              Relatório Pastoral de Fidelidade — {currentFilial.name}
            </h4>
            <p className="text-[11px] text-slate-500">
              Visão sigilosa de dizimistas cadastrados e contribuições ativas
            </p>
          </div>
        </div>
        {onClose && (
          <button type="button" onClick={onClose} className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg">
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="flex items-center gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
        <Users className="h-4 w-4 text-blue-600" />
        <span className="font-bold">{resumoDizimistas.length} dizimista(s) ativo(s) no acompanhamento pastoral</span>
      </div>

      <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
        {resumoDizimistas.map(({ dizimista, qtd, total }) => (
          <div key={dizimista.id} className="py-2.5 flex items-center justify-between">
            <div>
              <div className="font-bold text-slate-800 dark:text-slate-100">{dizimista.nomeCompleto}</div>
              <div className="text-[10px] text-slate-500">{qtd} contribuição(ões) no histórico ativo</div>
            </div>
            <div className="font-black text-emerald-600">
              R$ {total.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
            </div>
          </div>
        ))}
        {resumoDizimistas.length === 0 && (
          <div className="py-6 text-center text-slate-400">Nenhum dizimista vinculado nesta unidade.</div>
        )}
      </div>
    </div>
  );
}
