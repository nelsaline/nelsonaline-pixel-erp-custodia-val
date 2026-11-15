import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Receita, Despesa, ContaPagar, User, Filial } from '../types';
import { listFiliais } from '../mockData';
import { 
  TrendingUp, Calendar, AlertTriangle, ArrowUpRight, 
  ArrowDownLeft, HelpCircle, DollarSign, RefreshCw 
} from 'lucide-react';
import { 
  AreaChart, Area, XAxis, YAxis, CartesianGrid, 
  Tooltip, ResponsiveContainer, Legend 
} from 'recharts';

interface FluxoCaixaProjetadoProps {
  receitas: Receita[];
  despesas: Despesa[];
  contasPagar: ContaPagar[];
  currentUser: User;
  currentFilial: Filial;
}

export default function FluxoCaixaProjetado({
  receitas,
  despesas,
  contasPagar,
  currentUser,
  currentFilial
}: FluxoCaixaProjetadoProps) {
  const isExecutive = currentUser.role === 'ADMIN' || currentUser.role === 'PASTOR' || (currentUser.role === 'TESOUREIRO' && currentUser.filialId === 'SEDE');
  const [selectedFilialId, setSelectedFilialId] = useState(
    isExecutive ? 'all' : currentFilial.id
  );

  // Advanced 'What-If' Simulation factors
  const [incomeFactor, setIncomeFactor] = useState<number>(100); // percentage (80% to 150%)
  const [expenseFactor, setExpenseFactor] = useState<number>(100); // percentage (80% to 150%)

  const formatCurrency = (val: number) => {
    return val.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  };

  // Base current liquid balance (sum of all receipts minus sum of all expenses in our mock database)
  const currentLiquidBalance = React.useMemo(() => {
    const totalRec = receitas
      .filter(r => !r.cancelado && (selectedFilialId === 'all' || r.filialId === selectedFilialId))
      .reduce((sum, r) => sum + r.valor, 0);

    const totalDesp = despesas
      .filter(d => !d.cancelado && (selectedFilialId === 'all' || d.filialId === selectedFilialId))
      .reduce((sum, d) => sum + d.valor, 0);

    return totalRec - totalDesp;
  }, [receitas, despesas, selectedFilialId]);

  // Projected periods: 30, 60 and 90 days with What-If simulations
  const projections = React.useMemo(() => {
    const today = new Date('2026-07-04T12:00:00'); // current mock time is 2026-07-04

    // Helper to filter entries in period
    const getEntriesAndExitsInPeriod = (days: number) => {
      const targetDate = new Date(today.getTime() + days * 24 * 60 * 60 * 1000);

      // Expected receipts (e.g. historical tithes/offerings expected, simulated at 100% of previous month's value)
      const monthlyHistoricalRec = receitas
        .filter(r => !r.cancelado && (selectedFilialId === 'all' || r.filialId === selectedFilialId))
        .reduce((sum, r) => sum + r.valor, 0) / 6; // Average monthly income

      // Apply Interactive Income Factor
      const baseExpectedEntries = monthlyHistoricalRec * (days / 30);
      const expectedEntries = baseExpectedEntries * (incomeFactor / 100);

      // Expected exits (contas a pagar in the next "days" + historical despesas monthly average)
      const futureContasPagar = contasPagar
        .filter(cp => {
          const matchFilial = selectedFilialId === 'all' || cp.id.includes(selectedFilialId) || selectedFilialId === 'SEDE'; // simple fallback
          const dueDate = new Date(cp.vencimento + 'T12:00:00');
          return matchFilial && dueDate > today && dueDate <= targetDate && cp.situacao === 'Pendente';
        })
        .reduce((sum, cp) => sum + cp.valor, 0);

      const monthlyHistoricalDesp = despesas
        .filter(d => !d.cancelado && (selectedFilialId === 'all' || d.filialId === selectedFilialId))
        .reduce((sum, d) => sum + d.valor, 0) / 6;

      // Apply Interactive Expense Factor to recurring historical expenses
      const baseExpectedExits = (monthlyHistoricalDesp * (days / 30));
      const expectedExits = futureContasPagar + (baseExpectedExits * (expenseFactor / 100));

      const projectedBalance = currentLiquidBalance + expectedEntries - expectedExits;

      return {
        entries: expectedEntries,
        exits: expectedExits,
        balance: projectedBalance,
        isDeficit: projectedBalance < 0
      };
    };

    return {
      p30: getEntriesAndExitsInPeriod(30),
      p60: getEntriesAndExitsInPeriod(60),
      p90: getEntriesAndExitsInPeriod(90)
    };
  }, [receitas, despesas, contasPagar, selectedFilialId, currentLiquidBalance, incomeFactor, expenseFactor]);

  // Chart data for cumulative curve
  const chartData = React.useMemo(() => {
    return [
      { name: 'Hoje', saldo: currentLiquidBalance },
      { name: 'Em 30 Dias', saldo: projections.p30.balance, entradas: projections.p30.entries, saidas: projections.p30.exits },
      { name: 'Em 60 Dias', saldo: projections.p60.balance, entradas: projections.p60.entries, saidas: projections.p60.exits },
      { name: 'Em 90 Dias', saldo: projections.p90.balance, entradas: projections.p90.entries, saidas: projections.p90.exits },
    ];
  }, [currentLiquidBalance, projections]);

  // Reset factors to default
  const resetFactors = () => {
    setIncomeFactor(100);
    setExpenseFactor(100);
  };

  return (
    <div className="space-y-6" id="projected-cash-flow-module">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <TrendingUp className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
            Fluxo de Caixa Projetado (30/60/90 Dias)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Simulação preditiva de liquidez com base em contas a pagar registradas e médias históricas de dízimos e despesas correntes.
          </p>
        </div>

        {isExecutive && (
          <div>
            <select
              value={selectedFilialId}
              onChange={(e) => setSelectedFilialId(e.target.value)}
              className="text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 text-slate-800 dark:text-slate-100 focus:ring-1 focus:ring-indigo-500"
            >
              <option value="all">Consolidado Geral (Unificado)</option>
              <option value="SEDE">Igreja Sede - Central</option>
              {listFiliais.filter(f => f.id !== 'SEDE').map(f => (
                <option key={f.id} value={f.id}>{f.name}</option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Interactive What-If Scenario Stress Testing Panel */}
      <div className="bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800/80 rounded-2xl p-5 space-y-4" id="what-if-simulation-panel">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="text-xs font-bold text-indigo-700 dark:text-indigo-400 uppercase tracking-wider flex items-center gap-1.5">
              <RefreshCw className="h-3.5 w-3.5 animate-spin-slow" />
              Simulador Financeiro de Sensibilidade (Análise "What-If")
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Simule o impacto de sazonalidade, recesso de contribuições ou aumento inflacionário de contas de consumo na saúde de caixa da congregação.
            </p>
          </div>
          {(incomeFactor !== 100 || expenseFactor !== 100) && (
            <button
              onClick={resetFactors}
              className="text-[11px] font-bold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/20 px-3 py-1.5 rounded-xl border border-rose-100 dark:border-rose-900/30 hover:bg-rose-100 dark:hover:bg-rose-950/40 transition-all flex items-center gap-1 shrink-0"
            >
              Restaurar Padrão Real
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-2">
          {/* Income Slider */}
          <div className="space-y-2 bg-white dark:bg-slate-900/50 p-4 rounded-xl border border-slate-100 dark:border-slate-800/40">
            <div className="flex justify-between items-center text-xs">
              <span className="font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                Dízimos e Ofertas Esperados:
              </span>
              <span className={`font-mono font-bold px-2 py-0.5 rounded ${
                incomeFactor > 100 ? 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/30' : 
                incomeFactor < 100 ? 'text-amber-600 bg-amber-50 dark:bg-amber-950/30' : 'text-slate-500'
              }`}>
                {incomeFactor}% {incomeFactor > 100 ? '(Aumento)' : incomeFactor < 100 ? '(Queda)' : '(Histórico)'}
              </span>
            </div>
            <input
              type="range"
              min="70"
              max="140"
              step="5"
              value={incomeFactor}
              onChange={(e) => setIncomeFactor(Number(e.target.value))}
              className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-lg appearance-none cursor-pointer accent-indigo-600"
            />
            <div className="flex justify-between text-[10px] text-slate-400 font-mono">
              <span>Recesso Extremo (-30%)</span>
              <span>Histórico Padrão</span>
              <span>Expansão Forte (+40%)</span>
            </div>
          </div>

          {/* Expense Slider */}
          <div className="space-y-2 bg-white dark:bg-slate-900/50 p-4 rounded-xl border border-slate-100 dark:border-slate-800/40">
            <div className="flex justify-between items-center text-xs">
              <span className="font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-rose-500"></span>
                Despesas e Custos Correntes:
              </span>
              <span className={`font-mono font-bold px-2 py-0.5 rounded ${
                expenseFactor > 100 ? 'text-rose-600 bg-rose-50 dark:bg-rose-950/30' : 
                expenseFactor < 100 ? 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/30' : 'text-slate-500'
              }`}>
                {expenseFactor}% {expenseFactor > 100 ? '(Aumento)' : expenseFactor < 100 ? '(Contenção)' : '(Histórico)'}
              </span>
            </div>
            <input
              type="range"
              min="80"
              max="150"
              step="5"
              value={expenseFactor}
              onChange={(e) => setExpenseFactor(Number(e.target.value))}
              className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-lg appearance-none cursor-pointer accent-indigo-600"
            />
            <div className="flex justify-between text-[10px] text-slate-400 font-mono">
              <span>Corte de Gastos (-20%)</span>
              <span>Histórico Padrão</span>
              <span>Inflação/Obras (+50%)</span>
            </div>
          </div>
        </div>

        {/* Quick Presets */}
        <div className="flex flex-wrap items-center gap-2 pt-1 border-t dark:border-slate-800/60">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mr-1">Predefinições de Estresse:</span>
          <button
            onClick={() => { setIncomeFactor(80); setExpenseFactor(100); }}
            className="text-[10px] font-semibold bg-slate-200/60 dark:bg-slate-850 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 px-2.5 py-1 rounded-lg hover:bg-slate-200 transition-all border border-slate-200/20"
          >
            Sazonalidade de Férias (-20% Entradas)
          </button>
          <button
            onClick={() => { setIncomeFactor(100); setExpenseFactor(125); }}
            className="text-[10px] font-semibold bg-slate-200/60 dark:bg-slate-850 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 px-2.5 py-1 rounded-lg hover:bg-slate-200 transition-all border border-slate-200/20"
          >
            Inflação de Custos (+25% Despesas)
          </button>
          <button
            onClick={() => { setIncomeFactor(115); setExpenseFactor(90); }}
            className="text-[10px] font-semibold bg-slate-200/60 dark:bg-slate-850 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 px-2.5 py-1 rounded-lg hover:bg-slate-200 transition-all border border-slate-200/20"
          >
            Superávit Otimista (+15% Entradas / -10% Gastos)
          </button>
        </div>
      </div>

      {/* Warning/Alert if deficit is detected */}
      {(projections.p30.isDeficit || projections.p60.isDeficit || projections.p90.isDeficit) && (
        <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/20 text-amber-800 dark:text-amber-400 border border-amber-200 dark:border-amber-900/30 flex gap-3 animate-fade-in" id="projected-deficit-banner">
          <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5 animate-bounce" />
          <div>
            <p className="font-bold text-xs">Alerta de Insuficiência de Caixa!</p>
            <p className="text-[11px] mt-0.5">
              O fluxo projetado detectou que o saldo operacional consolidado poderá atingir níveis negativos dentro do horizonte de 90 dias. Recomendamos revisar despesas não urgentes ou promover campanhas especiais de arrecadação.
            </p>
          </div>
        </div>
      )}

      {/* Main 30, 60, 90 columns overview */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* 30 Days */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex justify-between items-center pb-2 border-b dark:border-slate-800">
            <div>
              <h3 className="font-bold text-xs text-slate-400 uppercase">Projeção 30 Dias</h3>
              <span className="text-[10px] text-slate-400">Até {new Date(new Date().getTime() + 30 * 24 * 60 * 60 * 1000).toLocaleDateString('pt-BR')}</span>
            </div>
            <span className="text-xs bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 font-bold px-2 py-0.5 rounded-full">Próximo Mês</span>
          </div>

          <div className="space-y-2.5">
            <div className="flex justify-between text-xs">
              <span className="text-slate-500">Saldo Atual Líquido</span>
              <span className="font-semibold text-slate-700 dark:text-slate-300">{formatCurrency(currentLiquidBalance)}</span>
            </div>
            <div className="flex justify-between text-xs">
              <span className="text-emerald-600 flex items-center gap-0.5"><ArrowUpRight className="h-3.5 w-3.5" /> Entradas Previstas</span>
              <span className="font-bold text-emerald-600">+{formatCurrency(projections.p30.entries)}</span>
            </div>
            <div className="flex justify-between text-xs">
              <span className="text-red-500 flex items-center gap-0.5"><ArrowDownLeft className="h-3.5 w-3.5" /> Saídas Previstas</span>
              <span className="font-bold text-red-500">-{formatCurrency(projections.p30.exits)}</span>
            </div>
            <div className="pt-2 border-t dark:border-slate-800 flex justify-between items-center">
              <span className="text-xs font-bold text-slate-500">Saldo Projetado</span>
              <span className={`text-sm font-extrabold ${projections.p30.balance >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>
                {formatCurrency(projections.p30.balance)}
              </span>
            </div>
          </div>
        </div>

        {/* 60 Days */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex justify-between items-center pb-2 border-b dark:border-slate-800">
            <div>
              <h3 className="font-bold text-xs text-slate-400 uppercase">Projeção 60 Dias</h3>
              <span className="text-[10px] text-slate-400">Até {new Date(new Date().getTime() + 60 * 24 * 60 * 60 * 1000).toLocaleDateString('pt-BR')}</span>
            </div>
            <span className="text-xs bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 font-bold px-2 py-0.5 rounded-full">Bimestral</span>
          </div>

          <div className="space-y-2.5">
            <div className="flex justify-between text-xs">
              <span className="text-slate-500">Saldo Atual Líquido</span>
              <span className="font-semibold text-slate-700 dark:text-slate-300">{formatCurrency(currentLiquidBalance)}</span>
            </div>
            <div className="flex justify-between text-xs">
              <span className="text-emerald-600 flex items-center gap-0.5"><ArrowUpRight className="h-3.5 w-3.5" /> Entradas Previstas</span>
              <span className="font-bold text-emerald-600">+{formatCurrency(projections.p60.entries)}</span>
            </div>
            <div className="flex justify-between text-xs">
              <span className="text-red-500 flex items-center gap-0.5"><ArrowDownLeft className="h-3.5 w-3.5" /> Saídas Previstas</span>
              <span className="font-bold text-red-500">-{formatCurrency(projections.p60.exits)}</span>
            </div>
            <div className="pt-2 border-t dark:border-slate-800 flex justify-between items-center">
              <span className="text-xs font-bold text-slate-500">Saldo Projetado</span>
              <span className={`text-sm font-extrabold ${projections.p60.balance >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>
                {formatCurrency(projections.p60.balance)}
              </span>
            </div>
          </div>
        </div>

        {/* 90 Days */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex justify-between items-center pb-2 border-b dark:border-slate-800">
            <div>
              <h3 className="font-bold text-xs text-slate-400 uppercase">Projeção 90 Dias</h3>
              <span className="text-[10px] text-slate-400">Até {new Date(new Date().getTime() + 90 * 24 * 60 * 60 * 1000).toLocaleDateString('pt-BR')}</span>
            </div>
            <span className="text-xs bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 font-bold px-2 py-0.5 rounded-full">Trimestral</span>
          </div>

          <div className="space-y-2.5">
            <div className="flex justify-between text-xs">
              <span className="text-slate-500">Saldo Atual Líquido</span>
              <span className="font-semibold text-slate-700 dark:text-slate-300">{formatCurrency(currentLiquidBalance)}</span>
            </div>
            <div className="flex justify-between text-xs">
              <span className="text-emerald-600 flex items-center gap-0.5"><ArrowUpRight className="h-3.5 w-3.5" /> Entradas Previstas</span>
              <span className="font-bold text-emerald-600">+{formatCurrency(projections.p90.entries)}</span>
            </div>
            <div className="flex justify-between text-xs">
              <span className="text-red-500 flex items-center gap-0.5"><ArrowDownLeft className="h-3.5 w-3.5" /> Saídas Previstas</span>
              <span className="font-bold text-red-500">-{formatCurrency(projections.p90.exits)}</span>
            </div>
            <div className="pt-2 border-t dark:border-slate-800 flex justify-between items-center">
              <span className="text-xs font-bold text-slate-500">Saldo Projetado</span>
              <span className={`text-sm font-extrabold ${projections.p90.balance >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>
                {formatCurrency(projections.p90.balance)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Projected curve chart */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-4">
        <div>
          <h3 className="text-xs font-bold text-slate-600 dark:text-slate-400">Curva de Liquidez Cumulativa Projetada</h3>
          <p className="text-[10px] text-slate-400">Linha contínua simulando a flutuação do caixa total com base nos recebimentos correntes.</p>
        </div>

        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 10, right: 30, left: 10, bottom: 0 }}>
              <defs>
                <linearGradient id="colorSaldo" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.25}/>
                  <stop offset="95%" stopColor="#4f46e5" stopOpacity={0}/>
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" className="stroke-slate-100 dark:stroke-slate-800" />
              <XAxis dataKey="name" stroke="#94a3b8" style={{ fontSize: '10px' }} />
              <YAxis stroke="#94a3b8" style={{ fontSize: '10px' }} />
              <Tooltip 
                formatter={(val: number) => [formatCurrency(val), "Valor"]} 
                contentStyle={{ borderRadius: '12px', fontSize: '11px', border: '1px solid #e2e8f0', background: '#ffffff', color: '#1e293b' }}
              />
              <Legend verticalAlign="top" height={36} wrapperStyle={{ fontSize: '11px' }} />
              <Area 
                type="monotone" 
                dataKey="saldo" 
                stroke="#4f46e5" 
                fillOpacity={1} 
                fill="url(#colorSaldo)" 
                strokeWidth={3} 
                name="Saldo Operacional Projetado" 
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
