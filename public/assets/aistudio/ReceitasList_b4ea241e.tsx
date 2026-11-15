import React, { useRef, useState } from 'react';
import { Receita, ReceitaCategoria, FormaPagamento, User, Filial, Dizimista } from '../types';
import { listFiliais } from '../mockData';
import { SYSTEM_CONFIG } from '../config/institucional';
import { 
  Plus, Search, FileText, Download, Calendar, Trash2, CheckCircle2, 
  UploadCloud, Loader2, Building2, ShieldCheck, TrendingUp, Coins, 
  Printer, BookOpen, Lock, X, AlertCircle, Building, DollarSign
} from 'lucide-react';
import { databaseService, safeStorage } from '../lib/databaseService';
import { obterCongregacoesAtivas, carregarFiliaisSanitizadas } from '../lib/consolidacaoEngine';
import { ReceitasReport } from '../reports/modules/ReceitasReport';
import ModalRetificarCustodiaReceita from './retificacao/ModalRetificarCustodiaReceita';
import { PrintService } from '../services/PrintService';
import { getFormattedRoleTitle, inferGenderByName } from '../utils/roleUtils';

interface ReceitasListProps {
  receitas: Receita[];
  onAddReceita: (receita: Omit<Receita, 'id' | 'criadoEm' | 'criadoPor'>) => void | Promise<void>;
  currentUser: User;
  currentFilial: Filial;
  dizimistas: Dizimista[];
  portalMode?: 'admin' | 'filial';
  filiais?: Filial[];
}

