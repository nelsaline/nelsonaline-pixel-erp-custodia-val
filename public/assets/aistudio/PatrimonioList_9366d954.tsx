import React, { useState, useEffect, useMemo } from 'react';
import { Patrimonio, PatrimonioFoto, User, Filial, PatrimonioSituacao, EstadoConservacaoBem, AuditoriaLog, InventarioAnual, DirigenteGovernancaState, DirigenteAprovacaoStatus } from '../types';
import { listFiliais } from '../mockData';
import { SYSTEM_CONFIG } from '../config/institucional';
import { PrintService } from '../services/PrintService';
import { 
  Plus, Search, FileText, Calendar, Tag, Trash2, CheckCircle, 
  UploadCloud, Info, DollarSign, Check, X, ShieldAlert, Edit, 
  Printer, Building, Filter, ClipboardList, Eye, QrCode, FileCheck,
  Camera, UserCheck, MapPin, Paperclip, ArrowLeftRight, History,
  Share2, Clock, ShieldCheck, CheckCircle2, XCircle, AlertCircle, User as UserIcon,
  ChevronLeft, ChevronRight, ZoomIn, Loader2, RefreshCw, Package
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { databaseService } from '../lib/databaseService';
import { obterCongregacoesAtivas } from '../lib/consolidacaoEngine';
import PatrimonioInventario from './PatrimonioInventario';
import { QRCodeSVG } from 'qrcode.react';
import { SensitiveActionDialog } from './security/SensitiveActionDialog';
import { Permission, can } from '../lib/permissions';
import { SensitiveActionDetails, createAssinaturaDigital } from '../services/SecurityService';
import { PatrimonioReport } from '../reports/modules/PatrimonioReport';
import { getFormattedRoleTitle, inferGenderByName } from '../utils/roleUtils';

interface PatrimonioListProps {
  patrimonios: Patrimonio[];
  onAddPatrimonio: (patrimonio: Omit<Patrimonio, 'id' | 'codigoPatrimonial' | 'criadoEm'>) => void;
  onUpdatePatrimonio: (id: string, updates: Partial<Patrimonio>) => void;
  onDeletePatrimonio: (id: string) => void;
  currentUser: User;
  currentFilial: Filial;
  addAuditLog: (desc: string) => void;
  auditoriaLogs: AuditoriaLog[];
  portalMode?: 'sede' | 'filial';
  isLoading?: boolean;
}

export const patrimonioCategories = [
  'Móveis',
  'Equipamentos',
  'Informática',
  'Instrumentos Musicais',
  'Sonorização',
  'Multimídia',
  'Veículos',
  'Construções',
  'Utensílios',
  'Outros'
];

export default function PatrimonioList({
  patrimonios,
  onAddPatrimonio,
  onUpdatePatrimonio,
  onDeletePatrimonio,
  currentUser,
  currentFilial,
  addAuditLog,
  auditoriaLogs,
  portalMode = 'sede',
  isLoading = false
}: PatrimonioListProps) {
  const [activeSubTab, setActiveSubTab] = useState<'bens' | 'inventarios'>('bens');
  const [transferringItem, setTransferringItem] = useState<Patrimonio | null>(null);
  const [transferData, setTransferData] = useState({
    novoResponsavel: '',
    novoCargo: '',
    novoTelefone: '',
    motivo: '',
    dataTransferencia: new Date().toISOString().split('T')[0],
    documentoUrl: '',
    documentoNome: ''
  });

  // States for Quick Scan & Field Verification (QR Code)
  const [scannedItem, setScannedItem] = useState<Patrimonio | null>(null);
  const [quickAuditObs, setQuickAuditObs] = useState('');
  const [quickAuditStatus, setQuickAuditStatus] = useState<'Conferido' | 'Divergente' | 'Não Encontrado'>('Conferido');
  const [quickAuditSuccess, setQuickAuditSuccess] = useState(false);
  const [inventarios, setInventarios] = useState<InventarioAnual[]>([]);

  // States for Bulk QR Label Printing
  const [showBulkLabelModal, setShowBulkLabelModal] = useState(false);
  const [bulkFilterFilial, setBulkFilterFilial] = useState<string>('all');
  const [bulkFilterCategory, setBulkFilterCategory] = useState<string>('all');
  const [selectedBulkAssets, setSelectedBulkAssets] = useState<string[]>([]);

  // States for Branch Loans (Empréstimo entre Filiais)
  const [loaningItem, setLoaningItem] = useState<Patrimonio | null>(null);

  // Handlers de Governança e Ciência do Dirigente Local (Versão 1.1)
  const handleGiveCienciaPatrimonio = (item: Patrimonio) => {
    if (!can(currentUser, Permission.LOCAL_MANAGER_ACK, item.filialId)) {
      alert('Acesso Negado: Somente o Dirigente Local, Pastor ou Administrador podem dar ciência no patrimônio.');
      return;
    }

    const assinatura = createAssinaturaDigital(currentUser, item.filialId);
    const currentGov = item.governancaDirigente || {
      cienciaStatus: 'Pendente',
      aprovacaoStatus: 'Pendente'
    };

    const updatedGov: DirigenteGovernancaState = {
      ...currentGov,
      cienciaStatus: 'Ciência Concedida',
      cienciaAssinatura: assinatura
    };

    const updates = {
      governancaDirigente: updatedGov,
      vistoDirigenteLocal: true,
      dataVistoDirigente: assinatura.dataHora,
      dirigenteNomeVisto: assinatura.nome
    };

    onUpdatePatrimonio(item.id, updates);
    if (viewingItem && viewingItem.id === item.id) {
      setViewingItem({ ...viewingItem, ...updates });
    }

    databaseService.addAuditoriaLog({
      usuario: currentUser.name,
      role: currentUser.role,
      data: new Date().toISOString().split('T')[0],
      hora: new Date().toLocaleTimeString('pt-BR'),
      ip: '127.0.0.1 (Autenticado)',
      acao: `[EVENT:LOCAL_MANAGER_ACK] Concessão de Ciência do Dirigente Local para Patrimônio #${item.codigoPatrimonial} (${item.descricao})`,
      eventCode: 'LOCAL_MANAGER_ACK',
      origin: assinatura.origem,
      filialId: item.filialId,
      erpVersion: '1.1.0-RC1'
    });

    alert(`Ciência do Dirigente Local (${assinatura.nome} - ${assinatura.cargo}) registrada com sucesso para o bem ${item.codigoPatrimonial}!`);
  };

  const handleGiveAprovacaoPatrimonio = (item: Patrimonio, aprovado: boolean) => {
    if (!can(currentUser, Permission.LOCAL_MANAGER_APPROVE, item.filialId)) {
      alert('Acesso Negado: Somente o Dirigente Local, Pastor ou Administrador podem aprovar patrimônio.');
      return;
    }

    const assinatura = createAssinaturaDigital(currentUser, item.filialId);
    const currentGov = item.governancaDirigente || {
      cienciaStatus: 'Pendente',
      aprovacaoStatus: 'Pendente'
    };

    const newStatus: DirigenteAprovacaoStatus = aprovado ? 'Aprovado' : 'Reprovado';

    const updatedGov: DirigenteGovernancaState = {
      ...currentGov,
      cienciaStatus: currentGov.cienciaStatus === 'Pendente' ? 'Ciência Concedida' : currentGov.cienciaStatus,
      cienciaAssinatura: currentGov.cienciaAssinatura || assinatura,
      aprovacaoStatus: newStatus,
      aprovacaoAssinatura: assinatura
    };

    const updates = {
      governancaDirigente: updatedGov,
      vistoDirigenteLocal: true,
      dataVistoDirigente: assinatura.dataHora,
      dirigenteNomeVisto: assinatura.nome
    };

    onUpdatePatrimonio(item.id, updates);
    if (viewingItem && viewingItem.id === item.id) {
      setViewingItem({ ...viewingItem, ...updates });
    }

    databaseService.addAuditoriaLog({
      usuario: currentUser.name,
      role: currentUser.role,
      data: new Date().toISOString().split('T')[0],
      hora: new Date().toLocaleTimeString('pt-BR'),
      ip: '127.0.0.1 (Autenticado)',
      acao: `[EVENT:LOCAL_MANAGER_APPROVAL] ${aprovado ? 'Aprovação' : 'Reprovação'} do Dirigente Local para Patrimônio #${item.codigoPatrimonial} (${item.descricao})`,
      eventCode: 'LOCAL_MANAGER_APPROVAL',
      origin: assinatura.origem,
      filialId: item.filialId,
      erpVersion: '1.1.0-RC1'
    });

    alert(`Aprovação do Dirigente Local registrada com sucesso para o bem ${item.codigoPatrimonial}!`);
  };

  const handleRevokePatrimonio = (item: Patrimonio, tipo: 'CIÊNCIA' | 'APROVAÇÃO') => {
    if (!can(currentUser, Permission.LOCAL_MANAGER_REVOKE, item.filialId)) {
      alert('Acesso Negado: Somente o Dirigente Local, Pastor Presidente ou Administrador podem revogar.');
      return;
    }

    const isCiencia = tipo === 'CIÊNCIA';
    const eventCode = isCiencia ? 'LOCAL_MANAGER_ACK_REVOKED' : 'LOCAL_MANAGER_APPROVAL_REVOKED';

    setSensitiveDialog({
      isOpen: true,
      permission: Permission.LOCAL_MANAGER_REVOKE,
      title: `Revogação de ${isCiencia ? 'Ciência' : 'Aprovação'} do Dirigente Local`,
      description: `A revogação de ${isCiencia ? 'ciência' : 'aprovação'} para o patrimônio #${item.codigoPatrimonial} (${item.descricao}) exige justificativa formal (mínimo de 8 caracteres) e reautenticação com senha.`,
      actionDetails: {
        operacao: `REVOGAÇÃO DE ${tipo} DO DIRIGENTE LOCAL - Bem #${item.codigoPatrimonial}`,
        beforeData: { governanca: item.governancaDirigente },
        afterData: { statusRevogado: true },
        congregracao: item.filialId,
        eventCode
      },
      onConfirm: async (reason?: string) => {
        const motivoValido = (reason || '').trim();
        if (!motivoValido || motivoValido.length < 8) {
          alert('A justificativa de revogação é obrigatória (mínimo de 8 caracteres).');
          return;
        }

        const assinatura = createAssinaturaDigital(currentUser, item.filialId);
        const currentGov = item.governancaDirigente || { cienciaStatus: 'Pendente', aprovacaoStatus: 'Pendente' };
        
        const historicoAnterior = currentGov.historicoRevogacoes || [];
        const novaRevogacao = {
          tipo,
          motivo: motivoValido,
          revogadoPor: `${currentUser.name} (${currentUser.role})`,
          revogadoEm: new Date().toLocaleString('pt-BR'),
          assinaturaAnterior: (isCiencia ? currentGov.cienciaAssinatura : currentGov.aprovacaoAssinatura) || assinatura
        };

        const updatedGov: DirigenteGovernancaState = {
          ...currentGov,
          cienciaStatus: isCiencia ? 'Ciência Revogada' : currentGov.cienciaStatus,
          aprovacaoStatus: !isCiencia ? 'Aprovação Revogada' : currentGov.aprovacaoStatus,
          historicoRevogacoes: [...historicoAnterior, novaRevogacao]
        };

        const updates = { governancaDirigente: updatedGov };
        onUpdatePatrimonio(item.id, updates);
        if (viewingItem && viewingItem.id === item.id) {
          setViewingItem({ ...viewingItem, ...updates });
        }

        await databaseService.addAuditoriaLog({
          usuario: currentUser.name,
          role: currentUser.role,
          data: new Date().toISOString().split('T')[0],
          hora: new Date().toLocaleTimeString('pt-BR'),
          ip: '127.0.0.1 (Autenticado)',
          acao: `[EVENT:${eventCode}] Revogou ${tipo} do Dirigente Local para Patrimônio #${item.codigoPatrimonial}. Motivo: ${motivoValido}`,
          eventCode,
          origin: assinatura.origem,
          filialId: item.filialId,
          motivo: motivoValido,
          erpVersion: '1.1.0-RC1'
        });

        alert(`${tipo} do Dirigente Local revogada com sucesso para o patrimônio.`);
      }
    });
  };
  const [loanData, setLoanData] = useState({
    filialDestinoId: '',
    responsavelDestino: '',
    destinoTelefone: '',
    dataEmprestimo: new Date().toISOString().split('T')[0],
    dataPrevisaoDevolucao: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    motivo: '',
    observacoes: ''
  });

  const [showAddForm, setShowAddForm] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [editingItem, setEditingItem] = useState<Patrimonio | null>(null);
  const [viewingItem, setViewingItem] = useState<Patrimonio | null>(null);
  const [activeFotoIndex, setActiveFotoIndex] = useState(0);
  const [isEnlargedViewerOpen, setIsEnlargedViewerOpen] = useState(false);
  const [isLoadingViewingFotos, setIsLoadingViewingFotos] = useState(false);
  const [viewingFotosError, setViewingFotosError] = useState<string | null>(null);

  const handleOpenViewingItem = async (item: Patrimonio) => {
    setViewingItem(item);
    setEditingItem(null);
    setShowAddForm(false);
    setActiveFotoIndex(0);
    setIsEnlargedViewerOpen(false);
    setViewingFotosError(null);
    setIsLoadingViewingFotos(true);

    // Garante que o usuário seja levado visualmente ao painel de detalhes no topo
    setTimeout(() => {
      const el = document.getElementById('view-patrimonio');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 50);

    try {
      const fotos = await databaseService.getPatrimonioFotos(item.id);
      if (fotos && fotos.length > 0) {
        setViewingItem(prev => (prev && prev.id === item.id ? { ...prev, fotos, fotoUrl: fotos[0].fotoUrl, fotoPath: fotos[0].storagePath } : prev));
      } else {
        setViewingItem(prev => (prev && prev.id === item.id ? { ...prev, fotos: [] } : prev));
      }
    } catch (err) {
      console.warn('[PatrimonioList] Erro ao carregar fotos assinadas:', err);
      setViewingFotosError('Não foi possível carregar a imagem assinada.');
    } finally {
      setIsLoadingViewingFotos(false);
    }
  };

  const handleCloseViewingItem = () => {
    setViewingItem(null);
    setIsEnlargedViewerOpen(false);
    setViewingFotosError(null);
  };

  const handleImageError = async (targetIndex?: number) => {
    if (!viewingItem) return;
    const targetFotos = viewingItem.fotos || [];
    const idx = typeof targetIndex === 'number' ? targetIndex : activeFotoIndex;
    const targetFoto = targetFotos[idx];
    const path = targetFoto?.storagePath || viewingItem.fotoPath;
    if (!path) {
      setViewingFotosError('Fotografia não encontrada.');
      return;
    }
    try {
      const novaSignedUrl = await databaseService.refreshPatrimonioSignedUrl(path);
      if (novaSignedUrl) {
        setViewingItem(prev => {
          if (!prev) return null;
          const updatedFotos = (prev.fotos || []).map((f, i) =>
            i === idx ? { ...f, fotoUrl: novaSignedUrl } : f
          );
          return {
            ...prev,
            fotos: updatedFotos,
            fotoUrl: idx === 0 ? novaSignedUrl : prev.fotoUrl
          };
        });
        setViewingFotosError(null);
      } else {
        setViewingFotosError('Assinatura da fotografia expirada ou inacessível.');
      }
    } catch {
      setViewingFotosError('Falha ao autenticar acesso à fotografia.');
    }
  };

  // Resolução da lista completa de fotos do bem selecionado no Perfil Sede
  const viewingFotos: PatrimonioFoto[] = useMemo(() => {
    if (viewingItem?.fotos && viewingItem.fotos.length > 0) {
      return viewingItem.fotos;
    }
    if (viewingItem?.fotoUrl) {
      return [{
        id: 'foto-unica',
        patrimonioId: viewingItem.id,
        igrejaId: viewingItem.filialId,
        storagePath: viewingItem.fotoPath || '',
        fotoUrl: viewingItem.fotoUrl,
        criadoEm: ''
      }];
    }
    return [];
  }, [viewingItem]);

  const safeActiveFotoIndex = Math.min(Math.max(0, activeFotoIndex), Math.max(0, viewingFotos.length - 1));
  const activeFoto = viewingFotos[safeActiveFotoIndex];

  // Atalhos de teclado no visualizador ampliado (←, →, Esc) para a Sede
  useEffect(() => {
    if (!isEnlargedViewerOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsEnlargedViewerOpen(false);
      } else if (e.key === 'ArrowLeft') {
        setActiveFotoIndex(prev => prev > 0 ? prev - 1 : viewingFotos.length - 1);
      } else if (e.key === 'ArrowRight') {
        setActiveFotoIndex(prev => prev < viewingFotos.length - 1 ? prev + 1 : 0);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isEnlargedViewerOpen, viewingFotos.length]);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedFilial, setSelectedFilial] = useState<string>('all');
  const [selectedSituacao, setSelectedSituacao] = useState<string>('all');
  const [activeReportTab, setActiveReportTab] = useState<'geral' | 'filial' | 'categoria'>('geral');
  const [reportFilial, setReportFilial] = useState<string>('all');
  const [reportCategory, setReportCategory] = useState<string>('all');

  // New item state
  const [formData, setFormData] = useState({
    descricao: '',
    categoria: patrimonioCategories[0],
    filialId: currentUser.role === 'ADMIN' ? 'SEDE' : currentFilial.id,
    departamento: '',
    dataAquisicao: new Date().toISOString().split('T')[0],
    valorAquisicao: '',
    situacao: 'Ativo' as PatrimonioSituacao,
    estadoConservacao: 'Não avaliado' as EstadoConservacaoBem,
    observacoes: '',
    numeroSerie: '',
    fornecedor: '',
    
    // Detalhes do Responsável pelo Bem
    responsavel: '',
    responsavelCargo: '',
    responsavelTelefone: '',
    dataEntrega: '',
    termoResponsabilidadeUrl: '',
    termoResponsabilidadeNome: '',

    // Localização Física Detalhada
    predio: '',
    sala: '',
    armario: '',
    prateleira: '',

    // Fotos do Patrimônio
    fotoFrenteUrl: '',
    fotoTraseiraUrl: '',
    fotoNumeroSerieUrl: '',
    fotoEtiquetaUrl: '',
    fotoExtraUrl: ''
  });

  // Redirecionamento, abertura de QR Code e carga de inventários no mount
  React.useEffect(() => {
    // Carrega os inventários anuais disponíveis
    databaseService.getInventarios().then(setInventarios).catch(err => console.error(err));

    const params = new URLSearchParams(window.location.search);
    const code = params.get('asset') || params.get('codigo');
    if (code) {
      const match = patrimonios.find(p => p.codigoPatrimonial.toLowerCase() === code.toLowerCase());
      if (match) {
        setScannedItem(match);
        setViewingItem(null); // Fecha outros modais para focar na auditoria
        setSearchTerm(match.codigoPatrimonial);
      }
    }
  }, [patrimonios]);

  const isSedeUser =
    currentUser.role === 'ADMIN' ||
    currentUser.role === 'PASTOR' ||
    currentUser.filialId === 'SEDE';
  const isDirigente = false; // Restrict Dirigente Local to single branch like normal local users

  // Filters patrimonios based on user permission and UI selections (Busca Avançada)
  const filteredPatrimonios = patrimonios.filter(p => {
    // RLS: non-Sede users can only view their own filial
    let matchesPermission = false;
    if (isSedeUser) {
      matchesPermission = true;
    } else {
      matchesPermission = p.filialId === currentFilial.id;
    }
    
    // UI filters - Advanced Search
    const term = searchTerm.toLowerCase();
    const matchesSearch = p.descricao.toLowerCase().includes(term) || 
                          p.codigoPatrimonial.toLowerCase().includes(term) ||
                          p.departamento.toLowerCase().includes(term) ||
                          (p.numeroSerie && p.numeroSerie.toLowerCase().includes(term)) ||
                          (p.fornecedor && p.fornecedor.toLowerCase().includes(term)) ||
                          (p.observacoes && p.observacoes.toLowerCase().includes(term));
                          
    const matchesCategory = selectedCategory === 'all' || p.categoria === selectedCategory;
    
    let matchesFilial = false;
    if (isSedeUser) {
      matchesFilial = selectedFilial === 'all' || p.filialId === selectedFilial;
    } else {
      matchesFilial = true; // matchesPermission handles scoping to currentFilial
    }

    const matchesSituacao = selectedSituacao === 'all' 
      ? true 
      : selectedSituacao === 'Emprestado'
      ? p.emprestimoAtivo !== undefined
      : p.situacao === selectedSituacao;

    return matchesPermission && matchesSearch && matchesCategory && matchesFilial && matchesSituacao;
  }).sort((a, b) => b.codigoPatrimonial.localeCompare(a.codigoPatrimonial));

  // Calculates metrics
  const allowedPatrimonios = patrimonios.filter(p => {
    if (isSedeUser) return true;
    return p.filialId === currentFilial.id;
  });
  const totalCount = allowedPatrimonios.length;
  const totalValue = allowedPatrimonios.reduce((sum, p) => sum + p.valorAquisicao, 0);
  const SedeValue = allowedPatrimonios.filter(p => p.filialId === 'SEDE').reduce((sum, p) => sum + p.valorAquisicao, 0);
  const FiliaisValue = allowedPatrimonios.filter(p => p.filialId !== 'SEDE').reduce((sum, p) => sum + p.valorAquisicao, 0);

  // Form handle submit (Add)
  const handleSubmitAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.descricao || !formData.valorAquisicao || Number(formData.valorAquisicao) <= 0 || !formData.departamento) {
      alert('Por favor, preencha todos os campos obrigatórios corretamente.');
      return;
    }

    onAddPatrimonio({
      descricao: formData.descricao,
      categoria: formData.categoria,
      filialId: formData.filialId,
      departamento: formData.departamento,
      dataAquisicao: formData.dataAquisicao,
      valorAquisicao: Number(formData.valorAquisicao),
      situacao: formData.situacao,
      estadoConservacao: formData.estadoConservacao || 'Não avaliado',
      observacoes: formData.observacoes,
      numeroSerie: formData.numeroSerie || undefined,
      fornecedor: formData.fornecedor || undefined,
      
      responsavel: formData.responsavel || undefined,
      responsavelCargo: formData.responsavelCargo || undefined,
      responsavelTelefone: formData.responsavelTelefone || undefined,
      dataEntrega: formData.dataEntrega || undefined,
      termoResponsabilidadeUrl: formData.termoResponsabilidadeUrl || undefined,
      termoResponsabilidadeNome: formData.termoResponsabilidadeNome || undefined,

      predio: formData.predio || undefined,
      sala: formData.sala || undefined,
      armario: formData.armario || undefined,
      prateleira: formData.prateleira || undefined,

      fotoFrenteUrl: formData.fotoFrenteUrl || undefined,
      fotoTraseiraUrl: formData.fotoTraseiraUrl || undefined,
      fotoNumeroSerieUrl: formData.fotoNumeroSerieUrl || undefined,
      fotoEtiquetaUrl: formData.fotoEtiquetaUrl || undefined,
      fotoExtraUrl: formData.fotoExtraUrl || undefined
    });

    addAuditLog(`Cadastrou bem patrimonial: ${formData.descricao} (${formData.categoria}) - R$ ${Number(formData.valorAquisicao).toFixed(2)}${formData.numeroSerie ? ` (Série: ${formData.numeroSerie})` : ''}`);

    // Reset Form
    setFormData({
      descricao: '',
      categoria: patrimonioCategories[0],
      filialId: currentUser.role === 'ADMIN' ? 'SEDE' : currentFilial.id,
      departamento: '',
      dataAquisicao: new Date().toISOString().split('T')[0],
      valorAquisicao: '',
      situacao: 'Ativo',
      estadoConservacao: 'Não avaliado',
      observacoes: '',
      numeroSerie: '',
      fornecedor: '',
      responsavel: '',
      responsavelCargo: '',
      responsavelTelefone: '',
      dataEntrega: '',
      termoResponsabilidadeUrl: '',
      termoResponsabilidadeNome: '',
      predio: '',
      sala: '',
      armario: '',
      prateleira: '',
      fotoFrenteUrl: '',
      fotoTraseiraUrl: '',
      fotoNumeroSerieUrl: '',
      fotoEtiquetaUrl: '',
      fotoExtraUrl: ''
    });
    setShowAddForm(false);
  };

  // Form handle submit (Edit)
  const handleSubmitEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;
    if (!editingItem.descricao || editingItem.valorAquisicao <= 0 || !editingItem.departamento) {
      alert('Por favor, preencha todos os campos obrigatórios corretamente.');
      return;
    }

    // Detailed comparison of changed properties for Audit Log
    const original = patrimonios.find(p => p.id === editingItem.id);
    if (original) {
      const changeLogs: string[] = [];
      if (original.descricao !== editingItem.descricao) changeLogs.push(`descrição de "${original.descricao}" para "${editingItem.descricao}"`);
      if (original.categoria !== editingItem.categoria) changeLogs.push(`categoria de "${original.categoria}" para "${editingItem.categoria}"`);
      if (original.filialId !== editingItem.filialId) changeLogs.push(`transferência de unidade de "${original.filialId}" para "${editingItem.filialId}"`);
      if (original.departamento !== editingItem.departamento) changeLogs.push(`departamento de "${original.departamento}" para "${editingItem.departamento}"`);
      if (original.situacao !== editingItem.situacao) changeLogs.push(`situação de "${original.situacao}" para "${editingItem.situacao}"`);
      if (original.valorAquisicao !== editingItem.valorAquisicao) changeLogs.push(`valor de R$ ${original.valorAquisicao.toFixed(2)} para R$ ${editingItem.valorAquisicao.toFixed(2)}`);
      if (original.numeroSerie !== editingItem.numeroSerie) changeLogs.push(`número de série de "${original.numeroSerie || 'Vazio'}" para "${editingItem.numeroSerie || 'Vazio'}"`);
      if (original.fornecedor !== editingItem.fornecedor) changeLogs.push(`fornecedor de "${original.fornecedor || 'Vazio'}" para "${editingItem.fornecedor || 'Vazio'}"`);
      if (original.responsavel !== editingItem.responsavel) changeLogs.push(`responsável de "${original.responsavel || 'Nenhum'}" para "${editingItem.responsavel || 'Nenhum'}"`);
      if (original.predio !== editingItem.predio || original.sala !== editingItem.sala) changeLogs.push(`localização alterada para "${editingItem.predio || 'Sem prédio'} / ${editingItem.sala || 'Sem sala'}"`);

      if (changeLogs.length > 0) {
        addAuditLog(`Alterou bem patrimonial ${original.codigoPatrimonial} (${editingItem.descricao}): ${changeLogs.join(', ')}`);
      } else {
        addAuditLog(`Editou bem patrimonial ${original.codigoPatrimonial}: ${editingItem.descricao}`);
      }
    }

    onUpdatePatrimonio(editingItem.id, {
      descricao: editingItem.descricao,
      categoria: editingItem.categoria,
      filialId: editingItem.filialId,
      departamento: editingItem.departamento,
      dataAquisicao: editingItem.dataAquisicao,
      valorAquisicao: Number(editingItem.valorAquisicao),
      situacao: editingItem.situacao,
      estadoConservacao: editingItem.estadoConservacao || 'Não avaliado',
      observacoes: editingItem.observacoes,
      numeroSerie: editingItem.numeroSerie || undefined,
      fornecedor: editingItem.fornecedor || undefined,
      
      responsavel: editingItem.responsavel || undefined,
      responsavelCargo: editingItem.responsavelCargo || undefined,
      responsavelTelefone: editingItem.responsavelTelefone || undefined,
      dataEntrega: editingItem.dataEntrega || undefined,
      termoResponsabilidadeUrl: editingItem.termoResponsabilidadeUrl || undefined,
      termoResponsabilidadeNome: editingItem.termoResponsabilidadeNome || undefined,

      predio: editingItem.predio || undefined,
      sala: editingItem.sala || undefined,
      armario: editingItem.armario || undefined,
      prateleira: editingItem.prateleira || undefined,

      fotoFrenteUrl: editingItem.fotoFrenteUrl || undefined,
      fotoTraseiraUrl: editingItem.fotoTraseiraUrl || undefined,
      fotoNumeroSerieUrl: editingItem.fotoNumeroSerieUrl || undefined,
      fotoEtiquetaUrl: editingItem.fotoEtiquetaUrl || undefined,
      fotoExtraUrl: editingItem.fotoExtraUrl || undefined
    });

    setEditingItem(null);
  };

  // Sensitive Action Dialog State
  const [sensitiveDialog, setSensitiveDialog] = useState<{
    isOpen: boolean;
    permission: Permission;
    title: string;
    description?: string;
    actionDetails: SensitiveActionDetails;
    onConfirm: (reason?: string) => Promise<void> | void;
  }>({
    isOpen: false,
    permission: Permission.PATRIMONY_EDIT,
    title: '',
    actionDetails: { operacao: '' },
    onConfirm: () => {},
  });

  const handleDelete = (item: Patrimonio) => {
    setSensitiveDialog({
      isOpen: true,
      permission: Permission.PATRIMONY_EDIT,
      title: 'Baixa Definitiva de Patrimônio',
      description: `Para manter a integridade do inventário, confirma a baixa do patrimônio ${item.codigoPatrimonial} (${item.descricao})? A alteração do status para 'Baixado' exige reautenticação de senha.`,
      actionDetails: {
        operacao: `Baixa Definitiva de Patrimônio: ${item.codigoPatrimonial} - ${item.descricao}`,
        beforeData: { situacao: item.situacao, valorAquisicao: item.valorAquisicao },
        afterData: { situacao: 'Baixado' },
        congregracao: item.filialId,
      },
      onConfirm: async () => {
        try {
          await databaseService.baixarPatrimonio(item.id);
          onUpdatePatrimonio(item.id, { situacao: 'Baixado' });
        } catch (err: any) {
          console.error('Erro ao efetuar baixa via RPC:', err);
          alert(`Erro ao processar baixa via RPC transacional: ${err?.message || 'Falha de comunicação'}`);
        }
      },
    });
  };

  const getFilialName = (fid: string) => {
    if (fid === 'SEDE') return 'Igreja Sede - Central';
    return listFiliais.find(f => f.id === fid)?.name || fid;
  };

  const getSituacaoColor = (sit: PatrimonioSituacao) => {
    switch (sit) {
      case 'Ativo':
        return 'text-emerald-700 bg-emerald-50 border-emerald-200 dark:bg-emerald-950/20 dark:text-emerald-400 dark:border-emerald-900/30';
      case 'Manutenção':
        return 'text-amber-700 bg-amber-50 border-amber-200 dark:bg-amber-950/20 dark:text-amber-400 dark:border-amber-900/30';
      case 'Baixado':
        return 'text-slate-600 bg-slate-50 border-slate-200 dark:bg-slate-800/40 dark:text-slate-400 dark:border-slate-700/30';
    }
  };

  // Printing/Export handler for reports
  const handlePrintReport = () => {
    PrintService.printElement('printable-patrimonio-sheet', 'Ficha de Patrimônio - AD Brás Paraíba');
  };

  return (
    <div className="space-y-6" id="patrimonio-module-container">
      {/* Title */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <ClipboardList className="h-5.5 w-5.5 text-indigo-500" />
            {portalMode === 'filial' ? 'Patrimônio da Sede sob Responsabilidade da Congregação' : 'Módulo de Patrimônio Essencial (MVP)'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {portalMode === 'filial'
              ? 'Todos os bens registrados neste módulo pertencem à Igreja Evangélica Assembleia de Deus Brás PB e encontram-se sob a guarda, conservação e utilização desta congregação.'
              : 'Controle de inventário de móveis, equipamentos eletrônicos, sonorização e veículos da instituição.'}
          </p>
        </div>
        {activeSubTab === 'bens' && (
          <button
            id="btn-add-patrimonio-toggle"
            onClick={() => {
              setEditingItem(null);
              setViewingItem(null);
              setShowAddForm(!showAddForm);
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs px-4 py-2.5 shadow-lg shadow-indigo-600/15 transition cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            {portalMode === 'filial' ? 'Cadastrar Bem' : 'Cadastrar Novo Bem'}
          </button>
        )}
      </div>

      {/* Card Institucional de Responsabilidade (Portal da Filial) */}
      {portalMode === 'filial' && (
        <div className="bg-gradient-to-r from-indigo-900/90 via-indigo-950 to-slate-900 text-white p-5 rounded-2xl shadow-md border border-indigo-800/50 flex flex-col lg:flex-row lg:items-center justify-between gap-4" id="card-institucional-titularidade">
          <div className="space-y-2.5 w-full">
            <div className="flex items-center gap-2 text-indigo-300 text-[10px] font-extrabold uppercase tracking-wider">
              <Building className="h-4 w-4 text-indigo-400" />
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
                <span className="text-[10px] text-indigo-200/80 font-bold uppercase tracking-wider block mb-0.5">🛡️ Situação</span>
                <span className="inline-flex items-center gap-1 text-xs font-black text-emerald-300 bg-emerald-950/60 px-2 py-1 rounded-lg border border-emerald-800/50 w-fit">
                  🟢 Regular
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Sub-Tabs Switcher */}
      <div className="flex flex-col sm:flex-row justify-between sm:items-center border-b border-slate-200 dark:border-slate-800 gap-2 pb-1">
        <div className="flex">
          <button
            type="button"
            onClick={() => {
              setActiveSubTab('bens');
              setViewingItem(null);
              setEditingItem(null);
            }}
            className={`px-4 py-2 text-xs font-bold uppercase tracking-wider border-b-2 transition-all ${
              activeSubTab === 'bens'
                ? 'border-indigo-500 text-indigo-600 dark:text-indigo-400'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            {portalMode === 'filial' ? 'Bens Patrimoniais' : 'Cadastro & Controle de Bens'}
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveSubTab('inventarios');
              setViewingItem(null);
              setEditingItem(null);
            }}
            className={`px-4 py-2 text-xs font-bold uppercase tracking-wider border-b-2 transition-all flex items-center gap-1.5 ${
              activeSubTab === 'inventarios'
                ? 'border-indigo-500 text-indigo-600 dark:text-indigo-400'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <ClipboardList className="h-3.5 w-3.5" />
            Inventário Anual
            <span className="bg-indigo-100 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-400 text-[9px] px-1.5 py-0.5 rounded-full font-black">
              NOVO
            </span>
          </button>
        </div>
        {activeSubTab === 'bens' && (
          <button
            type="button"
            onClick={() => {
              // Inicializa com todos os bens visíveis
              setSelectedBulkAssets(patrimonios.map(p => p.id));
              setBulkFilterFilial('all');
              setBulkFilterCategory('all');
              setShowBulkLabelModal(true);
            }}
            className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-200 dark:border-slate-850 hover:bg-slate-50 dark:hover:bg-slate-850/50 rounded-xl text-slate-700 dark:text-slate-350 text-xs font-bold transition shadow-sm cursor-pointer"
          >
            <QrCode className="h-3.5 w-3.5 text-indigo-500" />
            Etiquetas QR em Massa
          </button>
        )}
      </div>

      {activeSubTab === 'inventarios' ? (
        <PatrimonioInventario
          currentUser={currentUser}
          currentFilial={currentFilial}
          getFilialName={getFilialName}
          patrimonios={patrimonios}
          addAuditLog={addAuditLog}
        />
      ) : (
        <>
          {/* Mini Dashboard Indicators */}
          <div className={`grid grid-cols-1 sm:grid-cols-2 ${portalMode === 'filial' ? 'lg:grid-cols-5' : 'lg:grid-cols-4'} gap-3.5`} id="patrimonio-dashboard">
            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400">
                <ClipboardList className="h-5 w-5" />
              </div>
              <div>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 uppercase font-bold tracking-wider">Quantidade Total</p>
                {isLoading ? (
                  <div className="h-6 w-16 bg-slate-200 dark:bg-slate-800 rounded animate-pulse my-0.5" />
                ) : (
                  <h3 className="text-lg font-extrabold text-slate-800 dark:text-slate-100">{totalCount} {totalCount === 1 ? 'bem' : 'bens'}</h3>
                )}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400">
                <DollarSign className="h-5 w-5" />
              </div>
              <div>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 uppercase font-bold tracking-wider">
                  {portalMode === 'filial' ? 'Patrimônio Sob Guarda' : 'Valor Total Patrimônio'}
                </p>
                {isLoading ? (
                  <div className="h-6 w-24 bg-slate-200 dark:bg-slate-800 rounded animate-pulse my-0.5" />
                ) : (
                  <h3 className="text-lg font-extrabold text-slate-800 dark:text-slate-100">
                    {totalValue.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                  </h3>
                )}
                {portalMode === 'filial' && (
                  <p className="text-[9px] text-slate-400 font-medium">Sob responsabilidade desta congregação</p>
                )}
              </div>
            </div>

            {portalMode === 'filial' ? (
              <>
                <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400">
                    <Building className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 uppercase font-bold tracking-wider">Titularidade</p>
                    <p className="text-xs font-extrabold text-slate-800 dark:text-slate-100">Proprietário: <span className="text-indigo-600 dark:text-indigo-400">Igreja Sede</span></p>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">Responsável: <strong className="text-slate-700 dark:text-slate-300">Tesoureiro da Congregação</strong></p>
                  </div>
                </div>

                <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-sky-50 dark:bg-sky-950/40 text-sky-600 dark:text-sky-400">
                    <CheckCircle2 className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 uppercase font-bold tracking-wider">Último Inventário</p>
                    <h3 className="text-sm font-extrabold text-slate-800 dark:text-slate-100">15/01/2026</h3>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">Responsável: <strong className="text-slate-700 dark:text-slate-300">{currentFilial.tesoureiroLocal || 'Sônia Ribeiro'} ({getFormattedRoleTitle('TESOUREIRO_CONGREGACAO', inferGenderByName(currentFilial.tesoureiroLocal))})</strong></p>
                    <p className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold">✓ Conferência realizada</p>
                  </div>
                </div>

                <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-purple-50 dark:bg-purple-950/40 text-purple-600 dark:text-purple-400">
                    <Camera className="h-5 w-5" />
                  </div>
                  <div className="w-full">
                    <div className="flex items-center justify-between mb-0.5">
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 uppercase font-bold tracking-wider">Situação do Cadastro</p>
                      {isLoading ? (
                        <div className="h-4 w-16 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
                      ) : (() => {
                        const semFoto = allowedPatrimonios.filter(p => !p.fotoFrenteUrl && !p.fotoTraseiraUrl).length;
                        const semEtiqueta = allowedPatrimonios.filter(p => !p.fotoEtiquetaUrl).length;
                        const isCompleto = semFoto === 0 && semEtiqueta === 0;
                        return (
                          <span className={`text-[9px] font-extrabold px-2 py-0.5 rounded-full ${
                            isCompleto ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                          }`}>
                            {isCompleto ? '🟢 Completo' : '🟡 Atenção'}
                          </span>
                        );
                      })()}
                    </div>
                    {isLoading ? (
                      <div className="space-y-1.5 py-1">
                        <div className="h-3 w-32 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
                        <div className="h-3 w-28 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
                      </div>
                    ) : (() => {
                      const semFoto = allowedPatrimonios.filter(p => !p.fotoFrenteUrl && !p.fotoTraseiraUrl).length;
                      const semEtiqueta = allowedPatrimonios.filter(p => !p.fotoEtiquetaUrl).length;
                      return (
                        <div className="text-[11px] font-medium space-y-0.5">
                          <p className="text-slate-600 dark:text-slate-300">
                            • <span className={semFoto > 0 ? 'text-amber-600 dark:text-amber-400 font-extrabold' : 'text-slate-500'}>{semFoto} bens sem fotografia</span>
                          </p>
                          <p className="text-slate-600 dark:text-slate-300">
                            • <span className={semEtiqueta > 0 ? 'text-indigo-600 dark:text-indigo-400 font-extrabold' : 'text-slate-500'}>{semEtiqueta} bens sem etiqueta QR</span>
                          </p>
                          <p className="text-slate-500 text-[10px]">
                            • 0 termos pendentes
                          </p>
                        </div>
                      );
                    })()}
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-sky-50 dark:bg-sky-950/40 text-sky-600 dark:text-sky-400">
                    <Building className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 uppercase font-bold tracking-wider">Patrimônio Sede</p>
                    {isLoading ? (
                      <div className="h-6 w-24 bg-slate-200 dark:bg-slate-800 rounded animate-pulse my-0.5" />
                    ) : (
                      <h3 className="text-lg font-extrabold text-slate-800 dark:text-slate-100">
                        {SedeValue.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                      </h3>
                    )}
                  </div>
                </div>

                <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-purple-50 dark:bg-purple-950/40 text-purple-600 dark:text-purple-400">
                    <Building className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 uppercase font-bold tracking-wider">Patrimônio Filiais</p>
                    {isLoading ? (
                      <div className="h-6 w-24 bg-slate-200 dark:bg-slate-800 rounded animate-pulse my-0.5" />
                    ) : (
                      <h3 className="text-lg font-extrabold text-slate-800 dark:text-slate-100">
                        {FiliaisValue.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                      </h3>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>

      {/* Cadastrar form */}
      {showAddForm && !editingItem && !viewingItem && (
        <form onSubmit={handleSubmitAdd} className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-indigo-100 dark:border-indigo-950/40 shadow-md space-y-4" id="form-add-patrimonio">
          <div className="border-b pb-3 border-slate-100 dark:border-slate-800 flex justify-between items-center gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <div>
                <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm">Registrar Novo Patrimônio</h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Após o salvamento, um Código Patrimonial imutável será atribuído automaticamente.</p>
              </div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 text-[10px] font-extrabold border border-indigo-200/60 dark:border-indigo-900/40">
                <ShieldCheck className="h-3.5 w-3.5 text-indigo-500" />
                Titularidade: Igreja Sede
              </span>
            </div>
            <button type="button" onClick={() => setShowAddForm(false)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Selo Somente Leitura: Titularidade Patrimonial */}
          <div className="bg-indigo-50/70 dark:bg-indigo-950/30 p-3.5 rounded-xl border border-indigo-100 dark:border-indigo-900/40 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2.5">
              <Building className="h-4.5 w-4.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
              <div>
                <span className="text-[10px] uppercase font-extrabold text-indigo-900 dark:text-indigo-300 block tracking-wider">Titularidade Patrimonial</span>
                <p className="font-bold text-slate-800 dark:text-slate-200">
                  Proprietário: <span className="font-extrabold text-indigo-700 dark:text-indigo-300">Igreja Evangélica Assembleia de Deus Brás PB</span>
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-4 border-t md:border-t-0 md:border-l border-indigo-200 dark:border-indigo-900/60 pt-2 md:pt-0 md:pl-3">
              <div className="flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-slate-500 shrink-0" />
                <div>
                  <span className="text-[10px] uppercase font-extrabold text-slate-400 block tracking-wider">Unidade Responsável</span>
                  <p className="font-extrabold text-slate-700 dark:text-slate-200">
                    {portalMode === 'filial' ? currentFilial.name : (getFilialName(formData.filialId) || 'Unidade Local')}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 border-l border-indigo-200 dark:border-indigo-900/60 pl-3">
                <UserIcon className="h-4 w-4 text-slate-500 shrink-0" />
                <div>
                  <span className="text-[10px] uppercase font-extrabold text-slate-400 block tracking-wider">Responsável Local</span>
                  <p className="font-extrabold text-slate-700 dark:text-slate-200">
                    {currentFilial.tesoureiroLocal || 'Tesoureiro da Congregação'}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Descrição */}
            <div className="md:col-span-2 space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Descrição do Bem *</label>
              <input
                type="text"
                required
                placeholder="Ex: Projetor de Vídeo Epson 5000 Lumens"
                value={formData.descricao}
                onChange={(e) => setFormData({ ...formData, descricao: e.target.value })}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            {/* Categoria */}
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Categoria *</label>
              <select
                value={formData.categoria}
                onChange={(e) => setFormData({ ...formData, categoria: e.target.value })}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {patrimonioCategories.map(cat => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Unidade */}
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Unidade Destino *</label>
              {isSedeUser ? (
                <select
                  value={formData.filialId}
                  onChange={(e) => setFormData({ ...formData, filialId: e.target.value })}
                  className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="SEDE">Igreja Sede - Central</option>
                  {obterCongregacoesAtivas(listFiliais).map(f => (
                    <option key={f.id} value={f.id}>{f.name}</option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  readOnly
                  value={currentFilial.name}
                  className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-2.5 text-slate-500 font-semibold focus:outline-none"
                />
              )}
            </div>

            {/* Departamento */}
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Departamento / Sala *</label>
              <input
                type="text"
                required
                placeholder="Ex: Cabine de som, Sala Pastoral, etc."
                value={formData.departamento}
                onChange={(e) => setFormData({ ...formData, departamento: e.target.value })}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            {/* Situação */}
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Situação Inicial *</label>
              <select
                value={formData.situacao}
                onChange={(e) => setFormData({ ...formData, situacao: e.target.value as PatrimonioSituacao })}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="Ativo">Ativo</option>
                <option value="Manutenção">Manutenção</option>
                <option value="Baixado">Baixado</option>
              </select>
            </div>

            {/* Estado de Conservação */}
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Estado de Conservação</label>
              <select
                value={formData.estadoConservacao || 'Não avaliado'}
                onChange={(e) => setFormData({ ...formData, estadoConservacao: e.target.value as EstadoConservacaoBem })}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="Não avaliado">Não avaliado</option>
                <option value="Novo">Novo</option>
                <option value="Excelente">Excelente</option>
                <option value="Bom">Bom</option>
                <option value="Regular">Regular</option>
                <option value="Danificado">Danificado</option>
                <option value="Sucata">Sucata</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Data de aquisição */}
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Data de Aquisição *</label>
              <input
                type="date"
                required
                value={formData.dataAquisicao}
                onChange={(e) => setFormData({ ...formData, dataAquisicao: e.target.value })}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            {/* Valor de aquisição */}
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Valor de Aquisição (R$) *</label>
              <input
                type="number"
                step="0.01"
                required
                placeholder="R$ 0,00"
                value={formData.valorAquisicao}
                onChange={(e) => setFormData({ ...formData, valorAquisicao: e.target.value })}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Número de Série */}
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Número de Série / Service Tag</label>
              <input
                type="text"
                placeholder="Ex: CN-0XG215-70163, Service Tag Dell..."
                value={formData.numeroSerie}
                onChange={(e) => setFormData({ ...formData, numeroSerie: e.target.value })}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            {/* Fornecedor */}
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Fornecedor / Origem</label>
              <input
                type="text"
                placeholder="Ex: Dell Computadores, Kalunga, etc."
                value={formData.fornecedor}
                onChange={(e) => setFormData({ ...formData, fornecedor: e.target.value })}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          {/* Localização Física Detalhada */}
          <div className="border-t pt-4 border-slate-100 dark:border-slate-800 space-y-3">
            <h4 className="text-xs font-bold text-slate-700 dark:text-slate-350 flex items-center gap-1.5 uppercase tracking-wider">
              <MapPin className="h-3.5 w-3.5 text-indigo-500" />
              Localização Física Detalhada (Endereço do Inventário)
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Prédio / Bloco</label>
                <input
                  type="text"
                  placeholder="Ex: Bloco Administrativo, Templo"
                  value={formData.predio}
                  onChange={(e) => setFormData({ ...formData, predio: e.target.value })}
                  className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Sala / Ambiente</label>
                <input
                  type="text"
                  placeholder="Ex: Sala Financeira, Gabinete"
                  value={formData.sala}
                  onChange={(e) => setFormData({ ...formData, sala: e.target.value })}
                  className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Armário / Estante</label>
                <input
                  type="text"
                  placeholder="Ex: Armário 02, Estante de Livros"
                  value={formData.armario}
                  onChange={(e) => setFormData({ ...formData, armario: e.target.value })}
                  className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Prateleira / Gaveta</label>
                <input
                  type="text"
                  placeholder="Ex: Prateleira Superior, Gaveta 3"
                  value={formData.prateleira}
                  onChange={(e) => setFormData({ ...formData, prateleira: e.target.value })}
                  className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>
          </div>

          {/* Detalhes de Guarda e Responsabilidade */}
          <div className="border-t pt-4 border-slate-100 dark:border-slate-800 space-y-3">
            <h4 className="text-xs font-bold text-slate-700 dark:text-slate-350 flex items-center gap-1.5 uppercase tracking-wider">
              <UserCheck className="h-3.5 w-3.5 text-indigo-500" />
              Detentor de Guarda / Responsável Atual
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="space-y-1 md:col-span-2">
                <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Nome do Responsável</label>
                <input
                  type="text"
                  placeholder="Ex: Pr. João Silva, Maria Oliveira"
                  value={formData.responsavel}
                  onChange={(e) => setFormData({ ...formData, responsavel: e.target.value })}
                  className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Cargo / Função</label>
                <input
                  type="text"
                  placeholder="Ex: Secretário, Pastor Filial"
                  value={formData.responsavelCargo}
                  onChange={(e) => setFormData({ ...formData, responsavelCargo: e.target.value })}
                  className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Telefone</label>
                <input
                  type="text"
                  placeholder="Ex: (83) 99999-9999"
                  value={formData.responsavelTelefone}
                  onChange={(e) => setFormData({ ...formData, responsavelTelefone: e.target.value })}
                  className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Data de Entrega / Posse</label>
                <input
                  type="date"
                  value={formData.dataEntrega}
                  onChange={(e) => setFormData({ ...formData, dataEntrega: e.target.value })}
                  className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              
              {/* Termo de Responsabilidade File Upload */}
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Termo de Responsabilidade Assinado</label>
                <div className="flex items-center gap-2">
                  <label className="flex-1 flex items-center justify-between border border-dashed border-slate-200 dark:border-slate-800 rounded-xl p-2 bg-slate-50/50 dark:bg-slate-950/30 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-900 transition">
                    <span className="text-xs text-slate-500 truncate max-w-[200px]">
                      {formData.termoResponsabilidadeNome || 'Anexar PDF / Imagem do Termo...'}
                    </span>
                    <Paperclip className="h-4 w-4 text-slate-400 animate-pulse" />
                    <input
                      type="file"
                      accept=".pdf,image/*"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          setIsUploading(true);
                          try {
                            const res = await databaseService.uploadComprovante(file);
                            setFormData(prev => ({
                              ...prev,
                              termoResponsabilidadeUrl: res.url,
                              termoResponsabilidadeNome: res.name
                            }));
                          } catch (err) {
                            alert('Erro ao carregar o termo de responsabilidade.');
                          } finally {
                            setIsUploading(false);
                          }
                        }
                      }}
                      className="hidden"
                    />
                  </label>
                  {formData.termoResponsabilidadeUrl && (
                    <button
                      type="button"
                      onClick={() => setFormData({ ...formData, termoResponsabilidadeUrl: '', termoResponsabilidadeNome: '' })}
                      className="p-2.5 rounded-xl border border-red-200 bg-red-50 text-red-600 dark:border-red-950/40 dark:bg-red-950/20 dark:text-red-400 hover:bg-red-100 transition animate-fade-in"
                      title="Remover anexo"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Galeria de Fotos do Bem (Até 5 Fotos) */}
          <div className="border-t pt-4 border-slate-100 dark:border-slate-800 space-y-3">
            <h4 className="text-xs font-bold text-slate-700 dark:text-slate-350 flex items-center gap-1.5 uppercase tracking-wider">
              <Camera className="h-3.5 w-3.5 text-indigo-500" />
              Fotos do Patrimônio (Rastreamento Visual — Máx. 5 Imagens)
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3.5">
              {[
                { label: 'Foto Frente', key: 'fotoFrenteUrl' as const },
                { label: 'Foto Traseira', key: 'fotoTraseiraUrl' as const },
                { label: 'Número de Série', key: 'fotoNumeroSerieUrl' as const },
                { label: 'Etiqueta Patrimonial', key: 'fotoEtiquetaUrl' as const },
                { label: 'Nota Fiscal / Extra', key: 'fotoExtraUrl' as const }
              ].map((imgField) => {
                const currentUrl = formData[imgField.key];
                return (
                  <div key={imgField.key} className="flex flex-col items-center p-3 bg-slate-50 dark:bg-slate-950/40 border border-slate-150 dark:border-slate-800/80 rounded-xl text-center space-y-2 relative">
                    <p className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400">{imgField.label}</p>
                    
                    {currentUrl ? (
                      <div className="relative w-full aspect-video rounded-lg overflow-hidden border border-slate-200 dark:border-slate-800 group">
                        <img src={currentUrl} alt={imgField.label} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                        <button
                          type="button"
                          onClick={() => setFormData({ ...formData, [imgField.key]: '' })}
                          className="absolute top-1 right-1 p-1 bg-red-600 hover:bg-red-700 text-white rounded-md shadow transition"
                          title="Excluir imagem"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ) : (
                      <label className="w-full aspect-video rounded-lg border border-dashed border-slate-200 dark:border-slate-800 hover:border-indigo-400 bg-white dark:bg-slate-900 flex flex-col items-center justify-center cursor-pointer transition">
                        <UploadCloud className="h-4 w-4 text-slate-400" />
                        <span className="text-[9px] font-bold text-slate-400 mt-1">Carregar</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (file) {
                              setIsUploading(true);
                              try {
                                const res = await databaseService.uploadComprovante(file);
                                setFormData(prev => ({ ...prev, [imgField.key]: res.url }));
                              } catch (err) {
                                alert('Erro ao carregar imagem.');
                              } finally {
                                setIsUploading(false);
                              }
                            }
                          }}
                          className="hidden"
                        />
                      </label>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Observações */}
          <div className="space-y-1 border-t pt-4 border-slate-100 dark:border-slate-800">
            <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Observações / Detalhes de Nota Fiscal</label>
            <textarea
              rows={3}
              placeholder="Ex: Fornecedor, tempo de garantia, número de série ou notas sobre doação."
              value={formData.observacoes}
              onChange={(e) => setFormData({ ...formData, observacoes: e.target.value })}
              className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="rounded-xl border border-slate-200 dark:border-slate-800 px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="rounded-xl bg-indigo-600 px-5 py-2 text-xs font-bold text-white hover:bg-indigo-700 transition shadow-md shadow-indigo-600/10"
            >
              Cadastrar Patrimônio
            </button>
          </div>
        </form>
      )}

      {/* Edição form */}
      {editingItem && (
        <form onSubmit={handleSubmitEdit} className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-amber-100 dark:border-amber-950/40 shadow-md space-y-4" id="form-edit-patrimonio">
          <div className="border-b pb-3 border-slate-100 dark:border-slate-800 flex justify-between items-center gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <div>
                <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm">
                  Editar Patrimônio: <span className="text-amber-600">{editingItem.codigoPatrimonial}</span>
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Modificações no registro de bens geram auditoria permanente.</p>
              </div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 text-[10px] font-extrabold border border-amber-200/60 dark:border-amber-900/40">
                <ShieldCheck className="h-3.5 w-3.5 text-amber-500" />
                Titularidade: Igreja Sede
              </span>
            </div>
            <button type="button" onClick={() => setEditingItem(null)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Selo Somente Leitura: Titularidade Patrimonial */}
          <div className="bg-amber-50/70 dark:bg-amber-950/30 p-3.5 rounded-xl border border-amber-100 dark:border-amber-900/40 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2.5">
              <Building className="h-4.5 w-4.5 text-amber-600 dark:text-amber-400 shrink-0" />
              <div>
                <span className="text-[10px] uppercase font-extrabold text-amber-900 dark:text-amber-300 block tracking-wider">Titularidade Patrimonial</span>
                <p className="font-bold text-slate-800 dark:text-slate-200">
                  Proprietário: <span className="font-extrabold text-amber-700 dark:text-amber-300">Igreja Evangélica Assembleia de Deus Brás PB</span>
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-4 border-t md:border-t-0 md:border-l border-amber-200 dark:border-amber-900/60 pt-2 md:pt-0 md:pl-3">
              <div className="flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-slate-500 shrink-0" />
                <div>
                  <span className="text-[10px] uppercase font-extrabold text-slate-400 block tracking-wider">Unidade Responsável</span>
                  <p className="font-extrabold text-slate-700 dark:text-slate-200">
                    {getFilialName(editingItem.filialId) || currentFilial.name}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 border-l border-amber-200 dark:border-amber-900/60 pl-3">
                <UserIcon className="h-4 w-4 text-slate-500 shrink-0" />
                <div>
                  <span className="text-[10px] uppercase font-extrabold text-slate-400 block tracking-wider">Responsável Local</span>
                  <p className="font-extrabold text-slate-700 dark:text-slate-200">
                    {currentFilial.tesoureiroLocal || 'Tesoureiro da Congregação'}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2 space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Descrição do Bem *</label>
              <input
                type="text"
                required
                value={editingItem.descricao}
                onChange={(e) => setEditingItem({ ...editingItem, descricao: e.target.value })}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Categoria *</label>
              <select
                value={editingItem.categoria}
                onChange={(e) => setEditingItem({ ...editingItem, categoria: e.target.value })}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {patrimonioCategories.map(cat => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Unidade Responsável *</label>
              {isSedeUser ? (
                <select
                  value={editingItem.filialId}
                  onChange={(e) => setEditingItem({ ...editingItem, filialId: e.target.value })}
                  className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="SEDE">Igreja Sede - Central</option>
                  {obterCongregacoesAtivas(listFiliais).map(f => (
                    <option key={f.id} value={f.id}>{f.name}</option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  readOnly
                  value={getFilialName(editingItem.filialId)}
                  className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-2.5 text-slate-500 font-semibold focus:outline-none"
                />
              )}
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Departamento / Sala *</label>
              <input
                type="text"
                required
                value={editingItem.departamento}
                onChange={(e) => setEditingItem({ ...editingItem, departamento: e.target.value })}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Situação *</label>
              <select
                value={editingItem.situacao}
                onChange={(e) => setEditingItem({ ...editingItem, situacao: e.target.value as PatrimonioSituacao })}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="Ativo">Ativo</option>
                <option value="Manutenção">Manutenção</option>
                <option value="Baixado">Baixado</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Estado de Conservação</label>
              <select
                value={editingItem.estadoConservacao || 'Não avaliado'}
                onChange={(e) => setEditingItem({ ...editingItem, estadoConservacao: e.target.value as EstadoConservacaoBem })}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="Não avaliado">Não avaliado</option>
                <option value="Novo">Novo</option>
                <option value="Excelente">Excelente</option>
                <option value="Bom">Bom</option>
                <option value="Regular">Regular</option>
                <option value="Danificado">Danificado</option>
                <option value="Sucata">Sucata</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Data de Aquisição *</label>
              <input
                type="date"
                required
                value={editingItem.dataAquisicao}
                onChange={(e) => setEditingItem({ ...editingItem, dataAquisicao: e.target.value })}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Valor de Aquisição (R$) *</label>
              <input
                type="number"
                step="0.01"
                required
                value={editingItem.valorAquisicao}
                onChange={(e) => setEditingItem({ ...editingItem, valorAquisicao: Number(e.target.value) })}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Número de Série */}
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Número de Série / Service Tag</label>
              <input
                type="text"
                placeholder="Ex: CN-0XG215-70163, Service Tag Dell..."
                value={editingItem.numeroSerie || ''}
                onChange={(e) => setEditingItem({ ...editingItem, numeroSerie: e.target.value })}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            {/* Fornecedor */}
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Fornecedor / Origem</label>
              <input
                type="text"
                placeholder="Ex: Dell Computadores, Kalunga, etc."
                value={editingItem.fornecedor || ''}
                onChange={(e) => setEditingItem({ ...editingItem, fornecedor: e.target.value })}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          {/* Localização Física Detalhada */}
          <div className="border-t pt-4 border-slate-100 dark:border-slate-800 space-y-3">
            <h4 className="text-xs font-bold text-slate-700 dark:text-slate-350 flex items-center gap-1.5 uppercase tracking-wider">
              <MapPin className="h-3.5 w-3.5 text-indigo-500" />
              Localização Física Detalhada (Endereço do Inventário)
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Prédio / Bloco</label>
                <input
                  type="text"
                  placeholder="Ex: Bloco Administrativo, Templo"
                  value={editingItem.predio || ''}
                  onChange={(e) => setEditingItem({ ...editingItem, predio: e.target.value })}
                  className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Sala / Ambiente</label>
                <input
                  type="text"
                  placeholder="Ex: Sala Financeira, Gabinete"
                  value={editingItem.sala || ''}
                  onChange={(e) => setEditingItem({ ...editingItem, sala: e.target.value })}
                  className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Armário / Estante</label>
                <input
                  type="text"
                  placeholder="Ex: Armário 02, Estante de Livros"
                  value={editingItem.armario || ''}
                  onChange={(e) => setEditingItem({ ...editingItem, armario: e.target.value })}
                  className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Prateleira / Gaveta</label>
                <input
                  type="text"
                  placeholder="Ex: Prateleira Superior, Gaveta 3"
                  value={editingItem.prateleira || ''}
                  onChange={(e) => setEditingItem({ ...editingItem, prateleira: e.target.value })}
                  className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>
          </div>

          {/* Detalhes de Guarda e Responsabilidade */}
          <div className="border-t pt-4 border-slate-100 dark:border-slate-800 space-y-3">
            <h4 className="text-xs font-bold text-slate-700 dark:text-slate-350 flex items-center gap-1.5 uppercase tracking-wider">
              <UserCheck className="h-3.5 w-3.5 text-indigo-500" />
              Detentor de Guarda / Responsável Atual
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="space-y-1 md:col-span-2">
                <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Nome do Responsável</label>
                <input
                  type="text"
                  placeholder="Ex: Pr. João Silva, Maria Oliveira"
                  value={editingItem.responsavel || ''}
                  onChange={(e) => setEditingItem({ ...editingItem, responsavel: e.target.value })}
                  className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Cargo / Função</label>
                <input
                  type="text"
                  placeholder="Ex: Secretário, Pastor Filial"
                  value={editingItem.responsavelCargo || ''}
                  onChange={(e) => setEditingItem({ ...editingItem, responsavelCargo: e.target.value })}
                  className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Telefone</label>
                <input
                  type="text"
                  placeholder="Ex: (83) 99999-9999"
                  value={editingItem.responsavelTelefone || ''}
                  onChange={(e) => setEditingItem({ ...editingItem, responsavelTelefone: e.target.value })}
                  className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Data de Entrega / Posse</label>
                <input
                  type="date"
                  value={editingItem.dataEntrega || ''}
                  onChange={(e) => setEditingItem({ ...editingItem, dataEntrega: e.target.value })}
                  className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              
              {/* Termo de Responsabilidade File Upload */}
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Termo de Responsabilidade Assinado</label>
                <div className="flex items-center gap-2">
                  <label className="flex-1 flex items-center justify-between border border-dashed border-slate-200 dark:border-slate-800 rounded-xl p-2 bg-slate-50/50 dark:bg-slate-950/30 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-900 transition">
                    <span className="text-xs text-slate-500 truncate max-w-[200px]">
                      {editingItem.termoResponsabilidadeNome || 'Anexar PDF / Imagem do Termo...'}
                    </span>
                    <Paperclip className="h-4 w-4 text-slate-400 animate-pulse" />
                    <input
                      type="file"
                      accept=".pdf,image/*"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          setIsUploading(true);
                          try {
                            const res = await databaseService.uploadComprovante(file);
                            setEditingItem(prev => prev ? ({
                              ...prev,
                              termoResponsabilidadeUrl: res.url,
                              termoResponsabilidadeNome: res.name
                            }) : null);
                          } catch (err) {
                            alert('Erro ao carregar o termo de responsabilidade.');
                          } finally {
                            setIsUploading(false);
                          }
                        }
                      }}
                      className="hidden"
                    />
                  </label>
                  {editingItem.termoResponsabilidadeUrl && (
                    <button
                      type="button"
                      onClick={() => setEditingItem({ ...editingItem, termoResponsabilidadeUrl: undefined, termoResponsabilidadeNome: undefined })}
                      className="p-2.5 rounded-xl border border-red-200 bg-red-50 text-red-600 dark:border-red-950/40 dark:bg-red-950/20 dark:text-red-400 hover:bg-red-100 transition animate-fade-in"
                      title="Remover anexo"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Galeria de Fotos do Bem (Até 5 Fotos) */}
          <div className="border-t pt-4 border-slate-100 dark:border-slate-800 space-y-3">
            <h4 className="text-xs font-bold text-slate-700 dark:text-slate-350 flex items-center gap-1.5 uppercase tracking-wider">
              <Camera className="h-3.5 w-3.5 text-indigo-500" />
              Fotos do Patrimônio (Rastreamento Visual — Máx. 5 Imagens)
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3.5">
              {[
                { label: 'Foto Frente', key: 'fotoFrenteUrl' as const },
                { label: 'Foto Traseira', key: 'fotoTraseiraUrl' as const },
                { label: 'Número de Série', key: 'fotoNumeroSerieUrl' as const },
                { label: 'Etiqueta Patrimonial', key: 'fotoEtiquetaUrl' as const },
                { label: 'Nota Fiscal / Extra', key: 'fotoExtraUrl' as const }
              ].map((imgField) => {
                const currentUrl = editingItem[imgField.key];
                return (
                  <div key={imgField.key} className="flex flex-col items-center p-3 bg-slate-50 dark:bg-slate-950/40 border border-slate-150 dark:border-slate-800/80 rounded-xl text-center space-y-2 relative">
                    <p className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400">{imgField.label}</p>
                    
                    {currentUrl ? (
                      <div className="relative w-full aspect-video rounded-lg overflow-hidden border border-slate-200 dark:border-slate-800 group">
                        <img src={currentUrl} alt={imgField.label} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                        <button
                          type="button"
                          onClick={() => setEditingItem({ ...editingItem, [imgField.key]: undefined })}
                          className="absolute top-1 right-1 p-1 bg-red-600 hover:bg-red-700 text-white rounded-md shadow transition"
                          title="Excluir imagem"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ) : (
                      <label className="w-full aspect-video rounded-lg border border-dashed border-slate-200 dark:border-slate-800 hover:border-indigo-400 bg-white dark:bg-slate-900 flex flex-col items-center justify-center cursor-pointer transition">
                        <UploadCloud className="h-4 w-4 text-slate-400" />
                        <span className="text-[9px] font-bold text-slate-400 mt-1">Carregar</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (file) {
                              setIsUploading(true);
                              try {
                                const res = await databaseService.uploadComprovante(file);
                                setEditingItem(prev => prev ? ({ ...prev, [imgField.key]: res.url }) : null);
                              } catch (err) {
                                alert('Erro ao carregar imagem.');
                              } finally {
                                setIsUploading(false);
                              }
                            }
                          }}
                          className="hidden"
                        />
                      </label>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="space-y-1 border-t pt-4 border-slate-100 dark:border-slate-800">
            <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Observações / Detalhes de Nota Fiscal</label>
            <textarea
              rows={3}
              value={editingItem.observacoes || ''}
              onChange={(e) => setEditingItem({ ...editingItem, observacoes: e.target.value })}
              className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setEditingItem(null)}
              className="rounded-xl border border-slate-200 dark:border-slate-800 px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="rounded-xl bg-amber-600 px-5 py-2 text-xs font-bold text-white hover:bg-amber-700 transition shadow-md"
            >
              Salvar Alterações
            </button>
          </div>
        </form>
      )}

      {/* Visualização de Detalhes */}
      {viewingItem && (
        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-md space-y-6" id="view-patrimonio">
          <div className="border-b pb-3 border-slate-100 dark:border-slate-800 flex justify-between items-center">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className={`inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border ${getSituacaoColor(viewingItem.situacao)} uppercase tracking-wider`}>
                  {viewingItem.situacao}
                </span>
                <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
                  Ficha do Bem — {viewingItem.codigoPatrimonial}
                </span>
              </div>
              <h3 className="font-extrabold text-slate-800 dark:text-slate-100 text-base">
                {viewingItem.codigoPatrimonial} — {viewingItem.descricao}
              </h3>
            </div>
            <button type="button" onClick={handleCloseViewingItem} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200" title="Fechar Detalhes" aria-label="Fechar Detalhes">
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Coluna da Esquerda: Informações Gerais */}
            <div className="lg:col-span-2 space-y-4">
              
              {/* Bloco Institucional de Governança e Ciência do Dirigente Local (Versão 1.1) */}
              {(() => {
                const govState: DirigenteGovernancaState = viewingItem.governancaDirigente || {
                  cienciaStatus: viewingItem.vistoDirigenteLocal ? 'Ciência Concedida' : 'Pendente',
                  cienciaAssinatura: viewingItem.vistoDirigenteLocal ? {
                    nome: viewingItem.dirigenteNomeVisto || 'Dirigente da Congregação',
                    cargo: 'Dirigente da Congregação',
                    usuario: 'dirigente@adbras.org.br',
                    dataHora: viewingItem.dataVistoDirigente || new Date().toLocaleDateString('pt-BR'),
                    unidadeId: viewingItem.filialId,
                    deviceId: 'DEV-LEGACY',
                    sessionId: 'SES-LEGACY',
                    origem: 'WEB'
                  } : undefined,
                  aprovacaoStatus: 'Pendente'
                };

                const canGiveGovAction = currentUser.role === 'DIRIGENTE_LOCAL' || currentUser.role === 'PASTOR' || currentUser.role === 'ADMIN';

                return (
                  <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3 text-xs">
                    <div className="flex items-center justify-between border-b pb-2 dark:border-slate-800">
                      <div className="flex items-center gap-2">
                        <ShieldCheck className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                        <span className="font-bold text-slate-800 dark:text-slate-100 uppercase tracking-wider text-[11px]">
                          Governança & Ciência do Dirigente Local
                        </span>
                      </div>
                      <span className="text-[10px] font-semibold text-slate-400 bg-slate-200/60 dark:bg-slate-800 px-2 py-0.5 rounded-full">
                        v1.1.0-RC1
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {/* Bloco 1: CIÊNCIA DO DIRIGENTE */}
                      <div className={`p-3 rounded-xl border transition ${
                        govState.cienciaStatus === 'Ciência Concedida'
                          ? 'bg-emerald-50/70 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/60'
                          : govState.cienciaStatus === 'Ciência Revogada'
                          ? 'bg-rose-50/70 dark:bg-rose-950/20 border-rose-200 dark:border-rose-800/60'
                          : 'bg-amber-50/70 dark:bg-amber-950/20 border-amber-200 dark:border-amber-800/60'
                      }`}>
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="font-bold uppercase text-[10px] text-slate-600 dark:text-slate-300">
                            1. Ciência do Dirigente
                          </span>
                          <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                            govState.cienciaStatus === 'Ciência Concedida'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300'
                              : govState.cienciaStatus === 'Ciência Revogada'
                              ? 'bg-rose-100 text-rose-800 dark:bg-rose-900/60 dark:text-rose-300'
                              : 'bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-300'
                          }`}>
                            {govState.cienciaStatus}
                          </span>
                        </div>

                        {govState.cienciaStatus === 'Ciência Concedida' && govState.cienciaAssinatura && (
                          <div className="space-y-1 text-[11px] text-emerald-900 dark:text-emerald-300">
                            <p className="font-semibold flex items-center gap-1">
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                              ✓ {govState.cienciaAssinatura.nome} ({govState.cienciaAssinatura.cargo})
                            </p>
                            <p className="text-[10px] text-slate-500 dark:text-slate-400">
                              Data/Hora: {govState.cienciaAssinatura.dataHora}
                            </p>
                          </div>
                        )}

                        {govState.cienciaStatus === 'Pendente' && (
                          <p className="text-[11px] text-amber-800 dark:text-amber-300 flex items-center gap-1.5 py-1">
                            <AlertCircle className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                            Pendente de ciência do Dirigente Local
                          </p>
                        )}

                        <div className="mt-2 pt-2 border-t border-slate-200/60 dark:border-slate-800 flex items-center gap-2">
                          {canGiveGovAction ? (
                            <>
                              {govState.cienciaStatus !== 'Ciência Concedida' ? (
                                <button
                                  type="button"
                                  onClick={() => handleGiveCienciaPatrimonio(viewingItem)}
                                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 text-xs font-bold transition shadow-sm"
                                >
                                  <ShieldCheck className="h-3.5 w-3.5" />
                                  Conceder Ciência
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleRevokePatrimonio(viewingItem, 'CIÊNCIA')}
                                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 px-2 py-1 text-[10px] font-bold transition"
                                >
                                  Revogar Ciência
                                </button>
                              )}
                            </>
                          ) : (
                            <span className="text-[10px] text-slate-400 italic">
                              Ação restrita ao Dirigente Local ou Pastor Presidente.
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Bloco 2: APROVAÇÃO DO DIRIGENTE */}
                      <div className={`p-3 rounded-xl border transition ${
                        govState.aprovacaoStatus === 'Aprovado'
                          ? 'bg-indigo-50/70 dark:bg-indigo-950/20 border-indigo-200 dark:border-indigo-800/60'
                          : govState.aprovacaoStatus === 'Reprovado' || govState.aprovacaoStatus === 'Aprovação Revogada'
                          ? 'bg-rose-50/70 dark:bg-rose-950/20 border-rose-200 dark:border-rose-800/60'
                          : 'bg-slate-100/70 dark:bg-slate-950/40 border-slate-200 dark:border-slate-800'
                      }`}>
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="font-bold uppercase text-[10px] text-slate-600 dark:text-slate-300">
                            2. Aprovação do Dirigente
                          </span>
                          <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                            govState.aprovacaoStatus === 'Aprovado'
                              ? 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/60 dark:text-indigo-300'
                              : govState.aprovacaoStatus === 'Reprovado' || govState.aprovacaoStatus === 'Aprovação Revogada'
                              ? 'bg-rose-100 text-rose-800 dark:bg-rose-900/60 dark:text-rose-300'
                              : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                          }`}>
                            {govState.aprovacaoStatus}
                          </span>
                        </div>

                        {govState.aprovacaoStatus === 'Aprovado' && govState.aprovacaoAssinatura && (
                          <div className="space-y-1 text-[11px] text-indigo-900 dark:text-indigo-300">
                            <p className="font-semibold flex items-center gap-1">
                              <CheckCircle2 className="h-3.5 w-3.5 text-indigo-600" />
                              ✓ Autorizado por {govState.aprovacaoAssinatura.nome} ({govState.aprovacaoAssinatura.cargo})
                            </p>
                          </div>
                        )}

                        {govState.aprovacaoStatus === 'Pendente' && (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 py-1">
                            Aguardando validação do Dirigente.
                          </p>
                        )}

                        <div className="mt-2 pt-2 border-t border-slate-200/60 dark:border-slate-800 flex items-center gap-2">
                          {canGiveGovAction ? (
                            <>
                              {govState.aprovacaoStatus !== 'Aprovado' ? (
                                <div className="flex items-center gap-2 w-full">
                                  <button
                                    type="button"
                                    onClick={() => handleGiveAprovacaoPatrimonio(viewingItem, true)}
                                    className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white px-2.5 py-1 text-xs font-bold transition shadow-sm"
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    Aprovar
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleGiveAprovacaoPatrimonio(viewingItem, false)}
                                    className="inline-flex items-center justify-center gap-1 rounded-lg bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 px-2.5 py-1 text-xs font-bold transition"
                                  >
                                    <XCircle className="h-3.5 w-3.5" />
                                    Reprovar
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleRevokePatrimonio(viewingItem, 'APROVAÇÃO')}
                                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 px-2 py-1 text-[10px] font-bold transition"
                                >
                                  Revogar Aprovação
                                </button>
                              )}
                            </>
                          ) : (
                            <span className="text-[10px] text-slate-400 italic">
                              Ação restrita ao Dirigente Local ou Pastor Presidente.
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-3.5 bg-slate-50 dark:bg-slate-950/40 rounded-xl border border-slate-100 dark:border-slate-800/80">
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Categoria</p>
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-200 mt-0.5">{viewingItem.categoria}</p>
                </div>
                <div className="p-3.5 bg-slate-50 dark:bg-slate-950/40 rounded-xl border border-slate-100 dark:border-slate-800/80">
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Unidade Responsável</p>
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-200 mt-0.5 truncate" title={getFilialName(viewingItem.filialId)}>
                    {getFilialName(viewingItem.filialId)}
                  </p>
                </div>
                <div className="p-3.5 bg-slate-50 dark:bg-slate-950/40 rounded-xl border border-slate-100 dark:border-slate-800/80">
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Departamento / Local</p>
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-200 mt-0.5">{viewingItem.departamento}</p>
                </div>
                <div className="p-3.5 bg-slate-50 dark:bg-slate-950/40 rounded-xl border border-slate-100 dark:border-slate-800/80">
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Valor de Aquisição</p>
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-200 mt-0.5">
                    {viewingItem.valorAquisicao.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-3.5 bg-slate-50 dark:bg-slate-950/40 rounded-xl border border-slate-100 dark:border-slate-800/80">
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Data de Aquisição</p>
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-200 mt-0.5">
                    {new Date(viewingItem.dataAquisicao).toLocaleDateString('pt-BR')}
                  </p>
                </div>
                <div className="p-3.5 bg-slate-50 dark:bg-slate-950/40 rounded-xl border border-slate-100 dark:border-slate-800/80">
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Número de Série / Service Tag</p>
                  <p className="text-xs font-bold text-indigo-650 dark:text-indigo-400 mt-0.5 font-mono">
                    {viewingItem.numeroSerie || 'Não Cadastrado'}
                  </p>
                </div>
              </div>

              {/* Localização Física Detalhada */}
              {(viewingItem.predio || viewingItem.sala || viewingItem.armario || viewingItem.prateleira) && (
                <div className="p-3.5 bg-slate-50 dark:bg-slate-950/40 rounded-xl border border-slate-100 dark:border-slate-800/80 space-y-1.5">
                  <p className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-indigo-500" />
                    Endereço Detalhado de Inventário
                  </p>
                  <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300">
                    <span className="bg-slate-100 dark:bg-slate-900 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-800">
                      Unidade: {viewingItem.filialId === 'SEDE' ? 'Sede' : getFilialName(viewingItem.filialId)}
                    </span>
                    {viewingItem.predio && (
                      <>
                        <span className="text-slate-400">➔</span>
                        <span className="bg-indigo-50/50 dark:bg-indigo-950/20 text-indigo-600 dark:text-indigo-400 px-2.5 py-1 rounded-lg border border-indigo-100/35">
                          Prédio: {viewingItem.predio}
                        </span>
                      </>
                    )}
                    {viewingItem.sala && (
                      <>
                        <span className="text-slate-400">➔</span>
                        <span className="bg-indigo-50/50 dark:bg-indigo-950/20 text-indigo-600 dark:text-indigo-400 px-2.5 py-1 rounded-lg border border-indigo-100/35">
                          Sala: {viewingItem.sala}
                        </span>
                      </>
                    )}
                    {viewingItem.armario && (
                      <>
                        <span className="text-slate-400">➔</span>
                        <span className="bg-slate-100 dark:bg-slate-900 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-800">
                          Armário: {viewingItem.armario}
                        </span>
                      </>
                    )}
                    {viewingItem.prateleira && (
                      <>
                        <span className="text-slate-400">➔</span>
                        <span className="bg-slate-100 dark:bg-slate-900 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-800">
                          Prateleira: {viewingItem.prateleira}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* Detentor de Guarda / Responsável Atual */}
              {viewingItem.responsavel && (
                <div className="p-4 bg-indigo-50/10 dark:bg-indigo-950/10 border border-indigo-150/40 dark:border-indigo-900/30 rounded-xl space-y-2">
                  <p className="text-[10px] font-extrabold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider flex items-center gap-1.5">
                    <UserCheck className="h-3.5 w-3.5" />
                    Detentor de Guarda / Responsável Atual
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-xs pt-1">
                    <div>
                      <p className="text-[9px] text-slate-400 font-bold uppercase">Nome do Responsável</p>
                      <p className="font-bold text-slate-800 dark:text-slate-200 mt-0.5">{viewingItem.responsavel}</p>
                    </div>
                    {viewingItem.responsavelCargo && (
                      <div>
                        <p className="text-[9px] text-slate-400 font-bold uppercase">Cargo / Função</p>
                        <p className="font-medium text-slate-700 dark:text-slate-300 mt-0.5">{viewingItem.responsavelCargo}</p>
                      </div>
                    )}
                    {viewingItem.responsavelTelefone && (
                      <div>
                        <p className="text-[9px] text-slate-400 font-bold uppercase">Contato / Telefone</p>
                        <p className="font-medium text-slate-700 dark:text-slate-350 mt-0.5">{viewingItem.responsavelTelefone}</p>
                      </div>
                    )}
                    {viewingItem.dataEntrega && (
                      <div>
                        <p className="text-[9px] text-slate-400 font-bold uppercase">Data de Entrega</p>
                        <p className="font-medium text-slate-700 dark:text-slate-350 mt-0.5">
                          {new Date(viewingItem.dataEntrega + 'T00:00:00').toLocaleDateString('pt-BR')}
                        </p>
                      </div>
                    )}
                    {viewingItem.termoResponsabilidadeUrl && (
                      <div className="sm:col-span-2 md:col-span-4 p-2 bg-white dark:bg-slate-900/40 border border-indigo-100 dark:border-indigo-950/40 rounded-lg flex items-center justify-between">
                        <div>
                          <p className="text-[9px] text-slate-400 font-bold uppercase">Termo de Responsabilidade Ativo</p>
                          <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 truncate max-w-xs block">
                            {viewingItem.termoResponsabilidadeNome || 'Termo de Responsabilidade Assinado'}
                          </span>
                        </div>
                        <a
                          href={viewingItem.termoResponsabilidadeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-3 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-600 dark:bg-indigo-950/30 dark:hover:bg-indigo-950/50 dark:text-indigo-400 text-xs font-bold rounded-lg border border-indigo-200 dark:border-indigo-900 transition"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          Visualizar Documento
                        </a>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Botão de Transferência e Histórico de Transferências */}
              <div className="p-4 bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-xl space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <p className="text-[10px] font-extrabold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                    <ArrowLeftRight className="h-3.5 w-3.5 text-indigo-500" />
                    Rastreamento de Transferências Patrimoniais
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setTransferringItem(viewingItem);
                      setTransferData({
                        novoResponsavel: '',
                        novoCargo: '',
                        novoTelefone: '',
                        motivo: '',
                        dataTransferencia: new Date().toISOString().split('T')[0],
                        documentoUrl: '',
                        documentoNome: ''
                      });
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-lg shadow-sm transition"
                  >
                    <ArrowLeftRight className="h-3 w-3" />
                    Transferir Bem
                  </button>
                </div>

                {viewingItem.transferencias && viewingItem.transferencias.length > 0 ? (
                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {viewingItem.transferencias.map((trans, idx) => (
                      <div key={trans.id || idx} className="p-2.5 bg-white dark:bg-slate-900 border border-slate-150 dark:border-slate-800/80 rounded-lg space-y-1 text-xs animate-fade-in">
                        <div className="flex items-center justify-between text-[10px] text-slate-400">
                          <span className="font-bold flex items-center gap-1">
                            <History className="h-3 w-3" />
                            Transferência #{viewingItem.transferencias!.length - idx}
                          </span>
                          <span className="font-semibold">
                            {new Date(trans.dataTransferencia + 'T00:00:00').toLocaleDateString('pt-BR')}
                          </span>
                        </div>
                        <p className="text-slate-700 dark:text-slate-300">
                          De: <strong className="text-slate-900 dark:text-slate-100">{trans.origemResponsavel}</strong> {trans.origemCargo ? `(${trans.origemCargo})` : ''} ➔ Para: <strong className="text-slate-900 dark:text-slate-100">{trans.destinoResponsavel}</strong> {trans.destinoCargo ? `(${trans.destinoCargo})` : ''}
                        </p>
                        <p className="text-slate-550 dark:text-slate-400 italic text-[11px]">
                          <strong>Motivo:</strong> {trans.motivo}
                        </p>
                        {trans.documentoUrl && (
                          <div className="pt-1">
                            <a
                              href={trans.documentoUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[10px] text-indigo-600 hover:underline font-bold"
                            >
                              <Paperclip className="h-3 w-3" />
                              {trans.documentoNome || 'Ver Termo de Transferência'}
                            </a>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-slate-400 italic text-xs">
                    Nenhuma transferência realizada ainda. O detentor original continua sendo o responsável cadastrado.
                  </p>
                )}
              </div>

              {/* Controle de Empréstimos entre Filiais */}
              <div className="bg-slate-50 dark:bg-slate-950/20 p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b pb-2 border-slate-200 dark:border-slate-800">
                  <div>
                    <p className="text-[11px] font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400 flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5" />
                      Empréstimos entre Filiais / Congregações
                    </p>
                    <p className="text-[10px] text-slate-405 mt-0.5">Rastreamento de movimentações temporárias da gestão</p>
                  </div>
                  <div>
                    {viewingItem.emprestimoAtivo ? (
                      <span className="inline-flex px-2 py-0.5 rounded-full text-[9px] font-extrabold bg-blue-50 text-blue-700 border border-blue-200 uppercase dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-900/40">
                        🔄 Emprestado Ativo
                      </span>
                    ) : (
                      <span className="inline-flex px-2 py-0.5 rounded-full text-[9px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200 uppercase dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900/40">
                        🏠 Na Unidade de Origem
                      </span>
                    )}
                  </div>
                </div>

                {/* Se houver empréstimo ativo, exibe resumo em destaque */}
                {viewingItem.emprestimoAtivo && (
                  <div className="p-3 bg-blue-50/50 dark:bg-blue-950/20 rounded-xl border border-blue-100 dark:border-blue-900/40 space-y-2">
                    <p className="text-xs font-bold text-blue-800 dark:text-blue-300">Detalhes do Empréstimo em Curso:</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 text-[11px] text-slate-600 dark:text-slate-350">
                      <p><strong>Destino:</strong> {getFilialName(viewingItem.emprestimoAtivo.filialDestinoId)}</p>
                      <p><strong>Recebedor:</strong> {viewingItem.emprestimoAtivo.responsavelDestino}</p>
                      <p><strong>Contato:</strong> {viewingItem.emprestimoAtivo.destinoTelefone || 'Não informado'}</p>
                      <p><strong>Retirada:</strong> {new Date(viewingItem.emprestimoAtivo.dataEmprestimo + 'T00:00:00').toLocaleDateString('pt-BR')}</p>
                      <p className="sm:col-span-2">
                        <strong>Previsão de Devolução:</strong> {new Date(viewingItem.emprestimoAtivo.dataPrevisaoDevolucao + 'T00:00:00').toLocaleDateString('pt-BR')} 
                        {new Date(viewingItem.emprestimoAtivo.dataPrevisaoDevolucao + 'T00:00:00') < new Date() && (
                          <span className="text-red-600 font-extrabold ml-1.5 animate-pulse">(ATRASADO)</span>
                        )}
                      </p>
                      <p className="sm:col-span-2 italic"><strong>Motivo:</strong> {viewingItem.emprestimoAtivo.motivo}</p>
                    </div>
                  </div>
                )}

                {/* Ações de Empréstimo */}
                <div className="flex justify-end pt-1">
                  {viewingItem.emprestimoAtivo ? (
                    <button
                      type="button"
                      onClick={() => {
                        setLoaningItem(viewingItem);
                        setLoanData({
                          filialDestinoId: viewingItem.emprestimoAtivo!.filialDestinoId,
                          responsavelDestino: viewingItem.emprestimoAtivo!.responsavelDestino,
                          destinoTelefone: viewingItem.emprestimoAtivo!.destinoTelefone || '',
                          dataEmprestimo: viewingItem.emprestimoAtivo!.dataEmprestimo,
                          dataPrevisaoDevolucao: viewingItem.emprestimoAtivo!.dataPrevisaoDevolucao,
                          motivo: viewingItem.emprestimoAtivo!.motivo,
                          observacoes: viewingItem.emprestimoAtivo!.observacoes || ''
                        });
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg shadow-sm transition cursor-pointer"
                    >
                      <Clock className="h-3 w-3" />
                      Registrar Devolução
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setLoaningItem(viewingItem);
                        const firstDest = listFiliais.find(f => f.id !== viewingItem.filialId)?.id || 'SEDE';
                        setLoanData({
                          filialDestinoId: firstDest,
                          responsavelDestino: '',
                          destinoTelefone: '',
                          dataEmprestimo: new Date().toISOString().split('T')[0],
                          dataPrevisaoDevolucao: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
                          motivo: '',
                          observacoes: ''
                        });
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg shadow-sm transition cursor-pointer"
                    >
                      <Share2 className="h-3 w-3" />
                      Emprestar Bem para outra Congregação
                    </button>
                  )}
                </div>

                {/* Histórico completo de empréstimos */}
                <div className="space-y-2">
                  <p className="text-[11px] font-extrabold text-slate-500 uppercase">Histórico de Empréstimos</p>
                  {viewingItem.emprestimos && viewingItem.emprestimos.length > 0 ? (
                    <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                      {viewingItem.emprestimos.map((emp, idx) => (
                        <div key={emp.id || idx} className="p-2.5 bg-white dark:bg-slate-900 border border-slate-150 dark:border-slate-800/80 rounded-lg space-y-1 text-xs animate-fade-in">
                          <div className="flex items-center justify-between text-[10px] text-slate-400">
                            <span className="font-bold flex items-center gap-1">
                              <History className="h-3 w-3" />
                              Registro #{viewingItem.emprestimos!.length - idx}
                            </span>
                            <span className={`font-extrabold px-1.5 py-0.2 rounded text-[8px] ${
                              emp.status === 'Devolvido' 
                                ? 'bg-emerald-50 text-emerald-750 border border-emerald-150 dark:bg-emerald-950/30 dark:text-emerald-450'
                                : 'bg-blue-50 text-blue-750 border border-blue-150 dark:bg-blue-950/30 dark:text-blue-450'
                            }`}>
                              {emp.status}
                            </span>
                          </div>
                          <p className="text-slate-700 dark:text-slate-300">
                            Para: <strong className="text-slate-900 dark:text-slate-100">{getFilialName(emp.filialDestinoId)}</strong> ({emp.responsavelDestino})
                          </p>
                          <p className="text-[10.5px] text-slate-500">
                            <strong>Período:</strong> {new Date(emp.dataEmprestimo + 'T00:00:00').toLocaleDateString('pt-BR')} até {new Date(emp.dataPrevisaoDevolucao + 'T00:00:00').toLocaleDateString('pt-BR')}
                            {emp.dataDevolucao && ` (Devolvido em: ${new Date(emp.dataDevolucao + 'T00:00:00').toLocaleDateString('pt-BR')})`}
                          </p>
                          {emp.observacoes && (
                            <p className="text-[10.5px] text-slate-500">
                              <strong>Obs Devolução:</strong> {emp.observacoes}
                            </p>
                          )}
                          <p className="text-slate-550 dark:text-slate-400 italic text-[11px]">
                            <strong>Finalidade:</strong> {emp.motivo}
                          </p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-slate-400 italic text-xs">Nenhum empréstimo registrado para este bem ainda.</p>
                  )}
                </div>
              </div>

              {/* Galeria de Fotos do Bem (Rastreamento Visual SSOT no Perfil Sede) */}
              <div className="p-4 bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-xl space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-[10px] font-extrabold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                    <Camera className="h-3.5 w-3.5 text-indigo-500" />
                    Evidência Fotográfica do Bem
                  </p>
                  {viewingFotos.length > 0 && (
                    <span className="text-[11px] font-bold text-slate-500">
                      📷 {viewingFotos.length > 1 ? `${viewingFotos.length} fotos anexadas` : '1 foto anexada'}
                    </span>
                  )}
                </div>

                {isLoadingViewingFotos ? (
                  <div className="w-full h-48 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-400 flex flex-col items-center justify-center border border-dashed border-slate-300 dark:border-slate-700 animate-pulse space-y-2">
                    <Loader2 className="w-6 h-6 animate-spin text-indigo-500" />
                    <span className="text-xs font-bold text-slate-600 dark:text-slate-300">Carregando evidência fotográfica privada...</span>
                  </div>
                ) : viewingFotos.length > 0 && activeFoto?.fotoUrl ? (
                  <div className="space-y-2.5">
                    {/* Contêiner da Fotografia com visualização não cortada e clique para ampliar */}
                    <div 
                      onClick={() => setIsEnlargedViewerOpen(true)}
                      className="w-full h-56 bg-slate-950/5 dark:bg-black/40 rounded-xl border border-slate-200 dark:border-slate-700 relative overflow-hidden group flex items-center justify-center select-none cursor-pointer"
                      title="Clique para ampliar fotografia em tela cheia"
                    >
                      <img 
                        src={activeFoto.fotoUrl} 
                        alt={viewingItem.descricao} 
                        referrerPolicy="no-referrer"
                        onError={() => handleImageError(safeActiveFotoIndex)}
                        className="max-w-full max-h-full object-contain p-1 transition group-hover:scale-[1.02]"
                      />

                      {/* Indicador Foto X de Y */}
                      {viewingFotos.length > 1 && (
                        <div className="absolute top-2.5 left-2.5 px-2.5 py-1 bg-slate-900/80 text-white rounded-lg text-[10px] font-extrabold backdrop-blur-xs shadow-xs pointer-events-none">
                          Foto {safeActiveFotoIndex + 1} de {viewingFotos.length}
                        </div>
                      )}

                      {/* Botão / Overlay de Ampliar */}
                      <div className="absolute bottom-2.5 right-2.5 px-2.5 py-1 bg-slate-900/80 text-white rounded-lg text-[10px] font-bold flex items-center gap-1 backdrop-blur-xs shadow-xs pointer-events-none group-hover:bg-indigo-600 transition">
                        <ZoomIn className="w-3 h-3" />
                        <span>Ampliar</span>
                      </div>

                      {/* Navegação Rápida Anterior / Próxima */}
                      {viewingFotos.length > 1 && (
                        <>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveFotoIndex(prev => prev > 0 ? prev - 1 : viewingFotos.length - 1);
                            }}
                            className="absolute left-2 top-1/2 -translate-y-1/2 p-2 rounded-full bg-slate-900/75 hover:bg-slate-900 text-white backdrop-blur-xs cursor-pointer transition shadow-md opacity-85 hover:opacity-100"
                            title="Foto anterior"
                          >
                            <ChevronLeft className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveFotoIndex(prev => prev < viewingFotos.length - 1 ? prev + 1 : 0);
                            }}
                            className="absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-full bg-slate-900/75 hover:bg-slate-900 text-white backdrop-blur-xs cursor-pointer transition shadow-md opacity-85 hover:opacity-100"
                            title="Próxima foto"
                          >
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </div>

                    {/* Barra de Miniaturas (se houver 2 ou mais fotos) */}
                    {viewingFotos.length > 1 && (
                      <div className="flex items-center gap-2 overflow-x-auto py-1 px-0.5 scrollbar-thin">
                        {viewingFotos.map((f, idx) => (
                          <button
                            key={f.id || idx}
                            type="button"
                            onClick={() => setActiveFotoIndex(idx)}
                            className={`relative w-12 h-12 rounded-xl overflow-hidden shrink-0 border-2 transition cursor-pointer ${
                              idx === safeActiveFotoIndex 
                                ? 'border-indigo-600 ring-2 ring-indigo-400 dark:ring-indigo-500 scale-105' 
                                : 'border-slate-200 dark:border-slate-700 opacity-60 hover:opacity-100'
                            }`}
                            title={`Visualizar foto ${idx + 1} de ${viewingFotos.length}`}
                          >
                            <img 
                              src={f.fotoUrl} 
                              alt={`Miniatura ${idx + 1}`} 
                              className="w-full h-full object-cover" 
                            />
                          </button>
                        ))}
                      </div>
                    )}

                    {viewingFotosError && (
                      <div className="flex items-center justify-between p-2 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-[11px] text-amber-700 dark:text-amber-300 font-bold">
                        <span>⚠️ {viewingFotosError}</span>
                        <button
                          type="button"
                          onClick={() => handleImageError(safeActiveFotoIndex)}
                          className="px-2 py-0.5 bg-amber-200 dark:bg-amber-800 hover:bg-amber-300 rounded text-[10px] cursor-pointer flex items-center gap-1"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>Reconectar</span>
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="w-full p-4 rounded-xl bg-slate-100 dark:bg-slate-800/80 text-slate-400 flex flex-col items-center justify-center border border-dashed border-slate-300 dark:border-slate-700 space-y-1.5 py-6">
                    <Camera className="w-6 h-6 text-slate-400" />
                    <span className="text-xs font-bold text-slate-600 dark:text-slate-300">Sem fotografia anexada</span>
                    <span className="text-[10px] text-slate-400">Nenhuma evidência fotográfica registrada pela congregação</span>
                    {viewingFotosError && (
                      <div className="flex items-center gap-1.5 text-[11px] text-amber-600 dark:text-amber-400 font-bold mt-1">
                        <span>⚠️ {viewingFotosError}</span>
                        <button
                          type="button"
                          onClick={() => handleOpenViewingItem(viewingItem)}
                          className="underline hover:text-amber-800 cursor-pointer"
                        >
                          Tentar novamente
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {viewingItem.observacoes && (
                <div className="p-4 bg-indigo-50/20 dark:bg-indigo-950/10 border border-indigo-100/40 dark:border-indigo-900/10 rounded-xl">
                  <p className="text-[10px] font-extrabold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider flex items-center gap-1.5">
                    <Info className="h-3.5 w-3.5" />
                    Informações Complementares & Notas
                  </p>
                  <p className="text-xs text-slate-650 dark:text-slate-350 mt-1.5 leading-relaxed font-medium">
                    {viewingItem.observacoes}
                  </p>
                </div>
              )}

              {/* Vínculo de Origem Financeira (Auditoria Cruzada) */}
              <div className="p-4 bg-emerald-50/20 dark:bg-emerald-950/10 border border-emerald-150/50 dark:border-emerald-900/30 rounded-xl space-y-2">
                <p className="text-[10px] font-extrabold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider flex items-center gap-1.5">
                  <FileCheck className="h-3.5 w-3.5" />
                  Origem Financeira & Nota Fiscal (Auditoria Cruzada)
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs pt-1">
                  <div>
                    <p className="text-[9px] text-slate-450 uppercase font-bold">Fornecedor / Emitente</p>
                    <p className="font-bold text-slate-800 dark:text-slate-200 mt-0.5">{viewingItem.fornecedor || 'Cadastro Manual / Sem Emissor'}</p>
                  </div>
                  <div>
                    <p className="text-[9px] text-slate-455 uppercase font-bold">Documento Comprovante / NF-e</p>
                    {viewingItem.comprovanteUrl || viewingItem.comprovantePath ? (
                      <button
                        type="button"
                        onClick={async () => {
                          const target = viewingItem.comprovantePath || viewingItem.comprovanteUrl;
                          if (!target) return;
                          try {
                            const signed = await databaseService.getSignedComprovanteUrl(target);
                            if (signed) window.open(signed, '_blank');
                          } catch (e) {
                            console.error('Erro ao abrir comprovante do patrimônio:', e);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 font-extrabold text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300 underline mt-1 cursor-pointer"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        {viewingItem.comprovanteNome || 'Ver Recibo original'}
                      </button>
                    ) : (
                      <p className="text-slate-450 font-medium mt-1">Nenhum comprovante anexado</p>
                    )}
                  </div>
                  {viewingItem.despesaId && (
                    <div className="md:col-span-2 p-2.5 bg-white dark:bg-slate-900 border border-emerald-100 dark:border-emerald-950/40 rounded-xl flex items-center justify-between">
                      <div>
                        <p className="text-[9px] text-slate-400 font-bold uppercase">Id da Despesa Vinculada</p>
                        <p className="font-mono text-xs font-bold text-emerald-600 dark:text-emerald-400">{viewingItem.despesaId}</p>
                      </div>
                      <span className="text-[9px] font-extrabold text-emerald-700 bg-emerald-50 dark:bg-emerald-950/30 px-2 py-0.5 rounded-lg border border-emerald-150">
                        VÍNCULO AUTOMÁTICO ERP
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Rastro e Linha de Tempo de Auditoria Permanente */}
              <div className="p-4 bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-xl space-y-3">
                <p className="text-[10px] font-extrabold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                  <FileText className="h-3.5 w-3.5 text-indigo-500" />
                  Histórico Operacional & Rastro de Auditoria
                </p>
                {(() => {
                  const assetAuditLogs = auditoriaLogs.filter(log => 
                    log.acao.includes(viewingItem.codigoPatrimonial) || 
                    log.acao.toLowerCase().includes(viewingItem.descricao.toLowerCase())
                  ).sort((a, b) => `${b.data}T${b.hora}`.localeCompare(`${a.data}T${a.hora}`));

                  return assetAuditLogs.length === 0 ? (
                    <div className="text-xs text-slate-450 p-2 bg-white dark:bg-slate-900 border rounded-lg flex items-center gap-2">
                      <Info className="h-4 w-4 text-slate-400" />
                      Nenhum histórico operacional adicional gravado para este código. Lançamento inicial em vigor.
                    </div>
                  ) : (
                    <div className="space-y-3 pl-2.5 border-l border-indigo-150 dark:border-indigo-900">
                      {assetAuditLogs.map((log, i) => (
                        <div key={log.id || i} className="relative pl-4 space-y-0.5">
                          <span className="absolute -left-[14.5px] top-1.5 h-2 w-2 rounded-full bg-indigo-500 ring-4 ring-white dark:ring-slate-900" />
                          <p className="text-xs font-bold text-slate-700 dark:text-slate-300 leading-normal">{log.acao}</p>
                          <p className="text-[9px] font-bold font-mono text-slate-400">
                            {new Date(log.data + 'T' + log.hora).toLocaleDateString('pt-BR')} às {log.hora} — Operador: {log.usuario}
                          </p>
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </div>
            </div>

            {/* Coluna da Direita: Etiqueta Patrimonial de QR Code */}
            <div className="flex flex-col items-center justify-center p-5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800/80 rounded-2xl text-center space-y-4">
              <span className="text-[10px] font-extrabold text-slate-450 uppercase tracking-wider flex items-center gap-1">
                <QrCode className="h-4 w-4 text-indigo-500" />
                Etiqueta QR Code
              </span>

              {/* Physical Tag Graphic */}
              <div className="w-52 p-4 bg-white text-slate-900 border-2 border-slate-400 rounded-xl shadow-md flex flex-col items-center select-none font-sans">
                <p className="text-[9px] font-black uppercase tracking-widest text-center border-b border-black w-full pb-1">
                  AD BRÁS — PARAÍBA
                </p>
                <div className="my-3 bg-white p-2 rounded-lg border border-slate-100">
                  <QRCodeSVG
                    xmlns="http://www.w3.org/2000/svg"
                    value={window.location.origin + '/?asset=' + viewingItem.codigoPatrimonial}
                    size={112}
                    level="H"
                  />
                </div>
                <p className="font-mono text-base font-black tracking-wider text-black">{viewingItem.codigoPatrimonial}</p>
                <p className="text-[9px] font-black truncate max-w-full text-center mt-0.5 text-slate-900">{viewingItem.descricao}</p>
                <p className="text-[7px] font-extrabold text-slate-600 truncate max-w-full mt-0.5">
                  {viewingItem.filialId === 'SEDE' ? 'Sede - Central' : getFilialName(viewingItem.filialId)}
                </p>
              </div>

              <p className="text-[10px] text-slate-450 leading-relaxed max-w-xs">
                A leitura do QR Code acima direcionará instantaneamente o inspetor fiscal para o formulário de auditoria e conferência rápida do bem.
              </p>

              <button
                type="button"
                onClick={() => {
                  setSelectedBulkAssets([viewingItem.id]);
                  setShowBulkLabelModal(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-850 px-3.5 py-2.5 text-xs font-bold text-slate-700 dark:text-slate-350 transition shadow-sm w-full justify-center cursor-pointer"
              >
                <Printer className="h-4 w-4" />
                Imprimir Etiqueta QR
              </button>
            </div>
          </div>

          <div className="flex justify-end gap-2.5 border-t pt-4 border-slate-100 dark:border-slate-800">
            <button
              onClick={() => {
                handleCloseViewingItem();
                setEditingItem(viewingItem);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-850 px-4 py-2 text-xs font-bold text-slate-700 dark:text-slate-350 transition"
            >
              <Edit className="h-3.5 w-3.5" />
              Editar Registro
            </button>
            <button
              onClick={handleCloseViewingItem}
              className="rounded-xl bg-slate-850 hover:bg-slate-900 text-white dark:bg-slate-800 dark:hover:bg-slate-750 px-4 py-2 text-xs font-bold transition"
            >
              Fechar Detalhes
            </button>
          </div>
        </div>
      )}

      {/* Visualizador Ampliado / Lightbox de Fotos do Patrimônio (Perfil Sede) */}
      <AnimatePresence>
        {isEnlargedViewerOpen && viewingItem && activeFoto && (
          <div 
            className="fixed inset-0 z-80 bg-slate-950/95 backdrop-blur-md flex flex-col justify-between p-4 sm:p-6"
            onClick={() => setIsEnlargedViewerOpen(false)}
          >
            {/* Top Bar */}
            <div className="flex items-center justify-between text-white pb-3 border-b border-white/10 shrink-0" onClick={e => e.stopPropagation()}>
              <div className="flex items-center gap-2.5">
                <Package className="w-5 h-5 text-indigo-400 shrink-0" />
                <div className="min-w-0">
                  <h4 className="text-sm font-bold truncate max-w-xs sm:max-w-md text-white">{viewingItem.descricao}</h4>
                  <p className="text-[11px] text-slate-400 font-mono">
                    Tombamento: <strong className="text-white">{viewingItem.tombamento || viewingItem.codigoPatrimonial || 'S/N'}</strong> • {viewingItem.filialId === 'SEDE' ? 'Sede' : getFilialName(viewingItem.filialId)} • {viewingItem.departamento || 'Templo'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                {viewingFotos.length > 1 && (
                  <span className="text-xs font-extrabold px-3 py-1 bg-white/10 rounded-full text-slate-200">
                    Foto {safeActiveFotoIndex + 1} de {viewingFotos.length}
                  </span>
                )}
                <button 
                  type="button"
                  onClick={() => setIsEnlargedViewerOpen(false)}
                  className="p-2 bg-white/10 hover:bg-white/20 rounded-full text-white cursor-pointer transition"
                  title="Fechar visualizador (Esc)"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Viewport Principal com object-contain estrito (sem cortes) */}
            <div className="flex-1 flex items-center justify-between relative my-3 min-h-0" onClick={e => e.stopPropagation()}>
              {viewingFotos.length > 1 && (
                <button
                  type="button"
                  onClick={() => setActiveFotoIndex(prev => prev > 0 ? prev - 1 : viewingFotos.length - 1)}
                  className="p-3 bg-black/60 hover:bg-black/90 text-white rounded-full transition cursor-pointer z-10 border border-white/20 ml-1 sm:ml-4 shadow-xl"
                  title="Foto anterior (←)"
                >
                  <ChevronLeft className="w-6 h-6" />
                </button>
              )}

              <div className="flex-1 h-full flex items-center justify-center p-2 select-none overflow-hidden">
                <img 
                  src={activeFoto.fotoUrl} 
                  alt={viewingItem.descricao}
                  referrerPolicy="no-referrer"
                  onError={() => handleImageError(safeActiveFotoIndex)}
                  className="max-w-full max-h-[72vh] object-contain rounded-2xl shadow-2xl transition"
                />
              </div>

              {viewingFotos.length > 1 && (
                <button
                  type="button"
                  onClick={() => setActiveFotoIndex(prev => prev < viewingFotos.length - 1 ? prev + 1 : 0)}
                  className="p-3 bg-black/60 hover:bg-black/90 text-white rounded-full transition cursor-pointer z-10 border border-white/20 mr-1 sm:ml-4 shadow-xl"
                  title="Próxima foto (→)"
                >
                  <ChevronRight className="w-6 h-6" />
                </button>
              )}
            </div>

            {/* Bottom Bar: Miniaturas e Ações */}
            <div className="shrink-0 pt-2 border-t border-white/10 flex flex-col items-center gap-2" onClick={e => e.stopPropagation()}>
              {viewingFotos.length > 1 && (
                <div className="flex items-center justify-center gap-2 overflow-x-auto max-w-full py-1">
                  {viewingFotos.map((f, idx) => (
                    <button
                      key={f.id || idx}
                      type="button"
                      onClick={() => setActiveFotoIndex(idx)}
                      className={`relative rounded-xl overflow-hidden shrink-0 border-2 transition cursor-pointer ${
                        idx === safeActiveFotoIndex 
                          ? 'border-indigo-400 ring-2 ring-indigo-400 scale-105' 
                          : 'border-white/20 opacity-60 hover:opacity-100'
                      }`}
                      title={`Foto ${idx + 1}`}
                    >
                      <img 
                        src={f.fotoUrl} 
                        alt="" 
                        className="w-12 h-12 sm:w-14 sm:h-14 object-cover" 
                      />
                    </button>
                  ))}
                </div>
              )}
              <div className="flex items-center justify-between w-full text-slate-400 text-xs px-2">
                <span>{viewingFotos.length > 1 ? 'Use as setas do teclado (← →) ou miniaturas para navegar' : 'Foto original em proporção real'}</span>
                <button
                  type="button"
                  onClick={() => setIsEnlargedViewerOpen(false)}
                  className="text-white hover:underline cursor-pointer font-bold"
                >
                  Fechar (Esc)
                </button>
              </div>
            </div>
          </div>
        )}
      </AnimatePresence>

      {/* Filter and Listing Panel */}
      <div id="patrimonio-main-listing-card" className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl shadow-sm space-y-4">
        {portalMode === 'filial' && (
          <div className="border-b pb-3 border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-extrabold text-xs text-slate-800 dark:text-slate-100 uppercase tracking-wider flex items-center gap-2">
              <Building className="h-4 w-4 text-indigo-500" />
              Bens da Sede sob Responsabilidade da Congregação
            </h3>
            <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 px-2.5 py-0.5 rounded-full border border-amber-200/60 dark:border-amber-900/40">
              Guarda e Conservação Local
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3.5">
          {/* Keyword Search */}
          <div className="relative">
            <Search className="absolute left-3 top-3 h-4.5 w-4.5 text-slate-400" />
            <input
              type="text"
              placeholder="Pesquisar por descrição, código..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent pl-9.5 pr-3 py-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          {/* Category Filter */}
          <div>
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="all">Todas Categorias</option>
              {patrimonioCategories.map(cat => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          </div>

          {/* Situacao Filter */}
          <div>
            <select
              value={selectedSituacao}
              onChange={(e) => setSelectedSituacao(e.target.value)}
              className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="all">Todas as Situações</option>
              <option value="Ativo">Ativos</option>
              <option value="Manutenção">Em Manutenção</option>
              <option value="Baixado">Baixados</option>
              <option value="Emprestado">Emprestados entre Filiais 🔄</option>
            </select>
          </div>

          {/* Filial Selector */}
          {isSedeUser ? (
            <div>
              <select
                value={selectedFilial}
                onChange={(e) => setSelectedFilial(e.target.value)}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="all">Todas Unidades</option>
                <option value="SEDE">Igreja Sede - Central</option>
                {obterCongregacoesAtivas(listFiliais).map(f => (
                  <option key={f.id} value={f.id}>{f.name}</option>
                ))}
              </select>
            </div>
          ) : (
            <div className="flex items-center justify-center text-xs font-semibold text-indigo-600 bg-indigo-50 dark:bg-indigo-950/20 px-3 py-2.5 rounded-xl border border-indigo-150 dark:border-indigo-900/30">
              Unidade: {currentFilial.name}
            </div>
          )}
        </div>
      </div>

      {/* Patrimonios List Table */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden print:hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse" id="patrimonio-table">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-950 text-slate-500 dark:text-slate-400 text-[10px] font-bold uppercase tracking-wider border-b border-slate-200 dark:border-slate-800">
                <th className="p-4">Cód. Patrimonial</th>
                <th className="p-4">Descrição</th>
                <th className="p-4">Categoria</th>
                <th className="p-4">Unidade / Local</th>
                <th className="p-4">Aquisição / Valor</th>
                <th className="p-4 text-center">Situação</th>
                <th className="p-4 text-center">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-150 dark:divide-slate-800/80 text-xs text-slate-700 dark:text-slate-350">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-slate-500 dark:text-slate-400 font-medium">
                    <div className="flex flex-col items-center justify-center gap-2 py-4">
                      <div className="w-6 h-6 border-2 border-indigo-600 dark:border-indigo-400 border-t-transparent rounded-full animate-spin" />
                      <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                        Sincronizando bens patrimoniais com a nuvem...
                      </p>
                    </div>
                  </td>
                </tr>
              ) : filteredPatrimonios.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-slate-400 font-medium">
                    Nenhum bem patrimonial cadastrado para os filtros selecionados.
                  </td>
                </tr>
              ) : (
                filteredPatrimonios.map(item => (
                  <tr key={item.id} className="hover:bg-slate-50/65 dark:hover:bg-slate-950/20 transition-colors">
                    <td className="p-4 font-mono font-bold text-indigo-600 dark:text-indigo-400">
                      {item.codigoPatrimonial}
                    </td>
                    <td className="p-4 font-bold text-slate-850 dark:text-slate-200">
                      <button 
                        onClick={() => handleOpenViewingItem(item)}
                        className="text-left hover:underline font-bold"
                      >
                        {item.descricao}
                      </button>
                    </td>
                    <td className="p-4 font-medium">{item.categoria}</td>
                    <td className="p-4">
                      <p className="font-semibold text-slate-800 dark:text-slate-300">
                        {item.filialId === 'SEDE' ? 'Sede' : getFilialName(item.filialId).replace('Filial ', 'Filial ')}
                      </p>
                      <p className="text-[10px] text-slate-400 mt-0.5">{item.departamento}</p>
                    </td>
                    <td className="p-4">
                      <p className="font-bold text-slate-800 dark:text-slate-250">
                        {item.valorAquisicao.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                      </p>
                      <p className="text-[10px] text-slate-400 mt-0.5">{new Date(item.dataAquisicao).toLocaleDateString('pt-BR')}</p>
                    </td>
                    <td className="p-4 text-center">
                      <div className="flex flex-col items-center gap-1">
                        <span className={`inline-flex px-2 py-0.5 rounded-full text-[9px] font-extrabold border ${getSituacaoColor(item.situacao)} uppercase`}>
                          {item.situacao}
                        </span>
                        {item.emprestimoAtivo && (
                          <span 
                            className="inline-flex px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 text-[8px] font-extrabold uppercase tracking-wider items-center gap-0.5 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-900/30 font-sans"
                            title={`Emprestado para: ${getFilialName(item.emprestimoAtivo.filialDestinoId)}`}
                          >
                            🔄 Emprestado
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="p-4 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleOpenViewingItem(item)}
                          className="p-1 rounded bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 transition cursor-pointer"
                          title="Ver fotos"
                          aria-label="Ver fotos do bem"
                        >
                          <Camera className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenViewingItem(item)}
                          className="p-1 rounded bg-slate-100 dark:bg-slate-800 text-slate-650 dark:text-slate-350 hover:bg-slate-200 transition cursor-pointer"
                          title="Visualizar Detalhes"
                          aria-label="Visualizar detalhes do patrimônio"
                        >
                          <Info className="h-3.5 w-3.5" />
                        </button>
                        {currentUser.role !== 'DIRIGENTE_LOCAL' && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setTransferringItem(item);
                                setTransferData({
                                  novoResponsavel: '',
                                  novoCargo: '',
                                  novoTelefone: '',
                                  motivo: '',
                                  dataTransferencia: new Date().toISOString().split('T')[0],
                                  documentoUrl: '',
                                  documentoNome: ''
                                });
                              }}
                              className="p-1 rounded bg-purple-50 dark:bg-purple-950/30 text-purple-600 hover:bg-purple-150 dark:hover:bg-purple-950/60 transition"
                              title="Transferir Responsabilidade"
                            >
                              <ArrowLeftRight className="h-3.5 w-3.5" />
                            </button>
                            {item.emprestimoAtivo ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setLoaningItem(item);
                                  setLoanData({
                                    filialDestinoId: item.emprestimoAtivo!.filialDestinoId,
                                    responsavelDestino: item.emprestimoAtivo!.responsavelDestino,
                                    destinoTelefone: item.emprestimoAtivo!.destinoTelefone || '',
                                    dataEmprestimo: item.emprestimoAtivo!.dataEmprestimo,
                                    dataPrevisaoDevolucao: item.emprestimoAtivo!.dataPrevisaoDevolucao,
                                    motivo: item.emprestimoAtivo!.motivo,
                                    observacoes: item.emprestimoAtivo!.observacoes || ''
                                  });
                                }}
                                className="p-1 rounded bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 hover:bg-emerald-150 dark:hover:bg-emerald-950/60 transition animate-pulse"
                                title="Registrar Devolução"
                              >
                                <Clock className="h-3.5 w-3.5" />
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setLoaningItem(item);
                                  const firstDest = listFiliais.find(f => f.id !== item.filialId)?.id || 'SEDE';
                                  setLoanData({
                                    filialDestinoId: firstDest,
                                    responsavelDestino: '',
                                    destinoTelefone: '',
                                    dataEmprestimo: new Date().toISOString().split('T')[0],
                                    dataPrevisaoDevolucao: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
                                    motivo: '',
                                    observacoes: ''
                                  });
                                }}
                                className="p-1 rounded bg-blue-50 dark:bg-blue-950/30 text-blue-600 hover:bg-blue-150 dark:hover:bg-blue-950/60 transition"
                                title="Emprestar para outra Filial"
                              >
                                <Share2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                            <button
                              onClick={() => {
                                setEditingItem(item);
                                setViewingItem(null);
                                setShowAddForm(false);
                              }}
                              className="p-1 rounded bg-amber-50 dark:bg-amber-950/30 text-amber-600 hover:bg-amber-100 dark:hover:bg-amber-950/60 transition"
                              title="Editar"
                            >
                              <Edit className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() => handleDelete(item)}
                              className="p-1 rounded bg-red-50 dark:bg-red-950/30 text-red-600 hover:bg-red-100 dark:hover:bg-red-950/60 transition"
                              title={portalMode === 'filial' ? 'Solicitar Baixa' : 'Baixar/Deletar'}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Relatórios Section */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-2xl shadow-sm print:shadow-none print:border-none space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b pb-4 border-slate-100 dark:border-slate-800 print:hidden">
          <div>
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
              <FileText className="h-4.5 w-4.5 text-indigo-500" />
              {portalMode === 'filial' ? 'Relatórios Patrimoniais' : 'Relatórios de Patrimônio Institucional'}
            </h3>
            <p className="text-[11px] text-slate-450 print:hidden">Visualize listagens consolidadas e gere relatórios prontos para impressão ou PDF.</p>
          </div>
          <button
            onClick={handlePrintReport}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-850 px-3.5 py-2 text-xs font-bold text-slate-700 dark:text-slate-350 transition shadow-sm print:hidden"
          >
            <Printer className="h-3.5 w-3.5" />
            {portalMode === 'filial' ? 'Gerar Relatório PDF' : 'Imprimir Relatório'}
          </button>
        </div>

        {/* Report Selector Tabs */}
        <div className="flex gap-2 p-1 bg-slate-50 dark:bg-slate-950/40 rounded-xl max-w-md print:hidden">
          <button
            onClick={() => setActiveReportTab('geral')}
            className={`flex-1 text-center py-1.5 text-[11px] font-bold rounded-lg transition ${
              activeReportTab === 'geral'
                ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
            }`}
          >
            Relação Geral
          </button>
          <button
            onClick={() => setActiveReportTab('filial')}
            className={`flex-1 text-center py-1.5 text-[11px] font-bold rounded-lg transition ${
              activeReportTab === 'filial'
                ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
            }`}
          >
            Por Unidade
          </button>
          <button
            onClick={() => setActiveReportTab('categoria')}
            className={`flex-1 text-center py-1.5 text-[11px] font-bold rounded-lg transition ${
              activeReportTab === 'categoria'
                ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
            }`}
          >
            Por Categoria
          </button>
        </div>

        {/* Filter Controls specialized per Report Tab */}
        {activeReportTab === 'filial' && isSedeUser && (
          <div className="flex items-center gap-2 max-w-sm print:hidden">
            <span className="text-[11px] font-bold text-slate-400 uppercase shrink-0">Filtrar Filial:</span>
            <select
              value={reportFilial}
              onChange={(e) => setReportFilial(e.target.value)}
              className="flex-1 text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2 text-slate-800 dark:text-slate-100 focus:outline-none"
            >
              <option value="all">Todas as Filiais</option>
              <option value="SEDE">Igreja Sede - Central</option>
              {obterCongregacoesAtivas(listFiliais).map(f => (
                <option key={f.id} value={f.id}>{f.name}</option>
              ))}
            </select>
          </div>
        )}

        {activeReportTab === 'categoria' && (
          <div className="flex items-center gap-2 max-w-sm print:hidden">
            <span className="text-[11px] font-bold text-slate-400 uppercase shrink-0">Filtrar Categoria:</span>
            <select
              value={reportCategory}
              onChange={(e) => setReportCategory(e.target.value)}
              className="flex-1 text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2 text-slate-800 dark:text-slate-100 focus:outline-none"
            >
              <option value="all">Todas as Categorias</option>
              {patrimonioCategories.map(cat => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          </div>
        )}

        {/* Dynamic Printable List Rendering via Official PatrimonioReport */}
        <div id="print-root">
          <div id="printable-patrimonio-sheet" className="p-2 sm:p-4 bg-white rounded-2xl border border-slate-200 dark:border-slate-800 space-y-6 text-slate-800 dark:text-slate-200 print:p-0 print:border-none">
            <PatrimonioReport
              items={allowedPatrimonios
                .filter(p => {
                  if (activeReportTab === 'filial') {
                    return reportFilial === 'all' ? true : p.filialId === reportFilial;
                  }
                  if (activeReportTab === 'categoria') {
                    return reportCategory === 'all' ? true : p.categoria === reportCategory;
                  }
                  return true;
                })
                .map(p => ({
                  id: p.id,
                  codigoTombamento: p.codigoPatrimonial,
                  nomeBem: p.descricao,
                  categoria: p.categoria,
                  localizacao: `${getFilialName(p.filialId)} — ${p.departamento}`,
                  estadoConservacao: p.estadoConservacao || 'Não avaliado',
                  dataUltimaAvaliacao: p.dataUltimaAvaliacao,
                  avaliadoPor: p.avaliadoPor,
                  valorEstimado: p.valorAquisicao,
                  dataAquisicao: p.dataAquisicao ? new Date(p.dataAquisicao + 'T12:00:00').toLocaleDateString('pt-BR') : undefined,
                }))
              }
              filialName={
                portalMode === 'filial'
                  ? currentFilial.name
                  : reportFilial !== 'all'
                  ? getFilialName(reportFilial)
                  : 'Sede e Congregações'
              }
              filialCityState="João Pessoa - PB"
              periodo="Exercício 2026"
              tesoureiroLocal={portalMode === 'filial' ? (currentFilial.tesoureiroLocal || 'Tesoureiro da Congregação') : (currentUser.name || 'Tesoureiro Geral da Sede')}
              dirigenteLocal={currentFilial.dirigenteLocal || 'Dirigente da Congregação'}
            />
          </div>
        </div>
      </div>
    </>
  )}

  {/* Transferência Patrimonial Modal */}
  {transferringItem && (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in">
      <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-lg w-full border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden animate-scale-in">
        <div className="bg-slate-950 text-white p-4 flex items-center justify-between">
          <h3 className="font-bold text-sm uppercase tracking-wide flex items-center gap-2">
            <ArrowLeftRight className="h-4.5 w-4.5 text-indigo-400" />
            Transferir Responsabilidade Patrimonial
          </h3>
          <button 
            type="button"
            onClick={() => setTransferringItem(null)}
            className="text-slate-400 hover:text-white transition"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[80vh] overflow-y-auto">
          <div className="p-3 bg-slate-50 dark:bg-slate-950/30 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1">
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Patrimônio</p>
            <p className="text-xs font-extrabold text-slate-800 dark:text-slate-100">{transferringItem.codigoPatrimonial} — {transferringItem.descricao}</p>
            <p className="text-[10px] text-slate-400">Detentor Atual: <span className="font-bold text-slate-700 dark:text-slate-300">{transferringItem.responsavel || 'Nenhum'}</span></p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Novo Responsável *</label>
              <input
                type="text"
                placeholder="Ex: Pr. José Silva"
                value={transferData.novoResponsavel}
                onChange={(e) => setTransferData({ ...transferData, novoResponsavel: e.target.value })}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                required
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Cargo / Função</label>
              <input
                type="text"
                placeholder="Ex: Vice-Dir, Pastor Auxiliar"
                value={transferData.novoCargo}
                onChange={(e) => setTransferData({ ...transferData, novoCargo: e.target.value })}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Telefone / Contato</label>
              <input
                type="text"
                placeholder="Ex: (83) 99999-9999"
                value={transferData.novoTelefone}
                onChange={(e) => setTransferData({ ...transferData, novoTelefone: e.target.value })}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Data da Transferência *</label>
              <input
                type="date"
                value={transferData.dataTransferencia}
                onChange={(e) => setTransferData({ ...transferData, dataTransferencia: e.target.value })}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                required
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Motivo da Transferência *</label>
            <textarea
              rows={2}
              placeholder="Ex: Pastor João transferido para outra congregação, Notebook passa a ser do Pr. José."
              value={transferData.motivo}
              onChange={(e) => setTransferData({ ...transferData, motivo: e.target.value })}
              className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              required
            />
          </div>

          {/* Termo de Responsabilidade File Upload */}
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Anexar Novo Termo de Responsabilidade Assinado (Opcional)</label>
            <div className="flex items-center gap-2">
              <label className="flex-1 flex items-center justify-between border border-dashed border-slate-200 dark:border-slate-800 rounded-xl p-2.5 bg-slate-50/50 dark:bg-slate-950/30 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-900 transition">
                <span className="text-xs text-slate-500 truncate max-w-[200px]">
                  {transferData.documentoNome || 'Anexar PDF / Imagem do Termo...'}
                </span>
                <Paperclip className="h-4 w-4 text-slate-400" />
                <input
                  type="file"
                  accept=".pdf,image/*"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      setIsUploading(true);
                      try {
                        const res = await databaseService.uploadComprovante(file);
                        setTransferData(prev => ({
                          ...prev,
                          documentoUrl: res.url,
                          documentoNome: res.name
                        }));
                      } catch (err) {
                        alert('Erro ao carregar o documento de transferência.');
                      } finally {
                        setIsUploading(false);
                      }
                    }
                  }}
                  className="hidden"
                />
              </label>
              {transferData.documentoUrl && (
                <button
                  type="button"
                  onClick={() => setTransferData({ ...transferData, documentoUrl: '', documentoNome: '' })}
                  className="p-2.5 rounded-xl border border-red-200 bg-red-50 text-red-600 dark:border-red-950/40 dark:bg-red-950/20 dark:text-red-400 hover:bg-red-100 transition animate-fade-in"
                  title="Remover anexo"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setTransferringItem(null)}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-850 px-4 py-2.5 text-xs font-bold text-slate-700 dark:text-slate-350 transition"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={!transferData.novoResponsavel.trim() || !transferData.motivo.trim() || isUploading}
              onClick={async () => {
                if (!transferData.novoResponsavel.trim() || !transferData.motivo.trim()) return;
                
                const novaTransferencia = {
                  id: crypto.randomUUID(),
                  patrimonioId: transferringItem.id,
                  origemResponsavel: transferringItem.responsavel || 'Sem Responsável',
                  origemCargo: transferringItem.responsavelCargo,
                  destinoResponsavel: transferData.novoResponsavel,
                  destinoCargo: transferData.novoCargo,
                  destinoTelefone: transferData.novoTelefone,
                  motivo: transferData.motivo,
                  dataTransferencia: transferData.dataTransferencia,
                  documentoUrl: transferData.documentoUrl || undefined,
                  documentoNome: transferData.documentoNome || undefined,
                  criadoEm: new Date().toISOString()
                };

                const antigas = transferringItem.transferencias || [];
                const atualizacoes = {
                  responsavel: transferData.novoResponsavel,
                  responsavelCargo: transferData.novoCargo,
                  responsavelTelefone: transferData.novoTelefone,
                  dataEntrega: transferData.dataTransferencia,
                  termoResponsabilidadeUrl: transferData.documentoUrl || undefined,
                  termoResponsabilidadeNome: transferData.documentoNome || undefined,
                  transferencias: [novaTransferencia, ...antigas]
                };

                try {
                  await onUpdatePatrimonio(transferringItem.id, atualizacoes);
                  addAuditLog(`Transferência de Patrimônio [${transferringItem.codigoPatrimonial}]: ${novaTransferencia.origemResponsavel} ➔ ${novaTransferencia.destinoResponsavel}`);
                  setTransferringItem(null);
                  setViewingItem(null);
                  alert('Transferência registrada e concluída com sucesso!');
                } catch (err) {
                  alert('Erro ao processar transferência.');
                }
              }}
              className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 text-xs font-bold transition shadow-lg shadow-indigo-600/15 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isUploading ? 'Enviando Documento...' : 'Confirmar Transferência'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )}

  {/* Modal de Empréstimo entre Filiais (Concessão ou Devolução) */}
  {loaningItem && (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in">
      <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-lg w-full border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden animate-scale-in">
        
        {/* Header */}
        <div className="bg-slate-950 text-white p-4 flex items-center justify-between">
          <h3 className="font-bold text-sm uppercase tracking-wide flex items-center gap-2">
            {loaningItem.emprestimoAtivo ? (
              <>
                <Clock className="h-4.5 w-4.5 text-emerald-400" />
                Registrar Devolução de Bem
              </>
            ) : (
              <>
                <Share2 className="h-4.5 w-4.5 text-blue-400" />
                Empréstimo Patrimonial entre Filiais
              </>
            )}
          </h3>
          <button 
            type="button"
            onClick={() => setLoaningItem(null)}
            className="text-slate-400 hover:text-white transition cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Form Content */}
        <div className="p-5 space-y-4 max-h-[80vh] overflow-y-auto">
          {/* Asset Info Summary */}
          <div className="p-3 bg-slate-50 dark:bg-slate-950/30 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1">
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Patrimônio Selecionado</p>
            <p className="text-xs font-extrabold text-slate-850 dark:text-slate-100">{loaningItem.codigoPatrimonial} — {loaningItem.descricao}</p>
            <p className="text-[10px] text-slate-400">
              Origem/Proprietário: <span className="font-bold text-slate-700 dark:text-slate-300">{getFilialName(loaningItem.filialId)}</span>
            </p>
          </div>

          {loaningItem.emprestimoAtivo ? (
            /* --- RENDERIZAÇÃO DO FORMULÁRIO DE DEVOLUÇÃO --- */
            <div className="space-y-4">
              <div className="p-3 bg-blue-50/30 dark:bg-blue-950/10 rounded-xl border border-blue-150/40 text-xs text-slate-650 dark:text-slate-350 space-y-1">
                <p><strong>Filial de Destino:</strong> {getFilialName(loaningItem.emprestimoAtivo.filialDestinoId)}</p>
                <p><strong>Responsável no Destino:</strong> {loaningItem.emprestimoAtivo.responsavelDestino}</p>
                <p><strong>Data de Saída:</strong> {new Date(loaningItem.emprestimoAtivo.dataEmprestimo + 'T00:00:00').toLocaleDateString('pt-BR')}</p>
                <p><strong>Prazo de Retorno:</strong> {new Date(loaningItem.emprestimoAtivo.dataPrevisaoDevolucao + 'T00:00:00').toLocaleDateString('pt-BR')}</p>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-500 dark:text-slate-450">Data Real de Devolução *</label>
                <input
                  type="date"
                  value={loanData.dataEmprestimo} // Reaproveita o campo para data de devolução
                  onChange={(e) => setLoanData({ ...loanData, dataEmprestimo: e.target.value })}
                  className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-850 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  required
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-500 dark:text-slate-450">Parecer de Devolução / Observações de Estado físico *</label>
                <textarea
                  rows={3}
                  placeholder="Ex: Devolvido em perfeito estado de conservação, sem avarias e testado."
                  value={loanData.observacoes}
                  onChange={(e) => setLoanData({ ...loanData, observacoes: e.target.value })}
                  className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-850 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  required
                />
              </div>
            </div>
          ) : (
            /* --- RENDERIZAÇÃO DO FORMULÁRIO DE NOVO EMPRÉSTIMO --- */
            <div className="space-y-4">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-500 dark:text-slate-450">Congregação de Destino *</label>
                <select
                  value={loanData.filialDestinoId}
                  onChange={(e) => setLoanData({ ...loanData, filialDestinoId: e.target.value })}
                  className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 text-slate-850 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  required
                >
                  {listFiliais.filter(f => f.id !== loaningItem.filialId).map(f => (
                    <option key={f.id} value={f.id}>{f.name}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-500 dark:text-slate-450">Responsável no Destino *</label>
                  <input
                    type="text"
                    placeholder="Quem vai receber o bem"
                    value={loanData.responsavelDestino}
                    onChange={(e) => setLoanData({ ...loanData, responsavelDestino: e.target.value })}
                    className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-850 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    required
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-500 dark:text-slate-450">Telefone do Recebedor</label>
                  <input
                    type="text"
                    placeholder="Ex: (83) 99999-9999"
                    value={loanData.destinoTelefone}
                    onChange={(e) => setLoanData({ ...loanData, destinoTelefone: e.target.value })}
                    className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-850 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-500 dark:text-slate-450">Data de Retirada *</label>
                  <input
                    type="date"
                    value={loanData.dataEmprestimo}
                    onChange={(e) => setLoanData({ ...loanData, dataEmprestimo: e.target.value })}
                    className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-850 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    required
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-500 dark:text-slate-450">Previsão de Devolução *</label>
                  <input
                    type="date"
                    value={loanData.dataPrevisaoDevolucao}
                    onChange={(e) => setLoanData({ ...loanData, dataPrevisaoDevolucao: e.target.value })}
                    className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-850 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-500 dark:text-slate-450">Finalidade / Motivo do Empréstimo *</label>
                <textarea
                  rows={2}
                  placeholder="Descreva o motivo do empréstimo temporário do bem..."
                  value={loanData.motivo}
                  onChange={(e) => setLoanData({ ...loanData, motivo: e.target.value })}
                  className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-850 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  required
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-500 dark:text-slate-450">Observações Adicionais</label>
                <textarea
                  rows={2}
                  placeholder="Alguma observação extra sobre o estado do bem..."
                  value={loanData.observacoes}
                  onChange={(e) => setLoanData({ ...loanData, observacoes: e.target.value })}
                  className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-850 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setLoaningItem(null)}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-850 px-4 py-2.5 text-xs font-bold text-slate-700 dark:text-slate-350 transition cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={
                loaningItem.emprestimoAtivo 
                  ? !loanData.observacoes.trim() 
                  : !loanData.responsavelDestino.trim() || !loanData.motivo.trim()
              }
              onClick={async () => {
                try {
                  if (loaningItem.emprestimoAtivo) {
                    // --- REGISTRAR DEVOLUÇÃO ---
                    const active = loaningItem.emprestimoAtivo;
                    const finalizadoLoan = {
                      ...active,
                      status: 'Devolvido' as const,
                      dataDevolucao: loanData.dataEmprestimo,
                      observacoes: loanData.observacoes.trim()
                    };

                    const atualizados = (loaningItem.emprestimos || []).map(emp => {
                      if (emp.id === active.id) {
                        return finalizadoLoan;
                      }
                      return emp;
                    });

                    const updates = {
                      emprestimoAtivo: undefined,
                      emprestimos: atualizados
                    };

                    await onUpdatePatrimonio(loaningItem.id, updates);

                    const fullUpdatedItem = {
                      ...loaningItem,
                      ...updates
                    };

                    if (viewingItem && viewingItem.id === loaningItem.id) {
                      setViewingItem(fullUpdatedItem);
                    }

                    addAuditLog(`[Empréstimo] Devolução de Bem [${loaningItem.codigoPatrimonial}] registrada. Retornou para: ${getFilialName(loaningItem.filialId)}. Parecer: ${loanData.observacoes}`);
                    alert('Devolvão de bem registrada com sucesso!');
                  } else {
                    // --- CRIAR NOVO EMPRÉSTIMO ---
                    const novoEmprestimo = {
                      id: crypto.randomUUID(),
                      patrimonioId: loaningItem.id,
                      filialOrigemId: loaningItem.filialId,
                      filialDestinoId: loanData.filialDestinoId,
                      responsavelDestino: loanData.responsavelDestino.trim(),
                      destinoTelefone: loanData.destinoTelefone.trim() || undefined,
                      dataEmprestimo: loanData.dataEmprestimo,
                      dataPrevisaoDevolucao: loanData.dataPrevisaoDevolucao,
                      status: 'Ativo' as const,
                      motivo: loanData.motivo.trim(),
                      observacoes: loanData.observacoes.trim() || undefined,
                      criadoEm: new Date().toISOString(),
                      criadoPor: currentUser.name
                    };

                    const updates = {
                      emprestimoAtivo: novoEmprestimo,
                      emprestimos: [novoEmprestimo, ...(loaningItem.emprestimos || [])]
                    };

                    await onUpdatePatrimonio(loaningItem.id, updates);

                    const fullUpdatedItem = {
                      ...loaningItem,
                      ...updates
                    };

                    if (viewingItem && viewingItem.id === loaningItem.id) {
                      setViewingItem(fullUpdatedItem);
                    }

                    addAuditLog(`[Empréstimo] Bem [${loaningItem.codigoPatrimonial}] emprestado da unidade ${getFilialName(loaningItem.filialId)} para ${getFilialName(loanData.filialDestinoId)}. Recebedor: ${loanData.responsavelDestino}`);
                    alert('Empréstimo registrado com sucesso!');
                  }
                  
                  setLoaningItem(null);
                } catch (err) {
                  alert('Erro ao registrar empréstimo/devolução.');
                }
              }}
              className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 text-xs font-bold transition shadow-lg shadow-indigo-650/15 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loaningItem.emprestimoAtivo ? 'Confirmar Devolução' : 'Confirmar Empréstimo'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )}

  {/* Injetor Dinâmico de CSS de Impressão (Ativo apenas durante o modal de etiquetas) */}
  {showBulkLabelModal && (
    <style>{`
      @media print {
        body * {
          visibility: hidden !important;
        }
        #print-area-container, #print-area-container * {
          visibility: visible !important;
        }
        #print-area-container {
          position: absolute !important;
          left: 0 !important;
          top: 0 !important;
          width: 100% !important;
          background: white !important;
          color: black !important;
          padding: 0 !important;
          margin: 0 !important;
          display: block !important;
        }
      }
    `}</style>
  )}

  {/* Modal de Conferência Rápida (Ficha/Auditoria direta por QR Code) */}
  {scannedItem && (
    <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-md flex items-center justify-center p-4 z-50 animate-fade-in">
      <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-lg w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden animate-scale-in">
        {/* Header */}
        <div className="bg-indigo-950 text-white p-5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-indigo-900/80 text-indigo-400 rounded-xl animate-pulse">
              <QrCode className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-sm uppercase tracking-wider">Conferência de Campo</h3>
              <p className="text-[10px] text-slate-350">Leitura de Etiqueta Patrimonial via QR Code</p>
            </div>
          </div>
          <button 
            type="button"
            onClick={() => {
              setScannedItem(null);
              setQuickAuditSuccess(false);
              window.history.replaceState({}, document.title, window.location.pathname);
            }}
            className="text-slate-400 hover:text-white transition p-1.5 rounded-lg hover:bg-slate-800/50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Success Screen */}
        {quickAuditSuccess ? (
          <div className="p-8 text-center space-y-4 animate-scale-in">
            <div className="mx-auto flex items-center justify-center h-16 w-16 rounded-full bg-emerald-100 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400">
              <Check className="h-8 w-8 stroke-[3]" />
            </div>
            <div className="space-y-1">
              <h4 className="text-base font-extrabold text-slate-800 dark:text-slate-100">Auditoria Registrada!</h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                A conferência do bem <strong className="font-mono text-indigo-650 dark:text-indigo-400">{scannedItem.codigoPatrimonial}</strong> foi registrada e vinculada com sucesso ao log de auditoria e campanhas ativas.
              </p>
            </div>
            <div className="pt-2">
              <button
                type="button"
                onClick={() => {
                  setScannedItem(null);
                  setQuickAuditSuccess(false);
                  window.history.replaceState({}, document.title, window.location.pathname);
                }}
                className="w-full sm:w-auto inline-flex justify-center items-center rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs px-5 py-2.5 transition shadow-lg shadow-indigo-650/15"
              >
                Voltar ao Sistema
              </button>
            </div>
          </div>
        ) : (
          <div className="p-5 space-y-4 max-h-[80vh] overflow-y-auto">
            {/* Asset Info Card */}
            <div className="p-4 bg-slate-50 dark:bg-slate-950/40 rounded-xl border border-slate-200 dark:border-slate-800/80 space-y-2.5">
              <div className="flex justify-between items-start">
                <div>
                  <span className="bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-400 text-[10px] font-black px-2 py-0.5 rounded-full font-mono">
                    {scannedItem.codigoPatrimonial}
                  </span>
                  <h4 className="text-xs font-black text-slate-850 dark:text-slate-100 mt-1">{scannedItem.descricao}</h4>
                </div>
                <div className="text-right">
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                    scannedItem.situacao === 'Ativo' 
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400'
                      : scannedItem.situacao === 'Manutenção'
                      ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/30 dark:text-amber-400'
                      : 'bg-red-50 text-red-700 dark:bg-red-950/30 dark:text-red-400'
                  }`}>
                    {scannedItem.situacao}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-150 dark:border-slate-800 text-[11px] text-slate-550 dark:text-slate-400">
                <p><strong>Unidade:</strong> {scannedItem.filialId === 'SEDE' ? 'Sede' : getFilialName(scannedItem.filialId)}</p>
                <p><strong>Setor:</strong> {scannedItem.departamento}</p>
                <p><strong>Detentor:</strong> {scannedItem.responsavel || 'Sem Responsável'}</p>
                <p><strong>Categoria:</strong> {scannedItem.categoria}</p>
              </div>
            </div>

            {/* Quick Audit Options */}
            <div className="space-y-3">
              <label className="text-xs font-bold text-slate-500 dark:text-slate-450">Parecer da Conferência Física *</label>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setQuickAuditStatus('Conferido')}
                  className={`p-3 rounded-xl border flex flex-col items-center justify-center gap-1.5 transition text-center cursor-pointer ${
                    quickAuditStatus === 'Conferido'
                      ? 'border-emerald-500 bg-emerald-50/50 dark:bg-emerald-950/20 text-emerald-750 dark:text-emerald-400 font-extrabold'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-850 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  <span className="text-[10px]">Tudo OK</span>
                </button>

                <button
                  type="button"
                  onClick={() => setQuickAuditStatus('Divergente')}
                  className={`p-3 rounded-xl border flex flex-col items-center justify-center gap-1.5 transition text-center cursor-pointer ${
                    quickAuditStatus === 'Divergente'
                      ? 'border-amber-500 bg-amber-50/50 dark:bg-amber-950/20 text-amber-750 dark:text-amber-400 font-extrabold'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-850 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <span className="h-2 w-2 rounded-full bg-amber-500" />
                  <span className="text-[10px]">Divergência</span>
                </button>

                <button
                  type="button"
                  onClick={() => setQuickAuditStatus('Não Encontrado')}
                  className={`p-3 rounded-xl border flex flex-col items-center justify-center gap-1.5 transition text-center cursor-pointer ${
                    quickAuditStatus === 'Não Encontrado'
                      ? 'border-red-500 bg-red-50/50 dark:bg-red-950/20 text-red-750 dark:text-red-400 font-extrabold'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-850 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <span className="h-2 w-2 rounded-full bg-red-500" />
                  <span className="text-[10px]">Não Localizado</span>
                </button>
              </div>
            </div>

            {/* Observations */}
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Observações da Verificação</label>
              <textarea
                rows={3}
                placeholder={
                  quickAuditStatus === 'Conferido' 
                    ? "Ex: Notebook conferido na mesa da secretaria. Funcionando perfeitamente."
                    : quickAuditStatus === 'Divergente'
                    ? "Descreva a inconsistência encontrada (Ex: Equipamento está na sala do pastor auxiliar e não na secretaria)."
                    : "Descreva onde procurou o bem e se obteve alguma informação sobre seu paradeiro..."
                }
                value={quickAuditObs}
                onChange={(e) => setQuickAuditObs(e.target.value)}
                className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            {/* Campaign Linking */}
            {(() => {
              const activeCamps = inventarios.filter(i => i.status === 'Aberto');
              if (activeCamps.length === 0) return null;
              
              return (
                <div className="p-3 bg-indigo-50/40 dark:bg-indigo-950/10 rounded-xl border border-indigo-100 dark:border-indigo-950/40 space-y-1.5">
                  <p className="text-[10px] font-extrabold text-indigo-700 dark:text-indigo-400 uppercase tracking-wider flex items-center gap-1.5">
                    <ClipboardList className="h-3.5 w-3.5" />
                    Vincular ao Inventário Ativo
                  </p>
                  <p className="text-[10px] text-slate-500">
                    O status deste bem também será atualizado na campanha anual para consolidação do relatório final.
                  </p>
                  <select
                    className="w-full mt-1 text-[11px] font-semibold rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1.5 text-slate-800 dark:text-slate-100"
                    defaultValue={activeCamps[0].id}
                  >
                    {activeCamps.map(camp => (
                      <option key={camp.id} value={camp.id}>{camp.titulo} ({camp.ano})</option>
                    ))}
                  </select>
                </div>
              );
            })()}

            {/* Action Buttons */}
            <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setScannedItem(null);
                  window.history.replaceState({}, document.title, window.location.pathname);
                }}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-850 px-4 py-2.5 text-xs font-bold text-slate-700 dark:text-slate-350 transition cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    const statusText = quickAuditStatus === 'Conferido' ? 'CONFERIDO' : quickAuditStatus === 'Divergente' ? 'DIVERGENTE' : 'NÃO LOCALIZADO';
                    const obsString = quickAuditObs.trim() ? ` Obs: ${quickAuditObs}` : '';
                    addAuditLog(`[QR Code Scan] O inspetor ${currentUser.name} conferiu o patrimônio ${scannedItem.codigoPatrimonial}. Status: ${statusText}.${obsString}`);
                    
                    let novaSituacao: PatrimonioSituacao = scannedItem.situacao;
                    if (quickAuditStatus === 'Conferido') {
                      novaSituacao = 'Ativo';
                    } else if (quickAuditStatus === 'Divergente') {
                      novaSituacao = 'Manutenção';
                    } else if (quickAuditStatus === 'Não Encontrado') {
                      novaSituacao = 'Baixado';
                    }

                    await onUpdatePatrimonio(scannedItem.id, {
                      situacao: novaSituacao,
                      observacoes: quickAuditObs.trim() ? `[Verificação QR ${new Date().toLocaleDateString('pt-BR')}]: ${quickAuditObs}. ${scannedItem.observacoes || ''}` : scannedItem.observacoes
                    });

                    const activeCamps = inventarios.filter(i => i.status === 'Aberto');
                    for (const camp of activeCamps) {
                      const hasAsset = camp.bens.some(b => b.patrimonioId === scannedItem.id);
                      if (hasAsset) {
                        const updatedBens = camp.bens.map(b => {
                          if (b.patrimonioId === scannedItem.id) {
                            return {
                              ...b,
                              status: quickAuditStatus,
                              observacoes: quickAuditObs.trim() || b.observacoes,
                              dataVerificacao: new Date().toISOString().split('T')[0],
                              verificadoPor: currentUser.name
                            };
                          }
                          return b;
                        });

                        await databaseService.updateInventario(camp.id, {
                          bens: updatedBens
                        });
                      }
                    }

                    setQuickAuditSuccess(true);
                  } catch (err) {
                    alert('Erro ao registrar conferência.');
                  }
                }}
                className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 text-xs font-bold transition shadow-lg shadow-indigo-650/15 cursor-pointer"
              >
                Registrar Conferência
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )}

  {/* Modal de Impressão de Etiquetas QR em Lote */}
  {showBulkLabelModal && (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in print:hidden">
      <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-4xl w-full border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden animate-scale-in flex flex-col max-h-[90vh]">
        
        {/* Header */}
        <div className="bg-slate-950 text-white p-4 flex items-center justify-between">
          <h3 className="font-bold text-sm uppercase tracking-wide flex items-center gap-2">
            <QrCode className="h-4.5 w-4.5 text-indigo-400" />
            Gerador & Impressor de Etiquetas QR Code
          </h3>
          <button 
            type="button"
            onClick={() => setShowBulkLabelModal(false)}
            className="text-slate-400 hover:text-white transition p-1 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-5 flex-1 overflow-y-auto space-y-4 grid grid-cols-1 lg:grid-cols-12 gap-5 lg:space-y-0">
          
          {/* Left Column: Selection Controls (5 cols) */}
          <div className="lg:col-span-5 space-y-4 pr-1">
            <div className="bg-slate-50 dark:bg-slate-950/30 p-4 rounded-xl border border-slate-200 dark:border-slate-800/80 space-y-3">
              <h4 className="text-xs font-black text-slate-800 dark:text-slate-100 uppercase tracking-wider">Filtros de Seleção</h4>
              
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-450 uppercase">Filial / Congregação</label>
                <select
                  value={bulkFilterFilial}
                  onChange={(e) => {
                    setBulkFilterFilial(e.target.value);
                    const matched = patrimonios.filter(p => {
                      const fMatch = e.target.value === 'all' || p.filialId === e.target.value;
                      const cMatch = bulkFilterCategory === 'all' || p.categoria === bulkFilterCategory;
                      return fMatch && cMatch;
                    });
                    setSelectedBulkAssets(matched.map(m => m.id));
                  }}
                  className="w-full text-xs rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 text-slate-800 dark:text-slate-100"
                >
                  <option value="all">Todas Unidades</option>
                  <option value="SEDE">Igreja Sede - Central</option>
                  {obterCongregacoesAtivas(listFiliais).map(f => (
                    <option key={f.id} value={f.id}>{f.name}</option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-450 uppercase">Categoria do Bem</label>
                <select
                  value={bulkFilterCategory}
                  onChange={(e) => {
                    setBulkFilterCategory(e.target.value);
                    const matched = patrimonios.filter(p => {
                      const fMatch = bulkFilterFilial === 'all' || p.filialId === bulkFilterFilial;
                      const cMatch = e.target.value === 'all' || p.categoria === e.target.value;
                      return fMatch && cMatch;
                    });
                    setSelectedBulkAssets(matched.map(m => m.id));
                  }}
                  className="w-full text-xs rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 text-slate-800 dark:text-slate-100"
                >
                  <option value="all">Todas as Categorias</option>
                  {patrimonioCategories.map(cat => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Checklist Box */}
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col h-[280px]">
              <div className="bg-slate-50 dark:bg-slate-950/40 p-2.5 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center text-xs font-bold">
                <span className="text-slate-655 dark:text-slate-350">
                  Bens Disponíveis ({
                    patrimonios.filter(p => {
                      const fMatch = bulkFilterFilial === 'all' || p.filialId === bulkFilterFilial;
                      const cMatch = bulkFilterCategory === 'all' || p.categoria === bulkFilterCategory;
                      return fMatch && cMatch;
                    }).length
                  })
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const filtered = patrimonios.filter(p => {
                      const fMatch = bulkFilterFilial === 'all' || p.filialId === bulkFilterFilial;
                      const cMatch = bulkFilterCategory === 'all' || p.categoria === bulkFilterCategory;
                      return fMatch && cMatch;
                    });
                    if (selectedBulkAssets.length === filtered.length) {
                      setSelectedBulkAssets([]);
                    } else {
                      setSelectedBulkAssets(filtered.map(p => p.id));
                    }
                  }}
                  className="text-[10px] text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer font-bold"
                >
                  Inverter Seleção
                </button>
              </div>

              <div className="p-2 overflow-y-auto flex-1 space-y-1 bg-white dark:bg-slate-900">
                {patrimonios.filter(p => {
                  const fMatch = bulkFilterFilial === 'all' || p.filialId === bulkFilterFilial;
                  const cMatch = bulkFilterCategory === 'all' || p.categoria === bulkFilterCategory;
                  return fMatch && cMatch;
                }).map(p => {
                  const isChecked = selectedBulkAssets.includes(p.id);
                  return (
                    <label key={p.id} className="flex items-center gap-2.5 p-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-850 cursor-pointer text-xs select-none">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => {
                          if (isChecked) {
                            setSelectedBulkAssets(prev => prev.filter(id => id !== p.id));
                          } else {
                            setSelectedBulkAssets(prev => [...prev, p.id]);
                          }
                        }}
                        className="rounded border-slate-300 text-indigo-650 focus:ring-indigo-500 h-3.5 w-3.5"
                      />
                      <div className="truncate flex-1">
                        <p className="font-extrabold font-mono text-[10px] text-indigo-600 dark:text-indigo-400 leading-none">{p.codigoPatrimonial}</p>
                        <p className="text-slate-800 dark:text-slate-200 truncate font-semibold mt-0.5">{p.descricao}</p>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right Column: Visual Preview & Live Grid (7 cols) */}
          <div className="lg:col-span-7 flex flex-col space-y-3">
            <div className="flex justify-between items-center">
              <span className="text-[10px] font-black text-slate-450 uppercase tracking-widest flex items-center gap-1">
                <Eye className="h-4 w-4" />
                Visualização do Lote ({selectedBulkAssets.length} selecionadas)
              </span>
              <p className="text-[10px] text-slate-450 font-bold">
                Página A4 (Grade de 3 Colunas)
              </p>
            </div>

            {/* Simulated Sheet Box */}
            <div className="bg-slate-100 dark:bg-slate-950 p-4 rounded-2xl border border-slate-200 dark:border-slate-850/80 overflow-y-auto flex-1 max-h-[380px] min-h-[250px] shadow-inner">
              {selectedBulkAssets.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center p-8 text-slate-400 space-y-2">
                  <QrCode className="h-10 w-10 text-slate-300 animate-pulse" />
                  <p className="text-xs font-bold">Nenhum bem selecionado para as etiquetas.</p>
                  <p className="text-[10px]">Use os filtros ao lado e marque os itens para gerar a visualização prévia.</p>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3 bg-white p-4 rounded-xl shadow-md border border-slate-200 text-black">
                  {selectedBulkAssets.map(id => {
                    const item = patrimonios.find(p => p.id === id);
                    if (!item) return null;
                    return (
                      <div key={item.id} className="border border-slate-300 rounded-lg p-2.5 flex flex-col items-center justify-between text-center space-y-1.5 select-none font-sans" style={{ minHeight: '140px' }}>
                        <p className="text-[7px] font-black uppercase tracking-wider text-center border-b border-black w-full pb-0.5 leading-none">
                          AD BRÁS — PARAÍBA
                        </p>
                        <div className="bg-white p-1 border border-slate-100">
                          <QRCodeSVG
                            xmlns="http://www.w3.org/2000/svg"
                            value={window.location.origin + '/?asset=' + item.codigoPatrimonial}
                            size={56}
                            level="M"
                          />
                        </div>
                        <p className="font-mono text-xs font-black text-black leading-none">{item.codigoPatrimonial}</p>
                        <p className="text-[8px] font-bold truncate max-w-full text-black leading-none">{item.descricao}</p>
                        <p className="text-[6px] font-medium text-slate-600 truncate max-w-full leading-none">
                          {item.filialId === 'SEDE' ? 'Sede' : getFilialName(item.filialId)} — {item.departamento}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Disclaimer & Info */}
            <div className="p-3 bg-amber-50 dark:bg-amber-950/20 rounded-xl border border-amber-150 dark:border-amber-950/45 text-[10px] text-slate-600 dark:text-slate-400 leading-normal">
              💡 <strong>Dica de Impressão:</strong> Ao clicar em "Imprimir", desative as opções "Cabeçalho e rodapé" e configure "Margens: Nenhuma" nas opções avançadas de impressão do seu navegador para maximizar o alinhamento das etiquetas adesivas.
            </div>
          </div>
        </div>

        {/* Footer controls */}
        <div className="p-4 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2.5">
          <button
            type="button"
            onClick={() => setShowBulkLabelModal(false)}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-850 px-4 py-2.5 text-xs font-bold text-slate-700 dark:text-slate-350 transition cursor-pointer"
          >
            Fechar
          </button>
          <button
            type="button"
            disabled={selectedBulkAssets.length === 0}
            onClick={() => {
              addAuditLog(`Imprimiu lote de ${selectedBulkAssets.length} etiquetas patrimoniais com QR Code.`);
              setTimeout(() => {
                PrintService.printElement('print-area-container', 'Etiquetas de Patrimônio - AD Brás Paraíba');
              }, 100);
            }}
            className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2.5 text-xs font-bold transition shadow-lg shadow-indigo-650/15 disabled:opacity-55 disabled:cursor-not-allowed flex items-center gap-1.5 font-sans cursor-pointer"
          >
            <Printer className="h-4 w-4" />
            Imprimir Etiquetas ({selectedBulkAssets.length})
          </button>
        </div>
      </div>
    </div>
  )}

  {/* ELEMENTO OCULTO EXCLUSIVO PARA IMPRESSÃO EM LOTE (Habilitado via CSS Print Injector) */}
  <div id="print-area-container" className="absolute left-[-9999px] top-[-9999px] w-[900px] h-auto overflow-visible bg-white text-black p-0 m-0">
    <div className="grid grid-cols-3 gap-x-4 gap-y-6 bg-white" style={{ fontFamily: 'sans-serif' }}>
      {selectedBulkAssets.map(id => {
        const item = patrimonios.find(p => p.id === id);
        if (!item) return null;
        return (
          <div 
            key={item.id} 
            className="border-2 border-black rounded-xl p-4 flex flex-col items-center justify-between text-center bg-white" 
            style={{ 
              pageBreakInside: 'avoid', 
              height: '210px', 
              boxSizing: 'border-box' 
            }}
          >
            <p className="text-[10px] font-black uppercase tracking-widest text-center border-b-2 border-black w-full pb-1 leading-none text-black">
              AD BRÁS — PARAÍBA
            </p>
            <div className="bg-white p-1 border border-slate-200 my-2">
              <QRCodeSVG
                xmlns="http://www.w3.org/2000/svg"
                value={window.location.origin + '/?asset=' + item.codigoPatrimonial}
                size={84}
                level="H"
              />
            </div>
            <p className="font-mono text-base font-black text-black leading-none tracking-wider">{item.codigoPatrimonial}</p>
            <p className="text-xs font-extrabold truncate max-w-full text-black mt-1 leading-tight">{item.descricao}</p>
            <p className="text-[9px] font-bold text-slate-700 truncate max-w-full mt-1 leading-none">
              {item.filialId === 'SEDE' ? 'Sede - Central' : getFilialName(item.filialId)}
            </p>
            <p className="text-[8px] font-semibold text-slate-500 truncate max-w-full mt-0.5 leading-none">
              {item.departamento} — {item.categoria}
            </p>
          </div>
        );
      })}
    </div>
  </div>

  {/* Sensitive Action Security Dialog */}
  <SensitiveActionDialog
    isOpen={sensitiveDialog.isOpen}
    onClose={() => setSensitiveDialog(prev => ({ ...prev, isOpen: false }))}
    permission={sensitiveDialog.permission}
    title={sensitiveDialog.title}
    description={sensitiveDialog.description}
    targetFilialId={currentFilial.id}
    currentUser={currentUser}
    actionDetails={sensitiveDialog.actionDetails}
    onConfirm={sensitiveDialog.onConfirm}
  />
</div>
  );
}
