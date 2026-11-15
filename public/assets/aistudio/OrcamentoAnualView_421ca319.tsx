import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Despesa, User, Filial, OrcamentoAnual, OrcamentoCategoria } from '../types';
import { initialOrcamentos } from '../mockData';
import { listFiliais } from '../mockData';
import { obterCongregacoesAtivas } from '../lib/consolidacaoEngine';
import { 
  AlertTriangle, CheckCircle2, TrendingUp, DollarSign, 
  Settings, Save, Percent, HelpCircle, ShieldAlert, Award
} from 'lucide-react';

interface OrcamentoAnualViewProps {
  despesas: Despesa[];
  currentUser: User;
  currentFilial: Filial;
  orcamentos?: OrcamentoAnual[];
  onSaveOrcamento?: (item: OrcamentoAnual) => void;
}

export default function OrcamentoAnualView({
  despesas,
  currentUser,
  currentFilial,
  orcamentos: propOrcamentos,
  onSaveOrcamento
}: OrcamentoAnualViewProps) {
  // Budget limits state
  const [orcamentos, setOrcamentos] = useState<OrcamentoAnual[]>(() => {
    if (propOrcamentos !== undefined && propOrcamentos !== null) return propOrcamentos;
    const saved = localStorage.getItem('st_orcamentos_anual');
    if (saved !== null) {
      try {
        const parsed = JSON.parse(saved);
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    }
    return initialOrcamentos;
  });

  React.useEffect(() => {
    if (propOrcamentos !== undefined && propOrcamentos !== null) {
      setOrcamentos(propOrcamentos);
    }
  }, [propOrcamentos]);

  const [selectedYear, setSelectedYear] = useState(2026);
  const [selectedFilialId, setSelectedFilialId] = useState(
    (currentUser.role === 'ADMIN' || currentUser.role === 'PASTOR' || (currentUser.role === 'TESOUREIRO' && currentUser.filialId === 'SEDE')) ? 'all' : currentFilial.id
  );

  const [isEditing, setIsEditing] = useState(false);
  const [editLimits, setEditLimits] = useState<{ [categoryName: string]: string }>({});

  const canFilterAndEdit = currentUser.role === 'ADMIN' || currentUser.role === 'PASTOR' || (currentUser.role === 'TESOUREIRO' && currentUser.filialId === 'SEDE');

  // Save budget changes in localStorage
  const saveOrcamentos = (newOrc: OrcamentoAnual[], updatedItem?: OrcamentoAnual) => {
    setOrcamentos(newOrc);
    localStorage.setItem('st_orcamentos_anual', JSON.stringify(newOrc));
    if (onSaveOrcamento && updatedItem) {
      onSaveOrcamento(updatedItem);
    }
  };

  // Helper to get active budget or null when not set
  const getActiveBudget = (filialId: string): OrcamentoAnual | null => {
    const found = orcamentos.find(o => o.filialId === filialId && o.ano === selectedYear);
    return found || null;
  };

  const getSuggestedBudgetTemplate = (filialId: string): OrcamentoAnual => {
    return {
      id: `orc_${filialId}_${selectedYear}`,
      ano: selectedYear,
      filialId: filialId,
      categorias: [
        { categoria: 'Aluguel', limiteAnual: 24000 },
        { categoria: 'Energia', limiteAnual: 10000 },
        { categoria: 'Água', limiteAnual: 4000 },
        { categoria: 'Ajuda Social', limiteAnual: 12000 },
        { categoria: 'Obras', limiteAnual: 25000 },
        { categoria: 'Eventos', limiteAnual: 10000 },
        { categoria: 'Equipamentos', limiteAnual: 8000 },
        { categoria: 'Material de Santa Ceia', limiteAnual: 2500 },
        { categoria: 'Outras Despesas', limiteAnual: 5000 }
      ]
    };
  };

  // Calculate actual expenses for the selected year & filial
  const getActualExpenses = (filialId: string): { [category: string]: number } => {
    const result: { [category: string]: number } = {};
    
    despesas.forEach(d => {
      const matchFilial = filialId === 'all' || d.filialId === filialId;
      const matchYear = new Date(d.data).getFullYear() === selectedYear;
      
      if (matchFilial && matchYear) {
        result[d.categoria] = (result[d.categoria] || 0) + d.valor;
      }
    });
    
    return result;
  };

  const activeFilialId = selectedFilialId === 'all' ? 'SEDE' : selectedFilialId;
  const currentBudget = getActiveBudget(activeFilialId);
  const actualExpenses = getActualExpenses(selectedFilialId);

  // Totalized values
  const totalBudgeted = currentBudget ? currentBudget.categorias.reduce((sum, c) => sum + c.limiteAnual, 0) : 0;
  const totalSpent = Object.values(actualExpenses).reduce((sum, val) => sum + val, 0);
  const overallPercentage = totalBudgeted > 0 ? (totalSpent / totalBudgeted) * 100 : 0;

  const handleStartEdit = () => {
    const baseBudget = currentBudget || getSuggestedBudgetTemplate(activeFilialId);
    const limits: { [key: string]: string } = {};
    baseBudget.categorias.forEach(c => {
      limits[c.categoria] = c.limiteAnual.toString();
    });
    setEditLimits(limits);
    setIsEditing(true);
  };

  const handleCreateSuggestedBudget = () => {
    const template = getSuggestedBudgetTemplate(activeFilialId);
    const exists = orcamentos.some(o => o.filialId === activeFilialId && o.ano === selectedYear);
    const newOrcamentos = exists
      ? orcamentos.map(o => (o.filialId === activeFilialId && o.ano === selectedYear ? template : o))
      : [...orcamentos, template];
    saveOrcamentos(newOrcamentos, template);
  };

  const handleSaveEdit = () => {
    const baseBudget = currentBudget || getSuggestedBudgetTemplate(activeFilialId);
    const updatedCategorias = baseBudget.categorias.map(c => ({
      ...c,
      limiteAnual: Number(editLimits[c.categoria]) || c.limiteAnual
    }));

    const updatedItem: OrcamentoAnual = {
      id: baseBudget.id || `orc_${activeFilialId}_${selectedYear}`,
      ano: selectedYear,
      filialId: activeFilialId,
      categorias: updatedCategorias
    };

    const exists = orcamentos.some(o => o.filialId === activeFilialId && o.ano === selectedYear);
    let newOrcamentos: OrcamentoAnual[];

    if (exists) {
      newOrcamentos = orcamentos.map(o => {
        if (o.filialId === activeFilialId && o.ano === selectedYear) {
          return updatedItem;
        }
        return o;
      });
    } else {
      newOrcamentos = [
        ...orcamentos,
        updatedItem
      ];
    }

    saveOrcamentos(newOrcamentos, updatedItem);
    setIsEditing(false);
  };

  const formatCurrency = (val: number) => {
    return val.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  };

  // Find exceeded categories for alert card
  const exceededCategories = currentBudget ? currentBudget.categorias.filter(c => {
    const spent = actualExpenses[c.categoria] || 0;
    return spent > c.limiteAnual;
  }) : [];

  return (
    <div className="space-y-6" id="annual-budget-module">
      {/* Title */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <Award className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
            Orçamento Anual por Congregação
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Defina limites anuais de gastos por filial e acompanhe o balanço de execução orçamentária contra as saídas reais.
          </p>
        </div>
        
        {canFilterAndEdit && (
          <div className="flex items-center gap-2 self-start md:self-auto">
            {isEditing ? (
              <button
                onClick={handleSaveEdit}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs px-4 py-2.5 transition shadow"
              >
                <Save className="h-4 w-4" />
                Salvar Orçamento
              </button>
            ) : (
              <button
                onClick={handleStartEdit}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs px-4 py-2.5 transition shadow"
              >
                <Settings className="h-4 w-4" />
                Ajustar Limites
              </button>
            )}
          </div>
        )}
      </div>

      {/* Selectors and Overview widgets */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* selectors bar */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 rounded-2xl shadow-sm space-y-4 lg:col-span-1">
          <h3 className="notranslate text-xs font-bold text-slate-400 uppercase tracking-wider" translate="no">Filtro de Exercício</h3>
          
          <div className="space-y-3">
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-400">ANO FISCAL</label>
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2 text-slate-800 dark:text-slate-100 focus:ring-1 focus:ring-indigo-500"
              >
                <option value={2026} className="notranslate" translate="no">Exercício 2026</option>
                <option value={2027} className="notranslate" translate="no">Exercício 2027</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-400">UNIDADE DE OBSERVAÇÃO</label>
              {canFilterAndEdit ? (
                <select
                  value={selectedFilialId}
                  onChange={(e) => setSelectedFilialId(e.target.value)}
                  className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2 text-slate-800 dark:text-slate-100 focus:ring-1 focus:ring-indigo-500"
                >
                  <option value="all">Consolidado Geral (Completo)</option>
                  <option value="SEDE">Igreja Sede - Central</option>
                  {obterCongregacoesAtivas(listFiliais).map(f => (
                    <option key={f.id} value={f.id}>{f.name}</option>
                  ))}
                </select>
              ) : (
                <div className="text-xs bg-slate-50 dark:bg-slate-950 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 font-bold">
                  {currentFilial.name}
                </div>
              )}
            </div>
          </div>

          <div className="p-3.5 bg-indigo-50/40 dark:bg-indigo-950/10 rounded-xl border border-indigo-150 text-[11px] text-slate-500">
            <span className="font-bold text-indigo-700 dark:text-indigo-400 block mb-0.5">Gestão por Unidade</span>
            Tesoureiros locais podem visualizar seu orçamento, enquanto a Igreja Sede tem poderes para definir os tetos de cada conta.
          </div>
        </div>

        {/* Financial Budget Dashboard Cards */}
        <div className="lg:col-span-3 grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 rounded-2xl shadow-sm flex flex-col justify-between">
            <div className="space-y-1">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Crédito Orçado Total</span>
              <p className="text-2xl font-black text-slate-800 dark:text-white">{formatCurrency(totalBudgeted)}</p>
            </div>
            <p className="text-[10px] text-slate-400 mt-4">Autorizado pelo conselho administrativo consolidado</p>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 rounded-2xl shadow-sm flex flex-col justify-between">
            <div className="space-y-1">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Gasto Executado (YTD)</span>
              <p className="text-2xl font-black text-red-600">{formatCurrency(totalSpent)}</p>
            </div>
            <div className="flex items-center gap-1.5 mt-4">
              <div className="w-full bg-slate-100 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
                <div 
                  className={`h-full rounded-full ${overallPercentage > 90 ? 'bg-red-500' : overallPercentage > 70 ? 'bg-amber-500' : 'bg-emerald-500'}`}
                  style={{ width: `${Math.min(overallPercentage, 100)}%` }}
                />
              </div>
              <span className="text-xs font-bold text-slate-600 dark:text-slate-400 shrink-0">{overallPercentage.toFixed(1)}%</span>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 rounded-2xl shadow-sm flex flex-col justify-between">
            <div className="space-y-1">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Saldo Orçamentário Restante</span>
              <p className={`text-2xl font-black ${totalBudgeted - totalSpent >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                {formatCurrency(totalBudgeted - totalSpent)}
              </p>
            </div>
            <p className="text-[10px] text-slate-400 mt-4">Crédito disponível para destinação operacional</p>
          </div>
        </div>
      </div>

      {/* Critical Overrun Alerts */}
      {exceededCategories.length > 0 && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/20 text-rose-800 dark:text-rose-400 border border-rose-200 dark:border-rose-900/30 flex gap-3 animate-fade-in" id="budget-overrun-banner">
          <ShieldAlert className="h-5 w-5 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold text-xs">Atenção: Limites de Contas Excedidos!</p>
            <p className="text-[11px] mt-0.5">As seguintes contas estouraram o teto estipulado para o corrente exercício na filial selecionada:</p>
            <div className="flex flex-wrap gap-2 mt-2">
              {exceededCategories.map(c => {
                const spent = actualExpenses[c.categoria] || 0;
                return (
                  <span key={c.categoria} className="text-[10px] bg-rose-600 text-white font-bold px-2 py-0.5 rounded-full shadow-sm">
                    {c.categoria}: Excedeu em {formatCurrency(spent - c.limiteAnual)}
                  </span>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Categories Budget Matrix list */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center bg-slate-50/50 dark:bg-slate-950/20">
          <span className="text-xs font-bold text-slate-600 dark:text-slate-400">
            {currentBudget ? `Matriz de Execução de Contas (${currentBudget.categorias.length} Categorias)` : 'Matriz de Execução de Contas'}
          </span>
          <span className="text-[11px] text-slate-400">Valores acumulados em Real Brasileiro (BRL)</span>
        </div>

        <div className="p-5 space-y-5">
          {!currentBudget && !isEditing ? (
            <div className="p-8 text-center space-y-3 bg-slate-50/50 dark:bg-slate-950/20 rounded-xl border border-dashed border-slate-200 dark:border-slate-800">
              <div className="p-3 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 rounded-full w-12 h-12 flex items-center justify-center mx-auto">
                <Award className="h-6 w-6" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-slate-700 dark:text-slate-200">Nenhum orçamento definido para esta congregação</h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
                  Esta unidade ainda não possui limites orçamentários homologados para o exercício de {selectedYear}.
                </p>
              </div>
              {canFilterAndEdit && (
                <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
                  <button
                    onClick={handleCreateSuggestedBudget}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs px-4 py-2 transition shadow cursor-pointer"
                  >
                    <Settings className="h-4 w-4" />
                    Criar Orçamento Sugerido
                  </button>
                  <button
                    onClick={handleStartEdit}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs px-4 py-2 transition cursor-pointer"
                  >
                    Personalizar Limites Manuais
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {(currentBudget?.categorias || getSuggestedBudgetTemplate(activeFilialId).categorias).map((c) => {
                const spent = actualExpenses[c.categoria] || 0;
                const percent = c.limiteAnual > 0 ? (spent / c.limiteAnual) * 100 : 0;
                const isOver = spent > c.limiteAnual;
                
                return (
                  <div key={c.categoria} className="p-4 rounded-xl border border-slate-100 dark:border-slate-800/60 bg-slate-50/10 space-y-3">
                    <div className="flex justify-between items-start">
                      <div>
                        <h4 className="font-bold text-slate-800 dark:text-slate-200">{c.categoria}</h4>
                        <span className="text-[10px] text-slate-400">Centro Orçamentário Ativo</span>
                      </div>
                      <div className="text-right">
                        {isEditing ? (
                          <div className="flex items-center gap-1">
                            <span className="text-xs font-bold text-slate-500">R$</span>
                            <input
                              type="number"
                              value={editLimits[c.categoria] || ''}
                              onChange={(e) => setEditLimits({ ...editLimits, [c.categoria]: e.target.value })}
                              className="w-24 text-xs font-bold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-1 text-slate-800 dark:text-slate-100 focus:outline-none"
                            />
                          </div>
                        ) : (
                          <>
                            <p className="font-black text-slate-700 dark:text-slate-300 text-xs">Teto: {formatCurrency(c.limiteAnual)}</p>
                            <p className="text-[10px] text-slate-400">Utilizado: {formatCurrency(spent)}</p>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Progress execution indicator */}
                    <div className="space-y-1">
                      <div className="flex justify-between text-[10px] font-bold">
                        <span className={isOver ? 'text-red-500' : percent > 75 ? 'text-amber-500' : 'text-emerald-500'}>
                          {isOver ? 'Teto Ultrapassado!' : `${percent.toFixed(1)}% Consumido`}
                        </span>
                        <span className="text-slate-400">Restante: {formatCurrency(Math.max(c.limiteAnual - spent, 0))}</span>
                      </div>

                      <div className="w-full bg-slate-100 dark:bg-slate-800 h-2.5 rounded-full overflow-hidden">
                        <div 
                          className={`h-full rounded-full transition-all duration-300 ${isOver ? 'bg-red-500' : percent > 75 ? 'bg-amber-500' : 'bg-emerald-500'}`}
                          style={{ width: `${Math.min(percent, 100)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
