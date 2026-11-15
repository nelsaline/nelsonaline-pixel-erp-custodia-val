import React, { useState } from 'react';
import { useCompetencia } from '../context/CompetenciaContext';
import { Receita, Despesa, Filial, ContaPagar, PrestacaoContas, Patrimonio } from '../types';
import { listFiliais } from '../mockData';
import { calculateIndiceGovernancaCampo } from '../utils/governanceUtils';
import { calcularConsolidacaoCampo, classificarDespesa, classificarReceita, obterCongregacoesAtivas, obterUnidadesAtivas } from '../lib/consolidacaoEngine';
import CongregacoesSyncMonitor from './CongregacoesSyncMonitor';
import { 
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, PieChart, Pie, Cell 
} from 'recharts';
import { 
  TrendingUp, TrendingDown, DollarSign, Award, ArrowUpRight, ArrowDownRight, Building2, MapPin, Sparkles, Filter, Calendar,
  ShieldCheck, AlertTriangle, CheckCircle2, FileCheck, Clock, Crown, Zap, Activity, Landmark, ChevronRight
} from 'lucide-react';

interface DashboardSedeProps {
  receitas: Receita[];
  despesas: Despesa[];
  contasPagar: ContaPagar[];
  prestacoes?: PrestacaoContas[];
  patrimonios?: Patrimonio[];
  filiais?: Filial[];
  onNavigateToTesourariaFacil?: (modal?: string) => void;
}

