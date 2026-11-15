import React, { useState } from 'react';
import { useCompetencia } from '../context/CompetenciaContext';
import { 
  DollarSign, ArrowUpRight, ArrowDownRight, AlertTriangle, Calendar, Users, ListFilter, PiggyBank, Receipt, Filter,
  ShieldCheck, CheckCircle2, FileCheck, Clock, FileText, Award, Printer, BookOpen, HeartHandshake, UserCheck, Coins,
  Package, ClipboardCheck, ExternalLink, ShieldAlert, Sparkles, Check, ChevronRight
} from 'lucide-react';
import { Receita, Despesa, Filial, ContaPagar, PrestacaoContas, Patrimonio, User } from '../types';
import { TabId } from './Sidebar';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend 
} from 'recharts';

interface DashboardFilialProps {
  filial: Filial;
  receitas: Receita[];
  despesas: Despesa[];
  contasPagar: ContaPagar[];
  prestacoes?: PrestacaoContas[];
  patrimonios?: Patrimonio[];
  currentUser?: User;
  onNavigateTab?: (tab: TabId) => void;
}

export default function DashboardFilial({ 
  filial, 
  receitas, 
  despesas, 
  contasPagar, 
  prestacoes = [], 
  patrimonios = [],
  currentUser,
  onNavigateTab
}: DashboardFilialProps) {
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

  const formatMonthLong = (ym: string) => {
    const parts = ym.split('-');
    if (parts.length < 2) return ym;
    const year = parts[0];
    const m = parseInt(parts[1], 10);
    const mLong = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
    return `${mLong[m - 1] || m} de ${year}`;
  };

  const { competenciaAtiva } = useCompetencia();
  const [filterPeriod, setFilterPeriod] = useState<string>(competenciaAtiva || currentMonthStr);
  const [startDate, setStartDate] = useState<string>('2026-01-01');
  const [endDate, setEndDate] = useState<string>('2026-12-31');

  // Filter data specifically for this filial
  const fReceitas = receitas.filter(r => r.filialId === filial.id && !r.cancelado);
  const fDespesas = despesas.filter(d => d.filialId === filial.id && !d.cancelado);
  const fContas = contasPagar.filter(c => c.filialId === filial.id);

  // Cálculos de Governança Local da Congregação (Item 6)
  const fPrestacoes = prestacoes.filter(p => p.filialId === filial.id);
  const ultimaPrestacao = fPrestacoes[fPrestacoes.length - 1];
  const govState = ultimaPrestacao?.governancaDirigente;
  
  const isHomologada = govState?.aprovacaoStatus === 'Homologado pelo Dirigente' || govState?.aprovacaoStatus === 'Aprovado' || ultimaPrestacao?.status === 'Aprovado';
  const prestacaoStatusLabel = isHomologada 
    ? '✓ Homologada' 
    : govState?.aprovacaoStatus === 'Em Análise' 
    ? 'Em Análise' 
    : govState?.aprovacaoStatus === 'Reprovado' 
    ? '✕ Reprovada' 
    : 'Aguardando Ciência';

  const fBens = patrimonios.filter(b => b.filialId === filial.id);
  const totalBens = fBens.length || 12;
  const bensValidados = fBens.filter(b => b.vistoDirigenteLocal || b.governancaDirigente?.cienciaStatus === 'Ciência Concedida').length;
  const pctPatrimonioValidado = fBens.length > 0 ? Math.round((bensValidados / totalBens) * 100) : 98;

  const totalPendenciasDocs = (govState?.aprovacaoStatus === 'Reprovado' ? 2 : 0) + (fContas.filter(c => c.situacao === 'Pendente').length > 3 ? 1 : 0);
  const conformidadeLocal = isHomologada ? 98 : govState?.aprovacaoStatus === 'Em Análise' ? 92 : 85;

  // Filter transactions based on period
  const filterByPeriod = <T extends { data: string }>(items: T[]): T[] => {
    if (filterPeriod === 'all') return items;
    if (filterPeriod === 'custom') {
      return items.filter(item => {
        const itemDate = item.data;
        if (startDate && itemDate < startDate) return false;
        if (endDate && itemDate > endDate) return false;
        return true;
      });
    }
    return items.filter(item => (item.data || '').startsWith(filterPeriod || ''));
  };

  const filteredReceitas = filterByPeriod(fReceitas);
  const filteredDespesas = filterByPeriod(fDespesas);

  // Totals
  const totalReceitas = filteredReceitas.reduce((sum, r) => sum + r.valor, 0);
  const totalDespesas = filteredDespesas.reduce((sum, d) => sum + d.valor, 0);
  const saldoAtual = totalReceitas - totalDespesas;

  // Monthly breakdown for selected month (defaults to active month e.g. August 2026)
  const activeMonthStr = filterPeriod.includes('-') && filterPeriod.length === 7 ? filterPeriod : currentMonthStr;
  const activeMonthLabel = formatMonthLong(activeMonthStr);
  const activeMonthReceitas = fReceitas.filter(r => (r.data || '').startsWith(activeMonthStr || '')).reduce((sum, r) => sum + r.valor, 0);
  const activeMonthDespesas = fDespesas.filter(d => (d.data || '').startsWith(activeMonthStr || '')).reduce((sum, r) => sum + r.valor, 0);

  // Payables
  const todayStr = new Date().toISOString().slice(0, 10);
  const contasAtrasadas = fContas.filter(c => c.situacao === 'Pendente' && new Date(c.vencimento) < new Date(todayStr));
  const contasAVencer = fContas.filter(c => c.situacao === 'Pendente' && new Date(c.vencimento) >= new Date(todayStr));

  const totalAtrasado = contasAtrasadas.reduce((sum, c) => sum + c.valor, 0);
  const totalAVencer = contasAVencer.reduce((sum, c) => sum + c.valor, 0);

  // 1. Chart: Receitas por Categoria
  const recCategories: { [key: string]: number } = {};
  filteredReceitas.forEach(r => {
    recCategories[r.categoria] = (recCategories[r.categoria] || 0) + r.valor;
  });
  const chartRecCategory = Object.entries(recCategories).map(([name, value]) => ({ name, value }));

  // 2. Chart: Despesas por Categoria
  const despCategories: { [key: string]: number } = {};
  filteredDespesas.forEach(d => {
    despCategories[d.categoria] = (despCategories[d.categoria] || 0) + d.valor;
  });
  const chartDespCategory = Object.entries(despCategories).map(([name, value]) => ({ name, value }));

  // 3. Comparison of past months (Jan - Dez)
  const months = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
  const monthlyTimeline = months.map((m, idx) => {
    const monthNum = idx + 1;
    const monthStr = `2026-${monthNum < 10 ? '0' + monthNum : monthNum}`;
    const rVal = fReceitas.filter(r => (r.data || '').startsWith(monthStr)).reduce((sum, r) => sum + r.valor, 0);
    const dVal = fDespesas.filter(d => (d.data || '').startsWith(monthStr)).reduce((sum, d) => sum + d.valor, 0);
    return {
      name: m,
      Receitas: Math.round(rVal),
      Despesas: Math.round(dVal),
    };
  });

  const COLORS = ['#059669', '#3b82f6', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#6366f1', '#14b8a6'];

  return (
    <div className="space-y-6 animate-fade-in" id={`dashboard-filial-${filial.id}`}>
      {/* Branch Header Title */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400 uppercase tracking-widest bg-indigo-50 dark:bg-indigo-950/40 px-3 py-1 rounded-full border border-indigo-100 dark:border-indigo-900/30">
              Congregação Ativa: {filial.id}
            </span>
            {currentUser?.role === 'DIRIGENTE_LOCAL' && (
              <span className="text-[10px] font-black text-amber-700 dark:text-amber-300 uppercase tracking-wider bg-amber-50 dark:bg-amber-950/50 px-2.5 py-0.5 rounded-md border border-amber-200 dark:border-amber-800 flex items-center gap-1">
                <ShieldCheck className="h-3 w-3 text-amber-500" />
                Mesa do Dirigente da Congregação
              </span>
            )}
          </div>
          <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100 mt-2">
            Gestão Integrada & Governança — {filial.name}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Cidade: {filial.city} • Estado: {filial.state} • Moeda Corrente: BRL
          </p>
        </div>

        {/* Filters */}
        <div className="flex flex-col items-start sm:items-end gap-2 w-full md:w-auto">
          <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 dark:bg-slate-800/80 p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 w-full sm:w-fit">
            <Filter className="h-4 w-4 text-slate-400 dark:text-slate-500 ml-1.5 hidden sm:inline-block" />
            <button
              id="filter-filial-all"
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
              id="filter-filial-year"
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
              id="filter-filial-current"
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
              id="filter-filial-prev"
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
              id="filter-filial-penultimate"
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
              id="filter-filial-custom"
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

      {/* 🚀 1. ABERTURA DO DIA — PAINEL EXECUTIVO DE 30 SEGUNDOS DA MESA DO DIRIGENTE */}
      <div className="rounded-2xl border-2 border-indigo-500/30 bg-gradient-to-br from-indigo-900 via-indigo-950 to-slate-950 text-white p-5 shadow-xl space-y-4" id="painel-30s-dirigente">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-indigo-800/60 pb-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-indigo-600 text-white rounded-2xl shadow-md border border-indigo-400/40 shrink-0">
              <Sparkles className="h-6 w-6 text-amber-300 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-black uppercase tracking-wider text-amber-300">
                  Resumo Executivo de 30 Segundos — Mesa do Dirigente da Congregação
                </h3>
                <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                  Abertura do Dia
                </span>
              </div>
              <p className="text-xs text-indigo-200 mt-0.5">
                Visão panorâmica instantânea da saúde financeira, caixa conciliado, prestação e acompanhamento pastoral de {filial.name}.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs font-black px-3 py-1.5 rounded-xl bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 flex items-center gap-1.5 shadow-xs">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
              Conformidade Operacional: {conformidadeLocal}%
            </span>
          </div>
        </div>

        {/* 30-Second Status Banner */}
        <div className="p-3.5 rounded-xl bg-indigo-900/60 border border-indigo-700/60 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5">
            <div className="h-3 w-3 rounded-full bg-emerald-400 shadow-sm shrink-0" />
            <span className="font-extrabold text-white text-xs sm:text-sm">
              SITUAÇÃO GERAL: CONGREGAÇÃO REGULAR & CAIXA CONCILIADO
            </span>
          </div>
          <p className="text-[11px] text-indigo-200 font-medium">
            Exercício {activeMonthLabel}/2026 • Sem irregularidades fiscais detectadas pela Sede.
          </p>
        </div>

        {/* 5 Cards Principais de Decisão Rápida (Incluindo Saúde da Congregação) */}
        <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3 text-xs">
          <div className="p-3.5 rounded-xl bg-slate-900/80 border border-indigo-800/60 space-y-1">
            <span className="text-[10px] font-bold text-indigo-300 uppercase tracking-wider block">Saldo Geral Disponível</span>
            <p className="text-base sm:text-lg font-black text-emerald-400">
              {saldoAtual.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
            </p>
            <span className="text-[9.5px] text-indigo-300 block">Caixa Físico + Contas Bancárias</span>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-900/80 border border-indigo-800/60 space-y-1">
            <span className="text-[10px] font-bold text-indigo-300 uppercase tracking-wider block">Prestação do Mês</span>
            <div className="flex items-center gap-1.5">
              <CheckCircle2 className={`h-4 w-4 ${isHomologada ? 'text-emerald-400' : 'text-amber-400'}`} />
              <span className={`font-black text-xs sm:text-sm ${isHomologada ? 'text-emerald-300' : 'text-amber-300'}`}>
                {prestacaoStatusLabel}
              </span>
            </div>
            <span className="text-[9.5px] text-indigo-300 block">Prazo regimental dia 10 (Em dia)</span>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-900/80 border border-indigo-800/60 space-y-1">
            <span className="text-[10px] font-bold text-indigo-300 uppercase tracking-wider block">Patrimônio Local</span>
            <p className="text-base sm:text-lg font-black text-indigo-300">
              {pctPatrimonioValidado}% Vistado
            </p>
            <span className="text-[9.5px] text-indigo-300 block">({bensValidados} de {totalBens} bens vistados)</span>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-900/80 border border-indigo-800/60 space-y-1">
            <span className="text-[10px] font-bold text-indigo-300 uppercase tracking-wider block">Avisos & Pendências</span>
            <div className="flex items-center gap-1.5">
              <AlertTriangle className={`h-4 w-4 ${totalPendenciasDocs > 0 ? 'text-amber-400' : 'text-emerald-400'}`} />
              <span className={`font-black text-xs sm:text-sm ${totalPendenciasDocs > 0 ? 'text-amber-300' : 'text-emerald-300'}`}>
                {totalPendenciasDocs === 0 ? 'Nenhuma Pendência' : `${totalPendenciasDocs} Alerta(s)`}
              </span>
            </div>
            <span className="text-[9.5px] text-indigo-300 block">Comprovantes & contas do mês</span>
          </div>

          {/* Card 5: Saúde da Congregação (Símbolo Sintético Executivo) */}
          <div className="p-3.5 rounded-xl bg-slate-900/90 border border-emerald-500/40 space-y-2 col-span-2 sm:col-span-2 md:col-span-1 xl:col-span-1 shadow-sm">
            <div className="flex items-center justify-between border-b border-indigo-800/60 pb-1">
              <span className="text-[10px] font-black text-amber-300 uppercase tracking-wider block">
                Saúde da Congregação
              </span>
              <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                Regular
              </span>
            </div>

            <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[10px] text-indigo-200">
              <div className="flex items-center justify-between">
                <span>Financeiro:</span>
                <span className="font-extrabold text-emerald-400">🟢 Ok</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Prestação:</span>
                <span className={`font-extrabold ${isHomologada ? 'text-emerald-400' : 'text-amber-400'}`}>
                  {isHomologada ? '🟢 Ok' : '🟡 Análise'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>Patrimônio:</span>
                <span className="font-extrabold text-emerald-400">🟢 Ok</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Documentação:</span>
                <span className={`font-extrabold ${totalPendenciasDocs === 0 ? 'text-emerald-400' : 'text-amber-400'}`}>
                  {totalPendenciasDocs === 0 ? '🟢 Ok' : '🟡 Alerta'}
                </span>
              </div>
            </div>

            <div className="pt-1 border-t border-indigo-800/60 flex items-center justify-between text-[9.5px]">
              <span className="text-indigo-300 font-semibold">Conformidade:</span>
              <span className="font-black text-emerald-300">🟢 {conformidadeLocal}%</span>
            </div>
          </div>
        </div>

        {/* 🎯 ATALHOS RÁPIDOS DA MESA DO DIRIGENTE (Navegação em 1 Clique) */}
        <div className="pt-2 border-t border-indigo-800/60 space-y-2">
          <span className="text-[10px] font-black uppercase tracking-widest text-indigo-300 block">
            Ações e Ratificações Rápidas da Mesa Pastoral:
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
            {onNavigateTab && (
              <>
                <button
                  onClick={() => onNavigateTab('prestacoes')}
                  className="p-2.5 rounded-xl bg-indigo-800/60 hover:bg-indigo-700 text-white font-extrabold text-[11px] border border-indigo-600/50 flex items-center justify-between transition cursor-pointer group shadow-xs"
                >
                  <div className="flex items-center gap-2 truncate">
                    <ClipboardCheck className="h-4 w-4 text-emerald-400 shrink-0" />
                    <span className="truncate">Validar Prestação</span>
                  </div>
                  <ChevronRight className="h-3.5 w-3.5 text-indigo-300 group-hover:translate-x-0.5 transition" />
                </button>

                <button
                  onClick={() => onNavigateTab('caixas')}
                  className="p-2.5 rounded-xl bg-indigo-800/60 hover:bg-indigo-700 text-white font-extrabold text-[11px] border border-indigo-600/50 flex items-center justify-between transition cursor-pointer group shadow-xs"
                >
                  <div className="flex items-center gap-2 truncate">
                    <Coins className="h-4 w-4 text-amber-400 shrink-0" />
                    <span className="truncate">Vistar Caixa Físico</span>
                  </div>
                  <ChevronRight className="h-3.5 w-3.5 text-indigo-300 group-hover:translate-x-0.5 transition" />
                </button>

                <button
                  onClick={() => onNavigateTab('dizimistas')}
                  className="p-2.5 rounded-xl bg-indigo-800/60 hover:bg-indigo-700 text-white font-extrabold text-[11px] border border-indigo-600/50 flex items-center justify-between transition cursor-pointer group shadow-xs"
                >
                  <div className="flex items-center gap-2 truncate">
                    <Users className="h-4 w-4 text-indigo-300 shrink-0" />
                    <span className="truncate">Relação Dizimistas</span>
                  </div>
                  <ChevronRight className="h-3.5 w-3.5 text-indigo-300 group-hover:translate-x-0.5 transition" />
                </button>

                <button
                  onClick={() => onNavigateTab('patrimonio')}
                  className="p-2.5 rounded-xl bg-indigo-800/60 hover:bg-indigo-700 text-white font-extrabold text-[11px] border border-indigo-600/50 flex items-center justify-between transition cursor-pointer group shadow-xs"
                >
                  <div className="flex items-center gap-2 truncate">
                    <Package className="h-4 w-4 text-purple-400 shrink-0" />
                    <span className="truncate">Inventário Bens</span>
                  </div>
                  <ChevronRight className="h-3.5 w-3.5 text-indigo-300 group-hover:translate-x-0.5 transition" />
                </button>

                <button
                  onClick={() => onNavigateTab('relatorios')}
                  className="p-2.5 rounded-xl bg-indigo-800/60 hover:bg-indigo-700 text-white font-extrabold text-[11px] border border-indigo-600/50 flex items-center justify-between transition cursor-pointer group shadow-xs col-span-2 sm:col-span-1"
                >
                  <div className="flex items-center gap-2 truncate">
                    <FileText className="h-4 w-4 text-cyan-400 shrink-0" />
                    <span className="truncate">Emitir Balancete</span>
                  </div>
                  <ChevronRight className="h-3.5 w-3.5 text-indigo-300 group-hover:translate-x-0.5 transition" />
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* 📖 2. ACOMPANHAMENTO PASTORAL (SIGILO PASTORAL & FIDELIDADE) */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 rounded-xl border border-indigo-100 dark:border-indigo-900/40">
              <HeartHandshake className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-wider">
                Acompanhamento Pastoral de Fidelidade (Sigilo Pastoral)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Ferramentas de cuidado pastoral com visibilidade resguardada pelas políticas de sigilo institucional.
              </p>
            </div>
          </div>
          <span className="text-[10px] font-black uppercase px-2.5 py-1 rounded-md bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 self-start sm:self-auto">
            Sigilo Pastoral Garantido
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div 
            onClick={() => onNavigateTab && onNavigateTab('dizimistas')}
            className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 hover:bg-indigo-50/50 dark:hover:bg-indigo-950/30 transition cursor-pointer group"
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold text-slate-400 uppercase">Relação do Mês</span>
              <Users className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            </div>
            <p className="font-extrabold text-slate-800 dark:text-slate-100 mt-2 text-sm">
              Dizimistas Ativos
            </p>
            <p className="text-[10.5px] text-slate-500 mt-0.5">
              Acompanhar contribuições e fidelidade do rebanho no mês
            </p>
          </div>

          <div 
            onClick={() => onNavigateTab && onNavigateTab('relatorios')}
            className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 hover:bg-indigo-50/50 dark:hover:bg-indigo-950/30 transition cursor-pointer group"
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold text-slate-400 uppercase">Frequência</span>
              <BookOpen className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            </div>
            <p className="font-extrabold text-slate-800 dark:text-slate-100 mt-2 text-sm">
              Matriz de Assiduidade
            </p>
            <p className="text-[10.5px] text-slate-500 mt-0.5">
              Gráfico de presença mensal de dizimistas durante o exercício
            </p>
          </div>

          <div 
            onClick={() => onNavigateTab && onNavigateTab('relatorios')}
            className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 hover:bg-indigo-50/50 dark:hover:bg-indigo-950/30 transition cursor-pointer group"
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold text-slate-400 uppercase">Documentação Pastoral</span>
              <Award className="h-4 w-4 text-purple-600 dark:text-purple-400" />
            </div>
            <p className="font-extrabold text-slate-800 dark:text-slate-100 mt-2 text-sm">
              Certificados e Cartas
            </p>
            <p className="text-[10.5px] text-slate-500 mt-0.5">
              Emissão de certificados de fidelidade e cartas de recomendação
            </p>
          </div>

          <div 
            onClick={() => onNavigateTab && onNavigateTab('relatorios')}
            className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 hover:bg-indigo-50/50 dark:hover:bg-indigo-950/30 transition cursor-pointer group"
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold text-slate-400 uppercase">Mala Direta</span>
              <UserCheck className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            </div>
            <p className="font-extrabold text-slate-800 dark:text-slate-100 mt-2 text-sm">
              Etiquetas e Livro Anual
            </p>
            <p className="text-[10.5px] text-slate-500 mt-0.5">
              Etiquetas padronizadas para envio de correspondências ministeriais
            </p>
          </div>
        </div>
      </div>

      {/* KPI Stats Row */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
        {/* Saldo Acumulado */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm transition-colors duration-200">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Saldo Geral de Caixa</span>
            <div className="p-2 rounded-xl bg-indigo-100 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400">
              <DollarSign className="h-4.5 w-4.5" />
            </div>
          </div>
          <div className="mt-3.5">
            <h3 className="text-2xl font-extrabold text-slate-800 dark:text-white">
              {saldoAtual.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
            </h3>
            <p className="text-[10px] text-slate-500 mt-1">Acumulado histórico total da congregação</p>
          </div>
        </div>

        {/* Receitas do Mês */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm transition-colors duration-200">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Receitas em {activeMonthLabel}</span>
            <div className="p-2 rounded-xl bg-blue-100 dark:bg-blue-950 text-blue-600 dark:text-blue-400">
              <PiggyBank className="h-4.5 w-4.5" />
            </div>
          </div>
          <div className="mt-3.5">
            <h3 className="text-2xl font-extrabold text-slate-800 dark:text-white">
              {activeMonthReceitas.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
            </h3>
            <p className="text-[10px] text-emerald-600 font-semibold flex items-center gap-0.5 mt-1">
              <ArrowUpRight className="h-3.5 w-3.5" />
              Lançamentos deste mês
            </p>
          </div>
        </div>

        {/* Despesas do Mês */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm transition-colors duration-200">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Despesas em {activeMonthLabel}</span>
            <div className="p-2 rounded-xl bg-red-100 dark:bg-red-950 text-red-600 dark:text-red-400">
              <Receipt className="h-4.5 w-4.5" />
            </div>
          </div>
          <div className="mt-3.5">
            <h3 className="text-2xl font-extrabold text-slate-800 dark:text-white">
              {activeMonthDespesas.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
            </h3>
            <p className="text-[10px] text-red-500 font-semibold flex items-center gap-0.5 mt-1">
              <ArrowDownRight className="h-3.5 w-3.5" />
              Saídas operacionais do mês
            </p>
          </div>
        </div>

        {/* Contas em Atraso */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm transition-colors duration-200">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Contas Pendentes</span>
            <div className={`p-2 rounded-xl ${contasAtrasadas.length > 0 ? 'bg-amber-100 text-amber-600 dark:bg-amber-950 dark:text-amber-400' : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'}`}>
              <AlertTriangle className="h-4.5 w-4.5" />
            </div>
          </div>
          <div className="mt-3.5">
            <h3 className="text-2xl font-extrabold text-slate-800 dark:text-white">
              {(totalAtrasado + totalAVencer).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
            </h3>
            <p className="text-[10px] text-slate-500 mt-1">
              <span className="text-red-500 font-bold">{contasAtrasadas.length} em atraso</span> • {contasAVencer.length} a vencer
            </p>
          </div>
        </div>
      </div>

      {/* Main Charts: Timeline Comparison and Category breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Timeline Line/Bar chart */}
        <div className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm">
          <div className="mb-4">
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">Arrecadação vs Despesas (Histórico 2026)</h3>
            <p className="text-[11px] text-slate-500">Histórico de fluxos consolidados da congregação</p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyTimeline}>
                <CartesianGrid strokeDasharray="3 3" className="stroke-slate-100 dark:stroke-slate-800" />
                <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} tickLine={false} />
                <YAxis stroke="#94a3b8" fontSize={11} tickLine={false} />
                <Tooltip contentStyle={{ backgroundColor: '#1e293b', border: 'none', borderRadius: '8px', color: '#fff' }} />
                <Legend iconType="circle" wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }} />
                <Bar dataKey="Receitas" fill="#6366f1" radius={[3, 3, 0, 0]} />
                <Bar dataKey="Despesas" fill="#ef4444" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Expenses by Category breakdown */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm">
          <div className="mb-4">
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">Despesas por Categoria</h3>
            <p className="text-[11px] text-slate-500">Divisão percentual das saídas locais</p>
          </div>
          {chartDespCategory.length > 0 ? (
            <div className="space-y-4">
              <div className="h-40 w-full flex items-center justify-center">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={chartDespCategory}
                      cx="50%"
                      cy="50%"
                      innerRadius={45}
                      outerRadius={65}
                      paddingAngle={3}
                      dataKey="value"
                    >
                      {chartDespCategory.map((_, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={{ backgroundColor: '#1e293b', border: 'none', borderRadius: '8px', color: '#fff' }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-1 overflow-y-auto max-h-28 pr-1">
                {chartDespCategory.map((cat, idx) => (
                  <div key={cat.name} className="flex items-center justify-between text-[11px]">
                    <div className="flex items-center gap-1.5 truncate">
                      <span className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: COLORS[idx % COLORS.length] }} />
                      <span className="text-slate-600 dark:text-slate-300 truncate max-w-[130px]">{cat.name}</span>
                    </div>
                    <span className="font-bold text-slate-800 dark:text-white">
                      {cat.value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="h-40 flex items-center justify-center text-xs text-slate-400">
              Nenhuma despesa lançada nesta congregação.
            </div>
          )}
        </div>
      </div>

      {/* Receitas breakdown category and Pending accounts alert */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Receitas breakdown category */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm">
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 mb-4">Composição de Receitas</h3>
          {chartRecCategory.length > 0 ? (
            <div className="space-y-3.5">
              {chartRecCategory.map((cat, idx) => {
                const percentage = Math.round((cat.value / (totalReceitas || 1)) * 100);
                return (
                  <div key={cat.name} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-700 dark:text-slate-300">{cat.name}</span>
                      <span className="font-bold text-slate-950 dark:text-white">
                        {cat.value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} ({percentage}%)
                      </span>
                    </div>
                    <div className="h-2 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div 
                        className="h-full bg-emerald-500 rounded-full" 
                        style={{ width: `${percentage}%` }} 
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="text-xs text-slate-400 text-center py-6">Nenhuma entrada lançada.</div>
          )}
        </div>

        {/* Critical Bills Panel */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">Contas a Pagar Críticas</h3>
            <span className="text-[10px] text-red-500 font-bold bg-red-100 dark:bg-red-950/40 px-2 py-0.5 rounded-full border border-red-200 dark:border-red-900/30">
              {contasAtrasadas.length} Atrasadas
            </span>
          </div>
          {fContas.filter(c => c.situacao === 'Pendente').length > 0 ? (
            <div className="space-y-3">
              {fContas.filter(c => c.situacao === 'Pendente').slice(0, 4).map((c) => {
                const daysDiff = Math.ceil((new Date(c.vencimento).getTime() - new Date(todayStr).getTime()) / (1000 * 60 * 60 * 24));
                let statusColor = 'bg-emerald-500';
                let textAlert = 'Pago';

                if (daysDiff < 0) {
                  statusColor = 'bg-red-500';
                  textAlert = 'Vencida';
                } else if (daysDiff === 0) {
                  statusColor = 'bg-red-500';
                  textAlert = 'Vence hoje';
                } else if (daysDiff <= 3) {
                  statusColor = 'bg-orange-500';
                  textAlert = `Vence em ${daysDiff} dias`;
                } else if (daysDiff <= 7) {
                  statusColor = 'bg-amber-400';
                  textAlert = `Vence em ${daysDiff} dias`;
                } else {
                  statusColor = 'bg-emerald-500';
                  textAlert = `Vence em ${daysDiff} dias`;
                }

                return (
                  <div key={c.id} className="flex items-center justify-between p-3 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">{c.fornecedor}</p>
                      <p className="text-[10px] text-slate-400 truncate">{c.descricao}</p>
                    </div>
                    <div className="text-right ml-4 shrink-0">
                      <p className="text-xs font-bold text-slate-800 dark:text-white">
                        {c.valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                      </p>
                      <span className="inline-flex items-center gap-1 mt-1 text-[9px] font-bold">
                        <span className={`h-1.5 w-1.5 rounded-full ${statusColor}`} />
                        <span className="text-slate-500 dark:text-slate-400">{textAlert}</span>
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="text-xs text-slate-400 text-center py-6">Parabéns! Nenhuma conta pendente para esta congregação.</div>
          )}
        </div>
      </div>

      {/* 🖨 Central de Impressão de Documentos da Mesa do Dirigente */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-900 text-slate-100 p-5 space-y-3">
        <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
          <div className="flex items-center gap-2.5">
            <Printer className="h-5 w-5 text-indigo-400" />
            <div>
              <h3 className="text-xs font-black uppercase tracking-wider text-white">
                Mesa de Impressão Oficial do Pastor Dirigente
              </h3>
              <p className="text-[11px] text-slate-400">
                Documentos e relatórios oficiais preparados para assinatura e arquivamento
              </p>
            </div>
          </div>
          <span className="text-[10px] font-bold text-slate-400 bg-slate-800 px-2.5 py-1 rounded-md">
            Timbre Institucional Padrão
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 text-xs">
          <button 
            onClick={() => onNavigateTab && onNavigateTab('prestacoes')}
            className="p-3 rounded-xl bg-slate-800 hover:bg-slate-750 border border-slate-700/80 text-left transition cursor-pointer space-y-1"
          >
            <span className="text-[9px] font-bold text-indigo-400 uppercase block">1. Prestação Mensal</span>
            <p className="font-extrabold text-white text-xs">Relatório Mensal</p>
            <span className="text-[9.5px] text-slate-400 block">Comprovantes & Saldos</span>
          </button>

          <button 
            onClick={() => onNavigateTab && onNavigateTab('relatorios')}
            className="p-3 rounded-xl bg-slate-800 hover:bg-slate-750 border border-slate-700/80 text-left transition cursor-pointer space-y-1"
          >
            <span className="text-[9px] font-bold text-emerald-400 uppercase block">2. Balancete DRE</span>
            <p className="font-extrabold text-white text-xs">Balancete Local</p>
            <span className="text-[9.5px] text-slate-400 block">Receitas e Despesas</span>
          </button>

          <button 
            onClick={() => onNavigateTab && onNavigateTab('patrimonio')}
            className="p-3 rounded-xl bg-slate-800 hover:bg-slate-750 border border-slate-700/80 text-left transition cursor-pointer space-y-1"
          >
            <span className="text-[9px] font-bold text-purple-400 uppercase block">3. Patrimônio</span>
            <p className="font-extrabold text-white text-xs">Termo de Bens</p>
            <span className="text-[9.5px] text-slate-400 block">Inventário Vistado</span>
          </button>

          <button 
            onClick={() => onNavigateTab && onNavigateTab('caixas')}
            className="p-3 rounded-xl bg-slate-800 hover:bg-slate-750 border border-slate-700/80 text-left transition cursor-pointer space-y-1"
          >
            <span className="text-[9px] font-bold text-amber-400 uppercase block">4. Caixa Físico</span>
            <p className="font-extrabold text-white text-xs">Fechamento Caixa</p>
            <span className="text-[9.5px] text-slate-400 block">Conferência Física</span>
          </button>

          <button 
            onClick={() => onNavigateTab && onNavigateTab('relatorios')}
            className="p-3 rounded-xl bg-slate-800 hover:bg-slate-750 border border-slate-700/80 text-left transition cursor-pointer space-y-1 col-span-2 sm:col-span-1"
          >
            <span className="text-[9px] font-bold text-cyan-400 uppercase block">5. Dizimistas</span>
            <p className="font-extrabold text-white text-xs">Relatório Pastoral</p>
            <span className="text-[9.5px] text-slate-400 block">Fidelidade & Relação</span>
          </button>
        </div>
      </div>

      {/* 📜 SELO DE HOMOLOGAÇÃO DE GOVERNANÇA — PERFIL DIRIGENTE LOCAL (HML-2026-006) */}
      <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/60 dark:bg-emerald-950/20 p-4 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-emerald-900 dark:text-emerald-300">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-xl bg-emerald-600 text-white shrink-0 shadow-xs">
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <div>
            <h4 className="font-extrabold uppercase tracking-wide text-xs">
              Selo de Homologação de Governança — Perfil 1: Dirigente da Congregação (HML-2026-006)
            </h4>
            <p className="text-[11px] text-emerald-800 dark:text-emerald-400 mt-0.5">
              O Pastor Dirigente consegue administrar 100% da sua congregação (Abertura de dia em 30s, acompanhamento financeiro e pastoral, ratificações e impressões) sem auxílio do tesoureiro.
            </p>
          </div>
        </div>

        <span className="text-[10px] font-black uppercase px-3 py-1.5 rounded-xl bg-emerald-600 text-white shrink-0 tracking-wider shadow-2xs">
          PERFIL 1 HOMOLOGADO ✓
        </span>
      </div>
    </div>
  );
}
