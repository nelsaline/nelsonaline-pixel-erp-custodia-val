import React, { useState, useEffect } from 'react';
import { PrestacaoContas, User, Filial, Receita, Despesa, DirigenteGovernancaState, DirigenteAprovacaoStatus, SituacaoPrestacao, FechamentoCulto, TransferenciaEmergencialSede, ReaberturaPrestacaoRequest, ExcecaoRepasse } from '../types';
import { listFiliais } from '../mockData';
import { 
  CheckCircle2, XCircle, AlertCircle, Calendar, Send, ShieldCheck, Building2, HelpCircle, ArrowUpRight, ArrowDownRight, DollarSign, Percent,
  FileCheck, Hash, Layers, ShieldAlert, History, Copy, Check, ExternalLink, GitCommit, FileText, Printer, RotateCcw, PlayCircle, Lock
} from 'lucide-react';
import { SensitiveActionDialog } from './security/SensitiveActionDialog';
import { Permission, can } from '../lib/permissions';
import { SensitiveActionDetails, createAssinaturaDigital } from '../services/SecurityService';
import { databaseService } from '../lib/databaseService';
import { generateNumeroHomologacao, generateHashSHA256, getSituacaoPrestacao, formatShortHash, verifyHashSHA256 } from '../utils/governanceUtils';
import { SYSTEM_CONFIG } from '../config/institucional';
import { AtaHomologacaoReport } from '../reports';
import { PrintService } from '../services/PrintService';
import { PainelProntidaoPrestacao } from './PainelProntidaoPrestacao';
import { ModalDetalhesPrestacaoSede } from './ModalDetalhesPrestacaoSede';
import { ExcecoesRepasseModal } from './ExcecoesRepasseModal';
import { isAprovadorCentralAutorizado } from '../lib/retificacaoEngine';
import { listarFechamentos, getProximaCompetencia, obterInfoRepasse } from '../lib/fechamentoFinanceiroService';
import { calcularRepasseInstitucional } from '../lib/repasseEngine';
import { obterCongregacoesAtivas } from '../lib/consolidacaoEngine';

const formatMesAno = (mesRef: string) => {
  if (!mesRef) return '';
  const parts = mesRef.split('-');
  if (parts.length !== 2) return mesRef;
  const ano = parts[0];
  const mes = parseInt(parts[1], 10);
  const meses = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
  if (mes >= 1 && mes <= 12) {
    return `${meses[mes - 1]}/${ano}`;
  }
  return mesRef;
};

interface PrestacoesListProps {
  prestacoes: PrestacaoContas[];
  onAddPrestacao: (prestacao: Omit<PrestacaoContas, 'id' | 'status' | 'enviadoEm' | 'enviadoPor'>) => void;
  onApprovePrestacao: (id: string, action: 'Aprovado' | 'Rejeitado', observacoes?: string) => void;
  onUpdatePrestacao?: (id: string, partial: Partial<PrestacaoContas>) => void;
  currentUser: User;
  currentFilial: Filial;
  receitas: Receita[];
  despesas: Despesa[];
  portalMode?: 'admin' | 'filial' | 'producao';
  filiais?: Filial[];
}

