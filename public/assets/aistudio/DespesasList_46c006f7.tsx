import React, { useState } from 'react';
import { Despesa, User, Filial } from '../types';
import { listFiliais } from '../mockData';
import { Plus, Search, FileText, Calendar, Tag, UserCheck, Trash2, CheckCircle, UploadCloud, Info, DollarSign, Check, X, ShieldAlert, Loader2, Printer, Building, TrendingDown, ShieldCheck, Layers } from 'lucide-react';
import { databaseService, safeStorage } from '../lib/databaseService';
import { obterCongregacoesAtivas, carregarFiliaisSanitizadas } from '../lib/consolidacaoEngine';
import { SYSTEM_CONFIG } from '../config/institucional';
import { DespesasReport } from '../reports/modules/DespesasReport';
import { PrintService } from '../services/PrintService';

interface DespesasListProps {
  despesas: Despesa[];
  onAddDespesa: (despesa: Omit<Despesa, 'id' | 'criadoEm' | 'criadoPor'>) => Promise<any> | void;
  currentUser: User;
  currentFilial: Filial;
  onApproveDespesa?: (id: string, action: 'Aprovado' | 'Rejeitado', motivo?: string) => void;
  portalMode?: 'admin' | 'filial';
  filiais?: Filial[];
}

// Pre-defined default categories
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

