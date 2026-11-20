import React from 'react';
import { Receita, Despesa, ContaPagar, PrestacaoContas, Patrimonio, Filial } from '../types';
import { 
  Building2, TrendingUp, TrendingDown, DollarSign, 
  CheckCircle, AlertCircle, Sparkles, ArrowRight, ShieldCheck 
} from 'lucide-react';
import { 
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid 
} from 'recharts';
import { useCompetencia } from '../context/CompetenciaContext';

interface DashboardSedeProps {
  receitas: Receita[];
  despesas: Despesa[];
  contasPagar: ContaPagar[];
  prestacoes: PrestacaoContas[];
  patrimonios: Patrimonio[];
  filiais: Filial[];
  onNavigateToTesourariaFacil: (modal?: string) => void;
}

export default function DashboardSede({
  receitas,
  despesas,
  contasPagar,
  prestacoes,
  filiais,
  onNavigateToTesourariaFacil
}: DashboardSedeProps) {
  const { competenciaAtiva } = useCompetencia();
  const comp = competenciaAtiva || '2026-11';

  const ativasRec = receitas.filter(r => !r.cancelado && (r.data || '').slice(0, 7) === comp);
  const ativasDesp = despesas.filter(d => !d.cancelado && (d.data || '').slice(0, 7) === comp);

  const totalEntradas = ativasRec.reduce((a, b) => a + (b.valor || 0), 0);
  const totalSaidas = ativasDesp.reduce((a, b) => a + (b.valor || 0), 0);
  const saldoLiquido = totalEntradas - totalSaidas;

  // Chart data por filial
  const chartData = filiais.map(f => {
    const recFilial = ativasRec.filter(r => r.filialId === f.id).reduce((a, b) => a + (b.valor || 0), 0);
    const despFilial = ativasDesp.filter(d => d.filialId === f.id).reduce((a, b) => a + (b.valor || 0), 0);
    return {
      name: f.id === 'FILIAL_10' ? 'Nova República' : f.name.replace('Congregação ', '').replace('Sede Estadual ', 'Sede'),
      Entradas: recFilial,
      Saídas: despFilial
    };
  });

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Building2 className="h-7 w-7 text-blue-600" />
            Consolidação Estadual da Sede
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Visão financeira macro de todas as congregações da Paraíba (SSOT Canônica Homologada).
          </p>
        </div>

        <button
          onClick={() => onNavigateToTesourariaFacil()}
          className="px-4 py-2.5 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-xs font-extrabold flex items-center gap-2 shadow-md shadow-blue-500/20 cursor-pointer"
        >
          <Sparkles className="h-4 w-4" />
          <span>Abrir Tesouraria Fácil 2.0</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-bold uppercase tracking-wider">Entradas Consolidadas</span>
            <TrendingUp className="h-5 w-5 text-emerald-500" />
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white">
            R$ {totalEntradas.toFixed(2)}
          </div>
          <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold mt-1 block">
            {ativasRec.length} lançamentos válidos
          </span>
        </div>

        <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-bold uppercase tracking-wider">Saídas Totais</span>
            <TrendingDown className="h-5 w-5 text-rose-500" />
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white">
            R$ {totalSaidas.toFixed(2)}
          </div>
          <span className="text-[10px] text-rose-600 dark:text-rose-400 font-bold mt-1 block">
            {ativasDesp.length} despesas efetivadas
          </span>
        </div>

        <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-bold uppercase tracking-wider">Saldo em Caixa & Bancos</span>
            <DollarSign className="h-5 w-5 text-blue-500" />
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white">
            R$ {saldoLiquido.toFixed(2)}
          </div>
          <span className="text-[10px] text-blue-600 dark:text-blue-400 font-bold mt-1 block">
            Disponível consolidado
          </span>
        </div>
      </div>

      {/* Bar Chart Comparativo */}
      <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
        <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
          Movimentação por Congregação / Unidade
        </h3>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
              <XAxis dataKey="name" fontSize={11} stroke="#94a3b8" />
              <YAxis fontSize={11} stroke="#94a3b8" />
              <Tooltip 
                contentStyle={{ 
                  backgroundColor: '#0f172a', 
                  borderRadius: '1rem', 
                  border: '1px solid #1e293b', 
                  color: '#fff',
                  fontSize: '12px'
                }} 
              />
              <Bar dataKey="Entradas" fill="#3b82f6" radius={[6, 6, 0, 0]} />
              <Bar dataKey="Saídas" fill="#f43f5e" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Grid de Congregações & Status de Prestações */}
      <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
        <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-emerald-500" />
          Status das Filiais (Competência {comp})
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {filiais.map(f => {
            const pr = prestacoes.find(p => p.filialId === f.id && p.mesReferencia === comp);
            const totalRec = ativasRec.filter(r => r.filialId === f.id && (r.data || '').startsWith(comp)).reduce((a, b) => a + b.valor, 0);

            return (
              <div key={f.id} className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-850 border border-slate-200/80 dark:border-slate-800 flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                    {f.name} {f.id === 'FILIAL_10' ? '⭐' : ''}
                  </h4>
                  <span className="text-[10px] text-slate-500 font-semibold block mt-0.5">
                    Responsável: {f.responsavel || 'A definir'}
                  </span>
                  <span className="text-[11px] font-extrabold text-blue-600 dark:text-blue-400 mt-1 block">
                    Receitas {comp}: R$ {totalRec.toFixed(2)}
                  </span>
                </div>

                <div className="text-right">
                  <span className={`text-[10px] font-black uppercase px-2.5 py-1 rounded-full ${
                    pr?.status === 'Aprovado' 
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                      : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                  }`}>
                    {pr?.situacao || 'Em elaboração'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