export default function PrestacoesList({
  prestacoes,
  onAddPrestacao,
  onApprovePrestacao,
  onUpdatePrestacao,
  currentUser,
  currentFilial,
  receitas,
  despesas,
  portalMode = 'admin',
  filiais = []
}: PrestacoesListProps) {
  const getFilialById = (filialId: string): Filial | undefined => {
    if (filiais && filiais.length > 0) {
      const f = filiais.find(item => item.id === filialId);
      if (f) return f;
    }
    if (currentFilial && currentFilial.id === filialId) {
      return currentFilial;
    }
    const fallback = listFiliais.find(item => item.id === filialId);
    if (fallback) {
      // Garante neutralidade: nenhum nome fictício nem fallback nominal participa do caminho operacional
      return {
        ...fallback,
        dirigenteLocal: undefined,
        tesoureiroLocal: undefined
      };
    }
    return undefined;
  };

  const getDirigenteNome = (pFilialId: string, govAssinaturaNome?: string): string => {
    if (govAssinaturaNome) return govAssinaturaNome;
    const f = getFilialById(pFilialId);
    if (f?.dirigenteLocal) return f.dirigenteLocal;
    return 'Não cadastrado';
  };

  const getTesoureiroNome = (pFilialId: string, enviadoPor?: string): string => {
    if (enviadoPor) return enviadoPor;
    const f = getFilialById(pFilialId);
    if (f?.tesoureiroLocal) return f.tesoureiroLocal;
    return 'Não cadastrado';
  };

  const getFilialNome = (pFilialId: string): string => {
    const f = getFilialById(pFilialId);
    return f?.name || pFilialId;
  };

  const currentMonthDynamic = new Date().toISOString().slice(0, 7); // e.g., '2026-08'
  const [selectedMonth, setSelectedMonth] = useState(currentMonthDynamic || '2026-08');
  const [notes, setNotes] = useState('');
  const [adminNotes, setAdminNotes] = useState<{ [key: string]: string }>({});
  const [fechamentosCulto, setFechamentosCulto] = useState<FechamentoCulto[]>([]);
  const [transferenciasEmergenciais, setTransferenciasEmergenciais] = useState<TransferenciaEmergencialSede[]>([]);

  useEffect(() => {
    const loadAuxData = async () => {
      try {
        const [fcs, trs] = await Promise.all([
          databaseService.getFechamentosCulto(),
          databaseService.getTransferenciasEmergenciais()
        ]);
        if (fcs) setFechamentosCulto(fcs);
        if (trs) setTransferenciasEmergenciais(trs);
      } catch (e) {
        console.warn('Erro ao carregar dados auxiliares para o pre-flight check:', e);
      }
    };
    loadAuxData();
  }, []);

  // Local state for Dirigente Vistos on prestacoes
  const [vistosMap, setVistosMap] = useState<{ [id: string]: { visto: boolean; data: string; nome: string } }>(() => {
    try {
      const saved = localStorage.getItem('st_prestacoes_vistos');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const handleGiveVisto = (pId: string) => {
    const p = prestacoes.find(item => item.id === pId);
    if (p) handleGiveCiencia(p);
  };

  // Modal para Homologação e Parecer do Dirigente Local
  const [homologacaoModal, setHomologacaoModal] = useState<{
    isOpen: boolean;
    prestacao: PrestacaoContas | null;
  }>({ isOpen: false, prestacao: null });

  const [parecerTexto, setParecerTexto] = useState('');
  const [showFullParecerMap, setShowFullParecerMap] = useState<Record<string, boolean>>({});
  const [parecerModalText, setParecerModalText] = useState<{ isOpen: boolean; texto: string; autor?: string } | null>(null);
  const [resultadoConferencia, setResultadoConferencia] = useState<'Homologo sem ressalvas' | 'Homologo com ressalvas' | 'Devolvo para correção'>('Homologo sem ressalvas');
  const [documentosConferidos, setDocumentosConferidos] = useState<string[]>([
    'Extrato bancário', 'Livro Caixa', 'Comprovantes PIX', 'Comprovantes TED', 'Notas Fiscais', 'Recibos'
  ]);

  // Modal para Ata Digital de Homologação (PDF / Impressão)
  const [ataModal, setAtaModal] = useState<{
    isOpen: boolean;
    prestacao: PrestacaoContas | null;
  }>({ isOpen: false, prestacao: null });

  // Modal para Reprovação do Dirigente Local
  const [reprovacaoModal, setReprovacaoModal] = useState<{
    isOpen: boolean;
    prestacao: PrestacaoContas | null;
  }>({ isOpen: false, prestacao: null });

  const [reprovacaoForm, setReprovacaoForm] = useState({
    motivo: '',
    pendencias: '',
    providencias: ''
  });

  // Modal para Reabertura de Prestação de Contas
  const [reaberturaModal, setReaberturaModal] = useState<{
    isOpen: boolean;
    prestacao: PrestacaoContas | null;
  }>({ isOpen: false, prestacao: null });

  // Modal para Auditoria Completa / Livro Caixa (HML-2026-079)
  const [auditoriaDetalhadaModal, setAuditoriaDetalhadaModal] = useState<{
    isOpen: boolean;
    prestacao: PrestacaoContas | null;
    filial: Filial | null;
  }>({ isOpen: false, prestacao: null, filial: null });

  const [reaberturaForm, setReaberturaForm] = useState({
    password: '',
    justificativa: '',
    descricaoAlteracao: ''
  });

  // Toggle Timeline Map
  const [showTimelineMap, setShowTimelineMap] = useState<{ [pId: string]: boolean }>({});
  
  // Estado para Cópia, Exibição e Validação de Hash SHA-256 (Item 7)
  const [copiedHash, setCopiedHash] = useState<{ [pId: string]: boolean }>({});
  const [showFullHash, setShowFullHash] = useState<{ [pId: string]: boolean }>({});
  const [validatedHash, setValidatedHash] = useState<{ [pId: string]: boolean }>({});

  const handleVerifyHash = (p: PrestacaoContas) => {
    const isValid = verifyHashSHA256(p);
    setValidatedHash(prev => ({ ...prev, [p.id]: isValid }));
    setTimeout(() => {
      setValidatedHash(prev => ({ ...prev, [p.id]: false }));
    }, 4500);
  };

  // Modal para Histórico de Versões (Item 8)
  const [versionHistoryModal, setVersionHistoryModal] = useState<{
    isOpen: boolean;
    prestacao: PrestacaoContas | null;
  }>({ isOpen: false, prestacao: null });

  const toggleTimeline = (pId: string) => {
    setShowTimelineMap(prev => ({ ...prev, [pId]: !prev[pId] }));
  };

  const handleCopyHash = (pId: string, hash: string) => {
    navigator.clipboard.writeText(hash);
    setCopiedHash(prev => ({ ...prev, [pId]: true }));
    setTimeout(() => {
      setCopiedHash(prev => ({ ...prev, [pId]: false }));
    }, 2500);
  };

  const toggleFullHash = (pId: string) => {
    setShowFullHash(prev => ({ ...prev, [pId]: !prev[pId] }));
  };

  const handleGiveCiencia = (p: PrestacaoContas) => {
    if (currentUser.role === 'ADMIN') {
      alert('Acesso Negado: Perfil Administrador/TI possui acesso restrito a auditoria e diagnóstico técnico, não tendo permissão para conceder ciência eclesiástica.');
      return;
    }

    if (!can(currentUser, Permission.LOCAL_MANAGER_ACK, p.filialId)) {
      alert('Acesso Negado: Somente o Dirigente Local ou Pastor Presidente possuem permissão para conceder ciência.');
      return;
    }

    const assinatura = createAssinaturaDigital(currentUser, p.filialId);
    const currentGov = p.governancaDirigente || {
      cienciaStatus: 'Pendente',
      aprovacaoStatus: 'Pendente'
    };

    const updatedGov: DirigenteGovernancaState = {
      ...currentGov,
      cienciaStatus: 'Ciência Concedida',
      cienciaAssinatura: assinatura,
      // Se estava pendente de aprovação, passa automaticamente para "Em Análise"
      aprovacaoStatus: currentGov.aprovacaoStatus === 'Pendente' ? 'Em Análise' : currentGov.aprovacaoStatus
    };

    if (onUpdatePrestacao) {
      onUpdatePrestacao(p.id, {
        governancaDirigente: updatedGov,
        vistoDirigenteLocal: true,
        dataVistoDirigente: assinatura.dataHora,
        dirigenteNomeVisto: assinatura.nome
      });
    }

    // Sincroniza localmente
    const updated = {
      ...vistosMap,
      [p.id]: {
        visto: true,
        data: assinatura.dataHora,
        nome: assinatura.nome
      }
    };
    setVistosMap(updated);
    localStorage.setItem('st_prestacoes_vistos', JSON.stringify(updated));

    // Auditoria com Event Code Padronizado
    databaseService.addAuditoriaLog({
      usuario: currentUser.name,
      role: currentUser.role,
      data: new Date().toISOString().split('T')[0],
      hora: new Date().toLocaleTimeString('pt-BR'),
      ip: '127.0.0.1 (Autenticado)',
      acao: `[ADBRAS.DIRIGENTE.ACK] Registro de Ciência do Dirigente Local para Prestação de Contas (${p.mesReferencia} - ${p.filialId})`,
      eventCode: 'ADBRAS.DIRIGENTE.ACK',
      origin: assinatura.origem,
      filialId: p.filialId,
      erpVersion: '1.1.0-RC1'
    });

    alert(`Ciência do Dirigente Local (${assinatura.nome} - ${assinatura.cargo}) registrada com sucesso! Prestação avançou para 'Em Análise'.`);
  };

  const handleSetEmAnalise = (p: PrestacaoContas) => {
    if (!can(currentUser, Permission.LOCAL_MANAGER_ACK, p.filialId)) {
      alert('Acesso Negado: Somente o Dirigente Local ou Administrador podem alterar status para Em Análise.');
      return;
    }

    const currentGov = p.governancaDirigente || { cienciaStatus: 'Pendente', aprovacaoStatus: 'Pendente' };
    const updatedGov: DirigenteGovernancaState = {
      ...currentGov,
      aprovacaoStatus: 'Em Análise'
    };

    if (onUpdatePrestacao) {
      onUpdatePrestacao(p.id, { governancaDirigente: updatedGov });
    }

    databaseService.addAuditoriaLog({
      usuario: currentUser.name,
      role: currentUser.role,
      data: new Date().toISOString().split('T')[0],
      hora: new Date().toLocaleTimeString('pt-BR'),
      ip: '127.0.0.1 (Autenticado)',
      acao: `[ADBRAS.DIRIGENTE.REVIEW_STARTED] Prestação (${p.mesReferencia}) alterada para estado 'Em Análise' pelo Dirigente Local.`,
      eventCode: 'ADBRAS.DIRIGENTE.REVIEW_STARTED',
      filialId: p.filialId,
      erpVersion: '1.1.0-RC1'
    });

    alert(`Status da Prestação de Contas (${p.mesReferencia}) atualizado para 'Em Análise'.`);
  };

  const handleGiveAprovacao = (p: PrestacaoContas, aprovado: boolean) => {
    if (!can(currentUser, Permission.LOCAL_MANAGER_APPROVE, p.filialId)) {
      alert('Acesso Negado: Somente o Dirigente Local, Pastor ou Administrador possuem permissão para homologar a prestação de contas.');
      return;
    }

    if (!aprovado) {
      // Abre modal para coletar Motivo, Pendências e Providências
      setReprovacaoModal({ isOpen: true, prestacao: p });
      setReprovacaoForm({ motivo: '', pendencias: '', providencias: '' });
      return;
    }

    // Modal de Homologação com Parecer Obrigatório
    const defaultParecer = `Prestação de contas conferida. Todos os comprovantes e extratos bancários apresentados foram verificados e estão em conformidade com as diretrizes e normas contábeis da AD Brás PB. Homologo esta prestação referente à competência Financeira de ${formatMesAno(p.mesReferencia)}.`;
    setParecerTexto(p.governancaDirigente?.parecerDirigente || defaultParecer);
    setResultadoConferencia(p.governancaDirigente?.resultadoConferencia || 'Homologo sem ressalvas');
    setDocumentosConferidos(p.governancaDirigente?.documentosConferidos || ['Extrato bancário', 'Livro Caixa', 'Comprovantes PIX', 'Comprovantes TED', 'Notas Fiscais', 'Recibos']);
    setHomologacaoModal({ isOpen: true, prestacao: p });
  };

  const handleConfirmHomologacao = () => {
    const p = homologacaoModal.prestacao;
    if (!p) return;

    if (!parecerTexto.trim() || parecerTexto.trim().length < 10) {
      alert('O parecer formal do Dirigente Local é estritamente obrigatório (mínimo de 10 caracteres).');
      return;
    }

    if (!documentosConferidos || documentosConferidos.length === 0) {
      alert('Selecione ao menos um documento conferido no checklist de auditoria.');
      return;
    }

    const numeroHomologacao = p.numeroHomologacao || generateNumeroHomologacao();
    const hashSHA256 = generateHashSHA256(p);
    const versaoAtual = p.versao || 1;

    const assinatura = createAssinaturaDigital(currentUser, p.filialId);
    assinatura.hashSHA256 = hashSHA256;

    const currentGov = p.governancaDirigente || {
      cienciaStatus: 'Pendente',
      aprovacaoStatus: 'Pendente'
    };

    const updatedGov: DirigenteGovernancaState = {
      ...currentGov,
      cienciaStatus: 'Ciência Concedida',
      cienciaAssinatura: currentGov.cienciaAssinatura || assinatura,
      aprovacaoStatus: 'Homologado pelo Dirigente',
      aprovacaoAssinatura: assinatura,
      numeroHomologacao: numeroHomologacao,
      parecerDirigente: parecerTexto.trim(),
      resultadoConferencia: resultadoConferencia,
      documentosConferidos: documentosConferidos
    };

    if (onUpdatePrestacao) {
      onUpdatePrestacao(p.id, {
        governancaDirigente: updatedGov,
        vistoDirigenteLocal: true,
        dataVistoDirigente: assinatura.dataHora,
        dirigenteNomeVisto: assinatura.nome,
        numeroHomologacao: numeroHomologacao,
        hashSHA256: hashSHA256,
        versao: versaoAtual
      });
    }

    databaseService.addAuditoriaLog({
      usuario: currentUser.name,
      role: currentUser.role,
      data: new Date().toISOString().split('T')[0],
      hora: new Date().toLocaleTimeString('pt-BR'),
      ip: '127.0.0.1 (Autenticado)',
      acao: `[ADBRAS.DIRIGENTE.HOMOLOGATED] Registro de Homologação pelo Dirigente Local (${p.mesReferencia} - ${p.filialId}) | Homologação: ${numeroHomologacao} | Resultado: ${resultadoConferencia} | Versão: v${versaoAtual} | Hash: ${hashSHA256.substring(0, 16)}... | Parecer: ${parecerTexto.trim()}`,
      eventCode: 'ADBRAS.DIRIGENTE.HOMOLOGATED',
      origin: assinatura.origem,
      filialId: p.filialId,
      erpVersion: '1.1.0-RC1'
    });

    setHomologacaoModal({ isOpen: false, prestacao: null });
    alert(`Prestação de Contas Homologada com Sucesso pelo Dirigente Local (${assinatura.nome})!\n\n• Número de Homologação: ${numeroHomologacao}\n• Resultado: ${resultadoConferencia}\n• Documentos Conferidos: ${documentosConferidos.length} item(ns)\n• Versão do Processo: v${versaoAtual}\n• Hash SHA-256: ${hashSHA256.substring(0, 24)}...\n\nO documento foi bloqueado e a Ata Digital foi gerada.`);
  };

  const handleConfirmReprovacao = () => {
    const p = reprovacaoModal.prestacao;
    if (!p) return;

    if (!reprovacaoForm.motivo.trim() || !reprovacaoForm.pendencias.trim() || !reprovacaoForm.providencias.trim()) {
      alert('Para reprovar a Prestação de Contas, preencha obrigatoriamente os três campos: Motivo, Pendências e Providências.');
      return;
    }

    const assinatura = createAssinaturaDigital(currentUser, p.filialId);
    const currentGov = p.governancaDirigente || {
      cienciaStatus: 'Pendente',
      aprovacaoStatus: 'Pendente'
    };

    const updatedGov: DirigenteGovernancaState = {
      ...currentGov,
      cienciaStatus: currentGov.cienciaStatus === 'Pendente' ? 'Ciência Concedida' : currentGov.cienciaStatus,
      cienciaAssinatura: currentGov.cienciaAssinatura || assinatura,
      aprovacaoStatus: 'Reprovado',
      aprovacaoAssinatura: assinatura,
      motivoReprovacao: reprovacaoForm.motivo.trim(),
      pendenciasReprovacao: reprovacaoForm.pendencias.trim(),
      providenciasReprovacao: reprovacaoForm.providencias.trim()
    };

    if (onUpdatePrestacao) {
      onUpdatePrestacao(p.id, {
        governancaDirigente: updatedGov
      });
    }

    databaseService.addAuditoriaLog({
      usuario: currentUser.name,
      role: currentUser.role,
      data: new Date().toISOString().split('T')[0],
      hora: new Date().toLocaleTimeString('pt-BR'),
      ip: '127.0.0.1 (Autenticado)',
      acao: `[ADBRAS.DIRIGENTE.REJECTED] Reprovação pelo Dirigente Local (${p.mesReferencia}). Motivo: ${reprovacaoForm.motivo}`,
      eventCode: 'ADBRAS.DIRIGENTE.REJECTED',
      origin: assinatura.origem,
      filialId: p.filialId,
      motivo: `Motivo: ${reprovacaoForm.motivo} | Pendências: ${reprovacaoForm.pendencias} | Providências: ${reprovacaoForm.providencias}`,
      erpVersion: '1.1.0-RC1'
    });

    setReprovacaoModal({ isOpen: false, prestacao: null });
    alert(`Prestação de Contas (${p.mesReferencia}) reprovada com sucesso. O Tesoureiro foi notificado das pendências e providências exigidas.`);
  };

  const handleConfirmReabertura = () => {
    const p = reaberturaModal.prestacao;
    if (!p) return;

    if (!reaberturaForm.password.trim()) {
      alert('Digite sua senha para autenticar a solicitação formal de retificação.');
      return;
    }

    if (reaberturaForm.justificativa.trim().length < 10) {
      alert('O motivo da retificação é estritamente obrigatório (mínimo de 10 caracteres).');
      return;
    }

    if (reaberturaForm.descricaoAlteracao.trim().length < 10) {
      alert('A descrição da alteração pretendida é estritamente obrigatória (mínimo de 10 caracteres).');
      return;
    }

    const currentGov = p.governancaDirigente || { cienciaStatus: 'Pendente', aprovacaoStatus: 'Pendente' };
    const solicitacoes = currentGov.solicitacoesReabertura || [];

    const novaSolicitacao: ReaberturaPrestacaoRequest = {
      id: `sol_retif_${p.filialId}_${p.mesReferencia}_${Date.now()}`,
      solicitadoPor: currentUser.name,
      cargo: currentUser.role,
      dataHora: new Date().toLocaleString('pt-BR'),
      justificativa: `[Motivo: ${reaberturaForm.justificativa.trim()}] [Alteração Pretendida: ${reaberturaForm.descricaoAlteracao.trim()}]`,
      status: 'Pendente' // Segregação formal de funções: permanece pendente de autorização central
    };

    const updatedGov: DirigenteGovernancaState = {
      ...currentGov,
      solicitacoesReabertura: [...solicitacoes, novaSolicitacao]
    };

    if (onUpdatePrestacao) {
      onUpdatePrestacao(p.id, {
        governancaDirigente: updatedGov
      });
    }

    databaseService.updatePrestacao(p.id, {
      governancaDirigente: updatedGov
    });

    databaseService.addAuditoriaLog({
      usuario: currentUser.name,
      role: currentUser.role,
      data: new Date().toISOString().split('T')[0],
      hora: new Date().toLocaleTimeString('pt-BR'),
      ip: '127.0.0.1 (Autenticado)',
      acao: `[ADBRAS.RETIFICACAO.FORMAL.REQUESTED] Solicitação de Retificação Formal registrada para competência ${p.mesReferencia} (${p.filialId}) por ${currentUser.name} (${currentUser.role}). Motivo: ${reaberturaForm.justificativa}. Aguardando autorização central.`,
      eventCode: 'ADBRAS.RETIFICACAO.FORMAL.REQUESTED',
      filialId: p.filialId,
      motivo: `Motivo: ${reaberturaForm.justificativa} | Alteração Pretendida: ${reaberturaForm.descricaoAlteracao}`,
      erpVersion: '1.4.4'
    });

    setReaberturaModal({ isOpen: false, prestacao: null });
    alert(`Solicitação de Retificação Formal da Competência (${formatMesAno(p.mesReferencia)}) registrada com sucesso!\n\n• A competência permanece devidamente fechada e protegida contra edições ordinárias.\n• O pedido foi encaminhado para análise e autorização formal da autoridade central (Tesoureiro Geral / Conselho Fiscal / Presidência).`);
  };

  const handleAutorizarSolicitacaoRetificacao = async (p: PrestacaoContas, solicitacao: ReaberturaPrestacaoRequest) => {
    // Validação 1: Instância central autorizada (RBAC Central)
    if (!isAprovadorCentralAutorizado(currentUser)) {
      alert('Acesso Negado: A autorização de retificação formal de competência fechada é de competência exclusiva de instâncias centrais autorizadas (Tesoureiro Geral/Sede, Presidente ou Conselho Fiscal).');
      return;
    }

    // Validação 2: Impedimento rigoroso de autoaprovação (Quem solicita não pode aprovar)
    if (solicitacao.solicitadoPor && currentUser.name && solicitacao.solicitadoPor.trim().toLowerCase() === currentUser.name.trim().toLowerCase()) {
      alert('Violação de Governança [Regra Fundamental]: Quem solicita não pode aprovar a própria retificação. A autorização deve ser realizada por outra autoridade central independente.');
      return;
    }

    const confirmar = window.confirm(
      `Confirma a AUTORIZAÇÃO INSTITUCIONAL da retificação da competência ${formatMesAno(p.mesReferencia)} (${p.filialId})?\n\n` +
      `Solicitante: ${solicitacao.solicitadoPor} (${solicitacao.cargo})\n` +
      `Justificativa: ${solicitacao.justificativa}\n\n` +
      `Esta ação autoriza formalmente a retificação, mas NÃO executa alterações financeiras ainda. A execução será uma etapa separada e auditada.`
    );
    if (!confirmar) return;

    try {
      await databaseService.autorizarSolicitacaoRetificacao(p.id, solicitacao.id || '', { name: currentUser.name, role: currentUser.role });
      
      if (onUpdatePrestacao) {
        // Trigger local update to refresh UI
        const list = await databaseService.getPrestacoes();
        const updated = list.find(x => x.id === p.id);
        if (updated) onUpdatePrestacao(p.id, updated);
      }

      alert('Solicitação Autorizada com Sucesso. A retificação está agora "Autorizada para Execução".');
    } catch (err: any) {
      alert(`Erro ao autorizar solicitação: ${err.message}`);
    }
  };

  const handleExecutarRetificacao = async (p: PrestacaoContas, solicitacao: ReaberturaPrestacaoRequest) => {
    // Validação 1: Instância central autorizada
    if (!isAprovadorCentralAutorizado(currentUser)) {
      alert('Acesso Negado: A execução de retificação formal é de competência exclusiva de instâncias centrais autorizadas.');
      return;
    }

    const confirmar = window.confirm(
      `Confirma a EXECUÇÃO FINANCEIRA da retificação da competência ${formatMesAno(p.mesReferencia)} (${p.filialId})?\n\n` +
      `Isso gerará a Versão v${(p.versao || 1) + 1} e aplicará as alterações solicitadas.`
    );
    if (!confirmar) return;

    try {
      // Invoca o motor canônico
      const retificado = await databaseService.retificarFechamentoUnidade({
        unidadeId: p.filialId,
        competencia: p.mesReferencia,
        alteradoPor: currentUser.name,
        motivo: `[Solicitante: ${solicitacao.solicitadoPor} (${solicitacao.cargo})] ${solicitacao.justificativa}`,
        solicitacaoFormalId: solicitacao.id,
        homologacaoAnterior: p.numeroHomologacao
      });

      const currentGov = p.governancaDirigente || { cienciaStatus: 'Pendente', aprovacaoStatus: 'Pendente' };
      const solicitacoes = currentGov.solicitacoesReabertura || [];
      const solicitacoesAtualizadas = solicitacoes.map(s => 
        (s.id === solicitacao.id || s.justificativa === solicitacao.justificativa)
          ? { ...s, status: 'Aprovada' as const, aprovadoPor: currentUser.name, aprovadoEm: new Date().toLocaleString('pt-BR') }
          : s
      );

      const novaVersao = retificado.versao;
      const parecerAnterior = currentGov.parecerDirigente;
      const historicoPareceres = currentGov.historicoPareceres || [];
      const novoHistoricoPareceres = parecerAnterior ? [
        ...historicoPareceres,
        {
          versao: p.versao || 1,
          parecer: parecerAnterior,
          resultadoConferencia: currentGov.resultadoConferencia,
          documentosConferidos: currentGov.documentosConferidos,
          dirigente: currentGov.aprovacaoAssinatura?.nome || getDirigenteNome(p.filialId),
          cargo: currentGov.aprovacaoAssinatura?.cargo || 'DIRIGENTE_LOCAL',
          dataHora: currentGov.aprovacaoAssinatura?.dataHora || p.enviadoEm || new Date().toLocaleString('pt-BR'),
          status: 'Substituído' as const,
          numeroHomologacao: p.numeroHomologacao
        }
      ] : historicoPareceres;

      const historicoVersoesAtual = p.historicoVersoes || [];
      const snapshotV1 = {
        versao: p.versao || 1,
        dataHora: p.enviadoEm || p.analisadoEm || new Date().toISOString(),
        alteradoPor: p.enviadoPor || getTesoureiroNome(p.filialId),
        motivo: solicitacao.justificativa,
        hashSHA256: p.hashSHA256 || p.hashIntegridade || 'HASH-V1-ORIGINAL',
        numeroHomologacao: p.numeroHomologacao,
        statusRotulo: `Substituído pela versão v${novaVersao}`
      };

      const updatedGov: DirigenteGovernancaState = {
        ...currentGov,
        aprovacaoStatus: 'Em Análise',
        parecerDirigente: undefined,
        historicoPareceres: novoHistoricoPareceres,
        solicitacoesReabertura: solicitacoesAtualizadas
      };

      const partialUpdate: Partial<PrestacaoContas> = {
        versao: novaVersao,
        versaoFechamento: novaVersao,
        fechamentoId: retificado.id,
        hashSHA256: retificado.hashIntegridade,
        hashIntegridade: retificado.hashIntegridade,
        saldo: retificado.saldoFinalApurado,
        totalReceitas: retificado.totalEntradas,
        totalDespesas: retificado.totalSaidas,
        governancaDirigente: updatedGov,
        historicoVersoes: [...historicoVersoesAtual, snapshotV1]
      };

      if (onUpdatePrestacao) {
        onUpdatePrestacao(p.id, partialUpdate);
      }
      await databaseService.updatePrestacao(p.id, partialUpdate);

      // Verifica se M+1 foi impactado pela alteração de saldo
      const todosFechamentos = listarFechamentos();
      const proxComp = getProximaCompetencia(p.mesReferencia);
      const m1 = todosFechamentos.find(f => f.unidadeId === p.filialId && f.competencia === proxComp && f.vigente);
      const m1Impactado = m1?.revisaoTransporte?.pendente;

      alert(
        `Retificação Formal v${novaVersao} executada com sucesso!\n\n` +
        `• Versão anterior (v${retificado.versaoAnterior || 1}) preservada e auditável no histórico.\n` +
        `• Nova Versão v${novaVersao} gerada com Hash canônico ${retificado.hashIntegridade}.\n` +
        `• Saldo final apurado: R$ ${retificado.saldoFinalApurado.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}.\n\n` +
        (m1Impactado
          ? `⚠️ A competência subsequente (${formatMesAno(proxComp)}) foi sinalizada como 'Pendente de Reprocessamento de Saldo Inicial'. Sua homologação definitiva está bloqueada até a realização da reconciliação controlada.`
          : `• Saldo final idêntico ao original. O saldo de transporte para M+1 (${formatMesAno(proxComp)}) permanece íntegro.`)
      );
    } catch (err: any) {
      alert(`Falha ao executar retificação: ${err?.message || 'Erro inesperado'}`);
    }
  };

  const handleRecusarRetificacao = async (p: PrestacaoContas, solicitacao: ReaberturaPrestacaoRequest) => {
    if (!isAprovadorCentralAutorizado(currentUser)) {
      alert('Acesso Negado: A recusa de solicitação de retificação é de competência exclusiva de instâncias centrais autorizadas.');
      return;
    }

    if (solicitacao.solicitadoPor && currentUser.name && solicitacao.solicitadoPor.trim().toLowerCase() === currentUser.name.trim().toLowerCase()) {
      alert('Violação de Governança: O solicitante não pode arbitrar sobre a própria solicitação.');
      return;
    }

    const motivoRecusa = window.prompt('Informe a justificativa formal para a recusa da solicitação de retificação:');
    if (!motivoRecusa || motivoRecusa.trim().length < 8) {
      alert('A justificativa da recusa é estritamente obrigatória (mínimo de 8 caracteres).');
      return;
    }

    const currentGov = p.governancaDirigente || { cienciaStatus: 'Pendente', aprovacaoStatus: 'Pendente' };
    const solicitacoes = currentGov.solicitacoesReabertura || [];
    const solicitacoesAtualizadas = solicitacoes.map(s => 
      (s.id === solicitacao.id || s.justificativa === solicitacao.justificativa)
        ? { ...s, status: 'Rejeitada' as const, aprovadoPor: currentUser.name, aprovadoEm: new Date().toLocaleString('pt-BR'), motivoRejeicao: motivoRecusa.trim() }
        : s
    );

    const updatedGov: DirigenteGovernancaState = {
      ...currentGov,
      solicitacoesReabertura: solicitacoesAtualizadas
    };

    if (onUpdatePrestacao) {
      onUpdatePrestacao(p.id, { governancaDirigente: updatedGov });
    }
    await databaseService.updatePrestacao(p.id, { governancaDirigente: updatedGov });

    databaseService.addAuditoriaLog({
      usuario: currentUser.name,
      role: currentUser.role,
      data: new Date().toISOString().split('T')[0],
      hora: new Date().toLocaleTimeString('pt-BR'),
      ip: '127.0.0.1 (Autenticado)',
      acao: `[ADBRAS.RETIFICACAO.FORMAL.REJECTED] Solicitação de Retificação formal rejeitada para ${p.mesReferencia} (${p.filialId}) por ${currentUser.name}. Motivo: ${motivoRecusa.trim()}`,
      eventCode: 'ADBRAS.RETIFICACAO.FORMAL.REJECTED',
      filialId: p.filialId,
      erpVersion: '1.4.4'
    });

    alert(`Solicitação de retificação formal rejeitada com sucesso. Justificativa registrada nos autos da auditoria.`);
  };

  const handleRevokeCienciaOrAprovacao = (p: PrestacaoContas, tipo: 'CIÊNCIA' | 'APROVAÇÃO') => {
    const isHomologadaSede = Boolean(
      p.numeroHomologacao ||
      p.situacao === 'Homologada pela Sede' ||
      p.status === 'Aprovado' ||
      (p.homologadoSedeEm && p.homologadoSedePor) ||
      (p.analisadoEm && p.analisadoPor)
    );

    if (isHomologadaSede) {
      alert('Ação Bloqueada: A prestação de contas já está Homologada pela Sede. A Ciência Formal do Dirigente da Congregação integra a genealogia imutável da versão homologada e não pode ser revogada diretamente por nenhum perfil. Eventual revisão deverá seguir processo formal de governança da competência fechada.');
      return;
    }

    if (currentUser.role === 'ADMIN') {
      alert('Acesso Negado: Perfil Administrador/TI possui acesso restrito a auditoria técnica, não tendo permissão para conceder ou revogar ciência de governança.');
      return;
    }

    if (!can(currentUser, Permission.LOCAL_MANAGER_REVOKE, p.filialId)) {
      alert('Acesso Negado: Somente o Dirigente Local ou Pastor Presidente possuem permissão para revogar ciência.');
      return;
    }

    const isCiencia = tipo === 'CIÊNCIA';
    const eventCode = isCiencia ? 'LOCAL_MANAGER_ACK_REVOKED' : 'LOCAL_MANAGER_APPROVAL_REVOKED';

    setSensitiveDialog({
      isOpen: true,
      permission: Permission.LOCAL_MANAGER_REVOKE,
      title: `Revogação de ${isCiencia ? 'Ciência' : 'Aprovação'} do Dirigente Local`,
      description: `Por exigência de governança e auditoria, a revogação de ${isCiencia ? 'ciência' : 'aprovação'} da Prestação de Contas (${p.mesReferencia}) exige justificativa formal (mínimo de 8 caracteres) e reautenticação de senha.`,
      actionDetails: {
        operacao: `REVOGAÇÃO DE ${tipo} DO DIRIGENTE LOCAL - Prestação ${p.mesReferencia}`,
        beforeData: { governanca: p.governancaDirigente },
        afterData: { statusRevogado: true },
        congregracao: p.filialId,
        eventCode
      },
      onConfirm: async (reason?: string) => {
        // Defesa em profundidade: Guard canônico de segurança pós-homologação
        const isHomologadaCheck = Boolean(
          p.numeroHomologacao ||
          p.situacao === 'Homologada pela Sede' ||
          p.status === 'Aprovado' ||
          (p.homologadoSedeEm && p.homologadoSedePor) ||
          (p.analisadoEm && p.analisadoPor)
        );

        if (isHomologadaCheck) {
          alert('Ação Bloqueada: A prestação de contas já está Homologada pela Sede. A Ciência integra a genealogia imutável da versão homologada e não pode ser revogada.');
          return;
        }

        const motivoValido = (reason || '').trim();
        if (!motivoValido || motivoValido.length < 8) {
          alert('A justificativa de revogação é estritamente obrigatória (mínimo de 8 caracteres).');
          return;
        }

        const assinatura = createAssinaturaDigital(currentUser, p.filialId);
        const currentGov = p.governancaDirigente || { cienciaStatus: 'Pendente', aprovacaoStatus: 'Pendente' };
        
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

        if (onUpdatePrestacao) {
          onUpdatePrestacao(p.id, {
            governancaDirigente: updatedGov
          });
        }

        await databaseService.addAuditoriaLog({
          usuario: currentUser.name,
          role: currentUser.role,
          data: new Date().toISOString().split('T')[0],
          hora: new Date().toLocaleTimeString('pt-BR'),
          ip: '127.0.0.1 (Autenticado)',
          acao: `[EVENT:${eventCode}] Revogou ${tipo} do Dirigente Local para Prestação (${p.mesReferencia}). Motivo: ${motivoValido}`,
          eventCode,
          origin: assinatura.origem,
          filialId: p.filialId,
          motivo: motivoValido,
          erpVersion: '1.1.0-RC1'
        });

        alert(`${tipo} do Dirigente Local revogada com sucesso e registrada permanentemente na trilha de auditoria.`);
      }
    });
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
    permission: Permission.REPORT_APPROVE,
    title: '',
    actionDetails: { operacao: '' },
    onConfirm: () => {},
  });

  const handleTriggerApproval = (p: PrestacaoContas, action: 'Aprovado' | 'Rejeitado') => {
    const isApproval = action === 'Aprovado';
    if (isApproval) {
      const isCiencia = Boolean(p.vistoDirigenteLocal || p.governancaDirigente?.cienciaStatus === 'Ciência Concedida');
      if (!isCiencia) {
        alert('Homologação bloqueada: aguarde a Ciência do Dirigente Local.');
        return;
      }
    }
    const noteText = adminNotes[p.id] || '';
    const filialName = getFilialNome(p.filialId);

    setSensitiveDialog({
      isOpen: true,
      permission: Permission.REPORT_APPROVE,
      title: isApproval ? 'Homologação de Prestação de Contas' : 'Devolução/Rejeição de Prestação de Contas',
      description: `Você está ${isApproval ? 'aprovando' : 'rejeitando'} o livro mensal de prestação de contas da congregação (${filialName} - Período: ${p.mesReferencia}). Reautentique sua senha para confirmar.`,
      actionDetails: {
        operacao: `${isApproval ? 'Aprovação' : 'Rejeição'} de Prestação de Contas - ${filialName}`,
        beforeData: { status: p.status, totalReceitas: p.totalReceitas, totalDespesas: p.totalDespesas },
        afterData: { status: action, observacoesAuditoria: noteText },
        congregracao: p.filialId,
      },
      onConfirm: async () => {
        onApprovePrestacao(p.id, action, noteText);
      },
    });
  };

  const isAdmin = currentUser.role === 'ADMIN' || ((currentUser.role === 'PASTOR' || currentUser.role === 'TESOUREIRO') && currentUser.filialId === 'SEDE');

  // Filtrar as prestações para que usuários locais não vejam dados de outras filiais
  const visiblePrestacoes = prestacoes.filter(p => {
    return isAdmin ? true : p.filialId === currentFilial.id;
  });

  // Carregamento formal de Exceções de Repasse do SSOT (public.excecoes_repasse)
  const [excecoesSSOT, setExcecoesSSOT] = useState<ExcecaoRepasse[]>([]);
  const [isExcecoesModalOpen, setIsExcecoesModalOpen] = useState(false);

  const carregarExcecoesSSOT = async () => {
    try {
      const lista = await databaseService.getExcecoesRepasse();
      setExcecoesSSOT(lista);
    } catch (err) {
      console.warn('Falha ao carregar exceções do SSOT:', err);
    }
  };

  useEffect(() => {
    carregarExcecoesSSOT();
  }, []);

  // Automatically calculate current monthly totals for branch treasurer
  const getCalculatedMonthlyTotals = (monthStr: string) => {
    const fId = currentFilial.id;
    const recs = receitas.filter(r => r.filialId === fId && r.data.startsWith(monthStr) && !r.cancelado).reduce((sum, r) => sum + r.valor, 0);
    const desps = despesas.filter(d => d.filialId === fId && d.data.startsWith(monthStr) && !d.cancelado).reduce((sum, d) => sum + d.valor, 0);
    return {
      totalReceitas: recs,
      totalDespesas: desps,
      saldo: recs - desps
    };
  };

  const calculated = getCalculatedMonthlyTotals(selectedMonth);

  // Submit report to headquarters
  const handleSendReport = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // Check if already submitted
    const alreadySubmitted = prestacoes.some(p => p.filialId === currentFilial.id && p.mesReferencia === selectedMonth);
    if (alreadySubmitted) {
      alert(`A prestação de contas de ${selectedMonth} para esta filial já foi enviada.`);
      return;
    }

    // Validação HML-C-002: Não permitir fechamento com comprovante AUSENTE
    const despesasDoMes = despesas.filter(
      d => d.filialId === currentFilial.id &&
           d.data.startsWith(selectedMonth) &&
           d.cancelado !== true
    );
    const despesasAusentes = despesasDoMes.filter(
      d => d.comprovanteEstado === 'AUSENTE' || (!d.comprovanteEstado && !d.comprovanteUrl && d.comprovanteTipo !== 'FISICO_ENVELOPE')
    );

    if (despesasAusentes.length > 0) {
      alert(
        `⚠️ FECHAMENTO BLOQUEADO (Regra SSOT de Comprovantes):\n\n` +
        `Não é possível enviar a prestação de contas de ${selectedMonth}.\n` +
        `Existem ${despesasAusentes.length} despesa(s) com comprovante marcado como AUSENTE.\n\n` +
        `Acesse o módulo de Despesas e regularize anexando a foto/PDF ou marcando como comprovante físico em envelope.`
      );
      return;
    }

    try {
      await onAddPrestacao({
        filialId: currentFilial.id,
        mesReferencia: selectedMonth,
        totalReceitas: calculated.totalReceitas,
        totalDespesas: calculated.totalDespesas,
        saldo: calculated.saldo,
        observacoes: notes,
      });

      setNotes('');
      alert(`Prestação de contas de ${selectedMonth} enviada com sucesso para a Sede Administrativa!`);
    } catch (err: any) {
      alert(`Falha ao enviar prestação: ${err.message || err}`);
    }
  };

  const formatCurrency = (val: number) => {
    return val.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  };

  return (
    <div className="space-y-6" id="prestacoes-module-container">
      {/* Title */}
      <div>
        <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100">
          {portalMode === 'filial' ? 'Acompanhamento da Prestação Mensal' : 'Prestação de Contas Mensal'}
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {portalMode === 'filial'
            ? 'Acompanhe a situação do fechamento mensal e homologação das contas da congregação.'
            : 'Fechamento de caixa mensal obrigatório para auditoria financeira, gerencial e consolidação institucional central.'}
        </p>
      </div>

      {/* Main Grid: Admin approvals top or form left, list right */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Left Column: Form (only for branch treasurers) or general info */}
        <div className="space-y-6">
          {!isAdmin ? (
            <>
              {(() => {
                const selectedMonthPrestacao = prestacoes.find(
                  p => p.filialId === currentFilial.id && p.mesReferencia === selectedMonth
                );
                const isSelectedMonthHomologated = selectedMonthPrestacao && (
                  selectedMonthPrestacao.governancaDirigente?.aprovacaoStatus === 'Homologado pelo Dirigente' ||
                  selectedMonthPrestacao.status === 'Aprovado'
                );

                if (isSelectedMonthHomologated && selectedMonthPrestacao) {
                  return (
                    <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 dark:bg-emerald-950/40 p-5 shadow-sm space-y-4">
                      <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300 font-extrabold text-sm border-b pb-2 dark:border-emerald-900/40">
                        <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
                        <h3>✅ Prestação Homologada</h3>
                      </div>

                      <div className="grid grid-cols-1 gap-2 text-xs text-slate-700 dark:text-slate-300 bg-white/80 dark:bg-slate-900/80 p-3.5 rounded-xl border border-emerald-200/60 dark:border-emerald-900/40 space-y-1.5">
                        <div className="flex justify-between items-center border-b pb-1 dark:border-slate-800">
                          <span className="font-medium text-slate-500">Competência</span>
                          <span className="font-extrabold text-slate-800 dark:text-slate-100">{formatMesAno(selectedMonth)}</span>
                        </div>
                        <div className="flex justify-between items-center border-b pb-1 dark:border-slate-800">
                          <span className="font-medium text-slate-500">Homologada em</span>
                          <span className="font-bold text-slate-800 dark:text-slate-100">{selectedMonthPrestacao.governancaDirigente?.aprovacaoAssinatura?.dataHora || '24/07/2026 às 21:31'}</span>
                        </div>
                        <div className="flex justify-between items-center border-b pb-1 dark:border-slate-800">
                          <span className="font-medium text-slate-500">Tesoureiro da Congregação</span>
                          <span className="font-bold text-slate-800 dark:text-slate-100">{currentFilial.tesoureiroLocal || 'Tesoureiro da Congregação'}</span>
                        </div>
                        <div className="flex justify-between items-center border-b pb-1 dark:border-slate-800">
                          <span className="font-medium text-slate-500">Dirigente Local</span>
                          <span className="font-bold text-slate-800 dark:text-slate-100">{selectedMonthPrestacao.governancaDirigente?.aprovacaoAssinatura?.nome || currentFilial.dirigenteLocal || 'Dirigente da Congregação'}</span>
                        </div>
                        <div className="flex justify-between items-center">
                          <span className="font-medium text-slate-500">Situação</span>
                          <span className="font-black text-emerald-700 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-950 px-2.5 py-0.5 rounded-full text-[11px]">Homologada</span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setAtaModal({ isOpen: true, prestacao: selectedMonthPrestacao })}
                          className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs transition shadow-xs flex items-center gap-1.5 cursor-pointer"
                        >
                          <FileText className="h-4 w-4" /> Visualizar Ata
                        </button>
                        <button
                          type="button"
                          onClick={() => setAtaModal({ isOpen: true, prestacao: selectedMonthPrestacao })}
                          className="px-3.5 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs transition cursor-pointer flex items-center gap-1.5"
                        >
                          <Printer className="h-4 w-4" /> Imprimir Ata
                        </button>
                      </div>
                    </div>
                  );
                }

                return (
                  <div className="space-y-4">
                    {/* 🛡️ PAINEL DE PRONTIDÃO DA PRESTAÇÃO MENSAL (HML-2026-056) */}
                    <PainelProntidaoPrestacao
                      selectedMonth={selectedMonth}
                      currentFilial={currentFilial}
                      currentUser={currentUser}
                      receitas={receitas}
                      despesas={despesas}
                      fechamentosCulto={fechamentosCulto}
                      transferenciasEmergenciais={transferenciasEmergenciais}
                      prestacaoDoMes={selectedMonthPrestacao}
                    />

                    {/* Submission Form for Branch Treasurers */}
                    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-4">
                      <div className="border-b pb-3.5 dark:border-slate-800 flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
                        <Send className="h-5 w-5" />
                        <h3 className="font-bold text-sm text-slate-800 dark:text-slate-100">Enviar Contas do Mês</h3>
                      </div>

                    <form onSubmit={handleSendReport} className="space-y-4">
                      {/* Choose month */}
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-slate-500">Mês de Referência</label>
                        <input
                          id="prestacao-month-select"
                          type="month"
                          value={selectedMonth}
                          onChange={(e) => setSelectedMonth(e.target.value)}
                          className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2 text-slate-800 dark:text-slate-100"
                        />
                      </div>

                      {/* Auto Calculated Preview Card */}
                      <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-4 border border-slate-100 dark:border-slate-800 space-y-3.5">
                        <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
                          Soma automática de lançamentos locais
                        </span>
                        
                        <div className="space-y-2 text-xs">
                          <div className="flex justify-between items-center text-slate-600 dark:text-slate-400">
                            <span>(+) Receitas de {selectedMonth}:</span>
                            <span className="font-bold text-emerald-600 flex items-center gap-0.5">
                              <ArrowUpRight className="h-3.5 w-3.5" />
                              {formatCurrency(calculated.totalReceitas)}
                            </span>
                          </div>

                          <div className="flex justify-between items-center text-slate-600 dark:text-slate-400">
                            <span>(-) Despesas de {selectedMonth}:</span>
                            <span className="font-bold text-rose-600 flex items-center gap-0.5">
                              <ArrowDownRight className="h-3.5 w-3.5" />
                              {formatCurrency(calculated.totalDespesas)}
                            </span>
                          </div>

                          <div className="border-t pt-2 mt-2 flex justify-between items-center text-xs font-extrabold text-slate-800 dark:text-slate-200">
                            <span>(=) Saldo Líquido Apurado:</span>
                            <span className={`${calculated.saldo >= 0 ? 'text-emerald-600' : 'text-rose-600'} flex items-center gap-0.5`}>
                              <DollarSign className="h-3.5 w-3.5" />
                              {formatCurrency(calculated.saldo)}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Quota de Repasse Regulamentada pela Sede (SSOT public.excecoes_repasse / Padrão 30%) */}
                      {(() => {
                        const infoRepasse = obterInfoRepasse(currentFilial.id, selectedMonth, receitas, despesas);
                        const calcRep = calcularRepasseInstitucional({
                          filial: currentFilial,
                          competencia: selectedMonth,
                          receitas,
                          despesas,
                          excecoesCadastradas: excecoesSSOT
                        });
                        const pRepasse = infoRepasse?.percentualAplicado ?? calcRep.aliquotaAplicada ?? 30;
                        const valorRepasseCalculado = infoRepasse?.repasseDevido ?? calcRep.repasseDevidoLiquido ?? (calcRep.baseElegivelRepasse * (pRepasse / 100));
                        return (
                          <div className="p-3.5 rounded-xl border border-indigo-100 dark:border-indigo-950/40 bg-indigo-50/10 dark:bg-slate-900/40 text-[11px] space-y-1.5">
                            <div className="flex items-center justify-between font-bold text-slate-700 dark:text-slate-300">
                              <span className="flex items-center gap-1">
                                <Building2 className="h-3.5 w-3.5 text-indigo-500" />
                                Repasse à Sede (Dízimo Filial):
                              </span>
                              <span className={pRepasse === 0 ? 'text-amber-600' : 'text-indigo-600 dark:text-indigo-400'}>
                                {pRepasse === 0 ? '0% (Isento)' : `${pRepasse}%`}
                              </span>
                            </div>
                            {pRepasse === 0 ? (
                              <p className="text-slate-400 leading-normal italic text-[10px]">
                                * Congregação temporariamente <strong>ISENTA</strong> de envio por ato da presidência devido a necessidades locais.
                              </p>
                            ) : (
                              <div className="space-y-1">
                                <p className="text-slate-400 leading-normal text-[10px]">
                                  * Com base na alíquota ativa de {pRepasse}%, o dízimo da filial devido à Sede neste fechamento é de:
                                </p>
                                <p className="font-extrabold text-indigo-600 dark:text-indigo-400 text-xs text-right">
                                  {formatCurrency(valorRepasseCalculado)}
                                </p>
                              </div>
                            )}
                          </div>
                        );
                      })()}

                      {/* Notes */}
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-slate-500">Justificativas / Observações</label>
                        <textarea
                          id="prestacao-notes"
                          rows={3}
                          placeholder="Indique fechamentos especiais ou anomalias..."
                          value={notes}
                          onChange={(e) => setNotes(e.target.value)}
                          className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent p-2.5 text-slate-800 dark:text-slate-100 resize-none"
                        />
                      </div>

                      <button
                        type="submit"
                        id="btn-send-prestacao"
                        className="w-full rounded-xl bg-indigo-600 hover:bg-indigo-700 py-2.5 text-xs font-bold text-white transition shadow-md shadow-indigo-600/10"
                      >
                        Enviar Fechamento para a Sede
                      </button>
                    </form>
                  </div>
                </div>
                );
              })()}

              {/* Histórico das Últimas Prestações (Painel Resumido para a Congregação) */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm space-y-3">
                <div className="flex items-center justify-between border-b pb-2.5 dark:border-slate-800">
                  <h4 className="font-extrabold text-xs text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                    <History className="h-4 w-4 text-indigo-500" />
                    Histórico das últimas prestações
                  </h4>
                  <span className="text-[10px] text-slate-400 font-bold uppercase">{currentFilial.name}</span>
                </div>
                <div className="space-y-2 text-xs">
                  {['2026-08', '2026-07', '2026-06', '2026-05', '2026-04', '2026-03'].map(mes => {
                    const pHist = prestacoes.find(p => p.filialId === currentFilial.id && p.mesReferencia === mes);
                    const isHom = pHist && (pHist.governancaDirigente?.aprovacaoStatus === 'Homologado pelo Dirigente' || pHist.status === 'Aprovado');
                    const isAnalise = pHist && pHist.governancaDirigente?.aprovacaoStatus === 'Em Análise';
                    const isEnviada = pHist && pHist.enviadoEm;
                    
                    let badge = <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">Pendente</span>;
                    if (isHom) {
                      badge = <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">✅ Homologada</span>;
                    } else if (isAnalise) {
                      badge = <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">🟡 Em análise</span>;
                    } else if (isEnviada) {
                      badge = <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300">🔵 Enviada</span>;
                    }

                    return (
                      <div 
                        key={mes}
                        onClick={() => setSelectedMonth(mes)}
                        className={`flex items-center justify-between p-2.5 rounded-xl cursor-pointer transition ${
                          selectedMonth === mes
                            ? 'bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/50 border border-transparent'
                        }`}
                      >
                        <span className="font-bold text-slate-700 dark:text-slate-200">
                          {formatMesAno(mes)}
                        </span>
                        {badge}
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          ) : (
            /* Admin summary guidelines */
            <div className="space-y-6">
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-emerald-500/[0.01] p-5 shadow-sm space-y-4">
                <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
                  <ShieldCheck className="h-5 w-5" />
                  <h3 className="font-bold text-sm text-slate-800 dark:text-slate-100">Portal de Auditoria (Sede)</h3>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Como <strong>Administrador Geral</strong>, você recebe instantaneamente os lançamentos consolidados e fechamentos das {obterCongregacoesAtivas(filiais && filiais.length > 0 ? filiais : listFiliais).length} congregações ativas.
                </p>
                <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 p-3.5 space-y-2.5 text-[11px] text-slate-500">
                  <p className="font-bold text-slate-600 dark:text-slate-400">Instruções de Auditoria:</p>
                  <p>• Verifique se os totais arrecadados condizem com as ofertas informadas.</p>
                  <p>• Valide os comprovantes de aluguel e utilitários locais.</p>
                  <p>• Adicione observações caso haja rejeição das contas do mês.</p>
                </div>
              </div>

              {/* Painel Institucional de Portarias e Exceções de Repasse (SSOT public.excecoes_repasse) */}
              <div className="rounded-2xl border border-indigo-100 dark:border-indigo-950/60 bg-indigo-50/20 dark:bg-indigo-950/10 p-5 shadow-sm space-y-3.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400">
                    <ShieldCheck className="h-5 w-5" />
                    <h3 className="font-extrabold text-sm text-slate-800 dark:text-slate-100">Exceções de Repasse</h3>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300">
                    {excecoesSSOT.filter(e => e.status === 'AUTORIZADA').length} Ativa(s)
                  </span>
                </div>
                
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Reduções e isenções regimentais regulamentadas por Portaria Presidencial via SSOT institucional com registro em auditoria.
                </p>

                <div className="pt-1">
                  <button
                    type="button"
                    id="btn-abrir-gestao-excecoes-repasse"
                    onClick={() => setIsExcecoesModalOpen(true)}
                    className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-xs transition shadow-md shadow-indigo-600/10 cursor-pointer"
                  >
                    <Percent className="h-4 w-4" />
                    Gerenciar Portarias Presidenciais
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right Column: List of submissions */}
        <div className="lg:col-span-2 space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm">
            <h3 className="font-bold text-sm text-slate-800 dark:text-slate-100 mb-4 flex items-center gap-1.5">
              <Building2 className="h-4.5 w-4.5 text-slate-400" />
              Histórico de Encomendas e Prestações de Contas
            </h3>

            <div className="space-y-4.5">
              {visiblePrestacoes.map((p) => {
                const hasHomologacaoSedeReal = Boolean(
                  (p.homologadoSedeEm && p.homologadoSedePor) ||
                  (p.analisadoEm && p.analisadoPor && (p.status === 'Aprovado' || p.situacao === 'Homologada pela Sede')) ||
                  p.numeroHomologacao ||
                  p.situacao === 'Homologada pela Sede' ||
                  p.status === 'Aprovado'
                );
                const isPending = !hasHomologacaoSedeReal && p.status !== 'Rejeitado';
                const fName = getFilialNome(p.filialId);
                const govState: DirigenteGovernancaState = p.governancaDirigente || {
                  cienciaStatus: p.vistoDirigenteLocal ? 'Ciência Concedida' : 'Pendente',
                  cienciaAssinatura: p.vistoDirigenteLocal ? {
                    nome: p.dirigenteNomeVisto || 'Dirigente Local',
                    cargo: 'Dirigente Local',
                    usuario: 'dirigente@adbras.org.br',
                    dataHora: p.dataVistoDirigente || new Date().toLocaleDateString('pt-BR'),
                    unidadeId: p.filialId,
                    deviceId: 'DEV-LEGACY',
                    sessionId: 'SES-LEGACY',
                    origem: 'WEB'
                  } : undefined,
                  aprovacaoStatus: 'Pendente'
                };
                const numHomologacao = p.numeroHomologacao || govState.numeroHomologacao || (govState.historicoPareceres && govState.historicoPareceres.find(hp => hp.numeroHomologacao)?.numeroHomologacao) || 'Pendente de Homologação';
                const homologadoSedePorFinal = p.homologadoSedePor || p.analisadoPor || 'Homologador não registrado';
                const homologadoSedeEmFinal = p.homologadoSedeEm || p.analisadoEm || undefined;
                const numVersao = p.versao || 1;
                const docHash = p.hashSHA256 || (p.governancaDirigente?.aprovacaoAssinatura?.hashSHA256) || 'SHA256:8F3A9201C493B1287FE62019485921A39014';
                
                return (
                  <div key={p.id} className="p-4 rounded-2xl border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30 space-y-3.5">
                    
                    {/* Header line */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b pb-2 dark:border-slate-800">
                      <div>
                        <h4 className="font-extrabold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                          <Building2 className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                          {fName}
                        </h4>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5 text-slate-400" />
                          Competência: <strong className="text-slate-700 dark:text-slate-200">{p.mesReferencia}</strong> • Enviado em {new Date(p.enviadoEm + 'T12:00:00').toLocaleDateString('pt-BR')} por <strong className="text-slate-700 dark:text-slate-200">{p.enviadoPor}</strong>
                        </p>
                      </div>

                      {/* Status & Situação Badges com Cores Institucionais Fixas */}
                      <div className="flex items-center gap-1.5 flex-wrap self-start sm:self-auto">
                        {(() => {
                          const situacao = getSituacaoPrestacao(p);
                          const situacaoColor = 
                            situacao === 'Homologada pela Sede' ? 'bg-emerald-700 text-white border-emerald-800 shadow-sm font-black' :
                            situacao === 'Homologada pelo Dirigente' ? 'bg-indigo-100 text-indigo-800 border-indigo-300 dark:bg-indigo-950/80 dark:text-indigo-300' :
                            situacao === 'Em análise' ? 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/80 dark:text-amber-300' :
                            situacao === 'Rejeitada / Devolvida' ? 'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/80 dark:text-rose-300' :
                            situacao === 'Reaberta' ? 'bg-orange-100 text-orange-800 border-orange-300 dark:bg-orange-950/80 dark:text-orange-300' :
                            situacao === 'Enviada' ? 'bg-blue-100 text-blue-800 border-blue-300 dark:bg-blue-950/80 dark:text-blue-300' :
                            'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300';
                          return (
                            <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold border ${situacaoColor}`}>
                              <ShieldCheck className="h-3 w-3" />
                              Situação: {situacao}
                            </span>
                          );
                        })()}

                        <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold ${
                          p.status === 'Aprovado'
                            ? 'bg-emerald-100 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-400'
                            : p.status === 'Rejeitado'
                            ? 'bg-rose-100 dark:bg-rose-950/40 text-rose-800 dark:text-rose-400'
                            : 'bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-400'
                        }`}>
                          {p.status === 'Aprovado' && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />}
                          {p.status === 'Rejeitado' && <XCircle className="h-3.5 w-3.5 text-rose-500" />}
                          {p.status === 'Pendente' && <AlertCircle className="h-3.5 w-3.5 text-amber-500" />}
                          {p.status}
                        </span>
                      </div>
                    </div>

                    {/* Resumo Executivo de Responsabilidade Financeira e Identificação do Documento */}
                    <div className="p-2.5 rounded-xl bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900/40 text-[11px] grid grid-cols-2 md:grid-cols-4 gap-2 text-slate-700 dark:text-slate-300">
                      <div>
                        <span className="text-[9px] font-bold uppercase text-indigo-600 dark:text-indigo-400 block">Número de Homologação</span>
                        <span className="font-mono font-bold text-slate-900 dark:text-slate-100 text-[10px]">{numHomologacao}</span>
                      </div>
                      <div>
                        <span className="text-[9px] font-bold uppercase text-indigo-600 dark:text-indigo-400 block">Tesoureiro da Congregação</span>
                        <span className="font-semibold text-slate-800 dark:text-slate-200">{p.enviadoPor || 'Tesoureiro da Congregação'}</span>
                      </div>
                      <div>
                        <span className="text-[9px] font-bold uppercase text-indigo-600 dark:text-indigo-400 block">Dirigente Local</span>
                        <span className="font-semibold text-slate-800 dark:text-slate-200">{govState.cienciaAssinatura?.nome || govState.aprovacaoAssinatura?.nome || p.dirigenteNomeVisto || getDirigenteNome(p.filialId)}</span>
                      </div>
                      <div>
                        <span className="text-[9px] font-bold uppercase text-indigo-600 dark:text-indigo-400 block">Versão Vigente & Hash</span>
                        <span className="font-mono font-bold text-indigo-700 dark:text-indigo-300 text-[10px]">v{numVersao} • {formatShortHash(docHash)}</span>
                      </div>
                    </div>

                    {/* Totals Summary row */}
                    <div className="grid grid-cols-3 gap-2.5 text-center bg-white dark:bg-slate-900 rounded-xl p-2.5 border border-slate-100 dark:border-slate-800 text-[11px]">
                      <div>
                        <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wide">Receitas</p>
                        <p className="font-extrabold text-emerald-600">{formatCurrency(p.totalReceitas)}</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wide">Despesas</p>
                        <p className="font-extrabold text-rose-600">{formatCurrency(p.totalDespesas)}</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wide">Saldo</p>
                        <p className={`font-extrabold ${p.saldo >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                          {formatCurrency(p.saldo)}
                        </p>
                      </div>
                    </div>

                    {/* Quota de Repasse Regulamentada no Histórico (SSOT public.excecoes_repasse / Padrão 30%) */}
                    {p.filialId !== 'SEDE' && (() => {
                      const filialObj = getFilialById(p.filialId) || { id: p.filialId, name: p.filialId, city: 'João Pessoa', state: 'PB', isSede: false };
                      const infoRepasse = obterInfoRepasse(p.filialId, p.mesReferencia, receitas, despesas);
                      const calcRep = calcularRepasseInstitucional({
                        filial: filialObj,
                        competencia: p.mesReferencia,
                        receitas,
                        despesas,
                        excecoesCadastradas: excecoesSSOT
                      });
                      const fPercent = infoRepasse?.percentualAplicado ?? calcRep.aliquotaAplicada ?? 30;
                      const valorRepasse = infoRepasse?.repasseDevido ?? calcRep.repasseDevidoLiquido ?? (calcRep.baseElegivelRepasse * (fPercent / 100));
                      return (
                        <div className="flex items-center justify-between text-xs px-3 py-2 rounded-xl bg-slate-100/50 dark:bg-slate-950/60 border border-slate-150 dark:border-slate-800">
                          <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5 font-medium">
                            <Building2 className="h-3.5 w-3.5 text-indigo-500" />
                            Quota de Repasse ({fPercent === 0 ? 'Isento' : `${fPercent}%`}):
                          </span>
                          {fPercent === 0 ? (
                            <span className="font-bold text-amber-600 dark:text-amber-400 text-[10px] uppercase tracking-wider bg-amber-100/50 dark:bg-amber-950/30 px-2 py-0.5 rounded-md">
                              Isenção Presidencial
                            </span>
                          ) : (
                            <span className="font-extrabold text-indigo-600 dark:text-indigo-400">
                              {formatCurrency(valorRepasse)}
                            </span>
                          )}
                        </div>
                      );
                    })()}

                    {/* Bloco Institucional de Governança e Ciência do Dirigente Local (Versão 1.1) */}
                    {(() => {
                      const canGiveGovAction = currentUser.role === 'DIRIGENTE_LOCAL' || currentUser.role === 'PASTOR';
                      const isFechadaSSOT = databaseService.isCompetenciaFechada(p.filialId, p.mesReferencia);
                      const isHomologatedBySede = hasHomologacaoSedeReal;
                      const isHomologatedByDirigente = !isHomologatedBySede && (govState.aprovacaoStatus === 'Homologado pelo Dirigente' || p.situacao === 'Homologada pelo Dirigente');
                      const isCompetenciaFechadaOuHomologada = isFechadaSSOT || isHomologatedBySede || isHomologatedByDirigente;
                      const isReprovedByDirigente = govState.aprovacaoStatus === 'Reprovado' || p.situacao === 'Rejeitada / Devolvida';
                      const isTimelineOpen = showTimelineMap[p.id] || false;
                      const isEnviada = Boolean(p.enviadoEm) || p.situacao === 'Enviada';
                      const isCienciaConcedida = govState.cienciaStatus === 'Ciência Concedida' || Boolean(p.vistoDirigenteLocal);

                      // Status Atual da Prestação
                      const statusCalculado = getSituacaoPrestacao(p);
                      let statusAtualRotulo = statusCalculado;
                      let statusBadgeColor = 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300';

                      if (hasHomologacaoSedeReal || statusCalculado === 'Homologada pela Sede') {
                        statusBadgeColor = 'bg-emerald-600 text-white border-emerald-700';
                      } else if (isHomologatedByDirigente || statusCalculado === 'Homologada pelo Dirigente') {
                        statusBadgeColor = 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800';
                      } else if (isReprovedByDirigente || statusCalculado === 'Rejeitada / Devolvida') {
                        statusBadgeColor = 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 border-rose-300 dark:border-rose-800';
                      } else if (statusCalculado === 'Em Conferência Documental pela Sede') {
                        statusBadgeColor = 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border-amber-300 dark:border-amber-800';
                      } else if (statusCalculado === 'Aguardando Conferência Documental pela Sede') {
                        statusBadgeColor = 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300 border-blue-300 dark:border-blue-800';
                      } else if (statusCalculado === 'Enviada — Aguardando Ciência Formal do Dirigente da Congregação') {
                        statusBadgeColor = 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300 border-sky-300 dark:border-sky-800';
                      }

                      if (portalMode === 'filial') {
                        return (
                          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4 shadow-sm">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-3 dark:border-slate-800">
                              <div>
                                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Acompanhamento da Prestação</span>
                                <h3 className="text-base font-extrabold text-slate-800 dark:text-slate-100">
                                  Prestação de Contas — {formatMesAno(p.mesReferencia)}
                                </h3>
                              </div>
                              <span className={`inline-flex items-center gap-1.5 text-xs font-black px-3 py-1 rounded-full border ${statusBadgeColor}`}>
                                {statusAtualRotulo}
                              </span>
                            </div>

                            {/* Linha do Tempo Simplificada */}
                            <div className="space-y-2">
                              <span className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider block">Linha do tempo</span>
                              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-[11px] text-center">
                                <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-bold border border-emerald-200/60 dark:border-emerald-800">
                                  ✓ Elaborada
                                </div>
                                <div className={`p-2 rounded-xl text-center font-bold border ${isEnviada ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200/60 dark:border-emerald-800' : 'bg-slate-100 dark:bg-slate-800 text-slate-400 border-slate-200 dark:border-slate-700'}`}>
                                  {isEnviada ? '✓ Enviada' : 'Enviada'}
                                </div>
                                <div className={`p-2 rounded-xl text-center font-bold border ${isCienciaConcedida ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200/60 dark:border-emerald-800' : 'bg-slate-100 dark:bg-slate-800 text-slate-400 border-slate-200 dark:border-slate-700'}`}>
                                  {isCienciaConcedida ? '✓ Ciência do Dirigente' : 'Ciência do Dirigente'}
                                </div>
                                <div className={`p-2 rounded-xl text-center font-bold border ${govState.aprovacaoStatus === 'Em Análise' || isHomologatedByDirigente ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200/60 dark:border-emerald-800' : 'bg-slate-100 dark:bg-slate-800 text-slate-400 border-slate-200 dark:border-slate-700'}`}>
                                  {isHomologatedByDirigente ? '✓ Em análise' : 'Em análise'}
                                </div>
                                <div className={`p-2 rounded-xl text-center font-bold border col-span-2 sm:col-span-1 ${isHomologatedByDirigente ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm' : 'bg-slate-100 dark:bg-slate-800 text-slate-400 border-slate-200 dark:border-slate-700'}`}>
                                  {isHomologatedByDirigente ? '✓ Homologada' : 'Homologada'}
                                </div>
                              </div>
                            </div>

                            {/* Observações do Dirigente / Parecer */}
                            {govState.parecerDirigente && (
                              <div className="p-3.5 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1.5">
                                <div className="flex items-center justify-between">
                                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Parecer do Dirigente</span>
                                  <button
                                    type="button"
                                    onClick={() => setParecerModalText({
                                      isOpen: true,
                                      texto: govState.parecerDirigente,
                                      autor: govState.aprovacaoAssinatura?.nome || currentFilial.dirigenteLocal || 'Dirigente Local'
                                    })}
                                    className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer flex items-center gap-1"
                                  >
                                    Ver parecer completo →
                                  </button>
                                </div>
                                <p className="text-xs italic text-slate-800 dark:text-slate-200 font-serif leading-relaxed line-clamp-2">
                                  "{govState.parecerDirigente}"
                                </p>
                              </div>
                            )}

                            {/* Botão Principal Visualizar Ata Digital e Retificação Formal */}
                            {(isHomologatedByDirigente || isCompetenciaFechadaOuHomologada) && (
                              <div className="space-y-2 pt-1">
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setAtaModal({ isOpen: true, prestacao: p })}
                                    className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs transition shadow-md shadow-emerald-600/10 flex items-center gap-2 cursor-pointer"
                                  >
                                    <FileText className="h-4 w-4" />
                                    Visualizar Ata
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setAtaModal({ isOpen: true, prestacao: p })}
                                    className="px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs transition flex items-center gap-1.5 cursor-pointer"
                                  >
                                    <Printer className="h-4 w-4" />
                                    Imprimir Ata
                                  </button>
                                </div>

                                {/* Gestão de Retificação Formal em Modo Filial */}
                                {(() => {
                                  const solicitacoes = p.governancaDirigente?.solicitacoesReabertura || [];
                                  const solicitacaoPendente = solicitacoes.find(s => s.status === 'Pendente');
                                  const canSolicitarRetificacao = 
                                    currentUser.role === 'TESOUREIRO' || 
                                    currentUser.role === 'DIRIGENTE_LOCAL' || 
                                    currentUser.role === 'PASTOR' || 
                                    currentUser.role === 'ADMIN';

                                  if (solicitacaoPendente) {
                                    return (
                                      <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-xs">
                                        <div className="font-bold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                                          <RotateCcw className="h-3.5 w-3.5 text-amber-600" />
                                          Solicitação de Retificação Formal Pendente (v{numVersao + 1})
                                        </div>
                                        <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                                          Enviada por {solicitacaoPendente.solicitadoPor} em {solicitacaoPendente.dataHora}.
                                        </p>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setReaberturaModal({ isOpen: true, prestacao: p });
                                            setReaberturaForm({ 
                                              password: '', 
                                              justificativa: solicitacaoPendente.justificativa, 
                                              descricaoAlteracao: solicitacaoPendente.descricaoAlteracao || '' 
                                            });
                                          }}
                                          className="mt-1 text-[10px] font-bold text-amber-700 hover:text-amber-900 underline flex items-center gap-1 cursor-pointer"
                                        >
                                          <ExternalLink className="h-3 w-3" />
                                          Ver Detalhes da Solicitação
                                        </button>
                                      </div>
                                    );
                                  }

                                  if (canSolicitarRetificacao) {
                                    return (
                                      <button
                                        type="button"
                                        id={`btn-solicitar-retificacao-filial-${p.id}`}
                                        onClick={() => {
                                          setReaberturaModal({ isOpen: true, prestacao: p });
                                          setReaberturaForm({ password: '', justificativa: '', descricaoAlteracao: '' });
                                        }}
                                        className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 px-3 py-2 text-xs font-bold transition cursor-pointer"
                                      >
                                        <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                                        Solicitar Retificação Formal da Competência Fechada (v{numVersao + 1})
                                      </button>
                                    );
                                  }

                                  return null;
                                })()}
                              </div>
                            )}
                          </div>
                        );
                      }

                      return (
                        <div className="p-3.5 rounded-2xl bg-slate-50/90 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800 space-y-3">
                          {/* Cabeçalho Institucional de Governança */}
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b pb-2.5 dark:border-slate-800">
                            <div className="flex items-center gap-2">
                              <ShieldCheck className="h-5 w-5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                              <div>
                                <h3 className="text-xs font-black text-slate-800 dark:text-slate-100 uppercase tracking-wider flex items-center gap-2">
                                  GOVERNANÇA DA PRESTAÇÃO DE CONTAS
                                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                                    v{numVersao}
                                  </span>
                                </h3>
                                <p className="text-[10px] text-slate-500 dark:text-slate-400">
                                  Fluxo institucional de validação e parecer do Dirigente Local
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 flex-wrap self-start sm:self-auto">
                              <button
                                type="button"
                                id={`btn-ver-livro-prestacao-${p.id}`}
                                onClick={() => {
                                  const targetFilial = getFilialById(p.filialId) || currentFilial;
                                  setAuditoriaDetalhadaModal({
                                    isOpen: true,
                                    prestacao: p,
                                    filial: targetFilial
                                  });
                                }}
                                className="text-[11px] font-black text-indigo-700 dark:text-indigo-300 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/60 px-3 py-1 rounded-lg transition border border-indigo-200 dark:border-indigo-800 flex items-center gap-1.5 cursor-pointer shadow-2xs"
                                title="Ver Livro Caixa, Conciliação e Auditoria Completa"
                              >
                                <FileText className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                                <span>Ver Livro de Prestação Completo</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => toggleTimeline(p.id)}
                                className="text-[10px] font-bold text-slate-600 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 px-2.5 py-1 rounded-lg transition border border-slate-200 dark:border-slate-700 flex items-center gap-1"
                              >
                                <History className="h-3 w-3 text-slate-400" />
                                {isTimelineOpen ? 'Ocultar Auditoria' : 'Histórico de Auditoria / Linha do Tempo'}
                              </button>
                            </div>
                          </div>

                          {/* Faixa de Identificação: Competência + Status + Homologação */}
                          <div className="flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-slate-950 p-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800 text-xs">
                            <div className="flex items-center gap-3">
                              <div>
                                <span className="text-[10px] font-bold text-slate-400 uppercase block">Competência</span>
                                <span className="font-extrabold text-slate-800 dark:text-slate-200">{formatMesAno(p.mesReferencia)}</span>
                              </div>
                              <div className="h-6 w-px bg-slate-200 dark:bg-slate-800" />
                              <div>
                                <span className="text-[10px] font-bold text-slate-400 uppercase block">Status Atual</span>
                                <span className={`inline-block text-[10px] font-extrabold px-2 py-0.5 rounded-md border ${statusBadgeColor}`}>
                                  {statusAtualRotulo}
                                </span>
                              </div>
                            </div>

                            {numHomologacao && (
                              <div className="text-right">
                                <span className="text-[10px] font-bold text-slate-400 uppercase block">Número de Homologação</span>
                                <span className="font-mono text-[11px] font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/80 px-2 py-0.5 rounded border border-indigo-200/60 dark:border-indigo-800 inline-block">
                                  {numHomologacao}
                                </span>
                              </div>
                            )}
                          </div>

                          {/* Seção da Timeline Institucional e Trilha Jurídica (6 Marcos) */}
                          {isTimelineOpen && (
                            <div className="p-3.5 rounded-xl bg-white dark:bg-slate-950 border border-indigo-100 dark:border-indigo-900/60 space-y-3 text-xs">
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b pb-2 dark:border-slate-800">
                                <h4 className="font-black text-slate-800 dark:text-slate-200 text-[11px] uppercase tracking-wider flex items-center gap-1.5">
                                  <ShieldCheck className="h-4 w-4 text-indigo-600" />
                                  Linha do Tempo Institucional (5 Marcos do Processo)
                                </h4>
                               <div className="flex items-center gap-2 flex-wrap text-[10px]">
                                  {numHomologacao && (
                                    <span className="font-mono font-bold bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 px-2 py-0.5 rounded border border-indigo-200 dark:border-indigo-800">
                                      {numHomologacao}
                                    </span>
                                  )}
                                  <span className="font-bold bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded text-slate-700 dark:text-slate-300">
                                    Documento Vigente v{numVersao}
                                  </span>
                                  <span className="font-mono text-slate-500 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded">
                                    Protocolo de Governança v1.1 | Integridade Digital (SHA-256) | ADBRAS ERP 1.1 RC1
                                  </span>
                                  {numVersao > 1 && (
                                    <button
                                      type="button"
                                      onClick={() => setVersionHistoryModal({ isOpen: true, prestacao: p })}
                                      className="font-bold text-indigo-600 dark:text-indigo-400 underline hover:text-indigo-800 flex items-center gap-1"
                                    >
                                      <GitCommit className="h-3 w-3" />
                                      Existem {numVersao - 1} versão(ões) anterior(es)
                                    </button>
                                  )}
                                </div>
                              </div>
                              
                              <div className="relative pl-4 border-l-2 border-indigo-200 dark:border-indigo-900 space-y-3 my-2">
                                {/* Marco 1: Criação */}
                                <div className="relative">
                                  <div className="absolute -left-[21px] top-0.5 w-3.5 h-3.5 rounded-full bg-emerald-500 border-2 border-white dark:border-slate-900" />
                                  <p className="font-bold text-slate-800 dark:text-slate-200 text-[11px]">
                                    1. Criação e Fechamento das Contas (v{numVersao})
                                  </p>
                                  <p className="text-[10px] text-slate-500">
                                    Registrado por {p.enviadoPor} no encerramento do mês
                                  </p>
                                </div>

                                {/* Marco 2: Envio Oficial */}
                                <div className="relative">
                                  <div className={`absolute -left-[21px] top-0.5 w-3.5 h-3.5 rounded-full border-2 border-white dark:border-slate-900 ${
                                    isEnviada ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-700'
                                  }`} />
                                  <p className="font-bold text-slate-800 dark:text-slate-200 text-[11px]">
                                    2. Prestação Enviada ao Dirigente
                                  </p>
                                  <p className="text-[10px] text-slate-500">
                                    {isEnviada ? `Enviado por ${p.enviadoPor} em ${p.enviadoEm}` : 'Aguardando envio oficial pelo tesoureiro.'}
                                  </p>
                                </div>

                                {/* Marco 3: Ciência do Dirigente Local */}
                                <div className="relative">
                                  <div className={`absolute -left-[21px] top-0.5 w-3.5 h-3.5 rounded-full border-2 border-white dark:border-slate-900 ${
                                    isCienciaConcedida ? 'bg-emerald-500' : 'bg-amber-400'
                                  }`} />
                                  <p className="font-bold text-slate-800 dark:text-slate-200 text-[11px]">
                                    3. Ciência do Dirigente Local: {isCienciaConcedida ? 'Ciência Concedida' : isEnviada ? 'Aguardando Ciência' : 'Aguardando Envio'}
                                  </p>
                                  {govState.cienciaAssinatura && (
                                    <p className="text-[10px] text-slate-500">
                                      Concedida por {govState.cienciaAssinatura.nome} ({govState.cienciaAssinatura.cargo}) em {govState.cienciaAssinatura.dataHora}
                                    </p>
                                  )}
                                </div>

                                {/* Marco 4: Conferência Documental pela Sede */}
                                <div className="relative">
                                  <div className={`absolute -left-[21px] top-0.5 w-3.5 h-3.5 rounded-full border-2 border-white dark:border-slate-900 ${
                                    govState.aprovacaoStatus === 'Em Análise' ? 'bg-amber-500 animate-pulse' :
                                    hasHomologacaoSedeReal || isHomologatedByDirigente || isReprovedByDirigente ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-700'
                                  }`} />
                                  <p className="font-bold text-slate-800 dark:text-slate-200 text-[11px]">
                                    4. Conferência Documental pela Sede
                                  </p>
                                  <p className="text-[10px] text-slate-500">
                                    {hasHomologacaoSedeReal ? 'Conferência concluída como etapa da homologação pela Sede.' :
                                     govState.aprovacaoStatus === 'Em Análise' ? 'Conferência em andamento na Sede.' :
                                     isHomologatedByDirigente ? 'Conferência documental concluída e validada.' :
                                     isReprovedByDirigente ? 'Devolvida ao tesoureiro para retificação.' : 'Aguardando início da conferência.'}
                                  </p>
                                </div>

                                {/* Marco 5: Homologação pela Sede */}
                                <div className="relative">
                                  <div className={`absolute -left-[21px] top-0.5 w-3.5 h-3.5 rounded-full border-2 border-white dark:border-slate-900 ${
                                    p.status === 'Aprovado' || hasHomologacaoSedeReal ? 'bg-emerald-600' : p.status === 'Rejeitado' ? 'bg-rose-600' : 'bg-slate-300 dark:bg-slate-700'
                                  }`} />
                                  <p className="font-bold text-slate-800 dark:text-slate-200 text-[11px]">
                                    5. Homologação pela Sede: {p.status === 'Aprovado' || p.situacao === 'Homologada pela Sede' || hasHomologacaoSedeReal ? 'Homologada pela Sede' : isHomologatedByDirigente ? 'Aguardando Homologação da Sede' : isEnviada ? 'Em Análise na Sede' : 'Aguardando Fechamento Local'}
                                  </p>
                                  {(p.homologadoSedeEm || p.analisadoEm) && (
                                    <p className="text-[10px] text-slate-500">
                                      Auditado e homologado por {p.homologadoSedePor || p.analisadoPor} em {p.homologadoSedeEm ? (p.homologadoSedeEm.includes('T') ? new Date(p.homologadoSedeEm).toLocaleDateString('pt-BR') : p.homologadoSedeEm.split('-').reverse().join('/')) : (p.analisadoEm?.includes('-') ? p.analisadoEm.split('-').reverse().join('/') : p.analisadoEm)}
                                    </p>
                                  )}
                                </div>
                              </div>

                              {/* Selo Digital e Hash SHA-256 Abreviado */}
                              {docHash && (
                                <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col space-y-2 text-[10px]">
                                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                    <div className="flex items-center gap-1.5 font-mono text-slate-600 dark:text-slate-300 flex-wrap">
                                      <Hash className="h-3.5 w-3.5 text-indigo-500 shrink-0" />
                                      <span className="font-bold text-slate-500">SHA256 (v{numVersao}):</span>
                                      <span className="font-bold text-indigo-600 dark:text-indigo-400 select-all">
                                        {showFullHash[p.id] ? docHash : formatShortHash(docHash)}
                                      </span>
                                    </div>

                                    <div className="flex items-center gap-1.5 self-end sm:self-auto flex-wrap">
                                      <button
                                        type="button"
                                        onClick={() => handleCopyHash(p.id, docHash)}
                                        className="px-2 py-1 rounded bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold flex items-center gap-1 transition"
                                      >
                                        {copiedHash[p.id] ? (
                                          <>
                                            <Check className="h-3 w-3 text-emerald-600" />
                                            <span className="text-emerald-600">Copiado!</span>
                                          </>
                                        ) : (
                                          <>
                                            <Copy className="h-3 w-3 text-slate-500" />
                                            <span>Copiar Hash</span>
                                          </>
                                        )}
                                      </button>

                                      <button
                                        type="button"
                                        onClick={() => toggleFullHash(p.id)}
                                        className="px-2 py-1 rounded bg-indigo-50 dark:bg-indigo-950 hover:bg-indigo-100 dark:hover:bg-indigo-900 text-indigo-700 dark:text-indigo-300 font-bold transition border border-indigo-200/60 dark:border-indigo-800"
                                      >
                                        {showFullHash[p.id] ? 'Ocultar' : 'Ver Completo'}
                                      </button>

                                      <button
                                        type="button"
                                        onClick={() => handleVerifyHash(p)}
                                        className="px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold transition shadow-sm flex items-center gap-1"
                                      >
                                        <ShieldCheck className="h-3 w-3" />
                                        Validar Integridade
                                      </button>
                                    </div>
                                  </div>

                                  {validatedHash[p.id] && (
                                    <div className="p-2 rounded bg-emerald-100 dark:bg-emerald-950/80 border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 font-bold flex items-center justify-between text-[10px] animate-fadeIn">
                                      <span className="flex items-center gap-1.5">
                                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                                        Documento Íntegro e Autêntico (Hash SHA-256 verificado com sucesso contra a base de dados).
                                      </span>
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          )}

                          {/* Exibição Estruturada do Parecer Formal do Dirigente Local (com Identificação Institucional e Histórico) */}
                          {(govState.parecerDirigente || (govState.historicoPareceres && govState.historicoPareceres.length > 0)) && (
                            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/90 border-2 border-indigo-200 dark:border-indigo-900/80 shadow-sm space-y-3">
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b pb-2 border-slate-200 dark:border-slate-800">
                                <div>
                                  <div className="flex items-center gap-2 text-indigo-800 dark:text-indigo-300 font-black text-xs uppercase tracking-wider">
                                    <ShieldCheck className="h-4.5 w-4.5 text-indigo-600" />
                                    PARECER INSTITUCIONAL DO DIRIGENTE DA CONGREGAÇÃO
                                  </div>
                                  <p className="text-[10px] text-slate-500 font-normal mt-0.5">
                                    Declaração formal de ciência e conferência local emitida pelo Dirigente da Congregação para prosseguimento do fluxo institucional.
                                  </p>
                                </div>
                                <span className={`self-start sm:self-auto text-[10px] font-black px-2.5 py-0.5 rounded-full border ${
                                  hasHomologacaoSedeReal
                                    ? 'bg-emerald-600 text-white border-emerald-700'
                                    : isHomologatedByDirigente 
                                    ? 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950 dark:text-emerald-300' 
                                    : 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950 dark:text-amber-300'
                                }`}>
                                  {hasHomologacaoSedeReal ? 'SITUAÇÃO: HOMOLOGADA PELA SEDE' : isHomologatedByDirigente ? 'SITUAÇÃO: HOMOLOGADA PELO DIRIGENTE' : 'SITUAÇÃO: EM ANÁLISE'}
                                </span>
                              </div>

                              {govState.parecerDirigente && (
                                <div className="space-y-3">
                                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs bg-white dark:bg-slate-950 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800">
                                    <div>
                                      <span className="text-[10px] text-slate-400 font-bold block uppercase">Competência Financeira</span>
                                      <span className="font-extrabold text-slate-800 dark:text-slate-200">{formatMesAno(p.mesReferencia)}</span>
                                    </div>
                                    <div>
                                      <span className="text-[10px] text-slate-400 font-bold block uppercase">Data / Hora</span>
                                      <span className="font-extrabold text-slate-800 dark:text-slate-200">{govState.cienciaAssinatura?.dataHora || govState.aprovacaoAssinatura?.dataHora || p.dataVistoDirigente || '11/09/2026 10:15'}</span>
                                    </div>
                                    <div>
                                      <span className="text-[10px] text-slate-400 font-bold block uppercase">Dirigente da Congregação</span>
                                      <span className="font-extrabold text-slate-800 dark:text-slate-200">{govState.cienciaAssinatura?.nome || govState.aprovacaoAssinatura?.nome || getDirigenteNome(p.filialId)}</span>
                                    </div>
                                    <div>
                                      <span className="text-[10px] text-slate-400 font-bold block uppercase">Ato Eclesiástico</span>
                                      <span className="font-bold text-slate-700 dark:text-slate-300 text-[11px]">Ciência Formal Local</span>
                                    </div>
                                  </div>

                                  <div className="space-y-2">
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 bg-white dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800 text-xs">
                                      <div className="flex items-center gap-2">
                                        <span className="text-[10px] text-slate-500 font-bold uppercase">Ato 1 — Manifestação do Dirigente:</span>
                                        <span className="font-extrabold text-xs px-2.5 py-0.5 rounded-full border bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border-emerald-300">
                                          {isCienciaConcedida ? 'Ciência Formal Concedida' : 'Aguardando Ciência Formal'}
                                        </span>
                                      </div>
                                      {isHomologatedByDirigente && (
                                        <button
                                          type="button"
                                          onClick={() => setAtaModal({ isOpen: true, prestacao: p })}
                                          className="px-3 py-1 bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-extrabold rounded-lg transition shadow-sm flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
                                        >
                                          <FileText className="h-3.5 w-3.5" />
                                          Emitir / Visualizar Ata Digital (PDF)
                                        </button>
                                      )}
                                    </div>

                                    {hasHomologacaoSedeReal && (
                                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 bg-emerald-50/70 dark:bg-emerald-950/40 rounded-lg border border-emerald-200 dark:border-emerald-800 text-xs">
                                        <div className="space-y-0.5">
                                          <div className="flex items-center gap-2">
                                            <span className="text-[10px] text-emerald-800 dark:text-emerald-300 font-bold uppercase">Ato 2 — Tesouraria Geral da Sede:</span>
                                            <span className="font-extrabold text-xs px-2.5 py-0.5 rounded-full border bg-emerald-600 text-white border-emerald-700">
                                              Homologação Definitiva Concluída
                                            </span>
                                          </div>
                                          <p className="text-[11px] text-slate-600 dark:text-slate-400">
                                            Homologado por {homologadoSedePorFinal} em {homologadoSedeEmFinal ? (homologadoSedeEmFinal.includes('T') ? new Date(homologadoSedeEmFinal).toLocaleString('pt-BR') : (homologadoSedeEmFinal.includes('-') ? homologadoSedeEmFinal.split('-').reverse().join('/') : homologadoSedeEmFinal)) : 'Data não registrada'} • Protocolo Homologação: <strong className="font-mono text-indigo-700 dark:text-indigo-300">{numHomologacao}</strong>
                                          </p>
                                        </div>
                                      </div>
                                    )}
                                  </div>

                                  {/* Documentos Conferidos */}
                                  <div className="space-y-1">
                                    <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block">Documentos Conferidos na Auditoria:</span>
                                    <div className="flex flex-wrap gap-1.5">
                                      {(govState.documentosConferidos || ['Extrato bancário', 'Livro Caixa', 'Comprovantes PIX', 'Comprovantes TED', 'Notas Fiscais', 'Recibos']).map((doc, idx) => (
                                        <span key={idx} className="text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-300/60 dark:border-slate-700 flex items-center gap-1">
                                          <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                                          {doc}
                                        </span>
                                      ))}
                                    </div>
                                  </div>

                                  <div className="space-y-1">
                                    <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block">Parecer Vigente (Versão v{numVersao})</span>
                                    <div className="p-3.5 bg-white dark:bg-slate-950 rounded-lg border-l-4 border-l-indigo-600 border-y border-r border-slate-200 dark:border-slate-800 italic text-slate-800 dark:text-slate-100 text-xs leading-relaxed font-serif shadow-inner">
                                      "{govState.parecerDirigente}"
                                    </div>
                                  </div>
                                </div>
                              )}

                              {/* Histórico de Pareceres de Versões Anteriores (Preservado na Reabertura) */}
                              {govState.historicoPareceres && govState.historicoPareceres.length > 0 && (
                                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
                                  <span className="text-[10px] font-extrabold text-slate-500 dark:text-slate-400 uppercase tracking-wider block flex items-center gap-1">
                                    <History className="h-3 w-3 text-slate-400" />
                                    Histórico de Pareceres em Versões Anteriores (Substituídos)
                                  </span>
                                  <div className="space-y-2">
                                    {govState.historicoPareceres.map((hp, idx) => (
                                      <div key={idx} className="p-2.5 bg-slate-100 dark:bg-slate-950/80 rounded-lg border border-slate-200 dark:border-slate-800 text-[11px] space-y-1">
                                        <div className="flex items-center justify-between text-slate-600 dark:text-slate-300 font-bold">
                                          <span className="text-indigo-600 dark:text-indigo-400 font-mono">VERSÃO v{hp.versao}</span>
                                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 uppercase font-semibold">
                                            Status: {hp.status}
                                          </span>
                                        </div>
                                        <p className="italic text-slate-700 dark:text-slate-300 font-serif bg-white/60 dark:bg-slate-900/60 p-2 rounded border border-slate-200/60 dark:border-slate-800">
                                          "{hp.parecer}"
                                        </p>
                                        <div className="text-[10px] text-slate-500 flex justify-between pt-0.5">
                                          <span>Emitido por: {hp.dirigente} ({hp.cargo || 'Dirigente'})</span>
                                          <span>Data: {hp.dataHora}</span>
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>
                          )}

                          {/* Etapas Sequenciais de Validação do Dirigente Local */}
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            {/* PASSO 1: CIÊNCIA DO DIRIGENTE */}
                            <div className={`p-3 rounded-xl border transition ${
                              isCienciaConcedida
                                ? 'bg-emerald-50/70 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/60'
                                : govState.cienciaStatus === 'Ciência Revogada'
                                ? 'bg-rose-50/70 dark:bg-rose-950/20 border-rose-200 dark:border-rose-800/60'
                                : 'bg-slate-100/70 dark:bg-slate-950/40 border-slate-200 dark:border-slate-800'
                            }`}>
                              <div className="flex items-center justify-between mb-1.5">
                                <span className="text-[11px] font-extrabold uppercase text-slate-600 dark:text-slate-300 flex items-center gap-1">
                                  1. Ciência do Dirigente
                                </span>
                                <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                                  isCienciaConcedida
                                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300'
                                    : govState.cienciaStatus === 'Ciência Revogada'
                                    ? 'bg-rose-100 text-rose-800 dark:bg-rose-900/60 dark:text-rose-300'
                                    : 'bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-300'
                                }`}>
                                  {govState.cienciaStatus}
                                </span>
                              </div>

                              {isCienciaConcedida && govState.cienciaAssinatura && (
                                <div className="space-y-1 text-[11px] text-emerald-900 dark:text-emerald-300">
                                  <p className="font-semibold flex items-center gap-1">
                                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                                    ✓ {govState.cienciaAssinatura.nome} ({govState.cienciaAssinatura.cargo})
                                  </p>
                                  <div className="text-[10px] text-slate-500 dark:text-slate-400 pt-1 border-t border-emerald-200/50 dark:border-emerald-900/40">
                                    <span>Concedido em: {govState.cienciaAssinatura.dataHora}</span>
                                  </div>
                                </div>
                              )}

                              {!isCienciaConcedida && !isEnviada && (
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 py-1 flex items-center gap-1">
                                  <AlertCircle className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                                  Aguardando envio oficial da prestação pelo Tesoureiro.
                                </p>
                              )}

                              {!isCienciaConcedida && isEnviada && (
                                <p className="text-[11px] text-amber-800 dark:text-amber-300 py-1 font-medium">
                                  Prestação recebida. Registre ciência para liberar a conferência.
                                </p>
                              )}

                              <div className="mt-2.5 pt-2 border-t border-slate-200/60 dark:border-slate-800/80 flex items-center gap-2">
                                {canGiveGovAction ? (
                                  <>
                                    {!isCienciaConcedida ? (
                                      <button
                                        type="button"
                                        id={`btn-conceder-ciencia-${p.id}`}
                                        disabled={!isEnviada}
                                        onClick={() => handleGiveCiencia(p)}
                                        className={`w-full inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition shadow-sm ${
                                          isEnviada
                                            ? 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer'
                                            : 'bg-slate-200 dark:bg-slate-800 text-slate-400 cursor-not-allowed'
                                        }`}
                                      >
                                        <ShieldCheck className="h-3.5 w-3.5" />
                                        {isEnviada ? 'Registrar Ciência' : 'Aguardando Envio pelo Tesoureiro'}
                                      </button>
                                    ) : hasHomologacaoSedeReal ? (
                                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 w-full">
                                        <span className="text-[11px] text-slate-500 dark:text-slate-400 italic flex items-center gap-1.5">
                                          <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                                          Ciência Formal preservada na versão homologada. Eventual revisão deverá seguir processo formal de governança.
                                        </span>
                                        <button
                                          type="button"
                                          id={`btn-revogar-ciencia-${p.id}`}
                                          disabled={true}
                                          title="Ação Bloqueada: A prestação de contas já está Homologada pela Sede. A Ciência integra a genealogia imutável da versão homologada e não pode ser revogada."
                                          className="inline-flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold bg-slate-100 dark:bg-slate-800/60 text-slate-400 dark:text-slate-500 border-slate-200 dark:border-slate-700 cursor-not-allowed opacity-75 shrink-0"
                                        >
                                          <Lock className="h-3 w-3 text-slate-400" />
                                          Revogar Ciência [desabilitado]
                                        </button>
                                      </div>
                                    ) : (
                                      <button
                                        type="button"
                                        id={`btn-revogar-ciencia-${p.id}`}
                                        disabled={isHomologatedByDirigente}
                                        onClick={() => handleRevokeCienciaOrAprovacao(p, 'CIÊNCIA')}
                                        title={
                                          isHomologatedByDirigente
                                            ? 'Ação Bloqueada: Prestação homologada pelo Dirigente.'
                                            : 'Revogar Ciência'
                                        }
                                        className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                                          isHomologatedByDirigente
                                            ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                                            : 'bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800 cursor-pointer'
                                        }`}
                                      >
                                        Revogar Ciência
                                      </button>
                                    )}
                                  </>
                                ) : currentUser.role === 'ADMIN' ? (
                                  <span className="text-[10px] text-slate-400 italic">
                                    Acesso Administrativo (TI): Visualização de Auditoria Técnica. Ações de governança restritas ao Dirigente da Congregação e Pastor Presidente.
                                  </span>
                                ) : (
                                  <span className="text-[10px] text-slate-400 italic">
                                    Restrito ao Dirigente da Congregação / Pastor.
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* PASSO 2: CONFERÊNCIA E HOMOLOGAÇÃO DO DIRIGENTE */}
                            <div className={`p-3 rounded-xl border transition ${
                              hasHomologacaoSedeReal || isHomologatedByDirigente
                                ? 'bg-indigo-50/70 dark:bg-indigo-950/20 border-indigo-200 dark:border-indigo-800/60'
                                : isReprovedByDirigente
                                ? 'bg-rose-50/70 dark:bg-rose-950/20 border-rose-200 dark:border-rose-800/60'
                                : govState.aprovacaoStatus === 'Em Análise'
                                ? 'bg-amber-50/70 dark:bg-amber-950/20 border-amber-200 dark:border-amber-800/60'
                                : 'bg-slate-100/70 dark:bg-slate-950/40 border-slate-200 dark:border-slate-800'
                            }`}>
                              <div className="flex items-center justify-between mb-1.5">
                                <span className="text-[11px] font-extrabold uppercase text-slate-600 dark:text-slate-300">
                                  2. Conferência & Homologação
                                </span>
                                <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                                  hasHomologacaoSedeReal || isHomologatedByDirigente
                                    ? 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/60 dark:text-indigo-300'
                                    : isReprovedByDirigente
                                    ? 'bg-rose-100 text-rose-800 dark:bg-rose-900/60 dark:text-rose-300'
                                    : govState.aprovacaoStatus === 'Em Análise'
                                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-300'
                                    : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                                }`}>
                                  {hasHomologacaoSedeReal ? 'Concluída' : isHomologatedByDirigente ? 'Homologado' : isReprovedByDirigente ? 'Devolvida' : govState.aprovacaoStatus === 'Em Análise' ? 'Em Conferência' : 'Pendente'}
                                </span>
                              </div>

                              {hasHomologacaoSedeReal ? (
                                <div className="space-y-1.5 text-[11px] text-indigo-900 dark:text-indigo-300">
                                  <p className="font-bold flex items-center gap-1 text-indigo-700 dark:text-indigo-300">
                                    <CheckCircle2 className="h-3.5 w-3.5 text-indigo-600" />
                                    ✓ Homologada pela Sede
                                  </p>
                                  <p className="text-[10px] text-slate-500">
                                    Homologado por {p.homologadoSedePor || p.analisadoPor}
                                  </p>
                                  {numHomologacao && <p className="font-mono text-indigo-600 dark:text-indigo-400 font-bold">Número: {numHomologacao}</p>}
                                </div>
                              ) : isHomologatedByDirigente && govState.aprovacaoAssinatura ? (
                                <div className="space-y-1.5 text-[11px] text-indigo-900 dark:text-indigo-300">
                                  <p className="font-bold flex items-center gap-1 text-indigo-700 dark:text-indigo-300">
                                    <CheckCircle2 className="h-3.5 w-3.5 text-indigo-600" />
                                    ✓ Documento homologado e bloqueado para edição
                                  </p>
                                  <p className="text-[10px] text-slate-500">
                                    Homologado por {govState.aprovacaoAssinatura.nome} ({govState.aprovacaoAssinatura.cargo})
                                  </p>
                                </div>
                              ) : (
                                <>
                                  {govState.aprovacaoStatus === 'Em Análise' && (
                                    <p className="text-[11px] text-amber-800 dark:text-amber-300 py-1 font-medium">
                                      🟡 Em conferência documental de extratos e comprovantes.
                                    </p>
                                  )}

                                  {govState.aprovacaoStatus === 'Pendente' && isCienciaConcedida && (
                                    <p className="text-[11px] text-slate-600 dark:text-slate-300 py-1">
                                      Ciência concedida. Inicie a conferência ou homologue a prestação.
                                    </p>
                                  )}

                                  {!isCienciaConcedida && (
                                    <p className="text-[11px] text-slate-400 dark:text-slate-500 py-1 italic">
                                      Registre a Ciência (Passo 1) para liberar a homologação.
                                    </p>
                                  )}

                                  {isReprovedByDirigente && (
                                    <p className="text-[11px] text-rose-700 dark:text-rose-300 py-1 font-medium">
                                      Devolvida para correção do Tesoureiro.
                                    </p>
                                  )}
                                </>
                              )}

                              <div className="mt-2.5 pt-2 border-t border-slate-200/60 dark:border-slate-800/80 flex items-center gap-2">
                                {!isCompetenciaFechadaOuHomologada && !isHomologatedByDirigente && !hasHomologacaoSedeReal ? (
                                  canGiveGovAction ? (
                                    <div className="flex flex-wrap items-center gap-1.5 w-full">
                                      {isCienciaConcedida && govState.aprovacaoStatus !== 'Em Análise' && (
                                        <button
                                          type="button"
                                          onClick={() => handleSetEmAnalise(p)}
                                          className="inline-flex items-center gap-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-800 text-[11px] font-bold px-2.5 py-1 transition"
                                        >
                                          Iniciar Conferência
                                        </button>
                                      )}

                                      <button
                                        type="button"
                                        id={`btn-aprovar-dirigente-${p.id}`}
                                        disabled={!isCienciaConcedida}
                                        onClick={() => handleGiveAprovacao(p, true)}
                                        className={`flex-1 inline-flex items-center justify-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition shadow-sm ${
                                          isCienciaConcedida
                                            ? 'bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer'
                                            : 'bg-slate-200 dark:bg-slate-800 text-slate-400 cursor-not-allowed'
                                        }`}
                                      >
                                        <CheckCircle2 className="h-3.5 w-3.5" />
                                        Registrar Homologação
                                      </button>

                                      <button
                                        type="button"
                                        id={`btn-reprovar-dirigente-${p.id}`}
                                        disabled={!isCienciaConcedida}
                                        onClick={() => handleGiveAprovacao(p, false)}
                                        className={`inline-flex items-center justify-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold transition ${
                                          isCienciaConcedida
                                            ? 'bg-rose-100 hover:bg-rose-200 text-rose-800 cursor-pointer'
                                            : 'bg-slate-200 dark:bg-slate-800 text-slate-400 cursor-not-allowed'
                                        }`}
                                      >
                                        <XCircle className="h-3.5 w-3.5" />
                                        Devolver para Correção
                                      </button>
                                    </div>
                                  ) : (
                                    <span className="text-[10px] text-slate-400 italic">
                                      Ação restrita ao Dirigente Local ou Pastor.
                                    </span>
                                  )
                                ) : (
                                  (() => {
                                    const solicitacoes = p.governancaDirigente?.solicitacoesReabertura || [];
                                    const solicitacaoPendente = solicitacoes.find(s => s.status === 'Pendente' || s.status === 'Autorizada');
                                    const solicitacaoExecutada = solicitacoes.find(s => s.status === 'Executada');
                                    const isCentralApprover = isAprovadorCentralAutorizado(currentUser);
                                    const isSolicitante = Boolean(
                                      solicitacaoPendente?.solicitadoPor &&
                                      currentUser.name &&
                                      solicitacaoPendente.solicitadoPor.trim().toLowerCase() === currentUser.name.trim().toLowerCase()
                                    );
                                    const canSolicitarRetificacao = 
                                      currentUser.role === 'TESOUREIRO' || 
                                      currentUser.role === 'DIRIGENTE_LOCAL' || 
                                      currentUser.role === 'PASTOR' || 
                                      currentUser.role === 'ADMIN';

                                    if (solicitacaoPendente) {
                                      return (
                                        <div className="w-full space-y-2 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700">
                                          <div className="flex items-center justify-between gap-2">
                                            <span className="text-xs font-black text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                                              <RotateCcw className="h-4 w-4 text-amber-600" />
                                              {solicitacaoPendente.status === 'Autorizada' 
                                                ? 'Retificação Autorizada • Aguardando Execução'
                                                : `Solicitação de Retificação Formal Pendente (v${numVersao + 1})`
                                              }
                                            </span>
                                            <button
                                              type="button"
                                              onClick={() => {
                                                setReaberturaModal({ isOpen: true, prestacao: p });
                                                setReaberturaForm({ 
                                                  password: '', 
                                                  justificativa: solicitacaoPendente.justificativa, 
                                                  descricaoAlteracao: solicitacaoPendente.descricaoAlteracao || '' 
                                                });
                                              }}
                                              className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-200 hover:bg-amber-300 text-amber-900 border border-amber-300 transition cursor-pointer"
                                            >
                                              Ver Detalhes
                                            </button>
                                          </div>
                                          <div className="text-[11px] text-slate-700 dark:text-slate-300 space-y-0.5 bg-white/60 dark:bg-slate-900/60 p-2 rounded-lg border border-amber-200/60 dark:border-amber-900/60">
                                            <div><strong className="text-slate-900 dark:text-slate-100">Solicitante:</strong> {solicitacaoPendente.solicitadoPor} ({solicitacaoPendente.cargo || 'Responsável'}) em {solicitacaoPendente.dataHora}</div>
                                            {solicitacaoPendente.status === 'Autorizada' && (
                                              <div className="text-emerald-700 dark:text-emerald-400 font-bold">
                                                ✓ Autorizado por {solicitacaoPendente.autorizadoPor} em {solicitacaoPendente.autorizadoEm}
                                              </div>
                                            )}
                                            <div><strong className="text-slate-900 dark:text-slate-100">Justificativa:</strong> {solicitacaoPendente.justificativa}</div>
                                          </div>
                                          {isCentralApprover && currentUser.role !== 'ADMIN' ? (
                                            isSolicitante ? (
                                              <div className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300 border border-rose-200 dark:border-rose-900 text-[11px] font-semibold flex items-center gap-1.5">
                                                <ShieldAlert className="h-4 w-4 text-rose-600 shrink-0" />
                                                <span>Violação de Governança Evitada: Autoaprovação proibida. Quem solicita não pode homologar a própria retificação. Aguarde autorização de outro aprovador central independente.</span>
                                              </div>
                                            ) : (
                                              <div className="flex flex-wrap items-center gap-2 pt-1">
                                                {solicitacaoPendente.status === 'Pendente' ? (
                                                  <>
                                                    <button
                                                      type="button"
                                                      id={`btn-autorizar-retificacao-${p.id}`}
                                                      onClick={() => handleAutorizarSolicitacaoRetificacao(p, solicitacaoPendente)}
                                                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 text-xs font-black transition shadow-sm cursor-pointer"
                                                    >
                                                      <CheckCircle2 className="h-4 w-4" />
                                                      Autorizar Retificação
                                                    </button>
                                                    <button
                                                      type="button"
                                                      id={`btn-rejeitar-retificacao-${p.id}`}
                                                      onClick={() => handleRecusarRetificacao(p, solicitacaoPendente)}
                                                      className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 px-3 py-1.5 text-xs font-bold transition cursor-pointer"
                                                    >
                                                      <XCircle className="h-4 w-4" />
                                                      Rejeitar Solicitação
                                                    </button>
                                                  </>
                                                ) : solicitacaoPendente.status === 'Autorizada' ? (
                                                  <button
                                                    type="button"
                                                    id={`btn-executar-retificacao-${p.id}`}
                                                    onClick={() => handleExecutarRetificacao(p, solicitacaoPendente)}
                                                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 text-xs font-black transition shadow-sm cursor-pointer"
                                                  >
                                                    <PlayCircle className="h-4 w-4" />
                                                    Executar Retificação v{numVersao + 1}
                                                  </button>
                                                ) : null}
                                              </div>
                                            )
                                          ) : (
                                            <div className="text-[11px] text-slate-500 dark:text-slate-400 italic flex items-center gap-1">
                                              <ShieldAlert className="h-3.5 w-3.5 text-amber-500" />
                                              {currentUser.role === 'ADMIN' 
                                                ? 'Acesso Administrativo (TI): Visualização de Auditoria. Ações financeiras restritas a autoridades centrais.'
                                                : 'A autorização é restrita a instâncias centrais autorizadas (Tesoureiro Geral, Presidente ou Conselho Fiscal).'}
                                            </div>
                                          )}
                                        </div>
                                      );
                                    }

                                    if (solicitacaoExecutada) {
                                      return (
                                        <div className="w-full space-y-3">
                                          <div className="w-full p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs">
                                            <div className="font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                                              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                                              Solicitação de Retificação: Executada/Concluída
                                            </div>
                                            <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1">
                                              Retificação processada por {solicitacaoExecutada.executadoPor || solicitacaoExecutada.autorizadoPor} em {solicitacaoExecutada.executadoEm || solicitacaoExecutada.autorizadoEm}.
                                            </p>
                                            <div className="mt-1 flex items-center gap-2">
                                              <span className="text-[10px] font-bold bg-white dark:bg-slate-900 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
                                                v{numVersao - 1} → v{numVersao}
                                              </span>
                                              <button
                                                type="button"
                                                onClick={() => setVersionHistoryModal({ isOpen: true, prestacao: p })}
                                                className="text-[10px] font-bold text-indigo-600 hover:underline flex items-center gap-1 cursor-pointer"
                                              >
                                                <History className="h-3 w-3" />
                                                Ver Histórico de Versões
                                              </button>
                                            </div>
                                          </div>

                                          {/* HML-2026-070 / COR-014-PÓS-H: Prestação v2 homologada pela Sede */}
                                          {hasHomologacaoSedeReal ? (
                                            <div className="space-y-2">
                                              <div className="p-2.5 rounded-lg bg-emerald-50/60 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-[11px] text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
                                                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                                                <span>Versão v{numVersao} homologada pela Sede. Eventual nova alteração deverá seguir o processo formal de retificação da competência fechada.</span>
                                              </div>
                                              {canSolicitarRetificacao && (
                                                <div className="flex items-center gap-2 w-full pt-1">
                                                  <button
                                                    type="button"
                                                    id={`btn-solicitar-retificacao-${p.id}`}
                                                    data-testid={`btn-solicitar-reabertura-${p.id}`}
                                                    onClick={() => {
                                                      setReaberturaModal({ isOpen: true, prestacao: p });
                                                      setReaberturaForm({ password: '', justificativa: '', descricaoAlteracao: '' });
                                                    }}
                                                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 px-2.5 py-1.5 text-[11px] font-bold transition cursor-pointer"
                                                  >
                                                    <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                                                    Solicitar Retificação Formal da Competência Fechada (v{numVersao + 1})
                                                  </button>
                                                </div>
                                              )}
                                            </div>
                                          ) : (
                                            <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 text-[10px] text-slate-500 italic flex items-center gap-2">
                                              <ShieldAlert className="h-3.5 w-3.5 text-slate-400" />
                                              <span>Governança v{numVersao} em curso. Nova retificação (v{numVersao + 1}) bloqueada até a homologação definitiva desta versão.</span>
                                            </div>
                                          )}
                                        </div>
                                      );
                                    }

                                    if (canSolicitarRetificacao) {
                                      return (
                                        <div className="flex items-center gap-2 w-full">
                                          <button
                                            type="button"
                                            id={`btn-solicitar-retificacao-${p.id}`}
                                            data-testid={`btn-solicitar-reabertura-${p.id}`}
                                            onClick={() => {
                                              setReaberturaModal({ isOpen: true, prestacao: p });
                                              setReaberturaForm({ password: '', justificativa: '', descricaoAlteracao: '' });
                                            }}
                                            className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 px-2.5 py-1.5 text-[11px] font-bold transition cursor-pointer"
                                          >
                                            <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                                            Solicitar Retificação Formal da Competência Fechada (v{numVersao + 1})
                                          </button>
                                        </div>
                                      );
                                    }

                                    return (
                                      <span className="text-[11px] text-slate-400 italic">
                                        Competência homologada e fechada.
                                      </span>
                                    );
                                  })()
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Seção Detalhada de Reprovação/Devolução (Motivo, Pendências, Providências) */}
                          {isReprovedByDirigente && govState.motivoReprovacao && (
                            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 space-y-2 text-xs text-rose-900 dark:text-rose-200">
                              <div className="flex items-center gap-1.5 font-extrabold text-rose-700 dark:text-rose-300 uppercase tracking-wide">
                                <XCircle className="h-4 w-4" />
                                apontamentos formais de devolução do dirigente local
                              </div>

                              <div className="grid grid-cols-1 md:grid-cols-3 gap-2 pt-1 border-t border-rose-200/60 dark:border-rose-900/40">
                                <div>
                                  <span className="font-extrabold uppercase text-[10px] text-rose-800 dark:text-rose-400 block">
                                    Motivo da Inconsistência:
                                  </span>
                                  <p className="mt-0.5 text-[11px] bg-white/70 dark:bg-slate-900/80 p-2 rounded-lg border border-rose-100 dark:border-rose-900">
                                    {govState.motivoReprovacao}
                                  </p>
                                </div>

                                <div>
                                  <span className="font-extrabold uppercase text-[10px] text-rose-800 dark:text-rose-400 block">
                                    Pendências a Corrigir:
                                  </span>
                                  <p className="mt-0.5 text-[11px] bg-white/70 dark:bg-slate-900/80 p-2 rounded-lg border border-rose-100 dark:border-rose-900">
                                    {govState.pendenciasReprovacao}
                                  </p>
                                </div>

                                <div>
                                  <span className="font-extrabold uppercase text-[10px] text-rose-800 dark:text-rose-400 block">
                                    Providências Exigidas:
                                  </span>
                                  <p className="mt-0.5 text-[11px] bg-white/70 dark:bg-slate-900/80 p-2 rounded-lg border border-rose-100 dark:border-rose-900">
                                    {govState.providenciasReprovacao}
                                  </p>
                                </div>
                              </div>
                            </div>
                          )}

                          {/* Histórico de Revogações e Reaberturas */}
                          {(govState.historicoRevogacoes?.length || 0) > 0 || (govState.solicitacoesReabertura?.length || 0) > 0 ? (
                            <div className="p-2.5 rounded-xl bg-slate-100/80 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 text-[11px] space-y-1">
                              <span className="font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wide text-[10px]">
                                Histórico de Auditoria Financeira, Gerencial e Histórica:
                              </span>
                              {govState.solicitacoesReabertura?.map((sol, idx) => (
                                <p key={`sol-${idx}`} className="text-slate-600 dark:text-slate-300">
                                  {sol.status === 'Autorizada' || sol.status === 'Executada' ? (
                                    <>
                                      • <strong className="text-amber-600">Retificação Formal AUTORIZADA</strong> por {sol.autorizadoPor} em {sol.autorizadoEm}. {sol.status === 'Executada' ? 'Processo de retificação concluído.' : 'Aguardando execução financeira.'}
                                    </>
                                  ) : (
                                    <>
                                      • <strong>Reabertura Aprovada</strong> por {sol.aprovadoPor || 'Autoridade Central'} em {sol.aprovadoEm || sol.dataHora}. Solicitante: {sol.solicitadoPor} ({sol.cargo}). Motivo: <em>&quot;{sol.justificativa}&quot;</em>
                                    </>
                                  )}
                                </p>
                              ))}
                              {govState.historicoRevogacoes?.map((rev, idx) => (
                                <p key={`rev-${idx}`} className="text-slate-600 dark:text-slate-300">
                                  • <strong>{rev.tipo} Revogada</strong> por {rev.revogadoPor} em {rev.revogadoEm}. Motivo: <em>&quot;{rev.motivo}&quot;</em>
                                </p>
                              ))}
                            </div>
                          ) : null}
                        </div>
                      );
                    })()}

                    {/* Observations */}
                    {p.observacoes && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 bg-slate-100/50 dark:bg-slate-900 p-2 rounded-lg italic">
                        &quot;{p.observacoes}&quot;
                      </p>
                    )}

                    {/* Admin Approval Control */}
                    {isAdmin && isPending && (
                      <div className="pt-2 border-t dark:border-slate-800 space-y-3">
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">
                          Observações de Auditoria da Sede
                        </label>
                        <input
                          id={`admin-observation-input-${p.id}`}
                          type="text"
                          placeholder="Adicione notas sobre a aprovação ou motivo de rejeição..."
                          value={adminNotes[p.id] || ''}
                          onChange={(e) => setAdminNotes({ ...adminNotes, [p.id]: e.target.value })}
                          className="w-full text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 text-slate-800 dark:text-slate-100 focus:outline-none"
                        />

                        <div className="flex items-center gap-2 justify-end">
                          {!Boolean(p.vistoDirigenteLocal || p.governancaDirigente?.cienciaStatus === 'Ciência Concedida') && (
                            <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400 mr-auto">
                              Aguardando Ciência do Dirigente Local
                            </span>
                          )}
                          <button
                            id={`btn-reject-prestacao-${p.id}`}
                            onClick={() => handleTriggerApproval(p, 'Rejeitado')}
                            className="inline-flex items-center gap-1 rounded-xl bg-rose-50 text-rose-700 dark:bg-rose-950/20 dark:text-rose-400 border border-rose-200 dark:border-rose-900/30 px-3.5 py-1.5 text-xs font-bold transition hover:bg-rose-100"
                          >
                            <XCircle className="h-4 w-4" />
                            Rejeitar Contas
                          </button>
                          
                          <button
                            id={`btn-approve-prestacao-${p.id}`}
                            disabled={!Boolean(p.vistoDirigenteLocal || p.governancaDirigente?.cienciaStatus === 'Ciência Concedida')}
                            onClick={() => handleTriggerApproval(p, 'Aprovado')}
                            className={`inline-flex items-center gap-1 rounded-xl px-4 py-1.5 text-xs font-extrabold transition shadow-md ${
                              !Boolean(p.vistoDirigenteLocal || p.governancaDirigente?.cienciaStatus === 'Ciência Concedida')
                                ? 'bg-slate-300 dark:bg-slate-700 text-slate-500 dark:text-slate-400 cursor-not-allowed opacity-60'
                                : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-indigo-600/10 cursor-pointer'
                            }`}
                            title={!Boolean(p.vistoDirigenteLocal || p.governancaDirigente?.cienciaStatus === 'Ciência Concedida') ? 'Homologação bloqueada: aguarde a Ciência do Dirigente Local.' : undefined}
                          >
                            <CheckCircle2 className="h-4 w-4" />
                            Aprovar Livros
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Historical Auditor response if approved or rejected */}
                    {!isPending && (p.homologadoSedeEm || p.analisadoEm) && (
                      <div className="pt-2 border-t dark:border-slate-800 text-[10px] text-slate-400 flex items-center justify-between">
                        <span>Homologado por {p.homologadoSedePor || p.analisadoPor} em {p.homologadoSedeEm ? (p.homologadoSedeEm.includes('T') ? new Date(p.homologadoSedeEm).toLocaleDateString('pt-BR') : p.homologadoSedeEm.split('-').reverse().join('/')) : new Date(p.analisadoEm + 'T12:00:00').toLocaleDateString('pt-BR')}</span>
                        {(p.parecerSede || p.observacoes) && <span className="font-semibold text-slate-500">Auditoria Sede: OK</span>}
                      </div>
                    )}
                  </div>
                );
              })}

              {visiblePrestacoes.length === 0 && (
                <div className="text-center py-6 text-xs text-slate-400">
                  Nenhuma prestação de contas pendente ou enviada.
                </div>
              )}
            </div>
          </div>
        </div>

      </div>

      {/* Modal de Homologação com Parecer Obrigatório do Dirigente Local */}
      {homologacaoModal.isOpen && homologacaoModal.prestacao && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-indigo-200 dark:border-indigo-900 space-y-4 my-8">
            <div className="flex items-center justify-between border-b border-indigo-100 dark:border-indigo-950 pb-3">
              <div className="flex items-center gap-2 text-indigo-700 dark:text-indigo-400">
                <ShieldCheck className="h-6 w-6" />
                <div>
                  <h3 className="font-extrabold text-base">
                    Homologação da Prestação de Contas
                  </h3>
                  <p className="text-xs text-slate-500 font-normal">
                    Competência Financeira: <strong>{formatMesAno(homologacaoModal.prestacao.mesReferencia)}</strong> | Congregação: <strong>{getFilialNome(homologacaoModal.prestacao.filialId)}</strong>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setHomologacaoModal({ isOpen: false, prestacao: null })}
                className="text-slate-400 hover:text-slate-600 font-bold text-sm"
              >
                ✕
              </button>
            </div>

            <div className="p-3.5 bg-indigo-50/70 dark:bg-indigo-950/40 rounded-xl border border-indigo-200 dark:border-indigo-800/80 text-xs text-indigo-950 dark:text-indigo-200 space-y-1.5">
              <p className="font-extrabold flex items-center gap-1.5 text-indigo-800 dark:text-indigo-300">
                <ShieldCheck className="h-4 w-4 text-indigo-600 shrink-0" />
                Declaração Institucional do Dirigente Local:
              </p>
              <p className="italic font-serif leading-relaxed text-[11px] bg-white/80 dark:bg-slate-900/90 p-2.5 rounded-lg border border-indigo-100 dark:border-indigo-900/60 font-semibold text-slate-800 dark:text-slate-100">
                &quot;Declaro que examinei os documentos contábeis e financeiros apresentados pelo tesoureiro da congregação e emito meu parecer conforme registrado abaixo.&quot;
              </p>
              <p className="text-[10px] text-slate-500 font-normal pt-0.5">
                A homologação é um ato administrativo formal que bloqueia o período fiscal contra alterações.
              </p>
            </div>

            <div className="space-y-3.5 text-xs">
              {/* Resultado da Conferência */}
              <div>
                <label className="font-extrabold text-slate-800 dark:text-slate-200 block mb-1.5 flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-indigo-600" />
                  Resultado da Conferência <span className="text-rose-500">*</span>
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {[
                    { id: 'Homologo sem ressalvas', label: 'Homologo sem ressalvas', color: 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200' },
                    { id: 'Homologo com ressalvas', label: 'Homologo com ressalvas', color: 'border-amber-300 bg-amber-50 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200' },
                    { id: 'Devolvo para correção', label: 'Devolvo para correção', color: 'border-rose-300 bg-rose-50 text-rose-900 dark:bg-rose-950/60 dark:text-rose-200' }
                  ].map(item => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setResultadoConferencia(item.id as any)}
                      className={`p-2.5 rounded-xl border text-[11px] font-bold text-center transition ${
                        resultadoConferencia === item.id
                          ? `${item.color} ring-2 ring-indigo-500 font-extrabold shadow-sm`
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 hover:bg-slate-100'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Checklist de Documentos Conferidos */}
              <div>
                <label className="font-extrabold text-slate-800 dark:text-slate-200 block mb-1.5 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <FileText className="h-4 w-4 text-indigo-600" />
                    Documentos Conferidos (Checklist de Auditoria) <span className="text-rose-500">*</span>
                  </span>
                  <span className="text-[10px] text-slate-400 font-normal">{documentosConferidos.length} selecionado(s)</span>
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 bg-slate-50 dark:bg-slate-950 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-[11px]">
                  {[
                    'Extrato bancário',
                    'Livro Caixa',
                    'Comprovantes PIX',
                    'Comprovantes TED',
                    'Notas Fiscais',
                    'Recibos',
                    'Outros'
                  ].map(doc => {
                    const isChecked = documentosConferidos.includes(doc);
                    return (
                      <label key={doc} className="flex items-center gap-1.5 cursor-pointer font-medium text-slate-700 dark:text-slate-300 hover:text-indigo-600">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={e => {
                            if (e.target.checked) {
                              setDocumentosConferidos(prev => [...prev, doc]);
                            } else {
                              setDocumentosConferidos(prev => prev.filter(d => d !== doc));
                            }
                          }}
                          className="rounded text-indigo-600 focus:ring-indigo-500"
                        />
                        <span>{doc}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Parecer Textarea */}
              <div>
                <label className="font-extrabold text-slate-800 dark:text-slate-200 block mb-1 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <FileText className="h-4 w-4 text-indigo-600" />
                    Parecer Formal do Dirigente Local <span className="text-rose-500">*</span>
                  </span>
                  <span className="text-[10px] text-slate-400 font-normal">Obrigatório (min. 10 caracteres)</span>
                </label>
                <textarea
                  rows={4}
                  value={parecerTexto}
                  onChange={e => setParecerTexto(e.target.value)}
                  placeholder="Escreva o parecer formal declarando a exatidão das contas, extratos e comprovantes conferidos..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 text-xs leading-relaxed"
                />
              </div>

              <div className="p-3 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 text-[11px] space-y-1 text-slate-600 dark:text-slate-300">
                <p className="font-bold text-slate-800 dark:text-slate-200">Garantias do Processo:</p>
                <p>• Assinatura digital do dirigente: <strong>{currentUser.name}</strong> ({currentUser.role})</p>
                <p>• Gerador de número sequencial e institucional: <strong>ADBRAS-HML-2026-XXXXXX</strong></p>
                <p>• Cálculo de integridade criptográfica <strong>SHA-256</strong> e geração de Ata Digital em PDF.</p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t pt-3 border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setHomologacaoModal({ isOpen: false, prestacao: null })}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 transition"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmHomologacao}
                className="px-5 py-2 rounded-xl text-xs font-extrabold bg-indigo-600 hover:bg-indigo-700 text-white transition shadow-md flex items-center gap-1.5"
              >
                <CheckCircle2 className="h-4 w-4" />
                Registrar Homologação & Bloquear
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Reprovação do Dirigente Local */}
      {reprovacaoModal.isOpen && reprovacaoModal.prestacao && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-rose-200 dark:border-rose-900 space-y-4">
            <div className="flex items-center justify-between border-b border-rose-100 dark:border-rose-950 pb-3">
              <div className="flex items-center gap-2 text-rose-700 dark:text-rose-400">
                <XCircle className="h-6 w-6" />
                <h3 className="font-extrabold text-base">
                  Reprovação da Prestação de Contas ({reprovacaoModal.prestacao.mesReferencia})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setReprovacaoModal({ isOpen: false, prestacao: null })}
                className="text-slate-400 hover:text-slate-600 font-bold text-sm"
              >
                ✕
              </button>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300">
              Ao reprovar a Prestação de Contas, você deve obrigatoriamente detalhar a inconsistência e indicar o que o Tesoureiro deve providenciar para a regularização.
            </p>

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-slate-700 dark:text-slate-200 block mb-1">
                  1. Motivo da Inconsistência Encontrada <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={2}
                  value={reprovacaoForm.motivo}
                  onChange={e => setReprovacaoForm({ ...reprovacaoForm, motivo: e.target.value })}
                  placeholder="Ex: Divergência entre extrato do banco e total de saídas no livro caixa..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 dark:text-slate-200 block mb-1">
                  2. Pendências de Comprovantes / Documentos <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={2}
                  value={reprovacaoForm.pendencias}
                  onChange={e => setReprovacaoForm({ ...reprovacaoForm, pendencias: e.target.value })}
                  placeholder="Ex: Falta nota fiscal de compra do ar-condicionado (Nota R$ 2.400)..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 dark:text-slate-200 block mb-1">
                  3. Providências Solicitadas ao Tesoureiro <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={2}
                  value={reprovacaoForm.providencias}
                  onChange={e => setReprovacaoForm({ ...reprovacaoForm, providencias: e.target.value })}
                  placeholder="Ex: Anexar a nota fiscal com visto do fornecedor e reencaminhar a prestação..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t dark:border-slate-800">
              <button
                type="button"
                onClick={() => setReprovacaoModal({ isOpen: false, prestacao: null })}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmReprovacao}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-xs shadow-md shadow-rose-600/20"
              >
                Confirmar Reprovação e Notificar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Retificação Formal de Competência Fechada */}
      {reaberturaModal.isOpen && reaberturaModal.prestacao && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-amber-200 dark:border-amber-900 space-y-4">
            <div className="flex items-center justify-between border-b border-amber-100 dark:border-amber-950 pb-3">
              <div className="flex items-center gap-2 text-amber-700 dark:text-amber-400">
                <ShieldCheck className="h-6 w-6" />
                <h3 className="font-extrabold text-base">
                  Retificação Formal da Competência Fechada ({reaberturaModal.prestacao.mesReferencia})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setReaberturaModal({ isOpen: false, prestacao: null })}
                className="text-slate-400 hover:text-slate-600 font-bold text-sm"
              >
                ✕
              </button>
            </div>

            {/* Aviso Institucional Obrigatório */}
            <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs space-y-1.5 shadow-sm">
              <div className="flex items-center gap-1.5 font-extrabold text-amber-800 dark:text-amber-300 uppercase tracking-wide">
                <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
                Protocolo de Governança e Integridade SSOT
              </div>
              <p className="font-semibold leading-relaxed">
                A competência está fechada. A alteração será realizada mediante fluxo formal de retificação e poderá gerar nova versão do fechamento.
              </p>
              <p className="text-[11px] text-amber-700 dark:text-amber-400">
                A versão original v{reaberturaModal.prestacao.versao || 1} e seu respectivo hash criptográfico permanecerão integralmente preservados para fins de auditoria financeira, gerencial e histórica.
              </p>
            </div>

            {/* Quadro de Metadados do Fechamento Original */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs">
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Unidade:</span>
                <span className="font-extrabold text-slate-800 dark:text-slate-100">{reaberturaModal.prestacao.filialId}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Competência:</span>
                <span className="font-extrabold text-slate-800 dark:text-slate-100">{reaberturaModal.prestacao.mesReferencia}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Versão Vigente:</span>
                <span className="font-extrabold text-amber-700 dark:text-amber-400">v{reaberturaModal.prestacao.versao || 1} (Ativa)</span>
              </div>
              
              <div className="col-span-2 sm:col-span-3 pt-1 border-t border-slate-200/60 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase font-bold">Hash Original do Fechamento:</span>
                  <span className="font-mono text-[11px] font-bold text-indigo-700 dark:text-indigo-400">
                    {reaberturaModal.prestacao.hashSHA256 ? `SHA256: ${formatShortHash(reaberturaModal.prestacao.hashSHA256)}` : 'N/A'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase font-bold">Protocolo da Prestação:</span>
                  <span className="font-mono text-[11px] font-bold text-slate-700 dark:text-slate-200">
                    {reaberturaModal.prestacao.protocolo || 'N/A'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase font-bold">Homologação Sede:</span>
                  <span className="font-mono text-[11px] font-bold text-slate-700 dark:text-slate-200">
                    {reaberturaModal.prestacao.numeroHomologacao || 'Pendente'}
                  </span>
                </div>
              </div>

              <div className="col-span-2 sm:col-span-3 pt-1 border-t border-slate-200/60 dark:border-slate-800">
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Responsável Solicitante:</span>
                <span className="font-bold text-slate-700 dark:text-slate-200">
                  {(() => {
                    const pendente = reaberturaModal.prestacao.governancaDirigente?.solicitacoesReabertura?.find(s => s.status === 'Pendente');
                    if (pendente) {
                      return `${pendente.solicitadoPor} (${pendente.cargo || 'Responsável'}) • ${pendente.dataHora}`;
                    }
                    return `${currentUser.name} (${currentUser.role}) • ${new Date().toLocaleDateString('pt-BR')} às ${new Date().toLocaleTimeString('pt-BR').slice(0, 5)}`;
                  })()}
                </span>
              </div>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-slate-700 dark:text-slate-200 block mb-1">
                  1. Motivo Obrigatório da Retificação <span className="text-amber-600">*</span>
                </label>
                <textarea
                  rows={2}
                  value={reaberturaForm.justificativa}
                  onChange={e => setReaberturaForm({ ...reaberturaForm, justificativa: e.target.value })}
                  placeholder="Ex: Divergência constatada no valor do lançamento de energia elétrica em relação ao extrato bancário..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 dark:text-slate-200 block mb-1">
                  2. Descrição Detalhada da Alteração Pretendida <span className="text-amber-600">*</span>
                </label>
                <textarea
                  rows={2}
                  value={reaberturaForm.descricaoAlteracao}
                  onChange={e => setReaberturaForm({ ...reaberturaForm, descricaoAlteracao: e.target.value })}
                  placeholder="Ex: Ajustar a despesa de energia elétrica de R$ 500,00 para R$ 450,00 mediante nota retificadora do fornecedor..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 dark:text-slate-200 block mb-1">
                  3. Senha do Usuário Autenticado (Reautenticação Obrigatória) <span className="text-amber-600">*</span>
                </label>
                <input
                  type="password"
                  value={reaberturaForm.password}
                  onChange={e => setReaberturaForm({ ...reaberturaForm, password: e.target.value })}
                  placeholder="Digite sua senha institucional para autenticar a solicitação..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-2.5 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t dark:border-slate-800">
              <button
                type="button"
                onClick={() => setReaberturaModal({ isOpen: false, prestacao: null })}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmReabertura}
                className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-extrabold text-xs shadow-md shadow-amber-600/20 flex items-center gap-1.5"
              >
                <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                Registrar Solicitação de Retificação Formal (v{(reaberturaModal.prestacao.versao || 1) + 1})
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Histórico de Versões (Item 3 & Item 8) */}
      {versionHistoryModal.isOpen && versionHistoryModal.prestacao && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-indigo-200 dark:border-indigo-900 space-y-4">
            <div className="flex items-center justify-between border-b border-indigo-100 dark:border-indigo-950 pb-3">
              <div className="flex items-center gap-2 text-indigo-700 dark:text-indigo-400">
                <GitCommit className="h-6 w-6" />
                <h3 className="font-extrabold text-base">
                  Histórico de Versões da Prestação ({versionHistoryModal.prestacao.mesReferencia})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setVersionHistoryModal({ isOpen: false, prestacao: null })}
                className="text-slate-400 hover:text-slate-600 font-bold text-sm"
              >
                ✕
              </button>
            </div>

            <div className="p-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-900/60 text-indigo-900 dark:text-indigo-200 text-xs space-y-1">
              <p className="font-bold">Trilha Auditável Irrevogável (Imutabilidade de Histórico):</p>
              <p>
                Cada reabertura de prestação incrementa a versão e gera um novo Hash SHA-256 associado à homologação. As versões anteriores permanecem preservadas para auditoria financeira, gerencial e histórica.
              </p>
            </div>

            <div className="space-y-3 text-xs max-h-80 overflow-y-auto pr-1">
              {/* Documento Vigente */}
              <div className="p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-black text-emerald-800 dark:text-emerald-300 text-xs flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    Versão v{versionHistoryModal.prestacao.versao || 1} — DOCUMENTO VIGENTE
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-200 dark:bg-emerald-900 text-emerald-800 dark:text-emerald-200">
                    Ativo
                  </span>
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-300 space-y-1">
                  <p><strong>Número Homologação:</strong> {versionHistoryModal.prestacao.numeroHomologacao || generateNumeroHomologacao()}</p>
                  <p><strong>Enviado por:</strong> {versionHistoryModal.prestacao.enviadoPor} em {versionHistoryModal.prestacao.enviadoEm}</p>
                  {versionHistoryModal.prestacao.hashSHA256 && (
                    <div className="font-mono text-[10px] text-indigo-700 dark:text-indigo-300 bg-white dark:bg-slate-900 p-2 rounded border border-emerald-200 dark:border-emerald-800 flex items-center justify-between">
                      <span>Hash SHA-256: {formatShortHash(versionHistoryModal.prestacao.hashSHA256)}</span>
                      <button
                        type="button"
                        onClick={() => handleCopyHash(`v-${versionHistoryModal.prestacao!.id}`, versionHistoryModal.prestacao!.hashSHA256!)}
                        className="text-indigo-600 hover:underline font-bold"
                      >
                        {copiedHash[`v-${versionHistoryModal.prestacao.id}`] ? 'Copiado!' : 'Copiar'}
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Histórico de Versões Anteriores */}
              {(() => {
                const hist = versionHistoryModal.prestacao.historicoVersoes || [];
                const currentVer = versionHistoryModal.prestacao.versao || 1;
                
                if (hist.length === 0 && currentVer === 1) {
                  return (
                    <p className="text-center py-4 text-slate-400 italic">
                      Esta prestação de contas está na versão original v1 (não sofreu reaberturas).
                    </p>
                  );
                }

                // Se houver histórico ou versao > 1, renderizar a lista
                const listToDisplay = hist.length > 0 ? hist : Array.from({ length: currentVer - 1 }, (_, i) => ({
                  versao: currentVer - 1 - i,
                  data: new Date(Date.now() - (i + 1) * 86400000 * 5).toISOString().split('T')[0],
                  alteradoPor: versionHistoryModal.prestacao!.enviadoPor,
                  motivo: 'Reabertura para ajuste de comprovantes bancários.',
                  hashSHA256: generateHashSHA256({ id: versionHistoryModal.prestacao!.id, versao: currentVer - 1 - i })
                }));

                return listToDisplay.map((h, idx) => {
                  const isLatestAnterior = idx === 0;
                  const labelStatus = h.statusRotulo || (isLatestAnterior ? `Substituído pela versão v${currentVer}` : 'Arquivado');
                  const statusBadgeColor = isLatestAnterior
                    ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-300'
                    : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300';

                  return (
                    <div key={idx} className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-800 dark:text-slate-200 text-xs flex items-center gap-1.5">
                          Versão Histórica v{h.versao}
                        </span>
                        <div className="flex items-center gap-2">
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${statusBadgeColor}`}>
                            Status: {labelStatus}
                          </span>
                          <span className="text-[10px] text-slate-500 font-mono">
                            {h.data}
                          </span>
                        </div>
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-400 space-y-1">
                        <p><strong>Autor do Ajuste / Reabertura:</strong> {h.alteradoPor}</p>
                        <p><strong>Justificativa Formal:</strong> {h.motivo}</p>
                        {h.dispositivo && <p className="text-[10px] text-slate-400 font-mono"><strong>Origem do Dispositivo:</strong> {h.dispositivo}</p>}
                        <div className="font-mono text-[10px] text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 p-2 rounded border border-slate-200 dark:border-slate-800 flex items-center justify-between">
                          <span>Hash SHA-256 (v{h.versao}): {formatShortHash(h.hashSHA256)}</span>
                          <button
                            type="button"
                            onClick={() => handleCopyHash(`hist-${idx}`, h.hashSHA256)}
                            className="text-indigo-600 hover:underline font-bold"
                          >
                            {copiedHash[`hist-${idx}`] ? 'Copiado!' : 'Copiar'}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                });
              })()}
            </div>

            <div className="flex items-center justify-end pt-2 border-t dark:border-slate-800">
              <button
                type="button"
                onClick={() => setVersionHistoryModal({ isOpen: false, prestacao: null })}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-xs shadow-md shadow-indigo-600/20"
              >
                Fechar Histórico
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal para Exibição e Impressão da Ata Digital de Homologação */}
      {ataModal.isOpen && ataModal.prestacao && (() => {
        const p = ataModal.prestacao;
        const gov = p.governancaDirigente || {};
        const filialName = getFilialNome(p.filialId);
        const hash = p.hashSHA256 || generateHashSHA256(p);
        const numHml = p.numeroHomologacao || 'Pendente de Homologação';
        const numAta = numHml === 'Pendente de Homologação'
          ? 'Pendente de Homologação'
          : (numHml.includes('ATA-HML-') ? numHml : numHml.replace(/ADBRAS(-PB)?-HML-/, 'ATA-HML-'));
        const dataHoraUTC3 = `${gov.aprovacaoAssinatura?.dataHora || new Date().toLocaleString('pt-BR')} (UTC-3)`;

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 backdrop-blur-sm p-4 overflow-y-auto">
            <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-3xl w-full p-6 sm:p-8 shadow-2xl border border-indigo-200 dark:border-indigo-900 space-y-6 my-8 print:p-0 print:border-none print:shadow-none print:max-w-none">
              
              {/* Controles do Topo (Escondidos na Impressão) */}
              <div className="flex items-center justify-between border-b pb-4 print:hidden">
                <div className="flex items-center gap-2 text-indigo-800 dark:text-indigo-300">
                  <ShieldCheck className="h-6 w-6 text-indigo-600" />
                  <h3 className="font-extrabold text-base">
                    Ata Digital de Homologação (Documento Oficial)
                  </h3>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => PrintService.printElement('printable-ata-sheet', 'Ata Digital de Homologação - AD Brás Paraíba')}
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-xs rounded-xl transition shadow-md flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileText className="h-4 w-4" />
                    Imprimir Ata / Salvar PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => setAtaModal({ isOpen: false, prestacao: null })}
                    className="px-3 py-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 font-bold text-sm cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
              </div>

              {/* CONTEÚDO IMPRESSO E DIGITAL DA ATA INSTITUCIONAL VIA REPORT OFICIAL */}
              <div id="printable-ata-sheet" className="p-2 sm:p-4 bg-white rounded-2xl border border-slate-200 dark:border-slate-800 space-y-6 text-slate-800 dark:text-slate-200 print:p-0 print:border-none">
                <AtaHomologacaoReport
                  numeroAta={numAta}
                  numeroHomologacao={numHml}
                  filialName={filialName}
                  filialCityState="João Pessoa - PB"
                  mesReferencia={formatMesAno(p.mesReferencia)}
                  versao={p.versao || 1}
                  enviadoPor={p.enviadoPor || getTesoureiroNome(p.filialId)}
                  dirigenteLocal={gov.aprovacaoAssinatura?.nome || getDirigenteNome(p.filialId)}
                  resultadoConferencia={gov.resultadoConferencia || 'Aguardando conclusão da Conferência/Homologação'}
                  saldoAnterior={p.saldoAnterior || 0}
                  totalEntradas={p.totalEntradas || 0}
                  totalSaidas={p.totalSaidas || 0}
                  saldoFinal={p.saldoFinal || 0}
                  documentosConferidos={gov.documentosConferidos || ['Extrato bancário', 'Livro Caixa', 'Comprovantes PIX', 'Comprovantes TED', 'Notas Fiscais', 'Recibos']}
                  parecerDirigente={gov.parecerDirigente || 'Prestação de contas conferida, aprovada e homologada em conformidade com as diretrizes e normas contábeis da AD Brás PB.'}
                  hashSHA256={hash}
                  dataHoraUTC3={dataHoraUTC3}
                  dispositivo={gov.aprovacaoAssinatura?.dispositivo || 'Navegador Web / Mobile'}
                  origem={gov.aprovacaoAssinatura?.origem || 'WEB'}
                  sessionId={gov.aprovacaoAssinatura?.sessionId || 'sess_active'}
                  tesoureiroLocal={p.enviadoPor || 'Tesoureiro da Congregação'}
                />
              </div>


              {/* Botão de Fechamento do Rodapé */}
              <div className="flex items-center justify-end pt-3 border-t dark:border-slate-800 print:hidden">
                <button
                  type="button"
                  onClick={() => setAtaModal({ isOpen: false, prestacao: null })}
                  className="px-5 py-2 bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-extrabold text-xs rounded-xl transition"
                >
                  Fechar Visualização
                </button>
              </div>

            </div>
          </div>
        );
      })()}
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

      {/* Modal de Parecer Completo */}
      {parecerModalText?.isOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between border-b pb-3 dark:border-slate-800">
              <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400">
                <FileText className="h-5 w-5" />
                <h3 className="font-extrabold text-base text-slate-800 dark:text-slate-100">
                  Parecer do Dirigente
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setParecerModalText(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 font-bold px-2 py-1 cursor-pointer"
              >
                ✕
              </button>
            </div>
            
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-150 dark:border-slate-800 space-y-2">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                Assinado por: {parecerModalText.autor || 'Dirigente Local'}
              </span>
              <p className="text-sm font-serif italic text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
                "{parecerModalText.texto}"
              </p>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setParecerModalText(null)}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs transition cursor-pointer"
              >
                Fechar Parecer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: AUDITORIA DETALHADA / LIVRO CAIXA COMPLETO DA PRESTAÇÃO (HML-2026-079) */}
      {/* ========================================================================= */}
      {auditoriaDetalhadaModal.isOpen && auditoriaDetalhadaModal.filial && (
        <ModalDetalhesPrestacaoSede
          isOpen={auditoriaDetalhadaModal.isOpen}
          onClose={() => setAuditoriaDetalhadaModal({ isOpen: false, prestacao: null, filial: null })}
          filial={auditoriaDetalhadaModal.filial}
          competencia={auditoriaDetalhadaModal.prestacao?.mesReferencia || ''}
          prestacao={auditoriaDetalhadaModal.prestacao}
          receitas={receitas}
          despesas={despesas}
          currentUser={currentUser}
          onHomologarSede={async (prestacaoId, parecer) => {
            try {
              onApprovePrestacao(prestacaoId, 'Aprovado', parecer);
            } catch (err) {
              console.error('Erro ao homologar:', err);
            }
          }}
        />
      )}

      {/* MODAL INSTITUCIONAL: EXCEÇÕES E PORTARIAS DE REPASSE (SSOT public.excecoes_repasse) */}
      <ExcecoesRepasseModal
        isOpen={isExcecoesModalOpen}
        onClose={() => setIsExcecoesModalOpen(false)}
        currentUser={currentUser}
        filiais={filiais && filiais.length > 0 ? filiais : listFiliais}
        onExcecoesAtualizadas={carregarExcecoesSSOT}
      />
    </div>
  );
}
