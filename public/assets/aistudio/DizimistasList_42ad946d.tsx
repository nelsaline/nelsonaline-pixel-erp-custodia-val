import React, { useState } from 'react';
import { Dizimista, Receita, User, Filial, FormaPagamento } from '../types';
import { listFiliais } from '../mockData';
import { obterCongregacoesAtivas, carregarFiliaisSanitizadas } from '../lib/consolidacaoEngine';
import { safeStorage } from '../lib/databaseService';
import { SYSTEM_CONFIG } from '../config/institucional';
import RelatoriosPastorais from './RelatoriosPastorais';
import { DizimistasReport } from '../reports';
import { PrintService } from '../services/PrintService';
import { 
  UserPlus, Search, Phone, Mail, MapPin, Award, UserCheck, Calendar, DollarSign, TrendingUp, Printer, CheckCircle, Plus, Info, ShieldAlert, HeartHandshake, ShieldCheck, Lock, FileText, Check, X, BookOpen
} from 'lucide-react';

interface DizimistasListProps {
  dizimistas: Dizimista[];
  isLoading?: boolean;
  onAddDizimista: (dizimista: Omit<Dizimista, 'id' | 'criadoEm'>) => void;
  receitas: Receita[];
  onAddReceita: (receita: Omit<Receita, 'id' | 'criadoEm' | 'criadoPor'>) => void;
  currentUser: User;
  currentFilial: Filial;
  portalMode?: 'admin' | 'filial';
  filiais?: Filial[];
}