export default function DespesasList({ despesas, onAddDespesa, currentUser, currentFilial, onApproveDespesa, portalMode, filiais }: DespesasListProps) {
  const [showAddForm, setShowAddForm] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedCostCenter, setSelectedCostCenter] = useState<string>('all');
  const [selectedFilial, setSelectedFilial] = useState<string>('all');

  // Custom categories list that user can add to
  const [categoriesList, setCategoriesList] = useState<string[]>(defaultCategories);
  const [newCategoryInput, setNewCategoryInput] = useState('');
  const [showNewCategoryForm, setShowNewCategoryForm] = useState(false);
  const [rejectionReasons, setRejectionReasons] = useState<{ [id: string]: string }>({});
  const [cancelModalDespesa, setCancelModalDespesa] = useState<Despesa | null>(null);
  const [motivoCancelamentoInput, setMotivoCancelamentoInput] = useState('');

  // Form inputs
  const [formData, setFormData] = useState({
    data: new Date().toISOString().split('T')[0],
    filialId: currentUser.role === 'ADMIN' ? 'SEDE' : currentFilial.id,
    categoria: defaultCategories[0],
    subcategoria: '',
    centroCusto: 'Operacional' as 'Operacional' | 'Social' | 'Manutenção' | 'Administrativo' | 'Eventos' | 'Construção',
    descricao: '',
    fornecedor: '',
    valor: '',
    responsavel: currentUser.name,
    observacoes: '',
  });

  // Hybrid Comprovante State (HML-C-002)
  const [comprovanteOpcao, setComprovanteOpcao] = useState<'DIGITAL' | 'FISICO_ENVELOPE' | 'NENHUM'>('DIGITAL');
  const [attachModalDespesa, setAttachModalDespesa] = useState<Despesa | null>(null);
  const [devolucaoModalDespesa, setDevolucaoModalDespesa] = useState<Despesa | null>(null);
  const [motivoDevolucaoInput, setMotivoDevolucaoInput] = useState('');
  const [destinoDevolucao, setDestinoDevolucao] = useState<'AUSENTE' | 'DIGITAL' | 'FISICO'>('AUSENTE');

  // Storage Upload state
  const [uploadedFile, setUploadedFile] = useState<{ name: string; url: string; path?: string } | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isPatrimonioCheck, setIsPatrimonioCheck] = useState(false);

  const isEligibleForPatrimonio = formData.categoria === 'Equipamentos' || formData.categoria === 'Obras';

  const canFilterFiliais = 
    (currentUser.role === 'ADMIN' || currentUser.role === 'PASTOR' || currentUser.role === 'TESOUREIRO') && currentUser.filialId === 'SEDE';

  // Filter despesas
  const filteredDespesas = despesas.filter(d => {
    const matchesSearch = d.descricao.toLowerCase().includes(searchTerm.toLowerCase()) || 
                          d.fornecedor.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          d.categoria.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesCategory = selectedCategory === 'all' || d.categoria === selectedCategory;
    const matchesCostCenter = selectedCostCenter === 'all' || d.centroCusto === selectedCostCenter;
    
    let matchesFilial = false;
    if (canFilterFiliais) {
      matchesFilial = selectedFilial === 'all' || d.filialId === selectedFilial;
    } else {
      matchesFilial = d.filialId === currentFilial.id;
    }

    return matchesSearch && matchesCategory && matchesCostCenter && matchesFilial;
  }).sort((a, b) => new Date(b.data).getTime() - new Date(a.data).getTime());



  // Add Custom Category
  const handleAddCategory = () => {
    if (!newCategoryInput.trim()) return;
    if (categoriesList.includes(newCategoryInput.trim())) {
      alert('Essa categoria já existe.');
      return;
    }
    setCategoriesList([...categoriesList, newCategoryInput.trim()]);
    setFormData({ ...formData, categoria: newCategoryInput.trim() });
    setNewCategoryInput('');
    setShowNewCategoryForm(false);
  };

  // Handle Form Submit
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.descricao || !formData.valor || Number(formData.valor) <= 0 || !formData.fornecedor) {
      alert('Por favor preencha todos os campos obrigatórios.');
      return;
    }

    let finalTipo: 'DIGITAL' | 'FISICO_ENVELOPE' | 'NENHUM' = 'NENHUM';
    let finalEstado: 'AUSENTE' | 'DIGITAL' | 'FISICO' = 'AUSENTE';

    if (comprovanteOpcao === 'DIGITAL') {
      if (uploadedFile?.url || (uploadedFile as any)?.path) {
        finalTipo = 'DIGITAL';
        finalEstado = 'DIGITAL';
      } else {
        finalTipo = 'DIGITAL';
        finalEstado = 'AUSENTE';
      }
    } else if (comprovanteOpcao === 'FISICO_ENVELOPE') {
      finalTipo = 'FISICO_ENVELOPE';
      finalEstado = 'FISICO';
    } else {
      finalTipo = 'NENHUM';
      finalEstado = 'AUSENTE';
    }

    const createdDespesa = await onAddDespesa({
      data: formData.data,
      filialId: formData.filialId,
      categoria: formData.categoria,
      subcategoria: formData.subcategoria,
      centroCusto: formData.centroCusto,
      descricao: formData.descricao,
      fornecedor: formData.fornecedor,
      valor: Number(formData.valor),
      comprovanteNome: uploadedFile?.name,
      comprovanteUrl: uploadedFile?.url,
      comprovantePath: (uploadedFile as any)?.path,
      comprovanteTipo: finalTipo,
      comprovanteEstado: finalEstado,
      responsavel: formData.responsavel,
      observacoes: formData.observacoes,
    });

    // Integrated auto-creation of Patrimonio asset
    if (isEligibleForPatrimonio && isPatrimonioCheck) {
      databaseService.addPatrimonio({
        descricao: formData.descricao,
        categoria: formData.categoria === 'Equipamentos' ? 'Equipamentos' : 'Construções',
        filialId: formData.filialId,
        departamento: 'Altar / Templo',
        dataAquisicao: formData.data,
        valorAquisicao: Number(formData.valor),
        situacao: 'Ativo',
        observacoes: `Patrimônio cadastrado automaticamente a partir de despesa. Credor: ${formData.fornecedor}.`,
        despesaId: createdDespesa?.id,
        fornecedor: formData.fornecedor,
        comprovanteUrl: uploadedFile?.url,
        comprovanteNome: uploadedFile?.name,
        comprovantePath: (uploadedFile as any)?.path
      }).then(() => {
        console.log('Patrimônio integrado criado.');
      }).catch(err => {
        console.warn('Erro ao criar patrimônio automático:', err);
      });
    }

    // Reset Form — C2/UX-001 (Estado inequivocamente novo e limpo)
    setFormData({
      data: new Date().toISOString().split('T')[0],
      filialId: currentUser.role === 'ADMIN' ? 'SEDE' : currentFilial.id,
      categoria: categoriesList[0] || defaultCategories[0],
      subcategoria: '',
      centroCusto: 'Operacional',
      descricao: '',
      fornecedor: '',
      valor: '',
      responsavel: currentUser.name,
      observacoes: '',
    });
    setUploadedFile(null);
    setComprovanteOpcao('DIGITAL');
    setIsPatrimonioCheck(false);
    setShowAddForm(false);
  };

  // Drag and Drop files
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
      console.error('Erro ao processar anexo de despesa:', err);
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

  const [showGuidelineModal, setShowGuidelineModal] = useState(false);
  const [showPrintModal, setShowPrintModal] = useState(false);

  const effectivePortalMode = portalMode || (currentUser.role === 'ADMIN' && currentFilial.id === 'SEDE' ? 'admin' : 'filial');

  // KPI Calculations
  const despesasAtivas = filteredDespesas.filter(d => !d.cancelado && d.status !== 'Cancelada' && d.status !== 'Estornada' && (d.statusContabil !== 'RETIFICADO' || d.subcategoria === 'Ajuste de Retificação') && d.statusContabil !== 'ESTORNO_COMPENSATORIO');
  const totalDespesasAtivas = despesasAtivas.reduce((sum, d) => sum + d.valor, 0);
  const qtdDespesasAtivas = despesasAtivas.length;
  const despesasCriticas = despesasAtivas.filter(d => d.categoria === 'Obras' || d.categoria === 'Equipamentos' || d.valor >= 1000);
  const competenciaAtual = new Date().toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }).replace(/^\w/, c => c.toUpperCase());
  const ultimaDespesaData = despesasAtivas.length > 0 ? new Date(despesasAtivas[0].data + 'T12:00:00').toLocaleDateString('pt-BR') : 'Nenhum lançamento';

  return (
    <div className="space-y-6" id="despesas-module-container">
      {/* Module Title */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <TrendingDown className="h-5.5 w-5.5 text-rose-500" />
            {effectivePortalMode === 'filial' ? 'Despesas Operacionais da Congregação' : 'Controle de Despesas e Saídas'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {effectivePortalMode === 'filial' 
              ? 'Registro e acompanhamento das despesas realizadas pela congregação sob responsabilidade da Igreja Sede.'
              : 'Gestão dos pagamentos operacionais, compras, insumos e manutenção física do templo.'
            }
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowGuidelineModal(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 text-xs font-bold px-3 py-2.5 transition border border-slate-200 dark:border-slate-700 cursor-pointer"
            title="Manual Financeiro"
          >
            <Info className="h-4 w-4 text-slate-500 dark:text-slate-400" />
            <span className="hidden sm:inline">📘 Normas da Tesouraria</span>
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
            <button
              id="btn-add-despesa-toggle"
              onClick={() => setShowAddForm(!showAddForm)}
              className="inline-flex items-center gap-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs px-4 py-2.5 shadow-lg shadow-red-600/15 transition cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              {showAddForm ? 'Fechar Formulário' : '➕ Nova Despesa'}
            </button>
          )}
        </div>
      </div>

      {/* Card Institucional de Responsabilidade (Portal da Filial) */}
      {effectivePortalMode === 'filial' && (
        <div className="bg-gradient-to-r from-red-950 via-slate-900 to-red-950 text-white p-5 rounded-2xl shadow-md border border-red-800/40 flex flex-col lg:flex-row lg:items-center justify-between gap-4" id="card-institucional-responsabilidade-despesas">
          <div className="space-y-2.5 w-full">
            <div className="flex items-center gap-2 text-red-300 text-[10px] font-extrabold uppercase tracking-wider">
              <ShieldAlert className="h-4 w-4 text-red-400" />
              <span>Responsabilidade Institucional</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-xs">
              <div className="bg-white/5 p-2.5 rounded-xl border border-white/10 space-y-0.5">
                <span className="text-[10px] text-red-200/80 font-bold uppercase tracking-wider block mb-0.5">🏛 Proprietário</span>
                <p className="font-extrabold text-white text-[11px] leading-tight">{SYSTEM_CONFIG.legalNameLine1}</p>
                <p className="font-semibold text-red-200 text-[10px] leading-tight">{SYSTEM_CONFIG.legalNameLine2}</p>
              </div>
              <div className="bg-white/5 p-2.5 rounded-xl border border-white/10">
                <span className="text-[10px] text-red-200/80 font-bold uppercase tracking-wider block mb-0.5">📍 Congregação</span>
                <p className="font-extrabold text-white text-[11px]">AD Brás PB — {(currentFilial?.name || '').startsWith('Congregação') ? currentFilial?.name : `Congregação ${currentFilial?.name || ''}`}</p>
              </div>
              <div className="bg-white/5 p-2.5 rounded-xl border border-white/10">
                <span className="text-[10px] text-red-200/80 font-bold uppercase tracking-wider block mb-0.5">👤 Gestores Locais</span>
                <p className="font-extrabold text-white text-[11px]">Tesoureiro: {currentFilial.tesoureiroLocal || 'Tesoureiro da Congregação'}</p>
                <span className="text-[10px] text-red-300 font-semibold block">Dirigente: {currentFilial.dirigenteLocal || 'Dirigente da Congregação'}</span>
              </div>
              <div className="bg-white/5 p-2.5 rounded-xl border border-white/10 flex flex-col justify-between">
                <span className="text-[10px] text-red-200/80 font-bold uppercase tracking-wider block mb-0.5">📅 Competência / Status</span>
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

      {/* Superior KPI Dashboard (4 Standard Indicators) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4" id="dashboard-despesas-kpis">
        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-3.5">
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400">
            <DollarSign className="h-5 w-5" />
          </div>
          <div>
            <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">Despesas do Mês</span>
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
            <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">Lançamentos</span>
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
            <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">Despesas Críticas / Obras</span>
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
            <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">Situação Financeira</span>
            <p className="text-xs font-black text-emerald-600 dark:text-emerald-400 mt-1">
              🟢 Dentro do Orçamento
            </p>
            <span className="text-[9.5px] font-semibold text-slate-500">Indicador Institucional</span>
          </div>
        </div>
      </div>

      {/* Modal Opcional de Diretrizes Institucionais (Consulta Sob Demanda) */}
      {showGuidelineModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2 text-amber-800 dark:text-amber-400 font-bold text-sm">
                <Info className="h-5 w-5 shrink-0 text-amber-600" />
                <span>Diretriz de Governança Financeira</span>
              </div>
              <button
                type="button"
                onClick={() => setShowGuidelineModal(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-lg font-bold cursor-pointer"
              >
                ×
              </button>
            </div>
            
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              A autorização administrativa da despesa é competência da autoridade eclesiástica responsável (Dirigente Local ou Presidência, conforme o nível administrativo). O ERP Financeiro AD Brás Paraíba registra a execução financeira da despesa já autorizada, preservando sua rastreabilidade, integridade e auditabilidade, não constituindo sistema eletrônico de autorização de gastos.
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

      {/* Add New Expense Form */}
      {showAddForm && (
        <form onSubmit={handleSubmit} className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-red-100 dark:border-red-950/40 shadow-md space-y-4 animate-slide-up" id="form-add-despesa">
          <div className="border-b pb-3 border-slate-100 dark:border-slate-800 flex justify-between items-center">
            <div>
              <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm">Registrar Nova Despesa</h3>
              <p className="text-[11px] text-slate-400">Obrigatório anexar comprovante fiscal ou recibo.</p>
            </div>
            
            <button
              type="button"
              id="btn-toggle-custom-category"
              onClick={() => setShowNewCategoryForm(!showNewCategoryForm)}
              className="text-xs font-semibold text-red-600 dark:text-red-400 underline"
            >
              + Nova Categoria Personalizada
            </button>
          </div>

          {/* Quick Create Custom Category inline */}
          {showNewCategoryForm && (
            <div className="p-3.5 rounded-xl bg-red-50/40 dark:bg-red-950/10 border border-red-200 dark:border-red-900/30 flex items-center gap-2">
              <input
                id="custom-category-input"
                type="text"
                placeholder="Ex: Custas Judiciais"
                value={newCategoryInput}
                onChange={(e) => setNewCategoryInput(e.target.value)}
                className="flex-1 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2 text-slate-800 dark:text-slate-100 focus:outline-none"
              />
              <button
                type="button"
                id="btn-confirm-custom-category"
                onClick={handleAddCategory}
                className="bg-red-600 text-white text-xs font-bold px-3 py-2 rounded-lg"
              >
                Criar
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Date */}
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

            {/* Filial */}
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Congregação *</label>
              {currentUser.role === 'ADMIN' ? (
                <select
                  id="form-desp-filial"
                  value={formData.filialId}
                  onChange={(e) => setFormData({ ...formData, filialId: e.target.value })}
                  className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500"
                >
                  <option value="SEDE">Igreja Sede - Central</option>
                  {obterCongregacoesAtivas(listFiliais).map(f => (
                    <option key={f.id} value={f.id}>{f.name}</option>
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

            {/* Category */}
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Categoria *</label>
              <select
                id="form-desp-categoria"
                value={formData.categoria}
                onChange={(e) => setFormData({ ...formData, categoria: e.target.value })}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500"
              >
                {categoriesList.map(cat => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Subcategory */}
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Subcategoria (Especificação)</label>
              <input
                id="form-desp-subcategoria"
                type="text"
                placeholder="Ex: Conta de luz vencimento dia 10"
                value={formData.subcategoria}
                onChange={(e) => setFormData({ ...formData, subcategoria: e.target.value })}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500"
              />
            </div>

            {/* Center of Cost */}
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Centro de Custo *</label>
              <select
                id="form-desp-centro"
                value={formData.centroCusto}
                onChange={(e) => setFormData({ ...formData, centroCusto: e.target.value as any })}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500"
              >
                <option value="Operacional">Operacional</option>
                <option value="Social">Social / Beneficente</option>
                <option value="Manutenção">Manutenção</option>
                <option value="Administrativo">Administrativo</option>
                <option value="Eventos">Eventos</option>
                <option value="Construção">Obras / Construção</option>
              </select>
            </div>

            {/* Vendor */}
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Fornecedor / Credor *</label>
              <input
                id="form-desp-fornecedor"
                type="text"
                required
                placeholder="Ex: Companhia de Energia Enel S/A"
                value={formData.fornecedor}
                onChange={(e) => setFormData({ ...formData, fornecedor: e.target.value })}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Value */}
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Valor Pago (R$) *</label>
              <input
                id="form-desp-valor"
                type="number"
                step="0.01"
                required
                placeholder="R$ 0,00"
                value={formData.valor}
                onChange={(e) => setFormData({ ...formData, valor: e.target.value })}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500"
              />
            </div>

            {/* Responsible */}
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Responsável pelo Lançamento *</label>
              <input
                id="form-desp-responsavel"
                type="text"
                required
                value={formData.responsavel}
                onChange={(e) => setFormData({ ...formData, responsavel: e.target.value })}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500"
              />
            </div>

            {/* Integration with Patrimonio */}
            {isEligibleForPatrimonio ? (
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
                    <p className="text-[11px] font-bold text-slate-800 dark:text-slate-200">
                      Vincular ao Patrimônio
                    </p>
                    <p className="text-[9px] text-indigo-600 dark:text-indigo-400 font-bold mt-0.5">
                      Cadastrar como Bem Patrimonial (MVP)
                    </p>
                  </div>
                </label>
              </div>
            ) : null}
          </div>

          {/* Description */}
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">O que foi pago? *</label>
            <input
              id="form-desp-descricao"
              type="text"
              required
              placeholder="Ex: Compra de materiais de som, cabos XLR e tomadas para reforma física"
              value={formData.descricao}
              onChange={(e) => setFormData({ ...formData, descricao: e.target.value })}
              className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500"
            />
          </div>

          {/* Notes and Drag and drop zone */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Observações Extras</label>
              <textarea
                id="form-desp-obs"
                rows={3}
                placeholder="Indique centro de custo ou informações adicionais..."
                value={formData.observacoes}
                onChange={(e) => setFormData({ ...formData, observacoes: e.target.value })}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500 resize-none"
              />
            </div>

            {/* Hybrid Comprovante Selector Box */}
            <div className="space-y-2">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Modalidade do Comprovante *</label>
              
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setComprovanteOpcao('DIGITAL')}
                  className={`p-2.5 rounded-xl border text-center transition flex flex-col items-center gap-1 cursor-pointer ${
                    comprovanteOpcao === 'DIGITAL'
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500 text-emerald-700 dark:text-emerald-300 ring-2 ring-emerald-400/30 font-bold'
                      : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium'
                  }`}
                >
                  <span className="text-xs">🟢 Digital</span>
                  <span className="text-[9px] opacity-75">Upload Foto/PDF</span>
                </button>

                <button
                  type="button"
                  onClick={() => setComprovanteOpcao('FISICO_ENVELOPE')}
                  className={`p-2.5 rounded-xl border text-center transition flex flex-col items-center gap-1 cursor-pointer ${
                    comprovanteOpcao === 'FISICO_ENVELOPE'
                      ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-500 text-amber-700 dark:text-amber-300 ring-2 ring-amber-400/30 font-bold'
                      : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium'
                  }`}
                >
                  <span className="text-xs">🟡 Físico</span>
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
                      ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-500 text-rose-700 dark:text-rose-300 ring-2 ring-rose-400/30 font-bold'
                      : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium'
                  }`}
                >
                  <span className="text-xs">🔴 Sem Comprovante</span>
                  <span className="text-[9px] opacity-75">Lançar Ausente</span>
                </button>
              </div>

              {comprovanteOpcao === 'DIGITAL' && (
                <div
                  id="comprovante-despesas-drag-drop"
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                  className={`border-2 border-dashed rounded-xl p-4 flex flex-col items-center justify-center text-center cursor-pointer transition-colors h-20 ${
                    isDragging 
                      ? 'border-emerald-500 bg-emerald-50/10' 
                      : uploadedFile 
                      ? 'border-emerald-500/50 bg-emerald-50/10' 
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-400'
                  }`}
                >
                  <input
                    type="file"
                    id="desp-file-input"
                    className="hidden"
                    onChange={handleFileSelect}
                    accept=".pdf,.png,.jpg,.jpeg"
                  />
                  <label htmlFor="desp-file-input" className="cursor-pointer w-full h-full flex flex-col items-center justify-center">
                    {isUploading ? (
                      <div className="flex flex-col items-center gap-1 text-emerald-600 dark:text-emerald-400">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <p className="text-[10px] font-bold">Enviando para nuvem...</p>
                      </div>
                    ) : uploadedFile ? (
                      <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
                        <CheckCircle className="h-4 w-4" />
                        <p className="text-[10.5px] font-bold truncate max-w-[220px]">{uploadedFile.name}</p>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center gap-0.5">
                        <UploadCloud className="h-4 w-4 text-slate-400" />
                        <p className="text-[10.5px] font-bold text-slate-600 dark:text-slate-300">Selecione ou arraste a nota / foto</p>
                        <p className="text-[8.5px] text-slate-400">PDF, PNG ou JPG (até 5MB)</p>
                      </div>
                    )}
                  </label>
                </div>
              )}

              {comprovanteOpcao === 'FISICO_ENVELOPE' && (
                <div className="p-3 bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40 rounded-xl text-[10.5px] text-amber-800 dark:text-amber-300 flex items-center gap-2">
                  <span>📁</span>
                  <span>Documento físico será guardado em envelope e entregue pessoalmente à Tesouraria Sede no fechamento.</span>
                </div>
              )}

              {comprovanteOpcao === 'NENHUM' && (
                <div className="p-3 bg-rose-50/60 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900/40 rounded-xl text-[10.5px] text-rose-800 dark:text-rose-300 flex items-center gap-2">
                  <span>⚠️</span>
                  <span>O lançamento é livre durante o mês, mas a prestação só poderá ser fechada após anexar o comprovante.</span>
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
              className="rounded-xl border border-slate-200 dark:border-slate-800 px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              id="form-desp-submit"
              className="rounded-xl bg-red-600 px-5 py-2 text-xs font-bold text-white hover:bg-red-700 transition shadow-md shadow-red-600/10"
            >
              Registrar Despesa
            </button>
          </div>
        </form>
      )}

      {/* Filters Panel */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl shadow-sm space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3.5">
          {/* Keyword Search */}
          <div className="relative">
            <Search className="absolute left-3 top-3 h-4.5 w-4.5 text-slate-400" />
            <input
              id="search-despesas"
              type="text"
              placeholder="Pesquisar por fornecedor ou descrição..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent pl-9.5 pr-3 py-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500"
            />
          </div>

          {/* Category Filter */}
          <div>
            <select
              id="filter-desp-category"
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500"
            >
              <option value="all">Todas Categorias</option>
              {categoriesList.map(cat => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          </div>

          {/* Cost Center Filter */}
          <div>
            <select
              id="filter-desp-cost-center"
              value={selectedCostCenter}
              onChange={(e) => setSelectedCostCenter(e.target.value)}
              className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500"
            >
              <option value="all">Todos Centros de Custo</option>
              <option value="Operacional">Operacional</option>
              <option value="Social">Social / Beneficente</option>
              <option value="Manutenção">Manutenção</option>
              <option value="Administrativo">Administrativo</option>
              <option value="Eventos">Eventos</option>
              <option value="Construção">Obras / Construção</option>
            </select>
          </div>

          {/* Filial Selector or Unit Badge */}
          {canFilterFiliais ? (
            <div>
              <select
                id="filter-desp-filial"
                value={selectedFilial}
                onChange={(e) => setSelectedFilial(e.target.value)}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-500"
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
      </div>

      {/* Expenses List Table */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse" id="despesas-table">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-950 text-slate-500 dark:text-slate-400 text-[10px] font-bold uppercase tracking-wider border-b border-slate-200 dark:border-slate-800">
                <th className="p-4">Data de Pagamento</th>
                {effectivePortalMode !== 'filial' && <th className="p-4">Congregação</th>}
                <th className="p-4">Categoria</th>
                <th className="p-4">Centro de Custo</th>
                <th className="p-4">Fornecedor / Credor</th>
                <th className="p-4">Descrição</th>
                <th className="p-4">Responsável</th>
                <th className="p-4 text-center">Nota/Recibo</th>
                <th className="p-4 text-center">Status</th>
                <th className="p-4 text-right">Valor Pago</th>
                <th className="p-4 text-center">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {filteredDespesas.length > 0 ? (
                filteredDespesas.map((d) => {
                  const filName = listFiliais.find(f => f.id === d.filialId)?.name || d.filialId;
                  const isCanceled = d.cancelado === true || d.status === 'Cancelada' || d.status === 'Estornada';

                  return (
                    <tr key={d.id} className={`transition-colors ${
                      isCanceled 
                        ? 'bg-red-500/5 hover:bg-red-500/10 line-through text-slate-400 dark:text-slate-500' 
                        : 'hover:bg-slate-50/50 dark:hover:bg-slate-800/25'
                    }`}>
                      <td className="p-4 font-medium">
                        <div className="flex items-center gap-1.5 whitespace-nowrap text-slate-800 dark:text-slate-200 font-semibold">
                          <Calendar className="h-3.5 w-3.5 text-slate-400" />
                          {new Date(d.data + 'T12:00:00').toLocaleDateString('pt-BR')}
                        </div>
                      </td>

                      {effectivePortalMode !== 'filial' && (
                        <td className="p-4">
                          <div>
                            <p className={`font-semibold max-w-[130px] truncate ${isCanceled ? 'text-slate-500' : 'text-slate-800 dark:text-slate-200'}`}>{filName}</p>
                            <span className="text-[10px] text-slate-400">{d.filialId}</span>
                          </div>
                        </td>
                      )}

                      <td className="p-4">
                        <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                          isCanceled 
                            ? 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                            : 'bg-rose-100 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300 border border-rose-200 dark:border-rose-900/30'
                        }`}>
                          {isCanceled ? 'ESTORNADO' : d.categoria}
                        </span>
                      </td>

                      <td className="p-4">
                        <span className="text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wide">
                          {d.centroCusto}
                        </span>
                      </td>

                      <td className="p-4">
                        <div className="font-extrabold text-slate-900 dark:text-slate-100">
                          {d.fornecedor}
                        </div>
                      </td>

                      <td className="p-4 max-w-xs">
                        <div>
                          <p className={`font-medium ${isCanceled ? 'text-slate-500 line-through' : 'text-slate-800 dark:text-slate-200'}`}>{d.descricao}</p>
                          {d.subcategoria && <span className="text-[10px] bg-slate-50 dark:bg-slate-950/40 px-1.5 py-0.5 rounded text-slate-400 italic mt-0.5 inline-block">{d.subcategoria}</span>}
                          {isCanceled && d.canceladoPor && (
                            <p className="text-[9px] text-red-500 dark:text-red-400 font-semibold mt-0.5">
                              Estornado por: {d.canceladoPor} {d.canceladoEm && `em ${new Date(d.canceladoEm).toLocaleDateString()}`}
                            </p>
                          )}
                        </div>
                      </td>

                      <td className="p-4 text-slate-600 dark:text-slate-400">
                        <div className="inline-flex items-center gap-1 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-lg text-[10.5px] font-bold text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                          👤 {d.responsavel || 'Tesoureira Local'}
                        </div>
                      </td>

                      <td className="p-4 text-center">
                        {(() => {
                          const isFisico = d.comprovanteEstado === 'FISICO' || d.comprovanteTipo === 'FISICO_ENVELOPE';
                          const isValidado = d.comprovanteEstado === 'VALIDADO';
                          const isEmConferencia = d.comprovanteEstado === 'EM_CONFERENCIA';
                          const hasAttachment = Boolean(d.comprovanteUrl || d.comprovantePath);
                          const estado = isValidado ? 'VALIDADO' : isEmConferencia ? 'EM_CONFERENCIA' : isFisico ? 'FISICO' : hasAttachment ? 'DIGITAL' : 'AUSENTE';

                          if (estado === 'VALIDADO') {
                            return (
                              <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10.5px] font-extrabold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
                                <span>✔ Validado</span>
                              </div>
                            );
                          }

                          if (estado === 'EM_CONFERENCIA') {
                            return (
                              <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10.5px] font-extrabold bg-sky-100 dark:bg-sky-950/60 text-sky-800 dark:text-sky-300 border border-sky-300 dark:border-sky-800">
                                <span>🔵 Em Conferência</span>
                              </div>
                            );
                          }

                          if (estado === 'FISICO') {
                            return (
                              <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10.5px] font-bold bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800" title="Comprovante físico em envelope">
                                <span>🟡 Físico (Envelope)</span>
                              </div>
                            );
                          }

                          if (estado === 'DIGITAL') {
                            return (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const target = d.comprovantePath || d.comprovanteUrl;
                                    if (target) {
                                      try {
                                        const signed = await databaseService.getSignedComprovanteUrl(target);
                                        if (signed) window.open(signed, '_blank');
                                      } catch (e) {
                                        console.error('Erro ao abrir comprovante da despesa:', e);
                                      }
                                    }
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10.5px] font-bold bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition cursor-pointer"
                                  title={d.comprovanteNome || 'Visualizar comprovante digital'}
                                >
                                  <FileText className="h-3 w-3 shrink-0" />
                                  <span className="truncate max-w-[90px]">🟢 Digital</span>
                                </button>
                              </div>
                            );
                          }

                          // Estado AUSENTE
                          return (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setAttachModalDespesa(d)}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-black bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-800 hover:bg-rose-200 transition cursor-pointer"
                                title="Comprovante ausente. Clique para anexar foto/PDF ou marcar como físico"
                              >
                                <span>🔴 Ausente</span>
                                <Plus className="h-3 w-3" />
                                <span>Anexar Comprovante</span>
                              </button>
                            </div>
                          );
                        })()}
                      </td>

                      <td className="p-4 text-center">
                        <div className="flex flex-col items-center gap-1">
                          <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-extrabold ${
                            isCanceled
                              ? 'bg-rose-100 dark:bg-rose-950/45 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900/30'
                              : 'bg-emerald-100 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900/30'
                          }`}>
                            {isCanceled ? '🔴 Estornado' : '🟢 Pago'}
                          </span>
                        </div>
                      </td>

                      <td className="p-4 text-right font-black text-rose-600 dark:text-rose-400 whitespace-nowrap text-sm">
                        - {formatCurrency(d.valor)}
                      </td>

                      <td className="p-4 text-center">
                        <div className="flex items-center justify-center gap-1">
                          {/* Sede / Admin Devolução Action */}
                          {(currentUser.role === 'ADMIN' || (currentUser.filialId === 'SEDE' && (currentUser.role === 'TESOUREIRO' || currentUser.role === 'PASTOR'))) && !isCanceled && (
                            <button
                              type="button"
                              onClick={() => setDevolucaoModalDespesa(d)}
                              className="p-1 text-slate-400 hover:text-amber-600 dark:hover:text-amber-400 hover:bg-amber-500/10 rounded-lg transition cursor-pointer"
                              title="Conferir / Devolver Comprovante"
                            >
                              <ShieldAlert className="h-3.5 w-3.5" />
                            </button>
                          )}

                          {isCanceled ? (
                            <span className="text-[9px] font-extrabold text-slate-400 uppercase tracking-wider">
                              Cancelado
                            </span>
                          ) : (currentUser.role === 'ADMIN' || currentUser.role === 'PASTOR' || currentUser.role === 'TESOUREIRO') ? (
                            <button
                              onClick={() => setCancelModalDespesa(d)}
                              className="p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-500/10 rounded-lg transition cursor-pointer"
                              title="Cancelar despesa"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          ) : (
                            <span className="text-[10px] text-slate-400 italic">Restrito</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={11} className="p-8 text-center text-slate-500">
                    Nenhum lançamento de despesa encontrado com os filtros selecionados.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Resumo Financeiro Footer Bar */}
        <div className="p-4 bg-slate-50 dark:bg-slate-950/60 border-t border-slate-200 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <span className="font-extrabold text-slate-800 dark:text-slate-200 uppercase text-[10px] tracking-wider">Resumo Financeiro:</span>
          </div>
          <div className="flex flex-wrap items-center gap-3 md:gap-4 text-xs">
            <span>Despesas registradas: <strong className="text-slate-900 dark:text-white font-extrabold">{qtdDespesasAtivas}</strong></span>
            <span className="text-slate-300 dark:text-slate-700">•</span>
            <span>Total pago: <strong className="text-rose-600 dark:text-rose-400 font-extrabold">{formatCurrency(totalDespesasAtivas)}</strong></span>
            <span className="text-slate-300 dark:text-slate-700">•</span>
            <span>Último registro: <strong className="text-indigo-600 dark:text-indigo-400 font-extrabold">{ultimaDespesaData}</strong></span>
            <span className="text-slate-300 dark:text-slate-700">•</span>
            <div className="inline-flex items-center gap-1.5">
              <span className="text-slate-500 font-semibold text-[11px]">Situação Comprovantes:</span>
              {(() => {
                const qtdAusentes = despesasAtivas.filter(d => (d.comprovanteEstado === 'AUSENTE' || (!d.comprovanteEstado && !d.comprovanteUrl && d.comprovanteTipo !== 'FISICO_ENVELOPE'))).length;
                if (qtdAusentes > 0) {
                  return (
                    <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300 font-extrabold text-[10.5px]">
                      🟡 {qtdAusentes} pendente(s) de comprovante
                    </span>
                  );
                }
                return (
                  <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 font-extrabold text-[10.5px]">
                    🟢 100% Comprovadas para Fechamento
                  </span>
                );
              })()}
            </div>
          </div>
        </div>
      </div>

      {/* Modal Rápido para Anexar Comprovante / Definir Físico (HML-C-002) */}
      {attachModalDespesa && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <span className="text-lg">📎</span>
                <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">Regularizar Comprovante</h3>
              </div>
              <button
                type="button"
                onClick={() => setAttachModalDespesa(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-lg font-bold"
              >
                ×
              </button>
            </div>

            <div className="p-3 bg-slate-50 dark:bg-slate-950 rounded-xl text-xs space-y-1">
              <p className="font-bold text-slate-800 dark:text-slate-200">{attachModalDespesa.descricao}</p>
              <p className="text-slate-500">Fornecedor: <strong>{attachModalDespesa.fornecedor}</strong></p>
              <p className="text-rose-600 font-extrabold">Valor: {formatCurrency(attachModalDespesa.valor)}</p>
            </div>

            <div className="space-y-3">
              <p className="text-xs font-bold text-slate-600 dark:text-slate-400">Escolha como comprovar este lançamento:</p>
              
              {/* Opção 1: Upload Arquivo Digital */}
              <div className="space-y-2">
                <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block">Opção A: Upload de Foto / PDF</label>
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
                        const res = await databaseService.uploadComprovante(file, { filialId: attachModalDespesa.filialId });
                        await databaseService.updateDespesaComprovanteEstado(attachModalDespesa.id, 'DIGITAL', {
                          novoTipo: 'DIGITAL',
                          comprovanteUrl: res.url,
                          comprovantePath: res.path,
                          comprovanteNome: file.name
                        });
                        attachModalDespesa.comprovanteEstado = 'DIGITAL';
                        attachModalDespesa.comprovanteUrl = res.url;
                        attachModalDespesa.comprovanteNome = file.name;
                        attachModalDespesa.comprovanteTipo = 'DIGITAL';
                        attachModalDespesa.motivoDevolucao = undefined;
                        alert('Comprovante digital anexado com sucesso!');
                        setAttachModalDespesa(null);
                      } catch (err: any) {
                        alert(`Erro ao anexar arquivo: ${err.message}`);
                      }
                    }}
                  />
                  <label htmlFor="modal-quick-upload" className="cursor-pointer block text-xs font-bold text-emerald-600 hover:text-emerald-700">
                    🟢 Clique aqui para selecionar Foto ou PDF
                  </label>
                  <p className="text-[9px] text-slate-400 mt-1">Formatos aceitos: PDF, PNG, JPG (até 5MB)</p>
                </div>
              </div>

              {/* Opção 2: Marcar como Comprovante Físico em Envelope */}
              <div className="pt-2 border-t dark:border-slate-800">
                <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block mb-1.5">Opção B: Comprovante Físico em Envelope</label>
                <button
                  type="button"
                  onClick={async () => {
                    await databaseService.updateDespesaComprovanteEstado(attachModalDespesa.id, 'FISICO', {
                      novoTipo: 'FISICO_ENVELOPE'
                    });
                    attachModalDespesa.comprovanteEstado = 'FISICO';
                    attachModalDespesa.comprovanteTipo = 'FISICO_ENVELOPE';
                    attachModalDespesa.motivoDevolucao = undefined;
                    alert('Lançamento classificado como comprovante físico em envelope!');
                    setAttachModalDespesa(null);
                  }}
                  className="w-full py-2.5 px-3 rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 text-xs font-extrabold hover:bg-amber-100 transition cursor-pointer"
                >
                  🟡 Marcar como Físico (Envelope Sede)
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Conferência / Devolução da Sede (HML-C-002) */}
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
                className="text-slate-400 hover:text-slate-600 text-lg font-bold"
              >
                ×
              </button>
            </div>

            <div className="p-3 bg-slate-50 dark:bg-slate-950 rounded-xl text-xs space-y-1">
              <p className="font-bold">{devolucaoModalDespesa.descricao}</p>
              <p className="text-slate-500">Fornecedor: <strong>{devolucaoModalDespesa.fornecedor}</strong> | Valor: <strong>{formatCurrency(devolucaoModalDespesa.valor)}</strong></p>
              <p className="text-slate-400">Estado Atual: <strong>{devolucaoModalDespesa.comprovanteEstado || 'AUSENTE'}</strong></p>
            </div>

            {/* Ações de Transição */}
            <div className="space-y-3">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await databaseService.updateDespesaComprovanteEstado(devolucaoModalDespesa.id, 'VALIDADO');
                    alert('Comprovante validado com sucesso!');
                    setDevolucaoModalDespesa(null);
                    window.location.reload();
                  }}
                  className="flex-1 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 transition"
                >
                  ✔ Validar Comprovante
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    await databaseService.updateDespesaComprovanteEstado(devolucaoModalDespesa.id, 'EM_CONFERENCIA', {
                      motivoDevolucao: 'Colocado em conferência pela equipe de auditoria Sede'
                    });
                    alert('Comprovante colocado em conferência!');
                    setDevolucaoModalDespesa(null);
                    window.location.reload();
                  }}
                  className="flex-1 py-2.5 rounded-xl bg-sky-600 text-white text-xs font-bold hover:bg-sky-700 transition"
                >
                  🔵 Em Conferência
                </button>
              </div>

              <div className="pt-3 border-t dark:border-slate-800 space-y-2">
                <label className="text-[11px] font-bold text-rose-600 dark:text-rose-400 block">Devolver para Correção (com Motivo):</label>
                
                <div className="flex gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setDestinoDevolucao('AUSENTE')}
                    className={`px-2.5 py-1 rounded-lg border text-xs font-bold ${destinoDevolucao === 'AUSENTE' ? 'bg-rose-100 border-rose-500 text-rose-800' : 'border-slate-200'}`}
                  >
                    🔴 Tornar Ausente
                  </button>
                  <button
                    type="button"
                    onClick={() => setDestinoDevolucao('DIGITAL')}
                    className={`px-2.5 py-1 rounded-lg border text-xs font-bold ${destinoDevolucao === 'DIGITAL' ? 'bg-emerald-100 border-emerald-500 text-emerald-800' : 'border-slate-200'}`}
                  >
                    🟢 Solicitar Novo Digital
                  </button>
                  <button
                    type="button"
                    onClick={() => setDestinoDevolucao('FISICO')}
                    className={`px-2.5 py-1 rounded-lg border text-xs font-bold ${destinoDevolucao === 'FISICO' ? 'bg-amber-100 border-amber-500 text-amber-800' : 'border-slate-200'}`}
                  >
                    🟡 Exigir Físico
                  </button>
                </div>

                <textarea
                  rows={2}
                  placeholder="Informe o motivo da devolução (ex: comprovante ilegível, sem data ou valor divergente)..."
                  value={motivoDevolucaoInput}
                  onChange={(e) => setMotivoDevolucaoInput(e.target.value)}
                  className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 p-2 text-slate-800 dark:text-slate-100"
                />

                <button
                  type="button"
                  disabled={!motivoDevolucaoInput || motivoDevolucaoInput.trim().length < 4}
                  onClick={async () => {
                    await databaseService.updateDespesaComprovanteEstado(devolucaoModalDespesa.id, destinoDevolucao, {
                      novoTipo: destinoDevolucao === 'FISICO' ? 'FISICO_ENVELOPE' : destinoDevolucao === 'DIGITAL' ? 'DIGITAL' : 'NENHUM',
                      motivoDevolucao: motivoDevolucaoInput.trim()
                    });
                    alert(`Comprovante devolvido como ${destinoDevolucao} com motivo registrado.`);
                    setDevolucaoModalDespesa(null);
                    setMotivoDevolucaoInput('');
                    window.location.reload();
                  }}
                  className="w-full py-2 rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 transition disabled:opacity-50"
                >
                  Registrar Devolução
                </button>
              </div>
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
                <Printer className="h-5 w-5 text-red-600" />
                <span>Relatório Oficial de Despesas da Congregação</span>
              </div>
              <button
                type="button"
                onClick={() => setShowPrintModal(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-lg font-bold cursor-pointer"
              >
                ×
              </button>
            </div>

            {/* Document Body for Printing via Official DespesasReport */}
            <div id="printable-despesas-sheet" className="p-2 sm:p-4 bg-white rounded-2xl border border-slate-200 dark:border-slate-800 space-y-6 text-slate-800 dark:text-slate-200 print:p-0 print:border-none">
              <DespesasReport
                items={despesasAtivas.map((d) => ({
                  id: d.id,
                  data: new Date(d.data + 'T12:00:00').toLocaleDateString('pt-BR'),
                  fornecedor: d.fornecedor,
                  categoria: d.categoria,
                  historico: d.descricao,
                  valor: d.valor,
                  formaPagamento: 'Caixa / Banco',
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
                onClick={() => PrintService.printElement('printable-despesas-sheet', 'Relatório Oficial de Despesas - AD Brás Paraíba')}
                className="px-5 py-2 rounded-xl bg-red-600 text-white text-xs font-bold hover:bg-red-700 transition cursor-pointer flex items-center gap-1.5"
              >
                <Printer className="h-4 w-4" />
                <span>Imprimir Documento</span>
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Modal de Cancelamento de Despesa */}
      {cancelModalDespesa && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-5">
            <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">Confirmar Cancelamento</h3>
            <p className="text-xs text-slate-600">Deseja realmente cancelar a despesa "{cancelModalDespesa.descricao}"?</p>
            <input
              type="text"
              className="w-full text-xs rounded-xl border border-slate-200 p-2"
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
                className="flex-1 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                Voltar
              </button>
              <button 
                type="button"
                disabled={!motivoCancelamentoInput.trim()}
                onClick={async () => {
                  if (!motivoCancelamentoInput.trim()) {
                    alert("O motivo do cancelamento é obrigatório.");
                    return;
                  }
                  try {
                    await databaseService.cancelarDespesa(cancelModalDespesa.id, motivoCancelamentoInput.trim());
                    setCancelModalDespesa(null);
                    setMotivoCancelamentoInput('');
                  } catch (err: any) {
                    alert(err.message || 'Erro ao cancelar despesa');
                  }
                }}
                className="flex-1 py-2 text-xs font-semibold rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed text-white transition cursor-pointer shadow-sm"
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
