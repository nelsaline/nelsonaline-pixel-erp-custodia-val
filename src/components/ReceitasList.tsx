import React, { useRef, useState } from 'react';
import {
  Receita,
  ReceitaCategoria,
  FormaPagamento,
  User,
  Filial,
  Dizimista,
  PrestacaoContas,
  MeioFinanceiro
} from '../types';
import { SYSTEM_CONFIG } from '../config/institucional';
import {
  Plus,
  Search,
  FileText,
  Download,
  Calendar,
  Trash2,
  CheckCircle2,
  UploadCloud,
  Loader2,
  Building2,
  ShieldCheck,
  TrendingUp,
  Coins,
  Printer,
  BookOpen,
  Lock,
  X,
  AlertTriangle,
  RotateCcw
} from 'lucide-react';
import { databaseService, safeStorage } from '../lib/databaseService';
import { obterCongregacoesAtivas, carregarFiliaisSanitizadas } from '../lib/consolidacaoEngine';
import {
  isCompetenciaFechada,
  isReceitaAtivaParaCalculo,
  sugerirMeioFinanceiro
} from '../utils/financeiroSegregado';
import { can, Permission } from '../lib/permissions';
import { ReceitasReport } from '../reports/modules/ReceitasReport';
import ModalRetificarCustodiaReceita from './retificacao/ModalRetificarCustodiaReceita';
import { PrintService } from '../services/PrintService';
import { getFormattedRoleTitle, inferGenderByName } from '../utils/roleUtils';
import { useCompetencia } from '../context/CompetenciaContext';
import { obterDataSugeridaCompetencia, validarDataPertenceCompetencia } from '../utils/dateUtils';

interface ReceitasListProps {
  receitas: Receita[];
  onAddReceita: (receita: Omit<Receita, 'id' | 'criadoEm' | 'criadoPor'>) => void | Promise<void>;
  onRetificarReceita?: (
    id: string,
    motivo: string,
    substituicao?: Partial<Omit<Receita, 'id' | 'criadoEm'>>
  ) => Promise<any>;
  closedMonths?: string[];
  prestacoes?: PrestacaoContas[];
  currentUser: User;
  currentFilial: Filial;
  dizimistas: Dizimista[];
  portalMode?: string;
  filiais?: Filial[];
}