export default function DizimistasList({ 
  dizimistas, 
  isLoading,
  onAddDizimista, 
  receitas, 
  onAddReceita, 
  currentUser, 
  currentFilial,
  portalMode,
  filiais
}: DizimistasListProps) {
  const [showAddMember, setShowAddMember] = useState(false);
  const [showLaunchTithe, setShowLaunchTithe] = useState(false);
  const [showGuidelineModal, setShowGuidelineModal] = useState(false);
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [activeTabMode, setActiveTabMode] = useState<'geral' | 'pastoral'>('geral');
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedMonth, setSelectedMonth] = useState<string>(() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}`;
  });

  // Effective portal mode
  const effectivePortalMode = portalMode || (currentUser.role === 'ADMIN' && currentFilial.id === 'SEDE' ? 'admin' : 'filial');

  // Helper para formatação de competência
  const formatCompetenciaLabel = (ym: string) => {
    if (!ym || !ym.includes('-')) return ym;
    const [ano, mes] = ym.split('-');
    const meses = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
    const mIndex = parseInt(mes, 10) - 1;
    const mesNome = meses[mIndex] || mes;
    return `${mesNome} de ${ano}`;
  };

  const getMesAbrev = (ym: string) => {
    if (!ym || !ym.includes('-')) return ym;
    const [, mes] = ym.split('-');
    const abrevs = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
    const mIndex = parseInt(mes, 10) - 1;
    return abrevs[mIndex] || mes;
  };

  // New Member form states
  const [memberForm, setMemberForm] = useState({
    nomeCompleto: '',
    congregacao: currentUser.role === 'ADMIN' ? 'SEDE' : currentFilial.id,
  });

  // Launch Tithe form states
  const [titheForm, setTitheForm] = useState({
    dizimistaId: '',
    valor: '',
    data: new Date().toISOString().split('T')[0],
    formaPagamento: 'PIX' as FormaPagamento,
    observacoes: '',
  });

  const canFilterAll = 
    currentUser.role === 'ADMIN' || 
    currentUser.role === 'ADMIN_GERAL' || 
    currentUser.role === 'PASTOR' || 
    currentUser.role === 'PRESIDENTE' || 
    currentUser.filialId === 'SEDE' || 
    currentUser.role.includes('SEDE') || 
    effectivePortalMode === 'admin';

  const [selectedCongregacao, setSelectedCongregacao] = useState<string>(() => {
    const hasGlobal = 
      currentUser.role === 'ADMIN' || 
      currentUser.role === 'ADMIN_GERAL' || 
      currentUser.role === 'PASTOR' || 
      currentUser.role === 'PRESIDENTE' || 
      currentUser.filialId === 'SEDE' || 
      currentUser.role.includes('SEDE') || 
      portalMode === 'admin';
    return hasGlobal ? 'all' : (currentFilial?.id || currentUser.filialId || 'all');
  });

  // Helper para formatação segura de datas de cadastro/criação sem Invalid Date
  const formatDateValue = (dateStr?: string) => {
    if (!dateStr) return '—';
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      const [y, m, day] = dateStr.split('-');
      return `${day}/${m}/${y}`;
    }
    try {
      const parsed = new Date(dateStr);
      if (!isNaN(parsed.getTime())) {
        return parsed.toLocaleDateString('pt-BR');
      }
    } catch {}
    return dateStr;
  };

  // Filter Dizimistas list
  const filteredDizimistas = dizimistas.filter(d => {
    const matchesSearch = d.nomeCompleto.toLowerCase().includes(searchTerm.toLowerCase());
    
    const unitId = d.igrejaId || d.congregacao;
    let matchesCongregacao = false;
    if (canFilterAll) {
      matchesCongregacao = selectedCongregacao === 'all' || 
        unitId === selectedCongregacao || 
        d.congregacao === selectedCongregacao;
    } else {
      matchesCongregacao = unitId === currentFilial.id || 
        d.congregacao === currentFilial.id || 
        d.congregacao === currentFilial.name;
    }

    return matchesSearch && matchesCongregacao;
  });

  // SSOT Canônico: Filtro estrito de Receitas de Dízimos na Competência e Unidade Operacional
  const receitasDizimosEscopo = receitas.filter(r => {
    if (r.categoria !== 'Dízimos') return false;
    if (r.cancelado === true) return false;
    
    // Filtro de Competência Operacional Estrito (YYYY-MM)
    const rData = r.data || '';
    if (!rData.startsWith(selectedMonth)) return false;

    // Filtro de Unidade Operacional
    if (canFilterAll) {
      return selectedCongregacao === 'all' || r.filialId === selectedCongregacao;
    }
    return r.filialId === currentFilial.id;
  });

  // Contribuições do membro na competência operacional selecionada
  const getMemberContributionsPeriodo = (id: string) => {
    return receitasDizimosEscopo.filter(r => r.dizimistaId === id);
  };

  // Contribuições ativas do membro (exclui cancelados)
  const getMemberContributions = (id: string) => {
    return receitas.filter(r => {
      if (r.categoria !== 'Dízimos') return false;
      if (r.cancelado === true) return false;
      if (r.dizimistaId !== id) return false;
      if (canFilterAll) {
        return selectedCongregacao === 'all' || r.filialId === selectedCongregacao;
      }
      return r.filialId === currentFilial.id;
    });
  };

  const getMemberTotal = (id: string) => {
    return getMemberContributions(id).reduce((sum, r) => sum + r.valor, 0);
  };

  const getMemberPeriodoTotal = (id: string) => {
    return getMemberContributionsPeriodo(id).reduce((sum, r) => sum + r.valor, 0);
  };

  // Ranking calculation (baseado na competência operacional selecionada)
  const dizimistasRanking = dizimistas.map(d => {
    const periodContribs = getMemberContributionsPeriodo(d.id);
    const total = periodContribs.reduce((sum, r) => sum + r.valor, 0);
    const allContribs = getMemberContributions(d.id);
    const lastContrib = allContribs.length > 0 
      ? [...allContribs].sort((a, b) => new Date(b.data).getTime() - new Date(a.data).getTime())[0].data 
      : 'Nenhuma';

    return {
      ...d,
      total,
      count: periodContribs.length,
      lastContrib,
    };
  }).filter(dr => {
    const drUnitId = dr.igrejaId || dr.congregacao;
    if (canFilterAll) {
      return selectedCongregacao === 'all' || 
        drUnitId === selectedCongregacao || 
        dr.congregacao === selectedCongregacao;
    } else {
      return drUnitId === currentFilial.id || 
        dr.congregacao === currentFilial.id || 
        dr.congregacao === currentFilial.name;
    }
  }).sort((a, b) => b.total - a.total);

  // Stats Calculations for Dashboard (Consistência 100% com receitasDizimosEscopo)
  const totalArrecadadoPeriodo = receitasDizimosEscopo.reduce((sum, r) => sum + r.valor, 0);
  const totalDizimistasCadastrados = filteredDizimistas.length;
  const dizimistasComEntrega = filteredDizimistas.filter(d => getMemberContributionsPeriodo(d.id).length > 0).length;
  const percentualFidelidade = totalDizimistasCadastrados > 0 
    ? Math.round((dizimistasComEntrega / totalDizimistasCadastrados) * 100) 
    : 0;
  const totalLancamentos = receitasDizimosEscopo.length;
  const ticketMedioLancamento = totalLancamentos > 0 ? totalArrecadadoPeriodo / totalLancamentos : 0;
  const ticketMedioDizimista = dizimistasComEntrega > 0 ? totalArrecadadoPeriodo / dizimistasComEntrega : 0;

  const competenciaAtual = formatCompetenciaLabel(selectedMonth);
  
  const ultimasEntregas = [...receitasDizimosEscopo].sort((a, b) => new Date(b.data).getTime() - new Date(a.data).getTime());
  const ultimaEntregaData = ultimasEntregas.length > 0 
    ? new Date(ultimasEntregas[0].data + 'T12:00:00').toLocaleDateString('pt-BR') 
    : 'Nenhum lançamento no período';

  const formatCurrency = (val: number) => {
    return val.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  };

  // Form submit - New Member
  const handleAddMemberSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!memberForm.nomeCompleto) {
      alert('Por favor preencha o Nome Completo.');
      return;
    }

    onAddDizimista({
      nomeCompleto: memberForm.nomeCompleto,
      congregacao: memberForm.congregacao,
    });

    // Reset member form
    setMemberForm({
      nomeCompleto: '',
      congregacao: currentUser.role === 'ADMIN' ? 'SEDE' : currentFilial.id,
    });
    setShowAddMember(false);
  };

  // Form submit - Launch Tithe (links back to revenue module)
  const handleLaunchTitheSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!titheForm.dizimistaId || !titheForm.valor || Number(titheForm.valor) <= 0) {
      alert('Por favor selecione o dizimista e preencha o valor.');
      return;
    }

    const member = dizimistas.find(d => d.id === titheForm.dizimistaId);
    if (!member) return;

    onAddReceita({
      data: titheForm.data,
      filialId: member.congregacao,
      categoria: 'Dízimos',
      descricao: `Dízimo - ${member.nomeCompleto}`,
      valor: Number(titheForm.valor),
      formaPagamento: titheForm.formaPagamento,
      dizimistaId: member.id,
      dizimistaNome: member.nomeCompleto,
      observacoes: titheForm.observacoes,
    });

    setTitheForm({
      dizimistaId: '',
      valor: '',
      data: new Date().toISOString().split('T')[0],
      formaPagamento: 'PIX',
      observacoes: '',
    });
    setShowLaunchTithe(false);
  };

  const activeMember = selectedMemberId ? dizimistas.find(d => d.id === selectedMemberId) : null;
  const activeMemberContribs = activeMember ? getMemberContributions(activeMember.id) : [];

  const getFiliaisFiltradas = () => {
    if (filiais && filiais.length > 0) return filiais;
    return carregarFiliaisSanitizadas(safeStorage.getItem('st_filiais'));
  };

  return (
    <div className="space-y-6" id="dizimistas-container">
      {/* Module Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <HeartHandshake className="h-5.5 w-5.5 text-indigo-600 dark:text-indigo-400" />
            Controle Financeiro de Dizimistas e Contribuintes
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Controle financeiro das contribuições, histórico de dízimos e acompanhamento estatístico da congregação para apoio à prestação de contas da Igreja Sede.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowGuidelineModal(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition shadow-xs cursor-pointer"
            title="Normas do Controle de Dizimistas"
          >
            <Info className="h-4 w-4 text-slate-500 dark:text-slate-400" />
            <span className="hidden sm:inline">📘 Normas de Dizimistas</span>
          </button>

          {effectivePortalMode === 'filial' && (
            <button
              type="button"
              onClick={() => setShowPrintModal(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold px-3 py-2.5 shadow-sm transition cursor-pointer"
            >
              <Printer className="h-4 w-4 text-slate-300" />
              <span>Imprimir Relatório</span>
            </button>
          )}

          {currentUser.role !== 'DIRIGENTE_LOCAL' && (
            <>
              <button
                id="btn-launch-tithe-toggle"
                onClick={() => setShowLaunchTithe(!showLaunchTithe)}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs px-4 py-2.5 shadow-lg shadow-indigo-600/15 transition cursor-pointer"
              >
                <DollarSign className="h-4 w-4" />
                {showLaunchTithe ? 'Fechar Lançamento' : '💰 Lançar Dízimo'}
              </button>
              
              <button
                id="btn-add-member-toggle"
                onClick={() => setShowAddMember(!showAddMember)}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs px-4 py-2.5 shadow-lg shadow-emerald-600/15 transition cursor-pointer"
              >
                <UserPlus className="h-4 w-4" />
                {showAddMember ? 'Fechar Cadastro' : '➕ Cadastrar Dizimista'}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Navigation Mode Selector Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        <button
          type="button"
          onClick={() => setActiveTabMode('geral')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
            activeTabMode === 'geral'
              ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/20'
              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800'
          }`}
        >
          <HeartHandshake className="h-4 w-4" />
          <span>Painel Geral & Lançamentos</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTabMode('pastoral')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
            activeTabMode === 'pastoral'
              ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/20'
              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800'
          }`}
        >
          <BookOpen className="h-4 w-4 text-amber-500" />
          <span>📜 Relatórios Pastorais (Submenu Completo)</span>
        </button>
      </div>

      {activeTabMode === 'pastoral' ? (
        <RelatoriosPastorais
          dizimistas={dizimistas}
          receitas={receitas}
          currentUser={currentUser}
          currentFilial={currentFilial}
          onClose={() => setActiveTabMode('geral')}
        />
      ) : (
        <>
          {/* Card Institucional de Responsabilidade (Portal da Filial) */}
      {effectivePortalMode === 'filial' && (
        <div className="bg-gradient-to-r from-indigo-950 via-slate-900 to-indigo-950 text-white p-5 rounded-2xl shadow-md border border-indigo-800/40 flex flex-col lg:flex-row lg:items-center justify-between gap-4" id="card-institucional-responsabilidade-dizimistas">
          <div className="space-y-2.5 w-full">
            <div className="flex items-center gap-2 text-indigo-300 text-[10px] font-extrabold uppercase tracking-wider">
              <ShieldAlert className="h-4 w-4 text-indigo-400" />
              <span>Responsabilidade Institucional</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-xs">
              <div className="bg-white/5 p-2.5 rounded-xl border border-white/10 space-y-0.5">
                <span className="text-[10px] text-indigo-200/80 font-bold uppercase tracking-wider block mb-0.5">🏛 Proprietário</span>
                <p className="font-extrabold text-white text-[11px] leading-tight">{SYSTEM_CONFIG.legalNameLine1}</p>
                <p className="font-semibold text-indigo-200 text-[10px] leading-tight">{SYSTEM_CONFIG.legalNameLine2}</p>
              </div>
              <div className="bg-white/5 p-2.5 rounded-xl border border-white/10">
                <span className="text-[10px] text-indigo-200/80 font-bold uppercase tracking-wider block mb-0.5">📍 Congregação</span>
                <p className="font-extrabold text-white text-[11px]">AD Brás PB — {(currentFilial?.name || '').startsWith('Congregação') ? currentFilial?.name : `Congregação ${currentFilial?.name || ''}`}</p>
              </div>
              <div className="bg-white/5 p-2.5 rounded-xl border border-white/10">
                <span className="text-[10px] text-indigo-200/80 font-bold uppercase tracking-wider block mb-0.5">👤 Gestores Locais</span>
                <p className="font-extrabold text-white text-[11px]">Tesoureiro: {currentFilial.tesoureiroLocal || 'Tesoureiro da Congregação'}</p>
                <span className="text-[10px] text-indigo-300 font-semibold block">Dirigente: {currentFilial.dirigenteLocal || 'Dirigente da Congregação'}</span>
              </div>
              <div className="bg-white/5 p-2.5 rounded-xl border border-white/10 flex flex-col justify-between">
                <span className="text-[10px] text-indigo-200/80 font-bold uppercase tracking-wider block mb-0.5">📅 Competência / Status</span>
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10.5px] font-bold text-slate-200">{competenciaAtual}</span>
                  <span className="inline-flex items-center gap-1 text-[10.5px] font-black text-emerald-300 bg-emerald-950/60 px-2 py-0.5 rounded-lg border border-emerald-800/50">
                    🟢 Regular
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Superior KPI Dashboard (4 Indicators) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4" id="dashboard-dizimistas-kpis">
        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-3.5">
          <div className="p-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400">
            <DollarSign className="h-5 w-5" />
          </div>
          <div>
            <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">Total Arrecadado</span>
            <p className="text-base font-extrabold text-slate-900 dark:text-white">
              {formatCurrency(totalArrecadadoPeriodo)}
            </p>
            <span className="text-[9.5px] font-semibold text-slate-500">Indicador Financeiro</span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-3.5">
          <div className="p-3 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400">
            <UserCheck className="h-5 w-5" />
          </div>
          <div>
            <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">Dizimistas Cadastrados</span>
            <p className="text-base font-extrabold text-slate-900 dark:text-white">
              {totalDizimistasCadastrados} <span className="text-xs font-normal text-slate-500">({dizimistasComEntrega} ativos)</span>
            </p>
            <span className="text-[9.5px] font-semibold text-slate-500">Indicador Operacional</span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-3.5">
          <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400">
            <TrendingUp className="h-5 w-5" />
          </div>
          <div>
            <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">Ticket Médio / Média</span>
            <p className="text-base font-extrabold text-emerald-600 dark:text-emerald-400">
              {formatCurrency(ticketMedioLancamento)} <span className="text-xs font-normal text-slate-500">/ entrega</span>
            </p>
            <span className="text-[9.5px] font-semibold text-slate-500">({percentualFidelidade}% fidelidade)</span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-3.5">
          <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400">
            <CheckCircle className="h-5 w-5" />
          </div>
          <div>
            <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">Situação Financeira</span>
            <p className="text-xs font-black text-emerald-600 dark:text-emerald-400 mt-1">
              🟢 Apta para Prestação
            </p>
            <span className="text-[9.5px] font-semibold text-slate-500">Indicador Institucional</span>
          </div>
        </div>
      </div>

      {/* Confidentiality Notice Banner */}
      <div className="p-3 rounded-2xl bg-indigo-50/80 dark:bg-indigo-950/30 border border-indigo-200/60 dark:border-indigo-900/40 text-xs text-indigo-900 dark:text-indigo-300 flex items-center gap-3">
        <Lock className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
        <div className="text-[11px] leading-relaxed">
          <strong className="font-extrabold text-indigo-950 dark:text-indigo-200 uppercase tracking-wide mr-1">Confidencialidade dos Dados:</strong>
          As informações cadastrais e financeiras apresentadas neste módulo destinam-se exclusivamente à gestão administrativa, contábil e pastoral da congregação e da Igreja Sede. O acesso deve respeitar os perfis autorizados e as normas internas de confidencialidade.
        </div>
      </div>

      {/* Register New Member Form */}
      {showAddMember && (
        <form onSubmit={handleAddMemberSubmit} className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-900/50 shadow-md space-y-4 animate-slide-up" id="form-add-dizimista">
          <h3 className="font-bold text-sm text-slate-800 dark:text-slate-100 border-b pb-2 dark:border-slate-800 flex items-center gap-2">
            <UserPlus className="h-4 w-4 text-emerald-600" />
            <span>Cadastrar Novo Dizimista / Contribuinte</span>
          </h3>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Nome Completo *</label>
              <input
                id="member-nome"
                type="text"
                required
                placeholder="Ex: Nome do Membro / Contribuinte"
                value={memberForm.nomeCompleto}
                onChange={(e) => setMemberForm({ ...memberForm, nomeCompleto: e.target.value })}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Congregação (Congrega em) *</label>
              {currentUser.role === 'ADMIN' ? (
                <select
                  id="member-cong"
                  value={memberForm.congregacao}
                  onChange={(e) => setMemberForm({ ...memberForm, congregacao: e.target.value })}
                  className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="SEDE">Igreja Sede - Central</option>
                  {obterCongregacoesAtivas(getFiliaisFiltradas()).map(f => (
                    <option key={f.id} value={f.id}>{f.name}</option>
                  ))}
                </select>
              ) : (
                <input
                  id="member-cong-locked"
                  type="text"
                  readOnly
                  value={currentFilial.name}
                  className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-2.5 text-slate-500 font-semibold focus:outline-none"
                />
              )}
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              id="btn-cancel-member"
              onClick={() => setShowAddMember(false)}
              className="rounded-xl border border-slate-200 dark:border-slate-800 px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              id="btn-submit-member"
              className="rounded-xl bg-emerald-600 px-5 py-2 text-xs font-bold text-white hover:bg-emerald-700 transition shadow-md shadow-emerald-600/10 cursor-pointer"
            >
              Cadastrar Dizimista
            </button>
          </div>
        </form>
      )}

      {/* Launch Tithe Form */}
      {showLaunchTithe && (
        <form onSubmit={handleLaunchTitheSubmit} className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-900/50 shadow-md space-y-4 animate-slide-up" id="form-launch-tithe">
          <h3 className="font-bold text-sm text-slate-800 dark:text-slate-100 border-b pb-2 dark:border-slate-800 flex items-center gap-2">
            <DollarSign className="h-4 w-4 text-indigo-600" />
            <span>Lançar Dízimo de Dizimista Registrado</span>
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Choose Member */}
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400">Selecione o Dizimista *</label>
              <select
                id="tithe-member"
                required
                value={titheForm.dizimistaId}
                onChange={(e) => setTitheForm({ ...titheForm, dizimistaId: e.target.value })}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="">-- Selecionar Dizimista --</option>
                {dizimistas.filter(d => canFilterAll || d.congregacao === currentFilial.id).map(d => {
                  const filial = listFiliais.find(f => f.id === d.congregacao);
                  const displayCong = filial 
                    ? ((filial.name || '').startsWith('Congregação') ? filial.name : `Congregação ${filial.name || ''}`)
                    : d.congregacao;
                  return (
                    <option key={d.id} value={d.id}>{d.nomeCompleto} ({displayCong})</option>
                  );
                })}
              </select>
            </div>

            {/* Value */}
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Valor do Dízimo (R$) *</label>
              <input
                id="tithe-value"
                type="number"
                step="0.01"
                required
                placeholder="R$ 0,00"
                value={titheForm.valor}
                onChange={(e) => setTitheForm({ ...titheForm, valor: e.target.value })}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Date */}
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Data de Entrega *</label>
              <input
                id="tithe-date"
                type="date"
                required
                value={titheForm.data}
                onChange={(e) => setTitheForm({ ...titheForm, data: e.target.value })}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            {/* Payment Method */}
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Forma de Pagamento *</label>
              <select
                id="tithe-pay"
                value={titheForm.formaPagamento}
                onChange={(e) => setTitheForm({ ...titheForm, formaPagamento: e.target.value as FormaPagamento })}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="PIX">PIX</option>
                <option value="Dinheiro">Dinheiro</option>
                <option value="Transferência Bancária">Transferência Bancária</option>
                <option value="Cartão de Crédito">Cartão de Crédito</option>
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Observações adicionais</label>
            <input
              id="tithe-obs"
              type="text"
              placeholder="Ex: dízimo do mês corrente, depósito identificado, etc."
              value={titheForm.observacoes}
              onChange={(e) => setTitheForm({ ...titheForm, observacoes: e.target.value })}
              className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              id="btn-cancel-tithe"
              onClick={() => setShowLaunchTithe(false)}
              className="rounded-xl border border-slate-200 dark:border-slate-800 px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              id="btn-submit-tithe"
              className="rounded-xl bg-indigo-600 px-5 py-2 text-xs font-bold text-white hover:bg-indigo-700 transition shadow-md shadow-indigo-600/10 cursor-pointer"
            >
              Registrar Dízimo
            </button>
          </div>
        </form>
      )}

      {/* Grid: Search left / List middle / Details or rankings right */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Left column: Directory list & Filter */}
        <div className="lg:col-span-2 space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl shadow-sm flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-3 h-4.5 w-4.5 text-slate-400" />
              <input
                id="search-dizimistas"
                type="text"
                placeholder="Pesquisar por nome do dizimista..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent pl-9.5 pr-3 py-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            {/* Seletor de Competência */}
            <div className="w-full md:w-44">
              <input
                id="filter-dizimistas-competencia"
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 font-bold"
                title="Filtrar por Competência (Mês/Ano)"
              />
            </div>

            {/* Filial Selector or Unit Badge */}
            {canFilterAll ? (
              <div className="w-full md:w-56">
                <select
                  id="filter-dizimistas-cong"
                  value={selectedCongregacao}
                  onChange={(e) => setSelectedCongregacao(e.target.value)}
                  className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="all">Todas Congregações</option>
                  <option value="SEDE">Igreja Sede - Central</option>
                  {getFiliaisFiltradas().filter(f => f.id !== 'SEDE').map(f => (
                    <option key={f.id} value={f.id}>{f.name}</option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="flex flex-col justify-center text-xs font-semibold text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-950/40 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 leading-tight">
                <span className="text-[10px] text-slate-400 font-bold uppercase">📍 Unidade / Responsável</span>
                <span className="truncate font-extrabold text-slate-900 dark:text-white">
                  AD Brás PB — {(currentFilial?.name || '').startsWith('Congregação') ? currentFilial?.name : `Congregação ${currentFilial?.name || ''}`}
                </span>
                <span className="text-[10px] text-indigo-600 dark:text-indigo-400 font-bold">
                  Tesoureiro: {currentFilial.tesoureiroLocal || 'Tesoureiro da Congregação'}
                </span>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
            <div className="w-full overflow-x-auto sm:overflow-x-visible">
              <table className="w-full text-left border-collapse table-auto" id="dizimistas-table">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-950 text-slate-500 dark:text-slate-400 text-[10px] font-bold uppercase tracking-wider border-b border-slate-200 dark:border-slate-800">
                    <th className="px-3 py-3">Dizimista</th>
                    <th className="px-3 py-3 whitespace-nowrap">Cadastro</th>
                    {effectivePortalMode !== 'filial' && <th className="px-3 py-3">Unidade</th>}
                    <th className="px-3 py-3 text-center whitespace-nowrap">Situação ({getMesAbrev(selectedMonth)})</th>
                    <th className="px-3 py-3 text-right whitespace-nowrap">Contribuições ({getMesAbrev(selectedMonth)})</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {filteredDizimistas.length > 0 ? (
                    filteredDizimistas.map((d) => {
                       const totalPeriodo = getMemberPeriodoTotal(d.id);
                       const contribsPeriodo = getMemberContributionsPeriodo(d.id);
                       const hasDelivered = contribsPeriodo.length > 0;
                       const isSelected = selectedMemberId === d.id;

                       return (
                        <tr 
                          key={d.id} 
                          onClick={() => setSelectedMemberId(d.id)}
                          className={`hover:bg-slate-50/50 dark:hover:bg-slate-800/20 transition-colors cursor-pointer ${
                            isSelected ? 'bg-indigo-50/20 dark:bg-indigo-950/20 border-l-4 border-indigo-600' : ''
                          }`}
                        >
                          <td className="px-3 py-2.5">
                            <div className="flex items-center gap-2">
                              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-100 dark:bg-indigo-950/60 font-extrabold text-indigo-700 dark:text-indigo-300 text-xs shadow-xs shrink-0">
                                {d.nomeCompleto.charAt(0)}
                              </div>
                              <div className="min-w-0">
                                <p className="font-extrabold text-slate-900 dark:text-slate-100 truncate max-w-[120px] sm:max-w-[150px]" title={d.nomeCompleto}>{d.nomeCompleto}</p>
                                <p className="text-[10px] text-slate-400 font-mono truncate max-w-[90px]" title={d.id}>
                                  ID: {d.id.length > 10 ? `${d.id.slice(0, 8)}...` : d.id}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-slate-600 dark:text-slate-300 font-medium whitespace-nowrap text-[11px]">
                            {formatDateValue(d.criadoEm)}
                          </td>

                          {effectivePortalMode !== 'filial' && (
                            <td className="px-3 py-2.5 text-slate-600 dark:text-slate-300 text-[11px]">
                              {(() => {
                                const filial = listFiliais.find(f => f.id === d.congregacao);
                                if (!filial) return <span className="truncate block max-w-[100px]">{d.congregacao}</span>;
                                const parts = filial.name.split(' - ');
                                const displayName = parts.length > 1 && parts[0] === 'AD Brás' 
                                  ? `AD Brás - ${parts[1]}` 
                                  : parts[0];
                                return <span className="truncate block max-w-[110px]" title={displayName}>{displayName}</span>;
                              })()}
                            </td>
                          )}

                          <td className="px-3 py-2.5 text-center">
                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold whitespace-nowrap ${
                              hasDelivered 
                                ? 'bg-emerald-100 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900/30'
                                : 'bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-900/30'
                            }`}>
                              {hasDelivered ? '🟢 Ativo' : '🟡 Sem Registro'}
                            </span>
                          </td>

                          <td className="px-3 py-2.5 text-right whitespace-nowrap">
                            <p className="font-black text-indigo-600 dark:text-indigo-400 text-xs sm:text-sm">
                              {formatCurrency(totalPeriodo)}
                            </p>
                            <p className="text-[10px] text-slate-400 font-semibold">{contribsPeriodo.length} {contribsPeriodo.length === 1 ? 'entrega' : 'entregas'}</p>
                          </td>
                        </tr>
                      );
                    })
                  ) : isLoading ? (
                    <tr>
                      <td colSpan={effectivePortalMode === 'filial' ? 4 : 5} className="p-8 text-center text-slate-500 animate-pulse">
                        🔄 Carregando dizimistas reais do Supabase (SSOT)...
                      </td>
                    </tr>
                  ) : (
                    <tr>
                      <td colSpan={effectivePortalMode === 'filial' ? 4 : 5} className="p-8 text-center text-slate-500">
                        Nenhum dizimista registrado para os critérios informados.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Right column: Details ledger OR rankings */}
        <div className="space-y-4">
          {activeMember ? (
            /* Member ledger detailed view */
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-4 animate-fade-in" id="dizimista-detail-card">
              <div className="flex items-start justify-between border-b pb-3.5 dark:border-slate-800">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-600 text-white font-bold text-sm shadow-md shadow-indigo-600/10">
                    {activeMember.nomeCompleto.charAt(0)}
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm leading-tight">{activeMember.nomeCompleto}</h3>
                    <span className="text-[10px] font-bold text-indigo-600 bg-indigo-50 dark:bg-indigo-950/40 px-2 py-0.5 rounded-md border border-indigo-100 dark:border-indigo-900/30">
                      Dizimista Registrado
                    </span>
                  </div>
                </div>
                
                <button
                  id="btn-print-dizimista-report"
                  onClick={() => setShowPrintModal(true)}
                  className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
                  title="Imprimir extrato e relatório"
                >
                  <Printer className="h-4 w-4" />
                </button>
              </div>

              {/* Profile Fields */}
              <div className="space-y-2.5 text-[11px] text-slate-600 dark:text-slate-400">
                <p className="flex items-center gap-1.5"><Calendar className="h-3.5 w-3.5 text-slate-400" /> <span className="font-semibold text-slate-700 dark:text-slate-300">Data de Cadastro:</span> {formatDateValue(activeMember.criadoEm)}</p>
                <p className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5 text-slate-400" /> <span className="font-semibold text-slate-700 dark:text-slate-300">Unidade:</span> {listFiliais.find(f => f.id === activeMember.congregacao)?.name || activeMember.congregacao}</p>
              </div>

              {/* Contributions Ledger List */}
              <div className="border-t pt-4 dark:border-slate-800">
                <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-2.5 flex items-center justify-between">
                  <span>Histórico de Entregas</span>
                  <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-extrabold bg-emerald-50 dark:bg-emerald-950/30 px-2.5 py-0.5 rounded-full border border-emerald-200/50">
                    Total: {formatCurrency(getMemberTotal(activeMember.id))}
                  </span>
                </h4>
                
                {activeMemberContribs.length > 0 ? (
                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {activeMemberContribs.map(c => (
                      <div key={c.id} className="flex items-center justify-between p-2.5 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30 text-[11px]">
                        <div>
                          <p className="font-bold text-slate-800 dark:text-slate-100">Dízimo Registrado</p>
                          <p className="text-[10px] text-slate-400 flex items-center gap-1">
                            <Calendar className="h-3 w-3" />
                            {new Date(c.data + 'T12:00:00').toLocaleDateString('pt-BR')} • {c.formaPagamento}
                          </p>
                        </div>
                        <span className="font-extrabold text-emerald-600 dark:text-emerald-400">
                          {formatCurrency(c.valor)}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-500 italic text-center py-4">Nenhum lançamento de dízimo recente.</p>
                )}
              </div>

              <button
                id="btn-close-member-ledger"
                onClick={() => setSelectedMemberId(null)}
                className="w-full text-center py-2 border rounded-xl text-xs font-semibold text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                Voltar ao Resumo Geral
              </button>
            </div>
          ) : (
            /* Histórico do período por padrão */
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-4">
              <div className="border-b pb-3.5 dark:border-slate-800">
                <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm flex items-center gap-1.5">
                  <Award className="h-5 w-5 text-indigo-500" />
                  Resumo Financeiro do Período
                </h3>
                <p className="text-[11px] text-slate-400">Acompanhamento consolidado dos maiores contribuintes.</p>
              </div>

              <div className="space-y-3.5">
                {dizimistasRanking.slice(0, 5).map((d, index) => (
                  <div key={d.id} className="flex items-center gap-3">
                    <div className={`flex h-7 w-7 items-center justify-center rounded-full font-extrabold text-xs shrink-0 ${
                      index === 0 
                        ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/40' 
                        : index === 1 
                        ? 'bg-slate-100 text-slate-600 dark:bg-slate-800' 
                        : 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/30'
                    }`}>
                      {index + 1}
                    </div>
                    
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">{d.nomeCompleto}</p>
                      <p className="text-[10px] text-slate-400 truncate">
                        {(() => {
                          const filial = listFiliais.find(f => f.id === d.congregacao);
                          if (!filial) return '';
                          const parts = filial.name.split(' - ');
                          return parts.length > 1 && parts[0] === 'AD Brás' 
                            ? `AD Brás - ${parts[1]}` 
                            : parts[0];
                        })()}
                      </p>
                    </div>

                    <div className="text-right">
                      <p className="text-xs font-black text-indigo-600 dark:text-indigo-400">
                        {formatCurrency(d.total)}
                      </p>
                      <p className="text-[9px] text-slate-400">{d.count} entregas</p>
                    </div>
                  </div>
                ))}
              </div>

              <div className="rounded-xl bg-slate-50 dark:bg-slate-950/40 p-3 text-[11px] text-slate-500 space-y-1.5">
                <p className="font-bold text-slate-600 dark:text-slate-400">Total Arrecadado por Período:</p>
                <div className="flex justify-between items-center text-xs">
                  <span>Dízimos consolidados:</span>
                  <span className="font-black text-indigo-600 dark:text-indigo-400">
                    {formatCurrency(receitasDizimosEscopo.reduce((sum, r) => sum + r.valor, 0))}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

      </div>

      {/* Resumo Financeiro Footer Bar */}
      <div className="p-4 bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2">
          <span className="font-extrabold text-slate-800 dark:text-slate-200 uppercase text-[10px] tracking-wider">Resumo Financeiro:</span>
        </div>
        <div className="flex flex-wrap items-center gap-3 md:gap-4 text-xs">
          <span>Dizimistas Cadastrados: <strong className="text-slate-900 dark:text-white font-extrabold">{totalDizimistasCadastrados}</strong></span>
          <span className="text-slate-300 dark:text-slate-700">•</span>
          <span>Contribuintes Ativos: <strong className="text-indigo-600 dark:text-indigo-400 font-extrabold">{dizimistasComEntrega}</strong></span>
          <span className="text-slate-300 dark:text-slate-700">•</span>
          <span>Total Arrecadado: <strong className="text-emerald-600 dark:text-emerald-400 font-extrabold">{formatCurrency(totalArrecadadoPeriodo)}</strong></span>
          <span className="text-slate-300 dark:text-slate-700">•</span>
          <span>Último Lançamento: <strong className="text-slate-900 dark:text-white font-extrabold">{ultimaEntregaData}</strong></span>
          <span className="text-slate-300 dark:text-slate-700">•</span>
          <div className="inline-flex items-center gap-1.5">
            <span className="text-slate-500 font-semibold text-[11px]">Prestação Mensal:</span>
            <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 font-extrabold text-[10.5px]">
              🟢 Apta para Prestação
            </span>
          </div>
        </div>
      </div>
      </>
      )}

      {/* Modal de Normas / Governança de Dizimistas */}
      {showGuidelineModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-xl w-full p-6 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 font-extrabold">
                <Info className="h-5 w-5" />
                <span>Diretrizes de Governança — Controle de Dizimistas</span>
              </div>
              <button
                type="button"
                onClick={() => setShowGuidelineModal(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 font-bold text-lg cursor-pointer"
              >
                ×
              </button>
            </div>

            <div className="space-y-3.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              <div className="p-3 bg-indigo-50/80 dark:bg-indigo-950/40 rounded-xl border border-indigo-100 dark:border-indigo-900/30">
                <p className="font-bold text-indigo-900 dark:text-indigo-200">1. Finalidade do Cadastro e SSOT (Single Source of Truth)</p>
                <p className="text-[11px] mt-0.5">O cadastro destina-se à gestão financeira e contábil das contribuições. Os lançamentos de dízimos permanecem integrados ao módulo de Receitas e Entradas, garantindo uma única origem oficial dos dados financeiros para auditoria perante a Igreja Sede.</p>
              </div>

              <div className="p-3 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800">
                <p className="font-bold text-slate-800 dark:text-slate-200">2. Sigilo e Confidencialidade</p>
                <p className="text-[11px] mt-0.5">As informações pessoais e de valores são restritas à Tesouraria e Direção Ministerial, vedada qualquer divulgação pública de valores individuais.</p>
              </div>

              <div className="p-3 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800">
                <p className="font-bold text-slate-800 dark:text-slate-200">3. Vínculo com a Prestação de Contas</p>
                <p className="text-[11px] mt-0.5">Todos os valores registrados alimentam diretamente o relatório mensal de receitas que compõe a prestação de contas entregue à Igreja Sede.</p>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setShowGuidelineModal(false)}
                className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs transition cursor-pointer"
              >
                Entendido
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Relatório de Impressão (PDF/Visualização) */}
      {showPrintModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-3xl w-full p-6 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
              <div className="flex items-center gap-2 text-slate-800 dark:text-slate-100 font-extrabold">
                <Printer className="h-5 w-5 text-indigo-600" />
                <span>Relatório Oficial de Dizimistas e Contribuintes</span>
              </div>
              <button
                type="button"
                onClick={() => setShowPrintModal(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-lg font-bold cursor-pointer"
              >
                ×
              </button>
            </div>

            {/* Document Body for Printing via Report Component Oficial ERP */}
            <div id="printable-dizimistas-sheet" className="p-2 sm:p-4 bg-white rounded-2xl border border-slate-200 dark:border-slate-800 space-y-6 text-slate-800 dark:text-slate-200 print:p-0 print:border-none">
              <DizimistasReport
                items={filteredDizimistas.map((d) => ({
                  id: d.id,
                  codigo: d.id.substring(0, 8).toUpperCase(),
                  nome: d.nomeCompleto,
                  categoria: 'Membro Dizimista',
                  frequencia: 'Mensal',
                  totalContribuido: getMemberPeriodoTotal(d.id),
                  ultimaContribuicao: getMemberContributions(d.id)[0]?.data || undefined,
                }))}
                filialName={currentFilial.name}
                filialCityState={`${currentFilial.city || 'João Pessoa'} - PB`}
                periodo={competenciaAtual}
                tesoureiroLocal={currentFilial.tesoureiroLocal || 'Tesoureiro da Congregação'}
                dirigenteLocal={currentFilial.dirigenteLocal || 'Dirigente da Congregação'}
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowPrintModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                Fechar
              </button>
              <button
                type="button"
                onClick={() => PrintService.printElement('printable-dizimistas-sheet', 'Relação Oficial de Dizimistas - AD Brás Paraíba')}
                className="px-5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 transition cursor-pointer flex items-center gap-1.5"
              >
                <Printer className="h-4 w-4" />
                <span>Imprimir Documento</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
