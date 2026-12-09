import React, { useState } from 'react';
import { ContaPagar, User, Filial, MeioFinanceiro } from '../types';
import { listFiliais } from '../mockData';
import { obterCongregacoesAtivas } from '../lib/consolidacaoEngine';
import { can, Permission } from '../lib/permissions';
import {
  Plus,
  Calendar,
  AlertTriangle,
  CheckCircle,
  ShieldAlert,
  DollarSign,
  RefreshCw,
  Layers,
  MapPin,
  Printer,
  X
} from 'lucide-react';
import { SYSTEM_CONFIG } from '../config/institucional';
import { ContasPagarReport } from '../reports';
import { PrintService } from '../services/PrintService';

interface ContasPagarListProps {
  contasPagar: ContaPagar[];
  onAddContaPagar: (conta: Omit<ContaPagar, 'id' | 'pagoEm' | 'criadoEm'>) => Promise<void> | void;
  onPayConta: (
    contaId: string,
    dataPagamento: string,
    formaPagamento?: string,
    meioPagamento?: MeioFinanceiro
  ) => Promise<void>;
  currentUser: User;
  currentFilial: Filial;
  portalMode?: string;
  filiais?: Filial[];
}

export default function ContasPagarList({
  contasPagar,
  onAddContaPagar,
  onPayConta,
  currentUser,
  currentFilial,
  portalMode = 'admin',
  filiais
}: ContasPagarListProps) {
  const [showAddForm, setShowAddForm] = useState(false);
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'all' | 'Pendente' | 'Pago'>('all');
  const [selectedFilial, setSelectedFilial] = useState<string>('all');

  const [erroForm, setErroForm] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Modal de Baixa / Pagamento Segregado (substitui window.prompt)
  const [baixaModalConta, setBaixaModalConta] = useState<ContaPagar | null>(null);
  const [dataPagamentoInput, setDataPagamentoInput] = useState<string>(
    new Date().toISOString().split('T')[0]
  );
  const [formaPagamentoInput, setFormaPagamentoInput] = useState<string>('PIX');
  const [erroBaixa, setErroBaixa] = useState<string | null>(null);
  const [processandoId, setProcessandoId] = useState<string | null>(null);

  const podeGerirContas = can(currentUser, Permission.GERIR_CONTAS_PAGAR);
  const baseFiliais = filiais && filiais.length > 0 ? filiais : listFiliais;
  const congregacoesOperacionais = obterCongregacoesAtivas(baseFiliais);
  const effectivePortalMode = portalMode === 'filial' ? 'filial' : 'admin';

  // Form states
  const [formData, setFormData] = useState({
    fornecedor: '',
    categoria: 'Aluguel',
    descricao: '',
    valor: '',
    vencimento: new Date().toISOString().split('T')[0],
    recorrencia: 'Mensal' as 'Nenhuma' | 'Mensal' | 'Semanal' | 'Anual',
    filialId: currentUser.filialId === 'SEDE' ? currentFilial.id || 'SEDE' : currentFilial.id
  });

  const todayStr = new Date().toISOString().split('T')[0];
  const canFilterFiliais =
    (currentUser.role === 'ADMIN' ||
      currentUser.role === 'ADMIN_GERAL' ||
      currentUser.role === 'PASTOR' ||
      currentUser.role === 'TESOUREIRO' ||
      currentUser.role === 'SEGUNDO_TESOUREIRO') &&
    currentUser.filialId === 'SEDE';

  const categories = [
    'Aluguel',
    'Energia',
    'Água',
    'Internet',
    'Salários',
    'Contratos',
    'Impostos',
    'Outros'
  ];

  const getBillAlert = (c: ContaPagar) => {
    if (c.situacao === 'Pago') {
      const dataPagoStr = c.pagoEm
        ? new Date(c.pagoEm + 'T12:00:00').toLocaleDateString('pt-BR')
        : 'Data n/d';
      return {
        color:
          'text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900/40 bg-emerald-50 dark:bg-emerald-950/30',
        label: `Pago (${dataPagoStr})`,
        emoji: '🟢'
      };
    }

    const daysDiff = Math.ceil(
      (new Date(c.vencimento).getTime() - new Date(todayStr).getTime()) / (1000 * 60 * 60 * 24)
    );

    if (daysDiff < 0) {
      const dias = Math.abs(daysDiff);
      return {
        color:
          'text-red-700 dark:text-red-300 border-red-200 dark:border-red-900/40 bg-red-50 dark:bg-red-950/30',
        label: `Em atraso (${dias} ${dias === 1 ? 'dia' : 'dias'})`,
        emoji: '🔴'
      };
    }
    if (daysDiff === 0) {
      return {
        color:
          'text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-900/40 bg-amber-50 dark:bg-amber-950/30',
        label: 'Hoje',
        emoji: '🟡'
      };
    }
    if (daysDiff <= 7) {
      return {
        color:
          'text-orange-700 dark:text-orange-300 border-orange-200 dark:border-orange-900/40 bg-orange-50 dark:bg-orange-950/30',
        label: `Em ${daysDiff} ${daysDiff === 1 ? 'dia' : 'dias'}`,
        emoji: '🟠'
      };
    }

    return {
      color:
        'text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900',
      label: `Vence em ${daysDiff} dias`,
      emoji: '🔵'
    };
  };

  const filteredContas = contasPagar
    .filter(c => {
      const matchesStatus = statusFilter === 'all' || c.situacao === statusFilter;
      const matchesFilial = !canFilterFiliais
        ? c.filialId === currentFilial.id
        : selectedFilial === 'all' || c.filialId === selectedFilial;
      return matchesStatus && matchesFilial;
    })
    .sort((a, b) => {
      if (a.situacao !== b.situacao) {
        return a.situacao === 'Pendente' ? -1 : 1;
      }
      return new Date(a.vencimento).getTime() - new Date(b.vencimento).getTime();
    });

  const contasPendentesFilial = contasPagar.filter(
    c =>
      c.situacao === 'Pendente' &&
      (!canFilterFiliais
        ? c.filialId === currentFilial.id
        : selectedFilial === 'all' || c.filialId === selectedFilial)
  );

  const totalPendente = contasPendentesFilial.reduce((sum, c) => sum + c.valor, 0);

  const contasAtrasadasFilial = contasPendentesFilial.filter(
    c => new Date(c.vencimento) < new Date(todayStr)
  );
  const totalAtrasado = contasAtrasadasFilial.reduce((sum, c) => sum + c.valor, 0);

  const contasVencemEstaSemana = contasPagar
    .filter(c => {
      if (c.situacao !== 'Pendente') return false;
      const matchesFilial = !canFilterFiliais
        ? c.filialId === currentFilial.id
        : selectedFilial === 'all' || c.filialId === selectedFilial;
      if (!matchesFilial) return false;
      const daysDiff = Math.ceil(
        (new Date(c.vencimento).getTime() - new Date(todayStr).getTime()) / (1000 * 60 * 60 * 24)
      );
      return daysDiff >= 0 && daysDiff <= 7;
    })
    .sort((a, b) => new Date(a.vencimento).getTime() - new Date(b.vencimento).getTime());

  const totalVencemEstaSemana = contasVencemEstaSemana.reduce((sum, c) => sum + c.valor, 0);
  const proximaDataSemana =
    contasVencemEstaSemana.length > 0
      ? new Date(contasVencemEstaSemana[0].vencimento + 'T12:00:00').toLocaleDateString('pt-BR')
      : null;

  const contratosRecorrentes = contasPagar.filter(
    c =>
      c.recorrencia !== 'Nenhuma' &&
      c.recorrencia !== 'Única' &&
      (!canFilterFiliais
        ? c.filialId === currentFilial.id
        : selectedFilial === 'all' || c.filialId === selectedFilial)
  );

  const proximaRecorrencia = (() => {
    const pendentesRecorrentes = contratosRecorrentes
      .filter(c => c.situacao === 'Pendente')
      .sort((a, b) => new Date(a.vencimento).getTime() - new Date(b.vencimento).getTime());
    if (pendentesRecorrentes.length === 0) return null;
    return new Date(pendentesRecorrentes[0].vencimento + 'T12:00:00').toLocaleDateString('pt-BR');
  })();

  const proximoVencimento = (() => {
    const pendentes = [...contasPendentesFilial].sort(
      (a, b) => new Date(a.vencimento).getTime() - new Date(b.vencimento).getTime()
    );
    if (pendentes.length === 0) return 'Nenhum pendente';
    return new Date(pendentes[0].vencimento + 'T12:00:00').toLocaleDateString('pt-BR');
  })();

  const contasPagasFilial = contasPagar.filter(
    c =>
      c.situacao === 'Pago' &&
      (!canFilterFiliais
        ? c.filialId === currentFilial.id
        : selectedFilial === 'all' || c.filialId === selectedFilial)
  );

  const ultimoPagamentoData = (() => {
    if (contasPagasFilial.length === 0) return 'Nenhum registro';
    const ordenadas = [...contasPagasFilial].sort((a, b) => {
      const dataA = a.pagoEm || a.vencimento;
      const dataB = b.pagoEm || b.vencimento;
      return new Date(dataB).getTime() - new Date(dataA).getTime();
    });
    const dt = ordenadas[0].pagoEm || ordenadas[0].vencimento;
    return new Date(dt + 'T12:00:00').toLocaleDateString('pt-BR');
  })();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErroForm(null);
    setFeedback(null);

    if (!podeGerirContas) {
      setErroForm('Acesso negado: perfil atual não possui permissão para agendar compromissos.');
      return;
    }

    if (!formData.fornecedor.trim() || !formData.valor || Number(formData.valor) <= 0) {
      setErroForm('Por favor preencha fornecedor e valor válido maior que zero.');
      return;
    }

    setIsSubmitting(true);
    try {
      await onAddContaPagar({
        fornecedor: formData.fornecedor.trim(),
        categoria: formData.categoria,
        descricao:
          formData.descricao.trim() || `${formData.categoria} - ${formData.fornecedor.trim()}`,
        valor: Number(formData.valor),
        vencimento: formData.vencimento,
        recorrencia: formData.recorrencia,
        filialId: formData.filialId,
        situacao: 'Pendente'
      });

      setFormData({
        fornecedor: '',
        categoria: 'Aluguel',
        descricao: '',
        valor: '',
        vencimento: new Date().toISOString().split('T')[0],
        recorrencia: 'Mensal',
        filialId: currentUser.filialId === 'SEDE' ? currentFilial.id || 'SEDE' : currentFilial.id
      });
      setShowAddForm(false);
      setFeedback({ type: 'success', text: 'Compromisso financeiro agendado com sucesso.' });
    } catch (err: any) {
      setErroForm(err?.message || 'Erro ao agendar compromisso financeiro.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const abrirModalBaixa = (conta: ContaPagar) => {
    setBaixaModalConta(conta);
    setDataPagamentoInput(new Date().toISOString().split('T')[0]);
    setFormaPagamentoInput(conta.formaPagamento || 'PIX');
    setErroBaixa(null);
  };

  const confirmarBaixaConta = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!baixaModalConta) return;
    if (!dataPagamentoInput.trim()) {
      setErroBaixa('Informe a data de pagamento.');
      return;
    }

    setErroBaixa(null);
    setProcessandoId(baixaModalConta.id);

    const forma = formaPagamentoInput || 'PIX';
    const meio: MeioFinanceiro = forma.toLowerCase().includes('dinheiro')
      ? 'CAIXA_FISICO'
      : 'CONTA_BANCARIA';

    try {
      await onPayConta(baixaModalConta.id, dataPagamentoInput.trim(), forma, meio);
      const nomePago = baixaModalConta.fornecedor;
      setBaixaModalConta(null);
      setFeedback({
        type: 'success',
        text: `Pagamento de "${nomePago}" baixado via ${forma} e convertido em despesa efetivada.`
      });
    } catch (err: any) {
      setErroBaixa(
        err?.message ||
          'Não foi possível baixar a conta por regra de custódia ou competência fechada.'
      );
    } finally {
      setProcessandoId(null);
    }
  };

  return (
    <div className="space-y-6" id="contas-pagar-container">
      {/* Title Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100">
            {effectivePortalMode === 'filial'
              ? 'Compromissos Financeiros da Congregação'
              : 'Controle de Compromissos e Contas a Pagar'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {effectivePortalMode === 'filial'
              ? 'Gestão e controle dos compromissos financeiros e despesas recorrentes sob responsabilidade da congregação.'
              : 'Planejamento financeiro de contratos recorrentes (Aluguel, Luz, Água, Internet, Salários) com baixa automática e trava de custódia.'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            id="btn-print-contas-toggle"
            type="button"
            onClick={() => setShowPrintModal(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs px-3.5 py-2.5 transition cursor-pointer"
            title="Imprimir Relação de Compromissos"
          >
            <Printer className="h-4 w-4 text-indigo-500" />
            <span>Imprimir Relação</span>
          </button>
          {podeGerirContas && (
            <button
              id="btn-add-conta-toggle"
              type="button"
              onClick={() => {
                setShowAddForm(!showAddForm);
                setErroForm(null);
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs px-4 py-2.5 shadow-lg shadow-amber-600/20 transition cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              {effectivePortalMode === 'filial' ? 'Novo Compromisso' : 'Agendar Conta / Despesa'}
            </button>
          )}
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`rounded-2xl p-4 border flex items-start justify-between gap-3 text-xs ${
            feedback.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/50 border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-200'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {feedback.type === 'success' ? (
              <CheckCircle className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
            )}
            <span className="font-semibold">{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="opacity-60 hover:opacity-100 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Card Institucional de Responsabilidade (Portal da Filial) */}
      {effectivePortalMode === 'filial' && (
        <div
          className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white p-5 rounded-2xl shadow-md border border-indigo-800/40 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
          id="card-institucional-responsabilidade-contas"
        >
          <div className="space-y-2.5 w-full">
            <div className="flex items-center gap-2 text-indigo-300 text-[10px] font-extrabold uppercase tracking-wider">
              <ShieldAlert className="h-4 w-4 text-indigo-400" />
              <span>Responsabilidade Institucional</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-xs">
              <div className="bg-white/5 p-2.5 rounded-xl border border-white/10 space-y-0.5">
                <span className="text-[10px] text-indigo-200/80 font-bold uppercase tracking-wider block mb-0.5">
                  🏛 Proprietário
                </span>
                <p className="font-extrabold text-white text-[11px] leading-tight">
                  {SYSTEM_CONFIG.legalNameLine1}
                </p>
                <p className="font-semibold text-indigo-200 text-[10px] leading-tight">
                  {SYSTEM_CONFIG.legalNameLine2}
                </p>
              </div>
              <div className="bg-white/5 p-2.5 rounded-xl border border-white/10">
                <span className="text-[10px] text-indigo-200/80 font-bold uppercase tracking-wider block mb-0.5">
                  📍 Congregação
                </span>
                <p className="font-extrabold text-white text-[11px]">
                  AD Brás PB —{' '}
                  {(currentFilial?.name || '').startsWith('Congregação')
                    ? currentFilial?.name
                    : `Congregação ${currentFilial?.name || ''}`}
                </p>
              </div>
              <div className="bg-white/5 p-2.5 rounded-xl border border-white/10">
                <span className="text-[10px] text-indigo-200/80 font-bold uppercase tracking-wider block mb-0.5">
                  👤 Gestores Locais
                </span>
                <p className="font-extrabold text-white text-[11px]">
                  Tesoureiro: {currentFilial.tesoureiroLocal || 'Tesoureiro da Congregação'}
                </p>
                <span className="text-[10px] text-indigo-300 font-semibold block">
                  Dirigente: {currentFilial.dirigenteLocal || 'Dirigente da Congregação'}
                </span>
              </div>
              <div className="bg-white/5 p-2.5 rounded-xl border border-white/10 flex flex-col justify-between">
                <span className="text-[10px] text-indigo-200/80 font-bold uppercase tracking-wider block mb-0.5">
                  🛡️ Situação
                </span>
                {contasAtrasadasFilial.length === 0 ? (
                  <span className="inline-flex items-center gap-1 text-xs font-black text-emerald-300 bg-emerald-950/60 px-2 py-1 rounded-lg border border-emerald-800/50 w-fit">
                    🟢 Regular
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs font-black text-amber-300 bg-amber-950/60 px-2 py-1 rounded-lg border border-amber-800/50 w-fit">
                    🟡 {contasAtrasadasFilial.length}{' '}
                    {contasAtrasadasFilial.length === 1 ? 'pendência' : 'pendências'}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Aggregate Indicators */}
      {effectivePortalMode === 'filial' ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm flex items-center gap-4">
            <div className="p-3 rounded-xl bg-amber-100 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 shrink-0">
              <DollarSign className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                💰 Compromissos Pendentes
              </p>
              <div className="text-xs text-slate-500 dark:text-slate-400 font-semibold">
                {contasPendentesFilial.length}{' '}
                {contasPendentesFilial.length === 1 ? 'compromisso' : 'compromissos'}
              </div>
              <h3 className="text-xl font-extrabold text-slate-800 dark:text-white mt-0.5">
                {totalPendente.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
              </h3>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm flex items-center gap-4">
            <div className="p-3 rounded-xl bg-orange-100 dark:bg-orange-950/50 text-orange-600 dark:text-orange-400 shrink-0">
              <Calendar className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                📅 Vencimentos da Semana
              </p>
              <h3 className="text-xl font-extrabold text-slate-800 dark:text-slate-100">
                {contasVencemEstaSemana.length}{' '}
                {contasVencemEstaSemana.length === 1 ? 'conta' : 'contas'}{' '}
                <span className="text-xs text-slate-500 font-semibold">
                  ({totalVencemEstaSemana.toLocaleString('pt-BR', {
                    style: 'currency',
                    currency: 'BRL'
                  })})
                </span>
              </h3>
              {proximaDataSemana && (
                <p className="text-[11px] text-orange-600 dark:text-orange-400 font-bold mt-0.5">
                  Próximo: {proximaDataSemana}
                </p>
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-amber-300/30 dark:border-slate-800 bg-amber-500/[0.02] dark:bg-slate-950 p-4 shadow-sm flex items-center gap-4">
            <div className="p-3 rounded-xl bg-sky-100 dark:bg-sky-950/50 text-sky-600 dark:text-sky-400 shrink-0">
              <RefreshCw className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                🔁 Obrigações Recorrentes
              </p>
              <h3 className="text-xl font-extrabold text-slate-700 dark:text-slate-200">
                {contratosRecorrentes.length}{' '}
                {contratosRecorrentes.length === 1 ? 'contrato' : 'contratos'}
              </h3>
              {proximaRecorrencia && (
                <p className="text-[11px] text-sky-600 dark:text-sky-400 font-bold mt-0.5">
                  Próxima recorrência: {proximaRecorrencia}
                </p>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm flex items-center gap-4">
            <div className="p-3 rounded-xl bg-amber-100 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 shrink-0">
              <DollarSign className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                Total Pendente Hoje
              </p>
              <h3 className="text-xl font-extrabold text-slate-800 dark:text-white">
                {totalPendente.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
              </h3>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm flex items-center gap-4">
            <div className="p-3 rounded-xl bg-red-100 dark:bg-red-950/50 text-red-600 dark:text-red-400 shrink-0">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                Crítico / Em Atraso
              </p>
              <h3 className="text-xl font-extrabold text-red-600 dark:text-red-400">
                {totalAtrasado.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
              </h3>
            </div>
          </div>

          <div className="rounded-2xl border border-amber-300/30 dark:border-slate-800 bg-amber-500/[0.02] dark:bg-slate-950 p-4 shadow-sm flex items-center gap-4">
            <div className="p-3 rounded-xl bg-orange-100 dark:bg-orange-950/50 text-orange-600 dark:text-orange-400 shrink-0">
              <RefreshCw className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                Compromissos Recorrentes
              </p>
              <h3 className="text-xl font-extrabold text-slate-700 dark:text-slate-200">
                {contratosRecorrentes.length} Contratos Ativos
              </h3>
            </div>
          </div>
        </div>
      )}

      {/* Add Scheduled Bill Form */}
      {showAddForm && podeGerirContas && (
        <form
          onSubmit={handleSubmit}
          className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-amber-100 dark:border-amber-950 shadow-md space-y-4 animate-slide-up"
          id="form-add-conta-pagar"
        >
          <h3 className="font-bold text-sm text-slate-800 dark:text-slate-100 border-b pb-2 dark:border-slate-800">
            Agendar Compromisso / Lançamento Futuro
          </h3>

          {erroForm && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{erroForm}</span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                Credor / Fornecedor *
              </label>
              <input
                id="cp-fornecedor"
                type="text"
                required
                placeholder="Ex: Energisa Paraíba"
                value={formData.fornecedor}
                onChange={e => setFormData({ ...formData, fornecedor: e.target.value })}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                Categoria *
              </label>
              <select
                id="cp-categoria"
                value={formData.categoria}
                onChange={e => setFormData({ ...formData, categoria: e.target.value })}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
              >
                {categories.map(cat => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                Recorrência do Compromisso *
              </label>
              <select
                id="cp-recorrencia"
                value={formData.recorrencia}
                onChange={e => setFormData({ ...formData, recorrencia: e.target.value as any })}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
              >
                <option value="Nenhuma">Nenhuma (Única vez)</option>
                <option value="Mensal">Mensal (Todo mês)</option>
                <option value="Semanal">Semanal (Toda semana)</option>
                <option value="Anual">Anual (Todo ano)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                Valor Previsto (R$) *
              </label>
              <input
                id="cp-valor"
                type="number"
                step="0.01"
                required
                placeholder="R$ 0,00"
                value={formData.valor}
                onChange={e => setFormData({ ...formData, valor: e.target.value })}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                Data de Vencimento *
              </label>
              <input
                id="cp-vencimento"
                type="date"
                required
                value={formData.vencimento}
                onChange={e => setFormData({ ...formData, vencimento: e.target.value })}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                Vincular à Unidade *
              </label>
              {canFilterFiliais ? (
                <select
                  id="cp-filial"
                  value={formData.filialId}
                  onChange={e => setFormData({ ...formData, filialId: e.target.value })}
                  className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                >
                  <option value="SEDE">Igreja Sede - Central</option>
                  {congregacoesOperacionais.map(f => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  id="cp-filial-locked"
                  type="text"
                  readOnly
                  value={currentFilial.name}
                  className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-2.5 text-slate-500 font-semibold focus:outline-none"
                />
              )}
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
              Descrição Detalhada do Gasto
            </label>
            <input
              id="cp-descricao"
              type="text"
              placeholder="Ex: Fatura de energia elétrica do templo"
              value={formData.descricao}
              onChange={e => setFormData({ ...formData, descricao: e.target.value })}
              className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              id="btn-cp-cancel"
              onClick={() => setShowAddForm(false)}
              className="rounded-xl border border-slate-200 dark:border-slate-800 px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              id="btn-cp-submit"
              disabled={isSubmitting}
              className="rounded-xl bg-amber-600 px-5 py-2 text-xs font-bold text-white hover:bg-amber-700 disabled:opacity-50 transition shadow-md shadow-amber-600/15 cursor-pointer"
            >
              {isSubmitting ? 'Salvando...' : 'Agendar Conta'}
            </button>
          </div>
        </form>
      )}

      {/* Filter Options */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl shadow-sm flex flex-col md:flex-row gap-4 items-center justify-between">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <Layers className="h-4 w-4" /> Filtros:
          </span>
          <button
            id="filter-cp-all"
            type="button"
            onClick={() => setStatusFilter('all')}
            className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
              statusFilter === 'all'
                ? 'bg-amber-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60'
            }`}
          >
            Todos
          </button>
          <button
            id="filter-cp-pendente"
            type="button"
            onClick={() => setStatusFilter('Pendente')}
            className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
              statusFilter === 'Pendente'
                ? 'bg-amber-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60'
            }`}
          >
            Pendentes / Em Aberto
          </button>
          <button
            id="filter-cp-pago"
            type="button"
            onClick={() => setStatusFilter('Pago')}
            className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
              statusFilter === 'Pago'
                ? 'bg-amber-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60'
            }`}
          >
            Pagos / Consolidados
          </button>
        </div>

        {canFilterFiliais ? (
          <div className="w-full md:w-64">
            <select
              id="filter-cp-filial"
              value={selectedFilial}
              onChange={e => setSelectedFilial(e.target.value)}
              className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
            >
              <option value="all">Todas Congregações</option>
              <option value="SEDE">Igreja Sede - Central</option>
              {congregacoesOperacionais.map(f => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <div className="flex items-center gap-3 bg-indigo-50/80 dark:bg-indigo-950/30 px-3.5 py-2 rounded-xl border border-indigo-100 dark:border-indigo-900/30">
            <MapPin className="h-4 w-4 text-indigo-500 shrink-0" />
            <div className="text-[11px] leading-tight">
              <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">
                📍 Unidade
              </span>
              <span className="font-extrabold text-slate-800 dark:text-slate-200">
                AD Brás PB —{' '}
                {(currentFilial?.name || '').startsWith('Congregação')
                  ? currentFilial?.name
                  : `Congregação ${currentFilial?.name || ''}`}
              </span>
              <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium ml-1.5">
                • {currentFilial.city || 'João Pessoa'} – PB
              </span>
              <span className="text-[10px] text-indigo-600 dark:text-indigo-400 font-bold ml-2">
                👤 Tesoureiro: {currentFilial.tesoureiroLocal || 'Tesoureiro da Congregação'}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Card Situação da Congregação (Portal Filial) */}
      {effectivePortalMode === 'filial' && (
        <div
          className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white p-4 rounded-2xl border border-indigo-800/40 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
          id="card-situacao-congregação"
        >
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-indigo-500/20 rounded-lg text-indigo-300">
              <ShieldAlert className="h-4 w-4" />
            </div>
            <div>
              <span className="text-[10px] uppercase font-extrabold text-indigo-300 tracking-wider block">
                Situação da Congregação
              </span>
              <p className="font-bold text-slate-200 text-[11px]">
                Resumo de conformidade dos compromissos locais
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold">
            {contasAtrasadasFilial.length > 0 ? (
              <span className="flex items-center gap-1 text-red-400 bg-red-950/40 px-2.5 py-1 rounded-lg border border-red-800/40">
                🔴 Existem {contasAtrasadasFilial.length}{' '}
                {contasAtrasadasFilial.length === 1 ? 'conta vencida' : 'contas vencidas'}
              </span>
            ) : contasVencemEstaSemana.length > 0 ? (
              <span className="flex items-center gap-1 text-amber-300 bg-amber-950/40 px-2.5 py-1 rounded-lg border border-amber-800/40">
                🟡 Existem {contasVencemEstaSemana.length}{' '}
                {contasVencemEstaSemana.length === 1
                  ? 'compromisso vencendo'
                  : 'compromissos vencendo'}
              </span>
            ) : (
              <span className="flex items-center gap-1 text-emerald-400 bg-emerald-950/40 px-2.5 py-1 rounded-lg border border-emerald-800/40">
                🟢 Todas as obrigações em dia
              </span>
            )}
          </div>
        </div>
      )}

      {/* Accounts Payable Table list */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse" id="contas-pagar-table">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-950 text-slate-500 dark:text-slate-400 text-[10px] font-bold uppercase tracking-wider border-b border-slate-200 dark:border-slate-800">
                <th className="p-4">
                  {effectivePortalMode === 'filial' ? 'Fornecedor / Credor' : 'Credor'}
                </th>
                {effectivePortalMode !== 'filial' && <th className="p-4">Congregação</th>}
                <th className="p-4">Vencimento</th>
                <th className="p-4">Categoria / Descrição</th>
                <th className="p-4">Recorrência</th>
                <th className="p-4 text-center">Situação / Alerta</th>
                <th className="p-4 text-right">Valor</th>
                <th className="p-4 text-center">Custódia / Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {filteredContas.length > 0 ? (
                filteredContas.map(c => {
                  const alertProps = getBillAlert(c);
                  const filName = (() => {
                    const filial = baseFiliais.find(f => f.id === c.filialId);
                    if (!filial) return c.filialId;
                    const parts = filial.name.split(' - ');
                    return parts.length > 1 && parts[0] === 'AD Brás'
                      ? `AD Brás - ${parts[1]}`
                      : parts[0];
                  })();
                  const isPending = c.situacao === 'Pendente';
                  return (
                    <tr
                      key={c.id}
                      className="hover:bg-slate-50/50 dark:hover:bg-slate-800/25 transition-colors"
                    >
                      <td className="p-4 font-bold text-slate-800 dark:text-slate-100">
                        {c.fornecedor}
                      </td>
                      {effectivePortalMode !== 'filial' && (
                        <td className="p-4 text-slate-500">
                          <p className="font-semibold text-slate-800 dark:text-slate-200">
                            {filName}
                          </p>
                          <span className="text-[10px] text-slate-400">{c.filialId}</span>
                        </td>
                      )}
                      <td className="p-4 font-medium text-slate-600 dark:text-slate-300">
                        <div className="flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5 text-slate-400" />
                          {new Date(c.vencimento + 'T12:00:00').toLocaleDateString('pt-BR')}
                        </div>
                      </td>
                      <td className="p-4">
                        <div>
                          <span className="inline-block bg-slate-100 dark:bg-slate-800 font-bold text-[10px] px-1.5 py-0.5 rounded text-slate-600 dark:text-slate-400">
                            {c.categoria}
                          </span>
                          <p className="text-[11px] text-slate-500 mt-1">
                            {c.descricao || 'Nenhuma descrição informada.'}
                          </p>
                        </div>
                      </td>
                      <td className="p-4">
                        <span className="inline-flex items-center gap-1 text-[10px] text-slate-500">
                          {c.recorrencia !== 'Nenhuma' && (
                            <RefreshCw className="h-3 w-3 text-emerald-500" />
                          )}
                          {c.recorrencia || 'Nenhuma'}
                        </span>
                      </td>
                      <td className="p-4 text-center">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold border ${alertProps.color}`}
                        >
                          <span>{alertProps.emoji}</span>
                          <span>{alertProps.label}</span>
                        </span>
                      </td>
                      <td className="p-4 text-right font-extrabold text-slate-900 dark:text-white">
                        {c.valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                      </td>
                      <td className="p-4 text-center whitespace-nowrap">
                        {isPending ? (
                          podeGerirContas ? (
                            <button
                              id={`btn-pay-conta-${c.id}`}
                              type="button"
                              disabled={processandoId === c.id}
                              onClick={() => abrirModalBaixa(c)}
                              className="bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-bold text-[10px] px-3 py-1.5 rounded-lg shadow-sm transition cursor-pointer"
                            >
                              {processandoId === c.id ? 'Baixando...' : 'Baixar / Pagar'}
                            </button>
                          ) : (
                            <span className="text-[10px] text-slate-400 font-medium">
                              Somente Leitura
                            </span>
                          )
                        ) : (
                          <div className="inline-flex flex-col items-center gap-0.5">
                            <div className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-600 bg-emerald-50 dark:bg-emerald-950/20 px-2 py-1 rounded-lg">
                              <CheckCircle className="h-3.5 w-3.5 text-emerald-500" /> Pago em{' '}
                              {c.pagoEm
                                ? new Date(c.pagoEm + 'T12:00:00').toLocaleDateString('pt-BR')
                                : 'Data n/d'}
                            </div>
                            <span className="text-[9px] text-slate-400">
                              {c.formaPagamento || c.meioPagamento || 'PIX'}
                            </span>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td
                    colSpan={effectivePortalMode === 'filial' ? 7 : 8}
                    className="p-8 text-center text-slate-500"
                  >
                    Nenhum compromisso financeiro agendado ou encontrado.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Footer */}
        {effectivePortalMode === 'filial' ? (
          <div className="p-4 bg-slate-50 dark:bg-slate-950/40 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-300">
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-slate-800 dark:text-slate-200 uppercase text-[10px] tracking-wider">
                Resumo Financeiro:
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-3 md:gap-4 text-xs">
              <span>
                Compromissos cadastrados:{' '}
                <strong className="text-slate-900 dark:text-white font-extrabold">
                  {filteredContas.length}
                </strong>
              </span>
              <span className="text-slate-300 dark:text-slate-700">•</span>
              <span>
                Valor em aberto:{' '}
                <strong className="text-amber-600 dark:text-amber-400 font-extrabold">
                  {filteredContas
                    .filter(c => c.situacao === 'Pendente')
                    .reduce((sum, c) => sum + c.valor, 0)
                    .toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                </strong>
              </span>
              <span className="text-slate-300 dark:text-slate-700">•</span>
              <span>
                Próximo vencimento:{' '}
                <strong className="text-indigo-600 dark:text-indigo-400 font-extrabold">
                  {proximoVencimento}
                </strong>
              </span>
              <span className="text-slate-300 dark:text-slate-700">•</span>
              <span>
                Último pagamento:{' '}
                <strong className="text-emerald-600 dark:text-emerald-400 font-extrabold">
                  {ultimoPagamentoData}
                </strong>
              </span>
              <span className="text-slate-300 dark:text-slate-700">•</span>
              <div className="inline-flex items-center gap-1.5">
                <span className="text-slate-500 font-semibold text-[11px]">
                  Situação da Prestação Mensal:
                </span>
                {contasAtrasadasFilial.length === 0 ? (
                  <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 font-extrabold text-[10.5px]">
                    🟢 Apta para Prestação
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 font-extrabold text-[10.5px]">
                    🟡 Existem pendências financeiras
                  </span>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="p-4 bg-slate-50 dark:bg-slate-950/40 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Mostrando {filteredContas.length} contas agendadas</span>
            <span className="font-semibold text-slate-700 dark:text-slate-300">
              Total exibido:{' '}
              {filteredContas
                .reduce((sum, c) => sum + c.valor, 0)
                .toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
            </span>
          </div>
        )}
      </div>

      {/* Modal de Baixa / Pagamento Segregado */}
      {baixaModalConta && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2 text-slate-900 dark:text-white">
                <DollarSign className="h-5 w-5 text-amber-600" />
                <h3 className="text-base font-black">Baixar / Quitar Compromisso</h3>
              </div>
              <button
                type="button"
                onClick={() => setBaixaModalConta(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs space-y-1">
              <p className="font-extrabold text-slate-900 dark:text-white">
                {baixaModalConta.fornecedor}
              </p>
              <p className="text-slate-500">
                Categoria: <strong>{baixaModalConta.categoria}</strong> • Unidade:{' '}
                <strong>{baixaModalConta.filialId}</strong>
              </p>
              <p className="font-black text-amber-600 dark:text-amber-400 text-sm">
                Valor: {baixaModalConta.valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
              </p>
            </div>

            {erroBaixa && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{erroBaixa}</span>
              </div>
            )}

            <form onSubmit={confirmarBaixaConta} className="space-y-3">
              <div>
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Data do Pagamento *
                </label>
                <input
                  type="date"
                  required
                  value={dataPagamentoInput}
                  onChange={e => setDataPagamentoInput(e.target.value)}
                  className="w-full text-xs p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Custódia / Forma de Pagamento *
                </label>
                <select
                  value={formaPagamentoInput}
                  onChange={e => setFormaPagamentoInput(e.target.value)}
                  className="w-full text-xs font-bold p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  <option value="PIX">Conta Bancária / PIX</option>
                  <option value="Dinheiro Físico">Caixa Físico (Dinheiro)</option>
                </select>
                <p className="text-[10px] text-slate-400 mt-1">
                  O sistema validará o saldo disponível na custódia selecionada e registrará a despesa automaticamente.
                </p>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setBaixaModalConta(null)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={processandoId === baixaModalConta.id}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-black cursor-pointer"
                >
                  {processandoId === baixaModalConta.id ? 'Processando...' : 'Confirmar Baixa'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de Impressão de Compromissos Financeiros */}
      {showPrintModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-4xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-6">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
              <div className="flex items-center gap-2 text-slate-800 dark:text-slate-100">
                <Printer className="h-5 w-5 text-indigo-600" />
                <h3 className="text-base font-bold">Relatório de Compromissos Financeiros</h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    PrintService.printElement(
                      'printable-contas-sheet',
                      'Relatório de Compromissos Financeiros - AD Brás Paraíba'
                    )
                  }
                  className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold px-4 py-2 rounded-xl transition cursor-pointer"
                >
                  <Printer className="h-4 w-4" />
                  Imprimir / PDF
                </button>
                <button
                  type="button"
                  onClick={() => setShowPrintModal(false)}
                  className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div
              id="printable-contas-sheet"
              className="p-2 sm:p-4 bg-white rounded-2xl border border-slate-200 dark:border-slate-800 space-y-6 print:bg-white print:border-none print:p-0"
            >
              <ContasPagarReport
                items={filteredContas.map(c => ({
                  id: c.id,
                  fornecedor: c.fornecedor,
                  categoria: c.categoria,
                  vencimento: new Date(c.vencimento + 'T12:00:00').toLocaleDateString('pt-BR'),
                  valor: c.valor,
                  situacao: getBillAlert(c).label,
                  recorrente: c.recorrencia !== 'Nenhuma'
                }))}
                filialName={currentFilial.name}
                filialCityState={`${currentFilial.city || 'João Pessoa'} - PB`}
                periodo={new Date()
                  .toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
                  .replace(/^\w/, char => char.toUpperCase())}
                tesoureiroLocal={currentFilial.tesoureiroLocal || 'Tesoureiro da Congregação'}
                dirigenteLocal={currentFilial.dirigenteLocal || 'Dirigente da Congregação'}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