export default function ReceitasList({ 
  receitas, 
  onAddReceita, 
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
  
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedFilial, setSelectedFilial] = useState<string>('all');

  const effectivePortalMode = portalMode || (currentUser.role === 'ADMIN' ? 'admin' : 'filial');

  // Form states
  const [formData, setFormData] = useState({
    data: new Date().toISOString().split('T')[0],
    filialId: currentUser.role === 'ADMIN' ? 'SEDE' : currentFilial.id,
    categoria: 'Dízimos' as ReceitaCategoria,
    descricao: '',
    valor: '',
    valorDinheiro: '',
    valorPix: '',
    formaPagamento: 'PIX' as FormaPagamento,
    dizimistaId: '',
    observacoes: '',
  });

  // Mock Upload states
  const [uploadedFile, setUploadedFile] = useState<{ name: string; url: string } | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  // Filter options based on permissions
  const canFilterFiliais = 
    (currentUser.role === 'ADMIN' || currentUser.role === 'PASTOR' || currentUser.role === 'TESOUREIRO') && currentUser.filialId === 'SEDE';

  // Filter receitas
  const filteredReceitas = receitas.filter(r => {
    const matchesSearch = r.descricao.toLowerCase().includes(searchTerm.toLowerCase()) || 
                          (r.dizimistaNome && r.dizimistaNome.toLowerCase().includes(searchTerm.toLowerCase()));
    
    const matchesCategory = selectedCategory === 'all' || r.categoria === selectedCategory;
    
    let matchesFilial = false;
    if (canFilterFiliais) {
      matchesFilial = selectedFilial === 'all' || r.filialId === selectedFilial;
    } else {
      matchesFilial = r.filialId === currentFilial.id;
    }

    return matchesSearch && matchesCategory && matchesFilial;
  }).sort((a, b) => new Date(b.data).getTime() - new Date(a.data).getTime());

  // Histórico operacional: manter cancelamentos visíveis para rastreabilidade.
  // Métricas financeiras usam somente lançamentos ativos; cancelamentos nunca compõem valores.
  const receitasRenderizadas = filteredReceitas;
  const receitasAtivas = filteredReceitas.filter(r => r.cancelado !== true && r.statusContabil !== 'RETIFICADO' && r.statusContabil !== 'ESTORNO_COMPENSATORIO');
  const totalArrecadadoPeriodo = receitasAtivas.reduce((sum, r) => sum + r.valor, 0);
  const totalLancamentos = receitasAtivas.length;

  // Categoria com maior valor — somente receitas ativas.
  const categoriaTotais = receitasAtivas.reduce((acc, r) => {
    acc[r.categoria] = (acc[r.categoria] || 0) + r.valor;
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

  const percentualMaiorCat = totalArrecadadoPeriodo > 0 ? Math.round((maiorValorCat / totalArrecadadoPeriodo) * 100) : 0;

  // Data do último lançamento
  const ultimoLancamento = receitasAtivas.length > 0
    ? new Date(Math.max(...receitasAtivas.map(r => new Date(r.data + 'T12:00:00').getTime()))).toLocaleDateString('pt-BR')
    : 'Nenhum';

  const competenciaAtual = new Date().toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }).replace(/^\w/, c => c.toUpperCase());

  // Handle Submit
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    // Bloqueio síncrono contra duplo clique/Enter antes do próximo render React.
    if (submitLockRef.current) return;
    const valTotal = Number(formData.valor);
    if (!formData.descricao || !formData.valor || !Number.isFinite(valTotal) || valTotal <= 0) {
      alert('Por favor preencha todos os campos obrigatórios com valores válidos.');
      return;
    }

    let composicaoPayload: { valorDinheiro: number; valorPix: number } | undefined = undefined;
    if (formData.formaPagamento === 'PIX + Dinheiro') {
      const parseParcela = (value: unknown): number => {
        const normalized = String(value ?? '').trim().replace(',', '.');
        return normalized === '' ? 0 : Number(normalized);
      };
      const vDinheiro = parseParcela(formData.valorDinheiro);
      const vPix = parseParcela(formData.valorPix);

      if (!Number.isFinite(vDinheiro) || !Number.isFinite(vPix)) {
        alert('Informe valores numéricos válidos para Dinheiro e PIX.');
        return;
      }

      if (vDinheiro < 0 || vPix < 0) {
        alert('As parcelas em Dinheiro e PIX não podem ser negativas.');
        return;
      }

      if (vDinheiro <= 0 || vPix <= 0) {
        alert('Para um recebimento misto, informe valores maiores que zero nos dois meios. Se recebeu por apenas um meio, selecione essa forma de recebimento.');
        return;
      }

      const diffCentavos = Math.abs(Math.round((vDinheiro + vPix - valTotal) * 100));
      if (diffCentavos > 0) {
        alert(`A soma de Dinheiro (R$ ${vDinheiro.toFixed(2)}) + PIX (R$ ${vPix.toFixed(2)}) deve ser exatamente igual ao Valor Total (R$ ${valTotal.toFixed(2)}).`);
        return;
      }

      composicaoPayload = {
        valorDinheiro: vDinheiro,
        valorPix: vPix
      };
    }

    // Lookup dizimista name if Dízimo linked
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
      descricao: formData.descricao,
      valor: valTotal,
      formaPagamento: formData.formaPagamento,
      composicao: composicaoPayload,
      dizimistaId: formData.categoria === 'Dízimos' ? formData.dizimistaId : undefined,
      dizimistaNome: formData.categoria === 'Dízimos' ? dizimistaName : undefined,
      observacoes: formData.observacoes,
      comprovanteNome: uploadedFile?.name,
      comprovanteUrl: uploadedFile?.url,
      comprovantePath: (uploadedFile as any)?.path,
    });

    // Reset Form
    setFormData({
      data: new Date().toISOString().split('T')[0],
      filialId: currentUser.role === 'ADMIN' ? 'SEDE' : currentFilial.id,
      categoria: 'Dízimos',
      descricao: '',
      valor: '',
      valorDinheiro: '',
      valorPix: '',
      formaPagamento: 'PIX',
      dizimistaId: '',
      observacoes: '',
    });
    setUploadedFile(null);
    setShowAddForm(false);
    } catch (err: any) {
      console.error('Erro ao salvar lançamento de receita:', err);
      if (err?.receitaPersistida) {
        // Não deixar o formulário pronto para um retry que criaria uma segunda receita.
        setFormData({
          data: new Date().toISOString().split('T')[0],
          filialId: currentUser.role === 'ADMIN' ? 'SEDE' : currentFilial.id,
          categoria: 'Dízimos',
          descricao: '',
          valor: '',
          valorDinheiro: '',
          valorPix: '',
          formaPagamento: 'PIX',
          dizimistaId: '',
          observacoes: '',
        });
        setUploadedFile(null);
        setShowAddForm(false);
        alert(err?.message || 'A receita pode ter sido salva parcialmente. NÃO repita o lançamento; solicite reconciliação.');
      } else {
        alert(err?.message || 'Não foi possível salvar a receita. Os dados foram mantidos no formulário; tente novamente.');
      }
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  // Real Storage upload logic (handles Drag and Drop / standard input file)
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleUpload = async (file: File) => {
    setIsUploading(true);
    try {
      const res = await databaseService.uploadComprovante(file, {
        filialId: formData.filialId
      });
      setUploadedFile(res);
    } catch (err: any) {
      console.error('Erro ao processar anexo de receita:', err);
      alert(err?.message || 'Erro ao processar anexo de comprovante.');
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

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      handleUpload(e.target.files[0]);
    }
  };

  const formatCurrency = (val: number) => {
    return val.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  };

  const getFiliaisFiltradas = () => {
    if (filiais && filiais.length > 0) return filiais;
    return carregarFiliaisSanitizadas(safeStorage.getItem('st_filiais'));
  };

  // List of Dizimistas of the selected branch
  const branchDizimistas = dizimistas.filter(d => !d.congregacao || d.congregacao === formData.filialId);

  return (
    <div className="space-y-6" id="receitas-module-container">
      {/* Title block & Actions */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-slate-800 dark:text-slate-100 flex items-center gap-2">
            Lançamento de Receitas e Entradas
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-3xl mt-0.5">
            Registro das entradas financeiras da Congregação, compreendendo dízimos, ofertas, campanhas, doações e demais arrecadações destinadas à Prestação de Contas da Igreja Sede.
          </p>
        </div>
        
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => setShowNormasModal(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 font-bold text-xs px-3.5 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800 shadow-sm transition"
          >
            <BookOpen className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            <span>Normas</span>
          </button>

          <button
            onClick={() => setShowReportModal(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 font-bold text-xs px-3.5 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800 shadow-sm transition"
          >
            <Printer className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <span>Imprimir Relatório</span>
          </button>

          {currentUser.role !== 'DIRIGENTE_LOCAL' && (
            <button
              id="btn-add-receita-toggle"
              onClick={() => setShowAddForm(!showAddForm)}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 text-white font-bold text-xs px-4 py-2.5 shadow-lg shadow-indigo-600/20 hover:bg-indigo-700 transition"
            >
              <Plus className="h-4 w-4" />
              <span>Novo Lançamento</span>
            </button>
          )}
        </div>
      </div>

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
              {getFormattedRoleTitle('TESOUREIRO_CONGREGACAO', inferGenderByName(currentFilial.tesoureiroLocal))} ({currentFilial.tesoureiroLocal || 'Tesoureiro da Congregação'})
              {currentFilial.segundoTesoureiroLocal ? ` / 2º Tes. (${currentFilial.segundoTesoureiroLocal})` : ''} | {getFormattedRoleTitle('DIRIGENTE_CONGREGACAO', inferGenderByName(currentFilial.dirigenteLocal))} ({currentFilial.dirigenteLocal || 'Dirigente da Congregação'})
            </p>
          </div>
        </div>
      </div>

      {/* Dashboard Executivo de Receitas (4 KPIs) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* KPI 1: Total Arrecadado */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl shadow-sm flex items-center gap-3.5">
          <div className="p-3 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 rounded-xl shrink-0">
            <Coins className="h-5 w-5" />
          </div>
          <div>
            <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">Total Arrecadado</span>
            <p className="text-base font-extrabold text-slate-900 dark:text-white">
              {formatCurrency(totalArrecadadoPeriodo)}
            </p>
            <span className="text-[9.5px] font-semibold text-slate-500">Competência {competenciaAtual}</span>
          </div>
        </div>

        {/* KPI 2: Lançamentos */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl shadow-sm flex items-center gap-3.5">
          <div className="p-3 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 rounded-xl shrink-0">
            <FileText className="h-5 w-5" />
          </div>
          <div>
            <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">Lançamentos</span>
            <p className="text-base font-extrabold text-slate-900 dark:text-white">
              {totalLancamentos} <span className="text-xs font-normal text-slate-500">receitas</span>
            </p>
            <span className="text-[9.5px] font-semibold text-slate-500">Consolidadas no Período</span>
          </div>
        </div>

        {/* KPI 3: Maior Categoria */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl shadow-sm flex items-center gap-3.5">
          <div className="p-3 bg-blue-500/10 text-blue-600 dark:text-blue-400 rounded-xl shrink-0">
            <TrendingUp className="h-5 w-5" />
          </div>
          <div>
            <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">Maior Categoria</span>
            <p className="text-base font-extrabold text-slate-900 dark:text-white truncate max-w-[130px]">
              {maiorCategoria}
            </p>
            <span className="text-[9.5px] font-semibold text-blue-600 dark:text-blue-400">{percentualMaiorCat}% do total arrecadado</span>
          </div>
        </div>

        {/* KPI 4: Situação Financeira */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl shadow-sm flex items-center gap-3.5">
          <div className="p-3 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 rounded-xl shrink-0">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">Situação Financeira</span>
            <p className="text-xs font-black text-emerald-600 dark:text-emerald-400 mt-1">
              🟢 Receita Conciliada
            </p>
            <span className="text-[9.5px] font-semibold text-slate-500">Apta para Prestação</span>
          </div>
        </div>
      </div>

      {/* Banner Institucional de Prestação */}
      <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900/40 text-indigo-950 dark:text-indigo-200 shadow-sm">
        <Lock className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
        <div className="text-[11px] leading-relaxed">
          <strong className="font-extrabold text-indigo-950 dark:text-indigo-200 uppercase tracking-wide mr-1">Prestação de Contas Oficial:</strong>
          As receitas registradas neste módulo integram oficialmente a Prestação Mensal da Congregação e compõem a base financeira consolidada da {SYSTEM_CONFIG.legalName}.
        </div>
      </div>

      {/* Add New Revenue Form */}
      {showAddForm && (
        <form onSubmit={handleSubmit} className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-md space-y-4 animate-slide-up" id="form-add-receita">
          <div className="border-b pb-3 border-slate-100 dark:border-slate-800">
            <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm">Registrar Nova Receita</h3>
            <p className="text-[11px] text-slate-400">Preencha os campos abaixo para consolidar na prestação de contas.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Data */}
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Data da Entrada *</label>
              <input
                id="form-rec-data"
                type="date"
                required
                value={formData.data}
                onChange={(e) => setFormData({ ...formData, data: e.target.value })}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            {/* Filial */}
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Congregação *</label>
              {currentUser.role === 'ADMIN' ? (
                <select
                  id="form-rec-filial"
                  value={formData.filialId}
                  onChange={(e) => setFormData({ ...formData, filialId: e.target.value, dizimistaId: '' })}
                  className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="SEDE">Igreja Sede - Central</option>
                  {obterCongregacoesAtivas(listFiliais).map(f => (
                    <option key={f.id} value={f.id}>{f.name}</option>
                  ))}
                </select>
              ) : (
                <input
                  id="form-rec-filial-locked"
                  type="text"
                  readOnly
                  value={currentFilial.name}
                  className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-2.5 text-slate-500 font-medium focus:outline-none"
                />
              )}
            </div>

            {/* Categoria */}
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">O que recebi? *</label>
              <select
                id="form-rec-categoria"
                value={formData.categoria}
                onChange={(e) => setFormData({ ...formData, categoria: e.target.value as ReceitaCategoria })}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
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
            {/* Valor */}
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Valor Recebido (R$) *</label>
              <input
                id="form-rec-valor"
                type="number"
                step="0.01"
                required
                placeholder="R$ 0,00"
                value={formData.valor}
                onChange={(e) => setFormData({ ...formData, valor: e.target.value })}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            {/* Forma de Pagamento */}
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Forma de Pagamento *</label>
              <select
                id="form-rec-forma"
                value={formData.formaPagamento}
                onChange={(e) => setFormData({ ...formData, formaPagamento: e.target.value as FormaPagamento })}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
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

            {/* BLOCO CONDICIONAL: RECEITA MISTA (DINHEIRO + PIX) */}
            {formData.formaPagamento === 'PIX + Dinheiro' && (
              <div className="md:col-span-2 p-3 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 rounded-xl space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                    <span>💵 + 📱</span> Divisão do recebimento
                  </span>
                  <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                    A soma precisa bater com o total
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Dinheiro *
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder="0,00"
                      value={formData.valorDinheiro}
                      onChange={(e) => setFormData({ ...formData, valorDinheiro: e.target.value })}
                      required
                      className="w-full text-xs rounded-xl border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-800 p-2 text-slate-800 dark:text-slate-100 font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      PIX *
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder="0,00"
                      value={formData.valorPix}
                      onChange={(e) => setFormData({ ...formData, valorPix: e.target.value })}
                      required
                      className="w-full text-xs rounded-xl border border-indigo-300 dark:border-indigo-700 bg-white dark:bg-slate-800 p-2 text-slate-800 dark:text-slate-100 font-bold"
                    />
                  </div>
                </div>
                {(() => {
                  const total = parseFloat(String(formData.valor).replace(',', '.')) || 0;
                  const d = parseFloat(String(formData.valorDinheiro).replace(',', '.')) || 0;
                  const p = parseFloat(String(formData.valorPix).replace(',', '.')) || 0;
                  const soma = Math.round((d + p) * 100) / 100;
                  const diff = Math.round((total - soma) * 100) / 100;
                  if (total > 0 && Math.abs(diff) > 0.001) {
                    return (
                      <p className="text-[11px] font-bold text-amber-600 dark:text-amber-400">
                        ⚠️ Soma informada: R$ {soma.toFixed(2)} (Divergência: R$ {diff.toFixed(2)})
                      </p>
                    );
                  }
                  if (total > 0 && Math.abs(diff) <= 0.001) {
                    return (
                      <p className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                        ✅ Conferido: R$ {d.toFixed(2)} (Dinheiro) + R$ {p.toFixed(2)} (PIX) = R$ {total.toFixed(2)}
                      </p>
                    );
                  }
                  return null;
                })()}
              </div>
            )}

            {/* Dizimista Linked (Only visible if Dízimos category selected) */}
            {formData.categoria === 'Dízimos' && (
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400">Vincular Dizimista *</label>
                <select
                  id="form-rec-dizimista"
                  required
                  value={formData.dizimistaId}
                  onChange={(e) => setFormData({ ...formData, dizimistaId: e.target.value })}
                  className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="">-- Selecione o Dizimista --</option>
                  {branchDizimistas.map(d => (
                    <option key={d.id} value={d.id}>{d.nomeCompleto}</option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Descrição */}
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Descrição do Lançamento *</label>
            <input
              id="form-rec-descricao"
              type="text"
              required
              placeholder="Ex: Oferta Culto Especial de Jovens ou Dízimo referente a Junho"
              value={formData.descricao}
              onChange={(e) => setFormData({ ...formData, descricao: e.target.value })}
              className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          {/* Notes and File Upload */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Observações Extras</label>
              <textarea
                id="form-rec-obs"
                rows={4}
                placeholder="Detalhes opcionais sobre o lançamento..."
                value={formData.observacoes}
                onChange={(e) => setFormData({ ...formData, observacoes: e.target.value })}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
              />
            </div>

            {/* Document upload box */}
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Anexar Comprovante / Depósito (PDF, JPG, PNG)</label>
              <div
                id="comprovante-drag-drop-zone"
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                className={`border-2 border-dashed rounded-xl p-5 flex flex-col items-center justify-center text-center cursor-pointer transition-colors h-28 ${
                  isDragging 
                    ? 'border-indigo-500 bg-indigo-50/20' 
                    : uploadedFile 
                    ? 'border-indigo-500/50 bg-indigo-50/10' 
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-400'
                }`}
              >
                <input
                  type="file"
                  id="rec-file-input"
                  className="hidden"
                  onChange={handleFileSelect}
                  accept=".pdf,.png,.jpg,.jpeg"
                />
                <label htmlFor="rec-file-input" className="cursor-pointer w-full h-full flex flex-col items-center justify-center">
                  {isUploading ? (
                    <div className="flex flex-col items-center gap-1.5 text-indigo-600 dark:text-indigo-400">
                      <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
                      <p className="text-[11px] font-bold">Enviando para o Supabase Storage...</p>
                    </div>
                  ) : uploadedFile ? (
                    <div className="flex flex-col items-center gap-1.5 text-indigo-600 dark:text-indigo-400">
                      <CheckCircle2 className="h-6 w-6" />
                      <p className="text-[11px] font-bold truncate max-w-[250px]">{uploadedFile.name}</p>
                      <span className="text-[9px] text-slate-400 underline">Clique para trocar</span>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-1">
                      <UploadCloud className="h-6 w-6 text-slate-400" />
                      <p className="text-[11px] font-bold text-slate-600 dark:text-slate-300">Arraste ou clique para anexar nota/recibo</p>
                      <p className="text-[9px] text-slate-400">PDF, JPG ou PNG até 5MB</p>
                    </div>
                  )}
                </label>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              id="form-rec-cancel"
              onClick={() => {
                setShowAddForm(false);
                setUploadedFile(null);
              }}
              className="rounded-xl border border-slate-200 dark:border-slate-800 px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              id="form-rec-submit"
              disabled={isSubmitting || isUploading}
              className="rounded-xl bg-indigo-600 px-5 py-2 text-xs font-bold text-white hover:bg-indigo-700 transition shadow-md shadow-indigo-600/10 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? 'Salvando...' : 'Confirmar Lançamento'}
            </button>
          </div>
        </form>
      )}

      {/* Filter and Search controls */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl shadow-sm space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3.5">
          {/* Keyword Search */}
          <div className="relative md:col-span-2">
            <Search className="absolute left-3 top-3 h-4.5 w-4.5 text-slate-400" />
            <input
              id="search-receitas"
              type="text"
              placeholder="Pesquisar por descrição ou nome do dizimista..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent pl-9.5 pr-3 py-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          {/* Category Filter */}
          <div>
            <select
              id="filter-rec-category"
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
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

          {/* Filial selector filter (only if Admin/Pastor Sede) */}
          {canFilterFiliais ? (
            <div>
              <select
                id="filter-rec-filial"
                value={selectedFilial}
                onChange={(e) => setSelectedFilial(e.target.value)}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                <option value="all">
                  {currentUser.role === 'DIRIGENTE_LOCAL' ? 'Todas Minhas Filiais' : 'Todas Congregações'}
                </option>
                {currentUser.role !== 'DIRIGENTE_LOCAL' && <option value="SEDE">Igreja Sede - Central</option>}
                {getFiliaisFiltradas().filter(f => f.id !== 'SEDE').map(f => (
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

        {/* Info Badge */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-950/60 p-2.5 rounded-xl border border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-bold text-slate-700 dark:text-slate-300">📍 Unidade: AD Brás PB — Congregação {currentFilial.name}</span>
            <span className="hidden sm:inline">•</span>
            <span>Tesoureiro: <strong className="text-slate-800 dark:text-slate-200">{currentFilial.tesoureiroLocal || 'Carlos Souza'}</strong></span>
          </div>
          <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
            Mostrando {filteredReceitas.length} lançamentos
          </span>
        </div>
      </div>

      {/* Revenues List Table */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse" id="receitas-table">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-950 text-slate-500 dark:text-slate-400 text-[10px] font-bold uppercase tracking-wider border-b border-slate-200 dark:border-slate-800">
                <th className="p-4">Data</th>
                {effectivePortalMode !== 'filial' && <th className="p-4">Congregação</th>}
                <th className="p-4">Categoria</th>
                <th className="p-4">Descrição</th>
                <th className="p-4">Forma de Pagto</th>
                <th className="p-4 text-center">Comprovante</th>
                <th className="p-4 text-right">Valor</th>
                <th className="p-4 text-center">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {receitasRenderizadas.length > 0 ? (
                receitasRenderizadas.map((r) => {
                  const filName = getFiliaisFiltradas().find(f => f.id === r.filialId)?.name || r.filialId;
                  const isCanceled = r.cancelado === true;
                  return (
                    <tr key={r.id} className={`transition-colors ${
                      isCanceled 
                        ? 'bg-red-500/5 hover:bg-red-500/10 line-through text-slate-400 dark:text-slate-500' 
                        : 'hover:bg-slate-50/50 dark:hover:bg-slate-800/25'
                    }`}>
                      <td className="p-4 font-medium">
                        <div className="flex items-center gap-1.5 whitespace-nowrap">
                          <Calendar className="h-3.5 w-3.5 text-slate-400" />
                          {new Date(r.data + 'T12:00:00').toLocaleDateString('pt-BR')}
                        </div>
                      </td>
                      {effectivePortalMode !== 'filial' && (
                        <td className="p-4">
                          <div>
                            <p className={`font-semibold max-w-[150px] truncate ${isCanceled ? 'text-slate-500' : 'text-slate-800 dark:text-slate-200'}`}>{filName}</p>
                            <span className="text-[10px] text-slate-400">{r.filialId}</span>
                          </div>
                        </td>
                      )}
                      <td className="p-4">
                        <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          isCanceled
                            ? 'bg-red-100 dark:bg-red-950/40 text-red-700 dark:text-red-400 border border-red-500/10'
                            : r.categoria === 'Dízimos' 
                            ? 'bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-400'
                            : r.categoria === 'Ofertas' 
                            ? 'bg-blue-100 dark:bg-blue-950/50 text-blue-800 dark:text-blue-400'
                            : 'bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-400'
                        }`}>
                          {isCanceled ? 'ESTORNADO' : r.categoria}
                        </span>
                      </td>
                      <td className="p-4">
                        <div>
                          <p className={`font-medium ${isCanceled ? 'text-slate-500 line-through' : 'text-slate-800 dark:text-slate-200'}`}>{r.descricao}</p>
                          {r.dizimistaNome && (
                            <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1 mt-0.5">
                              • Dizimista: {r.dizimistaNome}
                            </span>
                          )}
                          {r.observacoes && <p className="text-[10px] text-slate-400 italic mt-0.5">{r.observacoes}</p>}
                          {isCanceled && r.canceladoPor && (
                            <p className="text-[9px] text-red-500 dark:text-red-400 font-semibold mt-0.5">
                              Estornado por: {r.canceladoPor} {r.canceladoEm && `em ${new Date(r.canceladoEm).toLocaleDateString()}`}
                            </p>
                          )}
                        </div>
                      </td>
                      <td className="p-4 font-medium">
                        {r.formaPagamento}
                      </td>
                      <td className="p-4 text-center">
                        {r.comprovanteNome ? (
                          <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/20 px-2 py-1 rounded-lg border border-emerald-100 dark:border-emerald-900/30 max-w-[120px] truncate cursor-pointer" title={r.comprovanteNome}>
                            <FileText className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">{r.comprovanteNome}</span>
                          </div>
                        ) : (
                          <span className="text-[10px] text-slate-400">Nenhum</span>
                        )}
                      </td>
                      <td className="p-4 text-right font-bold">
                        {formatCurrency(r.valor)}
                      </td>
                      <td className="p-4 text-center">
                        {isCanceled ? (
                          <span className="text-[9px] font-extrabold text-red-500 tracking-wider bg-red-500/10 px-2 py-0.5 rounded border border-red-500/20 uppercase">
                            Cancelado
                          </span>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            {currentUser.role === 'TESOUREIRO' &&
                              currentUser.filialId !== 'SEDE' &&
                              r.filialId === currentUser.filialId &&
                              r.statusContabil !== 'RETIFICADO' &&
                              r.statusContabil !== 'ESTORNO_COMPENSATORIO' && (
                                <button
                                  type="button"
                                  onClick={() => setCustodyCorrection(r)}
                                  className="p-1 text-indigo-500 hover:text-indigo-700 hover:bg-indigo-500/10 rounded-lg border border-transparent transition"
                                  title="Retificar composição de custódia (competência aberta)"
                                >
                                  <Coins className="h-4 w-4" />
                                </button>
                              )}
                            {(currentUser.role === 'ADMIN' || currentUser.role === 'PASTOR' || currentUser.role === 'TESOUREIRO') ? (
                              <button
                                onClick={async () => {
                                  if (window.confirm(`Confirma o ESTORNO definitivo desta receita (${r.descricao}) no valor de R$ ${r.valor}? Esta ação gerará um log de auditoria imutável.`)) {
                                    await databaseService.deleteReceita(r.id);
                                  }
                                }}
                                className="p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-500/10 rounded-lg border border-transparent hover:border-red-500/10 transition cursor-pointer"
                                title="Estornar receita"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            ) : <span className="text-[10px] text-slate-400 italic">Restrito</span>}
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

        {/* Rodapé Resumido Enriquecido */}
        <div className="p-4 bg-slate-50 dark:bg-slate-950/40 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
          <div>
            <span className="text-[10px] font-bold uppercase text-slate-400 block">Receitas Registradas</span>
            <strong className="text-slate-900 dark:text-white font-black text-sm">{receitasRenderizadas.length} lançamentos</strong>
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

      {/* MODAL: Diretrizes de Governança e Normas de Receitas */}
      {showNormasModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl max-w-2xl w-full p-6 space-y-5 relative max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => setShowNormasModal(false)}
              className="absolute top-5 right-5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="flex items-center gap-3 border-b pb-4 border-slate-100 dark:border-slate-800">
              <div className="p-3 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 rounded-2xl">
                <BookOpen className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                  Diretrizes de Governança & Normas de Receitas
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Sistema de Gestão Financeira — ADBRAS PARAÍBA
                </p>
              </div>
            </div>

            <div className="space-y-3.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              <div className="p-3 bg-indigo-50/80 dark:bg-indigo-950/40 rounded-xl border border-indigo-100 dark:border-indigo-900/30">
                <p className="font-bold text-indigo-900 dark:text-indigo-200">1. Single Source of Truth (SSOT) e Integridade</p>
                <p className="text-[11px] mt-0.5">Todas as arrecadações da congregação (dízimos, ofertas, doações, campanhas e ofertas alçadas) devem ser registradas exclusivamente neste módulo para garantir a unicidade dos registros e o correto batimento de caixa.</p>
              </div>

              <div className="p-3 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800">
                <p className="font-bold text-slate-900 dark:text-white">2. Pertencimento Financeiro à Igreja Sede</p>
                <p className="text-[11px] mt-0.5">As receitas recebidas em nome das congregações pertencem à pessoa jurídica da {SYSTEM_CONFIG.legalName}. A movimentação é realizada sob responsabilidade fiduciária da tesouraria local.</p>
              </div>

              <div className="p-3 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800">
                <p className="font-bold text-slate-900 dark:text-white">3. Obrigatoriedade de Comprovantes e Anexos</p>
                <p className="text-[11px] mt-0.5">Lançamentos efetuados via PIX, Transferência Bancária, Boleto ou Cartão de Crédito/Débito exigem o upload do comprovante bancário original em formato PDF ou Imagem para fins de conciliação fiscal.</p>
              </div>

              <div className="p-3 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800">
                <p className="font-bold text-slate-900 dark:text-white">4. Rastreabilidade e Auditoria Contínua</p>
                <p className="text-[11px] mt-0.5">Nenhum lançamento pode ser apagado sem gerar registro de estorno. Operações de estorno são registradas no log imutável de auditoria contendo data, horário, IP e usuário responsável.</p>
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                onClick={() => setShowNormasModal(false)}
                className="rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-indigo-700 transition"
              >
                Entendido
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Relatório Oficial de Receitas (Impressão) */}
      {showReportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl max-w-4xl w-full p-6 sm:p-8 space-y-6 relative my-8">
            <button
              onClick={() => setShowReportModal(false)}
              className="absolute top-5 right-5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition print:hidden"
            >
              <X className="h-5 w-5" />
            </button>

            {/* Conteúdo do Relatório Oficial de Receitas A4 ERP */}
            <div id="printable-receitas-sheet" className="p-2 sm:p-4 bg-white rounded-2xl border border-slate-200 dark:border-slate-800 space-y-6 text-slate-800 dark:text-slate-200 print:p-0 print:border-none">
              <ReceitasReport
                items={receitasAtivas.map((r) => ({
                  id: r.id,
                  data: new Date(r.data + 'T12:00:00').toLocaleDateString('pt-BR'),
                  categoria: r.categoria,
                  descricao: r.descricao,
                  formaPagamento: r.formaPagamento,
                  valor: r.valor,
                  contribuinte: r.dizimistaNome,
                }))}
                filialName={currentFilial.name}
                filialCityState={`${currentFilial.city || 'João Pessoa'} - PB`}
                periodo={competenciaAtual}
                tesoureiroLocal={currentFilial.tesoureiroLocal}
                dirigenteLocal={currentFilial.dirigenteLocal}
              />
            </div>

            {/* Botões do Modal */}
            <div className="flex items-center justify-end gap-3 pt-3 print:hidden border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowReportModal(false)}
                className="rounded-xl border border-slate-200 dark:border-slate-800 px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
              >
                Fechar
              </button>
              <button
                type="button"
                onClick={() => PrintService.printElement('printable-receitas-sheet', 'Relatório Oficial de Receitas - AD Brás Paraíba')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2 text-xs font-bold text-white hover:bg-emerald-700 transition shadow-md shadow-emerald-600/10 cursor-pointer"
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
            alert('Retificação de custódia confirmada e registrada na trilha de auditoria.');
          }}
        />
      )}
    </div>
  );
}
