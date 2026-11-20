import React, { useState } from 'react';
import { Despesa, User, Filial, PrestacaoContas, MeioFinanceiro } from '../types';
import {
  Plus,
  Search,
  FileText,
  Calendar,
  Trash2,
  CheckCircle,
  UploadCloud,
  Info,
  DollarSign,
  Check,
  X,
  ShieldAlert,
  Loader2,
  Printer,
  TrendingDown,
  ShieldCheck,
  RotateCcw,
  Lock,
  AlertTriangle
} from 'lucide-react';
import { databaseService, safeStorage, notifySubscribers } from '../lib/databaseService';
import { obterCongregacoesAtivas, carregarFiliaisSanitizadas } from '../lib/consolidacaoEngine';
import { isDespesaAtivaParaCalculo, isCompetenciaFechada, sugerirMeioFinanceiro } from '../utils/financeiroSegregado';
import { can, Permission } from '../lib/permissions';
import { SYSTEM_CONFIG } from '../config/institucional';
import { DespesasReport } from '../reports/modules/DespesasReport';
import { PrintService } from '../services/PrintService';
import { ModalRetificarCustodiaDespesa } from './retificacao/ModalRetificarCustodiaDespesa';
import { useCompetencia } from '../context/CompetenciaContext';
import { obterDataSugeridaCompetencia, obterCompetenciaDespesa } from '../utils/dateUtils';

interface DespesasListProps {
  despesas: Despesa[];
  onAddDespesa: (despesa: any) => Promise<any>;
  onRetificarDespesa?: (
    id: string,
    motivo: string,
    substituicao?: Partial<Omit<Despesa, 'id' | 'criadoEm'>>
  ) => Promise<any>;
  closedMonths?: string[];
  prestacoes?: PrestacaoContas[];
  currentUser: User;
  currentFilial: Filial;
  onApproveDespesa?: (id: string, action: 'Aprovado' | 'Rejeitado', motivo?: string) => void | Promise<void>;
  portalMode?: string;
  filiais?: Filial[];
}

export const defaultCategories = [
  'Material de Limpeza',
  'Material de Santa Ceia',
  'Serviços Contratados',
  'Ajuda Social',
  'Aluguel',
  'Alimentação',
  'Energia',
  'Água',
  'Internet',
  'Material de Escritório',
  'Manutenção',
  'Transporte',
  'Eventos',
  'Obras',
  'Equipamentos',
  'Outras Despesas'
];

const PAYMENT_OPTIONS = [
  { label: 'PIX / Banco', forma: 'PIX', meio: 'CONTA_BANCARIA' as MeioFinanceiro },
  { label: 'Dinheiro Físico', forma: 'Dinheiro Físico', meio: 'CAIXA_FISICO' as MeioFinanceiro },
  { label: 'Transferência Bancária', forma: 'Transferência Bancária', meio: 'CONTA_BANCARIA' as MeioFinanceiro },
  { label: 'Cartão Débito', forma: 'Cartão Débito', meio: 'CONTA_BANCARIA' as MeioFinanceiro },
  { label: 'Boleto Bancário', forma: 'Boleto', meio: 'CONTA_BANCARIA' as MeioFinanceiro },
  { label: 'Cartão Crédito', forma: 'Cartão Crédito', meio: 'CONTA_BANCARIA' as MeioFinanceiro }
];