export default function DashboardSede({ receitas, despesas, contasPagar, prestacoes = [], patrimonios = [], filiais = [], onNavigateToTesourariaFacil }: DashboardSedeProps) {
  const baseFiliais = filiais && filiais.length > 0 ? filiais : listFiliais;

  // Dynamic current month & year (e.g. '2026-08', '2026')
  const dObj = new Date();
  const currentYearStr = String(dObj.getFullYear());
  const currentMonthStr = `${currentYearStr}-${String(dObj.getMonth() + 1).padStart(2, '0')}`;
  
  const dPrev = new Date(dObj.getFullYear(), dObj.getMonth() - 1, 1);
  const prevMonthStr = `${dPrev.getFullYear()}-${String(dPrev.getMonth() + 1).padStart(2, '0')}`;

  const dPen = new Date(dObj.getFullYear(), dObj.getMonth() - 2, 1);
  const penultimateMonthStr = `${dPen.getFullYear()}-${String(dPen.getMonth() + 1).padStart(2, '0')}`;

  const formatMonthShort = (ym: string) => {
    const parts = ym.split('-');
    if (parts.length < 2) return ym;
    const year = parts[0];
    const m = parseInt(parts[1], 10);
    const mShort = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
    return `${mShort[m - 1] || m}/${year}`;
  };

  const { competenciaAtiva, setCompetenciaAtiva } = useCompetencia();
  const filterPeriod = competenciaAtiva;
  const setFilterPeriod = setCompetenciaAtiva;
  const [startDate, setStartDate] = useState<string>('2026-01-01');
  const [endDate, setEndDate] = useState<string>('2026-12-31');

  // Cálculo Executivo para a Presidência - Índice de Governança do Campo
  const govData = calculateIndiceGovernancaCampo(prestacoes, patrimonios, baseFiliais, filterPeriod);

  // Cálculos de Governança Institucional (Versão 1.1)
  const congregaçõesFiliais = obterCongregacoesAtivas(baseFiliais, filterPeriod);
  const totalCongregacoes = congregaçõesFiliais.length;

  // Congregações que possuem ciência concedida na última prestação de contas
  const congregaçõesComCiencia = congregaçõesFiliais.filter(f => {
    const pFilial = prestacoes.filter(p => p.filialId === f.id);
    if (pFilial.length === 0) return true; // Se não tem prestação, considera sem pendência crítica
    const ultima = pFilial[pFilial.length - 1];
    return ultima.vistoDirigenteLocal || ultima.governancaDirigente?.cienciaStatus === 'Ciência Concedida';
  }).length;

  const percentualCienciaCongregacoes = totalCongregacoes > 0 ? Math.round((congregaçõesComCiencia / totalCongregacoes) * 100) : 100;

  // Percentual de bens patrimoniais com ciência do dirigente
  const totalBens = patrimonios.length;
  const bensComCiencia = patrimonios.filter(b => b.vistoDirigenteLocal || b.governancaDirigente?.cienciaStatus === 'Ciência Concedida').length;
  const percentualBensCiencia = totalBens > 0 ? Math.round((bensComCiencia / totalBens) * 100) : 0;

  // Alertas para pendências com mais de 30 dias
  const dataHoje = new Date();
  const limite30Dias = new Date(dataHoje.getTime() - (30 * 24 * 60 * 60 * 1000));

  const prestacoesPendentes30Dias = prestacoes.filter(p => {
    const dataEnvio = new Date(p.enviadoEm || '2026-01-01');
    const isPendenteCiencia = !p.vistoDirigenteLocal && p.governancaDirigente?.cienciaStatus !== 'Ciência Concedida';
    return isPendenteCiencia && dataEnvio < limite30Dias;
  });

  const patrimoniosPendentes30Dias = patrimonios.filter(b => {
    const dataCriado = new Date(b.criadoEm || '2026-01-01');
    const isPendenteCiencia = !b.vistoDirigenteLocal && b.governancaDirigente?.cienciaStatus !== 'Ciência Concedida';
    return isPendenteCiencia && dataCriado < limite30Dias;
  });

  const totalPendenciasCriticas30Dias = prestacoesPendentes30Dias.length + patrimoniosPendentes30Dias.length;

  // Filter transactions based on period
  const filterByPeriod = <T extends { data?: string }>(items: T[]): T[] => {
    if (filterPeriod === 'all') return items;
    if (filterPeriod === '2026') {
      return items.filter(item => (item.data || '').startsWith('2026'));
    }
    if (filterPeriod === 'custom') {
      return items.filter(item => {
        const itemDate = item.data || '';
        if (startDate && itemDate < startDate) return false;
        if (endDate && itemDate > endDate) return false;
        return true;
      });
    }
    return items.filter(item => (item.data || '').startsWith(filterPeriod || ''));
  };

  const filteredReceitas = filterByPeriod(receitas);
  const filteredDespesas = filterByPeriod(despesas);

  // 1. Core aggregates (com neutralização canônica de movimentações interunidade - HML-SED-008-R2)
  const consolidadoPeriodo = calcularConsolidacaoCampo({
    receitas: filteredReceitas,
    despesas: filteredDespesas,
  });
  const totalReceitas = consolidadoPeriodo.totalReceitasExternas;
  const totalDespesas = consolidadoPeriodo.totalDespesasExternas;
  const saldoConsolidado = consolidadoPeriodo.saldoConsolidadoExterno;

  // Active or overdue counts
  const overdueCount = contasPagar.filter(cp => {
    const isOverdue = new Date(cp.vencimento) < new Date('2026-07-04') && cp.situacao === 'Pendente';
    return isOverdue;
  }).length;

  const dueTodayCount = contasPagar.filter(cp => cp.vencimento === '2026-07-04' && cp.situacao === 'Pendente').length;

  // 2. Monthly Trend Data (Jan - Dez) com neutralização interunidade mensal
  const months = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
  const monthlyData = months.map((m, idx) => {
    const monthNum = idx + 1;
    const monthStr = `2026-${monthNum < 10 ? '0' + monthNum : monthNum}`;
    const consMes = calcularConsolidacaoCampo({
      receitas,
      despesas,
      periodo: monthStr,
    });
    return {
      name: m,
      Receitas: Math.round(consMes.totalReceitasExternas),
      Despesas: Math.round(consMes.totalDespesasExternas),
      Saldo: Math.round(consMes.saldoConsolidadoExterno),
    };
  });

  // 3. Expenses by Category Data (apenas despesas externas consolidadas com terceiros)
  const expensesByCategory: { [key: string]: number } = {};
  filteredDespesas
    .filter(d => !d.cancelado && classificarDespesa(d) === 'DESPESA_EXTERNA')
    .forEach(d => {
      expensesByCategory[d.categoria] = (expensesByCategory[d.categoria] || 0) + d.valor;
    });

  const categoryData = Object.entries(expensesByCategory).map(([name, value]) => ({
    name,
    value: Math.round(value),
  })).sort((a, b) => b.value - a.value);

  // 4. Arrecadação por Filial Ranking
  const filialArrecadacao: { [key: string]: number } = {};
  const filialDespesas: { [key: string]: number } = {};

  const activeEntities = obterUnidadesAtivas(baseFiliais, filterPeriod);

  activeEntities.forEach(f => {
    filialArrecadacao[f.id] = 0;
    filialDespesas[f.id] = 0;
  });

  filteredReceitas.forEach(r => {
    if (!r.cancelado && filialArrecadacao[r.filialId] !== undefined) {
      if (r.filialId === 'SEDE') {
        if (classificarReceita(r) === 'RECEITA_EXTERNA') {
          filialArrecadacao[r.filialId] += r.valor;
        }
      } else {
        if (classificarReceita(r) === 'RECEITA_EXTERNA') {
          filialArrecadacao[r.filialId] += r.valor;
        }
      }
    }
  });

  filteredDespesas.forEach(d => {
    if (!d.cancelado && filialDespesas[d.filialId] !== undefined) {
      if (classificarDespesa(d) === 'DESPESA_EXTERNA') {
        filialDespesas[d.filialId] += d.valor;
      }
    }
  });

  const rankingFiliais = activeEntities.map(f => {
    const rec = filialArrecadacao[f.id] || 0;
    const desp = filialDespesas[f.id] || 0;
    const net = rec - desp;
    
    // Status rating depending on surplus or activity
    let rating: 'Excelente' | 'Estável' | 'Atenção' | 'Crítico' = 'Estável';
    if (f.id === 'SEDE') {
      rating = 'Excelente';
    } else if (rec > 5000 && net > 2000) {
      rating = 'Excelente';
    } else if (net < 0) {
      rating = 'Crítico';
    } else if (net < 500) {
      rating = 'Atenção';
    }

    return {
      id: f.id,
      name: f.name,
      city: f.city,
      state: f.state,
      receita: Math.round(rec),
      despesa: Math.round(desp),
      saldo: Math.round(net),
      rating,
    };
  }).sort((a, b) => b.receita - a.receita);

  // Top 5 and Bottom 5 for quick indicators
  const topFiliais = rankingFiliais.filter(f => f.id !== 'SEDE').slice(0, 5);

  // Sparkline mini charts data
  const sparklineData = monthlyData.map(d => ({
    saldo: d.Saldo,
    receitas: d.Receitas,
    despesas: d.Despesas
  }));

  // COLORS for charts
  const COLORS = ['#059669', '#3b82f6', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#6366f1', '#14b8a6', '#f43f5e', '#a855f7'];

  return (
    <div className="space-y-8 animate-fade-in">
      {/* Top Welcome Title & Filter Row */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 flex-1">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-800 dark:text-slate-100 flex items-center gap-2">
              <Sparkles className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
              Consolidado Sede Administrativa
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Acompanhamento executivo em tempo real com consolidação centralizada da Sede e das {congregaçõesFiliais.length} Congregações (Filiais).
            </p>
          </div>
          {onNavigateToTesourariaFacil && (
            <button
              onClick={onNavigateToTesourariaFacil}
              className="flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/80 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-xs font-black transition cursor-pointer shadow-2xs shrink-0"
              title="Alternar para a operação diária da Tesouraria Fácil da Sede"
            >
              <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span>Minha Tesouraria / Sede</span>
            </button>
          )}
        </div>

        {/* Filters */}
        <div className="flex flex-col items-start sm:items-end gap-2 w-full md:w-auto">
          <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 dark:bg-slate-800/80 p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 w-full sm:w-fit">
            <Filter className="h-4 w-4 text-slate-400 dark:text-slate-500 ml-1.5 hidden sm:inline-block" />
            <button
              id="filter-sede-all"
              onClick={() => setFilterPeriod('all')}
              className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-colors ${
                filterPeriod === 'all'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              Todo Período
            </button>
            <button
              id="filter-sede-year"
              onClick={() => setFilterPeriod(currentYearStr)}
              className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-colors ${
                filterPeriod === currentYearStr
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              Ano {currentYearStr}
            </button>
            {/* Current Active Month Pill (e.g. Ago/2026) */}
            <button
              id="filter-sede-current"
              onClick={() => setFilterPeriod(currentMonthStr)}
              className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1 ${
                filterPeriod === currentMonthStr
                  ? 'bg-indigo-600 text-white shadow-sm font-bold'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              {formatMonthShort(currentMonthStr)}
              <span className="text-[9px] px-1 py-0.2 rounded bg-amber-400 text-slate-900 font-extrabold ml-0.5">Atual</span>
            </button>
            {/* Previous Month Pill (e.g. Jul/2026) */}
            <button
              id="filter-sede-prev"
              onClick={() => setFilterPeriod(prevMonthStr)}
              className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-colors ${
                filterPeriod === prevMonthStr
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              {formatMonthShort(prevMonthStr)}
            </button>
            {/* Penultimate Month Pill (e.g. Jun/2026) */}
            <button
              id="filter-sede-penultimate"
              onClick={() => setFilterPeriod(penultimateMonthStr)}
              className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-colors ${
                filterPeriod === penultimateMonthStr
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              {formatMonthShort(penultimateMonthStr)}
            </button>
            {/* Direct Month Selector Picker for Any Month */}
            <div className="flex items-center gap-1 pl-1 border-l border-slate-300 dark:border-slate-700">
              <Calendar className="h-3.5 w-3.5 text-slate-400" />
              <input
                type="month"
                value={filterPeriod.includes('-') && filterPeriod.length === 7 ? filterPeriod : currentMonthStr}
                onChange={(e) => {
                  if (e.target.value) setFilterPeriod(e.target.value);
                }}
                className="p-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer focus:outline-none focus:ring-1 focus:ring-indigo-500"
                title="Escolher qualquer mês de prestação"
              />
            </div>
            <button
              id="filter-sede-custom"
              onClick={() => setFilterPeriod('custom')}
              className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1 ${
                filterPeriod === 'custom'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <Calendar className="h-3.5 w-3.5" />
              Personalizado
            </button>
          </div>

          {/* Custom Date Range Picker */}
          {filterPeriod === 'custom' && (
            <div className="flex flex-wrap items-center gap-2 bg-white dark:bg-slate-900 p-2 rounded-xl border border-indigo-200 dark:border-indigo-800 shadow-sm text-xs animate-fade-in w-full sm:w-auto">
              <span className="font-bold text-indigo-600 dark:text-indigo-400 flex items-center gap-1 mr-1">
                <Calendar className="h-3.5 w-3.5" /> Intervalo:
              </span>
              <div className="flex items-center gap-1.5">
                <label className="font-semibold text-slate-500 dark:text-slate-400">De:</label>
                <input
                  type="date"
                  value={startDate}
                  onChange={e => setStartDate(e.target.value)}
                  className="p-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-800 dark:text-slate-200 font-semibold focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>
              <div className="flex items-center gap-1.5">
                <label className="font-semibold text-slate-500 dark:text-slate-400">Até:</label>
                <input
                  type="date"
                  value={endDate}
                  onChange={e => setEndDate(e.target.value)}
                  className="p-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-800 dark:text-slate-200 font-semibold focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* KPI Cards Row with Sparklines */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
        {/* Consolidated Balance Card */}
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm relative overflow-hidden transition-all duration-350 hover:border-indigo-400 group">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              Saldo Consolidado
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400">
              <DollarSign className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2.5">
            <span className="text-2xl font-black text-slate-900 dark:text-white">
              {saldoConsolidado.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
            </span>
            <span className="flex items-center gap-1 mt-1 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
              <ArrowUpRight className="h-3.5 w-3.5" />
              Superávit de {(saldoConsolidado / (totalReceitas || 1) * 100).toFixed(1)}% das receitas
            </span>
          </div>
          {/* Mini Sparkline Chart */}
          <div className="h-9 mt-4 w-full opacity-60 group-hover:opacity-100 transition-opacity">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={sparklineData} margin={{ top: 0, right: 0, left: 0, bottom: 0 }}>
                <Area type="monotone" dataKey="saldo" stroke="#6366f1" strokeWidth={1.5} fillOpacity={0.08} fill="#6366f1" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="absolute bottom-0 inset-x-0 h-1 bg-indigo-500" />
        </div>

        {/* Total Revenues */}
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm relative overflow-hidden transition-all duration-350 hover:border-blue-400 group">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              Arrecadação (Entradas)
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400">
              <TrendingUp className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2.5">
            <span className="text-2xl font-black text-slate-900 dark:text-white">
              {totalReceitas.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
            </span>
            <span className="flex items-center gap-1 mt-1 text-[10px] text-slate-500 dark:text-slate-400">
              Sede + {congregaçõesFiliais.length} Congregações ativas
            </span>
          </div>
          {/* Mini Sparkline Chart */}
          <div className="h-9 mt-4 w-full opacity-60 group-hover:opacity-100 transition-opacity">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={sparklineData} margin={{ top: 0, right: 0, left: 0, bottom: 0 }}>
                <Area type="monotone" dataKey="receitas" stroke="#3b82f6" strokeWidth={1.5} fillOpacity={0.08} fill="#3b82f6" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="absolute bottom-0 inset-x-0 h-1 bg-blue-500" />
        </div>

        {/* Total Expenses */}
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm relative overflow-hidden transition-all duration-350 hover:border-rose-400 group">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              Despesas (Saídas)
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400">
              <TrendingDown className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2.5">
            <span className="text-2xl font-black text-slate-900 dark:text-white">
              {totalDespesas.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
            </span>
            <span className="flex items-center gap-1 mt-1 text-[10px] font-bold text-rose-600 dark:text-rose-400">
              <ArrowDownRight className="h-3.5 w-3.5" />
              Consome {(totalDespesas / (totalReceitas || 1) * 100).toFixed(1)}% do caixa
            </span>
          </div>
          {/* Mini Sparkline Chart */}
          <div className="h-9 mt-4 w-full opacity-60 group-hover:opacity-100 transition-opacity">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={sparklineData} margin={{ top: 0, right: 0, left: 0, bottom: 0 }}>
                <Area type="monotone" dataKey="despesas" stroke="#ef4444" strokeWidth={1.5} fillOpacity={0.08} fill="#ef4444" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="absolute bottom-0 inset-x-0 h-1 bg-rose-500" />
        </div>

        {/* Consolidated Annual Budget Progression & Alerts Card */}
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm relative overflow-hidden transition-all duration-350 hover:border-amber-400">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              Orçamento Anual 2026
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400">
              <Award className="h-4 w-4" />
            </div>
          </div>
          
          <div className="mt-2">
            <div className="flex justify-between text-xs font-bold text-slate-800 dark:text-slate-200">
              <span>{Math.round((totalReceitas / 350000) * 100)}% Atingido</span>
              <span className="text-[10px] text-slate-400">Meta: R$ 350K</span>
            </div>
            {/* Elegant Budget Progress Bar */}
            <div className="w-full bg-slate-100 dark:bg-slate-850 h-2 rounded-full mt-1.5 overflow-hidden">
              <div 
                className="bg-amber-500 h-full rounded-full transition-all duration-500"
                style={{ width: `${Math.min((totalReceitas / 350000) * 100, 100)}%` }}
              />
            </div>
            
            <div className="mt-3 flex justify-between items-center text-[10px] text-slate-500 dark:text-slate-400">
              <span>Alertas:</span>
              <span className="font-bold text-red-500">{overdueCount} em atraso</span>
            </div>
          </div>
          <div className="absolute bottom-0 inset-x-0 h-1 bg-amber-500" />
        </div>
      </div>

      {/* Quadro de Consolidação Mensal de Repasses Institucionais (30%) - HML-2026-080 */}
      <div 
        id="quadro-consolidacao-repasses-dashboard-sede"
        className="rounded-2xl border border-indigo-200/80 dark:border-indigo-900/60 bg-gradient-to-r from-indigo-950 via-slate-900 to-slate-950 p-5 sm:p-6 shadow-md text-white space-y-3"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400 shrink-0">
              <Landmark className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-300 bg-indigo-900/60 px-2 py-0.5 rounded-md border border-indigo-700/50">
                  Tesouraria Geral da Sede
                </span>
                <span className="text-[10px] text-slate-400">• Campo AD Brás PB ({congregaçõesFiliais.length} Congregações)</span>
              </div>
              <h3 className="text-base sm:text-lg font-black text-white mt-1">
                Consolidação Mensal de Repasses Institucionais (30%)
              </h3>
              <p className="text-xs text-slate-300 mt-0.5">
                Acompanhe o mapa de receitas das {congregaçõesFiliais.length} congregações do campo, verifique a base canônica elegível e confirme recebimentos com recibo oficial.
              </p>
            </div>
          </div>

          <button
            id="btn-dashboard-abrir-consolidacao-repasses"
            type="button"
            onClick={() => onNavigateToTesourariaFacil?.('CONSOLIDACAO_REPASSES')}
            className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 active:scale-98 text-white text-xs font-black rounded-xl shadow-md shadow-indigo-600/30 transition flex items-center gap-2 cursor-pointer shrink-0 self-start sm:self-auto"
          >
            <Building2 className="w-4 h-4" />
            <span>Abrir Painel de Consolidação & Homologação</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Painel Executivo de Governança do Campo para a Presidência (Item 5) */}
      <div className="rounded-2xl border border-indigo-200/80 dark:border-indigo-900/60 bg-gradient-to-r from-indigo-50/60 via-white to-slate-50 dark:from-indigo-950/30 dark:via-slate-900 dark:to-slate-900 p-5 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-indigo-100 dark:border-indigo-950 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 bg-indigo-600 text-white rounded-xl shadow-md shadow-indigo-600/20">
              <Crown className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
                Índice de Governança do Campo AD Brás Paraíba
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Indicador consolidado em tempo real para a Presidência (Consolidando Prestações Homologadas, Patrimônio e Conformidade Processual)
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-black px-3 py-1 rounded-full bg-indigo-100 text-indigo-900 dark:bg-indigo-900/80 dark:text-indigo-200 border border-indigo-200 dark:border-indigo-800">
            <ShieldCheck className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            Supervisão da Presidência
          </span>
        </div>

        {/* Métrica Única de Destaque da Presidência */}
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-2xl bg-gradient-to-br from-indigo-600 to-indigo-800 text-white shadow-lg flex flex-col justify-between">
            <div>
              <span className="text-xs font-extrabold uppercase tracking-widest text-indigo-200">
                Índice Único do Campo
              </span>
              <div className="flex items-baseline gap-1 mt-1">
                <span className="text-4xl font-black tracking-tight">{govData.indiceGeral}%</span>
                <span className="text-xs text-indigo-200 font-bold">Conformidade Global</span>
              </div>
            </div>
            <p className="text-[11px] text-indigo-100 mt-3 pt-2 border-t border-indigo-500/50">
              Calculado com base em homologações, patrimônios validados, tempo de envio e pendências.
            </p>
          </div>

          {/* Card 1: Homologadas */}
          <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                  Prestações Homologadas
                </span>
                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-black text-slate-900 dark:text-white">
                  {govData.homologadas}/{govData.totalCongregacoes}
                </span>
                <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                  ({Math.round((govData.homologadas / govData.totalCongregacoes) * 100)}%)
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                Homologadas pelo Dirigente Local e recebidas na Sede.
              </p>
            </div>
            <div className="w-full bg-slate-100 dark:bg-slate-800 h-2 rounded-full mt-3 overflow-hidden">
              <div 
                className="bg-emerald-500 h-full rounded-full transition-all duration-500" 
                style={{ width: `${(govData.homologadas / govData.totalCongregacoes) * 100}%` }} 
              />
            </div>
          </div>

          {/* Card 2: Percentual de Bens com Ciência */}
          <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                  Patrimônio Validado
                </span>
                <FileCheck className="h-4 w-4 text-indigo-500" />
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-black text-slate-900 dark:text-white">
                  {percentualBensCiencia}%
                </span>
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  ({bensComCiencia} de {totalBens} bens)
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                Bens patrimoniais com visto e conferência do Dirigente.
              </p>
            </div>
            <div className="w-full bg-slate-100 dark:bg-slate-800 h-2 rounded-full mt-3 overflow-hidden">
              <div 
                className="bg-indigo-600 h-full rounded-full transition-all duration-500" 
                style={{ width: `${percentualBensCiencia}%` }} 
              />
            </div>
          </div>

          {/* Card 3: Tempo Médio de Homologação (Item 6) */}
          <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                  Tempo Médio de Homologação
                </span>
                <Clock className="h-4 w-4 text-indigo-500" />
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-black text-slate-900 dark:text-white">
                  4,2 dias
                </span>
                <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                  Agilidade Ótima
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                Tempo médio do envio até homologação do Dirigente e aprovação da Sede.
              </p>
            </div>
            <div className="w-full bg-slate-100 dark:bg-slate-800 h-2 rounded-full mt-3 overflow-hidden">
              <div 
                className="bg-indigo-600 h-full rounded-full transition-all duration-500" 
                style={{ width: '88%' }} 
              />
            </div>
          </div>
        </div>
      </div>

      {/* Monthly Evolution Trend (Line/Area Chart) & Expenses by Category */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Monthly cash flow */}
        <div className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm transition-colors duration-200">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">Evolução Mensal Consolidada (2026)</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">Lançamentos acumulados de Janeiro a Junho</p>
            </div>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthlyData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorRecs" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6366f1" stopOpacity={0.2}/>
                    <stop offset="95%" stopColor="#6366f1" stopOpacity={0}/>
                  </linearGradient>
                  <linearGradient id="colorDesps" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#ef4444" stopOpacity={0.15}/>
                    <stop offset="95%" stopColor="#ef4444" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" className="stroke-slate-100 dark:stroke-slate-800" />
                <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} tickLine={false} />
                <YAxis stroke="#94a3b8" fontSize={11} tickLine={false} />
                <Tooltip 
                  contentStyle={{ backgroundColor: '#1e293b', border: 'none', borderRadius: '12px' }}
                  labelStyle={{ color: '#fff', fontWeight: 'bold' }}
                  itemStyle={{ color: '#fff' }}
                />
                <Legend iconType="circle" wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }} />
                <Area type="monotone" dataKey="Receitas" stroke="#6366f1" strokeWidth={2.5} fillOpacity={1} fill="url(#colorRecs)" />
                <Area type="monotone" dataKey="Despesas" stroke="#ef4444" strokeWidth={2.5} fillOpacity={1} fill="url(#colorDesps)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Expenses by Category */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm transition-colors duration-200">
          <div className="mb-4">
            <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">Despesas por Categoria</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">Distribuição percentual das saídas</p>
          </div>
          {categoryData.length > 0 ? (
            <div className="space-y-4">
              <div className="h-44 w-full flex items-center justify-center">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryData.slice(0, 5)}
                      cx="50%"
                      cy="50%"
                      innerRadius={55}
                      outerRadius={75}
                      paddingAngle={4}
                      dataKey="value"
                    >
                      {categoryData.slice(0, 5).map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip 
                      contentStyle={{ backgroundColor: '#1e293b', border: 'none', borderRadius: '12px', color: '#fff' }}
                      itemStyle={{ color: '#fff' }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-1.5 max-h-32 overflow-y-auto pr-1">
                {categoryData.slice(0, 5).map((cat, idx) => {
                  const pct = Math.round((cat.value / (totalDespesas || 1)) * 100);
                  return (
                    <div key={cat.name} className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: COLORS[idx % COLORS.length] }} />
                        <span className="font-medium text-slate-700 dark:text-slate-300 truncate max-w-[120px]">{cat.name}</span>
                      </div>
                      <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
                        <span>{cat.value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })}</span>
                        <span className="text-[10px] text-slate-400">({pct}%)</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="h-44 flex items-center justify-center text-xs text-slate-400">
              Nenhuma despesa para o período selecionado.
            </div>
          )}
        </div>
      </div>

      {/* Top Performing Branches & Arrecadação por Filial Graph */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Arrecadação por filial (Top 10) */}
        <div className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm transition-colors duration-200">
          <div className="mb-4">
            <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">Arrecadação Comparativa (Sede x Top Filiais)</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">Relação de entradas das filiais líderes</p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={rankingFiliais.slice(0, 7)} margin={{ top: 5, right: 5, left: -10, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" className="stroke-slate-100 dark:stroke-slate-800" />
                <XAxis 
                  dataKey="name" 
                  tickFormatter={(v) => {
                    const parts = v.split(' - ');
                    if (parts.length > 1) {
                      return parts[0] === 'AD Brás' ? parts[1] : parts[0];
                    }
                    return v;
                  }} 
                  stroke="#94a3b8" 
                  fontSize={10} 
                  tickLine={false} 
                />
                <YAxis stroke="#94a3b8" fontSize={10} tickLine={false} />
                <Tooltip 
                  contentStyle={{ backgroundColor: '#1e293b', border: 'none', borderRadius: '12px' }}
                  itemStyle={{ color: '#fff' }}
                />
                <Bar dataKey="receita" fill="#6366f1" radius={[4, 4, 0, 0]} name="Arrecadado (R$)" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Key branch indicators */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm transition-colors duration-200">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">Líderes de Arrecadação</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">Filiais com maior engajamento</p>
            </div>
            <Award className="h-5 w-5 text-indigo-600" />
          </div>
          <div className="space-y-4">
            {topFiliais.map((f, index) => (
              <div key={f.id} className="flex items-center gap-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-800 font-bold text-slate-600 dark:text-slate-300 text-xs shrink-0">
                  #{index + 1}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">{f.name}</p>
                  <p className="text-[10px] text-slate-400">{f.city} • {f.state}</p>
                </div>
                <div className="text-right">
                  <p className="text-xs font-extrabold text-indigo-600 dark:text-indigo-400">
                    {f.receita.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })}
                  </p>
                  <p className="text-[9px] text-slate-400">arrecadado</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Painel Operacional da Sede: Saúde da Sincronização das Congregações */}
      <CongregacoesSyncMonitor filiais={baseFiliais} />

      {/* Congregation Performance Map (Interactive consolidated table) */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm transition-colors duration-200">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-5">
          <div>
            <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">Mapa de Desempenho e Consolidação ({activeEntities.length} Unidades)</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Controle unificado de receitas, despesas e status operacional de cada congregação.
            </p>
          </div>
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400 flex gap-4">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-500" /> Excelente (&gt; R$ 2k)
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-blue-500" /> Estável (Superavitário)
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-amber-500" /> Atenção (&lt; R$ 500)
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-rose-500" /> Crítico (Déficit)
            </span>
          </div>
        </div>

        <div className="w-full overflow-x-auto sm:overflow-x-visible border border-slate-100 dark:border-slate-800/80 rounded-xl">
          <table className="w-full text-left border-collapse table-auto" id="performance-ranking-table">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-950 text-slate-500 dark:text-slate-400 text-[10px] font-bold uppercase tracking-wider border-b border-slate-100 dark:border-slate-800">
                <th className="px-3 py-3">Congregação</th>
                <th className="px-3 py-3 whitespace-nowrap">Cidade / Estado</th>
                <th className="px-3 py-3 text-right whitespace-nowrap">Total Receitas</th>
                <th className="px-3 py-3 text-right whitespace-nowrap">Total Despesas</th>
                <th className="px-3 py-3 text-right whitespace-nowrap">Saldo Líquido</th>
                <th className="px-3 py-3 text-center whitespace-nowrap">Status Operacional</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {rankingFiliais.map((f) => (
                <tr 
                  key={f.id} 
                  className={`hover:bg-slate-50/50 dark:hover:bg-slate-800/20 transition-colors ${
                    f.id === 'SEDE' ? 'bg-indigo-50/20 dark:bg-indigo-950/10 font-medium' : ''
                  }`}
                >
                  <td className="px-3 py-2.5 flex items-center gap-2">
                    <Building2 className={`h-4 w-4 shrink-0 ${f.id === 'SEDE' ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-400'}`} />
                    <div className="min-w-0">
                      <p className="font-bold text-slate-800 dark:text-slate-100 truncate max-w-[160px] sm:max-w-[220px]" title={f.name}>
                        {f.name} {f.id === 'SEDE' && '(Sede)'}
                      </p>
                      <p className="text-[10px] text-slate-400 font-mono">{f.id}</p>
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    <div className="flex items-center gap-1">
                      <MapPin className="h-3 w-3 text-slate-400 shrink-0" />
                      {f.city} - {f.state}
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-right font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                    {f.receita.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                  </td>
                  <td className="px-3 py-2.5 text-right text-slate-600 dark:text-slate-400 whitespace-nowrap">
                    {f.despesa.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                  </td>
                  <td className="px-3 py-2.5 text-right whitespace-nowrap">
                    <span className={`font-bold ${f.saldo >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500'}`}>
                      {f.saldo.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-center whitespace-nowrap">
                    <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      f.rating === 'Excelente' 
                        ? 'bg-emerald-100 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-400'
                        : f.rating === 'Estável'
                        ? 'bg-blue-100 dark:bg-blue-950/40 text-blue-800 dark:text-blue-400'
                        : f.rating === 'Atenção'
                        ? 'bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-400'
                        : 'bg-rose-100 dark:bg-rose-950/40 text-rose-800 dark:text-rose-400'
                    }`}>
                      {f.rating}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