export default function ReceitasList({
  receitas,
  onAddReceita,
  onRetificarReceita,
  closedMonths = [],
  prestacoes = [],
  currentUser,
  currentFilial,
  dizimistas,
  portalMode,
  filiais
}: ReceitasListProps) {
  const [showAddForm, setShowAddForm] = useState(false);
  const submitLockRef = useRef(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showNormasModal, setShowNormasModal] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [custodyCorrection, setCustodyCorrection] = useState<Receita | null>(null);
  const [comprovantePreview, setComprovantePreview] = useState<{
    url: string;
    name: string;
  } | null>(null);

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const [retificandoAlvo, setRetificandoAlvo] = useState<Receita | null>(null);
  const [motivoRetificacao, setMotivoRetificacao] = useState('');
  const [incluirSubstituta, setIncluirSubstituta] = useState(true);
  const [novoValor, setNovoValor] = useState('');
  const [novoMeio, setNovoMeio] = useState<'CAIXA_FISICO' | 'CONTA_BANCARIA'>('CAIXA_FISICO');
  const [novaDescricao, setNovaDescricao] = useState('');
  const [erroRetificacao, setErroRetificacao] = useState<string | null>(null);

  const [confirmEstornoReceita, setConfirmEstornoReceita] = useState<Receita | null>(null);
  const [motivoEstornoInput, setMotivoEstornoInput] = useState('');
  const [erroEstorno, setErroEstorno] = useState<string | null>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedFilial, setSelectedFilial] = useState<string>('all');

  const effectivePortalMode =
    portalMode === 'filial' ? 'filial' : currentUser.filialId !== 'SEDE' ? 'filial' : 'admin';

  const podeLancarReceita = can(currentUser, Permission.LANCAR_RECEITA);
  const { competenciaAtiva } = useCompetencia();
  const [selectedCompetencia, setSelectedCompetencia] = useState<string>(competenciaAtiva || '2026-11');
  const podeRetificarReceita = can(currentUser, Permission.RETIFICAR_RECEITA);

  const [formData, setFormData] = useState({
    data: obterDataSugeridaCompetencia(competenciaAtiva || '2026-11'),
    filialId: currentUser.filialId === 'SEDE' ? currentFilial.id || 'SEDE' : currentFilial.id,
    categoria: 'Dízimos' as ReceitaCategoria,
    descricao: '',
    valor: '',
    valorDinheiro: '',
    valorPix: '',
    formaPagamento: 'PIX' as FormaPagamento,
    dizimistaId: '',
    observacoes: ''
  });

  const [uploadedFile, setUploadedFile] = useState<{
    name: string;
    url: string;
    path?: string;
  } | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const canFilterFiliais =
    (currentUser.role === 'ADMIN' ||
      currentUser.role === 'ADMIN_GERAL' ||
      currentUser.role === 'PASTOR' ||
      currentUser.role === 'TESOUREIRO' ||
      currentUser.role === 'SEGUNDO_TESOUREIRO') &&
    currentUser.filialId === 'SEDE';

  const baseFiliais =
    filiais && filiais.length > 0
      ? filiais
      : carregarFiliaisSanitizadas(safeStorage.getItem('st_filiais'));

  const filteredReceitas = receitas
    .filter(r => {
      const mesRec = (r.data || '').slice(0, 7);
      const matchesCompetencia = selectedCompetencia === 'all' || mesRec === selectedCompetencia;
      const matchesSearch =
        (r.descricao || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (r.dizimistaNome && r.dizimistaNome.toLowerCase().includes(searchTerm.toLowerCase()));
      const matchesCategory = selectedCategory === 'all' || r.categoria === selectedCategory;
      const matchesFilial = canFilterFiliais
        ? selectedFilial === 'all' || r.filialId === selectedFilial
        : r.filialId === currentFilial.id;
      return matchesCompetencia && matchesSearch && matchesCategory && matchesFilial;
    })
    .sort((a, b) => new Date(b.data).getTime() - new Date(a.data).getTime());

  const receitasRenderizadas = filteredReceitas;
  const receitasAtivas = filteredReceitas.filter(r => isReceitaAtivaParaCalculo(r));
  const totalArrecadadoPeriodo = receitasAtivas.reduce((sum, r) => sum + (Number(r.valor) || 0), 0);
  const totalLancamentos = receitasAtivas.length;

  const categoriaTotais = receitasAtivas.reduce((acc, r) => {
    acc[r.categoria] = (acc[r.categoria] || 0) + (Number(r.valor) || 0);
    return acc;
  }, {} as Record<string, number>);

  let maiorCategoria = 'Dízimos';
  let maiorValorCat = 0;
  Object.entries(categoriaTotais).forEach(([cat, val]) => {
    if (val > maiorValorCat) {
      maiorValorCat = val;
      maiorCategoria = cat;
    }
  });

  const percentualMaiorCat =
    totalArrecadadoPeriodo > 0 ? Math.round((maiorValorCat / totalArrecadadoPeriodo) * 100) : 0;

  const ultimoLancamento =
    receitasAtivas.length > 0
      ? new Date(
          Math.max(...receitasAtivas.map(r => new Date(r.data + 'T12:00:00').getTime()))
        ).toLocaleDateString('pt-BR')
      : 'Nenhum';

  const competenciaAtual = new Date()
    .toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
    .replace(/^\w/, c => c.toUpperCase());

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFeedback(null);

    if (submitLockRef.current) return;
    if (!podeLancarReceita) {
      setFormError('Acesso negado: perfil atual não possui permissão para lançar receitas.');
      return;
    }

    const valTotal = Number(formData.valor);
    const targetComp = selectedCompetencia !== 'all' ? selectedCompetencia : (competenciaAtiva || '2026-11');
    if (!validarDataPertenceCompetencia(formData.data, targetComp)) {
      setFormError(`A data da receita (${formData.data}) deve pertencer à competência ativa (${targetComp}).`);
      return;
    }
    if (!formData.descricao.trim() || !formData.valor || !Number.isFinite(valTotal) || valTotal <= 0) {
      setFormError('Por favor preencha descrição e valor válido maior que zero.');
      return;
    }

    let composicaoPayload: { valorDinheiro: number; valorPix: number } | undefined = undefined;
    let meioFinanceiro: MeioFinanceiro = sugerirMeioFinanceiro(formData.formaPagamento);

    if (formData.formaPagamento === 'PIX + Dinheiro') {
      const parseParcela = (value: unknown): number => {
        const normalized = String(value ?? '').trim().replace(',', '.');
        return normalized === '' ? 0 : Number(normalized);
      };
      const vDinheiro = parseParcela(formData.valorDinheiro);
      const vPix = parseParcela(formData.valorPix);

      if (!Number.isFinite(vDinheiro) || !Number.isFinite(vPix) || vDinheiro <= 0 || vPix <= 0) {
        setFormError('Para recebimento misto, informe valores positivos para Dinheiro e PIX.');
        return;
      }
      const diffCentavos = Math.abs(Math.round((vDinheiro + vPix - valTotal) * 100));
      if (diffCentavos > 0) {
        setFormError(
          `A soma de Dinheiro (R$ ${vDinheiro.toFixed(2)}) + PIX (R$ ${vPix.toFixed(2)}) deve igualar o total (R$ ${valTotal.toFixed(2)}).`
        );
        return;
      }

      composicaoPayload = { valorDinheiro: vDinheiro, valorPix: vPix };
      meioFinanceiro = 'MISTO';
    }

    let dizimistaName = '';
    if (formData.categoria === 'Dízimos' && formData.dizimistaId) {
      const found = dizimistas.find(d => d.id === formData.dizimistaId);
      if (found) dizimistaName = found.nomeCompleto;
    }

    submitLockRef.current = true;
    setIsSubmitting(true);
    try {
      await onAddReceita({
        data: formData.data,
        filialId: formData.filialId,
        categoria: formData.categoria,
        descricao: formData.descricao.trim(),
        valor: valTotal,
        formaPagamento: formData.formaPagamento,
        meioFinanceiro,
        composicao: composicaoPayload,
        dizimistaId: formData.categoria === 'Dízimos' ? formData.dizimistaId : undefined,
        dizimistaNome: formData.categoria === 'Dízimos' ? dizimistaName : undefined,
        observacoes: formData.observacoes.trim(),
        comprovanteNome: uploadedFile?.name,
        comprovanteUrl: uploadedFile?.url,
        comprovantePath: uploadedFile?.path
      });

      setFormData({
        data: new Date().toISOString().split('T')[0],
        filialId: currentUser.filialId === 'SEDE' ? currentFilial.id || 'SEDE' : currentFilial.id,
        categoria: 'Dízimos',
        descricao: '',
        valor: '',
        valorDinheiro: '',
        valorPix: '',
        formaPagamento: 'PIX',
        dizimistaId: '',
        observacoes: ''
      });
      setUploadedFile(null);
      setShowAddForm(false);
      setFeedback({ type: 'success', text: 'Receita registrada com sucesso e vinculada à custódia.' });
    } catch (err: any) {
      setFormError(
        err?.message || 'Não foi possível salvar a receita. Verifique a competência ou custódia.'
      );
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  const handleUpload = async (file: File) => {
    setIsUploading(true);
    setFormError(null);
    try {
      const res = await databaseService.uploadComprovante(file, { filialId: formData.filialId });
      setUploadedFile(res);
    } catch (err: any) {
      setFormError(err?.message || 'Erro ao processar anexo de comprovante.');
    } finally {
      setIsUploading(false);
    }
  };

  const abrirModalRetificacao = (r: Receita) => {
    setRetificandoAlvo(r);
    setMotivoRetificacao('');
    setIncluirSubstituta(true);
    setNovoValor(r.valor.toFixed(2).replace('.', ','));
    setNovoMeio(r.meioFinanceiro === 'CONTA_BANCARIA' ? 'CONTA_BANCARIA' : 'CAIXA_FISICO');
    setNovaDescricao(r.descricao);
    setErroRetificacao(null);
  };

  const confirmarRetificacao = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!retificandoAlvo || !onRetificarReceita) return;
    setErroRetificacao(null);
    try {
      const valNum = parseFloat(
        novoValor.replace('R$', '').trim().replace(/\./g, '').replace(',', '.')
      );
      await onRetificarReceita(
        retificandoAlvo.id,
        motivoRetificacao,
        incluirSubstituta && Number.isFinite(valNum) && valNum > 0
          ? {
              valor: valNum,
              meioFinanceiro: novoMeio as MeioFinanceiro,
              formaPagamento: novoMeio === 'CAIXA_FISICO' ? 'Dinheiro Físico' : 'PIX',
              descricao: novaDescricao || retificandoAlvo.descricao
            }
          : undefined
      );
      setRetificandoAlvo(null);
      setFeedback({
        type: 'success',
        text: 'Retificação processada na trilha contábil (L1/E1/L2) sem perda do histórico.'
      });
    } catch (err: any) {
      setErroRetificacao(err?.message || 'Erro ao retificar lançamento.');
    }
  };

  const confirmarEstorno = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmEstornoReceita) return;
    setErroEstorno(null);
    const motivo = motivoEstornoInput.trim() || 'Estorno operacional solicitado na listagem';
    try {
      if (onRetificarReceita) {
        await onRetificarReceita(confirmEstornoReceita.id, motivo, undefined);
      } else {
        await databaseService.deleteReceita(confirmEstornoReceita.id, currentUser);
      }
      setConfirmEstornoReceita(null);
      setMotivoEstornoInput('');
      setFeedback({ type: 'success', text: 'Estorno registrado na trilha imutável de auditoria.' });
    } catch (err: any) {
      setErroEstorno(err?.message || 'Erro ao estornar lançamento.');
    }
  };

  const formatCurrency = (val: number) =>
    val.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

  const branchDizimistas = dizimistas.filter(d => {
    const unit = d.filialId || d.congregacao || d.igrejaId;
    return !unit || unit === formData.filialId;
  });

  return (
    <div className="space-y-6" id="receitas-module-container">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-slate-800 dark:text-slate-100 flex items-center gap-2">
            Lançamento de Receitas e Entradas
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-3xl mt-0.5">
            Registro das entradas financeiras da Congregação destinadas à Prestação de Contas da Igreja Sede.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowNormasModal(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 font-bold text-xs px-3.5 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800 shadow-sm transition cursor-pointer"
          >
            <BookOpen className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            <span>Normas</span>
          </button>

          <button
            type="button"
            onClick={() => setShowReportModal(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 font-bold text-xs px-3.5 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800 shadow-sm transition cursor-pointer"
          >
            <Printer className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <span>Imprimir Relatório</span>
          </button>

          {podeLancarReceita && (
            <button
              id="btn-add-receita-toggle"
              type="button"
              onClick={() => {
                setShowAddForm(!showAddForm);
                setFormError(null);
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 text-white font-bold text-xs px-4 py-2.5 shadow-lg shadow-indigo-600/20 hover:bg-indigo-700 transition cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Novo Lançamento</span>
            </button>
          )}
        </div>
      </div>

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
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
            )}
            <span className="font-semibold">{feedback.text}</span>
          </div>
          <button type="button" onClick={() => setFeedback(null)} className="opacity-60 hover:opacity-100 cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Card Institucional */}
      <div className="bg-slate-900 text-white rounded-2xl p-5 border border-slate-800 shadow-md">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-3">
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-emerald-400" />
            <span className="text-[10px] font-black uppercase tracking-widest text-emerald-400">
              RESPONSABILIDADE INSTITUCIONAL
            </span>
          </div>
          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-400 bg-emerald-950/60 px-2 py-0.5 rounded-full border border-emerald-800/50">
            🟢 Regular
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div>
            <span className="text-[10px] text-slate-400 block font-semibold uppercase tracking-wider">Proprietário</span>
            <p className="font-extrabold text-slate-100 text-[11px] leading-tight">{SYSTEM_CONFIG.legalNameLine1}</p>
            <p className="font-semibold text-slate-300 text-[10px] leading-tight">{SYSTEM_CONFIG.legalNameLine2}</p>
          </div>
          <div>
            <span className="text-[10px] text-slate-400 block font-semibold uppercase tracking-wider">Congregação</span>
            <p className="font-bold text-slate-200">AD Brás PB — {currentFilial.name}</p>
          </div>
          <div>
            <span className="text-[10px] text-slate-400 block font-semibold uppercase tracking-wider">Gestores</span>
            <p className="font-bold text-slate-200">
              {getFormattedRoleTitle('TESOUREIRO', currentFilial.tesoureiroLocal, inferGenderByName(currentFilial.tesoureiroLocal))} ({currentFilial.tesoureiroLocal || 'Tesoureiro da Congregação'})
              {currentFilial.segundoTesoureiroLocal ? ` / 2º Tes. (${currentFilial.segundoTesoureiroLocal})` : ''} |{' '}
              {getFormattedRoleTitle('DIRIGENTE_LOCAL', currentFilial.dirigenteLocal, inferGenderByName(currentFilial.dirigenteLocal))} ({currentFilial.dirigenteLocal || 'Dirigente da Congregação'})
            </p>
          </div>
        </div>
      </div>

      {/* 4 KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl shadow-sm flex items-center gap-3.5">
          <div className="p-3 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 rounded-xl shrink-0">
            <Coins className="h-5 w-5" />
          </div>
          <div>
            <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">Total Arrecadado</span>
            <p className="text-base font-extrabold text-slate-900 dark:text-white">{formatCurrency(totalArrecadadoPeriodo)}</p>
            <span className="text-[9.5px] font-semibold text-slate-500">Competência {competenciaAtual}</span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl shadow-sm flex items-center gap-3.5">
          <div className="p-3 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 rounded-xl shrink-0">
            <FileText className="h-5 w-5" />
          </div>
          <div>
            <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">Lançamentos</span>
            <p className="text-base font-extrabold text-slate-900 dark:text-white">
              {totalLancamentos} <span className="text-xs font-normal text-slate-500">receitas ativas</span>
            </p>
            <span className="text-[9.5px] font-semibold text-slate-500">Consolidadas no Período</span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl shadow-sm flex items-center gap-3.5">
          <div className="p-3 bg-blue-500/10 text-blue-600 dark:text-blue-400 rounded-xl shrink-0">
            <TrendingUp className="h-5 w-5" />
          </div>
          <div>
            <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">Maior Categoria</span>
            <p className="text-base font-extrabold text-slate-900 dark:text-white truncate max-w-[130px]">{maiorCategoria}</p>
            <span className="text-[9.5px] font-semibold text-blue-600 dark:text-blue-400">{percentualMaiorCat}% do total arrecadado</span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl shadow-sm flex items-center gap-3.5">
          <div className="p-3 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 rounded-xl shrink-0">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">Situação Financeira</span>
            <p className="text-xs font-black text-emerald-600 dark:text-emerald-400 mt-1">🟢 Receita Conciliada</p>
            <span className="text-[9.5px] font-semibold text-slate-500">Apta para Prestação</span>
          </div>
        </div>
      </div>

      {/* Add Form */}
      {showAddForm && podeLancarReceita && (
        <form onSubmit={handleSubmit} className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-md space-y-4 animate-slide-up" id="form-add-receita">
          <div className="border-b pb-3 border-slate-100 dark:border-slate-800">
            <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm">Registrar Nova Receita</h3>
            <p className="text-[11px] text-slate-400">Preencha os campos abaixo para consolidar na prestação de contas.</p>
          </div>

          {formError && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Data da Entrada *</label>
              <input
                id="form-rec-data"
                type="date"
                required
                value={formData.data}
                onChange={e => setFormData({ ...formData, data: e.target.value })}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Congregação *</label>
              {canFilterFiliais ? (
                <select
                  id="form-rec-filial"
                  value={formData.filialId}
                  onChange={e => setFormData({ ...formData, filialId: e.target.value, dizimistaId: '' })}
                  className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100"
                >
                  <option value="SEDE">Igreja Sede - Central</option>
                  {obterCongregacoesAtivas(baseFiliais).map(f => (
                    <option key={f.id} value={f.id}>{f.name}</option>
                  ))}
                </select>
              ) : (
                <input type="text" readOnly value={currentFilial.name} className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-2.5 text-slate-500 font-medium" />
              )}
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Categoria *</label>
              <select
                id="form-rec-categoria"
                value={formData.categoria}
                onChange={e => setFormData({ ...formData, categoria: e.target.value as ReceitaCategoria })}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100"
              >
                <option value="Dízimos">Dízimos</option>
                <option value="Ofertas">Ofertas</option>
                <option value="Oferta Alçada">Oferta Alçada</option>
                <option value="Doações Especiais">Doações Especiais</option>
                <option value="Campanhas">Campanhas</option>
                <option value="Eventos">Eventos</option>
                <option value="Outras Receitas">Outras Receitas</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Valor Recebido (R$) *</label>
              <input
                id="form-rec-valor"
                type="number"
                step="0.01"
                required
                placeholder="R$ 0,00"
                value={formData.valor}
                onChange={e => setFormData({ ...formData, valor: e.target.value })}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Forma de Pagamento *</label>
              <select
                id="form-rec-forma"
                value={formData.formaPagamento}
                onChange={e => setFormData({ ...formData, formaPagamento: e.target.value as FormaPagamento })}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100"
              >
                <option value="PIX">PIX</option>
                <option value="Dinheiro">Dinheiro</option>
                <option value="PIX + Dinheiro">PIX + Dinheiro (Misto)</option>
                <option value="Transferência Bancária">Transferência Bancária</option>
                <option value="Cartão de Crédito">Cartão de Crédito</option>
                <option value="Cartão de Débito">Cartão de Débito</option>
                <option value="Boleto">Boleto</option>
              </select>
            </div>

            {formData.categoria === 'Dízimos' && (
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400">Vincular Dizimista *</label>
                <select
                  id="form-rec-dizimista"
                  required
                  value={formData.dizimistaId}
                  onChange={e => setFormData({ ...formData, dizimistaId: e.target.value })}
                  className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100"
                >
                  <option value="">-- Selecione o Dizimista --</option>
                  {branchDizimistas.map(d => (
                    <option key={d.id} value={d.id}>{d.nomeCompleto}</option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {formData.formaPagamento === 'PIX + Dinheiro' && (
            <div className="p-3 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 rounded-xl grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">Dinheiro (R$) *</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={formData.valorDinheiro}
                  onChange={e => setFormData({ ...formData, valorDinheiro: e.target.value })}
                  required
                  className="w-full text-xs rounded-xl border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-800 p-2 font-bold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">PIX (R$) *</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={formData.valorPix}
                  onChange={e => setFormData({ ...formData, valorPix: e.target.value })}
                  required
                  className="w-full text-xs rounded-xl border border-indigo-300 dark:border-indigo-700 bg-white dark:bg-slate-800 p-2 font-bold"
                />
              </div>
            </div>
          )}

          <div className="space-y-1">
            <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Descrição do Lançamento *</label>
            <input
              id="form-rec-descricao"
              type="text"
              required
              placeholder="Ex: Oferta Culto Especial ou Dízimo do mês"
              value={formData.descricao}
              onChange={e => setFormData({ ...formData, descricao: e.target.value })}
              className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Observações Extras</label>
              <textarea
                id="form-rec-obs"
                rows={3}
                placeholder="Detalhes opcionais..."
                value={formData.observacoes}
                onChange={e => setFormData({ ...formData, observacoes: e.target.value })}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 resize-none"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Comprovante (PDF, JPG, PNG)</label>
              <div
                onDragOver={e => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={e => {
                  e.preventDefault();
                  setIsDragging(false);
                  if (e.dataTransfer.files?.[0]) handleUpload(e.dataTransfer.files[0]);
                }}
                className={`border-2 border-dashed rounded-xl p-4 flex flex-col items-center justify-center text-center cursor-pointer h-24 ${
                  isDragging ? 'border-indigo-500 bg-indigo-50/20' : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <input
                  type="file"
                  id="rec-file-input"
                  className="hidden"
                  onChange={e => {
                    if (e.target.files?.[0]) handleUpload(e.target.files[0]);
                  }}
                  accept=".pdf,.png,.jpg,.jpeg"
                />
                <label htmlFor="rec-file-input" className="cursor-pointer w-full h-full flex flex-col items-center justify-center">
                  {isUploading ? (
                    <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
                  ) : uploadedFile ? (
                    <span className="text-xs font-bold text-indigo-600 truncate max-w-[220px]">{uploadedFile.name}</span>
                  ) : (
                    <>
                      <UploadCloud className="h-5 w-5 text-slate-400" />
                      <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">Anexar comprovante</span>
                    </>
                  )}
                </label>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                setShowAddForm(false);
                setUploadedFile(null);
              }}
              className="rounded-xl border border-slate-200 dark:border-slate-800 px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmitting || isUploading}
              className="rounded-xl bg-indigo-600 px-5 py-2 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
            >
              {isSubmitting ? 'Salvando...' : 'Confirmar Lançamento'}
            </button>
          </div>
        </form>
      )}

      {/* Search & Filters */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl shadow-sm space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-5 gap-3.5">
          <div className="relative md:col-span-2">
            <Search className="absolute left-3 top-3 h-4.5 w-4.5 text-slate-400" />
            <input
              id="search-receitas"
              type="text"
              placeholder="Pesquisar por descrição ou nome do dizimista..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent pl-9.5 pr-3 py-2.5 text-slate-800 dark:text-slate-100"
            />
          </div>

          <div>
            <select
              id="filter-rec-competencia"
              value={selectedCompetencia}
              onChange={e => setSelectedCompetencia(e.target.value)}
              className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 font-bold"
            >
              <option value="all">Todas Competências</option>
              <option value="2026-11">Novembro de 2026</option>
              <option value="2026-10">Outubro de 2026</option>
              <option value="2026-09">Setembro de 2026</option>
              <option value="2026-12">Dezembro de 2026</option>
            </select>
          </div>

          <div>
            <select
              id="filter-rec-category"
              value={selectedCategory}
              onChange={e => setSelectedCategory(e.target.value)}
              className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100"
            >
              <option value="all">Todas Categorias</option>
              <option value="Dízimos">Dízimos</option>
              <option value="Ofertas">Ofertas</option>
              <option value="Oferta Alçada">Oferta Alçada</option>
              <option value="Doações Especiais">Doações Especiais</option>
              <option value="Campanhas">Campanhas</option>
              <option value="Eventos">Eventos</option>
              <option value="Outras Receitas">Outras Receitas</option>
            </select>
          </div>

          {canFilterFiliais ? (
            <div>
              <select
                id="filter-rec-filial"
                value={selectedFilial}
                onChange={e => setSelectedFilial(e.target.value)}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100"
              >
                <option value="all">Todas Congregações</option>
                <option value="SEDE">Igreja Sede - Central</option>
                {baseFiliais
                  .filter(f => f.id !== 'SEDE')
                  .map(f => (
                    <option key={f.id} value={f.id}>{f.name}</option>
                  ))}
              </select>
            </div>
          ) : (
            <div className="flex items-center justify-center text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 px-3 py-2.5 rounded-xl border border-emerald-100 dark:border-emerald-900/40 truncate">
              📍 Unidade: AD Brás PB — {currentFilial.name}
            </div>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse" id="receitas-table">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-950 text-slate-500 dark:text-slate-400 text-[10px] font-bold uppercase tracking-wider border-b border-slate-200 dark:border-slate-800">
                <th className="p-4">Data</th>
                {effectivePortalMode !== 'filial' && <th className="p-4">Congregação</th>}
                <th className="p-4">Categoria</th>
                <th className="p-4">Descrição</th>
                <th className="p-4">Custódia / Forma</th>
                <th className="p-4 text-center">Comprovante</th>
                <th className="p-4 text-right">Valor</th>
                <th className="p-4 text-center">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {receitasRenderizadas.length > 0 ? (
                receitasRenderizadas.map(r => {
                  const filName = baseFiliais.find(f => f.id === r.filialId)?.name || r.filialId;
                  const isInativo = !isReceitaAtivaParaCalculo(r);
                  const mes = (r.data || '').slice(0, 7);
                  const fechada = isCompetenciaFechada(mes, r.filialId, closedMonths, prestacoes);

                  return (
                    <tr
                      key={r.id}
                      className={`transition-colors ${
                        isInativo
                          ? 'bg-red-500/5 hover:bg-red-500/10 text-slate-400 dark:text-slate-500 opacity-75'
                          : 'hover:bg-slate-50/50 dark:hover:bg-slate-800/25'
                      }`}
                    >
                      <td className="p-4 font-medium">
                        <div className="flex items-center gap-1.5 whitespace-nowrap">
                          <Calendar className="h-3.5 w-3.5 text-slate-400" />
                          {new Date(r.data + 'T12:00:00').toLocaleDateString('pt-BR')}
                        </div>
                      </td>
                      {effectivePortalMode !== 'filial' && (
                        <td className="p-4">
                          <p className="font-semibold max-w-[150px] truncate">{filName}</p>
                          <span className="text-[10px] text-slate-400">{r.filialId}</span>
                        </td>
                      )}
                      <td className="p-4">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            isInativo
                              ? 'bg-red-100 dark:bg-red-950/40 text-red-700 dark:text-red-400'
                              : r.statusContabil === 'RETIFICADORA'
                                ? 'bg-indigo-100 dark:bg-indigo-950/50 text-indigo-800 dark:text-indigo-300'
                                : 'bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-400'
                          }`}
                        >
                          {isInativo ? (r.statusContabil === 'RETIFICADO' ? 'RETIFICADO' : 'ESTORNADO') : r.categoria}
                        </span>
                      </td>
                      <td className="p-4">
                        <p className={`font-medium ${isInativo ? 'line-through text-slate-500' : 'text-slate-800 dark:text-slate-200'}`}>
                          {r.descricao}
                        </p>
                        {r.registroOriginalId && (
                          <span className="block text-[10px] text-indigo-600 dark:text-indigo-400 font-semibold">
                            Retificadora de {r.registroOriginalId}
                          </span>
                        )}
                        {r.motivoRetificacao && (
                          <span className="block text-[10px] text-rose-500">Motivo: {r.motivoRetificacao}</span>
                        )}
                        {r.dizimistaNome && (
                          <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 block mt-0.5">
                            • Dizimista: {r.dizimistaNome}
                          </span>
                        )}
                      </td>
                      <td className="p-4">
                        <span className="font-semibold text-slate-700 dark:text-slate-300 block">{r.formaPagamento}</span>
                        <span className="text-[10px] text-slate-400">{r.meioFinanceiro || sugerirMeioFinanceiro(r.formaPagamento)}</span>
                      </td>
                      <td className="p-4 text-center">
                        {r.comprovanteUrl || r.comprovantePath ? (
                          <button
                            type="button"
                            onClick={async () => {
                              const url = await databaseService.getSignedComprovanteUrl(r.comprovantePath || r.comprovanteUrl);
                              if (url) setComprovantePreview({ url, name: r.comprovanteNome || 'Comprovante de Receita' });
                            }}
                            className="inline-flex items-center gap-1 text-[10px] font-bold text-indigo-600 bg-indigo-50 dark:bg-indigo-950/40 px-2.5 py-1 rounded-lg cursor-pointer"
                          >
                            <FileText className="h-3.5 w-3.5" />
                            <span>Ver Anexo</span>
                          </button>
                        ) : (
                          <span className="text-[10px] text-slate-400">—</span>
                        )}
                      </td>
                      <td className={`p-4 text-right font-black whitespace-nowrap ${isInativo ? 'text-slate-400 line-through' : 'text-emerald-600 dark:text-emerald-400'}`}>
                        {formatCurrency(r.valor)}
                      </td>
                      <td className="p-4 text-center">
                        {isInativo ? (
                          <span className="text-[9px] font-extrabold text-red-500 tracking-wider bg-red-500/10 px-2 py-0.5 rounded border border-red-500/20 uppercase">
                            {r.statusContabil === 'RETIFICADO' ? 'Retificado' : 'Cancelado'}
                          </span>
                        ) : fechada ? (
                          <span className="inline-flex items-center gap-1 text-[10px] text-slate-400 font-semibold" title="Competência fechada/homologada">
                            <Lock className="h-3 w-3" /> Selado
                          </span>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            {podeRetificarReceita && r.statusContabil !== 'RETIFICADO' && r.statusContabil !== 'ESTORNO_COMPENSATORIO' && (
                              <button
                                type="button"
                                onClick={() => setCustodyCorrection(r)}
                                className="p-1 text-indigo-500 hover:bg-indigo-500/10 rounded-lg cursor-pointer"
                                title="Reclassificar custódia"
                              >
                                <Coins className="h-4 w-4" />
                              </button>
                            )}
                            {podeRetificarReceita && onRetificarReceita && (
                              <button
                                type="button"
                                onClick={() => abrirModalRetificacao(r)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300 font-bold text-[10px] cursor-pointer"
                              >
                                <RotateCcw className="h-3 w-3" /> Retificar
                              </button>
                            )}
                            {podeRetificarReceita && (
                              <button
                                type="button"
                                onClick={() => {
                                  setConfirmEstornoReceita(r);
                                  setMotivoEstornoInput('');
                                  setErroEstorno(null);
                                }}
                                className="p-1 text-slate-400 hover:text-red-600 rounded-lg cursor-pointer"
                                title="Estornar receita"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                            {!podeRetificarReceita && <span className="text-[10px] text-slate-400 italic">Restrito</span>}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={effectivePortalMode === 'filial' ? 7 : 8} className="p-8 text-center text-slate-500 dark:text-slate-400">
                    Nenhum lançamento de receita encontrado com os filtros atuais.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="p-4 bg-slate-50 dark:bg-slate-950/40 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
          <div>
            <span className="text-[10px] font-bold uppercase text-slate-400 block">Receitas Registradas</span>
            <strong className="text-slate-900 dark:text-white font-black text-sm">{receitasAtivas.length} ativas</strong>
          </div>
          <div>
            <span className="text-[10px] font-bold uppercase text-slate-400 block">Total Arrecadado</span>
            <strong className="text-emerald-600 dark:text-emerald-400 font-black text-sm">{formatCurrency(totalArrecadadoPeriodo)}</strong>
          </div>
          <div>
            <span className="text-[10px] font-bold uppercase text-slate-400 block">Último Lançamento</span>
            <strong className="text-slate-900 dark:text-white font-bold">{ultimoLancamento}</strong>
          </div>
          <div>
            <span className="text-[10px] font-bold uppercase text-slate-400 block">Situação da Prestação</span>
            <strong className="text-emerald-600 dark:text-emerald-400 font-bold">🟢 Apta para Envio</strong>
          </div>
        </div>
      </div>

      {/* Modal Retificação */}
      {retificandoAlvo && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 max-w-lg w-full border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                <RotateCcw className="h-5 w-5 text-amber-500" /> Retificar / Estornar Receita
              </h3>
              <button type="button" onClick={() => setRetificandoAlvo(null)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs space-y-1">
              <p><strong>Registro Original:</strong> {retificandoAlvo.id} ({retificandoAlvo.data})</p>
              <p><strong>Valor Original:</strong> {formatCurrency(retificandoAlvo.valor)} — {retificandoAlvo.meioFinanceiro || retificandoAlvo.formaPagamento}</p>
            </div>
            {erroRetificacao && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{erroRetificacao}</span>
              </div>
            )}
            <form onSubmit={confirmarRetificacao} className="space-y-3">
              <div>
                <label className="text-xs font-bold block mb-1">Motivo da Retificação / Estorno *</label>
                <input type="text" required value={motivoRetificacao} onChange={e => setMotivoRetificacao(e.target.value)} className="w-full text-xs p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800" />
              </div>
              <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                <input type="checkbox" checked={incluirSubstituta} onChange={e => setIncluirSubstituta(e.target.checked)} />
                <span>Gerar novo lançamento retificador vinculado</span>
              </label>
              {incluirSubstituta && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="text-xs font-bold block mb-1">Valor Correto (R$)</label>
                    <input type="text" value={novoValor} onChange={e => setNovoValor(e.target.value)} required className="w-full text-xs font-bold p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800" />
                  </div>
                  <div>
                    <label className="text-xs font-bold block mb-1">Custódia Correta</label>
                    <select value={novoMeio} onChange={e => setNovoMeio(e.target.value as 'CAIXA_FISICO' | 'CONTA_BANCARIA')} className="w-full text-xs font-bold p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800">
                      <option value="CAIXA_FISICO">Caixa Físico (Dinheiro)</option>
                      <option value="CONTA_BANCARIA">Conta Bancária / PIX</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="text-xs font-bold block mb-1">Descrição Atualizada</label>
                    <input type="text" value={novaDescricao} onChange={e => setNovaDescricao(e.target.value)} className="w-full text-xs p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800" />
                  </div>
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setRetificandoAlvo(null)} className="px-4 py-2 text-xs font-bold text-slate-600 cursor-pointer">Cancelar</button>
                <button type="submit" className="px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-black cursor-pointer">Confirmar Retificação</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Confirmar Estorno */}
      {confirmEstornoReceita && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-black text-rose-600 flex items-center gap-2"><Trash2 className="h-4 w-4" /> Confirmar Estorno de Receita</h3>
              <button type="button" onClick={() => setConfirmEstornoReceita(null)} className="text-slate-400 cursor-pointer"><X className="h-5 w-5" /></button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Confirma o estorno de <strong>{confirmEstornoReceita.descricao}</strong> ({formatCurrency(confirmEstornoReceita.valor)})?
            </p>
            {erroEstorno && <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">{erroEstorno}</div>}
            <form onSubmit={confirmarEstorno} className="space-y-3">
              <input type="text" required placeholder="Motivo obrigatório do estorno..." value={motivoEstornoInput} onChange={e => setMotivoEstornoInput(e.target.value)} className="w-full text-xs p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800" />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setConfirmEstornoReceita(null)} className="px-4 py-2 text-xs font-bold text-slate-600 cursor-pointer">Voltar</button>
                <button type="submit" className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer">Confirmar Estorno</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Preview Comprovante */}
      {comprovantePreview && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-2xl w-full p-5 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-sm font-bold truncate">{comprovantePreview.name}</h3>
              <div className="flex items-center gap-2">
                <a href={comprovantePreview.url} download={comprovantePreview.name} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold">
                  <Download className="h-3.5 w-3.5" /> Baixar
                </a>
                <button type="button" onClick={() => setComprovantePreview(null)} className="text-slate-400 cursor-pointer"><X className="h-5 w-5" /></button>
              </div>
            </div>
            <div className="max-h-[70vh] overflow-auto rounded-xl bg-slate-100 dark:bg-slate-950 p-2 flex justify-center">
              {comprovantePreview.name.toLowerCase().endsWith('.pdf') ? (
                <iframe src={comprovantePreview.url} title={comprovantePreview.name} className="w-full h-[60vh] rounded-lg border-0" />
              ) : (
                <img src={comprovantePreview.url} alt={comprovantePreview.name} className="max-h-[60vh] object-contain rounded-lg" />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Normas */}
      {showNormasModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl max-w-2xl w-full p-6 space-y-5 relative max-h-[90vh] overflow-y-auto">
            <button type="button" onClick={() => setShowNormasModal(false)} className="absolute top-5 right-5 text-slate-400 hover:text-slate-600 p-1 cursor-pointer">
              <X className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-3 border-b pb-4 border-slate-100 dark:border-slate-800">
              <div className="p-3 bg-indigo-500/10 text-indigo-600 rounded-2xl"><BookOpen className="h-6 w-6" /></div>
              <div>
                <h3 className="text-base font-extrabold">Diretrizes de Governança & Normas de Receitas</h3>
                <p className="text-xs text-slate-500">Sistema de Gestão Financeira — ADBRAS PARAÍBA</p>
              </div>
            </div>
            <div className="space-y-3 text-xs text-slate-600 dark:text-slate-300">
              <div className="p-3 bg-indigo-50/80 dark:bg-indigo-950/40 rounded-xl border border-indigo-100 dark:border-indigo-900/30">
                <p className="font-bold text-indigo-900 dark:text-indigo-200">1. Single Source of Truth (SSOT) e Integridade</p>
                <p className="text-[11px] mt-0.5">Todas as arrecadações da congregação devem ser registradas exclusivamente neste módulo.</p>
              </div>
              <div className="p-3 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800">
                <p className="font-bold">2. Rastreabilidade Contábil (L1/E1/L2)</p>
                <p className="text-[11px] mt-0.5">Lançamentos estornados ou retificados permanecem auditáveis e nunca são apagados fisicamente.</p>
              </div>
            </div>
            <div className="flex justify-end">
              <button type="button" onClick={() => setShowNormasModal(false)} className="rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white cursor-pointer">Entendido</button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Relatório Oficial */}
      {showReportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl max-w-4xl w-full p-6 sm:p-8 space-y-6 relative my-8">
            <button type="button" onClick={() => setShowReportModal(false)} className="absolute top-5 right-5 text-slate-400 p-1.5 print:hidden cursor-pointer">
              <X className="h-5 w-5" />
            </button>
            <div id="printable-receitas-sheet" className="p-2 sm:p-4 bg-white rounded-2xl border border-slate-200 space-y-6 text-slate-800 print:p-0 print:border-none">
              <ReceitasReport
                items={receitasAtivas.map(r => ({
                  id: r.id,
                  data: new Date(r.data + 'T12:00:00').toLocaleDateString('pt-BR'),
                  categoria: r.categoria,
                  descricao: r.descricao,
                  formaPagamento: r.formaPagamento,
                  valor: r.valor,
                  contribuinte: r.dizimistaNome
                }))}
                filialName={currentFilial.name}
                filialCityState={`${currentFilial.city || 'João Pessoa'} - PB`}
                periodo={competenciaAtual}
                tesoureiroLocal={currentFilial.tesoureiroLocal}
                dirigenteLocal={currentFilial.dirigenteLocal}
              />
            </div>
            <div className="flex items-center justify-end gap-3 pt-3 print:hidden border-t border-slate-100 dark:border-slate-800">
              <button type="button" onClick={() => setShowReportModal(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold cursor-pointer">Fechar</button>
              <button
                type="button"
                onClick={() => PrintService.printElement('printable-receitas-sheet', 'Relatório Oficial de Receitas - AD Brás Paraíba')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
              >
                <Printer className="h-4 w-4" />
                <span>Imprimir Documento</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {custodyCorrection && (
        <ModalRetificarCustodiaReceita
          lancamento={custodyCorrection}
          onClose={() => setCustodyCorrection(null)}
          onSuccess={() => {
            setCustodyCorrection(null);
            setFeedback({ type: 'success', text: 'Retificação de custódia confirmada e registrada na trilha de auditoria.' });
          }}
        />
      )}
    </div>
  );
}