export default function DespesasList({
  despesas,
  onAddDespesa,
  onRetificarDespesa,
  closedMonths = [],
  prestacoes = [],
  currentUser,
  currentFilial,
  onApproveDespesa,
  portalMode,
  filiais
}: DespesasListProps) {
  const isSedeViewer = currentUser.filialId === 'SEDE';
  const podeLancarDespesa = can(currentUser, Permission.LANCAR_DESPESA);
  const podeRetificarDespesa = can(currentUser, Permission.RETIFICAR_DESPESA);
  const podeHomologar = can(currentUser, Permission.HOMOLOGAR_PRESTACAO_SEDE);
  const podeConferirSede =
    isSedeViewer &&
    (currentUser.role === 'TESOUREIRO' || currentUser.role === 'SEGUNDO_TESOUREIRO');

  const [showAddForm, setShowAddForm] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedCostCenter, setSelectedCostCenter] = useState<string>('all');
  const [selectedFilial, setSelectedFilial] = useState<string>(
    isSedeViewer ? (currentFilial?.id && currentFilial.id !== 'SEDE' ? currentFilial.id : 'all') : currentUser.filialId
  );

  const { competenciaAtiva } = useCompetencia();
  const [selectedCompetencia, setSelectedCompetencia] = useState<string>(competenciaAtiva || '2026-11');

  const [categoriesList, setCategoriesList] = useState<string[]>(defaultCategories);
  const [newCategoryInput, setNewCategoryInput] = useState('');
  const [showNewCategoryForm, setShowNewCategoryForm] = useState(false);

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Triad rectification modal
  const [retificandoAlvo, setRetificandoAlvo] = useState<Despesa | null>(null);
  const [motivoRetificacao, setMotivoRetificacao] = useState<string>('');
  const [incluirSubstituta, setIncluirSubstituta] = useState<boolean>(true);
  const [novoValor, setNovoValor] = useState<string>('');
  const [novoMeio, setNovoMeio] = useState<'CAIXA_FISICO' | 'CONTA_BANCARIA'>('CAIXA_FISICO');
  const [novaDescricao, setNovaDescricao] = useState<string>('');
  const [erroRetificacao, setErroRetificacao] = useState<string | null>(null);

  // Custody reclassification modal
  const [custodiaTarget, setCustodiaTarget] = useState<Despesa | null>(null);

  // Cancel modal (fallback if onRetificarDespesa not used or direct cancel)
  const [cancelModalDespesa, setCancelModalDespesa] = useState<Despesa | null>(null);
  const [motivoCancelamentoInput, setMotivoCancelamentoInput] = useState('');

  // Comprovante modals
  const [comprovanteOpcao, setComprovanteOpcao] = useState<'DIGITAL' | 'FISICO_ENVELOPE' | 'NENHUM'>('DIGITAL');
  const [attachModalDespesa, setAttachModalDespesa] = useState<Despesa | null>(null);
  const [devolucaoModalDespesa, setDevolucaoModalDespesa] = useState<Despesa | null>(null);
  const [motivoDevolucaoInput, setMotivoDevolucaoInput] = useState('');
  const [destinoDevolucao, setDestinoDevolucao] = useState<'AUSENTE' | 'DIGITAL' | 'FISICO'>('AUSENTE');
  const [comprovantePreview, setComprovantePreview] = useState<{ url: string; nome: string } | null>(null);

  const [showGuidelineModal, setShowGuidelineModal] = useState(false);
  const [showPrintModal, setShowPrintModal] = useState(false);

  const [formData, setFormData] = useState({
    data: obterDataSugeridaCompetencia(competenciaAtiva || '2026-11'),
    filialId: isSedeViewer ? (currentFilial?.id || 'SEDE') : currentUser.filialId,
    categoria: defaultCategories[0],
    subcategoria: '',
    centroCusto: 'Operacional' as 'Operacional' | 'Social' | 'Manutenção' | 'Administrativo' | 'Eventos' | 'Construção',
    formaPagamento: 'PIX',
    descricao: '',
    fornecedor: '',
    valor: '',
    responsavel: currentUser.name,
    observacoes: ''
  });

  const [uploadedFile, setUploadedFile] = useState<{ name: string; url: string; path?: string } | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isPatrimonioCheck, setIsPatrimonioCheck] = useState(false);

  const isEligibleForPatrimonio = formData.categoria === 'Equipamentos' || formData.categoria === 'Obras';
  const filiaisDisponiveis = filiais && filiais.length > 0
    ? filiais
    : carregarFiliaisSanitizadas(safeStorage.getItem('st_filiais'));

  const canFilterFiliais = isSedeViewer;

  const filteredDespesas = despesas
    .filter(d => {
      const mesDesp = obterCompetenciaDespesa(d);
      const matchesCompetencia = selectedCompetencia === 'all' || mesDesp === selectedCompetencia;
      const desc = (d.descricao || '').toLowerCase();
      const forn = (d.fornecedor || '').toLowerCase();
      const cat = (d.categoria || '').toLowerCase();
      const q = searchTerm.toLowerCase();
      const matchesSearch = desc.includes(q) || forn.includes(q) || cat.includes(q);
      const matchesCategory = selectedCategory === 'all' || d.categoria === selectedCategory;
      const matchesCostCenter = selectedCostCenter === 'all' || d.centroCusto === selectedCostCenter;
      const matchesFilial = canFilterFiliais
        ? selectedFilial === 'all' || d.filialId === selectedFilial
        : d.filialId === currentUser.filialId;
      return matchesCompetencia && matchesSearch && matchesCategory && matchesCostCenter && matchesFilial;
    })
    .sort((a, b) => new Date(b.data).getTime() - new Date(a.data).getTime());

  const handleAddCategory = () => {
    const trimmed = newCategoryInput.trim();
    if (!trimmed) return;
    if (categoriesList.includes(trimmed)) {
      setFeedback({ type: 'error', message: 'Essa categoria já existe na lista.' });
      return;
    }
    setCategoriesList([...categoriesList, trimmed]);
    setFormData({ ...formData, categoria: trimmed });
    setNewCategoryInput('');
    setShowNewCategoryForm(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!podeLancarDespesa) {
      setFeedback({ type: 'error', message: 'Perfil atual não possui permissão para lançar despesas.' });
      return;
    }
    const valorNum = Number(formData.valor);
    const targetComp = selectedCompetencia !== 'all' ? selectedCompetencia : (competenciaAtiva || '2026-11');
    if (!formData.data.startsWith(targetComp)) {
      setFeedback({ type: 'error', message: `A data da despesa (${formData.data}) deve pertencer à competência ativa (${targetComp}).` });
      return;
    }
    if (!formData.descricao.trim() || !Number.isFinite(valorNum) || valorNum <= 0 || !formData.fornecedor.trim()) {
      setFeedback({ type: 'error', message: 'Preencha fornecedor, descrição e um valor maior que zero.' });
      return;
    }

    const mesCompetencia = formData.data.slice(0, 7);
    const targetFilial = isSedeViewer ? formData.filialId : currentUser.filialId;
    if (isCompetenciaFechada(mesCompetencia, targetFilial, closedMonths, prestacoes)) {
      setFeedback({
        type: 'error',
        message: `A competência ${mesCompetencia} da unidade ${targetFilial} está fechada/homologada.`
      });
      return;
    }

    let finalTipo: 'DIGITAL' | 'FISICO_ENVELOPE' | 'NENHUM' = 'NENHUM';
    let finalEstado: 'AUSENTE' | 'DIGITAL' | 'FISICO' = 'AUSENTE';
    if (comprovanteOpcao === 'DIGITAL') {
      finalTipo = 'DIGITAL';
      finalEstado = uploadedFile?.url || uploadedFile?.path ? 'DIGITAL' : 'AUSENTE';
    } else if (comprovanteOpcao === 'FISICO_ENVELOPE') {
      finalTipo = 'FISICO_ENVELOPE';
      finalEstado = 'FISICO';
    }

    const meioFinanceiro = sugerirMeioFinanceiro(formData.formaPagamento);

    setIsSubmitting(true);
    try {
      const createdDespesa = await onAddDespesa({
        data: formData.data,
        filialId: targetFilial,
        categoria: formData.categoria,
        subcategoria: formData.subcategoria,
        centroCusto: formData.centroCusto,
        formaPagamento: formData.formaPagamento,
        meioFinanceiro,
        descricao: formData.descricao.trim(),
        fornecedor: formData.fornecedor.trim(),
        valor: valorNum,
        comprovanteNome: uploadedFile?.name,
        comprovanteUrl: uploadedFile?.url,
        comprovantePath: uploadedFile?.path,
        comprovanteTipo: finalTipo,
        comprovanteEstado: finalEstado,
        responsavel: formData.responsavel.trim() || currentUser.name,
        observacoes: formData.observacoes
      });

      if (isEligibleForPatrimonio && isPatrimonioCheck && can(currentUser, Permission.GERIR_PATRIMONIO)) {
        try {
          await databaseService.addPatrimonio(
            {
              nome: formData.descricao.trim(),
              descricao: formData.descricao.trim(),
              categoria: formData.categoria === 'Equipamentos' ? 'Equipamentos' : 'Construções',
              filialId: targetFilial,
              departamento: 'Altar / Templo',
              dataAquisicao: formData.data,
              valorAquisicao: valorNum,
              situacao: 'Ativo',
              observacoes: `Patrimônio cadastrado automaticamente a partir de despesa. Credor: ${formData.fornecedor}.`,
              despesaId: createdDespesa?.id,
              fornecedor: formData.fornecedor.trim(),
              comprovanteUrl: uploadedFile?.url,
              comprovanteNome: uploadedFile?.name,
              comprovantePath: uploadedFile?.path
            },
            undefined,
            currentUser
          );
        } catch (err) {
          console.warn('Erro ao criar patrimônio automático:', err);
        }
      }

      setFormData({
        data: new Date().toISOString().split('T')[0],
        filialId: isSedeViewer ? (currentFilial?.id || 'SEDE') : currentUser.filialId,
        categoria: categoriesList[0] || defaultCategories[0],
        subcategoria: '',
        centroCusto: 'Operacional',
        formaPagamento: 'PIX',
        descricao: '',
        fornecedor: '',
        valor: '',
        responsavel: currentUser.name,
        observacoes: ''
      });
      setUploadedFile(null);
      setComprovanteOpcao('DIGITAL');
      setIsPatrimonioCheck(false);
      setShowAddForm(false);
      setFeedback({ type: 'success', message: 'Despesa registrada com sucesso.' });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err?.message || 'Erro ao registrar despesa.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpload = async (file: File) => {
    setIsUploading(true);
    setFeedback(null);
    try {
      const res = await databaseService.uploadComprovante(file, {
        filialId: formData.filialId,
        modulo: 'despesas'
      });
      setUploadedFile(res);
    } catch (err: any) {
      setFeedback({ type: 'error', message: err?.message || 'Erro ao processar anexo de comprovante.' });
    } finally {
      setIsUploading(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleUpload(e.dataTransfer.files[0]);
    }
  };

  const abrirModalRetificacao = (d: Despesa) => {
    setRetificandoAlvo(d);
    setMotivoRetificacao('');
    setIncluirSubstituta(true);
    setNovoValor(d.valor.toFixed(2).replace('.', ','));
    setNovoMeio(d.meioFinanceiro === 'CAIXA_FISICO' ? 'CAIXA_FISICO' : 'CONTA_BANCARIA');
    setNovaDescricao(d.descricao);
    setErroRetificacao(null);
  };

  const confirmarRetificacao = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!retificandoAlvo || !onRetificarDespesa) return;
    setErroRetificacao(null);
    if (!motivoRetificacao.trim()) {
      setErroRetificacao('Informe o motivo da retificação ou estorno.');
      return;
    }
    try {
      const valNum = parseFloat(novoValor.replace('R$', '').trim().replace(/\./g, '').replace(',', '.'));
      await onRetificarDespesa(
        retificandoAlvo.id,
        motivoRetificacao.trim(),
        incluirSubstituta && Number.isFinite(valNum) && valNum > 0
          ? {
              valor: valNum,
              meioFinanceiro: novoMeio,
              formaPagamento: novoMeio === 'CAIXA_FISICO' ? 'Dinheiro Físico' : 'PIX',
              descricao: novaDescricao || retificandoAlvo.descricao
            }
          : undefined
      );
      setRetificandoAlvo(null);
      setFeedback({ type: 'success', message: 'Retificação registrada com trilha de auditoria.' });
    } catch (err: any) {
      setErroRetificacao(err?.message || 'Erro ao retificar despesa.');
    }
  };

  const formatCurrency = (val: number) =>
    val.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

  const effectivePortalMode =
    portalMode || (isSedeViewer && currentFilial.id === 'SEDE' ? 'admin' : 'filial');

  const despesasAtivas = filteredDespesas.filter(d => isDespesaAtivaParaCalculo(d));
  const totalDespesasAtivas = despesasAtivas.reduce((sum, d) => sum + Number(d.valor || 0), 0);
  const qtdDespesasAtivas = despesasAtivas.length;
  const despesasCriticas = despesasAtivas.filter(
    d => d.categoria === 'Obras' || d.categoria === 'Equipamentos' || d.valor >= 1000
  );
  const competenciaAtual = new Date()
    .toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
    .replace(/^\w/, c => c.toUpperCase());
  const ultimaDespesaData =
    despesasAtivas.length > 0
      ? new Date(despesasAtivas[0].data + 'T12:00:00').toLocaleDateString('pt-BR')
      : 'Nenhum lançamento';

  return (
    <div className="space-y-6" id="despesas-module-container">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <TrendingDown className="h-5.5 w-5.5 text-rose-500" />
            {effectivePortalMode === 'filial'
              ? 'Despesas Operacionais da Congregação'
              : 'Controle de Despesas e Saídas'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {effectivePortalMode === 'filial'
              ? 'Registro e acompanhamento das despesas realizadas pela congregação sob responsabilidade da Igreja Sede.'
              : 'Gestão dos pagamentos operacionais, compras, insumos, custódia e retificações auditáveis.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowGuidelineModal(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 text-xs font-bold px-3 py-2.5 transition border border-slate-200 dark:border-slate-700 cursor-pointer"
          >
            <Info className="h-4 w-4 text-slate-500 dark:text-slate-400" />
            <span className="hidden sm:inline">Normas da Tesouraria</span>
          </button>

          <button
            type="button"
            onClick={() => setShowPrintModal(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold px-3 py-2.5 shadow-sm transition cursor-pointer"
          >
            <Printer className="h-4 w-4 text-slate-300" />
            <span>Imprimir Relatório</span>
          </button>

          {podeLancarDespesa && (
            <button
              id="btn-add-despesa-toggle"
              onClick={() => {
                setShowAddForm(!showAddForm);
                setFeedback(null);
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs px-4 py-2.5 shadow-lg shadow-red-600/15 transition cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              {showAddForm ? 'Fechar Formulário' : 'Nova Despesa'}
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 ${
            feedback.type === 'error'
              ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900/40 text-rose-700 dark:text-rose-300'
              : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900/40 text-emerald-700 dark:text-emerald-300'
          }`}
        >
          <span>{feedback.message}</span>
          <button type="button" onClick={() => setFeedback(null)} className="font-bold cursor-pointer">
            ×
          </button>
        </div>
      )}

      {/* Card Institucional */}
      {effectivePortalMode === 'filial' && (
        <div
          className="bg-gradient-to-r from-red-950 via-slate-900 to-red-950 text-white p-5 rounded-2xl shadow-md border border-red-800/40 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
          id="card-institucional-responsabilidade-despesas"
        >
          <div className="space-y-2.5 w-full">
            <div className="flex items-center gap-2 text-red-300 text-[10px] font-extrabold uppercase tracking-wider">
              <ShieldAlert className="h-4 w-4 text-red-400" />
              <span>Responsabilidade Institucional</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-xs">
              <div className="bg-white/5 p-2.5 rounded-xl border border-white/10 space-y-0.5">
                <span className="text-[10px] text-red-200/80 font-bold uppercase tracking-wider block mb-0.5">
                  Proprietário
                </span>
                <p className="font-extrabold text-white text-[11px] leading-tight">{SYSTEM_CONFIG.legalNameLine1}</p>
                <p className="font-semibold text-red-200 text-[10px] leading-tight">{SYSTEM_CONFIG.legalNameLine2}</p>
              </div>
              <div className="bg-white/5 p-2.5 rounded-xl border border-white/10">
                <span className="text-[10px] text-red-200/80 font-bold uppercase tracking-wider block mb-0.5">
                  Congregação
                </span>
                <p className="font-extrabold text-white text-[11px]">
                  AD Brás PB —{' '}
                  {(currentFilial?.name || '').startsWith('Congregação')
                    ? currentFilial?.name
                    : `Congregação ${currentFilial?.name || ''}`}
                </p>
              </div>
              <div className="bg-white/5 p-2.5 rounded-xl border border-white/10">
                <span className="text-[10px] text-red-200/80 font-bold uppercase tracking-wider block mb-0.5">
                  Gestores Locais
                </span>
                <p className="font-extrabold text-white text-[11px]">
                  Tesoureiro: {currentFilial.tesoureiroLocal || 'Tesoureiro da Congregação'}
                </p>
                <span className="text-[10px] text-red-300 font-semibold block">
                  Dirigente: {currentFilial.dirigenteLocal || 'Dirigente da Congregação'}
                </span>
              </div>
              <div className="bg-white/5 p-2.5 rounded-xl border border-white/10 flex flex-col justify-between">
                <span className="text-[10px] text-red-200/80 font-bold uppercase tracking-wider block mb-0.5">
                  Competência / Status
                </span>
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10.5px] font-bold text-slate-200">{competenciaAtual}</span>
                  <span className="inline-flex items-center gap-1 text-[10.5px] font-black text-emerald-300 bg-emerald-950/60 px-2 py-0.5 rounded-lg border border-emerald-800/50">
                    Regular
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4" id="dashboard-despesas-kpis">
        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-3.5">
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400">
            <DollarSign className="h-5 w-5" />
          </div>
          <div>
            <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">
              Despesas Ativas
            </span>
            <p className="text-base font-extrabold text-slate-900 dark:text-white">
              {formatCurrency(totalDespesasAtivas)}
            </p>
            <span className="text-[9.5px] font-semibold text-slate-500">Indicador Financeiro</span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-3.5">
          <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
            <FileText className="h-5 w-5" />
          </div>
          <div>
            <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">
              Lançamentos
            </span>
            <p className="text-base font-extrabold text-slate-900 dark:text-white">
              {qtdDespesasAtivas} <span className="text-xs font-normal text-slate-500">registros</span>
            </p>
            <span className="text-[9.5px] font-semibold text-slate-500">Indicador Operacional</span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-3.5">
          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <div>
            <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">
              Despesas Críticas / Obras
            </span>
            <p className="text-base font-extrabold text-slate-900 dark:text-white">
              {despesasCriticas.length} <span className="text-xs font-normal text-slate-500">itens</span>
            </p>
            <span className="text-[9.5px] font-semibold text-slate-500">Indicador Documental</span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-3.5">
          <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400">
            <CheckCircle className="h-5 w-5" />
          </div>
          <div>
            <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">
              Situação Financeira
            </span>
            <p className="text-xs font-black text-emerald-600 dark:text-emerald-400 mt-1">
              Em Conformidade
            </p>
            <span className="text-[9.5px] font-semibold text-slate-500">Indicador Institucional</span>
          </div>
        </div>
      </div>

      {/* Add Form */}
      {showAddForm && podeLancarDespesa && (
        <form
          onSubmit={handleSubmit}
          className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-red-100 dark:border-red-950/40 shadow-md space-y-4 animate-slide-up"
          id="form-add-despesa"
        >
          <div className="border-b pb-3 border-slate-100 dark:border-slate-800 flex justify-between items-center">
            <div>
              <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm">Registrar Nova Despesa</h3>
              <p className="text-[11px] text-slate-400">Obrigatório informar custódia de saída e situação documental.</p>
            </div>
            <button
              type="button"
              id="btn-toggle-custom-category"
              onClick={() => setShowNewCategoryForm(!showNewCategoryForm)}
              className="text-xs font-semibold text-red-600 dark:text-red-400 underline cursor-pointer"
            >
              + Nova Categoria Personalizada
            </button>
          </div>

          {showNewCategoryForm && (
            <div className="p-3.5 rounded-xl bg-red-50/40 dark:bg-red-950/10 border border-red-200 dark:border-red-900/30 flex items-center gap-2">
              <input
                id="custom-category-input"
                type="text"
                placeholder="Ex: Custas Cartoriais"
                value={newCategoryInput}
                onChange={(e) => setNewCategoryInput(e.target.value)}
                className="flex-1 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2 text-slate-800 dark:text-slate-100 focus:outline-none"
              />
              <button
                type="button"
                id="btn-confirm-custom-category"
                onClick={handleAddCategory}
                className="bg-red-600 text-white text-xs font-bold px-3 py-2 rounded-lg cursor-pointer"
              >
                Criar
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Data de Saída *</label>
              <input
                id="form-desp-data"
                type="date"
                required
                value={formData.data}
                onChange={(e) => setFormData({ ...formData, data: e.target.value })}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Congregação *</label>
              {isSedeViewer ? (
                <select
                  id="form-desp-filial"
                  value={formData.filialId}
                  onChange={(e) => setFormData({ ...formData, filialId: e.target.value })}
                  className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500"
                >
                  <option value="SEDE">Igreja Sede - Central</option>
                  {obterCongregacoesAtivas(filiaisDisponiveis).map(f => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  id="form-desp-filial-locked"
                  type="text"
                  readOnly
                  value={currentFilial.name}
                  className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-2.5 text-slate-500 font-semibold focus:outline-none"
                />
              )}
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Categoria *</label>
              <select
                id="form-desp-categoria"
                value={formData.categoria}
                onChange={(e) => setFormData({ ...formData, categoria: e.target.value })}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500"
              >
                {categoriesList.map(cat => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Custódia / Pagamento *</label>
              <select
                id="form-desp-forma"
                value={formData.formaPagamento}
                onChange={(e) => setFormData({ ...formData, formaPagamento: e.target.value })}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500"
              >
                {PAYMENT_OPTIONS.map(opt => (
                  <option key={opt.forma} value={opt.forma}>
                    {opt.label} ({opt.meio === 'CAIXA_FISICO' ? 'Caixa Físico' : 'Conta/PIX'})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Subcategoria</label>
              <input
                id="form-desp-subcategoria"
                type="text"
                placeholder="Ex: Conta de luz vencimento dia 10"
                value={formData.subcategoria}
                onChange={(e) => setFormData({ ...formData, subcategoria: e.target.value })}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Centro de Custo *</label>
              <select
                id="form-desp-centro"
                value={formData.centroCusto}
                onChange={(e) => setFormData({ ...formData, centroCusto: e.target.value as any })}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500"
              >
                <option value="Operacional">Operacional</option>
                <option value="Social">Social / Beneficente</option>
                <option value="Manutenção">Manutenção</option>
                <option value="Administrativo">Administrativo</option>
                <option value="Eventos">Eventos</option>
                <option value="Construção">Obras / Construção</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Fornecedor / Credor *</label>
              <input
                id="form-desp-fornecedor"
                type="text"
                required
                placeholder="Ex: Companhia de Energia"
                value={formData.fornecedor}
                onChange={(e) => setFormData({ ...formData, fornecedor: e.target.value })}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Valor Pago (R$) *</label>
              <input
                id="form-desp-valor"
                type="number"
                step="0.01"
                min="0.01"
                required
                placeholder="0.00"
                value={formData.valor}
                onChange={(e) => setFormData({ ...formData, valor: e.target.value })}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Responsável *</label>
              <input
                id="form-desp-responsavel"
                type="text"
                required
                value={formData.responsavel}
                onChange={(e) => setFormData({ ...formData, responsavel: e.target.value })}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500"
              />
            </div>

            {isEligibleForPatrimonio && can(currentUser, Permission.GERIR_PATRIMONIO) && (
              <div className="flex flex-col justify-end pb-1.5">
                <label className="inline-flex items-center gap-2.5 cursor-pointer bg-slate-50 dark:bg-slate-950/20 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800">
                  <input
                    type="checkbox"
                    id="checkbox-add-to-patrimonio"
                    checked={isPatrimonioCheck}
                    onChange={(e) => setIsPatrimonioCheck(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                  />
                  <div className="text-left leading-none">
                    <p className="text-[11px] font-bold text-slate-800 dark:text-slate-200">Vincular ao Patrimônio</p>
                    <p className="text-[9px] text-indigo-600 dark:text-indigo-400 font-bold mt-0.5">
                      Cadastrar bem patrimonial automaticamente
                    </p>
                  </div>
                </label>
              </div>
            )}
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Descrição / Histórico *</label>
            <input
              id="form-desp-descricao"
              type="text"
              required
              placeholder="Ex: Compra de materiais para manutenção elétrica"
              value={formData.descricao}
              onChange={(e) => setFormData({ ...formData, descricao: e.target.value })}
              className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Observações Extras</label>
              <textarea
                id="form-desp-obs"
                rows={3}
                placeholder="Informações complementares..."
                value={formData.observacoes}
                onChange={(e) => setFormData({ ...formData, observacoes: e.target.value })}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500 resize-none"
              />
            </div>

            <div className="space-y-2">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                Modalidade do Comprovante *
              </label>

              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setComprovanteOpcao('DIGITAL')}
                  className={`p-2.5 rounded-xl border text-center transition flex flex-col items-center gap-1 cursor-pointer ${
                    comprovanteOpcao === 'DIGITAL'
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500 text-emerald-700 dark:text-emerald-300 font-bold'
                      : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <span className="text-xs">Digital</span>
                  <span className="text-[9px] opacity-75">Foto / PDF</span>
                </button>

                <button
                  type="button"
                  onClick={() => setComprovanteOpcao('FISICO_ENVELOPE')}
                  className={`p-2.5 rounded-xl border text-center transition flex flex-col items-center gap-1 cursor-pointer ${
                    comprovanteOpcao === 'FISICO_ENVELOPE'
                      ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-500 text-amber-700 dark:text-amber-300 font-bold'
                      : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <span className="text-xs">Físico</span>
                  <span className="text-[9px] opacity-75">Envelope na Sede</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setComprovanteOpcao('NENHUM');
                    setUploadedFile(null);
                  }}
                  className={`p-2.5 rounded-xl border text-center transition flex flex-col items-center gap-1 cursor-pointer ${
                    comprovanteOpcao === 'NENHUM'
                      ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-500 text-rose-700 dark:text-rose-300 font-bold'
                      : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <span className="text-xs">Sem Comprovante</span>
                  <span className="text-[9px] opacity-75">Anexar depois</span>
                </button>
              </div>

              {comprovanteOpcao === 'DIGITAL' && (
                <div
                  id="comprovante-despesas-drag-drop"
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={handleDrop}
                  className={`border-2 border-dashed rounded-xl p-4 flex flex-col items-center justify-center text-center cursor-pointer transition-colors h-20 ${
                    isDragging || uploadedFile
                      ? 'border-emerald-500 bg-emerald-50/10'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-400'
                  }`}
                >
                  <input
                    type="file"
                    id="desp-file-input"
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files?.[0]) handleUpload(e.target.files[0]);
                    }}
                    accept=".pdf,.png,.jpg,.jpeg"
                  />
                  <label
                    htmlFor="desp-file-input"
                    className="cursor-pointer w-full h-full flex flex-col items-center justify-center"
                  >
                    {isUploading ? (
                      <div className="flex flex-col items-center gap-1 text-emerald-600 dark:text-emerald-400">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <p className="text-[10px] font-bold">Processando...</p>
                      </div>
                    ) : uploadedFile ? (
                      <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
                        <CheckCircle className="h-4 w-4" />
                        <p className="text-[10.5px] font-bold truncate max-w-[220px]">{uploadedFile.name}</p>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center gap-0.5">
                        <UploadCloud className="h-4 w-4 text-slate-400" />
                        <p className="text-[10.5px] font-bold text-slate-600 dark:text-slate-300">
                          Selecione ou arraste a nota / foto
                        </p>
                        <p className="text-[8.5px] text-slate-400">PDF, PNG ou JPG</p>
                      </div>
                    )}
                  </label>
                </div>
              )}

              {comprovanteOpcao === 'FISICO_ENVELOPE' && (
                <div className="p-3 bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40 rounded-xl text-[10.5px] text-amber-800 dark:text-amber-300">
                  Documento físico será entregue em envelope à Tesouraria Sede no fechamento.
                </div>
              )}

              {comprovanteOpcao === 'NENHUM' && (
                <div className="p-3 bg-rose-50/60 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900/40 rounded-xl text-[10.5px] text-rose-800 dark:text-rose-300">
                  A prestação mensal só poderá ser fechada após regularização documental.
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              id="form-desp-cancel"
              onClick={() => {
                setShowAddForm(false);
                setUploadedFile(null);
              }}
              className="rounded-xl border border-slate-200 dark:border-slate-800 px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              id="form-desp-submit"
              className="rounded-xl bg-red-600 px-5 py-2 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-50 transition shadow-md shadow-red-600/10 cursor-pointer"
            >
              {isSubmitting ? 'Registrando...' : 'Registrar Despesa'}
            </button>
          </div>
        </form>
      )}

      {/* Filters Panel */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl shadow-sm">
        <div className="grid grid-cols-1 md:grid-cols-5 gap-3.5">
          <div className="relative">
            <Search className="absolute left-3 top-3 h-4.5 w-4.5 text-slate-400" />
            <input
              id="search-despesas"
              type="text"
              placeholder="Pesquisar fornecedor ou descrição..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent pl-9.5 pr-3 py-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500"
            />
          </div>

          <select
            id="filter-desp-competencia"
            value={selectedCompetencia}
            onChange={(e) => setSelectedCompetencia(e.target.value)}
            className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500 font-bold"
          >
            <option value="all">Todas Competências</option>
            <option value="2026-11">Novembro de 2026</option>
            <option value="2026-10">Outubro de 2026</option>
            <option value="2026-09">Setembro de 2026</option>
            <option value="2026-12">Dezembro de 2026</option>
          </select>

          <select
            id="filter-desp-category"
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500"
          >
            <option value="all">Todas Categorias</option>
            {categoriesList.map(cat => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <select
            id="filter-desp-cost-center"
            value={selectedCostCenter}
            onChange={(e) => setSelectedCostCenter(e.target.value)}
            className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500"
          >
            <option value="all">Todos Centros de Custo</option>
            <option value="Operacional">Operacional</option>
            <option value="Social">Social / Beneficente</option>
            <option value="Manutenção">Manutenção</option>
            <option value="Administrativo">Administrativo</option>
            <option value="Eventos">Eventos</option>
            <option value="Construção">Obras / Construção</option>
          </select>

          {canFilterFiliais ? (
            <select
              id="filter-desp-filial"
              value={selectedFilial}
              onChange={(e) => setSelectedFilial(e.target.value)}
              className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500"
            >
              <option value="all">Todas as Unidades</option>
              <option value="SEDE">Igreja Sede - Central</option>
              {obterCongregacoesAtivas(filiaisDisponiveis).map(f => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          ) : (
            <div className="flex items-center px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
              Unidade: {currentFilial.name}
            </div>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse" id="despesas-table">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-950 text-slate-500 dark:text-slate-400 text-[10px] font-bold uppercase tracking-wider border-b border-slate-200 dark:border-slate-800">
                <th className="p-4">Data</th>
                {effectivePortalMode !== 'filial' && <th className="p-4">Congregação</th>}
                <th className="p-4">Categoria</th>
                <th className="p-4">Custódia</th>
                <th className="p-4">Fornecedor</th>
                <th className="p-4">Descrição</th>
                <th className="p-4 text-center">Nota/Recibo</th>
                <th className="p-4 text-center">Status</th>
                <th className="p-4 text-right">Valor</th>
                <th className="p-4 text-center">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {filteredDespesas.length > 0 ? (
                filteredDespesas.map((d) => {
                  const filName = filiaisDisponiveis.find(f => f.id === d.filialId)?.name || d.filialId;
                  const mes = (d.data || '').slice(0, 7);
                  const fechada = isCompetenciaFechada(mes, d.filialId, closedMonths, prestacoes);
                  const isInativa = !isDespesaAtivaParaCalculo(d);

                  const isFisico = d.comprovanteEstado === 'FISICO' || d.comprovanteTipo === 'FISICO_ENVELOPE';
                  const isValidado = d.comprovanteEstado === 'VALIDADO';
                  const isEmConferencia = d.comprovanteEstado === 'EM_CONFERENCIA';
                  const hasAttachment = Boolean(d.comprovanteUrl || d.comprovantePath);
                  const estadoDoc = isValidado
                    ? 'VALIDADO'
                    : isEmConferencia
                      ? 'EM_CONFERENCIA'
                      : isFisico
                        ? 'FISICO'
                        : hasAttachment
                          ? 'DIGITAL'
                          : 'AUSENTE';

                  const meio = d.meioFinanceiro || sugerirMeioFinanceiro(d.formaPagamento);

                  return (
                    <tr
                      key={d.id}
                      className={`transition-colors ${
                        isInativa
                          ? 'bg-red-500/5 opacity-60 text-slate-400 dark:text-slate-500'
                          : 'hover:bg-slate-50/50 dark:hover:bg-slate-800/25'
                      }`}
                    >
                      <td className="p-4 font-medium whitespace-nowrap">
                        <div className="flex items-center gap-1.5 text-slate-800 dark:text-slate-200 font-semibold">
                          <Calendar className="h-3.5 w-3.5 text-slate-400" />
                          {new Date(d.data + 'T12:00:00').toLocaleDateString('pt-BR')}
                        </div>
                      </td>

                      {effectivePortalMode !== 'filial' && (
                        <td className="p-4">
                          <p className="font-semibold max-w-[140px] truncate text-slate-800 dark:text-slate-200">
                            {filName}
                          </p>
                          <span className="text-[10px] text-slate-400">{d.filialId}</span>
                        </td>
                      )}

                      <td className="p-4">
                        <span className="inline-flex px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-100 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300 border border-rose-200 dark:border-rose-900/30">
                          {d.categoria}
                        </span>
                      </td>

                      <td className="p-4">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-md text-[10px] font-bold ${
                            meio === 'CAIXA_FISICO'
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
                              : 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-300'
                          }`}
                        >
                          {meio === 'CAIXA_FISICO' ? 'Caixa Físico' : meio === 'MISTO' ? 'Misto' : 'Banco / PIX'}
                        </span>
                      </td>

                      <td className="p-4 font-bold text-slate-900 dark:text-slate-100">
                        {d.fornecedor || '—'}
                      </td>

                      <td className="p-4 max-w-xs">
                        <p className={`font-medium ${isInativa ? 'line-through' : 'text-slate-800 dark:text-slate-200'}`}>
                          {d.descricao}
                        </p>
                        {d.registroOriginalId && (
                          <span className="block text-[10px] text-indigo-600 dark:text-indigo-400 font-semibold">
                            Retificadora de {d.registroOriginalId}
                          </span>
                        )}
                        {d.contaPagarId && (
                          <span className="block text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">
                            Conta a Pagar: {d.contaPagarId}
                          </span>
                        )}
                        {d.motivoRetificacao && (
                          <span className="block text-[10px] text-slate-400">
                            Motivo: {d.motivoRetificacao}
                          </span>
                        )}
                      </td>

                      <td className="p-4 text-center">
                        {estadoDoc === 'VALIDADO' ? (
                          <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-[10px] font-extrabold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300">
                            Validado
                          </span>
                        ) : estadoDoc === 'EM_CONFERENCIA' ? (
                          <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-[10px] font-extrabold bg-sky-100 dark:bg-sky-950/60 text-sky-800 dark:text-sky-300">
                            Em Conferência
                          </span>
                        ) : estadoDoc === 'FISICO' ? (
                          <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-[10px] font-bold bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300">
                            Físico (Envelope)
                          </span>
                        ) : estadoDoc === 'DIGITAL' ? (
                          <button
                            type="button"
                            onClick={async () => {
                              const target = d.comprovantePath || d.comprovanteUrl;
                              if (!target) return;
                              try {
                                const signed = await databaseService.getSignedComprovanteUrl(target);
                                if (signed) {
                                  setComprovantePreview({ url: signed, nome: d.comprovanteNome || 'Comprovante' });
                                }
                              } catch (err: any) {
                                setFeedback({ type: 'error', message: err?.message || 'Erro ao carregar comprovante.' });
                              }
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900/40 cursor-pointer"
                          >
                            <FileText className="h-3 w-3" />
                            <span>Digital</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={fechada || isInativa || !podeLancarDespesa}
                            onClick={() => setAttachModalDespesa(d)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 disabled:opacity-50 cursor-pointer"
                          >
                            <Plus className="h-3 w-3" />
                            <span>Anexar</span>
                          </button>
                        )}
                      </td>

                      <td className="p-4 text-center">
                        {isInativa ? (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300">
                            {d.statusContabil === 'RETIFICADO'
                              ? 'Retificado'
                              : d.statusContabil === 'ESTORNO_COMPENSATORIO'
                                ? 'Estorno (E1)'
                                : d.status || 'Cancelado'}
                          </span>
                        ) : (
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              d.status === 'Aprovado' || d.status === 'Efetivado'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                            }`}
                          >
                            {d.status || 'Efetivado'}
                          </span>
                        )}
                      </td>

                      <td
                        className={`p-4 text-right font-black text-rose-600 dark:text-rose-400 whitespace-nowrap text-sm ${
                          isInativa ? 'line-through' : ''
                        }`}
                      >
                        - {formatCurrency(d.valor)}
                      </td>

                      <td className="p-4 text-center">
                        <div className="flex items-center justify-center gap-1">
                          {podeHomologar && onApproveDespesa && !isInativa && d.status !== 'Aprovado' && (
                            <>
                              <button
                                type="button"
                                onClick={() => onApproveDespesa(d.id, 'Aprovado')}
                                className="p-1.5 rounded-lg bg-emerald-100 hover:bg-emerald-200 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 cursor-pointer"
                                title="Aprovar Despesa"
                              >
                                <Check className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onApproveDespesa(d.id, 'Rejeitado')}
                                className="p-1.5 rounded-lg bg-rose-100 hover:bg-rose-200 text-rose-700 dark:bg-rose-950 dark:text-rose-300 cursor-pointer"
                                title="Recusar Despesa"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}

                          {podeConferirSede && !isInativa && (
                            <button
                              type="button"
                              onClick={() => setDevolucaoModalDespesa(d)}
                              className="p-1 text-slate-400 hover:text-amber-600 hover:bg-amber-500/10 rounded-lg transition cursor-pointer"
                              title="Conferir / Devolver Comprovante"
                            >
                              <ShieldAlert className="h-3.5 w-3.5" />
                            </button>
                          )}

                          {!isInativa && podeRetificarDespesa && (
                            fechada ? (
                              <span
                                className="inline-flex items-center gap-1 text-[10px] text-slate-400 font-semibold"
                                title="Competência fechada/homologada"
                              >
                                <Lock className="h-3 w-3" /> Selado
                              </span>
                            ) : (
                              <>
                                {onRetificarDespesa ? (
                                  <button
                                    type="button"
                                    onClick={() => abrirModalRetificacao(d)}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300 font-bold text-[10px] cursor-pointer"
                                    title="Retificar ou Estornar preservando original"
                                  >
                                    <RotateCcw className="h-3 w-3" /> Retificar
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setCancelModalDespesa(d)}
                                    className="p-1 text-slate-400 hover:text-red-600 rounded-lg transition cursor-pointer"
                                    title="Estornar despesa"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setCustodiaTarget(d)}
                                  className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-[10px] cursor-pointer"
                                  title="Reclassificar Custódia (Dinheiro / PIX)"
                                >
                                  Custódia
                                </button>
                              </>
                            )
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={effectivePortalMode !== 'filial' ? 10 : 9} className="p-8 text-center text-slate-500">
                    Nenhum lançamento de despesa encontrado com os filtros selecionados.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Summary Footer */}
        <div className="p-4 bg-slate-50 dark:bg-slate-950/60 border-t border-slate-200 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
          <span className="font-extrabold text-slate-800 dark:text-slate-200 uppercase text-[10px] tracking-wider">
            Resumo Financeiro:
          </span>
          <div className="flex flex-wrap items-center gap-3 md:gap-4 text-xs">
            <span>
              Despesas ativas: <strong className="text-slate-900 dark:text-white font-extrabold">{qtdDespesasAtivas}</strong>
            </span>
            <span className="text-slate-300 dark:text-slate-700">•</span>
            <span>
              Total pago:{' '}
              <strong className="text-rose-600 dark:text-rose-400 font-extrabold">
                {formatCurrency(totalDespesasAtivas)}
              </strong>
            </span>
            <span className="text-slate-300 dark:text-slate-700">•</span>
            <span>
              Último registro: <strong className="text-indigo-600 dark:text-indigo-400 font-extrabold">{ultimaDespesaData}</strong>
            </span>
            <span className="text-slate-300 dark:text-slate-700">•</span>
            {(() => {
              const qtdAusentes = despesasAtivas.filter(
                d =>
                  d.comprovanteEstado === 'AUSENTE' ||
                  (!d.comprovanteEstado && !d.comprovanteUrl && d.comprovanteTipo !== 'FISICO_ENVELOPE')
              ).length;
              return qtdAusentes > 0 ? (
                <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300 font-extrabold text-[10.5px]">
                  {qtdAusentes} pendente(s) de comprovante
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 font-extrabold text-[10.5px]">
                  100% Comprovadas
                </span>
              );
            })()}
          </div>
        </div>
      </div>

      {/* Modal Retificação Tríade L1/E1/L2 */}
      {retificandoAlvo && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 max-w-lg w-full border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                <RotateCcw className="h-5 w-5 text-amber-500" />
                Retificar / Estornar Despesa
              </h3>
              <button type="button" onClick={() => setRetificandoAlvo(null)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs space-y-1">
              <p>
                <strong>Registro Original:</strong> {retificandoAlvo.id} ({retificandoAlvo.data})
              </p>
              <p>
                <strong>Valor Original:</strong> {formatCurrency(retificandoAlvo.valor)} —{' '}
                {retificandoAlvo.meioFinanceiro || retificandoAlvo.formaPagamento}
              </p>
              <p className="text-[11px] text-slate-500">
                O lançamento original será preservado como RETIFICADO na trilha de auditoria.
              </p>
            </div>

            {erroRetificacao && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{erroRetificacao}</span>
              </div>
            )}

            <form onSubmit={confirmarRetificacao} className="space-y-3">
              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Motivo da Retificação / Estorno *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Correção de valor ou custódia da nota fiscal"
                  value={motivoRetificacao}
                  onChange={(e) => setMotivoRetificacao(e.target.value)}
                  className="w-full text-xs p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={incluirSubstituta}
                  onChange={(e) => setIncluirSubstituta(e.target.checked)}
                />
                <span>Gerar nova despesa retificadora vinculada</span>
              </label>

              {incluirSubstituta && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="text-xs font-bold block mb-1">Valor Correto (R$)</label>
                    <input
                      type="text"
                      value={novoValor}
                      onChange={(e) => setNovoValor(e.target.value)}
                      required
                      className="w-full text-xs font-bold p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold block mb-1">Custódia Correta</label>
                    <select
                      value={novoMeio}
                      onChange={(e) => setNovoMeio(e.target.value as 'CAIXA_FISICO' | 'CONTA_BANCARIA')}
                      className="w-full text-xs font-bold p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                    >
                      <option value="CAIXA_FISICO">Caixa Físico (Dinheiro)</option>
                      <option value="CONTA_BANCARIA">Conta Bancária / PIX</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="text-xs font-bold block mb-1">Descrição Atualizada</label>
                    <input
                      type="text"
                      value={novaDescricao}
                      onChange={(e) => setNovaDescricao(e.target.value)}
                      className="w-full text-xs p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                    />
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRetificandoAlvo(null)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-black cursor-pointer"
                >
                  Confirmar Retificação
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Reclassificar Custódia */}
      <ModalRetificarCustodiaDespesa
        lancamento={custodiaTarget}
        onClose={() => setCustodiaTarget(null)}
        onSuccess={() => {
          setCustodiaTarget(null);
          notifySubscribers();
          setFeedback({ type: 'success', message: 'Custódia da despesa reclassificada com sucesso.' });
        }}
      />

      {/* Modal Diretrizes */}
      {showGuidelineModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2 text-amber-800 dark:text-amber-400 font-bold text-sm">
                <Info className="h-5 w-5 shrink-0 text-amber-600" />
                <span>Diretriz de Governança Financeira</span>
              </div>
              <button
                type="button"
                onClick={() => setShowGuidelineModal(false)}
                className="text-slate-400 hover:text-slate-600 text-lg font-bold cursor-pointer"
              >
                ×
              </button>
            </div>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              A autorização administrativa da despesa é competência da autoridade eclesiástica responsável. O ERP
              Financeiro AD Brás Paraíba registra a execução financeira preservando rastreabilidade, integridade e
              segregação estrita entre Caixa Físico e Conta Bancária.
            </p>
            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setShowGuidelineModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-white text-xs font-bold hover:bg-slate-700 transition cursor-pointer"
              >
                Compreendido
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Anexar Comprovante */}
      {attachModalDespesa && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">Regularizar Comprovante</h3>
              <button
                type="button"
                onClick={() => setAttachModalDespesa(null)}
                className="text-slate-400 hover:text-slate-600 text-lg font-bold cursor-pointer"
              >
                ×
              </button>
            </div>

            <div className="p-3 bg-slate-50 dark:bg-slate-950 rounded-xl text-xs space-y-1">
              <p className="font-bold text-slate-800 dark:text-slate-200">{attachModalDespesa.descricao}</p>
              <p className="text-slate-500">
                Fornecedor: <strong>{attachModalDespesa.fornecedor}</strong>
              </p>
              <p className="text-rose-600 font-extrabold">Valor: {formatCurrency(attachModalDespesa.valor)}</p>
            </div>

            <div className="space-y-3">
              <div className="border-2 border-dashed border-emerald-400/50 rounded-xl p-4 text-center">
                <input
                  type="file"
                  id="modal-quick-upload"
                  className="hidden"
                  accept=".pdf,.png,.jpg,.jpeg"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    try {
                      const res = await databaseService.uploadComprovante(file, {
                        filialId: attachModalDespesa.filialId,
                        modulo: 'despesas'
                      });
                      await databaseService.updateDespesaComprovanteEstado(attachModalDespesa.id, 'DIGITAL', {
                        novoTipo: 'DIGITAL',
                        comprovanteUrl: res.url,
                        comprovantePath: res.path,
                        comprovanteNome: file.name
                      });
                      notifySubscribers();
                      setFeedback({ type: 'success', message: 'Comprovante digital anexado com sucesso.' });
                      setAttachModalDespesa(null);
                    } catch (err: any) {
                      setFeedback({ type: 'error', message: err?.message || 'Erro ao anexar comprovante.' });
                    }
                  }}
                />
                <label htmlFor="modal-quick-upload" className="cursor-pointer block text-xs font-bold text-emerald-600">
                  Clique aqui para selecionar Foto ou PDF
                </label>
              </div>

              <button
                type="button"
                onClick={async () => {
                  try {
                    await databaseService.updateDespesaComprovanteEstado(attachModalDespesa.id, 'FISICO', {
                      novoTipo: 'FISICO_ENVELOPE'
                    });
                    notifySubscribers();
                    setFeedback({ type: 'success', message: 'Lançamento marcado como comprovante físico em envelope.' });
                    setAttachModalDespesa(null);
                  } catch (err: any) {
                    setFeedback({ type: 'error', message: err?.message || 'Erro ao atualizar comprovante.' });
                  }
                }}
                className="w-full py-2.5 px-3 rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 text-xs font-extrabold hover:bg-amber-100 transition cursor-pointer"
              >
                Marcar como Físico (Envelope Sede)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Conferência / Devolução Sede */}
      {devolucaoModalDespesa && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-indigo-600" />
                <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">Conferência de Comprovante (Sede)</h3>
              </div>
              <button
                type="button"
                onClick={() => setDevolucaoModalDespesa(null)}
                className="text-slate-400 hover:text-slate-600 text-lg font-bold cursor-pointer"
              >
                ×
              </button>
            </div>

            <div className="p-3 bg-slate-50 dark:bg-slate-950 rounded-xl text-xs space-y-1">
              <p className="font-bold">{devolucaoModalDespesa.descricao}</p>
              <p className="text-slate-500">
                Fornecedor: <strong>{devolucaoModalDespesa.fornecedor}</strong> | Valor:{' '}
                <strong>{formatCurrency(devolucaoModalDespesa.valor)}</strong>
              </p>
              <p className="text-slate-400">
                Estado Atual: <strong>{devolucaoModalDespesa.comprovanteEstado || 'AUSENTE'}</strong>
              </p>
            </div>

            <div className="space-y-3">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await databaseService.updateDespesaComprovanteEstado(devolucaoModalDespesa.id, 'VALIDADO');
                    notifySubscribers();
                    setFeedback({ type: 'success', message: 'Comprovante validado com sucesso.' });
                    setDevolucaoModalDespesa(null);
                  }}
                  className="flex-1 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 transition cursor-pointer"
                >
                  Validar Comprovante
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await databaseService.updateDespesaComprovanteEstado(devolucaoModalDespesa.id, 'EM_CONFERENCIA', {
                      motivoDevolucao: 'Colocado em conferência pela Tesouraria Sede'
                    });
                    notifySubscribers();
                    setFeedback({ type: 'success', message: 'Comprovante colocado em conferência.' });
                    setDevolucaoModalDespesa(null);
                  }}
                  className="flex-1 py-2.5 rounded-xl bg-sky-600 text-white text-xs font-bold hover:bg-sky-700 transition cursor-pointer"
                >
                  Em Conferência
                </button>
              </div>

              <div className="pt-3 border-t dark:border-slate-800 space-y-2">
                <label className="text-[11px] font-bold text-rose-600 dark:text-rose-400 block">
                  Devolver para Correção (com Motivo):
                </label>
                <div className="flex gap-2 text-xs">
                  {(['AUSENTE', 'DIGITAL', 'FISICO'] as const).map(dest => (
                    <button
                      key={dest}
                      type="button"
                      onClick={() => setDestinoDevolucao(dest)}
                      className={`px-2.5 py-1 rounded-lg border text-xs font-bold cursor-pointer ${
                        destinoDevolucao === dest ? 'bg-rose-100 border-rose-500 text-rose-800' : 'border-slate-200'
                      }`}
                    >
                      {dest}
                    </button>
                  ))}
                </div>
                <textarea
                  rows={2}
                  placeholder="Informe o motivo da devolução..."
                  value={motivoDevolucaoInput}
                  onChange={(e) => setMotivoDevolucaoInput(e.target.value)}
                  className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 p-2 text-slate-800 dark:text-slate-100"
                />
                <button
                  type="button"
                  disabled={!motivoDevolucaoInput || motivoDevolucaoInput.trim().length < 4}
                  onClick={async () => {
                    await databaseService.updateDespesaComprovanteEstado(devolucaoModalDespesa.id, destinoDevolucao, {
                      novoTipo:
                        destinoDevolucao === 'FISICO'
                          ? 'FISICO_ENVELOPE'
                          : destinoDevolucao === 'DIGITAL'
                            ? 'DIGITAL'
                            : 'NENHUM',
                      motivoDevolucao: motivoDevolucaoInput.trim()
                    });
                    notifySubscribers();
                    setFeedback({ type: 'success', message: `Comprovante devolvido como ${destinoDevolucao}.` });
                    setDevolucaoModalDespesa(null);
                    setMotivoDevolucaoInput('');
                  }}
                  className="w-full py-2 rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 transition disabled:opacity-50 cursor-pointer"
                >
                  Registrar Devolução
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Preview Comprovante */}
      {comprovantePreview && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-xl w-full p-5 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="font-extrabold text-sm text-slate-900 dark:text-white truncate">{comprovantePreview.nome}</h3>
              <button
                type="button"
                onClick={() => setComprovantePreview(null)}
                className="text-slate-400 hover:text-slate-600 font-bold text-lg cursor-pointer"
              >
                ×
              </button>
            </div>
            <div className="max-h-[65vh] overflow-auto rounded-xl bg-slate-50 dark:bg-slate-950 p-2 text-center">
              {comprovantePreview.nome.toLowerCase().endsWith('.pdf') ? (
                <iframe src={comprovantePreview.url} title={comprovantePreview.nome} className="w-full h-[55vh] rounded-lg" />
              ) : (
                <img src={comprovantePreview.url} alt={comprovantePreview.nome} className="max-h-[55vh] mx-auto rounded-lg object-contain" />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Impressão */}
      {showPrintModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-3xl w-full p-6 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
              <div className="flex items-center gap-2 text-slate-800 dark:text-slate-100 font-extrabold">
                <Printer className="h-5 w-5 text-red-600" />
                <span>Relatório Oficial de Despesas</span>
              </div>
              <button
                type="button"
                onClick={() => setShowPrintModal(false)}
                className="text-slate-400 hover:text-slate-600 text-lg font-bold cursor-pointer"
              >
                ×
              </button>
            </div>

            <div className="p-2 sm:p-4 bg-white rounded-2xl border border-slate-200 text-slate-800">
              <DespesasReport
                items={despesasAtivas.map(d => ({
                  id: d.id,
                  data: new Date(d.data + 'T12:00:00').toLocaleDateString('pt-BR'),
                  fornecedor: d.fornecedor,
                  categoria: d.categoria,
                  historico: d.descricao,
                  valor: d.valor,
                  formaPagamento: d.formaPagamento || 'Caixa / Banco'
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
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-bold cursor-pointer"
              >
                Fechar
              </button>
              <button
                type="button"
                onClick={() =>
                  PrintService.printElement('printable-despesas-sheet', 'Relatório Oficial de Despesas - AD Brás Paraíba')
                }
                className="px-5 py-2 rounded-xl bg-red-600 text-white text-xs font-bold hover:bg-red-700 transition cursor-pointer flex items-center gap-1.5"
              >
                <Printer className="h-4 w-4" />
                <span>Imprimir Documento</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Cancelamento Fallback */}
      {cancelModalDespesa && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-5">
            <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">Confirmar Estorno</h3>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Deseja realmente estornar a despesa "{cancelModalDespesa.descricao}"?
            </p>
            <input
              type="text"
              className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-700 p-2 bg-transparent"
              placeholder="Motivo obrigatório"
              value={motivoCancelamentoInput}
              onChange={(e) => setMotivoCancelamentoInput(e.target.value)}
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setCancelModalDespesa(null);
                  setMotivoCancelamentoInput('');
                }}
                className="flex-1 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                Voltar
              </button>
              <button
                type="button"
                disabled={!motivoCancelamentoInput.trim()}
                onClick={async () => {
                  try {
                    await databaseService.cancelarDespesa(
                      cancelModalDespesa.id,
                      motivoCancelamentoInput.trim(),
                      currentUser
                    );
                    notifySubscribers();
                    setCancelModalDespesa(null);
                    setMotivoCancelamentoInput('');
                    setFeedback({ type: 'success', message: 'Despesa estornada com sucesso.' });
                  } catch (err: any) {
                    setFeedback({ type: 'error', message: err?.message || 'Erro ao estornar despesa.' });
                  }
                }}
                className="flex-1 py-2 text-xs font-semibold rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white cursor-pointer"
              >
                Confirmar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
